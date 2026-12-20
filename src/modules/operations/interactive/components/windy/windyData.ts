import {
  MAJOR_AIRPORTS,
  type WindyAltitudeId,
  type WindyFetchGroup,
  type WindyLayerId,
  type WindyModelId,
} from './windyConfig';

export interface WeatherGrid {
  lats: number[]; // ascending (south -> north)
  lons: number[]; // ascending (west -> east, unwrapped)
  times: string[]; // ISO UTC timestamps (3-hourly, 40 steps = 5d)
  rows: number;
  cols: number;
  model: WindyModelId;
  nSteps: number;
  boundsKey: string;
  loadedGroups: Set<string>;
  // Each field is rows * cols * nSteps flat Float32Array
  scalars: Partial<Record<WindyLayerId, Float32Array>>;
  // Per-altitude overrides for wind/temp/rh/u/v
  altData: Partial<Record<WindyAltitudeId, {
    wind: Float32Array;
    temp: Float32Array;
    humidity: Float32Array;
    u: Float32Array;
    v: Float32Array;
  }>>;
  // Surface wind vector, wave vector, ocean current vector, jet vector
  uWind?: Float32Array;
  vWind?: Float32Array;
  uWave?: Float32Array;
  vWave?: Float32Array;
  uCurrent?: Float32Array;
  vCurrent?: Float32Array;
  uJet?: Float32Array;
  vJet?: Float32Array;
}

export interface GridBounds {
  south: number;
  north: number;
  west: number;
  east: number;
}

const ROWS = 6;
const COLS = 6;
const FORECAST_DAYS = 5;

export function makeBoundsKey(b: GridBounds): string {
  const r = (v: number) => Math.round(v * 2) / 2;
  return `${r(b.south)},${r(b.north)},${r(b.west)},${r(b.east)}`;
}

function buildMesh(b: GridBounds): { lats: number[]; lons: number[]; latQ: string; lonQ: string } {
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
  for (let r = 0; r < ROWS; r++) lats.push(Number((south + (r / (ROWS - 1)) * (north - south)).toFixed(2)));
  for (let c = 0; c < COLS; c++) lons.push(Number((west + (c / (COLS - 1)) * spanLon).toFixed(2)));

  const latList: string[] = [];
  const lonList: string[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      latList.push(String(lats[r]));
      lonList.push(String(normLon(lons[c])));
    }
  }
  return { lats, lons, latQ: latList.join(','), lonQ: lonList.join(',') };
}

function normLon(lon: number): number {
  let x = ((((lon + 180) % 360) + 360) % 360) - 180;
  if (x === -180 && lon > 0) x = 180;
  return Number(x.toFixed(2));
}

function dirSpeedToUV(dirDeg: number, speed: number): [number, number] {
  if (!Number.isFinite(dirDeg) || !Number.isFinite(speed)) return [NaN, NaN];
  const rad = ((dirDeg + 180) * Math.PI) / 180;
  return [Math.sin(rad) * speed, Math.cos(rad) * speed];
}

// LRU grid cache keyed by `${boundsKey}|${model}`
const gridCache = new Map<string, WeatherGrid>();
const MAX_CACHE = 8;

function setCachedGrid(key: string, g: WeatherGrid) {
  if (gridCache.has(key)) gridCache.delete(key);
  gridCache.set(key, g);
  if (gridCache.size > MAX_CACHE) {
    const first = gridCache.keys().next().value;
    if (first) gridCache.delete(first);
  }
}

export function createEmptyGrid(bounds: GridBounds, model: WindyModelId): WeatherGrid {
  const { lats, lons } = buildMesh(bounds);
  return {
    lats, lons, times: [], rows: ROWS, cols: COLS, model, nSteps: 0,
    boundsKey: makeBoundsKey(bounds),
    loadedGroups: new Set(),
    scalars: {},
    altData: {},
  };
}

export function getCachedGrid(bounds: GridBounds, model: WindyModelId): WeatherGrid | null {
  return gridCache.get(`${makeBoundsKey(bounds)}|${model}`) || null;
}

