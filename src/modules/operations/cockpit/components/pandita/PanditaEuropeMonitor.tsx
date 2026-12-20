import React, { useEffect, useMemo, useState } from 'react';
import { LeafletMap, type MapCircleItem } from '../common/LeafletMap';
import { omFetchJson } from '../../utils/geo';

const EU_CITIES: Array<[string, number, number, number]> = [
  ['Madrid', 40.42, -3.70, 0.3], ['Barcelona', 41.39, 2.17, 0.4], ['Lisbon', 38.72, -9.14, 0.35],
  ['Paris', 48.86, 2.35, 0.2], ['Marseille', 43.30, 5.37, 0.45], ['London', 51.51, -0.13, 0.15],
  ['Dublin', 53.35, -6.26, 0.2], ['Brussels', 50.85, 4.35, 0.15], ['Amsterdam', 52.37, 4.90, 0.05],
  ['Berlin', 52.52, 13.40, 0.15], ['Munich', 48.14, 11.58, 0.55], ['Zurich', 47.37, 8.54, 0.85],
  ['Vienna', 48.21, 16.37, 0.5], ['Rome', 41.90, 12.50, 0.5], ['Milan', 45.46, 9.19, 0.6],
  ['Naples', 40.85, 14.27, 0.65], ['Prague', 50.08, 14.44, 0.35], ['Warsaw', 52.23, 21.01, 0.15],
  ['Budapest', 47.50, 19.04, 0.3], ['Bucharest', 44.43, 26.10, 0.4], ['Athens', 37.98, 23.73, 0.6],
  ['Sofia', 42.70, 23.32, 0.6], ['Zagreb', 45.81, 15.98, 0.5], ['Stockholm', 59.33, 18.07, 0.25],
  ['Oslo', 59.91, 10.75, 0.7], ['Copenhagen', 55.68, 12.57, 0.1],
];

const EU_RIVERS = [
  { n: 'Danube · Vienna', lat: 48.21, lon: 16.37 },
  { n: 'Rhine · Cologne', lat: 50.94, lon: 6.96 },
  { n: 'Seine · Paris', lat: 48.86, lon: 2.35 },
  { n: 'Thames · London', lat: 51.50, lon: -0.12 },
  { n: 'Po · Ferrara', lat: 44.84, lon: 11.62 },
  { n: 'Elbe · Dresden', lat: 51.05, lon: 13.74 },
  { n: 'Ebro · Zaragoza', lat: 41.65, lon: -0.89 },
  { n: 'Vistula · Warsaw', lat: 52.23, lon: 21.01 },
];

type Mode = 'drought' | 'fire' | 'flood' | 'landslide';

function riskCol(v: number) {
  if (v >= 70) return '#ff0066';
  if (v >= 45) return '#ff7b00';
  if (v >= 25) return '#ffe14d';
  return '#00ff9d';
}

