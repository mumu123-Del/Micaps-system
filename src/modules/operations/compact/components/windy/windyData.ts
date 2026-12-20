import type { WindyAltitudeId, WindyLayerId, WindyModelId } from './windyConfig';

export interface WeatherGrid {
  lats: number[]; // ascending (south -> north)
  lons: number[]; // ascending (west -> east)
  times: string[]; // ISO UTC timestamps
  rows: number;
  cols: number;
  model: WindyModelId;
  altitude: WindyAltitudeId;
  kind: 'atmos' | 'marine' | 'aqi';
  // Each field is rows * cols * steps flat Float32Array (index = ((r*cols+c)*nSteps + step))
  scalars: Partial<Record<WindyLayerId, Float32Array>>;
  uVec?: Float32Array; // eastward speed (km/h or m for waves)
  vVec?: Float32Array; // northward speed
  nSteps: number;
}

export interface GridBounds {
  south: number;
  north: number;
  west: number;
  east: number;
}

const ROWS = 6;
const COLS = 6;

function buildMesh(b: GridBounds): { lats: number[]; lons: number[] } {
  const south = Math.max(-72, Math.min(70, b.south));
  const north = Math.max(south + 2, Math.min(76, b.north));
  let west = b.west;
  let east = b.east;
  if (east - west > 340) {
    west = -170;
    east = 170;
  }
  const spanLon = Math.max(2, east - west);
  const lats: number[] = [];
  const lons: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    lats.push(Number((south + (r / (ROWS - 1)) * (north - south)).toFixed(2)));
  }
  for (let c = 0; c < COLS; c++) {
    let lo = west + (c / (COLS - 1)) * spanLon;
    // normalize to [-180, 180] only when querying API; keep monotonic for bracket math
    lons.push(Number(lo.toFixed(2)));
  }
  return { lats, lons };
}

function normLon(lon: number): number {
  let x = ((lon + 180) % 360 + 360) % 360 - 180;
  if (x === -180 && lon > 0) x = 180;
  return x;
}

function windFieldsForAlt(alt: WindyAltitudeId): { spd: string; dir: string; temp: string; rh: string } {
  if (alt === 'surface') return { spd: 'wind_speed_10m', dir: 'wind_direction_10m', temp: 'temperature_2m', rh: 'relative_humidity_2m' };
  if (alt === '100m') return { spd: 'wind_speed_100m', dir: 'wind_direction_100m', temp: 'temperature_2m', rh: 'relative_humidity_2m' };
  return { spd: `wind_speed_${alt}`, dir: `wind_direction_${alt}`, temp: `temperature_${alt}`, rh: `relative_humidity_${alt}` };
}

