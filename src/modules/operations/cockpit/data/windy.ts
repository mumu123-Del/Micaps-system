/* ═══════════════════════════════════════════════════════════════
   Windy — Data layer
   Open-Meteo multi-model (ECMWF / GFS / ICON) point + grid forecasts,
   pressure-level variables, RainViewer radar, units & color scales.
   ═══════════════════════════════════════════════════════════════ */

export type WindyLayerId =
  | 'wind' | 'temp' | 'rain' | 'clouds' | 'pressure'
  | 'humidity' | 'cape' | 'gust' | 'dewpoint' | 'snow';

export interface WindyLayerDef {
  id: WindyLayerId;
  label: string;
  en: string;
  icon: string;
}

export const WINDY_LAYERS: WindyLayerDef[] = [
  { id: 'wind', label: '风', en: 'Wind', icon: '🌬️' },
  { id: 'temp', label: '温度', en: 'Temperature', icon: '🌡️' },
  { id: 'rain', label: '降雨', en: 'Rain', icon: '🌧️' },
  { id: 'clouds', label: '云量', en: 'Clouds', icon: '☁️' },
  { id: 'pressure', label: '气压·等压线', en: 'Pressure', icon: '🧭' },
  { id: 'humidity', label: '湿度', en: 'Humidity', icon: '💧' },
  { id: 'cape', label: 'CAPE 对流能量', en: 'CAPE', icon: '⚡' },
  { id: 'gust', label: '阵风', en: 'Gusts', icon: '💨' },
  { id: 'dewpoint', label: '露点', en: 'Dew point', icon: '💦' },
  { id: 'snow', label: '降雪', en: 'Snowfall', icon: '❄️' },
];

export interface WindyLevel {
  id: string;
  label: string;
  windVar: string;
  dirVar: string;
  tempVar: string;
}

export const WINDY_LEVELS: WindyLevel[] = [
  { id: 'surface', label: '地面 10m', windVar: 'wind_speed_10m', dirVar: 'wind_direction_10m', tempVar: 'temperature_2m' },
  { id: '100m', label: '100 m', windVar: 'wind_speed_100m', dirVar: 'wind_direction_100m', tempVar: 'temperature_2m' },
  { id: '950hPa', label: '950 hPa', windVar: 'wind_speed_950hPa', dirVar: 'wind_direction_950hPa', tempVar: 'temperature_950hPa' },
  { id: '925hPa', label: '925 hPa', windVar: 'wind_speed_925hPa', dirVar: 'wind_direction_925hPa', tempVar: 'temperature_925hPa' },
  { id: '850hPa', label: '850 hPa', windVar: 'wind_speed_850hPa', dirVar: 'wind_direction_850hPa', tempVar: 'temperature_850hPa' },
  { id: '700hPa', label: '700 hPa', windVar: 'wind_speed_700hPa', dirVar: 'wind_direction_700hPa', tempVar: 'temperature_700hPa' },
  { id: '500hPa', label: '500 hPa', windVar: 'wind_speed_500hPa', dirVar: 'wind_direction_500hPa', tempVar: 'temperature_500hPa' },
  { id: '300hPa', label: '300 hPa', windVar: 'wind_speed_300hPa', dirVar: 'wind_direction_300hPa', tempVar: 'temperature_300hPa' },
  { id: '200hPa', label: '200 hPa', windVar: 'wind_speed_200hPa', dirVar: 'wind_direction_200hPa', tempVar: 'temperature_200hPa' },
];

export const WINDY_MODELS = [
  { id: 'ecmwf_ifs025', label: 'ECMWF IFS', detail: '0.25° · 欧洲中心' },
  { id: 'gfs_seamless', label: 'GFS', detail: '0.25° · 美国 NCEP' },
  { id: 'icon_seamless', label: 'ICON', detail: '全球无缝 · 德国气象局' },
] as const;

export type WindyModelId = (typeof WINDY_MODELS)[number]['id'];

