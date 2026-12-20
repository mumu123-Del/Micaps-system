
import { useLayoutEffect } from 'react';
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  WINDY_CYCLONES,
  WINDY_LAYERS,
  WINDY_LEVELS,
  WINDY_MODELS,
  WINDY_STATIONS,
  cycloneColor,
  fetchGridField,
  fmtPrecip,
  fmtPressure,
  fmtTemp,
  fmtWind,
  gridHourIndex,
  isoDate,
  layerColor,
  metricVarForLayer,
  pad2,
  sampleField,
  type CycloneDef,
  type GridField,
  type WindyLayerId,
  type WindyModelId,
  type WindyUnits,
} from '../../data/windy';
import { CAT_META, HAZARD_LEGENDS, catFromProb } from '../../data/anvilcast';
import { omFetchJson, reversePlace, searchPlaces, type GeoPlace } from '../../utils/geo';
import { WindyPicker } from '../windy/WindyPicker';
import type { GlobalPulseStats, SharedLocation } from './types';

type BasemapId = 'dark' | 'osm' | 'satellite' | 'topo';
type RailTab = 'wx' | 'spc' | 'geo';
type SpcOverlayId = 'none' | 'categorical' | 'tornado' | 'hail' | 'wind' | 'lightning' | 'heavy_rain';
type EqFeed = '2.5_day' | '4.5_week' | '4.5_month' | 'significant_month';

const BASEMAPS: Record<BasemapId, string> = {
  dark: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  osm: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  topo: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
};

const LEGEND_GRADIENTS: Record<WindyLayerId, string> = {
  wind: 'linear-gradient(90deg,#46a0ff,#3cdcb4,#fcdc3c,#fa8c28,#e61e78,#9628dc)',
  temp: 'linear-gradient(90deg,#5a3cc8,#288cff,#3cdcb4,#50dc5a,#fcdc3c,#fa8c28,#e61e28)',
  rain: 'linear-gradient(90deg,#3cb4ff,#28dcc8,#fcdc3c,#fa8c28,#e61e78)',
  clouds: 'linear-gradient(90deg,transparent,#ebf2f8)',
  pressure: 'linear-gradient(90deg,#465ae6,#5ac8e6,#e6f0f5,#fab450,#e65a3c)',
  humidity: 'linear-gradient(90deg,#f0c878,#b4e682,#3cc896,#1482dc)',
  cape: 'linear-gradient(90deg,#3ca0ff,#3ce696,#fcdc3c,#fa8c28,#dc1e8c)',
  gust: 'linear-gradient(90deg,#5ac8ff,#3ce696,#fcdc3c,#fa8c28,#e61e78)',
  dewpoint: 'linear-gradient(90deg,#b4a05a,#78d26e,#28bec8,#3c5ae6)',
  snow: 'linear-gradient(90deg,transparent,#dceeff,#ffffff)',
};

const MAG_NODES: Array<[string, string, number, number]> = [
  ['KAK', 'Kakioka, JP', 36.23, 140.19], ['MMB', 'Memambetsu, JP', 43.91, 144.19],
  ['BMT', 'Beijing, CN', 40.30, 116.20], ['LZH', 'Lanzhou, CN', 36.09, 103.84],
  ['HON', 'Honolulu, US', 21.32, -158.0], ['BOU', 'Boulder, US', 40.14, -105.24],
  ['FRD', 'Fredericksburg, US', 38.20, -77.37], ['CMO', 'College, AK', 64.87, -147.86],
  ['NGK', 'Niemegk, DE', 52.07, 12.68], ['ESK', 'Eskdalemuir, UK', 55.31, -3.21],
  ['CLF', 'Chambon, FR', 48.03, 2.26], ['SPT', 'San Pablo, ES', 39.55, -4.35],
  ['IZN', 'Iznik, TR', 40.50, 29.73], ['HER', 'Hermanus, ZA', -34.43, 19.23],
  ['VSS', 'Vassouras, BR', -22.40, -43.65], ['CNB', 'Canberra, AU', -35.32, 149.36],
  ['EYR', 'Eyrewell, NZ', -43.42, 172.35], ['ABK', 'Abisko, SE', 68.36, 18.82],
];

const NANKAI_POLY: Array<[number, number]> = [
  [34.9, 138.6], [33.9, 137.0], [33.2, 135.2], [32.3, 133.2], [31.3, 131.8],
  [30.6, 132.8], [31.6, 134.8], [32.6, 136.8], [33.6, 138.4], [34.4, 139.2],
];

const JP_VOLCANOES: Array<[string, number, number]> = [
  ['Sakurajima 桜島', 31.59, 130.66], ['Mt. Aso 阿蘇山', 32.88, 131.10],
  ['Mt. Fuji 富士山', 35.36, 138.73], ['Mt. Asama 浅間山', 36.40, 138.52],
  ['Suwanosejima', 29.64, 129.71],
];

function haversineKm(la1: number, lo1: number, la2: number, lo2: number): number {
  const R = 6371;
  const dLa = ((la2 - la1) * Math.PI) / 180;
  const dLo = ((lo2 - lo1) * Math.PI) / 180;
  const a = Math.sin(dLa / 2) ** 2 + Math.cos((la1 * Math.PI) / 180) * Math.cos((la2 * Math.PI) / 180) * Math.sin(dLo / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function bearingDeg(la1: number, lo1: number, la2: number, lo2: number): number {
  const r1 = (la1 * Math.PI) / 180, r2 = (la2 * Math.PI) / 180, dl = ((lo2 - lo1) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(r2);
  const x = Math.cos(r1) * Math.sin(r2) - Math.sin(r1) * Math.cos(r2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function drawIsobars(ctx: CanvasRenderingContext2D, field: GridField, hourIdx: number, W: number, H: number) {
  const { nx, ny, data } = field;
  const pres = data['pressure_msl'];
  if (!pres) return;
  const val = (i: number, j: number) => pres[j * nx + i]?.[hourIdx] ?? 1013;
  let min = Infinity, max = -Infinity;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = val(i, j); if (v < min) min = v; if (v > max) max = v; }
  const xAt = (i: number) => (i / Math.max(1, nx - 1)) * W;
  const yAt = (j: number) => (1 - j / Math.max(1, ny - 1)) * H;
  ctx.strokeStyle = 'rgba(8,18,30,0.62)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let lv = Math.ceil(min / 5) * 5; lv <= max; lv += 5) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const v00 = val(i, j), v10 = val(i + 1, j), v11 = val(i + 1, j + 1), v01 = val(i, j + 1);
        const pts: Array<[number, number]> = [];
        const edge = (v1: number, v2: number, x1: number, y1: number, x2: number, y2: number) => {
          if ((v1 - lv) * (v2 - lv) < 0) {
            const t = (lv - v1) / (v2 - v1);
            pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
          }
        };
        edge(v00, v10, xAt(i), yAt(j), xAt(i + 1), yAt(j));
        edge(v10, v11, xAt(i + 1), yAt(j), xAt(i + 1), yAt(j + 1));
        edge(v11, v01, xAt(i + 1), yAt(j + 1), xAt(i), yAt(j + 1));
        edge(v01, v00, xAt(i), yAt(j + 1), xAt(i), yAt(j));
        if (pts.length === 2) { ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); }
        else if (pts.length === 4) {
          ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]);
          ctx.moveTo(pts[2][0], pts[2][1]); ctx.lineTo(pts[3][0], pts[3][1]);
        }
      }
    }
  }
  ctx.stroke();
}