/** Ensures core + requested group + altitude layer are populated on a cached WeatherGrid */
export async function ensureGridData(
  bounds: GridBounds,
  model: WindyModelId,
  fetchGroup: WindyFetchGroup,
  altitude: WindyAltitudeId
): Promise<WeatherGrid> {
  const bKey = makeBoundsKey(bounds);
  const cKey = `${bKey}|${model}`;
  let grid = gridCache.get(cKey);
  if (!grid) {
    grid = createEmptyGrid(bounds, model);
    setCachedGrid(cKey, grid);
  }

  const mesh = buildMesh(bounds);

  // 1) Always load core first if missing (establishes times & surface vectors)
  if (!grid.loadedGroups.has('core')) {
    await populateCore(grid, mesh, model);
    grid.loadedGroups.add('core');
  }

  // 2) Load specialized variable group on demand (mark loaded only on success)
  const tasks: Promise<void>[] = [];
  if (fetchGroup !== 'core' && fetchGroup !== 'tile' && !grid.loadedGroups.has(fetchGroup)) {
    const targetGrid = grid;
    const fn =
      fetchGroup === 'aviation' ? populateAviation :
      fetchGroup === 'hydro' ? populateHydro :
      fetchGroup === 'marine' ? populateMarine :
      populateAq;
    tasks.push(fn(targetGrid, mesh).then((ok) => { if (ok) targetGrid.loadedGroups.add(fetchGroup); }));
  }

  // 3) Load specific upper-air altitude if not surface
  if (altitude !== 'surface' && !grid.altData[altitude]) {
    tasks.push(populateAltitude(grid, mesh, altitude));
  }

  if (tasks.length) {
    await Promise.allSettled(tasks);
  }

  const unsupported: WindyLayerId[] = ['cloud_base','cloud_top','thunder','fog','icing','turbulence','drought','fire','lapse_rate','shear','precip_type','rain_acc_12','rain_acc_24','rain_acc_72','rain_acc_120','snow_acc','wind_acc'];
  for (const field of unsupported) delete grid.scalars[field];
  // Re-insert so callers see a fresh reference for React state
  return { ...grid };
}