export interface WindyUnits {
  temp: 'C' | 'F';
  wind: 'kmh' | 'ms' | 'kn' | 'mph';
  precip: 'mm' | 'in';
  pressure: 'hPa' | 'inHg';
}

export const DEFAULT_UNITS: WindyUnits = { temp: 'C', wind: 'kmh', precip: 'mm', pressure: 'hPa' };

export function fmtTemp(c: number | undefined | null, u: WindyUnits): string {
  if (c === undefined || c === null || Number.isNaN(c)) return '—';
  return u.temp === 'F' ? `${Math.round(c * 1.8 + 32)}°F` : `${Math.round(c)}°C`;
}

export function fmtWind(kmh: number | undefined | null, u: WindyUnits): string {
  if (kmh === undefined || kmh === null || Number.isNaN(kmh)) return '—';
  if (u.wind === 'ms') return `${(kmh / 3.6).toFixed(1)} m/s`;
  if (u.wind === 'kn') return `${Math.round(kmh / 1.852)} kn`;
  if (u.wind === 'mph') return `${Math.round(kmh / 1.609)} mph`;
  return `${Math.round(kmh)} km/h`;
}

export function fmtWindNum(kmh: number, u: WindyUnits): string {
  if (u.wind === 'ms') return (kmh / 3.6).toFixed(1);
  if (u.wind === 'kn') return String(Math.round(kmh / 1.852));
  if (u.wind === 'mph') return String(Math.round(kmh / 1.609));
  return String(Math.round(kmh));
}

export function fmtPrecip(mm: number | undefined | null, u: WindyUnits): string {
  if (mm === undefined || mm === null || Number.isNaN(mm)) return '—';
  return u.precip === 'in' ? `${(mm / 25.4).toFixed(2)}″` : `${mm.toFixed(1)} mm`;
}

