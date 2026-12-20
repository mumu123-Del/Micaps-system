import { useLayoutEffect } from 'react';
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
  DEFAULT_UNITS,
} from '../../data/windy';
import { reverseGeocode } from '../../data/anvilcast';
import { omFetchJson, searchPlaces, type GeoPlace } from '../../utils/geo';
import { WindyPicker } from './WindyPicker';

type BasemapId = 'osm' | 'satellite' | 'dark';

const BASEMAP_URLS: Record<BasemapId, string> = {
  osm: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  dark: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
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

interface PickerLoc { lat: number; lon: number; label: string }
interface FavLoc { lat: number; lon: number; label: string }
interface HoverInfo { lat: number; lon: number; temp: number; windSpeed: number; windDir: number; metric: number }

function loadFavs(): FavLoc[] {
  try {
    const raw = localStorage.getItem('windy-favs');
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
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
  ctx.strokeStyle = 'rgba(8,18,30,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let level = Math.ceil(min / 5) * 5; level <= max; level += 5) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const v00 = val(i, j), v10 = val(i + 1, j), v11 = val(i + 1, j + 1), v01 = val(i, j + 1);
        const pts: Array<[number, number]> = [];
        const edge = (v1: number, v2: number, x1: number, y1: number, x2: number, y2: number) => {
          if ((v1 - level) * (v2 - level) < 0) {
            const t = (level - v1) / (v2 - v1);
            pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
          }
        };
        edge(v00, v10, xAt(i), yAt(j), xAt(i + 1), yAt(j));
        edge(v10, v11, xAt(i + 1), yAt(j), xAt(i + 1), yAt(j + 1));
        edge(v11, v01, xAt(i + 1), yAt(j + 1), xAt(i), yAt(j + 1));
        edge(v01, v00, xAt(i), yAt(j + 1), xAt(i), yAt(j));
        if (pts.length === 2) {
          ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]);
        } else if (pts.length === 4) {
          ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]);
          ctx.moveTo(pts[2][0], pts[2][1]); ctx.lineTo(pts[3][0], pts[3][1]);
        }
      }
    }
  }
  ctx.stroke();
}

