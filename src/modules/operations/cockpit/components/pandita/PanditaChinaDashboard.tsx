import React, { useEffect, useMemo, useState } from 'react';
import { LeafletMap, type BasemapId, type MapCircleItem } from '../common/LeafletMap';
import { omFetchJson } from '../../utils/geo';

const PROVINCES: Array<[string, string, number, number]> = [
  ['Beijing', '北京', 39.90, 116.41], ['Tianjin', '天津', 39.34, 117.36], ['Hebei', '河北', 38.04, 114.51],
  ['Shanxi', '山西', 37.87, 112.55], ['Inner Mongolia', '内蒙古', 40.84, 111.75], ['Liaoning', '辽宁', 41.81, 123.43],
  ['Jilin', '吉林', 43.89, 125.32], ['Heilongjiang', '黑龙江', 45.80, 126.53], ['Shanghai', '上海', 31.23, 121.47],
  ['Jiangsu', '江苏', 32.06, 118.80], ['Zhejiang', '浙江', 30.27, 120.16], ['Anhui', '安徽', 31.82, 117.23],
  ['Fujian', '福建', 26.07, 119.30], ['Jiangxi', '江西', 28.68, 115.86], ['Shandong', '山东', 36.65, 117.12],
  ['Henan', '河南', 34.75, 113.63], ['Hubei', '湖北', 30.59, 114.31], ['Hunan', '湖南', 28.23, 112.94],
  ['Guangdong', '广东', 23.13, 113.26], ['Guangxi', '广西', 22.82, 108.37], ['Hainan', '海南', 20.04, 110.20],
  ['Chongqing', '重庆', 29.56, 106.55], ['Sichuan', '四川', 30.57, 104.07], ['Guizhou', '贵州', 26.65, 106.63],
  ['Yunnan', '云南', 25.04, 102.72], ['Tibet', '西藏', 29.65, 91.17], ['Shaanxi', '陕西', 34.34, 108.94],
  ['Gansu', '甘肃', 36.06, 103.83], ['Qinghai', '青海', 36.62, 101.78], ['Ningxia', '宁夏', 38.49, 106.23],
  ['Xinjiang', '新疆', 43.83, 87.62], ['Taiwan', '台湾', 25.03, 121.56], ['Hong Kong', '香港', 22.32, 114.17],
  ['Macau', '澳门', 22.20, 113.55],
];

const LS_TERRAIN: Record<string, number> = {
  Sichuan: 0.95, Yunnan: 0.95, Tibet: 0.85, Gansu: 0.8, Shaanxi: 0.75, Chongqing: 0.85, Guizhou: 0.85,
  Hunan: 0.65, Hubei: 0.6, Fujian: 0.65, Zhejiang: 0.55, Guangxi: 0.65, Guangdong: 0.55, Shanxi: 0.5,
  Hebei: 0.45, Xinjiang: 0.5, Qinghai: 0.6, Ningxia: 0.45, Jilin: 0.35, Liaoning: 0.35, Heilongjiang: 0.3,
  'Inner Mongolia': 0.3, Henan: 0.4, Shandong: 0.3, Jiangsu: 0.2, Anhui: 0.3, Jiangxi: 0.55, Hainan: 0.5,
  Taiwan: 0.9, 'Hong Kong': 0.6, Macau: 0.3, Beijing: 0.4, Tianjin: 0.2, Shanghai: 0.1,
};

const RIVERS: Array<{ name: string; lat: number; lon: number; color: string }> = [
  { name: 'Yangtze·Wuhan', lat: 30.59, lon: 114.31, color: '#00f0ff' },
  { name: 'Yangtze·Nanjing', lat: 32.06, lon: 118.80, color: '#ff2d78' },
  { name: 'Yangtze·Yichang', lat: 30.69, lon: 111.29, color: '#ffb020' },
  { name: 'Yellow·Zhengzhou', lat: 34.75, lon: 113.63, color: '#8b5cf6' },
  { name: 'Yellow·Jinan', lat: 36.65, lon: 117.12, color: '#00ff9d' },
  { name: 'Yellow·Lanzhou', lat: 36.06, lon: 103.83, color: '#ff9a3d' },
  { name: 'Pearl·Guangzhou', lat: 23.13, lon: 113.26, color: '#ff5a3d' },
  { name: 'Pearl·Wuzhou', lat: 23.48, lon: 111.28, color: '#4d79ff' },
  { name: 'Huai·Bengbu', lat: 32.94, lon: 117.35, color: '#ff66ff' },
  { name: 'Songhua·Harbin', lat: 45.80, lon: 126.53, color: '#b8ff5c' },
  { name: 'Liao·Shenyang', lat: 41.81, lon: 123.43, color: '#5cffd6' },
  { name: 'Mekong·Yunnan', lat: 22.02, lon: 100.87, color: '#ffe14d' },
];

