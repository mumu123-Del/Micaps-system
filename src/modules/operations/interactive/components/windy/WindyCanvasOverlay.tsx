import { useLayoutEffect } from 'react';
import React, { useEffect, useRef } from 'react';
import type L from 'leaflet';
import {
  LAYER_BY_ID,
  fmtShortMapLabel,
  sampleRamp,
  type WindyAltitudeId,
  type WindyLayerId,
  type WindyUnits,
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
  layer: WindyLayerId;
  altitude: WindyAltitudeId;
  step: number;
  units: WindyUnits;
  showParticles: boolean;
  showIsobars: boolean;
  showHeatmap: boolean;
  showGridValues: boolean;
  splitEnabled: boolean;
  splitPct: number; // 0..1
  splitLayer: WindyLayerId;
  splitGrid: WeatherGrid | null;
  moveTick: number;
}

interface Particle {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

const ISOBAR_LEVELS = Array.from({ length: 24 }, (_, i) => 960 + i * 4);

function hasPureTile(layer: WindyLayerId): boolean {
  const tl = LAYER_BY_ID[layer].tileLayer;
  return Boolean(tl && tl !== 'radar_sat');
}

export const WindyCanvasOverlay: React.FC<Props> = ({
  map,
  grid,
  layer,
  altitude,
  step,
  units,
  showParticles,
  showIsobars,
  showHeatmap,
  showGridValues,
  splitEnabled,
  splitPct,
  splitLayer,
  splitGrid,
  moveTick,
}) => {
  const scalarRef = useRef<HTMLCanvasElement | null>(null);
  const isobarRef = useRef<HTMLCanvasElement | null>(null);
  const particleRef = useRef<HTMLCanvasElement | null>(null);

  const stateRef = useRef({ map, grid, layer, altitude, step, showParticles, splitEnabled, splitPct, splitLayer, splitGrid });
  useLayoutEffect(() => { stateRef.current = { map, grid, layer, altitude, step, showParticles, splitEnabled, splitPct, splitLayer, splitGrid }; });

  // 1. Scalar heatmap (with split-curtain support) + Marching-Squares isobars + Grid value labels
  useEffect(() => {
    const sCv = scalarRef.current;
    const iCv = isobarRef.current;
    if (!sCv || !iCv || !map) return;

    const size = map.getSize();
    const W = Math.max(1, Math.round(size.x));
    const H = Math.max(1, Math.round(size.y));
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const sw = Math.max(60, Math.round(W / 4));
    const sh = Math.max(40, Math.round(H / 4));
    if (sCv.width !== sw || sCv.height !== sh) {
      sCv.width = sw;
      sCv.height = sh;
    }

    const sCtx = sCv.getContext('2d');
    if (sCtx) {
      sCtx.clearRect(0, 0, sw, sh);
      const leftDef = LAYER_BY_ID[layer];
      const rightDef = LAYER_BY_ID[splitLayer];
      const rGrid = splitGrid || grid;
      const splitPx = splitEnabled ? Math.round(sw * splitPct) : sw + 1;

      if (showHeatmap && grid) {
        const img = sCtx.createImageData(sw, sh);
        const data = img.data;
        const scaleX = W / sw;
        const scaleY = H / sh;

        for (let py = 0; py < sh; py++) {
          const cy = (py + 0.5) * scaleY;
          for (let px = 0; px < sw; px++) {
            const isRight = px >= splitPx;
            const useLayer = isRight ? splitLayer : layer;
            const useDef = isRight ? rightDef : leftDef;
            const useGrid = isRight ? rGrid : grid;
            if (!useGrid || hasPureTile(useLayer)) continue;

            const cx = (px + 0.5) * scaleX;
            const ll = map.containerPointToLatLng([cx, cy]);
            const v = sampleScalar(useGrid, useLayer, ll.lat, ll.lng, step, altitude);
            const off = (py * sw + px) * 4;
            if (Number.isNaN(v)) {
              data[off + 3] = 0;
              continue;
            }
            const [r, g, b, a] = sampleRamp(useDef, v);
            data[off] = r;
            data[off + 1] = g;
            data[off + 2] = b;
            data[off + 3] = useLayer === 'radar_sat' ? Math.round(a * 0.55) : a;
          }
        }
        sCtx.putImageData(img, 0, 0);
      }
    }

    // 2. Isobar & grid-value canvas (DPR crisp)
    const iw = Math.round(W * dpr);
    const ih = Math.round(H * dpr);
    if (iCv.width !== iw || iCv.height !== ih) {
      iCv.width = iw;
      iCv.height = ih;
    }
    const iCtx = iCv.getContext('2d');
    if (iCtx) {
      iCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      iCtx.clearRect(0, 0, W, H);

      if ((showIsobars || layer === 'pressure') && grid?.scalars.pressure) {
        const nx = 34;
        const ny = 24;
        const field = new Float32Array((nx + 1) * (ny + 1));
        const dx = W / nx;
        const dy = H / ny;

        for (let gy = 0; gy <= ny; gy++) {
          for (let gx = 0; gx <= nx; gx++) {
            const ll = map.containerPointToLatLng([gx * dx, gy * dy]);
            field[gy * (nx + 1) + gx] = sampleScalar(grid, 'pressure', ll.lat, ll.lng, step);
          }
        }

        const interp = (v1: number, v2: number, lvl: number) => {
          const d = v2 - v1;
          return Math.abs(d) < 1e-6 ? 0.5 : (lvl - v1) / d;
        };

        iCtx.font = '600 10px "JetBrains Mono", monospace';
        iCtx.textAlign = 'center';
        iCtx.textBaseline = 'middle';
        const labeled = new Set<string>();

        for (const lvl of ISOBAR_LEVELS) {
          iCtx.beginPath();
          let labelPt: [number, number] | null = null;
          const isMajor = lvl % 8 === 0;
          iCtx.lineWidth = isMajor ? 1.6 : 0.95;
          iCtx.strokeStyle = isMajor ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.44)';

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
            iCtx.fillStyle = 'rgba(10, 14, 20, 0.72)';
            iCtx.fillRect(labelPt[0] - 16, labelPt[1] - 7, 32, 14);
            iCtx.fillStyle = '#fff';
            iCtx.fillText(String(lvl), labelPt[0], labelPt[1]);
          }
        }

        const extrema = detectPressureExtrema(grid, step);
        for (const ex of extrema) {
          const pt = map.latLngToContainerPoint([ex.lat, ex.lon]);
          if (pt.x < 10 || pt.x > W - 10 || pt.y < 10 || pt.y > H - 10) continue;
          iCtx.font = '800 20px "Space Grotesk", sans-serif';
          iCtx.strokeStyle = 'rgba(0,0,0,0.8)';
          iCtx.lineWidth = 3;
          iCtx.strokeText(ex.type, pt.x, pt.y - 6);
          iCtx.fillStyle = ex.type === 'H' ? '#4fc3f7' : '#ff5252';
          iCtx.fillText(ex.type, pt.x, pt.y - 6);
          iCtx.font = '700 11px "JetBrains Mono", monospace';
          iCtx.strokeText(String(ex.hpa), pt.x, pt.y + 11);
          iCtx.fillStyle = '#fff';
          iCtx.fillText(String(ex.hpa), pt.x, pt.y + 11);
        }
      }

      // Live grid numeric readout chips (Windy-style "Display values on map")
      if (showGridValues && grid && !hasPureTile(layer)) {
        iCtx.font = '700 10.5px "JetBrains Mono", monospace';
        iCtx.textAlign = 'center';
        iCtx.textBaseline = 'middle';
        const splitX = splitEnabled ? W * splitPct : W + 1;
        for (let r = 0; r < grid.rows; r++) {
          for (let c = 0; c < grid.cols; c++) {
            const la = grid.lats[r];
            const lo = grid.lons[c];
            const pt = map.latLngToContainerPoint([la, lo]);
            if (pt.x < 40 || pt.x > W - 150 || pt.y < 60 || pt.y > H - 80) continue;
            const isR = pt.x >= splitX;
            const useL = isR ? splitLayer : layer;
            const useG = isR ? (splitGrid || grid) : grid;
            const val = sampleScalar(useG, useL, la, lo, step, altitude);
            const txt = fmtShortMapLabel(useL, val, units);
            if (!txt) continue;
            const tw = Math.max(26, iCtx.measureText(txt).width + 10);
            iCtx.fillStyle = 'rgba(8, 12, 18, 0.78)';
            iCtx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
            iCtx.lineWidth = 1;
            iCtx.beginPath();
            iCtx.roundRect(pt.x - tw / 2, pt.y - 9, tw, 18, 9);
            iCtx.fill();
            iCtx.stroke();
            iCtx.fillStyle = '#fff';
            iCtx.fillText(txt, pt.x, pt.y);
          }
        }
      }
    }
  }, [map, grid, layer, altitude, step, units, showHeatmap, showIsobars, showGridValues, splitEnabled, splitPct, splitLayer, splitGrid, moveTick]);

  // 3. Real-time Animated Particle Streamlines (wind / wave / ocean current / jet stream)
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

    const pMode = LAYER_BY_ID[layer].particles;
    if (!showParticles || pMode === false) return;

    const count = Math.min(1000, Math.max(400, Math.floor((W * H) / 1000)));
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      age: Math.random() * 80,
      maxAge: 52 + Math.random() * 55,
    }));

    let raf = 0;

    const tick = () => {
      const st = stateRef.current;
      const m = st.map;
      const g = st.grid;
      if (!m || !g || !g.nSteps) {
        raf = requestAnimationFrame(tick);
        return;
      }

      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = pMode === 'current' ? 'rgba(0, 0, 0, 0.92)' : 'rgba(0, 0, 0, 0.89)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const zoom = m.getZoom();
      const baseScale = st.layer === 'jet_stream' ? 0.042 : Math.max(0.055, Math.min(0.22, 0.08 + (zoom - 2) * 0.015));
      ctx.lineWidth = pMode === 'wave' ? 1.8 : pMode === 'current' ? 1.65 : 1.3;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.age += 1;
        if (p.age > p.maxAge || p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) {
          p.x = Math.random() * W;
          p.y = Math.random() * H;
          p.age = 0;
          p.maxAge = 48 + Math.random() * 55;
          continue;
        }
        const ll = m.containerPointToLatLng([p.x, p.y]);
        const [u, v] = sampleVector(g, st.layer, ll.lat, ll.lng, st.step, st.altitude);
        const spd = Math.hypot(u, v);
        if (spd < 0.8) {
          p.age = p.maxAge;
          continue;
        }
        const nx = p.x + u * baseScale;
        const ny = p.y - v * baseScale;

        ctx.beginPath();
        if (pMode === 'wave') ctx.strokeStyle = 'rgba(205, 245, 255, 0.86)';
        else if (pMode === 'current') ctx.strokeStyle = 'rgba(110, 255, 225, 0.9)';
        else if (spd > 95) ctx.strokeStyle = 'rgba(255, 200, 235, 0.94)';
        else if (spd > 48) ctx.strokeStyle = 'rgba(255, 248, 215, 0.88)';
        else ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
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
  }, [map, layer, altitude, showParticles, moveTick]);

  return (
    <>
      <canvas ref={scalarRef} className="wd-scalar-canvas" aria-hidden="true" />
      <canvas ref={isobarRef} className="wd-isobar-canvas" aria-hidden="true" />
      <canvas ref={particleRef} className="wd-overlay-canvas" aria-hidden="true" />
    </>
  );
};
