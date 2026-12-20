import { ProductImage } from '@/components/ProductImage';
import React, { useEffect, useState } from 'react';

function flareClass(flux: number): { cls: string; color: string } {
  if (flux >= 1e-4) return { cls: `X${(flux / 1e-4).toFixed(1)}`, color: '#ff0066' };
  if (flux >= 1e-5) return { cls: `M${(flux / 1e-5).toFixed(1)}`, color: '#ff7b00' };
  if (flux >= 1e-6) return { cls: `C${(flux / 1e-6).toFixed(1)}`, color: '#ffe14d' };
  if (flux >= 1e-7) return { cls: `B${(flux / 1e-7).toFixed(1)}`, color: '#00e6e6' };
  return { cls: `A${(flux / 1e-8).toFixed(1)}`, color: '#00ff9d' };
}

function LineChart({ vals, color, min, max, label, unit, zeroLine }: { vals: number[]; color: string; min?: number; max?: number; label: string; unit: string; zeroLine?: boolean }) {
  if (!vals.length) return <div style={{ fontSize: 12, color: '#7f95a8' }}>Loading {label}…</div>;
  const lo = min !== undefined ? min : Math.min(...vals);
  const hi = max !== undefined ? max : Math.max(...vals);
  const span = Math.max(1e-9, hi - lo);
  const pts = vals.map((v, i) => `${(i / Math.max(1, vals.length - 1)) * 380},${82 - ((v - lo) / span) * 70}`).join(' ');
  const last = vals[vals.length - 1];
  return (
    <div className="pd-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
        <strong style={{ color: '#fff' }}>{label}</strong>
        <span style={{ color, fontFamily: 'Orbitron, sans-serif' }}>{last.toFixed(1)} {unit}</span>
      </div>
      <svg viewBox="0 0 380 90" style={{ width: '100%', height: 92, display: 'block' }}>
        <line x1="0" y1="82" x2="380" y2="82" stroke="#00e6e6" strokeOpacity="0.16" />
        {zeroLine && lo < 0 && hi > 0 && (
          <line x1="0" y1={82 - ((0 - lo) / span) * 70} x2="380" y2={82 - ((0 - lo) / span) * 70} stroke="#ff0066" strokeOpacity="0.45" strokeDasharray="3 3" />
        )}
        <polyline fill="none" stroke={color} strokeWidth="1.8" points={pts} />
        <text x="2" y="10" fontSize="8" fill="#8fa3b8">{hi.toFixed(1)}</text>
        <text x="2" y="80" fontSize="8" fill="#8fa3b8">{lo.toFixed(1)}</text>
      </svg>
    </div>
  );
}