async function populateCore(grid: WeatherGrid, mesh: { latQ: string; lonQ: string }, model: WindyModelId) {
  const vars = [
    'temperature_2m', 'relative_humidity_2m', 'dew_point_2m', 'apparent_temperature',
    'precipitation', 'showers', 'snowfall', 'precipitation_probability', 'weather_code',
    'pressure_msl', 'surface_pressure', 'cloud_cover',
    'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'cape',
  ];
  const mp = model === 'best_match' ? '' : `&models=${model}`;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${mesh.latQ}&longitude=${mesh.lonQ}&hourly=${vars.join(',')}&forecast_days=${FORECAST_DAYS}&temporal_resolution=hourly_3&timezone=UTC${mp}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Core HTTP ${r.status}`);
  const raw = await r.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  const times: string[] = arr[0]?.hourly?.time || [];
  const nSteps = times.length;
  grid.times = times;
  grid.nSteps = nSteps;
  const total = ROWS * COLS * nSteps;

  const mk = () => new Float32Array(total).fill(NaN);
  const wind = mk(), gust = mk(), wind_acc = mk();
  const rain = mk(), showers = mk(), precip_prob = mk();
  const rain_acc_12 = mk(), rain_acc_24 = mk(), rain_acc_72 = mk(), rain_acc_120 = mk();
  const thunder = mk(), snow = mk(), snow_acc = mk(), precip_type = mk();
  const temp = mk(), feels_like = mk(), dewpoint = mk(), humidity = mk();
  const pressure = mk(), surface_press = mk(), clouds = mk(), radar_sat = mk();
  const cloud_base = mk(), cape = mk();
  const uWind = new Float32Array(total);
  const vWind = new Float32Array(total);

  for (let idx = 0; idx < Math.min(arr.length, ROWS * COLS); idx++) {
    const h = arr[idx]?.hourly;
    if (!h) continue;
    const base = idx * nSteps;

    for (let s = 0; s < nSteps; s++) {
      const o = base + s;
      const sp = Number(h.wind_speed_10m?.[s] ?? NaN);
      const dr = Number(h.wind_direction_10m?.[s] ?? NaN);
      const gu = Number(h.wind_gusts_10m?.[s] ?? NaN);
      const t2 = Number(h.temperature_2m?.[s] ?? NaN);
      const td = Number(h.dew_point_2m?.[s] ?? NaN);
      const rh = Number(h.relative_humidity_2m?.[s] ?? NaN);
      const pr = Number(h.precipitation?.[s] ?? NaN);
      const sh = Number(h.showers?.[s] ?? NaN);
      const sn = Number(h.snowfall?.[s] ?? NaN);
      const cp = Number(h.cape?.[s] ?? NaN);
      const wc = Number(h.weather_code?.[s] ?? NaN);
      const cc = Number(h.cloud_cover?.[s] ?? NaN);

      wind[o] = sp;
      gust[o] = gu;
      const [u, v] = dirSpeedToUV(dr, sp);
      uWind[o] = u;
      vWind[o] = v;

      rain[o] = pr;
      showers[o] = sh;
      precip_prob[o] = Number(h.precipitation_probability?.[s] ?? NaN);
      snow[o] = sn;
      temp[o] = t2;
      feels_like[o] = Number(h.apparent_temperature?.[s] ?? NaN);
      dewpoint[o] = td;
      humidity[o] = rh;
      pressure[o] = Number(h.pressure_msl?.[s] ?? NaN);
      surface_press[o] = Number(h.surface_pressure?.[s] ?? NaN);
      clouds[o] = cc;
      radar_sat[o] = cc;
      cape[o] = cp;
    }
  }

  Object.assign(grid.scalars, {
    wind, gust, wind_acc, rain, showers, precip_prob,
    rain_acc_12, rain_acc_24, rain_acc_72, rain_acc_120,
    thunder, snow, snow_acc, precip_type,
    temp, feels_like, dewpoint, humidity, pressure, surface_press,
    clouds, radar_sat, cloud_base, cape,
  });
  grid.uWind = uWind;
  grid.vWind = vWind;
  grid.altData.surface = { wind, temp, humidity, u: uWind, v: vWind };
}

async function populateAviation(grid: WeatherGrid, mesh: { latQ: string; lonQ: string }) {
  const vars = [
    'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high',
    'visibility', 'freezing_level_height', 'boundary_layer_height',
    'convective_inhibition', 'lifted_index', 'shortwave_radiation', 'uv_index',
    'wind_speed_100m',
    'wind_speed_500hPa', 'wind_direction_500hPa',
    'wind_speed_200hPa', 'wind_direction_200hPa',
    'temperature_850hPa', 'temperature_700hPa', 'temperature_500hPa',
    'relative_humidity_850hPa', 'relative_humidity_700hPa', 'relative_humidity_500hPa', 'relative_humidity_300hPa',
  ];
  // Honor the user's model; missing extended fields remain missing.
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${mesh.latQ}&longitude=${mesh.lonQ}&hourly=${vars.join(',')}&forecast_days=${FORECAST_DAYS}&temporal_resolution=hourly_3&timezone=UTC&models=${grid.model}`;
  const r = await fetch(url);
  if (!r.ok) return false;
  const raw = await r.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  const nSteps = grid.nSteps;
  const total = ROWS * COLS * nSteps;
  const mk = () => new Float32Array(total).fill(NaN);

  const low_clouds = mk(), mid_clouds = mk(), high_clouds = mk();
  const fog = mk(), cloud_top = mk(), visibility = mk(), freezing = mk();
  const cin = mk(), lifted_index = mk(), thermals = mk();
  const shear = mk(), turbulence = mk(), icing = mk();
  const shortwave = mk(), uv = mk(), wind_100m = mk(), jet_stream = mk(), lapse_rate = mk();
  const uJet = new Float32Array(total), vJet = new Float32Array(total);

  for (let idx = 0; idx < Math.min(arr.length, ROWS * COLS); idx++) {
    const h = arr[idx]?.hourly;
    if (!h) continue;
    const base = idx * nSteps;
    for (let s = 0; s < nSteps; s++) {
      const o = base + s;
      const vis = Number(h.visibility?.[s] ?? NaN);
      const lc = Number(h.cloud_cover_low?.[s] ?? NaN);
      const mc = Number(h.cloud_cover_mid?.[s] ?? NaN);
      const hc = Number(h.cloud_cover_high?.[s] ?? NaN);

      low_clouds[o] = lc;
      mid_clouds[o] = mc;
      high_clouds[o] = hc;
      visibility[o] = vis;
      freezing[o] = Number(h.freezing_level_height?.[s] ?? NaN);
      thermals[o] = Number(h.boundary_layer_height?.[s] ?? NaN);
      cin[o] = Number(h.convective_inhibition?.[s] ?? NaN);
      lifted_index[o] = Number(h.lifted_index?.[s] ?? NaN);
      shortwave[o] = Number(h.shortwave_radiation?.[s] ?? NaN);
      uv[o] = Number(h.uv_index?.[s] ?? NaN);
      wind_100m[o] = Number(h.wind_speed_100m?.[s] ?? NaN);

      // No synthetic ceiling, icing, fog, lapse rate or turbulence diagnoses.
      const w20 = Number(h.wind_speed_200hPa?.[s] ?? NaN);
      const d20 = Number(h.wind_direction_200hPa?.[s] ?? NaN);
      jet_stream[o] = w20;
      const [uj, vj] = dirSpeedToUV(d20, w20);
      uJet[o] = uj;
      vJet[o] = vj;
    }
  }

  Object.assign(grid.scalars, {
    low_clouds, mid_clouds, high_clouds, fog, cloud_top, visibility, freezing,
    cin, lifted_index, thermals, shear, turbulence, icing, shortwave, uv,
    wind_100m, jet_stream, lapse_rate,
  });
  grid.uJet = uJet;
  grid.vJet = vJet;
  return true;
}