export async function fetchAtmosGrid(
  bounds: GridBounds,
  model: WindyModelId,
  altitude: WindyAltitudeId
): Promise<WeatherGrid> {
  const { lats, lons } = buildMesh(bounds);
  const latList: string[] = [];
  const lonList: string[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      latList.push(String(lats[r]));
      lonList.push(String(normLon(lons[c])));
    }
  }

  const wf = windFieldsForAlt(altitude);
  const vars = Array.from(new Set([
    'temperature_2m',
    'relative_humidity_2m',
    'dew_point_2m',
    'precipitation',
    'snowfall',
    'cloud_cover',
    'pressure_msl',
    'wind_speed_10m',
    'wind_direction_10m',
    'wind_gusts_10m',
    'cape',
    'freezing_level_height',
    'visibility',
    wf.spd,
    wf.dir,
    wf.temp,
    wf.rh,
  ]));

  const modelParam = model === 'best_match' ? '' : `&models=${model}`;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${latList.join(',')}&longitude=${lonList.join(',')}&hourly=${vars.join(',')}&forecast_days=5&temporal_resolution=hourly_3&timezone=UTC${modelParam}`;

  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Open-Meteo HTTP ${resp.status}`);
  const raw = await resp.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  const times: string[] = arr[0]?.hourly?.time || [];
  const nSteps = times.length;
  const total = ROWS * COLS * nSteps;

  const mk = () => new Float32Array(total).fill(NaN);
  const wind = mk();
  const gust = mk();
  const rain = mk();
  const snow = mk();
  const temp = mk();
  const humidity = mk();
  const dewpoint = mk();
  const clouds = mk();
  const pressure = mk();
  const cape = mk();
  const freezing = mk();
  const visibility = mk();
  const uVec = new Float32Array(total);
  const vVec = new Float32Array(total);

  for (let idx = 0; idx < Math.min(arr.length, ROWS * COLS); idx++) {
    const h = arr[idx]?.hourly;
    if (!h) continue;
    const base = idx * nSteps;
    const wSpdArr = h[wf.spd] || h.wind_speed_10m || [];
    const wDirArr = h[wf.dir] || h.wind_direction_10m || [];
    const tArr = h[wf.temp] || h.temperature_2m || [];
    const rhArr = h[wf.rh] || h.relative_humidity_2m || [];
    for (let s = 0; s < nSteps; s++) {
      const sp = Number(wSpdArr[s] ?? h.wind_speed_10m?.[s] ?? NaN);
      const dr = Number(wDirArr[s] ?? h.wind_direction_10m?.[s] ?? NaN);
      wind[base + s] = sp;
      if (!Number.isNaN(sp) && !Number.isNaN(dr)) {
        // meteorological wind direction is where wind comes FROM; vector blows TO (deg + 180)
        const rad = ((dr + 180) * Math.PI) / 180;
        uVec[base + s] = Math.sin(rad) * sp;
        vVec[base + s] = Math.cos(rad) * sp;
      }
      gust[base + s] = Number(h.wind_gusts_10m?.[s] ?? sp);
      rain[base + s] = Number(h.precipitation?.[s] ?? 0);
      snow[base + s] = Number(h.snowfall?.[s] ?? 0);
      temp[base + s] = Number(tArr[s] ?? NaN);
      humidity[base + s] = Number(rhArr[s] ?? NaN);
      dewpoint[base + s] = Number(h.dew_point_2m?.[s] ?? NaN);
      clouds[base + s] = Number(h.cloud_cover?.[s] ?? 0);
      pressure[base + s] = Number(h.pressure_msl?.[s] ?? NaN);
      cape[base + s] = Number(h.cape?.[s] ?? 0);
      freezing[base + s] = Number(h.freezing_level_height?.[s] ?? NaN);
      visibility[base + s] = Number(h.visibility?.[s] ?? NaN);
    }
  }

  return {
    lats, lons, times, rows: ROWS, cols: COLS, model, altitude, kind: 'atmos', nSteps,
    scalars: { wind, gust, rain, snow, temp, humidity, dewpoint, clouds, pressure, cape, freezing, visibility },
    uVec, vVec,
  };
}

export async function fetchMarineGrid(bounds: GridBounds): Promise<WeatherGrid> {
  const { lats, lons } = buildMesh(bounds);
  const latList: string[] = [];
  const lonList: string[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      latList.push(String(lats[r]));
      lonList.push(String(normLon(lons[c])));
    }
  }
  const url = `https://marine-api.open-meteo.com/v1/marine?latitude=${latList.join(',')}&longitude=${lonList.join(',')}&hourly=wave_height,wave_direction,wave_period,sea_surface_temperature&forecast_days=5&timezone=UTC`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Marine HTTP ${resp.status}`);
  const raw = await resp.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  const fullTimes: string[] = arr[0]?.hourly?.time || [];
  // Subsample every 3h to match atmos grid (40 steps)
  const stride = 3;
  const times = fullTimes.filter((_, i) => i % stride === 0);
  const nSteps = times.length;
  const total = ROWS * COLS * nSteps;
  const waves = new Float32Array(total).fill(NaN);
  const sst = new Float32Array(total).fill(NaN);
  const uVec = new Float32Array(total);
  const vVec = new Float32Array(total);

  for (let idx = 0; idx < Math.min(arr.length, ROWS * COLS); idx++) {
    const h = arr[idx]?.hourly;
    if (!h) continue;
    const base = idx * nSteps;
    for (let s = 0; s < nSteps; s++) {
      const i = s * stride;
      const wh = Number(h.wave_height?.[i] ?? NaN);
      const wd = Number(h.wave_direction?.[i] ?? NaN);
      waves[base + s] = wh;
      sst[base + s] = Number(h.sea_surface_temperature?.[i] ?? NaN);
      if (!Number.isNaN(wh) && !Number.isNaN(wd)) {
        const rad = ((wd + 180) * Math.PI) / 180;
        uVec[base + s] = Math.sin(rad) * Math.max(8, wh * 12);
        vVec[base + s] = Math.cos(rad) * Math.max(8, wh * 12);
      }
    }
  }
  return {
    lats, lons, times, rows: ROWS, cols: COLS, model: 'best_match', altitude: 'surface', kind: 'marine', nSteps,
    scalars: { waves, sst }, uVec, vVec,
  };
}

export async function fetchAqiGrid(bounds: GridBounds): Promise<WeatherGrid> {
  const { lats, lons } = buildMesh(bounds);
  const latList: string[] = [];
  const lonList: string[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      latList.push(String(lats[r]));
      lonList.push(String(normLon(lons[c])));
    }
  }
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latList.join(',')}&longitude=${lonList.join(',')}&hourly=pm2_5,us_aqi&forecast_days=5&timezone=UTC`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`AQ HTTP ${resp.status}`);
  const raw = await resp.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  const fullTimes: string[] = arr[0]?.hourly?.time || [];
  const stride = 3;
  const times = fullTimes.filter((_, i) => i % stride === 0);
  const nSteps = times.length;
  const total = ROWS * COLS * nSteps;
  const aqi = new Float32Array(total).fill(NaN);

  for (let idx = 0; idx < Math.min(arr.length, ROWS * COLS); idx++) {
    const h = arr[idx]?.hourly;
    if (!h) continue;
    const base = idx * nSteps;
    for (let s = 0; s < nSteps; s++) {
      aqi[base + s] = Number(h.pm2_5?.[s * stride] ?? NaN);
    }
  }
  return {
    lats, lons, times, rows: ROWS, cols: COLS, model: 'best_match', altitude: 'surface', kind: 'aqi', nSteps,
    scalars: { aqi },
  };
}

