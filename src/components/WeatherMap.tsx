'use client';

import { afterCommit } from '@/lib/afterCommit';
import { useLayoutEffect, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {useArchiveDisplay} from './useArchiveDisplay';
import L from 'leaflet';
import { Check, Undo2, X } from 'lucide-react';
import { computeDerivedAt, isDiagnosticField, makeRawPointReader } from '@/lib/diagnostics';
import {
  ANNOTATION_META,
  BASEMAP_OPTIONS,
  formatIsoValidTimes,
  formatValidTimes,
  PRESSURE_LEVELS,
  ZONE_CATEGORIES,
} from '@/lib/layers';
import { hitTestAnnotation, renderWeatherScene } from '@/lib/mapRenderer';
import type {
  AnnotationKind,
  BasemapType,
  CrossSectionLine,
  CursorTelemetry,
  CustomPointLayer,
  CustomScalarGrid,
  DataMode,
  GridEditOverride,
  LayerStateMap,
  LiveGridPayload,
  MapTool,
  NwpModel,
  PressureLevel,
  RenderStyleConfig,
  ShadedField,
  StationObservation,
  SynopticAnnotation,
  WeatherWarningRecord,
  ZoneCategory,
} from '@/lib/types';
import { sampleCursorTelemetry, sampleLiveCursorTelemetry } from '@/lib/weatherData';
import { drawBaseWeather } from '@/lib/baseWeatherRenderer';
import { satelliteTile } from '@/lib/weatherTiles';
import { fieldProbe,radarProbe,airportProbe } from '@/lib/weatherProbe';
import type { BaseWeatherOptions } from '@/lib/workstationFields';
import { WORKSTATION_FIELDS, type WorkstationField } from '@/lib/workstationFields';
import { WeatherFieldResource, type WeatherLayerData } from './WeatherFieldResource';
import type { useBaseWeather } from './useBaseWeather';

export interface WeatherMapHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  flyTo: (lat: number, lon: number, zoom?: number) => void;
  getView: () => { lat: number; lon: number; zoom: number };
  exportPng: (title: string) => void;
  cancelDraft: () => void;
}

interface WeatherMapProps {
  paneId?: string;
  onReady?: (handle: WeatherMapHandle | null) => void;
  initialCenter?: [number, number];
  initialZoom?: number;
  syncView?: { lat: number; lon: number; zoom: number; source: string; seq: number } | null;
  onViewChange?: (view: { lat: number; lon: number; zoom: number; source: string }) => void;
  baseDate: string;
  forecastHour: number;
  pressureLevel: PressureLevel;
  model: NwpModel;
  shadedField: ShadedField;
  basemap: BasemapType;
  layers: LayerStateMap;
  stations: StationObservation[];
  selectedStationId: string | null;
  onStationSelect?: (station: StationObservation | null) => void;
  annotations: SynopticAnnotation[];
  selectedAnnotationId: string | null;
  onAnnotationAdd?: (ann: SynopticAnnotation) => void;
  onAnnotationDelete?: (id: string) => void;
  onAnnotationSelect?: (id: string | null) => void;
  warnings: WeatherWarningRecord[];
  activeTool: MapTool;
  onToolReset?: () => void;
  onTelemetryChange?: (telemetry: CursorTelemetry | null) => void;
  onCrossSectionComplete?: (line: CrossSectionLine) => void;
  activeCrossSection?: CrossSectionLine | null;
  onMeasureClear?: () => void;
  readOnly?: boolean;
  compactStamp?: string;
  dataMode?: DataMode;
  liveGrid?: LiveGridPayload | null;
  liveSurfaceGrid?: LiveGridPayload | null;
  liveCompareGfs?: LiveGridPayload | null;
  liveCompareEcmwf?: LiveGridPayload | null;
  liveCompareGrapes?: LiveGridPayload | null;
  liveSurfaceGfs?: LiveGridPayload | null;
  liveSurfaceEcmwf?: LiveGridPayload | null;
  liveSurfaceGrapes?: LiveGridPayload | null;
  liveOverlayWindGrid?: LiveGridPayload | null;
  liveTimeIdx?: number;
  liveRadarTileUrl?: string | null;
  baseWeather?: BaseWeatherOptions;
  baseWeatherData?: ReturnType<typeof useBaseWeather>;
  weatherCenter?: {lat:number;lon:number};
  validTimeIso?: string | null;
  styleConfig?: RenderStyleConfig;
  layerOrder?: string[];
  customGrid?: CustomScalarGrid | null;
  customPointLayer?: CustomPointLayer | null;
  activeZoneCategory?: ZoneCategory;
  onZoneCategoryChange?: (cat: ZoneCategory) => void;
  activeGridEdit?: GridEditOverride | null;
  brushRadiusKm?: number;
  onGridBrushStroke?: (lat: number, lon: number, isStart: boolean) => void;
}

function toolToAnnotationKind(tool: MapTool): AnnotationKind | null {
  switch (tool) {
    case 'draw-cold-front': return 'cold-front';
    case 'draw-warm-front': return 'warm-front';
    case 'draw-occluded-front': return 'occluded-front';
    case 'draw-stationary-front': return 'stationary-front';
    case 'draw-trough': return 'trough';
    case 'draw-ridge': return 'ridge';
    case 'draw-shear-line': return 'shear-line';
    case 'draw-jet': return 'jet';
    case 'draw-zone': return 'zone';
    case 'draw-typhoon-track': return 'typhoon-track';
    case 'draw-high': return 'high';
    case 'draw-low': return 'low';
    case 'draw-warm-center': return 'warm-center';
    case 'draw-cold-center': return 'cold-center';
    case 'draw-text': return 'text';
    default: return null;
  }
}

