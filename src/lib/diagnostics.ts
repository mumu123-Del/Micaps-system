import type {
  CustomScalarGrid,
  EditableGridField,
  GridBrushOp,
  GridEditOverride,
  LiveGridPayload,
  LiveStationsPayload,
  NwpModel,
  PressureLevel,
  ShadedField,
  StationRecord,
} from './types';
import {
  computeGeopotentialHeight,
  computeMslp,
  computeRadarDbz,
  computeRelativeHumidity,
  computeTemperature,
  computeWindUV,
  dbzToPrecip3h,
  getTyphoonCenter,
  haversineKm,
  levelToHpa,
  sampleLiveGridAt,
} from './weatherData';

const DEG_TO_RAD = Math.PI / 180;
const EARTH_R = 6371008.8;
const GRAVITY = 9.80665;

// Specific humidity q (g/kg) via Tetens saturation vapor pressure
export function specificHumidityGkg(tempC: number, rhPct: number, pressureHpa: number): number {
  const es = 6.112 * Math.exp((17.67 * tempC) / (tempC + 243.5)); // hPa
  const e = es * Math.max(0.02, Math.min(1, rhPct / 100));
  const p = Math.max(100, pressureHpa);
  const q = (0.622 * e) / Math.max(1, p - 0.378 * e);
  return q * 1000;
}

// Bolton (1980) approximate equivalent potential temperature θse (K)
export function thetaSeK(tempC: number, rhPct: number, pressureHpa: number): number {
  const tk = tempC + 273.15;
  const qKg = specificHumidityGkg(tempC, rhPct, pressureHpa) / 1000;
  const p = Math.max(100, pressureHpa);
  const theta = tk * Math.pow(1000 / p, 0.2854 * (1 - 0.28 * qKg));
  const rh = Math.max(5, Math.min(100, rhPct));
  const tl = 1 / (1 / (tk - 55) - Math.log(rh / 100) / 2840) + 55;
  return theta * Math.exp((3.376 / Math.max(150, tl) - 0.00254) * (qKg * 1000) * (1 + 0.81 * qKg));
}

export function isDiagnosticField(field: ShadedField): boolean {
  return (
    field === 'vorticity' ||
    field === 'divergence' ||
    field === 'temp_adv' ||
    field === 'theta_se' ||
    field === 'specific_humidity' ||
    field === 'moisture_flux' ||
    field === 'moisture_div'
  );
}

export function isEnsembleField(field: ShadedField): boolean {
  return (
    field === 'ens_mean' ||
    field === 'ens_spread' ||
    field === 'ens_prob_cold' ||
    field === 'ens_prob_rain' ||
    field === 'ens_prob_gale'
  );
}

export interface DiagnosticReadout {
  vorticity: number; // 1e-5 s^-1
  divergence: number; // 1e-5 s^-1
  tempAdv: number; // 1e-5 K/s
  thetaSe: number; // K
  specificHumidity: number; // g/kg
  moistureFlux: number; // g / (cm * hPa * s)
  moistureDiv: number; // 1e-7 g / (cm^2 * hPa * s)
}

interface RawPointState {
  u: number;
  v: number;
  speed: number;
  temp: number;
  rh: number;
}

