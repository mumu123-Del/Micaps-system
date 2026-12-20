import React, { useState } from 'react';
import { PanditaBrainWidget } from './PanditaBrainWidget';
import { PanditaChinaDashboard } from './PanditaChinaDashboard';
import { PanditaJapanDashboard } from './PanditaJapanDashboard';
import { PanditaSolarWeather } from './PanditaSolarWeather';
import { PanditaMagnetometer } from './PanditaMagnetometer';
import { PanditaEuropeMonitor } from './PanditaEuropeMonitor';
import { PanditaSpainReport } from './PanditaSpainReport';
import { PanditaDisasterReport } from './PanditaDisasterReport';
import { PanditaGlobalReports } from './PanditaGlobalReports';
import { PanditaExplore } from './PanditaExplore';
import { geocodeSearch } from '../../data/geo';

export type PanditaRoute =
  | null
  | 'brain_dashboard'
  | 'china_dashboard'
  | 'informe_espana'
  | 'disaster_report'
  | 'city_reports'
  | 'geohazard-live'
  | 'japan_dashboard'
  | 'free_report'
  | 'europe_drought_map'
  | 'explore'
  | 'learn'
  | 'reports'
  | 'developers'
  | 'solarweather'
  | 'magnetometer'
  | 'geoai'
  | 'cyberblog'
  | 'shop'
  | 'report/london-united-kingdom';

const ROUTE_META: Record<Exclude<PanditaRoute, null>, { title: string; subtitle: string }> = {
  brain_dashboard: { title: '🧠 Pandita Brain Dashboard', subtitle: 'Real-time GeoHazard BI Engine · 7-Signal Composite (USGS · NASA · NOAA · GloFAS)' },
  china_dashboard: { title: '🇨🇳 China Hazard Monitor — 34 Regions', subtitle: '31 Provinces + Taiwan + Hong Kong + Macau · 7-Layer Live Map · 12 Rivers · 25 AQI Cities' },
  informe_espana: { title: '🇪🇸 Informe España — Cadastral Parcel Report', subtitle: 'Flood T10–T500 · NCSE-02 Seismic · Terrain & Clays · ERA5 Climate Normals' },
  disaster_report: { title: '📊 Geohazard & Forensic Disaster Report', subtitle: 'Underwriting Risk Scoring & Policyholder Evidence Report Generator (HTML/PDF/JSON)' },
  city_reports: { title: '🌍 City Risk Reports', subtitle: 'Live hazard intelligence for any city on Earth' },
  'geohazard-live': { title: '🚨 Geohazards Live Alerts', subtitle: 'Real-time seismic, volcanic, wildfire, flood & storm feed' },
  japan_dashboard: { title: '🗾 Japan Hazard Dashboard', subtitle: 'Live JMA P2PQuake (Shindo) · USGS · Nankai Trough · Marine Buoys · Volcanoes' },
  free_report: { title: '🌍 Free Risk Snapshot', subtitle: 'Instant live geohazard snapshot for any address worldwide' },
  europe_drought_map: { title: '🌍 Europe Hazard Monitor', subtitle: 'Live Drought · Fire · Flood · Landslide across 26 European cities & 8 rivers' },
  explore: { title: '► Simulation Command Center', subtitle: 'Interactive 3D EQ Globe · 30d Time-Lapse · P/S Wave Lab · Flood Hydrograph' },
  learn: { title: '📖 Learn — Hazard Encyclopedia & Calculators', subtitle: 'Seismic energy comparator, EF/G-scale/Shindo/Return-period reference' },
  reports: { title: '🌍 Global Risk Reports (242 Countries)', subtitle: 'Live-computed capital & city reports with Géorisques (FR) & DWD (DE) deep-dives' },
  developers: { title: '📄 Pandita Data API Console', subtitle: 'Interactive live endpoint playground & documentation' },
  solarweather: { title: '☀️ Solar Command Center', subtitle: 'Live NOAA SWPC R/S/G scales · RTSW Solar Wind · IMF Bz · GOES X-Ray · Aurora Maps' },
  magnetometer: { title: '🧲 Global Magnetometer Network', subtitle: 'Live GOES-19 6h waveform · σ-anomaly detector · INTERMAGNET × USGS correlation' },
  geoai: { title: '🌐 GeoAI Live Console', subtitle: 'Natural-language assistant that executes real USGS / Open-Meteo / NOAA queries' },
  cyberblog: { title: '📝 Pandita Cyberblog', subtitle: 'Technical briefings on geohazard intelligence & real-time telemetry' },
  shop: { title: '🛒 Pandita Data Shop', subtitle: 'API keys, forensic PDF packages & custom enterprise plans' },
  'report/london-united-kingdom': { title: '🇬🇧 London, United Kingdom — Live Risk Report', subtitle: 'Live seismic, elevation, Thames discharge & weather baseline' },
};

