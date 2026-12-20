'use client';

import { useRouter } from 'next/navigation';
import { afterCommit } from '@/lib/afterCommit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Info,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  X,
} from 'lucide-react';
import {
  applyGridBrush,
  checkGridConsistency,
  createEditableBaseline,
  isEnsembleField,
  patchLiveGridWithEdits,
  runCressmanObjectiveAnalysis,
} from '@/lib/diagnostics';
import {
  BASEMAP_OPTIONS,
  createDefaultLayerState,
  DEFAULT_LAYER_ORDER,
  DEFAULT_STYLE_CONFIG,
  FORECAST_HOURS,
  formatClockBt,
  formatIsoValidTimes,
  formatValidTimes,
  mergeLayerState,
  NWP_MODELS,
  PRESSURE_LEVELS,
  PRODUCT_PRESETS,
  REGION_PRESETS,
  type ProductPreset,
} from '@/lib/layers';
import {
  downloadTextFile,
  exportAnnotationsGeoJson,
  exportDiamond1,
  exportDiamond14,
  exportDiamond4,
  type ParsedMicapsResult,
} from '@/lib/micapsFormat';
import { LIVE_REFRESH, useLivePoll } from '@/lib/liveRefresh';
import { useBaseWeather } from './useBaseWeather';
import type { BaseWeatherOptions } from '@/lib/workstationFields';
import { monitoringRegion, wrapLongitude } from '@/lib/monitoringRegion';
import { downloadCsv, gridToRows, stationsToRows } from '@/lib/exportUtils';
import { SEED_STATIONS } from '@/db/seedData';
import type {
  BasemapType,
  CrossSectionLine,
  CursorTelemetry,
  CustomPointLayer,
  CustomScalarGrid,
  DataMode,
  EditableGridField,
  ForecastBulletinRecord,
  GridBrushOp,
  GridEditOverride,
  GridEditRecord,
  LayerStateMap,
  LiveGridPayload,
  LiveRadarPayload,
  LiveStationsPayload,
  LiveSyncStatus,
  MapTool,
  NwpModel,
  PressureLevel,
  RefreshIntervalSec,
  RenderStyleConfig,
  ShadedField,
  StationObservation,
  StationRecord,
  SynopticAnalysisRecord,
  SynopticAnnotation,
  ToastMessage,
  ViewLayout,
  WarningSeverity,
  WarningType,
  WarningWorkflowStatus,
  WeatherWarningRecord,
  ZoneCategory,
} from '@/lib/types';
import {
  buildLiveStationObservations,
  buildStationObservations,
  findLiveTimeIndex,
  getTyphoonCenter,
} from '@/lib/weatherData';
import MenuBar from './MenuBar';
import ToolBar from './ToolBar';
import TimeControl from './TimeControl';
import LayerPanel, { type LeftDockTab } from './LayerPanel';
import InfoPanel from './InfoPanel';
import StatusBar from './StatusBar';
import {GridProvider} from './GridSelector';
import SkewTModal from './SkewTModal';
import CrossSectionModal from './CrossSectionModal';
import MultiModelModal from './MultiModelModal';
import GridEditPanel from './GridEditPanel';
import MicapsIOModal from './MicapsIOModal';
import { MeteoInfoConsoleModal, StyleConfigModal } from './AdvancedModals';
import HelpManualModal from './HelpManualModal';
import { BulletinModal, SaveAnalysisModal, WarningModal } from './WorkstationModals';
import type { WeatherMapHandle } from './WeatherMap';

const WeatherMap = dynamic(() => import('./WeatherMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#060a12] text-slate-400 font-mono text-xs gap-2">
      <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping" />
      <span>正在初始化气象可视化引擎与矢量画布...</span>
    </div>
  ),
});