export function computeDerivedAt(
  lat: number,
  lon: number,
  level: PressureLevel,
  readPoint: (la: number, lo: number) => RawPointState,
  deltaDeg = 1.2
): DiagnosticReadout {
  const hpa = levelToHpa(level);
  const clampedLat = Math.max(-70, Math.min(70, lat));
  const cosLat = Math.max(0.25, Math.cos(clampedLat * DEG_TO_RAD));
  const dy = 2 * deltaDeg * DEG_TO_RAD * EARTH_R;
  const dx = dy * cosLat;

  const c = readPoint(lat, lon);
  const n = readPoint(lat + deltaDeg, lon);
  const s = readPoint(lat - deltaDeg, lon);
  const e = readPoint(lat, lon + deltaDeg);
  const w = readPoint(lat, lon - deltaDeg);

  // Relative vorticity ζ = ∂v/∂x - ∂u/∂y + (u/R)*tan(φ)
  const dvdx = (e.v - w.v) / dx;
  const dudy = (n.u - s.u) / dy;
  const metric = (c.u / EARTH_R) * Math.tan(clampedLat * DEG_TO_RAD);
  const vorticity = (dvdx - dudy + metric) * 1e5;

  // Horizontal divergence D = ∂u/∂x + ∂v/∂y - (v/R)*tan(φ)
  const dudx = (e.u - w.u) / dx;
  const dvdy = (n.v - s.v) / dy;
  const divergence = (dudx + dvdy - (c.v / EARTH_R) * Math.tan(clampedLat * DEG_TO_RAD)) * 1e5;

  // Temperature advection -V · ∇T (10^-5 K/s; positive = warm advection)
  const dtdx = (e.temp - w.temp) / dx;
  const dtdy = (n.temp - s.temp) / dy;
  const tempAdv = -(c.u * dtdx + c.v * dtdy) * 1e5;

  // Moisture variables
  const qC = specificHumidityGkg(c.temp, c.rh, hpa);
  const qN = specificHumidityGkg(n.temp, n.rh, hpa);
  const qS = specificHumidityGkg(s.temp, s.rh, hpa);
  const qE = specificHumidityGkg(e.temp, e.rh, hpa);
  const qW = specificHumidityGkg(w.temp, w.rh, hpa);

  const theta = thetaSeK(c.temp, c.rh, hpa);
  // |Vq/g| in g/(cm·hPa·s): q[g/kg] * V[m/s] / g[m/s^2] = 0.01 * g/(cm·hPa·s) -> Wait:
  // 1 kg = 1000 g; 1 m/s * (1 g / (10^3 g)) / (9.8 m/s^2) in kg/(m·s·Pa) = q*V/g * 10^-3 -> *10^3 -> g/(cm·hPa·s) is V[m/s]*q[g/kg]/(g*10)
  const moistureFlux = (c.speed * qC) / (GRAVITY * 10);

  // Moisture flux divergence ∇·(Vq/g) in 10^-7 g/(cm^2·hPa·s)
  const dqudx = (e.u * qE - w.u * qW) / dx;
  const dqvdy = (n.v * qN - s.v * qS) / dy;
  const moistureDiv = ((dqudx + dqvdy) / GRAVITY) * 1e4;

  return {
    vorticity: Math.round(vorticity * 10) / 10,
    divergence: Math.round(divergence * 10) / 10,
    tempAdv: Math.round(tempAdv * 10) / 10,
    thetaSe: Math.round(theta * 10) / 10,
    specificHumidity: Math.round(qC * 100) / 100,
    moistureFlux: Math.round(moistureFlux * 10) / 10,
    moistureDiv: Math.round(moistureDiv * 10) / 10,
  };
}

export function makeRawPointReader(opts: {
  useLive: boolean;
  liveGrid: LiveGridPayload | null;
  liveTi: number;
  hour: number;
  level: PressureLevel;
  model: NwpModel;
}): (lat: number, lon: number) => RawPointState {
  const { useLive, liveGrid, liveTi, hour, level, model } = opts;
  if (useLive && liveGrid) {
    return (lat, lon) => {
      const s = sampleLiveGridAt(liveGrid, liveTi, lat, lon);
      return { u: s.u, v: s.v, speed: s.windSpeed, temp: s.temp, rh: s.rh };
    };
  }
  const hpa = levelToHpa(level);
  return (lat, lon) => {
    const w = computeWindUV(lat, lon, hour, level, model);
    return {
      u: w.u,
      v: w.v,
      speed: w.speed,
      temp: computeTemperature(lat, lon, hour, hpa, model),
      rh: computeRelativeHumidity(lat, lon, hour, hpa, model),
    };
  };
}

