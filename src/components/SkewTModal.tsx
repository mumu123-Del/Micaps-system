'use client';

import { useEffect, useMemo, useRef } from 'react';
import { LIVE_REFRESH, useLiveResource } from '@/lib/liveRefresh';
import { Activity, RefreshCw, X } from 'lucide-react';
import { formatIsoValidTimes, formatValidTimes } from '@/lib/layers';
import { drawWindBarb } from '@/lib/mapRenderer';
import type { DataMode, LiveSoundingPayload, NwpModel, StationObservation } from '@/lib/types';
import { buildSoundingProfile, computeSoundingIndices, findLiveTimeIndex } from '@/lib/weatherData';

interface SkewTModalProps {
  dataMode: DataMode;
  validTimeIso?: string | null;
  station: StationObservation;
  stations: StationObservation[];
  onChangeStation: (st: StationObservation) => void;
  baseDate: string;
  forecastHour: number;
  model: NwpModel;
  onClose: () => void;
}

export default function SkewTModal({
  dataMode,
  validTimeIso,
  station,
  stations,
  onChangeStation,
  baseDate,
  forecastHour,
  model,
  onClose,
}: SkewTModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { data: liveData, loading, error } = useLiveResource<LiveSoundingPayload>(
    dataMode === 'live' ? `/api/live/sounding?lat=${station.lat}&lon=${station.lon}&model=${model}` : null,
    LIVE_REFRESH.diagnostic,
  );

  const sounding = useMemo(() => {
    if (dataMode === 'live' && liveData && liveData.levelsByTime.length > 0) {
      const ti = findLiveTimeIndex(liveData.times, forecastHour);
      const levels = liveData.levelsByTime[ti] ?? liveData.levelsByTime[0];
      if (levels && levels.length >= 4) {
        return { levels, indices: computeSoundingIndices(levels), isLive: true, source: liveData.sourceLabel };
      }
    }
    const demo = buildSoundingProfile(station.lat, station.lon, forecastHour, model);
    return { ...demo, isLive: false, source: '演练场廓线' };
  }, [dataMode, liveData, station.lat, station.lon, forecastHour, model]);

  const soundingStations = useMemo(() => stations.filter((s) => s.hasSounding), [stations]);
  const liveIso = liveData?.times?.[findLiveTimeIndex(liveData.times, forecastHour)] ?? validTimeIso;
  const vt =
    dataMode === 'live' && liveIso
      ? formatIsoValidTimes(liveIso, forecastHour)
      : formatValidTimes(baseDate, forecastHour);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 600;
    const H = 470;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padL = 52;
    const padR = 76; // wind barb staff column
    const padT = 18;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const pMax = 1020;
    const pMin = 100;
    const logMax = Math.log(pMax);
    const logMin = Math.log(pMin);
    const yOfP = (p: number) => padT + ((logMax - Math.log(p)) / (logMax - logMin)) * plotH;

    // Skew-T coordinate: skew shifts higher altitude right
    const tMin = -42;
    const tMax = 44;
    const skewFactor = 0.88;
    const xOfTP = (tC: number, p: number) => {
      const yNorm = (yOfP(1000) - yOfP(p)) / plotH; // 0 at bottom, ~1 at top
      const baseX = ((tC - tMin) / (tMax - tMin)) * plotW;
      return padL + baseX + yNorm * plotW * skewFactor;
    };

    // Background
    ctx.fillStyle = '#060a13';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#09101f';
    ctx.fillRect(padL, padT, plotW, plotH);

    // Clip to thermodynamic plot area
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();

    // Skewed isotherms
    for (let t = -120; t <= 50; t += 10) {
      const isZero = t === 0;
      const isMinus20 = t === -20;
      ctx.strokeStyle = isZero
        ? 'rgba(56, 189, 248, 0.72)'
        : isMinus20
          ? 'rgba(129, 140, 248, 0.48)'
          : 'rgba(51, 65, 85, 0.46)';
      ctx.lineWidth = isZero ? 1.5 : 0.8;
      if (isMinus20) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(xOfTP(t, 1020), yOfP(1020));
      ctx.lineTo(xOfTP(t, 100), yOfP(100));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Dry adiabats (theta = const, T = theta * (p/1000)^0.2854 - 273.15)
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.2)';
    ctx.lineWidth = 0.8;
    for (let thetaC = -30; thetaC <= 140; thetaC += 15) {
      const thetaK = thetaC + 273.15;
      ctx.beginPath();
      for (let p = 1020; p >= 100; p -= 30) {
        const t = thetaK * Math.pow(p / 1000, 0.2854) - 273.15;
        const x = xOfTP(t, p);
        const y = yOfP(p);
        if (p === 1020) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Mixing ratio reference dashed lines
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.16)';
    ctx.setLineDash([2, 4]);
    for (const baseT of [-20, -10, 0, 10, 16, 22, 28]) {
      ctx.beginPath();
      ctx.moveTo(xOfTP(baseT, 1000), yOfP(1000));
      ctx.lineTo(xOfTP(baseT - 18, 400), yOfP(400));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Horizontal isobars
    const pTicks = [1000, 925, 850, 700, 500, 400, 300, 250, 200, 150, 100];
    for (const p of pTicks) {
      const y = yOfP(p);
      ctx.strokeStyle = p === 500 || p === 850 ? 'rgba(148, 163, 184, 0.42)' : 'rgba(51, 65, 85, 0.48)';
      ctx.lineWidth = p === 500 || p === 850 ? 1.1 : 0.75;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
    }

    // Parcel ascent curve
    const parcelPts: { x: number; y: number; envX: number; p: number }[] = [];
    let pT = sounding.levels[0].temp;
    for (let i = 0; i < sounding.levels.length; i++) {
      const lv = sounding.levels[i];
      if (i > 0) {
        const dz = Math.max(0, lv.height - sounding.levels[i - 1].height);
        const sat = lv.pressure <= sounding.indices.lclPressure;
        const gamma = sat ? (pT > 0 ? 0.0052 : 0.0068) : 0.0098;
        pT -= gamma * dz;
      }
      parcelPts.push({
        x: xOfTP(pT, lv.pressure),
        y: yOfP(lv.pressure),
        envX: xOfTP(lv.temp, lv.pressure),
        p: lv.pressure,
      });
    }

    // Positive buoyancy shading (CAPE)
    for (let i = 0; i < parcelPts.length - 1; i++) {
      const a = parcelPts[i];
      const b = parcelPts[i + 1];
      if (a.x > a.envX || b.x > b.envX) {
        ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
        ctx.beginPath();
        ctx.moveTo(a.envX, a.y);
        ctx.lineTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(b.envX, b.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Lifted parcel trace (amber dashed)
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    parcelPts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();
    ctx.setLineDash([]);

    // Dewpoint curve (emerald)
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    sounding.levels.forEach((lv, idx) => {
      const x = xOfTP(lv.dewpoint, lv.pressure);
      const y = yOfP(lv.pressure);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Temperature curve (coral red)
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    sounding.levels.forEach((lv, idx) => {
      const x = xOfTP(lv.temp, lv.pressure);
      const y = yOfP(lv.pressure);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Sample dots on mandatory levels
    for (const lv of sounding.levels) {
      if (!pTicks.includes(lv.pressure)) continue;
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath();
      ctx.arc(xOfTP(lv.temp, lv.pressure), yOfP(lv.pressure), 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath();
      ctx.arc(xOfTP(lv.dewpoint, lv.pressure), yOfP(lv.pressure), 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Frame border
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, padT, plotW, plotH);

    // Y-axis pressure labels
    const pTicksLabel = [1000, 925, 850, 700, 500, 400, 300, 250, 200, 150, 100];
    ctx.font = '600 10px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const p of pTicksLabel) {
      ctx.fillText(`${p}`, padL - 7, yOfP(p));
    }
    ctx.save();
    ctx.translate(14, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    ctx.fillText('PRESSURE (hPa)', 0, 0);
    ctx.restore();

    // X-axis bottom temperature labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let t = -40; t <= 40; t += 10) {
      const x = xOfTP(t, 1020);
      if (x >= padL && x <= padL + plotW) {
        ctx.fillStyle = t === 0 ? '#38bdf8' : '#94a3b8';
        ctx.fillText(`${t}°C`, x, padT + plotH + 7);
      }
    }

    // Wind barb staff panel on right
    const staffX = padL + plotW + 38;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(staffX, padT);
    ctx.lineTo(staffX, padT + plotH);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '600 9px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('WIND (kt)', staffX, padT + plotH + 8);

    for (const lv of sounding.levels) {
      if (![1000, 925, 850, 750, 700, 600, 500, 400, 300, 250, 200, 150, 100].includes(lv.pressure)) continue;
      const y = yOfP(lv.pressure);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(staffX, y, 2, 0, Math.PI * 2);
      ctx.fill();
      drawWindBarb(ctx, staffX, y, lv.windDir, lv.windSpeed, '#e2e8f0', '#060a13', 21);
    }
  }, [sounding]);

  const idx = sounding.indices;
  const capeColor = idx.cape >= 1500 ? 'text-rose-300' : idx.cape >= 600 ? 'text-amber-300' : 'text-emerald-300';

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[920px] bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Activity className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <h3 className="text-[13px] font-bold text-slate-100 truncate">
              T-lnP 温度对数压力探空图 · {station.name} ({station.id})
            </h3>
            <span className="hidden sm:inline font-mono text-[10.5px] text-amber-300">
              {vt.bt} BT · {sounding.isLive ? sounding.source : model} {vt.lead}
            </span>
            {loading && (
              <span className="inline-flex items-center gap-1 text-[10px] text-sky-300 font-mono">
                <RefreshCw className="w-3 h-3 animate-spin" />
                拉取实况...
              </span>
            )}
            {(error || liveData?.stale) && <span role="status" className="text-[10px] text-amber-300">{sounding.isLive ? '探空快照可能过期' : '实时探空不可用'}</span>}
          </div>
          <div className="flex items-center gap-2">
            <select
              className="micaps-select !h-[24px] text-[11px]"
              value={station.id}
              onChange={(e) => {
                const target = stations.find((s) => s.id === e.target.value);
                if (target) onChangeStation(target);
              }}
            >
              {(soundingStations.length ? soundingStations : stations).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.id}) - {s.province}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        {dataMode === 'live' && !sounding.isLive && <p role="status" className="p-4 text-sm">{loading ? '正在读取模式探空…' : '暂无可用模式探空'}</p>}
        <div hidden={dataMode === 'live' && !sounding.isLive} style={dataMode === 'live' && !sounding.isLive ? { display: 'none' } : undefined} className="p-3.5 grid grid-cols-1 lg:grid-cols-[1fr_272px] gap-3.5 overflow-y-auto">
          <div className="flex flex-col gap-2">
            <canvas
              ref={canvasRef}
              className="w-full h-auto rounded border border-[var(--micaps-border)] bg-[#060a13]"
            />
            <div className="flex flex-wrap items-center gap-4 px-1 text-[10.5px] text-slate-400">
              <span className="flex items-center gap-1.5"><i className="inline-block w-3.5 h-0.5 bg-rose-400" />环境层结温度 (T)</span>
              <span className="flex items-center gap-1.5"><i className="inline-block w-3.5 h-0.5 bg-emerald-400" />露点温度 (Td)</span>
              <span className="flex items-center gap-1.5"><i className="inline-block w-3.5 h-0 border-t-2 border-dashed border-amber-400" />地面抬升气块状态线</span>
              <span className="flex items-center gap-1.5"><i className="inline-block w-3 h-2 bg-orange-500/35 border border-orange-400/50" />正不稳定能量 (CAPE)</span>
              <span className="flex items-center gap-1.5"><i className="inline-block w-3.5 h-0.5 bg-sky-400" />0℃ 冰冻参考线</span>
            </div>
          </div>

          <div className="space-y-3 flex flex-col">
            {/* Convective stability indices */}
            <div className="bg-[#080d18] border border-[var(--micaps-border)] rounded-md p-2.5">
              <div className="text-[11px] font-semibold text-amber-300 mb-2">物理量与对流不稳定指数</div>
              <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums">
                <IndexBox label="CAPE" value={`${idx.cape}`} unit="J/kg" cls={capeColor} />
                <IndexBox label="CIN" value={`${idx.cin}`} unit="J/kg" cls="text-sky-300" />
                <IndexBox label="抬升指数 LI" value={`${idx.liftedIndex}`} unit="℃" cls={idx.liftedIndex < -2 ? 'text-rose-300' : 'text-slate-100'} />
                <IndexBox label="K 指数" value={`${idx.kIndex}`} unit="℃" cls={idx.kIndex >= 30 ? 'text-amber-300' : 'text-slate-100'} />
                <IndexBox label="沙氏指数 SI" value={`${idx.showalterIndex}`} unit="℃" cls="text-slate-100" />
                <IndexBox label="可降水量 PWAT" value={`${idx.pwat}`} unit="mm" cls="text-cyan-300" />
                <IndexBox label="0℃ 层高度" value={`${idx.freezingLevel}`} unit="m" cls="text-sky-200" />
                <IndexBox label="-20℃ 层高度" value={`${idx.minus20Level}`} unit="m" cls="text-indigo-200" />
                <IndexBox label="0-1km 切变" value={`${(idx.shear01 ?? 0).toFixed(1)}`} unit="m/s" cls={(idx.shear01 ?? 0) >= 10 ? 'text-amber-300' : 'text-slate-100'} />
                <IndexBox label="0-6km 切变" value={`${(idx.shear06 ?? 0).toFixed(1)}`} unit="m/s" cls={(idx.shear06 ?? 0) >= 20 ? 'text-rose-300' : 'text-emerald-300'} />
              </div>
              <div className="mt-2 pt-1.5 border-t border-slate-800 flex justify-between text-[10px] font-mono text-slate-400">
                <span>LCL: <b className="text-emerald-300">{idx.lclPressure} hPa</b></span>
                <span>ΔT85-50: <b className="text-amber-300">{(idx.dt850500 ?? 0).toFixed(1)}℃</b></span>
              </div>
            </div>

            {/* Compact Hodograph inset */}
            <div className="bg-[#080d18] border border-[var(--micaps-border)] rounded-md p-2 flex items-center gap-2.5">
              <svg viewBox="-52 -52 104 104" className="w-[82px] h-[82px] flex-shrink-0 bg-[#050911] rounded-full border border-slate-800">
                {[15, 30, 45].map((r) => (
                  <circle key={r} cx="0" cy="0" r={r} fill="none" stroke="#1e293b" strokeWidth="0.9" />
                ))}
                <line x1="-50" y1="0" x2="50" y2="0" stroke="#1e293b" strokeWidth="0.8" />
                <line x1="0" y1="-50" x2="0" y2="50" stroke="#1e293b" strokeWidth="0.8" />
                <polyline
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.8"
                  points={sounding.levels
                    .filter((l) => l.pressure >= 200)
                    .map((l) => {
                      const rad = (l.windDir * Math.PI) / 180;
                      const u = -l.windSpeed * Math.sin(rad);
                      const v = -l.windSpeed * Math.cos(rad);
                      const scale = 0.72;
                      return `${(u * scale).toFixed(1)},${(-v * scale).toFixed(1)}`;
                    })
                    .join(' ')}
                />
                {sounding.levels
                  .filter((l) => [1000, 850, 700, 500, 200].includes(l.pressure))
                  .map((l) => {
                    const rad = (l.windDir * Math.PI) / 180;
                    const x = -l.windSpeed * Math.sin(rad) * 0.72;
                    const y = l.windSpeed * Math.cos(rad) * 0.72;
                    const c = l.pressure >= 850 ? '#f87171' : l.pressure >= 500 ? '#34d399' : '#c084fc';
                    return <circle key={l.pressure} cx={x} cy={y} r="2.6" fill={c} />;
                  })}
              </svg>
              <div className="text-[9.5px] text-slate-400 space-y-1">
                <div className="font-semibold text-slate-200 text-[10.5px]">风廓线 Hodograph</div>
                <div>同心圈间隔 20 / 40 / 60 m/s</div>
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 font-mono">
                  <span className="text-rose-300">● 低层</span>
                  <span className="text-emerald-300">● 中层</span>
                  <span className="text-purple-300">● 200</span>
                </div>
              </div>
            </div>

            {/* Mandatory level table */}
            <div className="bg-[#080d18] border border-[var(--micaps-border)] rounded-md overflow-hidden flex-1">
              <div className="px-2.5 py-1.5 bg-[#0f172a] border-b border-[var(--micaps-border)] text-[10.5px] font-semibold text-slate-200">
                规定等压面特性报文
              </div>
              <table className="w-full text-[10px] font-mono tabular-nums">
                <thead className="text-slate-400 border-b border-slate-800 bg-[#070b14]">
                  <tr>
                    <th className="py-1 px-2 text-left">P(hPa)</th>
                    <th className="py-1 px-1 text-right">H(m)</th>
                    <th className="py-1 px-1 text-right">T</th>
                    <th className="py-1 px-1 text-right">Td</th>
                    <th className="py-1 px-2 text-right">风(°/m)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {sounding.levels
                    .filter((l) => [1000, 925, 850, 700, 500, 400, 300, 200, 100].includes(l.pressure))
                    .map((l) => (
                      <tr key={l.pressure} className="hover:bg-slate-800/40">
                        <td className="py-1 px-2 text-sky-300 font-semibold">{l.pressure}</td>
                        <td className="py-1 px-1 text-right text-slate-300">{l.height}</td>
                        <td className="py-1 px-1 text-right text-rose-300">{l.temp.toFixed(1)}</td>
                        <td className="py-1 px-1 text-right text-emerald-300">{l.dewpoint.toFixed(1)}</td>
                        <td className="py-1 px-2 text-right text-slate-200">
                          {l.windDir}/{l.windSpeed.toFixed(0)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function IndexBox({ label, value, unit, cls }: { label: string; value: string; unit: string; cls: string }) {
  return (
    <div className="p-1.5 rounded bg-[#060a13] border border-slate-800">
      <div className="text-[9px] text-slate-400 font-sans">{label}</div>
      <div className={`text-[13px] font-bold leading-tight mt-0.5 ${cls}`}>
        {value} <span className="text-[9px] font-normal text-slate-500">{unit}</span>
      </div>
    </div>
  );
}
