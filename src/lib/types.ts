import type { PressureLevel } from './pressureLevels';
export type { PressureLevel } from './pressureLevels';
export type NwpModel = 'OBS' | 'ECMWF' | 'GRAPES';
export type ShadedField =
  | 'none'
  | 'temp'
  | 'pressure_height'
  | 'wind'
  | 'rh'
  | 'precip'
  | 'vorticity'
  | 'divergence'
  | 'temp_adv'
  | 'theta_se'
  | 'specific_humidity'
  | 'moisture_flux'
  | 'moisture_div'
  | 'ens_mean'
  | 'ens_spread'
  | 'ens_prob_cold'
  | 'ens_prob_rain'
  | 'ens_prob_gale'
  | 'custom_grid';

export type BasemapType = 'dark' | 'slate' | 'satellite' | 'light' | 'none-dark' | 'none-light';
export type DataMode = 'live' | 'demo';
export type LiveSyncStatus = 'idle' | 'syncing' | 'live' | 'stale' | 'fallback' | 'demo';
export type RefreshIntervalSec = 0 | 60 | 300 | 600 | 1800;
export type ViewLayout = 'single' | 'dual' | 'quad';
export type PaletteId = 'standard' | 'cma' | 'viridis' | 'rdbu' | 'turbo';
export type PrecipAccumHours = 3 | 6 | 12 | 24 | 48;
export type ZoneCategory = 'rain' | 'heavy-rain' | 'gale' | 'convection' | 'fog' | 'heat' | 'cold';
export type EditableGridField = 'temp' | 'primary' | 'wind' | 'rh' | 'precip';
export type GridBrushOp = 'add' | 'set' | 'scale' | 'smooth';
export type WarningWorkflowStatus = 'draft' | 'review' | 'active' | 'cancelled';

export interface RenderStyleConfig {
  palette: PaletteId;
  contourInterval: number | null; // null = auto standard interval
  contourLineWidth: number; // multiplier 0.6..2.2
  isothermInterval: number; // deg C (2, 4, 8)
  overlayWindLevel: Exclude<PressureLevel, 'surface'>; // e.g. 850hPa overlay on 500hPa height chart
  precipAccumHours: PrecipAccumHours;
  showMultiAgencyTyphoon: boolean;
}

export interface CustomScalarGrid {
  id: string;
  title: string;
  sourceFormat: string;
  unit: string;
  lats: number[];
  lons: number[];
  wind?: { u: number[]; v: number[] };
  values: number[]; // row-major flat array (rows * cols)
  contourStep?: number;
  createdAt: string;
}

export interface CustomPointRecord {
  id: string;
  name?: string;
  lat: number;
  lon: number;
  value: number;
  extra?: string;
}

export interface CustomPointLayer {
  id: string;
  title: string;
  sourceFormat: string;
  unit: string;
  points: CustomPointRecord[];
  createdAt: string;
}

export interface GridEditOverride {
  key: string; // `${dataMode}:${model}:${level}:${editableField}:${timeIdx}`
  model: NwpModel;
  level: PressureLevel;
  field: EditableGridField;
  timeIdx: number;
  lats: number[];
  lons: number[];
  baseline: number[];
  values: number[];
  editedCount: number;
  updatedAt: string;
}

