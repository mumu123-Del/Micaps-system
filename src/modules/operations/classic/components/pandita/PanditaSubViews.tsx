import { afterCommit } from '@/lib/afterCommit';
import React, { useEffect, useState } from 'react';
import { PanditaBrainWidget } from './PanditaBrainWidget';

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

const ROUTE_META: Record<Exclude<PanditaRoute, null>, { title: string; subtitle: string; path: string }> = {
  brain_dashboard: { title: '🧠 Pandita Brain Dashboard', subtitle: 'Real-time GeoHazard BI Engine · 7-Signal Composite', path: '/brain_dashboard' },
  china_dashboard: { title: '🇨🇳 China Hazard Monitor — 34 Regions', subtitle: '31 Provinces + Taiwan + Hong Kong + Macau · Live USGS / GloFAS / WAQI / FIRMS', path: '/china_dashboard' },
  informe_espana: { title: '🇪🇸 Informe España — Cadastral Parcel Report', subtitle: '40+ metrics · SNCZI Flood Depth · NCSE-02 Seismic · IGME Terrain · AEMET', path: '/informe_espana' },
  disaster_report: { title: '📊 Geohazard & Forensic Disaster Report', subtitle: 'Underwriting Risk Scoring & Policyholder Evidence Reports', path: '/disaster_report' },
  city_reports: { title: '🌍 City Risk Reports', subtitle: 'Pre-generated hazard intelligence for major cities worldwide', path: '/city_reports' },
  'geohazard-live': { title: '🚨 Geohazards Live Alerts', subtitle: 'Real-time seismic, volcanic, wildfire & storm notifications', path: '/geohazard-live' },
  japan_dashboard: { title: '🗾 Japan Hazard Dashboard', subtitle: 'Seismic, tsunami, volcanic & typhoon monitoring for Japan', path: '/japan_dashboard' },
  free_report: { title: '🌍 Free Risk Snapshot', subtitle: 'Instant geohazard snapshot for any coordinate worldwide', path: '/free_report' },
  europe_drought_map: { title: '🌍 Europe Hazard Monitor', subtitle: 'Drought · Fire · Flood · Landslide live European map', path: '/europe_drought_map' },
  explore: { title: '► Explore 30+ 3D Simulations', subtitle: 'Interactive real-time Earth & space hazard simulations', path: '/explore' },
  learn: { title: '📖 Learn — Hazard Encyclopedia', subtitle: 'Guides on seismic scales, flood return periods, AQI & space weather', path: '/learn' },
  reports: { title: '🌍 Global Risk Reports (242 Countries)', subtitle: 'Search every country capital · Live USGS, NASA & NOAA baselines', path: '/reports' },
  developers: { title: '📄 Pandita Data API Documentation', subtitle: 'Programmatic access to raw data streams, property risk & Spanish parcels', path: '/developers' },
  solarweather: { title: '☀️ Space Weather & Solar Monitor', subtitle: 'NOAA SWPC live Kp index, G-scale geomagnetic storm risk & grid impact', path: '/solarweather' },
  magnetometer: { title: '🧲 Global Magnetometer Network', subtitle: '150+ stations · Live seismic precursor anomaly detection', path: '/magnetometer' },
  geoai: { title: '🌐 GeoAI Console', subtitle: 'Interactive natural-language geohazard intelligence assistant', path: '/geoai' },
  cyberblog: { title: '📝 Pandita Cyberblog', subtitle: 'Research notes on geohazards, underwriting & AI modeling', path: '/cyberblog' },
  shop: { title: '🛒 Pandita Data Shop', subtitle: 'Reports, datasets and intelligence subscriptions', path: '/shop' },
  'report/london-united-kingdom': { title: '🇬🇧 London, United Kingdom — Risk Report', subtitle: 'UK Environment Agency active flood warnings & river stations', path: '/report/london-united-kingdom' },
};

