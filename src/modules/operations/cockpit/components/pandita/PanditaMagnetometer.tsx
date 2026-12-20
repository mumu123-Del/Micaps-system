import React, { useEffect, useMemo, useState } from 'react';
import { LeafletMap, type MapCircleItem } from '../common/LeafletMap';

const STATIONS = [
  ['KAK', 'Kakioka, Japan', 36.23, 140.19], ['MMB', 'Memambetsu, Japan', 43.91, 144.19],
  ['KNY', 'Kanoya, Japan', 31.42, 130.88], ['HON', 'Honolulu, USA', 21.32, -158.00],
  ['BOU', 'Boulder, USA', 40.14, -105.24], ['FRD', 'Fredericksburg, USA', 38.20, -77.37],
  ['TUC', 'Tucson, USA', 32.17, -110.73], ['CMO', 'College, Alaska', 64.87, -147.86],
  ['SIT', 'Sitka, Alaska', 57.06, -135.33], ['GUA', 'Guam', 13.59, 144.87],
  ['SJG', 'San Juan, PR', 18.11, -66.15], ['CLF', 'Chambon-la-Forêt, FR', 48.03, 2.26],
  ['NGK', 'Niemegk, Germany', 52.07, 12.68], ['ESK', 'Eskdalemuir, UK', 55.31, -3.21],
  ['LER', 'Lerwick, UK', 60.14, -1.18], ['ABK', 'Abisko, Sweden', 68.36, 18.82],
  ['SPT', 'San Pablo, Spain', 39.55, -4.35], ['EBR', 'Ebro, Spain', 40.82, 0.49],
  ['IZN', 'Iznik, Türkiye', 40.50, 29.73], ['HER', 'Hermanus, S. Africa', -34.43, 19.23],
  ['MBO', 'Mbour, Senegal', 14.39, -16.96], ['KOU', 'Kourou, Fr. Guiana', 5.21, -52.73],
  ['VSS', 'Vassouras, Brazil', -22.40, -43.65], ['TRW', 'Trelew, Argentina', -43.25, -65.32],
  ['CNB', 'Canberra, Australia', -35.32, 149.36], ['ASP', 'Alice Springs, AU', -23.77, 133.88],
  ['EYR', 'Eyrewell, NZ', -43.42, 172.35], ['API', 'Apia, Samoa', -13.81, -171.78],
  ['BMT', 'Beijing Ming Tombs', 40.30, 116.20], ['LZH', 'Lanzhou, China', 36.09, 103.84],
] as const;

