'use client';

import { LIVE_REFRESH, useLiveResource } from '@/lib/liveRefresh';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, ScissorsLineDashed, X } from 'lucide-react';
import { formatIsoValidTimes, formatValidTimes } from '@/lib/layers';
import { drawWindBarb } from '@/lib/mapRenderer';
import type { CrossSectionLine, DataMode, LiveCrossSectionPayload, NwpModel } from '@/lib/types';
import { utc } from '@/modules/profile/reference';
import { buildCrossSection, sampleShadedRGBA } from '@/lib/weatherData';

interface CrossSectionModalProps {
  dataMode: DataMode;
  validTimeIso?: string | null;
  liveTimeIdx?: number;
  line: CrossSectionLine;
  baseDate: string;
  forecastHour: number;
  model: NwpModel;
  onClose: () => void;
}

export default function CrossSectionModal({
  dataMode,
  validTimeIso,
  liveTimeIdx = 0,
  line,
  baseDate,
  forecastHour,
  model,
  onClose,
}: CrossSectionModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fillMode, setFillMode] = useState<'rh' | 'wind'>('rh');
  const [lat1, lon1] = line.start;
  const [lat2, lon2] = line.end;
  const { data: snapshot, loading, error } = useLiveResource<LiveCrossSectionPayload>(
    dataMode === 'live' ? `/api/live/cross-section?lat1=${lat1}&lon1=${lon1}&lat2=${lat2}&lon2=${lon2}&timeIdx=${liveTimeIdx}&model=${model}` : null,
    LIVE_REFRESH.diagnostic,
  );

  const liveSection = snapshot && validTimeIso && utc(snapshot.validTime) === utc(validTimeIso) ? snapshot : null;
  const vtIso = validTimeIso;
  const vt =
    dataMode === 'live' && vtIso
      ? formatIsoValidTimes(vtIso, forecastHour)
      : formatValidTimes(baseDate, forecastHour);

  const section = useMemo(() => {
    if (dataMode === 'live') return liveSection;
    return buildCrossSection(line.start, line.end, forecastHour, model, 30);
  }, [dataMode, liveSection, line.start, line.end, forecastHour, model]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !section) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 760;
    const H = 410;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padL = 56;
    const padR = 26;
    const padT = 22;
    const padB = 46;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const rows = section.pressures.length;
    const cols = section.coords.length;
    const logMax = Math.log(1000);
    const logMin = Math.log(200);
    const yOfP = (p: number) => padT + ((logMax - Math.log(p)) / (logMax - logMin)) * plotH;
    const xOfC = (c: number) => padL + (c / (cols - 1)) * plotW;

    ctx.fillStyle = '#060a13';
    ctx.fillRect(0, 0, W, H);

    // Smooth offscreen bilinear shaded fill
    const off = document.createElement('canvas');
    off.width = cols;
    off.height = rows;
    const octx = off.getContext('2d');
    if (octx) {
      const img = octx.createImageData(cols, rows);
      for (let r = 0; r < rows; r++) {
        // Flip row so 200hPa is top of offscreen canvas
        const srcR = rows - 1 - r;
        for (let c = 0; c < cols; c++) {
          const val = fillMode === 'rh' ? section.rh[srcR][c] : section.windSpeed[srcR][c];
          const [cr, cg, cb, ca] = sampleShadedRGBA(val, fillMode, fillMode === 'wind' ? '500' : '850');
          const idx = (r * cols + c) * 4;
          img.data[idx] = cr;
          img.data[idx + 1] = cg;
          img.data[idx + 2] = cb;
          img.data[idx + 3] = Math.round(ca * 0.68);
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, padL, padT, plotW, plotH);
    }

    // Simple segment contour renderer on non-uniform log-pressure y coords
    const drawGridContour = (
      mat: number[][],
      levels: number[],
      styleFor: (lv: number) => { color: string; width: number; dash?: number[]; label: string }
    ) => {
      const ys = section.pressures.map(yOfP);
      const xs = section.coords.map((_, c) => xOfC(c));
      const lerp = (a: number, b: number, t: number) => a + t * (b - a);

      for (const lv of levels) {
        const st = styleFor(lv);
        ctx.strokeStyle = st.color;
        ctx.lineWidth = st.width;
        ctx.setLineDash(st.dash ?? []);
        let labelDrawn = false;

        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < cols - 1; c++) {
            const v00 = mat[r][c];
            const v10 = mat[r][c + 1];
            const v11 = mat[r + 1][c + 1];
            const v01 = mat[r + 1][c];
            let code = 0;
            if (v00 > lv) code |= 1;
            if (v10 > lv) code |= 2;
            if (v11 > lv) code |= 4;
            if (v01 > lv) code |= 8;
            if (code === 0 || code === 15) continue;

            const top: [number, number] = [lerp(xs[c], xs[c + 1], (lv - v00) / (v10 - v00 || 1)), ys[r]];
            const bot: [number, number] = [lerp(xs[c], xs[c + 1], (lv - v01) / (v11 - v01 || 1)), ys[r + 1]];
            const left: [number, number] = [xs[c], lerp(ys[r], ys[r + 1], (lv - v00) / (v01 - v00 || 1))];
            const right: [number, number] = [xs[c + 1], lerp(ys[r], ys[r + 1], (lv - v10) / (v11 - v10 || 1))];

            const pairs: [[number, number], [number, number]][] = [];
            if (code === 1 || code === 14) pairs.push([top, left]);
            else if (code === 2 || code === 13) pairs.push([top, right]);
            else if (code === 3 || code === 12) pairs.push([left, right]);
            else if (code === 4 || code === 11) pairs.push([bot, right]);
            else if (code === 6 || code === 9) pairs.push([top, bot]);
            else if (code === 7 || code === 8) pairs.push([bot, left]);
            else if (code === 5) pairs.push([top, right], [bot, left]);
            else if (code === 10) pairs.push([top, left], [bot, right]);

            for (const [a, b] of pairs) {
              ctx.beginPath();
              ctx.moveTo(a[0], a[1]);
              ctx.lineTo(b[0], b[1]);
              ctx.stroke();
              if (!labelDrawn && c === Math.floor(cols * 0.14 + (Math.abs(lv) % 7))) {
                labelDrawn = true;
                ctx.setLineDash([]);
                ctx.font = '700 9.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
                ctx.fillStyle = st.color;
                ctx.strokeStyle = 'rgba(6,10,19,0.92)';
                ctx.lineWidth = 3;
                ctx.textAlign = 'center';
                ctx.strokeText(st.label, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
                ctx.fillText(st.label, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
                ctx.lineWidth = st.width;
                ctx.setLineDash(st.dash ?? []);
              }
            }
          }
        }
        ctx.setLineDash([]);
      }
    };

    // Potential temperature isentropes (K)
    drawGridContour(section.theta, [288, 296, 304, 312, 320, 328, 336, 344, 352, 360], (lv) => ({
      color: 'rgba(226, 232, 240, 0.5)',
      width: 0.9,
      label: `${lv}K`,
    }));

    // Air temperature isotherms (°C)
    drawGridContour(section.temp, [-56, -48, -40, -32, -24, -16, -8, 0, 8, 16, 24], (lv) => ({
      color: lv === 0 ? '#c084fc' : lv > 0 ? '#fca5a5' : '#93c5fd',
      width: lv === 0 ? 2.2 : 1.15,
      dash: lv === 0 ? [] : [5, 3],
      label: `${lv}°`,
    }));

    // Wind barb matrix across transect
    for (let r = 0; r < rows; r += 2) {
      for (let c = 1; c < cols - 1; c += 4) {
        drawWindBarb(
          ctx,
          xOfC(c),
          yOfP(section.pressures[r]),
          section.windDir[r][c],
          section.windSpeed[r][c],
          'rgba(248,250,252,0.86)',
          'rgba(6,10,19,0.85)',
          17
        );
      }
    }

    // Horizontal mandatory pressure grid lines
    const pLabels = [1000, 925, 850, 700, 500, 400, 300, 250, 200];
    ctx.font = '600 10px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const p of pLabels) {
      const y = yOfP(p);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`${p}`, padL - 7, y);
    }

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, padT, plotW, plotH);

    // X-axis distance & lat/lon markers (safe for both 18-col live & 30-col demo transects)
    const tickIndices = Array.from(
      new Set([0, Math.round((cols - 1) * 0.25), Math.round((cols - 1) * 0.5), Math.round((cols - 1) * 0.75), cols - 1])
    );
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const ci of tickIndices) {
      const x = xOfC(ci);
      const [la, lo] = section.coords[ci];
      ctx.fillStyle = ci === 0 || ci === cols - 1 ? '#fbbf24' : '#cbd5e1';
      ctx.font = '600 10px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
      const prefix = ci === 0 ? 'A ' : ci === cols - 1 ? 'B ' : '';
      ctx.fillText(`${prefix}${la.toFixed(1)}°N,${lo.toFixed(1)}°E`, x, padT + plotH + 7);
      ctx.fillStyle = '#64748b';
      ctx.font = '500 9.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
      ctx.fillText(`${section.distancesKm[ci]} km`, x, padT + plotH + 22);
    }

    ctx.save();
    ctx.translate(15, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    ctx.font = '600 10px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
    ctx.fillText('PRESSURE (hPa)', 0, 0);
    ctx.restore();
  }, [section, fillMode]);

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[820px] bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ScissorsLineDashed className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <h3 className="text-[13px] font-bold text-slate-100 truncate">
              大气垂直剖面图 (1000–200 hPa) · 跨度 {section?.totalKm.toLocaleString() ?? '—'} km
            </h3>
            <span className="hidden sm:inline font-mono text-[10.5px] text-amber-300">
              {vt.bt} BT · {liveSection ? liveSection.sourceLabel : model}
            </span>
            {error && liveSection && <span role="status" className="text-xs text-amber-300">快照可能过期</span>}
            {loading && (
              <span className="inline-flex items-center gap-1 text-[10px] text-sky-300 font-mono">
                <RefreshCw className="w-3 h-3 animate-spin" />
                实时采样中...
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFillMode('rh')}
              className={`tool-pill-btn !h-[23px] ${fillMode === 'rh' ? 'active' : ''}`}
            >
              相对湿度填色
            </button>
            <button
              type="button"
              onClick={() => setFillMode('wind')}
              className={`tool-pill-btn !h-[23px] ${fillMode === 'wind' ? 'active' : ''}`}
            >
              急流风速填色
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 ml-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        {dataMode === 'live' && !liveSection && <p role="status" className="p-4 text-sm">{loading ? '正在读取模式剖面…' : '暂无可用模式剖面'}</p>}
        <div hidden={dataMode === 'live' && !liveSection} className="p-3.5 space-y-2">
          <canvas
            ref={canvasRef}
            className="w-full h-auto rounded border border-[var(--micaps-border)] bg-[#060a13]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400 px-1">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5"><i className="inline-block w-3.5 h-0.5 bg-slate-300/60" />等位温线 θ (K)</span>
              <span className="flex items-center gap-1.5"><i className="inline-block w-3.5 h-0 border-t-2 border-dashed border-rose-300" />暖区等温线 (&gt;0℃)</span>
              <span className="flex items-center gap-1.5"><i className="inline-block w-3.5 h-0.5 bg-purple-400" />0℃ 亮带层</span>
              <span className="flex items-center gap-1.5"><i className="inline-block w-3.5 h-0 border-t-2 border-dashed border-sky-300" />冷区等温线 (&lt;0℃)</span>
            </div>
            <span className="font-mono text-[10px] text-slate-500">
              填色: {fillMode === 'rh' ? 'RH (%)' : '全风速 (m/s)'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