export function sampleEnsembleFieldAt(
  field: ShadedField,
  lat: number,
  lon: number,
  level: PressureLevel,
  timeIdx: number,
  hour: number,
  useLive: boolean,
  members: { gfs?: LiveGridPayload | null; ec?: LiveGridPayload | null; grapes?: LiveGridPayload | null },
  sfcMembers: { gfs?: LiveGridPayload | null; ec?: LiveGridPayload | null; grapes?: LiveGridPayload | null }
): number {
  const models: NwpModel[] = ['OBS', 'ECMWF', 'GRAPES'];
  const list = [members.gfs, members.ec, members.grapes].filter(Boolean) as LiveGridPayload[];
  const sfcList = [sfcMembers.gfs, sfcMembers.ec, sfcMembers.grapes].filter(Boolean) as LiveGridPayload[];
  const hpa = levelToHpa(level);

  const primaryVals =
    useLive && list.length > 0
      ? list.map((g) => sampleLiveGridAt(g, timeIdx, lat, lon).primary)
      : models.map((m) =>
          level === 'surface'
            ? computeMslp(lat, lon, hour, m)
            : computeGeopotentialHeight(lat, lon, hour, hpa, m) / 10
        );

  if (field === 'ens_mean') {
    return primaryVals.reduce((a, b) => a + b, 0) / primaryVals.length;
  }
  if (field === 'ens_spread') {
    const mean = primaryVals.reduce((a, b) => a + b, 0) / primaryVals.length;
    const variance = primaryVals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / primaryVals.length;
    return Math.sqrt(variance);
  }
  if (field === 'ens_prob_cold') {
    const thresh = level === 'surface' ? 0 : level === '850' ? -4 : level === '500' ? -24 : -10;
    const vals =
      useLive && list.length > 0
        ? list.map((g) => sampleLiveGridAt(g, timeIdx, lat, lon).temp)
        : models.map((m) => computeTemperature(lat, lon, hour, hpa, m));
    // Smooth logistic transition per member so 3-member probability field has smooth contours
    const p = vals.reduce((acc, v) => acc + 1 / (1 + Math.exp((v - thresh) / 1.4)), 0) / vals.length;
    return p * 100;
  }
  if (field === 'ens_prob_rain') {
    const vals =
      useLive && sfcList.length > 0
        ? sfcList.map((g) => sampleLiveGridAt(g, timeIdx, lat, lon).precip)
        : models.map((m) => dbzToPrecip3h(computeRadarDbz(lat, lon, hour, m)));
    const p = vals.reduce((acc, v) => acc + (v >= 0.1 ? 1 / (1 + Math.exp((1.5 - v) / 1.1)) : 0), 0) / vals.length;
    return p * 100;
  }
  // ens_prob_gale (>= 10.8 m/s Beaufort 6 surface, or >= 20 m/s upper air)
  const wThresh = level === 'surface' ? 10.8 : level === '200' ? 40 : 20;
  const wVals =
    useLive && list.length > 0
      ? list.map((g) => sampleLiveGridAt(g, timeIdx, lat, lon).windSpeed)
      : models.map((m) => computeWindUV(lat, lon, hour, level, m).speed);
  const p = wVals.reduce((acc, v) => acc + 1 / (1 + Math.exp((wThresh - v) / 1.8)), 0) / wVals.length;
  return p * 100;
}

// Compute cumulative precipitation over 3 / 6 / 12 / 24 / 48 hours ending at (or starting from) current index
export function sampleAccumPrecipAt(
  lat: number,
  lon: number,
  accumHours: number,
  timeIdx: number,
  hour: number,
  model: NwpModel,
  liveSfc: LiveGridPayload | null,
  useLive: boolean
): number {
  const steps = Math.max(1, Math.round(accumHours / 3));
  let sum = 0;
  if (useLive && liveSfc?.precip) {
    const maxIdx = liveSfc.times.length - 1;
    const endIdx = Math.min(maxIdx, timeIdx === 0 ? Math.min(maxIdx, steps - 1) : timeIdx);
    const startIdx = Math.max(0, endIdx - steps + 1);
    for (let ti = startIdx; ti <= endIdx; ti++) {
      sum += sampleLiveGridAt(liveSfc, ti, lat, lon).precip;
    }
    return sum;
  }
  const endH = hour === 0 ? (steps - 1) * 3 : hour;
  const startH = Math.max(0, endH - (steps - 1) * 3);
  for (let h = startH; h <= endH; h += 3) {
    sum += dbzToPrecip3h(computeRadarDbz(lat, lon, h, model));
  }
  return sum;
}