export function fmtPressure(hpa: number | undefined | null, u: WindyUnits): string {
  if (hpa === undefined || hpa === null || Number.isNaN(hpa)) return '—';
  return u.pressure === 'inHg' ? `${(hpa * 0.02953).toFixed(2)} inHg` : `${Math.round(hpa)} hPa`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isoDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/* ── Grid field (for map overlay + wind particles) ── */

import { omFetchJson } from '../utils/geo';

export interface GridField {
  lats: number[]; // ascending
  lons: number[]; // ascending
  nx: number;
  ny: number;
  times: string[];
  /* data[varName][pointIdx][hourIdx] */
  data: Record<string, number[][]>;
  level: WindyLevel;
  model: string;
  startDate: string;
  endDate: string;
}

const gridCache = new Map<string, Promise<GridField | null>>();

function snapDown(v: number, step: number) { return Math.floor(v / step) * step; }
function snapUp(v: number, step: number) { return Math.ceil(v / step) * step; }

/**
 * Fetches a 3-day multi-layer grid chunk snapped to 5° boundaries with a
 * rate-limit-friendly 9x6 (54 pt) or 10x7 (70 pt) mesh. Bilinear Canvas
 * interpolation keeps the raster smooth while cutting Open-Meteo cost ~5x.
 */
export function fetchGridField(
  bounds: { minLat: number; maxLat: number; minLon: number; maxLon: number },
  model: string,
  level: WindyLevel,
  date: string
): Promise<GridField | null> {
  const sMinLat = Math.max(-75, snapDown(bounds.minLat, 5));
  const sMaxLat = Math.min(78, snapUp(bounds.maxLat, 5));
  const sMinLon = Math.max(-179, snapDown(bounds.minLon, 5));
  const sMaxLon = Math.min(179, snapUp(bounds.maxLon, 5));

  // Snap date into 3-day chunks relative to UTC midnight today so scrubbing 72h makes 0 extra calls
  const dObj = new Date(`${date}T00:00:00Z`);
  const endObj = new Date(dObj.getTime() + 2 * 86400000);
  const startDate = isoDate(dObj);
  const endDate = isoDate(endObj);

  const nx = 9;
  const ny = 6;
  const key = [startDate, endDate, model, level.id, sMinLat, sMaxLat, sMinLon, sMaxLon].join('|');
  if (gridCache.has(key)) return gridCache.get(key)!;

  const lats: number[] = [];
  const lons: number[] = [];
  for (let j = 0; j < ny; j++) lats.push(sMinLat + ((sMaxLat - sMinLat) * j) / Math.max(1, ny - 1));
  for (let i = 0; i < nx; i++) lons.push(sMinLon + ((sMaxLon - sMinLon) * i) / Math.max(1, nx - 1));

  const ptsLat: number[] = [];
  const ptsLon: number[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      ptsLat.push(Number(lats[j].toFixed(2)));
      ptsLon.push(Number(lons[i].toFixed(2)));
    }
  }

  const vars = [
    level.windVar, level.dirVar, level.tempVar,
    'precipitation', 'cloud_cover', 'relative_humidity_2m',
    'pressure_msl', 'cape', 'dew_point_2m', 'wind_gusts_10m', 'snowfall',
  ].join(',');

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${ptsLat.join(',')}&longitude=${ptsLon.join(',')}&hourly=${vars}&start_date=${startDate}&end_date=${endDate}&timezone=UTC&models=${model}&wind_speed_unit=kmh`;

  const p = omFetchJson(url, 600_000)
    .then((json) => {
      const arr: any[] = Array.isArray(json) ? json : [json];
      if (!arr.length || !arr[0]?.hourly) return null;
      const times: string[] = arr[0].hourly.time || [];
      const data: Record<string, number[][]> = {};
      for (const v of vars.split(',')) {
        data[v] = arr.map((loc) => (loc.hourly?.[v] || []).map((x: any) => (typeof x === 'number' ? x : 0)));
      }
      return { lats, lons, nx, ny, times, data, level, model, startDate, endDate } as GridField;
    })
    .catch(() => {
      gridCache.delete(key);
      return null;
    });

  gridCache.set(key, p);
  if (gridCache.size > 24) {
    const firstKey = gridCache.keys().next().value;
    if (firstKey && firstKey !== key) gridCache.delete(firstKey);
  }
  return p;
}

export function gridHourIndex(field: GridField, targetDate: string, hour: number): number {
  const key = `${targetDate}T${pad2(hour)}:00`;
  const idx = field.times.indexOf(key);
  if (idx >= 0) return idx;
  return Math.min(Math.max(0, field.times.length - 1), hour);
}

function bracket(arr: number[], val: number): [number, number] {
  if (arr.length < 2) return [0, 0];
  let idx = 0;
  if (val <= arr[0]) idx = 0;
  else if (val >= arr[arr.length - 1]) idx = arr.length - 2;
  else {
    for (let i = 0; i < arr.length - 1; i++) {
      if (val >= arr[i] && val <= arr[i + 1]) { idx = i; break; }
    }
  }
  const range = arr[idx + 1] - arr[idx];
  const f = range !== 0 ? Math.max(0, Math.min(1, (val - arr[idx]) / range)) : 0;
  return [idx, f];
}

export function sampleField(field: GridField, varName: string, hourIdx: number, lat: number, lon: number): number {
  const arr = field.data[varName];
  if (!arr) return 0;
  const [li, fy] = bracket(field.lats, lat);
  const [lj, fx] = bracket(field.lons, lon);
  const li1 = Math.min(field.ny - 1, li + 1);
  const lj1 = Math.min(field.nx - 1, lj + 1);
  const at = (la: number, lo: number) => {
    const p = la * field.nx + lo;
    return arr[p]?.[hourIdx] ?? 0;
  };
  const top = at(li, lj) * (1 - fx) + at(li, lj1) * fx;
  const bot = at(li1, lj) * (1 - fx) + at(li1, lj1) * fx;
  return top * (1 - fy) + bot * fy;
}

export function metricVarForLayer(layer: WindyLayerId, level: WindyLevel): string {
  switch (layer) {
    case 'temp': return level.tempVar;
    case 'rain': return 'precipitation';
    case 'clouds': return 'cloud_cover';
    case 'pressure': return 'pressure_msl';
    case 'humidity': return 'relative_humidity_2m';
    case 'cape': return 'cape';
    case 'gust': return 'wind_gusts_10m';
    case 'dewpoint': return 'dew_point_2m';
    case 'snow': return 'snowfall';
    case 'wind': default: return level.windVar;
  }
}

/* ── Color scales → [r,g,b,a] ── */

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }

function rampColor(stops: Array<[number, [number, number, number]]>, v: number): [number, number, number] {
  if (v <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [v0, c0] = stops[i - 1];
      const [v1, c1] = stops[i];
      const t = (v - v0) / Math.max(1e-9, v1 - v0);
      return [Math.round(lerp(c0[0], c1[0], t)), Math.round(lerp(c0[1], c1[1], t)), Math.round(lerp(c0[2], c1[2], t))];
    }
  }
  return stops[stops.length - 1][1];
}

export function layerColor(layer: WindyLayerId, v: number): [number, number, number, number] {
  switch (layer) {
    case 'temp': {
      const c = rampColor([[-30, [90, 60, 200]], [-10, [40, 140, 255]], [0, [60, 220, 180]], [10, [80, 220, 90]], [20, [250, 220, 60]], [30, [250, 140, 40]], [40, [230, 40, 40]]], v);
      return [...c, 165];
    }
    case 'rain': {
      const t = Math.min(1, Math.log10(v + 1) / Math.log10(51));
      const c = rampColor([[0, [60, 180, 255]], [0.4, [40, 220, 140]], [0.65, [250, 220, 60]], [0.85, [250, 140, 40]], [1, [230, 40, 120]]], t);
      return [...c, v <= 0.05 ? 0 : 175];
    }
    case 'clouds': {
      return [235, 242, 248, Math.round(Math.max(0, Math.min(1, v / 100)) * 190)];
    }
    case 'pressure': {
      const c = rampColor([[980, [70, 90, 230]], [1000, [90, 200, 230]], [1013, [230, 240, 245]], [1025, [250, 180, 80]], [1045, [230, 90, 60]]], v);
      return [...c, 130];
    }
    case 'humidity': {
      const c = rampColor([[0, [240, 200, 120]], [40, [180, 230, 130]], [70, [60, 200, 150]], [100, [20, 130, 220]]], v);
      return [...c, 155];
    }
    case 'cape': {
      const t = Math.min(1, Math.log10(v + 1) / Math.log10(4001));
      const c = rampColor([[0, [60, 160, 255]], [0.35, [60, 230, 150]], [0.6, [250, 220, 60]], [0.8, [250, 140, 40]], [1, [220, 30, 140]]], t);
      return [...c, v <= 10 ? 0 : 170];
    }
    case 'gust': {
      const c = rampColor([[0, [90, 200, 255]], [30, [60, 230, 150]], [60, [250, 220, 60]], [90, [250, 140, 40]], [130, [230, 40, 120]]], v);
      return [...c, 160];
    }
    case 'dewpoint': {
      const c = rampColor([[-20, [180, 160, 90]], [0, [120, 210, 110]], [15, [40, 190, 200]], [25, [60, 90, 230]]], v);
      return [...c, 150];
    }
    case 'snow': {
      return [220, 238, 255, v <= 0.02 ? 0 : Math.min(220, 60 + v * 220)];
    }
    case 'wind': default: {
      const c = rampColor([[0, [70, 160, 255]], [20, [60, 220, 150]], [40, [250, 220, 60]], [70, [250, 140, 40]], [110, [230, 40, 120]], [160, [150, 40, 220]]], v);
      return [...c, 150];
    }
  }
}

/* ── Point forecast ── */

export interface PointForecast {
  times: string[];
  timezone: string;
  hourly: Record<string, number[]>;
}

export async function fetchPointForecast(lat: number, lon: number, model: string, days = 10): Promise<PointForecast | null> {
  const vars = [
    'temperature_2m', 'dew_point_2m', 'relative_humidity_2m', 'precipitation_probability',
    'precipitation', 'rain', 'snowfall', 'cloud_cover', 'pressure_msl',
    'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'cape',
  ].join(',');
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&hourly=${vars}&forecast_days=${days}&timezone=auto&models=${model}&wind_speed_unit=kmh`;
    const d = await omFetchJson(url, 600_000);
    if (!d?.hourly) return null;
    const hourly: Record<string, number[]> = {};
    for (const k of Object.keys(d.hourly)) {
      if (k !== 'time') hourly[k] = (d.hourly[k] || []).map((x: any) => (typeof x === 'number' ? x : 0));
    }
    return { times: d.hourly.time || [], timezone: d.timezone || 'UTC', hourly };
  } catch {
    return null;
  }
}

