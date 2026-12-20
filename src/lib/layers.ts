import { WORKSTATION_FIELDS, WORKSTATION_FIELD_GROUPS } from './workstationFields';
import type {
  AnnotationKind,
  BasemapType,
  LayerMeta,
  LayerStateMap,
  NwpModel,
  PaletteId,
  PressureLevel,
  RenderStyleConfig,
  ShadedField,
  WarningSeverity,
  WarningType,
  WarningWorkflowStatus,
  ZoneCategory,
} from './types';

export const LAYER_GROUPS: { id: LayerMeta['group']; label: string }[] = [
  { id: 'base', label: '底图与地理基准' },
  { id: 'obs', label: '常规观测填图' },
  { id: 'analysis', label: '天气系统与分析场' },
  { id: 'remote', label: '卫星雷达遥感' },
  { id: 'nwp', label: '数值预报叠加校验' },
  { id: 'warning', label: '预警与灾害监测' },
  ...WORKSTATION_FIELD_GROUPS.map(g => ({ id: `weather-${g.id}` as LayerMeta['group'], label: `完整图层 · ${g.labelCn}` })),
];

export const LAYER_CATALOG: LayerMeta[] = [
  ...WORKSTATION_FIELDS.map(field => ({
    id: `weather-${field.id}`, name: field.labelCn, color: '#38bdf8',
    group: `weather-${field.group}` as LayerMeta['group'], kind: (field.tileLayer ? 'tile' : 'raster') as LayerMeta['kind'],
    defaultVisible: false, defaultOpacity: 0.6,
  })),
  // Base
  {
    id: 'base-map',
    name: '在线瓦片底图',
    color: '#334155',
    group: 'base',
    kind: 'tile',
    defaultVisible: true,
    defaultOpacity: 0.9,
  },
  {
    id: 'coastline',
    name: '东亚岸线与参考边界',
    color: '#64748b',
    group: 'base',
    kind: 'line',
    defaultVisible: true,
    defaultOpacity: 0.75,
  },
  {
    id: 'grid-lines',
    name: '经纬网格与刻度',
    color: '#38bdf8',
    group: 'base',
    kind: 'line',
    defaultVisible: true,
    defaultOpacity: 0.4,
    swatchStyle: 'dashed',
  },
  // Observations
  {
    id: 'station-model',
    name: '标准气象填图 (SYNOP/TEMP)',
    color: '#f8fafc',
    group: 'obs',
    kind: 'point',
    defaultVisible: true,
    defaultOpacity: 1,
  },
  {
    id: 'station-label',
    name: '站名标注',
    color: '#fbbf24',
    group: 'obs',
    kind: 'point',
    defaultVisible: true,
    defaultOpacity: 0.85,
  },
  {
    id: 'station-id',
    name: 'WMO 区站号',
    color: '#94a3b8',
    group: 'obs',
    kind: 'point',
    defaultVisible: false,
    defaultOpacity: 0.75,
  },
  {
    id: 'station-precip',
    name: '3h 降水实况数字',
    color: '#34d399',
    group: 'obs',
    kind: 'point',
    defaultVisible: false,
    defaultOpacity: 0.95,
  },
  // Analysis
  {
    id: 'shaded-field',
    name: '要素填色图 (色斑图)',
    color: '#0ea5e9',
    group: 'analysis',
    kind: 'raster',
    defaultVisible: true,
    defaultOpacity: 0.42,
  },
  {
    id: 'contour-primary',
    name: '等压线 / 等位势高度线',
    color: '#e2e8f0',
    group: 'analysis',
    kind: 'line',
    defaultVisible: true,
    defaultOpacity: 0.95,
  },
  {
    id: 'pressure-centers',
    name: '高低压中心 (H / L)',
    color: '#38bdf8',
    group: 'analysis',
    kind: 'point',
    defaultVisible: true,
    defaultOpacity: 1,
  },
  {
    id: 'isotherm',
    name: '等温线 (红暖蓝冷 / 0℃紫)',
    color: '#f87171',
    group: 'analysis',
    kind: 'line',
    defaultVisible: true,
    defaultOpacity: 0.78,
    swatchStyle: 'dashed',
  },
  {
    id: 'streamlines',
    name: '风场流线 (RK2 流场)',
    color: '#2dd4bf',
    group: 'analysis',
    kind: 'vector',
    defaultVisible: false,
    defaultOpacity: 0.65,
  },
  {
    id: 'grid-wind-barbs',
    name: '格点风羽矢 (当前层)',
    color: '#a5f3fc',
    group: 'analysis',
    kind: 'vector',
    defaultVisible: false,
    defaultOpacity: 0.88,
  },
  {
    id: 'overlay-wind-level',
    name: '跨层叠加风场 (高低空配置)',
    color: '#4ade80',
    group: 'analysis',
    kind: 'vector',
    defaultVisible: false,
    defaultOpacity: 0.9,
  },
  {
    id: 'grid-values',
    name: '格点数值标注',
    color: '#e2e8f0',
    group: 'analysis',
    kind: 'point',
    defaultVisible: false,
    defaultOpacity: 0.85,
  },
  {
    id: 'custom-layer',
    name: '本地导入 / 客观分析层',
    color: '#f472b6',
    group: 'analysis',
    kind: 'raster',
    defaultVisible: true,
    defaultOpacity: 0.72,
  },
  {
    id: 'auto-fronts',
    name: '客观分析锋面与槽线',
    color: '#3b82f6',
    group: 'analysis',
    kind: 'vector',
    defaultVisible: true,
    defaultOpacity: 0.95,
    swatchStyle: 'front',
  },
  {
    id: 'user-annotations',
    name: '人工交互分析标注',
    color: '#f59e0b',
    group: 'analysis',
    kind: 'vector',
    defaultVisible: true,
    defaultOpacity: 1,
  },
  // Remote sensing
  {
    id: 'satellite-ir',
    name: '演练红外占位层（实况请选卫星图层）',
    color: '#cbd5e1',
    group: 'remote',
    kind: 'raster',
    defaultVisible: false,
    defaultOpacity: 0.58,
    swatchStyle: 'gradient-ir',
  },
  {
    id: 'radar-cref',
    name: '演练雷达占位层（实况请用基础雷达）',
    color: '#22c55e',
    group: 'remote',
    kind: 'raster',
    defaultVisible: true,
    defaultOpacity: 0.68,
    swatchStyle: 'gradient-radar',
  },
  {
    id: 'lightning',
    name: '地闪定位 (+/- CG)',
    color: '#facc15',
    group: 'remote',
    kind: 'point',
    defaultVisible: false,
    defaultOpacity: 0.95,
  },
  // NWP overlay comparison
  {
    id: 'nwp-ecmwf-compare',
    name: 'ECMWF 细网格等值线',
    color: '#38bdf8',
    group: 'nwp',
    kind: 'line',
    defaultVisible: false,
    defaultOpacity: 0.85,
    swatchStyle: 'dashed',
  },
  {
    id: 'nwp-grapes-compare',
    name: 'CMA-GFS / GRAPES 等值线',
    color: '#34d399',
    group: 'nwp',
    kind: 'line',
    defaultVisible: false,
    defaultOpacity: 0.85,
    swatchStyle: 'dashed',
  },
  // Warnings & Tropical Cyclone
  {
    id: 'warnings',
    name: '气象灾害预警落区',
    color: '#f97316',
    group: 'warning',
    kind: 'polygon',
    defaultVisible: true,
    defaultOpacity: 0.8,
  },
  {
    id: 'typhoon',
    name: '台风路径与 72h 概率圈',
    color: '#ec4899',
    group: 'warning',
    kind: 'vector',
    defaultVisible: true,
    defaultOpacity: 0.95,
    swatchStyle: 'typhoon',
  },
];