function spcColorFromField(field: GridField, hi: number, lat: number, lon: number, spc: SpcOverlayId): [number, number, number, number] {
  const cape = sampleField(field, 'cape', hi, lat, lon);
  const gust = sampleField(field, 'wind_gusts_10m', hi, lat, lon);
  const rain = sampleField(field, 'precipitation', hi, lat, lon);
  const tor = Math.min(0.45, (cape > 750 && gust > 42 ? 0.04 : 0) + Math.max(0, (cape - 450) / 14000) + Math.max(0, (gust - 55) / 340));
  const hail = Math.min(0.60, (cape > 550 ? (cape - 350) / 8500 : 0) + (rain > 4 ? 0.04 : 0));
  const wind = Math.min(0.75, Math.max(0, (gust - 35) / 135) + (cape > 900 ? 0.05 : 0));
  const ltg = Math.min(0.95, Math.max(0, (cape - 60) / 1500) + (rain > 6 ? 0.2 : 0));
  const hr = Math.min(0.95, rain / 12);

  if (spc === 'categorical') {
    const c = catFromProb(tor, hail, wind, ltg);
    if (c === 'none') return [0, 0, 0, 0];
    const n = parseInt(CAT_META[c].color.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 168];
  }
  const p = spc === 'tornado' ? tor : spc === 'hail' ? hail : spc === 'wind' ? wind : spc === 'lightning' ? ltg : hr;
  const stops = HAZARD_LEGENDS[spc] || HAZARD_LEGENDS.wind;
  if (p < parseFloat(stops[0].pct) / 100) return [0, 0, 0, 0];
  let hex = stops[0].color;
  for (const s of stops) if (p >= parseFloat(s.pct) / 100) hex = s.color;
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 170];
}

interface Props {
  selectedLoc: SharedLocation;
  onSelectLoc: (loc: SharedLocation) => void;
  favorites: SharedLocation[];
  onToggleFav: () => void;
  model: WindyModelId;
  onModelChange: (m: WindyModelId) => void;
  units: WindyUnits;
  totalHour: number;
  onTotalHourChange: (h: number | ((prev: number) => number)) => void;
  baseDate: Date;
  nowHour: number;
  selectedISO: string;
  flySignal: { lat: number; lon: number; zoom?: number; seq: number } | null;
  onJumpSection: (id: string, sub?: string) => void;
  onStatsUpdate: (patch: Partial<GlobalPulseStats>) => void;
}

