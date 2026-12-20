
import { useLayoutEffect } from 'react';
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useEffect, useRef, useState } from 'react';
import {
  LAYER_BY_ID,
  sampleRamp,
  type WindyAltitudeId,
  type WindyLayerId,
  type WindyModelId,
} from './windyConfig';
import {
  ensureGridData,
  sampleScalar,
  sampleVector,
  type WeatherGrid,
} from './windyData';

interface Props {
  layer: WindyLayerId;
  altitude: WindyAltitudeId;
  model: WindyModelId;
  step: number;
  picker: { lat: number; lon: number; label: string } | null;
  onPickCoord: (lat: number, lon: number) => void;
}

const GLOBAL_BOUNDS = { south: -66, north: 74, west: -175, east: 175 };

// Lightweight simplified continent outlines [lat, lon]
const CONTINENTS: Array<Array<[number, number]>> = [
  [[60,-165],[68,-140],[62,-95],[50,-60],[30,-81],[20,-97],[10,-84],[18,-104],[32,-117],[49,-125],[60,-165]],
  [[10,-75],[5,-52],[-6,-35],[-23,-43],[-35,-57],[-54,-69],[-40,-73],[-18,-71],[-5,-81],[10,-75]],
  [[36,-9],[43,-9],[48,-4],[54,8],[60,5],[70,28],[60,40],[47,39],[41,28],[38,22],[44,12],[43,4],[36,-9]],
  [[35,-6],[37,10],[31,32],[12,44],[0,42],[-16,40],[-34,20],[-34,18],[-18,12],[4,9],[5,-8],[15,-17],[35,-6]],
  [[68,32],[72,75],[73,130],[62,165],[45,142],[35,129],[30,122],[21,110],[10,106],[16,96],[22,88],[8,77],[24,67],[26,56],[30,48],[41,41],[47,40],[68,32]],
  [[-12,130],[-14,142],[-28,153],[-38,145],[-35,117],[-21,114],[-12,130]],
  [[-35,173],[-41,175],[-46,168],[-43,170],[-35,173]],
  [[35,140],[41,141],[45,144],[39,140],[31,131],[34,135],[35,140]],
  [[25,121],[22,121],[25,121]],
  [[7,80],[10,80],[7,80]],
];

