import { useLayoutEffect } from 'react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import {
  LAYER_BY_ID,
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
  bearingDeg,
  fetchAqiGrid,
  fetchAtmosGrid,
  fetchMarineGrid,
  fetchRainViewer,
  haversineKm,
  sampleScalar,
  sampleVector,
  type RainViewerData,
  type WeatherGrid,
} from './windyData';
import { WindyCanvasOverlay } from './WindyCanvasOverlay';
import { WindyMeteogram } from './WindyMeteogram';
import { reverseGeocode } from '../../data/anvilcast';
import { geocodeSearch } from '../../data/geo';

type BaseId = 'dark' | 'satellite' | 'topo' | 'light';

const BASE_TILES: Record<BaseId, { url: string; attr: string }> = {
  dark: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', attr: '© Esri' },
  satellite: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attr: '© Esri World Imagery' },
  topo: { url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', attr: '© OpenTopoMap' },
  light: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', attr: '© Esri' },
};

interface FavLoc {
  name: string;
  lat: number;
  lon: number;
}

interface Waypoint {
  lat: number;
  lon: number;
}

const DEFAULT_FAVS: FavLoc[] = [
  { name: 'Tokyo', lat: 35.68, lon: 139.69 },
  { name: 'Shanghai', lat: 31.23, lon: 121.47 },
  { name: 'Oklahoma City', lat: 35.47, lon: -97.52 },
  { name: 'London', lat: 51.51, lon: -0.13 },
];