export const GeoAiConsole: React.FC = () => {
  const [msgs, setMsgs] = useState<Array<{ u: boolean; t: string }>>([
    { u: false, t: 'GeoAI Live Console ready. I execute REAL API queries. Try:\n• "risk in Tokyo"\n• "earthquakes near Istanbul"\n• "solar weather now"\n• "AQI Beijing"\n• "weather in Madrid"' },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const runQuery = async (raw: string) => {
    const q = raw.trim();
    if (!q || busy) return;
    setInput('');
    setMsgs((p) => [...p, { u: true, t: q }]);
    setBusy(true);
    try {
      const s = q.toLowerCase();
      if (/solar|kp|aurora|geomag|space|bz|flare/.test(s)) {
        const [kpR, scR, wR] = await Promise.all([
          fetch('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json').then((r) => r.json()),
          fetch('https://services.swpc.noaa.gov/products/noaa-scales.json').then((r) => r.json()),
          fetch('https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json').then((r) => r.json()),
        ]);
        const kp = kpR[kpR.length - 1]?.estimated_kp ?? kpR[kpR.length - 1]?.kp_index;
        const sc = scR?.['0'];
        const wind = wR.find((x: any) => x.active && x.proton_speed) || wR[0];
        setMsgs((p) => [...p, { u: false, t: `☀️ LIVE NOAA SWPC:\n• Planetary Kp: ${Number(kp).toFixed(2)}\n• NOAA Scales: R${sc?.R?.Scale} (${sc?.R?.Text}) · S${sc?.S?.Scale} (${sc?.S?.Text}) · G${sc?.G?.Scale} (${sc?.G?.Text})\n• Solar Wind: ${Math.round(wind?.proton_speed || 0)} km/s · Density ${wind?.proton_density ?? '—'} p/cm³` }]);
      } else {
        // Extract place name
        const place = q.replace(/^(risk|earthquake|earthquakes|quake|aqi|air quality|weather|flood|check|in|near|for|at|of|now|请查|查询)\s+/gi, '').replace(/\b(risk|earthquakes?|aqi|weather|flood|now|in|near)\b/gi, '').trim() || 'Tokyo';
        const geo = await geocodeSearch(place, 1);
        if (!geo?.length) {
          setMsgs((p) => [...p, { u: false, t: `Could not locate "${place}". Try specifying a city and country, e.g. "risk in San Francisco, USA".` }]);
        } else {
          const lat = parseFloat(geo[0].lat), lon = parseFloat(geo[0].lon);
          const name = geo[0].display_name.split(',').slice(0, 3).join(', ');
          const start = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
          const [eq, wx, aq, el] = await Promise.all([
            fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${lat}&longitude=${lon}&maxradiuskm=300&minmagnitude=3.5&starttime=${start}&limit=50&orderby=magnitude`).then((r) => r.json()),
            fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&daily=precipitation_sum&forecast_days=7`).then((r) => r.json()),
            fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5,pm10,ozone`).then((r) => r.json()),
            fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`).then((r) => r.json()),
          ]);
          const eqs = eq?.features || [];
          const top = eqs[0];
          const rain7 = (wx?.daily?.precipitation_sum || []).reduce((a: number, b: number) => a + (b || 0), 0);
          setMsgs((p) => [...p, {
            u: false,
            t: `📍 ${name} (${lat.toFixed(3)}, ${lon.toFixed(3)})\n• Elevation: ${Math.round(el?.elevation?.[0] ?? 0)} m\n• Weather now: ${wx?.current?.temperature_2m ?? '—'}°C · RH ${wx?.current?.relative_humidity_2m ?? '—'}% · Wind ${wx?.current?.wind_speed_10m ?? '—'} km/h · 7d Rain ${rain7.toFixed(1)} mm\n• Air Quality: US AQI ${aq?.current?.us_aqi ?? '—'} (PM2.5 ${aq?.current?.pm2_5 ?? '—'} µg/m³, O₃ ${aq?.current?.ozone ?? '—'})\n• Seismic (1 yr, 300 km, M≥3.5): ${eqs.length} events${top ? ` · Peak M${Number(top.properties.mag).toFixed(1)} (${top.properties.place})` : ''}`,
          }]);
        }
      }
    } catch (err: any) {
      setMsgs((p) => [...p, { u: false, t: `Query error: ${err?.message || 'network failure'}` }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '66vh' }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {['risk in Tokyo', 'earthquakes near Istanbul', 'solar weather now', 'AQI Beijing', 'risk in Santiago, Chile'].map((s) => (
          <button key={s} className="pd-nav-btn" style={{ fontSize: 11 }} onClick={() => runQuery(s)}>{s}</button>
        ))}
      </div>
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 12 }}>
        {msgs.map((m, i) => (
          <pre key={i} style={{
            margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'Share Tech Mono, monospace',
            alignSelf: m.u ? 'flex-end' : 'flex-start', maxWidth: '86%', padding: '10px 14px', borderRadius: 10,
            background: m.u ? 'rgba(0,230,230,0.16)' : 'rgba(255,255,255,0.05)',
            border: `1px solid ${m.u ? 'rgba(0,230,230,0.45)' : 'rgba(255,255,255,0.12)'}`, fontSize: 13, lineHeight: 1.55,
          }}>{m.t}</pre>
        ))}
        {busy && <div style={{ fontSize: 12, color: '#00e6e6' }}>⏳ Querying live USGS / Open-Meteo / NOAA endpoints…</div>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); runQuery(input); }} style={{ display: 'flex', gap: 8 }}>
        <input className="pd-pr-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about any city, earthquake, AQI, or solar weather…" />
        <button type="submit" className="pd-btn-primary" disabled={busy}>Run</button>
      </form>
    </div>
  );
};