export function sampleCustomScalarGridAt(grid: CustomScalarGrid, lat: number, lon: number): number | null {
  const { lats, lons, values } = grid;
  const rows = lats.length;
  const cols = lons.length;
  if (rows < 2 || cols < 2) return null;
  const latMin = Math.min(lats[0], lats[rows - 1]);
  const latMax = Math.max(lats[0], lats[rows - 1]);
  const lonMin = Math.min(lons[0], lons[cols - 1]);
  const lonMax = Math.max(lons[0], lons[cols - 1]);
  if (lat < latMin || lat > latMax || lon < lonMin || lon > lonMax) return null;

  const latAsc = lats[rows - 1] > lats[0];
  const lonAsc = lons[cols - 1] > lons[0];
  const fr = ((latAsc ? lat - latMin : latMax - lat) / (latMax - latMin)) * (rows - 1);
  const fc = ((lonAsc ? lon - lonMin : lonMax - lon) / (lonMax - lonMin)) * (cols - 1);
  const r0 = Math.floor(Math.min(rows - 2, Math.max(0, fr)));
  const c0 = Math.floor(Math.min(cols - 2, Math.max(0, fc)));
  const dr = fr - r0;
  const dc = fc - c0;
  const v00 = values[r0 * cols + c0];
  const v10 = values[r0 * cols + c0 + 1];
  const v01 = values[(r0 + 1) * cols + c0];
  const v11 = values[(r0 + 1) * cols + c0 + 1];
  return (v00 * (1 - dc) + v10 * dc) * (1 - dr) + (v01 * (1 - dc) + v11 * dc) * dr;
}

// Multi-agency Typhoon Track Comparison (for demo scenario)
export interface AgencyTrack {
  agency: 'CMA' | 'JMA' | 'JTWC' | 'ECMWF';
  label: string;
  color: string;
  dash: number[];
  points: { lead: number; lat: number; lon: number; pressure: number }[];
}

export function getMultiAgencyTyphoonTracks(currentHour: number): AgencyTrack[] {
  const base = getTyphoonCenter(currentHour, 'OBS');
  const leads = [0, 12, 24, 36, 48, 72];
  const specs: { agency: AgencyTrack['agency']; label: string; color: string; dash: number[]; dLat: number; dLon: number; dP: number }[] = [
    { agency: 'CMA', label: 'CMA 中央气象台', color: '#fb923c', dash: [6, 3], dLat: 0, dLon: 0, dP: 0 },
    { agency: 'JMA', label: 'JMA 日本气象厅', color: '#38bdf8', dash: [4, 3], dLat: 0.55, dLon: 1.05, dP: 4 },
    { agency: 'JTWC', label: 'JTWC 美军联合', color: '#facc15', dash: [8, 3, 2, 3], dLat: -0.35, dLon: -1.15, dP: -6 },
    { agency: 'ECMWF', label: 'ECMWF 数值', color: '#34d399', dash: [2, 3], dLat: 0.9, dLon: 0.45, dP: 7 },
  ];
  return specs.map((sp) => ({
    agency: sp.agency,
    label: sp.label,
    color: sp.color,
    dash: sp.dash,
    points: leads.map((lead) => {
      if (lead === 0) return { lead: 0, lat: base.lat, lon: base.lon, pressure: base.pressure };
      const c = getTyphoonCenter(currentHour + lead, 'OBS');
      const frac = Math.pow(lead / 72, 1.15);
      return {
        lead,
        lat: c.lat + sp.dLat * frac * 2.2,
        lon: c.lon + sp.dLon * frac * 2.4,
        pressure: Math.round(c.pressure + sp.dP * frac),
      };
    }),
  }));
}