async function populateHydro(grid: WeatherGrid, mesh: { latQ: string; lonQ: string }) {
  const vars = [
    'snow_depth', 'wet_bulb_temperature_2m', 'vapour_pressure_deficit',
    'et0_fao_evapotranspiration', 'soil_temperature_0cm',
    'soil_moisture_0_to_1cm', 'soil_moisture_27_to_81cm',
  ];
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${mesh.latQ}&longitude=${mesh.lonQ}&hourly=${vars.join(',')}&forecast_days=${FORECAST_DAYS}&temporal_resolution=hourly_3&timezone=UTC&models=${grid.model}`;
  const r = await fetch(url);
  if (!r.ok) return false;
  const raw = await r.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  const nSteps = grid.nSteps;
  const total = ROWS * COLS * nSteps;
  const mk = () => new Float32Array(total).fill(NaN);

  const snow_depth = mk(), wetbulb = mk(), vpd = mk(), et0 = mk();
  const soil_temp = mk(), soil_moisture = mk(), soil_moisture_deep = mk();
  const drought = mk(), fire = mk();

  for (let idx = 0; idx < Math.min(arr.length, ROWS * COLS); idx++) {
    const h = arr[idx]?.hourly;
    if (!h) continue;
    const base = idx * nSteps;
    for (let s = 0; s < nSteps; s++) {
      const o = base + s;
      const sm0 = Number(h.soil_moisture_0_to_1cm?.[s] ?? NaN);
      const smD = Number(h.soil_moisture_27_to_81cm?.[s] ?? NaN);
      const vp = Number(h.vapour_pressure_deficit?.[s] ?? NaN);
      const et = Number(h.et0_fao_evapotranspiration?.[s] ?? NaN);

      snow_depth[o] = Number(h.snow_depth?.[s] ?? NaN);
      wetbulb[o] = Number(h.wet_bulb_temperature_2m?.[s] ?? NaN);
      vpd[o] = vp;
      et0[o] = et;
      soil_temp[o] = Number(h.soil_temperature_0cm?.[s] ?? NaN);
      soil_moisture[o] = sm0;
      soil_moisture_deep[o] = smD;

    }
  }

  Object.assign(grid.scalars, {
    snow_depth, wetbulb, vpd, et0, soil_temp, soil_moisture, soil_moisture_deep, drought, fire,
  });
  return true;
}

async function populateMarine(grid: WeatherGrid, mesh: { latQ: string; lonQ: string }) {
  const vars = [
    'wave_height', 'wave_direction', 'wave_period',
    'wind_wave_height', 'swell_wave_height', 'swell_wave_direction',
    'secondary_swell_wave_height', 'sea_surface_temperature',
    'ocean_current_velocity', 'ocean_current_direction', 'sea_level_height_msl',
  ];
  const url = `https://marine-api.open-meteo.com/v1/marine?latitude=${mesh.latQ}&longitude=${mesh.lonQ}&hourly=${vars.join(',')}&forecast_days=${FORECAST_DAYS}&timezone=UTC`;
  const r = await fetch(url);
  if (!r.ok) return false;
  const raw = await r.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  const nSteps = grid.nSteps || 40;
  const total = ROWS * COLS * nSteps;
  const mk = () => new Float32Array(total).fill(NaN);

  const waves = mk(), swell1 = mk(), swell2 = mk(), wind_waves = mk();
  const wave_period = mk(), sst = mk(), currents = mk(), sea_level = mk();
  const uWave = new Float32Array(total), vWave = new Float32Array(total);
  const uCurrent = new Float32Array(total), vCurrent = new Float32Array(total);

  for (let idx = 0; idx < Math.min(arr.length, ROWS * COLS); idx++) {
    const h = arr[idx]?.hourly;
    if (!h) continue;
    const base = idx * nSteps;
    for (let s = 0; s < nSteps; s++) {
      const i = s * 3; // marine is hourly -> align to 3h core
      const o = base + s;
      const wh = h.wave_height?.[i] != null ? Number(h.wave_height[i]) : NaN;
      const wd = h.wave_direction?.[i] != null ? Number(h.wave_direction[i]) : NaN;
      waves[o] = wh;
      swell1[o] = h.swell_wave_height?.[i] != null ? Number(h.swell_wave_height[i]) : NaN;
      swell2[o] = h.secondary_swell_wave_height?.[i] != null ? Number(h.secondary_swell_wave_height[i]) : NaN;
      wind_waves[o] = h.wind_wave_height?.[i] != null ? Number(h.wind_wave_height[i]) : NaN;
      wave_period[o] = h.wave_period?.[i] != null ? Number(h.wave_period[i]) : NaN;
      sst[o] = h.sea_surface_temperature?.[i] != null ? Number(h.sea_surface_temperature[i]) : NaN;
      sea_level[o] = h.sea_level_height_msl?.[i] != null ? Number(h.sea_level_height_msl[i]) : NaN;

      if (Number.isFinite(wh) && Number.isFinite(wd)) {
        const [uw, vw] = dirSpeedToUV(wd, Math.max(8, wh * 12));
        uWave[o] = uw;
        vWave[o] = vw;
      }

      const cv = h.ocean_current_velocity?.[i] != null ? Number(h.ocean_current_velocity[i]) : NaN; // km/h
      const cd = h.ocean_current_direction?.[i] != null ? Number(h.ocean_current_direction[i]) : NaN;
      currents[o] = cv;
      if (Number.isFinite(cv) && Number.isFinite(cd)) {
        // ocean current direction is going TOWARD
        const rad = (cd * Math.PI) / 180;
        uCurrent[o] = Math.sin(rad) * Math.max(6, cv * 18);
        vCurrent[o] = Math.cos(rad) * Math.max(6, cv * 18);
      }
    }
  }

  Object.assign(grid.scalars, { waves, swell1, swell2, wind_waves, wave_period, sst, currents, sea_level });
  grid.uWave = uWave;
  grid.vWave = vWave;
  grid.uCurrent = uCurrent;
  grid.vCurrent = vCurrent;
  return true;
}

