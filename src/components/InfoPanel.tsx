'use client';

import { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  CloudRain,
  Compass,
  Droplets,
  Eye,
  FileText,
  Gauge,
  MapPin,
  Radio,
  RefreshCw,
  ScissorsLineDashed,
  Star,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import { formatClockBt, formatIsoValidTimes, formatValidTimes, PRESSURE_LEVELS } from '@/lib/layers';
import { TyphoonIcon } from './MeteoIcons';
import type {
  CustomScalarGrid,
  DataMode,
  ForecastBulletinRecord,
  LiveStationsPayload,
  LiveSyncStatus,
  NwpModel,
  PressureLevel,
  RenderStyleConfig,
  ShadedField,
  StationObservation,
} from '@/lib/types';
import {
  buildLiveStationMeteogram,
  buildStationMeteogram,
  getColorbarSpec,
  getTyphoonTrack,
  RADAR_COLORBAR,
  windDirToCompass,
  windMsToBeaufort,
} from '@/lib/weatherData';

interface InfoPanelProps {
  dataMode: DataMode;
  syncStatus: LiveSyncStatus;
  sourceLabel: string;
  lastUpdatedAt: string | null;
  radarFrameTime: number | null;
  validTimeIso: string | null;
  liveStationsPayload: LiveStationsPayload | null;
  onManualRefresh: () => void;
  onSwitchToDemo: () => void;
  stations: StationObservation[];
  selectedStation: StationObservation | null;
  onSelectStation: (station: StationObservation | null) => void;
  onToggleFavorite: (station: StationObservation) => void;
  onOpenSkewT: (station: StationObservation) => void;
  onOpenTimeHeight: (station: StationObservation) => void;
  onOpenMultiModel: (station: StationObservation) => void;
  onStartCrossSectionFrom: (station: StationObservation) => void;
  onFocusTyphoon: () => void;
  baseDate: string;
  forecastHour: number;
  pressureLevel: PressureLevel;
  model: NwpModel;
  shadedField: ShadedField;
  styleConfig: RenderStyleConfig;
  customGrid: CustomScalarGrid | null;
  showShaded: boolean;
  showRadar: boolean;
  latestBulletin: ForecastBulletinRecord | null;
  onOpenBulletins: () => void;
}

function InlineMeteogram({
  station,
  model,
  currentHour,
  dataMode,
  liveStationsPayload,
}: {
  station: StationObservation;
  model: NwpModel;
  currentHour: number;
  dataMode: DataMode;
  liveStationsPayload: LiveStationsPayload | null;
}) {
  const [mode, setMode] = useState<'temp' | 'press'>('temp');
  const data = useMemo(() => {
    if (dataMode === 'live' && liveStationsPayload) {
      const liveSeries = buildLiveStationMeteogram(liveStationsPayload, station.id);
      if (liveSeries.length > 0) return liveSeries;
    }
    return buildStationMeteogram(station, model);
  }, [dataMode, liveStationsPayload, station, model]);

  const W = 250;
  const H = 104;
  const padL = 26;
  const padR = 10;
  const padT = 12;
  const padB = 18;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xOf = (idx: number) => padL + (idx / Math.max(1, data.length - 1)) * plotW;

  const activeIdx = data.findIndex((d) => d.hour === currentHour);

  if (mode === 'temp') {
    const allT = data.flatMap((d) => [d.temp, d.dewpoint]);
    const minT = Math.floor(Math.min(...allT) - 2);
    const maxT = Math.ceil(Math.max(...allT) + 2);
    const span = Math.max(4, maxT - minT);
    const yOf = (v: number) => padT + ((maxT - v) / span) * plotH;
    const maxP = Math.max(8, ...data.map((d) => d.precip3h));

    const tempPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(d.temp).toFixed(1)}`).join(' ');
    const dewpPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(d.dewpoint).toFixed(1)}`).join(' ');

    return (
      <div className="bg-[#070c17] border border-[var(--micaps-border)] rounded-md p-2">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-semibold text-slate-300">48h 单站时序预报</span>
          <div className="flex gap-1 text-[9.5px]">
            <button type="button" onClick={() => setMode('temp')} className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 cursor-pointer">
              温湿/降水
            </button>
            <button type="button" onClick={() => setMode('press')} className="px-1.5 py-0.5 rounded text-slate-400 hover:text-slate-200 cursor-pointer">
              气压/风速
            </button>
          </div>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block">
          {[minT, Math.round((minT + maxT) / 2), maxT].map((tk) => (
            <g key={tk}>
              <line x1={padL} y1={yOf(tk)} x2={W - padR} y2={yOf(tk)} stroke="#1e293b" strokeWidth="0.8" />
              <text x={padL - 4} y={yOf(tk) + 3} fontSize="8" fill="#64748b" textAnchor="end" fontFamily="monospace">
                {tk}°
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            if (d.precip3h <= 0.1) return null;
            const bh = (d.precip3h / maxP) * (plotH * 0.52);
            return (
              <rect
                key={d.hour}
                x={xOf(i) - 4}
                y={padT + plotH - bh}
                width={8}
                height={bh}
                rx={1}
                fill="rgba(52, 211, 153, 0.45)"
              />
            );
          })}
          {activeIdx >= 0 && (
            <line x1={xOf(activeIdx)} y1={padT} x2={xOf(activeIdx)} y2={padT + plotH} stroke="#f59e0b" strokeWidth="1" strokeDasharray="2 2" />
          )}
          <path d={dewpPath} fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 2" />
          <path d={tempPath} fill="none" stroke="#f87171" strokeWidth="1.8" />
          {activeIdx >= 0 && (
            <circle cx={xOf(activeIdx)} cy={yOf(data[activeIdx].temp)} r="3" fill="#f59e0b" stroke="#060a12" strokeWidth="1" />
          )}
          {data.map((d, i) =>
            i % 3 === 0 || i === data.length - 1 ? (
              <text key={d.hour} x={xOf(i)} y={H - 4} fontSize="8" fill="#64748b" textAnchor="middle" fontFamily="monospace">
                +{d.hour}h
              </text>
            ) : null
          )}
        </svg>
        <div className="flex items-center justify-between text-[9px] text-slate-400 mt-0.5 px-1">
          <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-0.5 bg-rose-400" />气温</span>
          <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-0.5 bg-sky-400 border-t border-dashed" />露点</span>
          <span className="flex items-center gap-1"><i className="inline-block w-2 h-2 bg-emerald-400/60 rounded-[1px]" />3h降水(mm)</span>
        </div>
      </div>
    );
  }

  const allP = data.map((d) => d.pressure);
  const minP = Math.floor(Math.min(...allP) - 1);
  const maxP = Math.ceil(Math.max(...allP) + 1);
  const spanP = Math.max(3, maxP - minP);
  const yP = (v: number) => padT + ((maxP - v) / spanP) * plotH;
  const maxW = Math.max(12, Math.ceil(Math.max(...data.map((d) => d.windSpeed)) + 2));
  const yW = (v: number) => padT + ((maxW - v) / maxW) * plotH;

  const pPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yP(d.pressure).toFixed(1)}`).join(' ');
  const wPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yW(d.windSpeed).toFixed(1)}`).join(' ');

  return (
    <div className="bg-[#070c17] border border-[var(--micaps-border)] rounded-md p-2">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] font-semibold text-slate-300">48h 单站时序预报</span>
        <div className="flex gap-1 text-[9.5px]">
          <button type="button" onClick={() => setMode('temp')} className="px-1.5 py-0.5 rounded text-slate-400 hover:text-slate-200 cursor-pointer">
            温湿/降水
          </button>
          <button type="button" onClick={() => setMode('press')} className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 cursor-pointer">
            气压/风速
          </button>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block">
        {[minP, Math.round((minP + maxP) / 2), maxP].map((tk) => (
          <g key={tk}>
            <line x1={padL} y1={yP(tk)} x2={W - padR} y2={yP(tk)} stroke="#1e293b" strokeWidth="0.8" />
            <text x={padL - 3} y={yP(tk) + 3} fontSize="7.5" fill="#64748b" textAnchor="end" fontFamily="monospace">
              {tk}
            </text>
          </g>
        ))}
        {activeIdx >= 0 && (
          <line x1={xOf(activeIdx)} y1={padT} x2={xOf(activeIdx)} y2={padT + plotH} stroke="#f59e0b" strokeWidth="1" strokeDasharray="2 2" />
        )}
        <path d={wPath} fill="none" stroke="#c084fc" strokeWidth="1.4" strokeDasharray="3 2" />
        <path d={pPath} fill="none" stroke="#38bdf8" strokeWidth="1.8" />
        {activeIdx >= 0 && (
          <circle cx={xOf(activeIdx)} cy={yP(data[activeIdx].pressure)} r="3" fill="#f59e0b" stroke="#060a12" strokeWidth="1" />
        )}
        {data.map((d, i) =>
          i % 3 === 0 || i === data.length - 1 ? (
            <text key={d.hour} x={xOf(i)} y={H - 4} fontSize="8" fill="#64748b" textAnchor="middle" fontFamily="monospace">
              +{d.hour}h
            </text>
          ) : null
        )}
      </svg>
      <div className="flex items-center justify-between text-[9px] text-slate-400 mt-0.5 px-1">
        <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-0.5 bg-sky-400" />海平面气压(hPa)</span>
        <span className="flex items-center gap-1"><i className="inline-block w-2.5 h-0.5 bg-purple-400 border-t border-dashed" />10m风速(m/s)</span>
      </div>
    </div>
  );
}