// Cressman successive-correction objective analysis (scattered stations -> regular grid)
export function runCressmanObjectiveAnalysis(
  points: { lat: number; lon: number; value: number }[],
  opts: {
    title: string;
    unit: string;
    stepDeg?: number;
    radiiDeg?: number[];
  }
): CustomScalarGrid {
  const step = opts.stepDeg ?? 2;
  const radii = opts.radiiDeg ?? [16, 10, 6];
  const lats: number[] = [];
  const lons: number[] = [];
  for (let la = 16; la <= 54; la += step) lats.push(la);
  for (let lo = 72; lo <= 138; lo += step) lons.push(lo);

  const valid = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Number.isFinite(p.value));
  const mean = valid.length > 0 ? valid.reduce((a, b) => a + b.value, 0) / valid.length : 0;

  const rows = lats.length;
  const cols = lons.length;
  const field = new Array<number>(rows * cols).fill(mean);

  const sampleCur = (lat: number, lon: number) => {
    const fr = ((lat - lats[0]) / (lats[rows - 1] - lats[0])) * (rows - 1);
    const fc = ((lon - lons[0]) / (lons[cols - 1] - lons[0])) * (cols - 1);
    const r0 = Math.floor(Math.min(rows - 2, Math.max(0, fr)));
    const c0 = Math.floor(Math.min(cols - 2, Math.max(0, fc)));
    const dr = fr - r0;
    const dc = fc - c0;
    return (
      (field[r0 * cols + c0] * (1 - dc) + field[r0 * cols + c0 + 1] * dc) * (1 - dr) +
      (field[(r0 + 1) * cols + c0] * (1 - dc) + field[(r0 + 1) * cols + c0 + 1] * dc) * dr
    );
  };

  for (const R of radii) {
    const r2 = R * R;
    const innovations = valid.map((p) => p.value - sampleCur(p.lat, p.lon));
    for (let r = 0; r < rows; r++) {
      const la = lats[r];
      const cosL = Math.cos(la * DEG_TO_RAD);
      for (let c = 0; c < cols; c++) {
        const lo = lons[c];
        let wSum = 0;
        let vSum = 0;
        for (let i = 0; i < valid.length; i++) {
          const dLat = valid[i].lat - la;
          const dLon = (valid[i].lon - lo) * cosL;
          const d2 = dLat * dLat + dLon * dLon;
          if (d2 >= r2) continue;
          const w = (r2 - d2) / (r2 + d2);
          wSum += w;
          vSum += w * innovations[i];
        }
        if (wSum > 0) {
          field[r * cols + c] += vSum / wSum;
        }
      }
    }
  }

  return {
    id: `cressman-${Date.now()}`,
    title: opts.title,
    sourceFormat: `Cressman 客观分析 (${valid.length}站 · R=${radii.join('/')}°)`,
    unit: opts.unit,
    lats,
    lons,
    values: field.map((v) => Math.round(v * 100) / 100),
    createdAt: new Date().toISOString(),
  };
}