function yesterdayUtcStr(): string {
  const d = new Date(Date.now() - 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export interface WindyLocation { lat: number; lon: number; label: string; }

export const WindySite: React.FC<{ onPick?: (loc: WindyLocation) => void; height?: number | string }> = ({ onPick, height }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileRef = useRef<L.TileLayer | null>(null);
  const overlayTileRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const stormLayerRef = useRef<L.LayerGroup | null>(null);

  const [mapObj, setMapObj] = useState<L.Map | null>(null);
  const [moveTick, setMoveTick] = useState(0);

  const [basemap, setBasemap] = useState<BaseId>('dark');
  const [layer, setLayer] = useState<WindyLayerId>('wind');
  const [altitude, setAltitude] = useState<WindyAltitudeId>('surface');
  const [model, setModel] = useState<WindyModelId>('best_match');
  const [showParticles, setShowParticles] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showIsobars, setShowIsobars] = useState(false);
  const [showStorms, setShowStorms] = useState(false);
  const [showUnits, setShowUnits] = useState(false);
  const [routeMode, setRouteMode] = useState(false);
  const [waypoints, setWaypoints] = useState<Waypoint[]>([]);
  const [tasKt, setTasKt] = useState(140);

  const [tzOffset, setTzOffset] = useState<number | 'local'>('local');
  const [layerDetail, setLayerDetail] = useState<WindyLayerId | null>(null);
  const [tzOpen, setTzOpen] = useState(false);

  const [units, setUnits] = useState<WindyUnits>(() => {
    try {
      const saved = localStorage.getItem('windy-units');
      if (saved) return JSON.parse(saved) as WindyUnits;
    } catch {}
    return { wind: 'kt', temp: 'C', pressure: 'hPa', rain: 'mm' };
  });

  useEffect(() => {
    try { localStorage.setItem('windy-units', JSON.stringify(units)); } catch {}
  }, [units]);

  const [favs, setFavs] = useState<FavLoc[]>(() => {
    try {
      const saved = localStorage.getItem('windy-favs');
      if (saved) return JSON.parse(saved) as FavLoc[];
    } catch {}
    return DEFAULT_FAVS;
  });

  useEffect(() => {
    try { localStorage.setItem('windy-favs', JSON.stringify(favs)); } catch {}
  }, [favs]);

  // Data grids
  const [atmosGrid, setAtmosGrid] = useState<WeatherGrid | null>(null);
  const [marineGrid, setMarineGrid] = useState<WeatherGrid | null>(null);
  const [aqiGrid, setAqiGrid] = useState<WeatherGrid | null>(null);
  const [rvData, setRvData] = useState<RainViewerData | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Initializing weather grid…');

  // Timeline
  const [step, setStep] = useState(0);
  const [radarIdx, setRadarIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(700);

  // Picker & Meteogram
  const [picker, setPicker] = useState<{ lat: number; lon: number; label: string } | null>({
    lat: 35.68,
    lon: 139.69,
    label: 'Tokyo, Japan',
  });
  const [meteoOpen, setMeteoOpen] = useState(false);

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

  // Share the picked point with the rest of the unified page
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
    L.control.zoom({ position: 'bottomleft' }).addTo(map);
    baseTileRef.current = L.tileLayer(BASE_TILES.dark.url, { attribution: BASE_TILES.dark.attr, maxZoom: 18 }).addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    stormLayerRef.current = L.layerGroup().addTo(map);

    map.on('moveend zoomend resize', () => {
      setMoveTick((t) => t + 1);
    });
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
    return () => {
      window.clearTimeout(t);
      map.remove();
      mapRef.current = null;
      setMapObj(null);
    };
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

  // 3. Fetch RainViewer metadata on mount / radar switch
  useEffect(() => {
    if (layer !== 'radar' && layer !== 'rain') return;
    if (rvData) return;
    fetchRainViewer().then((d) => {
      if (d) {
        setRvData(d);
        setRadarIdx(Math.max(0, d.past.length - 1));
      }
    });
  }, [layer, rvData]);

  // 4. Manage Live Radar / NASA GIBS Satellite tile layers
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    if (overlayTileRef.current) {
      m.removeLayer(overlayTileRef.current);
      overlayTileRef.current = null;
    }
    if (layer === 'radar' && rvData) {
      const all = [...rvData.past, ...rvData.nowcast];
      const frame = all[Math.min(radarIdx, all.length - 1)];
      if (frame) {
        overlayTileRef.current = L.tileLayer(`${rvData.host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`, {
          opacity: 0.78,
          zIndex: 412,
        }).addTo(m);
      }
    } else if (layer === 'satellite') {
      const dStr = yesterdayUtcStr();
      overlayTileRef.current = L.tileLayer(
        `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_Brightness_Temp_BandI5_Day/default/${dStr}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png`,
        { opacity: 0.72, zIndex: 412, maxNativeZoom: 9 }
      ).addTo(m);
    }
  }, [layer, rvData, radarIdx]);

  // 5. Fetch live gridded weather data on bounds/model/altitude/layer change (debounced)
  const loadGrids = useCallback(async () => {
    const m = mapRef.current;
    if (!m) return;
    const b = m.getBounds();
    const padLat = Math.min(10, (b.getNorth() - b.getSouth()) * 0.12);
    const padLon = Math.min(14, (b.getEast() - b.getWest()) * 0.12);
    const bounds = {
      south: b.getSouth() - padLat,
      north: b.getNorth() + padLat,
      west: b.getWest() - padLon,
      east: b.getEast() + padLon,
    };

    const seq = ++fetchSeq.current;
    setBusy(true);
    setStatusMsg(`Loading ${model === 'best_match' ? 'AUTO' : model.toUpperCase()} (${altitude})…`);
    try {
      if (layer === 'waves' || layer === 'sst') {
        const [mg, ag] = await Promise.all([
          fetchMarineGrid(bounds),
          atmosGrid ? Promise.resolve(atmosGrid) : fetchAtmosGrid(bounds, model, altitude),
        ]);
        if (seq !== fetchSeq.current) return;
        setMarineGrid(mg);
        if (!atmosGrid) setAtmosGrid(ag);
        setStatusMsg(`Marine waves synced · ${mg.nSteps} steps`);
      } else if (layer === 'aqi') {
        const [aq, ag] = await Promise.all([
          fetchAqiGrid(bounds),
          atmosGrid ? Promise.resolve(atmosGrid) : fetchAtmosGrid(bounds, model, altitude),
        ]);
        if (seq !== fetchSeq.current) return;
        setAqiGrid(aq);
        if (!atmosGrid) setAtmosGrid(ag);
        setStatusMsg(`CAMS Air Quality synced · ${aq.nSteps} steps`);
      } else {
        const ag = await fetchAtmosGrid(bounds, model, altitude);
        if (seq !== fetchSeq.current) return;
        setAtmosGrid(ag);
        setStatusMsg(`${model === 'best_match' ? 'AUTO' : model.split('_')[0].toUpperCase()} · ${altitude} · ${ag.nSteps} steps (3h)`);
      }
    } catch (e: any) {
      if (seq === fetchSeq.current) setStatusMsg(`Sync error: ${e?.message || 'retry'}`);
    } finally {
      if (seq === fetchSeq.current) setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, altitude, layer]);

  useEffect(() => {
    if (!mapObj) return;
    if (fetchTimer.current) window.clearTimeout(fetchTimer.current);
    fetchTimer.current = window.setTimeout(loadGrids, 360);
    return () => { if (fetchTimer.current) window.clearTimeout(fetchTimer.current); };
  }, [mapObj, moveTick, loadGrids]);

  // 6. Active storms / cyclones overlay (NASA EONET)
  useEffect(() => {
    const grp = stormLayerRef.current;
    if (!grp) return;
    grp.clearLayers();
    if (!showStorms) return;
    fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=50')
      .then((r) => r.json())
      .then((d) => {
        for (const ev of d?.events || []) {
          const g = ev.geometry?.[ev.geometry.length - 1];
          if (!g || g.type !== 'Point') continue;
          const [lon, lat] = g.coordinates;
          const cat = ev.categories?.[0]?.title || 'Event';
          const isStorm = /storm|cyclone/i.test(cat);
          const isVolc = /volc/i.test(cat);
          const emoji = isStorm ? '🌀' : isVolc ? '🌋' : '🔥';
          L.marker([lat, lon], {
            icon: L.divIcon({
              className: '',
              html: `<div style="font-size:20px;filter:drop-shadow(0 0 6px rgba(0,0,0,0.9))">${emoji}</div>`,
              iconSize: [24, 24],
              iconAnchor: [12, 12],
            }),
          })
            .bindPopup(`<b>${emoji} ${ev.title}</b><br/>Category: ${cat}<br/>Date: ${g.date?.slice(0, 10) || ''}`)
            .addTo(grp);
        }
      })
      .catch(() => {});
  }, [showStorms]);

  // 7. Render picker pin & favorite markers
  useEffect(() => {
    const grp = markersLayerRef.current;
    if (!grp) return;
    grp.clearLayers();
    for (const f of favs) {
      L.circleMarker([f.lat, f.lon], {
        radius: 4.5, color: '#fff', fillColor: '#ff9800', fillOpacity: 0.9, weight: 1.5,
      })
        .bindTooltip(`★ ${f.name}`, { direction: 'top', offset: [0, -6] })
        .on('click', () => {
          setPicker({ lat: f.lat, lon: f.lon, label: f.name });
          setMeteoOpen(true);
        })
        .addTo(grp);
    }
    if (picker) {
      L.marker([picker.lat, picker.lon], {
        icon: L.divIcon({
          className: '',
          html: `<div style="width:16px;height:16px;border-radius:99px;background:#ff6d00;border:2.5px solid #fff;box-shadow:0 0 12px rgba(255,109,0,0.95)"></div>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
      }).addTo(grp);
    }
  }, [picker, favs]);

  // 8. Render Route Planner polyline & waypoint markers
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
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        }),
      }).addTo(grp);
    });
  }, [waypoints]);

  // 9. Timeline playback loop
  const isRadarMode = layer === 'radar';
  const radarFrames = useMemo(() => rvData ? [...rvData.past, ...rvData.nowcast] : [], [rvData]);
  const activeGrid = (layer === 'waves' || layer === 'sst') ? marineGrid : layer === 'aqi' ? aqiGrid : atmosGrid;
  const maxStep = isRadarMode ? Math.max(0, radarFrames.length - 1) : Math.max(0, (activeGrid?.nSteps || 40) - 1);

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      if (isRadarMode) {
        setRadarIdx((i) => (i < maxStep ? i + 1 : 0));
      } else {
        setStep((s) => (s < maxStep ? s + 1 : 0));
      }
    }, speedMs);
    return () => window.clearInterval(t);
  }, [playing, isRadarMode, maxStep, speedMs]);

  const tzHours = tzOffset === 'local' ? -new Date().getTimezoneOffset() / 60 : tzOffset;
  const shiftIso = (iso: string) => {
    const d = new Date(iso);
    const shifted = new Date(d.getTime() + tzHours * 3600000);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${shifted.getUTCFullYear()}-${p(shifted.getUTCMonth() + 1)}-${p(shifted.getUTCDate())} ${p(shifted.getUTCHours())}:${p(shifted.getUTCMinutes())}`;
  };

  const layerStats = useMemo(() => {
    if (!layerDetail || !activeGrid) return null;
    const g = activeGrid;
    const arr = g.scalars[layerDetail];
    if (!arr) return null;
    const vals: number[] = [];
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const v = arr[(r * g.cols + c) * g.nSteps + Math.min(step, g.nSteps - 1)];
        if (!Number.isNaN(v)) vals.push(v);
      }
    }
    if (!vals.length) return null;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    return { min, max, mean, count: vals.length };
  }, [layerDetail, activeGrid, step]);

  const activeLayerDef = LAYER_BY_ID[layer];
  const activeTimeIso = activeGrid?.times?.[Math.min(step, (activeGrid?.times?.length || 1) - 1)];
  const activeTimeLabel = isRadarMode
    ? (radarFrames[radarIdx] ? new Date(radarFrames[radarIdx].time * 1000).toUTCString().slice(5, 22) + ' UTC (LIVE RADAR)' : 'Loading radar…')
    : activeTimeIso
      ? `${shiftIso(activeTimeIso).slice(5, 16)} ${tzOffset === 'local' ? 'LOCAL' : `UTC${tzHours >= 0 ? '+' : ''}${tzHours}`}`
      : '—';

  // Interpolated Picker readout
  const pickerInfo = useMemo(() => {
    if (!picker) return null;
    const g = activeGrid;
    const v = g ? sampleScalar(g, layer, picker.lat, picker.lon, step) : NaN;
    const pVal = atmosGrid ? sampleScalar(atmosGrid, 'pressure', picker.lat, picker.lon, step) : NaN;
    const [u, vv] = atmosGrid ? sampleVector(atmosGrid, picker.lat, picker.lon, step) : [0, 0];
    const wSpd = Math.hypot(u, vv);
    // convert blowing-to vector back to meteorological FROM degrees
    const wDir = wSpd > 0.2 ? ((Math.atan2(u, vv) * 180) / Math.PI + 360) % 360 : 0;
    return { v, pVal, wSpd, wDir };
  }, [picker, activeGrid, atmosGrid, layer, step]);

  // Route Planner calculations with real headwind/tailwind component
  const routeStats = useMemo(() => {
    if (waypoints.length < 2) return null;
    let totalKm = 0;
    let totalHr = 0;
    const legs: Array<{ idx: number; distKm: number; distNm: number; brg: number; gsKt: number; hwKt: number; min: number }> = [];
    for (let i = 0; i < waypoints.length - 1; i++) {
      const a = waypoints[i], b = waypoints[i + 1];
      const distKm = haversineKm(a.lat, a.lon, b.lat, b.lon);
      const distNm = distKm * 0.539957;
      const brg = bearingDeg(a.lat, a.lon, b.lat, b.lon);
      const midLat = (a.lat + b.lat) / 2, midLon = (a.lon + b.lon) / 2;
      const [u, v] = atmosGrid ? sampleVector(atmosGrid, midLat, midLon, step) : [0, 0];
      const wSpdKt = Math.hypot(u, v) * 0.539957;
      const wToDeg = ((Math.atan2(u, v) * 180) / Math.PI + 360) % 360;
      const angleRad = ((wToDeg - brg) * Math.PI) / 180;
      const tailwindKt = wSpdKt * Math.cos(angleRad);
      const gsKt = Math.max(20, tasKt + tailwindKt);
      const hr = distNm / gsKt;
      totalKm += distKm;
      totalHr += hr;
      legs.push({ idx: i + 1, distKm, distNm, brg, gsKt, hwKt: tailwindKt, min: Math.round(hr * 60) });
    }
    return { totalKm, totalNm: totalKm * 0.539957, totalMin: Math.round(totalHr * 60), legs };
  }, [waypoints, atmosGrid, step, tasKt]);

  // Day labels for scrubber
  const dayAxis = useMemo(() => {
    const times = activeGrid?.times || [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const t of times) {
      const d = t.slice(5, 10);
      if (!seen.has(d)) { seen.add(d); out.push(d); }
    }
    return out;
  }, [activeGrid]);

  const handleSearchInput = (v: string) => {
    setSearchQ(v);
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    if (v.trim().length < 3) { setSug([]); return; }
    searchTimer.current = window.setTimeout(async () => {
      setSug(await geocodeSearch(v.trim(), 5));
    }, 350);
  };

  const flyPick = (lat: number, lon: number, name: string, openDrawer = false) => {
    setPicker({ lat, lon, label: name });
    mapRef.current?.flyTo([lat, lon], Math.max(5, mapRef.current.getZoom()), { duration: 0.7 });
    setSug([]);
    if (openDrawer) setMeteoOpen(true);
  };

  const isFav = picker ? favs.some((f) => Math.abs(f.lat - picker.lat) < 0.05 && Math.abs(f.lon - picker.lon) < 0.05) : false;
  const toggleFav = () => {
    if (!picker) return;
    if (isFav) {
      setFavs((p) => p.filter((f) => !(Math.abs(f.lat - picker.lat) < 0.05 && Math.abs(f.lon - picker.lon) < 0.05)));
    } else {
      setFavs((p) => [...p, { name: picker.label.split(',')[0], lat: picker.lat, lon: picker.lon }]);
    }
  };

  return (
    <div className="wd-root" style={height ? { height, minHeight: 520 } : undefined}>
      {/* Leaflet Map Host */}
      <div ref={hostRef} className="wd-map-host" />

      {/* Live Canvas Overlay: Heatmap + Marching-Squares Isobars + Animated Wind/Wave Particles */}
      <WindyCanvasOverlay
        map={mapObj}
        grid={activeGrid}
        windGrid={atmosGrid}
        layer={layer}
        step={step}
        showParticles={showParticles}
        showIsobars={showIsobars}
        showHeatmap={showHeatmap}
        moveTick={moveTick}
      />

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
            <button
              key={f.name}
              className="wd-chip"
              onClick={() => flyPick(f.lat, f.lon, f.name, false)}
            >
              ★ {f.name}
            </button>
          ))}
        </div>

        <div className="wd-status-pill">
          <span className={`wd-status-dot ${busy ? 'busy' : ''}`} />
          <span>{statusMsg}</span>
        </div>
      </div>

      {/* Units & Display Popover */}
      {showUnits && (
        <div className="wd-popover">
          <div style={{ fontWeight: 700, marginBottom: 10, color: '#fff', display: 'flex', justifyContent: 'space-between' }}>
            <span>Units &amp; Map Layers</span>
            <button onClick={() => setShowUnits(false)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>✕</button>
          </div>
          <div className="wd-pop-row">
            <span>Wind</span>
            <div className="wd-seg">
              {(['kt', 'ms', 'kmh', 'mph'] as const).map((u) => (
                <button key={u} className={units.wind === u ? 'active' : ''} onClick={() => setUnits({ ...units, wind: u })}>{u}</button>
              ))}
            </div>
          </div>
          <div className="wd-pop-row">
            <span>Temp</span>
            <div className="wd-seg">
              {(['C', 'F'] as const).map((u) => (
                <button key={u} className={units.temp === u ? 'active' : ''} onClick={() => setUnits({ ...units, temp: u })}>°{u}</button>
              ))}
            </div>
          </div>
          <div className="wd-pop-row">
            <span>Pressure</span>
            <div className="wd-seg">
              {(['hPa', 'inHg'] as const).map((u) => (
                <button key={u} className={units.pressure === u ? 'active' : ''} onClick={() => setUnits({ ...units, pressure: u })}>{u}</button>
              ))}
            </div>
          </div>
          <div className="wd-pop-row">
            <span>Rain</span>
            <div className="wd-seg">
              {(['mm', 'in'] as const).map((u) => (
                <button key={u} className={units.rain === u ? 'active' : ''} onClick={() => setUnits({ ...units, rain: u })}>{u}</button>
              ))}
            </div>
          </div>
          <div className="wd-pop-row">
            <span>Basemap</span>
            <div className="wd-seg">
              {(['dark', 'satellite', 'topo', 'light'] as const).map((b) => (
                <button key={b} className={basemap === b ? 'active' : ''} onClick={() => setBasemap(b)}>{b}</button>
              ))}
            </div>
          </div>
          <div className="wd-pop-row" style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
            <label style={{ cursor: 'pointer' }}><input type="checkbox" checked={showParticles} onChange={(e) => setShowParticles(e.target.checked)} /> Particles</label>
            <label style={{ cursor: 'pointer' }}><input type="checkbox" checked={showHeatmap} onChange={(e) => setShowHeatmap(e.target.checked)} /> Color</label>
            <label style={{ cursor: 'pointer' }}><input type="checkbox" checked={showIsobars} onChange={(e) => setShowIsobars(e.target.checked)} /> Isobars</label>
          </div>
          <div className="wd-pop-row">
            <label style={{ cursor: 'pointer' }}><input type="checkbox" checked={showStorms} onChange={(e) => setShowStorms(e.target.checked)} /> Active Cyclones &amp; Alerts (EONET)</label>
          </div>
        </div>
      )}

      {/* Route / Flight Planner Panel */}
      {routeMode && (
        <div className="wd-route-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>✈ Route &amp; Wind Planner</strong>
            <button onClick={() => setRouteMode(false)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>✕</button>
          </div>
          <p style={{ fontSize: 11, color: 'rgba(226,234,242,0.7)', margin: '4px 0 8px' }}>
            Click waypoints on the map to compute distance, track, head/tailwind component &amp; flight ETE.
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
            <span>TAS: <b style={{ color: '#ffb74d' }}>{tasKt} kt</b></span>
            <input type="range" min={15} max={500} step={5} value={tasKt} onChange={(e) => setTasKt(Number(e.target.value))} style={{ flex: 1 }} />
          </div>
          {routeStats && (
            <div className="wd-route-legs">
              {routeStats.legs.map((lg) => (
                <div key={lg.idx} className="wd-route-leg">
                  Leg {lg.idx}: {lg.distNm.toFixed(0)} nm ({Math.round(lg.distKm)} km) · {Math.round(lg.brg)}°T<br />
                  <span style={{ color: lg.hwKt >= 0 ? '#4adb8e' : '#ff6b6b' }}>
                    {lg.hwKt >= 0 ? `Tailwind +${Math.round(lg.hwKt)}` : `Headwind ${Math.round(lg.hwKt)}`} kt
                  </span> · GS {Math.round(lg.gsKt)} kt · {lg.min}m
                </div>
              ))}
            </div>
          )}
          {routeStats && (
            <div style={{ fontWeight: 700, color: '#ffb74d', fontSize: 12, marginBottom: 6 }}>
              Total: {routeStats.totalNm.toFixed(0)} nm ({Math.round(routeStats.totalKm)} km) · {Math.floor(routeStats.totalMin / 60)}h {routeStats.totalMin % 60}m
            </div>
          )}
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="wd-chip" onClick={() => setWaypoints((p) => p.slice(0, -1))}>↶ Undo</button>
            <button className="wd-chip" onClick={() => setWaypoints([])}>🗑 Clear</button>
          </div>
        </div>
      )}

      {/* Altitude Slider (shown for wind/temp/humidity layers) */}
      {activeLayerDef.supportsAltitude && (
        <div className="wd-alt-card">
          <div className="wd-alt-head">ALTITUDE</div>
          {WINDY_ALTITUDES.map((a) => (
            <button
              key={a.id}
              className={`wd-alt-btn ${altitude === a.id ? 'active' : ''}`}
              onClick={() => setAltitude(a.id)}
              title={a.heightLabel}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}

      {/* Right Vertical Layer Rail */}
      <div className="wd-right-rail">
        {WINDY_LAYERS.map((ld) => (
          <button
            key={ld.id}
            className={`wd-layer-btn ${layer === ld.id ? 'active' : ''}`}
            onClick={() => {
              setLayer(ld.id);
              setLayerDetail((cur) => (cur === ld.id ? null : ld.id));
              if (ld.id === 'pressure') setShowIsobars(true);
            }}
            title={`${ld.label} / ${ld.labelCn}`}
          >
            <span className="wd-layer-ic">{ld.icon}</span>
            <span className="wd-layer-label">{ld.label}</span>
          </button>
        ))}
        <div className="wd-rail-sep" />
        <button className={`wd-layer-btn ${showIsobars ? 'active' : ''}`} onClick={() => setShowIsobars(!showIsobars)} title="Isobar contours">
          <span className="wd-layer-ic">〰</span>
          <span className="wd-layer-label">Isobars</span>
        </button>
        <button className={`wd-layer-btn ${showParticles ? 'active' : ''}`} onClick={() => setShowParticles(!showParticles)} title="Animated particles">
          <span className="wd-layer-ic">≈</span>
          <span className="wd-layer-label">Particles</span>
        </button>
        <button className={`wd-layer-btn ${showStorms ? 'active' : ''}`} onClick={() => setShowStorms(!showStorms)} title="Active cyclones & NASA EONET events">
          <span className="wd-layer-ic">🌀</span>
          <span className="wd-layer-label">Storms</span>
        </button>
      </div>

      {/* Floating Weather Picker Readout */}
      {picker && pickerInfo && !meteoOpen && (
        <div className="wd-picker-card">
          <div>
            <div style={{ fontSize: 11, color: 'rgba(226,234,242,0.68)' }}>📍 {picker.label}</div>
            <div className="wd-picker-val">
              {activeLayerDef.tileLayer ? activeLayerDef.label : fmtLayerValue(layer, pickerInfo.v, units)}
            </div>
          </div>
          <div className="mono" style={{ fontSize: 11, color: '#d0dbe5', lineHeight: 1.45 }}>
            <div>💨 {fmtWind(pickerInfo.wSpd, units.wind)} {cardinalDir(pickerInfo.wDir)}</div>
            <div>🧭 {fmtPress(pickerInfo.pVal, units.pressure)}</div>
          </div>
          <button className="wd-mini-icon-btn" onClick={toggleFav} title="Save favorite" style={{ color: isFav ? '#ffb74d' : undefined }}>
            {isFav ? '★' : '☆'}
          </button>
          <button className="wd-picker-btn" onClick={() => setMeteoOpen(true)}>
            Forecast ▴
          </button>
        </div>
      )}

      {/* Layer detail panel (min / max / mean over the live grid) */}
      {layerDetail && layerStats && (
        <div className="wd-popover" style={{ top: 'auto', bottom: 140, left: 12, width: 250 }}>
          <div style={{ fontWeight: 700, marginBottom: 8, color: '#fff', display: 'flex', justifyContent: 'space-between' }}>
            <span>{LAYER_BY_ID[layerDetail].icon} {LAYER_BY_ID[layerDetail].label}</span>
            <button onClick={() => setLayerDetail(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>✕</button>
          </div>
          {([
            ['Min', layerStats.min],
            ['Mean', layerStats.mean],
            ['Max', layerStats.max],
          ] as const).map(([k, v]) => (
            <div className="wd-pop-row" key={k}>
              <span>{k} over grid</span>
              <b style={{ fontFamily: 'JetBrains Mono, monospace', color: '#ffb74d' }}>{fmtLayerValue(layerDetail, v, units)}</b>
            </div>
          ))}
          <div style={{ fontSize: 10.5, color: 'rgba(226,234,242,0.6)', marginTop: 6 }}>
            {layerStats.count} grid nodes · {shiftIso(activeTimeIso || '').slice(0, 16)} · {activeLayerDef.particles === 'wind' ? 'particles active' : 'colour only'}
          </div>
        </div>
      )}

      {/* Time-zone selector */}
      <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 640 }}>
        <button className="wd-chip" onClick={() => setTzOpen((o) => !o)} style={{ background: 'var(--wd-glass)' }}>
          🕓 {tzOffset === 'local' ? 'Local time' : `UTC${tzOffset >= 0 ? '+' : ''}${tzOffset}`}
        </button>
        {tzOpen && (
          <div style={{ position: 'absolute', top: '100%', left: 0, marginTop: 6, background: 'var(--wd-glass-strong)', border: '1px solid var(--wd-border)', borderRadius: 10, padding: 6, display: 'flex', flexWrap: 'wrap', gap: 4, width: 260, backdropFilter: 'blur(12px)' }}>
            {(['local', 0, -5, -6, -7, -8, 1, 2, 3, 5, 8, 9, 12] as const).map((tz) => (
              <button key={String(tz)} className={`wd-model-btn ${tzOffset === tz ? 'active' : ''}`} onClick={() => { setTzOffset(tz as any); setTzOpen(false); }}>
                {tz === 'local' ? 'Local' : `UTC${Number(tz) >= 0 ? '+' : ''}${tz}`}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Color Scale Legend Bar */}
      {!meteoOpen && (
        <div className="wd-scale-bar">
          <div className="wd-scale-grad" style={{ background: buildGradientCss(activeLayerDef) }} />
          <div className="wd-scale-ticks">
            {formatLegendTicks(activeLayerDef, units).map((tk, i) => (
              <span key={i}>{tk}</span>
            ))}
          </div>
        </div>
      )}

      {/* Expandable Bottom Point-Forecast / Meteogram Drawer */}
      {picker && meteoOpen && (
        <WindyMeteogram
          lat={picker.lat}
          lon={picker.lon}
          label={picker.label}
          model={model}
          units={units}
          activeStepTime={activeTimeIso}
          onClose={() => setMeteoOpen(false)}
          onSelectFavorite={toggleFav}
          isFavorite={isFav}
        />
      )}

      {/* Bottom Timeline Scrubber & Model Switcher */}
      <div className="wd-timeline-bar">
        <button className="wd-play-btn" onClick={() => setPlaying((p) => !p)} title={playing ? 'Pause' : 'Play animation'}>
          {playing ? '⏸' : '▶'}
        </button>
        <button
          className="wd-model-btn"
          onClick={() => setSpeedMs((s) => (s === 700 ? 350 : s === 350 ? 1200 : 700))}
          title="Playback speed"
        >
          {speedMs === 350 ? '2×' : speedMs === 1200 ? '0.5×' : '1×'}
        </button>

        <div className="wd-scrubber-wrap">
          <div className="wd-scrubber-top">
            <span className="wd-time-badge">{activeTimeLabel}</span>
            <span style={{ color: 'rgba(226,234,242,0.65)', fontSize: 10.5 }}>
              {activeLayerDef.label} · {altitude === 'surface' ? 'Surface' : altitude}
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
            <button
              key={m.id}
              className={`wd-model-btn ${model === m.id ? 'active' : ''}`}
              onClick={() => setModel(m.id)}
              title={m.desc}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