/** Bilinear sample ignoring NaNs (graceful coast masking for waves) */
export function sampleScalar(
  grid: WeatherGrid,
  layer: WindyLayerId,
  lat: number,
  lon: number,
  step: number
): number {
  const arr = grid.scalars[layer];
  if (!arr || !grid.nSteps) return NaN;
  const s = Math.max(0, Math.min(grid.nSteps - 1, step));
  const { lats, lons, rows, cols } = grid;
  const la = Math.max(lats[0], Math.min(lats[rows - 1], lat));
  // bring the requested longitude into the same unwrapped space as the grid
  let lo = lon + 360 * Math.round((lons[0] - lon) / 360);
  lo = Math.max(lons[0], Math.min(lons[cols - 1], lo));

  const ry = ((la - lats[0]) / Math.max(1e-6, lats[rows - 1] - lats[0])) * (rows - 1);
  const cx = ((lo - lons[0]) / Math.max(1e-6, lons[cols - 1] - lons[0])) * (cols - 1);
  const r0 = Math.min(rows - 2, Math.max(0, Math.floor(ry)));
  const c0 = Math.min(cols - 2, Math.max(0, Math.floor(cx)));
  const fy = ry - r0;
  const fx = cx - c0;

  const v00 = arr[(r0 * cols + c0) * grid.nSteps + s];
  const v01 = arr[(r0 * cols + c0 + 1) * grid.nSteps + s];
  const v10 = arr[((r0 + 1) * cols + c0) * grid.nSteps + s];
  const v11 = arr[((r0 + 1) * cols + c0 + 1) * grid.nSteps + s];

  const vals = [
    [v00, (1 - fx) * (1 - fy)],
    [v01, fx * (1 - fy)],
    [v10, (1 - fx) * fy],
    [v11, fx * fy],
  ];
  let sum = 0;
  let wSum = 0;
  for (const [v, w] of vals) {
    if (!Number.isNaN(v)) { sum += v * w; wSum += w; }
  }
  return wSum > 0.15 ? sum / wSum : NaN;
}