const CHINA_34 = [
  '北京 Beijing', '天津 Tianjin', '河北 Hebei', '山西 Shanxi', '内蒙古 Inner Mongolia',
  '辽宁 Liaoning', '吉林 Jilin', '黑龙江 Heilongjiang', '上海 Shanghai', '江苏 Jiangsu',
  '浙江 Zhejiang', '安徽 Anhui', '福建 Fujian', '江西 Jiangxi', '山东 Shandong',
  '河南 Henan', '湖北 Hubei', '湖南 Hunan', '广东 Guangdong', '广西 Guangxi',
  '海南 Hainan', '重庆 Chongqing', '四川 Sichuan', '贵州 Guizhou', '云南 Yunnan',
  '西藏 Tibet', '陕西 Shaanxi', '甘肃 Gansu', '青海 Qinghai', '宁夏 Ningxia',
  '新疆 Xinjiang', '台湾 Taiwan', '香港 Hong Kong', '澳门 Macau',
];

const SAMPLE_COUNTRIES = [
  '🇫🇷 Paris, France', '🇬🇧 London, United Kingdom', '🇩🇪 Berlin, Germany', '🇪🇸 Madrid, Spain',
  '🇨🇳 Beijing, China', '🇯🇵 Tokyo, Japan', '🇺🇸 Washington D.C., USA', '🇮🇹 Rome, Italy',
  '🇧🇷 Brasília, Brazil', '🇦🇷 Buenos Aires, Argentina', '🇦🇺 Canberra, Australia', '🇳🇿 Wellington, New Zealand',
  '🇮🇳 New Delhi, India', '🇮🇩 Jakarta, Indonesia', '🇵🇭 Manila, Philippines', '🇲🇽 Mexico City, Mexico',
  '🇹🇷 Ankara, Türkiye', '🇨🇱 Santiago, Chile', '🇵🇪 Lima, Peru', '🇨🇦 Ottawa, Canada',
  '🇰🇷 Seoul, South Korea', '🇹🇭 Bangkok, Thailand', '🇻🇳 Hanoi, Vietnam', '🇿🇦 Pretoria, South Africa',
];

