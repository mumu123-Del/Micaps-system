'use client';

import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import {
  BASEMAP_OPTIONS,
  FORECAST_HOURS,
  formatIsoValidTimes,
  NWP_MODELS,
  PRESSURE_LEVELS,
  SHADED_FIELDS,
} from '@/lib/layers';
import type { BasemapType, DataMode, NwpModel, PrecipAccumHours, PressureLevel, ShadedField } from '@/lib/types';
import { findLiveTimeIndex } from '@/lib/weatherData';

interface TimeControlProps {
  dataMode: DataMode;
  liveTimes: string[];
  pressureLevel: PressureLevel;
  onLevelChange: (level: PressureLevel) => void;
  model: NwpModel;
  onModelChange: (model: NwpModel) => void;
  shadedField: ShadedField;
  onShadedFieldChange: (field: ShadedField) => void;
  precipAccumHours: PrecipAccumHours;
  onPrecipAccumChange: (h: PrecipAccumHours) => void;
  baseDate: string;
  onBaseDateChange: (date: string) => void;
  forecastHour: number;
  onForecastHourChange: (hour: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  playSpeedMs: number;
  onCycleSpeed: () => void;
  basemap: BasemapType;
  onBasemapChange: (basemap: BasemapType) => void;
}

export default function TimeControl({
  dataMode,
  liveTimes,
  pressureLevel,
  onLevelChange,
  model,
  onModelChange,
  shadedField,
  onShadedFieldChange,
  precipAccumHours,
  onPrecipAccumChange,
  baseDate,
  onBaseDateChange,
  forecastHour,
  onForecastHourChange,
  isPlaying,
  onTogglePlay,
  playSpeedMs,
  onCycleSpeed,
  basemap,
  onBasemapChange,
}: TimeControlProps) {
  const stepHour = (dir: -1 | 1) => {
    const idx = FORECAST_HOURS.indexOf(forecastHour);
    const cur = idx === -1 ? 0 : idx;
    const next = (cur + dir + FORECAST_HOURS.length) % FORECAST_HOURS.length;
    onForecastHourChange(FORECAST_HOURS[next]);
  };

  const speedLabel = playSpeedMs <= 600 ? '2×' : playSpeedMs <= 1100 ? '1×' : '0.5×';

  return (
    <div className="h-[34px] flex items-center gap-2 bg-[#0a101f] border-b border-[var(--micaps-border)] px-2 overflow-x-auto flex-shrink-0">
      {/* Vertical pressure levels */}
      <div className="flex items-center bg-[#060a13] p-0.5 rounded border border-[var(--micaps-border)] flex-shrink-0">
        {PRESSURE_LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => onLevelChange(l.id)}
            className={`px-2 h-[22px] rounded-[3px] text-[11px] font-medium font-mono transition-colors cursor-pointer ${
              pressureLevel === l.id
                ? 'bg-sky-500 text-slate-950 font-bold shadow-sm'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
            }`}
            title={l.fieldLabel}
          >
            {l.short}
          </button>
        ))}
      </div>

      {/* Model selector */}
      <div className="flex items-center bg-[#060a13] p-0.5 rounded border border-[var(--micaps-border)] flex-shrink-0">
        {NWP_MODELS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onModelChange(m.id)}
            title={m.desc}
            className={`px-2 h-[22px] rounded-[3px] text-[10.5px] font-medium transition-colors cursor-pointer ${
              model === m.id
                ? 'bg-indigo-500/30 text-sky-200 border border-sky-400/50'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="w-px h-4 bg-[var(--micaps-border)] flex-shrink-0" />

      {/* Animation playback & synoptic lead times */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          type="button"
          className="tool-icon-btn !w-[22px] !h-[22px]"
          onClick={() => stepHour(-1)}
          title="上一时次"
        >
          <SkipBack className="w-3 h-3" />
        </button>
        <button
          type="button"
          className={`tool-icon-btn !w-[24px] !h-[24px] ${
            isPlaying ? 'active !bg-amber-500/20 !border-amber-400 !text-amber-300' : ''
          }`}
          onClick={onTogglePlay}
          title={isPlaying ? '暂停演变动画 (Space)' : '播放演变动画 (Space)'}
        >
          {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
        </button>
        <button
          type="button"
          className="tool-icon-btn !w-[22px] !h-[22px]"
          onClick={() => stepHour(1)}
          title="下一时次"
        >
          <SkipForward className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={onCycleSpeed}
          className="h-[22px] px-1.5 rounded bg-[#060a13] border border-[var(--micaps-border)] text-[10px] font-mono text-slate-300 hover:border-sky-400 cursor-pointer"
          title="切换动画播放倍速"
        >
          {speedLabel}
        </button>

        <div className="flex items-center gap-0.5 ml-1">
          {FORECAST_HOURS.map((h) => {
            const active = forecastHour === h;
            let label: string;
            let title: string;
            if (dataMode === 'live' && liveTimes.length > 0) {
              const ti = findLiveTimeIndex(liveTimes, h);
              const f = formatIsoValidTimes(liveTimes[ti], h);
              label = f.tickLabel;
              title = `${f.bt} BT / ${f.utc} UTC (+${h}h)`;
            } else {
              const btHour = (8 + h) % 24;
              label = h < 24 ? `${String(btHour).padStart(2, '0')}时` : `+${h}h`;
              title = `起报 +${h}小时 (${String(btHour).padStart(2, '0')}:00 BT)`;
            }
            return (
              <button
                key={h}
                type="button"
                onClick={() => onForecastHourChange(h)}
                title={title}
                className={`px-1.5 h-[22px] rounded-[3px] text-[10.5px] font-mono tabular-nums border transition-colors cursor-pointer ${
                  active
                    ? dataMode === 'live' && h === 0
                      ? 'bg-emerald-400 border-emerald-300 text-slate-950 font-bold'
                      : 'bg-amber-400 border-amber-300 text-slate-950 font-bold'
                    : 'bg-[#060a13] border-[var(--micaps-border)] text-slate-400 hover:text-slate-100 hover:border-slate-500'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 min-w-1" />

      {/* Right selectors: shaded field, cycle date, basemap */}
      <div className="flex items-center gap-1.5 flex-shrink-0 text-[11px]">
        <label className="hidden 2xl:inline text-slate-400">填色</label>
        <select
          className="micaps-select !h-[23px] !text-[11px] max-w-[144px]"
          value={shadedField}
          onChange={(e) => onShadedFieldChange(e.target.value as ShadedField)}
          title="选择色斑填色要素、物理量诊断或集合预报产品"
        >
          <optgroup label="基础气象要素">
            {SHADED_FIELDS.filter((f) => f.group === 'base').map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </optgroup>
          <optgroup label="物理量即时诊断">
            {SHADED_FIELDS.filter((f) => f.group === 'diag').map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </optgroup>
          <optgroup label="多模式集合产品">
            {SHADED_FIELDS.filter((f) => f.group === 'ens').map((f) => (
              <option key={f.id} value={f.id}>{f.label}</option>
            ))}
          </optgroup>
        </select>

        {shadedField === 'precip' && (
          <select
            className="micaps-select !h-[23px] !text-[10.5px] font-mono !px-1.5"
            value={precipAccumHours}
            onChange={(e) => onPrecipAccumChange(Number(e.target.value) as PrecipAccumHours)}
            title="切换降水累计时长"
          >
            <option value={3}>3h</option>
            <option value={6}>6h累计</option>
            <option value={12}>12h累计</option>
            <option value={24}>24h累计</option>
            <option value={48}>48h累计</option>
          </select>
        )}

        {dataMode === 'live' && liveTimes[0] ? (
          <div
            className="hidden xl:flex items-center gap-1.5 h-[23px] px-2 rounded bg-[#060a13] border border-emerald-500/35 text-[10.5px] font-mono text-emerald-300 tabular-nums"
            title={`当前实时起报时间: ${formatIsoValidTimes(liveTimes[0], 0).bt} BT`}
          >
            <span>{formatIsoValidTimes(liveTimes[0], 0).dateBt}</span>
          </div>
        ) : (
          <select
            className="micaps-select !h-[23px] !text-[11px] font-mono hidden xl:block"
            value={baseDate}
            onChange={(e) => onBaseDateChange(e.target.value)}
            title="起报基准日期 (00UTC / 08BT)"
          >
            <option value="2025-05-18">2025-05-18</option>
            <option value="2025-05-17">2025-05-17</option>
            <option value="2025-05-19">2025-05-19</option>
          </select>
        )}

        <select
          className="micaps-select !h-[23px] !text-[11px]"
          value={basemap}
          onChange={(e) => onBasemapChange(e.target.value as BasemapType)}
          title="切换地理底图主题"
        >
          {BASEMAP_OPTIONS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
