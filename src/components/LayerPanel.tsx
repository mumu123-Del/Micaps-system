'use client';

import { useState } from 'react';
import {GridSelector} from './GridSelector';
import BaseWeatherControls from './BaseWeatherControls';
import { sourceStatus, type WorkstationField, type BaseWeatherOptions } from '@/lib/workstationFields';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FileCode2,
  FolderOpen,
  Layers,
  LayoutGrid,
  MapPin,
  Palette,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  ANNOTATION_META,
  LAYER_CATALOG,
  LAYER_GROUPS,
  PRESSURE_LEVELS,
  PRODUCT_PRESETS,
  REGION_PRESETS,
  WARNING_SEVERITY_META,
  WARNING_STATUS_META,
  WARNING_TYPE_LABELS,
  type ProductPreset,
} from '@/lib/layers';
import type {
  CustomPointLayer,
  CustomScalarGrid,
  LayerMeta,
  LayerStateMap,
  SynopticAnalysisRecord,
  SynopticAnnotation,
  WeatherWarningRecord,
} from '@/lib/types';

export type LeftDockTab = 'layers' | 'analyses' | 'products' | 'warnings';

interface LayerPanelProps {
  activeTab: LeftDockTab;
  baseWeather: BaseWeatherOptions;
  onBaseWeatherChange: (options: BaseWeatherOptions) => void;
  onTabChange: (tab: LeftDockTab) => void;
  layers: LayerStateMap;
  layerOrder: string[];
  onMoveLayer: (id: string, dir: -1 | 1) => void;
  onOpenStyleModal: () => void;
  onOpenMicapsIO: () => void;
  onJumpRegion: (center: [number, number], zoom: number, label: string) => void;
  customGrid: CustomScalarGrid | null;
  customPointLayer: CustomPointLayer | null;
  onClearCustomGrid: () => void;
  onClearCustomPoints: () => void;
  onToggleLayer: (id: string) => void;
  onOpacityChange: (id: string, opacity: number) => void;
  onApplyPreset: (preset: ProductPreset) => void;
  activePresetId: string | null;
  analyses: SynopticAnalysisRecord[];
  activeAnalysisId: number | null;
  onLoadAnalysis: (analysis: SynopticAnalysisRecord) => void;
  onDeleteAnalysis: (id: number) => void;
  onOpenSaveAs: () => void;
  annotations: SynopticAnnotation[];
  selectedAnnotationId: string | null;
  onSelectAnnotation: (ann: SynopticAnnotation) => void;
  onDeleteAnnotation: (id: string) => void;
  onClearAnnotations: () => void;
  warnings: WeatherWarningRecord[];
  onToggleWarningActive: (warning: WeatherWarningRecord) => void;
  onDeleteWarning: (id: number) => void;
  onFocusWarning: (warning: WeatherWarningRecord) => void;
  onOpenCreateWarning: () => void;
  onCloseDock: () => void;
}

function LayerSwatch({ layer }: { layer: LayerMeta }) {
  if (layer.swatchStyle === 'gradient-radar') {
    return (
      <span
        className="w-3.5 h-2.5 rounded-[2px] border border-slate-600/80 flex-shrink-0"
        style={{ background: 'linear-gradient(90deg, #00aca4, #1ed046, #fff000, #ff5a00, #d600ff)' }}
      />
    );
  }
  if (layer.swatchStyle === 'gradient-ir') {
    return (
      <span
        className="w-3.5 h-2.5 rounded-[2px] border border-slate-600/80 flex-shrink-0"
        style={{ background: 'linear-gradient(90deg, #475569, #e2e8f0, #38bdf8, #facc15)' }}
      />
    );
  }
  if (layer.swatchStyle === 'front') {
    return (
      <span
        className="w-3.5 h-2.5 rounded-[2px] border border-slate-600/80 flex-shrink-0"
        style={{ background: 'linear-gradient(135deg, #38bdf8 50%, #f87171 50%)' }}
      />
    );
  }
  if (layer.swatchStyle === 'dashed') {
    return (
      <span
        className="w-3.5 h-0 border-t-2 border-dashed flex-shrink-0"
        style={{ borderColor: layer.color }}
      />
    );
  }
  if (layer.swatchStyle === 'typhoon') {
    return (
      <span className="w-3 h-3 rounded-full border-2 border-rose-400 bg-rose-500/30 flex-shrink-0" />
    );
  }
  return (
    <span
      className="w-3 h-2.5 rounded-[2px] border border-white/15 flex-shrink-0"
      style={{ backgroundColor: layer.color }}
    />
  );
}

