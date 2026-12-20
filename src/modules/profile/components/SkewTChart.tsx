import React, { useMemo, useRef, useState } from 'react';
import { MODEL_META } from '../data/soundingCases';
import { ConvectiveIndices, ModelId, SoundingLevel } from '../types/sounding';
import {
  calcRH,
  dryAdiabatTemp,
  generateMoistAdiabatCurve,
  interpolateAtPressure,
  tempFromMixingRatio,
} from '../utils/thermo';

export interface SkewTLayerToggles {
  isotherms: boolean;
  dryAdiabats: boolean;
  moistAdiabats: boolean;
  mixingRatio: boolean;
  parcelAndCape: boolean;
  biasShading: boolean;
}

interface SkewTChartProps {
  obs: SoundingLevel[];
  models: Record<ModelId, SoundingLevel[]>;
  activeModels: ModelId[];
  primaryModel: ModelId;
  obsIndices: ConvectiveIndices;
  layers: SkewTLayerToggles;
  zoomPbl: boolean;
  hoverPressure: number | null;
  onHoverPressure: (p: number | null) => void;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}

const WIND_PRESSURES_FULL = [
  1000, 950, 925, 850, 800, 750, 700, 600, 500, 400, 300, 250, 200, 150, 100,
];
const WIND_PRESSURES_ZOOM = [
  1000, 975, 950, 925, 900, 870, 850, 800, 750, 700, 650, 600, 550, 500, 450,
];

/** Render a standard meteorological wind barb (2 m/s half, 4 m/s full, 20 m/s pennant) */
function WindBarb({
  x,
  y,
  dirDeg,
  speedMs,
  color,
}: {
  x: number;
  y: number;
  dirDeg: number;
  speedMs: number;
  color: string;
}) {
  if (speedMs < 0.8) {
    return (
      <g transform={`translate(${x}, ${y})`}>
        <circle r={3} fill="none" stroke={color} strokeWidth={1.2} />
      </g>
    );
  }

  const len = 24;
  // Wind barbs point into the direction FROM which wind blows.
  // 0 deg = North (up, -y), 90 deg = East (right, +x).
  // So rotating around origin by dirDeg puts staff pointing along (0, -len) when dir=0.
  let rem = Math.round(speedMs);
  const pennants = Math.floor(rem / 20);
  rem -= pennants * 20;
  const fullBarbs = Math.floor(rem / 4);
  rem -= fullBarbs * 4;
  const halfBarbs = rem >= 2 ? 1 : 0;

  const elements: React.ReactNode[] = [];
  let cursorY = -len;
  const step = 3.6;

  for (let i = 0; i < pennants; i++) {
    elements.push(
      <polygon
        key={`p-${i}`}
        points={`0,${cursorY} 8,${cursorY + 2.2} 0,${cursorY + 4.4}`}
        fill={color}
      />
    );
    cursorY += 5.4;
  }
  for (let i = 0; i < fullBarbs; i++) {
    elements.push(
      <line
        key={`f-${i}`}
        x1={0}
        y1={cursorY}
        x2={8.5}
        y2={cursorY - 2.6}
        stroke={color}
        strokeWidth={1.35}
        strokeLinecap="round"
      />
    );
    cursorY += step;
  }
  if (halfBarbs > 0) {
    if (pennants === 0 && fullBarbs === 0) {
      cursorY += 3;
    }
    elements.push(
      <line
        key="h-0"
        x1={0}
        y1={cursorY}
        x2={4.8}
        y2={cursorY - 1.5}
        stroke={color}
        strokeWidth={1.35}
        strokeLinecap="round"
      />
    );
  }

  return (
    <g transform={`translate(${x}, ${y}) rotate(${dirDeg})`}>
      <circle cx={0} cy={0} r={1.8} fill={color} />
      <line x1={0} y1={0} x2={0} y2={-len} stroke={color} strokeWidth={1.3} />
      {elements}
    </g>
  );
}