export async function fetchModelCompare(lat: number, lon: number): Promise<Array<{ model: string; label: string; temp: number[]; wind: number[]; precip: number[]; times: string[] }>> {
  const vars = 'temperature_2m,wind_speed_10m,wind_gusts_10m,precipitation';
  const results = await Promise.allSettled(
    WINDY_MODELS.map((m) =>
      omFetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&hourly=${vars}&forecast_days=5&timezone=UTC&models=${m.id}&wind_speed_unit=kmh`, 600_000)
    )
  );
  return WINDY_MODELS.map((m, i) => {
    const res = results[i];
    const d = res.status === 'fulfilled' ? res.value : null;
    const rawT: Array<number | null> = d?.hourly?.temperature_2m || [];
    let validLen = rawT.length;
    while (validLen > 0 && rawT[validLen - 1] === null) validLen--;
    const clean = (arr: any[]) => arr.slice(0, validLen).map((v) => (typeof v === 'number' ? v : 0));
    return {
      model: m.id,
      label: m.label,
      temp: clean(d?.hourly?.temperature_2m || []),
      wind: clean(d?.hourly?.wind_speed_10m || []),
      precip: clean(d?.hourly?.precipitation || []),
      times: (d?.hourly?.time || []).slice(0, validLen),
    };
  });
}

const SOUNDING_LEVELS = [1000, 950, 925, 850, 700, 600, 500, 400, 300, 200];

export async function fetchSounding(lat: number, lon: number, model: string): Promise<PointForecast | null> {
  const vars: string[] = [];
  for (const p of SOUNDING_LEVELS) {
    vars.push(`temperature_${p}hPa`, `relative_humidity_${p}hPa`, `wind_speed_${p}hPa`, `wind_direction_${p}hPa`, `geopotential_height_${p}hPa`);
  }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&hourly=${vars.join(',')}&forecast_days=3&timezone=UTC&models=${model}&wind_speed_unit=kmh`;
    const d = await omFetchJson(url, 600_000);
    if (!d?.hourly) return null;
    const hourly: Record<string, number[]> = {};
    for (const k of Object.keys(d.hourly)) {
      if (k !== 'time') hourly[k] = (d.hourly[k] || []).map((x: any) => (typeof x === 'number' ? x : 0));
    }
    return { times: d.hourly.time || [], timezone: d.timezone || 'UTC', hourly };
  } catch {
    return null;
  }
}

export function dewFromRH(tempC: number, rh: number): number {
  const a = 17.27, b = 237.7;
  const alpha = Math.log(Math.max(1, Math.min(100, rh)) / 100) + (a * tempC) / (b + tempC);
  return (b * alpha) / (a - alpha);
}

export function nearestHourIdx(times: string[], targetISO: string): number {
  if (!times.length) return 0;
  let best = 0, bestDiff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const diff = Math.abs(new Date(times[i]).getTime() - new Date(targetISO).getTime());
    if (diff < bestDiff) { bestDiff = diff; best = i; }
  }
  return best;
}