export function sampleVector(
  grid: WeatherGrid,
  lat: number,
  lon: number,
  step: number
): [number, number] {
  if (!grid.uVec || !grid.vVec || !grid.nSteps) return [0, 0];
  const s = Math.max(0, Math.min(grid.nSteps - 1, step));
  const { lats, lons, rows, cols } = grid;
  if (lat < lats[0] || lat > lats[rows - 1]) return [0, 0];
  const lo = lon + 360 * Math.round((lons[0] - lon) / 360);
  if (lo < lons[0] || lo > lons[cols - 1]) return [0, 0];

  const ry = ((lat - lats[0]) / Math.max(1e-6, lats[rows - 1] - lats[0])) * (rows - 1);
  const cx = ((lo - lons[0]) / Math.max(1e-6, lons[cols - 1] - lons[0])) * (cols - 1);
  const r0 = Math.min(rows - 2, Math.max(0, Math.floor(ry)));
  const c0 = Math.min(cols - 2, Math.max(0, Math.floor(cx)));
  const fy = ry - r0;
  const fx = cx - c0;

  const i00 = (r0 * cols + c0) * grid.nSteps + s;
  const i01 = (r0 * cols + c0 + 1) * grid.nSteps + s;
  const i10 = ((r0 + 1) * cols + c0) * grid.nSteps + s;
  const i11 = ((r0 + 1) * cols + c0 + 1) * grid.nSteps + s;

  const u = (grid.uVec[i00] * (1 - fx) + grid.uVec[i01] * fx) * (1 - fy) +
            (grid.uVec[i10] * (1 - fx) + grid.uVec[i11] * fx) * fy;
  const v = (grid.vVec[i00] * (1 - fx) + grid.vVec[i01] * fx) * (1 - fy) +
            (grid.vVec[i10] * (1 - fx) + grid.vVec[i11] * fx) * fy;
  return [Number.isFinite(u) ? u : 0, Number.isFinite(v) ? v : 0];
}

export interface RainViewerData {
  host: string;
  past: Array<{ time: number; path: string }>;
  nowcast: Array<{ time: number; path: string }>;
}

export async function fetchRainViewer(): Promise<RainViewerData | null> {
  try {
    const r = await fetch('https://api.rainviewer.com/public/weather-maps.json');
    if (!r.ok) return null;
    const d = await r.json();
    return {
      host: d.host || 'https://tilecache.rainviewer.com',
      past: d.radar?.past || [],
      nowcast: d.radar?.nowcast || [],
    };
  } catch {
    return null;
  }
}

export interface PointForecast {
  times: string[];
  temp: number[];
  dewpoint: number[];
  rh: number[];
  rain: number[];
  snow: number[];
  cloud: number[];
  pressure: number[];
  wind: number[];
  gust: number[];
  windDir: number[];
  cape: number[];
  weatherCode: number[];
  // Upper-air levels for Airgram & Skew-T sounding
  levels: Array<{
    hPa: number;
    label: string;
    temp: number[];
    dewpoint: number[];
    rh: number[];
    wind: number[];
    windDir: number[];
    height: number[];
  }>;
  marine?: {
    waveHeight: number[];
    swellHeight: number[];
    wavePeriod: number[];
    waveDir: number[];
  };
  aqi?: {
    usAqi: number[];
    pm25: number[];
    pm10: number[];
    ozone: number[];
    no2: number[];
    so2: number[];
    co: number[];
  };
}

const SOUNDING_HPA = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];