async function populateAq(grid: WeatherGrid, mesh: { latQ: string; lonQ: string }) {
  const vars = [
    'us_aqi', 'pm2_5', 'pm10', 'nitrogen_dioxide', 'sulphur_dioxide', 'ozone',
    'carbon_monoxide', 'dust', 'aerosol_optical_depth',
    'alder_pollen', 'birch_pollen', 'grass_pollen', 'mugwort_pollen', 'olive_pollen', 'ragweed_pollen',
  ];
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${mesh.latQ}&longitude=${mesh.lonQ}&hourly=${vars.join(',')}&forecast_days=${FORECAST_DAYS}&timezone=UTC`;
  const r = await fetch(url);
  if (!r.ok) return false;
  const raw = await r.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  const nSteps = grid.nSteps || 40;
  const total = ROWS * COLS * nSteps;
  const mk = () => new Float32Array(total).fill(NaN);

  const aqi = mk(), pm25 = mk(), pm10 = mk(), no2 = mk(), so2 = mk();
  const ozone = mk(), co = mk(), dust = mk(), aod = mk(), pollen = mk();

  for (let idx = 0; idx < Math.min(arr.length, ROWS * COLS); idx++) {
    const h = arr[idx]?.hourly;
    if (!h) continue;
    const base = idx * nSteps;
    for (let s = 0; s < nSteps; s++) {
      const i = s * 3;
      const o = base + s;
      aqi[o] = h.us_aqi?.[i] != null ? Number(h.us_aqi[i]) : NaN;
      pm25[o] = h.pm2_5?.[i] != null ? Number(h.pm2_5[i]) : NaN;
      pm10[o] = h.pm10?.[i] != null ? Number(h.pm10[i]) : NaN;
      no2[o] = h.nitrogen_dioxide?.[i] != null ? Number(h.nitrogen_dioxide[i]) : NaN;
      so2[o] = h.sulphur_dioxide?.[i] != null ? Number(h.sulphur_dioxide[i]) : NaN;
      ozone[o] = h.ozone?.[i] != null ? Number(h.ozone[i]) : NaN;
      co[o] = h.carbon_monoxide?.[i] != null ? Number(h.carbon_monoxide[i]) : NaN;
      dust[o] = h.dust?.[i] != null ? Number(h.dust[i]) : NaN;
      aod[o] = h.aerosol_optical_depth?.[i] != null ? Number(h.aerosol_optical_depth[i]) : NaN;

      const pVals = ['alder_pollen', 'birch_pollen', 'grass_pollen', 'mugwort_pollen', 'olive_pollen', 'ragweed_pollen']
        .map((k) => h[k]?.[i])
        .filter((v) => v != null)
        .map(Number);
      pollen[o] = pVals.length ? pVals.reduce((a, b) => a + b, 0) : NaN;
    }
  }

  Object.assign(grid.scalars, { aqi, pm25, pm10, no2, so2, ozone, co, dust, aod, pollen });
  return true;
}

async function populateAltitude(grid: WeatherGrid, mesh: { latQ: string; lonQ: string }, altitude: WindyAltitudeId) {
  if (altitude === 'surface') return;
  const vars = altitude === '100m'
    ? ['wind_speed_100m', 'wind_direction_100m', 'temperature_2m', 'relative_humidity_2m']
    : [`wind_speed_${altitude}`, `wind_direction_${altitude}`, `temperature_${altitude}`, `relative_humidity_${altitude}`];
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${mesh.latQ}&longitude=${mesh.lonQ}&hourly=${vars.join(',')}&forecast_days=${FORECAST_DAYS}&temporal_resolution=hourly_3&timezone=UTC&models=${grid.model}`;
  const r = await fetch(url);
  if (!r.ok) return;
  const raw = await r.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  const nSteps = grid.nSteps;
  const total = ROWS * COLS * nSteps;
  const wind = new Float32Array(total).fill(NaN);
  const temp = new Float32Array(total).fill(NaN);
  const humidity = new Float32Array(total).fill(NaN);
  const u = new Float32Array(total);
  const v = new Float32Array(total);

  for (let idx = 0; idx < Math.min(arr.length, ROWS * COLS); idx++) {
    const h = arr[idx]?.hourly;
    if (!h) continue;
    const base = idx * nSteps;
    for (let s = 0; s < nSteps; s++) {
      const o = base + s;
      const sp = Number(h[vars[0]]?.[s] ?? NaN);
      const dr = Number(h[vars[1]]?.[s] ?? NaN);
      wind[o] = sp;
      temp[o] = Number(h[vars[2]]?.[s] ?? NaN);
      humidity[o] = Number(h[vars[3]]?.[s] ?? NaN);
      const [uu, vv] = dirSpeedToUV(dr, sp);
      u[o] = uu;
      v[o] = vv;
    }
  }
  grid.altData[altitude] = { wind, temp, humidity, u, v };
}