export interface GridEditRecord {
  id: number;
  title: string;
  forecaster: string;
  status: 'draft' | 'submitted';
  model: NwpModel;
  level: PressureLevel;
  field: EditableGridField;
  validTime: string;
  forecastHour: number;
  lats: number[];
  lons: number[];
  values: number[];
  baseline: number[];
  editedCells: number;
  minDelta: number;
  maxDelta: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type MapTool =
  | 'pan'
  | 'box-zoom'
  | 'measure-distance'
  | 'measure-area'
  | 'cross-section'
  | 'grid-edit'
  | 'draw-cold-front'
  | 'draw-warm-front'
  | 'draw-occluded-front'
  | 'draw-stationary-front'
  | 'draw-trough'
  | 'draw-ridge'
  | 'draw-shear-line'
  | 'draw-jet'
  | 'draw-zone'
  | 'draw-typhoon-track'
  | 'draw-high'
  | 'draw-low'
  | 'draw-warm-center'
  | 'draw-cold-center'
  | 'draw-text'
  | 'delete';

export type AnnotationKind =
  | 'cold-front'
  | 'warm-front'
  | 'occluded-front'
  | 'stationary-front'
  | 'trough'
  | 'ridge'
  | 'shear-line'
  | 'jet'
  | 'zone'
  | 'typhoon-track'
  | 'high'
  | 'low'
  | 'warm-center'
  | 'cold-center'
  | 'text';

export interface SynopticAnnotation {
  id: string;
  kind: AnnotationKind;
  points: [number, number][]; // [lat, lon]
  label?: string;
  level?: PressureLevel | 'all';
  color?: string;
  fillColor?: string;
  zoneCategory?: ZoneCategory;
  lineWidth?: number;
  createdAt: string;
}

export interface LayerStateEntry {
  visible: boolean;
  opacity: number; // 0 to 1
}

export type LayerStateMap = Record<string, LayerStateEntry>;

export interface LayerMeta {
  id: string;
  name: string;
  shortName?: string;
  color: string;
  group: 'base' | 'obs' | 'analysis' | 'remote' | 'nwp' | 'warning' | `weather-${'radar' | 'wind' | 'rain' | 'temp' | 'clouds' | 'waves' | 'aq' | 'drought'}`;
  kind: 'tile' | 'line' | 'point' | 'raster' | 'vector' | 'polygon';
  defaultVisible: boolean;
  defaultOpacity: number;
  swatchStyle?: 'solid' | 'dashed' | 'gradient-radar' | 'gradient-ir' | 'front' | 'typhoon';
}

export interface StationRecord {
  id: string;
  name: string;
  province: string;
  region: string;
  lat: number;
  lon: number;
  altitude: number;
  hasSounding: boolean;
  isFavorite: boolean;
}

export interface StationObservation extends StationRecord {
  // Surface elements
  temperature: number; // °C
  dewpoint: number; // °C
  rh: number; // %
  pressure: number; // MSLP hPa
  pressureTendency: number; // 3h delta hPa
  windDirection: number; // meteorological deg (from where wind blows)
  windSpeed: number; // m/s
  visibility: number; // km
  cloudCover: number; // oktas 0..8
  weather: string;
  weatherCode: number; // simplified SYNOP ww
  precipitation3h: number; // mm
  // Active upper-air elements (depends on requested level)
  levelHeight: number; // gpm
  levelTemp: number; // °C
  levelDewpoint: number; // °C
  levelRh: number; // %
  levelWindDir: number; // deg
  levelWindSpeed: number; // m/s
}

export interface CursorTelemetry {
  lat: number;
  lon: number;
  mslp: number;
  height500: number;
  levelHeight: number;
  temp: number;
  rh: number;
  windDir: number;
  windSpeed: number;
  radarDbz: number;
  precip3h: number;
  vorticity?: number; // 1e-5 s^-1
  divergence?: number; // 1e-5 s^-1
  tempAdv?: number; // 1e-5 K/s
  thetaSe?: number; // K
  specificHumidity?: number; // g/kg
}

export interface SynopticAnalysisRecord {
  id: number;
  title: string;
  description: string;
  analyst: string;
  baseDate: string;
  forecastHour: number;
  pressureLevel: PressureLevel;
  model: NwpModel;
  shadedField: ShadedField;
  basemap: BasemapType;
  centerLat: number;
  centerLon: number;
  zoom: number;
  layerState: LayerStateMap;
  annotations: SynopticAnnotation[];
  isPreset: boolean;
  createdAt: string;
  updatedAt: string;
}

export type WarningType =
  | 'rainstorm'
  | 'gale'
  | 'coldwave'
  | 'thunderstorm'
  | 'typhoon'
  | 'heatwave'
  | 'fog';

export type WarningSeverity = 'blue' | 'yellow' | 'orange' | 'red';

export interface WeatherWarningRecord {
  id: number;
  title: string;
  warningType: WarningType;
  severity: WarningSeverity;
  region: string;
  polygon: [number, number][];
  centerLat: number;
  centerLon: number;
  description: string;
  guideline: string;
  issuedBy: string;
  active: boolean;
  status?: WarningWorkflowStatus;
  validHours: number;
  issuedAt: string;
}

export interface ForecastBulletinRecord {
  id: number;
  title: string;
  shiftType: string;
  forecaster: string;
  severityLevel: string;
  validPeriod: string;
  synopticSummary: string;
  keyRegions: string;
  conclusion: string;
  analysisId: number | null;
  createdAt: string;
}

export interface SoundingLevel {
  pressure: number; // hPa
  height: number; // m
  temp: number; // °C
  dewpoint: number; // °C
  windDir: number; // deg
  windSpeed: number; // m/s
  rh: number; // %
}

export interface SoundingIndices {
  cape: number;
  cin: number;
  liftedIndex: number;
  kIndex: number;
  showalterIndex: number;
  pwat: number; // mm
  freezingLevel: number; // m
  minus20Level: number; // m
  lclPressure: number; // hPa
  shear01?: number; // m/s 0-1 km bulk shear
  shear06?: number; // m/s 0-6 km bulk shear
  dt850500?: number; // °C T850 - T500 lapse delta
}

export interface CrossSectionLine {
  start: [number, number]; // [lat, lon]
  end: [number, number]; // [lat, lon]
  label?: string;
}

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  text: string;
}