// Create baseline snapshot for Smart Grid Editor
export function createEditableBaseline(opts: {
  key: string;
  model: NwpModel;
  level: PressureLevel;
  field: EditableGridField;
  timeIdx: number;
  hour: number;
  liveGrid: LiveGridPayload | null;
  liveSfc: LiveGridPayload | null;
  useLive: boolean;
}): GridEditOverride {
  const { key, model, level, field, timeIdx, hour, liveGrid, liveSfc, useLive } = opts;
  const src = field === 'precip' ? liveSfc ?? liveGrid : liveGrid;
  if (useLive && src) {
    const ti = Math.max(0, Math.min(src.times.length - 1, timeIdx));
    const arr =
      field === 'temp'
        ? src.temp[ti]
        : field === 'primary'
          ? src.primary[ti]
          : field === 'wind'
            ? src.windSpeed[ti]
            : field === 'rh'
              ? src.rh[ti]
              : src.precip?.[ti] ?? new Array(src.lats.length * src.lons.length).fill(0);
    return {
      key,
      model,
      level,
      field,
      timeIdx: ti,
      lats: [...src.lats],
      lons: [...src.lons],
      baseline: [...arr],
      values: [...arr],
      editedCount: 0,
      updatedAt: new Date().toISOString(),
    };
  }

  const lats: number[] = [];
  const lons: number[] = [];
  for (let la = 14; la <= 54; la += 4) lats.push(la);
  for (let lo = 70; lo <= 142; lo += 6) lons.push(lo);
  const hpa = levelToHpa(level);
  const baseline: number[] = [];
  for (const la of lats) {
    for (const lo of lons) {
      let v = 0;
      if (field === 'temp') v = computeTemperature(la, lo, hour, hpa, model);
      else if (field === 'primary') {
        v = level === 'surface' ? computeMslp(la, lo, hour, model) : computeGeopotentialHeight(la, lo, hour, hpa, model) / 10;
      } else if (field === 'wind') v = computeWindUV(la, lo, hour, level, model).speed;
      else if (field === 'rh') v = computeRelativeHumidity(la, lo, hour, hpa, model);
      else v = dbzToPrecip3h(computeRadarDbz(la, lo, hour, model));
      baseline.push(Math.round(v * 10) / 10);
    }
  }
  return {
    key,
    model,
    level,
    field,
    timeIdx,
    lats,
    lons,
    baseline,
    values: [...baseline],
    editedCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

// Apply Gaussian-feathered interactive brush to forecast grid
export function applyGridBrush(
  grid: GridEditOverride,
  centerLat: number,
  centerLon: number,
  radiusKm: number,
  op: GridBrushOp,
  value: number
): GridEditOverride {
  const { lats, lons, baseline } = grid;
  const rows = lats.length;
  const cols = lons.length;
  const next = [...grid.values];

  const clampVal = (v: number) => {
    if (grid.field === 'rh') return Math.max(0, Math.min(100, v));
    if (grid.field === 'wind' || grid.field === 'precip') return Math.max(0, v);
    if (grid.field === 'primary' && grid.level === 'surface') return Math.max(890, Math.min(1090, v));
    return v;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dist = haversineKm([centerLat, centerLon], [lats[r], lons[c]]);
      if (dist > radiusKm) continue;
      // Smooth raised-cosine edge weight so contours don't kink violently
      const w = 0.5 * (1 + Math.cos((Math.PI * dist) / radiusKm));
      const idx = r * cols + c;
      const cur = grid.values[idx];
      let target = cur;
      if (op === 'add') {
        target = cur + value * w;
      } else if (op === 'set') {
        target = cur + (value - cur) * Math.min(1, w * 1.15);
      } else if (op === 'scale') {
        const factor = 1 + (value / 100) * w;
        target = cur * factor;
      } else if (op === 'smooth') {
        let sum = cur * 2;
        let cnt = 2;
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
            sum += grid.values[nr * cols + nc];
            cnt++;
          }
        }
        target = cur + (sum / cnt - cur) * Math.min(1, w * 1.1);
      }
      next[idx] = Math.round(clampVal(target) * 100) / 100;
    }
  }

  let editedCount = 0;
  for (let i = 0; i < next.length; i++) {
    if (Math.abs(next[i] - baseline[i]) >= 0.05) editedCount++;
  }

  return {
    ...grid,
    values: next,
    editedCount,
    updatedAt: new Date().toISOString(),
  };
}

export interface GridConsistencyReport {
  editedCells: number;
  totalCells: number;
  minVal: number;
  maxVal: number;
  minDelta: number;
  maxDelta: number;
  maxNeighborJump: number;
  issues: { level: 'ok' | 'warn'; message: string }[];
}

