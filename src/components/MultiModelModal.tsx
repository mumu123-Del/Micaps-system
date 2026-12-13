'use client';

import { useEffect, useMemo, useState } from 'react';
import { BarChart3, RefreshCw, X } from 'lucide-react';
import { computeStationVerification } from '@/lib/diagnostics';
import { formatIsoValidTimes, formatValidTimes } from '@/lib/layers';
import type { DataMode, LiveStationsPayload, NwpModel, StationObservation, StationRecord } from '@/lib/types';
import { buildLiveStationMeteogram, buildStationMeteogram } from '@/lib/weatherData';

interface MultiModelModalProps {
  dataMode: DataMode;
  station: StationObservation;
  stationRecords: StationRecord[];
  onChangeStationId: (id: string) => void;
  liveStationsByModel: Partial<Record<NwpModel, LiveStationsPayload>>;
  loading: boolean;
  baseDate: string;
  timeIdx: number;
  forecastHour: number;
  onClose: () => void;
}

type MetricKey = 'temp' | 'pressure' | 'wind' | 'precip';

const MODEL_STYLES: { id: NwpModel; label: string; color: string; dash?: string }[] = [
  { id: 'OBS', label: 'NOAA GFS (参考)', color: '#f8fafc' },
  { id: 'ECMWF', label: 'ECMWF IFS 0.25°', color: '#38bdf8', dash: '6 3' },
  { id: 'GRAPES', label: 'CMA-GFS / GRAPES', color: '#34d399', dash: '2.5 2.5' },
];