export const PanditaSubViewModal: React.FC<{ route: PanditaRoute; onClose: () => void }> = ({ route, onClose }) => {
  const [viewMode, setViewMode] = useState<'interactive' | 'live'>('interactive');
  const [cnQuakes, setCnQuakes] = useState<any[]>([]);
  const [countryQ, setCountryQ] = useState('');
  const [geoMsgs, setGeoMsgs] = useState<Array<{ u: boolean; t: string }>>([
    { u: false, t: 'GeoAI Console online. Ask about seismic risk, flood return periods (T10–T500), NOAA Kp space weather, China 34-region monitoring, or Spanish cadastral reports.' },
  ]);
  const [geoInput, setGeoInput] = useState('');

  useEffect(() => afterCommit(() => {
    setViewMode('interactive');
    if (route === 'china_dashboard') {
      fetch('https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minmagnitude=2.5&minlatitude=18&maxlatitude=54&minlongitude=73&maxlongitude=135&limit=15&orderby=time')
        .then((r) => r.json())
        .then((d) => setCnQuakes(d?.features || []))
        .catch(() => {});
    }
  }), [route]);

  if (!route) return null;
  const meta = ROUTE_META[route];
  const extUrl = `https://panditadata.com${meta.path}`;

  const sendGeo = (e: React.FormEvent) => {
    e.preventDefault();
    const q = geoInput.trim();
    if (!q) return;
    setGeoInput('');
    let ans = 'Pandita Brain aggregates 7 live signals (USGS seismic, NASA FIRMS wildfire, NOAA weather & space, GloFAS river discharge, volcanic, magnetometer anomalies, and terrain slope) refreshed every 5 minutes.';
    if (/spain|espa|parcel|cadast/i.test(q)) ans = 'Informe España delivers 40+ parcel-level metrics using 7 official sources: SNCZI flood depth (T10–T500), IGN NCSE-02 seismic acceleration, IGME 1:50,000 expansive clays/karst, and AEMET 30-year climate normals.';
    else if (/china|34|typhoon|yangtze|中国/i.test(q)) ans = 'China Hazard Monitor tracks all 34 regions (31 provinces + Taiwan + Hong Kong + Macau), 12 major rivers (GloFAS 7-day m³/s), 25 AQI cities, HKO/IBTrACS typhoons, NASA FIRMS VIIRS hotspots, and live landslide nowcasts (rain×6 + 7d_rain×0.5 weighted by terrain susceptibility).';
    else if (/api|key|developer/i.test(q)) ans = 'Underwriting Intelligence includes 1,000 req/day API access (Enterprise: 20,000+/day) covering raw USGS/NOAA/magnetometer streams, /api/property-risk-assessment, batch Spanish parcel lookups, and unlimited disaster_report PDF generation.';
    else if (/solar|kp|geomag|space/i.test(q)) ans = 'Space Weather tracks NOAA SWPC planetary Kp index (G1–G5 scale) for satellite drag, GPS scintillation, HF radio blackouts, and power-grid GIC exposure.';
    setGeoMsgs((prev) => [...prev, { u: true, t: q }, { u: false, t: ans }]);
  };

  return (
    <div className="pd-modal-backdrop" onClick={onClose}>
      <div className="pd-modal" onClick={(e) => e.stopPropagation()}>
        <div className="pd-modal-head">
          <div>
            <div style={{ fontFamily: 'Orbitron, sans-serif', fontWeight: 800, color: '#fff', fontSize: 15 }}>{meta.title}</div>
            <div style={{ fontSize: 11.5, color: 'rgba(200,214,229,0.7)' }}>{meta.subtitle}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="pd-nav-btn" onClick={() => setViewMode(viewMode === 'interactive' ? 'live' : 'interactive')}>
              {viewMode === 'interactive' ? '🌐 Load Live panditadata.com' : '⚡ Built-in View'}
            </button>
            <a className="pd-nav-btn accent" href={extUrl} target="_blank" rel="noopener noreferrer">↗ Open Original</a>
            <button className="pd-nav-btn" onClick={onClose}>✕ Close</button>
          </div>
        </div>

        <div className="pd-modal-body">
          {viewMode === 'live' ? (
            <iframe
              src={extUrl}
              title={meta.title}
              style={{ width: '100%', height: '72vh', border: '1px solid rgba(0,230,230,0.25)', borderRadius: 8, background: '#020508' }}
            />
          ) : route === 'brain_dashboard' || route === 'geohazard-live' ? (
            <PanditaBrainWidget height={540} />
          ) : route === 'china_dashboard' ? (
            <div>
              <div className="pd-mini-stats">
                {[['34', 'regions'], ['12', 'major rivers'], ['25', 'AQI stations'], ['7', 'map layers'], ['2008–25', 'typhoon archive'], ['LIVE', 'nowcasts']].map(([n, l]) => (
                  <div key={l} className="pd-mini-stat cn"><div className="n">{n}</div><div className="l">{l}</div></div>
                ))}
              </div>
              <h4 style={{ color: '#ff5d6e', fontFamily: 'Orbitron, sans-serif', margin: '10px 0' }}>34 Monitored Regions (31 Provinces + Taiwan + Hong Kong + Macau)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8, marginBottom: 20 }}>
                {CHINA_34.map((r, i) => {
                  const high = /Sichuan|Yunnan|Tibet|Taiwan|Xinjiang|Qinghai/.test(r);
                  return (
                    <div key={r} style={{ padding: '8px 10px', borderRadius: 8, border: `1px solid ${high ? 'rgba(255,59,78,0.45)' : 'rgba(0,230,230,0.2)'}`, background: 'rgba(2,8,15,0.8)', fontSize: 12 }}>
                      <div style={{ color: '#fff', fontWeight: 700 }}>{r}</div>
                      <div style={{ fontSize: 10.5, color: high ? '#ff8b97' : '#00ff9d' }}>
                        Terrain: {high ? '0.88 HIGH' : `${(0.25 + (i % 5) * 0.1).toFixed(2)} MOD`}
                      </div>
                    </div>
                  );
                })}
              </div>
              <h4 style={{ color: '#00e6e6', fontFamily: 'Orbitron, sans-serif', margin: '10px 0' }}>Live USGS M2.5+ Events in China Region</h4>
              <div style={{ display: 'grid', gap: 6 }}>
                {cnQuakes.length ? cnQuakes.map((f: any) => (
                  <div key={f.id} style={{ padding: '8px 12px', borderRadius: 7, background: 'rgba(255,59,78,0.06)', border: '1px solid rgba(255,59,78,0.25)', fontSize: 12.5, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <span><strong style={{ color: '#ffaa00' }}>M{Number(f.properties.mag).toFixed(1)}</strong> · {f.properties.place}</span>
                    <span style={{ color: 'rgba(200,214,229,0.65)' }}>{new Date(f.properties.time).toISOString().slice(0, 16).replace('T', ' ')} UTC</span>
                  </div>
                )) : <div style={{ fontSize: 13, color: 'rgba(200,214,229,0.65)' }}>Loading live USGS seismic events…</div>}
              </div>
            </div>
          ) : route === 'developers' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="pd-card">
                <h4>Authentication</h4>
                <p>Pass your API key via <code>X-API-Key: pd_live_...</code> header. Underwriting Intelligence: 1,000 req/day. Enterprise: 20,000+ req/day.</p>
              </div>
              {[
                ['GET /api/property-risk-assessment', '7-signal composite earthquake, flood, slope, nearest-water & economic impact for any lat/lon or address.'],
                ['GET /api/informe-espana?ref={catastro}', 'Spanish cadastral parcel report (40+ metrics, SNCZI T10–T500, NCSE-02, IGME, AEMET). Batch-callable.'],
                ['GET /api/earthquakes/history', 'Custom lookback window seismic catalogue powered by USGS FDSN.'],
                ['POST /api/disaster-report/pdf', 'Generate forensic or underwriting PDF evidence report with official citations.'],
                ['GET /api/usage', 'Track your daily API quota and remaining credits.'],
              ].map(([ep, desc]) => (
                <div key={ep} className="pd-card">
                  <div style={{ color: '#00e6e6', fontWeight: 700, fontSize: 13.5, marginBottom: 4 }}>{ep}</div>
                  <p style={{ margin: 0 }}>{desc}</p>
                </div>
              ))}
            </div>
          ) : route === 'reports' || route === 'city_reports' ? (
            <div>
              <input
                className="pd-pr-input"
                style={{ width: '100%', marginBottom: 14 }}
                placeholder="Search 242 countries & capitals (e.g. London, Paris, Tokyo, Beijing)…"
                value={countryQ}
                onChange={(e) => setCountryQ(e.target.value)}
              />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                {SAMPLE_COUNTRIES.filter((c) => c.toLowerCase().includes(countryQ.toLowerCase())).map((c) => (
                  <a
                    key={c}
                    className="pd-card"
                    href="https://panditadata.com/reports"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <h4 style={{ marginBottom: 4 }}>{c}</h4>
                    <span className="status">● LIVE · USGS · NASA · NOAA →</span>
                  </a>
                ))}
              </div>
            </div>
          ) : route === 'geoai' ? (
            <div style={{ display: 'flex', flexDirection: 'column', height: '62vh' }}>
              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 12 }}>
                {geoMsgs.map((m, i) => (
                  <div key={i} style={{
                    alignSelf: m.u ? 'flex-end' : 'flex-start',
                    maxWidth: '82%',
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: m.u ? 'rgba(0,230,230,0.16)' : 'rgba(255,255,255,0.05)',
                    border: `1px solid ${m.u ? 'rgba(0,230,230,0.45)' : 'rgba(255,255,255,0.12)'}`,
                    fontSize: 13.5,
                  }}>
                    {m.t}
                  </div>
                ))}
              </div>
              <form onSubmit={sendGeo} style={{ display: 'flex', gap: 8 }}>
                <input className="pd-pr-input" value={geoInput} onChange={(e) => setGeoInput(e.target.value)} placeholder="Ask GeoAI about hazards, Spain parcels, China monitor, API…" />
                <button type="submit" className="pd-btn-primary">Send</button>
              </form>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '24px 12px' }}>
              <p style={{ fontSize: 15, marginBottom: 16 }}>{meta.subtitle}</p>
              <iframe
                src={extUrl}
                title={meta.title}
                style={{ width: '100%', height: '62vh', border: '1px solid rgba(0,230,230,0.28)', borderRadius: 10, background: '#020508' }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