export function checkGridConsistency(grid: GridEditOverride): GridConsistencyReport {
  const { lats, lons, values, baseline, field, level } = grid;
  const rows = lats.length;
  const cols = lons.length;
  let minVal = Infinity;
  let maxVal = -Infinity;
  let minDelta = Infinity;
  let maxDelta = -Infinity;
  let editedCells = 0;
  let maxNeighborJump = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const v = values[i];
      const d = v - baseline[i];
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
      if (d < minDelta) minDelta = d;
      if (d > maxDelta) maxDelta = d;
      if (Math.abs(d) >= 0.05) {
        editedCells++;
        if (c + 1 < cols) maxNeighborJump = Math.max(maxNeighborJump, Math.abs(v - values[i + 1]));
        if (r + 1 < rows) maxNeighborJump = Math.max(maxNeighborJump, Math.abs(v - values[i + cols]));
      }
    }
  }

  const issues: { level: 'ok' | 'warn'; message: string }[] = [];
  const jumpThresh = field === 'temp' ? 14 : field === 'primary' ? 16 : field === 'wind' ? 18 : field === 'rh' ? 42 : 30;
  if (editedCells === 0) {
    issues.push({ level: 'ok', message: '尚未修改格点，当前与基础预报底板完全一致。' });
  } else {
    if (maxNeighborJump > jumpThresh) {
      issues.push({
        level: 'warn',
        message: `订正区相邻格点最大梯度达 ${maxNeighborJump.toFixed(1)}，建议使用“平滑”画笔过渡边界。`,
      });
    } else {
      issues.push({ level: 'ok', message: `空间边界连续性正常（最大相邻差 ${maxNeighborJump.toFixed(1)}）。` });
    }

    if (field === 'temp' && (maxDelta > 8 || minDelta < -8)) {
      issues.push({ level: 'warn', message: `气温订正幅度超过 ±8℃ (${minDelta.toFixed(1)} ~ +${maxDelta.toFixed(1)}℃)，请复核极端降温/升温依据。` });
    } else if (field === 'precip' && maxVal > 100) {
      issues.push({ level: 'warn', message: `出现 >100 mm 极端降水格点，请检查与 850hPa 湿度/水汽通量是否协调。` });
    } else if (field === 'primary' && level === 'surface' && (minVal < 930 || maxVal > 1068)) {
      issues.push({ level: 'warn', message: `海平面气压超出常规极值区间 (930–1068 hPa)。` });
    } else {
      issues.push({ level: 'ok', message: `要素值域与订正幅度均在常规业务约束范围内。` });
    }
  }

  return {
    editedCells,
    totalCells: values.length,
    minVal: Number.isFinite(minVal) ? Math.round(minVal * 10) / 10 : 0,
    maxVal: Number.isFinite(maxVal) ? Math.round(maxVal * 10) / 10 : 0,
    minDelta: Number.isFinite(minDelta) ? Math.round(minDelta * 10) / 10 : 0,
    maxDelta: Number.isFinite(maxDelta) ? Math.round(maxDelta * 10) / 10 : 0,
    maxNeighborJump: Math.round(maxNeighborJump * 10) / 10,
    issues,
  };
}

// Overlay user GridEditOverride onto a LiveGridPayload snapshot without mutating React cache
export function patchLiveGridWithEdits(
  grid: LiveGridPayload | null,
  overrides: Record<string, GridEditOverride>,
  dataMode: 'live' | 'demo',
  timeIdx: number
): LiveGridPayload | null {
  if (!grid) return null;
  const prefix = `${dataMode}:${grid.model}:${grid.level}:`;
  const timeKey = dataMode === 'live' ? grid.times[timeIdx] : timeIdx;
  if (timeKey == null) return grid;
  const suffix = dataMode === 'live' ? `${timeKey}:${grid.region ?? 'east-asia'}` : timeKey;
  const matching = Object.values(overrides).filter((ov) => ov.key === `${prefix}${ov.field}:${suffix}` && ov.editedCount > 0);
  if (matching.length === 0) return grid;

  let next: LiveGridPayload = { ...grid };
  for (const ov of matching) {
    if (ov.values.length !== grid.lats.length * grid.lons.length || ov.lats.length !== grid.lats.length || ov.lons.length !== grid.lons.length || ov.lats.some((lat, i) => lat !== grid.lats[i]) || ov.lons.some((lon, i) => lon !== grid.lons[i])) continue;
    const tag = `${next.fetchedAt}#${ov.updatedAt}`;
    next.fetchedAt = tag;
    if (ov.field === 'temp') {
      const arr = [...next.temp];
      arr[timeIdx] = ov.values;
      next = { ...next, temp: arr };
    } else if (ov.field === 'primary') {
      const arr = [...next.primary];
      arr[timeIdx] = ov.values;
      next = { ...next, primary: arr };
    } else if (ov.field === 'wind') {
      const arr = [...next.windSpeed];
      arr[timeIdx] = ov.values;
      next = { ...next, windSpeed: arr };
    } else if (ov.field === 'rh') {
      const arr = [...next.rh];
      arr[timeIdx] = ov.values;
      next = { ...next, rh: arr };
    } else if (ov.field === 'precip' && next.precip) {
      const arr = [...next.precip];
      arr[timeIdx] = ov.values;
      next = { ...next, precip: arr };
    }
  }
  return next;
}