/* ── Stations (major airports / observatories, live Open-Meteo values) ── */

export const WINDY_STATIONS = [
  { code: 'EDDF', name: 'Frankfurt Airport', country: '德国', lat: 50.0379, lon: 8.5622 },
  { code: 'EGLL', name: 'London Heathrow', country: '英国', lat: 51.4700, lon: -0.4543 },
  { code: 'LFPG', name: 'Paris CDG', country: '法国', lat: 49.0097, lon: 2.5479 },
  { code: 'EHAM', name: 'Amsterdam Schiphol', country: '荷兰', lat: 52.3105, lon: 4.7683 },
  { code: 'KJFK', name: 'New York JFK', country: '美国', lat: 40.6413, lon: -73.7781 },
  { code: 'KORD', name: 'Chicago O\'Hare', country: '美国', lat: 41.9742, lon: -87.9073 },
  { code: 'KDEN', name: 'Denver Intl', country: '美国', lat: 39.8561, lon: -104.6737 },
  { code: 'KSFO', name: 'San Francisco', country: '美国', lat: 37.6213, lon: -122.3790 },
  { code: 'KMIA', name: 'Miami Intl', country: '美国', lat: 25.7959, lon: -80.2870 },
  { code: 'RJTT', name: 'Tokyo Haneda', country: '日本', lat: 35.5494, lon: 139.7798 },
  { code: 'RJAA', name: 'Tokyo Narita', country: '日本', lat: 35.7720, lon: 140.3929 },
  { code: 'ZBAA', name: 'Beijing Capital', country: '中国', lat: 40.0799, lon: 116.6031 },
  { code: 'ZSPD', name: 'Shanghai Pudong', country: '中国', lat: 31.1443, lon: 121.8083 },
  { code: 'VHHH', name: 'Hong Kong Intl', country: '中国香港', lat: 22.3080, lon: 113.9185 },
  { code: 'WSSS', name: 'Singapore Changi', country: '新加坡', lat: 1.3644, lon: 103.9915 },
  { code: 'VIDP', name: 'Delhi Intl', country: '印度', lat: 28.5562, lon: 77.1000 },
  { code: 'OMDB', name: 'Dubai Intl', country: '阿联酋', lat: 25.2532, lon: 55.3657 },
  { code: 'YSSY', name: 'Sydney Kingsford', country: '澳大利亚', lat: -33.9399, lon: 151.1753 },
  { code: 'SBGR', name: 'São Paulo Guarulhos', country: '巴西', lat: -23.4356, lon: -46.4731 },
  { code: 'SAEZ', name: 'Buenos Aires Ezeiza', country: '阿根廷', lat: -34.8222, lon: -58.5358 },
  { code: 'LEMD', name: 'Madrid Barajas', country: '西班牙', lat: 40.4983, lon: -3.5676 },
  { code: 'LIRF', name: 'Rome Fiumicino', country: '意大利', lat: 41.8003, lon: 12.2500 },
  { code: 'LTFM', name: 'Istanbul Airport', country: '土耳其', lat: 41.2753, lon: 28.7519 },
  { code: 'NZAA', name: 'Auckland Airport', country: '新西兰', lat: -37.0082, lon: 174.7850 },
  { code: 'ENGM', name: 'Oslo Gardermoen', country: '挪威', lat: 60.1939, lon: 11.1004 },
  { code: 'EKCH', name: 'Copenhagen Kastrup', country: '丹麦', lat: 55.6180, lon: 12.6560 },
  { code: 'EFHK', name: 'Helsinki Vantaa', country: '芬兰', lat: 60.3183, lon: 24.9633 },
  { code: 'EPWA', name: 'Warsaw Chopin', country: '波兰', lat: 52.1657, lon: 20.9671 },
  { code: 'LGAV', name: 'Athens Intl', country: '希腊', lat: 37.9364, lon: 23.9445 },
  { code: 'FAOR', name: 'Johannesburg OR Tambo', country: '南非', lat: -26.1367, lon: 28.2411 },
] as const;