export const SkewTChart: React.FC<SkewTChartProps> = ({
  obs,
  models,
  activeModels,
  primaryModel,
  obsIndices,
  layers,
  zoomPbl,
  hoverPressure,
  onHoverPressure,
  svgRef,
}) => {
  const localRef = useRef<SVGSVGElement | null>(null);
  const activeSvgRef = svgRef ?? localRef;
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);

  const width = 900;
  const height = 650;
  const plotLeft = 56;
  const plotTop = 28;
  const plotBottom = 612;
  const plotHeight = plotBottom - plotTop;

  const staffCount = 1 + Math.max(activeModels.length, 1);
  const staffColWidth = 48;
  const windAreaWidth = staffCount * staffColWidth + 20;
  const plotRight = width - windAreaWidth - 10;
  const plotWidth = plotRight - plotLeft;

  const pBottom = 1050;
  const pTop = zoomPbl ? 450 : 100;
  const tMin = zoomPbl ? -16 : -42;
  const tMax = zoomPbl ? 42 : 46;
  const skewFactor = zoomPbl ? 0.68 : 0.84;

  const lnPBottom = Math.log(pBottom);
  const lnPTop = Math.log(pTop);

  const pToY = (p: number) => {
    const f = (Math.log(p) - lnPTop) / (lnPBottom - lnPTop);
    return plotTop + f * plotHeight;
  };

  const yToP = (y: number) => {
    const f = Math.max(0, Math.min(1, (y - plotTop) / plotHeight));
    return Math.exp(lnPTop + f * (lnPBottom - lnPTop));
  };

  const tpToX = (t: number, p: number) => {
    const y = pToY(p);
    const tFrac = (t - tMin) / (tMax - tMin);
    return plotLeft + tFrac * plotWidth + skewFactor * (plotBottom - y);
  };

  const isobars = useMemo(
    () =>
      zoomPbl
        ? [1050, 1000, 950, 925, 850, 800, 750, 700, 650, 600, 550, 500, 450]
        : [1050, 1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150, 100],
    [zoomPbl]
  );

  // Precompute background thermodynamic paths
  const bgPaths = useMemo(() => {
    const isotherms: { t: number; x1: number; y1: number; x2: number; y2: number; isZero: boolean }[] = [];
    for (let t = -100; t <= 50; t += 10) {
      isotherms.push({
        t,
        x1: tpToX(t, pBottom),
        y1: pToY(pBottom),
        x2: tpToX(t, pTop),
        y2: pToY(pTop),
        isZero: t === 0,
      });
    }

    const dryAdiabats: { theta: number; d: string }[] = [];
    for (let theta = -20; theta <= 140; theta += 20) {
      const pts: string[] = [];
      for (let p = pBottom; p >= pTop; p -= 25) {
        const t = dryAdiabatTemp(theta, p);
        pts.push(`${pts.length === 0 ? 'M' : 'L'}${tpToX(t, p).toFixed(1)},${pToY(p).toFixed(1)}`);
      }
      dryAdiabats.push({ theta, d: pts.join(' ') });
    }

    const moistAdiabats: { thetaW: number; d: string }[] = [];
    for (const tw of [0, 8, 16, 24, 32]) {
      const curve = generateMoistAdiabatCurve(tw, pBottom, pTop, 25);
      const d = curve
        .map(
          (pt, idx) =>
            `${idx === 0 ? 'M' : 'L'}${tpToX(pt.temp, pt.pressure).toFixed(1)},${pToY(
              pt.pressure
            ).toFixed(1)}`
        )
        .join(' ');
      moistAdiabats.push({ thetaW: tw, d });
    }

    const mixingRatios: { w: number; d: string; labelX: number; labelY: number }[] = [];
    for (const w of [1, 2, 4, 8, 12, 16, 20, 28]) {
      const topMixP = Math.max(pTop, 250);
      const tBot = tempFromMixingRatio(pBottom, w);
      const tTop = tempFromMixingRatio(topMixP, w);
      const tLbl = tempFromMixingRatio(980, w);
      mixingRatios.push({
        w,
        d: `M${tpToX(tBot, pBottom).toFixed(1)},${pToY(pBottom).toFixed(1)} L${tpToX(
          tTop,
          topMixP
        ).toFixed(1)},${pToY(topMixP).toFixed(1)}`,
        labelX: tpToX(tLbl, 980),
        labelY: pToY(980),
      });
    }

    return { isotherms, dryAdiabats, moistAdiabats, mixingRatios };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomPbl, plotWidth]);

  // Build SVG path helper for any SoundingLevel[]
  const buildPath = (levels: SoundingLevel[], field: 'temp' | 'dewpoint') => {
    const filtered = [...levels]
      .sort((a, b) => b.pressure - a.pressure)
      .filter((l) => l.pressure >= pTop - 10);
    return filtered
      .map(
        (l, i) =>
          `${i === 0 ? 'M' : 'L'}${tpToX(l[field], l.pressure).toFixed(1)},${pToY(
            l.pressure
          ).toFixed(1)}`
      )
      .join(' ');
  };

  // Bias Shading quadrilaterals between OBS and primaryModel (Temperature ΔT)
  const biasSegments = useMemo(() => {
    if (!layers.biasShading || !activeModels.includes(primaryModel)) return [];
    const modLevels = models[primaryModel];
    if (!modLevels) return [];

    const sfcP = Math.min(
      Math.max(...obs.map((l) => l.pressure)),
      Math.max(...modLevels.map((l) => l.pressure))
    );
    const segs: { points: string; warm: boolean }[] = [];
    const step = 10;
    for (let p = sfcP; p > pTop; p -= step) {
      const pNext = Math.max(pTop, p - step);
      const o1 = interpolateAtPressure(obs, p);
      const o2 = interpolateAtPressure(obs, pNext);
      const m1 = interpolateAtPressure(modLevels, p);
      const m2 = interpolateAtPressure(modLevels, pNext);

      const d1 = m1.temp - o1.temp;
      const d2 = m2.temp - o2.temp;
      const warm = 0.5 * (d1 + d2) >= 0;

      const pts = [
        `${tpToX(o1.temp, p).toFixed(1)},${pToY(p).toFixed(1)}`,
        `${tpToX(o2.temp, pNext).toFixed(1)},${pToY(pNext).toFixed(1)}`,
        `${tpToX(m2.temp, pNext).toFixed(1)},${pToY(pNext).toFixed(1)}`,
        `${tpToX(m1.temp, p).toFixed(1)},${pToY(p).toFixed(1)}`,
      ].join(' ');
      segs.push({ points: pts, warm });
    }
    return segs;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obs, models, primaryModel, activeModels, layers.biasShading, zoomPbl, plotWidth]);

  // CAPE / CIN shading segments for OBS parcel
  const parcelSegments = useMemo(() => {
    if (!layers.parcelAndCape) return { cape: [], cin: [], path: '' };
    const curve = obsIndices.parcelCurve.filter((pt) => pt.pressure >= pTop - 5);
    const path = curve
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'}${tpToX(pt.temp, pt.pressure).toFixed(1)},${pToY(
            pt.pressure
          ).toFixed(1)}`
      )
      .join(' ');

    const cape: string[] = [];
    const cin: string[] = [];
    for (let i = 0; i < curve.length - 1; i++) {
      const c1 = curve[i];
      const c2 = curve[i + 1];
      const e1 = interpolateAtPressure(obs, c1.pressure);
      const e2 = interpolateAtPressure(obs, c2.pressure);
      const diffMid = 0.5 * (c1.temp - e1.temp + (c2.temp - e2.temp));

      const poly = [
        `${tpToX(e1.temp, c1.pressure).toFixed(1)},${pToY(c1.pressure).toFixed(1)}`,
        `${tpToX(e2.temp, c2.pressure).toFixed(1)},${pToY(c2.pressure).toFixed(1)}`,
        `${tpToX(c2.temp, c2.pressure).toFixed(1)},${pToY(c2.pressure).toFixed(1)}`,
        `${tpToX(c1.temp, c1.pressure).toFixed(1)},${pToY(c1.pressure).toFixed(1)}`,
      ].join(' ');

      if (diffMid > 0) {
        cape.push(poly);
      } else if (
        obsIndices.lfcPressure !== null &&
        c1.pressure >= obsIndices.lfcPressure
      ) {
        cin.push(poly);
      }
    }
    return { cape, cin, path };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obs, obsIndices, layers.parcelAndCape, zoomPbl, plotWidth]);

  const windPressures = zoomPbl ? WIND_PRESSURES_ZOOM : WIND_PRESSURES_FULL;
  const sfcObsP = Math.max(...obs.map((l) => l.pressure));

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = activeSvgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    if (x >= plotLeft && x <= width - 10 && y >= plotTop && y <= plotBottom) {
      const p = Math.round(yToP(y));
      onHoverPressure(Math.max(pTop, Math.min(sfcObsP, p)));
      setMousePos({ x, y });
    } else {
      onHoverPressure(null);
      setMousePos(null);
    }
  };

  const handleMouseLeave = () => {
    onHoverPressure(null);
    setMousePos(null);
  };

  // Hover data readout
  const hoverData = useMemo(() => {
    if (hoverPressure === null || [obs,...activeModels.map(id=>models[id])].some(rows=>hoverPressure>rows[0].pressure||hoverPressure<rows[rows.length-1].pressure)) return null;
    const o = interpolateAtPressure(obs, hoverPressure);
    const modelRows = activeModels.map((mId) => {
      const m = interpolateAtPressure(models[mId], hoverPressure);
      return {
        id: mId,
        meta: MODEL_META[mId],
        level: m,
        rh: calcRH(m.temp, m.dewpoint),
        dT: m.temp - o.temp,
        dTd: m.dewpoint - o.dewpoint,
        dV: m.windSpeed - o.windSpeed,
      };
    });
    return {
      pressure: hoverPressure,
      obs: o,
      obsRh: calcRH(o.temp, o.dewpoint),
      models: modelRows,
    };
  }, [hoverPressure, obs, models, activeModels]);

  return (
    <div className="relative w-full select-none">
      <svg
        ref={activeSvgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block rounded-lg bg-[#0D1420]"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          <clipPath id="skewt-plot-clip">
            <rect x={plotLeft} y={plotTop} width={plotWidth} height={plotHeight} />
          </clipPath>
        </defs>

        {/* Plot Background */}
        <rect
          x={plotLeft}
          y={plotTop}
          width={plotWidth}
          height={plotHeight}
          fill="#0B111C"
          stroke="#1E293B"
          strokeWidth={1.2}
        />

        {/* Wind Staffs Background */}
        <rect
          x={plotRight + 8}
          y={plotTop}
          width={windAreaWidth - 8}
          height={plotHeight}
          fill="#0B111C"
          stroke="#1E293B"
          strokeWidth={1}
        />

        {/* Clipped Thermodynamic Grid & Data */}
        <g clipPath="url(#skewt-plot-clip)">
          {/* Dry Adiabats */}
          {layers.dryAdiabats &&
            bgPaths.dryAdiabats.map((da) => (
              <path
                key={`da-${da.theta}`}
                d={da.d}
                fill="none"
                stroke="#1E293B"
                strokeWidth={0.9}
              />
            ))}

          {/* Moist Pseudoadiabats */}
          {layers.moistAdiabats &&
            bgPaths.moistAdiabats.map((ma) => (
              <path
                key={`ma-${ma.thetaW}`}
                d={ma.d}
                fill="none"
                stroke="#164E63"
                strokeWidth={0.9}
                strokeDasharray="4 4"
              />
            ))}

          {/* Saturation Mixing Ratio Lines */}
          {layers.mixingRatio &&
            bgPaths.mixingRatios.map((mr) => (
              <g key={`mr-${mr.w}`}>
                <path
                  d={mr.d}
                  fill="none"
                  stroke="#365314"
                  strokeOpacity={0.75}
                  strokeWidth={0.85}
                  strokeDasharray="2 4"
                />
                {mr.labelX > plotLeft + 10 && mr.labelX < plotRight - 15 && (
                  <text
                    x={mr.labelX}
                    y={mr.labelY - 3}
                    fill="#84CC16"
                    fillOpacity={0.75}
                    fontSize={9}
                    fontFamily="JetBrains Mono, monospace"
                    textAnchor="middle"
                  >
                    {mr.w}g
                  </text>
                )}
              </g>
            ))}

          {/* Skewed Isotherms */}
          {layers.isotherms &&
            bgPaths.isotherms.map((iso) => (
              <line
                key={`iso-${iso.t}`}
                x1={iso.x1}
                y1={iso.y1}
                x2={iso.x2}
                y2={iso.y2}
                stroke={iso.isZero ? '#38BDF8' : '#1E293B'}
                strokeOpacity={iso.isZero ? 0.65 : 0.85}
                strokeWidth={iso.isZero ? 1.4 : 0.9}
                strokeDasharray={iso.isZero ? '5 3' : undefined}
              />
            ))}

          {/* Horizontal Isobars */}
          {isobars.map((p) => (
            <line
              key={`p-${p}`}
              x1={plotLeft}
              y1={pToY(p)}
              x2={plotRight}
              y2={pToY(p)}
              stroke="#1E293B"
              strokeWidth={p === 850 || p === 500 || p === 200 ? 1.1 : 0.8}
              strokeOpacity={p === 850 || p === 500 || p === 200 ? 0.95 : 0.65}
            />
          ))}

          {/* Bias Shading Band (Primary Model T - OBS T) */}
          {biasSegments.map((seg, idx) => (
            <polygon
              key={`bias-${idx}`}
              points={seg.points}
              fill={seg.warm ? '#EF4444' : '#38BDF8'}
              fillOpacity={0.18}
            />
          ))}

          {/* CAPE & CIN Shading */}
          {parcelSegments.cape.map((pts, idx) => (
            <polygon
              key={`cape-${idx}`}
              points={pts}
              fill="#F97316"
              fillOpacity={0.18}
            />
          ))}
          {parcelSegments.cin.map((pts, idx) => (
            <polygon
              key={`cin-${idx}`}
              points={pts}
              fill="#6366F1"
              fillOpacity={0.22}
            />
          ))}

          {/* OBS Parcel Ascent Curve */}
          {layers.parcelAndCape && parcelSegments.path && (
            <path
              d={parcelSegments.path}
              fill="none"
              stroke="#FDE68A"
              strokeWidth={1.6}
              strokeDasharray="4 3"
              strokeOpacity={0.9}
            />
          )}

          {/* Active NWP Model Curves */}
          {activeModels.map((mId) => {
            const meta = MODEL_META[mId];
            const mLevels = models[mId];
            const isPrimary = mId === primaryModel;
            return (
              <g key={`model-curves-${mId}`}>
                <path
                  d={buildPath(mLevels, 'temp')}
                  fill="none"
                  stroke={meta.color}
                  strokeWidth={isPrimary ? 2.2 : 1.7}
                  strokeDasharray={meta.dash}
                  strokeOpacity={0.95}
                />
                <path
                  d={buildPath(mLevels, 'dewpoint')}
                  fill="none"
                  stroke={meta.color}
                  strokeWidth={isPrimary ? 1.8 : 1.4}
                  strokeDasharray="2 3"
                  strokeOpacity={0.78}
                />
              </g>
            );
          })}

          {/* OBS Temperature & Dewpoint (Crisp Solid Foreground) */}
          <path
            d={buildPath(obs, 'temp')}
            fill="none"
            stroke="#F87171"
            strokeWidth={2.7}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d={buildPath(obs, 'dewpoint')}
            fill="none"
            stroke="#34D399"
            strokeWidth={2.7}
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Key Level Markers (LCL / LFC / EL) */}
          {layers.parcelAndCape && (
            <g>
              {obsIndices.lclPressure >= pTop && (
                <g transform={`translate(${plotRight - 54}, ${pToY(obsIndices.lclPressure)})`}>
                  <line x1={-16} y1={0} x2={0} y2={0} stroke="#FDE68A" strokeWidth={1.2} />
                  <rect x={2} y={-8} width={48} height={15} rx={3} fill="#1E293B" fillOpacity={0.85} />
                  <text
                    x={26}
                    y={3}
                    fill="#FDE68A"
                    fontSize={9}
                    fontFamily="JetBrains Mono, monospace"
                    textAnchor="middle"
                  >
                    LCL {obsIndices.lclPressure}
                  </text>
                </g>
              )}
              {obsIndices.lfcPressure && obsIndices.lfcPressure >= pTop && (
                <g transform={`translate(${plotRight - 54}, ${pToY(obsIndices.lfcPressure)})`}>
                  <line x1={-16} y1={0} x2={0} y2={0} stroke="#FB923C" strokeWidth={1.2} />
                  <rect x={2} y={-8} width={48} height={15} rx={3} fill="#1E293B" fillOpacity={0.85} />
                  <text
                    x={26}
                    y={3}
                    fill="#FB923C"
                    fontSize={9}
                    fontFamily="JetBrains Mono, monospace"
                    textAnchor="middle"
                  >
                    LFC {obsIndices.lfcPressure}
                  </text>
                </g>
              )}
              {obsIndices.elPressure && obsIndices.elPressure >= pTop && (
                <g transform={`translate(${plotRight - 54}, ${pToY(obsIndices.elPressure)})`}>
                  <line x1={-16} y1={0} x2={0} y2={0} stroke="#F87171" strokeWidth={1.2} />
                  <rect x={2} y={-8} width={48} height={15} rx={3} fill="#1E293B" fillOpacity={0.85} />
                  <text
                    x={26}
                    y={3}
                    fill="#FCA5A5"
                    fontSize={9}
                    fontFamily="JetBrains Mono, monospace"
                    textAnchor="middle"
                  >
                    EL {obsIndices.elPressure}
                  </text>
                </g>
              )}
            </g>
          )}
        </g>

        {/* Left Axis: Pressure Labels (hPa) */}
        {isobars.map((p) => {
          const y = pToY(p);
          return (
            <g key={`plbl-${p}`}>
              <line x1={plotLeft - 5} y1={y} x2={plotLeft} y2={y} stroke="#475569" strokeWidth={1} />
              <text
                x={plotLeft - 8}
                y={y + 3.5}
                fill={p === 850 || p === 500 || p === 200 ? '#E2E8F0' : '#94A3B8'}
                fontSize={10.5}
                fontWeight={p === 850 || p === 500 ? 600 : 400}
                fontFamily="JetBrains Mono, monospace"
                textAnchor="end"
              >
                {p}
              </text>
            </g>
          );
        })}
        <text
          x={plotLeft - 8}
          y={16}
          fill="#64748B"
          fontSize={10}
          fontFamily="JetBrains Mono, monospace"
          textAnchor="end"
        >
          hPa
        </text>

        {/* Bottom Axis: Temperature Labels (°C) */}
        {Array.from({ length: 10 }, (_, i) => -40 + i * 10)
          .filter((t) => t >= tMin && t <= tMax)
          .map((t) => {
            const x = tpToX(t, pBottom);
            if (x < plotLeft || x > plotRight) return null;
            return (
              <g key={`tlbl-${t}`}>
                <line
                  x1={x}
                  y1={plotBottom}
                  x2={x}
                  y2={plotBottom + 5}
                  stroke="#475569"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={plotBottom + 18}
                  fill={t === 0 ? '#38BDF8' : '#94A3B8'}
                  fontSize={10.5}
                  fontFamily="JetBrains Mono, monospace"
                  textAnchor="middle"
                >
                  {t}°
                </text>
              </g>
            );
          })}
        <text
          x={(plotLeft + plotRight) / 2}
          y={height - 6}
          fill="#64748B"
          fontSize={10}
          textAnchor="middle"
        >
          温度 / 露点 (°C) · 斜交等温线 (Skew-T Log-P)
        </text>

        {/* Right Side: Wind Barb Staffs (OBS + Active Models) */}
        {(() => {
          const cols: { id: string; label: string; color: string; levels: SoundingLevel[] }[] = [
            { id: 'OBS', label: '基准', color: '#E2E8F0', levels: obs },
            ...activeModels.map((mId) => ({
              id: mId,
              label: MODEL_META[mId].shortName,
              color: MODEL_META[mId].color,
              levels: models[mId],
            })),
          ];

          return cols.map((col, idx) => {
            const cx = plotRight + 32 + idx * staffColWidth;
            return (
              <g key={`wind-col-${col.id}`}>
                <text
                  x={cx}
                  y={18}
                  fill={col.color}
                  fontSize={10}
                  fontWeight={600}
                  textAnchor="middle"
                >
                  {col.label}
                </text>
                <line
                  x1={cx}
                  y1={plotTop + 4}
                  x2={cx}
                  y2={plotBottom - 4}
                  stroke="#1E293B"
                  strokeDasharray="2 3"
                  strokeWidth={1}
                />
                {windPressures
                  .filter((p) => p <= sfcObsP + 2 && p >= pTop)
                  .map((p) => {
                    const lvl = col.levels.find(l=>l.pressure===p);
                    if(!lvl)return null;
                    return (
                      <WindBarb
                        key={`wb-${col.id}-${p}`}
                        x={cx}
                        y={pToY(p)}
                        dirDeg={lvl.windDir}
                        speedMs={lvl.windSpeed}
                        color={col.color}
                      />
                    );
                  })}
              </g>
            );
          });
        })()}

        {/* Synchronized Hover Crosshair & Highlight Dots */}
        {hoverPressure !== null && hoverPressure >= pTop && hoverPressure <= pBottom && (
          <g pointerEvents="none">
            <line
              x1={plotLeft}
              y1={pToY(hoverPressure)}
              x2={width - 10}
              y2={pToY(hoverPressure)}
              stroke="#94A3B8"
              strokeWidth={1}
              strokeDasharray="4 3"
            />
            <rect
              x={4}
              y={pToY(hoverPressure) - 9}
              width={46}
              height={18}
              rx={3}
              fill="#0284C7"
            />
            <text
              x={27}
              y={pToY(hoverPressure) + 3.5}
              fill="#FFFFFF"
              fontSize={10}
              fontWeight={600}
              fontFamily="JetBrains Mono, monospace"
              textAnchor="middle"
            >
              {hoverPressure}
            </text>
            {hoverData && (
              <>
                <circle
                  cx={tpToX(hoverData.obs.temp, hoverPressure)}
                  cy={pToY(hoverPressure)}
                  r={4}
                  fill="#F87171"
                  stroke="#0B111C"
                  strokeWidth={1.5}
                />
                <circle
                  cx={tpToX(hoverData.obs.dewpoint, hoverPressure)}
                  cy={pToY(hoverPressure)}
                  r={4}
                  fill="#34D399"
                  stroke="#0B111C"
                  strokeWidth={1.5}
                />
                {hoverData.models.map((m) => (
                  <React.Fragment key={`hd-${m.id}`}>
                    <circle
                      cx={tpToX(m.level.temp, hoverPressure)}
                      cy={pToY(hoverPressure)}
                      r={3.2}
                      fill={m.meta.color}
                      stroke="#0B111C"
                      strokeWidth={1.2}
                    />
                    <circle
                      cx={tpToX(m.level.dewpoint, hoverPressure)}
                      cy={pToY(hoverPressure)}
                      r={2.8}
                      fill={m.meta.color}
                      stroke="#0B111C"
                      strokeWidth={1}
                    />
                  </React.Fragment>
                ))}
              </>
            )}
          </g>
        )}
      </svg>

      {/* Floating Scientific HUD Readout Tooltip */}
      {hoverData && mousePos && (
        <div
          className="pointer-events-none absolute z-20 rounded-lg border border-slate-700/90 bg-[#0F172A]/95 px-3 py-2.5 text-xs shadow-2xl backdrop-blur-md"
          style={{
            left: mousePos.x > width * 0.52 ? '16px' : undefined,
            right: mousePos.x <= width * 0.52 ? '16px' : undefined,
            top: '14px',
            minWidth: '250px',
          }}
        >
          <div className="mb-1.5 flex items-center justify-between border-b border-slate-700/70 pb-1">
            <span className="font-mono-num font-semibold text-sky-300">
              {hoverData.pressure} hPa
            </span>
            <span className="font-mono-num text-slate-400">
              高度 {Math.round(hoverData.obs.height)} m
            </span>
          </div>

          <div className="mb-1.5 grid grid-cols-5 gap-1 text-[11px] font-medium text-slate-400">
            <span>来源</span>
            <span className="text-right">T(℃)</span>
            <span className="text-right">Td(℃)</span>
            <span className="text-right">RH</span>
            <span className="text-right">风向/速</span>
          </div>

          <div className="grid grid-cols-5 gap-1 font-mono-num text-[11px] text-slate-100">
            <span className="font-sans font-semibold text-rose-400">基准</span>
            <span className="text-right text-rose-300">{hoverData.obs.temp.toFixed(1)}</span>
            <span className="text-right text-emerald-300">{hoverData.obs.dewpoint.toFixed(1)}</span>
            <span className="text-right">{Math.round(hoverData.obsRh)}%</span>
            <span className="text-right">
              {Math.round(hoverData.obs.windDir)}°/{hoverData.obs.windSpeed.toFixed(1)}
            </span>
          </div>

          {hoverData.models.map((m) => (
            <div
              key={`tip-${m.id}`}
              className="mt-1 grid grid-cols-5 gap-1 border-t border-slate-800/70 pt-1 font-mono-num text-[11px]"
            >
              <span className="font-sans font-medium" style={{ color: m.meta.color }}>
                {m.meta.shortName}
              </span>
              <span className="text-right">
                {m.level.temp.toFixed(1)}
                <span className={m.dT >= 0 ? 'text-rose-400' : 'text-sky-400'}>
                  ({m.dT >= 0 ? '+' : ''}
                  {m.dT.toFixed(1)})
                </span>
              </span>
              <span className="text-right">
                {m.level.dewpoint.toFixed(1)}
                <span className={m.dTd >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
                  ({m.dTd >= 0 ? '+' : ''}
                  {m.dTd.toFixed(1)})
                </span>
              </span>
              <span className="text-right text-slate-300">{Math.round(m.rh)}%</span>
              <span className="text-right text-slate-200">
                {Math.round(m.level.windDir)}°/{m.level.windSpeed.toFixed(1)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