export interface LiveGridPayload {
  region?: string;
  model: NwpModel;
  upstreamModel: string;
  sourceLabel: string;
  level: PressureLevel;
  lats: number[];
  lons: number[];
  times: string[]; // ISO-like UTC strings from Open-Meteo e.g. "2026-12-09T17:00"
  fetchedAt: string;
  expiresAt: string;
  cached: boolean;
  stale?: boolean;
  latencyMs?: number;
  // Row-major flattened arrays indexed by [timeIdx][row * lons.length + col]
  primary: number[][]; // MSLP (hPa) for surface; geopotential height (dagpm) for upper air
  temp: number[][]; // °C
  rh: number[][]; // %
  windSpeed: number[][]; // m/s
  windDir: number[][]; // meteorological deg
  wind10mRaw?: (number | null)[][]; // surface only; missing values preserved
  gust10mRaw?: (number | null)[][]; // surface only; m/s, upstream gust product
  cloud?: number[][]; // 0..100 % (surface only)
  precip?: number[][]; // mm per 3h (surface only)
}

export interface LiveLevelArrays {
  h: number[]; // gpm
  t: number[]; // °C
  rh: number[]; // %
  ws: number[]; // m/s
  wd: number[]; // deg
}

export interface LiveStationSeries {
  mslp: number[];
  t2m: number[];
  td2m: number[];
  rh2m: number[];
  ws10: number[];
  wd10: number[];
  cloud: number[]; // 0..100
  precip: number[]; // mm
  wmo: number[];
  levels: Partial<Record<Exclude<PressureLevel, 'surface'>, LiveLevelArrays>>;
}

export interface LiveStationsPayload {
  model: NwpModel;
  upstreamModel: string;
  sourceLabel: string;
  times: string[];
  fetchedAt: string;
  expiresAt: string;
  cached: boolean;
  stale?: boolean;
  latencyMs?: number;
  stationCount: number;
  stations: Record<string, LiveStationSeries>;
}

export interface LiveRadarFrame {
  time: number; // unix seconds
  path: string;
}

export interface LiveRadarPayload {
  host: string;
  generated: number;
  fetchedAt: string;
  expiresAt: string;
  cached: boolean;
  stale?: boolean;
  frames: LiveRadarFrame[];
}

export interface SoundingSurface {
  temp: number | null;
  rh: number | null;
  pressure: number | null;
  precipitation: number | null; // mm/h; upstream interval total
  snowfall: number | null; // cm/h
  snowDepth: number | null; // cm; upstream model snow_depth converted from m
}

export interface LiveSoundingPayload {
  surfaceByTime?: SoundingSurface[];
  elevation?: number | null;
  initializationTime?: string | null; // Only a source-supplied model initialization time, never fetchedAt
  lat: number;
  lon: number;
  model: NwpModel;
  upstreamModel: string;
  sourceLabel: string;
  times: string[];
  fetchedAt: string;
  cached: boolean;
  stale?: boolean;
  levelsByTime: SoundingLevel[][];
}

export interface LiveCrossSectionPayload {
  start: [number, number];
  end: [number, number];
  model: NwpModel;
  upstreamModel: string;
  sourceLabel: string;
  validTime: string;
  fetchedAt: string;
  pressures: number[];
  distancesKm: number[];
  coords: [number, number][];
  temp: number[][];
  theta: number[][];
  rh: number[][];
  windSpeed: number[][];
  windDir: number[][];
  totalKm: number;
}
