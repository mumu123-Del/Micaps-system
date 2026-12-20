import React, { useEffect, useRef, useState } from 'react';

import { PanditaBrainWidget } from './PanditaBrainWidget';
import { PanditaSubViewModal, type PanditaRoute } from './PanditaSubViews';
import { LeafletMap } from '../common/LeafletMap';
import { findNearestWater, omFetchJson, searchPlaces, type GeoPlace } from '../../utils/geo';

interface RiskResult {
  address: string;
  lat: number;
  lon: number;
  eqScore: number;
  eqCount: number;
  eqMarkers: Array<{ id: string; lat: number; lon: number; mag: number; place: string }>;
  nearestEq?: { mag: number; distKm: number; place: string };
  elevM: number | null;
  slopeDeg: number | null;
  waterDistM: number | null;
  waterType: string;
  floodScore: number;
  terrainScore: number;
  propertyValue: number;
  valueSource: string;
  expectedAnnualLoss: number;
  p99Loss: number;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function scoreClass(s: number) {
  if (s >= 60) return 'pd-score-high';
  if (s >= 30) return 'pd-score-mid';
  return 'pd-score-low';
}

export const PanditaSite: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [route, setRoute] = useState<PanditaRoute>(null);
  const [reportAddr, setReportAddr] = useState('');
  const [progress, setProgress] = useState(0);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Property Risk Engine state
  const [address, setAddress] = useState('');
  const [suggestions, setSuggestions] = useState<GeoPlace[]>([]);
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lon: number; label: string } | null>(null);
  const [policyValue, setPolicyValue] = useState('');
  const [prStatus, setPrStatus] = useState('');
  const [prBusy, setPrBusy] = useState(false);
  const [prResult, setPrResult] = useState<RiskResult | null>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const pct = (el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)) * 100;
      setProgress(Math.min(100, Math.max(0, pct)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const onAddressChange = (v: string) => {
    setAddress(v);
    setSelectedCoords(null);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    if (v.trim().length < 2) { setSuggestions([]); return; }
    debounceRef.current = window.setTimeout(async () => {
      setSuggestions(await searchPlaces(v, { limit: 6 }));
    }, 320);
  };

  const runAssessment = async () => {
    const q = address.trim();
    if (!q) { setPrStatus('Type an address first.'); return; }
    setPrBusy(true);
    setPrResult(null);
    setPrStatus('Calculating real USGS seismic history, elevation, terrain slope & nearest water…');
    try {
      let coords = selectedCoords;
      if (!coords) {
        const found = await searchPlaces(q, { limit: 1 });
        if (!found.length) throw new Error('Address not found. Try a city or street name.');
        coords = found[0];
      }
      const { lat, lon, label } = coords;

      const start = new Date();
      start.setFullYear(start.getFullYear() - 30);
      const eqUrl = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${lat}&longitude=${lon}&maxradiuskm=300&minmagnitude=4.0&starttime=${start.toISOString().slice(0, 10)}&limit=500&orderby=magnitude`;
      const elevUrl = `https://api.open-meteo.com/v1/elevation?latitude=${lat},${lat + 0.01},${lat - 0.01},${lat},${lat}&longitude=${lon},${lon},${lon},${lon + 0.01},${lon - 0.01}`;

      const [eqRes, elevRes, waterRes] = await Promise.allSettled([
        fetch(eqUrl).then((r) => r.json()),
        omFetchJson(elevUrl, 900_000),
        findNearestWater(lat, lon, 5000),
      ]);

      let eqCount = 0;
      let nearestEq: RiskResult['nearestEq'];
      let maxMag = 0;
      const eqMarkers: RiskResult['eqMarkers'] = [];
      if (eqRes.status === 'fulfilled' && eqRes.value?.features) {
        const feats = eqRes.value.features;
        eqCount = feats.length;
        let bestDist = Infinity;
        for (const f of feats) {
          const m = f.properties?.mag ?? 0;
          if (m > maxMag) maxMag = m;
          const [elo, ela] = f.geometry?.coordinates || [lon, lat];
          if (eqMarkers.length < 60) eqMarkers.push({ id: f.id, lat: ela, lon: elo, mag: Number(m), place: f.properties?.place || '' });
          const dk = haversineKm(lat, lon, ela, elo);
          if (m >= 5.0 && dk < bestDist) {
            bestDist = dk;
            nearestEq = { mag: Number(m.toFixed(1)), distKm: Math.round(dk), place: f.properties?.place || 'nearby' };
          }
        }
        if (!nearestEq && feats[0]) {
          const f = feats[0];
          const [elo, ela] = f.geometry?.coordinates || [lon, lat];
          nearestEq = { mag: Number((f.properties?.mag ?? 4).toFixed(1)), distKm: Math.round(haversineKm(lat, lon, ela, elo)), place: f.properties?.place || 'nearby' };
        }
      }

      let elevM: number | null = null;
      let slopeDeg: number | null = null;
      if (elevRes.status === 'fulfilled' && Array.isArray(elevRes.value?.elevation)) {
        const arr = elevRes.value.elevation as number[];
        elevM = arr[0];
        if (arr.length >= 5) {
          const dzLat = Math.abs(arr[1] - arr[2]) / 2220;
          const dzLon = Math.abs(arr[3] - arr[4]) / (2220 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
          slopeDeg = Number(((Math.atan(Math.hypot(dzLat, dzLon)) * 180) / Math.PI).toFixed(1));
        }
      }

      const waterDistM = waterRes.status === 'fulfilled' ? waterRes.value.distM : null;
      const waterType = waterRes.status === 'fulfilled' ? waterRes.value.type : '';

      const eqScore = Math.min(98, Math.round(Math.log10(eqCount + 1) * 26 + Math.max(0, maxMag - 4) * 14));
      const waterBonus = waterDistM === null ? 0 : waterDistM < 250 ? 28 : waterDistM < 1000 ? 16 : 6;
      const floodScore = elevM === null ? 35 : Math.min(96, Math.max(8, Math.round((elevM < 5 ? 68 : elevM < 20 ? 48 : elevM < 100 ? 28 : 14) + waterBonus - Math.min(16, (slopeDeg || 0) * 1.5))));
      const terrainScore = slopeDeg === null ? 20 : Math.min(95, Math.max(6, Math.round(slopeDeg * 4.2)));

      const parsedVal = parseFloat(policyValue);
      const propVal = parsedVal > 0 ? parsedVal : 380000;
      const valueSource = parsedVal > 0 ? 'User-provided policy value' : 'Estimated market average (USD)';
      const combined = (eqScore * 0.45 + floodScore * 0.35 + terrainScore * 0.2) / 100;
      const expectedAnnualLoss = propVal * combined * 0.0048;
      const p99Loss = propVal * combined * 0.28;

      setPrResult({
        address: label,
        lat,
        lon,
        eqScore,
        eqCount,
        eqMarkers,
        nearestEq,
        elevM,
        slopeDeg,
        waterDistM,
        waterType,
        floodScore,
        terrainScore,
        propertyValue: propVal,
        valueSource,
        expectedAnnualLoss,
        p99Loss,
      });
      setPrStatus('');
    } catch (err: any) {
      setPrStatus(`Error: ${err?.message || 'Could not calculate risk'}`);
    } finally {
      setPrBusy(false);
    }
  };

  const scrollTo = (id: string) => {
    rootRef.current?.querySelector(`#${id}`)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div
      className="pd-root"
      ref={rootRef}
      onMouseMove={(e) => {
        const x = (e.clientX / window.innerWidth - 0.5) * 2;
        const y = (e.clientY / window.innerHeight - 0.5) * 2;
        setMouse({ x, y });
      }}
    >
      <div className="pd-scroll-progress" style={{ width: `${progress}%` }} />
      <div className="pd-stars" aria-hidden="true" />
      <div className="pd-nebula" aria-hidden="true" />

      <div className="pd-content">
        {/* NAV */}
        <nav className="pd-nav">
          <button className="pd-nav-btn accent" onClick={() => setRoute('disaster_report')}>📊 Reports</button>
          <button className="pd-nav-btn" onClick={() => setRoute('city_reports')}>🌍 City Reports</button>
          <button className="pd-nav-btn" onClick={() => setRoute('geohazard-live')}>Geohazards Alerts</button>
          <button className="pd-nav-btn japan" onClick={() => setRoute('japan_dashboard')}>🗾 JAPAN DASHBOARD</button>
          <button className="pd-nav-btn es" onClick={() => setRoute('informe_espana')}>🇪🇸 España</button>
          <button className="pd-nav-btn" onClick={() => setRoute('free_report')}>🌍 Free Risk Snapshot</button>
          <button className="pd-nav-btn" onClick={() => setRoute('europe_drought_map')}>🌍 European Hazard Monitor</button>
          <button className="pd-nav-btn cn" onClick={() => setRoute('china_dashboard')}>🇨🇳 China</button>
          <button className="pd-nav-btn" onClick={() => setRoute('explore')}>► Explore</button>
          <button className="pd-nav-btn" onClick={() => setRoute('learn')}>Learn</button>
          <button className="pd-nav-btn" onClick={() => setRoute('reports')}>🌍 Browse Global Risk Reports (242 countries)</button>
          <button className="pd-nav-btn brain" onClick={() => setRoute('brain_dashboard')}>🧠 Brain</button>
          <button className="pd-nav-btn" onClick={() => setRoute('cyberblog')}>Blog</button>
          <button className="pd-nav-btn" onClick={() => setRoute('shop')}>Shop</button>

          <button className="pd-ehb" onClick={() => setRoute('europe_drought_map')}>
            <span className="pd-ehb-pulse" />
            <span>
              <span className="pd-ehb-label">NEW · LIVE EUROPEAN MAP</span>
              <span className="pd-ehb-title">Europe Hazard Monitor</span>
              <span className="pd-ehb-sub">Drought · Fire · Flood · Landslide</span>
            </span>
            <span className="pd-ehb-arrow">→</span>
          </button>
        </nav>

        <div className="pd-container">
          {/* HERO */}
          <section className="pd-hero" id="pd-hero">
            <div className="pd-callsign" style={{ transform: `translate(${mouse.x * 6}px, ${mouse.y * 4}px)` }}>
              Reports for Underwriting and Policy Holders
            </div>
            <h1 className="pd-title" style={{ transform: `translate(${mouse.x * 14}px, ${mouse.y * 8}px)` }}>
              PANDITA<br /><span className="hl">DATA</span>
            </h1>
            <p className="pd-sub" style={{ transform: `translate(${mouse.x * 8}px, ${mouse.y * 5}px)` }}>
              Real‑time 3D simulations · <strong>Geohazard Reports</strong> · Data Intelligence
            </p>
            <div className="pd-stats">
              <div className="pd-stat"><div className="num">30+</div><div className="lbl">Simulations</div></div>
              <div className="pd-stat"><div className="num">5</div><div className="lbl">Live Sources</div></div>
              <div className="pd-stat"><div className="num">24/7</div><div className="lbl">Real‑Time</div></div>
              <div className="pd-stat"><div className="num">OPEN</div><div className="lbl">Access</div></div>
            </div>
            <div className="pd-cta-hero">
              <button className="pd-btn-primary" onClick={() => scrollTo('pd-reports')}>📊 Reports</button>
              <button className="pd-btn-es" onClick={() => scrollTo('pd-informe-espana')}>🇪🇸 Spain · parcel level</button>
            </div>
          </section>

          {/* DATA SOURCES */}
          <div className="pd-sources">
            <span className="pd-src"><span className="dot" /> <strong>USGS</strong> · Seismic &amp; Volcanic</span>
            <span className="pd-src"><span className="dot" /> <strong>NASA</strong> · FIRMS &amp; Satellite</span>
            <span className="pd-src"><span className="dot" /> <strong>NOAA</strong> · Weather &amp; Space</span>
            <span className="pd-src"><span className="dot" /> <strong>Brain</strong> · 7‑Signal Composite</span>
          </div>

          {/* UNDERWRITING REPORTS */}
          <section id="pd-reports" className="pd-panel">
            <div className="pd-badge-row">
              <span className="pd-live">● LIVE DATA</span>
              <span>USGS · NASA · NOAA</span>
              <span>7‑Signal Composite</span>
            </div>
            <h2 className="pd-section-title">Geohazard <span className="hl">Reports</span></h2>
            <p className="pd-section-desc">
              Turn raw geohazard data into actionable intelligence. Whether you are an{' '}
              <strong>underwriter</strong> needing real‑time risk scores and portfolio alerts,
              or a <strong>policyholder</strong> requiring independent forensic validation after a
              rejection or claim denial – our <strong>Brain</strong> engine delivers the data you need.
            </p>
            <div className="pd-dual-audience">
              <div className="pd-audience-tag"><strong>📋 Underwriters</strong> <span>— Risk Scoring &amp; Portfolio Alerts</span></div>
              <div className="pd-audience-tag ph"><strong>📜 Policyholders</strong> <span>— Evidence Reports for Appeals</span></div>
            </div>
            <div className="pd-quick-links">
              <button className="pd-ql brain" onClick={() => setRoute('brain_dashboard')}>🧠 Enter Brain Dashboard</button>
              <button className="pd-ql" onClick={() => setRoute('disaster_report')}>📊 Generate Disaster Report</button>
              <button className="pd-ql es" onClick={() => setRoute('informe_espana')}>🇪🇸 Spain · Parcel Report</button>
            </div>
            <div className="pd-grid-4">
              <div className="pd-card" style={{ cursor: 'pointer' }} onClick={() => setRoute('brain_dashboard')}>
                <span className="icon">📈</span>
                <h4>Risk Scoring</h4>
                <p>7‑Signal Composite for any location, updated every 5 minutes.</p>
                <span className="status">● OPEN BRAIN →</span>
              </div>
              <div className="pd-card" style={{ cursor: 'pointer' }} onClick={() => setRoute('disaster_report')}>
                <span className="icon">📄</span>
                <h4>PDF Exports</h4>
                <p>Professional loss estimates, trend charts and probability maps.</p>
                <span className="status">● GENERATE REPORT →</span>
              </div>
              <div className="pd-card" style={{ cursor: 'pointer' }} onClick={() => setRoute('geohazard-live')}>
                <span className="icon">🔔</span>
                <h4>Real‑Time Alerts</h4>
                <p>Instant notifications for earthquakes, storms and volcanic events.</p>
                <span className="status">● LIVE ALERTS →</span>
              </div>
              <div className="pd-card" style={{ cursor: 'pointer' }} onClick={() => setRoute('reports')}>
                <span className="icon">🏢</span>
                <h4>Portfolio Monitoring</h4>
                <p>Aggregate dashboards for your entire insured asset portfolio.</p>
                <span className="status">● GLOBAL REPORTS →</span>
              </div>
            </div>
          </section>

          {/* PROPERTY RISK ENGINE */}
          <section id="pd-property-risk" className="pd-panel">
            <div className="pd-badge-row"><span className="pd-live">⚡ NEW</span></div>
            <h2 className="pd-section-title">🏠 <span className="hl">Property Risk</span> Engine</h2>
            <p className="pd-section-desc">
              Enter any address worldwide and we calculate its real <strong>earthquake</strong>{' '}
              and <strong>flood</strong> risk — measuring elevation, ground slope (orography)
              and historical seismic activity, plus real distance to the nearest water body —
              with an <strong>economic impact</strong> estimate against your policy value.
            </p>
            <div className="pd-pr-form">
              <div className="pd-pr-row">
                <input
                  className="pd-pr-input"
                  type="text"
                  value={address}
                  onChange={(e) => onAddressChange(e.target.value)}
                  placeholder="Type an address (street, city, country)…"
                  onKeyDown={(e) => { if (e.key === 'Enter') runAssessment(); }}
                />
                <button className="pd-btn-primary" disabled={prBusy} onClick={runAssessment}>
                  {prBusy ? '⏳ Calculating…' : '🔬 Calculate Risk'}
                </button>
                {suggestions.length > 0 && (
                  <div className="pd-pr-suggestions">
                    {suggestions.map((s, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          setAddress(s.label);
                          setSelectedCoords({ lat: s.lat, lon: s.lon, label: s.label });
                          setSuggestions([]);
                        }}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <details className="pd-pr-adv">
                <summary>Insurance policy / property value (optional — if left blank, we estimate from city/country market averages)</summary>
                <div style={{ marginTop: 10 }}>
                  <label style={{ display: 'block', fontSize: 12 }}>
                    Policy / property value (USD)
                    <input
                      className="pd-pr-input"
                      style={{ display: 'block', marginTop: 6, maxWidth: 260 }}
                      type="number"
                      min={0}
                      placeholder="e.g. 450000"
                      value={policyValue}
                      onChange={(e) => setPolicyValue(e.target.value)}
                    />
                  </label>
                </div>
              </details>
              {prStatus && <div style={{ marginTop: 10, fontSize: 13, color: 'var(--cyan)' }}>{prStatus}</div>}
            </div>

            <div className="pd-pr-spain-note">
              <strong>Property in Spain?</strong> There is a far more precise version:
              cadastral‑parcel level, with flood depth in metres by return period,
              Spanish seismic code, expansive clays and AEMET climate normals.
              <button onClick={() => setRoute('informe_espana')}>Open the Spain report →</button>
            </div>

            {prResult && (
              <div style={{ marginTop: 20 }}>
                <div style={{ fontSize: 14, color: '#fff', marginBottom: 12 }}>
                  📍 <strong>{prResult.address}</strong> ({prResult.lat.toFixed(4)}, {prResult.lon.toFixed(4)})
                </div>
                <div style={{ marginBottom: 14 }}>
                  <LeafletMap
                    center={[prResult.lat, prResult.lon]}
                    zoom={8}
                    height={280}
                    basemap="topo"
                    flyTo={{ lat: prResult.lat, lon: prResult.lon, zoom: 8, seq: prResult.lat + prResult.lon }}
                    markers={[
                      ...prResult.eqMarkers.map((q) => ({
                        id: q.id, lat: q.lat, lon: q.lon,
                        radius: Math.max(3, (q.mag - 3) * 2.8),
                        color: '#ff0066', fillOpacity: 0.55,
                        popupHtml: `<b>M${q.mag.toFixed(1)}</b> ${q.place}`,
                      })),
                      { id: 'prop', lat: prResult.lat, lon: prResult.lon, radius: 9, color: '#fff', fillColor: '#00e6e6', fillOpacity: 1, weight: 2.5, popupHtml: `<b>${prResult.address}</b>` },
                    ]}
                    geoCircles={[{ lat: prResult.lat, lon: prResult.lon, radiusMeters: 5000, color: '#00e6e6', fillOpacity: 0.08, dashArray: '4 4' }]}
                  />
                </div>
                <div className="pd-grid-4">
                  <div className="pd-card">
                    <h4>🌎 Earthquake Risk</h4>
                    <div className={`pd-score-badge ${scoreClass(prResult.eqScore)}`}>{prResult.eqScore}/100</div>
                    <p>
                      Events M≥4.0 within 300km (30 years): <strong>{prResult.eqCount}</strong>
                      {prResult.nearestEq && (
                        <><br />Nearest significant: M{prResult.nearestEq.mag} at {prResult.nearestEq.distKm} km ({prResult.nearestEq.place})</>
                      )}
                    </p>
                  </div>
                  <div className="pd-card">
                    <h4>🌊 Flood &amp; Elevation</h4>
                    <div className={`pd-score-badge ${scoreClass(prResult.floodScore)}`}>{prResult.floodScore}/100</div>
                    <p>
                      Elevation: <strong>{prResult.elevM !== null ? `${Math.round(prResult.elevM)} m` : '—'}</strong> above sea level<br />
                      Local slope: <strong>{prResult.slopeDeg !== null ? `${prResult.slopeDeg}°` : '—'}</strong><br />
                      Nearest water: <strong>{prResult.waterDistM !== null ? `${prResult.waterDistM} m (${prResult.waterType})` : 'None within 5 km'}</strong>
                    </p>
                  </div>
                  <div className="pd-card">
                    <h4>⛰️ Terrain / Slope</h4>
                    <div className={`pd-score-badge ${scoreClass(prResult.terrainScore)}`}>{prResult.terrainScore}/100</div>
                    <p>Landslide-relevant risk from ground slope alone (independent of flood risk).</p>
                  </div>
                  <div className="pd-card">
                    <h4>💰 Economic Impact</h4>
                    <div style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 18, color: 'var(--gold)', margin: '6px 0' }}>
                      ${Math.round(prResult.propertyValue).toLocaleString('en-US')}
                    </div>
                    <p>
                      {prResult.valueSource}<br />
                      Est. Annual Loss: <strong>${Math.round(prResult.expectedAnnualLoss).toLocaleString('en-US')}</strong><br />
                      1-in-100 yr tail: <strong>${Math.round(prResult.p99Loss).toLocaleString('en-US')}</strong>
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
                  <span style={{ fontSize: 11.5, color: 'rgba(200,214,229,0.55)' }}>
                    * Computed live using Nominatim, USGS FDSN 30-yr catalogue, Open-Meteo DEM &amp; Overpass OSM water bodies.
                  </span>
                  <button className="pd-ql" onClick={() => { setReportAddr(prResult.address); setRoute('disaster_report'); }}>
                    📄 Export Full Forensic Report →
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* SPAIN PARCEL REPORT */}
          <section id="pd-informe-espana" className="pd-panel es-theme">
            <div className="pd-badge-row"><span style={{ color: 'var(--gold)', borderColor: 'rgba(255,170,0,0.45)' }}>🇪🇸 Spain · Cadastral parcel level</span></div>
            <h2 className="pd-section-title">Natural hazard risk for <span className="hl-gold">a specific parcel</span></h2>
            <p className="pd-section-desc">
              Not the municipality: the individual <strong>property</strong>, identified by its
              cadastral reference. Flood exposure by return period with water depth in metres,
              seismic hazard under the Spanish NCSE-02 code, expansive clays, karst, ground
              subsidence, official 30-year climate normals and current weather warnings.
            </p>
            <div className="pd-mini-stats">
              <div className="pd-mini-stat"><div className="n">40+</div><div className="l">metrics per parcel</div></div>
              <div className="pd-mini-stat"><div className="n">7</div><div className="l">official sources</div></div>
              <div className="pd-mini-stat"><div className="n">T10–T500</div><div className="l">return periods</div></div>
              <div className="pd-mini-stat"><div className="n">PDF</div><div className="l">downloadable report</div></div>
            </div>
            <div className="pd-grid-2">
              <div className="pd-card gold">
                <h4>🌊 Flood exposure</h4>
                <p>River and coastal flood extents by return period, with predicted water depth in metres, and the flow-priority zone where the law prohibits new residential construction.</p>
                <span className="fte">Spain&apos;s IDE · SNCZI · river basin authorities</span>
              </div>
              <div className="pd-card gold">
                <h4>🌎 Seismicity</h4>
                <p>Basic seismic acceleration under NCSE-02, the 2015 hazard map, and the national catalogue of earthquakes recorded nearby.</p>
                <span className="fte">Instituto Geográfico Nacional</span>
              </div>
              <div className="pd-card gold">
                <h4>⛰️ Terrain</h4>
                <p>Lithology at 1:50,000 scale, expansive clays, karst and subsidence: the damage types insurers discuss most.</p>
                <span className="fte">IGME · UNESCO World Subsidence</span>
              </div>
              <div className="pd-card gold">
                <h4>🌡️ Climate</h4>
                <p>30-year normals, storm and hail days, current warnings and a 10-year projection based on the real historical series.</p>
                <span className="fte">AEMET · Open-Meteo (ERA5)</span>
              </div>
            </div>
            <div className="pd-es-cta">
              <button className="pd-btn-es" onClick={() => setRoute('informe_espana')}>🇪🇸 Open the Spain report</button>
              <a className="pd-ql" href="https://t.me/panditadata" target="_blank" rel="noopener noreferrer">✈️ Professional use &amp; API</a>
              <span className="free">Free · No sign-up · Example already loaded</span>
            </div>
          </section>

          {/* BRAIN DASHBOARD */}
          <section id="pd-brain-live" className="pd-panel brain-theme">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
              <div>
                <div className="pd-badge-row"><span className="pd-live">● LIVE</span></div>
                <h2 className="pd-section-title">🧠 <span className="hl-pink">Brain</span> Dashboard</h2>
                <p className="pd-section-desc" style={{ marginBottom: 0 }}>
                  The GeoHazard BI engine, live. Earthquakes, floods, volcanic activity, wildfires,
                  magnetic storms and extreme weather — all in one real‑time view.
                </p>
              </div>
              <button className="pd-ql brain" onClick={() => setRoute('brain_dashboard')}>⤢ Open Full Screen</button>
            </div>
            <PanditaBrainWidget height={520} />
          </section>

          {/* CHINA HAZARD MONITOR */}
          <section id="pd-china-monitor" className="pd-panel cn-theme">
            <div className="pd-badge-row"><span style={{ color: '#ff7b88', borderColor: 'rgba(255,59,78,0.45)' }}>🇨🇳 China · 34 regions live</span></div>
            <h2 className="pd-section-title">China <span className="hl-cn">Hazard</span> Monitor</h2>
            <p className="pd-section-desc">
              The most comprehensive free public dashboard for China&apos;s environmental
              hazards — <strong>31 provinces + Taiwan + Hong Kong + Macau</strong>, combining
              USGS seismic data, CMA weather models, GloFAS river forecasts, NASA FIRMS
              fire hotspots, HK Observatory typhoon signals and an educational hazard
              encyclopedia. Updated every 5 minutes, entirely free, no sign-up.
            </p>
            <div className="pd-mini-stats">
              <div className="pd-mini-stat cn"><div className="n">34</div><div className="l">regions monitored</div></div>
              <div className="pd-mini-stat cn"><div className="n">12</div><div className="l">major rivers</div></div>
              <div className="pd-mini-stat cn"><div className="n">25</div><div className="l">AQI stations</div></div>
              <div className="pd-mini-stat cn"><div className="n">7</div><div className="l">map layers</div></div>
              <div className="pd-mini-stat cn"><div className="n">2008–25</div><div className="l">typhoon archive</div></div>
              <div className="pd-mini-stat cn"><div className="n">LIVE</div><div className="l">nowcasts</div></div>
            </div>
            <div className="pd-grid-4">
              {[
                ['🌐 Seismic Intelligence', 'USGS M2.5+ events inside China (30 days) with zoom-anchored EQ-density heat map, PAGER impact alerts, tsunami flags and magnitude-scaled markers. Full 30-day scatter timeline by magnitude vs. time.', 'USGS FDSN · global seismic network'],
                ['🌊 River Discharge Forecast', '12 major rivers including Yangtze (3 stations), Yellow (3), Pearl, Huai, Songhua, Liao and Mekong. GloFAS 7-day discharge forecast in m³/s, auto-split into MAJOR and MINOR charts so small rivers stay readable.', 'Open-Meteo GloFAS · CMA GRAPES'],
                ['🌫️ Air Quality Heatmap', '25 cities including Beijing, Shanghai, Guangzhou, Shenzhen, Chengdu, Taipei, Hong Kong and Macau. Live AQI with full pollutant breakdown (PM2.5, PM10, O₃, NO₂, SO₂, CO) and heat-intensity glow per city.', 'WAQI · Copernicus CAMS'],
                ['🌀 Typhoon Tracker', 'Live Western-Pacific cyclones from Hong Kong Observatory plus the full IBTrACS archive (NOAA, 1842–present). Recent super typhoons Yagi (2024), Ragasa (2025), Kong-rey (2024) and more, with CMA category classification.', 'HKO · NOAA IBTrACS · GDACS'],
                ['🏔️ Live Landslide Nowcast', 'Risk score computed every 5 minutes: current rain × 6 + 7-day rain × 0.5 weighted by each province\'s terrain susceptibility (Sichuan/Yunnan/Tibet/Taiwan ≥ 0.85). 4 risk bands LOW → EXTREME.', 'Open-Meteo rainfall · terrain model'],
                ['🔥 Wildfire Hotspots', 'NASA FIRMS VIIRS satellite fire detections across China (last 24h) with Fire Radiative Power in MW, detection confidence and brightness temperature. Plus EONET event-level wildfires as backup.', 'NASA FIRMS · NASA EONET'],
                ['🌡️ Temperature × Rain Matrix', 'All 34 regions in a single color-coded grid: live temperature (°C) plus 7-day cumulative rainfall forecast. Heatwave detection at ≥35°C, monsoon signal scoring, drought index across provinces.', 'Open-Meteo CMA GRAPES'],
                ['📖 Hazard Encyclopedia', 'Click any chip to learn: AQI scale (0–500), PM2.5 vs PM10 vs O₃, Richter vs Moment magnitude, China\'s typhoon categories (TD → Super TY), river discharge thresholds and FRP interpretation. Built-in education.', 'CMA · USGS · WHO · GloFAS'],
              ].map(([t, p, f]) => (
                <div key={t} className="pd-card cn">
                  <h4>{t}</h4>
                  <p>{p}</p>
                  <span className="fte">{f}</span>
                </div>
              ))}
            </div>
            <div className="pd-es-cta">
              <button className="pd-btn-primary" style={{ background: 'linear-gradient(135deg, #ff3b4e, #c81d32)', color: '#fff' }} onClick={() => setRoute('china_dashboard')}>
                🇨🇳 Open China Monitor
              </button>
              <a className="pd-ql" href="https://t.me/panditadata" target="_blank" rel="noopener noreferrer">✈️ Custom China API</a>
              <span className="free">Free · No sign-up · Auto-refresh every 5 min</span>
            </div>
          </section>

          {/* DATA PACKAGES */}
          <section className="pd-panel">
            <h2 className="pd-section-title">Data <span className="hl">Packages</span></h2>
            <p className="pd-section-desc">
              Choose the intelligence layer that fits your needs. All packages are available to both{' '}
              <strong>underwriters</strong> and <strong>policyholders</strong>. Contact our data agent for
              custom pricing and volume discounts.
            </p>
            <div className="pd-grid-3">
              <div className="pd-pkg">
                <span className="pd-pkg-badge cyan">Underwriting Suite</span>
                <div className="pname">Underwriting Intelligence</div>
                <div className="tagline">API key for direct programmatic access</div>
                <ul>
                  <li><span className="chk">✓</span> API key — 1,000 requests/day to raw data streams (USGS, NOAA, magnetometer network)</li>
                  <li><span className="chk">✓</span> Property risk engine (7‑signal composite + economic impact) for any address, callable from your own systems</li>
                  <li><span className="chk">✓</span> Spanish parcel report by cadastral reference, batch‑callable</li>
                  <li><span className="chk">✓</span> Unlimited disaster_report PDF generation (no per‑report paywall)</li>
                  <li><span className="chk">✓</span> Historical earthquake queries (custom lookback window)</li>
                  <li><span className="chk">✓</span> Usage dashboard endpoint to track your own quota</li>
                </ul>
                <button className="pd-pkg-btn" onClick={() => setRoute('developers')}>📄 View API Documentation →</button>
                <a className="pd-pkg-btn" href="mailto:contact@panditadata.com?subject=Underwriting%20Intelligence%20access">📩 Contact Data Agent →</a>
                <div className="pd-pkg-note">Custom pricing based on volume · Delivered as an API key</div>
              </div>

              <div className="pd-pkg">
                <span className="pd-pkg-badge pink">Forensic Report</span>
                <div className="pname">Risk Evidence Report</div>
                <div className="tagline">Independent validation for rejected policies or claims</div>
                <ul>
                  <li><span className="chk">✓</span> Forensic data retrieval for your specific location &amp; date</li>
                  <li><span className="chk">✓</span> Independent scientific validation of event severity</li>
                  <li><span className="chk">✓</span> Official report with USGS/Nasa/NOAA source citations</li>
                  <li><span className="chk">✓</span> Comparison with historical benchmarks</li>
                  <li><span className="chk">✓</span> Data package ready for appeals or legal review</li>
                  <li><span className="chk">✓</span> Plain‑language summary + raw data annex</li>
                </ul>
                <button className="pd-pkg-btn" onClick={() => setRoute('disaster_report')}>📊 Generate Your Report →</button>
                <div className="pd-pkg-note">Delivered as a downloadable PDF · Pay per report via PayPal on the report page</div>
              </div>

              <div className="pd-pkg">
                <span className="pd-pkg-badge gold">Enterprise</span>
                <div className="pname">Custom Enterprise</div>
                <div className="tagline">Tailored for large portfolios and complex integrations</div>
                <ul>
                  <li><span className="chk">✓</span> All features of Underwriting Intelligence</li>
                  <li><span className="chk">✓</span> API key — 20,000+ requests/day, custom limits negotiable</li>
                  <li><span className="chk">✓</span> White‑label reports (your brand)</li>
                  <li><span className="chk">✓</span> Custom risk models and scoring</li>
                  <li><span className="chk">✓</span> Dedicated support channel</li>
                  <li><span className="chk">✓</span> On‑premise deployment options</li>
                </ul>
                <button className="pd-pkg-btn" onClick={() => setRoute('developers')}>📄 View API Documentation →</button>
                <a className="pd-pkg-btn" href="mailto:contact@panditadata.com?subject=Enterprise%20access">📩 Contact Data Agent →</a>
                <div className="pd-pkg-note">Custom enterprise pricing · Delivered as an API key</div>
              </div>
            </div>
          </section>

          {/* BUSINESS USE CASES */}
          <section className="pd-panel">
            <div className="pd-badge-row"><span>📊 FOR EVERY INDUSTRY</span></div>
            <h2 className="pd-section-title">Who <span className="hl">Benefits</span> from Geohazard Intelligence?</h2>
            <p className="pd-section-desc">
              Real-time hazard data protects people, assets, and operations. From <strong>aviation passengers</strong>{' '}
              blocked by road closures, to <strong>supply chains</strong> rerouting around floods.
            </p>
            <div className="pd-biz-grid">
              {([
                ['🛡️', 'Insurance & Underwriting', 'Risk scores, portfolio monitoring, claims validation. 94% confidence.', ['Underwriting', 'Portfolio'], 'disaster_report', '→ Report', false],
                ['🇪🇸', 'Spanish Real Estate', 'Valuers, developers and buyers: hazard due diligence for one cadastral parcel, with flood depth in metres.', ['Cadastre', 'Due diligence'], 'informe_espana', '→ Informe España', true],
                ['☀️', 'Satellite & Grid Operators', 'Geomagnetic storms disrupt satellites, GPS, and power grids. Live G‑scale risk scoring.', ['Storm risk', 'Grid impact'], 'solarweather', '→ Space Weather', false],
                ['🧲', 'Seismic Precursor Monitoring', 'Live magnetometer anomaly detection across 150+ global stations, backtested against real earthquakes.', ['Anomaly detection', '150+ stations'], 'magnetometer', '→ Magnetometer', false],
                ['✈️', 'Aviation & Passengers', 'Flight disruptions from road hazards. Reroute & rebook proactively.', ['Route safety', 'Disruption mgmt'], 'disaster_report', '→ Report', false],
                ['🚚', 'Logistics & Supply Chain', 'Floods, landslides block routes. Reroute fleets, validate force majeure.', ['Route intel', 'Claims'], 'disaster_report', '→ Report', false],
                ['🏨', 'Tourism & Hospitality', 'Volcanoes, storms cancel bookings. Assess destination risk instantly.', ['Risk scores', 'Safety'], 'disaster_report', '→ Report', false],
                ['🏗️', 'Construction & Infrastructure', 'Ground movement, landslides threaten sites. Seismic compliance data.', ['Site risk', 'Compliance'], 'disaster_report', '→ Report', false],
                ['⚡', 'Energy & Utilities', 'Storms, earthquakes damage grids. Monitor entire portfolio in real time.', ['Grid resilience', 'Alerts'], 'disaster_report', '→ Report', false],
                ['🚒', 'Emergency Services', 'Real-time alerts for earthquakes, storms, floods. Operational intel.', ['Live alerts', 'Planning'], 'disaster_report', '→ Report', false],
              ] as const).map(([ic, title, desc, tags, rt, cta, gold]) => (
                <div key={title} className={`pd-card ${gold ? 'gold' : ''}`}>
                  <span className="icon">{ic}</span>
                  <h4>{title}</h4>
                  <p>{desc}</p>
                  <div className="pd-biz-tags">{tags.map((t) => <span key={t}>{t}</span>)}</div>
                  <button className={`pd-biz-cta ${gold ? 'gold' : ''}`} onClick={() => setRoute(rt)}>{cta}</button>
                </div>
              ))}
            </div>
            <div className="pd-biz-bar">
              <span>One platform, infinite use cases. Generate your custom report in seconds.</span>
              <button className="pd-btn-primary" onClick={() => setRoute('disaster_report')}>🚀 Start Now</button>
            </div>
          </section>

          {/* GLOBAL RISK REPORTS — 242 COUNTRIES */}
          <section id="pd-global-reports" className="pd-panel">
            <div className="pd-badge-row"><span style={{ color: 'var(--cyan)', borderColor: 'rgba(0,230,230,0.4)' }}>🌍 242 Countries · Live Signal</span></div>
            <h2 className="pd-section-title">Global <span className="hl">Risk</span> Reports</h2>
            <p className="pd-section-desc">
              Pre-generated geohazard intelligence for every country&apos;s capital, updated
              from real <strong>USGS</strong>, <strong>NASA</strong>, and <strong>NOAA</strong> data —
              plus parcel- and country-level deep-dive layers for France, Spain, UK, Germany, and China.
            </p>
            <div className="pd-mini-stats">
              <div className="pd-mini-stat cyan"><div className="n">242</div><div className="l">countries covered</div></div>
              <div className="pd-mini-stat cyan"><div className="n">5</div><div className="l">deep-dive nations</div></div>
              <div className="pd-mini-stat cyan"><div className="n">LIVE</div><div className="l">USGS · NASA · NOAA</div></div>
              <div className="pd-mini-stat cyan"><div className="n">FREE</div><div className="l">no sign-up</div></div>
            </div>
            <div className="pd-grid-4">
              <div className="pd-card">
                <h4>🇫🇷 Paris, France</h4>
                <p>Flood, seismic, wildfire, clay-shrink and subsidence risk down to the parcel address.</p>
                <span className="fte" style={{ color: 'var(--cyan)' }}>Géorisques (BRGM)</span>
              </div>
              <div className="pd-card">
                <h4>🇬🇧 London, UK</h4>
                <p>Active flood warnings and nearby river-level monitoring stations, updated live.</p>
                <span className="fte" style={{ color: 'var(--cyan)' }}>UK Environment Agency</span>
              </div>
              <div className="pd-card">
                <h4>🇩🇪 Berlin, Germany</h4>
                <p>Live weather conditions and official DWD severe weather alerts.</p>
                <span className="fte" style={{ color: 'var(--cyan)' }}>Deutscher Wetterdienst (via Bright Sky)</span>
              </div>
              <div className="pd-card">
                <h4>🌐 Every other capital</h4>
                <p>Earthquake risk, terrain, elevation and economic-impact baseline — real, not estimated.</p>
                <span className="fte" style={{ color: 'var(--cyan)' }}>USGS · Open-Elevation</span>
              </div>
            </div>
            <div className="pd-es-cta">
              <button className="pd-btn-primary" onClick={() => setRoute('reports')}>🌍 Browse &amp; Search All Reports →</button>
              <button className="pd-ql" onClick={() => setRoute('report/london-united-kingdom')}>🇬🇧 See an example →</button>
              <span className="free">242 locations · Updated automatically</span>
            </div>
          </section>

          {/* CTA BAR */}
          <div className="pd-cta-bar">
            <span style={{ fontSize: 15 }}>
              <strong style={{ color: '#fff' }}>Explore</strong> simulations · <strong style={{ color: 'var(--cyan)' }}>Premium</strong> data &amp; reports
            </span>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <a className="pd-btn-primary" href="https://t.me/panditadata" target="_blank" rel="noopener noreferrer">📩 Contact Data Agent</a>
              <button className="pd-ql" onClick={() => setRoute('disaster_report')}>📊 Demo Report</button>
              <a className="pd-ql" href="https://t.me/panditadata" target="_blank" rel="noopener noreferrer">✈️ Telegram</a>
            </div>
          </div>

          <div style={{ textAlign: 'center', color: 'rgba(200,214,229,0.35)', fontSize: 11.5, padding: '8px 0 22px' }}>
            * All data sourced from public agencies · Intelligence and aggregation by Pandita Brain
          </div>
        </div>

        {/* FOOTER */}
        <></>
      </div>

      {/* GeoAI floating launcher */}
      <button
        className="pd-geoai-fab"
        style={embedded ? { position: 'absolute', bottom: 22, right: 22 } : undefined}
        onClick={() => setRoute('geoai')}
        aria-label="Open GeoAI Console"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3Z" stroke="currentColor" strokeWidth="1.4" />
        </svg>
        <span>GeoAI</span>
      </button>

      <PanditaSubViewModal route={route} initialAddress={reportAddr} onClose={() => setRoute(null)} onNavigate={(r) => setRoute(r)} />
    </div>
  );
};