export function createDefaultLayerState(): LayerStateMap {
  const map: LayerStateMap = {};
  for (const layer of LAYER_CATALOG) {
    map[layer.id] = { visible: layer.defaultVisible, opacity: layer.defaultOpacity };
  }
  return map;
}

export function mergeLayerState(partial?: LayerStateMap | null): LayerStateMap {
  const base = createDefaultLayerState();
  if (!partial) return base;
  for (const key of Object.keys(base)) {
    if (partial[key] && typeof partial[key].visible === 'boolean') {
      base[key] = {
        visible: partial[key].visible,
        opacity:
          typeof partial[key].opacity === 'number'
            ? Math.min(1, Math.max(0.05, partial[key].opacity))
            : base[key].opacity,
      };
    }
  }
  return base;
}

import { PRESSURE_IDS } from './pressureLevels';

export const PRESSURE_LEVELS: { id: PressureLevel; label: string; short: string; unit: string; fieldLabel: string }[] = [
  { id: 'surface', label: '地面海平面', short: '地面', unit: 'hPa', fieldLabel: '海平面气压' },
  ...PRESSURE_IDS.filter(id => id !== 'surface').map(id => ({ id, label: `${id} hPa`, short: id, unit: 'dagpm', fieldLabel: `${id} hPa 位势高度` })),
];

