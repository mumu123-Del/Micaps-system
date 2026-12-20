
import { afterCommit } from '@/lib/afterCommit';
import { useLayoutEffect } from 'react';
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import {
  DEFAULT_PINNED_LAYERS,
  LAYER_BY_ID,
  OUTDOOR_SPOTS,
  WINDY_ALTITUDES,
  WINDY_LAYERS,
  WINDY_MODELS,
  buildGradientCss,
  cardinalDir,
  fmtLayerValue,
  fmtPress,
  fmtWind,
  formatLegendTicks,
  type WindyAltitudeId,
  type WindyLayerId,
  type WindyModelId,
  type WindyUnits,
} from './windyConfig';
import {
  ensureGridData,
  fetchAirportConditions,
  fetchRainViewer,
  sampleScalar,
  sampleVector,
  type RainViewerData,
  type WeatherGrid,
} from './windyData';
import { WindyCanvasOverlay } from './WindyCanvasOverlay';
import { WindyMeteogram, type MeteogramTab } from './WindyMeteogram';
import { WindyLayerDrawer, type DisplayOverlays } from './WindyLayerDrawer';
import { WindyRoutePanel, WindyAlertsPanel, type AlertEval, type AlertRule } from './WindyRouteAlerts';
import { WindyGlobe } from './WindyGlobe';
import { reverseGeocode } from '../../data/anvilcast';
import { geocodeSearch } from '../../data/geo';

export interface WindyLocation { lat: number; lon: number; label: string; }

type BaseId = 'dark' | 'satellite' | 'topo' | 'light';

const BASE_TILES: Record<BaseId, { url: string; attr: string }> = {
  dark: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', attr: '© Esri' },
  satellite: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attr: '© Esri World Imagery' },
  topo: { url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', attr: '© OpenTopoMap' },
  light: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', attr: '© Esri' },
};

const DEFAULT_FAVS: WindyLocation[] = [
  { label: 'Tokyo', lat: 35.68, lon: 139.69 },
  { label: 'Shanghai', lat: 31.23, lon: 121.47 },
  { label: 'Oklahoma City', lat: 35.47, lon: -97.52 },
  { label: 'London', lat: 51.51, lon: -0.13 },
];