export const WindySite: React.FC = () => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const rasterRef = useRef<L.ImageOverlay | null>(null);
  const radarRef = useRef<L.TileLayer | null>(null);
  const satRef = useRef<L.TileLayer | null>(null);
  const stationsRef = useRef<L.LayerGroup | null>(null);
  const cycloneRef = useRef<L.LayerGroup | null>(null);
  const pickerMarkerRef = useRef<L.CircleMarker | null>(null);
  const fieldRef = useRef<GridField | null>(null);
  const hourRef = useRef(0);
  const layerRef = useRef<WindyLayerId>('wind');
  const hoverThrottleRef = useRef(0);
  const moveTimerRef = useRef<number | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [basemap, setBasemap] = useState<BasemapId>('dark');
  const [layer, setLayer] = useState<WindyLayerId>('wind');
  const [model, setModel] = useState<WindyModelId>('ecmwf_ifs025');
  const [levelId, setLevelId] = useState('surface');
  const [units, setUnits] = useState<WindyUnits>(() => {
    try {
      const raw = localStorage.getItem('windy-units');
      return raw ? { ...DEFAULT_UNITS, ...JSON.parse(raw) } : DEFAULT_UNITS;
    } catch { return DEFAULT_UNITS; }
  });
  const [particlesOn, setParticlesOn] = useState(true);
  const [radarOn, setRadarOn] = useState(false);
  const [satelliteOn, setSatelliteOn] = useState(false);
  const [stationsOn, setStationsOn] = useState(true);
  const [cyclonesOn, setCyclonesOn] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const baseDate = useMemo(() => {
    const n = new Date();
    return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
  }, []);
  const nowHour = useMemo(() => new Date().getUTCHours(), []);
  const [totalHour, setTotalHour] = useState(nowHour);
  const [playing, setPlaying] = useState(false);
  const [boundsTick, setBoundsTick] = useState(0);

  const [field, setField] = useState<GridField | null>(null);
  const [fieldLoading, setFieldLoading] = useState(false);
  const [fieldError, setFieldError] = useState('');

  const [searchQ, setSearchQ] = useState('');
  const [suggestions, setSuggestions] = useState<GeoPlace[]>([]);
  const searchTimer = useRef<number | null>(null);
  const [favorites, setFavorites] = useState<FavLoc[]>(loadFavs);
  const [picker, setPicker] = useState<PickerLoc | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [stationRows, setStationRows] = useState<any[] | null>(null);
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
  const hourIdx = useMemo(
    () => (field ? gridHourIndex(field, selectedDate, selectedHourOfDay) : selectedHourOfDay),
    [field, selectedDate, selectedHourOfDay]
  );
  const selectedISO = `${selectedDate}T${pad2(selectedHourOfDay)}:00Z`;
  const selectedDateObj = useMemo(() => new Date(baseDate.getTime() + totalHour * 3600000), [baseDate, totalHour]);

  const isFav = useMemo(
    () => !!picker && favorites.some((f) => Math.abs(f.lat - picker.lat) < 0.02 && Math.abs(f.lon - picker.lon) < 0.02),
    [picker, favorites]
  );

  useEffect(() => {
    try { localStorage.setItem('windy-units', JSON.stringify(units)); } catch {}
  }, [units]);

  useEffect(() => {
    try { localStorage.setItem('windy-favs', JSON.stringify(favorites)); } catch {}
  }, [favorites]);

  useLayoutEffect(() => { hourRef.current = hourIdx; });
  useLayoutEffect(() => { fieldRef.current = field; });
  useLayoutEffect(() => { layerRef.current = layer; });

  const formatTick = (h: number) => {
    const d = new Date(baseDate.getTime() + h * 3600000);
    return { date: `${d.getUTCMonth() + 1}/${d.getUTCDate()}`, time: `${pad2(d.getUTCHours())}:00` };
  };
  const weekdayCn = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][selectedDateObj.getUTCDay()];
  const dayOffsetLabel = (() => {
    const d = Math.floor(totalHour / 24);
    return d === 0 ? '今天' : `+${d}天`;
  })();

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, { zoomControl: false, worldCopyJump: true, preferCanvas: true });
    map.setView([49.5, 17.0], 4);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    tileRef.current = L.tileLayer(BASEMAP_URLS.dark, { attribution: '© OpenStreetMap · Esri · Open-Meteo', maxZoom: 18 }).addTo(map);
    stationsRef.current = L.layerGroup().addTo(map);
    cycloneRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    setMapReady(true);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      const loc: PickerLoc = { lat, lon: lng, label: `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lng).toFixed(2)}°${lng >= 0 ? 'E' : 'W'}` };
      setPicker(loc);
      reverseGeocode(lat, lng).then((name) => {
        setPicker((prev) => (prev && Math.abs(prev.lat - lat) < 1e-6 ? { ...prev, label: name } : prev));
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

    setPicker({ lat: 50.0755, lon: 14.4378, label: 'Prague, Czechia' });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    tileRef.current = L.tileLayer(BASEMAP_URLS[basemap], { attribution: '© OpenStreetMap · Esri · Open-Meteo', maxZoom: 18 }).addTo(map);
    tileRef.current.bringToBack();
  }, [basemap, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (pickerMarkerRef.current) {
      map.removeLayer(pickerMarkerRef.current);
      pickerMarkerRef.current = null;
    }
    if (!picker) return;
    pickerMarkerRef.current = L.circleMarker([picker.lat, picker.lon], {
      radius: 10, color: '#fff', weight: 2.5, fillColor: '#e11d2e', fillOpacity: 0.9,
    }).addTo(map);
    pickerMarkerRef.current.bindPopup(`<b>${picker.label}</b><br/>${picker.lat.toFixed(3)}, ${picker.lon.toFixed(3)}`).openPopup();
  }, [picker, mapReady]);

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
      else setFieldError('网格风场加载失败（Open-Meteo 限流），请点击重试。');
      setFieldLoading(false);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, model, levelId, chunkStartDate, boundsTick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !field) return;
    if (layer === 'wind') {
      if (rasterRef.current) { map.removeLayer(rasterRef.current); rasterRef.current = null; }
      return;
    }
    const W = 520, H = 340;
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
        const v = sampleField(field, varName, hourIdx, lat, lon);
        const [r, g, b, a] = layerColor(layer, v);
        const o = (y * W + x) * 4;
        img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
    if (layer === 'pressure') drawIsobars(ctx, field, hourIdx, W, H);
    const url = cv.toDataURL('image/png');
    const bounds = L.latLngBounds([[minLat, minLon], [maxLat, maxLon]]);
    if (rasterRef.current) {
      rasterRef.current.setUrl(url);
      rasterRef.current.setBounds(bounds);
    } else {
      rasterRef.current = L.imageOverlay(url, bounds, { opacity: 0.88, interactive: false }).addTo(map);
    }
    rasterRef.current.bringToFront();
  }, [field, layer, hourIdx, mapReady]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setTotalHour((h) => (h >= 239 ? 0 : h + 1));
    }, 750);
    return () => window.clearInterval(id);
  }, [playing]);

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
      cv.height = mapElRef.current?.clientHeight || window.innerHeight;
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
        age: 0, max: 40 + Math.random() * 60,
      };
    };
    const particles: P[] = Array.from({ length: 650 }, spawn);
    let raf = 0;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const f = fieldRef.current;
      if (!f || document.hidden) return;
      const hi = hourRef.current;
      let maxW = 1;
      const spdArr = f.data[f.level.windVar];
      if (spdArr) {
        for (let i = 0; i < spdArr.length; i++) {
          const v = spdArr[i]?.[hi] || 0;
          if (v > maxW) maxW = v;
        }
      }
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = 1.15;

      for (const p of particles) {
        p.age++;
        const speed = sampleField(f, f.level.windVar, hi, p.lat, p.lon);
        if (speed < 1.5 || p.age > p.max) {
          Object.assign(p, spawn());
          continue;
        }
        const dir = sampleField(f, f.level.dirVar, hi, p.lat, p.lon);
        const rad = (dir * Math.PI) / 180;
        const ux = -Math.sin(rad);
        const uy = Math.cos(rad);
        const step = 0.5 + (speed / maxW) * 3.2;
        const pt = map.latLngToContainerPoint(L.latLng(p.lat, p.lon));
        const nx = pt.x + ux * step;
        const ny = pt.y + uy * step;
        if (nx < -20 || ny < -20 || nx > cv.width + 20 || ny > cv.height + 20) {
          Object.assign(p, spawn());
          continue;
        }
        const nll = map.containerPointToLatLng(L.point(nx, ny));
        p.lat = nll.lat; p.lon = nll.lng;
        const alpha = 0.18 + (speed / maxW) * 0.62;
        ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(nx, ny);
        ctx.stroke();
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

  // Radar animation timer (does not tear down on each frame)
  useEffect(() => {
    if (!radarOn || !radarFrames.length) return;
    const id = window.setInterval(() => {
      setRadarFrameIdx((i) => (i + 1) % radarFrames.length);
    }, 850);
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

  // Satellite animation timer
  useEffect(() => {
    if (!satelliteOn || !satFrames.length) return;
    const id = window.setInterval(() => {
      setSatFrameIdx((i) => (i + 1) % satFrames.length);
    }, 950);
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

  // Fetch stations ONCE when enabled (unit changes only re-render markers, zero extra API calls!)
  useEffect(() => {
    if (!stationsOn || !mapReady || stationRows) return;
    let active = true;
    const lats = WINDY_STATIONS.map((s) => s.lat).join(',');
    const lons = WINDY_STATIONS.map((s) => s.lon).join(',');
    omFetchJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation&timezone=UTC`,
      600_000
    )
      .then((json) => {
        if (!active) return;
        setStationRows(Array.isArray(json) ? json : [json]);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [stationsOn, mapReady, stationRows]);

  useEffect(() => {
    const map = mapRef.current;
    const group = stationsRef.current;
    if (!map || !group || !mapReady) return;
    group.clearLayers();
    if (!stationsOn || !stationRows) return;
    WINDY_STATIONS.forEach((s, i) => {
      const cur = stationRows[i]?.current;
      if (!cur) return;
      const tVal = units.temp === 'F' ? Math.round(cur.temperature_2m * 1.8 + 32) : Math.round(cur.temperature_2m);
      const icon = L.divIcon({
        className: 'windy-station-wrap',
        html: `<div class="windy-station">${tVal}°</div>`,
        iconSize: [34, 20],
        iconAnchor: [17, 10],
      });
      const m = L.marker([s.lat, s.lon], { icon });
      m.bindPopup(`<b>${s.code} · ${s.name}</b><br/>${s.country}<br/>${fmtTemp(cur.temperature_2m, units)} · ${fmtWind(cur.wind_speed_10m, units)} (阵风 ${fmtWind(cur.wind_gusts_10m, units)}) · 降水 ${fmtPrecip(cur.precipitation, units)}`);
      m.on('click', () => setPicker({ lat: s.lat, lon: s.lon, label: `${s.code} ${s.name}` }));
      m.addTo(group);
    });
  }, [stationsOn, stationRows, mapReady, units]);

  // Fetch LIVE active tropical cyclones from NASA EONET
  useEffect(() => {
    fetch('https://eonet.gsfc.nasa.gov/api/v3/events?category=severeStorms&status=open&limit=20')
      .then((r) => r.json())
      .then((d) => {
        const out: CycloneDef[] = [];
        for (const ev of d?.events || []) {
          const pts: Array<[number, number, number]> = [];
          for (const g of ev.geometry || []) {
            if (g.type === 'Point' && Array.isArray(g.coordinates)) {
              const kt = Number(g.magnitudeValue || 55);
              pts.push([g.coordinates[1], g.coordinates[0], Number.isFinite(kt) ? kt : 55]);
            }
          }
          if (pts.length) {
            const peak = Math.max(...pts.map((p) => p[2]));
            out.push({
              id: ev.id,
              name: ev.title,
              nameCn: '实时活跃',
              season: new Date().getUTCFullYear(),
              basin: 'NASA EONET Live',
              peakKt: peak,
              category: peak >= 100 ? 'Super TY / Major' : peak >= 64 ? 'TY / Hurricane' : 'Tropical Storm',
              track: pts,
            });
          }
        }
        setLiveCyclones(out);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = cycloneRef.current;
    if (!map || !group || !mapReady) return;
    group.clearLayers();
    if (!cyclonesOn) return;
    for (const cy of [...liveCyclones, ...WINDY_CYCLONES]) {
      const isLive = cy.basin === 'NASA EONET Live';
      if (cy.track.length >= 2) {
        const line = L.polyline(cy.track.map(([la, lo]) => [la, lo] as L.LatLngExpression), {
          color: cycloneColor(cy.peakKt), weight: isLive ? 3.2 : 2.2, opacity: isLive ? 0.95 : 0.7, dashArray: isLive ? undefined : '5 4',
        });
        line.bindPopup(`<b>${isLive ? '🔴 LIVE ' : '📁 '}${cy.name} ${cy.nameCn} (${cy.season})</b><br/>${cy.basin} · 峰值 ${cy.peakKt} kt · ${cy.category}`);
        line.addTo(group);
      }
      for (const [la, lo, kt] of cy.track) {
        const c = L.circleMarker([la, lo], { radius: isLive ? 6 : 4, color: '#fff', weight: 1.2, fillColor: cycloneColor(kt), fillOpacity: 0.92 });
        c.bindPopup(`<b>${isLive ? '🔴 LIVE ' : ''}${cy.name}</b> · ${kt} kt`);
        c.addTo(group);
      }
    }
  }, [cyclonesOn, liveCyclones, mapReady]);

  const onSearchChange = (v: string) => {
    setSearchQ(v);
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    if (v.trim().length < 2) { setSuggestions([]); return; }
    searchTimer.current = window.setTimeout(async () => {
      setSuggestions(await searchPlaces(v, { limit: 6 }));
    }, 300);
  };

  const flyToLoc = useCallback((lat: number, lon: number, label: string, zoom = 7) => {
    mapRef.current?.flyTo([lat, lon], zoom, { duration: 0.8 });
    setPicker({ lat, lon, label });
    setSuggestions([]);
    setSearchQ(label);
  }, []);

  const submitSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const first = suggestions[0];
    if (first) {
      flyToLoc(first.lat, first.lon, first.label, 7);
      return;
    }
    const found = await searchPlaces(searchQ, { limit: 1 });
    if (found.length) flyToLoc(found[0].lat, found[0].lon, found[0].label, 7);
  };

  const toggleFav = () => {
    if (!picker) return;
    if (isFav) {
      setFavorites((fs) => fs.filter((f) => !(Math.abs(f.lat - picker.lat) < 0.02 && Math.abs(f.lon - picker.lon) < 0.02)));
    } else {
      setFavorites((fs) => [...fs, { lat: picker.lat, lon: picker.lon, label: picker.label }]);
    }
  };

  const legendRange = useMemo(() => {
    if (!field || layer === 'wind') return null;
    const varName = metricVarForLayer(layer, field.level);
    const arr = field.data[varName];
    let mn = Infinity, mx = -Infinity;
    if (arr) {
      for (const series of arr) {
        const v = series[hourIdx];
        if (typeof v === 'number') { if (v < mn) mn = v; if (v > mx) mx = v; }
      }
    }
    if (!Number.isFinite(mn)) return null;
    const fmtVal = (v: number) => {
      if (layer === 'temp' || layer === 'dewpoint') return fmtTemp(v, units);
      if (layer === 'rain' || layer === 'snow') return fmtPrecip(v, units);
      if (layer === 'pressure') return fmtPressure(v, units);
      if (layer === 'cape') return `${Math.round(v)} J/kg`;
      if (layer === 'clouds' || layer === 'humidity') return `${Math.round(v)}%`;
      return fmtWind(v, units);
    };
    return { mn: fmtVal(mn), mx: fmtVal(mx) };
  }, [field, layer, hourIdx, units]);

  const layerDef = WINDY_LAYERS.find((l) => l.id === layer)!;

  return (
    <div ref={rootRef} className="windy-root">
      <div ref={mapElRef} className="windy-map" />

      <div className="windy-top-left">
        <div className="windy-logo">
          <span className="windy-logo-mark">🌀</span>
          <span>WINDY</span>
          <span className="windy-logo-sub">天气仿真</span>
        </div>
        <form className="windy-search" onSubmit={submitSearch}>
          <span style={{ color: '#8ea2b5' }}>⌕</span>
          <input
            value={searchQ}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="搜索城市 / 输入经纬度（如 50.07, 14.43）"
          />
          <button type="button" className="windy-icon-btn" title="我的位置" onClick={() => {
            navigator.geolocation?.getCurrentPosition((p) => flyToLoc(p.coords.latitude, p.coords.longitude, '我的位置', 8));
          }}>◎</button>
        </form>
        {suggestions.length > 0 && (
          <ul className="windy-suggestions">
            {suggestions.map((s, i) => (
              <li key={i}>
                <button type="button" onClick={() => flyToLoc(s.lat, s.lon, s.label, 7)}>
                  📍 {s.label} <span className="mono" style={{ color: '#71869a', fontSize: 10.5 }}>{s.lat.toFixed(2)}, {s.lon.toFixed(2)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {favorites.length > 0 && (
          <div className="windy-favs">
            {favorites.map((f, i) => (
              <button key={i} type="button" className="windy-fav-chip" onClick={() => flyToLoc(f.lat, f.lon, f.label, 7)}>
                ★ {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="windy-model-pills">
        {WINDY_MODELS.map((m) => (
          <button key={m.id} type="button" className={`windy-pill ${model === m.id ? 'on' : ''}`} onClick={() => setModel(m.id)} title={m.detail}>
            {m.label}
          </button>
        ))}
      </div>

      <div className="windy-top-right">
        <button type="button" className={`windy-tool ${stationsOn ? 'on' : ''}`} onClick={() => setStationsOn(!stationsOn)} title="气象站 / 机场">📡 站点</button>
        <button type="button" className={`windy-tool ${cyclonesOn ? 'on' : ''}`} onClick={() => setCyclonesOn(!cyclonesOn)} title="热带气旋路径">🌀 气旋</button>
        <button type="button" className="windy-tool" title="全屏" onClick={() => {
          if (document.fullscreenElement) document.exitFullscreen();
          else rootRef.current?.requestFullscreen?.().catch(() => {});
        }}>⛶</button>
        <button type="button" className={`windy-tool ${settingsOpen ? 'on' : ''}`} onClick={() => setSettingsOpen(!settingsOpen)} title="单位与底图设置">⚙ 单位</button>
      </div>

      {settingsOpen && (
        <div className="windy-settings">
          <div className="windy-settings-title">⚙ 显示设置（即时生效）</div>
          <label>温度
            <select value={units.temp} onChange={(e) => setUnits({ ...units, temp: e.target.value as WindyUnits['temp'] })}>
              <option value="C">°C 摄氏度</option><option value="F">°F 华氏度</option>
            </select>
          </label>
          <label>风速
            <select value={units.wind} onChange={(e) => setUnits({ ...units, wind: e.target.value as WindyUnits['wind'] })}>
              <option value="kmh">km/h 千米/时</option><option value="ms">m/s 米/秒</option><option value="kn">kn 节（航空）</option><option value="mph">mph 英里/时</option>
            </select>
          </label>
          <label>降水
            <select value={units.precip} onChange={(e) => setUnits({ ...units, precip: e.target.value as WindyUnits['precip'] })}>
              <option value="mm">mm 毫米</option><option value="in">inch 英寸</option>
            </select>
          </label>
          <label>气压
            <select value={units.pressure} onChange={(e) => setUnits({ ...units, pressure: e.target.value as WindyUnits['pressure'] })}>
              <option value="hPa">hPa 百帕</option><option value="inHg">inHg 英寸汞柱</option>
            </select>
          </label>
          <label>底图
            <select value={basemap} onChange={(e) => setBasemap(e.target.value as BasemapId)}>
              <option value="dark">深色灰阶</option><option value="osm">街道 OSM</option><option value="satellite">卫星影像</option>
            </select>
          </label>
          <label className="windy-check">
            <input type="checkbox" checked={particlesOn} onChange={(e) => setParticlesOn(e.target.checked)} /> 风场粒子动画（流线轨迹）
          </label>
          <div style={{ fontSize: 11, color: '#71869a', lineHeight: 1.5 }}>
            模式与雷达来源见用户手册。点击地图任意点查看该地预报图与探空。
          </div>
        </div>
      )}

      <div className="windy-leftrail">
        <div className="windy-rail-title">图层 LAYERS</div>
        {WINDY_LAYERS.map((l) => (
          <button key={l.id} type="button" className={`windy-rail-btn ${layer === l.id ? 'on' : ''}`} onClick={() => setLayer(l.id)} title={l.en}>
            <span className="windy-rail-icon">{l.icon}</span>
            <span>{l.label}</span>
          </button>
        ))}
        <div className="windy-rail-sep" />
        <button type="button" className={`windy-rail-btn ${radarOn ? 'on' : ''}`} onClick={() => setRadarOn(!radarOn)} title="RainViewer 实时雷达回波动画">
          <span className="windy-rail-icon">📡</span><span>天气雷达{radarOn && radarFrames.length ? ` ${(radarFrameIdx + 1)}/${radarFrames.length}` : ''}</span>
        </button>
        <button type="button" className={`windy-rail-btn ${satelliteOn ? 'on' : ''}`} onClick={() => { if (!satFrames.length) { alert('RainViewer 当前未发布卫星红外帧，请使用雷达图层。'); return; } setSatelliteOn(!satelliteOn); }} title="RainViewer 卫星红外动画">
          <span className="windy-rail-icon">🛰️</span><span>卫星云图{satelliteOn && satFrames.length ? ` ${(satFrameIdx + 1)}/${satFrames.length}` : ''}</span>
        </button>
      </div>

      <div className="windy-levelrail">
        <div className="windy-rail-title">高度层</div>
        {WINDY_LEVELS.map((l) => (
          <button key={l.id} type="button" className={`windy-level-btn ${levelId === l.id ? 'on' : ''}`} onClick={() => setLevelId(l.id)}>
            {l.label}
          </button>
        ))}
      </div>

      {hover && field && (
        <div className="windy-hover-chip mono">
          <span>📍 {Math.abs(hover.lat).toFixed(2)}°{hover.lat >= 0 ? 'N' : 'S'} {Math.abs(hover.lon).toFixed(2)}°{hover.lon >= 0 ? 'E' : 'W'}</span>
          <span>{fmtTemp(hover.temp, units)}</span>
          <span>💨 {fmtWind(hover.windSpeed, units)} {Math.round(hover.windDir)}°</span>
          <span style={{ color: '#7dd3fc' }}>{layerDef.label}: {layer === 'temp' || layer === 'dewpoint' ? fmtTemp(hover.metric, units) : layer === 'rain' || layer === 'snow' ? fmtPrecip(hover.metric, units) : layer === 'pressure' ? fmtPressure(hover.metric, units) : layer === 'clouds' || layer === 'humidity' ? `${Math.round(hover.metric)}%` : layer === 'cape' ? `${Math.round(hover.metric)} J/kg` : fmtWind(hover.metric, units)}</span>
        </div>
      )}

      {layer !== 'wind' && legendRange && (
        <div className="windy-legend">
          <span className="windy-legend-title">{layerDef.icon} {layerDef.label} · {level.label}</span>
          <span className="windy-legend-bar" style={{ background: LEGEND_GRADIENTS[layer] }} />
          <span className="mono" style={{ fontSize: 10.5, color: '#9fb6c9' }}>{legendRange.mn} → {legendRange.mx}</span>
          {layer === 'pressure' && <span style={{ fontSize: 10.5, color: '#71869a' }}>等压线每 5 hPa</span>}
        </div>
      )}

      {fieldLoading && <div className="windy-loading-chip">⏳ 加载 {WINDY_MODELS.find((m) => m.id === model)?.label} · {level.label} · {selectedDate} 风场…</div>}
      {!fieldLoading && model === 'icon_seamless' && totalHour >= 175 && (
        <div className="windy-error-chip">
          ICON 全球预报时效约 7.5 天（当前 +{Math.floor(totalHour / 24)} 天无数据）
          <button type="button" onClick={() => setModel('ecmwf_ifs025')}>切换 ECMWF</button>
        </div>
      )}
      {fieldError && !fieldLoading && (
        <div className="windy-error-chip">{fieldError} <button type="button" onClick={() => setBoundsTick((t) => t + 1)}>重试</button></div>
      )}

      {picker && (
        <div className="windy-picker-wrap">
          <WindyPicker
            lat={picker.lat}
            lon={picker.lon}
            label={picker.label}
            model={model}
            units={units}
            syncHourISO={selectedISO}
            isFav={isFav}
            onToggleFav={toggleFav}
            onClose={() => setPicker(null)}
          />
        </div>
      )}

      <div className="windy-timeline">
        <button type="button" className="windy-play-btn" onClick={() => setPlaying(!playing)} title={playing ? '暂停' : '播放未来10天动画'}>
          {playing ? '⏸' : '▶'}
        </button>
        <button type="button" className="windy-now-btn" onClick={() => { setPlaying(false); setTotalHour(nowHour); }}>现在</button>
        <div className="windy-timeline-main">
          <div className="windy-timeline-head">
            <span className="windy-clock mono">
              {selectedDateObj.getUTCMonth() + 1}月{selectedDateObj.getUTCDate()}日 {weekdayCn} <b>{pad2(selectedDateObj.getUTCHours())}:00</b> UTC
            </span>
            <span className="mono" style={{ fontSize: 10.5, color: '#71869a' }}>
              {WINDY_MODELS.find((m) => m.id === model)?.label} · {level.label} · {layerDef.label} · {dayOffsetLabel}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={239}
            step={1}
            value={totalHour}
            onChange={(e) => { setPlaying(false); setTotalHour(Number(e.target.value)); }}
            className="windy-range"
            aria-label="预报时间轴（未来10天，逐小时）"
          />
          <div className="windy-ticks">
            {Array.from({ length: 40 }, (_, i) => i * 6).map((h) => {
              const t = formatTick(h);
              const isMidnight = h % 24 === 0;
              return (
                <span key={h} className="windy-tick" style={{ left: `${(h / 239) * 100}%` }}>
                  <i className={isMidnight ? 'tick-major' : 'tick-minor'} />
                  <em>{isMidnight ? t.date : t.time.slice(0, 2) + 'h'}</em>
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
