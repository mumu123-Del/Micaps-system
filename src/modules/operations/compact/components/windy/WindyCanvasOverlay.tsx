import { useLayoutEffect } from 'react';
import React, { useEffect, useRef } from 'react';
import type L from 'leaflet';
import {
  LAYER_BY_ID,
  sampleRamp,
  type WindyLayerId,
} from './windyConfig';
import {
  detectPressureExtrema,
  sampleScalar,
  sampleVector,
  type WeatherGrid,
} from './windyData';

interface Props {
  map: L.Map | null;
  grid: WeatherGrid | null;
  windGrid: WeatherGrid | null; // fallback vector grid for particles (wind/wave)
  layer: WindyLayerId;
  step: number;
  showParticles: boolean;
  showIsobars: boolean;
  showHeatmap: boolean;
  moveTick: number;
}

interface Particle {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

const ISOBAR_LEVELS = Array.from({ length: 24 }, (_, i) => 960 + i * 4); // 960..1052 every 4 hPa

export const WindyCanvasOverlay: React.FC<Props> = ({
  map,
  grid,
  windGrid,
  layer,
  step,
  showParticles,
  showIsobars,
  showHeatmap,
  moveTick,
}) => {
  const scalarRef = useRef<HTMLCanvasElement | null>(null);
  const isobarRef = useRef<HTMLCanvasElement | null>(null);
  const particleRef = useRef<HTMLCanvasElement | null>(null);

  const stateRef = useRef({ map, grid, windGrid, layer, step, showParticles, showIsobars, showHeatmap });
  useLayoutEffect(() => { stateRef.current = { map, grid, windGrid, layer, step, showParticles, showIsobars, showHeatmap }; });

  const layerDef = LAYER_BY_ID[layer];

  // 1. Render smooth bilinear scalar heatmap + Marching-Squares Isobars
  useEffect(() => {
    const sCv = scalarRef.current;
    const iCv = isobarRef.current;
    if (!sCv || !iCv || !map) return;

    const size = map.getSize();
    const W = Math.max(1, Math.round(size.x));
    const H = Math.max(1, Math.round(size.y));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    // Scalar canvas rendered at 1/4 resolution for buttery smooth interpolation
    const sw = Math.max(60, Math.round(W / 4));
    const sh = Math.max(40, Math.round(H / 4));
    if (sCv.width !== sw || sCv.height !== sh) {
      sCv.width = sw;
      sCv.height = sh;
    }
    const sCtx = sCv.getContext('2d');
    if (sCtx) {
      sCtx.clearRect(0, 0, sw, sh);
      if (showHeatmap && grid && grid.scalars[layer] && !layerDef.tileLayer) {
        const img = sCtx.createImageData(sw, sh);
        const data = img.data;
        const scaleX = W / sw;
        const scaleY = H / sh;

        for (let py = 0; py < sh; py++) {
          const cy = (py + 0.5) * scaleY;
          for (let px = 0; px < sw; px++) {
            const cx = (px + 0.5) * scaleX;
            const ll = map.containerPointToLatLng([cx, cy]);
            const v = sampleScalar(grid, layer, ll.lat, ll.lng, step);
            const off = (py * sw + px) * 4;
            if (Number.isNaN(v)) {
              data[off + 3] = 0;
              continue;
            }
            const [r, g, b, a] = sampleRamp(layerDef, v);
            data[off] = r;
            data[off + 1] = g;
            data[off + 2] = b;
            data[off + 3] = a;
          }
        }
        sCtx.putImageData(img, 0, 0);
      }
    }

    // Isobar canvas (device-pixel-ratio crisp)
    if (iCv.width !== Math.round(W * dpr) || iCv.height !== Math.round(H * dpr)) {
      iCv.width = Math.round(W * dpr);
      iCv.height = Math.round(H * dpr);
    }
    const iCtx = iCv.getContext('2d');
    if (iCtx) {
      iCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      iCtx.clearRect(0, 0, W, H);
      const pGrid = grid?.scalars.pressure ? grid : windGrid?.scalars.pressure ? windGrid : null;
      if ((showIsobars || layer === 'pressure') && pGrid) {
        const nx = 34;
        const ny = 24;
        const field = new Float32Array((nx + 1) * (ny + 1));
        const dx = W / nx;
        const dy = H / ny;

        for (let gy = 0; gy <= ny; gy++) {
          for (let gx = 0; gx <= nx; gx++) {
            const ll = map.containerPointToLatLng([gx * dx, gy * dy]);
            field[gy * (nx + 1) + gx] = sampleScalar(pGrid, 'pressure', ll.lat, ll.lng, step);
          }
        }

        const interp = (v1: number, v2: number, lvl: number) => {
          const d = v2 - v1;
          return Math.abs(d) < 1e-6 ? 0.5 : (lvl - v1) / d;
        };

        iCtx.lineWidth = 1.25;
        iCtx.strokeStyle = layer === 'pressure' ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.48)';
        iCtx.font = '600 10px "JetBrains Mono", monospace';
        iCtx.textAlign = 'center';
        iCtx.textBaseline = 'middle';

        const labeled = new Set<string>();

        for (const lvl of ISOBAR_LEVELS) {
          iCtx.beginPath();
          let labelPt: [number, number] | null = null;
          const isMajor = lvl % 8 === 0;
          iCtx.lineWidth = isMajor ? 1.65 : 1.0;
          iCtx.strokeStyle = isMajor ? 'rgba(255,255,255,0.86)' : 'rgba(255,255,255,0.46)';

          for (let gy = 0; gy < ny; gy++) {
            for (let gx = 0; gx < nx; gx++) {
              const tl = field[gy * (nx + 1) + gx];
              const tr = field[gy * (nx + 1) + gx + 1];
              const br = field[(gy + 1) * (nx + 1) + gx + 1];
              const bl = field[(gy + 1) * (nx + 1) + gx];
              if (Number.isNaN(tl) || Number.isNaN(tr) || Number.isNaN(br) || Number.isNaN(bl)) continue;

              const pts: Array<[number, number]> = [];
              const x0 = gx * dx, y0 = gy * dy;
              if ((tl < lvl) !== (tr < lvl)) pts.push([x0 + interp(tl, tr, lvl) * dx, y0]);
              if ((tr < lvl) !== (br < lvl)) pts.push([x0 + dx, y0 + interp(tr, br, lvl) * dy]);
              if ((bl < lvl) !== (br < lvl)) pts.push([x0 + interp(bl, br, lvl) * dx, y0 + dy]);
              if ((tl < lvl) !== (bl < lvl)) pts.push([x0, y0 + interp(tl, bl, lvl) * dy]);

              if (pts.length >= 2) {
                iCtx.moveTo(pts[0][0], pts[0][1]);
                iCtx.lineTo(pts[1][0], pts[1][1]);
                if (!labelPt && gx > 4 && gx < nx - 4 && gy > 3 && gy < ny - 3) {
                  labelPt = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
                }
                if (pts.length === 4) {
                  iCtx.moveTo(pts[2][0], pts[2][1]);
                  iCtx.lineTo(pts[3][0], pts[3][1]);
                }
              }
            }
          }
          iCtx.stroke();

          if (labelPt && !labeled.has(String(lvl))) {
            labeled.add(String(lvl));
            const txt = String(lvl);
            iCtx.fillStyle = 'rgba(10, 14, 20, 0.72)';
            iCtx.fillRect(labelPt[0] - 16, labelPt[1] - 7, 32, 14);
            iCtx.fillStyle = '#fff';
            iCtx.fillText(txt, labelPt[0], labelPt[1]);
          }
        }

        // H / L pressure centers
        const extrema = detectPressureExtrema(pGrid, step);
        for (const ex of extrema) {
          const pt = map.latLngToContainerPoint([ex.lat, ex.lon]);
          if (pt.x < 10 || pt.x > W - 10 || pt.y < 10 || pt.y > H - 10) continue;
          iCtx.font = '800 20px "Space Grotesk", sans-serif';
          iCtx.fillStyle = ex.type === 'H' ? '#4fc3f7' : '#ff5252';
          iCtx.strokeStyle = 'rgba(0,0,0,0.8)';
          iCtx.lineWidth = 3;
          iCtx.strokeText(ex.type, pt.x, pt.y - 6);
          iCtx.fillText(ex.type, pt.x, pt.y - 6);
          iCtx.font = '700 11px "JetBrains Mono", monospace';
          iCtx.strokeText(String(ex.hpa), pt.x, pt.y + 11);
          iCtx.fillStyle = '#fff';
          iCtx.fillText(String(ex.hpa), pt.x, pt.y + 11);
        }
      }
    }
  }, [map, grid, windGrid, layer, layerDef, step, showHeatmap, showIsobars, moveTick]);

