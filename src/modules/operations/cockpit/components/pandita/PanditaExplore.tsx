import React, { useEffect, useRef, useState } from 'react';
import { LeafletMap } from '../common/LeafletMap';

type SimId = 'globe' | 'timelapse' | 'waves' | 'flood' | 'learn';

export const PanditaExplore: React.FC<{ initialTab?: SimId }> = ({ initialTab = 'globe' }) => {
  const [sim, setSim] = useState<SimId>(initialTab);
  const [quakes, setQuakes] = useState<any[]>([]);

  // Globe state
  const globeRef = useRef<HTMLCanvasElement | null>(null);
  const rotRef = useRef({ lon: -20, lat: 20, dragging: false, sx: 0, sy: 0, auto: true });
  const [autoRot, setAutoRot] = useState(true);

  // Timelapse state
  const [tlPlaying, setTlPlaying] = useState(false);
  const [tlPct, setTlPct] = useState(100);

  // Wave simulator state
  const waveRef = useRef<HTMLCanvasElement | null>(null);
  const [epicenter, setEpicenter] = useState<{ x: number; y: number; t0: number; mag: number } | null>(null);
  const [waveMag, setWaveMag] = useState(6.2);

  // Flood hydrograph state
  const [rainMm, setRainMm] = useState(85);
  const [urbanPct, setUrbanPct] = useState(45);
  const [slopePct, setSlopePct] = useState(4);
  const [rp, setRp] = useState(100);

  // Learn calculator
  const [magA, setMagA] = useState(5.0);
  const [magB, setMagB] = useState(7.0);

  useEffect(() => {
    fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson')
      .then((r) => r.json())
      .then((d) => setQuakes((d?.features || []).sort((a: any, b: any) => a.properties.time - b.properties.time)))
      .catch(() => {});
  }, []);

  // 3D Rotating Earthquake Globe (orthographic Canvas)
  useEffect(() => {
    if (sim !== 'globe') return;
    const cv = globeRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const draw = () => {
      const W = cv.width, H = cv.height, R = Math.min(W, H) * 0.42, cx = W / 2, cy = H / 2;
      if (rotRef.current.auto && !rotRef.current.dragging) rotRef.current.lon += 0.25;
      const lon0 = (rotRef.current.lon * Math.PI) / 180;
      const lat0 = (rotRef.current.lat * Math.PI) / 180;

      const proj = (lat: number, lon: number, alt = 1) => {
        const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
        const cosC = Math.sin(lat0) * Math.sin(la) + Math.cos(lat0) * Math.cos(la) * Math.cos(lo - lon0);
        const x = cx + R * alt * Math.cos(la) * Math.sin(lo - lon0);
        const y = cy - R * alt * (Math.cos(lat0) * Math.sin(la) - Math.sin(lat0) * Math.cos(la) * Math.cos(lo - lon0));
        return { x, y, vis: cosC > 0 };
      };

      ctx.clearRect(0, 0, W, H);
      const grad = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
      grad.addColorStop(0, '#0c2d48');
      grad.addColorStop(1, '#020812');
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = grad; ctx.fill();
      ctx.strokeStyle = 'rgba(0,230,230,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();

      // Graticule
      ctx.strokeStyle = 'rgba(0,230,230,0.12)'; ctx.lineWidth = 0.8;
      for (let la = -60; la <= 60; la += 30) {
        ctx.beginPath(); let started = false;
        for (let lo = -180; lo <= 180; lo += 6) {
          const p = proj(la, lo);
          if (!p.vis) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
      for (let lo = -180; lo < 180; lo += 30) {
        ctx.beginPath(); let started = false;
        for (let la = -85; la <= 85; la += 5) {
          const p = proj(la, lo);
          if (!p.vis) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }

      // Live USGS 3D spikes
      for (const f of quakes) {
        const [lo, la] = f.geometry.coordinates;
        const m = Number(f.properties.mag || 4.5);
        const p0 = proj(la, lo, 1);
        if (!p0.vis) continue;
        const p1 = proj(la, lo, 1 + (m - 4) * 0.08);
        const col = m >= 6 ? '#ff0066' : m >= 5 ? '#ffaa00' : '#00e6e6';
        ctx.strokeStyle = col; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(p1.x, p1.y, Math.max(2.5, m - 2.5), 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [sim, quakes]);

  // Timelapse loop
  useEffect(() => {
    if (!tlPlaying || sim !== 'timelapse') return;
    const id = window.setInterval(() => {
      setTlPct((p) => (p >= 100 ? 0 : p + 1));
    }, 120);
    return () => window.clearInterval(id);
  }, [tlPlaying, sim]);

  // Seismic wave canvas
  useEffect(() => {
    if (sim !== 'waves') return;
    const cv = waveRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const station = { x: 460, y: 150 };
    const draw = () => {
      const W = cv.width, H = cv.height;
      ctx.fillStyle = '#030a14'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(0,230,230,0.08)';
      for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

      // Station
      ctx.fillStyle = '#00ff9d'; ctx.beginPath(); ctx.arc(station.x, station.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '11px monospace'; ctx.fillText('SEISMOGRAPH', station.x - 36, station.y - 12);

      if (epicenter) {
        const dt = (performance.now() - epicenter.t0) / 1000;
        const pR = dt * 110; // P-wave ~6.0 km/s
        const sR = dt * 63;  // S-wave ~3.5 km/s
        ctx.strokeStyle = 'rgba(0,230,230,0.85)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(epicenter.x, epicenter.y, pR, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,0,102,0.9)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(epicenter.x, epicenter.y, sR, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ffaa00'; ctx.beginPath(); ctx.arc(epicenter.x, epicenter.y, 5, 0, Math.PI * 2); ctx.fill();

        // Synthetic seismogram trace at bottom
        const dist = Math.hypot(station.x - epicenter.x, station.y - epicenter.y);
        const tP = dist / 110, tS = dist / 63;
        ctx.strokeStyle = '#00ff9d'; ctx.lineWidth = 1.4; ctx.beginPath();
        for (let i = 0; i < W; i++) {
          const ts = (i / W) * 10;
          let amp = 0;
          if (ts <= dt) {
            if (ts > tP) amp += Math.sin((ts - tP) * 28) * Math.exp(-(ts - tP) * 1.4) * (epicenter.mag * 1.8);
            if (ts > tS) amp += Math.sin((ts - tS) * 18) * Math.exp(-(ts - tS) * 0.9) * (epicenter.mag * 4.5);
          }
          const y = H - 36 - amp;
          if (i === 0) ctx.moveTo(i, y); else ctx.lineTo(i, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#00e6e6'; ctx.fillText(`P-wave (6.0 km/s) · S-wave (3.5 km/s) · S−P = ${(tS - tP).toFixed(2)}s`, 10, 20);
      } else {
        ctx.fillStyle = '#00e6e6'; ctx.font = '14px monospace';
        ctx.fillText('Click anywhere in the grid to trigger an earthquake epicenter', 90, H / 2);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [sim, epicenter]);

  const tlCount = Math.floor((tlPct / 100) * quakes.length);
  const tlSlice = quakes.slice(0, tlCount);
  const totalEnergyJ = tlSlice.reduce((s, f) => s + Math.pow(10, 4.8 + 1.5 * Number(f.properties.mag || 0)), 0);

  // Flood hydrograph curve
  const runoffCoeff = 0.2 + (urbanPct / 100) * 0.65;
  const rpMult = rp === 10 ? 0.7 : rp === 50 ? 1.0 : rp === 100 ? 1.25 : 1.75;
  const peakQ = Math.round(rainMm * runoffCoeff * (1 + slopePct * 0.08) * rpMult * 12);
  const hydroPts = Array.from({ length: 25 }, (_, h) => {
    const tp = Math.max(3, 9 - slopePct * 0.4 - urbanPct * 0.03);
    const q = peakQ * Math.pow(h / tp, 2.2) * Math.exp(2.2 * (1 - h / tp));
    return { h, q: Math.max(0, q) };
  });

  const energyRatio = Math.pow(10, 1.5 * (magB - magA));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {([
          ['globe', 'CH-01 · 3D EQ Globe'],
          ['timelapse', 'CH-03 · EQ Time-Lapse'],
          ['waves', 'CH-05 · P/S Wave Lab'],
          ['flood', 'CH-12 · Flood Hydrograph'],
          ['learn', '📖 Learn & Calculators'],
        ] as const).map(([id, lbl]) => (
          <button key={id} className="pd-nav-btn" style={{ borderColor: sim === id ? '#00e6e6' : undefined, color: sim === id ? '#00e6e6' : undefined, background: sim === id ? 'rgba(0,230,230,0.14)' : undefined }} onClick={() => setSim(id)}>
            {lbl}
          </button>
        ))}
      </div>

      {sim === 'globe' && (
        <div className="pd-card" style={{ textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h4 style={{ margin: 0 }}>🌍 3D Interactive Earthquake Globe (Live USGS M4.5+ · {quakes.length} spikes)</h4>
            <button className="pd-nav-btn" onClick={() => { rotRef.current.auto = !autoRot; setAutoRot(!autoRot); }}>{autoRot ? '⏸ Pause Spin' : '▶ Auto Spin'}</button>
          </div>
          <canvas
            ref={globeRef}
            width={640}
            height={420}
            style={{ width: '100%', maxWidth: 640, height: 'auto', cursor: 'grab', touchAction: 'none' }}
            onMouseDown={(e) => { rotRef.current.dragging = true; rotRef.current.sx = e.clientX; rotRef.current.sy = e.clientY; }}
            onMouseMove={(e) => {
              if (!rotRef.current.dragging) return;
              rotRef.current.lon -= (e.clientX - rotRef.current.sx) * 0.4;
              rotRef.current.lat = Math.max(-80, Math.min(80, rotRef.current.lat + (e.clientY - rotRef.current.sy) * 0.35));
              rotRef.current.sx = e.clientX; rotRef.current.sy = e.clientY;
            }}
            onMouseUp={() => { rotRef.current.dragging = false; }}
            onMouseLeave={() => { rotRef.current.dragging = false; }}
          />
          <p style={{ fontSize: 11.5, color: '#8fa3b8' }}>Drag to rotate · Spike height &amp; color scale with magnitude (Cyan M4.5+, Amber M5+, Pink M6+).</p>
        </div>
      )}

      {sim === 'timelapse' && (
        <div className="pd-card">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
            <button className="pd-btn-primary" style={{ padding: '6px 14px' }} onClick={() => setTlPlaying(!tlPlaying)}>{tlPlaying ? '⏸ Pause' : '▶ Play 30d'}</button>
            <input type="range" min={0} max={100} value={tlPct} onChange={(e) => setTlPct(Number(e.target.value))} style={{ flex: 1 }} />
            <span style={{ fontSize: 12 }}>{tlCount}/{quakes.length} events · ΣE = {(totalEnergyJ / 1e15).toFixed(2)} PJ</span>
          </div>
          <LeafletMap
            center={[15, 10]}
            zoom={2}
            height={380}
            basemap="dark"
            markers={tlSlice.map((f: any) => ({
              id: f.id, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
              radius: Math.max(3.5, (Number(f.properties.mag) - 3.2) * 3.5),
              color: Number(f.properties.mag) >= 6 ? '#ff0066' : Number(f.properties.mag) >= 5 ? '#ffaa00' : '#00e6e6',
              fillOpacity: 0.75,
              popupHtml: `<b>M${Number(f.properties.mag).toFixed(1)}</b> ${f.properties.place}`,
            }))}
          />
        </div>
      )}

      {sim === 'waves' && (
        <div className="pd-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h4 style={{ margin: 0 }}>〰️ Seismic P-Wave / S-Wave Propagation &amp; Synthetic Seismogram</h4>
            <label style={{ fontSize: 12 }}>Magnitude <b>M{waveMag.toFixed(1)}</b> <input type="range" min={3.5} max={8.5} step={0.1} value={waveMag} onChange={(e) => setWaveMag(parseFloat(e.target.value))} /></label>
          </div>
          <canvas
            ref={waveRef}
            width={620}
            height={300}
            style={{ width: '100%', height: 'auto', borderRadius: 8, cursor: 'crosshair', border: '1px solid rgba(0,230,230,0.3)' }}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setEpicenter({ x: ((e.clientX - r.left) / r.width) * 620, y: ((e.clientY - r.top) / r.height) * 300, t0: performance.now(), mag: waveMag });
            }}
          />
        </div>
      )}

      {sim === 'flood' && (
        <div className="pd-card">
          <h4>🌊 Flood Return-Period Hydrograph Lab</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 14, fontSize: 12 }}>
            <label>Rainfall: <b>{rainMm} mm</b><br /><input type="range" min={10} max={250} value={rainMm} onChange={(e) => setRainMm(Number(e.target.value))} style={{ width: '100%' }} /></label>
            <label>Urbanization: <b>{urbanPct}%</b><br /><input type="range" min={0} max={95} value={urbanPct} onChange={(e) => setUrbanPct(Number(e.target.value))} style={{ width: '100%' }} /></label>
            <label>Basin Slope: <b>{slopePct}%</b><br /><input type="range" min={0.5} max={15} step={0.5} value={slopePct} onChange={(e) => setSlopePct(Number(e.target.value))} style={{ width: '100%' }} /></label>
            <label>Return Period: <b>T{rp}</b><br />
              <select value={rp} onChange={(e) => setRp(Number(e.target.value))} style={{ width: '100%', background: '#040c16', color: '#fff', border: '1px solid rgba(0,230,230,0.35)', borderRadius: 6, padding: 4 }}>
                <option value={10}>T10 (10%/yr)</option><option value={50}>T50 (2%/yr)</option><option value={100}>T100 (1%/yr)</option><option value={500}>T500 (0.2%/yr)</option>
              </select>
            </label>
          </div>
          <div style={{ fontSize: 18, fontFamily: 'Orbitron, sans-serif', color: '#00e6e6', marginBottom: 8 }}>Peak Discharge Q<sub>p</sub> = {peakQ.toLocaleString()} m³/s · Est. Floodplain Depth {(peakQ / 900).toFixed(2)} m</div>
          <svg viewBox="0 0 500 140" style={{ width: '100%', height: 150 }}>
            <polygon fill="rgba(0,230,230,0.18)" stroke="#00e6e6" strokeWidth="2" points={`0,125 ${hydroPts.map((p) => `${(p.h / 24) * 500},${125 - (p.q / Math.max(1, peakQ * 1.1)) * 110}`).join(' ')} 500,125`} />
            <text x="4" y="137" fontSize="9" fill="#8fa3b8">0h</text>
            <text x="240" y="137" fontSize="9" fill="#8fa3b8">12h</text>
            <text x="476" y="137" fontSize="9" fill="#8fa3b8">24h</text>
          </svg>
        </div>
      )}

      {sim === 'learn' && (
        <div className="pd-grid-2">
          <div className="pd-card">
            <h4>🧮 Seismic Energy Comparator (Mw)</h4>
            <div style={{ display: 'flex', gap: 12, margin: '10px 0', fontSize: 12 }}>
              <label>Event A: <b>M{magA.toFixed(1)}</b> <input type="range" min={2} max={9} step={0.1} value={magA} onChange={(e) => setMagA(parseFloat(e.target.value))} /></label>
              <label>Event B: <b>M{magB.toFixed(1)}</b> <input type="range" min={2} max={9.5} step={0.1} value={magB} onChange={(e) => setMagB(parseFloat(e.target.value))} /></label>
            </div>
            <p style={{ fontSize: 14, color: '#fff' }}>
              M{magB.toFixed(1)} releases <strong style={{ color: '#ffaa00' }}>{energyRatio >= 1000 ? energyRatio.toExponential(2) : energyRatio.toFixed(1)}×</strong> the energy of M{magA.toFixed(1)} (amplitude {Math.pow(10, magB - magA).toFixed(1)}×).
            </p>
            <p style={{ fontSize: 12 }}>Formula: log₁₀(E) = 4.8 + 1.5·Mw (Joules). M{magB.toFixed(1)} ≈ {(Math.pow(10, 4.8 + 1.5 * magB) / 4.184e12).toFixed(1)} kt TNT.</p>
          </div>
          <div className="pd-card">
            <h4>📚 Quick Hazard Scales</h4>
            <p style={{ fontSize: 12, lineHeight: 1.7 }}>
              <strong>EF Tornado:</strong> EF0 65–85 mph · EF1 86–110 · EF2 111–135 · EF3 136–165 · EF4 166–200 · EF5 &gt;200 mph<br />
              <strong>NOAA G-Scale:</strong> G1 (Kp 5) · G2 (Kp 6) · G3 (Kp 7) · G4 (Kp 8) · G5 (Kp 9)<br />
              <strong>Flood Return Period:</strong> T10 = 10%/yr · T50 = 2%/yr · T100 = 1%/yr · T500 = 0.2%/yr<br />
              <strong>JMA Shindo:</strong> 1–4 light/mod · 5−/5+ strong · 6−/6+ violent · 7 extreme
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
