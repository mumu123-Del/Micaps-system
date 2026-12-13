'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Radio, RefreshCw, Search, Star, X } from 'lucide-react';
import { formatClockBt, REFRESH_INTERVAL_OPTIONS, REGION_PRESETS } from '@/lib/layers';
import { MicapsLogo } from './MeteoIcons';
import type { DataMode, LiveSyncStatus, RefreshIntervalSec, StationObservation, ViewLayout } from '@/lib/types';

export interface MenuEntry {
  type?: 'item' | 'divider';
  id?: string;
  label?: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
}

interface MenuBarProps {
  webMode: boolean;
  analysisTitle: string;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  viewLayout: ViewLayout;
  leftOpen: boolean;
  rightOpen: boolean;
  stations: StationObservation[];
  onCommand: (cmd: string) => void;
  onStationPick: (station: StationObservation) => void;
  dataMode: DataMode;
  onDataModeChange: (mode: DataMode) => void;
  syncStatus: LiveSyncStatus;
  lastUpdatedAt: string | null;
  sourceLabel: string;
  autoRefreshSec: RefreshIntervalSec;
  onAutoRefreshChange: (sec: RefreshIntervalSec) => void;
  countdownSec: number | null;
  onManualRefresh: () => void;
  recordSync: { checkedAt: string; unavailable: string[] } | null;
  radarFrameTime: number | null;
}