function getScalarArray(grid: WeatherGrid, layer: WindyLayerId, altitude: WindyAltitudeId): Float32Array | undefined {
  if (altitude !== 'surface' && ['wind','temp','humidity'].includes(layer)) {
    if (!grid.altData[altitude]) return undefined;
    if (layer === 'wind') return grid.altData[altitude]!.wind;
    if (layer === 'temp') return grid.altData[altitude]!.temp;
    if (layer === 'humidity') return grid.altData[altitude]!.humidity;
  }
  return grid.scalars[layer];
}

function getVectorPair(grid: WeatherGrid, layer: WindyLayerId, altitude: WindyAltitudeId): [Float32Array | undefined, Float32Array | undefined] {
  if (layer === 'currents' && grid.uCurrent && grid.vCurrent) return [grid.uCurrent, grid.vCurrent];
  if ((layer === 'waves' || layer === 'swell1' || layer === 'wind_waves') && grid.uWave && grid.vWave) return [grid.uWave, grid.vWave];
  if (layer === 'jet_stream' && grid.uJet && grid.vJet) return [grid.uJet, grid.vJet];
  if (altitude !== 'surface' && grid.altData[altitude]) return [grid.altData[altitude]!.u, grid.altData[altitude]!.v];
  return [grid.uWind, grid.vWind];
}

/** Bilinear sample ignoring NaNs */
export function sampleScalar(
  grid: WeatherGrid,
  layer: WindyLayerId,
  lat: number,
  lon: number,
  step: number,
  altitude: WindyAltitudeId = 'surface'
): number {
  const arr = getScalarArray(grid, layer, altitude);
  if (!arr || !grid.nSteps) return NaN;
  const s = Math.max(0, Math.min(grid.nSteps - 1, step));
  const { lats, lons, rows, cols } = grid;
  const la = Math.max(lats[0], Math.min(lats[rows - 1], lat));
  const midLon = (lons[0] + lons[cols - 1]) / 2;
  let lo = lon + 360 * Math.round((midLon - lon) / 360);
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
  let sum = 0, wSum = 0;
  for (const [v, w] of vals) {
    if (w <= 1e-8) continue;
    if (!Number.isFinite(v)) return NaN;
    sum += v * w; wSum += w;
  }
  return wSum > 0.15 ? sum / wSum : NaN;
}

export function sampleVector(
  grid: WeatherGrid,
  layer: WindyLayerId,
  lat: number,
  lon: number,
  step: number,
  altitude: WindyAltitudeId = 'surface'
): [number, number] {
  const [uArr, vArr] = getVectorPair(grid, layer, altitude);
  if (!uArr || !vArr || !grid.nSteps) return [0, 0];
  const s = Math.max(0, Math.min(grid.nSteps - 1, step));
  const { lats, lons, rows, cols } = grid;
  if (lat < lats[0] || lat > lats[rows - 1]) return [0, 0];
  const midLon = (lons[0] + lons[cols - 1]) / 2;
  const lo = lon + 360 * Math.round((midLon - lon) / 360);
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

  const u = (uArr[i00] * (1 - fx) + uArr[i01] * fx) * (1 - fy) + (uArr[i10] * (1 - fx) + uArr[i11] * fx) * fy;
  const v = (vArr[i00] * (1 - fx) + vArr[i01] * fx) * (1 - fy) + (vArr[i10] * (1 - fx) + vArr[i11] * fx) * fy;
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
  cloudLow: number[];
  cloudMid: number[];
  cloudHigh: number[];
  pressure: number[];
  wind: number[];
  gust: number[];
  windDir: number[];
  cape: number[];
  visibility: number[];
  freezing: number[];
  weatherCode: number[];
  daily?: {
    time: string[];
    sunrise: string[];
    sunset: string[];
    daylight: number[];
    uvMax: number[];
    tMax: number[];
    tMin: number[];
    rainSum: number[];
  };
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
    swell2Height: number[];
    windWaveHeight: number[];
    wavePeriod: number[];
    waveDir: number[];
    sst: number[];
    currentSpeed: number[];
  };
  aqi?: {
    usAqi: number[];
    pm25: number[];
    pm10: number[];
    ozone: number[];
    no2: number[];
    so2: number[];
    co: number[];
    dust: number[];
    pollen: number[];
  };
}