export default function MultiModelModal({
  dataMode,
  station,
  stationRecords,
  onChangeStationId,
  liveStationsByModel,
  loading,
  baseDate,
  timeIdx,
  forecastHour,
  onClose,
}: MultiModelModalProps) {
  const [metric, setMetric] = useState<MetricKey>('temp');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const seriesByModel = useMemo(() => {
    const out: Record<NwpModel, { hour: number; val: number; label: string }[]> = {
      OBS: [],
      ECMWF: [],
      GRAPES: [],
    };
    const pick = (p: { temp: number; pressure: number; windSpeed: number; precip3h: number }) =>
      metric === 'temp' ? p.temp : metric === 'pressure' ? p.pressure : metric === 'wind' ? p.windSpeed : p.precip3h;

    for (const m of ['OBS', 'ECMWF', 'GRAPES'] as NwpModel[]) {
      const payload = liveStationsByModel[m];
      if (dataMode === 'live' && payload) {
        const pts = buildLiveStationMeteogram(payload, station.id);
        out[m] = pts.map((pt, i) => ({
          hour: pt.hour,
          val: pick(pt),
          label: formatIsoValidTimes(payload.times[i], pt.hour).tickLabel,
        }));
      } else if (dataMode === 'demo') {
        const pts = buildStationMeteogram(station, m);
        out[m] = pts.map((pt) => ({
          hour: pt.hour,
          val: pick(pt),
          label: formatValidTimes(baseDate, pt.hour).shortBt,
        }));
      }
    }
    return out;
  }, [dataMode, liveStationsByModel, station, metric, baseDate]);

  const activeSeries = MODEL_STYLES.filter((m) => seriesByModel[m.id].length > 0);
  const allVals = activeSeries.flatMap((m) => seriesByModel[m.id].map((p) => p.val));
  const minV = allVals.length ? Math.floor(Math.min(...allVals) - (metric === 'precip' ? 0 : 1.5)) : 0;
  const maxV = allVals.length ? Math.ceil(Math.max(...allVals) + (metric === 'precip' ? 3 : 1.5)) : 10;
  const clampedMin = metric === 'precip' || metric === 'wind' ? Math.max(0, minV) : minV;
  const span = Math.max(2, maxV - clampedMin);

  const W = 740;
  const H = 248;
  const padL = 48;
  const padR = 18;
  const padT = 16;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const count = Math.max(2, ...activeSeries.map((m) => seriesByModel[m.id].length));
  const xOf = (i: number) => padL + (i / (count - 1)) * plotW;
  const yOf = (v: number) => padT + ((maxV - v) / span) * plotH;

  // Ensemble min-max spread polygon
  const spreadPath = useMemo(() => {
    if (activeSeries.length < 2) return '';
    const upper: string[] = [];
    const lower: string[] = [];
    for (let i = 0; i < count; i++) {
      const vals = activeSeries.map((m) => seriesByModel[m.id][i]?.val).filter((v): v is number => typeof v === 'number');
      if (vals.length === 0) continue;
      upper.push(`${upper.length === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(Math.max(...vals)).toFixed(1)}`);
      lower.unshift(`L${xOf(i).toFixed(1)},${yOf(Math.min(...vals)).toFixed(1)}`);
    }
    return upper.length >= 2 ? `${upper.join(' ')} ${lower.join(' ')} Z` : '';
  }, [activeSeries, seriesByModel, count, maxV, span]);

  const unit = metric === 'temp' ? '℃' : metric === 'pressure' ? 'hPa' : metric === 'wind' ? 'm/s' : 'mm/3h';
  const useLive = dataMode === 'live';

  // Quantitative 66-station verification against OBS / GFS reference
  const scores = useMemo(() => {
    const vMetric = metric === 'precip' ? 'z500' : metric;
    return [
      computeStationVerification(stationRecords, liveStationsByModel.OBS ?? null, liveStationsByModel.ECMWF ?? null, 'ECMWF', 'ECMWF IFS 0.25°', vMetric, timeIdx, forecastHour, useLive),
      computeStationVerification(stationRecords, liveStationsByModel.OBS ?? null, liveStationsByModel.GRAPES ?? null, 'GRAPES', 'CMA-GFS / GRAPES', vMetric, timeIdx, forecastHour, useLive),
    ];
  }, [stationRecords, liveStationsByModel, metric, timeIdx, forecastHour, useLive]);

  const refAxis = activeSeries[0] ? seriesByModel[activeSeries[0].id] : [];

  return (
    <div className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-[820px] bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BarChart3 className="w-4 h-4 text-sky-400 flex-shrink-0" />
            <h3 className="text-[13px] font-bold text-slate-100 truncate">
              多模式对比时序 · 集合离散包络 · 全国66站检验 ({station.name} {station.id})
            </h3>
            {loading && <RefreshCw className="w-3.5 h-3.5 text-sky-400 animate-spin" />}
          </div>
          <div className="flex items-center gap-2">
            <select
              className="micaps-select !h-[23px] text-[11px]"
              value={station.id}
              onChange={(e) => onChangeStationId(e.target.value)}
            >
              {stationRecords.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
              ))}
            </select>
            <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3.5">
          {/* Metric switcher + legend */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1">
              {(
                [
                  ['temp', '2m 气温 (℃)'],
                  ['pressure', '海平面气压 (hPa)'],
                  ['wind', '10m 风速 (m/s)'],
                  ['precip', '3h 降水 (mm)'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMetric(k)}
                  className={`tool-pill-btn ${metric === k ? 'active' : ''}`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 text-[10.5px] text-slate-300">
              {MODEL_STYLES.map((m) => (
                <span key={m.id} className="flex items-center gap-1.5">
                  <svg width="16" height="6"><line x1="0" y1="3" x2="16" y2="3" stroke={m.color} strokeWidth="2" strokeDasharray={m.dash} /></svg>
                  {m.label}
                </span>
              ))}
            </div>
          </div>

          {/* SVG multi-model comparison chart */}
          <div className="bg-[#060a13] border border-[var(--micaps-border)] rounded-md p-2">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const v = maxV - f * span;
                const y = padT + f * plotH;
                return (
                  <g key={f}>
                    <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#1e293b" strokeWidth="0.9" />
                    <text x={padL - 7} y={y + 3.5} fontSize="10" fill="#64748b" textAnchor="end" fontFamily="monospace">
                      {metric === 'pressure' ? v.toFixed(0) : v.toFixed(1)}
                    </text>
                  </g>
                );
              })}
              {spreadPath && <path d={spreadPath} fill="rgba(56, 189, 248, 0.12)" />}
              {activeSeries.map((m) => {
                const pts = seriesByModel[m.id];
                const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.val).toFixed(1)}`).join(' ');
                return (
                  <path
                    key={m.id}
                    d={d}
                    fill="none"
                    stroke={m.color}
                    strokeWidth={m.id === 'OBS' ? 2.2 : 1.9}
                    strokeDasharray={m.dash}
                  />
                );
              })}
              {refAxis.map((pt, i) =>
                i % 2 === 0 || i === refAxis.length - 1 ? (
                  <text key={i} x={xOf(i)} y={H - 8} fontSize="9.5" fill="#94a3b8" textAnchor="middle" fontFamily="monospace">
                    {pt.label}
                  </text>
                ) : null
              )}
              <text x={padL + 4} y={padT + 10} fontSize="9.5" fill="#64748b" fontFamily="monospace">
                阴影区 = 多模式离散包络 (Max–Min) · 单位: {unit}
              </text>
            </svg>
          </div>

          {/* 66-station quantitative verification table */}
          <div className="bg-[#080d18] border border-[var(--micaps-border)] rounded-md overflow-hidden">
            <div className="px-3 py-1.5 bg-[#0f172a] border-b border-[var(--micaps-border)] flex items-center justify-between text-[11px]">
              <span className="font-semibold text-amber-300">
                全国 66 站横向一致性 / 误差检验（以 {useLive ? 'NOAA GFS 实时分析' : '实况基准场'} 为参照 · +{forecastHour}h）
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                要素: {metric === 'temp' ? 'T2m (℃)' : metric === 'pressure' ? 'MSLP (hPa)' : metric === 'wind' ? 'WS10m (m/s)' : '500hPa 高度 (dagpm)'}
              </span>
            </div>
            <table className="w-full text-[11px] font-mono tabular-nums">
              <thead className="bg-[#060a13] text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-1.5 px-3 text-left font-sans">参与检验模式</th>
                  <th className="py-1.5 px-3 text-right">样本站数</th>
                  <th className="py-1.5 px-3 text-right">平均偏差 Bias</th>
                  <th className="py-1.5 px-3 text-right">平均绝对误差 MAE</th>
                  <th className="py-1.5 px-3 text-right">均方根误差 RMSE</th>
                  <th className="py-1.5 px-3 text-right">空间相关系数 R</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {scores.map((sc) => (
                  <tr key={sc.model} className="hover:bg-slate-800/35">
                    <td className="py-2 px-3 font-sans font-semibold text-slate-100">{sc.label}</td>
                    <td className="py-2 px-3 text-right text-slate-300">{sc.count}</td>
                    <td className={`py-2 px-3 text-right ${sc.bias > 0 ? 'text-rose-300' : sc.bias < 0 ? 'text-sky-300' : 'text-slate-300'}`}>
                      {sc.bias > 0 ? `+${sc.bias}` : sc.bias}
                    </td>
                    <td className="py-2 px-3 text-right text-amber-200">{sc.mae}</td>
                    <td className="py-2 px-3 text-right text-emerald-300 font-bold">{sc.rmse}</td>
                    <td className="py-2 px-3 text-right text-sky-300">{sc.corr.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