export default function LayerPanel(props: LayerPanelProps) {
  const { activeTab, onTabChange, layers, onToggleLayer, onOpacityChange } = props;
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [expandedOpacityId, setExpandedOpacityId] = useState<string | null>(null);

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const activeWarnCount = props.warnings.filter((w) => w.active).length;

  const tabs: { id: LeftDockTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'layers', label: '图层', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'products', label: '产品', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'analyses', label: '方案', icon: <FolderOpen className="w-3.5 h-3.5" />, badge: props.annotations.length || undefined },
    { id: 'warnings', label: '落区', icon: <AlertTriangle className="w-3.5 h-3.5" />, badge: activeWarnCount || undefined },
  ];

  return (
    <aside className="w-[254px] h-full flex flex-col bg-[var(--micaps-panel)] border-r border-[var(--micaps-border)] flex-shrink-0 select-none">
      {/* Tab strip */}
      <div className="grid grid-cols-4 border-b border-[var(--micaps-border)] bg-[#090f1d]">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`h-[34px] flex flex-col items-center justify-center gap-0.5 text-[10px] border-b-2 transition-colors relative cursor-pointer ${
                isActive
                  ? 'border-sky-400 text-sky-300 bg-[var(--micaps-panel)] font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <div className="relative">
                {tab.icon}
                {tab.badge !== undefined && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[13px] h-[13px] px-0.5 rounded-full text-[8.5px] font-mono font-bold flex items-center justify-center ${
                      tab.id === 'warnings'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-sky-500 text-slate-950'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="leading-none">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'layers' && (
          <div className="py-1.5">
            <GridSelector/>
            <BaseWeatherControls value={props.baseWeather} onChange={props.onBaseWeatherChange} />
            <div className="px-2 pb-1.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={props.onOpenStyleModal}
                className="flex-1 tool-pill-btn justify-center !h-[23px] text-[10px]"
              >
                <Palette className="w-3 h-3 text-sky-400" />
                色标/间隔/叠风
              </button>
              <button
                type="button"
                onClick={props.onOpenMicapsIO}
                className="tool-pill-btn !h-[23px] text-[10px] px-2"
                title="气象资料中心 · Diamond / GRIB / NetCDF"
              >
                <FileCode2 className="w-3 h-3 text-pink-400" />
                导入
              </button>
            </div>
            {LAYER_GROUPS.map((group) => {
              const items = LAYER_CATALOG.filter((l) => l.group === group.id).sort((a, b) => {
                const ia = props.layerOrder.indexOf(a.id);
                const ib = props.layerOrder.indexOf(b.id);
                return (ib === -1 ? -1 : ib) - (ia === -1 ? -1 : ia);
              });
              const isCollapsed = Boolean(collapsedGroups[group.id]);
              const visibleCount = items.filter((l) => layers[l.id]?.visible).length;

              return (
                <div key={group.id} className="mb-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="w-full px-2.5 py-1.5 flex items-center justify-between text-[10.5px] font-semibold tracking-wide text-slate-300 bg-[#10182b] border-y border-[var(--micaps-border)]/70 hover:bg-[#152039] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      {isCollapsed ? (
                        <ChevronRight className="w-3 h-3 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-3 h-3 text-sky-400" />
                      )}
                      <span>{group.label}</span>
                    </span>
                    <span className="font-mono text-[9.5px] text-slate-400">
                      {visibleCount}/{items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="py-0.5">
                      {items.map((layer) => {
                        const st = layers[layer.id] ?? { visible: layer.defaultVisible, opacity: layer.defaultOpacity };
                        const showSlider = expandedOpacityId === layer.id;

                        return (
                          <div key={layer.id} className="border-b border-transparent">
                            <div
                              className={`group flex items-center gap-2 px-2.5 py-[5px] text-[11px] hover:bg-[var(--micaps-panel-hover)]/70 transition-colors ${
                                st.visible ? 'text-slate-200' : 'text-slate-500'
                              }`}
                            >
                              <input
                                type="checkbox"
                                aria-label={layer.name}
                                data-layer-id={layer.id}
                                checked={st.visible}
                                onChange={() => onToggleLayer(layer.id)}
                                className="w-3 h-3 rounded accent-sky-400 cursor-pointer flex-shrink-0"
                              />
                              <LayerSwatch layer={layer} />
                              <button
                                type="button"
                                title={layer.id.startsWith('weather-') ? `${layer.name} · ${sourceStatus(layer.id.slice(8) as WorkstationField)}` : layer.name}
                                onClick={() => onToggleLayer(layer.id)}
                                className="min-w-0 flex-1 text-left whitespace-normal break-words leading-snug cursor-pointer"
                              >
                                {layer.name}{layer.id.startsWith('weather-')&&sourceStatus(layer.id.slice(8) as WorkstationField)==='尚未接源'&&<span className="ml-1 text-amber-300">· 未接源</span>}
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedOpacityId(showSlider ? null : layer.id)}
                                className={`p-0.5 rounded transition-opacity cursor-pointer ${
                                  showSlider
                                    ? 'text-sky-400 opacity-100'
                                    : 'text-slate-500 hover:text-slate-200 opacity-0 group-hover:opacity-100'
                                }`}
                                title={`调整透明度 (${Math.round(st.opacity * 100)}%)`}
                              >
                                <SlidersHorizontal className="w-3 h-3" />
                              </button>
                            </div>
                            {showSlider && (
                              <div className="px-7 pb-2 pt-0.5 flex items-center gap-2 bg-[#0a101e]">
                                <span className="text-[9.5px] text-slate-400 whitespace-nowrap">透明度</span>
                                <input
                                  type="range"
                                  min={10}
                                  max={100}
                                  value={Math.round(st.opacity * 100)}
                                  onChange={(e) => onOpacityChange(layer.id, Number(e.target.value) / 100)}
                                  className="micaps-range flex-1"
                                />
                                <span className="text-[9.5px] font-mono text-sky-300 w-7 text-right tabular-nums">
                                  {Math.round(st.opacity * 100)}%
                                </span>
                                <button
                                  type="button"
                                  onClick={() => props.onMoveLayer(layer.id, 1)}
                                  className="p-0.5 rounded hover:bg-slate-700 text-slate-300 cursor-pointer"
                                  title="上移图层顺序"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => props.onMoveLayer(layer.id, -1)}
                                  className="p-0.5 rounded hover:bg-slate-700 text-slate-300 cursor-pointer"
                                  title="下移图层顺序"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'products' && (
          <div className="p-2 space-y-2">
            <div className="bg-[#090f1d] border border-[var(--micaps-border)] rounded-md p-2">
              <div className="text-[10px] font-semibold text-sky-300 mb-1.5">区域视野快速切换</div>
              <div className="grid grid-cols-2 gap-1">
                {REGION_PRESETS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => props.onJumpRegion(r.center, r.zoom, r.label)}
                    className="px-1.5 py-1 rounded text-[10px] text-slate-300 bg-[#060b14] border border-slate-800 hover:border-sky-400/60 hover:text-sky-200 truncate cursor-pointer"
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="text-[10.5px] text-slate-400 px-1">
              典型 MICAPS 业务专题与叠图模板：
            </div>
            {PRODUCT_PRESETS.map((preset) => {
              const isActive = props.activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => props.onApplyPreset(preset)}
                  className={`w-full text-left p-2.5 rounded-md border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-sky-500/14 border-sky-400/70 shadow-sm'
                      : 'bg-[#090f1d] border-[var(--micaps-border)] hover:border-[var(--micaps-border-strong)] hover:bg-[#111a2e]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className={`text-[11.5px] font-semibold ${isActive ? 'text-sky-200' : 'text-slate-100'}`}>
                      {preset.name}
                    </span>
                    <span
                      className={`px-1.5 py-[0.5px] rounded font-mono text-[9.5px] font-bold flex-shrink-0 ${
                        preset.badge === '500'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                          : preset.badge === 'RADAR'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                            : preset.badge === 'TY'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                              : 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                      }`}
                    >
                      {preset.badge}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 leading-relaxed">{preset.subtitle}</div>
                </button>
              );
            })}
          </div>
        )}

        {activeTab === 'analyses' && (
          <div className="p-2 space-y-3">
            {/* Saved DB analyses */}
            <div>
              <div className="flex items-center justify-between px-1 mb-1.5">
                <span className="text-[10.5px] font-semibold text-amber-300">
                  已存天气图方案 ({props.analyses.length})
                </span>
                <button
                  type="button"
                  onClick={props.onOpenSaveAs}
                  className="inline-flex items-center gap-0.5 text-[10px] text-sky-300 hover:text-sky-200 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  另存当前
                </button>
              </div>
              <div className="space-y-1.5">
                {props.analyses.map((a) => {
                  const isCurrent = props.activeAnalysisId === a.id;
                  const lvlShort = PRESSURE_LEVELS.find((l) => l.id === a.pressureLevel)?.short ?? a.pressureLevel;
                  return (
                    <div
                      key={a.id}
                      className={`p-2 rounded-md border transition-colors ${
                        isCurrent
                          ? 'bg-sky-500/14 border-sky-400/75'
                          : 'bg-[#090f1d] border-[var(--micaps-border)] hover:border-[var(--micaps-border-strong)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => props.onLoadAnalysis(a)}
                          className="text-left flex-1 min-w-0 cursor-pointer"
                        >
                          <div className="text-[11px] font-semibold text-slate-100 leading-snug truncate">
                            {a.title}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 text-[9.5px] font-mono text-slate-400">
                            <span className="px-1 rounded bg-slate-800 text-sky-300">{lvlShort}</span>
                            <span>{a.model}</span>
                            <span>+{a.forecastHour}h</span>
                            <span>· {a.annotations.length} 标注</span>
                          </div>
                          <div className="text-[9.5px] text-slate-500 mt-0.5 truncate">
                            {a.analyst} · {a.baseDate}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onDeleteAnalysis(a.id)}
                          className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          title="删除此方案"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {props.analyses.length === 0 && (
                  <div className="text-[11px] text-slate-500 text-center py-4 border border-dashed border-[var(--micaps-border)] rounded">
                    暂无已保存方案
                  </div>
                )}
              </div>
            </div>

            {/* Active canvas user annotations */}
            <div className="pt-2 border-t border-[var(--micaps-border)]">
              <div className="flex items-center justify-between px-1 mb-1.5">
                <span className="text-[10.5px] font-semibold text-slate-300">
                  当前人工标注 ({props.annotations.length})
                </span>
                {props.annotations.length > 0 && (
                  <button
                    type="button"
                    onClick={props.onClearAnnotations}
                    className="text-[10px] text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    全部清空
                  </button>
                )}
              </div>
              {props.annotations.length === 0 ? (
                <div className="text-[10.5px] text-slate-500 text-center py-3 px-2 bg-[#090f1d] border border-dashed border-[var(--micaps-border)] rounded">
                  使用顶部工具栏冷锋、暖锋、槽线、H/L 或文字工具在地图上直接标绘
                </div>
              ) : (
                <div className="space-y-1">
                  {props.annotations.map((ann) => {
                    const meta = ANNOTATION_META[ann.kind];
                    const selected = ann.id === props.selectedAnnotationId;
                    return (
                      <div
                        key={ann.id}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded border text-[11px] ${
                          selected
                            ? 'bg-amber-500/15 border-amber-400/70 text-amber-100'
                            : 'bg-[#090f1d] border-[var(--micaps-border)] text-slate-200 hover:bg-[#111a2e]'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        <button
                          type="button"
                          onClick={() => props.onSelectAnnotation(ann)}
                          className="flex-1 text-left truncate cursor-pointer"
                        >
                          <span>{ann.label || meta.label}</span>
                          <span className="ml-1.5 text-[9.5px] font-mono text-slate-500">
                            {ann.level === 'all' || !ann.level ? '全层' : ann.level === 'surface' ? '地面' : `${ann.level}`}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onDeleteAnnotation(ann.id)}
                          className="text-slate-500 hover:text-rose-400 cursor-pointer"
                          title="删除标注"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'warnings' && (
          <div className="p-2 space-y-2">
            <div className="text-[9.5px] text-slate-400 bg-[#090f1d] border border-slate-800 rounded px-2 py-1.5 leading-relaxed">
              注：用于天气影响落区制作与预警参考草稿；正式对外预警需经专用预警发布系统审核签发。
            </div>
            <button
              type="button"
              onClick={props.onOpenCreateWarning}
              className="w-full tool-pill-btn primary justify-center !h-[28px] font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              新建影响落区 / 参考草稿
            </button>

            <div className="space-y-1.5">
              {props.warnings.map((w) => {
                const sev = WARNING_SEVERITY_META[w.severity];
                return (
                  <div
                    key={w.id}
                    className={`p-2 rounded-md border transition-opacity ${
                      w.active ? 'opacity-100 bg-[#090f1d]' : 'opacity-50 bg-[#070b14]'
                    }`}
                    style={{ borderColor: w.active ? sev.border : 'var(--micaps-border)' }}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => props.onFocusWarning(w)}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span
                            className="px-1.5 py-[0.5px] rounded text-[9.5px] font-bold"
                            style={{ backgroundColor: sev.bg, color: sev.text, border: `1px solid ${sev.border}` }}
                          >
                            {WARNING_TYPE_LABELS[w.warningType]} · {sev.label.replace('预警', '')}
                          </span>
                          <span
                            className={`px-1 py-[0.5px] rounded text-[8.5px] border ${
                              WARNING_STATUS_META[w.status ?? (w.active ? 'active' : 'cancelled')].cls
                            }`}
                          >
                            {WARNING_STATUS_META[w.status ?? (w.active ? 'active' : 'cancelled')].label}
                          </span>
                          <span className="text-[9.5px] font-mono text-slate-400">{w.validHours}h</span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-100 leading-snug">{w.title}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">
                          {w.region}
                        </div>
                      </button>
                    </div>
                    <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-800 text-[10px]">
                      <button
                        type="button"
                        onClick={() => props.onFocusWarning(w)}
                        className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 cursor-pointer"
                      >
                        <MapPin className="w-3 h-3" />
                        定位落区
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => props.onToggleWarningActive(w)}
                          className="inline-flex items-center gap-0.5 text-slate-300 hover:text-white cursor-pointer"
                          title={w.active ? '解除预警' : '重新启用'}
                        >
                          {w.active ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          {w.active ? '解除' : '启用'}
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onDeleteWarning(w.id)}
                          className="text-slate-500 hover:text-rose-400 cursor-pointer"
                          title="删除记录"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