export async function fetchPointForecast(lat: number, lon: number, model: WindyModelId): Promise<PointForecast> {
  const upperVars: string[] = [];
  for (const p of SOUNDING_HPA) {
    upperVars.push(
      `temperature_${p}hPa`,
      `dew_point_${p}hPa`,
      `relative_humidity_${p}hPa`,
      `wind_speed_${p}hPa`,
      `wind_direction_${p}hPa`,
      `geopotential_height_${p}hPa`
    );
  }
  const sfcVars = [
    'temperature_2m', 'dew_point_2m', 'relative_humidity_2m', 'precipitation', 'snowfall',
    'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m',
    'cape', 'weather_code',
  ];
  const mp = model === 'best_match' ? '' : `&models=${model}`;
  const [atRes, marRes, aqRes] = await Promise.allSettled([
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=${[...sfcVars, ...upperVars].join(',')}&forecast_days=5&timezone=UTC${mp}`).then((r) => r.json()),
    fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=wave_height,swell_wave_height,wave_period,wave_direction&forecast_days=5&timezone=UTC`).then((r) => r.json()),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide&forecast_days=5&timezone=UTC`).then((r) => r.json()),
  ]);

  if (atRes.status !== 'fulfilled' || !atRes.value?.hourly) {
    throw new Error('Forecast unavailable for selected model/point');
  }
  const h = atRes.value.hourly;
  const levels = SOUNDING_HPA.map((hPa) => ({
    hPa,
    label: `${hPa} hPa`,
    temp: h[`temperature_${hPa}hPa`] || [],
    dewpoint: h[`dew_point_${hPa}hPa`] || [],
    rh: h[`relative_humidity_${hPa}hPa`] || [],
    wind: h[`wind_speed_${hPa}hPa`] || [],
    windDir: h[`wind_direction_${hPa}hPa`] || [],
    height: h[`geopotential_height_${hPa}hPa`] || [],
  }));

  let marine: PointForecast['marine'];
  if (marRes.status === 'fulfilled' && marRes.value?.hourly?.wave_height) {
    const mh = marRes.value.hourly;
    marine = {
      waveHeight: mh.wave_height || [],
      swellHeight: mh.swell_wave_height || [],
      wavePeriod: mh.wave_period || [],
      waveDir: mh.wave_direction || [],
    };
  }

  let aqi: PointForecast['aqi'];
  if (aqRes.status === 'fulfilled' && aqRes.value?.hourly?.us_aqi) {
    const ah = aqRes.value.hourly;
    aqi = {
      usAqi: ah.us_aqi || [],
      pm25: ah.pm2_5 || [],
      pm10: ah.pm10 || [],
      ozone: ah.ozone || [],
      no2: ah.nitrogen_dioxide || [],
      so2: ah.sulphur_dioxide || [],
      co: ah.carbon_monoxide || [],
    };
  }

  return {
    times: h.time || [],
    temp: h.temperature_2m || [],
    dewpoint: h.dew_point_2m || [],
    rh: h.relative_humidity_2m || [],
    rain: h.precipitation || [],
    snow: h.snowfall || [],
    cloud: h.cloud_cover || [],
    pressure: h.pressure_msl || [],
    wind: h.wind_speed_10m || [],
    gust: h.wind_gusts_10m || [],
    windDir: h.wind_direction_10m || [],
    cape: h.cape || [],
    weatherCode: h.weather_code || [],
    levels,
    marine,
    aqi,
  };
}

export interface MultiModelData {
  times: string[];
  models: Record<string, { temp: number[]; wind: number[]; rain: number[]; gust: number[] }>;
}

export async function fetchMultiModelCompare(lat: number, lon: number): Promise<MultiModelData> {
  const mList = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless', 'jma_seamless', 'gem_seamless'];
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=temperature_2m,wind_speed_10m,wind_gusts_10m,precipitation&models=${mList.join(',')}&forecast_days=5&temporal_resolution=hourly_3&timezone=UTC`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json();
  const h = d?.hourly || {};
  const models: MultiModelData['models'] = {};
  for (const m of mList) {
    models[m] = {
      temp: h[`temperature_2m_${m}`] || [],
      wind: h[`wind_speed_10m_${m}`] || [],
      gust: h[`wind_gusts_10m_${m}`] || [],
      rain: h[`precipitation_${m}`] || [],
    };
  }
  return { times: h.time || [], models };
}

/** Route planning math */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Interpolate local H/L pressure centers & Marching-Squares segments */
export function detectPressureExtrema(grid: WeatherGrid, step: number): Array<{ type: 'H' | 'L'; lat: number; lon: number; hpa: number }> {
  const arr = grid.scalars.pressure;
  if (!arr) return [];
  const { rows, cols, lats, lons, nSteps } = grid;
  const s = Math.max(0, Math.min(nSteps - 1, step));
  const out: Array<{ type: 'H' | 'L'; lat: number; lon: number; hpa: number }> = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const v = arr[(r * cols + c) * nSteps + s];
      if (Number.isNaN(v)) continue;
      let isMax = true, isMin = true;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nb = arr[((r + dr) * cols + (c + dc)) * nSteps + s];
          if (Number.isNaN(nb)) continue;
          if (nb >= v) isMax = false;
          if (nb <= v) isMin = false;
        }
      }
      if (isMax && v >= 1018) out.push({ type: 'H', lat: lats[r], lon: lons[c], hpa: Math.round(v) });
      if (isMin && v <= 1010) out.push({ type: 'L', lat: lats[r], lon: lons[c], hpa: Math.round(v) });
    }
  }
  return out;
}