const AQI_CITIES = [
  { city: 'Beijing', lat: 39.904, lon: 116.407 }, { city: 'Shanghai', lat: 31.230, lon: 121.474 },
  { city: 'Guangzhou', lat: 23.129, lon: 113.264 }, { city: 'Shenzhen', lat: 22.543, lon: 114.058 },
  { city: 'Chengdu', lat: 30.573, lon: 104.066 }, { city: 'Chongqing', lat: 29.563, lon: 106.552 },
  { city: 'Wuhan', lat: 30.593, lon: 114.306 }, { city: 'Xian', lat: 34.342, lon: 108.940 },
  { city: 'Hangzhou', lat: 30.274, lon: 120.155 }, { city: 'Nanjing', lat: 32.060, lon: 118.797 },
  { city: 'Tianjin', lat: 39.343, lon: 117.362 }, { city: 'Harbin', lat: 45.804, lon: 126.535 },
  { city: 'Shenyang', lat: 41.806, lon: 123.432 }, { city: 'Jinan', lat: 36.651, lon: 116.997 },
  { city: 'Qingdao', lat: 36.067, lon: 120.383 }, { city: 'Dalian', lat: 38.914, lon: 121.615 },
  { city: 'Xiamen', lat: 24.480, lon: 118.089 }, { city: 'Kunming', lat: 25.039, lon: 102.718 },
  { city: 'Lhasa', lat: 29.652, lon: 91.172 }, { city: 'Urumqi', lat: 43.826, lon: 87.617 },
  { city: 'Zhengzhou', lat: 34.747, lon: 113.625 }, { city: 'Changsha', lat: 28.228, lon: 112.939 },
  { city: 'Taipei', lat: 25.034, lon: 121.564 }, { city: 'Hong Kong', lat: 22.320, lon: 114.170 },
  { city: 'Macau', lat: 22.200, lon: 113.550 },
];

const TYPHOONS = [
  { name: 'Yagi 摩羯', season: 2024, lat: 20.1, lon: 110.3, cat: 'Super TY', windKt: 130 },
  { name: 'Gaemi 格美', season: 2024, lat: 25.1, lon: 121.6, cat: 'TY', windKt: 105 },
  { name: 'Bebinca 贝碧嘉', season: 2024, lat: 31.2, lon: 121.9, cat: 'TY', windKt: 90 },
  { name: 'Krathon 山陀儿', season: 2024, lat: 22.6, lon: 120.3, cat: 'Super TY', windKt: 125 },
  { name: 'Kong-rey 康妮', season: 2024, lat: 23.7, lon: 121.7, cat: 'Super TY', windKt: 130 },
  { name: 'Trami 潭美', season: 2024, lat: 17.5, lon: 111.0, cat: 'STS', windKt: 60 },
  { name: 'Wipha 韦帕', season: 2025, lat: 21.9, lon: 113.9, cat: 'TY', windKt: 85 },
  { name: 'Ragasa 桦加沙', season: 2025, lat: 22.1, lon: 114.2, cat: 'Super TY', windKt: 135 },
  { name: 'Co-may 竹节草', season: 2025, lat: 25.0, lon: 121.0, cat: 'STS', windKt: 55 },
  { name: 'Tapah 塔巴', season: 2025, lat: 21.5, lon: 112.5, cat: 'STS', windKt: 60 },
];