export const PanditaEuropeMonitor: React.FC = () => {
  const [mode, setMode] = useState<Mode>('drought');
  const [rows, setRows] = useState<Array<{ city: string; lat: number; lon: number; temp: number; rh: number; wind: number; rain7d: number; et0: number; drought: number; fire: number; flood: number; landslide: number }>>([]);
  const [rivers, setRivers] = useState<Array<{ n: string; lat: number; lon: number; q: number }>>([]);
  const [dwd, setDwd] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const lats = EU_CITIES.map((c) => c[1]).join(',');
    const lons = EU_CITIES.map((c) => c[2]).join(',');
    const rLats = EU_RIVERS.map((r) => r.lat).join(',');
    const rLons = EU_RIVERS.map((r) => r.lon).join(',');

    Promise.allSettled([
      omFetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&daily=precipitation_sum,et0_fao_evapotranspiration&forecast_days=7&timezone=UTC`),
      omFetchJson(`https://flood-api.open-meteo.com/v1/flood?latitude=${rLats}&longitude=${rLons}&daily=river_discharge&forecast_days=3`),
      fetch('https://api.brightsky.dev/current_weather?lat=52.52&lon=13.4').then((r) => r.json()),
    ]).then(([wR, rR, dR]) => {
      if (wR.status === 'fulfilled' && Array.isArray(wR.value)) {
        setRows(EU_CITIES.map(([city, lat, lon, slopeW], i) => {
          const d = wR.value[i];
          const temp = d?.current?.temperature_2m ?? 10;
          const rh = d?.current?.relative_humidity_2m ?? 60;
          const wind = d?.current?.wind_speed_10m ?? 10;
          const rainNow = d?.current?.precipitation ?? 0;
          const rain7d = (d?.daily?.precipitation_sum || []).reduce((a: number, b: number) => a + (b || 0), 0);
          const et0 = (d?.daily?.et0_fao_evapotranspiration || []).reduce((a: number, b: number) => a + (b || 0), 0);
          const drought = Math.min(100, Math.max(5, Math.round((et0 - rain7d) * 3.2 + 30)));
          const fire = Math.min(100, Math.max(2, Math.round(Math.max(0, temp - 5) * 1.8 + Math.max(0, 80 - rh) * 0.7 + wind * 0.6 - rain7d * 0.8)));
          const flood = Math.min(100, Math.max(4, Math.round(rain7d * 1.4 + rainNow * 8)));
          const landslide = Math.min(100, Math.max(2, Math.round((rainNow * 6 + rain7d * 0.7) * slopeW * 1.8)));
          return { city, lat, lon, temp, rh, wind, rain7d: +rain7d.toFixed(1), et0: +et0.toFixed(1), drought, fire, flood, landslide };
        }));
      }
      if (rR.status === 'fulfilled' && Array.isArray(rR.value)) {
        setRivers(EU_RIVERS.map((rv, i) => ({ ...rv, q: Math.round(rR.value[i]?.daily?.river_discharge?.[0] ?? 0) })));
      }
      if (dR.status === 'fulfilled') setDwd(dR.value?.weather || null);
      setLoading(false);
    });
  }, []);

  const markers = useMemo<MapCircleItem[]>(() => {
    const out: MapCircleItem[] = rows.map((r) => {
      const v = r[mode];
      const col = riskCol(v);
      return {
        id: r.city,
        lat: r.lat, lon: r.lon,
        radius: 9 + (v / 100) * 10,
        color: '#fff',
        fillColor: col,
        fillOpacity: 0.78,
        weight: 1.3,
        popupHtml: `<b>${r.city}</b><br/>${mode.toUpperCase()}: <b>${v}/100</b><br/>Temp ${r.temp}°C · RH ${r.rh}% · Wind ${r.wind} km/h<br/>7d Rain ${r.rain7d} mm · ET₀ ${r.et0} mm`,
      };
    });
    if (mode === 'flood') {
      for (const rv of rivers) {
        out.push({ id: `er-${rv.n}`, lat: rv.lat, lon: rv.lon, radius: 6, color: '#00e6e6', fillColor: '#021520', fillOpacity: 0.95, weight: 2.5, popupHtml: `<b>🌊 ${rv.n}</b><br/>Discharge: ${rv.q.toLocaleString()} m³/s` });
      }
    }
    return out;
  }, [rows, rivers, mode]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {([
          ['drought', '☀️ Drought (ET₀ − Rain)'],
          ['fire', '🔥 Fire Weather'],
          ['flood', '🌊 Flood & Rivers'],
          ['landslide', '⛰️ Landslide'],
        ] as const).map(([m, lbl]) => (
          <button key={m} className="pd-nav-btn" style={{ borderColor: mode === m ? '#ffaa00' : undefined, color: mode === m ? '#ffaa00' : undefined, background: mode === m ? 'rgba(255,170,0,0.16)' : undefined }} onClick={() => setMode(m)}>
            {lbl}
          </button>
        ))}
        {dwd && <span style={{ marginLeft: 'auto', fontSize: 11.5, color: '#00e6e6' }}>DWD Berlin Live: {dwd.temperature}°C · {dwd.condition || 'ok'} · Wind {dwd.wind_speed} km/h</span>}
      </div>

      <LeafletMap center={[49.5, 11.0]} zoom={4} height={420} basemap="light" markers={markers} />

      <div className="pd-grid-2">
        <div className="pd-card">
          <h4>Top {mode.toUpperCase()} Risk — 26 European Cities {loading ? '(loading…)' : ''}</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
            {[...rows].sort((a, b) => b[mode] - a[mode]).map((r) => (
              <div key={r.city} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '5px 8px', borderRadius: 6, background: 'rgba(255,255,255,0.03)', border: `1px solid ${riskCol(r[mode])}44` }}>
                <span>{r.city}</span>
                <strong style={{ color: riskCol(r[mode]) }}>{r[mode]}/100</strong>
              </div>
            ))}
          </div>
        </div>
        <div className="pd-card">
          <h4>🌊 Major European Rivers (Live GloFAS m³/s)</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {rivers.map((r) => (
              <div key={r.n} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, paddingBottom: 5, borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                <span>{r.n}</span>
                <strong style={{ color: '#00e6e6' }}>{r.q.toLocaleString()} m³/s</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