function haversine(la1: number, lo1: number, la2: number, lo2: number) {
  const R = 6371;
  const dLa = ((la2 - la1) * Math.PI) / 180;
  const dLo = ((lo2 - lo1) * Math.PI) / 180;
  const a = Math.sin(dLa / 2) ** 2 + Math.cos((la1 * Math.PI) / 180) * Math.cos((la2 * Math.PI) / 180) * Math.sin(dLo / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const PanditaMagnetometer: React.FC = () => {
  const [goes, setGoes] = useState<Array<{ t: string; Hp: number; He: number; Hn: number; total: number }>>([]);
  const [quakes, setQuakes] = useState<any[]>([]);
  const [sigma, setSigma] = useState(2.2);
  const [radiusKm, setRadiusKm] = useState(800);
  const [channel, setChannel] = useState<'Hp' | 'He' | 'Hn' | 'total'>('Hp');

  useEffect(() => {
    Promise.allSettled([
      fetch('https://services.swpc.noaa.gov/json/goes/primary/magnetometers-6-hour.json').then((r) => r.json()),
      fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson').then((r) => r.json()),
    ]).then(([gR, qR]) => {
      if (gR.status === 'fulfilled' && Array.isArray(gR.value)) {
        setGoes(gR.value.map((x: any) => ({ t: x.time_tag, Hp: Number(x.Hp || 0), He: Number(x.He || 0), Hn: Number(x.Hn || 0), total: Number(x.total || 0) })));
      }
      if (qR.status === 'fulfilled') setQuakes(qR.value?.features || []);
    });
  }, []);

  const stats = useMemo(() => {
    const vals = goes.map((g) => g[channel]);
    if (!vals.length) return { vals: [], mean: 0, std: 1, anomalies: [] as number[] };
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const std = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length) || 1;
    const anomalies: number[] = [];
    vals.forEach((v, i) => { if (Math.abs(v - mean) / std >= sigma) anomalies.push(i); });
    return { vals, mean, std, anomalies };
  }, [goes, channel, sigma]);

  const stationHits = useMemo(() => {
    return STATIONS.map(([code, name, lat, lon]) => {
      const near = quakes.filter((f) => {
        const [lo, la] = f.geometry.coordinates;
        return haversine(lat, lon, la, lo) <= radiusKm;
      });
      const maxM = near.reduce((m, f) => Math.max(m, Number(f.properties.mag || 0)), 0);
      return { code, name, lat, lon, count: near.length, maxM };
    }).sort((a, b) => b.count - a.count);
  }, [quakes, radiusKm]);

  const markers = useMemo<MapCircleItem[]>(() => {
    const out: MapCircleItem[] = [];
    for (const f of quakes) {
      const [lo, la] = f.geometry.coordinates;
      const m = Number(f.properties.mag || 0);
      out.push({ id: `mq-${f.id}`, lat: la, lon: lo, radius: Math.max(4, (m - 3) * 3.5), color: '#ff0066', fillOpacity: 0.55, popupHtml: `<b>M${m.toFixed(1)}</b> ${f.properties.place}` });
    }
    for (const s of stationHits) {
      out.push({
        id: `st-${s.code}`,
        lat: s.lat, lon: s.lon,
        radius: s.count ? 8 : 5.5,
        color: '#fff',
        fillColor: s.count >= 3 ? '#ffaa00' : s.count > 0 ? '#00e6e6' : '#00ff9d',
        fillOpacity: 0.9,
        weight: 1.5,
        popupHtml: `<b>🧲 ${s.code} — ${s.name}</b><br/>M4.5+ within ${radiusKm} km (7d): <b>${s.count}</b>${s.maxM ? ` (max M${s.maxM.toFixed(1)})` : ''}`,
      });
    }
    return out;
  }, [quakes, stationHits, radiusKm]);

  const lo = stats.vals.length ? Math.min(...stats.vals) : 0;
  const hi = stats.vals.length ? Math.max(...stats.vals) : 1;
  const span = Math.max(1e-6, hi - lo);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="pd-mini-stats">
        <div className="pd-mini-stat cyan"><div className="n">{STATIONS.length}</div><div className="l">INTERMAGNET Nodes</div></div>
        <div className="pd-mini-stat"><div className="n">{stats.vals.length ? stats.vals[stats.vals.length - 1].toFixed(1) : '…'} nT</div><div className="l">GOES-19 {channel}</div></div>
        <div className="pd-mini-stat cn"><div className="n">{stats.anomalies.length}</div><div className="l">Anomalies ≥ {sigma.toFixed(1)}σ</div></div>
        <div className="pd-mini-stat cyan"><div className="n">{stationHits.filter((s) => s.count > 0).length}</div><div className="l">Active EQ-Near Nodes</div></div>
      </div>

      {/* GOES-19 6h Waveform + Z-score Detector */}
      <div className="pd-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
          <h4 style={{ margin: 0 }}>🧲 GOES-19 Primary Magnetometer — 6h Live Waveform &amp; σ-Anomaly Detector</h4>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12 }}>
            {(['Hp', 'He', 'Hn', 'total'] as const).map((c) => (
              <button key={c} className="pd-nav-btn" style={{ padding: '2px 8px', borderColor: channel === c ? '#00e6e6' : undefined }} onClick={() => setChannel(c)}>{c}</button>
            ))}
            <label style={{ marginLeft: 8 }}>
              Threshold <b>{sigma.toFixed(1)}σ</b>{' '}
              <input type="range" min={1.2} max={3.5} step={0.1} value={sigma} onChange={(e) => setSigma(parseFloat(e.target.value))} style={{ width: 90 }} />
            </label>
          </div>
        </div>
        <svg viewBox="0 0 600 130" style={{ width: '100%', height: 140, display: 'block' }}>
          <line x1="0" y1={115 - ((stats.mean - lo) / span) * 100} x2="600" y2={115 - ((stats.mean - lo) / span) * 100} stroke="#00ff9d" strokeOpacity="0.35" strokeDasharray="4 4" />
          <polyline
            fill="none"
            stroke="#00e6e6"
            strokeWidth="1.6"
            points={stats.vals.map((v, i) => `${(i / Math.max(1, stats.vals.length - 1)) * 600},${115 - ((v - lo) / span) * 100}`).join(' ')}
          />
          {stats.anomalies.map((i) => {
            const x = (i / Math.max(1, stats.vals.length - 1)) * 600;
            const y = 115 - ((stats.vals[i] - lo) / span) * 100;
            return <circle key={i} cx={x} cy={y} r="3" fill="#ff0066" />;
          })}
          <text x="4" y="12" fontSize="9" fill="#8fa3b8">{hi.toFixed(1)} nT</text>
          <text x="4" y="126" fontSize="9" fill="#8fa3b8">{lo.toFixed(1)} nT · μ={stats.mean.toFixed(1)} · σ={stats.std.toFixed(2)}</text>
        </svg>
      </div>

      {/* Global Station Map + Backtest */}
      <div className="pd-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
          <h4 style={{ margin: 0 }}>🌍 Global Observatory Network × USGS M4.5+ (7-day)</h4>
          <label style={{ fontSize: 12 }}>
            Correlation radius: <strong style={{ color: '#ffaa00' }}>{radiusKm} km</strong>{' '}
            <input type="range" min={200} max={2000} step={100} value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))} />
          </label>
        </div>
        <LeafletMap center={[20, 0]} zoom={2} height={360} basemap="dark" markers={markers} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 6, marginTop: 12, maxHeight: 180, overflowY: 'auto' }}>
          {stationHits.slice(0, 12).map((s) => (
            <div key={s.code} style={{ fontSize: 11.5, padding: '6px 9px', borderRadius: 6, background: 'rgba(0,230,230,0.05)', border: '1px solid rgba(0,230,230,0.18)', display: 'flex', justifyContent: 'space-between' }}>
              <span><strong>{s.code}</strong> {s.name.split(',')[0]}</span>
              <span style={{ color: s.count ? '#ffaa00' : '#00ff9d' }}>{s.count} EQ {s.maxM ? `(M${s.maxM.toFixed(1)})` : ''}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