const DevConsole: React.FC = () => {
  const [out, setOut] = useState<string>('Click "Try Live" on any endpoint to execute a real request.');
  const [busy, setBusy] = useState(false);
  const endpoints = [
    ['GET USGS M2.5+ (24h)', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', 'Live global seismic GeoJSON feed.'],
    ['GET NOAA SWPC Scales', 'https://services.swpc.noaa.gov/products/noaa-scales.json', 'Current & 3-day R/S/G space weather scales.'],
    ['GET GOES-19 Magnetometer', 'https://services.swpc.noaa.gov/json/goes/primary/magnetometers-6-hour.json', '6-hour 1-min geomagnetic vector (Hp/He/Hn).'],
    ['GET GloFAS River Discharge', 'https://flood-api.open-meteo.com/v1/flood?latitude=30.59&longitude=114.31&daily=river_discharge&forecast_days=7', '7-day Yangtze (Wuhan) discharge forecast in m³/s.'],
    ['GET Géorisques GASPAR (FR)', 'https://georisques.gouv.fr/api/v1/gaspar/risques?latlon=2.3522,48.8566&rayon=1000', 'Official French parcel/commune hazard register (Paris).'],
    ['GET NASA EONET Open Events', 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=5', 'Active wildfires, volcanoes, storms & floods.'],
  ] as const;

  const test = async (url: string) => {
    setBusy(true);
    try {
      const r = await fetch(url);
      const j = await r.json();
      setOut(JSON.stringify(j, null, 2).slice(0, 4000));
    } catch (e: any) {
      setOut(`Error: ${e?.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pd-grid-2">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {endpoints.map(([name, url, desc]) => (
          <div key={name} className="pd-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <div style={{ color: '#00e6e6', fontWeight: 700, fontSize: 13 }}>{name}</div>
              <div style={{ fontSize: 11.5, color: '#9fb0c0' }}>{desc}</div>
            </div>
            <button className="pd-nav-btn accent" onClick={() => test(url)}>▶ Try Live</button>
          </div>
        ))}
      </div>
      <div className="pd-card">
        <h4>{busy ? '⏳ Fetching…' : 'Live JSON Response'}</h4>
        <pre style={{ margin: 0, maxHeight: 420, overflow: 'auto', fontSize: 11, background: '#02060c', padding: 10, borderRadius: 6, color: '#00ff9d' }}>{out}</pre>
      </div>
    </div>
  );
};

export const PanditaSubViewModal: React.FC<{ route: PanditaRoute; initialAddress?: string; onClose: () => void; onNavigate: (r: PanditaRoute) => void }> = ({ route, initialAddress, onClose, onNavigate }) => {
  if (!route) return null;
  const meta = ROUTE_META[route];

  return (
    <div className="pd-modal-backdrop" onClick={onClose}>
      <div className="pd-modal" style={{ width: 'min(1320px, 100%)', maxHeight: '92vh' }} onClick={(e) => e.stopPropagation()}>
        <div className="pd-modal-head">
          <div>
            <div style={{ fontFamily: 'Orbitron, sans-serif', fontWeight: 800, color: '#fff', fontSize: 15 }}>{meta.title}</div>
            <div style={{ fontSize: 11.5, color: 'rgba(200,214,229,0.7)' }}>{meta.subtitle}</div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="pd-nav-btn" onClick={() => onNavigate('brain_dashboard')}>🧠 Brain</button>
            <button className="pd-nav-btn cn" onClick={() => onNavigate('china_dashboard')}>🇨🇳 China</button>
            <button className="pd-nav-btn japan" onClick={() => onNavigate('japan_dashboard')}>🗾 Japan</button>
            <button className="pd-nav-btn es" onClick={() => onNavigate('informe_espana')}>🇪🇸 España</button>
            <button className="pd-nav-btn" onClick={() => onNavigate('solarweather')}>☀️ Solar</button>
            <button className="pd-nav-btn" onClick={() => onNavigate('explore')}>► 3D Sims</button>
            <button className="pd-nav-btn accent" onClick={onClose}>✕ Close</button>
          </div>
        </div>

        <div className="pd-modal-body">
          {(route === 'brain_dashboard' || route === 'geohazard-live') && <PanditaBrainWidget height={580} />}
          {route === 'china_dashboard' && <PanditaChinaDashboard />}
          {route === 'japan_dashboard' && <PanditaJapanDashboard />}
          {route === 'solarweather' && <PanditaSolarWeather />}
          {route === 'magnetometer' && <PanditaMagnetometer />}
          {route === 'europe_drought_map' && <PanditaEuropeMonitor />}
          {route === 'informe_espana' && <PanditaSpainReport />}
          {(route === 'disaster_report' || route === 'free_report') && <PanditaDisasterReport initialAddress={initialAddress} />}
          {(route === 'reports' || route === 'city_reports') && <PanditaGlobalReports />}
          {route === 'report/london-united-kingdom' && <PanditaGlobalReports initialCity="London" />}
          {route === 'explore' && <PanditaExplore initialTab="globe" />}
          {route === 'learn' && <PanditaExplore initialTab="learn" />}
          {route === 'developers' && <DevConsole />}
          {route === 'geoai' && <GeoAiConsole />}
          {route === 'cyberblog' && (
            <div className="pd-grid-3">
              {[
                ['7-Signal Composite Methodology', 'How Pandita Brain combines USGS FDSN, NASA EONET/FIRMS, NOAA SWPC Kp, GOES-19 magnetometers, GloFAS discharge, and DEM slope into a 0–100 index refreshed every 5 minutes.', 'brain_dashboard'],
                ['China Landslide Nowcasting', 'Validating (rain_now × 6 + rain_7d × 0.5) × terrain_susceptibility against historical Sichuan, Yunnan, Hunan, and Gansu debris flows.', 'china_dashboard'],
                ['Southward IMF Bz & Grid Risk', 'Why negative Bz GSM combined with >500 km/s solar wind drives geomagnetic reconnection, aurora expansion, and GIC exposure.', 'solarweather'],
              ].map(([t, d, r]) => (
                <div key={t} className="pd-card">
                  <h4>{t}</h4><p>{d}</p>
                  <button className="pd-biz-cta" onClick={() => onNavigate(r as PanditaRoute)}>→ Open Live Tool</button>
                </div>
              ))}
            </div>
          )}
          {route === 'shop' && (
            <div className="pd-grid-3">
              <div className="pd-pkg">
                <span className="pd-pkg-badge cyan">API Key</span>
                <div className="pname">Underwriting Suite</div>
                <div className="tagline">1,000 req/day · Batch risk &amp; PDF</div>
                <button className="pd-pkg-btn" onClick={() => onNavigate('developers')}>▶ Test API Live</button>
              </div>
              <div className="pd-pkg">
                <span className="pd-pkg-badge pink">Per-Report</span>
                <div className="pname">Forensic Evidence PDF</div>
                <div className="tagline">Instant scientific validation &amp; annex</div>
                <button className="pd-pkg-btn" onClick={() => onNavigate('disaster_report')}>📊 Generate Now (Free)</button>
              </div>
              <div className="pd-pkg">
                <span className="pd-pkg-badge gold">Enterprise</span>
                <div className="pname">Custom Portfolio</div>
                <div className="tagline">20,000+ req/day · White-label · On-prem</div>
                <a className="pd-pkg-btn" href="mailto:contact@panditadata.com?subject=Enterprise%20access">📩 Contact Agent</a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