/* ── Tropical cyclones (embedded archive with full tracks; live fetch is attempted in UI) ── */

export interface CycloneDef {
  id: string;
  name: string;
  nameCn: string;
  season: number;
  basin: string;
  peakKt: number;
  category: string;
  // [lat, lon, windKt at that point]
  track: Array<[number, number, number]>;
}

export const WINDY_CYCLONES: CycloneDef[] = [
  {
    id: 'yagi2024', name: 'YAGI', nameCn: '摩羯', season: 2024, basin: '西太平洋', peakKt: 130, category: 'Super TY',
    track: [[14.5, 122.5, 45], [16.0, 120.5, 65], [18.2, 118.0, 95], [19.8, 114.5, 120], [20.6, 111.5, 130], [21.2, 109.0, 115], [21.8, 107.0, 95], [22.5, 105.5, 70], [23.5, 104.0, 40]],
  },
  {
    id: 'gaemi2024', name: 'GAEMI', nameCn: '格美', season: 2024, basin: '西太平洋', peakKt: 110, category: 'TY',
    track: [[15.0, 132.0, 55], [17.5, 129.0, 80], [20.0, 126.0, 95], [22.5, 124.0, 110], [24.5, 122.5, 105], [25.5, 121.0, 85], [26.5, 119.5, 60]],
  },
  {
    id: 'krathon2024', name: 'KRATHON', nameCn: '山陀儿', season: 2024, basin: '西太平洋', peakKt: 125, category: 'Super TY',
    track: [[16.5, 123.5, 60], [18.5, 123.0, 90], [20.5, 121.5, 115], [21.8, 120.8, 125], [23.0, 120.2, 100], [24.5, 120.5, 70]],
  },
  {
    id: 'ragasa2025', name: 'RAGASA', nameCn: '桦加沙', season: 2025, basin: '西太平洋', peakKt: 140, category: 'Super TY',
    track: [[13.0, 134.0, 70], [15.5, 130.0, 100], [18.0, 126.0, 120], [20.0, 122.0, 135], [21.5, 118.5, 140], [22.3, 115.5, 130], [22.8, 113.0, 110], [23.5, 111.0, 80]],
  },
  {
    id: 'milton2024', name: 'MILTON', nameCn: '米尔顿', season: 2024, basin: '大西洋', peakKt: 155, category: 'Cat 5',
    track: [[20.0, -97.0, 45], [21.5, -94.5, 80], [22.5, -92.0, 110], [23.5, -90.5, 140], [24.5, -88.0, 155], [26.0, -86.0, 150], [27.5, -83.5, 135], [28.5, -81.0, 100]],
  },
  {
    id: 'helene2024', name: 'HELENE', nameCn: '海伦', season: 2024, basin: '大西洋', peakKt: 120, category: 'Cat 4',
    track: [[18.0, -84.0, 50], [20.5, -85.5, 75], [23.0, -86.5, 100], [26.0, -86.0, 115], [28.5, -84.5, 120], [30.5, -83.5, 100], [33.0, -83.0, 80], [36.0, -82.0, 45]],
  },
  {
    id: 'beryl2024', name: 'BERYL', nameCn: '贝里尔', season: 2024, basin: '大西洋', peakKt: 145, category: 'Cat 5',
    track: [[11.0, -42.0, 55], [12.5, -48.0, 85], [13.5, -55.0, 115], [15.0, -62.0, 140], [16.5, -68.0, 145], [18.0, -74.0, 125], [20.0, -80.0, 105], [22.5, -85.0, 80], [26.0, -91.0, 70]],
  },
];

export function cycloneColor(kt: number): string {
  if (kt >= 115) return '#ff0066';
  if (kt >= 95) return '#ff7b00';
  if (kt >= 65) return '#ffe14d';
  if (kt >= 35) return '#38bdf8';
  return '#00ff9d';
}