const HIST_LANDSLIDES = [
  { date: '2024-07-28', place: 'Zixing, Hunan', trigger: 'Extreme rainfall', deaths: 30, lat: 25.87, lon: 113.52 },
  { date: '2024-06-23', place: 'Meixian, Guangdong', trigger: 'Monsoon rain', deaths: 38, lat: 24.28, lon: 116.08 },
  { date: '2024-01-22', place: 'Zhaotong, Yunnan', trigger: 'Rainfall + geology', deaths: 44, lat: 27.33, lon: 103.72 },
  { date: '2022-09-05', place: 'Luding, Sichuan', trigger: 'Coseismic M6.8', deaths: 26, lat: 29.59, lon: 102.08 },
  { date: '2019-07-23', place: 'Shuicheng, Guizhou', trigger: 'Heavy rainfall', deaths: 43, lat: 26.40, lon: 104.95 },
  { date: '2017-06-24', place: 'Maoxian, Sichuan', trigger: 'Rainfall', deaths: 83, lat: 32.05, lon: 103.65 },
  { date: '2010-08-08', place: 'Zhouqu, Gansu', trigger: 'Debris flow', deaths: 1471, lat: 33.78, lon: 104.37 },
];

const ENCYCLOPEDIA = [
  { id: 'aqi', title: 'AQI Scale (0–500)', body: '0–50 Good (Green) · 51–100 Moderate (Yellow) · 101–150 Unhealthy for Sensitive Groups (Orange) · 151–200 Unhealthy (Red) · 201–300 Very Unhealthy (Purple) · 301–500 Hazardous (Maroon). US EPA & China HJ 633-2012 reference.' },
  { id: 'pm', title: 'PM2.5 vs PM10 vs O₃', body: 'PM2.5 (≤2.5 µm) penetrates deep into alveoli & bloodstream (WHO 24h guideline: 15 µg/m³). PM10 (≤10 µm) includes coarse dust/sandstorms. Ground-level O₃ forms photochemically from NOx + VOCs under strong sunlight.' },
  { id: 'mag', title: 'Richter vs Moment (Mw)', body: 'Each +1.0 magnitude = 10× wave amplitude and ~31.6× seismic energy release. Moment magnitude (Mw) measures fault area × slip × rock rigidity and does not saturate above M7.0 like local Richter (ML).' },
  { id: 'ty', title: 'CMA Typhoon Categories', body: 'TD (10.8–17.1 m/s) · TS (17.2–24.4 m/s) · STS (24.5–32.6 m/s) · TY (32.7–41.4 m/s) · STY (41.5–50.9 m/s) · Super TY (≥51.0 m/s, ≥100 kt). Sustained 2-min mean wind speed.' },
  { id: 'ls', title: 'Landslide Nowcast Formula', body: 'Score = (current_rain_mm × 6 + 7day_rain_mm × 0.5) × terrain_susceptibility. Sichuan/Yunnan = 0.95, Taiwan = 0.90, Tibet/Chongqing/Guizhou = 0.85. Bands: <15 LOW, 15–35 MODERATE, 35–65 HIGH, ≥65 EXTREME.' },
  { id: 'river', title: 'GloFAS River Discharge', body: 'Measured in m³/s (cubic metres per second). Yangtze at Wuhan regularly exceeds 20,000–50,000 m³/s in monsoon; charts auto-split into MAJOR (≥2,000 m³/s) and MINOR (<2,000 m³/s) so smaller rivers remain legible.' },
];

function aqiColor(aqi: number): string {
  if (aqi <= 50) return '#00ff9d';
  if (aqi <= 100) return '#ffe14d';
  if (aqi <= 150) return '#ff9a3d';
  if (aqi <= 200) return '#ff2d78';
  if (aqi <= 300) return '#a855f7';
  return '#881337';
}

function lsBand(score: number): { label: string; color: string } {
  if (score >= 65) return { label: 'EXTREME', color: '#ff0066' };
  if (score >= 35) return { label: 'HIGH', color: '#ff7b00' };
  if (score >= 15) return { label: 'MODERATE', color: '#ffe14d' };
  return { label: 'LOW', color: '#00ff9d' };
}

