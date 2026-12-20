import React, { useMemo, useState } from 'react';
import { MODEL_META } from '../data/soundingCases';
import { ModelId, SoundingLevel } from '../types/sounding';
import { computeLayerVerification } from '../utils/thermo';

export type ErrorMetric = 'deltaT' | 'deltaTd' | 'deltaWindSpeed' | 'deltaQ' | 'vectorWindError';

interface VerticalErrorChartProps {
  metric?: ErrorMetric;
  onMetricChange?: (value: ErrorMetric) => void;
  obs: SoundingLevel[];
  models: Record<ModelId, SoundingLevel[]>;
  activeModels: ModelId[];
  primaryModel: ModelId;
  hoverPressure: number | null;
  onHoverPressure: (p: number | null) => void;
}

const METRIC_META: Record<ErrorMetric, { label: string; unit: string; minRange: number }> = {
  deltaT: { label: '温度 ΔT', unit: '℃', minRange: 3.0 },
  deltaTd: { label: '露点 ΔTd', unit: '℃', minRange: 4.5 },
  deltaWindSpeed: { label: '风速 ΔV', unit: 'm/s', minRange: 5.0 },
  vectorWindError: { label: '|ΔUV|', unit: 'm/s', minRange: 5 },
  deltaQ: { label: '混合比 Δr', unit: 'g/kg', minRange: 3.0 },
};

const PROFILE_PRESSURES = [1000, 975, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300, 250, 200, 150, 100];

export const VerticalErrorChart: React.FC<VerticalErrorChartProps> = ({
  obs,
  models,
  activeModels,
  metric: selectedMetric,
  onMetricChange,
  primaryModel,
  hoverPressure,
  onHoverPressure,
}) => {
  const [localMetric, setMetric] = useState<ErrorMetric>('deltaT');
  const metric = selectedMetric ?? localMetric;

  const width = 360;
  const height = 235;
  const padLeft = 42;
  const padRight = 16;
  const padTop = 14;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const pBottom = 1050;
  const pTop = 100;
  const lnB = Math.log(pBottom);
  const lnT = Math.log(pTop);

  const pToY = (p: number) => padTop + ((Math.log(p) - lnT) / (lnB - lnT)) * plotH;
  const yToP = (y: number) => {
    const f = Math.max(0, Math.min(1, (y - padTop) / plotH));
    return Math.round(Math.exp(lnT + f * (lnB - lnT)));
  };

  const verifications = useMemo(() => {
    return activeModels.map((mId) => ({
      id: mId,
      meta: MODEL_META[mId],
      ...computeLayerVerification(obs, models[mId], PROFILE_PRESSURES),
    }));
  }, [obs, models, activeModels]);

  const maxAbs = useMemo(() => {
    let peak = METRIC_META[metric].minRange;
    verifications.forEach((v) => {
      v.rows.forEach((r) => {
        const val = Math.abs(r[metric]);
        if (val > peak) peak = Math.ceil(val * 1.15);
      });
    });
    return peak;
  }, [verifications, metric]);

  const valToX = (v: number) => padLeft + ((v + maxAbs) / (2 * maxAbs)) * plotW;
  const zeroX = valToX(0);

  const primaryVer = verifications.find((v) => v.id === primaryModel) ?? verifications[0];

  return (
    <div>
      {/* Metric Selector Tabs */}
      <div className="mb-2 flex items-center justify-between gap-1">
        <div className="flex flex-wrap gap-1">
          {(Object.keys(METRIC_META) as ErrorMetric[]).map((m) => {
            const active = metric === m;
            return (
              <button
                key={m}
                onClick={() => (onMetricChange ?? setMetric)(m)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'bg-slate-800/70 text-slate-400 border border-slate-700/60 hover:text-slate-200'
                }`}
              >
                {METRIC_META[m].label}
              </button>
            );
          })}
        </div>
        <span className="font-mono-num text-[10px] text-slate-500">
          模式 − 参考 ({METRIC_META[metric].unit})
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto rounded-md bg-[#0B111C] border border-slate-800"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const y = ((e.clientY - rect.top) / rect.height) * height;
          if (y >= padTop && y <= height - padBottom) {
            onHoverPressure(yToP(y));
          } else {
            onHoverPressure(null);
          }
        }}
        onMouseLeave={() => onHoverPressure(null)}
      >
        {/* Horizontal Pressure Grid */}
        {[1000, 850, 700, 500, 300, 200, 100].map((p) => {
          const y = pToY(p);
          return (
            <g key={`ep-${p}`}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#1E293B" strokeWidth={0.8} />
              <text
                x={padLeft - 5}
                y={y + 3}
                fill="#94A3B8"
                fontSize={9}
                fontFamily="JetBrains Mono, monospace"
                textAnchor="end"
              >
                {p}
              </text>
            </g>
          );
        })}

        {/* Vertical Zero Line & Symmetric Ticks */}
        {[-maxAbs, -maxAbs / 2, 0, maxAbs / 2, maxAbs].map((tick, idx) => {
          const x = valToX(tick);
          const isZero = idx === 2;
          return (
            <g key={`tick-${idx}`}>
              <line
                x1={x}
                y1={padTop}
                x2={x}
                y2={height - padBottom}
                stroke={isZero ? '#64748B' : '#1E293B'}
                strokeWidth={isZero ? 1.2 : 0.75}
                strokeDasharray={isZero ? undefined : '2 3'}
              />
              <text
                x={x}
                y={height - 8}
                fill={isZero ? '#E2E8F0' : '#64748B'}
                fontSize={9}
                fontFamily="JetBrains Mono, monospace"
                textAnchor="middle"
              >
                {tick > 0 ? `+${tick.toFixed(1)}` : tick.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Primary Model Horizontal Deviation Bars */}
        {primaryVer &&
          primaryVer.rows.map((r) => {
            const y = pToY(r.pressure);
            const val = r[metric];
            const x = valToX(val);
            const barX = Math.min(zeroX, x);
            const barW = Math.max(1.5, Math.abs(x - zeroX));
            const positive = val >= 0;
            return (
              <rect
                key={`bar-${r.pressure}`}
                x={barX}
                y={y - 3.5}
                width={barW}
                height={7}
                rx={1.5}
                fill={positive ? '#F87171' : '#38BDF8'}
                fillOpacity={0.28}
              />
            );
          })}

        {/* All Active Model Deviation Polylines */}
        {verifications.map((v) => {
          const d = v.rows
            .map(
              (r, idx) =>
                `${idx === 0 ? 'M' : 'L'}${valToX(r[metric]).toFixed(1)},${pToY(r.pressure).toFixed(1)}`
            )
            .join(' ');
          return (
            <g key={`err-line-${v.id}`}>
              <path
                d={d}
                fill="none"
                stroke={v.meta.color}
                strokeWidth={v.id === primaryModel ? 2.1 : 1.5}
                strokeDasharray={v.id === primaryModel ? undefined : v.meta.dash}
              />
              {v.rows.map((r) => (
                <circle
                  key={`dot-${v.id}-${r.pressure}`}
                  cx={valToX(r[metric])}
                  cy={pToY(r.pressure)}
                  r={v.id === primaryModel ? 2.4 : 1.8}
                  fill={v.meta.color}
                />
              ))}
            </g>
          );
        })}

        {/* Synchronized Hover Line */}
        {hoverPressure !== null && hoverPressure >= pTop && hoverPressure <= pBottom && (
          <line
            x1={padLeft}
            y1={pToY(hoverPressure)}
            x2={width - padRight}
            y2={pToY(hoverPressure)}
            stroke="#94A3B8"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
        )}
      </svg>
    </div>
  );
};