// 66-station quantitative forecast verification statistics (RMSE, MAE, Bias/ME, Pearson R)
export interface VerificationMetrics {
  model: NwpModel;
  label: string;
  count: number;
  bias: number;
  mae: number;
  rmse: number;
  corr: number;
}

export function computeStationVerification(
  stationList: StationRecord[],
  refPayload: LiveStationsPayload | null,
  candPayload: LiveStationsPayload | null,
  candModel: NwpModel,
  label: string,
  metric: 'temp' | 'pressure' | 'wind' | 'z500',
  timeIdx: number,
  hour: number,
  useLive: boolean
): VerificationMetrics {
  const obs: number[] = [];
  const fcst: number[] = [];

  for (const st of stationList) {
    if (useLive && refPayload && candPayload) {
      const r = refPayload.stations[st.id];
      const c = candPayload.stations[st.id];
      if (!r || !c) continue;
      const ti = Math.min(timeIdx, refPayload.times.length - 1, candPayload.times.length - 1);
      const pick = (s: typeof r) =>
        metric === 'temp'
          ? s.t2m[ti]
          : metric === 'pressure'
            ? s.mslp[ti]
            : metric === 'wind'
              ? s.ws10[ti]
              : (s.levels['500']?.h[ti] ?? 5600) / 10;
      obs.push(pick(r));
      fcst.push(pick(c));
    } else {
      const pickDemo = (m: NwpModel) =>
        metric === 'temp'
          ? computeTemperature(st.lat, st.lon, hour, 1013.25, m)
          : metric === 'pressure'
            ? computeMslp(st.lat, st.lon, hour, m)
            : metric === 'wind'
              ? computeWindUV(st.lat, st.lon, hour, 'surface', m).speed
              : computeGeopotentialHeight(st.lat, st.lon, hour, 500, m) / 10;
      obs.push(pickDemo('OBS'));
      fcst.push(pickDemo(candModel));
    }
  }

  const n = obs.length;
  if (n === 0) return { model: candModel, label, count: 0, bias: 0, mae: 0, rmse: 0, corr: 0 };
  let sumDiff = 0;
  let sumAbs = 0;
  let sumSq = 0;
  let meanO = 0;
  let meanF = 0;
  for (let i = 0; i < n; i++) {
    const d = fcst[i] - obs[i];
    sumDiff += d;
    sumAbs += Math.abs(d);
    sumSq += d * d;
    meanO += obs[i];
    meanF += fcst[i];
  }
  meanO /= n;
  meanF /= n;
  let cov = 0;
  let varO = 0;
  let varF = 0;
  for (let i = 0; i < n; i++) {
    const do_ = obs[i] - meanO;
    const df = fcst[i] - meanF;
    cov += do_ * df;
    varO += do_ * do_;
    varF += df * df;
  }
  const corr = varO > 1e-8 && varF > 1e-8 ? cov / Math.sqrt(varO * varF) : 1;

  return {
    model: candModel,
    label,
    count: n,
    bias: Math.round((sumDiff / n) * 100) / 100,
    mae: Math.round((sumAbs / n) * 100) / 100,
    rmse: Math.round(Math.sqrt(sumSq / n) * 100) / 100,
    corr: Math.round(corr * 1000) / 1000,
  };
}