export const WindyGlobe: React.FC<Props> = ({ layer, altitude, model, step, picker, onPickCoord }) => {
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const [globalGrid, setGlobalGrid] = useState<WeatherGrid | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoSpin, setAutoSpin] = useState(true);
  const rotRef = useRef({ lon: picker ? -picker.lon : -125, lat: picker ? picker.lat : 25, zoom: 1, drag: false, sx: 0, sy: 0, moved: false });
  const autoRef = useRef(true);
  useLayoutEffect(() => { autoRef.current = autoSpin; });

  const def = LAYER_BY_ID[layer];

  useEffect(() => afterCommit(() => {
    let active = true;
    setLoading(true);
    ensureGridData(GLOBAL_BOUNDS, model, def.fetchGroup === 'tile' ? 'core' : def.fetchGroup, altitude)
      .then((g) => { if (active) { setGlobalGrid(g); setLoading(false); } })
      .catch(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }), [model, def.fetchGroup, altitude]);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const particles = Array.from({ length: 420 }, () => ({
      lat: (Math.random() - 0.5) * 140,
      lon: (Math.random() - 0.5) * 350,
      age: Math.random() * 60,
    }));

    let raf = 0;

    const resize = () => {
      const parent = cv.parentElement;
      if (!parent) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(200, Math.round(parent.clientWidth * dpr));
      cv.height = Math.max(200, Math.round(parent.clientHeight * dpr));
    };
    resize();
    window.addEventListener('resize', resize);

    const render = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = cv.width / dpr;
      const H = cv.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (autoRef.current && !rotRef.current.drag) rotRef.current.lon += 0.16;
      const cx = W / 2;
      const cy = H / 2;
      const R = Math.min(W, H) * 0.4 * rotRef.current.zoom;
      const lon0 = (rotRef.current.lon * Math.PI) / 180;
      const lat0 = (rotRef.current.lat * Math.PI) / 180;

      // Space backdrop
      const bg = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, Math.max(W, H) * 0.7);
      bg.addColorStop(0, '#0b1829');
      bg.addColorStop(1, '#02050a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Atmosphere glow
      const glow = ctx.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.14);
      glow.addColorStop(0, 'rgba(65, 175, 255, 0.35)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.14, 0, Math.PI * 2);
      ctx.fill();

      // Base sphere
      ctx.fillStyle = '#071525';
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();

      // Scalar field mosaic mapped onto sphere via inverse orthographic projection
      const effLayer: WindyLayerId = def.tileLayer ? 'clouds' : layer;
      const effDef = LAYER_BY_ID[effLayer];
      if (globalGrid) {
        const cell = 6;
        const x0 = Math.max(0, Math.floor((cx - R) / cell) * cell);
        const y0 = Math.max(0, Math.floor((cy - R) / cell) * cell);
        const x1 = Math.min(W, Math.ceil((cx + R) / cell) * cell);
        const y1 = Math.min(H, Math.ceil((cy + R) / cell) * cell);
        for (let py = y0; py < y1; py += cell) {
          const ny = (cy - (py + cell / 2)) / R;
          for (let px = x0; px < x1; px += cell) {
            const nx = (px + cell / 2 - cx) / R;
            const rho2 = nx * nx + ny * ny;
            if (rho2 > 1) continue;
            const rho = Math.sqrt(rho2);
            const c = Math.asin(rho);
            const sinC = Math.sin(c);
            const cosC = Math.cos(c);
            const la = rho === 0 ? lat0 : Math.asin(cosC * Math.sin(lat0) + (ny * sinC * Math.cos(lat0)) / rho);
            const lo = lon0 + Math.atan2(nx * sinC, rho * Math.cos(lat0) * cosC - ny * Math.sin(lat0) * sinC);
            const v = sampleScalar(globalGrid, effLayer, (la * 180) / Math.PI, (lo * 180) / Math.PI, step, altitude);
            if (Number.isNaN(v)) continue;
            const [r, g, b, a] = sampleRamp(effDef, v);
            if (a < 10) continue;
            ctx.fillStyle = `rgba(${r},${g},${b},${(a / 255) * 0.78})`;
            ctx.fillRect(px, py, cell, cell);
          }
        }
      }

      const proj = (lat: number, lon: number) => {
        const la = (lat * Math.PI) / 180;
        const lo = (lon * Math.PI) / 180;
        const cosC = Math.sin(lat0) * Math.sin(la) + Math.cos(lat0) * Math.cos(la) * Math.cos(lo - lon0);
        const x = cx + R * Math.cos(la) * Math.sin(lo - lon0);
        const y = cy - R * (Math.cos(lat0) * Math.sin(la) - Math.sin(lat0) * Math.cos(la) * Math.cos(lo - lon0));
        return { x, y, vis: cosC > 0 };
      };

      // Graticule
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 0.7;
      for (let la = -60; la <= 60; la += 30) {
        ctx.beginPath(); let st = false;
        for (let lo = -180; lo <= 180; lo += 5) {
          const p = proj(la, lo);
          if (!p.vis) { st = false; continue; }
          if (!st) { ctx.moveTo(p.x, p.y); st = true; } else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
      for (let lo = -180; lo < 180; lo += 30) {
        ctx.beginPath(); let st = false;
        for (let la = -85; la <= 85; la += 5) {
          const p = proj(la, lo);
          if (!p.vis) { st = false; continue; }
          if (!st) { ctx.moveTo(p.x, p.y); st = true; } else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }

      // Continents
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 1.1;
      for (const poly of CONTINENTS) {
        ctx.beginPath(); let st = false;
        for (const [la, lo] of poly) {
          const p = proj(la, lo);
          if (!p.vis) { st = false; continue; }
          if (!st) { ctx.moveTo(p.x, p.y); st = true; } else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }

      // Streamline particles on sphere
      if (globalGrid) {
        ctx.strokeStyle = def.particles === 'current' ? 'rgba(110,255,225,0.85)' : 'rgba(255,255,255,0.82)';
        ctx.lineWidth = 1.2;
        for (const pt of particles) {
          pt.age += 1;
          if (pt.age > 65 || Math.abs(pt.lat) > 78) {
            pt.lat = (Math.random() - 0.5) * 135;
            pt.lon = (Math.random() - 0.5) * 350;
            pt.age = 0;
            continue;
          }
          const [u, v] = sampleVector(globalGrid, layer, pt.lat, pt.lon, step, altitude);
          const nLat = pt.lat + v * 0.015;
          const nLon = pt.lon + (u * 0.015) / Math.max(0.25, Math.cos((pt.lat * Math.PI) / 180));
          const p0 = proj(pt.lat, pt.lon);
          const p1 = proj(nLat, nLon);
          if (p0.vis && p1.vis) {
            ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
          }
          pt.lat = nLat; pt.lon = nLon;
        }
      }

      // Picker pin
      if (picker) {
        const pp = proj(picker.lat, picker.lon);
        if (pp.vis) {
          ctx.fillStyle = '#ff6d00';
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(pp.x, pp.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }

      // Rim border
      ctx.strokeStyle = 'rgba(130, 210, 255, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [globalGrid, layer, def, altitude, step, picker]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (rotRef.current.moved) return;
    const cv = cvRef.current;
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const cx = rect.width / 2, cy = rect.height / 2;
    const R = Math.min(rect.width, rect.height) * 0.4 * rotRef.current.zoom;
    const nx = (e.clientX - rect.left - cx) / R;
    const ny = (cy - (e.clientY - rect.top)) / R;
    const rho2 = nx * nx + ny * ny;
    if (rho2 > 1) return;
    const rho = Math.sqrt(rho2);
    const c = Math.asin(rho);
    const lon0 = (rotRef.current.lon * Math.PI) / 180;
    const lat0 = (rotRef.current.lat * Math.PI) / 180;
    const la = (Math.asin(Math.cos(c) * Math.sin(lat0) + (ny * Math.sin(c) * Math.cos(lat0)) / Math.max(1e-6, rho)) * 180) / Math.PI;
    const lo = ((lon0 + Math.atan2(nx * Math.sin(c), rho * Math.cos(lat0) * Math.cos(c) - ny * Math.sin(lat0) * Math.sin(c))) * 180) / Math.PI;
    const normLo = ((((lo + 180) % 360) + 360) % 360) - 180;
    onPickCoord(la, normLo);
  };

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 430 }}>
      <canvas
        ref={cvRef}
        style={{ width: '100%', height: '100%', display: 'block', cursor: 'grab' }}
        onMouseDown={(e) => { rotRef.current.drag = true; rotRef.current.moved = false; rotRef.current.sx = e.clientX; rotRef.current.sy = e.clientY; }}
        onMouseMove={(e) => {
          if (!rotRef.current.drag) return;
          const dx = e.clientX - rotRef.current.sx;
          const dy = e.clientY - rotRef.current.sy;
          if (Math.abs(dx) + Math.abs(dy) > 3) rotRef.current.moved = true;
          rotRef.current.lon -= dx * 0.35;
          rotRef.current.lat = Math.max(-75, Math.min(75, rotRef.current.lat + dy * 0.3));
          rotRef.current.sx = e.clientX; rotRef.current.sy = e.clientY;
        }}
        onMouseUp={() => { rotRef.current.drag = false; }}
        onMouseLeave={() => { rotRef.current.drag = false; }}
        onWheel={(e) => {
          rotRef.current.zoom = Math.max(0.7, Math.min(2.2, rotRef.current.zoom + (e.deltaY < 0 ? 0.1 : -0.1)));
        }}
        onClick={handleClick}
      />
      <div style={{ position: 'absolute', bottom: 72, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 6, zIndex: 440 }}>
        <button className="wd-chip" onClick={() => setAutoSpin((s) => !s)}><BusinessText text={autoSpin ? '⏸ Pause Globe' : '▶ Auto Spin'} /></button>
        <button className="wd-chip" onClick={() => { rotRef.current.zoom = Math.min(2.2, rotRef.current.zoom + 0.2); }}>＋</button>
        <button className="wd-chip" onClick={() => { rotRef.current.zoom = Math.max(0.7, rotRef.current.zoom - 0.2); }}>－</button>
        {loading && <span className="wd-chip"><BusinessText text="Loading global grid…" /></span>}
      </div>
    </div>
  );
};
