'use client';

import { ANNOTATION_META, formatIsoValidTimes, formatValidTimes, PRESSURE_LEVELS } from '@/lib/layers';
import type { CursorTelemetry, DataMode, MapTool, PressureLevel } from '@/lib/types';
import { windDirToCompass, windMsToBeaufort } from '@/lib/weatherData';

interface StatusBarProps {
  telemetry: CursorTelemetry | null;
  zoom: number;
  baseDate: string;
  validTimeIso: string | null;
  dataMode: DataMode;
  sourceLabel: string;
  countdownSec: number | null;
  forecastHour: number;
  pressureLevel: PressureLevel;
  activeTool: MapTool;
  annotationCount: number;
  isDirty: boolean;
}

const TOOL_LABELS: Record<MapTool, string> = {
  pan: '漫游 / 点选',
  'box-zoom': '拉框放大',
  'measure-distance': '距离量算',
  'measure-area': '面积量算',
  'cross-section': '剖面划线',
  'grid-edit': '智能网格订正',
  'draw-cold-front': `标绘 · ${ANNOTATION_META['cold-front'].label}`,
  'draw-warm-front': `标绘 · ${ANNOTATION_META['warm-front'].label}`,
  'draw-occluded-front': `标绘 · ${ANNOTATION_META['occluded-front'].label}`,
  'draw-stationary-front': `标绘 · ${ANNOTATION_META['stationary-front'].label}`,
  'draw-trough': `标绘 · ${ANNOTATION_META.trough.label}`,
  'draw-ridge': `标绘 · ${ANNOTATION_META.ridge.label}`,
  'draw-shear-line': `标绘 · ${ANNOTATION_META['shear-line'].label}`,
  'draw-jet': `标绘 · ${ANNOTATION_META.jet.label}`,
  'draw-zone': '绘制 · 落区多边形',
  'draw-typhoon-track': '绘制 · 主观台风路径',
  'draw-high': '标注 · 高压 H',
  'draw-low': '标注 · 低压 L',
  'draw-warm-center': '标注 · 暖中心 W',
  'draw-cold-center': '标注 · 冷中心 C',
  'draw-text': '标注 · 文字注记',
  delete: '删除标注',
};

export default function StatusBar({
  telemetry,
  zoom,
  baseDate,
  validTimeIso,
  dataMode,
  sourceLabel,
  countdownSec,
  forecastHour,
  pressureLevel,
  activeTool,
  annotationCount,
  isDirty,
}: StatusBarProps) {
  const vt =
    dataMode === 'live' && validTimeIso
      ? formatIsoValidTimes(validTimeIso, forecastHour)
      : formatValidTimes(baseDate, forecastHour);
  const lvl = PRESSURE_LEVELS.find((l) => l.id === pressureLevel);

  return (
    <footer className="h-[25px] flex items-center justify-between bg-[#070c17] border-t border-[var(--micaps-border)] px-3 text-[10.5px] text-slate-400 font-mono tabular-nums overflow-hidden flex-shrink-0">
      <div className="flex items-center gap-3.5 min-w-0 truncate">
        <span className="text-sky-300 font-semibold w-[142px] flex-shrink-0">
          {telemetry
            ? `${telemetry.lat.toFixed(2)}°N, ${telemetry.lon.toFixed(2)}°E`
            : '移动鼠标读取格点要素'}
        </span>
        {telemetry && (
          <>
            <span>
              <span className="text-slate-500">
                {pressureLevel === 'surface' ? 'MSLP ' : `${lvl?.short}Z `}
              </span>
              <span className="text-slate-100">
                {pressureLevel === 'surface'
                  ? `${telemetry.mslp.toFixed(1)}hPa`
                  : `${(telemetry.levelHeight / 10).toFixed(1)}dagpm`}
              </span>
            </span>
            <span>
              <span className="text-slate-500">T </span>
              <span className="text-rose-300">{telemetry.temp.toFixed(1)}℃</span>
            </span>
            <span className="hidden md:inline">
              <span className="text-slate-500">RH </span>
              <span className="text-cyan-300">{telemetry.rh}%</span>
            </span>
            <span className="hidden lg:inline">
              <span className="text-slate-500">风 </span>
              <span className="text-emerald-300">
                {telemetry.windDir}° {telemetry.windSpeed.toFixed(1)}m/s
              </span>
              <span className="text-slate-500 font-sans ml-1">
                ({windDirToCompass(telemetry.windDir)} {windMsToBeaufort(telemetry.windSpeed)}级)
              </span>
            </span>
            {telemetry.vorticity !== undefined && (
              <span className="hidden xl:inline text-purple-300">
                ζ:{telemetry.vorticity} · D:{telemetry.divergence} · θse:{telemetry.thetaSe}K
              </span>
            )}
            {telemetry.vorticity === undefined && telemetry.radarDbz >= 10 && (
              <span className="hidden xl:inline text-amber-300 font-semibold">
                回波 {telemetry.radarDbz.toFixed(0)} dBZ
              </span>
            )}
          </>
        )}
      </div>

      <div className="flex items-center gap-3 flex-shrink-0">
        <span className="font-sans text-slate-300 bg-slate-800/80 border border-slate-700 px-1.5 py-[0.5px] rounded text-[10px]">
          {TOOL_LABELS[activeTool]}
        </span>
        <span className="hidden sm:inline">标注:{annotationCount}</span>
        <span>Z{zoom}</span>
        <span className={`hidden xl:inline ${dataMode === 'live' ? 'text-emerald-300/90' : 'text-amber-300/80'}`}>
          {dataMode === 'live' ? `LIVE · ${sourceLabel}` : 'DEMO'}
        </span>
        {dataMode === 'live' && countdownSec !== null && (
          <span className="hidden 2xl:inline text-slate-500" title="距离下次自动刷新实时数据">
            ⟳{String(Math.floor(countdownSec / 60)).padStart(2, '0')}:{String(countdownSec % 60).padStart(2, '0')}
          </span>
        )}
        <span className="hidden lg:inline text-amber-300">
          {vt.bt} BT <span className="text-slate-500">({vt.lead})</span>
        </span>
        <span className={`font-sans ${isDirty ? 'text-amber-400' : 'text-emerald-400'}`}>
          {isDirty ? '● 未保存' : '● 已保存'}
        </span>
      </div>
    </footer>
  );
}