  // 2. Real-time Animated Particle Streamlines
  useEffect(() => {
    const cv = particleRef.current;
    if (!cv || !map) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const size = map.getSize();
    const W = Math.max(1, Math.round(size.x));
    const H = Math.max(1, Math.round(size.y));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const activeParticles = showParticles && LAYER_BY_ID[layer].particles !== false;
    if (!activeParticles) return;

    const count = Math.min(950, Math.max(380, Math.floor((W * H) / 1050)));
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      age: Math.random() * 80,
      maxAge: 55 + Math.random() * 55,
    }));

    let raf = 0;
    const isWaveMode = layer === 'waves';

    const tick = () => {
      const st = stateRef.current;
      const m = st.map;
      const vGrid = isWaveMode && st.grid?.uVec ? st.grid : st.windGrid;
      if (!m || !vGrid || !vGrid.uVec) {
        raf = requestAnimationFrame(tick);
        return;
      }

      // Fade previous trails smoothly while keeping map tiles transparent underneath
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.89)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const zoom = m.getZoom();
      const speedScale = Math.max(0.055, Math.min(0.22, 0.08 + (zoom - 2) * 0.015));

      ctx.lineWidth = isWaveMode ? 1.85 : 1.35;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.age += 1;
        if (p.age > p.maxAge || p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) {
          p.x = Math.random() * W;
          p.y = Math.random() * H;
          p.age = 0;
          p.maxAge = 50 + Math.random() * 55;
          continue;
        }
        const ll = m.containerPointToLatLng([p.x, p.y]);
        const [u, v] = sampleVector(vGrid, ll.lat, ll.lng, st.step);
        const spd = Math.hypot(u, v);
        if (spd < 0.8) {
          p.age = p.maxAge;
          continue;
        }
        const nx = p.x + u * speedScale;
        const ny = p.y - v * speedScale; // latitude increases upward; canvas y increases downward

        ctx.beginPath();
        if (isWaveMode) {
          ctx.strokeStyle = 'rgba(205, 245, 255, 0.85)';
        } else if (spd > 85) {
          ctx.strokeStyle = 'rgba(255, 210, 235, 0.92)';
        } else if (spd > 45) {
          ctx.strokeStyle = 'rgba(255, 248, 220, 0.88)';
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        }
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        p.x = nx;
        p.y = ny;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [map, layer, showParticles, moveTick]);

  return (
    <>
      <canvas ref={scalarRef} className="wd-scalar-canvas" aria-hidden="true" />
      <canvas ref={isobarRef} className="wd-isobar-canvas" aria-hidden="true" />
      <canvas ref={particleRef} className="wd-overlay-canvas" aria-hidden="true" />
    </>
  );
};