export default function WeatherMap(props: WeatherMapProps) {
  const {
    paneId = 'primary',
    onReady,
    initialCenter = [33.8, 111.5],
    initialZoom = 4,
    syncView,
    basemap,
    layers,
    activeTool,
    readOnly = false,
  } = props;

  const scheduleDrawRef = useRef<() => void>(() => {});
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mapDivRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const radarTileLayerRef = useRef<L.TileLayer | null>(null);
  const weatherTiles = useRef<L.TileLayer[]>([]);
  const [weatherData,setWeatherData] = useState<Partial<Record<WorkstationField,WeatherLayerData>>>({});
  const [tileErrors,setTileErrors] = useState<Record<string,string>>({});
  const [weatherProbe,setWeatherProbe] = useState<string[]>([]);
  const weatherDataRef = useRef(weatherData);
  useEffect(()=>{weatherDataRef.current=weatherData;scheduleDrawRef.current();},[weatherData]);
  const onWeatherData = useCallback((field:WorkstationField,data:WeatherLayerData|null)=>setWeatherData(previous=>{const next={...previous};if(data)next[field]=data;else delete next[field];return next;}),[]);
  const activeWeatherFields = useMemo(()=>WORKSTATION_FIELDS.filter(field=>layers[`weather-${field.id}`]?.visible),[layers]);
  const suppressSyncRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  const [draftPoints, setDraftPoints] = useState<[number, number][]>([]);
  const [measurePoints, setMeasurePoints] = useState<[number, number][]>([]);
  const [hoveredStation, setHoveredStation] = useState<{ station: StationObservation; width: number; x: number; y: number } | null>(null);
  const [boxZoomRect, setBoxZoomRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [pendingPointModal, setPendingPointModal] = useState<{
    kind: AnnotationKind;
    latLng: [number, number];
    x: number;
    y: number;
    text: string;
  } | null>(null);

  const cursorLatLonRef = useRef<[number, number] | null>(null);
  const boxStartRef = useRef<{ x: number; y: number } | null>(null);
  const isBrushingRef = useRef(false);
  const lastBrushMsRef = useRef(0);
  const draftPointsRef = useRef<[number, number][]>([]);
  const measurePointsRef = useRef<[number, number][]>([]);
  const hoveredIdRef = useRef<string | null>(null);
  const boxZoomRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const propsRef = useRef(props);

  useEffect(() => {
    propsRef.current = props;
  });
  useEffect(() => {
    draftPointsRef.current = draftPoints;
  }, [draftPoints]);
  useEffect(() => {
    measurePointsRef.current = measurePoints;
  }, [measurePoints]);
  useEffect(() => {
    hoveredIdRef.current = hoveredStation?.station.id ?? null;
  }, [hoveredStation]);
  useEffect(() => {
    boxZoomRef.current = boxZoomRect;
  }, [boxZoomRect]);



  const performDraw = () => {
    const map = mapInstanceRef.current;
    const canvas = canvasRef.current;
    if (!map || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cur = propsRef.current;
    const bm = BASEMAP_OPTIONS.find((b) => b.id === cur.basemap);
    const isLight = Boolean(bm?.isLight);
    const b = map.getBounds();

    const effTool: MapTool = cur.readOnly ? 'pan' : cur.activeTool;
    const draftKind = toolToAnnotationKind(effTool);
    const measureMode =
      effTool === 'measure-distance'
        ? 'distance'
        : effTool === 'measure-area'
          ? 'area'
          : effTool === 'cross-section'
            ? 'cross-section'
            : null;

  const paintWeather = (id:string)=>{
    if(cur.dataMode!=='live'||!cur.layers[id]?.visible)return;
    const data=weatherDataRef.current[id.slice(8) as WorkstationField];
    if(data)drawBaseWeather(ctx,(lat,lon)=>{const point=map.latLngToContainerPoint([lat,lon]);return {x:point.x,y:point.y};},map.getCenter().lng,data.raster,data.index,null,data.airport,cur.layers[id].opacity);
  };
    renderWeatherScene({
      ctx,
      width,
      height,
      zoom: map.getZoom(),
      bounds: { north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() },
      project: (lat, lon) => {
        const pt = map.latLngToContainerPoint([lat, lon]);
        return { x: pt.x, y: pt.y };
      },
      hour: cur.forecastHour,
      level: cur.pressureLevel,
      model: cur.model,
      shadedField: cur.shadedField,
      isLight,
      layers: cur.layers,
      stations: cur.stations,
      selectedStationId: cur.selectedStationId,
      hoveredStationId: hoveredIdRef.current,
      annotations: cur.annotations,
      selectedAnnotationId: cur.selectedAnnotationId,
      warnings: cur.warnings,
      draftKind: draftKind && !ANNOTATION_META[draftKind].isPoint ? draftKind : null,
      draftPoints: draftPointsRef.current,
      measureMode,
      measurePoints: measurePointsRef.current,
      cursorLatLon: cursorLatLonRef.current,
      activeCrossSection: cur.activeCrossSection,
      boxZoomRect: boxZoomRef.current,
      dataMode: cur.dataMode ?? 'demo',
      liveGrid: cur.liveGrid ?? null,
      liveSurfaceGrid: cur.liveSurfaceGrid ?? null,
      liveCompareGfs: cur.liveCompareGfs ?? null,
      liveCompareEcmwf: cur.liveCompareEcmwf ?? null,
      liveCompareGrapes: cur.liveCompareGrapes ?? null,
      liveSurfaceGfs: cur.liveSurfaceGfs ?? null,
      liveSurfaceEcmwf: cur.liveSurfaceEcmwf ?? null,
      liveSurfaceGrapes: cur.liveSurfaceGrapes ?? null,
      liveOverlayWindGrid: cur.liveOverlayWindGrid ?? null,
      liveTimeIdx: cur.liveTimeIdx ?? 0,
      hasLiveRadarTiles: Boolean(cur.liveRadarTileUrl),
      styleConfig: cur.styleConfig,
      paintWeatherLayer:paintWeather,
      layerOrder: cur.layerOrder,
      customGrid: cur.customGrid ?? null,
      customPointLayer: cur.customPointLayer ?? null,
      activeGridEdit: cur.activeGridEdit ?? null,
      brushRadiusKm: !cur.readOnly && cur.activeTool === 'grid-edit' ? cur.brushRadiusKm ?? 450 : null,
    });

    if (cur.baseWeatherData && cur.dataMode === 'live') drawBaseWeather(ctx, (lat,lon)=>{const point=map.latLngToContainerPoint([lat,lon]);return {x:point.x,y:point.y};}, map.getCenter().lng, null, -1, cur.baseWeatherData.numeric, null);
    ctx.restore();
  };

  useLayoutEffect(() => {
    scheduleDrawRef.current = () => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      performDraw();
    });
    };
  });

  // Clear pending drafts when switching tools
  useEffect(() => afterCommit(() => {
    setDraftPoints([]);
    setMeasurePoints([]);
    setPendingPointModal(null);
    setBoxZoomRect(null);
    const map = mapInstanceRef.current;
    if (!map) return;
    const disableDrag = !readOnly && (activeTool === 'box-zoom' || activeTool === 'grid-edit');
    if (disableDrag) map.dragging.disable();
    else map.dragging.enable();
    if (!readOnly && activeTool !== 'pan') map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
    scheduleDrawRef.current();
  }), [activeTool, readOnly]);

  const commitDraftPolyline = (pts: [number, number][]) => {
    const kind = toolToAnnotationKind(propsRef.current.activeTool);
    if (!kind) return;
    const minPts = kind === 'zone' ? 3 : 2;
    if (pts.length < minPts) return;
    const zCat = propsRef.current.activeZoneCategory ?? 'heavy-rain';
    const zMeta = ZONE_CATEGORIES[zCat];
    const ann: SynopticAnnotation = {
      id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      points: pts.map(([lat, lon]) => [Math.round(lat * 100) / 100, Math.round(lon * 100) / 100]),
      label: kind === 'zone' ? zMeta.defaultText : ANNOTATION_META[kind].label,
      color: kind === 'zone' ? zMeta.stroke : undefined,
      fillColor: kind === 'zone' ? zMeta.fill : undefined,
      zoneCategory: kind === 'zone' ? zCat : undefined,
      level: propsRef.current.pressureLevel,
      createdAt: new Date().toISOString(),
    };
    propsRef.current.onAnnotationAdd?.(ann);
    setDraftPoints([]);
  };

  // Keyboard Escape / Enter for drawing completion
  useEffect(() => {
    if (readOnly) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (draftPointsRef.current.length > 0 || measurePointsRef.current.length > 0 || pendingPointModal) {
          setDraftPoints([]);
          setMeasurePoints([]);
          setPendingPointModal(null);
        } else if (propsRef.current.activeTool !== 'pan') {
          propsRef.current.onToolReset?.();
        }
      } else if (e.key === 'Enter' && draftPointsRef.current.length >= 2) {
        commitDraftPolyline(draftPointsRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readOnly, pendingPointModal]);



  // Single Leaflet lifecycle initialization
  useEffect(() => {
    const el = mapDivRef.current;
    if (!el || mapInstanceRef.current) return;

    const map = L.map(el, {
      center: initialCenter,
      zoom: initialZoom,
      minZoom: 2,
      maxZoom: 9,
      zoomControl: false,
      attributionControl: true,
      preferCanvas: true,
      worldCopyJump: true,
    });

    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
    mapInstanceRef.current = map;

    const handleRedraw = () => scheduleDrawRef.current();
    const handleViewBroadcast = () => {
      scheduleDrawRef.current();
      if (suppressSyncRef.current) return;
      const c = map.getCenter();
      propsRef.current.onViewChange?.({
        lat: Math.round(c.lat * 1000) / 1000,
        lon: Math.round(c.lng * 1000) / 1000,
        zoom: map.getZoom(),
        source: paneId,
      });
    };

    map.on('move', handleViewBroadcast);
    map.on('zoom', handleViewBroadcast);
    map.on('zoomend', handleViewBroadcast);
    map.on('moveend', handleViewBroadcast);
    map.on('viewreset', handleRedraw);
    map.on('resize', handleRedraw);

    let lastTeleMs = 0;
    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      cursorLatLonRef.current = [e.latlng.lat, e.latlng.lng];
      const cur = propsRef.current;
      const now = performance.now();
      if (now - lastTeleMs > 42) {
        lastTeleMs = now;
        const useLive = cur.dataMode === 'live' && Boolean(cur.liveGrid);
        if (cur.dataMode === 'live' && !cur.liveGrid) {
          cur.onTelemetryChange?.(null);
        } else {
        const baseTele =
          useLive && cur.liveGrid
            ? sampleLiveCursorTelemetry(
                e.latlng.lat,
                e.latlng.lng,
                cur.liveTimeIdx ?? 0,
                cur.pressureLevel,
                cur.liveGrid,
                cur.liveSurfaceGrid
              )
            : sampleCursorTelemetry(e.latlng.lat, e.latlng.lng, cur.forecastHour, cur.pressureLevel, cur.model);
        if (isDiagnosticField(cur.shadedField)) {
          const reader = makeRawPointReader({
            useLive,
            liveGrid: cur.liveGrid ?? null,
            liveTi: cur.liveTimeIdx ?? 0,
            hour: cur.forecastHour,
            level: cur.pressureLevel,
            model: cur.model,
          });
          const drv = computeDerivedAt(e.latlng.lat, e.latlng.lng, cur.pressureLevel, reader, useLive ? 2.2 : 1.3);
          baseTele.vorticity = drv.vorticity;
          baseTele.divergence = drv.divergence;
          baseTele.tempAdv = drv.tempAdv;
          baseTele.thetaSe = drv.thetaSe;
          baseTele.specificHumidity = drv.specificHumidity;
        }
        cur.onTelemetryChange?.(baseTele);
        }
      }

      if (cur.readOnly || cur.activeTool === 'pan') {
        const pt = e.containerPoint;
        let closest: StationObservation | null = null;
        let bestDist = 17;
        for (const st of cur.stations) {
          if (cur.pressureLevel !== 'surface' && !st.hasSounding) continue;
          const sp = map.latLngToContainerPoint([st.lat, st.lon]);
          const d = Math.hypot(sp.x - pt.x, sp.y - pt.y);
          if (d < bestDist) {
            bestDist = d;
            closest = st;
          }
        }
        if (closest) {
          setHoveredStation({ station: closest, width: wrapperRef.current?.clientWidth ?? 600, x: pt.x, y: pt.y });
        } else if (hoveredIdRef.current !== null) {
          setHoveredStation(null);
        }
      } else {
        if (hoveredIdRef.current !== null) setHoveredStation(null);
        if (
          draftPointsRef.current.length > 0 ||
          measurePointsRef.current.length > 0 ||
          cur.activeTool === 'grid-edit'
        ) {
          scheduleDrawRef.current();
        }
      }
    });

    map.on('mouseout', () => {
      cursorLatLonRef.current = null;
      setHoveredStation(null);
      propsRef.current.onTelemetryChange?.(null);
      scheduleDrawRef.current();
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const cur = propsRef.current;
      if (cur.activeTool === 'pan') {
        const result:string[]=[];
        for(const [field,data] of Object.entries(weatherDataRef.current)) {
          if(!cur.layers[`weather-${field}`]?.visible)continue;
          if(data?.raster)result.push(fieldProbe(data.raster,data.index,e.latlng.lat,e.latlng.lng));
          if(data?.airport){const report=airportProbe(data.airport,e.latlng.lat,e.latlng.lng);if(report)result.push(report);}
        }
        if(cur.baseWeatherData?.numeric)result.push(radarProbe(cur.baseWeatherData.numeric,e.latlng.lat,e.latlng.lng));
        setWeatherProbe(result);
      }
      if (cur.readOnly) return;
      const tool = cur.activeTool;
      const pt = e.containerPoint;
      const latLng: [number, number] = [e.latlng.lat, e.latlng.lng];

      if (tool === 'pan') {
        // Select station first
        let closest: StationObservation | null = null;
        let bestDist = 18;
        for (const st of cur.stations) {
          if (cur.pressureLevel !== 'surface' && !st.hasSounding) continue;
          const sp = map.latLngToContainerPoint([st.lat, st.lon]);
          const d = Math.hypot(sp.x - pt.x, sp.y - pt.y);
          if (d < bestDist) {
            bestDist = d;
            closest = st;
          }
        }
        if (closest) {
          cur.onStationSelect?.(closest);
          cur.onAnnotationSelect?.(null);
          return;
        }
        // Check user annotation selection
        const hitAnn = hitTestAnnotation(pt.x, pt.y, cur.annotations, cur.pressureLevel, (la, lo) => {
          const p = map.latLngToContainerPoint([la, lo]);
          return { x: p.x, y: p.y };
        });
        cur.onAnnotationSelect?.(hitAnn ? hitAnn.id : null);
        return;
      }

      if (tool === 'delete') {
        const hitAnn = hitTestAnnotation(pt.x, pt.y, cur.annotations, cur.pressureLevel, (la, lo) => {
          const p = map.latLngToContainerPoint([la, lo]);
          return { x: p.x, y: p.y };
        }, 18);
        if (hitAnn) {
          cur.onAnnotationDelete?.(hitAnn.id);
        }
        return;
      }

      if (tool === 'measure-distance' || tool === 'measure-area') {
        setMeasurePoints((prev) => [...prev, latLng]);
        return;
      }

      if (tool === 'cross-section') {
        const prev = measurePointsRef.current;
        if (prev.length === 0) {
          setMeasurePoints([latLng]);
        } else {
          cur.onCrossSectionComplete?.({
            start: prev[0],
            end: latLng,
          });
          setMeasurePoints([]);
          cur.onToolReset?.();
        }
        return;
      }

      const kind = toolToAnnotationKind(tool);
      if (kind) {
        const meta = ANNOTATION_META[kind];
        if (meta.isPoint) {
          if (kind === 'text') {
            setPendingPointModal({
              kind,
              latLng,
              x: Math.min(Math.max(120, pt.x), el.clientWidth - 130),
              y: Math.min(Math.max(60, pt.y), el.clientHeight - 70),
              text: '',
            });
          } else {
            const tele = cur.dataMode === 'live' && !cur.liveGrid ? null :
              cur.dataMode === 'live' && cur.liveGrid
                ? sampleLiveCursorTelemetry(
                    latLng[0],
                    latLng[1],
                    cur.liveTimeIdx ?? 0,
                    cur.pressureLevel,
                    cur.liveGrid,
                    cur.liveSurfaceGrid
                  )
                : sampleCursorTelemetry(latLng[0], latLng[1], cur.forecastHour, cur.pressureLevel, cur.model);
            const autoVal =
              !tele ? meta.defaultText : kind === 'high' || kind === 'low'
                ? `${meta.defaultText} ${Math.round(cur.pressureLevel === 'surface' ? tele.mslp : tele.levelHeight / 10)}`
                : `${meta.defaultText} ${Math.round(tele.temp)}℃`;
            cur.onAnnotationAdd?.({
              id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              kind,
              points: [[Math.round(latLng[0] * 100) / 100, Math.round(latLng[1] * 100) / 100]],
              label: autoVal,
              level: cur.pressureLevel,
              createdAt: new Date().toISOString(),
            });
          }
        } else {
          setDraftPoints((prev) => [...prev, latLng]);
        }
      }
    });

    map.on('dblclick', () => {
      const cur = propsRef.current;
      if (cur.readOnly) return;
      const kind = toolToAnnotationKind(cur.activeTool);
      if (kind && !ANNOTATION_META[kind].isPoint) {
        // Deduplicate trailing double-click duplicate point
        const pts = draftPointsRef.current;
        const cleaned =
          pts.length >= 2 &&
          Math.hypot(pts[pts.length - 1][0] - pts[pts.length - 2][0], pts[pts.length - 1][1] - pts[pts.length - 2][1]) < 0.05
            ? pts.slice(0, -1)
            : pts;
        if (cleaned.length >= 2) commitDraftPolyline(cleaned);
      } else if (cur.activeTool === 'measure-distance' || cur.activeTool === 'measure-area') {
        cursorLatLonRef.current = null;
        scheduleDrawRef.current();
      }
    });

    // ResizeObserver for collapsible side docks & split-pane transitions
    const ro = new ResizeObserver(() => {
      map.invalidateSize(false);
      scheduleDrawRef.current();
    });
    ro.observe(el);

    const handle: WeatherMapHandle = {
      zoomIn: () => map.zoomIn(),
      zoomOut: () => map.zoomOut(),
      flyTo: (lat, lon, zoom) => map.flyTo([lat, lon], zoom ?? Math.max(5, map.getZoom()), { duration: 0.65 }),
      getView: () => {
        const c = map.getCenter();
        return { lat: Math.round(c.lat * 100) / 100, lon: Math.round(c.lng * 100) / 100, zoom: map.getZoom() };
      },
      cancelDraft: () => {
        setDraftPoints([]);
        setMeasurePoints([]);
        setPendingPointModal(null);
      },
      exportPng: (title: string) => {
        const src = canvasRef.current;
        if (!src) return;
        const cur = propsRef.current;
        const bm = BASEMAP_OPTIONS.find((b) => b.id === cur.basemap);
        const out = document.createElement('canvas');
        out.width = src.width;
        out.height = src.height;
        const octx = out.getContext('2d');
        if (!octx) return;
        octx.fillStyle = bm?.isLight ? '#f1f5f9' : '#070b14';
        octx.fillRect(0, 0, out.width, out.height);
        octx.drawImage(src, 0, 0);

        // Stamp formal synoptic header bar onto exported PNG
        const scale = out.width / Math.max(1, src.clientWidth);
        octx.save();
        octx.scale(scale, scale);
        octx.fillStyle = 'rgba(7, 11, 20, 0.88)';
        octx.fillRect(0, 0, src.clientWidth, 34);
        octx.fillStyle = '#38bdf8';
        octx.fillRect(0, 33, src.clientWidth, 1.5);
        const vt =
          cur.dataMode === 'live' && cur.validTimeIso
            ? formatIsoValidTimes(cur.validTimeIso, cur.forecastHour)
            : formatValidTimes(cur.baseDate, cur.forecastHour);
        const lvl = PRESSURE_LEVELS.find((l) => l.id === cur.pressureLevel)?.label ?? cur.pressureLevel;
        const modeTag = cur.dataMode === 'live' ? 'LIVE' : 'DEMO';
        octx.fillStyle = '#f8fafc';
        octx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        octx.textBaseline = 'middle';
        octx.fillText(`Micaps system4.0 [${modeTag}]  |  ${title}  (${lvl} · ${cur.model})`, 14, 17);
        octx.textAlign = 'right';
        octx.fillStyle = '#fbbf24';
        octx.font = '600 11.5px monospace';
        octx.fillText(`Valid: ${vt.bt} BT / ${vt.utc} UTC (${vt.lead})`, src.clientWidth - 14, 17);
        octx.restore();

        const link = document.createElement('a');
        link.download = `MICAPS_${cur.pressureLevel}_${cur.model}_${cur.baseDate}_${String(cur.forecastHour).padStart(2, '0')}h.png`;
        link.href = out.toDataURL('image/png');
        link.click();
      },
    };
    onReady?.(handle);

    return () => {
      onReady?.(null);
      ro.disconnect();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      radarTileLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update tile basemap cleanly
  const baseTileVisible = Boolean(layers['base-map']?.visible);
  const baseTileOpacity = layers['base-map']?.opacity ?? 0.9;
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const bm = BASEMAP_OPTIONS.find((b) => b.id === basemap);

    const container = mapDivRef.current;
    if (container) {
      container.classList.toggle('basemap-light', Boolean(bm?.isLight));
    }

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    if (baseTileVisible && bm?.url) {
      const tl = L.tileLayer(bm.url, {
        subdomains: bm.url.includes('{s}') ? 'abcd' : [],
        maxZoom: 18,
        opacity: baseTileOpacity,
        attribution: bm.id === 'satellite' ? 'Tiles © Esri' : '© OpenStreetMap contributors © CARTO',
        crossOrigin: 'anonymous',
      }).addTo(map);
      tileLayerRef.current = tl;
    }
    scheduleDrawRef.current();
  }, [basemap, baseTileVisible, baseTileOpacity]);

  // Mount / update live RainViewer global radar tile layer when in live mode at current time (hour === 0)
  const radarVisible = props.baseWeather ? props.baseWeather.radar === 'rainviewer' || activeWeatherFields.some(field=>['radar','radar_sat'].includes(field.id)) : Boolean(layers['radar-cref']?.visible);
  const radarOpacity = Math.max(...activeWeatherFields.filter(field=>['radar','radar_sat'].includes(field.id)).map(field=>layers[`weather-${field.id}`]?.opacity??0.6),props.baseWeather?.radar==='rainviewer'?0.68:0);
  const shouldShowRadarTiles =
    props.dataMode === 'live' && radarVisible && Boolean(props.liveRadarTileUrl);
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (radarTileLayerRef.current) {
      map.removeLayer(radarTileLayerRef.current);
      radarTileLayerRef.current = null;
    }
    if (shouldShowRadarTiles && props.liveRadarTileUrl) {
      const rl = L.tileLayer(props.liveRadarTileUrl, {
        attribution: 'RainViewer · composite reflectivity (not radial velocity)',
        maxNativeZoom: 7,
        maxZoom: 10,
        opacity: radarOpacity,
        zIndex: 350,
      }).addTo(map);
      radarTileLayerRef.current = rl;
    }
  }, [shouldShowRadarTiles, props.liveRadarTileUrl, radarOpacity]);

  // GIBS imagery is a daily satellite product, not a model forecast or cloud-top height.
  const satelliteDate = props.validTimeIso?.slice(0,10) ?? new Date().toISOString().slice(0,10);
  useEffect(()=>{
    const map=mapInstanceRef.current;if(!map)return;
    const mounted:L.TileLayer[]=[];
    for(const field of activeWeatherFields){
      const spec=satelliteTile(field.id,satelliteDate);if(!spec||props.dataMode!=='live')continue;
      const layer=L.tileLayer(spec.url,{maxNativeZoom:spec.nativeZoom,maxZoom:9,opacity:layers[`weather-${field.id}`]?.opacity??0.6,zIndex:350+(props.layerOrder?.indexOf(`weather-${field.id}`)??0),attribution:'NASA GIBS / NOAA / MODIS'});
      layer.on('tileerror',()=>setTileErrors(previous=>({...previous,[field.id]:'卫星瓦片缺测或请求失败；不以模式云量代替'})));
      layer.addTo(map);mounted.push(layer);
    }
    weatherTiles.current=mounted;
    return()=>{for(const layer of mounted)map.removeLayer(layer);weatherTiles.current=[];};
  },[activeWeatherFields,satelliteDate,props.dataMode,layers,props.layerOrder]);

  // Synchronized view for dual-pane split screen
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !syncView || syncView.source === paneId) return;
    suppressSyncRef.current = true;
    map.setView([syncView.lat, syncView.lon], syncView.zoom, { animate: false });
    scheduleDrawRef.current();
    suppressSyncRef.current = false;
  }, [syncView, paneId]);

  // Trigger smooth Canvas redraw whenever any visual input changes
  useEffect(() => {
    scheduleDrawRef.current();
  }, [
    props.forecastHour,
    props.pressureLevel,
    props.model,
    props.shadedField,
    props.basemap,
    props.layers,
    props.stations,
    props.selectedStationId,
    props.annotations,
    props.selectedAnnotationId,
    props.warnings,
    props.activeCrossSection,
    props.dataMode,
    props.liveGrid,
    props.liveSurfaceGrid,
    props.liveCompareGfs,
    props.liveCompareEcmwf,
    props.liveCompareGrapes,
    props.liveSurfaceGfs,
    props.liveSurfaceEcmwf,
    props.liveSurfaceGrapes,
    props.liveOverlayWindGrid,
    props.liveTimeIdx,
    props.liveRadarTileUrl,
    props.baseWeather,
    props.baseWeatherData,
    props.styleConfig,
    props.layerOrder,
    props.customGrid,
    props.customPointLayer,
    props.activeGridEdit,
    props.brushRadiusKm,
    draftPoints,
    measurePoints,
    hoveredStation?.station.id,
    boxZoomRect,
  ]);

  // Box zoom & Smart Grid Brush mouse handlers on wrapper
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (readOnly || e.button !== 0 || !wrapperRef.current) return;
    if ((e.target as HTMLElement)?.closest('[data-hud-interactive="true"]')) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (activeTool === 'grid-edit' && mapInstanceRef.current) {
      isBrushingRef.current = true;
      lastBrushMsRef.current = performance.now();
      const ll = mapInstanceRef.current.containerPointToLatLng([x, y]);
      propsRef.current.onGridBrushStroke?.(ll.lat, ll.lng, true);
      return;
    }
    if (activeTool !== 'box-zoom') return;
    boxStartRef.current = { x, y };
    setBoxZoomRect({ x1: x, y1: y, x2: x, y2: y });
  };

  const handleMouseMoveWrap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!wrapperRef.current) return;
    if (isBrushingRef.current && activeTool === 'grid-edit' && mapInstanceRef.current) {
      const now = performance.now();
      if (now - lastBrushMsRef.current < 85) return;
      lastBrushMsRef.current = now;
      const rect = wrapperRef.current.getBoundingClientRect();
      const ll = mapInstanceRef.current.containerPointToLatLng([e.clientX - rect.left, e.clientY - rect.top]);
      propsRef.current.onGridBrushStroke?.(ll.lat, ll.lng, false);
      return;
    }
    if (!boxStartRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    setBoxZoomRect({
      x1: boxStartRef.current.x,
      y1: boxStartRef.current.y,
      x2: e.clientX - rect.left,
      y2: e.clientY - rect.top,
    });
  };

  const handleMouseUpWrap = () => {
    isBrushingRef.current = false;
    const start = boxStartRef.current;
    const box = boxZoomRef.current;
    const map = mapInstanceRef.current;
    boxStartRef.current = null;
    setBoxZoomRect(null);
    if (!start || !box || !map) return;
    if (Math.abs(box.x2 - box.x1) < 16 || Math.abs(box.y2 - box.y1) < 16) return;
    const sw = map.containerPointToLatLng([Math.min(box.x1, box.x2), Math.max(box.y1, box.y2)]);
    const ne = map.containerPointToLatLng([Math.max(box.x1, box.x2), Math.min(box.y1, box.y2)]);
    map.fitBounds(L.latLngBounds(sw, ne), { padding: [10, 10] });
    props.onToolReset?.();
  };

  const cursorClass = readOnly
    ? 'cursor-grab active:cursor-grabbing'
    : activeTool === 'pan'
      ? hoveredStation
        ? 'cursor-pointer'
        : 'cursor-grab active:cursor-grabbing'
      : activeTool === 'delete'
        ? 'cursor-not-allowed'
        : 'cursor-crosshair';

  const draftKind = !readOnly ? toolToAnnotationKind(activeTool) : null;
  const activeHint = readOnly
    ? null
    : activeTool === 'box-zoom'
      ? '框选放大：按住鼠标左键拖拽矩形区域'
      : activeTool === 'measure-distance'
        ? '测距模式：连续点击量算大圆距离与方位角，ESC 退出'
        : activeTool === 'measure-area'
          ? '测面积模式：依次点击多边形顶点，ESC 退出'
          : activeTool === 'cross-section'
            ? measurePoints.length === 0
              ? '垂直剖面：点击地图确定剖面起点 A'
              : '垂直剖面：点击地图确定剖面终点 B 生成 1000–200hPa 剖面图'
      : activeTool === 'grid-edit'
        ? '智能网格订正：点击或按住左键拖拽涂抹格点，使用左侧浮窗切换要素/运算/平滑并检查一致性'
        : activeTool === 'delete'
          ? '删除标注：点击地图上已绘制的锋面、切变线、槽线、落区或注记即可删除'
          : draftKind === 'zone'
            ? `绘制落区多边形：依次左键添点，至少 3 点后双击/Enter 闭合（已选 ${draftPoints.length} 点）`
            : draftKind
                ? ANNOTATION_META[draftKind].isPoint
                  ? `放置${ANNOTATION_META[draftKind].label}：点击地图目标位置`
                  : `绘制${ANNOTATION_META[draftKind].label}：依次左键添点，双击或按 Enter 完成（已选 ${draftPoints.length} 点）`
                : null;

  const isLight = Boolean(BASEMAP_OPTIONS.find((b) => b.id === basemap)?.isLight);

  const archiveLabel=useArchiveDisplay(mapInstanceRef);
  return (
    <div
      ref={wrapperRef}
      className={`relative w-full h-full overflow-hidden select-none ${cursorClass}`}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMoveWrap}
      onMouseUp={handleMouseUpWrap}
    >
      {archiveLabel&&<div className="pointer-events-none absolute bottom-2 right-4 z-[555] bg-slate-950 px-2 text-amber-200">{archiveLabel}</div>}
      <div ref={mapDivRef} className="absolute inset-0 w-full h-full z-0" />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-[400]"
      />

      {/* Split-pane identifier pill */}
      {props.baseWeather && (props.baseWeather.field !== 'none' || props.baseWeather.radar !== 'off') && <div data-hud-interactive="true" className="absolute bottom-12 left-5 z-[550] max-w-[70%] rounded bg-slate-950/90 px-3 py-2 text-[10px] text-slate-200">
        {props.baseWeatherData?.loading ? '基础资料加载中…' : props.baseWeatherData?.error || `${props.baseWeatherData?.raster?.unit ?? ''} · ${props.baseWeather.step}°输出网格`}
        {props.baseWeatherData?.raster && <span> · {props.baseWeatherData.raster.times[props.baseWeatherData.index] ?? '所选时次缺测'} · {props.baseWeatherData.raster.method === 'bilinear' ? '双线性插值' : '近邻采样'}</span>}
        {props.baseWeatherData?.numeric && <span> · 扫描 {props.baseWeatherData.numeric.scanTime} · 距离库 {props.baseWeatherData.numeric.gateKm}km · {props.baseWeatherData.numeric.product === 'N0G' ? '负向站/正离站' : 'dBZ'}</span>}
      </div>}
      {props.baseWeather && activeWeatherFields.map(field=><WeatherFieldResource key={field.id} field={field.id} options={props.baseWeather!} center={props.weatherCenter ?? {lat:33.8,lon:111.5}} model={props.model} level={props.pressureLevel} validTime={props.validTimeIso ?? null} live={props.dataMode==='live'} onData={onWeatherData} />)}
      {activeWeatherFields.some(f=>weatherData[f.id]?.raster) && <button type="button" data-hud-interactive="true" className="absolute top-10 right-5 z-[550] rounded bg-sky-900 px-3 py-2 text-white" onClick={()=>{
        const d=activeWeatherFields.map(f=>weatherData[f.id]?.raster).find(Boolean);
        if(!d)return;
        const lat=(d.lats[0]+d.lats[d.lats.length-1])/2,lon=(d.lons[0]+d.lons[d.lons.length-1])/2;
        mapInstanceRef.current?.setView([lat,lon],8,{animate:false});
      }}>放大至资料区域</button>}
      {activeWeatherFields.length>0 && <div className="absolute top-10 left-5 z-[550] max-h-32 overflow-y-auto rounded bg-slate-950/90 px-2 py-1 text-[10px] text-slate-200" data-hud-interactive="true">
          <button type="button" onClick={()=>{
            const center=props.weatherCenter ?? {lat:33.8,lon:111.5};
            mapInstanceRef.current?.fitBounds([[Math.round(center.lat)-1,Math.round(center.lon)-1],[Math.round(center.lat)+1,Math.round(center.lon)+1]],{padding:[24,24]});
          }}>定位数值网格（约 2° × 2°）</button>
          {activeWeatherFields.map(field=>{const data=weatherData[field.id];return <p key={field.id}>{field.labelCn}: {data?.loading?'加载中':data?.error || tileErrors[field.id] || (data?.raster?`${data.raster.source} · ${data.raster.times[data.index] ?? '所选时次缺测'} UTC · ${data.raster.unit} · ${data.raster.lats.length}×${data.raster.lons.length} · ${data.raster.method==='bilinear'?'插值':'近邻'}`:field.tileLayer?`观测瓦片；NASA GIBS 日产品 ${satelliteDate}（非预报/非云顶高度）`:'暂无资料')}</p>;})}</div>}
      {weatherProbe.length>0&&<div data-hud-interactive="true" className="absolute bottom-28 left-5 z-[550] max-w-[80%] rounded bg-slate-950/95 p-2 text-[10px] text-slate-100"><button onClick={()=>setWeatherProbe([])} aria-label="关闭基础资料探针" className="float-right px-2">×</button>{weatherProbe.map((line,i)=><p key={i}>{line}</p>)}</div>}
      {props.compactStamp && (
        <div
          className={`absolute top-2.5 left-12 z-[500] px-2.5 py-1 rounded text-[11px] font-semibold font-mono tracking-tight ${
            isLight ? 'hud-glass-light' : 'hud-glass text-sky-300'
          }`}
        >
          {props.compactStamp}
        </div>
      )}

      {/* Floating active tool instruction bar */}
      {activeHint && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[600] hud-glass rounded-full px-3.5 py-1.5 flex items-center gap-2.5 text-[11.5px] text-sky-100 whitespace-nowrap">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          <span>{activeHint}</span>
          {activeTool === 'draw-zone' && props.onZoneCategoryChange && (
            <select
              data-hud-interactive="true"
              className="micaps-select !h-[21px] !text-[10.5px] !px-1.5"
              value={props.activeZoneCategory ?? 'heavy-rain'}
              onChange={(e) => props.onZoneCategoryChange?.(e.target.value as ZoneCategory)}
            >
              {(Object.keys(ZONE_CATEGORIES) as ZoneCategory[]).map((zk) => (
                <option key={zk} value={zk}>
                  {ZONE_CATEGORIES[zk].label}
                </option>
              ))}
            </select>
          )}
          {draftPoints.length > 0 && (
            <button
              type="button"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10.5px] text-slate-200 border border-slate-600 cursor-pointer"
              onClick={() => setDraftPoints((p) => p.slice(0, -1))}
            >
              <Undo2 className="w-3 h-3" />
              退一点
            </button>
          )}
          {draftPoints.length >= 2 && (
            <button
              type="button"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-[10.5px] text-white cursor-pointer"
              onClick={() => commitDraftPolyline(draftPoints)}
            >
              <Check className="w-3 h-3" />
              完成
            </button>
          )}
          {measurePoints.length > 0 && (
            <button
              type="button"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10.5px] text-slate-200 border border-slate-600 cursor-pointer"
              onClick={() => setMeasurePoints([])}
            >
              清空
            </button>
          )}
          <button
            type="button"
            className="p-0.5 rounded hover:bg-slate-700/80 text-slate-400 hover:text-white cursor-pointer"
            onClick={() => {
              setDraftPoints([]);
              setMeasurePoints([]);
              props.onToolReset?.();
            }}
            title="退出当前工具 (ESC)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline text annotation popover */}
      {pendingPointModal && (
        <div
          className="absolute z-[700] hud-glass rounded-md p-2.5 w-60 -translate-x-1/2 -translate-y-full"
          style={{ left: pendingPointModal.x, top: pendingPointModal.y - 8 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-[11px] font-semibold text-amber-300 mb-1.5">输入天气图注记</div>
          <input
            autoFocus
            type="text"
            className="micaps-input w-full mb-2"
            placeholder="例如：冷涡中心 / 低空切变"
            value={pendingPointModal.text}
            onChange={(e) => setPendingPointModal({ ...pendingPointModal, text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && pendingPointModal.text.trim()) {
                props.onAnnotationAdd?.({
                  id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  kind: 'text',
                  points: [
                    [
                      Math.round(pendingPointModal.latLng[0] * 100) / 100,
                      Math.round(pendingPointModal.latLng[1] * 100) / 100,
                    ],
                  ],
                  label: pendingPointModal.text.trim(),
                  level: props.pressureLevel,
                  createdAt: new Date().toISOString(),
                });
                setPendingPointModal(null);
              } else if (e.key === 'Escape') {
                setPendingPointModal(null);
              }
            }}
          />
          <div className="flex justify-end gap-1.5">
            <button type="button" className="tool-pill-btn" onClick={() => setPendingPointModal(null)}>
              取消
            </button>
            <button
              type="button"
              className="tool-pill-btn primary"
              onClick={() => {
                if (!pendingPointModal.text.trim()) return;
                props.onAnnotationAdd?.({
                  id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  kind: 'text',
                  points: [
                    [
                      Math.round(pendingPointModal.latLng[0] * 100) / 100,
                      Math.round(pendingPointModal.latLng[1] * 100) / 100,
                    ],
                  ],
                  label: pendingPointModal.text.trim(),
                  level: props.pressureLevel,
                  createdAt: new Date().toISOString(),
                });
                setPendingPointModal(null);
              }}
            >
              确定
            </button>
          </div>
        </div>
      )}

      {/* Sleek hover station tooltip */}
      {hoveredStation && activeTool === 'pan' && !pendingPointModal && (
        <div
          className="absolute z-[550] pointer-events-none hud-glass rounded px-2.5 py-1.5 text-[11px] min-w-[168px]"
          style={{
            left: Math.min(hoveredStation.x + 14, hoveredStation.width - 190),
            top: Math.max(hoveredStation.y - 12, 10),
          }}
        >
          <div className="flex items-center justify-between gap-2 pb-1 mb-1 border-b border-slate-700/70">
            <span className="font-semibold text-amber-300">{hoveredStation.station.name}</span>
            <span className="font-mono text-[10px] text-slate-400">
              {hoveredStation.station.id} · {hoveredStation.station.province}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px] font-mono tabular-nums">
            <span className="text-slate-400">
              气温 <b className="text-rose-300">{(props.pressureLevel === 'surface' ? hoveredStation.station.temperature : hoveredStation.station.levelTemp).toFixed(1)}℃</b>
            </span>
            <span className="text-slate-400">
              {props.pressureLevel === 'surface' ? '气压' : '高度'}{' '}
              <b className="text-slate-100">
                {props.pressureLevel === 'surface'
                  ? `${hoveredStation.station.pressure.toFixed(1)}`
                  : `${Math.round(hoveredStation.station.levelHeight / 10)}`}
              </b>
            </span>
            <span className="text-slate-400">
              风场{' '}
              <b className="text-sky-300">
                {props.pressureLevel === 'surface'
                  ? `${hoveredStation.station.windDirection}°/${hoveredStation.station.windSpeed}`
                  : `${hoveredStation.station.levelWindDir}°/${hoveredStation.station.levelWindSpeed}`}
              </b>
            </span>
            <span className="text-slate-400">
              天气 <b className="text-emerald-300 font-sans">{hoveredStation.station.weather}</b>
            </span>
          </div>
          <div className="text-[9.5px] text-slate-500 mt-1">点击查看单站时序与 T-lnP 探空图</div>
        </div>
      )}
    </div>
  );
}
