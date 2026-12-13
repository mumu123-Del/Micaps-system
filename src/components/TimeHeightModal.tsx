'use client';

import { LIVE_REFRESH, useLiveResource } from '@/lib/liveRefresh';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, RefreshCw, X } from 'lucide-react';
import { formatIsoValidTimes, formatValidTimes } from '@/lib/layers';
import { drawWindBarb } from '@/lib/mapRenderer';
import type { DataMode, LiveSoundingPayload, NwpModel, SoundingLevel, StationObservation } from '@/lib/types';
import { buildSoundingProfile, sampleShadedRGBA } from '@/lib/weatherData';

interface TimeHeightModalProps {
  dataMode: DataMode;
  station: StationObservation;
  stations: StationObservation[];
  onChangeStation: (st: StationObservation) => void;
  baseDate: string;
  model: NwpModel;
  onClose: () => void;
}

const TARGET_PRESSURES = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];

export default function TimeHeightModal({
  dataMode,
  station,
  stations,
  onChangeStation,
  baseDate,
  model,
  onClose,
}: TimeHeightModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fillMode, setFillMode] = useState<'rh' | 'wind'>('rh');
  const { data: liveData, loading, error } = useLiveResource<LiveSoundingPayload>(
    dataMode === 'live' ? `/api/live/sounding?lat=${station.lat}&lon=${station.lon}&model=${model}` : null,
    LIVE_REFRESH.diagnostic,
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const series = useMemo(() => {
    const pickAt = (arr: SoundingLevel[], p: number) =>
      arr.reduce((best, cur) => (Math.abs(cur.pressure - p) < Math.abs(best.pressure - p) ? cur : best), arr[0]);

    if (dataMode === 'live' && liveData && liveData.levelsByTime.length >= 2) {
      const labels = liveData.times.map((t, i) => formatIsoValidTimes(t, i * 3).shortBt);
      const cols = liveData.levelsByTime.map((lvls) => TARGET_PRESSURES.map((p) => pickAt(lvls, p)));
      return { labels, cols, source: liveData.sourceLabel, isLive: true };
    }
    const hours = Array.from({ length: 17 }, (_, i) => i * 3);
    const labels = hours.map((h) => formatValidTimes(baseDate, h).shortBt);
    const cols = hours.map((h) => {
      const p = buildSoundingProfile(station.lat, station.lon, h, model).levels;
      return TARGET_PRESSURES.map((pr) => pickAt(p, pr));
    });
    return { labels, cols, source: `${model} 演练序列`, isLive: false };
  }, [dataMode, liveData, baseDate, station.lat, station.lon, model]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 790;
    const H = 415;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padL = 56;
    const padR = 24;
    const padT = 20;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const rows = TARGET_PRESSURES.length;
    const cols = series.cols.length;
    const logMax = Math.log(1000);
    const logMin = Math.log(200);
    const yOfP = (p: number) => padT + ((logMax - Math.log(p)) / (logMax - logMin)) * plotH;
    const xOfC = (c: number) => padL + (c / Math.max(1, cols - 1)) * plotW;

    ctx.fillStyle = '#060a13';
    ctx.fillRect(0, 0, W, H);

    // Bilinear shaded background (RH or wind speed)
    const off = document.createElement('canvas');
    off.width = cols;
    off.height = rows;
    const octx = off.getContext('2d');
    if (octx) {
      const img = octx.createImageData(cols, rows);
      for (let r = 0; r < rows; r++) {
        const srcR = rows - 1 - r;
        for (let c = 0; c < cols; c++) {
          const cell = series.cols[c][srcR];
          const val = fillMode === 'rh' ? cell.rh : cell.windSpeed;
          const [cr, cg, cb, ca] = sampleShadedRGBA(val, fillMode, fillMode === 'wind' ? '500' : '850');
          const idx = (r * cols + c) * 4;
          img.data[idx] = cr;
          img.data[idx + 1] = cg;
          img.data[idx + 2] = cb;
          img.data[idx + 3] = Math.round(ca * 0.72);
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, padL, padT, plotW, plotH);
    }

    // Horizontal log-pressure grid lines & temperature isotherms
    const tempMat = TARGET_PRESSURES.map((_, r) => series.cols.map((col) => col[r].temp));
    const ys = TARGET_PRESSURES.map(yOfP);
    const xs = series.cols.map((_, c) => xOfC(c));
    const lerp = (a: number, b: number, t: number) => a + t * (b - a);

    for (let lv = -60; lv <= 32; lv += 8) {
      const isZero = lv === 0;
      ctx.strokeStyle = isZero ? '#c084fc' : lv > 0 ? '#fca5a5' : '#93c5fd';
      ctx.lineWidth = isZero ? 2.2 : 1.05;
      ctx.setLineDash(isZero ? [] : [5, 3]);
      let labeled = false;
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const v00 = tempMat[r][c];
          const v10 = tempMat[r][c + 1];
          const v11 = tempMat[r + 1][c + 1];
          const v01 = tempMat[r + 1][c];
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
            if (!labeled && c === 2) {
              labeled = true;
              ctx.setLineDash([]);
              ctx.font = '700 9.5px ui-monospace, "JetBrains Mono", monospace';
              ctx.strokeStyle = 'rgba(6,10,19,0.92)';
              ctx.lineWidth = 3;
              ctx.textAlign = 'center';
              ctx.fillStyle = isZero ? '#e9d5ff' : lv > 0 ? '#fecaca' : '#bfdbfe';
              ctx.strokeText(`${lv}℃`, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
              ctx.fillText(`${lv}℃`, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
              ctx.strokeStyle = isZero ? '#c084fc' : lv > 0 ? '#fca5a5' : '#93c5fd';
              ctx.lineWidth = isZero ? 2.2 : 1.05;
              ctx.setLineDash(isZero ? [] : [5, 3]);
            }
          }
        }
      }
      ctx.setLineDash([]);
    }

    // Wind barbs vs time & altitude (every 2nd time column)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c += 2) {
        const cell = series.cols[c][r];
        drawWindBarb(ctx, xs[c], ys[r], cell.windDir, cell.windSpeed, 'rgba(248,250,252,0.88)', 'rgba(6,10,19,0.85)', 16);
      }
    }

    // Axes & labels
    ctx.font = '600 10px ui-monospace, "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const p of TARGET_PRESSURES) {
      const y = yOfP(p);
      ctx.strokeStyle = 'rgba(148,163,184,0.18)';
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

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let c = 0; c < cols; c += 2) {
      ctx.fillStyle = c === 0 ? '#34d399' : '#cbd5e1';
      ctx.font = '600 9.5px ui-monospace, "PingFang SC", sans-serif';
      ctx.fillText(series.labels[c], xs[c], padT + plotH + 7);
      ctx.fillStyle = '#64748b';
      ctx.font = '500 9px ui-monospace, monospace';
      ctx.fillText(`+${c * 3}h`, xs[c], padT + plotH + 22);
    }
  }, [series, fillMode]);

  return (
    <div className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-[850px] bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-cyan-400 flex-shrink-0" />
            <h3 className="text-[13px] font-bold text-slate-100 truncate">
              单站时间—高度剖面图 (48h · 1000–200 hPa) · {station.name} ({station.id})
            </h3>
            <span className="hidden sm:inline font-mono text-[10.5px] text-emerald-300">{series.source}</span>
            {(error || liveData?.stale) && series.isLive && <span role="status" className="text-xs text-amber-300">快照可能过期</span>}
            {loading && <RefreshCw className="w-3.5 h-3.5 text-sky-400 animate-spin" />}
          </div>
          <div className="flex items-center gap-1.5">
            <select
              className="micaps-select !h-[23px] text-[11px]"
              value={station.id}
              onChange={(e) => {
                const t = stations.find((s) => s.id === e.target.value);
                if (t) onChangeStation(t);
              }}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
              ))}
            </select>
            <button type="button" onClick={() => setFillMode('rh')} className={`tool-pill-btn !h-[23px] ${fillMode === 'rh' ? 'active' : ''}`}>
              相对湿度
            </button>
            <button type="button" onClick={() => setFillMode('wind')} className={`tool-pill-btn !h-[23px] ${fillMode === 'wind' ? 'active' : ''}`}>
              风速/急流
            </button>
            <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        {dataMode === 'live' && !series.isLive && <p role="status" className="p-4 text-sm">{loading ? '正在读取模式廓线…' : '暂无可用模式廓线'}</p>}
        <div hidden={dataMode === 'live' && !series.isLive} className="p-3.5 space-y-2">
          <canvas ref={canvasRef} className="w-full h-auto rounded border border-[var(--micaps-border)] bg-[#060a13]" />
          <div className="flex flex-wrap items-center justify-between text-[10.5px] text-slate-400 px-1">
            <div className="flex items-center gap-4">
              <span>• 判断干湿层建立/消退与锋面过境风向切变</span>
              <span className="flex items-center gap-1"><i className="inline-block w-3 h-0.5 bg-purple-400" />0℃ 层演变</span>
              <span className="flex items-center gap-1"><i className="inline-block w-3 h-0 border-t border-dashed border-rose-300" />等温线</span>
              <span>• 逐6h叠加全风羽</span>
            </div>
            <span className="font-mono text-[10px] text-slate-500">时间轴：北京时 (BT)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