export const FORECAST_HOURS = [0, 3, 6, 9, 12, 15, 18, 21, 24, 30, 36, 48];

export const NWP_MODELS: { id: NwpModel; label: string; desc: string; upstream: string }[] = [
  { id: 'OBS', label: '实时综合', desc: '实时 NOAA GFS 全球同化分析与短时预报 (0.25°)', upstream: 'gfs_global' },
  { id: 'ECMWF', label: 'ECMWF', desc: '欧洲中心 ECMWF IFS 0.25° 全球数值预报', upstream: 'ecmwf_ifs025' },
  { id: 'GRAPES', label: 'CMA-GFS', desc: '中国气象局 GRAPES 全球数值同化预报系统', upstream: 'cma_grapes_global' },
];

export const REFRESH_INTERVAL_OPTIONS: { sec: 0 | 60 | 300 | 600 | 1800; label: string; short: string }[] = [
  { sec: 60, label: '每 1 分钟自动刷新', short: '1分' },
  { sec: 300, label: '每 5 分钟自动刷新', short: '5分' },
  { sec: 600, label: '每 10 分钟自动刷新', short: '10分' },
  { sec: 1800, label: '每 30 分钟自动刷新', short: '30分' },
];

export const SHADED_FIELDS: { id: ShadedField; label: string; unit: string; group: 'base' | 'diag' | 'ens' | 'custom' }[] = [
  { id: 'none', label: '无色斑', unit: '', group: 'base' },
  { id: 'temp', label: '气温场 T', unit: '°C', group: 'base' },
  { id: 'pressure_height', label: '气压 / 位势高度', unit: 'hPa/dagpm', group: 'base' },
  { id: 'wind', label: '全风速 / 急流', unit: 'm/s', group: 'base' },
  { id: 'rh', label: '相对湿度 RH', unit: '%', group: 'base' },
  { id: 'precip', label: '降水量 (支持累计)', unit: 'mm', group: 'base' },
  { id: 'vorticity', label: '相对涡度 ζ', unit: '10⁻⁵s⁻¹', group: 'diag' },
  { id: 'divergence', label: '水平散度 D', unit: '10⁻⁵s⁻¹', group: 'diag' },
  { id: 'temp_adv', label: '温度平流 -V·∇T', unit: '10⁻⁵K/s', group: 'diag' },
  { id: 'theta_se', label: '假相当位温 θse', unit: 'K', group: 'diag' },
  { id: 'specific_humidity', label: '比湿 q', unit: 'g/kg', group: 'diag' },
  { id: 'moisture_flux', label: '水汽通量 |Vq/g|', unit: 'g/cm·hPa·s', group: 'diag' },
  { id: 'moisture_div', label: '水汽通量散度', unit: '10⁻⁷', group: 'diag' },
  { id: 'ens_mean', label: '多模式集合平均', unit: 'hPa/dagpm', group: 'ens' },
  { id: 'ens_spread', label: '多模式成员离散度', unit: 'σ', group: 'ens' },
  { id: 'ens_prob_cold', label: '低温超阈值概率', unit: '%', group: 'ens' },
  { id: 'ens_prob_rain', label: '降水发生概率', unit: '%', group: 'ens' },
  { id: 'ens_prob_gale', label: '大风超阈值概率', unit: '%', group: 'ens' },
];

export const DEFAULT_STYLE_CONFIG: RenderStyleConfig = {
  palette: 'standard',
  contourInterval: null,
  contourLineWidth: 1,
  isothermInterval: 4,
  overlayWindLevel: '850',
  precipAccumHours: 3,
  showMultiAgencyTyphoon: true,
};

export const DEFAULT_LAYER_ORDER: string[] = [
  ...WORKSTATION_FIELDS.map(field => `weather-${field.id}`),
  'shaded-field',
  'satellite-ir',
  'radar-cref',
  'custom-layer',
  'coastline',
  'grid-lines',
  'warnings',
  'streamlines',
  'grid-wind-barbs',
  'overlay-wind-level',
  'isotherm',
  'contour-primary',
  'nwp-ecmwf-compare',
  'nwp-grapes-compare',
  'grid-values',
  'auto-fronts',
  'pressure-centers',
  'lightning',
  'typhoon',
  'user-annotations',
  'station-model',
];

