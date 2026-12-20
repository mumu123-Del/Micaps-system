import React, { useMemo } from 'react';
import { MODEL_META } from '../data/soundingCases';
import { ModelId, SoundingLevel } from '../types/sounding';
import {
  computeBunkersMotion,
  interpolateAtHeight,
  interpolateAtPressure,
  windToUV,
} from '../utils/thermo';

interface HodographChartProps {
  obs: SoundingLevel[];
  models: Record<ModelId, SoundingLevel[]>;
  activeModels: ModelId[];
  primaryModel: ModelId;
  hoverPressure: number | null;
}

const ALT_BANDS = [
  { min: 0, max: 1000, color: '#F87171', label: '0-1km' },
  { min: 1000, max: 3000, color: '#FBBF24', label: '1-3km' },
  { min: 3000, max: 6000, color: '#34D399', label: '3-6km' },
  { min: 6000, max: 12000, color: '#38BDF8', label: '6-12km' },
];

export const HodographChart: React.FC<HodographChartProps> = ({
  obs,
  models,
  activeModels,
  primaryModel,
  hoverPressure,
}) => {
  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 136;

  // Determine ring max speed (either 40 or 50 m/s)
  const maxSpd = useMemo(() => {
    const all = [obs, ...activeModels.map((m) => models[m])].flat();
    const peak = Math.max(...all.map((l) => l.windSpeed), 30);
    return peak > 38 ? 50 : 40;
  }, [obs, models, activeModels]);

  const uvToXY = (u: number, v: number) => ({
    x: cx + (u / maxSpd) * radius,
    y: cy - (v / maxSpd) * radius,
  });

  // Sample OBS hodograph smoothly every 250 m up to 12 km
  const obsSegments = useMemo(() => {
    const pts: { h: number; x: number; y: number; u: number; v: number }[] = [];
    const sfcH = Math.min(...obs.map((l) => l.height));
    const maxAgl = Math.min(12000, Math.max(...obs.map((l) => l.height)) - sfcH);

    for (let h = 0; h <= maxAgl; h += 250) {
      const lvl = interpolateAtHeight(obs, h);
      const uv = windToUV(lvl.windDir, lvl.windSpeed);
      const xy = uvToXY(uv.u, uv.v);
      pts.push({ h, ...xy, ...uv });
    }

    return ALT_BANDS.map((band) => {
      const bandPts = pts.filter((p) => p.h >= band.min && p.h <= band.max);
      if (bandPts.length < 2) return null;
      const d = bandPts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');
      return { ...band, d };
    }).filter(Boolean) as { min: number; max: number; color: string; label: string; d: string }[];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obs, maxSpd]);

  const obsMarkers = useMemo(() => {
    return [0, 1000, 3000, 6000, 9000].map((h) => {
      const lvl = interpolateAtHeight(obs, h);
      const uv = windToUV(lvl.windDir, lvl.windSpeed);
      const xy = uvToXY(uv.u, uv.v);
      return { km: h / 1000, ...xy };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obs, maxSpd]);

  const modelPaths = useMemo(() => {
    return activeModels.map((mId) => {
      const mLevels = models[mId];
      const sfcH = Math.min(...mLevels.map((l) => l.height));
      const maxAgl = Math.min(12000, Math.max(...mLevels.map((l) => l.height)) - sfcH);
      const pts: string[] = [];
      for (let h = 0; h <= maxAgl; h += 500) {
        const lvl = interpolateAtHeight(mLevels, h);
        const uv = windToUV(lvl.windDir, lvl.windSpeed);
        const xy = uvToXY(uv.u, uv.v);
        pts.push(`${pts.length === 0 ? 'M' : 'L'}${xy.x.toFixed(1)},${xy.y.toFixed(1)}`);
      }
      return {
        id: mId,
        meta: MODEL_META[mId],
        d: pts.join(' '),
        isPrimary: mId === primaryModel,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [models, activeModels, primaryModel, maxSpd]);

  const obsBunkers = useMemo(() => computeBunkersMotion(obs), [obs]);
  const obsRmXY = uvToXY(obsBunkers.right.u, obsBunkers.right.v);

  const primaryRmXY = useMemo(() => {
    if (!activeModels.includes(primaryModel)) return null;
    const bm = computeBunkersMotion(models[primaryModel]);
    return uvToXY(bm.right.u, bm.right.v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [models, primaryModel, activeModels, maxSpd]);

  // 0-6 km shear line for OBS
  const shear0 = obsMarkers[0];
  const shear6 = obsMarkers[3];

  // Synchronized hover points
  const hoverPts = useMemo(() => {
    if (hoverPressure === null) return null;
    const o = interpolateAtPressure(obs, hoverPressure);
    const oUv = windToUV(o.windDir, o.windSpeed);
    const oXy = uvToXY(oUv.u, oUv.v);
    const mPts = activeModels.map((mId) => {
      const m = interpolateAtPressure(models[mId], hoverPressure);
      const mUv = windToUV(m.windDir, m.windSpeed);
      return {
        id: mId,
        color: MODEL_META[mId].color,
        ...uvToXY(mUv.u, mUv.v),
      };
    });
    return { obs: oXy, models: mPts };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoverPressure, obs, models, activeModels, maxSpd]);

  const rings = maxSpd === 50 ? [10, 20, 30, 40, 50] : [10, 20, 30, 40];

  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[330px] h-auto">
        {/* Background */}
        <circle cx={cx} cy={cy} r={radius + 8} fill="#0B111C" stroke="#1E293B" strokeWidth={1} />

        {/* Polar Rings */}
        {rings.map((spd) => {
          const r = (spd / maxSpd) * radius;
          return (
            <g key={`ring-${spd}`}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke="#1E293B"
                strokeWidth={spd === 20 || spd === 40 ? 1 : 0.75}
                strokeDasharray={spd % 20 === 0 ? undefined : '3 3'}
              />
              <text
                x={cx + 3}
                y={cy - r + 10}
                fill="#64748B"
                fontSize={9}
                fontFamily="JetBrains Mono, monospace"
              >
                {spd}
              </text>
            </g>
          );
        })}

        {/* Crosshair Axes */}
        <line x1={cx - radius} y1={cy} x2={cx + radius} y2={cy} stroke="#1E293B" strokeWidth={1} />
        <line x1={cx} y1={cy - radius} x2={cx} y2={cy + radius} stroke="#1E293B" strokeWidth={1} />

        {/* Cardinal Directions */}
        <text x={cx} y={cy - radius - 10} fill="#94A3B8" fontSize={9.5} textAnchor="middle">
          N (m/s)
        </text>
        <text x={cx + radius + 10} y={cy + 3} fill="#64748B" fontSize={9.5} textAnchor="start">
          E
        </text>
        <text x={cx} y={cy + radius + 14} fill="#64748B" fontSize={9.5} textAnchor="middle">
          S
        </text>
        <text x={cx - radius - 10} y={cy + 3} fill="#64748B" fontSize={9.5} textAnchor="end">
          W
        </text>

        {/* 0-6 km Shear Vector (OBS) */}
        {shear0 && shear6 && (
          <line
            x1={shear0.x}
            y1={shear0.y}
            x2={shear6.x}
            y2={shear6.y}
            stroke="#94A3B8"
            strokeOpacity={0.45}
            strokeWidth={1.2}
            strokeDasharray="3 3"
          />
        )}

        {/* Active Model Hodographs (Dashed) */}
        {modelPaths.map((mp) => (
          <path
            key={`hodo-${mp.id}`}
            d={mp.d}
            fill="none"
            stroke={mp.meta.color}
            strokeWidth={mp.isPrimary ? 2 : 1.5}
            strokeDasharray={mp.meta.dash}
            strokeOpacity={0.9}
          />
        ))}

        {/* OBS Height-Coded Hodograph */}
        {obsSegments.map((seg) => (
          <path
            key={`obs-hodo-${seg.label}`}
            d={seg.d}
            fill="none"
            stroke={seg.color}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* OBS Height Labels */}
        {obsMarkers.map((m) => (
          <g key={`mk-${m.km}`} transform={`translate(${m.x}, ${m.y})`}>
            <circle r={2.8} fill="#0B111C" stroke="#E2E8F0" strokeWidth={1.3} />
            <text
              x={5}
              y={-4}
              fill="#CBD5E1"
              fontSize={9}
              fontFamily="JetBrains Mono, monospace"
            >
              {m.km}k
            </text>
          </g>
        ))}

        {/* Bunkers Storm Motion RM Markers */}
        <g transform={`translate(${obsRmXY.x}, ${obsRmXY.y})`}>
          <circle r={4} fill="none" stroke="#F43F5E" strokeWidth={1.4} />
          <text x={6} y={3} fill="#FDA4AF" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
            RM基准
          </text>
        </g>
        {primaryRmXY && (
          <g transform={`translate(${primaryRmXY.x}, ${primaryRmXY.y})`}>
            <rect x={-3} y={-3} width={6} height={6} fill="none" stroke={MODEL_META[primaryModel].color} strokeWidth={1.3} />
          </g>
        )}

        {/* Synchronized Hover Highlight */}
        {hoverPts && (
          <g>
            <circle
              cx={hoverPts.obs.x}
              cy={hoverPts.obs.y}
              r={4.5}
              fill="#F87171"
              stroke="#FFFFFF"
              strokeWidth={1.3}
            />
            {hoverPts.models.map((mp) => (
              <circle
                key={`hh-${mp.id}`}
                cx={mp.x}
                cy={mp.y}
                r={3.5}
                fill={mp.color}
                stroke="#0B111C"
                strokeWidth={1}
              />
            ))}
          </g>
        )}
      </svg>

      {/* Legend */}
      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10.5px] text-slate-400">
        {ALT_BANDS.map((b) => (
          <span key={b.label} className="inline-flex items-center gap-1">
            <span className="h-1.5 w-3 rounded-full" style={{ backgroundColor: b.color }} />
            {b.label}
          </span>
        ))}
        {activeModels.map((mId) => (
          <span key={mId} className="inline-flex items-center gap-1">
            <span
              className="h-0.5 w-3.5 border-t-2 border-dashed"
              style={{ borderColor: MODEL_META[mId].color }}
            />
            <span style={{ color: MODEL_META[mId].color }}>{MODEL_META[mId].shortName}</span>
          </span>
        ))}
      </div>
    </div>
  );
};