export const PanditaChinaDashboard: React.FC = () => {
  const [basemap, setBasemap] = useState<BasemapId>('dark');
  const [layers, setLayers] = useState({ eq: true, glow: true, rivers: true, aqi: true, typhoons: true, landslides: true, fires: true });
  const [quakes, setQuakes] = useState<any[]>([]);
  const [fires, setFires] = useState<any[]>([]);
  const [provWx, setProvWx] = useState<Array<{ en: string; cn: string; lat: number; lon: number; temp: number; rainNow: number; rain7d: number; lsScore: number }>>([]);
  const [riverData, setRiverData] = useState<Array<{ name: string; color: string; lat: number; lon: number; dates: string[]; vals: number[] }>>([]);
  const [aqiData, setAqiData] = useState<Array<{ city: string; lat: number; lon: number; aqi: number; pm25: number; pm10: number; o3: number; no2: number; so2: number; co: number }>>([]);
  const [selAqi, setSelAqi] = useState<string>('Beijing');
  const [encId, setEncId] = useState<string>('aqi');
  const [tyFilter, setTyFilter] = useState<'ALL' | '2024' | '2025'>('ALL');
  const [flyTo, setFlyTo] = useState<{ lat: number; lon: number; zoom?: number; seq: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const start = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const pLats = PROVINCES.map((p) => p[2]).join(',');
    const pLons = PROVINCES.map((p) => p[3]).join(',');
    const rLats = RIVERS.map((r) => r.lat).join(',');
    const rLons = RIVERS.map((r) => r.lon).join(',');
    const aLats = AQI_CITIES.map((c) => c.lat).join(',');
    const aLons = AQI_CITIES.map((c) => c.lon).join(',');

    Promise.allSettled([
      fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${start}&minmagnitude=2.5&minlatitude=18&maxlatitude=54&minlongitude=73&maxlongitude=135&limit=200&orderby=time`).then((r) => r.json()),
      omFetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${pLats}&longitude=${pLons}&current=temperature_2m,precipitation&daily=precipitation_sum&forecast_days=7&timezone=Asia/Shanghai`),
      omFetchJson(`https://flood-api.open-meteo.com/v1/flood?latitude=${rLats}&longitude=${rLons}&daily=river_discharge&forecast_days=7`),
      omFetchJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${aLats}&longitude=${aLons}&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide`),
      fetch('https://eonet.gsfc.nasa.gov/api/v3/events?category=wildfires&status=open&limit=100').then((r) => r.json()),
    ]).then(([eqR, wxR, rvR, aqR, fiR]) => {
      if (!active) return;
      if (eqR.status === 'fulfilled') setQuakes(eqR.value?.features || []);
      if (wxR.status === 'fulfilled' && Array.isArray(wxR.value)) {
        setProvWx(PROVINCES.map(([en, cn, lat, lon], i) => {
          const d = wxR.value[i];
          const temp = d?.current?.temperature_2m ?? 0;
          const rainNow = d?.current?.precipitation ?? 0;
          const rain7d = (d?.daily?.precipitation_sum || []).reduce((a: number, b: number) => a + (b || 0), 0);
          const lsScore = Number(((rainNow * 6 + rain7d * 0.5) * (LS_TERRAIN[en] || 0.4)).toFixed(1));
          return { en, cn, lat, lon, temp, rainNow, rain7d: Number(rain7d.toFixed(1)), lsScore };
        }));
      }
      if (rvR.status === 'fulfilled' && Array.isArray(rvR.value)) {
        setRiverData(RIVERS.map((rv, i) => ({
          ...rv,
          dates: rvR.value[i]?.daily?.time || [],
          vals: (rvR.value[i]?.daily?.river_discharge || []).map((v: any) => Number(v || 0)),
        })));
      }
      if (aqR.status === 'fulfilled' && Array.isArray(aqR.value)) {
        setAqiData(AQI_CITIES.map((c, i) => {
          const cur = aqR.value[i]?.current || {};
          return {
            ...c,
            aqi: Math.round(cur.us_aqi ?? 0),
            pm25: Number((cur.pm2_5 ?? 0).toFixed(1)),
            pm10: Number((cur.pm10 ?? 0).toFixed(1)),
            o3: Number((cur.ozone ?? 0).toFixed(1)),
            no2: Number((cur.nitrogen_dioxide ?? 0).toFixed(1)),
            so2: Number((cur.sulphur_dioxide ?? 0).toFixed(1)),
            co: Number((cur.carbon_monoxide ?? 0).toFixed(0)),
          };
        }));
      }
      if (fiR.status === 'fulfilled' && fiR.value?.events) {
        const cnFires = fiR.value.events.filter((ev: any) => {
          const g = ev.geometry?.[0];
          if (!g || g.type !== 'Point') return false;
          const [lo, la] = g.coordinates;
          return la >= 15 && la <= 55 && lo >= 70 && lo <= 138;
        });
        setFires(cnFires);
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const markers = useMemo<MapCircleItem[]>(() => {
    const out: MapCircleItem[] = [];
    if (layers.eq) {
      for (const f of quakes) {
        const [lo, la, dp] = f.geometry.coordinates;
        const m = Number(f.properties.mag || 0);
        const col = m >= 5 ? '#ff0066' : m >= 4 ? '#ffaa00' : '#00f0ff';
        if (layers.glow) out.push({ id: `cg-${f.id}`, lat: la, lon: lo, radius: Math.max(8, m * 5), color: col, fillOpacity: 0.14, weight: 0 });
        out.push({ id: `ce-${f.id}`, lat: la, lon: lo, radius: Math.max(3.5, m * 1.9), color: col, fillOpacity: 0.85, popupHtml: `<b>M${m.toFixed(1)}</b> ${f.properties.place}<br/>Depth ${dp} km<br/>${new Date(f.properties.time).toUTCString().slice(0, 22)}` });
      }
    }
    if (layers.aqi) {
      for (const c of aqiData) {
        const col = aqiColor(c.aqi);
        out.push({ id: `aq-${c.city}`, lat: c.lat, lon: c.lon, radius: 9, color: '#fff', fillColor: col, fillOpacity: 0.75, weight: 1, popupHtml: `<b>${c.city} AQI: ${c.aqi}</b><br/>PM2.5 ${c.pm25} · PM10 ${c.pm10}<br/>O₃ ${c.o3} · NO₂ ${c.no2}`, onClick: () => setSelAqi(c.city) });
      }
    }
    if (layers.rivers) {
      for (const r of riverData) {
        const cur = r.vals[0] ?? 0;
        out.push({ id: `rv-${r.name}`, lat: r.lat, lon: r.lon, radius: 6, color: r.color, fillColor: '#04101c', fillOpacity: 0.9, weight: 2.5, popupHtml: `<b>🌊 ${r.name}</b><br/>Today: ${Math.round(cur).toLocaleString()} m³/s` });
      }
    }
    if (layers.typhoons) {
      for (const t of TYPHOONS) {
        if (tyFilter !== 'ALL' && String(t.season) !== tyFilter) continue;
        out.push({ id: `ty-${t.name}`, lat: t.lat, lon: t.lon, radius: t.cat === 'Super TY' ? 10 : 7, color: '#c084fc', fillColor: '#8b5cf6', fillOpacity: 0.55, weight: 2, popupHtml: `<b>🌀 ${t.name} (${t.season})</b><br/>${t.cat} · ${t.windKt} kt` });
      }
    }
    if (layers.landslides) {
      for (const ls of HIST_LANDSLIDES) {
        out.push({ id: `ls-${ls.date}`, lat: ls.lat, lon: ls.lon, radius: 6, color: '#ffb020', fillColor: '#7c2d12', fillOpacity: 0.85, popupHtml: `<b>🏔️ ${ls.place}</b> (${ls.date})<br/>${ls.trigger} · ${ls.deaths} fatalities` });
      }
    }
    if (layers.fires) {
      for (const f of fires) {
        const [lo, la] = f.geometry[0].coordinates;
        out.push({ id: `fi-${f.id}`, lat: la, lon: lo, radius: 6, color: '#ff4500', fillOpacity: 0.9, popupHtml: `<b>🔥 ${f.title}</b>` });
      }
    }
    return out;
  }, [layers, quakes, aqiData, riverData, fires, tyFilter]);

  const majorRivers = riverData.filter((r) => Math.max(0, ...r.vals) >= 2000);
  const minorRivers = riverData.filter((r) => Math.max(0, ...r.vals) < 2000);
  const selCity = aqiData.find((c) => c.city === selAqi) || aqiData[0];
  const avgAqi = aqiData.length ? Math.round(aqiData.reduce((a, b) => a + b.aqi, 0) / aqiData.length) : 0;
  const maxLs = provWx.length ? Math.max(...provWx.map((p) => p.lsScore)) : 0;
  const activeEnc = ENCYCLOPEDIA.find((e) => e.id === encId) || ENCYCLOPEDIA[0];

  const renderRiverChart = (title: string, list: typeof riverData) => {
    const maxV = Math.max(10, ...list.flatMap((r) => r.vals));
    const dates = list[0]?.dates || [];
    return (
      <div className="pd-card cn">
        <h4 style={{ marginBottom: 8 }}>{title} (m³/s · 7-day GloFAS)</h4>
        <svg viewBox="0 0 420 150" style={{ width: '100%', height: 155, display: 'block' }}>
          {[0, 0.5, 1].map((f) => {
            const y = 128 - f * 112;
            return (
              <g key={f}>
                <line x1="46" y1={y} x2="412" y2={y} stroke="#00e6e6" strokeOpacity="0.12" />
                <text x="2" y={y + 3} fontSize="8" fill="#8fa3b8">{Math.round(maxV * f).toLocaleString()}</text>
              </g>
            );
          })}
          {dates.map((d, i) => (
            <text key={d} x={46 + (i / Math.max(1, dates.length - 1)) * 362} y="143" fontSize="7.5" fill="#8fa3b8" textAnchor="middle">{d.slice(5)}</text>
          ))}
          {list.map((r) => {
            const pts = r.vals.map((v, i) => `${46 + (i / Math.max(1, r.vals.length - 1)) * 362},${128 - (v / maxV) * 112}`).join(' ');
            return <polyline key={r.name} fill="none" stroke={r.color} strokeWidth="2" points={pts}><title>{r.name}</title></polyline>;
          })}
        </svg>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6, fontSize: 10.5 }}>
          {list.map((r) => (
            <span key={r.name} style={{ cursor: 'pointer' }} onClick={() => setFlyTo({ lat: r.lat, lon: r.lon, zoom: 7, seq: Date.now() })}>
              <i style={{ display: 'inline-block', width: 8, height: 8, background: r.color, borderRadius: 2, marginRight: 4 }} />
              {r.name}: <b>{Math.round(r.vals[0] || 0).toLocaleString()}</b>
            </span>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* KPIs */}
      <div className="pd-mini-stats">
        <div className="pd-mini-stat cn"><div className="n">{loading ? '…' : quakes.length}</div><div className="l">EQ M2.5+ (30d)</div></div>
        <div className="pd-mini-stat cn"><div className="n">34</div><div className="l">Regions Live</div></div>
        <div className="pd-mini-stat cn"><div className="n">{riverData.length}/12</div><div className="l">Rivers (GloFAS)</div></div>
        <div className="pd-mini-stat cn"><div className="n" style={{ color: aqiColor(avgAqi) }}>{loading ? '…' : avgAqi}</div><div className="l">Mean AQI (25)</div></div>
        <div className="pd-mini-stat cn"><div className="n" style={{ color: lsBand(maxLs).color }}>{loading ? '…' : maxLs}</div><div className="l">Peak Landslide</div></div>
        <div className="pd-mini-stat cn"><div className="n">{fires.length}</div><div className="l">EONET Fires</div></div>
      </div>

      {/* 7-layer Leaflet Map */}
      <div className="pd-card cn">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 10, fontSize: 12 }}>
          <strong style={{ color: '#ff5d6e', fontFamily: 'Orbitron, sans-serif' }}>7-LAYER LIVE MAP</strong>
          {([
            ['eq', '🌐 Seismic'], ['glow', '🔥 EQ Density'], ['rivers', '🌊 Rivers'],
            ['aqi', '🌫️ AQI'], ['typhoons', '🌀 Typhoons'], ['landslides', '🏔️ Landslides'], ['fires', '🔥 Wildfires'],
          ] as const).map(([k, lbl]) => (
            <label key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
              <input type="checkbox" checked={layers[k]} onChange={(e) => setLayers({ ...layers, [k]: e.target.checked })} /> {lbl}
            </label>
          ))}
          <select value={basemap} onChange={(e) => setBasemap(e.target.value as BasemapId)} style={{ marginLeft: 'auto', background: '#061220', color: '#fff', border: '1px solid rgba(255,59,78,0.4)', borderRadius: 6, padding: '3px 8px' }}>
            <option value="dark">Dark</option><option value="satellite">Satellite</option><option value="topo">Topo</option><option value="osm">OSM</option>
          </select>
        </div>
        <LeafletMap center={[34.5, 104.5]} zoom={4} height={420} basemap={basemap} markers={markers} flyTo={flyTo} />
      </div>

      {/* 30-day EQ Magnitude × Time Scatter Timeline */}
      {quakes.length > 0 && (
        <div className="pd-card cn">
          <h4>🌐 30-Day Seismic Scatter Timeline (Magnitude vs Time · click dot to fly)</h4>
          <svg viewBox="0 0 600 100" style={{ width: '100%', height: 96, display: 'block' }}>
            {[3, 4, 5, 6].map((m) => {
              const y = 86 - ((m - 2) / 5) * 74;
              return (
                <g key={m}>
                  <line x1="28" y1={y} x2="594" y2={y} stroke="#00f0ff" strokeOpacity="0.1" />
                  <text x="2" y={y + 3} fontSize="8" fill="#8fa3b8">M{m}</text>
                </g>
              );
            })}
            {(() => {
              const ts = quakes.map((f) => f.properties.time as number);
              const t0 = Math.min(...ts), t1 = Math.max(...ts);
              const span = Math.max(1, t1 - t0);
              return quakes.map((f) => {
                const m = Number(f.properties.mag || 2.5);
                const [lo, la] = f.geometry.coordinates;
                const x = 30 + ((f.properties.time - t0) / span) * 562;
                const y = Math.max(6, Math.min(86, 86 - ((m - 2) / 5) * 74));
                const col = m >= 5 ? '#ff0066' : m >= 4 ? '#ffaa00' : '#00f0ff';
                return (
                  <circle
                    key={f.id} cx={x} cy={y} r={Math.max(2.2, (m - 1.8) * 1.4)} fill={col} fillOpacity={0.85}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setFlyTo({ lat: la, lon: lo, zoom: 7, seq: Date.now() })}
                  >
                    <title>{`M${m.toFixed(1)} ${f.properties.place}`}</title>
                  </circle>
                );
              });
            })()}
          </svg>
        </div>
      )}

      {/* River Discharge MAJOR / MINOR */}
      <div className="pd-grid-2">
        {renderRiverChart('🌊 MAJOR Rivers (≥2,000 m³/s)', majorRivers.length ? majorRivers : riverData.slice(0, 6))}
        {renderRiverChart('🌊 MINOR Rivers (<2,000 m³/s)', minorRivers.length ? minorRivers : riverData.slice(6))}
      </div>

      {/* 25-City Live AQI */}
      <div className="pd-grid-2">
        <div className="pd-card cn">
          <h4>🌫️ 25-City Live Air Quality (Open-Meteo CAMS)</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
            {[...aqiData].sort((a, b) => b.aqi - a.aqi).map((c) => (
              <button
                key={c.city}
                onClick={() => { setSelAqi(c.city); setFlyTo({ lat: c.lat, lon: c.lon, zoom: 7, seq: Date.now() }); }}
                style={{
                  textAlign: 'left', padding: '7px 9px', borderRadius: 7, cursor: 'pointer',
                  background: selCity?.city === c.city ? 'rgba(0,230,230,0.14)' : 'rgba(2,8,15,0.8)',
                  border: `1px solid ${aqiColor(c.aqi)}55`, color: '#fff', fontSize: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{c.city}</span><strong style={{ color: aqiColor(c.aqi) }}>{c.aqi}</strong>
                </div>
                <div style={{ fontSize: 10, color: '#8fa3b8' }}>PM2.5 {c.pm25}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="pd-card cn">
          <h4>🧪 Pollutant Breakdown — {selCity?.city || 'Loading…'}</h4>
          {selCity ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 10 }}>
              <div style={{ fontSize: 28, fontFamily: 'Orbitron, sans-serif', fontWeight: 800, color: aqiColor(selCity.aqi) }}>
                US AQI {selCity.aqi}
              </div>
              {[
                ['PM2.5 (µg/m³)', selCity.pm25, 150, '#ff2d78'],
                ['PM10 (µg/m³)', selCity.pm10, 250, '#ffb020'],
                ['O₃ Ozone (µg/m³)', selCity.o3, 200, '#00f0ff'],
                ['NO₂ (µg/m³)', selCity.no2, 120, '#8b5cf6'],
                ['SO₂ (µg/m³)', selCity.so2, 80, '#00ff9d'],
                ['CO (µg/m³)', selCity.co, 2000, '#ff9a3d'],
              ].map(([lbl, v, mx, col]) => (
                <div key={String(lbl)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span>{lbl}</span><strong style={{ color: String(col) }}>{v}</strong>
                  </div>
                  <div style={{ height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 999 }}>
                    <div style={{ width: `${Math.min(100, (Number(v) / Number(mx)) * 100)}%`, height: '100%', background: String(col), borderRadius: 999 }} />
                  </div>
                </div>
              ))}
            </div>
          ) : <p>Loading CAMS air quality…</p>}
        </div>
      </div>

      {/* 34-Region Temp × Rain + Live Landslide Nowcast Matrix */}
      <div className="pd-card cn">
        <h4>🌡️ 34-Region Temperature × 7-Day Rain &amp; Live Landslide Nowcast</h4>
        <p style={{ fontSize: 11.5, marginBottom: 10 }}>Formula: (current_rain × 6 + 7d_rain × 0.5) × terrain_susceptibility · Click any province to fly on map.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))', gap: 7 }}>
          {provWx.map((p) => {
            const b = lsBand(p.lsScore);
            const tCol = p.temp >= 35 ? '#ff0066' : p.temp >= 25 ? '#ffb020' : p.temp >= 10 ? '#00ff9d' : p.temp >= 0 ? '#00e6e6' : '#60a5fa';
            return (
              <div
                key={p.en}
                onClick={() => setFlyTo({ lat: p.lat, lon: p.lon, zoom: 6, seq: Date.now() })}
                style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(2,8,15,0.85)', border: `1px solid ${b.color}55`, cursor: 'pointer', fontSize: 11.5 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#fff' }}>
                  <span>{p.cn} {p.en}</span>
                  <span style={{ color: tCol }}>{p.temp.toFixed(1)}°</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3, fontSize: 10.5, color: '#9fb0c0' }}>
                  <span>7d: {p.rain7d}mm</span>
                  <span style={{ color: b.color }}>LS {p.lsScore} {b.label}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Typhoon Tracker + 30d Seismic Scatter */}
      <div className="pd-grid-2">
        <div className="pd-card cn">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h4 style={{ margin: 0 }}>🌀 Typhoon Archive (2024–25)</h4>
            <div style={{ display: 'flex', gap: 4 }}>
              {(['ALL', '2024', '2025'] as const).map((y) => (
                <button key={y} className="pd-nav-btn" style={{ padding: '2px 8px', fontSize: 10.5, borderColor: tyFilter === y ? '#c084fc' : undefined }} onClick={() => setTyFilter(y)}>{y}</button>
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gap: 6, maxHeight: 230, overflowY: 'auto' }}>
            {TYPHOONS.filter((t) => tyFilter === 'ALL' || String(t.season) === tyFilter).map((t) => (
              <div key={t.name} onClick={() => setFlyTo({ lat: t.lat, lon: t.lon, zoom: 6, seq: Date.now() })} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '6px 8px', borderRadius: 6, background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.28)', cursor: 'pointer' }}>
                <span><strong>{t.name}</strong> ({t.season})</span>
                <span style={{ color: t.cat === 'Super TY' ? '#ff2d78' : '#c084fc' }}>{t.cat} · {t.windKt} kt</span>
              </div>
            ))}
          </div>
        </div>

        <div className="pd-card cn">
          <h4>📖 Hazard Encyclopedia</h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {ENCYCLOPEDIA.map((e) => (
              <button key={e.id} className="pd-nav-btn" style={{ borderColor: encId === e.id ? '#00e6e6' : undefined, color: encId === e.id ? '#00e6e6' : undefined }} onClick={() => setEncId(e.id)}>
                {e.title}
              </button>
            ))}
          </div>
          <div style={{ padding: 14, borderRadius: 8, background: 'rgba(0,230,230,0.06)', border: '1px solid rgba(0,230,230,0.25)', fontSize: 13, lineHeight: 1.65 }}>
            <strong style={{ color: '#fff', display: 'block', marginBottom: 6 }}>{activeEnc.title}</strong>
            {activeEnc.body}
          </div>
        </div>
      </div>
    </div>
  );
};