export default function InfoPanel({
  dataMode,
  syncStatus,
  sourceLabel,
  lastUpdatedAt,
  radarFrameTime,
  validTimeIso,
  liveStationsPayload,
  onManualRefresh,
  onSwitchToDemo,
  stations,
  selectedStation,
  onSelectStation,
  onToggleFavorite,
  onOpenSkewT,
  onOpenTimeHeight,
  onOpenMultiModel,
  onStartCrossSectionFrom,
  onFocusTyphoon,
  baseDate,
  forecastHour,
  pressureLevel,
  model,
  shadedField,
  styleConfig,
  customGrid,
  showShaded,
  showRadar,
  latestBulletin,
  onOpenBulletins,
}: InfoPanelProps) {
  const [stationFilter, setStationFilter] = useState<'fav' | 'rain' | 'all'>('fav');
  const vt =
    dataMode === 'live' && validTimeIso
      ? formatIsoValidTimes(validTimeIso, forecastHour)
      : formatValidTimes(baseDate, forecastHour);
  const levelInfo = PRESSURE_LEVELS.find((l) => l.id === pressureLevel);
  const typhoon = useMemo(() => getTyphoonTrack(forecastHour, model), [forecastHour, model]);

  const stats = useMemo(() => {
    if (stations.length === 0) return null;
    let maxT = stations[0];
    let minT = stations[0];
    let minP = stations[0];
    let maxW = stations[0];
    let rainy = 0;
    for (const s of stations) {
      if (s.temperature > maxT.temperature) maxT = s;
      if (s.temperature < minT.temperature) minT = s;
      if (s.pressure < minP.pressure) minP = s;
      if (s.windSpeed > maxW.windSpeed) maxW = s;
      if (s.precipitation3h >= 0.2) rainy++;
    }
    return { maxT, minT, minP, maxW, rainy };
  }, [stations]);

  const listedStations = useMemo(() => {
    if (stationFilter === 'fav') {
      const favs = stations.filter((s) => s.isFavorite);
      return favs.length > 0 ? favs : stations.slice(0, 10);
    }
    if (stationFilter === 'rain') {
      return [...stations]
        .filter((s) => s.precipitation3h >= 0.2)
        .sort((a, b) => b.precipitation3h - a.precipitation3h)
        .slice(0, 16);
    }
    return stations.slice(0, 20);
  }, [stations, stationFilter]);

  const shadedRamp = useMemo(() => {
    if (showShaded && shadedField !== 'none' && shadedField !== 'custom_grid') {
      return getColorbarSpec(shadedField, pressureLevel, styleConfig.palette, styleConfig.precipAccumHours);
    }
    return null;
  }, [showShaded, shadedField, pressureLevel, styleConfig.palette, styleConfig.precipAccumHours]);

  const customRamp = useMemo(() => {
    if (!customGrid || customGrid.values.length === 0) return null;
    return getColorbarSpec('custom_grid', 'surface', styleConfig.palette, 3, {
      min: customGrid.values.reduce((m,v)=>v<m?v:m,Infinity),
      max: customGrid.values.reduce((m,v)=>v>m?v:m,-Infinity),
      title: customGrid.title,
      unit: customGrid.unit,
    });
  }, [customGrid, styleConfig.palette]);

  return (
    <aside className="w-[286px] h-full flex flex-col bg-[var(--micaps-panel)] border-l border-[var(--micaps-border)] flex-shrink-0">
      {/* Header */}
      <div className="h-[34px] px-3 flex items-center justify-between bg-[#090f1d] border-b border-[var(--micaps-border)]">
        <span className="text-[11.5px] font-semibold text-slate-100 flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-sky-400" />
          {selectedStation ? '单站实况与诊断' : '天气形势概览'}
        </span>
        <span className="text-[10px] font-mono text-amber-300 tabular-nums">{vt.lead}</span>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        {selectedStation ? (
          <>
            {/* Station title card */}
            <div className="bg-[#090f1d] border border-sky-500/40 rounded-md p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[15px] font-bold text-slate-50 leading-none">{selectedStation.name}</h2>
                    <span className="font-mono text-[10.5px] text-sky-300 bg-sky-500/15 border border-sky-400/30 px-1.5 py-[1px] rounded">
                      {selectedStation.id}
                    </span>
                    {selectedStation.hasSounding && (
                      <span className="text-[9px] font-mono text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-1 py-[1px] rounded">
                        探空
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1.5 font-mono tabular-nums">
                    {selectedStation.province} · {selectedStation.lat.toFixed(2)}°N, {selectedStation.lon.toFixed(2)}°E · 海拔 {selectedStation.altitude}m
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(selectedStation)}
                    className="p-1 rounded hover:bg-slate-800 cursor-pointer"
                    title={selectedStation.isFavorite ? '取消关注站点' : '加入重点关注'}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        selectedStation.isFavorite ? 'text-amber-400 fill-amber-400' : 'text-slate-500'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectStation(null)}
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                    title="返回形势概览"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Weather pill + primary readout */}
              <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-800/90">
                <div className="flex items-baseline gap-2">
                  <span className="text-[22px] font-bold font-mono tabular-nums text-rose-300 leading-none">
                    {selectedStation.temperature.toFixed(1)}
                    <span className="text-[12px] font-normal text-rose-400 ml-0.5">℃</span>
                  </span>
                  <span className="text-[10.5px] font-mono text-cyan-300 tabular-nums">
                    露点 {selectedStation.dewpoint.toFixed(1)}℃
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-semibold text-amber-200">
                  {selectedStation.weather}
                </span>
              </div>

              {/* Element grid */}
              <div className="grid grid-cols-2 gap-1.5 mt-2.5">
                <MetricTile
                  icon={<Gauge className="w-3 h-3 text-sky-400" />}
                  label="海平面气压"
                  value={`${selectedStation.pressure.toFixed(1)} hPa`}
                  sub={`3h变压 ${selectedStation.pressureTendency >= 0 ? '+' : ''}${selectedStation.pressureTendency.toFixed(1)}`}
                />
                <MetricTile
                  icon={<Wind className="w-3 h-3 text-emerald-400" />}
                  label="地面风场"
                  value={`${selectedStation.windSpeed.toFixed(1)} m/s`}
                  sub={`${selectedStation.windDirection}° ${windDirToCompass(selectedStation.windDirection)} ${windMsToBeaufort(selectedStation.windSpeed)}级`}
                />
                <MetricTile
                  icon={<Droplets className="w-3 h-3 text-cyan-400" />}
                  label="相对湿度"
                  value={`${selectedStation.rh}%`}
                  sub={`总云量 ${selectedStation.cloudCover}/8`}
                />
                <MetricTile
                  icon={<CloudRain className="w-3 h-3 text-indigo-400" />}
                  label="3h 降水量"
                  value={`${selectedStation.precipitation3h.toFixed(1)} mm`}
                  sub={`能见度 ${selectedStation.visibility.toFixed(1)} km`}
                />
              </div>

              {/* Active upper-air bar */}
              {pressureLevel !== 'surface' && (
                <div className="mt-2 p-2 rounded bg-indigo-950/40 border border-indigo-400/30">
                  <div className="text-[10px] font-semibold text-sky-300 mb-1 flex items-center justify-between">
                    <span>当前高空层：{levelInfo?.label}</span>
                    <span className="font-mono text-amber-300">{(selectedStation.levelHeight / 10).toFixed(1)} dagpm</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[10px] font-mono tabular-nums text-slate-300">
                    <span>T: <b className="text-rose-300">{selectedStation.levelTemp}℃</b></span>
                    <span>T-Td: <b className="text-cyan-300">{Math.max(0, selectedStation.levelTemp - selectedStation.levelDewpoint).toFixed(1)}</b></span>
                    <span>风: <b className="text-emerald-300">{selectedStation.levelWindSpeed}m/s</b></span>
                  </div>
                </div>
              )}

              {/* Quick diagnostics */}
              <div className="grid grid-cols-2 gap-1.5 mt-2.5">
                <button
                  type="button"
                  onClick={() => onOpenSkewT(selectedStation)}
                  className="tool-pill-btn primary justify-center !h-[26px] font-medium text-[10.5px]"
                >
                  <Activity className="w-3 h-3" />
                  T-lnP 探空
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTimeHeight(selectedStation)}
                  className="tool-pill-btn justify-center !h-[26px] text-[10.5px]"
                >
                  <Clock className="w-3 h-3 text-cyan-400" />
                  时间–气压剖面
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMultiModel(selectedStation)}
                  className="tool-pill-btn justify-center !h-[26px] text-[10.5px]"
                >
                  <BarChart3 className="w-3 h-3 text-sky-400" />
                  多模式检验
                </button>
                <button
                  type="button"
                  onClick={() => onStartCrossSectionFrom(selectedStation)}
                  className="tool-pill-btn justify-center !h-[26px] text-[10.5px]"
                >
                  <ScissorsLineDashed className="w-3 h-3 text-amber-400" />
                  经向剖面
                </button>
              </div>
            </div>

            {/* 48h inline Meteogram */}
            <InlineMeteogram
              station={selectedStation}
              model={model}
              currentHour={forecastHour}
              dataMode={dataMode}
              liveStationsPayload={liveStationsPayload}
            />
          </>
        ) : (
          <>
            {/* Valid time card */}
            <div className="bg-[#090f1d] border border-[var(--micaps-border)] rounded-md p-2.5 text-[10.5px] space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">层次 / 模式</span>
                <span className="font-semibold text-sky-300 font-mono">{levelInfo?.label} · {model}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">北京时 (BT)</span>
                <span className="font-mono text-amber-300 tabular-nums">{vt.bt}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">世界时 (UTC)</span>
                <span className="font-mono text-slate-300 tabular-nums">{vt.utc}</span>
              </div>
            </div>

            {/* Domain extremes */}
            {stats && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectStation(stats.maxT)}
                  className="text-left p-2 rounded-md bg-[#090f1d] border border-[var(--micaps-border)] hover:border-rose-400/50 cursor-pointer"
                >
                  <div className="flex items-center gap-1 text-[9.5px] text-slate-400">
                    <Thermometer className="w-3 h-3 text-rose-400" />区域最高温
                  </div>
                  <div className="text-[14px] font-bold font-mono text-rose-300 tabular-nums mt-0.5">
                    {stats.maxT.temperature.toFixed(1)}℃
                  </div>
                  <div className="text-[9.5px] text-slate-400">{stats.maxT.name} ({stats.maxT.id})</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectStation(stats.minP)}
                  className="text-left p-2 rounded-md bg-[#090f1d] border border-[var(--micaps-border)] hover:border-sky-400/50 cursor-pointer"
                >
                  <div className="flex items-center gap-1 text-[9.5px] text-slate-400">
                    <Gauge className="w-3 h-3 text-sky-400" />最低站气压
                  </div>
                  <div className="text-[14px] font-bold font-mono text-sky-300 tabular-nums mt-0.5">
                    {stats.minP.pressure.toFixed(1)}
                  </div>
                  <div className="text-[9.5px] text-slate-400">{stats.minP.name} · hPa</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectStation(stats.maxW)}
                  className="text-left p-2 rounded-md bg-[#090f1d] border border-[var(--micaps-border)] hover:border-emerald-400/50 cursor-pointer"
                >
                  <div className="flex items-center gap-1 text-[9.5px] text-slate-400">
                    <Wind className="w-3 h-3 text-emerald-400" />最大实况风
                  </div>
                  <div className="text-[14px] font-bold font-mono text-emerald-300 tabular-nums mt-0.5">
                    {stats.maxW.windSpeed.toFixed(1)} <span className="text-[10px]">m/s</span>
                  </div>
                  <div className="text-[9.5px] text-slate-400">{stats.maxW.name} · {windMsToBeaufort(stats.maxW.windSpeed)}级</div>
                </button>
                <button
                  type="button"
                  onClick={() => setStationFilter('rain')}
                  className="text-left p-2 rounded-md bg-[#090f1d] border border-[var(--micaps-border)] hover:border-indigo-400/50 cursor-pointer"
                >
                  <div className="flex items-center gap-1 text-[9.5px] text-slate-400">
                    <Eye className="w-3 h-3 text-indigo-400" />降水覆盖站
                  </div>
                  <div className="text-[14px] font-bold font-mono text-indigo-300 tabular-nums mt-0.5">
                    {stats.rainy} <span className="text-[10px] text-slate-500">/ {stations.length}</span>
                  </div>
                  <div className="text-[9.5px] text-slate-400">点击筛选降水站</div>
                </button>
              </div>
            )}

            {/* Live Data Stream card (live mode) OR Typhoon showcase card (demo mode) */}
            {dataMode === 'live' ? (
              <div className="p-2.5 rounded-md bg-emerald-950/20 border border-emerald-500/35 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-200">
                    <Radio className="w-3.5 h-3.5 text-emerald-400" />
                    实时气象数据流
                  </span>
                  <button
                    type="button"
                    disabled={syncStatus === 'syncing'}
                    onClick={onManualRefresh}
                    className="inline-flex items-center gap-1 text-[10px] text-sky-300 hover:text-sky-200 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-2.5 h-2.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                    刷新
                  </button>
                </div>
                <div className="text-[10px] font-mono text-slate-300 space-y-0.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans">格点/站点源</span>
                    <span className="text-sky-300">{sourceLabel}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans">雷达拼图源</span>
                    <span className="text-emerald-300">
                      {forecastHour === 0 && radarFrameTime
                        ? `RainViewer ${formatClockBt(radarFrameTime).slice(0, 5)}`
                        : forecastHour > 0
                          ? '模式降水反演'
                          : '同步中...'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans">最近同步</span>
                    <span>{lastUpdatedAt ? `${formatClockBt(lastUpdatedAt)} BT` : '连接中...'}</span>
                  </div>
                </div>
                <div className="pt-1 border-t border-emerald-500/20 flex items-center justify-between text-[9.5px] text-slate-400">
                  <span>需演示锋面/台风个例？</span>
                  <button type="button" onClick={onSwitchToDemo} className="text-amber-300 hover:text-amber-200 cursor-pointer">
                    切至演练场 →
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onFocusTyphoon}
                className="w-full text-left p-2.5 rounded-md bg-rose-950/25 border border-rose-500/40 hover:border-rose-400 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-rose-200">
                    <TyphoonIcon className="w-3.5 h-3.5 text-rose-400" />
                    {typhoon.code} 号台风“{typhoon.nameCn}”
                  </span>
                  <span className="px-1.5 py-[0.5px] rounded bg-rose-500/25 text-rose-200 text-[9.5px] font-semibold">
                    {typhoon.current.catLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[10px] font-mono tabular-nums text-rose-100/80">
                  <span>{typhoon.current.lat.toFixed(1)}°N, {typhoon.current.lon.toFixed(1)}°E</span>
                  <span>{typhoon.current.pressure}hPa · {typhoon.current.maxWind}m/s</span>
                </div>
                <div className="flex items-center gap-1 mt-1 text-[9.5px] text-rose-300/80">
                  <MapPin className="w-2.5 h-2.5" />
                  点击定位台风中心与 72h 概率锥
                </div>
              </button>
            )}

            {/* Quick station table */}
            <div className="bg-[#090f1d] border border-[var(--micaps-border)] rounded-md overflow-hidden">
              <div className="flex items-center justify-between px-2 py-1.5 border-b border-[var(--micaps-border)] bg-[#0f172a]">
                <span className="text-[10.5px] font-semibold text-slate-200">站点实况速览</span>
                <div className="flex gap-1 text-[9.5px]">
                  {(['fav', 'rain', 'all'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setStationFilter(f)}
                      className={`px-1.5 py-0.5 rounded cursor-pointer ${
                        stationFilter === f ? 'bg-sky-500/25 text-sky-300 font-semibold' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f === 'fav' ? '关注' : f === 'rain' ? '降水' : '全部'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="max-h-[196px] overflow-y-auto divide-y divide-slate-800/70">
                {listedStations.length === 0 ? (
                  <div className="py-5 text-center text-[10.5px] text-slate-500">当前时次无满足条件站点</div>
                ) : (
                  listedStations.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onSelectStation(st)}
                      className="w-full px-2 py-1.5 flex items-center justify-between text-[10.5px] hover:bg-sky-500/12 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {st.isFavorite && <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400 flex-shrink-0" />}
                        <span className="text-slate-100 font-medium truncate">{st.name}</span>
                        <span className="text-[9.5px] text-slate-500">{st.weather}</span>
                      </span>
                      <span className="flex items-center gap-2 font-mono tabular-nums flex-shrink-0">
                        <span className="text-rose-300">{st.temperature.toFixed(1)}°</span>
                        {stationFilter === 'rain' ? (
                          <span className="text-emerald-300 w-10 text-right">{st.precipitation3h.toFixed(1)}mm</span>
                        ) : (
                          <span className="text-slate-300 w-10 text-right">{st.pressure.toFixed(0)}</span>
                        )}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {/* Active dynamic colorbar ramps */}
        {shadedRamp && (
          <div className="bg-[#090f1d] border border-[var(--micaps-border)] rounded-md p-2">
            <div className="flex items-center justify-between text-[10px] mb-1">
              <span className="text-slate-300 font-medium">{shadedRamp.title}</span>
              <span className="font-mono text-slate-400">{shadedRamp.unit}</span>
            </div>
            <div className="h-2.5 rounded-sm border border-slate-700" style={{ background: shadedRamp.gradient }} />
            <div className="flex justify-between text-[9px] font-mono text-slate-400 mt-1 tabular-nums">
              {shadedRamp.ticks.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          </div>
        )}

        {customRamp && (
          <div className="bg-[#090f1d] border border-pink-500/40 rounded-md p-2">
            <div className="flex items-center justify-between text-[10px] mb-1">
              <span className="text-pink-200 font-medium truncate">{customRamp.title}</span>
              <span className="font-mono text-slate-400">{customRamp.unit}</span>
            </div>
            <div className="h-2.5 rounded-sm border border-slate-700" style={{ background: customRamp.gradient }} />
            <div className="flex justify-between text-[9px] font-mono text-slate-400 mt-1 tabular-nums">
              {customRamp.ticks.map((t, i) => (
                <span key={i}>{t}</span>
              ))}
            </div>
          </div>
        )}

        {showRadar && (
          <div className="bg-[#090f1d] border border-[var(--micaps-border)] rounded-md p-2">
            <div className="flex items-center justify-between text-[10px] mb-1">
              <span className="text-slate-300 font-medium">{RADAR_COLORBAR.title}</span>
              <span className="font-mono text-slate-400">{RADAR_COLORBAR.unit}</span>
            </div>
            <div className="h-2.5 rounded-sm border border-slate-700" style={{ background: RADAR_COLORBAR.gradient }} />
            <div className="flex justify-between text-[9px] font-mono text-slate-400 mt-1 tabular-nums">
              {RADAR_COLORBAR.ticks.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          </div>
        )}

        {/* Latest Forecast Bulletin snippet */}
        <button
          type="button"
          onClick={onOpenBulletins}
          className="w-full text-left bg-[#090f1d] border border-[var(--micaps-border)] hover:border-sky-400/60 rounded-md p-2.5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[10px] mb-1">
            <span className="flex items-center gap-1 font-semibold text-sky-300">
              <FileText className="w-3 h-3" />最新天气会商纪要
            </span>
            <span className="text-slate-500">管理 / 签发 →</span>
          </div>
          {latestBulletin ? (
            <>
              <div className="text-[11px] font-medium text-slate-100 line-clamp-1">{latestBulletin.title}</div>
              <div className="text-[9.5px] text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">
                {latestBulletin.synopticSummary}
              </div>
            </>
          ) : (
            <div className="text-[10px] text-slate-500">点击起草并签发会商预报结论单</div>
          )}
        </button>
      </div>
    </aside>
  );
}

function MetricTile({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="p-1.5 rounded bg-[#060b14] border border-slate-800/90">
      <div className="flex items-center gap-1 text-[9.5px] text-slate-400">
        {icon}
        <span>{label}</span>
      </div>
      <div className="text-[12px] font-bold font-mono text-slate-100 tabular-nums mt-0.5">{value}</div>
      <div className="text-[9px] text-slate-500 truncate">{sub}</div>
    </div>
  );
}