const SOUNDING_HPA = [1000, 950, 925, 850, 800, 700, 600, 500, 400, 300, 250, 200, 150];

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
    'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high',
    'pressure_msl', 'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m',
    'cape', 'visibility', 'freezing_level_height', 'weather_code',
  ];
  const dailyVars = ['sunrise', 'sunset', 'daylight_duration', 'uv_index_max', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum'];
  const mp = model === 'best_match' ? '' : `&models=${model}`;

  const [atRes, upperRes, marRes, aqRes] = await Promise.allSettled([
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=${sfcVars.join(',')}&daily=${dailyVars.join(',')}&forecast_days=10&timezone=UTC${mp}`).then((r) => r.json()),
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=${upperVars.join(',')}&forecast_days=5&timezone=UTC`).then((r) => r.json()),
    fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=wave_height,swell_wave_height,secondary_swell_wave_height,wind_wave_height,wave_period,wave_direction,sea_surface_temperature,ocean_current_velocity&forecast_days=10&timezone=UTC`).then((r) => r.json()),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,dust,birch_pollen,grass_pollen,alder_pollen&forecast_days=5&timezone=UTC`).then((r) => r.json()),
  ]);

  if (atRes.status !== 'fulfilled' || !atRes.value?.hourly) {
    throw new Error('Forecast unavailable for selected model/point');
  }
  const h = atRes.value.hourly;
  const uh = upperRes.status === 'fulfilled' && upperRes.value?.hourly ? upperRes.value.hourly : {};
  const levels = SOUNDING_HPA.map((hPa) => ({
    hPa,
    label: `${hPa} hPa`,
    temp: uh[`temperature_${hPa}hPa`] || [],
    dewpoint: uh[`dew_point_${hPa}hPa`] || [],
    rh: uh[`relative_humidity_${hPa}hPa`] || [],
    wind: uh[`wind_speed_${hPa}hPa`] || [],
    windDir: uh[`wind_direction_${hPa}hPa`] || [],
    height: uh[`geopotential_height_${hPa}hPa`] || [],
  }));

  let marine: PointForecast['marine'];
  if (marRes.status === 'fulfilled' && marRes.value?.hourly?.wave_height?.some((x: any) => x != null)) {
    const mh = marRes.value.hourly;
    marine = {
      waveHeight: mh.wave_height || [],
      swellHeight: mh.swell_wave_height || [],
      swell2Height: mh.secondary_swell_wave_height || [],
      windWaveHeight: mh.wind_wave_height || [],
      wavePeriod: mh.wave_period || [],
      waveDir: mh.wave_direction || [],
      sst: mh.sea_surface_temperature || [],
      currentSpeed: mh.ocean_current_velocity || [],
    };
  }

  let aqi: PointForecast['aqi'];
  if (aqRes.status === 'fulfilled' && aqRes.value?.hourly?.us_aqi) {
    const ah = aqRes.value.hourly;
    const len = ah.us_aqi.length;
    const pollen = Array.from({ length: len }, (_, i) =>
      Number(ah.birch_pollen?.[i] || 0) + Number(ah.grass_pollen?.[i] || 0) + Number(ah.alder_pollen?.[i] || 0)
    );
    aqi = {
      usAqi: ah.us_aqi || [],
      pm25: ah.pm2_5 || [],
      pm10: ah.pm10 || [],
      ozone: ah.ozone || [],
      no2: ah.nitrogen_dioxide || [],
      so2: ah.sulphur_dioxide || [],
      co: ah.carbon_monoxide || [],
      dust: ah.dust || [],
      pollen,
    };
  }

  const d = atRes.value.daily;
  return {
    times: h.time || [],
    temp: h.temperature_2m || [],
    dewpoint: h.dew_point_2m || [],
    rh: h.relative_humidity_2m || [],
    rain: h.precipitation || [],
    snow: h.snowfall || [],
    cloud: h.cloud_cover || [],
    cloudLow: h.cloud_cover_low || [],
    cloudMid: h.cloud_cover_mid || [],
    cloudHigh: h.cloud_cover_high || [],
    pressure: h.pressure_msl || [],
    wind: h.wind_speed_10m || [],
    gust: h.wind_gusts_10m || [],
    windDir: h.wind_direction_10m || [],
    cape: h.cape || [],
    visibility: h.visibility || [],
    freezing: h.freezing_level_height || [],
    weatherCode: h.weather_code || [],
    daily: d ? {
      time: d.time || [],
      sunrise: d.sunrise || [],
      sunset: d.sunset || [],
      daylight: d.daylight_duration || [],
      uvMax: d.uv_index_max || [],
      tMax: d.temperature_2m_max || [],
      tMin: d.temperature_2m_min || [],
      rainSum: d.precipitation_sum || [],
    } : undefined,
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
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=temperature_2m,wind_speed_10m,wind_gusts_10m,precipitation&models=${mList.join(',')}&forecast_days=7&temporal_resolution=hourly_3&timezone=UTC`;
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

export type FlightCat = 'VFR' | 'MVFR' | 'IFR' | 'LIFR';
export interface AirportCond {
  icao: string;
  name: string;
  lat: number;
  lon: number;
  cat: FlightCat;
  color: string;
  temp: number;
  dewpoint: number;
  wind: number;
  windDir: number;
  visKm: number;
  ceilingFt: number;
  qnh: number;
}

export async function fetchAirportConditions(): Promise<AirportCond[]> {
  const lats = MAJOR_AIRPORTS.map((a) => a.lat).join(',');
  const lons = MAJOR_AIRPORTS.map((a) => a.lon).join(',');
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,visibility,pressure_msl&timezone=UTC`);
  if (!r.ok) return [];
  const raw = await r.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  return MAJOR_AIRPORTS.map((a, i) => {
    const c = arr[i]?.current || {};
    const temp = Number(c.temperature_2m ?? NaN);
    const td = Number(c.dew_point_2m ?? NaN);
    const visM = Number(c.visibility ?? NaN);
    const visSm = visM / 1609.34;
    // Model point values are not METAR ceiling observations or flight rules.
    const ceilingFt = NaN;
    let cat: FlightCat = 'VFR';
    let color = '#22c55e';
    if (ceilingFt < 500 || visSm < 1) { cat = 'LIFR'; color = '#d946ef'; }
    else if (ceilingFt < 1000 || visSm < 3) { cat = 'IFR'; color = '#ef4444'; }
    else if (ceilingFt <= 3000 || visSm <= 5) { cat = 'MVFR'; color = '#3b82f6'; }
    return {
      ...a, cat, color, temp, dewpoint: td,
      wind: Number(c.wind_speed_10m ?? NaN),
      windDir: Number(c.wind_direction_10m ?? NaN),
      visKm: +(visM / 1000).toFixed(1),
      ceilingFt,
      qnh: Math.round(Number(c.pressure_msl ?? NaN)),
    };
  });
}