export default function MicapsWorkstation({ webMode = false }: { webMode?: boolean }) {
  const router = useRouter();
  const primaryMapRef = useRef<WeatherMapHandle | null>(null);

  // Core synced DB collections
  const [stationRecords, setStationRecords] = useState<StationRecord[]>(SEED_STATIONS);
  const [analyses, setAnalyses] = useState<SynopticAnalysisRecord[]>([]);
  const [warnings, setWarnings] = useState<WeatherWarningRecord[]>([]);
  const [bulletins, setBulletins] = useState<ForecastBulletinRecord[]>([]);
  const [recordSync, setRecordSync] = useState<{ checkedAt: string; unavailable: string[] } | null>(null);

  // Active document metadata
  const [activeAnalysisId, setActiveAnalysisId] = useState<number | null>(null);
  const [analysisTitle, setAnalysisTitle] = useState('东亚实时综合天气分析');
  const [analysisAnalyst, setAnalysisAnalyst] = useState('值班预报员');
  const [analysisDesc, setAnalysisDesc] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Real-time live ingestion state (defaults to LIVE with 5-min auto-refresh)
  const [dataMode, setDataMode] = useState<DataMode>('live');
  const [syncStatus, setSyncStatus] = useState<LiveSyncStatus>('idle');
  const [autoRefreshSec, setAutoRefreshSec] = useState<RefreshIntervalSec>(300);
  const [nextRefreshAt, setNextRefreshAt] = useState<number | null>(null);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [liveStationsByModel, setLiveStationsByModel] = useState<Partial<Record<NwpModel, LiveStationsPayload>>>({});
  const [liveGridsByKey, setLiveGridsByKey] = useState<Record<string, LiveGridPayload>>({});
  const [gridRegion, setGridRegion] = useState('east-asia');
  const gridRegionRef = useRef('east-asia');
  const [liveRadar, setLiveRadar] = useState<LiveRadarPayload | null>(null);
  const liveStationsRef = useRef(liveStationsByModel);
  const liveGridsRef = useRef(liveGridsByKey);
  const syncSequence = useRef(0);
  useEffect(() => {
    liveStationsRef.current = liveStationsByModel;
  }, [liveStationsByModel]);
  useEffect(() => {
    liveGridsRef.current = liveGridsByKey;
  }, [liveGridsByKey]);


  // Synoptic viewport state
  const [baseDate, setBaseDate] = useState('2025-05-18');
  const [forecastHour, setForecastHour] = useState(0);
  const [pressureLevel, setPressureLevel] = useState<PressureLevel>('surface');
  const [model, setModel] = useState<NwpModel>('OBS');
  const [shadedField, setShadedField] = useState<ShadedField>('temp');
  const [baseWeather, setBaseWeather] = useState<BaseWeatherOptions>({field:'none',step:'0.25',radar:'rainviewer',site:'TLX'});
  const [weatherCenter, setWeatherCenter] = useState({lat:33.8,lon:111.5});
  const [layers, setLayers] = useState<LayerStateMap>(() => createDefaultLayerState());
  const changeBaseWeather = useCallback((next: BaseWeatherOptions) => {
    setBaseWeather(next);
    setLayers(previous => {
      const updated = {...previous};
      if (next.field === 'none') {
        for (const field of ['clouds','low_clouds','mid_clouds','high_clouds']) {const id=`weather-${field}`;if(updated[id])updated[id]={...updated[id],visible:false};}
      }
      if (next.field !== 'none') {
        const id = `weather-${next.field}`;
        updated[id] = {opacity: previous[id]?.opacity ?? 0.6, visible:true};
      }
      return updated;
    });
    setIsDirty(true);
  }, []);
  const [basemap, setBasemap] = useState<BasemapType>('dark');
  useEffect(() => {
    const timer=window.setTimeout(()=>{
      const base=new URL(window.location.href).searchParams.get('base');
      if(base==='cloud')changeBaseWeather({field:'clouds',step:'0.25',radar:'off',site:'TLX'});
    },0);
    return()=>clearTimeout(timer);
  },[changeBaseWeather]);
  const [activePresetId, setActivePresetId] = useState<string | null>('surface-synoptic');

  // Multi-pane synchronized layout (single / dual / quad 2x2)
  const [viewLayout, setViewLayout] = useState<ViewLayout>('single');
  const [rightLevel, setRightLevel] = useState<PressureLevel>('500');
  const [rightModel, setRightModel] = useState<NwpModel>('ECMWF');
  const [rightHourDelta, setRightHourDelta] = useState<number>(0);
  const [rightShaded, setRightShaded] = useState<ShadedField>('pressure_height');
  const syncSeqRef = useRef(0);
  const [syncView, setSyncView] = useState<{ lat: number; lon: number; zoom: number; source: string; seq: number } | null>(null);
  const [zoom, setZoom] = useState(4);

  // Layer ordering, visual styles, imported MICAPS files & radar history scrubber
  const [layerOrder, setLayerOrder] = useState<string[]>(DEFAULT_LAYER_ORDER);
  const [styleConfig, setStyleConfig] = useState<RenderStyleConfig>(DEFAULT_STYLE_CONFIG);
  const [customGrid, setCustomGrid] = useState<CustomScalarGrid | null>(null);
  const [customPointLayer, setCustomPointLayer] = useState<CustomPointLayer | null>(null);
  const [activeZoneCategory, setActiveZoneCategory] = useState<ZoneCategory>('heavy-rain');
  const [radarFrameIndex, setRadarFrameIndex] = useState<number | null>(null);
  const [radarPlaying, setRadarPlaying] = useState(false);

  // Interactive Smart Grid Forecast Editor state
  const [editField, setEditField] = useState<EditableGridField>('temp');
  const [editOp, setEditOp] = useState<GridBrushOp>('add');
  const [brushValue, setBrushValue] = useState<number>(2);
  const [brushRadiusKm, setBrushRadiusKm] = useState<number>(480);
  const [gridOverrides, setGridOverrides] = useState<Record<string, GridEditOverride>>({});
  const [gridUndoStack, setGridUndoStack] = useState<Record<string, GridEditOverride[]>>({});
  const [savedGridEdits, setSavedGridEdits] = useState<GridEditRecord[]>([]);

  // User drawn vector annotations with undo/redo stacks
  const [annotations, setAnnotations] = useState<SynopticAnnotation[]>([]);
  const [undoStack, setUndoStack] = useState<SynopticAnnotation[][]>([]);
  const [redoStack, setRedoStack] = useState<SynopticAnnotation[][]>([]);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);

  // Interaction & UI chrome
  const [activeTool, setActiveTool] = useState<MapTool>('pan');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeedMs, setPlaySpeedMs] = useState(1050);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftTab, setLeftTab] = useState<LeftDockTab>('layers');
  const [legendOpen, setLegendOpen] = useState(true);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<CursorTelemetry | null>(null);

  // Modals
  const [skewTStationId, setSkewTStationId] = useState<string | null>(null);
  const [timeHeightStationId, setTimeHeightStationId] = useState<string | null>(null);
  const [multiModelStationId, setMultiModelStationId] = useState<string | null>(null);
  const [crossSection, setCrossSection] = useState<CrossSectionLine | null>(null);
  const [crossSectionOpen, setCrossSectionOpen] = useState(false);
  const [micapsIOOpen, setMicapsIOOpen] = useState(false);
  const [styleModalOpen, setStyleModalOpen] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [warningModalOpen, setWarningModalOpen] = useState(false);
  const [bulletinModalOpen, setBulletinModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Toast feedback
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const pushToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Hydrate persisted PostgreSQL state on mount
  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const [stRes, anRes, wRes, bRes, geRes] = await Promise.all([
          fetch('/api/stations'),
          fetch('/api/analyses'),
          fetch('/api/warnings'),
          fetch('/api/bulletins'),
          fetch('/api/grid-edits'),
        ]);
        if (!active) return;
        if (stRes.ok) {
          const data = await stRes.json();
          if (Array.isArray(data.stations) && data.stations.length > 0) {
            setStationRecords(data.stations);
          }
        }
        if (anRes.ok) {
          const data = await anRes.json();
          const list: SynopticAnalysisRecord[] = data.analyses ?? [];
          setAnalyses(list);
          // Keep live boot clean on real-time weather without overwriting with demo preset cyclone labels;
          // if the user previously saved a custom (non-preset) analysis, restore it in the list for one-click load.
          const latestCustom = list.find((a) => !a.isPreset);
          if (latestCustom) {
            setActiveAnalysisId(latestCustom.id);
            setAnalysisTitle(latestCustom.title);
            setAnalysisAnalyst(latestCustom.analyst);
            setAnalysisDesc(latestCustom.description);
            setAnnotations(Array.isArray(latestCustom.annotations) ? latestCustom.annotations : []);
            setLayers(mergeLayerState(latestCustom.layerState));
            setShadedField(latestCustom.shadedField);
            setBasemap(latestCustom.basemap);
            setPressureLevel(latestCustom.pressureLevel);
            setModel(latestCustom.model);
            setForecastHour(latestCustom.forecastHour);
            setIsDirty(false);
          }
        }
        if (wRes.ok) {
          const data = await wRes.json();
          setWarnings(data.warnings ?? []);
        }
        if (bRes.ok) {
          const data = await bRes.json();
          setBulletins(data.bulletins ?? []);
        }
        if (geRes.ok) {
          const data = await geRes.json();
          setSavedGridEdits(data.gridEdits ?? []);
        }
      } catch (err) {
        console.error('Hydrate error:', err);
        pushToast('业务记录初始化失败，等待下次同步', 'warning');
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, [pushToast]);

  // Update saved lists only; leave the open editor, layer settings and local overrides intact.
  useLivePoll(async (signal) => {
    const refresh = async <T,>(path: string, field: string, label: string, current: T[], set: (fn: (prev: T[]) => T[]) => void) => {
      try {
        const response = await fetch(`/api/${path}`, { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) });
        if (!response.ok) return label;
        const list: unknown = (await response.json())[field];
        if (!Array.isArray(list)) return label;
        if (!signal.aborted) set(prev => prev === current ? list as T[] : prev);
        return null;
      } catch {
        return label;
      }
    };
    const results = await Promise.all([
      refresh('stations', 'stations', '站点档案', stationRecords, setStationRecords),
      refresh('analyses', 'analyses', '分析方案', analyses, setAnalyses),
      refresh('warnings', 'warnings', '预警', warnings, setWarnings),
      refresh('bulletins', 'bulletins', '公报', bulletins, setBulletins),
      refresh('grid-edits', 'gridEdits', '格点订正', savedGridEdits, setSavedGridEdits),
    ]);
    if (!signal.aborted) setRecordSync({ checkedAt: new Date().toISOString(), unavailable: results.filter(label => label !== null) });
  }, LIVE_REFRESH.records, true, false);

  // Core live data sync callback (Open-Meteo stations + grids + RainViewer radar)
  const syncLiveWeather = useCallback(
    async (opts?: { force?: boolean; silent?: boolean; signal?: AbortSignal }) => {
      const sequence = ++syncSequence.current;
      const timeout = AbortSignal.timeout(60_000);
      const signal = opts?.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
      const force = Boolean(opts?.force);
      const silent = Boolean(opts?.silent);
      const f = force ? '&force=1' : '';
      const t0 = performance.now();

      const gridKeysToFetch = new Set<string>([`${model}:${pressureLevel}`, `${model}:surface`]);
      if (layers['nwp-ecmwf-compare']?.visible) gridKeysToFetch.add(`ECMWF:${pressureLevel}`);
      if (layers['nwp-grapes-compare']?.visible) gridKeysToFetch.add(`GRAPES:${pressureLevel}`);
      if (layers['overlay-wind-level']?.visible) gridKeysToFetch.add(`${model}:${styleConfig.overlayWindLevel}`);
      if (isEnsembleField(shadedField)) {
        gridKeysToFetch.add(`OBS:${pressureLevel}`);
        gridKeysToFetch.add(`ECMWF:${pressureLevel}`);
        gridKeysToFetch.add(`GRAPES:${pressureLevel}`);
        if (shadedField === 'ens_prob_rain') {
          gridKeysToFetch.add('OBS:surface');
          gridKeysToFetch.add('ECMWF:surface');
          gridKeysToFetch.add('GRAPES:surface');
        }
      }
      if (viewLayout === 'dual') {
        gridKeysToFetch.add(`${rightModel}:${rightLevel}`);
        gridKeysToFetch.add(`${rightModel}:surface`);
      } else if (viewLayout === 'quad') {
        gridKeysToFetch.add('OBS:surface');
        gridKeysToFetch.add('ECMWF:850');
        gridKeysToFetch.add('ECMWF:500');
        gridKeysToFetch.add('GRAPES:500');
      }

      const modelsForStations = new Set<NwpModel>([model]);
      if (viewLayout === 'dual') modelsForStations.add(rightModel);
      if (viewLayout === 'quad' || multiModelStationId) {
        modelsForStations.add('OBS');
        modelsForStations.add('ECMWF');
        modelsForStations.add('GRAPES');
      }

      const expired = (p?: { expiresAt: string; stale?: boolean } | null) => !p || p.stale || !(Date.parse(p.expiresAt) > Date.now());
      const needStations = [...modelsForStations].filter((m) => force || expired(liveStationsRef.current[m]));
      const needGrids = [...gridKeysToFetch].filter((k) => force || expired(liveGridsRef.current[k]));
      const needRadar = force || expired(liveRadar);

      if (needStations.length === 0 && needGrids.length === 0 && !needRadar) {
        setSyncStatus('live');
        if (autoRefreshSec > 0) {
          setNextRefreshAt(Date.now() + autoRefreshSec * 1000);
          setCountdownSec(autoRefreshSec);
        }
        return;
      }

      setSyncStatus('syncing');
      try {
        const stationJobs = needStations.map(async (m) => {
          const r = await fetch(`/api/live/stations?model=${m}${f}`, { cache: 'no-store', signal });
          if (!r.ok) throw new Error(`站点接口 ${r.status}`);
          return (await r.json()) as LiveStationsPayload;
        });
        const gridJobs = needGrids.map(async (key) => {
          const [m, lvl] = key.split(':') as [NwpModel, PressureLevel];
          const r = await fetch(`/api/live/grid?model=${m}&level=${lvl}&region=${gridRegion}${f}`, { cache: 'no-store', signal });
          if (!r.ok) throw new Error(`网格接口 ${r.status}`);
          return [key, (await r.json()) as LiveGridPayload] as const;
        });
        const radarJob = needRadar ? fetch(`/api/live/radar${force ? '?force=1' : ''}`, { cache: 'no-store', signal }).then(async r => {
          if (!r.ok) throw new Error(`雷达接口 ${r.status}`);
          return (await r.json()) as LiveRadarPayload;
        }) : Promise.resolve(null);
        const [stations, grids, radars] = await Promise.all([
          Promise.allSettled(stationJobs), Promise.allSettled(gridJobs), Promise.allSettled([radarJob]),
        ]);
        if (sequence !== syncSequence.current || gridRegion !== gridRegionRef.current || opts?.signal?.aborted) return;
        const stationRes = stations.flatMap(r => r.status === 'fulfilled' ? [r.value] : []);
        const gridRes = grids.flatMap(r => r.status === 'fulfilled' ? [r.value] : []);
        const radarRes = radars[0].status === 'fulfilled' ? radars[0].value : null;
        const anyStale = [...stations, ...grids, ...radars].some(r => r.status === 'rejected') ||
          stationRes.some(p => p.stale) || gridRes.some(([, p]) => p.stale) || Boolean(radarRes?.stale);
        if (stationRes.length) setLiveStationsByModel(prev => ({ ...prev, ...Object.fromEntries(stationRes.map(p => [p.model, p])) }));
        if (gridRes.length) setLiveGridsByKey(prev => ({ ...prev, ...Object.fromEntries(gridRes) }));
        if (radarRes) setLiveRadar(radarRes);
        const haveData = stationRes.length || gridRes.length || radarRes || Object.keys(liveGridsRef.current).length || Object.keys(liveStationsRef.current).length || liveRadar;
        setSyncStatus(anyStale ? (haveData ? 'stale' : 'fallback') : 'live');
        if (!silent) pushToast(anyStale ? '部分实时来源过期或不可用；保留最近可用数据' : `实时气象数据已同步（${Math.round(performance.now() - t0)}ms）`, anyStale ? 'warning' : 'success');
      } finally {
        if (sequence === syncSequence.current && !opts?.signal?.aborted && autoRefreshSec > 0) {
          setNextRefreshAt(Date.now() + autoRefreshSec * 1000);
          setCountdownSec(autoRefreshSec);
        }
      }
    },
    [
      autoRefreshSec,
      gridRegion,
      layers,
      liveRadar,
      model,
      multiModelStationId,
      pressureLevel,
      pushToast,
      rightLevel,
      rightModel,
      shadedField,
      styleConfig.overlayWindLevel,
      viewLayout,
    ]
  );

  // Trigger sync automatically in live mode whenever active model/level/compare/overlay/ensemble/layout changes
  const compareEcOn = Boolean(layers['nwp-ecmwf-compare']?.visible);
  const compareGrOn = Boolean(layers['nwp-grapes-compare']?.visible);
  const overlayWindOn = Boolean(layers['overlay-wind-level']?.visible);
  const rainProbability = shadedField === 'ens_prob_rain';
  const hasMultiModelStation = Boolean(multiModelStationId);
  const isEnsActive = isEnsembleField(shadedField);
  useEffect(() => afterCommit(() => {
    if (dataMode !== 'live') {
      ++syncSequence.current;
      setSyncStatus('demo');
      setNextRefreshAt(null);
      setCountdownSec(null);
      return;
    }
    void syncLiveWeather({ force: false, silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [
    dataMode,
    gridRegion,
    model,
    pressureLevel,
    compareEcOn,
    compareGrOn,
    overlayWindOn,
    styleConfig.overlayWindLevel,
    isEnsActive,
    rainProbability,
    viewLayout,
    rightModel,
    rightLevel,
    hasMultiModelStation,
  ]);

  // RainViewer 13-frame radar playback timer
  const radarFrameCount = liveRadar?.frames?.length ?? 0;
  useEffect(() => {
    if (!radarPlaying || radarFrameCount < 2) return;
    const timer = setInterval(() => {
      setRadarFrameIndex((cur) => {
        const idx = cur === null ? radarFrameCount - 1 : cur;
        return (idx + 1) % radarFrameCount;
      });
    }, 650);
    return () => clearInterval(timer);
  }, [radarPlaying, radarFrameCount]);

  useLivePoll(signal => syncLiveWeather({ silent: true, signal }), autoRefreshSec * 1000, dataMode === 'live', false);

  useEffect(() => afterCommit(() => {
    setNextRefreshAt(dataMode === 'live' && autoRefreshSec > 0 ? Date.now() + autoRefreshSec * 1000 : null);
    setCountdownSec(dataMode === 'live' && autoRefreshSec > 0 ? autoRefreshSec : null);
  }), [dataMode, autoRefreshSec]);

  useEffect(() => {
    if (dataMode !== 'live' || !nextRefreshAt || autoRefreshSec <= 0) return;
    const tick = setInterval(() => {
      setCountdownSec(Math.max(0, Math.ceil((nextRefreshAt - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(tick);
  }, [dataMode, nextRefreshAt, autoRefreshSec]);

  const activeLiveStations = liveStationsByModel[model] ?? null;
  const rawActiveLiveGrid = liveGridsByKey[`${model}:${pressureLevel}`] ?? null;
  const rawActiveLiveSurface = liveGridsByKey[`${model}:surface`] ?? null;
  const liveCompareGfs = liveGridsByKey[`OBS:${pressureLevel}`] ?? null;
  const liveCompareEcmwf = liveGridsByKey[`ECMWF:${pressureLevel}`] ?? null;
  const liveCompareGrapes = liveGridsByKey[`GRAPES:${pressureLevel}`] ?? null;
  const liveSurfaceGfs = liveGridsByKey['OBS:surface'] ?? null;
  const liveSurfaceEcmwf = liveGridsByKey['ECMWF:surface'] ?? null;
  const liveSurfaceGrapes = liveGridsByKey['GRAPES:surface'] ?? null;
  const liveOverlayWindGrid = liveGridsByKey[`${model}:${styleConfig.overlayWindLevel}`] ?? null;
  const rightLiveStations = liveStationsByModel[rightModel] ?? null;
  const rightLiveGrid = liveGridsByKey[`${rightModel}:${rightLevel}`] ?? null;
  const rightLiveSurface = liveGridsByKey[`${rightModel}:surface`] ?? null;

  const liveTimes = rawActiveLiveGrid?.times ?? activeLiveStations?.times ?? [];
  const liveTimeIdx = findLiveTimeIndex(liveTimes, forecastHour);
  const validTimeIso = liveTimes[liveTimeIdx] ?? null;
  const baseWeatherData = useBaseWeather({...baseWeather, field:'none'}, weatherCenter, model, pressureLevel, validTimeIso, dataMode === 'live');
  const effectiveMode: DataMode = dataMode;

  const activeLiveGrid = useMemo(
    () => patchLiveGridWithEdits(rawActiveLiveGrid, gridOverrides, effectiveMode, liveTimeIdx),
    [rawActiveLiveGrid, gridOverrides, effectiveMode, liveTimeIdx]
  );
  const activeLiveSurface = useMemo(
    () => patchLiveGridWithEdits(rawActiveLiveSurface, gridOverrides, effectiveMode, liveTimeIdx),
    [rawActiveLiveSurface, gridOverrides, effectiveMode, liveTimeIdx]
  );

  // Active smart grid edit session object
  const activeEditKey = `${effectiveMode}:${model}:${pressureLevel}:${editField}:${effectiveMode === 'live' ? `${validTimeIso ?? 'unavailable'}:${gridRegion}` : forecastHour}`;
  const hasEditableGrid = effectiveMode !== 'live' || Boolean(validTimeIso && (editField === 'precip' ? rawActiveLiveSurface?.precip : rawActiveLiveGrid));
  const activeGridEditObj = useMemo(() => {
    if (activeTool !== 'grid-edit' || !hasEditableGrid) return null;
    return (
      gridOverrides[activeEditKey] ??
      createEditableBaseline({
        key: activeEditKey,
        model,
        level: pressureLevel,
        field: editField,
        timeIdx: effectiveMode === 'live' ? liveTimeIdx : forecastHour,
        hour: forecastHour,
        liveGrid: rawActiveLiveGrid,
        liveSfc: rawActiveLiveSurface,
        useLive: effectiveMode === 'live',
      })
    );
  }, [activeTool, hasEditableGrid, gridOverrides, activeEditKey, model, pressureLevel, editField, effectiveMode, liveTimeIdx, forecastHour, rawActiveLiveGrid, rawActiveLiveSurface]);

  const resolvedRadarIdx =
    radarFrameCount === 0
      ? -1
      : radarFrameIndex === null
        ? radarFrameCount - 1
        : Math.max(0, Math.min(radarFrameCount - 1, radarFrameIndex));
  const latestRadarFrame = resolvedRadarIdx >= 0 && liveRadar?.frames ? liveRadar.frames[resolvedRadarIdx] : null;
  const liveRadarTileUrl =
    latestRadarFrame && liveRadar?.host
      ? `${liveRadar.host}${latestRadarFrame.path}/256/{z}/{x}/{y}/2/1_1.png`
      : null;
  const lastUpdatedAt = activeLiveGrid?.fetchedAt ?? activeLiveStations?.fetchedAt ?? liveRadar?.fetchedAt ?? null;
  const sourceLabel =
    activeLiveGrid?.sourceLabel ??
    activeLiveStations?.sourceLabel ??
    NWP_MODELS.find((m) => m.id === model)?.label ??
    model;

  // Real-time computed station observations for primary & comparison panes
  const stations = useMemo(() => {
    if (effectiveMode === 'live') {
      return activeLiveStations
        ? buildLiveStationObservations(stationRecords, activeLiveStations, liveTimeIdx, pressureLevel)
        : [];
    }
    return buildStationObservations(stationRecords, forecastHour, pressureLevel, model);
  }, [effectiveMode, activeLiveStations, stationRecords, liveTimeIdx, forecastHour, pressureLevel, model]);

  const rightHour = Math.min(48, Math.max(0, forecastHour + rightHourDelta));
  const rightLiveTimeIdx = findLiveTimeIndex(rightLiveGrid?.times ?? rightLiveStations?.times, rightHour);
  const rightValidTimeIso = (rightLiveGrid?.times ?? rightLiveStations?.times)?.[rightLiveTimeIdx] ?? null;
  const rightStations = useMemo(() => {
    if (viewLayout !== 'dual') return [];
    if (effectiveMode === 'live') {
      return rightLiveStations ? buildLiveStationObservations(stationRecords, rightLiveStations, rightLiveTimeIdx, rightLevel) : [];
    }
    return buildStationObservations(stationRecords, rightHour, rightLevel, rightModel);
  }, [viewLayout, effectiveMode, rightLiveStations, stationRecords, rightLiveTimeIdx, rightHour, rightLevel, rightModel]);

  const selectedStation = useMemo(
    () => stations.find((s) => s.id === selectedStationId) ?? null,
    [stations, selectedStationId]
  );

  const skewTStation = useMemo(
    () => stations.find((s) => s.id === skewTStationId) ?? null,
    [stations, skewTStationId]
  );

  const timeHeightStation = useMemo(
    () => stations.find((s) => s.id === timeHeightStationId) ?? null,
    [stations, timeHeightStationId]
  );

  const multiModelStation = useMemo(
    () => stations.find((s) => s.id === multiModelStationId) ?? null,
    [stations, multiModelStationId]
  );

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setForecastHour((cur) => {
        const idx = FORECAST_HOURS.indexOf(cur);
        return FORECAST_HOURS[(idx + 1) % FORECAST_HOURS.length];
      });
    }, playSpeedMs);
    return () => clearInterval(timer);
  }, [isPlaying, playSpeedMs]);

  // Annotation mutations with full undo/redo stack
  const commitAnnotations = useCallback((next: SynopticAnnotation[], current: SynopticAnnotation[]) => {
    setUndoStack((u) => [...u.slice(-29), current]);
    setRedoStack([]);
    setAnnotations(next);
    setIsDirty(true);
  }, []);

  const handleAnnotationAdd = useCallback(
    (ann: SynopticAnnotation) => {
      setAnnotations((cur) => {
        setUndoStack((u) => [...u.slice(-29), cur]);
        setRedoStack([]);
        return [...cur, ann];
      });
      setLayers((prev) => ({
        ...prev,
        'user-annotations': { ...(prev['user-annotations'] ?? { opacity: 1 }), visible: true },
      }));
      setIsDirty(true);
      pushToast(`已添加标注：${ann.label ?? ann.kind}`, 'success');
    },
    [pushToast]
  );

  const handleAnnotationDelete = useCallback(
    (id: string) => {
      setAnnotations((cur) => {
        const next = cur.filter((a) => a.id !== id);
        if (next.length === cur.length) return cur;
        setUndoStack((u) => [...u.slice(-29), cur]);
        setRedoStack([]);
        return next;
      });
      if (selectedAnnotationId === id) setSelectedAnnotationId(null);
      setIsDirty(true);
      pushToast('已移除所选标注', 'info');
    },
    [selectedAnnotationId, pushToast]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setAnnotations((cur) => {
        setRedoStack((r) => [...r.slice(-29), cur]);
        return previous;
      });
      setIsDirty(true);
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const restored = r[r.length - 1];
      setAnnotations((cur) => {
        setUndoStack((u) => [...u.slice(-29), cur]);
        return restored;
      });
      setIsDirty(true);
      return r.slice(0, -1);
    });
  }, []);

  const handleClearAnnotations = useCallback(() => {
    if (annotations.length === 0) return;
    commitAnnotations([], annotations);
    setSelectedAnnotationId(null);
    pushToast('已清空当前图人工标注（Ctrl+Z 可撤销）', 'info');
  }, [annotations, commitAnnotations, pushToast]);

  // Persistence: Save / Save As / Load / Delete synoptic analysis
  const buildAnalysisPayload = useCallback(
    (metaOverride?: { title?: string; analyst?: string; description?: string }) => {
      const view = primaryMapRef.current?.getView() ?? { lat: 33.8, lon: 111.5, zoom: 4 };
      return {
        title: metaOverride?.title ?? analysisTitle,
        analyst: metaOverride?.analyst ?? analysisAnalyst,
        description: metaOverride?.description ?? analysisDesc,
        baseDate,
        forecastHour,
        pressureLevel,
        model,
        shadedField,
        basemap,
        centerLat: view.lat,
        centerLon: view.lon,
        zoom: view.zoom,
        layerState: layers,
        annotations,
      };
    },
    [analysisTitle, analysisAnalyst, analysisDesc, baseDate, forecastHour, pressureLevel, model, shadedField, basemap, layers, annotations]
  );

  const handleSave = useCallback(async () => {
    if (!activeAnalysisId) {
      setSaveAsOpen(true);
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch(`/api/analyses/${activeAnalysisId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildAnalysisPayload()),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || '保存失败');
      }
      const { analysis } = await res.json();
      setAnalyses((prev) => [analysis, ...prev.filter((a) => a.id !== analysis.id)]);
      setIsDirty(false);
      pushToast(`已保存分析图「${analysis.title}」至 PostgreSQL`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '保存失败', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [activeAnalysisId, buildAnalysisPayload, pushToast]);

  const handleSaveAs = useCallback(
    async (meta: { title: string; analyst: string; description: string }) => {
      const res = await fetch('/api/analyses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildAnalysisPayload(meta)),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        pushToast(err.error || '另存方案失败', 'error');
        throw new Error(err.error || '另存方案失败');
      }
      const { analysis } = await res.json();
      setAnalyses((prev) => [analysis, ...prev]);
      setActiveAnalysisId(analysis.id);
      setAnalysisTitle(analysis.title);
      setAnalysisAnalyst(analysis.analyst);
      setAnalysisDesc(analysis.description);
      setIsDirty(false);
      setLeftOpen(true);
      setLeftTab('analyses');
      pushToast(`已新建保存方案「${analysis.title}」`, 'success');
    },
    [buildAnalysisPayload, pushToast]
  );

  const handleLoadAnalysis = useCallback(
    (a: SynopticAnalysisRecord) => {
      setActiveAnalysisId(a.id);
      setAnalysisTitle(a.title);
      setAnalysisAnalyst(a.analyst);
      setAnalysisDesc(a.description);
      setBaseDate(a.baseDate);
      setForecastHour(a.forecastHour);
      setPressureLevel(a.pressureLevel);
      setModel(a.model);
      setShadedField(a.shadedField);
      setBasemap(a.basemap);
      setLayers(mergeLayerState(a.layerState));
      setAnnotations(Array.isArray(a.annotations) ? a.annotations : []);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedAnnotationId(null);
      setActivePresetId(null);
      setIsDirty(false);
      primaryMapRef.current?.flyTo(a.centerLat, a.centerLon, a.zoom);
      pushToast(`已加载方案「${a.title}」`, 'success');
    },
    [pushToast]
  );

  const handleDeleteAnalysis = useCallback(
    async (id: number) => {
      const res = await fetch(`/api/analyses/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        pushToast('删除分析方案失败', 'error');
        return;
      }
      setAnalyses((prev) => prev.filter((a) => a.id !== id));
      if (activeAnalysisId === id) {
        setActiveAnalysisId(null);
        setAnalysisTitle('未命名天气分析图');
        setIsDirty(true);
      }
      pushToast('已删除保存的分析方案', 'info');
    },
    [activeAnalysisId, pushToast]
  );

  // Favorite station toggle -> PostgreSQL
  const handleToggleFavorite = useCallback(
    async (st: StationObservation) => {
      const next = !st.isFavorite;
      setStationRecords((prev) => prev.map((r) => (r.id === st.id ? { ...r, isFavorite: next } : r)));
      const res = await fetch(`/api/stations/${st.id}/favorite`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isFavorite: next }),
      });
      if (!res.ok) {
        setStationRecords((prev) => prev.map((r) => (r.id === st.id ? { ...r, isFavorite: !next } : r)));
        pushToast('更新收藏状态失败', 'error');
        return;
      }
      pushToast(next ? `已将「${st.name}」加入重点关注` : `已取消关注「${st.name}」`, 'success');
    },
    [pushToast]
  );

  // Warning CRUD -> PostgreSQL
  const handleCreateWarning = useCallback(
    async (payload: {
      title: string;
      warningType: WarningType;
      severity: WarningSeverity;
      region: string;
      centerLat: number;
      centerLon: number;
      radiusDeg: number;
      description: string;
      guideline: string;
      validHours: number;
      status: WarningWorkflowStatus;
    }) => {
      const res = await fetch('/api/warnings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        pushToast(err.error || '发布预警失败', 'error');
        throw new Error(err.error || '发布预警失败');
      }
      const { warning } = await res.json();
      setWarnings((prev) => [warning, ...prev]);
      setLayers((prev) => ({ ...prev, warnings: { ...(prev.warnings ?? { opacity: 0.85 }), visible: true } }));
      setLeftOpen(true);
      setLeftTab('warnings');
      primaryMapRef.current?.flyTo(warning.centerLat, warning.centerLon, 5);
      pushToast(`已保存落区参考草稿：${warning.title}`, 'warning');
    },
    [pushToast]
  );

  const handleToggleWarningActive = useCallback(
    async (w: WeatherWarningRecord) => {
      const next = !w.active;
      const res = await fetch(`/api/warnings/${w.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: next }),
      });
      if (!res.ok) {
        pushToast('更新预警状态失败', 'error');
        return;
      }
      const { warning } = await res.json();
      setWarnings((prev) => prev.map((item) => (item.id === w.id ? warning : item)));
      pushToast(next ? `已重新启用「${w.title}」` : `已解除「${w.title}」`, 'info');
    },
    [pushToast]
  );

  const handleDeleteWarning = useCallback(
    async (id: number) => {
      const res = await fetch(`/api/warnings/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        pushToast('删除预警失败', 'error');
        return;
      }
      setWarnings((prev) => prev.filter((w) => w.id !== id));
      pushToast('已删除预警记录', 'info');
    },
    [pushToast]
  );

  // Forecast Bulletin CRUD -> PostgreSQL
  const handleCreateBulletin = useCallback(
    async (payload: {
      title: string;
      shiftType: '早间会商' | '午间订正' | '晚间领班' | '强天气加密';
      forecaster: string;
      severityLevel: '常规' | '关注' | '重要' | '重大';
      validPeriod: string;
      synopticSummary: string;
      keyRegions: string;
      conclusion: string;
      analysisId: number | null;
    }) => {
      const res = await fetch('/api/bulletins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        pushToast(err.error || '签发会商简报失败', 'error');
        throw new Error(err.error || '签发会商简报失败');
      }
      const { bulletin } = await res.json();
      setBulletins((prev) => [bulletin, ...prev]);
      pushToast(`会商简报「${bulletin.title}」已归档`, 'success');
    },
    [pushToast]
  );

  const handleDeleteBulletin = useCallback(
    async (id: number) => {
      const res = await fetch(`/api/bulletins/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        pushToast('删除简报失败', 'error');
        return;
      }
      setBulletins((prev) => prev.filter((b) => b.id !== id));
      pushToast('已删除会商简报', 'info');
    },
    [pushToast]
  );

  // Apply one-click MICAPS operational preset
  const handleApplyPreset = useCallback(
    (preset: ProductPreset) => {
      if (preset.id === 'typhoon-watch' && dataMode === 'live') {
        setDataMode('demo');
      }
      setPressureLevel(preset.level);
      setModel(preset.model);
      setShadedField(preset.shadedField);
      if (preset.basemap) setBasemap(preset.basemap);
      setLayers((prev) => {
        const next = { ...prev };
        for (const [id, cfg] of Object.entries(preset.layers)) {
          if (!cfg) continue;
          next[id] = {
            visible: cfg.visible,
            opacity: cfg.opacity ?? prev[id]?.opacity ?? 0.85,
          };
        }
        return next;
      });
      setActivePresetId(preset.id);
      setIsDirty(true);
      primaryMapRef.current?.flyTo(preset.center[0], preset.center[1], preset.zoom);
      pushToast(
        preset.id === 'typhoon-watch' && dataMode === 'live'
          ? `已切至演练模式并加载：${preset.name}`
          : `已切换业务产品：${preset.name}`,
        'info'
      );
    },
    [dataMode, pushToast]
  );

  const pickDefaultStation = useCallback(
    () => selectedStation ?? stations.find((s) => s.id === '57494') ?? stations.find((s) => s.id === '54511') ?? stations[0],
    [selectedStation, stations]
  );

  const handleOpenSkewTDefault = useCallback(() => {
    const t = pickDefaultStation();
    if (t) setSkewTStationId(t.id);
  }, [pickDefaultStation]);

  const handleOpenTimeHeightDefault = useCallback(() => {
    const t = pickDefaultStation();
    if (t) setTimeHeightStationId(t.id);
  }, [pickDefaultStation]);

  const handleOpenMultiModelDefault = useCallback(() => {
    const t = pickDefaultStation();
    if (t) setMultiModelStationId(t.id);
  }, [pickDefaultStation]);

  // Smart Grid Brush stroke handler
  const handleGridBrushStroke = useCallback(
    (lat: number, lon: number, isStart: boolean) => {
      if (!hasEditableGrid) return;
      setGridOverrides((prev) => {
        const cur =
          prev[activeEditKey] ??
          createEditableBaseline({
            key: activeEditKey,
            model,
            level: pressureLevel,
            field: editField,
            timeIdx: effectiveMode === 'live' ? liveTimeIdx : forecastHour,
            hour: forecastHour,
            liveGrid: rawActiveLiveGrid,
            liveSfc: rawActiveLiveSurface,
            useLive: effectiveMode === 'live',
          });
        if (isStart) {
          setGridUndoStack((u) => ({ ...u, [activeEditKey]: [...(u[activeEditKey] ?? []).slice(-19), cur] }));
        }
        const updated = applyGridBrush(cur, lat, lon, brushRadiusKm, editOp, brushValue);
        return { ...prev, [activeEditKey]: updated };
      });
    },
    [activeEditKey, hasEditableGrid, model, pressureLevel, editField, effectiveMode, liveTimeIdx, forecastHour, rawActiveLiveGrid, rawActiveLiveSurface, brushRadiusKm, editOp, brushValue]
  );

  const handleSaveGridEditToDb = useCallback(
    async (status: 'draft' | 'submitted', title: string, notes: string) => {
      if (!activeGridEditObj) return;
      const rep = checkGridConsistency(activeGridEditObj);
      const res = await fetch('/api/grid-edits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          forecaster: analysisAnalyst || '值班预报员',
          status,
          model: activeGridEditObj.model,
          level: activeGridEditObj.level,
          field: activeGridEditObj.field,
          validTime: validTimeIso ?? `${baseDate}T00:00`,
          forecastHour,
          lats: activeGridEditObj.lats,
          lons: activeGridEditObj.lons,
          values: activeGridEditObj.values,
          baseline: activeGridEditObj.baseline,
          editedCells: rep.editedCells,
          minDelta: rep.minDelta,
          maxDelta: rep.maxDelta,
          notes,
        }),
      });
      if (!res.ok) {
        pushToast('保存格点订正记录失败', 'error');
        return;
      }
      const { gridEdit } = await res.json();
      setSavedGridEdits((prev) => [gridEdit, ...prev]);
      pushToast(status === 'submitted' ? `格点订正「${title}」已提交入库` : `已暂存格点订正草稿`, 'success');
    },
    [activeGridEditObj, analysisAnalyst, baseDate, forecastHour, pushToast, validTimeIso]
  );

  const handleDeleteGridEdit = useCallback(
    async (id: number) => {
      const res = await fetch(`/api/grid-edits/${id}`, { method: 'DELETE' });
      if (!res.ok) return;
      setSavedGridEdits((prev) => prev.filter((g) => g.id !== id));
      pushToast('已删除格点订正记录', 'info');
    },
    [pushToast]
  );

  // MICAPS Diamond file import/export handlers
  const handleImportMicaps = useCallback(
    (res: ParsedMicapsResult) => {
      if (res.type === 'grid') {
        setCustomGrid(res.grid);
        setLayers((prev) => ({ ...prev, 'custom-layer': { ...(prev['custom-layer'] ?? { opacity: 0.72 }), visible: true } }));
        pushToast(`已加载格点图层：${res.grid.title} (${res.grid.sourceFormat})`, 'success');
      } else if (res.type === 'points') {
        setCustomPointLayer(res.layer);
        setLayers((prev) => ({ ...prev, 'custom-layer': { ...(prev['custom-layer'] ?? { opacity: 0.9 }), visible: true } }));
        pushToast(`已加载站点图层：${res.layer.title} (${res.layer.sourceFormat})`, 'success');
      } else {
        commitAnnotations([...annotations, ...res.annotations], annotations);
        setLayers((prev) => ({ ...prev, 'user-annotations': { ...(prev['user-annotations'] ?? { opacity: 1 }), visible: true } }));
        pushToast(`已导入矢量图形：${res.summary}`, 'success');
      }
    },
    [annotations, commitAnnotations, pushToast]
  );

  const handleExportD1 = useCallback(() => {
    const txt = exportDiamond1(stations, `${model}_surface_obs`, validTimeIso ?? baseDate);
    downloadTextFile(`MICAPS_D1_${model}_${baseDate}_${String(forecastHour).padStart(2, '0')}h.000`, txt);
    pushToast('已导出 MICAPS Diamond 1 地面填图文件', 'success');
  }, [baseDate, forecastHour, model, pushToast, stations, validTimeIso]);

  const handleExportD4 = useCallback(() => {
    const baseObj =
      activeGridEditObj ??
      createEditableBaseline({
        key: 'export',
        model,
        level: pressureLevel,
        field: shadedField === 'temp' ? 'temp' : shadedField === 'wind' ? 'wind' : shadedField === 'rh' ? 'rh' : shadedField === 'precip' ? 'precip' : 'primary',
        timeIdx: liveTimeIdx,
        hour: forecastHour,
        liveGrid: activeLiveGrid,
        liveSfc: activeLiveSurface,
        useLive: effectiveMode === 'live',
      });
    const txt = exportDiamond4({
      title: `${model}_${pressureLevel}_${baseObj.field}`,
      validTimeIso: validTimeIso ?? baseDate,
      forecastHour,
      level: pressureLevel,
      lats: baseObj.lats,
      lons: baseObj.lons,
      values: baseObj.values,
    });
    downloadTextFile(`MICAPS_D4_${model}_${pressureLevel}_${baseObj.field}_${String(forecastHour).padStart(2, '0')}h.000`, txt);
    pushToast('已导出 MICAPS Diamond 4 规则格点场文件', 'success');
  }, [activeGridEditObj, activeLiveGrid, activeLiveSurface, baseDate, effectiveMode, forecastHour, liveTimeIdx, model, pressureLevel, pushToast, shadedField, validTimeIso]);

  const handleExportD14 = useCallback(() => {
    const txt = exportDiamond14(annotations, analysisTitle, validTimeIso ?? baseDate, forecastHour);
    downloadTextFile(`MICAPS_D14_${baseDate}_${String(forecastHour).padStart(2, '0')}h.000`, txt);
    pushToast('已导出 MICAPS Diamond 14 交互分析图形', 'success');
  }, [analysisTitle, annotations, baseDate, forecastHour, pushToast, validTimeIso]);

  const handleExportGeoJson = useCallback(() => {
    const txt = exportAnnotationsGeoJson(annotations);
    downloadTextFile(`MICAPS_vectors_${baseDate}.geojson`, txt, 'application/geo+json;charset=utf-8');
    pushToast('已导出 GeoJSON 矢量文件', 'success');
  }, [annotations, baseDate, pushToast]);

  const handleRunCressman = useCallback(
    (field: 'temperature' | 'pressure' | 'windSpeed' | 'rh' | 'precipitation3h', radii: number[]) => {
      const units = { temperature: '℃', pressure: 'hPa', windSpeed: 'm/s', rh: '%', precipitation3h: 'mm' };
      const labels = { temperature: '气温', pressure: '海平面气压', windSpeed: '10m风速', rh: '相对湿度', precipitation3h: '3h降水' };
      const grid = runCressmanObjectiveAnalysis(
        stations.map((s) => ({ lat: s.lat, lon: s.lon, value: s[field] })),
        { title: `Cressman_${labels[field]}分析`, unit: units[field], radiiDeg: radii }
      );
      setCustomGrid(grid);
      setLayers((prev) => ({ ...prev, 'custom-layer': { ...(prev['custom-layer'] ?? { opacity: 0.72 }), visible: true } }));
      pushToast(`Cressman 客观分析完成：${labels[field]} (${stations.length}站 → ${grid.lons.length}×${grid.lats.length}格点)`, 'success');
    },
    [pushToast, stations]
  );

  const handleMoveLayer = useCallback((id: string, dir: -1 | 1) => {
    setLayerOrder((prev) => {
      const list = prev.includes(id) ? [...prev] : [...prev, id];
      const idx = list.indexOf(id);
      const target = idx + dir;
      if (target < 0 || target >= list.length) return prev;
      [list[idx], list[target]] = [list[target], list[idx]];
      return list;
    });
    setIsDirty(true);
  }, []);

  const handleAutoDraftBulletin = useCallback(() => {
    const vtObj =
      effectiveMode === 'live' && validTimeIso
        ? formatIsoValidTimes(validTimeIso, forecastHour)
        : formatValidTimes(baseDate, forecastHour);
    const sortedT = [...stations].sort((a, b) => b.temperature - a.temperature);
    const hot = sortedT[0];
    const cold = sortedT[sortedT.length - 1];
    const windy = [...stations].sort((a, b) => b.windSpeed - a.windSpeed)[0];
    const lowP = [...stations].sort((a, b) => a.pressure - b.pressure)[0];
    const highP = [...stations].sort((a, b) => b.pressure - a.pressure)[0];
    const rainy = stations.filter((s) => s.precipitation3h >= 0.2).sort((a, b) => b.precipitation3h - a.precipitation3h);
    const rainyProvs = Array.from(new Set(rainy.slice(0, 6).map((s) => s.province))).join('、') || '暂无大范围明显降水';
    const editedTotal = Object.values(gridOverrides).reduce((acc, g) => acc + g.editedCount, 0);

    return {
      title: `天气会商参考纪要（${vtObj.bt} BT · ${sourceLabel}）`,
      validPeriod: `${vtObj.bt} BT 起未来 24～48 小时`,
      keyRegions: rainy.length > 0 ? rainyProvs : `${cold?.province ?? '北方'}低温区、${windy?.province ?? '沿海'}大风区`,
      synopticSummary: `基于 ${vtObj.bt} BT ${effectiveMode === 'live' ? sourceLabel + '实时数据' : '演练基准场'}分析（全国 ${stations.length} 站）：海平面气压场整体介于 ${lowP?.pressure.toFixed(1) ?? '--'} hPa（${lowP?.name ?? '--'}）至 ${highP?.pressure.toFixed(1) ?? '--'} hPa（${highP?.name ?? '--'}）。全国气温分布：最高 ${hot?.name ?? '--'} ${hot?.temperature.toFixed(1) ?? '--'}℃，最低 ${cold?.name ?? '--'} ${cold?.temperature.toFixed(1) ?? '--'}℃；最大风速出现在 ${windy?.name ?? '--'}（${windy?.windSpeed.toFixed(1) ?? '--'} m/s）。当前有 ${rainy.length} 个参考站监测到 3 小时降水（主要分布于${rainyProvs}${rainy[0] ? `，最大 ${rainy[0].name} ${rainy[0].precipitation3h.toFixed(1)} mm` : ''}）。`,
      conclusion: `1. 建议结合 500hPa 槽脊与 850hPa 风场/水汽通量配置，持续关注${rainy.length > 0 ? rainyProvs + '降水演变' : '冷空气扩散降温及局部大风影响'}。\n2. 当前图面已保存 ${annotations.length} 项人工天气系统/落区标注${editedTotal > 0 ? `，完成 ${editedTotal} 个智能网格节点主观订正` : ''}。\n3. 本纪要由 MICAPS-Web 模板基于实况/模式自动起草，正式业务预警与对外发布请经值班首席审核并通过专用发布系统执行。`,
    };
  }, [annotations.length, baseDate, effectiveMode, forecastHour, gridOverrides, sourceLabel, stations, validTimeIso]);

  const handleFocusTyphoon = useCallback(() => {
    if (dataMode === 'live') {
      setDataMode('demo');
      pushToast('已切换至演练模式以展示 2502 号台风“珊瑚”路径与概率圈', 'info');
    }
    const ty = getTyphoonCenter(forecastHour, model);
    setLayers((prev) => ({ ...prev, typhoon: { ...(prev.typhoon ?? { opacity: 0.95 }), visible: true } }));
    primaryMapRef.current?.flyTo(ty.lat + 1.5, ty.lon - 1.2, 5);
  }, [dataMode, forecastHour, model, pushToast]);

  const handleManualRefresh = useCallback(() => {
    if (dataMode !== 'live') {
      setDataMode('live');
      pushToast('已切换至实时数据模式，正在拉取最新气象报文...', 'info');
      return;
    }
    void syncLiveWeather({ force: !webMode, silent: false });
  }, [dataMode, pushToast, syncLiveWeather, webMode]);

  // Unified menu command router
  const handleExportGridCsv = useCallback(() => {
    const gridTimeIdx = findLiveTimeIndex(rawActiveLiveGrid?.times, forecastHour);
    const gridTime = rawActiveLiveGrid?.times[gridTimeIdx];
    if (dataMode !== 'live' || !rawActiveLiveGrid || !gridTime) {
      pushToast('当前没有实时格点场可导出', 'warning');
      return;
    }
    const stamp = gridTime.replace(/[^0-9]/g, '');
    downloadCsv(`grid_${rawActiveLiveGrid.model}_${rawActiveLiveGrid.level}_${stamp}.csv`, gridToRows(rawActiveLiveGrid, gridTimeIdx));
    pushToast('已导出原始实时格点 CSV（不含订正）', 'success');
  }, [dataMode, rawActiveLiveGrid, forecastHour, pushToast]);

  const handleExportStationsCsv = useCallback(() => {
    if (!stations.length) {
      pushToast('当前没有可导出的站点数据', 'warning');
      return;
    }
    const source = effectiveMode === 'live' ? 'model' : 'demo';
    const time = source === 'model' ? (activeLiveStations?.times[liveTimeIdx] ?? '') : `${baseDate} +${forecastHour}h`;
    downloadCsv(`stations_${source}_${model}_${pressureLevel}_${forecastHour}h.csv`, stationsToRows(stations, time, source));
    pushToast(`已导出 ${stations.length} 站 CSV（${source === 'model' ? '模式站点值' : '演示数据'}，非独立实测）`, 'success');
  }, [stations, effectiveMode, model, pressureLevel, activeLiveStations, liveTimeIdx, baseDate, forecastHour, pushToast]);

  const handleCommand = useCallback(
    (cmd: string) => {
      if (cmd.startsWith('preset-')) {
        const pid = cmd.replace('preset-', '');
        const found = PRODUCT_PRESETS.find((p) => p.id === pid);
        if (found) handleApplyPreset(found);
        return;
      }
      if (cmd.startsWith('tool-')) {
        const t = cmd.replace('tool-', '') as MapTool;
        setActiveTool(t);
        if (t === 'grid-edit') {
          setShadedField(editField === 'primary' ? 'pressure_height' : editField);
          setLayers((prev) => ({ ...prev, 'shaded-field': { ...(prev['shaded-field'] ?? { opacity: 0.45 }), visible: true } }));
        }
        return;
      }
      if (cmd.startsWith('region-')) {
        const rid = cmd.replace('region-', '');
        const r = REGION_PRESETS.find((x) => x.id === rid);
        if (r) {
          primaryMapRef.current?.flyTo(r.center[0], r.center[1], r.zoom);
          pushToast(`已定位区域：${r.label}`, 'info');
        }
        return;
      }
      if (cmd.startsWith('diag-')) {
        const df = cmd.replace('diag-', '') as ShadedField;
        setShadedField(df);
        setLayers((prev) => ({ ...prev, 'shaded-field': { ...(prev['shaded-field'] ?? { opacity: 0.56 }), visible: true } }));
        pushToast(`已计算并叠加物理量诊断场`, 'info');
        return;
      }
      switch (cmd) {
        case 'open-micaps-io':
          setMicapsIOOpen(true);
          break;
        case 'export-d1':
          handleExportD1();
          break;
        case 'export-d4':
          handleExportD4();
          break;
        case 'export-grid-csv':
          handleExportGridCsv();
          break;
        case 'export-station-csv':
          handleExportStationsCsv();
          break;
        case 'open-operations':
          window.open('/operations', '_blank', 'noopener,noreferrer');
          break;
        case 'open-cloud-radar': {
          changeBaseWeather({...baseWeather,field:'clouds'});
          setLeftOpen(true);
          setLeftTab('layers');
          break;
        }
        case 'open-wind':
          window.open('/typhoon/wind', '_blank', 'noopener,noreferrer');
          break;
        case 'open-fpai':
          window.open('/typhoon', '_blank', 'noopener,noreferrer');
          break;
        case 'export-d14':
          handleExportD14();
          break;
        case 'layout-single':
          setViewLayout('single');
          break;
        case 'layout-dual':
          setViewLayout('dual');
          break;
        case 'layout-quad':
          setViewLayout('quad');
          break;
        case 'open-style-modal':
          setStyleModalOpen(true);
          break;
        case 'open-time-height':
          handleOpenTimeHeightDefault();
          break;
        case 'open-multi-model':
          handleOpenMultiModelDefault();
          break;
        case 'open-console':
          setConsoleOpen(true);
          break;
        case 'new-analysis':
          setActiveAnalysisId(null);
          setAnalysisTitle(`天气综合分析_${baseDate}_${String((8 + forecastHour) % 24).padStart(2, '0')}BT`);
          setAnalysisDesc('');
          commitAnnotations([], annotations);
          setIsDirty(true);
          pushToast('已新建空白分析画布', 'info');
          break;
        case 'open-analyses':
          setLeftOpen(true);
          setLeftTab('analyses');
          break;
        case 'save-analysis':
          void handleSave();
          break;
        case 'save-as-analysis':
          setSaveAsOpen(true);
          break;
        case 'refresh-live':
          handleManualRefresh();
          break;
        case 'toggle-data-mode':
          setDataMode((m) => {
            const next = m === 'live' ? 'demo' : 'live';
            pushToast(next === 'live' ? '已切换至实时气象数据模式' : '已切换至教学演练模拟模式', 'info');
            return next;
          });
          break;
        case 'export-png':
          primaryMapRef.current?.exportPng(analysisTitle);
          pushToast('正在导出高清天气图 PNG...', 'success');
          break;
        case 'undo':
          handleUndo();
          break;
        case 'redo':
          handleRedo();
          break;
        case 'clear-annotations':
          handleClearAnnotations();
          break;
        case 'zoom-in':
          primaryMapRef.current?.zoomIn();
          break;
        case 'zoom-out':
          primaryMapRef.current?.zoomOut();
          break;
        case 'reset-home':
          primaryMapRef.current?.flyTo(33.8, 111.5, 4);
          break;
        case 'box-zoom':
          setActiveTool('box-zoom');
          break;
        case 'toggle-split':
          setViewLayout((v) => (v === 'dual' ? 'single' : 'dual'));
          break;
        case 'toggle-left':
          setLeftOpen((v) => !v);
          break;
        case 'toggle-right':
          setRightOpen((v) => !v);
          break;
        case 'toggle-play':
          setIsPlaying((v) => !v);
          break;
        case 'clear-overlays':
          setLayers((prev) => {
            const next: LayerStateMap = {};
            for (const key of Object.keys(prev)) {
              next[key] = {
                ...prev[key],
                visible: key === 'base-map' || key === 'coastline' || key === 'grid-lines',
              };
            }
            return next;
          });
          setActivePresetId(null);
          setIsDirty(true);
          pushToast('已清除气象要素叠加层', 'info');
          break;
        case 'open-skewt':
          handleOpenSkewTDefault();
          break;
        case 'default-cross-section':
          setCrossSection({ start: [46.0, 108.0], end: [20.0, 118.0] });
          setCrossSectionOpen(true);
          break;
        case 'open-warning-modal':
          setWarningModalOpen(true);
          break;
        case 'open-bulletin-modal':
          setBulletinModalOpen(true);
          break;
        case 'focus-warnings-tab':
          setLeftOpen(true);
          setLeftTab('warnings');
          break;
        case 'focus-typhoon':
          handleFocusTyphoon();
          break;
        case 'open-account':
          if (webMode) router.push('/account');
          break;
        case 'open-legal':
          router.push('/legal');
          break;
        case 'open-help':
          setHelpOpen(true);
          break;
      }
    },
    [
      router, baseWeather, changeBaseWeather, editField, handleManualRefresh, handleOpenMultiModelDefault, handleOpenTimeHeightDefault,
      analysisTitle,
      annotations,
      baseDate,
      commitAnnotations,
      forecastHour,
      handleApplyPreset,
      handleClearAnnotations,
      handleExportD1,
      handleExportD4,
      handleExportD14,
      handleExportGridCsv,
      handleExportStationsCsv,
      handleFocusTyphoon,
      handleOpenSkewTDefault,
      handleRedo,
      handleSave,
      handleUndo,
      pushToast,
      webMode,
    ]
  );

  // Global workstation keyboard shortcuts
  useEffect(() => {
    if (helpOpen || warningModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 's') {
        e.preventDefault();
        void handleSave();
      } else if (mod && key === 'e') {
        e.preventDefault();
        primaryMapRef.current?.exportPng(analysisTitle);
        pushToast('正在导出高清天气图 PNG...', 'success');
      } else if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      } else if (!mod && e.key === ' ') {
        e.preventDefault();
        setIsPlaying((v) => !v);
      } else if (!mod && key === 'h') {
        primaryMapRef.current?.flyTo(33.8, 111.5, 4);
      } else if (!mod && key === 't') {
        handleOpenSkewTDefault();
      } else if (!mod && key === 'x') {
        setActiveTool((cur) => (cur === 'cross-section' ? 'pan' : 'cross-section'));
      } else if (!mod && key === 's') {
        setViewLayout((v) => (v === 'dual' ? 'single' : 'dual'));
      } else if (!mod && key === 'g') {
        setActiveTool((cur) => (cur === 'grid-edit' ? 'pan' : 'grid-edit'));
      } else if (!mod && key === 'm') {
        handleOpenMultiModelDefault();
      } else if (!mod && key === 'r') {
        e.preventDefault();
        handleManualRefresh();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [analysisTitle, handleManualRefresh, handleOpenMultiModelDefault, handleOpenSkewTDefault, handleRedo, handleSave, handleUndo, helpOpen, pushToast, warningModalOpen]);

  const handleViewChange = useCallback(
    (view: { lat: number; lon: number; zoom: number; source: string }) => {
      if (view.source === 'primary') {
        setWeatherCenter({lat:view.lat,lon:wrapLongitude(view.lon)});
        setZoom(view.zoom);
        const next = monitoringRegion(view.lat, wrapLongitude(view.lon));
        if (next !== gridRegionRef.current) {
          gridRegionRef.current = next;
          liveGridsRef.current = {};
          setLiveGridsByKey({});
          setGridRegion(next);
        }
      }
      if (viewLayout !== 'single') {
        syncSeqRef.current += 1;
        setSyncView({ ...view, seq: syncSeqRef.current });
      }
    },
    [viewLayout]
  );

  const vt =
    effectiveMode === 'live' && validTimeIso
      ? formatIsoValidTimes(validTimeIso, forecastHour)
      : formatValidTimes(baseDate, forecastHour);
  const rightVt =
    effectiveMode === 'live' && rightValidTimeIso
      ? formatIsoValidTimes(rightValidTimeIso, rightHour)
      : formatValidTimes(baseDate, rightHour);
  const levelInfo = PRESSURE_LEVELS.find((l) => l.id === pressureLevel);
  const isLight = Boolean(BASEMAP_OPTIONS.find((b) => b.id === basemap)?.isLight);
  const activeWarningCount = warnings.filter((w) => w.active).length;

  // Derived layers for split-pane comparison right viewport
  const rightLayers = useMemo<LayerStateMap>(
    () => ({
      ...layers,
      'shaded-field': { visible: rightShaded !== 'none', opacity: 0.44 },
      'radar-cref': { visible: rightLevel === 'surface' && Boolean(layers['radar-cref']?.visible), opacity: 0.65 },
      streamlines: { visible: rightLevel !== 'surface', opacity: 0.55 },
    }),
    [layers, rightLevel, rightShaded]
  );

  return (
    <GridProvider><div className="idv-shell h-screen w-screen flex flex-col overflow-hidden bg-[var(--micaps-void)] text-[var(--micaps-text)]">
      {/* Row 1: Top workstation menu bar */}
      <MenuBar
        webMode={webMode}
        analysisTitle={analysisTitle}
        isDirty={isDirty}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        viewLayout={viewLayout}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        stations={stations}
        onCommand={handleCommand}
        onStationPick={(st) => {
          setSelectedStationId(st.id);
          setRightOpen(true);
          primaryMapRef.current?.flyTo(st.lat, st.lon, Math.max(5, zoom));
        }}
        dataMode={dataMode}
        onDataModeChange={(m) => {
          setDataMode(m);
          pushToast(m === 'live' ? '已切换至实时气象数据流 (Open-Meteo + RainViewer)' : '已切换至江淮气旋 + 台风演练模式', 'info');
        }}
        syncStatus={syncStatus}
        lastUpdatedAt={lastUpdatedAt}
        sourceLabel={sourceLabel}
        autoRefreshSec={autoRefreshSec}
        onAutoRefreshChange={(sec) => {
          setAutoRefreshSec(sec);
          pushToast(sec === 0 ? '已切换为仅手动刷新' : `已设置每 ${sec / 60} 分钟自动轮询刷新`, 'info');
        }}
        countdownSec={countdownSec}
        onManualRefresh={handleManualRefresh}
        recordSync={recordSync}
        radarFrameTime={latestRadarFrame?.time ?? null}
      />

      {/* Row 2: Vector synoptic toolbar */}
      <ToolBar
        activeTool={activeTool}
        onToolChange={(t) => {
          setActiveTool(t);
          if (t === 'grid-edit') {
            setShadedField(editField === 'primary' ? 'pressure_height' : editField);
            setLayers((prev) => ({ ...prev, 'shaded-field': { ...(prev['shaded-field'] ?? { opacity: 0.45 }), visible: true } }));
          }
        }}
        onZoomIn={() => primaryMapRef.current?.zoomIn()}
        onZoomOut={() => primaryMapRef.current?.zoomOut()}
        onHome={() => primaryMapRef.current?.flyTo(33.8, 111.5, 4)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        viewLayout={viewLayout}
        onViewLayoutChange={setViewLayout}
        onOpenSkewT={handleOpenSkewTDefault}
        onOpenMultiModel={handleOpenMultiModelDefault}
        onOpenMicapsIO={() => setMicapsIOOpen(true)}
        onOpenConsole={() => setConsoleOpen(true)}
        onOpenWarnings={() => {
          setLeftOpen(true);
          setLeftTab('warnings');
        }}
        activeWarningCount={activeWarningCount}
        onOpenBulletins={() => setBulletinModalOpen(true)}
        onSave={() => void handleSave()}
        isSaving={isSaving}
        isDirty={isDirty}
        onExportPng={() => {
          primaryMapRef.current?.exportPng(analysisTitle);
          pushToast('正在导出高清天气图 PNG...', 'success');
        }}
      />

      {/* Row 3: Atmospheric level, model, animation timeline & basemap bar */}
      <TimeControl
        dataMode={effectiveMode}
        liveTimes={liveTimes}
        pressureLevel={pressureLevel}
        onLevelChange={(lvl) => {
          setPressureLevel(lvl);
          setActivePresetId(null);
          setIsDirty(true);
        }}
        model={model}
        onModelChange={(m) => {
          setModel(m);
          setActivePresetId(null);
          setIsDirty(true);
        }}
        shadedField={shadedField}
        onShadedFieldChange={(f) => {
          setShadedField(f);
          setLayers((prev) => ({
            ...prev,
            'shaded-field': { ...(prev['shaded-field'] ?? { opacity: 0.52 }), visible: f !== 'none' },
          }));
          setActivePresetId(null);
          setIsDirty(true);
        }}
        precipAccumHours={styleConfig.precipAccumHours}
        onPrecipAccumChange={(h) => setStyleConfig((prev) => ({ ...prev, precipAccumHours: h }))}
        baseDate={baseDate}
        onBaseDateChange={(d) => {
          setBaseDate(d);
          setIsDirty(true);
        }}
        forecastHour={forecastHour}
        onForecastHourChange={(h) => {
          setForecastHour(h);
          setIsPlaying(false);
        }}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((v) => !v)}
        playSpeedMs={playSpeedMs}
        onCycleSpeed={() => setPlaySpeedMs((ms) => (ms <= 600 ? 1700 : ms <= 1100 ? 520 : 1050))}
        basemap={basemap}
        onBasemapChange={(b) => {
          setBasemap(b);
          setIsDirty(true);
        }}
      />

      {/* Row 4: Docked workspace body */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {leftOpen && (
          <LayerPanel
            activeTab={leftTab}
            baseWeather={baseWeather}
            onBaseWeatherChange={changeBaseWeather}
            onTabChange={setLeftTab}
            layers={layers}
            layerOrder={layerOrder}
            onMoveLayer={handleMoveLayer}
            onOpenStyleModal={() => setStyleModalOpen(true)}
            onOpenMicapsIO={() => setMicapsIOOpen(true)}
            onJumpRegion={(center, z, lbl) => {
              primaryMapRef.current?.flyTo(center[0], center[1], z);
              pushToast(`已定位区域：${lbl}`, 'info');
            }}
            customGrid={customGrid}
            customPointLayer={customPointLayer}
            onClearCustomGrid={() => setCustomGrid(null)}
            onClearCustomPoints={() => setCustomPointLayer(null)}
            onToggleLayer={(id) => {
              setLayers((prev) => ({
                ...prev,
                [id]: { ...(prev[id] ?? { opacity: 0.9 }), visible: !prev[id]?.visible },
              }));
              setActivePresetId(null);
              setIsDirty(true);
            }}
            onOpacityChange={(id, opacity) => {
              setLayers((prev) => ({
                ...prev,
                [id]: { ...(prev[id] ?? { visible: true }), opacity },
              }));
              setIsDirty(true);
            }}
            onApplyPreset={handleApplyPreset}
            activePresetId={activePresetId}
            analyses={analyses}
            activeAnalysisId={activeAnalysisId}
            onLoadAnalysis={handleLoadAnalysis}
            onDeleteAnalysis={(id) => void handleDeleteAnalysis(id)}
            onOpenSaveAs={() => setSaveAsOpen(true)}
            annotations={annotations}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={(ann) => {
              setSelectedAnnotationId(ann.id);
              const pt = ann.points[0];
              if (pt) primaryMapRef.current?.flyTo(pt[0], pt[1], Math.max(5, zoom));
            }}
            onDeleteAnnotation={handleAnnotationDelete}
            onClearAnnotations={handleClearAnnotations}
            warnings={warnings}
            onToggleWarningActive={(w) => void handleToggleWarningActive(w)}
            onDeleteWarning={(id) => void handleDeleteWarning(id)}
            onFocusWarning={(w) => {
              setLayers((prev) => ({ ...prev, warnings: { ...(prev.warnings ?? { opacity: 0.85 }), visible: true } }));
              primaryMapRef.current?.flyTo(w.centerLat, w.centerLon, 5);
            }}
            onOpenCreateWarning={() => setWarningModalOpen(true)}
            onCloseDock={() => setLeftOpen(false)}
          />
        )}

        {/* Map viewport (single, dual-pane, or quad 2x2 synchronized) */}
        <main className={`flex-1 min-w-0 relative overflow-hidden ${viewLayout === 'quad' ? 'grid grid-cols-2 grid-rows-2' : 'flex'}`}>
          {/* Edge collapse toggle buttons */}
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            className="absolute left-0 top-1/2 -translate-y-1/2 z-[620] w-4 h-11 rounded-r bg-[#0d1424]/90 border border-l-0 border-[var(--micaps-border-strong)] flex items-center justify-center text-slate-400 hover:text-sky-300 hover:bg-[#16213b] cursor-pointer"
            title={leftOpen ? '收起左侧面板' : '展开左侧面板'}
          >
            {leftOpen ? <PanelLeftClose className="w-3 h-3" /> : <PanelLeftOpen className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            className="absolute right-0 top-1/2 -translate-y-1/2 z-[620] w-4 h-11 rounded-l bg-[#0d1424]/90 border border-r-0 border-[var(--micaps-border-strong)] flex items-center justify-center text-slate-400 hover:text-sky-300 hover:bg-[#16213b] cursor-pointer"
            title={rightOpen ? '收起右侧面板' : '展开右侧面板'}
          >
            {rightOpen ? <PanelRightClose className="w-3 h-3" /> : <PanelRightOpen className="w-3 h-3" />}
          </button>

          {/* Primary Map Pane */}
          <div
            className={`relative ${
              viewLayout === 'quad'
                ? 'w-full h-full border-r border-b border-sky-500/50'
                : viewLayout === 'dual'
                  ? 'w-1/2 h-full border-r-2 border-sky-500/60'
                  : 'w-full h-full'
            }`}
          >
            <WeatherMap
              paneId="primary"
              onReady={(h) => {
                primaryMapRef.current = h;
              }}
              syncView={syncView}
              onViewChange={handleViewChange}
              baseDate={baseDate}
              forecastHour={forecastHour}
              pressureLevel={pressureLevel}
              model={model}
              shadedField={shadedField}
              basemap={basemap}
              layers={layers}
              stations={stations}
              selectedStationId={selectedStationId}
              onStationSelect={(st) => {
                setSelectedStationId(st ? st.id : null);
                if (st) setRightOpen(true);
              }}
              annotations={annotations}
              selectedAnnotationId={selectedAnnotationId}
              onAnnotationAdd={handleAnnotationAdd}
              onAnnotationDelete={handleAnnotationDelete}
              onAnnotationSelect={setSelectedAnnotationId}
              warnings={warnings}
              activeTool={activeTool}
              onToolReset={() => setActiveTool('pan')}
              onTelemetryChange={setTelemetry}
              activeCrossSection={crossSection}
              onCrossSectionComplete={(line) => {
                setCrossSection(line);
                setCrossSectionOpen(true);
              }}
              dataMode={effectiveMode}
              liveGrid={activeLiveGrid}
              liveSurfaceGrid={activeLiveSurface}
              liveCompareGfs={liveCompareGfs}
              liveCompareEcmwf={liveCompareEcmwf}
              liveCompareGrapes={liveCompareGrapes}
              liveSurfaceGfs={liveSurfaceGfs}
              liveSurfaceEcmwf={liveSurfaceEcmwf}
              liveSurfaceGrapes={liveSurfaceGrapes}
              liveOverlayWindGrid={liveOverlayWindGrid}
              liveTimeIdx={liveTimeIdx}
              liveRadarTileUrl={liveRadarTileUrl}
              baseWeather={baseWeather}
              baseWeatherData={baseWeatherData}
              weatherCenter={weatherCenter}
              validTimeIso={validTimeIso}
              styleConfig={styleConfig}
              layerOrder={layerOrder}
              customGrid={customGrid}
              customPointLayer={customPointLayer}
              activeZoneCategory={activeZoneCategory}
              onZoneCategoryChange={setActiveZoneCategory}
              activeGridEdit={activeGridEditObj}
              brushRadiusKm={brushRadiusKm}
              onGridBrushStroke={handleGridBrushStroke}
              compactStamp={viewLayout !== 'single' ? `A · ${levelInfo?.short} · ${model} · ${vt.lead}` : undefined}
            />

            {/* Floating Smart Grid Forecast Editor HUD */}
            {activeTool === 'grid-edit' && activeGridEditObj && viewLayout === 'single' && (
              <GridEditPanel
                field={editField}
                onFieldChange={(f) => {
                  setEditField(f);
                  setShadedField(f === 'primary' ? 'pressure_height' : f);
                  setLayers((prev) => ({ ...prev, 'shaded-field': { ...(prev['shaded-field'] ?? { opacity: 0.45 }), visible: true } }));
                }}
                op={editOp}
                onOpChange={setEditOp}
                brushValue={brushValue}
                onBrushValueChange={setBrushValue}
                brushRadiusKm={brushRadiusKm}
                onBrushRadiusChange={setBrushRadiusKm}
                activeGrid={activeGridEditObj}
                canUndo={(gridUndoStack[activeEditKey]?.length ?? 0) > 0}
                onUndo={() => {
                  setGridUndoStack((u) => {
                    const stack = u[activeEditKey] ?? [];
                    if (stack.length === 0) return u;
                    const prev = stack[stack.length - 1];
                    setGridOverrides((o) => ({ ...o, [activeEditKey]: prev }));
                    return { ...u, [activeEditKey]: stack.slice(0, -1) };
                  });
                }}
                onReset={() => {
                  setGridOverrides((o) => {
                    const next = { ...o };
                    delete next[activeEditKey];
                    return next;
                  });
                  setGridUndoStack((u) => ({ ...u, [activeEditKey]: [] }));
                  pushToast('已还原当前格点底板', 'info');
                }}
                onSaveToDb={handleSaveGridEditToDb}
                onExportDiamond4={handleExportD4}
                savedEdits={savedGridEdits}
                onLoadSavedEdit={(rec) => {
                  const targetGrid = liveGridsByKey[`${rec.model}:${rec.level}`];
                  const savedTime = rec.validTime.replace(/Z$/, '').slice(0, 16);
                  const ti = effectiveMode === 'live' ? targetGrid?.times.findIndex(t => t.slice(0, 16) === savedTime) ?? -1 : rec.forecastHour;
                  if (ti < 0) {
                    pushToast('当前实时网格不包含订正的原有效时次；未套用到其他时次', 'warning');
                    return;
                  }
                  if (effectiveMode === 'live' && (!targetGrid || rec.lats.length !== targetGrid.lats.length || rec.lons.length !== targetGrid.lons.length || rec.lats.some((v, i) => v !== targetGrid.lats[i]) || rec.lons.some((v, i) => v !== targetGrid.lons[i]))) {
                    pushToast('请先切换到该订正的原区域，再加载订正', 'warning');
                    return;
                  }
                  setModel(rec.model);
                  setPressureLevel(rec.level);
                  setEditField(rec.field);
                  setForecastHour(effectiveMode === 'live' ? ti * 3 : rec.forecastHour);
                  setShadedField(rec.field === 'primary' ? 'pressure_height' : rec.field);
                  const k = `${effectiveMode}:${rec.model}:${rec.level}:${rec.field}:${effectiveMode === 'live' ? `${targetGrid?.times[ti]}:${gridRegion}` : ti}`;
                  setGridOverrides((prev) => ({
                    ...prev,
                    [k]: {
                      key: k,
                      model: rec.model,
                      level: rec.level,
                      field: rec.field,
                      timeIdx: ti,
                      lats: rec.lats,
                      lons: rec.lons,
                      baseline: rec.baseline,
                      values: rec.values,
                      editedCount: rec.editedCells,
                      updatedAt: rec.updatedAt,
                    },
                  }));
                  pushToast(`已加载格点订正：${rec.title}`, 'success');
                }}
                onDeleteSavedEdit={(id) => void handleDeleteGridEdit(id)}
                onClose={() => setActiveTool('pan')}
              />
            )}

            {/* Live RainViewer 13-frame radar playback scrubber */}
            {effectiveMode === 'live' &&
              viewLayout === 'single' &&
              forecastHour === 0 &&
              Boolean(layers['radar-cref']?.visible) &&
              radarFrameCount >= 2 &&
              !crossSection && (
                <div
                  data-hud-interactive="true"
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 z-[540] hud-glass rounded-full px-2.5 py-1 flex items-center gap-1.5 text-[10px] font-mono text-slate-200"
                >
                  <span className="text-emerald-300 font-sans font-semibold px-1">雷达回放</span>
                  <button
                    type="button"
                    onClick={() => {
                      setRadarPlaying(false);
                      setRadarFrameIndex((resolvedRadarIdx - 1 + radarFrameCount) % radarFrameCount);
                    }}
                    className="p-0.5 hover:text-white text-slate-400 cursor-pointer"
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRadarPlaying((v) => !v)}
                    className="p-0.5 text-emerald-300 hover:text-emerald-200 cursor-pointer"
                    title="播放 / 暂停实况雷达 13 帧回放"
                  >
                    {radarPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRadarPlaying(false);
                      setRadarFrameIndex((resolvedRadarIdx + 1) % radarFrameCount);
                    }}
                    className="p-0.5 hover:text-white text-slate-400 cursor-pointer"
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={radarFrameCount - 1}
                    value={resolvedRadarIdx}
                    onChange={(e) => {
                      setRadarPlaying(false);
                      setRadarFrameIndex(Number(e.target.value));
                    }}
                    className="micaps-range w-24"
                  />
                  <span className="text-amber-300 tabular-nums w-11 text-right">
                    {latestRadarFrame ? formatClockBt(latestRadarFrame.time).slice(0, 5) : '--:--'}
                  </span>
                </div>
              )}

            {/* Sleek syncing indicator when fetching an uncached live model/level */}
            {effectiveMode === 'live' && syncStatus === 'syncing' && (
              <div className="absolute top-3 left-14 z-[615] hud-glass rounded-full px-3 py-1 flex items-center gap-2 text-[11px] text-sky-200 font-mono">
                <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping" />
                <span>正在实时拉取 {sourceLabel} · {levelInfo?.short} 网格与 66 站报文...</span>
              </div>
            )}

            {/* Top-right synoptic chart stamp (single mode) */}
            {viewLayout === 'single' && (
              <div
                className={`absolute top-2.5 right-3 z-[520] rounded-md px-3 py-1.5 text-right pointer-events-none ${
                  isLight ? 'hud-glass-light' : 'hud-glass'
                }`}
              >
                <div className={`text-[11.5px] font-bold tracking-wide flex items-center justify-end gap-1.5 ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  <span
                    className={`px-1 py-[0.5px] rounded text-[9px] font-mono font-bold ${
                      effectiveMode === 'live'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                    }`}
                  >
                    {effectiveMode === 'live' ? 'LIVE' : 'DEMO'}
                  </span>
                  <span>东亚区域 · {levelInfo?.fieldLabel}</span>
                </div>
                <div className="text-[10px] font-mono tabular-nums mt-0.5 flex items-center justify-end gap-2">
                  <span className={isLight ? 'text-sky-700 font-semibold' : 'text-sky-300 font-semibold'}>
                    {effectiveMode === 'live' ? sourceLabel : model}
                  </span>
                  <span className={isLight ? 'text-amber-700 font-semibold' : 'text-amber-300 font-semibold'}>
                    {vt.bt} BT
                  </span>
                  <span className={isLight ? 'text-slate-500' : 'text-slate-400'}>({vt.lead})</span>
                </div>
              </div>
            )}

            {/* Collapsible synoptic legend (bottom-left above scale line) */}
            <div
              className={`absolute bottom-9 left-2.5 z-[520] rounded-md overflow-hidden text-[10px] ${
                isLight ? 'hud-glass-light' : 'hud-glass'
              }`}
            >
              <button
                type="button"
                onClick={() => setLegendOpen((v) => !v)}
                className="w-full px-2.5 py-1 flex items-center justify-between gap-4 font-semibold cursor-pointer"
              >
                <span className={`flex items-center gap-1 ${isLight ? 'text-slate-800' : 'text-amber-300'}`}>
                  <Info className="w-3 h-3" />
                  图例与填图说明
                </span>
                {legendOpen ? <ChevronDown className="w-3 h-3 opacity-70" /> : <ChevronUp className="w-3 h-3 opacity-70" />}
              </button>
              {legendOpen && (
                <div className="px-2.5 pb-2 pt-1 border-t border-slate-700/50 grid grid-cols-2 gap-x-3.5 gap-y-1 font-mono text-[9.5px]">
                  <span><b className="text-rose-400">TT</b> 气温(℃)</span>
                  <span><b className="text-cyan-400">{pressureLevel === 'surface' ? 'Td' : 'T-Td'}</b> {pressureLevel === 'surface' ? '露点(℃)' : '露点差'}</span>
                  <span><b>{pressureLevel === 'surface' ? 'PPP' : 'HHH'}</b> {pressureLevel === 'surface' ? '气压后三位' : '位势高度'}</span>
                  <span><b className="text-emerald-400">±pp</b> 3h变压</span>
                  <span className="flex items-center gap-1"><i className="w-3 h-0.5 bg-amber-400 inline-block" />588 副高线</span>
                  <span className="flex items-center gap-1"><i className="w-3 h-0.5 bg-purple-400 inline-block" />0℃ 冰冻线</span>
                  <span className="flex items-center gap-1"><i className="w-3 h-0.5 bg-sky-400 inline-block" />冷锋 / 高压</span>
                  <span className="flex items-center gap-1"><i className="w-3 h-0.5 bg-rose-400 inline-block" />暖锋 / 低压</span>
                </div>
              )}
            </div>

            {/* Active cross-section quick reopen pill */}
            {crossSection && !crossSectionOpen && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-[530] hud-glass rounded-full px-3 py-1 flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCrossSectionOpen(true)}
                  className="text-amber-300 hover:text-amber-200 font-medium cursor-pointer"
                >
                  重新打开 A–B 垂直剖面图
                </button>
                <button
                  type="button"
                  onClick={() => setCrossSection(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  title="清除剖面线"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Compass rose */}
            <div
              className={`absolute bottom-3 right-3 z-[520] w-9 h-9 rounded-full flex items-center justify-center pointer-events-none ${
                isLight ? 'hud-glass-light' : 'hud-glass'
              }`}
            >
              <svg viewBox="0 0 32 32" className="w-7 h-7">
                <polygon points="16,4 19,16 16,13.5 13,16" fill="#f87171" />
                <polygon points="16,28 19,16 16,18.5 13,16" fill="#64748b" />
                <text x="16" y="10.5" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#ffffff" fontFamily="monospace">
                  N
                </text>
              </svg>
            </div>
          </div>

          {/* Synchronized Comparison Pane (Dual Split View) */}
          {viewLayout === 'dual' && (
            <div className="relative w-1/2 h-full">
              <div className="absolute top-2.5 right-3 z-[610] hud-glass rounded-md px-2 py-1 flex items-center gap-1.5 text-[10.5px]">
                <select
                  className="micaps-select !h-[21px] !text-[10.5px] !px-1.5 font-mono"
                  value={rightLevel}
                  onChange={(e) => setRightLevel(e.target.value as PressureLevel)}
                >
                  {PRESSURE_LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>{l.short}</option>
                  ))}
                </select>
                <select
                  className="micaps-select !h-[21px] !text-[10.5px] !px-1.5"
                  value={rightModel}
                  onChange={(e) => setRightModel(e.target.value as NwpModel)}
                >
                  {NWP_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
                <select
                  className="micaps-select !h-[21px] !text-[10.5px] !px-1.5 font-mono"
                  value={rightHourDelta}
                  onChange={(e) => setRightHourDelta(Number(e.target.value))}
                >
                  <option value={0}>同时次</option>
                  <option value={6}>+6h</option>
                  <option value={12}>+12h</option>
                  <option value={24}>+24h</option>
                </select>
                <select
                  className="micaps-select !h-[21px] !text-[10.5px] !px-1.5"
                  value={rightShaded}
                  onChange={(e) => setRightShaded(e.target.value as ShadedField)}
                >
                  <option value="none">无色斑</option>
                  <option value="pressure_height">气压/高度</option>
                  <option value="temp">气温</option>
                  <option value="wind">风速</option>
                  <option value="rh">湿度</option>
                </select>
                <button
                  type="button"
                  onClick={() => setViewLayout('single')}
                  className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                  title="退出双屏对比"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <WeatherMap
                paneId="secondary"
                syncView={syncView}
                onViewChange={handleViewChange}
                baseDate={baseDate}
                forecastHour={rightHour}
                pressureLevel={rightLevel}
                model={rightModel}
                shadedField={rightShaded}
                basemap={basemap}
                layers={rightLayers}
                stations={rightStations}
                selectedStationId={selectedStationId}
                annotations={annotations}
                selectedAnnotationId={null}
                warnings={warnings}
                activeTool="pan"
                readOnly
                dataMode={effectiveMode}
                liveGrid={rightLiveGrid}
                liveSurfaceGrid={rightLiveSurface}
                liveTimeIdx={rightLiveTimeIdx}
                liveRadarTileUrl={liveRadarTileUrl}
                baseWeather={baseWeather}
                baseWeatherData={baseWeatherData}
                weatherCenter={weatherCenter}
                layerOrder={layerOrder}
                validTimeIso={rightValidTimeIso}
                compactStamp={`B · ${PRESSURE_LEVELS.find((l) => l.id === rightLevel)?.short} · ${rightModel} · ${rightVt.lead}`}
                styleConfig={styleConfig}
              />
            </div>
          )}

          {/* Synchronized Quad 2×2 Panes (B: ECMWF 850, C: ECMWF 500, D: CMA-GFS 500) */}
          {viewLayout === 'quad' &&
            (
              [
                { id: 'quad-b', tag: 'B · 850hPa · ECMWF (RH)', lvl: '850' as PressureLevel, mdl: 'ECMWF' as NwpModel, sh: 'rh' as ShadedField, border: 'border-b border-sky-500/50' },
                { id: 'quad-c', tag: 'C · 500hPa · ECMWF (位势)', lvl: '500' as PressureLevel, mdl: 'ECMWF' as NwpModel, sh: 'pressure_height' as ShadedField, border: 'border-r border-sky-500/50' },
                { id: 'quad-d', tag: 'D · 500hPa · CMA-GFS (位势)', lvl: '500' as PressureLevel, mdl: 'GRAPES' as NwpModel, sh: 'pressure_height' as ShadedField, border: '' },
              ] as const
            ).map((q) => (
              <div key={q.id} className={`relative w-full h-full ${q.border}`}>
                {q.id === 'quad-b' && (
                  <button
                    type="button"
                    onClick={() => setViewLayout('single')}
                    className="absolute top-2 right-2 z-[620] hud-glass px-2 py-0.5 rounded text-[10px] text-slate-200 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3 h-3" />退出四屏
                  </button>
                )}
                <WeatherMap
                  paneId={q.id}
                  syncView={syncView}
                  onViewChange={handleViewChange}
                  baseDate={baseDate}
                  forecastHour={forecastHour}
                  pressureLevel={q.lvl}
                  model={q.mdl}
                  shadedField={q.sh}
                  basemap={basemap}
                  layers={{
                    ...layers,
                    'station-model': { visible: false, opacity: 1 },
                    'shaded-field': { visible: true, opacity: 0.44 },
                    'radar-cref': { visible: false, opacity: 0.6 },
                    streamlines: { visible: q.lvl === '850', opacity: 0.55 },
                  }}
                  stations={[]}
                  selectedStationId={selectedStationId}
                  annotations={annotations}
                  selectedAnnotationId={null}
                  warnings={[]}
                  activeTool="pan"
                  readOnly
                  dataMode={effectiveMode}
                  liveGrid={liveGridsByKey[`${q.mdl}:${q.lvl}`] ?? null}
                  liveSurfaceGrid={liveGridsByKey[`${q.mdl}:surface`] ?? null}
                  liveTimeIdx={findLiveTimeIndex(liveGridsByKey[`${q.mdl}:${q.lvl}`]?.times,forecastHour)}
                  validTimeIso={liveGridsByKey[`${q.mdl}:${q.lvl}`]?.times[findLiveTimeIndex(liveGridsByKey[`${q.mdl}:${q.lvl}`]?.times,forecastHour)] ?? null}
                  baseWeather={baseWeather}
                  baseWeatherData={baseWeatherData}
                  weatherCenter={weatherCenter}
                  layerOrder={layerOrder}
                  liveRadarTileUrl={liveRadarTileUrl}
                  styleConfig={styleConfig}
                  compactStamp={`${q.tag} · ${vt.lead}`}
                />
              </div>
            ))}

          {/* Stacked toast notifications */}
          {toasts.length > 0 && (
            <div className="absolute bottom-4 right-14 z-[950] flex flex-col gap-1.5 pointer-events-none">
              {toasts.map((t) => (
                <div
                  key={t.id}
                  className={`hud-glass px-3 py-1.5 rounded-md text-[11.5px] flex items-center gap-2 border-l-2 ${
                    t.type === 'success'
                      ? 'border-l-emerald-400 text-emerald-100'
                      : t.type === 'warning'
                        ? 'border-l-amber-400 text-amber-100'
                        : t.type === 'error'
                          ? 'border-l-rose-400 text-rose-100'
                          : 'border-l-sky-400 text-slate-100'
                  }`}
                >
                  {t.text}
                </div>
              ))}
            </div>
          )}
        </main>

        {/* Right station dossier / overview inspector */}
        {rightOpen && (
          <InfoPanel
            dataMode={effectiveMode}
            syncStatus={syncStatus}
            sourceLabel={sourceLabel}
            lastUpdatedAt={lastUpdatedAt}
            radarFrameTime={latestRadarFrame?.time ?? null}
            validTimeIso={validTimeIso}
            liveStationsPayload={activeLiveStations}
            onManualRefresh={handleManualRefresh}
            onSwitchToDemo={() => {
              setDataMode('demo');
              pushToast('已切换至江淮气旋 + 台风演练模式', 'info');
            }}
            stations={stations}
            selectedStation={selectedStation}
            onSelectStation={(st) => {
              setSelectedStationId(st ? st.id : null);
              if (st) primaryMapRef.current?.flyTo(st.lat, st.lon, Math.max(5, zoom));
            }}
            onToggleFavorite={(st) => void handleToggleFavorite(st)}
            onOpenSkewT={(st) => setSkewTStationId(st.id)}
            onOpenTimeHeight={(st) => setTimeHeightStationId(st.id)}
            onOpenMultiModel={(st) => setMultiModelStationId(st.id)}
            onStartCrossSectionFrom={(st) => {
              setCrossSection({
                start: [Math.min(52, st.lat + 10), Math.max(76, st.lon - 3)],
                end: [Math.max(16, st.lat - 10), Math.min(136, st.lon + 3)],
              });
              setCrossSectionOpen(true);
            }}
            onFocusTyphoon={handleFocusTyphoon}
            baseDate={baseDate}
            forecastHour={forecastHour}
            pressureLevel={pressureLevel}
            model={model}
            shadedField={shadedField}
            styleConfig={styleConfig}
            customGrid={customGrid}
            showShaded={Boolean(layers['shaded-field']?.visible)}
            showRadar={Boolean(layers['radar-cref']?.visible)}
            latestBulletin={bulletins[0] ?? null}
            onOpenBulletins={() => setBulletinModalOpen(true)}
          />
        )}
      </div>

      {/* Row 5: Real-time telemetry status bar */}
      <StatusBar
        telemetry={telemetry}
        zoom={zoom}
        baseDate={baseDate}
        validTimeIso={validTimeIso}
        dataMode={effectiveMode}
        sourceLabel={sourceLabel}
        countdownSec={countdownSec}
        forecastHour={forecastHour}
        pressureLevel={pressureLevel}
        activeTool={activeTool}
        annotationCount={annotations.length}
        isDirty={isDirty}
      />

      {/* Diagnostic & operational modals */}
      {skewTStation && (
        <SkewTModal
          dataMode={effectiveMode}
          validTimeIso={validTimeIso}
          station={skewTStation}
          stations={stations}
          onChangeStation={(st) => {
            setSkewTStationId(st.id);
            setSelectedStationId(st.id);
          }}
          baseDate={baseDate}
          forecastHour={forecastHour}
          model={model}
          onClose={() => setSkewTStationId(null)}
        />
      )}

      {crossSection && crossSectionOpen && (
        <CrossSectionModal
          dataMode={effectiveMode}
          validTimeIso={validTimeIso}
          liveTimeIdx={liveTimeIdx}
          line={crossSection}
          baseDate={baseDate}
          forecastHour={forecastHour}
          model={model}
          onClose={() => setCrossSectionOpen(false)}
        />
      )}

      {saveAsOpen && (
        <SaveAnalysisModal
          defaultTitle={activeAnalysisId ? `${analysisTitle}（副本）` : analysisTitle}
          defaultAnalyst={analysisAnalyst}
          defaultDesc={analysisDesc}
          onConfirm={handleSaveAs}
          onClose={() => setSaveAsOpen(false)}
        />
      )}

      {warningModalOpen && (
        <WarningModal
          selectedStation={selectedStation}
          mapCenter={weatherCenter}
          onCreate={handleCreateWarning}
          onClose={() => setWarningModalOpen(false)}
        />
      )}

      {timeHeightStation && (
        <SkewTModal section forecastHour={forecastHour} validTimeIso={validTimeIso}
          dataMode={effectiveMode}
          station={timeHeightStation}
          stations={stations}
          onChangeStation={(st) => {
            setTimeHeightStationId(st.id);
            setSelectedStationId(st.id);
          }}
          baseDate={baseDate}
          model={model}
          onClose={() => setTimeHeightStationId(null)}
        />
      )}

      {multiModelStation && (
        <MultiModelModal
          dataMode={effectiveMode}
          station={multiModelStation}
          stationRecords={stationRecords}
          onChangeStationId={(id) => {
            setMultiModelStationId(id);
            setSelectedStationId(id);
          }}
          liveStationsByModel={liveStationsByModel}
          loading={syncStatus === 'syncing'}
          baseDate={baseDate}
          timeIdx={liveTimeIdx}
          forecastHour={forecastHour}
          onClose={() => setMultiModelStationId(null)}
        />
      )}

      {micapsIOOpen && (
        <MicapsIOModal
          onImportResult={handleImportMicaps}
          onExportDiamond1={handleExportD1}
          onExportDiamond4={handleExportD4}
          onExportDiamond14={handleExportD14}
          onExportGeoJson={handleExportGeoJson}
          customGrid={customGrid}
          customPointLayer={customPointLayer}
          onClearCustomGrid={() => setCustomGrid(null)}
          onClearCustomPoints={() => setCustomPointLayer(null)}
          onRunCressmanOnImported={(pl) => {
            const g = runCressmanObjectiveAnalysis(pl.points, {
              title: `Cressman_${pl.title}`,
              unit: pl.unit,
              radiiDeg: [10, 6, 3.5],
              stepDeg: 1,
            });
            setCustomGrid(g);
            pushToast(`已对「${pl.title}」执行 Cressman 客观分析插值`, 'success');
          }}
          annotationCount={annotations.length}
          onClose={() => setMicapsIOOpen(false)}
        />
      )}

      {styleModalOpen && (
        <StyleConfigModal
          config={styleConfig}
          onChange={setStyleConfig}
          onClose={() => setStyleModalOpen(false)}
        />
      )}

      {consoleOpen && (
        <MeteoInfoConsoleModal
          stations={stations}
          onRunCressman={handleRunCressman}
          onApplyDiagnosticField={(f) => {
            setShadedField(f);
            setLayers((prev) => ({ ...prev, 'shaded-field': { ...(prev['shaded-field'] ?? { opacity: 0.56 }), visible: true } }));
            pushToast('已执行网格物理量诊断并渲染色斑', 'success');
          }}
          onJumpStation={(st) => {
            setSelectedStationId(st.id);
            setRightOpen(true);
            primaryMapRef.current?.flyTo(st.lat, st.lon, 6);
          }}
          onClose={() => setConsoleOpen(false)}
        />
      )}

      {bulletinModalOpen && (
        <BulletinModal
          bulletins={bulletins}
          activeAnalysisId={activeAnalysisId}
          onCreate={handleCreateBulletin}
          onDelete={handleDeleteBulletin}
          onAutoDraft={handleAutoDraftBulletin}
          onClose={() => setBulletinModalOpen(false)}
        />
      )}

      {helpOpen && <HelpManualModal onClose={() => setHelpOpen(false)} />}
    </div></GridProvider>
  );
}