export default function MenuBar({
  webMode,
  analysisTitle,
  isDirty,
  canUndo,
  canRedo,
  viewLayout,
  leftOpen,
  rightOpen,
  stations,
  onCommand,
  onStationPick,
  dataMode,
  onDataModeChange,
  syncStatus,
  lastUpdatedAt,
  sourceLabel,
  autoRefreshSec,
  onAutoRefreshChange,
  countdownSec,
  onManualRefresh,
  recordSync,
  radarFrameTime,
}: MenuBarProps) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const syncRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (syncRef.current && !syncRef.current.contains(e.target as Node)) {
        setSyncOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        const inp = searchRef.current?.querySelector('input');
        inp?.focus();
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const filteredStations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return stations.filter((s) => s.isFavorite).slice(0, 8);
    return stations
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.id.includes(q) ||
          s.province.toLowerCase().includes(q) ||
          s.region.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [query, stations]);

  const menus: Record<string, MenuEntry[]> = {
    '文件': [
      { id: 'new-analysis', label: '新建空白分析工程' },
      { id: 'open-analyses', label: '打开已存工程 / 模板...' },
      { type: 'divider' },
      { id: 'open-micaps-io', label: '导入 / 导出 MICAPS Diamond 文件...' },
      { id: 'export-d1', label: '导出 Diamond 1 (地面填图 .000)' },
      { id: 'export-d4', label: '导出 Diamond 4 (规则格点 .000)' },
      { id: 'export-d14', label: '导出 Diamond 14 (天气图形 .000)' },
      { type: 'divider' },
      { id: 'save-analysis', label: '保存当前工程', shortcut: 'Ctrl+S' },
      { id: 'save-as-analysis', label: '另存为新工程...' },
      { type: 'divider' },
      { id: 'refresh-live', label: '立即刷新实时气象数据', shortcut: 'R' },
      { id: 'toggle-data-mode', label: dataMode === 'live' ? '切换至演练模拟模式' : '切换至实时数据模式' },
      { type: 'divider' },
      { id: 'export-grid-csv', label: '导出原始实时格点 CSV（不含订正）' },
      { id: 'export-station-csv', label: '导出当前站点数据 CSV' },
      { id: 'export-png', label: '导出高清天气图 PNG', shortcut: 'Ctrl+E' },
    ],
    '台风业务': [
      { id: 'open-operations', label: '气象预报业务门户（六个业务平台）' },
      { id: 'open-wind', label: '模式10米风与阵风' },
      { id: 'open-idv', label: 'IDV 7.1 产品与说明书' },
      { id: 'open-fpai', label: '打开 FPAI-CFBT V8.2 台风业务工作台' },
      { id: 'preset-typhoon-watch', label: '台风多机构路径演练' },
    ],
    '视图': [
      { id: 'layout-single', label: '单窗全幅显示', checked: viewLayout === 'single' },
      { id: 'layout-dual', label: '双屏联动对比 (2窗)', shortcut: 'S', checked: viewLayout === 'dual' },
      { id: 'layout-quad', label: '四窗联动对比 (2×2)', checked: viewLayout === 'quad' },
      { type: 'divider' },
      ...REGION_PRESETS.map(r => ({ id: `region-${r.id}`, label: `区域：${r.label}`, shortcut: r.id === 'east-asia' ? 'H' : undefined })),
      { type: 'divider' },
      { id: 'toggle-left', label: '左侧图层与工程栏', checked: leftOpen },
      { id: 'toggle-right', label: '右侧实况与诊断栏', checked: rightOpen },
      { id: 'toggle-play', label: '播放 / 暂停演变动画', shortcut: 'Space' },
    ],
    '显示': [
      { id: 'open-cloud-radar', label: '云量与雷达监测…' },
      { id: 'open-regional-monitor', label: '雷神 · 世界区域监测…' },
      { id: 'preset-surface-synoptic', label: '地面综合天气图' },
      { id: 'preset-500hpa-circulation', label: '500hPa 环流与副高 588 线' },
      { id: 'preset-500z-850w', label: '500高度 + 850风场叠图 (经典)' },
      { id: 'preset-moisture-convergence', label: '850hPa 假相当位温与水汽' },
      { id: 'preset-cold-wave-adv', label: '寒潮降温与温度平流' },
      { id: 'preset-200hpa-jet', label: '200hPa 高空西风急流' },
      { id: 'preset-severe-nowcast', label: '强对流雷达短临监测' },
      { id: 'preset-model-compare', label: 'EC / CMA-GFS 双模式校验' },
      { id: 'preset-ensemble-spread', label: '多模式集合离散度 (σ)' },
      { id: 'preset-typhoon-watch', label: '台风多机构路径对比 (演练)' },
      { type: 'divider' },
      { id: 'open-style-modal', label: '自定义色标、等值线间隔与叠风层...' },
      { id: 'clear-overlays', label: '仅保留地理底图与经纬网' },
    ],
    '诊断': [
      { id: 'open-skewt', label: 'T-lnP 探空图 + Hodograph 切变', shortcut: 'T' },
      { id: 'open-time-height', label: '单站时间—高度剖面图 (48h)' },
      { id: 'tool-cross-section', label: '交互式空间垂直剖面 (A→B)', shortcut: 'X' },
      { id: 'open-multi-model', label: '多模式时序对比与66站检验', shortcut: 'M' },
      { type: 'divider' },
      { id: 'diag-vorticity', label: '相对涡度 ζ (10⁻⁵s⁻¹)' },
      { id: 'diag-divergence', label: '水平散度 D (10⁻⁵s⁻¹)' },
      { id: 'diag-temp_adv', label: '温度平流 -V·∇T' },
      { id: 'diag-theta_se', label: '假相当位温 θse (K)' },
      { id: 'diag-moisture_flux', label: '水汽通量 |Vq/g|' },
      { id: 'diag-moisture_div', label: '水汽通量散度' },
      { type: 'divider' },
      { id: 'open-console', label: 'MeteoInfo 客观分析与脚本台...' },
    ],
    '订正': [
      { id: 'tool-grid-edit', label: '开启智能网格预报订正画笔', shortcut: 'G' },
      { type: 'divider' },
      { id: 'tool-draw-cold-front', label: '标绘冷锋' },
      { id: 'tool-draw-warm-front', label: '标绘暖锋' },
      { id: 'tool-draw-occluded-front', label: '标绘锢囚锋' },
      { id: 'tool-draw-shear-line', label: '标绘切变线' },
      { id: 'tool-draw-trough', label: '标绘高空槽线' },
      { id: 'tool-draw-ridge', label: '标绘高压脊线' },
      { id: 'tool-draw-jet', label: '标绘急流轴' },
      { id: 'tool-draw-zone', label: '绘制影响落区多边形' },
      { id: 'tool-draw-typhoon-track', label: '绘制主观台风路径' },
      { type: 'divider' },
      { id: 'undo', label: '撤销标注', shortcut: 'Ctrl+Z', disabled: !canUndo },
      { id: 'redo', label: '重做标注', shortcut: 'Ctrl+Y', disabled: !canRedo },
      { id: 'clear-annotations', label: '清空全部人工标注' },
    ],
    '产品': [
      { id: 'open-warning-modal', label: '制作影响落区 / 预警参考草稿...' },
      { id: 'open-bulletin-modal', label: '会商纪要与模板辅助文字产品...' },
      { type: 'divider' },
      { id: 'focus-warnings-tab', label: '管理落区参考草稿列表' },
      { id: 'focus-typhoon', label: '定位台风多机构对比 (演练)' },
      { id: 'tool-measure-distance', label: '球面大圆距离测量' },
      { id: 'tool-measure-area', label: '多边形面积测量' },
    ],
    '帮助与反馈': [
      ...(webMode ? [{ id: 'open-account', label: '账号 / 退出登录' }] : []),
      { id: 'open-help', label: '用户手册 / User Manual' },
    ],
  };

  return (
    <header className="h-[32px] flex items-center bg-[#090f1d] border-b border-[var(--micaps-border)] px-2 gap-1 relative z-[800] flex-shrink-0">
      {/* Brand emblem */}
      <button
        type="button"
        onClick={() => onCommand('reset-home')}
        className="flex items-center gap-1.5 pr-2.5 mr-0.5 border-r border-[var(--micaps-border)] cursor-pointer hover:opacity-95"
      >
        <MicapsLogo className="w-[18px] h-[18px]" />
        <span className="font-bold text-[12px] tracking-wide text-slate-100">Micaps system4.0</span>
        <span className="px-1 py-[0.5px] rounded bg-sky-500/15 border border-sky-400/35 text-[9.5px] font-mono font-semibold text-sky-300 leading-tight">
          WEB 5.0
        </span>
      </button>

      {/* Dropdown menus */}
      <nav className="flex items-center gap-0.5" aria-label="主菜单">
        {Object.entries(menus).map(([name, items]) => (
          <div
            key={name}
            className="relative"
            onMouseEnter={() => {
              if (openMenu) setOpenMenu(name);
            }}
          >
            <button
              type="button"
              className={`menu-trigger ${openMenu === name ? 'open' : ''}`}
              onClick={() => setOpenMenu(openMenu === name ? null : name)}
            >
              {name}
            </button>
            {openMenu === name && (
              <>
                <div className="fixed inset-0 z-[790]" onClick={() => setOpenMenu(null)} />
                <div className="absolute top-full left-0 mt-0.5 bg-[#0e1628] border border-[var(--micaps-border-strong)] rounded-md shadow-2xl min-w-[235px] max-h-[70vh] overflow-y-auto py-1 z-[810]">
                  {items.map((item, idx) =>
                    item.type === 'divider' ? (
                      <div key={idx} className="my-1 border-t border-[var(--micaps-border)]" />
                    ) : (
                      <button
                        key={item.id ?? idx}
                        type="button"
                        disabled={item.disabled}
                        className="menu-dropdown-item"
                        onClick={() => {
                          if (item.id) onCommand(item.id);
                          setOpenMenu(null);
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-3 text-center text-sky-400 font-bold">
                            {item.checked ? '✓' : ''}
                          </span>
                          <span>{item.label}</span>
                        </span>
                        {item.shortcut && (
                          <span className="text-[10px] font-mono text-slate-400">{item.shortcut}</span>
                        )}
                      </button>
                    )
                  )}
                </div>
              </>
            )}
          </div>
        ))}
      </nav>

      {/* Active workspace document badge */}
      <div className="hidden lg:flex items-center gap-1.5 ml-2 pl-2.5 border-l border-[var(--micaps-border)] max-w-[290px]">
        <button
          type="button"
          onClick={() => onCommand('open-analyses')}
          className="flex items-center gap-1.5 text-[11px] text-slate-300 hover:text-sky-200 truncate cursor-pointer"
          title="点击管理已保存的天气图分析方案"
        >
          <span className="truncate font-medium">{analysisTitle}</span>
          {isDirty && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0"
              title="存在未保存更改 (Ctrl+S)"
            />
          )}
        </button>
      </div>

      <div className="flex-1" />

      {/* Station quick jump search */}
      <div ref={searchRef} className="relative w-44 sm:w-52">
        <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setSearchOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setSearchOpen(true);
          }}
          placeholder="检索站名/区站号 (Ctrl+K)"
          className="w-full h-[22px] pl-6 pr-5 rounded bg-[#060b14] border border-[var(--micaps-border)] text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-sky-400 outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
        {searchOpen && (
          <div className="absolute right-0 top-full mt-1 w-64 bg-[#0e1628] border border-[var(--micaps-border-strong)] rounded-md shadow-2xl py-1 z-[820] max-h-72 overflow-y-auto">
            <div className="px-2.5 py-1 text-[10px] text-slate-400 font-semibold border-b border-[var(--micaps-border)] flex items-center justify-between">
              <span>{query.trim() ? `匹配站点 (${filteredStations.length})` : '重点关注站点'}</span>
              <span className="font-mono text-[9.5px] text-slate-500">WMO</span>
            </div>
            {filteredStations.length === 0 ? (
              <div className="px-3 py-4 text-center text-[11px] text-slate-500">未匹配到相关站点</div>
            ) : (
              filteredStations.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    onStationPick(st);
                    setSearchOpen(false);
                    setQuery('');
                  }}
                  className="w-full px-2.5 py-1.5 flex items-center justify-between text-left hover:bg-sky-600/25 cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {st.isFavorite && <Star className="w-3 h-3 text-amber-400 fill-amber-400 flex-shrink-0" />}
                    <span className="text-[11.5px] font-medium text-slate-100 truncate">{st.name}</span>
                    <span className="text-[10px] text-slate-400 truncate">{st.province}</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="font-mono text-[10px] text-rose-300 tabular-nums">{st.temperature.toFixed(1)}℃</span>
                    <span className="font-mono text-[10px] text-slate-400">{st.id}</span>
                    <ChevronRight className="w-3 h-3 text-slate-500" />
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Live / Demo switch & auto-refresh sync control */}
      <div className="flex items-center gap-1.5 pl-2 ml-1 border-l border-[var(--micaps-border)] flex-shrink-0">
        <div className="flex items-center bg-[#060a13] p-[1.5px] rounded border border-[var(--micaps-border)] text-[10px]">
          <button
            type="button"
            onClick={() => onDataModeChange('live')}
            className={`px-1.5 h-[18px] rounded-[2px] font-medium cursor-pointer transition-colors ${
              dataMode === 'live'
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
            title="接入 Open-Meteo 实时站点/ECMWF/CMA-GFS 网格与 RainViewer 实时雷达"
          >
            实时
          </button>
          <button
            type="button"
            onClick={() => onDataModeChange('demo')}
            className={`px-1.5 h-[18px] rounded-[2px] font-medium cursor-pointer transition-colors ${
              dataMode === 'demo'
                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
            title="内置江淮气旋 + 2502 号台风“珊瑚”教学演练场景"
          >
            演练
          </button>
        </div>

        <div ref={syncRef} className="relative flex items-center">
          <button
            type="button"
            onClick={() => setSyncOpen((v) => !v)}
            className={`hidden md:inline-flex items-center gap-1.5 h-[22px] px-2 rounded border text-[10.5px] font-mono cursor-pointer transition-colors ${
              dataMode === 'demo'
                ? 'bg-[#060b14] border-[var(--micaps-border)] text-amber-300'
                : syncStatus === 'fallback'
                  ? 'bg-rose-950/30 border-rose-500/50 text-rose-200'
                  : syncStatus === 'stale'
                    ? 'bg-amber-950/30 border-amber-500/50 text-amber-200'
                    : 'bg-emerald-950/25 border-emerald-500/40 text-emerald-200 hover:border-emerald-400'
            }`}
            title="点击查看实时数据源状态与自动刷新间隔设置"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                dataMode === 'demo'
                  ? 'bg-amber-400'
                  : syncStatus === 'syncing'
                    ? 'bg-sky-400 animate-ping'
                    : syncStatus === 'fallback'
                      ? 'bg-rose-400'
                      : syncStatus === 'stale'
                        ? 'bg-amber-400'
                        : 'bg-emerald-400 animate-pulse'
              }`}
            />
            <span className="tabular-nums">
              {dataMode === 'demo'
                ? '演练场'
                : syncStatus === 'syncing'
                  ? '同步中...'
                  : syncStatus === 'fallback'
                    ? '实时来源不可用'
                    : syncStatus === 'stale'
                      ? '部分数据未更新'
                      : lastUpdatedAt
                      ? formatClockBt(lastUpdatedAt).slice(0, 5) + ' 更新'
                      : '实时连接'}
            </span>
            <ChevronDown className="w-2.5 h-2.5 opacity-70" />
          </button>

          {syncOpen && (
            <div className="absolute right-0 top-full mt-1 w-72 bg-[#0e1628] border border-[var(--micaps-border-strong)] rounded-md shadow-2xl p-3 z-[830] space-y-2.5 text-[11px]">
              <div className="flex items-center justify-between border-b border-[var(--micaps-border)] pb-1.5">
                <span className="flex items-center gap-1.5 font-semibold text-slate-100">
                  <Radio className="w-3.5 h-3.5 text-emerald-400" />
                  实时气象数据同步
                </span>
                <span className="font-mono text-[10px] text-emerald-300">
                  {dataMode === 'demo'
                    ? 'DEMO'
                    : syncStatus === 'syncing'
                      ? 'SYNCING'
                      : syncStatus === 'stale'
                        ? 'DEGRADED'
                        : syncStatus === 'fallback'
                          ? 'UNAVAILABLE'
                          : 'LIVE'}
                </span>
              </div>

              <div className="space-y-1 text-[10.5px] bg-[#070c17] p-2 rounded border border-slate-800">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">当前数据源</span>
                  <span className="text-sky-300 font-mono truncate">{dataMode === 'live' ? sourceLabel : '内置斜压演练场'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">最近更新 (BT)</span>
                  <span className="text-slate-100 font-mono tabular-nums">
                    {lastUpdatedAt ? formatClockBt(lastUpdatedAt) : '--:--:--'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">雷达拼图帧 (BT)</span>
                  <span className="text-emerald-300 font-mono tabular-nums">
                    {radarFrameTime ? formatClockBt(radarFrameTime).slice(0, 5) : '未加载'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className={recordSync?.unavailable.length ? 'text-amber-300' : 'text-slate-400'}>业务列表检查 (BT)</span>
                  <span className="font-mono tabular-nums">{recordSync ? formatClockBt(recordSync.checkedAt) : '等待首次轮询'}</span>
                </div>
                {Boolean(recordSync?.unavailable.length) && (
                  <p role="status" className="text-amber-300">未能更新：{recordSync?.unavailable.join('、')}。保留已有记录。</p>
                )}
                {dataMode === 'live' && autoRefreshSec > 0 && countdownSec !== null && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">下次自动轮询</span>
                    <span className="text-amber-300 font-mono tabular-nums">
                      {String(Math.floor(countdownSec / 60)).padStart(2, '0')}:
                      {String(countdownSec % 60).padStart(2, '0')}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <div className="text-[10px] text-slate-400 mb-1">自动轮询刷新频率</div>
                <div className="grid grid-cols-3 gap-1">
                  {REFRESH_INTERVAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.sec}
                      type="button"
                      onClick={() => onAutoRefreshChange(opt.sec)}
                      className={`px-2 py-1 rounded text-[10.5px] border cursor-pointer ${
                        autoRefreshSec === opt.sec
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
                          : 'bg-[#070c17] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.short}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => {
                  onManualRefresh();
                  setSyncOpen(false);
                }}
                className="w-full tool-pill-btn primary justify-center !h-[26px] font-medium"
              >
                <RefreshCw className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                {syncStatus === 'syncing' ? '正在强制拉取最新报文...' : '立即强制刷新 (跳过缓存)'}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onManualRefresh}
          disabled={syncStatus === 'syncing'}
          className="tool-icon-btn !w-[22px] !h-[22px] text-emerald-300 hover:text-emerald-200"
          title="立即拉取最新实时数据 (R)"
        >
          <RefreshCw className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin text-sky-400' : ''}`} />
        </button>
      </div>
    </header>
  );
}
