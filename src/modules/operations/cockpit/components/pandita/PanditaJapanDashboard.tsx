import React, { useEffect, useMemo, useState } from 'react';
import { LeafletMap, type MapCircleItem } from '../common/LeafletMap';
import { omFetchJson } from '../../utils/geo';

const COAST = [
  { n: 'Hokkaido Erimo', lat: 41.91, lon: 143.25 },
  { n: 'Sanriku', lat: 39.64, lon: 141.95 },
  { n: 'Choshi', lat: 35.73, lon: 140.85 },
  { n: 'Omaezaki', lat: 34.60, lon: 138.22 },
  { n: 'Shionomisaki', lat: 33.45, lon: 135.76 },
  { n: 'Cape Muroto', lat: 33.28, lon: 134.15 },
  { n: 'Cape Ashizuri', lat: 32.72, lon: 133.01 },
  { n: 'Miyazaki', lat: 31.91, lon: 131.65 },
  { n: 'Okinawa Naha', lat: 26.21, lon: 127.68 },
  { n: 'Niigata (Sea of Japan)', lat: 37.95, lon: 138.95 },
];

const VOLCANOES = [
  { n: 'Sakurajima 桜島', lat: 31.59, lon: 130.66, status: 'Active / Frequent' },
  { n: 'Mt. Aso 阿蘇山', lat: 32.88, lon: 131.10, status: 'Monitored' },
  { n: 'Suwanosejima 諏訪之瀬島', lat: 29.64, lon: 129.71, status: 'Active' },
  { n: 'Kirishima 霧島山', lat: 31.93, lon: 130.86, status: 'Monitored' },
  { n: 'Mt. Fuji 富士山', lat: 35.36, lon: 138.73, status: 'Dormant / Watch' },
  { n: 'Mt. Asama 浅間山', lat: 36.40, lon: 138.52, status: 'Monitored' },
  { n: 'Mt. Ontake 御嶽山', lat: 35.89, lon: 137.48, status: 'Monitored' },
];

const JP_CITIES = [
  ['Tokyo 東京', 35.68, 139.69], ['Osaka 大阪', 34.69, 135.50], ['Sapporo 札幌', 43.06, 141.35],
  ['Sendai 仙台', 38.27, 140.87], ['Nagoya 名古屋', 35.18, 136.91], ['Hiroshima 広島', 34.39, 132.46],
  ['Fukuoka 福岡', 33.59, 130.40], ['Naha 那覇', 26.21, 127.68],
] as const;

const NANKAI_POLY: Array<[number, number]> = [
  [34.9, 138.6], [33.9, 137.0], [33.2, 135.2], [32.3, 133.2], [31.3, 131.8],
  [30.6, 132.8], [31.6, 134.8], [32.6, 136.8], [33.6, 138.4], [34.4, 139.2],
];

function shindoLabel(scale: number): string {
  const map: Record<number, string> = { 10: '1', 20: '2', 30: '3', 40: '4', 45: '5-', 50: '5+', 55: '6-', 60: '6+', 70: '7' };
  return map[scale] || '—';
}

