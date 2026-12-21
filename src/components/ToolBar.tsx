'use client';

import {
  Activity,
  AlertTriangle,
  BarChart3,
  Columns2,
  Download,
  FileCode2,
  FileText,
  Grid2x2,
  Hand,
  Home,
  Lasso,
  Minus,
  Paintbrush,
  Pentagon,
  Plus,
  Redo2,
  Ruler,
  Save,
  ScanSearch,
  ScissorsLineDashed,
  Terminal,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import {
  ColdFrontIcon,
  JetAxisIcon,
  OccludedFrontIcon,
  RidgeIcon,
  ShearLineIcon,
  StationaryFrontIcon,
  TroughIcon,
  TyphoonIcon,
  WarmFrontIcon,
} from './MeteoIcons';
import type { MapTool, ViewLayout } from '@/lib/types';

interface ToolBarProps {
  activeTool: MapTool;
  onToolChange: (tool: MapTool) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onHome: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  viewLayout: ViewLayout;
  onViewLayoutChange: (layout: ViewLayout) => void;
  onOpenSkewT: () => void;
  onOpenMultiModel: () => void;
  onOpenMicapsIO: () => void;
  onOpenConsole: () => void;
  onOpenWarnings: () => void;
  activeWarningCount: number;
  onOpenBulletins: () => void;
  onSave: () => void;
  isSaving: boolean;
  isDirty: boolean;
  onExportPng: () => void;
}

function Divider() {
  return <div className="w-px h-4 bg-[var(--micaps-border)] mx-1 flex-shrink-0" />;
}

export default function ToolBar({
  activeTool,
  onToolChange,
  onZoomIn,
  onZoomOut,
  onHome,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  viewLayout,
  onViewLayoutChange,
  onOpenSkewT,
  onOpenMultiModel,
  onOpenMicapsIO,
  onOpenConsole,
  onOpenWarnings,
  activeWarningCount,
  onOpenBulletins,
  onSave,
  isSaving,
  isDirty,
  onExportPng,
}: ToolBarProps) {
  const toggleTool = (tool: MapTool) => {
    onToolChange(activeTool === tool ? 'pan' : tool);
  };

  return (
    <div className="h-[34px] flex items-center gap-0.5 bg-[var(--micaps-panel)] border-b border-[var(--micaps-border)] px-2 overflow-x-auto flex-shrink-0">
      {/* Navigation */}
      <button type="button" className="tool-icon-btn" onClick={onHome} title="重置全图视图 (H)">
        <Home className="w-3.5 h-3.5" />
      </button>
      <button type="button" className="tool-icon-btn" onClick={onZoomIn} title="放大 (+)">
        <Plus className="w-3.5 h-3.5" />
      </button>
      <button type="button" className="tool-icon-btn" onClick={onZoomOut} title="缩小 (-)">
        <Minus className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'pan' ? 'active' : ''}`}
        onClick={() => onToolChange('pan')}
        title="平移 / 点选站点与标注 (ESC)"
      >
        <Hand className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'box-zoom' ? 'active' : ''}`}
        onClick={() => toggleTool('box-zoom')}
        title="拉框放大"
      >
        <ScanSearch className="w-3.5 h-3.5" />
      </button>

      <Divider />

      {/* Measure & Transect */}
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'measure-distance' ? 'active' : ''}`}
        onClick={() => toggleTool('measure-distance')}
        title="距离与方位角测量 (km / nm)"
      >
        <Ruler className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'measure-area' ? 'active' : ''}`}
        onClick={() => toggleTool('measure-area')}
        title="落区多边形面积测量 (km²)"
      >
        <Pentagon className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'cross-section' ? 'active' : ''}`}
        onClick={() => toggleTool('cross-section')}
        title="绘制垂直剖面线 (1000–200hPa) (X)"
      >
        <ScissorsLineDashed className="w-3.5 h-3.5" />
      </button>

      <Divider />

      {/* Synoptic front & upper-air drawing symbols */}
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'draw-cold-front' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-cold-front')}
        title="标绘冷锋"
      >
        <ColdFrontIcon className="w-4 h-4" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'draw-warm-front' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-warm-front')}
        title="标绘暖锋"
      >
        <WarmFrontIcon className="w-4 h-4" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'draw-occluded-front' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-occluded-front')}
        title="标绘锢囚锋"
      >
        <OccludedFrontIcon className="w-4 h-4" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'draw-stationary-front' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-stationary-front')}
        title="标绘准静止锋"
      >
        <StationaryFrontIcon className="w-4 h-4" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'draw-trough' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-trough')}
        title="标绘高空槽线"
      >
        <TroughIcon className="w-4 h-4" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'draw-ridge' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-ridge')}
        title="标绘高压脊线"
      >
        <RidgeIcon className="w-4 h-4" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'draw-shear-line' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-shear-line')}
        title="标绘切变线"
      >
        <ShearLineIcon className="w-4 h-4" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'draw-jet' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-jet')}
        title="标绘急流轴 / 水汽通道"
      >
        <JetAxisIcon className="w-4 h-4" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn !text-purple-300 ${activeTool === 'draw-zone' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-zone')}
        title="绘制天气影响落区多边形 (降水/大风/强对流/雾霾/寒潮/高温)"
      >
        <Lasso className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        className={`tool-icon-btn !text-rose-300 ${activeTool === 'draw-typhoon-track' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-typhoon-track')}
        title="绘制主观台风路径预报线 (+12h 步进)"
      >
        <TyphoonIcon className="w-3.5 h-3.5" />
      </button>

      <Divider />

      {/* Center stamps & text */}
      <button
        type="button"
        className={`tool-icon-btn font-mono font-extrabold text-[12px] !text-sky-400 ${activeTool === 'draw-high' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-high')}
        title="放置高压中心 (自动读取中心值)"
      >
        H
      </button>
      <button
        type="button"
        className={`tool-icon-btn font-mono font-extrabold text-[12px] !text-rose-400 ${activeTool === 'draw-low' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-low')}
        title="放置低压中心 (自动读取中心值)"
      >
        L
      </button>
      <button
        type="button"
        className={`tool-icon-btn font-mono font-extrabold text-[12px] !text-orange-400 ${activeTool === 'draw-warm-center' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-warm-center')}
        title="放置暖中心 W"
      >
        W
      </button>
      <button
        type="button"
        className={`tool-icon-btn font-mono font-extrabold text-[12px] !text-blue-400 ${activeTool === 'draw-cold-center' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-cold-center')}
        title="放置冷中心 C"
      >
        C
      </button>
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'draw-text' ? 'active' : ''}`}
        onClick={() => toggleTool('draw-text')}
        title="放置自定义文字注记"
      >
        <Type className="w-3.5 h-3.5" />
      </button>

      <Divider />

      {/* Edit stack */}
      <button
        type="button"
        className={`tool-icon-btn ${activeTool === 'delete' ? 'active !text-rose-400 !border-rose-400/70 !bg-rose-500/15' : ''}`}
        onClick={() => toggleTool('delete')}
        title="点选删除人工标注"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
      <button type="button" className="tool-icon-btn" onClick={onUndo} disabled={!canUndo} title="撤销 (Ctrl+Z)">
        <Undo2 className="w-3.5 h-3.5" />
      </button>
      <button type="button" className="tool-icon-btn" onClick={onRedo} disabled={!canRedo} title="重做 (Ctrl+Y)">
        <Redo2 className="w-3.5 h-3.5" />
      </button>

      <div className="flex-1 min-w-2" />

      {/* Operational diagnostic, grid editing & persistence actions */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          type="button"
          className={`tool-pill-btn ${activeTool === 'grid-edit' ? 'amber' : ''}`}
          onClick={() => toggleTool('grid-edit')}
          title="开启智能网格预报交互订正画笔 (G)"
        >
          <Paintbrush className="w-3.5 h-3.5" />
          <span className="hidden 2xl:inline">网格订正</span>
        </button>
        <button
          type="button"
          className={`tool-icon-btn ${viewLayout === 'dual' ? 'active' : ''}`}
          onClick={() => onViewLayoutChange(viewLayout === 'dual' ? 'single' : 'dual')}
          title="双屏联动对比 (S)"
        >
          <Columns2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          className={`tool-icon-btn ${viewLayout === 'quad' ? 'active' : ''}`}
          onClick={() => onViewLayoutChange(viewLayout === 'quad' ? 'single' : 'quad')}
          title="四窗联动对比 (2×2 多层/多模式)"
        >
          <Grid2x2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          className="tool-pill-btn"
          onClick={onOpenSkewT}
          title="T-lnP 探空图 + Hodograph (T)"
        >
          <Activity className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden 2xl:inline">探空</span>
        </button>
        <button
          type="button"
          className="tool-icon-btn text-sky-300"
          onClick={onOpenMultiModel}
          title="多模式对比时序与66站误差检验 (M)"
        >
          <BarChart3 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          className="tool-icon-btn text-pink-300"
          onClick={onOpenMicapsIO}
          title="气象资料中心 · Diamond / GRIB / NetCDF"
        >
          <FileCode2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          className="tool-icon-btn text-emerald-300"
          onClick={onOpenConsole}
          title="MeteoInfo 客观分析、条件检索与扩展台"
        >
          <Terminal className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          className={`tool-pill-btn ${activeWarningCount > 0 ? 'amber' : ''}`}
          onClick={onOpenWarnings}
          title="影响落区与预警参考草稿（正式发布需经专用发布系统）"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span className="hidden 2xl:inline">落区</span>
          {activeWarningCount > 0 && (
            <span className="font-mono text-[9.5px] font-bold px-1 rounded bg-amber-500/25 text-amber-200">
              {activeWarningCount}
            </span>
          )}
        </button>
        <button
          type="button"
          className="tool-icon-btn text-sky-300"
          onClick={onOpenBulletins}
          title="会商纪要与模板辅助文字产品"
        >
          <FileText className="w-3.5 h-3.5" />
        </button>

        <Divider />

        <button
          type="button"
          className={`tool-pill-btn ${isDirty ? 'primary' : ''}`}
          onClick={onSave}
          disabled={isSaving}
          title="保存当前天气图与标注至数据库 (Ctrl+S)"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSaving ? '保存中...' : isDirty ? '保存*' : '保存'}</span>
        </button>
        <button
          type="button"
          className="tool-pill-btn"
          onClick={onExportPng}
          title="导出高清天气图 PNG (Ctrl+E)"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">导出</span>
        </button>
      </div>
    </div>
  );
}