function yesterdayUtcStr(): string {
  const d = new Date(Date.now() - 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export const WindySite: React.FC<{ onPick?: (loc: WindyLocation) => void; height?: number | string }> = ({ onPick, height }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileRef = useRef<L.TileLayer | null>(null);
  const overlayTileRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const poiLayerRef = useRef<L.LayerGroup | null>(null);

  const [mapObj, setMapObj] = useState<L.Map | null>(null);
  const [moveTick, setMoveTick] = useState(0);

  const [basemap, setBasemap] = useState<BaseId>('dark');
  const [view3D, setView3D] = useState(false);
  const [layer, setLayer] = useState<WindyLayerId>('wind');
  const [altitude, setAltitude] = useState<WindyAltitudeId>('surface');
  const [model, setModel] = useState<WindyModelId>('best_match');
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Split-screen compare curtain
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitPct, setSplitPct] = useState(0.5);
  const [splitLayer, setSplitLayer] = useState<WindyLayerId>('rain');
  const [splitModel, setSplitModel] = useState<WindyModelId>('best_match');
  const [splitGrid, setSplitGrid] = useState<WeatherGrid | null>(null);
  const draggingSplit = useRef(false);

  const [pinned, setPinned] = useState<WindyLayerId[]>(() => {
    try {
      const saved = localStorage.getItem('windy-pinned-layers');
      if (saved) {
        const parsed = JSON.parse(saved) as WindyLayerId[];
        const valid = parsed.filter((id) => Boolean(LAYER_BY_ID[id]));
        if (valid.length >= 4) return valid;
      }
    } catch {}
    return DEFAULT_PINNED_LAYERS;
  });
  useEffect(() => { try { localStorage.setItem('windy-pinned-layers', JSON.stringify(pinned)); } catch {} }, [pinned]);

  const [overlays, setOverlays] = useState<DisplayOverlays>({
    particles: true,
    heatmap: true,
    isobars: false,
    gridValues: false,
    airports: false,
    storms: false,
    fires: false,
    quakes: false,
    spots: false,
  });
  const toggleOverlay = (k: keyof DisplayOverlays) => setOverlays((p) => ({ ...p, [k]: !p[k] }));

  const [showUnits, setShowUnits] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [routeMode, setRouteMode] = useState(false);
  const [waypoints, setWaypoints] = useState<Array<{ lat: number; lon: number }>>([]);
  const [tasKt, setTasKt] = useState(120);
  const [tzOffset, setTzOffset] = useState<number | 'local'>('local');
  const [tzOpen, setTzOpen] = useState(false);
  const [layerDetail, setLayerDetail] = useState(false);

  const [units, setUnits] = useState<WindyUnits>(() => {
    try {
      const saved = localStorage.getItem('windy-units-v2');
      if (saved) return { wind: 'kt', temp: 'C', pressure: 'hPa', rain: 'mm', alt: 'm', ...JSON.parse(saved) };
    } catch {}
    return { wind: 'kt', temp: 'C', pressure: 'hPa', rain: 'mm', alt: 'm' };
  });
  useEffect(() => { try { localStorage.setItem('windy-units-v2', JSON.stringify(units)); } catch {} }, [units]);

  const [favs, setFavs] = useState<WindyLocation[]>(() => {
    try {
      const saved = localStorage.getItem('windy-favs-v2');
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_FAVS;
  });
  useEffect(() => { try { localStorage.setItem('windy-favs-v2', JSON.stringify(favs)); } catch {} }, [favs]);

  // Custom weather alert rules
  const [alertRules, setAlertRules] = useState<AlertRule[]>(() => {
    try {
      const saved = localStorage.getItem('windy-alerts');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });
  const [alertEvals, setAlertEvals] = useState<AlertEval[]>([]);
  const [checkingAlerts, setCheckingAlerts] = useState(false);
  useEffect(() => { try { localStorage.setItem('windy-alerts', JSON.stringify(alertRules)); } catch {} }, [alertRules]);

  const checkAlerts = useCallback(async () => {
    if (!alertRules.length) { setAlertEvals([]); return; }
    setCheckingAlerts(true);
    const out: AlertEval[] = [];
    for (const rule of alertRules) {
      try {
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${rule.lat.toFixed(3)}&longitude=${rule.lon.toFixed(3)}&hourly=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m&forecast_days=2&timezone=UTC`);
        const d = await r.json();
        const h = d?.hourly;
        if (!h) continue;
        const arr: number[] =
          rule.metric === 'wind' ? h.wind_speed_10m :
          rule.metric === 'gust' ? h.wind_gusts_10m :
          rule.metric === 'rain' ? h.precipitation :
          h.temperature_2m;
        const isLow = rule.metric === 'temp_lo';
        let bestIdx = 0;
        for (let i = 1; i < arr.length; i++) {
          if (isLow ? arr[i] < arr[bestIdx] : arr[i] > arr[bestIdx]) bestIdx = i;
        }
        const peak = Number(arr[bestIdx] ?? 0);
        const triggered = isLow ? peak <= rule.threshold : peak >= rule.threshold;
        out.push({ rule, triggered, peak, peakTime: h.time?.[bestIdx] || '' });
      } catch {}
    }
    setAlertEvals(out);
    setCheckingAlerts(false);
  }, [alertRules]);

  useEffect(() => afterCommit(() => {
    if (alertRules.length) checkAlerts();
    else setAlertEvals([]);
  }), [alertRules, checkAlerts]);

  const triggeredCount = alertEvals.filter((e) => e.triggered).length;

  // Data grids
  const [grid, setGrid] = useState<WeatherGrid | null>(null);
  const [rvData, setRvData] = useState<RainViewerData | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Initializing weather grid…');

  // Timeline
  const [step, setStep] = useState(0);
  const [radarIdx, setRadarIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(700);

  // Picker & Meteogram
  const [picker, setPicker] = useState<WindyLocation | null>({ lat: 35.68, lon: 139.69, label: 'Tokyo, Japan' });
  const [meteoOpen, setMeteoOpen] = useState(false);
  const [meteoTab, setMeteoTab] = useState<MeteogramTab>('basic');

  // Search
  const [searchQ, setSearchQ] = useState('');
  const [sug, setSug] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const searchTimer = useRef<number | null>(null);
  const fetchTimer = useRef<number | null>(null);
  const fetchSeq = useRef(0);
  const routeModeRef = useRef(routeMode);
  useLayoutEffect(() => { routeModeRef.current = routeMode; });
  const onPickRef = useRef(onPick);
  useLayoutEffect(() => { onPickRef.current = onPick; });

  useEffect(() => {
    if (picker && onPickRef.current) onPickRef.current(picker);
  }, [picker]);

  // 1. Mount Leaflet map
  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    const map = L.map(hostRef.current, {
      center: [31, 128],
      zoom: 4,
      minZoom: 2,
      maxZoom: 16,
      zoomControl: false,
      worldCopyJump: true,
    });
    baseTileRef.current = L.tileLayer(BASE_TILES.dark.url, { attribution: BASE_TILES.dark.attr, maxZoom: 18 }).addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    poiLayerRef.current = L.layerGroup().addTo(map);

    map.on('moveend zoomend resize', () => setMoveTick((t) => t + 1));
    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      if (routeModeRef.current) {
        setWaypoints((prev) => [...prev, { lat, lon: lng }]);
      } else {
        setPicker({ lat, lon: lng, label: `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(2)}°${lng >= 0 ? 'E' : 'W'}` });
        reverseGeocode(lat, lng).then((name) => {
          setPicker((prev) => (prev && Math.abs(prev.lat - lat) < 0.01 ? { ...prev, label: name } : prev));
        });
      }
    });

    mapRef.current = map;
    setMapObj(map);
    const t = window.setTimeout(() => map.invalidateSize(), 200);
    return () => { window.clearTimeout(t); map.remove(); mapRef.current = null; setMapObj(null); };
  }, []);

  // 2. Switch basemap tile
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    if (baseTileRef.current) m.removeLayer(baseTileRef.current);
    const bt = BASE_TILES[basemap];
    baseTileRef.current = L.tileLayer(bt.url, { attribution: bt.attr, maxZoom: 18 }).addTo(m);
    baseTileRef.current.bringToBack();
  }, [basemap]);

  // 3. Fetch RainViewer metadata
  useEffect(() => {
    if ((layer !== 'radar' && layer !== 'radar_sat') || rvData) return;
    fetchRainViewer().then((d) => {
      if (d) { setRvData(d); setRadarIdx(Math.max(0, d.past.length - 1)); }
    });
  }, [layer, rvData]);

  // 4. Manage Live Radar / NASA GIBS Satellite tile layers (6 tile layers)
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    if (overlayTileRef.current) { m.removeLayer(overlayTileRef.current); overlayTileRef.current = null; }
    const tl = LAYER_BY_ID[layer].tileLayer;
    if (!tl) return;

    const dStr = yesterdayUtcStr();
    if ((tl === 'radar' || tl === 'radar_sat') && rvData) {
      const all = [...rvData.past, ...rvData.nowcast];
      const frame = all[Math.min(radarIdx, all.length - 1)];
      if (frame) {
        overlayTileRef.current = L.tileLayer(`${rvData.host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`, {
          opacity: tl === 'radar_sat' ? 0.88 : 0.78, zIndex: 412,
        }).addTo(m);
      }
    } else if (tl === 'satellite') {
      overlayTileRef.current = L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_Brightness_Temp_BandI5_Day/default/${dStr}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png`, { opacity: 0.74, zIndex: 412, maxNativeZoom: 9 }).addTo(m);
    } else if (tl === 'sat_night') {
      overlayTileRef.current = L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_Brightness_Temp_BandI5_Night/default/${dStr}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png`, { opacity: 0.78, zIndex: 412, maxNativeZoom: 9 }).addTo(m);
    } else if (tl === 'sat_vis') {
      overlayTileRef.current = L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${dStr}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`, { opacity: 0.82, zIndex: 412, maxNativeZoom: 9 }).addTo(m);
    } else if (tl === 'sat_cloud_top') {
      overlayTileRef.current = L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Aqua_Cloud_Top_Temp_Day/default/${dStr}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`, { opacity: 0.74, zIndex: 412, maxNativeZoom: 6 }).addTo(m);
    }
  }, [layer, rvData, radarIdx]);

  // 5. Lazy, cached gridded fetch for primary layer + optional split layer/model
  const activeLayerDef = LAYER_BY_ID[layer];
  const loadGrids = useCallback(async () => {
    const m = mapRef.current;
    if (!m) return;
    const b = m.getBounds();
    const padLat = Math.min(10, (b.getNorth() - b.getSouth()) * 0.14);
    const padLon = Math.min(14, (b.getEast() - b.getWest()) * 0.14);
    const bounds = { south: b.getSouth() - padLat, north: b.getNorth() + padLat, west: b.getWest() - padLon, east: b.getEast() + padLon };

    const seq = ++fetchSeq.current;
    setBusy(true);
    setStatusMsg(`Loading ${activeLayerDef.label} (${activeLayerDef.fetchGroup})…`);
    try {
      const g = await ensureGridData(bounds, model, activeLayerDef.fetchGroup, altitude);
      if (seq !== fetchSeq.current) return;
      setGrid(g);

      if (splitEnabled) {
        const sDef = LAYER_BY_ID[splitLayer];
        const useModel = splitModel === model ? model : splitModel;
        const sg = await ensureGridData(bounds, useModel, sDef.fetchGroup, altitude);
        if (seq !== fetchSeq.current) return;
        setSplitGrid(sg);
      } else {
        setSplitGrid(null);
      }

      const fieldArray = g.scalars[layer];
      setStatusMsg(!activeLayerDef.tileLayer && (!fieldArray || !fieldArray.some(Number.isFinite)) ? '所选图层暂无可信资料，不以其他要素填补' : `${model === 'best_match' ? 'AUTO' : model.split('_')[0].toUpperCase()} · $<BusinessText text={activeLayerDef.label} /> · ${altitude} · ${g.nSteps} steps`);
    } catch (e: any) {
      if (seq === fetchSeq.current) setStatusMsg(`Sync error: ${e?.message || 'retry'}`);
    } finally {
      if (seq === fetchSeq.current) setBusy(false);
    }
  }, [activeLayerDef, model, altitude, splitEnabled, splitLayer, splitModel, layer]);

  useEffect(() => {
    if (!mapObj) return;
    if (fetchTimer.current) window.clearTimeout(fetchTimer.current);
    fetchTimer.current = window.setTimeout(loadGrids, 320);
    return () => { if (fetchTimer.current) window.clearTimeout(fetchTimer.current); };
  }, [mapObj, moveTick, loadGrids]);

  // 6. Display on Map POI overlays (Airports, Storms, Fires, Quakes, Surf/PG spots)
  useEffect(() => {
    const grp = poiLayerRef.current;
    if (!grp) return;
    grp.clearLayers();
    let cancelled = false;

    if (overlays.airports) {
      fetchAirportConditions().then((list) => {
        if (cancelled) return;
        for (const a of list) {
          L.marker([a.lat, a.lon], {
            icon: L.divIcon({
              className: '',
              html: `<div style="background:${a.color};color:#051014;font:800 9px monospace;padding:1px 4px;border-radius:4px;border:1px solid #fff;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.6)">${a.icao}</div>`,
              iconSize: [34, 15], iconAnchor: [17, 7],
            }),
          })
            .bindPopup(`<b>✈️ ${a.icao} — ${a.name}</b><br/><b>Model point only · not METAR flight rules</b><br/>Wind: ${fmtWind(a.wind, units.wind)} ${cardinalDir(a.windDir)}<br/>Vis: ${a.visKm} km · Ceiling: unavailable<br/>Temp/Td: ${a.temp.toFixed(1)}° / ${a.dewpoint.toFixed(1)}°C · QNH ${a.qnh} hPa`)
            .addTo(grp);
        }
      }).catch(() => {});
    }

    if (overlays.storms || overlays.fires) {
      fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=80')
        .then((r) => r.json())
        .then((d) => {
          if (cancelled) return;
          for (const ev of d?.events || []) {
            const g = ev.geometry?.[ev.geometry.length - 1];
            if (!g || g.type !== 'Point') continue;
            const [lon, lat] = g.coordinates;
            const cat = ev.categories?.[0]?.title || '';
            const isFire = /fire/i.test(cat);
            const isStorm = /storm|cyclone|volc/i.test(cat);
            if (isFire && !overlays.fires) continue;
            if (!isFire && !(isStorm && overlays.storms)) continue;
            const emoji = isFire ? '🔥' : /volc/i.test(cat) ? '🌋' : '🌀';
            L.marker([lat, lon], {
              icon: L.divIcon({ className: '', html: `<div style="font-size:18px;filter:drop-shadow(0 0 5px #000)">${emoji}</div>`, iconSize: [22, 22], iconAnchor: [11, 11] }),
            }).bindPopup(`<b>${emoji} ${ev.title}</b><br/>${cat} · ${g.date?.slice(0, 10) || ''}`).addTo(grp);
          }
        }).catch(() => {});
    }

    if (overlays.quakes) {
      fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson')
        .then((r) => r.json())
        .then((d) => {
          if (cancelled) return;
          for (const f of (d?.features || []).slice(0, 120)) {
            const [lon, lat, dp] = f.geometry.coordinates;
            const m = Number(f.properties.mag || 0);
            L.circleMarker([lat, lon], {
              radius: Math.max(4, (m - 1.5) * 3), color: m >= 5 ? '#ff0066' : '#ffaa00', fillOpacity: 0.65, weight: 1.2,
            }).bindPopup(`<b>🌎 M${m.toFixed(1)}</b> ${f.properties.place}<br/>Depth ${dp} km`).addTo(grp);
          }
        }).catch(() => {});
    }

    if (overlays.spots) {
      for (const sp of OUTDOOR_SPOTS) {
        const em = sp.kind === 'surf' ? '🏄' : '🪂';
        L.marker([sp.lat, sp.lon], {
          icon: L.divIcon({ className: '', html: `<div style="font-size:16px;filter:drop-shadow(0 0 4px #000)">${em}</div>`, iconSize: [20, 20], iconAnchor: [10, 10] }),
        })
          .bindTooltip(`${em} ${sp.name}`, { direction: 'top' })
          .on('click', () => {
            setPicker({ lat: sp.lat, lon: sp.lon, label: sp.name });
            setMeteoTab(sp.kind === 'surf' ? 'waves' : 'airgram');
            setMeteoOpen(true);
          })
          .addTo(grp);
      }
    }

    return () => { cancelled = true; };
  }, [overlays.airports, overlays.storms, overlays.fires, overlays.quakes, overlays.spots, units.wind]);

  // 7. Picker pin & favorite markers
  useEffect(() => {
    const grp = markersLayerRef.current;
    if (!grp) return;
    grp.clearLayers();
    for (const f of favs) {
      L.circleMarker([f.lat, f.lon], { radius: 4.5, color: '#fff', fillColor: '#ff9800', fillOpacity: 0.9, weight: 1.5 })
        .bindTooltip(`★ ${f.label}`, { direction: 'top', offset: [0, -6] })
        .on('click', () => { setPicker({ ...f }); setMeteoOpen(true); })
        .addTo(grp);
    }
    if (picker) {
      L.marker([picker.lat, picker.lon], {
        icon: L.divIcon({
          className: '',
          html: `<div style="width:16px;height:16px;border-radius:99px;background:#ff6d00;border:2.5px solid #fff;box-shadow:0 0 12px rgba(255,109,0,0.95)"></div>`,
          iconSize: [16, 16], iconAnchor: [8, 8],
        }),
      }).addTo(grp);
    }
  }, [picker, favs]);

  // 8. Route polyline & waypoints
  useEffect(() => {
    const grp = routeLayerRef.current;
    if (!grp) return;
    grp.clearLayers();
    if (!waypoints.length) return;
    L.polyline(waypoints.map((w) => [w.lat, w.lon]), { color: '#ff9800', weight: 3, dashArray: '7 5' }).addTo(grp);
    waypoints.forEach((w, i) => {
      L.marker([w.lat, w.lon], {
        icon: L.divIcon({
          className: '',
          html: `<div style="background:#e65100;color:#fff;font:700 10px monospace;border:1.5px solid #fff;border-radius:99px;width:20px;height:20px;display:flex;align-items:center;justify-content:center">${i + 1}</div>`,
          iconSize: [20, 20], iconAnchor: [10, 10],
        }),
      }).addTo(grp);
    });
  }, [waypoints]);

  // 9. Timeline playback
  const isRadarMode = layer === 'radar' || layer === 'radar_sat';
  const radarFrames = useMemo(() => (rvData ? [...rvData.past, ...rvData.nowcast] : []), [rvData]);
  const maxStep = isRadarMode ? Math.max(0, radarFrames.length - 1) : Math.max(0, (grid?.nSteps || 40) - 1);

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      if (isRadarMode) setRadarIdx((i) => (i < maxStep ? i + 1 : 0));
      else setStep((s) => (s < maxStep ? s + 1 : 0));
    }, speedMs);
    return () => window.clearInterval(t);
  }, [playing, isRadarMode, maxStep, speedMs]);

  // Split curtain drag listeners
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingSplit.current || !hostRef.current) return;
      const rect = hostRef.current.getBoundingClientRect();
      setSplitPct(Math.max(0.1, Math.min(0.9, (e.clientX - rect.left) / rect.width)));
    };
    const onUp = () => { draggingSplit.current = false; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, []);

  const tzHours = tzOffset === 'local' ? -new Date().getTimezoneOffset() / 60 : tzOffset;
  const shiftIso = (iso: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    const shifted = new Date(d.getTime() + tzHours * 3600000);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${shifted.getUTCFullYear()}-${p(shifted.getUTCMonth() + 1)}-${p(shifted.getUTCDate())} ${p(shifted.getUTCHours())}:${p(shifted.getUTCMinutes())}`;
  };

  const activeTimeIso = grid?.times?.[Math.min(step, (grid?.times?.length || 1) - 1)];
  const activeTimeLabel = isRadarMode
    ? (radarFrames[radarIdx] ? `${new Date(radarFrames[radarIdx].time * 1000).toUTCString().slice(5, 22)} UTC (LIVE RADAR)` : 'Loading radar…')
    : activeTimeIso ? `${shiftIso(activeTimeIso).slice(5, 16)} ${tzOffset === 'local' ? 'LOCAL' : `UTC${tzHours >= 0 ? '+' : ''}${tzHours}`}` : '—';

  const layerStats = useMemo(() => {
    if (!grid || !grid.nSteps || (activeLayerDef.tileLayer && activeLayerDef.tileLayer !== 'radar_sat')) return null;
    const vals: number[] = [];
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        const v = sampleScalar(grid, layer, grid.lats[r], grid.lons[c], step, altitude);
        if (!Number.isNaN(v)) vals.push(v);
      }
    }
    if (!vals.length) return null;
    return { min: Math.min(...vals), max: Math.max(...vals), mean: vals.reduce((a, b) => a + b, 0) / vals.length, count: vals.length };
  }, [grid, layer, activeLayerDef, step, altitude]);

  const pickerInfo = useMemo(() => {
    if (!picker || !grid) return null;
    const v = sampleScalar(grid, layer, picker.lat, picker.lon, step, altitude);
    const pVal = sampleScalar(grid, 'pressure', picker.lat, picker.lon, step);
    const [u, vv] = sampleVector(grid, layer, picker.lat, picker.lon, step, altitude);
    const wSpd = Math.hypot(u, vv);
    const wDir = wSpd > 0.2 ? ((Math.atan2(u, vv) * 180) / Math.PI + 360) % 360 : 0;
    return { v, pVal, wSpd, wDir };
  }, [picker, grid, layer, step, altitude]);

  const dayAxis = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const t of grid?.times || []) {
      const d = t.slice(5, 10);
      if (!seen.has(d)) { seen.add(d); out.push(d); }
    }
    return out;
  }, [grid]);

  const handleSearchInput = (v: string) => {
    setSearchQ(v);
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    if (v.trim().length < 2) { setSug([]); return; }
    searchTimer.current = window.setTimeout(async () => setSug(await geocodeSearch(v.trim(), 5)), 320);
  };

  const flyPick = (lat: number, lon: number, label: string, openDrawer = false) => {
    setPicker({ lat, lon, label });
    mapRef.current?.flyTo([lat, lon], Math.max(5, mapRef.current.getZoom()), { duration: 0.7 });
    setSug([]);
    if (openDrawer) setMeteoOpen(true);
  };

  const isFav = picker ? favs.some((f) => Math.abs(f.lat - picker.lat) < 0.05 && Math.abs(f.lon - picker.lon) < 0.05) : false;
  const toggleFav = () => {
    if (!picker) return;
    if (isFav) setFavs((p) => p.filter((f) => !(Math.abs(f.lat - picker.lat) < 0.05 && Math.abs(f.lon - picker.lon) < 0.05)));
    else setFavs((p) => [...p, { label: picker.label.split(',')[0], lat: picker.lat, lon: picker.lon }]);
  };

  // Ensure active layer always shows in the right rail even if unpinned
  const railLayers = useMemo(() => (pinned.includes(layer) ? pinned : [layer, ...pinned]), [pinned, layer]);

  return (
    <div className="wd-root" style={height ? { height, minHeight: 540 } : undefined}>
      {/* Leaflet 2D Map Host */}
      <div ref={hostRef} className="wd-map-host" />

      {/* 2D Canvas Overlay (Heatmap + Split Curtain + Isobars + Grid Values + Particles) */}
      {!view3D && (
        <WindyCanvasOverlay
          map={mapObj}
          grid={grid}
          layer={layer}
          altitude={altitude}
          step={step}
          units={units}
          showParticles={overlays.particles}
          showIsobars={overlays.isobars}
          showHeatmap={overlays.heatmap}
          showGridValues={overlays.gridValues}
          splitEnabled={splitEnabled}
          splitPct={splitPct}
          splitLayer={splitLayer}
          splitGrid={splitGrid}
          moveTick={moveTick}
        />
      )}

      {/* Split Curtain Handle */}
      {!view3D && splitEnabled && (
        <div
          className="wd-split-handle"
          style={{ left: `${splitPct * 100}%` }}
          onMouseDown={() => { draggingSplit.current = true; }}
          title="Drag to compare"
        >
          <div className="wd-split-knob">⇆</div>
        </div>
      )}

      {/* 3D Interactive Globe Mode */}
      {view3D && (
        <WindyGlobe
          layer={layer}
          altitude={altitude}
          model={model}
          step={step}
          picker={picker}
          onPickCoord={(la, lo) => {
            setPicker({ lat: la, lon: lo, label: `${la.toFixed(2)}, ${lo.toFixed(2)}` });
            reverseGeocode(la, lo).then((n) => setPicker((p) => (p && Math.abs(p.lat - la) < 0.05 ? { ...p, label: n } : p)));
          }}
        />
      )}

      {/* Top-Left Search & Tools */}
      <div className="wd-top-left">
        <></>

        {sug.length > 0 && (
          <div className="wd-suggestions">
            {sug.map((s, i) => (
              <button key={i} onClick={() => flyPick(parseFloat(s.lat), parseFloat(s.lon), s.display_name.split(',').slice(0, 2).join(', '), true)}>
                {s.display_name}
              </button>
            ))}
          </div>
        )}

        <div className="wd-chip-strip">
          {favs.map((f) => (
            <button key={`${f.label}-${f.lat}`} className="wd-chip" onClick={() => flyPick(f.lat, f.lon, f.label, false)}>
              ★ {f.label}
            </button>
          ))}
        </div>

        <div className="wd-status-pill" onClick={() => setLayerDetail((d) => !d)} style={{ cursor: 'pointer' }} title="Click for layer grid stats">
          <span className={`wd-status-dot ${busy ? 'busy' : ''}`} />
          <span>{statusMsg}</span>
        </div>
      </div>

      {/* Top-Center: 3D Globe · Split Compare · Timezone */}
      <div className="wd-top-center">
        <button className={`wd-chip ${view3D ? 'active' : ''}`} onClick={() => setView3D((v) => !v)}>
          <BusinessText text={view3D ? '🗺 2D Map' : '🌐 3D Globe'} />
        </button>
        {!view3D && (
          <button className={`wd-chip ${splitEnabled ? 'active' : ''}`} onClick={() => setSplitEnabled((s) => !s)}><BusinessText text="◫ Split" /></button>
        )}
        <div style={{ position: 'relative' }}>
          <button className="wd-chip" onClick={() => setTzOpen((o) => !o)}>
            🕓 {tzOffset === 'local' ? 'Local' : `UTC${tzOffset >= 0 ? '+' : ''}${tzOffset}`}
          </button>
          {tzOpen && (
            <div style={{ position: 'absolute', top: '100%', left: 0, marginTop: 6, background: 'var(--wd-glass-strong)', border: '1px solid var(--wd-border)', borderRadius: 10, padding: 6, display: 'flex', flexWrap: 'wrap', gap: 4, width: 250, backdropFilter: 'blur(12px)' }}>
              {(['local', 0, -5, -6, -7, -8, 1, 2, 3, 5, 8, 9, 12] as const).map((tz) => (
                <button key={String(tz)} className={`wd-model-btn ${tzOffset === tz ? 'active' : ''}`} onClick={() => { setTzOffset(tz as any); setTzOpen(false); }}>
                  {tz === 'local' ? 'Local' : `UTC${Number(tz) >= 0 ? '+' : ''}${tz}`}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Split Compare Controls Bar */}
      {!view3D && splitEnabled && (
        <div className="wd-split-bar">
          <span style={{ color: '#ffb74d', fontWeight: 700 }}><BusinessText text="L:" />{activeLayerDef.label} ({model === 'best_match' ? 'AUTO' : model.split('_')[0].toUpperCase()})</span>
          <span>⇄</span>
          <span style={{ color: '#7dd3fc', fontWeight: 700 }}><BusinessText text="R:" /></span>
          <select value={splitLayer} onChange={(e) => setSplitLayer(e.target.value as WindyLayerId)} className="wd-mini-sel">
            {WINDY_LAYERS.filter((l) => !l.tileLayer || l.tileLayer === 'radar_sat').map((l) => (
              <option key={l.id} value={l.id}>{l.icon} {l.label}</option>
            ))}
          </select>
          <select value={splitModel} onChange={(e) => setSplitModel(e.target.value as WindyModelId)} className="wd-mini-sel">
            {WINDY_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <button onClick={() => setSplitEnabled(false)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>✕</button>
        </div>
      )}

      {/* Units & Display Popover */}
      {showUnits && (
        <div className="wd-popover">
          <div style={{ fontWeight: 700, marginBottom: 10, color: '#fff', display: 'flex', justifyContent: 'space-between' }}>
            <span><BusinessText text="Units &amp; Display" /></span>
            <button onClick={() => setShowUnits(false)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>✕</button>
          </div>
          {([
            ['Wind', 'wind', ['kt', 'ms', 'kmh', 'mph']],
            ['Temp', 'temp', ['C', 'F']],
            ['Pressure', 'pressure', ['hPa', 'inHg']],
            ['Rain', 'rain', ['mm', 'in']],
            ['Altitude', 'alt', ['m', 'ft']],
          ] as const).map(([lbl, key, opts]) => (
            <div className="wd-pop-row" key={key}>
              <span><BusinessText text={lbl} /></span>
              <div className="wd-seg">
                {opts.map((u) => (
                  <button key={u} className={units[key] === u ? 'active' : ''} onClick={() => setUnits({ ...units, [key]: u })}>
                    {key === 'temp' ? `°${u}` : u}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="wd-pop-row">
            <span><BusinessText text="Basemap" /></span>
            <div className="wd-seg">
              {(['dark', 'satellite', 'topo', 'light'] as const).map((b) => (
                <button key={b} className={basemap === b ? 'active' : ''} onClick={() => setBasemap(b)}>{b}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Weather Alerts Panel */}
      {showAlerts && (
        <WindyAlertsPanel
          picker={picker}
          rules={alertRules}
          evals={alertEvals}
          checking={checkingAlerts}
          onAdd={(r) => setAlertRules((p) => [...p, { ...r, id: `${Date.now()}` }])}
          onRemove={(id) => setAlertRules((p) => p.filter((x) => x.id !== id))}
          onCheckNow={checkAlerts}
          onClose={() => setShowAlerts(false)}
        />
      )}

      {/* Route & Distance Planner */}
      {routeMode && !view3D && (
        <WindyRoutePanel
          waypoints={waypoints}
          tasKt={tasKt}
          onTasChange={setTasKt}
          grid={grid}
          layer={layer}
          altitude={altitude}
          step={step}
          units={units}
          onUndo={() => setWaypoints((p) => p.slice(0, -1))}
          onClear={() => setWaypoints([])}
          onClose={() => setRouteMode(false)}
        />
      )}

      {/* Altitude Slider (16 Windy pressure/altitude levels) */}
      {activeLayerDef.supportsAltitude && !drawerOpen && (
        <div className="wd-alt-card">
          <div className="wd-alt-head"><BusinessText text="ALT ·" />{WINDY_ALTITUDES.length}</div>
          {WINDY_ALTITUDES.map((a) => (
            <button
              key={a.id}
              className={`wd-alt-btn ${altitude === a.id ? 'active' : ''}`}
              onClick={() => setAltitude(a.id)}
              title={`${a.label} · ~${a.meters} m (${a.fl})`}
            >
              <span>{a.label}</span>
              <span style={{ opacity: 0.55, marginLeft: 4, fontSize: 8.5 }}>{units.alt === 'ft' ? a.fl : a.meters >= 1000 ? `${(a.meters / 1000).toFixed(0)}k` : `${a.meters}m`}</span>
            </button>
          ))}
        </div>
      )}

      {/* Right Vertical Pinned Layer Rail + "More layers (74)" */}
      <div className="wd-right-rail">
        {railLayers.map((id) => {
          const ld = LAYER_BY_ID[id];
          if (!ld) return null;
          return (
            <button
              key={ld.id}
              className={`wd-layer-btn ${layer === ld.id ? 'active' : ''}`}
              onClick={() => {
                setLayer(ld.id);
                if (ld.id === 'pressure') setOverlays((p) => ({ ...p, isobars: true }));
              }}
              title={`${ld.label} (${ld.labelCn}) — ${ld.desc}`}
            >
              <span className="wd-layer-ic">{ld.icon}</span>
              <span className="wd-layer-label"><BusinessText text={ld.label} /></span>
            </button>
          );
        })}

        <button
          className={`wd-layer-btn wd-more-btn ${drawerOpen ? 'active' : ''}`}
          onClick={() => setDrawerOpen((o) => !o)}
          title="Open all 74 weather layers & map overlays"
        >
          <span className="wd-layer-ic">☰</span>
          <span className="wd-layer-label"><BusinessText text="More (" />{WINDY_LAYERS.length})…</span>
        </button>

        <div className="wd-rail-sep" />
        <button className={`wd-layer-btn ${overlays.isobars ? 'active' : ''}`} onClick={() => toggleOverlay('isobars')} title="Isobars">
          <span className="wd-layer-ic">〰</span><span className="wd-layer-label"><BusinessText text="Isobars" /></span>
        </button>
        <button className={`wd-layer-btn ${overlays.particles ? 'active' : ''}`} onClick={() => toggleOverlay('particles')} title="Particles">
          <span className="wd-layer-ic">≈</span><span className="wd-layer-label"><BusinessText text="Particles" /></span>
        </button>
        <button className={`wd-layer-btn ${overlays.gridValues ? 'active' : ''}`} onClick={() => toggleOverlay('gridValues')} title="Display values on map">
          <span className="wd-layer-ic">12</span><span className="wd-layer-label"><BusinessText text="Values" /></span>
        </button>
        <button className={`wd-layer-btn ${overlays.airports ? 'active' : ''}`} onClick={() => toggleOverlay('airports')} title="Airports (VFR/IFR)">
          <span className="wd-layer-ic">✈</span><span className="wd-layer-label"><BusinessText text="Airports" /></span>
        </button>
        <button className={`wd-layer-btn ${overlays.storms ? 'active' : ''}`} onClick={() => toggleOverlay('storms')} title="Active storms">
          <span className="wd-layer-ic">🌀</span><span className="wd-layer-label"><BusinessText text="Storms" /></span>
        </button>
      </div>

      {/* All 74 Layers Grouped Drawer */}
      <WindyLayerDrawer
        open={drawerOpen}
        activeLayer={layer}
        pinned={pinned}
        overlays={overlays}
        onSelectLayer={(id) => {
          setLayer(id);
          if (id === 'pressure') setOverlays((p) => ({ ...p, isobars: true }));
        }}
        onTogglePin={(id) => setPinned((p) => (p.includes(id) ? (p.length > 4 ? p.filter((x) => x !== id) : p) : [...p, id]))}
        onResetPins={() => setPinned(DEFAULT_PINNED_LAYERS)}
        onToggleOverlay={toggleOverlay}
        onClose={() => setDrawerOpen(false)}
      />

      {/* Layer Detail Stats Popover */}
      {layerDetail && layerStats && !meteoOpen && (
        <div className="wd-popover" style={{ top: 'auto', bottom: 146, left: 12, width: 255 }}>
          <div style={{ fontWeight: 700, marginBottom: 6, color: '#fff', display: 'flex', justifyContent: 'space-between' }}>
            <span>{activeLayerDef.icon} <BusinessText text={activeLayerDef.label} /></span>
            <button onClick={() => setLayerDetail(false)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>✕</button>
          </div>
          <div style={{ fontSize: 10.5, color: 'rgba(226,234,242,0.7)', marginBottom: 6 }}>{activeLayerDef.desc}</div>
          {([['Min', layerStats.min], ['Mean', layerStats.mean], ['Max', layerStats.max]] as const).map(([k, v]) => (
            <div className="wd-pop-row" key={k}>
              <span>{k}<BusinessText text="in viewport" /></span>
              <b className="mono" style={{ color: '#ffb74d' }}>{fmtLayerValue(layer, v, units)}</b>
            </div>
          ))}
        </div>
      )}

      {/* Custom Zoom Buttons (2D) */}
      {!view3D && !meteoOpen && (
        <div className="wd-zoom-stack">
          <button onClick={() => mapRef.current?.zoomIn()} title="Zoom in">＋</button>
          <button onClick={() => mapRef.current?.zoomOut()} title="Zoom out">－</button>
        </div>
      )}

      {/* Floating Weather Picker Readout */}
      {picker && !meteoOpen && (
        <div className="wd-picker-card">
          <div>
            <div style={{ fontSize: 11, color: 'rgba(226,234,242,0.68)' }}>📍 {picker.label}</div>
            <div className="wd-picker-val">
              {activeLayerDef.tileLayer && activeLayerDef.tileLayer !== 'radar_sat'
                ? activeLayerDef.label
                : pickerInfo ? fmtLayerValue(layer, pickerInfo.v, units) : '…'}
            </div>
          </div>
          {pickerInfo && (
            <div className="mono" style={{ fontSize: 11, color: '#d0dbe5', lineHeight: 1.45 }}>
              <div>💨 {fmtWind(pickerInfo.wSpd, units.wind)} {cardinalDir(pickerInfo.wDir)}</div>
              <div>🧭 {fmtPress(pickerInfo.pVal, units.pressure)}</div>
            </div>
          )}
          <button className="wd-mini-icon-btn" onClick={toggleFav} title="Save favorite" style={{ color: isFav ? '#ffb74d' : undefined }}>
            <BusinessText text={isFav ? '★' : '☆'} />
          </button>
          <button className="wd-picker-btn" onClick={() => { setMeteoTab('basic'); setMeteoOpen(true); }}><BusinessText text="Forecast ▴" /></button>
        </div>
      )}

      {/* Color Scale Legend Bar */}
      {!meteoOpen && (
        <div className="wd-scale-bar" onClick={() => setLayerDetail((d) => !d)} style={{ cursor: 'pointer' }} title="Click for layer statistics">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: 'rgba(255,255,255,0.75)' }}>
            <span>{activeLayerDef.icon} <BusinessText text={activeLayerDef.label} /> ({activeLayerDef.labelCn})</span>
            {activeLayerDef.supportsAltitude && <span>{altitude}</span>}
          </div>
          <div className="wd-scale-grad" style={{ background: buildGradientCss(activeLayerDef) }} />
          <div className="wd-scale-ticks">
            {formatLegendTicks(activeLayerDef, units).map((tk, i) => <span key={i}>{tk}</span>)}
          </div>
        </div>
      )}

      {/* Expandable 10-Day Bottom Meteogram Drawer */}
      {picker && meteoOpen && (
        <WindyMeteogram
          lat={picker.lat}
          lon={picker.lon}
          label={picker.label}
          model={model}
          units={units}
          activeStepTime={activeTimeIso}
          initialTab={meteoTab}
          onClose={() => setMeteoOpen(false)}
          onSelectFavorite={toggleFav}
          isFavorite={isFav}
        />
      )}

      {/* Bottom Timeline Scrubber & Model Switcher */}
      <div className="wd-timeline-bar">
        <button className="wd-play-btn" onClick={() => setPlaying((p) => !p)} title={playing ? 'Pause' : 'Play animation'}>
          <BusinessText text={playing ? '⏸' : '▶'} />
        </button>
        <button className="wd-model-btn" onClick={() => setSpeedMs((s) => (s === 700 ? 350 : s === 350 ? 1200 : 700))} title="Playback speed">
          {speedMs === 350 ? '2×' : speedMs === 1200 ? '0.5×' : '1×'}
        </button>

        <div className="wd-scrubber-wrap">
          <div className="wd-scrubber-top">
            <span className="wd-time-badge">{activeTimeLabel}</span>
            <span style={{ color: 'rgba(226,234,242,0.65)', fontSize: 10.5 }}>
              <BusinessText text={activeLayerDef.label} /> · {altitude === 'surface' ? 'Surface' : altitude}
            </span>
          </div>
          <input
            type="range"
            className="wd-range"
            min={0}
            max={maxStep}
            value={Math.min(isRadarMode ? radarIdx : step, maxStep)}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (isRadarMode) setRadarIdx(v);
              else setStep(v);
            }}
          />
          {!isRadarMode && (
            <div className="wd-days-axis">
              {dayAxis.map((d) => <span key={d}>{d}</span>)}
            </div>
          )}
        </div>

        <div className="wd-models-box" title="Global Weather Forecast Model">
          {WINDY_MODELS.map((m) => (
            <button key={m.id} className={`wd-model-btn ${model === m.id ? 'active' : ''}`} onClick={() => setModel(m.id)} title={m.desc}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