export const UnifiedMapCockpit: React.FC<Props> = ({
  selectedLoc,
  onSelectLoc,
  favorites,
  onToggleFav,
  model,
  onModelChange,
  units,
  totalHour,
  onTotalHourChange,
  baseDate,
  nowHour,
  selectedISO,
  flySignal,
  onJumpSection,
  onStatsUpdate,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const rasterRef = useRef<L.ImageOverlay | null>(null);
  const radarRef = useRef<L.TileLayer | null>(null);
  const satRef = useRef<L.TileLayer | null>(null);
  const stationsRef = useRef<L.LayerGroup | null>(null);
  const cycloneRef = useRef<L.LayerGroup | null>(null);
  const geoRef = useRef<L.LayerGroup | null>(null);
  const pickerRef = useRef<L.LayerGroup | null>(null);
  const measureRef = useRef<L.LayerGroup | null>(null);

  const fieldRef = useRef<GridField | null>(null);
  const hourRef = useRef(0);
  const layerRef = useRef<WindyLayerId>('wind');
  const measureModeRef = useRef(false);
  const hoverThrottleRef = useRef(0);
  const moveTimerRef = useRef<number | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [basemap, setBasemap] = useState<BasemapId>('dark');
  const [railTab, setRailTab] = useState<RailTab>('wx');
  const [layer, setLayer] = useState<WindyLayerId>('wind');
  const [spcOverlay, setSpcOverlay] = useState<SpcOverlayId>('none');
  const [levelId, setLevelId] = useState('surface');
  const [particlesOn, setParticlesOn] = useState(true);
  const [radarOn, setRadarOn] = useState(false);
  const [satelliteOn, setSatelliteOn] = useState(false);
  const [spcRingOn, setSpcRingOn] = useState(true);

  // Geohazard overlay toggles
  const [eqOn, setEqOn] = useState(true);
  const [eqFeed, setEqFeed] = useState<EqFeed>('2.5_day');
  const [minMag, setMinMag] = useState(2.5);
  const [eqGlow, setEqGlow] = useState(true);
  const [eonetOn, setEonetOn] = useState(true);
  const [stationsOn, setStationsOn] = useState(true);
  const [cyclonesOn, setCyclonesOn] = useState(true);
  const [magOn, setMagOn] = useState(false);
  const [nankaiOn, setNankaiOn] = useState(false);

  // Measure tool
  const [measureOn, setMeasureOn] = useState(false);
  const [measurePts, setMeasurePts] = useState<Array<[number, number]>>([]);
  useLayoutEffect(() => { measureModeRef.current = measureOn; });

  // Floating drawer toggle
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [miniOpen, setMiniOpen] = useState(true);

  const [playing, setPlaying] = useState(false);
  const [boundsTick, setBoundsTick] = useState(0);
  const [field, setField] = useState<GridField | null>(null);
  const [fieldLoading, setFieldLoading] = useState(false);
  const [fieldError, setFieldError] = useState('');

  const [searchQ, setSearchQ] = useState('');
  const [suggestions, setSuggestions] = useState<GeoPlace[]>([]);
  const searchTimer = useRef<number | null>(null);
  const [hover, setHover] = useState<{ lat: number; lon: number; temp: number; windSpeed: number; windDir: number; metric: number } | null>(null);
  const [notice, setNotice] = useState('');

  // Live feeds
  const [stationRows, setStationRows] = useState<any[] | null>(null);
  const [quakes, setQuakes] = useState<any[]>([]);
  const [eonetEvents, setEonetEvents] = useState<any[]>([]);
  const [liveCyclones, setLiveCyclones] = useState<CycloneDef[]>([]);
  const [radarFrames, setRadarFrames] = useState<Array<{ time: number; path: string }>>([]);
  const [radarFrameIdx, setRadarFrameIdx] = useState(0);
  const [satFrames, setSatFrames] = useState<Array<{ time: number; path: string }>>([]);
  const [satFrameIdx, setSatFrameIdx] = useState(0);
  const [radarHost, setRadarHost] = useState('https://tilecache.rainviewer.com');

  const level = useMemo(() => WINDY_LEVELS.find((l) => l.id === levelId) || WINDY_LEVELS[0], [levelId]);
  const chunkDay = Math.floor(Math.floor(totalHour / 24) / 3) * 3;
  const chunkStartDate = useMemo(() => isoDate(new Date(baseDate.getTime() + chunkDay * 86400000)), [baseDate, chunkDay]);
  const selectedDate = useMemo(() => isoDate(new Date(baseDate.getTime() + Math.floor(totalHour / 24) * 86400000)), [baseDate, totalHour]);
  const selectedHourOfDay = totalHour % 24;
  const hourIdx = useMemo(() => (field ? gridHourIndex(field, selectedDate, selectedHourOfDay) : selectedHourOfDay), [field, selectedDate, selectedHourOfDay]);
  const selectedDateObj = useMemo(() => new Date(baseDate.getTime() + totalHour * 3600000), [baseDate, totalHour]);

  const isFav = useMemo(
    () => favorites.some((f) => Math.abs(f.lat - selectedLoc.lat) < 0.02 && Math.abs(f.lon - selectedLoc.lon) < 0.02),
    [favorites, selectedLoc]
  );

  useLayoutEffect(() => { hourRef.current = hourIdx; });
  useLayoutEffect(() => { fieldRef.current = field; });
  useLayoutEffect(() => { layerRef.current = layer; });

  const weekdayCn = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][selectedDateObj.getUTCDay()];
  const dayOffsetLabel = Math.floor(totalHour / 24) === 0 ? '今天' : `+${Math.floor(totalHour / 24)}天`;
  const selectLocRef = useRef(onSelectLoc);
  useLayoutEffect(() => { selectLocRef.current = onSelectLoc; });

  // Map init
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, { zoomControl: false, worldCopyJump: true, preferCanvas: true, scrollWheelZoom: true });
    map.setView([selectedLoc.lat, selectedLoc.lon], 4);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    tileRef.current = L.tileLayer(BASEMAPS.dark, { attribution: '© OSM · Esri · Open-Meteo · USGS · NASA', maxZoom: 18 }).addTo(map);
    geoRef.current = L.layerGroup().addTo(map);
    cycloneRef.current = L.layerGroup().addTo(map);
    stationsRef.current = L.layerGroup().addTo(map);
    measureRef.current = L.layerGroup().addTo(map);
    pickerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setMapReady(true);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      if (measureModeRef.current) {
        setMeasurePts((prev) => [...prev, [lat, lng]]);
        return;
      }
      const fallback = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(2)}°${lng >= 0 ? 'E' : 'W'}`;
      selectLocRef.current({ lat, lon: lng, label: fallback });
      reversePlace(lat, lng, 'en').then((name) => {
        selectLocRef.current({ lat, lon: lng, label: name });
      });
    });

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      const now = Date.now();
      if (now - hoverThrottleRef.current < 90) return;
      hoverThrottleRef.current = now;
      const f = fieldRef.current;
      if (!f) return;
      const hi = hourRef.current;
      const { lat, lng } = e.latlng;
      setHover({
        lat, lon: lng,
        temp: sampleField(f, 'temperature_2m', hi, lat, lng),
        windSpeed: sampleField(f, f.level.windVar, hi, lat, lng),
        windDir: sampleField(f, f.level.dirVar, hi, lat, lng),
        metric: sampleField(f, metricVarForLayer(layerRef.current, f.level), hi, lat, lng),
      });
    });

    map.on('moveend', () => {
      if (moveTimerRef.current) window.clearTimeout(moveTimerRef.current);
      moveTimerRef.current = window.setTimeout(() => setBoundsTick((t) => t + 1), 650);
    });

    return () => { map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // External fly signal
  useEffect(() => {
    if (!flySignal || !mapRef.current || !mapReady) return;
    mapRef.current.flyTo([flySignal.lat, flySignal.lon], flySignal.zoom ?? 7, { duration: 0.75 });
  }, [flySignal, mapReady]);

  // Basemap switch
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    tileRef.current = L.tileLayer(BASEMAPS[basemap], { attribution: '© OSM · Esri · Open-Meteo · USGS · NASA', maxZoom: 18 }).addTo(map);
    tileRef.current.bringToBack();
  }, [basemap, mapReady]);

  // Selected location pin + 40 km SPC ring
  useEffect(() => {
    const group = pickerRef.current;
    if (!group || !mapReady) return;
    group.clearLayers();
    if (spcRingOn) {
      L.circle([selectedLoc.lat, selectedLoc.lon], {
        radius: 40000, color: '#4ade80', fillColor: '#4ade80', fillOpacity: 0.09, weight: 1.4, dashArray: '5 5',
      }).addTo(group);
    }
    const cm = L.circleMarker([selectedLoc.lat, selectedLoc.lon], {
      radius: 9, color: '#fff', weight: 2.5, fillColor: '#e11d2e', fillOpacity: 0.95,
    }).addTo(group);
    cm.bindPopup(`<b>${selectedLoc.label}</b><br/>${selectedLoc.lat.toFixed(3)}, ${selectedLoc.lon.toFixed(3)}<br/><small>已同步至下方单点全维分析</small>`);
  }, [selectedLoc, spcRingOn, mapReady]);

  // Measure polyline
  useEffect(() => {
    const group = measureRef.current;
    if (!group || !mapReady) return;
    group.clearLayers();
    if (!measurePts.length) return;
    if (measurePts.length >= 2) {
      L.polyline(measurePts, { color: '#fbbf24', weight: 2.8, dashArray: '6 5' }).addTo(group);
    }
    measurePts.forEach(([la, lo], i) => {
      L.circleMarker([la, lo], { radius: 5, color: '#000', weight: 1.5, fillColor: '#fbbf24', fillOpacity: 1 })
        .bindTooltip(i === 0 ? '起点' : `P${i + 1}`, { direction: 'top' })
        .addTo(group);
    });
  }, [measurePts, mapReady]);

  const measureTotal = useMemo(() => {
    let km = 0;
    for (let i = 1; i < measurePts.length; i++) {
      km += haversineKm(measurePts[i - 1][0], measurePts[i - 1][1], measurePts[i][0], measurePts[i][1]);
    }
    const brg = measurePts.length >= 2
      ? Math.round(bearingDeg(measurePts[measurePts.length - 2][0], measurePts[measurePts.length - 2][1], measurePts[measurePts.length - 1][0], measurePts[measurePts.length - 1][1]))
      : null;
    return { km, nm: km / 1.852, brg };
  }, [measurePts]);

  // Fetch 3-day grid field (5° snapped, 9x6 cached)
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    let active = true;
    setFieldLoading(true);
    setFieldError('');
    const b = mapRef.current.getBounds().pad(0.12);
    fetchGridField(
      { minLat: b.getSouth(), maxLat: b.getNorth(), minLon: b.getWest(), maxLon: b.getEast() },
      model, level, chunkStartDate
    ).then((f) => {
      if (!active) return;
      if (f) setField(f);
      else setFieldError('风场网格限流，请稍后重试');
      setFieldLoading(false);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, model, levelId, chunkStartDate, boundsTick]);

  // Raster overlay (either Windy metric OR SPC convective overlay, using same field!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !field) return;
    if (spcOverlay === 'none' && layer === 'wind') {
      if (rasterRef.current) { map.removeLayer(rasterRef.current); rasterRef.current = null; }
      return;
    }
    const W = 420, H = 280;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(W, H);
    const minLat = field.lats[0], maxLat = field.lats[field.ny - 1];
    const minLon = field.lons[0], maxLon = field.lons[field.nx - 1];
    const varName = metricVarForLayer(layer, field.level);
    for (let y = 0; y < H; y++) {
      const lat = maxLat - (y / (H - 1)) * (maxLat - minLat);
      for (let x = 0; x < W; x++) {
        const lon = minLon + (x / (W - 1)) * (maxLon - minLon);
        const [r, g, b, a] = spcOverlay !== 'none'
          ? spcColorFromField(field, hourIdx, lat, lon, spcOverlay)
          : layerColor(layer, sampleField(field, varName, hourIdx, lat, lon));
        const o = (y * W + x) * 4;
        img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
    if (spcOverlay === 'none' && layer === 'pressure') drawIsobars(ctx, field, hourIdx, W, H);
    const url = cv.toDataURL('image/png');
    const bounds = L.latLngBounds([[minLat, minLon], [maxLat, maxLon]]);
    if (rasterRef.current) {
      rasterRef.current.setUrl(url);
      rasterRef.current.setBounds(bounds);
    } else {
      rasterRef.current = L.imageOverlay(url, bounds, { opacity: 0.84, interactive: false }).addTo(map);
    }
  }, [field, layer, spcOverlay, hourIdx, mapReady]);

  // Playback
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      onTotalHourChange((h) => (h >= 239 ? 0 : h + 1));
    }, 750);
    return () => window.clearInterval(id);
  }, [playing, onTotalHourChange]);

  // Wind particles inside Leaflet container
  useEffect(() => {
    if (!mapReady || !field || !particlesOn) return;
    const map = mapRef.current;
    if (!map) return;
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:450;';
    map.getContainer().appendChild(cv);
    const ctx = cv.getContext('2d');
    if (!ctx) { cv.remove(); return; }

    const resize = () => {
      cv.width = mapElRef.current?.clientWidth || window.innerWidth;
      cv.height = mapElRef.current?.clientHeight || 600;
    };
    const clearCv = () => ctx.clearRect(0, 0, cv.width, cv.height);
    resize();
    map.on('resize', resize);
    map.on('movestart zoomstart', clearCv);

    type P = { lat: number; lon: number; age: number; max: number };
    const spawn = (): P => {
      const b = map.getBounds();
      return {
        lat: b.getSouth() + Math.random() * (b.getNorth() - b.getSouth()),
        lon: b.getWest() + Math.random() * (b.getEast() - b.getWest()),
        age: 0, max: 40 + Math.random() * 55,
      };
    };
    const particles: P[] = Array.from({ length: 620 }, spawn);
    let raf = 0;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const f = fieldRef.current;
      if (!f || document.hidden) return;
      const hi = hourRef.current;
      let maxW = 1;
      const spdArr = f.data[f.level.windVar];
      if (spdArr) for (let i = 0; i < spdArr.length; i++) { const v = spdArr[i]?.[hi] || 0; if (v > maxW) maxW = v; }
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = 1.15;

      for (const p of particles) {
        p.age++;
        const speed = sampleField(f, f.level.windVar, hi, p.lat, p.lon);
        if (speed < 1.5 || p.age > p.max) { Object.assign(p, spawn()); continue; }
        const dir = sampleField(f, f.level.dirVar, hi, p.lat, p.lon);
        const rad = (dir * Math.PI) / 180;
        const ux = -Math.sin(rad), uy = Math.cos(rad);
        const step = 0.5 + (speed / maxW) * 3.1;
        const pt = map.latLngToContainerPoint(L.latLng(p.lat, p.lon));
        const nx = pt.x + ux * step, ny = pt.y + uy * step;
        if (nx < -20 || ny < -20 || nx > cv.width + 20 || ny > cv.height + 20) { Object.assign(p, spawn()); continue; }
        const nll = map.containerPointToLatLng(L.point(nx, ny));
        p.lat = nll.lat; p.lon = nll.lng;
        ctx.strokeStyle = `rgba(255,255,255,${(0.18 + (speed / maxW) * 0.62).toFixed(2)})`;
        ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(nx, ny); ctx.stroke();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      map.off('resize', resize);
      map.off('movestart zoomstart', clearCv);
      cv.remove();
    };
  }, [mapReady, field, particlesOn]);

  // RainViewer metadata
  useEffect(() => {
    fetch('https://api.rainviewer.com/public/weather-maps.json')
      .then((r) => r.json())
      .then((d) => {
        if (d?.host) setRadarHost(d.host);
        const past = d?.radar?.past || [];
        setRadarFrames(past);
        if (past.length) setRadarFrameIdx(past.length - 1);
        const sat = d?.satellite?.infrared || [];
        setSatFrames(sat);
        if (sat.length) setSatFrameIdx(sat.length - 1);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!radarOn || !radarFrames.length) return;
    const id = window.setInterval(() => setRadarFrameIdx((i) => (i + 1) % radarFrames.length), 850);
    return () => window.clearInterval(id);
  }, [radarOn, radarFrames.length]);

  useEffect(() => {
    if (!radarOn || !radarFrames.length || !mapReady || !mapRef.current) {
      if (radarRef.current && mapRef.current) { mapRef.current.removeLayer(radarRef.current); radarRef.current = null; }
      return;
    }
    const path = radarFrames[radarFrameIdx]?.path;
    if (!path) return;
    const url = `${radarHost}${path}/256/{z}/{x}/{y}/4/1_1.png`;
    if (radarRef.current) radarRef.current.setUrl(url);
    else radarRef.current = L.tileLayer(url, { opacity: 0.75, zIndex: 320 }).addTo(mapRef.current);
  }, [radarOn, radarFrames, radarFrameIdx, radarHost, mapReady]);

  useEffect(() => {
    if (!satelliteOn || !satFrames.length) return;
    const id = window.setInterval(() => setSatFrameIdx((i) => (i + 1) % satFrames.length), 950);
    return () => window.clearInterval(id);
  }, [satelliteOn, satFrames.length]);

  useEffect(() => {
    if (!satelliteOn || !satFrames.length || !mapReady || !mapRef.current) {
      if (satRef.current && mapRef.current) { mapRef.current.removeLayer(satRef.current); satRef.current = null; }
      return;
    }
    const path = satFrames[satFrameIdx]?.path;
    if (!path) return;
    const url = `${radarHost}${path}/256/{z}/{x}/{y}/0/0_0.png`;
    if (satRef.current) satRef.current.setUrl(url);
    else satRef.current = L.tileLayer(url, { opacity: 0.55, zIndex: 330 }).addTo(mapRef.current);
  }, [satelliteOn, satFrames, satFrameIdx, radarHost, mapReady]);

  // USGS Earthquakes
  useEffect(() => {
    let active = true;
    fetch(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${eqFeed}.geojson`)
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d?.features) return;
        const feats = d.features.slice(0, 260);
        setQuakes(feats);
        let peakMag = 0, peakPlace = '', tsu = 0;
        for (const f of feats) {
          const m = Number(f.properties?.mag || 0);
          if (m > peakMag) { peakMag = m; peakPlace = f.properties?.place || ''; }
          if (f.properties?.tsunami > 0) tsu++;
        }
        onStatsUpdate({ eqCount: feats.length, peakMag, peakPlace, tsunamiFlags: tsu });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [eqFeed, onStatsUpdate]);

  // NASA EONET + Live Cyclones + NOAA Kp/G-scale (once)
  useEffect(() => {
    fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=60')
      .then((r) => r.json())
      .then((d) => {
        const evs = d?.events || [];
        setEonetEvents(evs);
        const cycs: CycloneDef[] = [];
        for (const ev of evs) {
          if (ev.categories?.[0]?.id !== 'severeStorms') continue;
          const pts: Array<[number, number, number]> = [];
          for (const g of ev.geometry || []) {
            if (g.type === 'Point' && Array.isArray(g.coordinates)) {
              pts.push([g.coordinates[1], g.coordinates[0], Number(g.magnitudeValue || 55) || 55]);
            }
          }
          if (pts.length) {
            const peak = Math.max(...pts.map((p) => p[2]));
            cycs.push({
              id: ev.id, name: ev.title, nameCn: '实时活跃', season: new Date().getUTCFullYear(),
              basin: 'NASA EONET Live', peakKt: peak,
              category: peak >= 100 ? 'Super TY' : peak >= 64 ? 'TY / Hurricane' : 'Storm', track: pts,
            });
          }
        }
        setLiveCyclones(cycs);
        onStatsUpdate({ eonetCount: evs.length, liveCyclones: cycs.length });
      })
      .catch(() => {});

    Promise.allSettled([
      fetch('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json').then((r) => r.json()),
      fetch('https://services.swpc.noaa.gov/products/noaa-scales.json').then((r) => r.json()),
    ]).then(([kpR, scR]) => {
      const kp = kpR.status === 'fulfilled' && Array.isArray(kpR.value) && kpR.value.length
        ? Number(kpR.value[kpR.value.length - 1].estimated_kp ?? kpR.value[kpR.value.length - 1].kp_index ?? 0)
        : null;
      const g = scR.status === 'fulfilled' ? `G${scR.value?.['0']?.G?.Scale ?? '0'}` : 'G0';
      onStatsUpdate({ kp, noaaG: g });
    });
  }, [onStatsUpdate]);

  // Render geohazard overlays (EQ, EONET, Magnetometers, Nankai, Volcanoes)
  useEffect(() => {
    const group = geoRef.current;
    if (!group || !mapReady) return;
    group.clearLayers();
    if (nankaiOn) {
      L.polygon(NANKAI_POLY, { color: '#ff0066', fillColor: '#ff0066', fillOpacity: 0.16, weight: 1.5 })
        .bindPopup('<b>南海海槽大地震孕震区</b><br/>30年内 M8–9 级概率 ~70–80%').addTo(group);
      for (const [name, la, lo] of JP_VOLCANOES) {
        L.circleMarker([la, lo], { radius: 5.5, color: '#fff', fillColor: '#ff4500', fillOpacity: 0.95, weight: 1.2 })
          .bindPopup(`<b>🌋 ${name}</b>`).addTo(group);
      }
    }
    if (eqOn) {
      for (const f of quakes) {
        const m = Number(f.properties?.mag || 0);
        if (m < minMag) continue;
        const [lo, la, dp] = f.geometry?.coordinates || [0, 0, 0];
        const col = dp < 30 ? '#fb7185' : dp < 100 ? '#fbbf24' : '#38bdf8';
        const r = Math.max(3.2, (m - 1.5) * 2.8);
        if (eqGlow && m >= 4.0) {
          L.circleMarker([la, lo], { radius: r * 2.2, color: col, fillColor: col, fillOpacity: 0.13, weight: 0, interactive: false }).addTo(group);
        }
        L.circleMarker([la, lo], { radius: r, color: col, fillColor: col, fillOpacity: 0.78, weight: 1 })
          .bindPopup(`<b>M${m.toFixed(1)} — ${f.properties.place}</b><br/>震源深度 ${dp} km<br/>${new Date(f.properties.time).toUTCString().slice(0, 22)}${f.properties.tsunami ? '<br/><b style="color:#fb7185">⚠ 海啸预警标志</b>' : ''}`)
          .on('click', () => { if (!measureModeRef.current) selectLocRef.current({ lat: la, lon: lo, label: `M${m.toFixed(1)} ${f.properties.place}` }); })
          .addTo(group);
      }
    }
    if (eonetOn) {
      for (const ev of eonetEvents) {
        const g = ev.geometry?.[ev.geometry.length - 1];
        if (!g || g.type !== 'Point') continue;
        const cat = ev.categories?.[0]?.title || 'Event';
        const col = /fire/i.test(cat) ? '#ff7b00' : /volc/i.test(cat) ? '#ff2d78' : /storm/i.test(cat) ? '#38bdf8' : '#4ade80';
        L.circleMarker([g.coordinates[1], g.coordinates[0]], { radius: 5.2, color: '#fff', fillColor: col, fillOpacity: 0.9, weight: 1.1 })
          .bindPopup(`<b>[${cat}]</b><br/>${ev.title}<br/><small>${g.date?.slice(0, 10) || ''}</small>`).addTo(group);
      }
    }
    if (magOn) {
      for (const [code, name, la, lo] of MAG_NODES) {
        L.circleMarker([la, lo], { radius: 5.5, color: '#04121f', fillColor: '#a78bfa', fillOpacity: 0.92, weight: 1.4 })
          .bindPopup(`<b>🧲 INTERMAGNET ${code}</b><br/>${name}`).addTo(group);
      }
    }
  }, [mapReady, eqOn, quakes, minMag, eqGlow, eonetOn, eonetEvents, magOn, nankaiOn]);

  // Stations (cached)
  useEffect(() => {
    if (!stationsOn || !mapReady || stationRows) return;
    let active = true;
    const lats = WINDY_STATIONS.map((s) => s.lat).join(',');
    const lons = WINDY_STATIONS.map((s) => s.lon).join(',');
    omFetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation&timezone=UTC`, 600_000)
      .then((j) => { if (active) setStationRows(Array.isArray(j) ? j : [j]); })
      .catch(() => {});
    return () => { active = false; };
  }, [stationsOn, mapReady, stationRows]);

  useEffect(() => {
    const group = stationsRef.current;
    if (!group || !mapReady) return;
    group.clearLayers();
    if (!stationsOn || !stationRows) return;
    WINDY_STATIONS.forEach((s, i) => {
      const cur = stationRows[i]?.current;
      if (!cur) return;
      const tVal = units.temp === 'F' ? Math.round(cur.temperature_2m * 1.8 + 32) : Math.round(cur.temperature_2m);
      const icon = L.divIcon({
        className: 'windy-station-wrap',
        html: `<div class="windy-station">${tVal}°</div>`,
        iconSize: [34, 20], iconAnchor: [17, 10],
      });
      L.marker([s.lat, s.lon], { icon })
        .bindPopup(`<b>${s.code} · ${s.name}</b><br/>${fmtTemp(cur.temperature_2m, units)} · ${fmtWind(cur.wind_speed_10m, units)} (阵风 ${fmtWind(cur.wind_gusts_10m, units)})`)
        .on('click', () => { if (!measureModeRef.current) onSelectLoc({ lat: s.lat, lon: s.lon, label: `${s.code} ${s.name}` }); })
        .addTo(group);
    });
  }, [stationsOn, stationRows, mapReady, units, onSelectLoc]);

  // Cyclones
  useEffect(() => {
    const group = cycloneRef.current;
    if (!group || !mapReady) return;
    group.clearLayers();
    if (!cyclonesOn) return;
    for (const cy of [...liveCyclones, ...WINDY_CYCLONES]) {
      const isLive = cy.basin === 'NASA EONET Live';
      if (cy.track.length >= 2) {
        L.polyline(cy.track.map(([la, lo]) => [la, lo] as L.LatLngExpression), {
          color: cycloneColor(cy.peakKt), weight: isLive ? 3.2 : 2, opacity: isLive ? 0.95 : 0.65, dashArray: isLive ? undefined : '5 4',
        }).bindPopup(`<b>${isLive ? '🔴 LIVE ' : '📁 '}${cy.name} ${cy.nameCn} (${cy.season})</b><br/>${cy.basin} · 峰值 ${cy.peakKt} kt · ${cy.category}`).addTo(group);
      }
      for (const [la, lo, kt] of cy.track) {
        L.circleMarker([la, lo], { radius: isLive ? 5.8 : 3.8, color: '#fff', weight: 1.1, fillColor: cycloneColor(kt), fillOpacity: 0.92 })
          .bindPopup(`<b>${isLive ? '🔴 ' : ''}${cy.name}</b> · ${kt} kt`).addTo(group);
      }
    }
  }, [cyclonesOn, liveCyclones, mapReady]);

  // Search
  const onSearchChange = (v: string) => {
    setSearchQ(v);
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    if (v.trim().length < 2) { setSuggestions([]); return; }
    searchTimer.current = window.setTimeout(async () => setSuggestions(await searchPlaces(v, { limit: 6 })), 300);
  };

  const flyToPlace = useCallback((lat: number, lon: number, label: string, zoom = 7) => {
    mapRef.current?.flyTo([lat, lon], zoom, { duration: 0.75 });
    onSelectLoc({ lat, lon, label });
    setSuggestions([]);
    setSearchQ(label);
  }, [onSelectLoc]);

  const submitSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const first = suggestions[0] || (await searchPlaces(searchQ, { limit: 1 }))[0];
    if (first) flyToPlace(first.lat, first.lon, first.label, 7);
  };

  // Sample snapshot at selectedLoc from current field (zero extra calls)
  const snap = useMemo(() => {
    if (!field) return null;
    const { lat, lon } = selectedLoc;
    const temp = sampleField(field, 'temperature_2m', hourIdx, lat, lon);
    const wind = sampleField(field, field.level.windVar, hourIdx, lat, lon);
    const gust = sampleField(field, 'wind_gusts_10m', hourIdx, lat, lon);
    const rain = sampleField(field, 'precipitation', hourIdx, lat, lon);
    const cape = sampleField(field, 'cape', hourIdx, lat, lon);
    const pres = sampleField(field, 'pressure_msl', hourIdx, lat, lon);
    const cat = catFromProb(
      (cape > 750 && gust > 42 ? 0.04 : 0) + Math.max(0, (cape - 450) / 14000),
      cape > 550 ? (cape - 350) / 8500 : 0,
      Math.max(0, (gust - 35) / 135),
      Math.max(0, (cape - 60) / 1500)
    );
    return { temp, wind, gust, rain, cape, pres, cat };
  }, [field, hourIdx, selectedLoc]);

  const legendRange = useMemo(() => {
    if (!field || (spcOverlay === 'none' && layer === 'wind')) return null;
    if (spcOverlay !== 'none') return null;
    const arr = field.data[metricVarForLayer(layer, field.level)];
    let mn = Infinity, mx = -Infinity;
    if (arr) for (const s of arr) { const v = s[hourIdx]; if (typeof v === 'number') { if (v < mn) mn = v; if (v > mx) mx = v; } }
    if (!Number.isFinite(mn)) return null;
    const fmt = (v: number) => layer === 'temp' || layer === 'dewpoint' ? fmtTemp(v, units) : layer === 'rain' || layer === 'snow' ? fmtPrecip(v, units) : layer === 'pressure' ? fmtPressure(v, units) : layer === 'cape' ? `${Math.round(v)} J/kg` : layer === 'clouds' || layer === 'humidity' ? `${Math.round(v)}%` : fmtWind(v, units);
    return { mn: fmt(mn), mx: fmt(mx) };
  }, [field, layer, spcOverlay, hourIdx, units]);

  const layerDef = WINDY_LAYERS.find((l) => l.id === layer)!;

  return (
    <div id="map" ref={rootRef} className="u-cockpit">
      <div ref={mapElRef} className="windy-map" />

      {/* Top-left search & favorites */}
      <div className="windy-top-left">
        <form className="windy-search" onSubmit={submitSearch}>
          <span style={{ color: '#8ea2b5' }}>⌕</span>
          <input
            value={searchQ}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="搜索全球任意城市 / 街道 / 经纬度…"
          />
          <button
            type="button"
            className="windy-icon-btn"
            title="使用我的位置"
            onClick={() => navigator.geolocation?.getCurrentPosition((p) => {
              const { latitude: la, longitude: lo } = p.coords;
              flyToPlace(la, lo, `${la.toFixed(2)}, ${lo.toFixed(2)}`, 8);
              reversePlace(la, lo, 'en').then((n) => onSelectLoc({ lat: la, lon: lo, label: n }));
            })}
          >◎</button>
        </form>
        {suggestions.length > 0 && (
          <ul className="windy-suggestions">
            {suggestions.map((s, i) => (
              <li key={i}>
                <button type="button" onClick={() => flyToPlace(s.lat, s.lon, s.label, 7)}>
                  📍 {s.label} <span className="mono" style={{ color: '#71869a', fontSize: 10 }}>{s.lat.toFixed(2)}, {s.lon.toFixed(2)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {favorites.length > 0 && (
          <div className="windy-favs">
            {favorites.map((f, i) => (
              <button key={i} type="button" className="windy-fav-chip" onClick={() => flyToPlace(f.lat, f.lon, f.label, 7)}>
                ★ {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top-center forecast model pills */}
      <div className="windy-model-pills">
        {WINDY_MODELS.map((m) => (
          <button key={m.id} type="button" className={`windy-pill ${model === m.id ? 'on' : ''}`} onClick={() => onModelChange(m.id)} title={m.detail}>
            {m.label}
          </button>
        ))}
      </div>

      {/* Top-right map tools */}
      <div className="windy-top-right">
        <select
          value={basemap}
          onChange={(e) => setBasemap(e.target.value as BasemapId)}
          className="windy-tool"
          aria-label="底图切换"
          style={{ paddingRight: 8 }}
        >
          <option value="dark"><BusinessText text="底图: 深灰" /></option>
          <option value="osm"><BusinessText text="底图: 街道" /></option>
          <option value="satellite"><BusinessText text="底图: 卫星" /></option>
          <option value="topo"><BusinessText text="底图: 地形" /></option>
        </select>
        <button
          type="button"
          className={`windy-tool ${measureOn ? 'on' : ''}`}
          onClick={() => {
            if (measureOn) { setMeasureOn(false); setMeasurePts([]); }
            else setMeasureOn(true);
          }}
          title="在地图上点击两点或多点测量大圆距离与方位角"
        ><BusinessText text="📏 测距" /></button>
        <button
          type="button"
          className={`windy-tool ${drawerOpen ? 'on' : ''}`}
          onClick={() => setDrawerOpen(!drawerOpen)}
          title="在地图上直接展开完整预报图/探空"
        ><BusinessText text="📈 悬浮预报" /></button>
        <button
          type="button"
          className="windy-tool"
          title="全屏地图"
          onClick={() => {
            if (document.fullscreenElement) document.exitFullscreen();
            else rootRef.current?.requestFullscreen?.().catch(() => {});
          }}
        >⛶</button>
      </div>

      {/* Measure readout */}
      {measureOn && (
        <div className="windy-loading-chip" style={{ top: 98, borderColor: 'rgba(251,191,36,0.65)', color: '#fde68a', display: 'flex', gap: 10, alignItems: 'center' }}>
          <span>
            📏 {measurePts.length < 2
              ? `已选 ${measurePts.length} 点，请点击地图添加测量点`
              : `${measureTotal.km.toFixed(1)} km · ${measureTotal.nm.toFixed(1)} nm${measureTotal.brg !== null ? ` · 方位 ${measureTotal.brg}°` : ''}`}
          </span>
          {measurePts.length > 0 && (
            <button type="button" style={{ background: '#fbbf24', color: '#000', border: 'none', borderRadius: 99, padding: '2px 8px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }} onClick={() => setMeasurePts([])}><BusinessText text="清空" /></button>
          )}
        </div>
      )}

      {/* Unified Left Layer Rail (3 integrated categories: 气象 / 强天气 / 地灾) */}
      <div className="windy-leftrail">
        <div className="u-rail-tabs">
          <button type="button" className={`u-rail-tab ${railTab === 'wx' ? 'on' : ''}`} onClick={() => setRailTab('wx')}><BusinessText text="气象" /></button>
          <button type="button" className={`u-rail-tab ${railTab === 'spc' ? 'on' : ''}`} onClick={() => setRailTab('spc')}><BusinessText text="强天气" /></button>
          <button type="button" className={`u-rail-tab ${railTab === 'geo' ? 'on' : ''}`} onClick={() => setRailTab('geo')}><BusinessText text="地灾" /></button>
        </div>

        {railTab === 'wx' && (
          <>
            {WINDY_LAYERS.map((l) => (
              <button
                key={l.id}
                type="button"
                className={`windy-rail-btn ${spcOverlay === 'none' && layer === l.id ? 'on' : ''}`}
                onClick={() => { setSpcOverlay('none'); setLayer(l.id); }}
              >
                <span className="windy-rail-icon">{l.icon}</span>
                <span><BusinessText text={l.label} /></span>
              </button>
            ))}
            <div className="windy-rail-sep" />
            <label className="u-hazard-check">
              <input type="checkbox" checked={particlesOn} onChange={(e) => setParticlesOn(e.target.checked)} /><BusinessText text="风粒子流线" /></label>
            <button type="button" className={`windy-rail-btn ${radarOn ? 'on' : ''}`} onClick={() => setRadarOn(!radarOn)}>
              <span className="windy-rail-icon">📡</span>
              <span><BusinessText text="雷达" />{radarOn && radarFrames.length ? ` ${radarFrameIdx + 1}/${radarFrames.length}` : ''}</span>
            </button>
            <button
              type="button"
              className={`windy-rail-btn ${satelliteOn ? 'on' : ''}`}
              onClick={() => {
                if (!satFrames.length) { setNotice('RainViewer 当前暂无卫星红外帧，可使用天气雷达图层。'); setTimeout(() => setNotice(''), 3500); return; }
                setSatelliteOn(!satelliteOn);
              }}
            >
              <span className="windy-rail-icon">🛰️</span>
              <span><BusinessText text="卫星云图" /></span>
            </button>
          </>
        )}

        {railTab === 'spc' && (
          <>
            {([
              ['none', '关闭叠加', '✕'],
              ['categorical', 'SPC 综合', '🏠'],
              ['tornado', '龙卷风', '🌪️'],
              ['hail', '冰雹', '🧊'],
              ['wind', '破坏大风', '💨'],
              ['lightning', '闪电', '⚡'],
              ['heavy_rain', '强降雨', '🌧️'],
            ] as Array<[SpcOverlayId, string, string]>).map(([id, lbl, ic]) => (
              <button
                key={id}
                type="button"
                className={`windy-rail-btn ${spcOverlay === id ? 'on' : ''}`}
                onClick={() => setSpcOverlay(id)}
              >
                <span className="windy-rail-icon">{ic}</span>
                <span><BusinessText text={lbl} /></span>
              </button>
            ))}
            <div className="windy-rail-sep" />
            <label className="u-hazard-check">
              <input type="checkbox" checked={spcRingOn} onChange={(e) => setSpcRingOn(e.target.checked)} /><BusinessText text="40km 半径圈" /></label>
            <button type="button" className="windy-rail-btn" onClick={() => onJumpSection('outlooks')}>
              <span className="windy-rail-icon">🗺</span>
              <span><BusinessText text="14天工作台 ↓" /></span>
            </button>
          </>
        )}

        {railTab === 'geo' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <label className="u-hazard-check"><input type="checkbox" checked={eqOn} onChange={(e) => setEqOn(e.target.checked)} /><BusinessText text="🌐 地震 USGS" /></label>
            {eqOn && (
              <div style={{ padding: '2px 4px 6px', fontSize: 10, color: '#9fb6c9' }}>
                <select
                  value={eqFeed}
                  onChange={(e) => setEqFeed(e.target.value as EqFeed)}
                  style={{ width: '100%', background: '#071422', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.35)', borderRadius: 5, padding: 3, fontSize: 10, marginBottom: 4 }}
                >
                  <option value="2.5_day"><BusinessText text="24h M2.5+" /></option>
                  <option value="4.5_week"><BusinessText text="7d M4.5+" /></option>
                  <option value="4.5_month"><BusinessText text="30d M4.5+" /></option>
                  <option value="significant_month"><BusinessText text="30d 显著" /></option>
                </select>
                <div><BusinessText text="≥ M" />{minMag.toFixed(1)}</div>
                <input type="range" min={2.5} max={6.5} step={0.1} value={minMag} onChange={(e) => setMinMag(parseFloat(e.target.value))} style={{ width: '100%' }} />
                <label style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 2 }}>
                  <input type="checkbox" checked={eqGlow} onChange={(e) => setEqGlow(e.target.checked)} /><BusinessText text="密度光晕" /></label>
              </div>
            )}
            <label className="u-hazard-check"><input type="checkbox" checked={eonetOn} onChange={(e) => setEonetOn(e.target.checked)} /><BusinessText text="🔥 EONET 火/灾" /></label>
            <label className="u-hazard-check"><input type="checkbox" checked={cyclonesOn} onChange={(e) => setCyclonesOn(e.target.checked)} /><BusinessText text="🌀 热带气旋" /></label>
            <label className="u-hazard-check"><input type="checkbox" checked={stationsOn} onChange={(e) => setStationsOn(e.target.checked)} /><BusinessText text="📡 气象站 30" /></label>
            <label className="u-hazard-check"><input type="checkbox" checked={magOn} onChange={(e) => setMagOn(e.target.checked)} /><BusinessText text="🧲 地磁台站" /></label>
            <label className="u-hazard-check"><input type="checkbox" checked={nankaiOn} onChange={(e) => setNankaiOn(e.target.checked)} /><BusinessText text="🌋 南海海槽" /></label>
          </div>
        )}
      </div>

      {/* Right altitude rail */}
      {!drawerOpen && (
        <div className="windy-levelrail">
          <div className="windy-rail-title"><BusinessText text="高度层" /></div>
          {WINDY_LEVELS.map((l) => (
            <button key={l.id} type="button" className={`windy-level-btn ${levelId === l.id ? 'on' : ''}`} onClick={() => setLevelId(l.id)}>
              {l.label}
            </button>
          ))}
        </div>
      )}

      {/* Reopen button when mini-inspector is collapsed */}
      {!drawerOpen && !miniOpen && (
        <button
          type="button"
          className="windy-tool"
          style={{ position: 'absolute', top: 58, right: 112, zIndex: 1100 }}
          onClick={() => setMiniOpen(true)}
        >
          📍 {selectedLoc.label.split(',')[0]}
        </button>
      )}

      {/* Sleek mini-inspector for current shared location */}
      {!drawerOpen && miniOpen && (
        <div className="u-mini-inspector">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                📍 {selectedLoc.label}
              </div>
              <div className="mono" style={{ fontSize: 10, color: '#8ea2b5' }}>
                {Math.abs(selectedLoc.lat).toFixed(2)}°<BusinessText text={selectedLoc.lat >= 0 ? 'N' : 'S'} /> {Math.abs(selectedLoc.lon).toFixed(2)}°<BusinessText text={selectedLoc.lon >= 0 ? 'E' : 'W'} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 2 }}>
              <button type="button" className="windy-icon-btn" style={{ width: 24, height: 24, color: isFav ? '#fbbf24' : '#8ea2b5' }} onClick={onToggleFav} title="收藏"><BusinessText text={isFav ? '★' : '☆'} /></button>
              <button type="button" className="windy-icon-btn" style={{ width: 24, height: 24 }} onClick={() => setMiniOpen(false)} title="收起">−</button>
            </div>
          </div>

          {snap && (
            <div className="metrics">
              <div className="m"><span><BusinessText text="温度 / 气压" /></span><b>{fmtTemp(snap.temp, units)} · {Math.round(snap.pres)}</b></div>
              <div className="m"><span><BusinessText text="风 / 阵风" /></span><b>{fmtWind(snap.wind, units)}</b></div>
              <div className="m"><span><BusinessText text="降水 / CAPE" /></span><b>{fmtPrecip(snap.rain, units)} · {Math.round(snap.cape)}</b></div>
              <div className="m">
                <span><BusinessText text="SPC 估算" /></span>
                <b style={{ color: CAT_META[snap.cat].color }}>{CAT_META[snap.cat].code === '—' ? 'LOW' : CAT_META[snap.cat].code}</b>
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            <button type="button" className="u-btn sm primary" onClick={() => setDrawerOpen(true)}><BusinessText text="📈 预报/探空" /></button>
            <button type="button" className="u-btn sm" onClick={() => onJumpSection('point', 'spot')}><BusinessText text="🌪 强天气Spot" /></button>
            <button type="button" className="u-btn sm" onClick={() => onJumpSection('point', 'risk')}><BusinessText text="🏠 地灾评估" /></button>
            <button type="button" className="u-btn sm" onClick={() => onJumpSection('ai')}><BusinessText text="🤖 问AI助手" /></button>
          </div>
        </div>
      )}

      {/* Full floating WindyPicker drawer (when toggled) */}
      {drawerOpen && (
        <div className="windy-picker-wrap" style={{ top: 58 }}>
          <WindyPicker
            lat={selectedLoc.lat}
            lon={selectedLoc.lon}
            label={selectedLoc.label}
            model={model}
            units={units}
            syncHourISO={selectedISO}
            isFav={isFav}
            onToggleFav={onToggleFav}
            onClose={() => setDrawerOpen(false)}
          />
        </div>
      )}

      {/* Hover readout */}
      {hover && field && (
        <div className="windy-hover-chip mono">
          <span>{Math.abs(hover.lat).toFixed(2)}°<BusinessText text={hover.lat >= 0 ? 'N' : 'S'} /> {Math.abs(hover.lon).toFixed(2)}°<BusinessText text={hover.lon >= 0 ? 'E' : 'W'} /></span>
          <span>{fmtTemp(hover.temp, units)}</span>
          <span>💨 {fmtWind(hover.windSpeed, units)} {Math.round(hover.windDir)}°</span>
          {spcOverlay === 'none' && (
            <span style={{ color: '#7dd3fc' }}>
              {layerDef.label}: {layer === 'temp' || layer === 'dewpoint' ? fmtTemp(hover.metric, units) : layer === 'rain' || layer === 'snow' ? fmtPrecip(hover.metric, units) : layer === 'pressure' ? fmtPressure(hover.metric, units) : layer === 'clouds' || layer === 'humidity' ? `${Math.round(hover.metric)}%` : layer === 'cape' ? `${Math.round(hover.metric)} J/kg` : fmtWind(hover.metric, units)}
            </span>
          )}
        </div>
      )}

      {/* Legend */}
      {spcOverlay !== 'none' ? (
        <div className="windy-legend">
          <span className="windy-legend-title"><BusinessText text="SPC" />{spcOverlay.toUpperCase()}</span>
          <div style={{ display: 'flex', gap: 5, fontSize: 10 }}>
            {(spcOverlay === 'categorical'
              ? (['tstm', 'mrgl', 'slgt', 'enh', 'mdt', 'high'] as const).map((c) => ({ pct: CAT_META[c].code, color: CAT_META[c].color }))
              : (HAZARD_LEGENDS[spcOverlay] || [])
            ).map((s) => (
              <span key={s.pct} className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <i style={{ width: 9, height: 9, borderRadius: 2, background: s.color, display: 'inline-block' }} />{s.pct}
              </span>
            ))}
          </div>
        </div>
      ) : legendRange ? (
        <div className="windy-legend">
          <span className="windy-legend-title">{layerDef.icon} {layerDef.label} · {level.label}</span>
          <span className="windy-legend-bar" style={{ background: LEGEND_GRADIENTS[layer] }} />
          <span className="mono" style={{ fontSize: 10.5, color: '#9fb6c9' }}>{legendRange.mn} → {legendRange.mx}</span>
          {layer === 'pressure' && <span style={{ fontSize: 10, color: '#71869a' }}><BusinessText text="5 hPa 等压线" /></span>}
        </div>
      ) : null}

      {/* Status chips */}
      {fieldLoading && <div className="windy-loading-chip"><BusinessText text="⏳ 加载" />{WINDY_MODELS.find((m) => m.id === model)?.label} · {level.label} · {selectedDate}…</div>}
      {notice && <div className="windy-loading-chip">{notice}</div>}
      {!fieldLoading && model === 'icon_seamless' && totalHour >= 175 && (
        <div className="windy-error-chip"><BusinessText text="ICON 全球预报时效约 7.5 天（当前 +" />{Math.floor(totalHour / 24)}<BusinessText text="天无数据）" /><button type="button" onClick={() => onModelChange('ecmwf_ifs025')}><BusinessText text="切换 ECMWF" /></button>
        </div>
      )}
      {fieldError && !fieldLoading && (
        <div className="windy-error-chip">{fieldError} <button type="button" onClick={() => setBoundsTick((t) => t + 1)}><BusinessText text="重试" /></button></div>
      )}

      {/* Bottom 10-day timeline */}
      <div className="windy-timeline">
        <button type="button" className="windy-play-btn" onClick={() => setPlaying(!playing)} title={playing ? '暂停' : '播放未来10天动画'}>
          <BusinessText text={playing ? '⏸' : '▶'} />
        </button>
        <button type="button" className="windy-now-btn" onClick={() => { setPlaying(false); onTotalHourChange(nowHour); }}><BusinessText text="现在" /></button>
        <div className="windy-timeline-main">
          <div className="windy-timeline-head">
            <span className="windy-clock mono">
              {selectedDateObj.getUTCMonth() + 1}月{selectedDateObj.getUTCDate()}日 {weekdayCn} <b>{pad2(selectedDateObj.getUTCHours())}:00</b><BusinessText text="UTC" /></span>
            <span className="mono" style={{ fontSize: 10.5, color: '#8ea2b5' }}>
              {WINDY_MODELS.find((m) => m.id === model)?.label} · {level.label} · {spcOverlay !== 'none' ? `SPC:${spcOverlay}` : layerDef.label} · {dayOffsetLabel}
            </span>
          </div>
          <input
            type="range" min={0} max={239} step={1} value={totalHour}
            onChange={(e) => { setPlaying(false); onTotalHourChange(Number(e.target.value)); }}
            className="windy-range" aria-label="预报时间轴（未来10天，逐小时）"
          />
          <div className="windy-ticks">
            {Array.from({ length: 40 }, (_, i) => i * 6).map((h) => {
              const d = new Date(baseDate.getTime() + h * 3600000);
              const isMid = h % 24 === 0;
              return (
                <span key={h} className="windy-tick" style={{ left: `${(h / 239) * 100}%` }}>
                  <i className={isMid ? 'tick-major' : 'tick-minor'} />
                  <em>{isMid ? `${d.getUTCMonth() + 1}/${d.getUTCDate()}` : `${pad2(d.getUTCHours())}h`}</em>
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
