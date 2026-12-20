import { afterCommit } from '@/lib/afterCommit';
import React, { useEffect, useState } from 'react';
import { LeafletMap, type MapCircleItem } from '../common/LeafletMap';
import { findNearestWater, omFetchJson, searchPlaces } from '../../utils/geo';

export const PanditaDisasterReport: React.FC<{ initialAddress?: string; initialCoords?: { lat: number; lon: number } | null; autoRun?: boolean }> = ({
  initialAddress = '',
  initialCoords = null,
  autoRun = true,
}) => {
  const [address, setAddress] = useState(initialAddress || 'Tokyo, Japan');
  const [lookback, setLookback] = useState<'30' | '365' | '3650' | '10950'>('3650');
  const [policyVal, setPolicyVal] = useState('500000');
  const [mode, setMode] = useState<'underwriting' | 'forensic'>('underwriting');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [rep, setRep] = useState<any>(null);

  const generate = async (qOverride?: string, coordsOverride?: { lat: number; lon: number } | null) => {
    const q = (qOverride ?? address).trim();
    if (!q && !coordsOverride) return;
    setBusy(true); setErr(''); setRep(null);
    try {
      let lat: number, lon: number, label: string;
      if (coordsOverride) {
        lat = coordsOverride.lat;
        lon = coordsOverride.lon;
        label = q || `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
      } else {
        const found = await searchPlaces(q, { limit: 1 });
        if (!found.length) throw new Error('Location not found.');
        ({ lat, lon, label } = found[0]);
      }
      const days = Number(lookback);
      const start = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

      const [eqR, elR, wxR, kpR, waterR] = await Promise.allSettled([
        fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${lat}&longitude=${lon}&maxradiuskm=300&minmagnitude=4.0&starttime=${start}&limit=300&orderby=magnitude`).then((r) => r.json()),
        omFetchJson(`https://api.open-meteo.com/v1/elevation?latitude=${lat},${lat + 0.01},${lat - 0.01},${lat},${lat}&longitude=${lon},${lon},${lon},${lon + 0.01},${lon - 0.01}`),
        omFetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,wind_speed_10m,precipitation&daily=precipitation_sum,wind_speed_10m_max&forecast_days=7&timezone=UTC`),
        fetch('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json').then((r) => r.json()),
        findNearestWater(lat, lon, 5000),
      ]);

      const eqs = eqR.status === 'fulfilled' ? (eqR.value?.features || []) : [];
      const elArr: number[] = elR.status === 'fulfilled' ? (elR.value?.elevation || []) : [];
      const elev = elArr[0] ?? 0;
      let slope = 0;
      if (elArr.length >= 5) {
        const dzLat = Math.abs(elArr[1] - elArr[2]) / 2220;
        const dzLon = Math.abs(elArr[3] - elArr[4]) / (2220 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
        slope = Number(((Math.atan(Math.hypot(dzLat, dzLon)) * 180) / Math.PI).toFixed(1));
      }
      const wx = wxR.status === 'fulfilled' ? wxR.value : null;
      const kp = kpR.status === 'fulfilled' && Array.isArray(kpR.value) && kpR.value.length ? Number(kpR.value[kpR.value.length - 1].estimated_kp ?? 0) : 0;

      const waterDistM = waterR.status === 'fulfilled' ? waterR.value.distM : null;
      const waterType = waterR.status === 'fulfilled' ? waterR.value.type : '';

      const maxMag = eqs.reduce((m: number, f: any) => Math.max(m, Number(f.properties?.mag || 0)), 0);
      const eqScore = Math.min(98, Math.round(Math.log10(eqs.length + 1) * 26 + Math.max(0, maxMag - 4) * 13));
      const waterBonus = waterDistM === null ? 0 : waterDistM < 300 ? 30 : waterDistM < 1000 ? 18 : 8;
      const floodScore = Math.min(96, Math.max(8, Math.round((elev < 10 ? 58 : elev < 50 ? 36 : 16) + waterBonus - Math.min(14, slope))));
      const terrainScore = Math.min(95, Math.max(5, Math.round(slope * 4.5)));
      const rain7d = (wx?.daily?.precipitation_sum || []).reduce((a: number, b: number) => a + (b || 0), 0);
      const windMax = Math.max(0, ...(wx?.daily?.wind_speed_10m_max || [0]));
      const stormScore = Math.min(95, Math.round(rain7d * 0.6 + windMax * 0.8));
      const spaceScore = Math.min(95, Math.round((kp / 9) * 100));
      const composite = Math.round(eqScore * 0.35 + floodScore * 0.25 + terrainScore * 0.15 + stormScore * 0.15 + spaceScore * 0.1);

      const pv = Math.max(10000, Number(policyVal) || 500000);
      const eal = Math.round(pv * (composite / 100) * 0.0052);
      const p90 = Math.round(pv * (composite / 100) * 0.09);
      const p99 = Math.round(pv * (composite / 100) * 0.29);

      setRep({
        id: `PD-${Date.now().toString(36).toUpperCase()}`,
        generated: new Date().toISOString(),
        label, lat, lon, days, mode,
        eqs, maxMag, elev: Math.round(elev), slope, waterDistM, waterType,
        rain7d: +rain7d.toFixed(1), windMax: +windMax.toFixed(1), kp: +kp.toFixed(1),
        scores: { composite, eqScore, floodScore, terrainScore, stormScore, spaceScore },
        econ: { pv, eal, p90, p99 },
      });
    } catch (e: any) {
      setErr(e?.message || 'Generation failed');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => afterCommit(() => {
    if (initialAddress) setAddress(initialAddress);
    if (autoRun && (initialAddress || initialCoords)) {
      generate(initialAddress, initialCoords);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [initialAddress, initialCoords?.lat, initialCoords?.lon, autoRun]);

  const exportHtml = () => {
    if (!rep) return;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Pandita Report ${rep.id}</title><style>body{font-family:system-ui,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;color:#111}h1{border-bottom:2px solid #00a8a8;padding-bottom:8px}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #ccc;padding:8px;text-align:left;font-size:13px}th{background:#f2f6f8}</style></head><body><h1>Pandita Data — ${rep.mode === 'forensic' ? 'Forensic Risk Evidence Report' : 'Underwriting Geohazard Report'}</h1><p><b>Report ID:</b> ${rep.id} · <b>Generated:</b> ${rep.generated}</p><p><b>Location:</b> ${rep.label} (${rep.lat.toFixed(4)}, ${rep.lon.toFixed(4)})</p><h2>Composite Risk: ${rep.scores.composite}/100</h2><table><tr><th>Signal</th><th>Score</th><th>Key Metric</th></tr><tr><td>Seismic (USGS)</td><td>${rep.scores.eqScore}/100</td><td>${rep.eqs.length} events M≥4.0 in ${rep.days}d (max M${rep.maxMag.toFixed(1)})</td></tr><tr><td>Flood &amp; Hydro</td><td>${rep.scores.floodScore}/100</td><td>Elev ${rep.elev} m · Water: ${rep.waterDistM !== null ? rep.waterDistM + ' m (' + rep.waterType + ')' : 'none <5km'}</td></tr><tr><td>Terrain / Slope</td><td>${rep.scores.terrainScore}/100</td><td>Slope ${rep.slope}°</td></tr><tr><td>Severe Weather (7d)</td><td>${rep.scores.stormScore}/100</td><td>Rain ${rep.rain7d} mm · Max wind ${rep.windMax} km/h</td></tr><tr><td>Space Weather (NOAA)</td><td>${rep.scores.spaceScore}/100</td><td>Kp ${rep.kp}</td></tr></table><h2>Economic Impact (USD)</h2><p>Insured Value: $${rep.econ.pv.toLocaleString()} · Expected Annual Loss: $${rep.econ.eal.toLocaleString()} · P90: $${rep.econ.p90.toLocaleString()} · P99 (1-in-100 yr): $${rep.econ.p99.toLocaleString()}</p><h2>Top Recorded Earthquakes (Annex)</h2><table><tr><th>Time (UTC)</th><th>Mag</th><th>Depth</th><th>Place</th></tr>${rep.eqs.slice(0, 15).map((f: any) => `<tr><td>${new Date(f.properties.time).toISOString().slice(0,16)}</td><td>M${Number(f.properties.mag).toFixed(1)}</td><td>${f.geometry.coordinates[2]} km</td><td>${f.properties.place}</td></tr>`).join('')}</table><p style="font-size:11px;color:#555">Sources: USGS FDSN, Open-Meteo DEM & Forecast, OpenStreetMap Overpass, NOAA SWPC. Independent scientific retrieval for informational and evidentiary review.</p></body></html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pandita-report-${rep.id}.html`;
    a.click();
  };

  const markers: MapCircleItem[] = rep ? [
    ...rep.eqs.slice(0, 80).map((f: any) => ({
      id: f.id,
      lat: f.geometry.coordinates[1],
      lon: f.geometry.coordinates[0],
      radius: Math.max(3, (Number(f.properties.mag) - 3) * 3),
      color: '#ff0066',
      fillOpacity: 0.55,
      popupHtml: `<b>M${Number(f.properties.mag).toFixed(1)}</b> ${f.properties.place}`,
    })),
    { id: 'site', lat: rep.lat, lon: rep.lon, radius: 9, color: '#fff', fillColor: '#00e6e6', fillOpacity: 1, weight: 2.5, popupHtml: `<b>Target Asset</b><br/>${rep.label}` },
  ] : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="pd-pr-form">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <button className="pd-nav-btn" style={{ borderColor: mode === 'underwriting' ? '#00e6e6' : undefined }} onClick={() => setMode('underwriting')}>📋 Underwriting Risk Score</button>
          <button className="pd-nav-btn" style={{ borderColor: mode === 'forensic' ? '#ff0066' : undefined }} onClick={() => setMode('forensic')}>📜 Policyholder Forensic Evidence</button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input className="pd-pr-input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address, city, or landmark…" />
          <select value={lookback} onChange={(e) => setLookback(e.target.value as any)} style={{ background: '#040c16', color: '#fff', border: '1px solid rgba(0,230,230,0.35)', borderRadius: 8, padding: '0 10px' }}>
            <option value="30">30 days</option>
            <option value="365">1 year</option>
            <option value="3650">10 years</option>
            <option value="10950">30 years</option>
          </select>
          <input className="pd-pr-input" style={{ maxWidth: 150, minWidth: 120 }} type="number" value={policyVal} onChange={(e) => setPolicyVal(e.target.value)} placeholder="Policy USD" />
          <button className="pd-btn-primary" disabled={busy} onClick={() => generate()}>{busy ? '⏳ Retrieving…' : '📊 Generate Report'}</button>
        </div>
        {err && <div style={{ color: '#ff4d6d', fontSize: 12.5, marginTop: 8 }}>{err}</div>}
      </div>

      {rep && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: 13 }}>
              <strong style={{ color: '#00e6e6' }}>{rep.id}</strong> · {rep.label}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="pd-nav-btn accent" onClick={exportHtml}>↓ Download HTML Report</button>
              <button className="pd-nav-btn" onClick={() => window.print()}>🖨️ Print / Save PDF</button>
              <button className="pd-nav-btn" onClick={() => {
                const b = new Blob([JSON.stringify(rep, null, 2)], { type: 'application/json' });
                const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${rep.id}.json`; a.click();
              }}>↓ Raw JSON Annex</button>
            </div>
          </div>

          <div className="pd-mini-stats">
            <div className="pd-mini-stat cn"><div className="n">{rep.scores.composite}</div><div className="l">Composite /100</div></div>
            <div className="pd-mini-stat cyan"><div className="n">{rep.scores.eqScore}</div><div className="l">Seismic ({rep.eqs.length} EQ)</div></div>
            <div className="pd-mini-stat cyan"><div className="n">{rep.scores.floodScore}</div><div className="l">Flood ({rep.elev}m)</div></div>
            <div className="pd-mini-stat"><div className="n">{rep.scores.terrainScore}</div><div className="l">Slope ({rep.slope}°)</div></div>
            <div className="pd-mini-stat"><div className="n">{rep.scores.stormScore}</div><div className="l">Weather 7d</div></div>
            <div className="pd-mini-stat"><div className="n">${(rep.econ.eal / 1000).toFixed(1)}k</div><div className="l">Est. Annual Loss</div></div>
          </div>

          <LeafletMap
            center={[rep.lat, rep.lon]}
            zoom={6}
            height={300}
            basemap="topo"
            markers={markers}
            geoCircles={[{ lat: rep.lat, lon: rep.lon, radiusMeters: 300000, color: '#00e6e6', fillOpacity: 0.04, dashArray: '6 6' }]}
          />

          <div className="pd-grid-2">
            <div className="pd-card">
              <h4>💰 Economic Loss Matrix (USD)</h4>
              <p>
                Insured Property Value: <strong>${rep.econ.pv.toLocaleString()}</strong><br />
                Expected Annual Loss (EAL): <strong style={{ color: '#00e6e6' }}>${rep.econ.eal.toLocaleString()}</strong><br />
                P90 (1-in-10 yr): <strong style={{ color: '#ffaa00' }}>${rep.econ.p90.toLocaleString()}</strong><br />
                P99 (1-in-100 yr): <strong style={{ color: '#ff0066' }}>${rep.econ.p99.toLocaleString()}</strong><br />
                Nearest water (OSM): <strong>{rep.waterDistM !== null ? `${rep.waterDistM} m (${rep.waterType})` : 'None within 5 km'}</strong>
              </p>
            </div>
            <div className="pd-card">
              <h4>📋 Top Seismic Events (300 km · {rep.days}d)</h4>
              <div style={{ maxHeight: 160, overflowY: 'auto', fontSize: 11.5, display: 'grid', gap: 4 }}>
                {rep.eqs.slice(0, 12).map((f: any) => (
                  <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 3 }}>
                    <span><strong style={{ color: '#ffaa00' }}>M{Number(f.properties.mag).toFixed(1)}</strong> {f.properties.place}</span>
                    <span style={{ color: '#8fa3b8' }}>{new Date(f.properties.time).toISOString().slice(0, 10)}</span>
                  </div>
                ))}
                {!rep.eqs.length && <span>No M≥4.0 events recorded in this window.</span>}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