export const PanditaJapanDashboard: React.FC = () => {
  const [usgs, setUsgs] = useState<any[]>([]);
  const [jma, setJma] = useState<any[]>([]);
  const [waves, setWaves] = useState<Array<{ n: string; lat: number; lon: number; h: number; dir: number; per: number }>>([]);
  const [wx, setWx] = useState<Array<{ n: string; temp: number; wind: number; rain: number }>>([]);
  const [flyTo, setFlyTo] = useState<{ lat: number; lon: number; zoom?: number; seq: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const start = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const cLats = COAST.map((c) => c.lat).join(',');
    const cLons = COAST.map((c) => c.lon).join(',');
    const wLats = JP_CITIES.map((c) => c[1]).join(',');
    const wLons = JP_CITIES.map((c) => c[2]).join(',');

    Promise.allSettled([
      fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${start}&minmagnitude=3.0&minlatitude=24&maxlatitude=46&minlongitude=122&maxlongitude=149&limit=200&orderby=time`).then((r) => r.json()),
      fetch('https://api.p2pquake.net/v2/history?codes=551&limit=15').then((r) => r.json()),
      omFetchJson(`https://marine-api.open-meteo.com/v1/marine?latitude=${cLats}&longitude=${cLons}&current=wave_height,wave_direction,wave_period&timezone=Asia/Tokyo`),
      omFetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${wLats}&longitude=${wLons}&current=temperature_2m,wind_speed_10m,precipitation&timezone=Asia/Tokyo`),
    ]).then(([uR, jR, mR, wR]) => {
      if (!active) return;
      if (uR.status === 'fulfilled') setUsgs(uR.value?.features || []);
      if (jR.status === 'fulfilled' && Array.isArray(jR.value)) setJma(jR.value);
      if (mR.status === 'fulfilled' && Array.isArray(mR.value)) {
        setWaves(COAST.map((c, i) => ({
          ...c,
          h: Number(mR.value[i]?.current?.wave_height ?? 0),
          dir: Number(mR.value[i]?.current?.wave_direction ?? 0),
          per: Number(mR.value[i]?.current?.wave_period ?? 0),
        })));
      }
      if (wR.status === 'fulfilled' && Array.isArray(wR.value)) {
        setWx(JP_CITIES.map(([n], i) => ({
          n,
          temp: wR.value[i]?.current?.temperature_2m ?? 0,
          wind: wR.value[i]?.current?.wind_speed_10m ?? 0,
          rain: wR.value[i]?.current?.precipitation ?? 0,
        })));
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const markers = useMemo<MapCircleItem[]>(() => {
    const out: MapCircleItem[] = [];
    for (const f of usgs) {
      const [lo, la, dp] = f.geometry.coordinates;
      const m = Number(f.properties.mag || 0);
      out.push({
        id: `ju-${f.id}`,
        lat: la, lon: lo,
        radius: Math.max(3.5, (m - 2) * 3.2),
        color: m >= 5 ? '#ff0066' : m >= 4 ? '#ffaa00' : '#00e6e6',
        fillOpacity: 0.75,
        popupHtml: `<b>M${m.toFixed(1)}</b> ${f.properties.place}<br/>Depth ${dp} km${f.properties.tsunami ? '<br/><b>⚠ TSUNAMI</b>' : ''}`,
      });
    }
    for (const w of waves) {
      out.push({
        id: `jw-${w.n}`,
        lat: w.lat, lon: w.lon,
        radius: 7,
        color: '#38bdf8',
        fillColor: w.h >= 3 ? '#ff0066' : w.h >= 1.5 ? '#ffaa00' : '#38bdf8',
        fillOpacity: 0.9,
        weight: 2,
        popupHtml: `<b>🌊 ${w.n}</b><br/>Wave: ${w.h.toFixed(1)} m · ${w.per.toFixed(1)} s · ${Math.round(w.dir)}°`,
      });
    }
    for (const v of VOLCANOES) {
      out.push({
        id: `jv-${v.n}`,
        lat: v.lat, lon: v.lon,
        radius: 6,
        color: '#fff',
        fillColor: '#ff4500',
        fillOpacity: 0.95,
        popupHtml: `<b>🌋 ${v.n}</b><br/>${v.status}`,
      });
    }
    return out;
  }, [usgs, waves]);

  const maxWave = waves.reduce((m, w) => Math.max(m, w.h), 0);
  const maxMag = usgs.reduce((m, f) => Math.max(m, Number(f.properties?.mag || 0)), 0);
  const tsuFlags = usgs.filter((f) => f.properties?.tsunami > 0).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="pd-mini-stats">
        <div className="pd-mini-stat cn"><div className="n">{loading ? '…' : usgs.length}</div><div className="l">USGS M3+ (30d)</div></div>
        <div className="pd-mini-stat cn"><div className="n">{loading ? '…' : `M${maxMag.toFixed(1)}`}</div><div className="l">Peak Magnitude</div></div>
        <div className="pd-mini-stat cyan"><div className="n">{loading ? '…' : `${maxWave.toFixed(1)}m`}</div><div className="l">Max Coastal Wave</div></div>
        <div className="pd-mini-stat"><div className="n">{VOLCANOES.length}</div><div className="l">Key Volcanoes</div></div>
        <div className="pd-mini-stat cn"><div className="n" style={{ color: tsuFlags ? '#ff0066' : '#00ff9d' }}>{tsuFlags ? `⚠ ${tsuFlags}` : 'CLEAR'}</div><div className="l">Tsunami Flags</div></div>
      </div>

      <div className="pd-card">
        <h4 style={{ marginBottom: 8 }}>🗾 Live Japan Seismic · Nankai Trough · Marine Buoys · Volcanoes</h4>
        <LeafletMap
          center={[36.0, 137.5]}
          zoom={5}
          height={400}
          basemap="dark"
          markers={markers}
          flyTo={flyTo}
          polygons={[{ coords: NANKAI_POLY, color: '#ff0066', fillColor: '#ff0066', fillOpacity: 0.16, popupHtml: '<b>Nankai Trough Megathrust Zone</b><br/>30-yr M8–9 probability ~70–80% (HERP Japan)' }]}
        />
      </div>

      <div className="pd-grid-2">
        <div className="pd-card">
          <h4>📡 Live JMA Earthquake Feed (P2PQuake · Shindo 震度)</h4>
          <div style={{ maxHeight: 280, overflowY: 'auto', display: 'grid', gap: 6 }}>
            {jma.length ? jma.map((item: any, i: number) => {
              const eq = item.earthquake || {};
              const hyp = eq.hypocenter || {};
              const sh = shindoLabel(eq.maxScale);
              return (
                <div
                  key={item.id || i}
                  onClick={() => typeof hyp.latitude === 'number' && hyp.latitude > -90 && setFlyTo({ lat: hyp.latitude, lon: hyp.longitude, zoom: 7, seq: Date.now() })}
                  style={{ padding: '7px 10px', borderRadius: 7, background: 'rgba(255,107,129,0.08)', border: '1px solid rgba(255,107,129,0.28)', fontSize: 12, cursor: hyp.latitude > -90 ? 'pointer' : 'default', display: 'flex', justifyContent: 'space-between', gap: 8 }}
                >
                  <div>
                    <strong style={{ color: '#fff' }}>{hyp.name || 'Japan Region'}</strong>
                    <div style={{ fontSize: 10.5, color: '#9fb0c0' }}>{eq.time} · Depth {hyp.depth >= 0 ? hyp.depth : '—'} km · Tsunami: {eq.domesticTsunami || 'None'}</div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ color: '#ffaa00', fontWeight: 700 }}>M{hyp.magnitude >= 0 ? hyp.magnitude : '—'}</div>
                    <div style={{ fontSize: 10.5, color: '#ff6b81' }}>震度 {sh}</div>
                  </div>
                </div>
              );
            }) : <p>Loading JMA P2PQuake feed…</p>}
          </div>
        </div>

        <div className="pd-card">
          <h4>🌊 Coastal Wave Height (Open-Meteo Marine)</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {waves.map((w) => (
              <div key={w.n} style={{ cursor: 'pointer' }} onClick={() => setFlyTo({ lat: w.lat, lon: w.lon, zoom: 7, seq: Date.now() })}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span>{w.n}</span>
                  <span style={{ color: w.h >= 3 ? '#ff0066' : w.h >= 1.5 ? '#ffaa00' : '#38bdf8' }}>{w.h.toFixed(1)} m · {w.per.toFixed(1)}s</span>
                </div>
                <div style={{ height: 5, background: 'rgba(255,255,255,0.08)', borderRadius: 999 }}>
                  <div style={{ width: `${Math.min(100, (w.h / 6) * 100)}%`, height: '100%', background: w.h >= 3 ? '#ff0066' : '#38bdf8', borderRadius: 999 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="pd-card">
        <h4>🌤️ Major Japanese Cities — Live Weather</h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
          {wx.map((c) => (
            <div key={c.n} style={{ padding: '9px 10px', borderRadius: 8, background: 'rgba(0,230,230,0.05)', border: '1px solid rgba(0,230,230,0.2)', fontSize: 12 }}>
              <strong style={{ color: '#fff' }}>{c.n}</strong>
              <div style={{ color: '#00e6e6', fontSize: 16, fontFamily: 'Orbitron, sans-serif', marginTop: 2 }}>{c.temp.toFixed(1)}°C</div>
              <div style={{ fontSize: 10.5, color: '#9fb0c0' }}>Wind {c.wind} km/h · Rain {c.rain} mm</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