export const PanditaSolarWeather: React.FC = () => {
  const [scales, setScales] = useState<any>(null);
  const [speedArr, setSpeedArr] = useState<number[]>([]);
  const [densArr, setDensArr] = useState<number[]>([]);
  const [bzArr, setBzArr] = useState<number[]>([]);
  const [btNow, setBtNow] = useState(0);
  const [tempNow, setTempNow] = useState(0);
  const [kpArr, setKpArr] = useState<number[]>([]);
  const [xrayFlux, setXrayFlux] = useState(0);
  const [alerts, setAlerts] = useState<Array<{ issue: string; msg: string }>>([]);
  const [imageVersion, setImageVersion] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetch('https://services.swpc.noaa.gov/products/noaa-scales.json').then((r) => r.json()),
      fetch('https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json').then((r) => r.json()),
      fetch('https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json').then((r) => r.json()),
      fetch('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json').then((r) => r.json()),
      fetch('https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json').then((r) => r.json()),
      fetch('https://services.swpc.noaa.gov/products/alerts.json').then((r) => r.json()),
    ]).then(([scR, wR, mR, kR, xR, aR]) => {
      if (!active) return;
      if (scR.status === 'fulfilled') setScales(scR.value);
      if (wR.status === 'fulfilled' && Array.isArray(wR.value)) {
        const clean = wR.value.filter((x: any) => x.active && typeof x.proton_speed === 'number').slice(0, 180).reverse();
        const use = clean.length ? clean : wR.value.filter((x: any) => typeof x.proton_speed === 'number').slice(0, 180).reverse();
        setSpeedArr(use.map((x: any) => x.proton_speed));
        setDensArr(use.map((x: any) => x.proton_density || 0));
        if (use.length) setTempNow(Math.round(use[use.length - 1].proton_temperature || 0));
      }
      if (mR.status === 'fulfilled' && Array.isArray(mR.value)) {
        const clean = mR.value.filter((x: any) => x.active && typeof x.bz_gsm === 'number').slice(0, 180).reverse();
        const use = clean.length ? clean : mR.value.filter((x: any) => typeof x.bz_gsm === 'number' || typeof x.bz_gse === 'number').slice(0, 180).reverse();
        setBzArr(use.map((x: any) => x.bz_gsm ?? x.bz_gse ?? 0));
        if (use.length) setBtNow(Number(use[use.length - 1].bt || 0));
      }
      if (kR.status === 'fulfilled' && Array.isArray(kR.value)) {
        setKpArr(kR.value.slice(-120).map((x: any) => Number(x.estimated_kp ?? x.kp_index ?? 0)));
      }
      if (xR.status === 'fulfilled' && Array.isArray(xR.value) && xR.value.length) {
        const longBand = xR.value.filter((x: any) => x.energy === '0.1-0.8nm');
        const last = (longBand.length ? longBand : xR.value).slice(-1)[0];
        setXrayFlux(Number(last?.flux || 0));
      }
      if (aR.status === 'fulfilled' && Array.isArray(aR.value)) {
        setAlerts(aR.value.slice(0, 8).map((a: any) => ({ issue: a.issue_datetime || '', msg: a.message || '' })));
      }
      setImageVersion(Math.floor(Date.now() / 300000));
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const curSpeed = speedArr[speedArr.length - 1] || 0;
  const curBz = bzArr[bzArr.length - 1] || 0;
  const curKp = kpArr[kpArr.length - 1] || 0;
  const fc = flareClass(xrayFlux);
  // Newell-style coupling proxy: southward Bz × solar wind speed
  const coupling = Math.max(0, -curBz) * (curSpeed / 100);
  const stormRisk = Math.min(100, Math.round(coupling * 6 + curKp * 9));
  const cur0 = scales?.['0'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* NOAA R/S/G Scales */}
      <div className="pd-mini-stats">
        <div className="pd-mini-stat cyan"><div className="n">R{cur0?.R?.Scale ?? '0'}</div><div className="l">Radio Blackout · {cur0?.R?.Text || 'none'}</div></div>
        <div className="pd-mini-stat"><div className="n">S{cur0?.S?.Scale ?? '0'}</div><div className="l">Solar Radiation · {cur0?.S?.Text || 'none'}</div></div>
        <div className="pd-mini-stat cn"><div className="n">G{cur0?.G?.Scale ?? '0'}</div><div className="l">Geomagnetic · {cur0?.G?.Text || 'none'}</div></div>
        <div className="pd-mini-stat cyan"><div className="n">{loading ? '…' : `${Math.round(curSpeed)}`}</div><div className="l">Solar Wind km/s</div></div>
        <div className="pd-mini-stat"><div className="n" style={{ color: curBz < -5 ? '#ff0066' : '#00ff9d' }}>{loading ? '…' : curBz.toFixed(1)}</div><div className="l">IMF Bz (nT) · Bt {btNow.toFixed(1)}</div></div>
        <div className="pd-mini-stat"><div className="n" style={{ color: fc.color }}>{loading ? '…' : fc.cls}</div><div className="l">GOES X-Ray Flare</div></div>
      </div>

      {/* Storm Predictor */}
      <div className="pd-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h4 style={{ margin: 0 }}>⚡ Live Geomagnetic Storm Predictor</h4>
            <p style={{ margin: '4px 0 0', fontSize: 12 }}>
              Derived from live RTSW solar wind ({Math.round(curSpeed)} km/s, {tempNow.toLocaleString()} K), southward IMF Bz ({curBz.toFixed(1)} nT) &amp; planetary Kp ({curKp.toFixed(1)}).
            </p>
          </div>
          <div style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 28, fontWeight: 900, color: stormRisk >= 60 ? '#ff0066' : stormRisk >= 30 ? '#ffaa00' : '#00ff9d' }}>
            {stormRisk}/100
          </div>
        </div>
        <div style={{ height: 8, background: 'rgba(255,255,255,0.08)', borderRadius: 999, marginTop: 10, overflow: 'hidden' }}>
          <div style={{ width: `${stormRisk}%`, height: '100%', background: 'linear-gradient(90deg, #00ff9d, #ffaa00, #ff0066)' }} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginTop: 12, fontSize: 12 }}>
          <div>🛰 <strong>Satellites / Drag:</strong> {stormRisk >= 60 ? 'Elevated LEO drag' : stormRisk >= 30 ? 'Minor drag' : 'Nominal'}</div>
          <div>📡 <strong>GPS / HF Radio:</strong> {Number(cur0?.R?.Scale || 0) >= 2 ? 'Degraded sunlit side' : 'Nominal'}</div>
          <div>⚡ <strong>Power Grids (GIC):</strong> {curKp >= 5 ? 'G1+ storm watch' : 'Quiet'}</div>
        </div>
      </div>

      {/* 4 Live Sensor Charts */}
      <div className="pd-grid-2">
        <LineChart vals={speedArr} color="#00e6e6" label="Solar Wind Speed (3h)" unit="km/s" />
        <LineChart vals={bzArr} color="#ff0066" label="IMF Bz GSM (3h · <0 triggers storms)" unit="nT" zeroLine />
        <LineChart vals={densArr} color="#ffaa00" label="Proton Density (3h)" unit="p/cm³" />
        <LineChart vals={kpArr} color="#00ff9d" min={0} max={9} label="Planetary Kp Index (1m est.)" unit="Kp" />
      </div>

      {/* Live NOAA Aurora & Enlil Imagery */}
      <div className="pd-grid-2">
        <div className="pd-card">
          <h4>🌌 Aurora Forecast — Northern Hemisphere (OVATION)</h4>
          <ProductImage src={`https://services.swpc.noaa.gov/images/aurora-forecast-northern-hemisphere.jpg?t=${imageVersion}`} alt="Northern Aurora" style={{ width: '100%', borderRadius: 8 }} />
        </div>
        <div className="pd-card">
          <h4>🌌 Aurora Forecast — Southern Hemisphere (OVATION)</h4>
          <ProductImage src={`https://services.swpc.noaa.gov/images/aurora-forecast-southern-hemisphere.jpg?t=${imageVersion}`} alt="Southern Aurora" style={{ width: '100%', borderRadius: 8 }} />
        </div>
        <div className="pd-card">
          <h4>🌐 WSA-Enlil Solar Wind Prediction Model</h4>
          <ProductImage src={`https://services.swpc.noaa.gov/images/animations/enlil/latest.jpg?t=${imageVersion}`} alt="WSA-Enlil" style={{ width: '100%', borderRadius: 8 }} />
        </div>
        <div className="pd-card">
          <h4>☀️ NOAA Solar Synoptic Map</h4>
          <ProductImage src={`https://services.swpc.noaa.gov/images/synoptic-map.jpg?t=${imageVersion}`} alt="Synoptic Map" style={{ width: '100%', borderRadius: 8 }} />
        </div>
      </div>

      {/* Live SWPC Bulletins */}
      <div className="pd-card">
        <h4>🛰 Latest NOAA SWPC Space Weather Notifications</h4>
        <div style={{ display: 'grid', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
          {alerts.map((a, i) => (
            <pre key={i} style={{ margin: 0, padding: 10, borderRadius: 7, background: '#02060c', border: '1px solid rgba(0,230,230,0.2)', fontSize: 11, whiteSpace: 'pre-wrap', color: '#c8d6e5' }}>
              {a.msg.trim().slice(0, 600)}
            </pre>
          ))}
        </div>
      </div>
    </div>
  );
};