export const PALETTE_OPTIONS: { id: PaletteId; label: string; preview: string }[] = [
  { id: 'standard', label: '默认气象色标', preview: 'linear-gradient(90deg,#1d4ed8,#0ea5e9,#2dd4bf,#84cc16,#facc15,#f97316,#dc2626)' },
  { id: 'cma', label: 'CMA 经典业务', preview: 'linear-gradient(90deg,#312e81,#2563eb,#06b6d4,#22c55e,#eab308,#ea580c,#b91c1c,#7e22ce)' },
  { id: 'viridis', label: 'Viridis 科学均匀', preview: 'linear-gradient(90deg,#440154,#3b528b,#21918c,#5ec962,#fde725)' },
  { id: 'rdbu', label: '红蓝发散 (距平/平流)', preview: 'linear-gradient(90deg,#1e3a8a,#3b82f6,#bfdbfe,#f8fafc,#fecaca,#ef4444,#7f1d1d)' },
  { id: 'turbo', label: 'Turbo 高对比', preview: 'linear-gradient(90deg,#30123b,#4662d7,#1ae4b6,#a2fc3c,#faba39,#e4460a,#7a0403)' },
];

export const REGION_PRESETS: { id: string; label: string; center: [number, number]; zoom: number }[] = [
  { id: 'world', label: '全球', center: [10, 0], zoom: 2 },
  { id: 'europe', label: '欧洲', center: [49, 13], zoom: 4 },
  { id: 'africa', label: '非洲', center: [4, 22], zoom: 3 },
  { id: 'north-america', label: '北美洲', center: [43, -101], zoom: 3 },
  { id: 'south-america', label: '南美洲', center: [-16, -59], zoom: 3 },
  { id: 'south-asia', label: '南亚', center: [23, 79], zoom: 4 },
  { id: 'west-asia', label: '西亚', center: [29, 47], zoom: 4 },
  { id: 'oceania', label: '大洋洲', center: [-24, 149], zoom: 3 },
  { id: 'antarctica', label: '南极周边（投影限制）', center: [-75, 0], zoom: 2 },
  { id: 'atlantic', label: '大西洋', center: [21, -41], zoom: 3 },
  { id: 'indian', label: '印度洋', center: [-12, 78], zoom: 3 },
  { id: 'pacific', label: '中太平洋 / 日期变更线', center: [12, 180], zoom: 3 },
  { id: 'east-asia', label: '中国及东亚', center: [34.2, 110.5], zoom: 4 },
  { id: 'north', label: '华北地区', center: [39.6, 115.5], zoom: 6 },
  { id: 'northeast', label: '东北地区', center: [45.6, 125.5], zoom: 5 },
  { id: 'east', label: '华东 / 江淮', center: [31.3, 118.6], zoom: 6 },
  { id: 'central', label: '华中地区', center: [31.0, 113.2], zoom: 6 },
  { id: 'south', label: '华南 / 南海北', center: [22.8, 112.5], zoom: 6 },
  { id: 'southwest', label: '西南地区', center: [28.4, 104.2], zoom: 6 },
  { id: 'northwest', label: '西北 / 新疆', center: [40.2, 95.5], zoom: 5 },
  { id: 'tibet', label: '青藏高原', center: [32.2, 92.5], zoom: 5 },
  { id: 'wnp', label: '西北太平洋', center: [24.0, 126.5], zoom: 5 },
];

export const ZONE_CATEGORIES: Record<
  ZoneCategory,
  { label: string; defaultText: string; stroke: string; fill: string }
> = {
  rain: { label: '中到大雨', defaultText: '中到大雨 (15-45mm)', stroke: '#38bdf8', fill: 'rgba(56,189,248,0.22)' },
  'heavy-rain': { label: '暴雨/大暴雨', defaultText: '暴雨落区 (50-120mm)', stroke: '#a855f7', fill: 'rgba(168,85,247,0.25)' },
  convection: { label: '强对流', defaultText: '雷暴大风/冰雹落区', stroke: '#facc15', fill: 'rgba(250,204,21,0.22)' },
  gale: { label: '大风区', defaultText: '7-9级大风影响区', stroke: '#2dd4bf', fill: 'rgba(45,212,191,0.22)' },
  fog: { label: '大雾/霾', defaultText: '低能见度大雾区', stroke: '#94a3b8', fill: 'rgba(148,163,184,0.26)' },
  cold: { label: '寒潮降温', defaultText: '降温 8-12℃ 区域', stroke: '#60a5fa', fill: 'rgba(96,165,250,0.24)' },
  heat: { label: '高温区', defaultText: '高温 ≥37℃ 区域', stroke: '#f87171', fill: 'rgba(248,113,113,0.24)' },
};