export interface RouteWxPoint {
  idx: number;
  etaIso: string;
  temp: number;
  wind: number;
  gust: number;
  rain: number;
  visKm: number;
  cloudBaseM: number;
  pressure: number;
}

export async function fetchRouteWeather(waypoints: Array<{ lat: number; lon: number; etaHours: number }>): Promise<RouteWxPoint[]> {
  if (!waypoints.length) return [];
  const lats = waypoints.map((w) => w.lat.toFixed(3)).join(',');
  const lons = waypoints.map((w) => w.lon.toFixed(3)).join(',');
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&hourly=temperature_2m,dew_point_2m,wind_speed_10m,wind_gusts_10m,precipitation,visibility,pressure_msl&forecast_days=5&timezone=UTC`);
  if (!r.ok) return [];
  const raw = await r.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  return waypoints.map((w, i) => {
    const h = arr[i]?.hourly || {};
    const hi = Math.max(0, Math.min((h.time?.length || 1) - 1, Math.round(w.etaHours)));
    const t = Number(h.temperature_2m?.[hi] ?? NaN);
        return {
      idx: i + 1,
      etaIso: h.time?.[hi] || '',
      temp: t,
      wind: Number(h.wind_speed_10m?.[hi] ?? NaN),
      gust: Number(h.wind_gusts_10m?.[hi] ?? NaN),
      rain: Number(h.precipitation?.[hi] ?? NaN),
      visKm: +((Number(h.visibility?.[hi] ?? NaN)) / 1000).toFixed(1),
      cloudBaseM: NaN,
      pressure: Math.round(Number(h.pressure_msl?.[hi] ?? NaN)),
    };
  });
}

export function exportRouteGpx(waypoints: Array<{ lat: number; lon: number }>): string {
  const pts = waypoints.map((w, i) => `    <rtept lat="${w.lat.toFixed(5)}" lon="${w.lon.toFixed(5)}"><name>WP${i + 1}</name></rtept>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="StormGrid Windy">\n  <rte>\n    <name>Planned Route</name>\n${pts}\n  </rte>\n</gpx>`;
}

export function exportRouteKml(waypoints: Array<{ lat: number; lon: number }>): string {
  const coords = waypoints.map((w) => `${w.lon.toFixed(5)},${w.lat.toFixed(5)},0`).join(' ');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document><name>Planned Route</name><Placemark><name>Route</name><LineString><coordinates>${coords}</coordinates></LineString></Placemark></Document>\n</kml>`;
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

export function detectPressureExtrema(grid: WeatherGrid, step: number): Array<{ type: 'H' | 'L'; lat: number; lon: number; hpa: number }> {
  const arr = grid.scalars.pressure;
  if (!arr || !grid.nSteps) return [];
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