export const WARNING_STATUS_META: Record<
  WarningWorkflowStatus,
  { label: string; cls: string }
> = {
  draft: { label: '分析草稿', cls: 'bg-slate-700/80 text-slate-200 border-slate-500' },
  review: { label: '待审核', cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/50' },
  active: { label: '参考生效', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' },
  cancelled: { label: '已归档/解除', cls: 'bg-slate-800/70 text-slate-500 border-slate-700' },
};

export const BASEMAP_OPTIONS: { id: BasemapType; label: string; isLight: boolean; url?: string }[] = [
  {
    id: 'dark',
    label: '暗夜底图',
    isLight: false,
    url: 'https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png',
  },
  {
    id: 'slate',
    label: '暗夜含注记',
    isLight: false,
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  },
  {
    id: 'satellite',
    label: '卫星影像',
    isLight: false,
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  },
  {
    id: 'light',
    label: '经典浅色',
    isLight: true,
    url: 'https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png',
  },
  {
    id: 'none-dark',
    label: '纯黑工作底',
    isLight: false,
  },
  {
    id: 'none-light',
    label: '经典白图纸',
    isLight: true,
  },
];

export interface ProductPreset {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  level: PressureLevel;
  model: NwpModel;
  shadedField: ShadedField;
  basemap?: BasemapType;
  center: [number, number];
  zoom: number;
  layers: Partial<Record<string, { visible: boolean; opacity?: number }>>;
}

export const PRODUCT_PRESETS: ProductPreset[] = [
  {
    id: 'surface-synoptic',
    name: '地面综合天气图',
    subtitle: 'SYNOP填图 + 等压线 + 锋面 + 雷达回波',
    badge: 'SFC',
    level: 'surface',
    model: 'OBS',
    shadedField: 'temp',
    center: [34.5, 110.5],
    zoom: 4,
    layers: {
      'station-model': { visible: true },
      'station-label': { visible: true },
      'shaded-field': { visible: true, opacity: 0.36 },
      'contour-primary': { visible: true },
      'pressure-centers': { visible: true },
      isotherm: { visible: true },
      streamlines: { visible: false },
      'auto-fronts': { visible: true },
      'satellite-ir': { visible: false },
      'radar-cref': { visible: true, opacity: 0.65 },
      lightning: { visible: false },
      'nwp-ecmwf-compare': { visible: false },
      'nwp-grapes-compare': { visible: false },
      warnings: { visible: true },
      typhoon: { visible: true },
    },
  },
  {
    id: '500hpa-circulation',
    name: '500hPa 环流与副高 588 线',
    subtitle: '等高线 + 等温线 + 槽脊系统 + 高空填图',
    badge: '500',
    level: '500',
    model: 'ECMWF',
    shadedField: 'pressure_height',
    center: [35.5, 108.0],
    zoom: 4,
    layers: {
      'station-model': { visible: true },
      'station-label': { visible: true },
      'shaded-field': { visible: true, opacity: 0.45 },
      'contour-primary': { visible: true },
      'pressure-centers': { visible: true },
      isotherm: { visible: true },
      streamlines: { visible: true, opacity: 0.55 },
      'auto-fronts': { visible: true },
      'satellite-ir': { visible: false },
      'radar-cref': { visible: false },
      lightning: { visible: false },
      'nwp-ecmwf-compare': { visible: false },
      'nwp-grapes-compare': { visible: false },
      warnings: { visible: false },
      typhoon: { visible: true },
    },
  },
  {
    id: '850hpa-moisture',
    name: '850hPa 低空急流与水汽输送',
    subtitle: '相对湿度填色 + 流线 + 切变分析',
    badge: '850',
    level: '850',
    model: 'ECMWF',
    shadedField: 'rh',
    center: [30.5, 112.5],
    zoom: 5,
    layers: {
      'station-model': { visible: true },
      'station-label': { visible: true },
      'shaded-field': { visible: true, opacity: 0.56 },
      'contour-primary': { visible: true },
      'pressure-centers': { visible: true },
      isotherm: { visible: true },
      streamlines: { visible: true, opacity: 0.8 },
      'auto-fronts': { visible: true },
      'satellite-ir': { visible: false },
      'radar-cref': { visible: false },
      lightning: { visible: false },
      'nwp-ecmwf-compare': { visible: false },
      'nwp-grapes-compare': { visible: false },
      warnings: { visible: true },
      typhoon: { visible: false },
    },
  },
  {
    id: '200hpa-jet',
    name: '200hPa 高空西风急流',
    subtitle: '全风速色斑 (≥30m/s) + 高空流线',
    badge: '200',
    level: '200',
    model: 'ECMWF',
    shadedField: 'wind',
    center: [37.0, 108.0],
    zoom: 4,
    layers: {
      'station-model': { visible: true },
      'station-label': { visible: false },
      'shaded-field': { visible: true, opacity: 0.62 },
      'contour-primary': { visible: true },
      'pressure-centers': { visible: false },
      isotherm: { visible: false },
      streamlines: { visible: true, opacity: 0.78 },
      'auto-fronts': { visible: false },
      'satellite-ir': { visible: false },
      'radar-cref': { visible: false },
      lightning: { visible: false },
      'nwp-ecmwf-compare': { visible: false },
      'nwp-grapes-compare': { visible: false },
      warnings: { visible: false },
      typhoon: { visible: false },
    },
  },
  {
    id: 'severe-nowcast',
    name: '强对流短临监测',
    subtitle: '组合反射率 + 地闪定位 + FY-4B云图 + 预警',
    badge: 'RADAR',
    level: 'surface',
    model: 'OBS',
    shadedField: 'none',
    center: [30.2, 114.8],
    zoom: 5,
    layers: {
      'station-model': { visible: true },
      'station-label': { visible: true },
      'station-precip': { visible: true },
      'shaded-field': { visible: false },
      'contour-primary': { visible: false },
      'pressure-centers': { visible: false },
      isotherm: { visible: false },
      streamlines: { visible: false },
      'auto-fronts': { visible: true },
      'satellite-ir': { visible: true, opacity: 0.45 },
      'radar-cref': { visible: true, opacity: 0.85 },
      lightning: { visible: true, opacity: 1 },
      'nwp-ecmwf-compare': { visible: false },
      'nwp-grapes-compare': { visible: false },
      warnings: { visible: true, opacity: 0.9 },
      typhoon: { visible: false },
    },
  },
  {
    id: 'model-compare',
    name: 'EC / CMA-GFS 双模式校验',
    subtitle: '500hPa 实况 vs ECMWF(蓝虚) vs GRAPES(绿虚)',
    badge: 'NWP',
    level: '500',
    model: 'OBS',
    shadedField: 'none',
    center: [35.0, 111.0],
    zoom: 4,
    layers: {
      'station-model': { visible: false },
      'station-label': { visible: true },
      'shaded-field': { visible: false },
      'contour-primary': { visible: true },
      'pressure-centers': { visible: true },
      isotherm: { visible: false },
      streamlines: { visible: false },
      'auto-fronts': { visible: false },
      'satellite-ir': { visible: false },
      'radar-cref': { visible: false },
      lightning: { visible: false },
      'nwp-ecmwf-compare': { visible: true, opacity: 0.9 },
      'nwp-grapes-compare': { visible: true, opacity: 0.9 },
      warnings: { visible: false },
      typhoon: { visible: false },
    },
  },
  {
    id: '500z-850w',
    name: '500高度 + 850风场配置',
    subtitle: '经典高低空叠图 + 相对涡度色斑 + 588线',
    badge: '500/850',
    level: '500',
    model: 'ECMWF',
    shadedField: 'vorticity',
    center: [34.0, 112.0],
    zoom: 4,
    layers: {
      'station-model': { visible: false },
      'station-label': { visible: true },
      'shaded-field': { visible: true, opacity: 0.45 },
      'contour-primary': { visible: true },
      'pressure-centers': { visible: true },
      'overlay-wind-level': { visible: true, opacity: 0.92 },
      'grid-wind-barbs': { visible: false },
      isotherm: { visible: false },
      streamlines: { visible: false },
      'radar-cref': { visible: false },
    },
  },
  {
    id: 'moisture-convergence',
    name: '850hPa 水汽通量与假相当位温',
    subtitle: 'θse 高能舌 + 格点风羽 + 暴雨热力水汽诊断',
    badge: 'θse',
    level: '850',
    model: 'ECMWF',
    shadedField: 'theta_se',
    center: [30.5, 113.0],
    zoom: 5,
    layers: {
      'station-model': { visible: false },
      'station-label': { visible: true },
      'shaded-field': { visible: true, opacity: 0.54 },
      'contour-primary': { visible: true },
      'grid-wind-barbs': { visible: true, opacity: 0.88 },
      'overlay-wind-level': { visible: false },
      streamlines: { visible: true, opacity: 0.48 },
      'radar-cref': { visible: false },
    },
  },
  {
    id: 'cold-wave-adv',
    name: '寒潮降温与温度平流诊断',
    subtitle: '850hPa 温度平流 (蓝冷红暖) + 等温线 + 风羽',
    badge: 'COLD',
    level: '850',
    model: 'OBS',
    shadedField: 'temp_adv',
    center: [38.5, 111.0],
    zoom: 4,
    layers: {
      'station-model': { visible: true },
      'station-label': { visible: true },
      'shaded-field': { visible: true, opacity: 0.56 },
      'contour-primary': { visible: true },
      'grid-wind-barbs': { visible: true, opacity: 0.8 },
      isotherm: { visible: true, opacity: 0.9 },
      'radar-cref': { visible: false },
    },
  },
  {
    id: 'ensemble-spread',
    name: '多模式集合离散度评估',
    subtitle: 'GFS + ECMWF + CMA-GFS 500hPa 成员标准差 (σ)',
    badge: 'ENS',
    level: '500',
    model: 'OBS',
    shadedField: 'ens_spread',
    center: [35.5, 110.0],
    zoom: 4,
    layers: {
      'station-model': { visible: false },
      'station-label': { visible: true },
      'shaded-field': { visible: true, opacity: 0.58 },
      'contour-primary': { visible: true },
      'nwp-ecmwf-compare': { visible: true, opacity: 0.82 },
      'nwp-grapes-compare': { visible: true, opacity: 0.82 },
      'radar-cref': { visible: false },
    },
  },
  {
    id: 'typhoon-watch',
    name: '西北太平洋台风多机构对比',
    subtitle: 'FY-4B 云图 + 路径概率圈 + 7/10级风圈',
    badge: 'TY',
    level: 'surface',
    model: 'ECMWF',
    shadedField: 'wind',
    center: [24.0, 123.5],
    zoom: 5,
    layers: {
      'station-model': { visible: true },
      'station-label': { visible: true },
      'shaded-field': { visible: true, opacity: 0.4 },
      'contour-primary': { visible: true },
      'pressure-centers': { visible: true },
      isotherm: { visible: false },
      streamlines: { visible: true, opacity: 0.6 },
      'auto-fronts': { visible: false },
      'satellite-ir': { visible: true, opacity: 0.65 },
      'radar-cref': { visible: true, opacity: 0.6 },
      lightning: { visible: false },
      'nwp-ecmwf-compare': { visible: false },
      'nwp-grapes-compare': { visible: false },
      warnings: { visible: true },
      typhoon: { visible: true, opacity: 1 },
    },
  },
];

export const WARNING_TYPE_LABELS: Record<WarningType, string> = {
  rainstorm: '暴雨',
  gale: '大风',
  coldwave: '寒潮',
  thunderstorm: '雷电',
  typhoon: '台风',
  heatwave: '高温',
  fog: '大雾',
};

export const WARNING_SEVERITY_META: Record<
  WarningSeverity,
  { label: string; hex: string; bg: string; border: string; text: string }
> = {
  blue: {
    label: '蓝色预警',
    hex: '#2563eb',
    bg: 'rgba(37, 99, 235, 0.2)',
    border: '#3b82f6',
    text: '#93c5fd',
  },
  yellow: {
    label: '黄色预警',
    hex: '#eab308',
    bg: 'rgba(234, 179, 8, 0.2)',
    border: '#facc15',
    text: '#fef08a',
  },
  orange: {
    label: '橙色预警',
    hex: '#ea580c',
    bg: 'rgba(234, 88, 12, 0.22)',
    border: '#fb923c',
    text: '#fed7aa',
  },
  red: {
    label: '红色预警',
    hex: '#dc2626',
    bg: 'rgba(220, 38, 38, 0.24)',
    border: '#f87171',
    text: '#fecaca',
  },
};

export const ANNOTATION_META: Record<
  AnnotationKind,
  { label: string; color: string; isPoint: boolean; isPolygon?: boolean; defaultText?: string }
> = {
  'cold-front': { label: '冷锋', color: '#38bdf8', isPoint: false },
  'warm-front': { label: '暖锋', color: '#f87171', isPoint: false },
  'occluded-front': { label: '锢囚锋', color: '#c084fc', isPoint: false },
  'stationary-front': { label: '准静止锋', color: '#818cf8', isPoint: false },
  trough: { label: '高空槽线', color: '#fbbf24', isPoint: false },
  ridge: { label: '高压脊线', color: '#fb7185', isPoint: false },
  'shear-line': { label: '切变线', color: '#d97706', isPoint: false },
  jet: { label: '急流轴', color: '#34d399', isPoint: false },
  zone: { label: '天气落区', color: '#a855f7', isPoint: false, isPolygon: true, defaultText: '影响落区' },
  'typhoon-track': { label: '主观台风路径', color: '#f43f5e', isPoint: false },
  high: { label: '高压中心', color: '#38bdf8', isPoint: true, defaultText: 'H' },
  low: { label: '低压中心', color: '#f87171', isPoint: true, defaultText: 'L' },
  'warm-center': { label: '暖中心', color: '#fb923c', isPoint: true, defaultText: 'W' },
  'cold-center': { label: '冷中心', color: '#60a5fa', isPoint: true, defaultText: 'C' },
  text: { label: '文字标注', color: '#fef08a', isPoint: true, defaultText: '天气注记' },
};

export function formatValidTimes(baseDate: string, forecastHour: number): {
  bt: string;
  utc: string;
  shortBt: string;
  lead: string;
} {
  const parts = baseDate.split('-').map(Number);
  const year = parts[0] || 2025;
  const month = (parts[1] || 5) - 1;
  const day = parts[2] || 18;
  // Base synoptic cycle is 00:00 UTC = 08:00 BT
  const utcMs = Date.UTC(year, month, day, 0, 0, 0) + forecastHour * 3600 * 1000;
  const btMs = utcMs + 8 * 3600 * 1000;

  const fmt = (ms: number) => {
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    return { full: `${y}-${m}-${dd} ${hh}:00`, short: `${dd}日${hh}时`, hh };
  };

  const btF = fmt(btMs);
  const utcF = fmt(utcMs);
  return {
    bt: btF.full,
    utc: utcF.full,
    shortBt: btF.short,
    lead: `+${String(forecastHour).padStart(3, '0')}h`,
  };
}

export function formatIsoValidTimes(isoUtc: string, leadHours: number): {
  bt: string;
  utc: string;
  shortBt: string;
  tickLabel: string;
  dateBt: string;
  lead: string;
} {
  const normalized = isoUtc.endsWith('Z') || isoUtc.includes('+') ? isoUtc : `${isoUtc}:00Z`;
  const ms = Date.parse(normalized);
  if (Number.isNaN(ms)) {
    const fallback = formatValidTimes('2025-05-18', leadHours);
    return { ...fallback, tickLabel: `+${leadHours}h`, dateBt: '2025-05-18' };
  }
  const fmt = (t: number) => {
    const d = new Date(t);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    return { full: `${y}-${m}-${dd} ${hh}:00`, date: `${y}-${m}-${dd}`, short: `${m}-${dd} ${hh}时`, hh, dd };
  };
  const utcF = fmt(ms);
  const btF = fmt(ms + 8 * 3600 * 1000);
  const tickLabel =
    leadHours === 0
      ? '实况'
      : btF.hh === '00' || btF.hh === '01' || btF.hh === '02'
        ? `${btF.dd}日${btF.hh}`
        : `${btF.hh}时`;
  return {
    bt: btF.full,
    utc: utcF.full,
    shortBt: btF.short,
    tickLabel,
    dateBt: btF.date,
    lead: leadHours === 0 ? 'LIVE' : `+${String(leadHours).padStart(2, '0')}h`,
  };
}

export function formatClockBt(isoOrUnixSec: string | number | null | undefined): string {
  if (!isoOrUnixSec) return '--:--:--';
  const ms = typeof isoOrUnixSec === 'number' ? isoOrUnixSec * 1000 : Date.parse(isoOrUnixSec);
  if (Number.isNaN(ms)) return '--:--:--';
  const d = new Date(ms + 8 * 3600 * 1000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}
