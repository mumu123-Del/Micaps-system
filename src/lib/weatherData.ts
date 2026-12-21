import { pressurePlotBounds, STATION_PRESSURE_IDS } from './pressureLevels';
import type {
  AnnotationKind,
  CursorTelemetry,
  LiveGridPayload,
  LiveStationsPayload,
  NwpModel,
  PaletteId,
  PressureLevel,
  ShadedField,
  SoundingIndices,
  SoundingLevel,
  StationObservation,
  StationRecord,
} from './types';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function levelToHpa(level: PressureLevel): number {
  if (level === 'surface') return 1013.25;
  return Number(level);
}

// Fast smooth deterministic 2D value noise for clouds & convective cells
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number, octaves = 3): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * noise2D(x * freq, y * freq);
    freq *= 2.05;
    amp *= 0.5;
  }
  return val;
}

function modelOffset(model: NwpModel, hour: number) {
  const scale = Math.min(1, hour / 24);
  if (model === 'ECMWF') {
    return { dLon: 0.7 + 1.15 * scale, dLat: 0.25 + 0.35 * scale, amp: 1.07 };
  }
  if (model === 'GRAPES') {
    return { dLon: -0.85 - 1.35 * scale, dLat: -0.35 - 0.4 * scale, amp: 0.92 };
  }
  return { dLon: 0, dLat: 0, amp: 1.0 };
}

export function getTyphoonCenter(hour: number, model: NwpModel = 'OBS'): {
  lat: number;
  lon: number;
  pressure: number;
  maxWind: number;
} {
  const m = modelOffset(model, hour);
  const t = hour / 24;
  // Smooth recurving NW track east of Taiwan/Philippines
  const lat = 20.1 + 2.45 * t + 0.38 * t * t + m.dLat * 0.45;
  const lon = 127.6 - 2.65 * t + 0.52 * t * t + m.dLon * 0.45;
  const pressure = Math.round((962 - 6 * Math.sin(t * Math.PI * 0.7) + (1 - m.amp) * 40) * 10) / 10;
  const maxWind = Math.round(42 + 6 * Math.sin(t * Math.PI * 0.7) + (m.amp - 1) * 18);
  return { lat, lon, pressure, maxWind };
}

export function getSystemCenters(hour: number, model: NwpModel = 'OBS') {
  const m = modelOffset(model, hour);
  return {
    // Mongolian/Siberian continental high drifting SE
    high: {
      lat: 45.6 - hour * 0.045 + m.dLat * 0.5,
      lon: 95.8 + hour * 0.14 + m.dLon * 0.65,
      amp: 16.5 * m.amp,
    },
    // Extratropical Jianghuai/North China cyclone drifting ENE
    low: {
      lat: 35.8 + hour * 0.072 + m.dLat,
      lon: 114.4 + hour * 0.21 + m.dLon,
      amp: -15.8 * m.amp,
    },
    // Secondary NE China shallow ridge
    neHigh: {
      lat: 46.8 + hour * 0.03,
      lon: 132.5 + hour * 0.12 + m.dLon * 0.4,
      amp: 8.2,
    },
    // Western Pacific Subtropical High (WPSH)
    wpsh: {
      lat: 22.8 + Math.sin(hour * 0.06) * 0.9 + m.dLat * 0.3,
      lon: 132.0 - Math.sin(hour * 0.05) * 1.6 + m.dLon * 0.6,
      amp: 11.2 * m.amp,
    },
    // SW vortex near Sichuan Basin weakening slightly then moving E
    swLow: {
      lat: 29.8 + hour * 0.035 + m.dLat * 0.5,
      lon: 105.4 + hour * 0.16 + m.dLon * 0.5,
      amp: -6.4 * m.amp,
    },
    typhoon: getTyphoonCenter(hour, model),
  };
}

// Compute sea-level pressure in hPa
export function computeMslp(lat: number, lon: number, hour: number, model: NwpModel = 'OBS'): number {
  const s = getSystemCenters(hour, model);
  const bg =
    1013.2 +
    (lat - 32) * 0.18 +
    1.8 * Math.sin((lon - 90 + hour * 0.15) / 14) * Math.cos((lat - 35) / 16);

  const gHigh = s.high.amp * Math.exp(-(((lat - s.high.lat) / 9.2) ** 2 + ((lon - s.high.lon) / 13.5) ** 2));
  const gLow = s.low.amp * Math.exp(-(((lat - s.low.lat) / 6.8) ** 2 + ((lon - s.low.lon) / 9.2) ** 2));
  const gNe = s.neHigh.amp * Math.exp(-(((lat - s.neHigh.lat) / 8.5) ** 2 + ((lon - s.neHigh.lon) / 11.0) ** 2));
  const gWpsh = s.wpsh.amp * Math.exp(-(((lat - s.wpsh.lat) / 10.5) ** 2 + ((lon - s.wpsh.lon) / 17.5) ** 2));
  const gSw = s.swLow.amp * Math.exp(-(((lat - s.swLow.lat) / 4.8) ** 2 + ((lon - s.swLow.lon) / 6.0) ** 2));

  // Tight cyclonic dip for Western Pacific typhoon
  const tyD2 = ((lat - s.typhoon.lat) / 2.9) ** 2 + ((lon - s.typhoon.lon) / 3.1) ** 2;
  const gTy = -(1012 - s.typhoon.pressure) * 0.72 * Math.exp(-tyD2);

  return bg + gHigh + gLow + gNe + gWpsh + gSw + gTy;
}

// Compute geopotential height in gpm for any pressure level (925..100 hPa)
export function computeGeopotentialHeight(
  lat: number,
  lon: number,
  hour: number,
  hpa: number,
  model: NwpModel = 'OBS'
): number {
  if (hpa >= 1000) {
    return (computeMslp(lat, lon, hour, model) - 1000) * 8.2;
  }
  const s = getSystemCenters(hour, model);
  const m = modelOffset(model, hour);

  // Standard atmosphere baseline heights (gpm) in warm-season East Asia
  const stdHeights: Record<number, { base: number; slope: number; waveAmp: number }> = {
    1000: { base: 112, slope: -1.8, waveAmp: 32 },
    925: { base: 780, slope: -3.2, waveAmp: 46 },
    850: { base: 1498, slope: -4.8, waveAmp: 64 },
    700: { base: 3118, slope: -7.6, waveAmp: 92 },
    500: { base: 5768, slope: -11.4, waveAmp: 138 },
    400: { base: 7490, slope: -14.2, waveAmp: 162 },
    300: { base: 9560, slope: -17.4, waveAmp: 190 },
    250: { base: 10820, slope: -19.2, waveAmp: 205 },
    200: { base: 12300, slope: -21.0, waveAmp: 215 },
    150: { base: 14130, slope: -18.0, waveAmp: 180 },
    100: { base: 16560, slope: -12.0, waveAmp: 125 },
  };

  // Interpolate standard params if non-mandatory level
  const keys = Object.keys(stdHeights).map(Number).sort((a, b) => b - a);
  let ref = stdHeights[500];
  for (let i = 0; i < keys.length - 1; i++) {
    if (hpa <= keys[i] && hpa >= keys[i + 1]) {
      const t = (Math.log(keys[i]) - Math.log(hpa)) / (Math.log(keys[i]) - Math.log(keys[i + 1]));
      const a = stdHeights[keys[i]];
      const b = stdHeights[keys[i + 1]];
      ref = {
        base: a.base + (b.base - a.base) * t,
        slope: a.slope + (b.slope - a.slope) * t,
        waveAmp: a.waveAmp + (b.waveAmp - a.waveAmp) * t,
      };
      break;
    }
  }

  // Baroclinic westward tilt with height (~6° west by 500 hPa)
  const heightFrac = Math.max(0, Math.min(1.4, Math.log(1000 / hpa) / Math.log(1000 / 500)));
  const tiltLon = -5.8 * heightFrac;
  const troughLon = s.low.lon + tiltLon;
  const ridgeLon = s.high.lon - 2.5 * heightFrac;

  // Zonal meridional gradient sharper in mid-latitudes (jet region ~38°N)
  const latNorm = lat - 29;
  const jetBand = Math.tanh((lat - 37.5) / 8.5);
  const bg = ref.base + ref.slope * (latNorm * 0.62 + jetBand * 6.8);

  // Mid-latitude Rossby trough
  const trough =
    -ref.waveAmp *
    m.amp *
    Math.exp(-(((lat - (39.5 + heightFrac * 1.5)) / 10.5) ** 2 + ((lon - troughLon) / 9.8) ** 2));

  // Upstream high-pressure ridge over Xinjiang / Western Mongolia
  const ridge =
    ref.waveAmp *
    0.72 *
    m.amp *
    Math.exp(-(((lat - 40.5) / 11.5) ** 2 + ((lon - ridgeLon) / 11.5) ** 2));

  // Downstream ridge over Sea of Japan
  const eastRidge =
    ref.waveAmp *
    0.58 *
    Math.exp(-(((lat - 41.0) / 11.5) ** 2 + ((lon - (troughLon + 22)) / 11.5) ** 2));

  // Subtropical high dome (produces unmistakable 5880+ gpm over SE China/SCS/Western Pacific!)
  const wpshBoost =
    hpa === 500
      ? 72
      : ref.waveAmp * 0.48 * Math.exp(-(((heightFrac - 0.95) / 0.85) ** 2));
  const wpsh =
    wpshBoost *
    m.amp *
    Math.exp(-(((lat - (s.wpsh.lat + 1.2)) / 9.2) ** 2 + ((lon - (s.wpsh.lon - 4.2)) / 21.5) ** 2));

  // Warm-core typhoon weakens slowly above 500hPa
  const tyDecay = Math.max(0, 1 - heightFrac * 0.58);
  const tyD2 = ((lat - s.typhoon.lat) / (3.1 + heightFrac * 0.8)) ** 2 + ((lon - s.typhoon.lon) / (3.3 + heightFrac * 0.8)) ** 2;
  const gTy = -165 * tyDecay * Math.exp(-tyD2);

  // Coupling from surface pressure at lower levels
  const sfcCouple = Math.max(0, 1 - heightFrac * 0.9) * (computeMslp(lat, lon, hour, model) - 1013.2) * 4.0;

  return bg + trough + ridge + eastRidge + wpsh + gTy + sfcCouple;
}

// Compute cold front longitude as a function of latitude for realistic sharp thermal/rainband zone
export function coldFrontLonAtLat(lat: number, hour: number, model: NwpModel = 'OBS'): number {
  const { low } = getSystemCenters(hour, model);
  const dLat = low.lat - lat; // positive south of cyclone
  return low.lon - dLat * 0.95 - 0.028 * dLat * dLat;
}

// Compute air temperature (°C) at given lat, lon, hour, pressure (hPa)
export function computeTemperature(
  lat: number,
  lon: number,
  hour: number,
  hpa: number,
  model: NwpModel = 'OBS'
): number {
  const s = getSystemCenters(hour, model);
  const m = modelOffset(model, hour);

  // Base spring/early-summer East Asia surface temperature
  const diurnal = Math.sin(((hour + 8 - 14.5 + (lon - 115) / 15) / 24) * Math.PI * 2);
  const heightKm = Math.max(0, 44.33 * (1 - (hpa / 1013.25) ** 0.1903));
  const diurnalScale = Math.max(0, 1 - heightKm / 2.2);

  // Tibetan Plateau elevated cool signature near surface
  const plateau =
    Math.exp(-(((lat - 33.2) / 4.2) ** 2 + ((lon - 90.0) / 8.8) ** 2)) *
    (hpa >= 700 ? -8.5 * (hpa / 1013) : 2.8);

  // Frontal thermal jump (sharp warm sector east of cold front, cool air west)
  const frontLon = coldFrontLonAtLat(lat, hour, model);
  const distFront = lon - frontLon;
  const frontMask = Math.exp(-(((lat - (s.low.lat - 4.5)) / 10.5) ** 2));
  const frontJump = 4.6 * Math.tanh(distFront / 3.4) * frontMask * Math.max(0.25, 1 - heightKm / 12);

  // Upper-level cold core lagging behind trough
  const heightFrac = Math.min(1.5, Math.log(1000 / Math.max(100, hpa)) / Math.log(2));
  const coldPoolLon = s.high.lon + 4 - heightFrac * 3.5;
  const coldPool =
    -7.8 *
    m.amp *
    Math.exp(-(((lat - 43.2) / 9.2) ** 2 + ((lon - coldPoolLon) / 11.5) ** 2));

  // Warm tongue feeding ahead of cyclone from South China Sea
  const warmTongue =
    4.8 *
    m.amp *
    Math.exp(-(((lat - (s.low.lat - 5.2)) / 8.2) ** 2 + ((lon - (s.low.lon + 2.8)) / 7.5) ** 2)) *
    Math.max(0.2, 1 - heightKm / 11);

  // Typhoon warm core aloft
  const tyWarm =
    5.5 *
    Math.exp(-(((heightFrac - 0.9) / 0.65) ** 2)) *
    Math.exp(-(((lat - s.typhoon.lat) / 2.8) ** 2 + ((lon - s.typhoon.lon) / 2.8) ** 2));

  const sfcTemp = 26.8 - (lat - 23.5) * 0.66 + diurnal * 4.1 * diurnalScale + plateau + frontJump + coldPool + warmTongue;

  if (hpa >= 1000) return sfcTemp;

  // Environmental lapse rate transitioning cleanly at tropopause (~12km / 200hPa)
  const tropoKm = 15.8 - Math.max(0, lat - 22) * 0.19;
  const lapseRate = 6.25 - Math.max(0, (s.low.lat - lat) * 0.04) * frontMask * 0.35;
  let temp: number;
  if (heightKm <= tropoKm) {
    temp = sfcTemp - heightKm * lapseRate + tyWarm;
  } else {
    temp = sfcTemp - tropoKm * lapseRate + (heightKm - tropoKm) * 1.4 + tyWarm;
  }

  // Subtle boundary-layer inversion inside Siberian high at night
  if (hpa > 860 && diurnal < 0) {
    const highMask = Math.exp(-(((lat - s.high.lat) / 9) ** 2 + ((lon - s.high.lon) / 12) ** 2));
    temp += highMask * (-diurnal) * 3.2 * (1 - (hpa - 860) / 153);
  }
  return temp;
}

// Compute radar composite reflectivity (dBZ)
export function computeRadarDbz(lat: number, lon: number, hour: number, model: NwpModel = 'OBS'): number {
  const s = getSystemCenters(hour, model);
  let dbz = 0;

  // 1. Primary frontal convective rainband ahead of the cold front
  if (lat >= s.low.lat - 14.5 && lat <= s.low.lat + 3.8) {
    const fLon = coldFrontLonAtLat(lat, hour, model) + 0.95;
    const dPerp = (lon - fLon) * Math.cos(lat * DEG_TO_RAD);
    const alongEnv = Math.exp(-(((lat - (s.low.lat - 5.0)) / 6.2) ** 2));
    const width = 1.65 + 0.55 * Math.sin(lat * 0.7);
    const band = Math.exp(-((dPerp / width) ** 2)) * alongEnv;
    const cellNoise = fbm2D(lon * 0.85 - hour * 0.16, lat * 0.95 - hour * 0.06, 3);
    const hotCells = Math.pow(Math.max(0, noise2D(lon * 1.75 - hour * 0.25, lat * 1.85 + 3.1)), 2.2);
    dbz = Math.max(dbz, band * (36 + cellNoise * 24 + hotCells * 22));
  }

  // 2. Warm-front stratiform shield east of cyclone
  const wfDist =
    ((lat - (s.low.lat + 1.2 - (lon - s.low.lon) * 0.12)) / 2.7) ** 2 +
    ((lon - (s.low.lon + 5.2)) / 5.4) ** 2;
  if (wfDist < 2.2) {
    const n = fbm2D(lon * 0.55 - hour * 0.1, lat * 0.55 + 7.2, 3);
    dbz = Math.max(dbz, Math.exp(-wfDist) * (27 + n * 19));
  }

  // 3. Typhoon eyewall & spiral outer rainbands
  const dLatT = lat - s.typhoon.lat;
  const dLonT = (lon - s.typhoon.lon) * Math.cos(lat * DEG_TO_RAD);
  const rT = Math.hypot(dLatT, dLonT);
  if (rT < 6.2) {
    const theta = Math.atan2(dLatT, dLonT) - hour * 0.18;
    const eyewall = Math.exp(-(((rT - 0.68) / 0.44) ** 2)) * 61;
    const spiral =
      Math.pow(0.5 + 0.5 * Math.sin(2 * theta + rT * 3.1), 1.8) *
      Math.exp(-(((rT - 2.1) / 1.95) ** 2)) *
      49;
    const eyeClear = rT < 0.36 ? rT / 0.36 : 1;
    const n = fbm2D(lon * 1.3 + hour * 0.08, lat * 1.3 - hour * 0.08, 2);
    dbz = Math.max(dbz, eyeClear * Math.max(eyewall, spiral) * (0.78 + n * 0.32));
  }

  // 4. Scattered SW vortex showers over Sichuan / Guizhou
  const swD2 = ((lat - s.swLow.lat) / 2.9) ** 2 + ((lon - (s.swLow.lon + 1.3)) / 3.4) ** 2;
  if (swD2 < 2.0) {
    const n = fbm2D(lon * 0.9 - hour * 0.09, lat * 0.9 + 15.4, 3);
    dbz = Math.max(dbz, Math.exp(-swD2) * (24 + n * 25));
  }

  return dbz < 10 ? 0 : Math.min(68, dbz);
}

// Compute FY-4B IR cloud brightness temperature proxy (0 = clear warm ground, 1 = -78°C deep convective top)
export function computeCloudCoverField(lat: number, lon: number, hour: number, model: NwpModel = 'OBS'): number {
  const s = getSystemCenters(hour, model);
  const n = fbm2D(lon * 0.28 - hour * 0.055, lat * 0.31 - hour * 0.02, 3);

  // Comma frontal shield
  const fLon = coldFrontLonAtLat(lat, hour, model) + 1.3;
  const dPerp = (lon - fLon) * Math.cos(lat * DEG_TO_RAD);
  const commaEnv = Math.exp(-(((lat - (s.low.lat - 3.6)) / 9.2) ** 2));
  const frontCloud = Math.exp(-((dPerp / (3.8 + n * 2.2)) ** 2)) * commaEnv * (0.62 + n * 0.45);

  // Cyclone head swirl
  const cyD2 = ((lat - (s.low.lat + 1.1)) / 5.4) ** 2 + ((lon - (s.low.lon + 2.2)) / 7.2) ** 2;
  const cyCloud = Math.exp(-cyD2) * (0.68 + n * 0.38);

  // Typhoon central dense overcast (CDO)
  const dLatT = lat - s.typhoon.lat;
  const dLonT = (lon - s.typhoon.lon) * Math.cos(lat * DEG_TO_RAD);
  const rT = Math.hypot(dLatT, dLonT);
  const theta = Math.atan2(dLatT, dLonT) - hour * 0.14;
  const tyCloud =
    (Math.exp(-((rT / 3.4) ** 2)) * 0.95 +
      Math.max(0, Math.sin(2 * theta + rT * 2.2)) * Math.exp(-((rT / 6.2) ** 2)) * 0.55) *
    (rT < 0.28 ? 0.35 : 1);

  // Background mid-level patchy cirrus over western & northern regions
  const bgCloud = Math.max(0, n - 0.52) * 1.15;

  // Radar core boosts brightness top toward -75°C
  const dbz = computeRadarDbz(lat, lon, hour, model);
  const radarBoost = dbz > 20 ? ((dbz - 20) / 48) * 0.32 : 0;

  return Math.max(0, Math.min(1, Math.max(frontCloud, cyCloud, tyCloud, bgCloud) + radarBoost));
}

// Compute relative humidity (%)
export function computeRelativeHumidity(
  lat: number,
  lon: number,
  hour: number,
  hpa: number,
  model: NwpModel = 'OBS'
): number {
  const s = getSystemCenters(hour, model);
  const cloud = computeCloudCoverField(lat, lon, hour, model);
  const dbz = computeRadarDbz(lat, lon, hour, model);

  // Drier in NW interior & Siberian high, moister in south & east coasts
  const geoBase = 72 - (lat - 22) * 0.95 + (lon - 95) * 0.42;
  const dryHigh = -32 * Math.exp(-(((lat - s.high.lat) / 9.5) ** 2 + ((lon - s.high.lon) / 13.0) ** 2));
  const moistFeed =
    26 * Math.exp(-(((lat - (s.low.lat - 6.2)) / 7.5) ** 2 + ((lon - (s.low.lon + 1.8)) / 6.8) ** 2));
  const altDry = hpa < 500 ? -((500 - hpa) / 400) * 32 : hpa < 850 ? -((850 - hpa) / 350) * 8 : 0;

  const rh = geoBase + dryHigh + moistFeed + cloud * 34 + (dbz > 15 ? 14 : 0) + altDry;
  return Math.max(12, Math.min(99, rh));
}

// Magnus approximation for dewpoint (°C)
export function tempRhToDewpoint(tempC: number, rh: number): number {
  const clampedRh = Math.max(5, Math.min(100, rh)) / 100;
  const a = 17.625;
  const b = 243.04;
  const gamma = Math.log(clampedRh) + (a * tempC) / (b + tempC);
  return Math.min(tempC, (b * gamma) / (a - gamma));
}

// Geostrophic (+ surface cross-isobaric friction) wind vector (u east, v north in m/s)
export function computeWindUV(
  lat: number,
  lon: number,
  hour: number,
  level: PressureLevel | number,
  model: NwpModel = 'OBS'
): { u: number; v: number; speed: number; dir: number } {
  const d = 0.6;
  const clampedLat = Math.max(12, Math.min(62, lat));
  const f = 2 * 7.2921e-5 * Math.sin(clampedLat * DEG_TO_RAD);
  const dy = 2 * d * 111320;
  const dx = dy * Math.cos(clampedLat * DEG_TO_RAD);

  let u = 0;
  let v = 0;
  const isSurface = level === 'surface' || (typeof level === 'number' && level >= 1000);

  if (isSurface) {
    const pN = computeMslp(lat + d, lon, hour, model) * 100;
    const pS = computeMslp(lat - d, lon, hour, model) * 100;
    const pE = computeMslp(lat, lon + d, hour, model) * 100;
    const pW = computeMslp(lat, lon - d, hour, model) * 100;
    const rho = 1.225;
    const ug = -(pN - pS) / (dy * rho * f);
    const vg = (pE - pW) / (dx * rho * f);
    // Boundary layer friction: damp speed & rotate 22° inward toward low pressure (CCW in NH)
    const angle = 22 * DEG_TO_RAD;
    const damp = 0.56;
    u = damp * (ug * Math.cos(angle) - vg * Math.sin(angle));
    v = damp * (ug * Math.sin(angle) + vg * Math.cos(angle));
  } else {
    const hpa = typeof level === 'number' ? level : levelToHpa(level);
    const zN = computeGeopotentialHeight(lat + d, lon, hour, hpa, model);
    const zS = computeGeopotentialHeight(lat - d, lon, hour, hpa, model);
    const zE = computeGeopotentialHeight(lat, lon + d, hour, hpa, model);
    const zW = computeGeopotentialHeight(lat, lon - d, hour, hpa, model);
    const g = 9.80665;
    u = -(g * (zN - zS)) / (dy * f);
    v = (g * (zE - zW)) / (dx * f);
    if (hpa >= 850) {
      const angle = 10 * DEG_TO_RAD;
      const damp = hpa >= 925 ? 0.78 : 0.9;
      const nu = damp * (u * Math.cos(angle) - v * Math.sin(angle));
      const nv = damp * (u * Math.sin(angle) + v * Math.cos(angle));
      u = nu;
      v = nv;
    }
  }

  // Cap extreme gradient speeds right at typhoon singularity
  const rawSpd = Math.hypot(u, v);
  const maxCap = isSurface ? 48 : level === '200' || level === 200 ? 74 : 58;
  if (rawSpd > maxCap) {
    u = (u / rawSpd) * maxCap;
    v = (v / rawSpd) * maxCap;
  }
  const speed = Math.hypot(u, v);
  // Meteorological wind direction (degrees clockwise from North, direction wind blows FROM)
  const dir = (Math.atan2(-u, -v) * RAD_TO_DEG + 360) % 360;
  return { u, v, speed, dir };
}

export function dbzToPrecip3h(dbz: number): number {
  if (dbz < 18) return 0;
  // Marshall-Palmer Z = 200 R^1.6 scaled to 3h accumulation
  const z = Math.pow(10, dbz / 10);
  const rMmHr = Math.pow(z / 200, 1 / 1.6);
  return Math.round(Math.min(95, rMmHr * 1.45) * 10) / 10;
}

export function sampleCursorTelemetry(
  lat: number,
  lon: number,
  hour: number,
  level: PressureLevel,
  model: NwpModel
): CursorTelemetry {
  const hpa = levelToHpa(level);
  const mslp = computeMslp(lat, lon, hour, model);
  const height500 = computeGeopotentialHeight(lat, lon, hour, 500, model);
  const levelHeight = level === 'surface' ? mslp : computeGeopotentialHeight(lat, lon, hour, hpa, model);
  const temp = computeTemperature(lat, lon, hour, hpa, model);
  const rh = computeRelativeHumidity(lat, lon, hour, hpa, model);
  const wind = computeWindUV(lat, lon, hour, level, model);
  const radarDbz = computeRadarDbz(lat, lon, hour, model);
  const precip3h = dbzToPrecip3h(radarDbz);

  return {
    lat,
    lon,
    mslp: Math.round(mslp * 10) / 10,
    height500: Math.round(height500),
    levelHeight: Math.round(levelHeight * 10) / 10,
    temp: Math.round(temp * 10) / 10,
    rh: Math.round(rh),
    windDir: Math.round(wind.dir),
    windSpeed: Math.round(wind.speed * 10) / 10,
    radarDbz: Math.round(radarDbz * 10) / 10,
    precip3h,
  };
}

export function buildStationObservations(
  stationList: StationRecord[],
  hour: number,
  level: PressureLevel,
  model: NwpModel
): StationObservation[] {
  const hpa = levelToHpa(level);
  return stationList.map((st, idx) => {
    const jitter = (hash2(idx + 1, hour * 3 + 7) - 0.5) * 0.4;
    const sfcT = computeTemperature(st.lat, st.lon, hour, 1013.25, model) + jitter;
    const sfcRh = computeRelativeHumidity(st.lat, st.lon, hour, 1013.25, model);
    const sfcTd = tempRhToDewpoint(sfcT, sfcRh);
    const mslp = computeMslp(st.lat, st.lon, hour, model);
    const prevMslp = computeMslp(st.lat, st.lon, hour - 3, model);
    const sfcWind = computeWindUV(st.lat, st.lon, hour, 'surface', model);
    const dbz = computeRadarDbz(st.lat, st.lon, hour, model);
    const cloud = computeCloudCoverField(st.lat, st.lon, hour, model);
    const precip3h = dbzToPrecip3h(dbz);
    const cloudCover = Math.min(8, Math.max(0, Math.round(cloud * 8.4)));

    let weather = '晴';
    let weatherCode = 0;
    let visibility = 22 - sfcRh * 0.1;
    if (dbz >= 45) {
      weather = '雷阵雨';
      weatherCode = 95;
      visibility = 3.2;
    } else if (dbz >= 34) {
      weather = sfcT <= 1 ? '中雪' : '大雨';
      weatherCode = sfcT <= 1 ? 73 : 63;
      visibility = 5.0;
    } else if (dbz >= 24) {
      weather = sfcT <= 1 ? '小雪' : '中雨';
      weatherCode = sfcT <= 1 ? 71 : 61;
      visibility = 7.8;
    } else if (dbz >= 14) {
      weather = sfcT <= 1 ? '阵雪' : '小雨';
      weatherCode = sfcT <= 1 ? 70 : 51;
      visibility = 10.5;
    } else if (sfcRh >= 91 && sfcWind.speed < 4) {
      weather = '大雾';
      weatherCode = 45;
      visibility = 1.4;
    } else if (sfcRh >= 78 && sfcWind.speed < 4.5 && st.lon > 110 && st.lat > 32 && st.lat < 41) {
      weather = '轻雾/霾';
      weatherCode = 10;
      visibility = 6.5;
    } else if (cloudCover >= 7) {
      weather = '阴';
      weatherCode = 3;
    } else if (cloudCover >= 4) {
      weather = '多云';
      weatherCode = 2;
    } else if (cloudCover >= 2) {
      weather = '少云';
      weatherCode = 1;
    }

    const lvlH = level === 'surface' ? Math.round(mslp) : Math.round(computeGeopotentialHeight(st.lat, st.lon, hour, hpa, model));
    const lvlT = level === 'surface' ? sfcT : computeTemperature(st.lat, st.lon, hour, hpa, model);
    const lvlRh = level === 'surface' ? sfcRh : computeRelativeHumidity(st.lat, st.lon, hour, hpa, model);
    const lvlTd = tempRhToDewpoint(lvlT, lvlRh);
    const lvlWind = level === 'surface' ? sfcWind : computeWindUV(st.lat, st.lon, hour, level, model);

    return {
      ...st,
      temperature: Math.round(sfcT * 10) / 10,
      dewpoint: Math.round(sfcTd * 10) / 10,
      rh: Math.round(sfcRh),
      pressure: Math.round(mslp * 10) / 10,
      pressureTendency: Math.round((mslp - prevMslp) * 10) / 10,
      windDirection: Math.round(sfcWind.dir),
      windSpeed: Math.round(sfcWind.speed * 10) / 10,
      visibility: Math.round(Math.max(0.8, visibility) * 10) / 10,
      cloudCover,
      weather,
      weatherCode,
      precipitation3h: precip3h,
      levelHeight: lvlH,
      levelTemp: Math.round(lvlT * 10) / 10,
      levelDewpoint: Math.round(lvlTd * 10) / 10,
      levelRh: Math.round(lvlRh),
      levelWindDir: Math.round(lvlWind.dir),
      levelWindSpeed: Math.round(lvlWind.speed * 10) / 10,
    };
  });
}

export interface MeteogramPoint {
  hour: number;
  temp: number;
  dewpoint: number;
  pressure: number;
  windSpeed: number;
  windDir: number;
  precip3h: number;
  rh: number;
}

export function buildStationMeteogram(
  station: { lat: number; lon: number },
  model: NwpModel = 'OBS'
): MeteogramPoint[] {
  const hours = [0, 3, 6, 9, 12, 15, 18, 21, 24, 30, 36, 48];
  return hours.map((h) => {
    const temp = computeTemperature(station.lat, station.lon, h, 1013.25, model);
    const rh = computeRelativeHumidity(station.lat, station.lon, h, 1013.25, model);
    const dewpoint = tempRhToDewpoint(temp, rh);
    const pressure = computeMslp(station.lat, station.lon, h, model);
    const wind = computeWindUV(station.lat, station.lon, h, 'surface', model);
    const precip3h = dbzToPrecip3h(computeRadarDbz(station.lat, station.lon, h, model));
    return {
      hour: h,
      temp: Math.round(temp * 10) / 10,
      dewpoint: Math.round(dewpoint * 10) / 10,
      pressure: Math.round(pressure * 10) / 10,
      windSpeed: Math.round(wind.speed * 10) / 10,
      windDir: Math.round(wind.dir),
      precip3h,
      rh: Math.round(rh),
    };
  });
}

export interface Grid2D {
  lats: number[];
  lons: number[];
  values: number[][];
}

export function generatePrimaryGrid(
  hour: number,
  level: PressureLevel,
  model: NwpModel,
  step = 1.25
): Grid2D {
  const lats: number[] = [];
  const lons: number[] = [];
  for (let lat = 12; lat <= 58; lat += step) lats.push(lat);
  for (let lon = 68; lon <= 146; lon += step) lons.push(lon);

  const hpa = levelToHpa(level);
  const values: number[][] = new Array(lats.length);
  for (let i = 0; i < lats.length; i++) {
    const row = new Array<number>(lons.length);
    for (let j = 0; j < lons.length; j++) {
      row[j] =
        level === 'surface'
          ? computeMslp(lats[i], lons[j], hour, model)
          : computeGeopotentialHeight(lats[i], lons[j], hour, hpa, model) / 10; // dagpm (MICAPS convention!)
    }
    values[i] = row;
  }
  return { lats, lons, values };
}

export function generateTempGrid(
  hour: number,
  level: PressureLevel,
  model: NwpModel,
  step = 1.5
): Grid2D {
  const lats: number[] = [];
  const lons: number[] = [];
  for (let lat = 12; lat <= 58; lat += step) lats.push(lat);
  for (let lon = 68; lon <= 146; lon += step) lons.push(lon);

  const hpa = levelToHpa(level);
  const values: number[][] = new Array(lats.length);
  for (let i = 0; i < lats.length; i++) {
    const row = new Array<number>(lons.length);
    for (let j = 0; j < lons.length; j++) {
      row[j] = computeTemperature(lats[i], lons[j], hour, hpa, model);
    }
    values[i] = row;
  }
  return { lats, lons, values };
}

function rangeStep(start: number, end: number, step: number): number[] {
  const out: number[] = [];
  for (let v = start; v <= end + 1e-6; v += step) out.push(Math.round(v * 10) / 10);
  return out;
}

export function getPrimaryContourLevels(
  level: PressureLevel,
  isLive = false,
  customStep?: number | null
): {
  levels: number[];
  highlightLevel?: number;
  unit: string;
} {
  const s = customStep && customStep >= 0.5 ? customStep : null;
  switch (level) {
    case 'surface':
      return {
        levels: rangeStep(960, 1068, s ?? (isLive ? 4 : 2.5)),
        highlightLevel: 1000,
        unit: 'hPa',
      };
    case '925':
      return { levels: rangeStep(48, 108, s ?? 4), highlightLevel: 80, unit: 'dagpm' };
    case '850':
      return { levels: rangeStep(112, 172, s ?? 4), highlightLevel: 148, unit: 'dagpm' };
    case '700':
      return { levels: rangeStep(256, 328, s ?? 4), highlightLevel: 312, unit: 'dagpm' };
    case '500':
      return {
        levels: rangeStep(492, 600, s ?? 4),
        highlightLevel: 588, // Iconic Western Pacific Subtropical High contour!
        unit: 'dagpm',
      };
    case '200':
      return {
        levels: rangeStep(1056, 1268, s ?? 12),
        highlightLevel: 1244,
        unit: 'dagpm',
      };
    default: {
      const { height } = pressurePlotBounds(level);
      return { levels: rangeStep(Math.floor((height - 100) / 4) * 4, height + 100, s ?? 8), unit: 'dagpm' };
    }
  }
}

export function getTempContourLevels(level: PressureLevel, customStep = 4): number[] {
  const step = Math.max(1, Math.min(16, customStep || 4));
  switch (level) {
    case 'surface':
      return rangeStep(-40, 40, step);
    case '925':
      return rangeStep(-40, 32, step);
    case '850':
      return rangeStep(-40, 28, step);
    case '700':
      return rangeStep(-44, 20, step);
    case '500':
      return rangeStep(-52, 4, step);
    case '200':
      return rangeStep(-76, -36, step);
    default: {
      const { temperature } = pressurePlotBounds(level);
      return rangeStep(Math.floor((temperature - 32) / step) * step, temperature + 22, step);
    }
  }
}

// Fixed marching squares outputting proper [lat, lon] segments chained into smooth polylines
export function extractContourPolylines(
  values: number[][],
  lats: number[],
  lons: number[],
  level: number
): [number, number][][] {
  const segs: [[number, number], [number, number]][] = [];
  const rows = values.length;
  const cols = values[0].length;
  const lerp = (a: number, b: number, t: number) => a + t * (b - a);

  for (let i = 0; i < rows - 1; i++) {
    const r0 = values[i];
    const r1 = values[i + 1];
    const lat0 = lats[i];
    const lat1 = lats[i + 1];
    for (let j = 0; j < cols - 1; j++) {
      const v00 = r0[j];
      const v10 = r0[j + 1];
      const v11 = r1[j + 1];
      const v01 = r1[j];
      if (!Number.isFinite(v00+v10+v11+v01)) continue;

      let code = 0;
      if (v00 > level) code |= 1;
      if (v10 > level) code |= 2;
      if (v11 > level) code |= 4;
      if (v01 > level) code |= 8;
      if (code === 0 || code === 15) continue;

      const lon0 = lons[j];
      const lon1 = lons[j + 1];

      const tTop = v00 === v10 ? 0.5 : (level - v00) / (v10 - v00);
      const tBot = v01 === v11 ? 0.5 : (level - v01) / (v11 - v01);
      const tLeft = v00 === v01 ? 0.5 : (level - v00) / (v01 - v00);
      const tRight = v10 === v11 ? 0.5 : (level - v10) / (v11 - v10);

      // PROPER [lat, lon] ordering!
      const top: [number, number] = [lat0, lerp(lon0, lon1, tTop)];
      const bottom: [number, number] = [lat1, lerp(lon0, lon1, tBot)];
      const left: [number, number] = [lerp(lat0, lat1, tLeft), lon0];
      const right: [number, number] = [lerp(lat0, lat1, tRight), lon1];

      switch (code) {
        case 1:
        case 14:
          segs.push([top, left]);
          break;
        case 2:
        case 13:
          segs.push([top, right]);
          break;
        case 3:
        case 12:
          segs.push([left, right]);
          break;
        case 4:
        case 11:
          segs.push([bottom, right]);
          break;
        case 5: {
          const avg = (v00 + v10 + v11 + v01) * 0.25;
          if (avg > level) {
            segs.push([top, right]);
            segs.push([bottom, left]);
          } else {
            segs.push([top, left]);
            segs.push([bottom, right]);
          }
          break;
        }
        case 6:
        case 9:
          segs.push([top, bottom]);
          break;
        case 7:
        case 8:
          segs.push([bottom, left]);
          break;
        case 10: {
          const avg = (v00 + v10 + v11 + v01) * 0.25;
          if (avg > level) {
            segs.push([top, left]);
            segs.push([bottom, right]);
          } else {
            segs.push([top, right]);
            segs.push([bottom, left]);
          }
          break;
        }
      }
    }
  }

  // Chain touching segment endpoints via spatial hash key
  const keyOf = (p: [number, number]) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;
  const adj = new Map<string, number[]>();
  const addAdj = (k: string, idx: number) => {
    const arr = adj.get(k);
    if (arr) arr.push(idx);
    else adj.set(k, [idx]);
  };
  for (let i = 0; i < segs.length; i++) {
    addAdj(keyOf(segs[i][0]), i);
    addAdj(keyOf(segs[i][1]), i);
  }

  const used = new Uint8Array(segs.length);
  const polylines: [number, number][][] = [];

  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const line: [number, number][] = [segs[i][0], segs[i][1]];

    // Extend forward
    while (true) {
      const tail = line[line.length - 1];
      const candidates = adj.get(keyOf(tail));
      let nextIdx = -1;
      if (candidates) {
        for (const c of candidates) {
          if (!used[c]) {
            nextIdx = c;
            break;
          }
        }
      }
      if (nextIdx === -1) break;
      used[nextIdx] = 1;
      const [a, b] = segs[nextIdx];
      line.push(keyOf(a) === keyOf(tail) ? b : a);
    }

    // Extend backward
    while (true) {
      const head = line[0];
      const candidates = adj.get(keyOf(head));
      let nextIdx = -1;
      if (candidates) {
        for (const c of candidates) {
          if (!used[c]) {
            nextIdx = c;
            break;
          }
        }
      }
      if (nextIdx === -1) break;
      used[nextIdx] = 1;
      const [a, b] = segs[nextIdx];
      line.unshift(keyOf(a) === keyOf(head) ? b : a);
    }

    if (line.length >= 3) polylines.push(line);
  }

  return polylines;
}

export interface PressureCenter {
  kind: 'H' | 'L';
  lat: number;
  lon: number;
  value: number;
}

export function detectPressureCenters(grid: Grid2D, radius = 3): PressureCenter[] {
  const { lats, lons, values } = grid;
  const rows = lats.length;
  const cols = lons.length;
  const found: PressureCenter[] = [];

  for (let i = radius; i < rows - radius; i++) {
    if (lats[i] < 16 || lats[i] > 53) continue;
    for (let j = radius; j < cols - radius; j++) {
      if (lons[j] < 75 || lons[j] > 140) continue;
      const v = values[i][j];
      let isMax = true;
      let isMin = true;
      let ringSum = 0;
      let ringCount = 0;
      for (let di = -radius; di <= radius; di++) {
        for (let dj = -radius; dj <= radius; dj++) {
          if (di === 0 && dj === 0) continue;
          const nv = values[i + di][j + dj];
          if (nv >= v) isMax = false;
          if (nv <= v) isMin = false;
          if (Math.abs(di) === radius || Math.abs(dj) === radius) {
            ringSum += nv;
            ringCount++;
          }
        }
      }
      if (!isMax && !isMin) continue;
      const prominence = Math.abs(v - ringSum / ringCount);
      if (prominence < 1.2) continue;

      // Avoid duplicates within 7°
      const near = found.find((c) => c.kind === (isMax ? 'H' : 'L') && Math.hypot(c.lat - lats[i], c.lon - lons[j]) < 7.5);
      if (!near) {
        found.push({
          kind: isMax ? 'H' : 'L',
          lat: lats[i],
          lon: lons[j],
          value: Math.round(v),
        });
      }
    }
  }
  return found.slice(0, 8);
}

export interface AutoSystemFeature {
  id: string;
  kind: AnnotationKind;
  points: [number, number][];
  label?: string;
}

export function getAutoSynopticSystems(
  hour: number,
  level: PressureLevel,
  model: NwpModel = 'OBS'
): AutoSystemFeature[] {
  const s = getSystemCenters(hour, model);
  if (level === 'surface' || level === '925') {
    const cfPts: [number, number][] = [];
    for (let k = 0; k <= 8; k++) {
      const lat = s.low.lat - 0.5 - k * 1.55;
      const lon = coldFrontLonAtLat(lat, hour, model);
      cfPts.push([lat, lon]);
    }
    const wfPts: [number, number][] = [
      [s.low.lat - 0.1, s.low.lon + 0.5],
      [s.low.lat + 0.5, s.low.lon + 2.8],
      [s.low.lat + 0.3, s.low.lon + 5.2],
      [s.low.lat - 0.5, s.low.lon + 7.6],
      [s.low.lat - 1.6, s.low.lon + 9.8],
    ];
    const occPts: [number, number][] = [
      [s.low.lat + 1.4, s.low.lon - 0.9],
      [s.low.lat + 0.7, s.low.lon - 0.2],
      [s.low.lat - 0.1, s.low.lon + 0.5],
    ];
    return [
      { id: 'auto-occ', kind: 'occluded-front', points: occPts },
      { id: 'auto-cf', kind: 'cold-front', points: cfPts },
      { id: 'auto-wf', kind: 'warm-front', points: wfPts },
    ];
  }

  // Upper-air trough axis (westward baroclinic tilt) & WPSH ridge line
  const heightFrac = Math.log(1000 / levelToHpa(level)) / Math.log(2);
  const tLon = s.low.lon - 5.8 * heightFrac;
  const troughPts: [number, number][] = [
    [48.5, tLon + 2.2],
    [43.8, tLon + 0.8],
    [39.0, tLon - 0.5],
    [34.0, tLon - 2.4],
    [29.2, tLon - 4.8],
  ];
  const rLon = s.high.lon - 2.5 * heightFrac;
  const ridgePts: [number, number][] = [
    [47.5, rLon - 1.5],
    [42.2, rLon + 0.2],
    [37.0, rLon + 1.0],
    [31.8, rLon + 0.6],
  ];
  const wpshRidge: [number, number][] = [
    [s.wpsh.lat + 0.8, s.wpsh.lon - 17.5],
    [s.wpsh.lat + 1.4, s.wpsh.lon - 10.5],
    [s.wpsh.lat + 1.5, s.wpsh.lon - 3.5],
    [s.wpsh.lat + 1.1, s.wpsh.lon + 4.5],
  ];
  return [
    { id: 'auto-trough', kind: 'trough', points: troughPts, label: '西风槽' },
    { id: 'auto-ridge', kind: 'ridge', points: ridgePts, label: '高压脊' },
    ...(level === '500' ? [{ id: 'auto-wpsh-ridge', kind: 'ridge' as AnnotationKind, points: wpshRidge, label: '副高脊线' }] : []),
  ];
}

export interface LightningStrike {
  lat: number;
  lon: number;
  polarity: '+' | '-';
  intensity: number;
}

export function getLightningStrikes(hour: number, model: NwpModel = 'OBS'): LightningStrike[] {
  const strikes: LightningStrike[] = [];
  for (let lat = 17; lat <= 42; lat += 0.65) {
    for (let lon = 100; lon <= 132; lon += 0.65) {
      const dbz = computeRadarDbz(lat, lon, hour, model);
      if (dbz >= 41) {
        const j1 = (hash2(lat * 11, lon * 13 + hour) - 0.5) * 0.55;
        const j2 = (hash2(lat * 17 + hour, lon * 7) - 0.5) * 0.55;
        const p = hash2(lat * 23, lon * 29 + hour * 2);
        strikes.push({
          lat: lat + j1,
          lon: lon + j2,
          polarity: p > 0.72 ? '+' : '-',
          intensity: dbz,
        });
      }
    }
  }
  return strikes.slice(0, 140);
}

export interface TyphoonPoint {
  hourOffset: number; // relative to base hour 0
  lat: number;
  lon: number;
  pressure: number;
  maxWind: number;
  category: 'TS' | 'STS' | 'TY' | 'STY';
  catLabel: string;
  r7Km: number;
  r10Km: number;
  coneKm: number;
  isPast: boolean;
  isCurrent: boolean;
}

function classifyTyphoon(wind: number): { category: TyphoonPoint['category']; catLabel: string } {
  if (wind >= 41.5) return { category: 'STY', catLabel: '强台风' };
  if (wind >= 32.7) return { category: 'TY', catLabel: '台风' };
  if (wind >= 24.5) return { category: 'STS', catLabel: '强热带风暴' };
  return { category: 'TS', catLabel: '热带风暴' };
}

export function getTyphoonTrack(currentHour: number, model: NwpModel = 'OBS'): {
  code: string;
  nameCn: string;
  nameEn: string;
  current: TyphoonPoint;
  points: TyphoonPoint[];
} {
  const offsets = [-36, -24, -12, 0, 12, 24, 36, 48, 72];
  const makePt = (h: number): TyphoonPoint => {
    const c = getTyphoonCenter(h, model);
    const cls = classifyTyphoon(c.maxWind);
    const leadFromNow = Math.max(0, h - currentHour);
    return {
      hourOffset: h,
      lat: Math.round(c.lat * 100) / 100,
      lon: Math.round(c.lon * 100) / 100,
      pressure: Math.round(c.pressure),
      maxWind: c.maxWind,
      ...cls,
      r7Km: 260 + Math.round((c.maxWind - 30) * 5),
      r10Km: c.maxWind >= 33 ? 105 + Math.round((c.maxWind - 33) * 3.5) : 0,
      coneKm: leadFromNow === 0 ? 0 : Math.round(65 + leadFromNow * 4.4),
      isPast: h < currentHour,
      isCurrent: h === currentHour,
    };
  };
  const points = offsets.map(makePt);
  const current = { ...makePt(currentHour), isCurrent: true, isPast: false, coneKm: 0 };
  return {
    code: '2502',
    nameCn: '珊瑚',
    nameEn: 'SANVU',
    current,
    points,
  };
}

// Vertical Skew-T / T-lnP sounding profile & thermodynamic instability indices
export function buildSoundingProfile(
  lat: number,
  lon: number,
  hour: number,
  model: NwpModel = 'OBS'
): { levels: SoundingLevel[]; indices: SoundingIndices } {
  const pressures = [1000, 975, 950, 925, 850, 800, 750, 700, 650, 600, 550, 500, 450, 400, 350, 300, 250, 200, 150, 100];
  const levels: SoundingLevel[] = pressures.map((p) => {
    const height = Math.round(computeGeopotentialHeight(lat, lon, hour, p, model));
    const temp = computeTemperature(lat, lon, hour, p, model);
    const rh = computeRelativeHumidity(lat, lon, hour, p, model);
    // Add slight mid-level dry slot or moist boundary layer realism for convective feel
    const midMod = p >= 550 && p <= 700 ? -8 : p >= 900 ? 6 : 0;
    const adjRh = Math.max(10, Math.min(98, rh + midMod));
    const dewpoint = tempRhToDewpoint(temp, adjRh);
    const wind = computeWindUV(lat, lon, hour, p, model);
    return {
      pressure: p,
      height,
      temp: Math.round(temp * 10) / 10,
      dewpoint: Math.round(dewpoint * 10) / 10,
      windDir: Math.round(wind.dir),
      windSpeed: Math.round(wind.speed * 10) / 10,
      rh: Math.round(adjRh),
    };
  });

  const at = (p: number) => levels.find((l) => l.pressure === p) || levels[0];
  const l1000 = at(1000);
  const l850 = at(850);
  const l700 = at(700);
  const l500 = at(500);

  // Espy equation for LCL height & pressure
  const lclHeightM = Math.max(120, 125 * (l1000.temp - l1000.dewpoint));
  const lclPressure = Math.round(1000 * Math.pow(1 - lclHeightM / 44330, 5.255));

  // Simplified surface parcel ascent for CAPE / CIN / Lifted Index
  let cape = 0;
  let cin = 0;
  let parcelT = l1000.temp;
  let parcel500 = l500.temp;
  for (let i = 0; i < levels.length - 1; i++) {
    const cur = levels[i];
    const nxt = levels[i + 1];
    const dz = Math.max(0, nxt.height - cur.height);
    const saturated = cur.pressure <= lclPressure;
    const gammaParcel = saturated ? (parcelT > 0 ? 0.0052 : 0.0068) : 0.0098;
    const nextParcelT = parcelT - gammaParcel * dz;
    const meanEnvK = (cur.temp + nxt.temp) * 0.5 + 273.15;
    const meanParK = (parcelT + nextParcelT) * 0.5 + 273.15;
    const buoy = 9.81 * ((meanParK - meanEnvK) / meanEnvK) * dz;
    if (buoy > 0) cape += buoy;
    else if (cur.pressure > 500) cin += buoy;
    parcelT = nextParcelT;
    if (nxt.pressure === 500) parcel500 = parcelT;
  }

  const liftedIndex = Math.round((l500.temp - parcel500) * 10) / 10;
  const kIndex = Math.round((l850.temp - l500.temp + l850.dewpoint - (l700.temp - l700.dewpoint)) * 10) / 10;
  const showalterIndex = Math.round((liftedIndex + 1.4) * 10) / 10;

  // Freezing (0°C) & -20°C altitudes via linear interpolation
  const findIsoHeight = (targetC: number) => {
    for (let i = 0; i < levels.length - 1; i++) {
      if (levels[i].temp >= targetC && levels[i + 1].temp <= targetC) {
        const f = (levels[i].temp - targetC) / Math.max(0.01, levels[i].temp - levels[i + 1].temp);
        return Math.round(levels[i].height + f * (levels[i + 1].height - levels[i].height));
      }
    }
    return levels[0].temp < targetC ? 0 : 5200;
  };

  // PWAT approximation (mm)
  let pwat = 0;
  for (let i = 0; i < levels.length - 1; i++) {
    const dp = (levels[i].pressure - levels[i + 1].pressure) * 100;
    const e1 = 6.112 * Math.exp((17.67 * levels[i].dewpoint) / (levels[i].dewpoint + 243.5));
    const q1 = (0.622 * e1) / levels[i].pressure;
    pwat += (q1 * dp) / 9.81;
  }

  return {
    levels,
    indices: computeSoundingIndices(levels),
  };
}

// Vertical atmospheric cross-section along transect
export interface CrossSectionData {
  pressures: number[];
  distancesKm: number[];
  coords: [number, number][];
  temp: number[][]; // [pIdx][xIdx]
  theta: number[][]; // potential temp K
  rh: number[][];
  windSpeed: number[][];
  windDir: number[][];
  totalKm: number;
}

export function buildCrossSection(
  start: [number, number],
  end: [number, number],
  hour: number,
  model: NwpModel = 'OBS',
  cols = 28
): CrossSectionData {
  const pressures = [1000, 925, 850, 775, 700, 625, 550, 500, 425, 350, 300, 250, 200];
  const totalKm = Math.round(haversineKm(start, end));
  const coords: [number, number][] = [];
  const distancesKm: number[] = [];

  for (let c = 0; c < cols; c++) {
    const t = c / (cols - 1);
    coords.push([start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t]);
    distancesKm.push(Math.round(totalKm * t));
  }

  const temp: number[][] = [];
  const theta: number[][] = [];
  const rh: number[][] = [];
  const windSpeed: number[][] = [];
  const windDir: number[][] = [];

  for (let r = 0; r < pressures.length; r++) {
    const p = pressures[r];
    temp[r] = [];
    theta[r] = [];
    rh[r] = [];
    windSpeed[r] = [];
    windDir[r] = [];
    for (let c = 0; c < cols; c++) {
      const [lat, lon] = coords[c];
      const tC = computeTemperature(lat, lon, hour, p, model);
      temp[r][c] = tC;
      theta[r][c] = (tC + 273.15) * Math.pow(1000 / p, 0.2854);
      rh[r][c] = computeRelativeHumidity(lat, lon, hour, p, model);
      const w = computeWindUV(lat, lon, hour, p, model);
      windSpeed[r][c] = w.speed;
      windDir[r][c] = w.dir;
    }
  }

  return { pressures, distancesKm, coords, temp, theta, rh, windSpeed, windDir, totalKm };
}

// Geospatial helpers
export function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371.0088;
  const dLat = (b[0] - a[0]) * DEG_TO_RAD;
  const dLon = (b[1] - a[1]) * DEG_TO_RAD;
  const lat1 = a[0] * DEG_TO_RAD;
  const lat2 = b[0] * DEG_TO_RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDeg(a: [number, number], b: [number, number]): number {
  const lat1 = a[0] * DEG_TO_RAD;
  const lat2 = b[0] * DEG_TO_RAD;
  const dLon = (b[1] - a[1]) * DEG_TO_RAD;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (Math.atan2(y, x) * RAD_TO_DEG + 360) % 360;
}

export function polygonAreaKm2(points: [number, number][]): number {
  if (points.length < 3) return 0;
  const R = 6371.0088;
  const avgLat = points.reduce((acc, p) => acc + p[0], 0) / points.length;
  const cosLat = Math.cos(avgLat * DEG_TO_RAD);
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    const x1 = p1[1] * DEG_TO_RAD * R * cosLat;
    const y1 = p1[0] * DEG_TO_RAD * R;
    const x2 = p2[1] * DEG_TO_RAD * R * cosLat;
    const y2 = p2[0] * DEG_TO_RAD * R;
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) * 0.5;
}

// Color ramp interpolation
function lerpStops(t: number, stops: [number, number, number, number][]): [number, number, number] {
  const c = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i++) {
    if (c >= stops[i][0] && c <= stops[i + 1][0]) {
      const f = (c - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
      return [
        Math.round(stops[i][1] + (stops[i + 1][1] - stops[i][1]) * f),
        Math.round(stops[i][2] + (stops[i + 1][2] - stops[i][2]) * f),
        Math.round(stops[i][3] + (stops[i + 1][3] - stops[i][3]) * f),
      ];
    }
  }
  const last = stops[stops.length - 1];
  return [last[1], last[2], last[3]];
}

// Authentic CMA 12-tier Weather Radar Reflectivity color table (dBZ)
export function sampleRadarRGBA(dbz: number): [number, number, number, number] {
  if (dbz < 12) return [0, 0, 0, 0];
  if (dbz < 15) return [64, 157, 241, 110];
  if (dbz < 20) return [0, 172, 164, 165];
  if (dbz < 25) return [192, 192, 254, 185];
  if (dbz < 30) return [122, 114, 238, 200];
  if (dbz < 35) return [30, 208, 70, 215];
  if (dbz < 40) return [0, 144, 0, 225];
  if (dbz < 45) return [255, 240, 0, 235];
  if (dbz < 50) return [231, 160, 0, 242];
  if (dbz < 55) return [255, 90, 0, 248];
  if (dbz < 60) return [225, 0, 20, 252];
  return [214, 0, 255, 255];
}

// FY-4B IR enhanced cloud brightness colors
export function sampleIrRGBA(cloud: number): [number, number, number, number] {
  if (cloud < 0.22) return [0, 0, 0, 0];
  if (cloud < 0.72) {
    const v = Math.round(125 + ((cloud - 0.22) / 0.5) * 120);
    const a = Math.round(((cloud - 0.22) / 0.5) * 205);
    return [v, v + 4 > 255 ? 255 : v + 4, Math.min(255, v + 10), a];
  }
  // Enhanced cold cloud top IR band (-52°C to -78°C)
  const t = (cloud - 0.72) / 0.28;
  const [r, g, b] = lerpStops(t, [
    [0, 56, 189, 248],
    [0.35, 34, 211, 238],
    [0.65, 250, 204, 21],
    [0.85, 239, 68, 68],
    [1, 217, 70, 239],
  ]);
  return [r, g, b, 235];
}

export interface ColorbarSpec {
  title: string;
  unit: string;
  gradient: string;
  ticks: string[];
}

const PALETTE_OVERRIDES: Record<Exclude<PaletteId, 'standard'>, [number, number, number, number][]> = {
  cma: [
    [0, 49, 46, 129],
    [0.16, 37, 99, 235],
    [0.32, 6, 182, 212],
    [0.48, 34, 197, 94],
    [0.64, 234, 179, 8],
    [0.78, 234, 88, 12],
    [0.9, 185, 28, 28],
    [1, 126, 34, 206],
  ],
  viridis: [
    [0, 68, 1, 84],
    [0.25, 59, 82, 139],
    [0.5, 33, 145, 140],
    [0.75, 94, 201, 98],
    [1, 253, 231, 37],
  ],
  rdbu: [
    [0, 30, 58, 138],
    [0.2, 59, 130, 246],
    [0.38, 191, 219, 254],
    [0.5, 248, 250, 252],
    [0.62, 254, 202, 202],
    [0.8, 239, 68, 68],
    [1, 127, 29, 29],
  ],
  turbo: [
    [0, 48, 18, 59],
    [0.18, 70, 98, 215],
    [0.36, 26, 228, 182],
    [0.54, 162, 252, 60],
    [0.72, 250, 186, 57],
    [0.88, 228, 70, 10],
    [1, 122, 4, 3],
  ],
};

function applyPalette(
  defaultStops: [number, number, number, number][],
  palette: PaletteId = 'standard'
): [number, number, number, number][] {
  if (palette === 'standard') return defaultStops;
  return PALETTE_OVERRIDES[palette] ?? defaultStops;
}

const DIV_STOPS: [number, number, number, number][] = [
  [0, 29, 78, 216],
  [0.24, 56, 189, 248],
  [0.44, 148, 163, 184],
  [0.5, 15, 23, 42],
  [0.56, 253, 186, 116],
  [0.76, 249, 115, 22],
  [1, 220, 38, 38],
];

export function getShadedColorRange(
  field: ShadedField,
  level: PressureLevel,
  palette: PaletteId = 'standard',
  accumHours = 3,
  customRange?: { min: number; max: number; title: string; unit: string }
): {
  min: number;
  max: number;
  stops: [number, number, number, number][];
  unit: string;
  title: string;
} {
  const lvlTag = level === 'surface' ? '地面' : `${level}hPa `;
  if (field === 'vorticity') {
    return { min: -10, max: 14, unit: '10⁻⁵s⁻¹', title: `${lvlTag}相对涡度 ζ`, stops: applyPalette(DIV_STOPS, palette) };
  }
  if (field === 'divergence') {
    return { min: -8, max: 8, unit: '10⁻⁵s⁻¹', title: `${lvlTag}水平散度 D`, stops: applyPalette(DIV_STOPS, palette) };
  }
  if (field === 'temp_adv') {
    return { min: -24, max: 24, unit: '10⁻⁵K/s', title: `${lvlTag}温度平流 -V·∇T`, stops: applyPalette(DIV_STOPS, palette) };
  }
  if (field === 'theta_se') {
    const min = level === 'surface' || level === '925' || level === '850' ? 268 : 292;
    const max = level === 'surface' || level === '925' || level === '850' ? 356 : 360;
    return { min, max, unit: 'K', title: `${lvlTag}假相当位温 θse`, stops: applyPalette(PALETTE_OVERRIDES.turbo, palette) };
  }
  if (field === 'specific_humidity') {
    const max = level === '500' ? 6 : level === '700' ? 12 : 22;
    return {
      min: 0,
      max,
      unit: 'g/kg',
      title: `${lvlTag}比湿 q`,
      stops: applyPalette(
        [
          [0, 30, 41, 59],
          [0.25, 14, 116, 144],
          [0.5, 20, 184, 166],
          [0.75, 56, 189, 248],
          [1, 168, 85, 247],
        ],
        palette
      ),
    };
  }
  if (field === 'moisture_flux') {
    const max = level === '500' ? 10 : 28;
    return {
      min: 0,
      max,
      unit: 'g/cm·hPa·s',
      title: `${lvlTag}水汽通量 |Vq/g|`,
      stops: applyPalette(PALETTE_OVERRIDES.viridis, palette),
    };
  }
  if (field === 'moisture_div') {
    return { min: -16, max: 16, unit: '10⁻⁷', title: `${lvlTag}水汽通量散度`, stops: applyPalette(DIV_STOPS, palette) };
  }
  if (field === 'ens_spread') {
    const max = level === 'surface' ? 6 : level === '200' ? 10 : 6;
    return {
      min: 0,
      max,
      unit: level === 'surface' ? 'hPa σ' : 'dagpm σ',
      title: `${lvlTag}多模式集合离散度`,
      stops: applyPalette(
        [
          [0, 15, 23, 42],
          [0.28, 14, 165, 233],
          [0.55, 250, 204, 21],
          [0.8, 249, 115, 22],
          [1, 217, 70, 239],
        ],
        palette
      ),
    };
  }
  if (field === 'ens_prob_cold' || field === 'ens_prob_rain' || field === 'ens_prob_gale') {
    const label =
      field === 'ens_prob_cold'
        ? `${lvlTag}低温超阈值概率`
        : field === 'ens_prob_rain'
          ? '多模式降水概率'
          : `${lvlTag}大风超阈值概率`;
    return {
      min: 0,
      max: 100,
      unit: '%',
      title: label,
      stops: applyPalette(
        [
          [0, 15, 23, 42],
          [0.25, 3, 105, 161],
          [0.5, 16, 185, 129],
          [0.75, 245, 158, 11],
          [1, 220, 38, 38],
        ],
        palette
      ),
    };
  }
  if (field === 'custom_grid' && customRange) {
    return {
      min: customRange.min,
      max: customRange.max === customRange.min ? customRange.min + 1 : customRange.max,
      unit: customRange.unit,
      title: customRange.title,
      stops: applyPalette(PALETTE_OVERRIDES.cma, palette),
    };
  }
  if (field === 'temp') {
    const ranges: Partial<Record<PressureLevel, [number, number]>> = {
      surface: [-28, 34],
      '925': [-28, 26],
      '850': [-30, 22],
      '700': [-36, 12],
      '500': [-46, -2],
      '200': [-72, -40],
    };
    const standard = pressurePlotBounds(level).temperature;
    const [min, max] = ranges[level] ?? [standard - 32, standard + 22];
    return {
      min,
      max,
      unit: '°C',
      title: `${level === 'surface' ? '地面' : `${level}hPa `}气温场`,
      stops: applyPalette(
        [
          [0, 67, 56, 202],
          [0.18, 29, 78, 216],
          [0.34, 14, 165, 233],
          [0.5, 45, 212, 191],
          [0.64, 132, 204, 22],
          [0.78, 250, 204, 21],
          [0.9, 249, 115, 22],
          [1, 220, 38, 38],
        ],
        palette
      ),
    };
  }
  if (field === 'pressure_height' || field === 'ens_mean') {
    const ranges: Partial<Record<PressureLevel, [number, number, string]>> = {
      surface: [988, 1048, 'hPa'],
      '925': [58, 96, 'dagpm'],
      '850': [124, 164, 'dagpm'],
      '700': [268, 322, 'dagpm'],
      '500': [508, 594, 'dagpm'],
      '200': [1088, 1252, 'dagpm'],
    };
    const standard = pressurePlotBounds(level).height;
    const [min, max, unit] = ranges[level] ?? [standard - 100, standard + 100, 'dagpm'];
    return {
      min,
      max,
      unit,
      title:
        field === 'ens_mean'
          ? `${lvlTag}多模式集合平均`
          : level === 'surface'
            ? '海平面气压'
            : `${level}hPa 位势高度`,
      stops: applyPalette(
        [
          [0, 76, 29, 149],
          [0.22, 37, 99, 235],
          [0.45, 6, 182, 212],
          [0.65, 16, 185, 129],
          [0.82, 245, 158, 11],
          [1, 220, 38, 38],
        ],
        palette
      ),
    };
  }
  if (field === 'wind') {
    const max = level === '200' ? 68 : level === '500' ? 46 : level === 'surface' ? 28 : 34;
    return {
      min: 0,
      max,
      unit: 'm/s',
      title: `${level === 'surface' ? '10m ' : `${level}hPa `}全风速`,
      stops: applyPalette(
        [
          [0, 15, 23, 42],
          [0.25, 3, 105, 161],
          [0.48, 20, 184, 166],
          [0.68, 234, 179, 8],
          [0.85, 239, 68, 68],
          [1, 192, 38, 211],
        ],
        palette
      ),
    };
  }
  if (field === 'rh') {
    return {
      min: 15,
      max: 98,
      unit: '%',
      title: `${level === 'surface' ? '地面' : `${level}hPa `}相对湿度`,
      stops: applyPalette(
        [
          [0, 120, 53, 15],
          [0.28, 180, 130, 60],
          [0.48, 100, 116, 139],
          [0.66, 20, 184, 166],
          [0.82, 14, 165, 233],
          [1, 29, 78, 216],
        ],
        palette
      ),
    };
  }
  // precip (scales colorbar dynamically with accumulation window 3/6/12/24/48h)
  const pMax = accumHours >= 48 ? 180 : accumHours >= 24 ? 120 : accumHours >= 12 ? 80 : accumHours >= 6 ? 60 : 40;
  return {
    min: 0,
    max: pMax,
    unit: 'mm',
    title: `${accumHours}小时${accumHours > 3 ? '累计' : ''}降水量`,
    stops: applyPalette(
      [
        [0, 166, 242, 143],
        [0.18, 61, 186, 61],
        [0.38, 97, 184, 255],
        [0.6, 0, 0, 225],
        [0.82, 250, 0, 250],
        [1, 128, 0, 64],
      ],
      palette
    ),
  };
}

export function sampleShadedRGBA(
  val: number,
  field: ShadedField,
  level: PressureLevel,
  palette: PaletteId = 'standard',
  accumHours = 3,
  customRange?: { min: number; max: number; title: string; unit: string }
): [number, number, number, number] {
  if (field === 'none') return [0, 0, 0, 0];
  if (field === 'precip' && val < 0.2) return [0, 0, 0, 0];
  if ((field === 'ens_prob_cold' || field === 'ens_prob_rain' || field === 'ens_prob_gale') && val < 12) {
    return [0, 0, 0, 0];
  }
  if (field === 'ens_spread' && val < 0.25) return [0, 0, 0, 0];
  if ((field === 'vorticity' || field === 'divergence' || field === 'temp_adv' || field === 'moisture_div') && Math.abs(val) < 1.2) {
    return [0, 0, 0, 0];
  }
  if (field === 'wind' && level === '200' && val < 22) return [0, 0, 0, 0];
  const spec = getShadedColorRange(field, level, palette, accumHours, customRange);
  const t = (val - spec.min) / Math.max(0.001, spec.max - spec.min);
  const [r, g, b] = lerpStops(t, spec.stops);
  if (field === 'rh' && val < 55) return [r, g, b, 75];
  return [r, g, b, 212];
}

export function getColorbarSpec(
  field: ShadedField,
  level: PressureLevel,
  palette: PaletteId = 'standard',
  accumHours = 3,
  customRange?: { min: number; max: number; title: string; unit: string }
): ColorbarSpec {
  const spec = getShadedColorRange(field, level, palette, accumHours, customRange);
  const cssStops = spec.stops.map(([p, r, g, b]) => `rgb(${r},${g},${b}) ${Math.round(p * 100)}%`).join(', ');
  const fmt = (n: number) => (Math.abs(n) < 10 && !Number.isInteger(n) ? n.toFixed(1) : String(Math.round(n)));
  const mid = (spec.min + spec.max) / 2;
  const q1 = spec.min + (spec.max - spec.min) * 0.25;
  const q3 = spec.min + (spec.max - spec.min) * 0.75;
  return {
    title: spec.title,
    unit: spec.unit,
    gradient: `linear-gradient(90deg, ${cssStops})`,
    ticks: [fmt(spec.min), fmt(q1), fmt(mid), fmt(q3), fmt(spec.max)],
  };
}

export const RADAR_COLORBAR: ColorbarSpec = {
  title: '雷达组合反射率',
  unit: 'dBZ',
  gradient:
    'linear-gradient(90deg, #409df1 0%, #00aca4 15%, #7a72ee 28%, #1ed046 42%, #009000 54%, #fff000 66%, #e7a000 76%, #ff5a00 86%, #e10014 93%, #d600ff 100%)',
  ticks: ['15', '25', '35', '45', '55', '65+'],
};

export function windDirToCompass(deg: number): string {
  const dirs = ['北', '东北偏北', '东北', '东北偏东', '东', '东南偏东', '东南', '东南偏南', '南', '西南偏南', '西南', '西南偏西', '西', '西北偏西', '西北', '西北偏北'];
  return dirs[Math.round(((deg % 360) / 22.5)) % 16];
}

export function windMsToBeaufort(ms: number): number {
  const thresholds = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7, 37.0, 41.5, 46.2, 51.0];
  let b = 0;
  for (const t of thresholds) {
    if (ms >= t) b++;
  }
  return b;
}

// Decode WMO 4677 weather_code (used by Open-Meteo real-time streams) into Chinese label + simplified glyph code
export function decodeWmoWeather(code: number): { label: string; glyphCode: number; visKm: number } {
  const c = Math.round(code || 0);
  if (c === 0) return { label: '晴', glyphCode: 0, visKm: 20 };
  if (c === 1) return { label: '少云', glyphCode: 1, visKm: 18 };
  if (c === 2) return { label: '多云', glyphCode: 2, visKm: 16 };
  if (c === 3) return { label: '阴', glyphCode: 3, visKm: 13 };
  if (c === 45) return { label: '大雾', glyphCode: 45, visKm: 1.2 };
  if (c === 48) return { label: '冻雾', glyphCode: 45, visKm: 0.9 };
  if (c === 51 || c === 53) return { label: '毛毛雨', glyphCode: 51, visKm: 8.5 };
  if (c === 55 || c === 56 || c === 57) return { label: '冻毛雨', glyphCode: 51, visKm: 6.5 };
  if (c === 61) return { label: '小雨', glyphCode: 51, visKm: 9.5 };
  if (c === 63) return { label: '中雨', glyphCode: 61, visKm: 6.5 };
  if (c === 65) return { label: '大雨', glyphCode: 63, visKm: 4.2 };
  if (c === 66 || c === 67) return { label: '冻雨', glyphCode: 61, visKm: 5.5 };
  if (c === 71 || c === 77) return { label: '小雪', glyphCode: 71, visKm: 6.5 };
  if (c === 73) return { label: '中雪', glyphCode: 73, visKm: 3.8 };
  if (c === 75) return { label: '大雪', glyphCode: 73, visKm: 1.8 };
  if (c === 80) return { label: '阵雨', glyphCode: 51, visKm: 10 };
  if (c === 81 || c === 82) return { label: '强阵雨', glyphCode: 63, visKm: 4.8 };
  if (c === 85 || c === 86) return { label: '阵雪', glyphCode: 70, visKm: 4.5 };
  if (c === 95) return { label: '雷阵雨', glyphCode: 95, visKm: 4.0 };
  if (c === 96 || c === 99) return { label: '冰雹雷暴', glyphCode: 95, visKm: 2.5 };
  return { label: '多云', glyphCode: 2, visKm: 14 };
}

export function precip3hToDbz(mm3h: number): number {
  if (mm3h < 0.15) return 0;
  const rMmHr = mm3h / 1.45;
  const z = 200 * Math.pow(Math.max(0.05, rMmHr), 1.6);
  const dbz = 10 * Math.log10(z);
  return Math.max(0, Math.min(66, Math.round(dbz * 10) / 10));
}

export function findLiveTimeIndex(times: string[] | undefined, forecastHour: number): number {
  if (!times || times.length === 0) return 0;
  const idx = Math.round(forecastHour / 3);
  return Math.max(0, Math.min(times.length - 1, idx));
}

function bilinearSampleFlat(
  arr: number[] | undefined,
  lats: number[],
  lons: number[],
  lat: number,
  lon: number
): number {
  if (!arr || arr.length === 0 || lats.length < 2 || lons.length < 2) return 0;
  const rows = lats.length;
  const cols = lons.length;
  const latMin = lats[0];
  const latMax = lats[rows - 1];
  const lonMin = lons[0];
  const lonMax = lons[cols - 1];
  const fr = Math.max(0, Math.min(rows - 1.0001, ((lat - latMin) / (latMax - latMin)) * (rows - 1)));
  const fc = Math.max(0, Math.min(cols - 1.0001, ((lon - lonMin) / (lonMax - lonMin)) * (cols - 1)));
  const r0 = Math.floor(fr);
  const c0 = Math.floor(fc);
  const r1 = Math.min(rows - 1, r0 + 1);
  const c1 = Math.min(cols - 1, c0 + 1);
  const dr = fr - r0;
  const dc = fc - c0;
  const v00 = arr[r0 * cols + c0] ?? 0;
  const v10 = arr[r0 * cols + c1] ?? v00;
  const v01 = arr[r1 * cols + c0] ?? v00;
  const v11 = arr[r1 * cols + c1] ?? v00;
  return (v00 * (1 - dc) + v10 * dc) * (1 - dr) + (v01 * (1 - dc) + v11 * dc) * dr;
}

export interface LiveGridSample {
  primary: number;
  temp: number;
  rh: number;
  u: number;
  v: number;
  windSpeed: number;
  windDir: number;
  cloud: number; // 0..1
  precip: number; // mm/3h
}

export function sampleLiveGridAt(
  grid: LiveGridPayload,
  timeIdx: number,
  lat: number,
  lon: number
): LiveGridSample {
  const ti = Math.max(0, Math.min(grid.times.length - 1, timeIdx));
  const { lats, lons } = grid;
  const primary = bilinearSampleFlat(grid.primary[ti], lats, lons, lat, lon);
  const temp = bilinearSampleFlat(grid.temp[ti], lats, lons, lat, lon);
  const rh = bilinearSampleFlat(grid.rh[ti], lats, lons, lat, lon);

  // Vector-safe bilinear interpolation for wind (prevents 359° -> 1° wrapping artifacts)
  const rows = lats.length;
  const cols = lons.length;
  const fr = Math.max(0, Math.min(rows - 1.0001, ((lat - lats[0]) / (lats[rows - 1] - lats[0])) * (rows - 1)));
  const fc = Math.max(0, Math.min(cols - 1.0001, ((lon - lons[0]) / (lons[cols - 1] - lons[0])) * (cols - 1)));
  const r0 = Math.floor(fr);
  const c0 = Math.floor(fc);
  const r1 = Math.min(rows - 1, r0 + 1);
  const c1 = Math.min(cols - 1, c0 + 1);
  const dr = fr - r0;
  const dc = fc - c0;
  const wsArr = grid.windSpeed[ti];
  const wdArr = grid.windDir[ti];
  const uv = (idx: number): [number, number] => {
    const sp = wsArr?.[idx] ?? 0;
    const rad = (wdArr?.[idx] ?? 0) * DEG_TO_RAD;
    return [-sp * Math.sin(rad), -sp * Math.cos(rad)];
  };
  const [u00, v00] = uv(r0 * cols + c0);
  const [u10, v10] = uv(r0 * cols + c1);
  const [u01, v01] = uv(r1 * cols + c0);
  const [u11, v11] = uv(r1 * cols + c1);
  const u = (u00 * (1 - dc) + u10 * dc) * (1 - dr) + (u01 * (1 - dc) + u11 * dc) * dr;
  const v = (v00 * (1 - dc) + v10 * dc) * (1 - dr) + (v01 * (1 - dc) + v11 * dc) * dr;
  const windSpeed = Math.hypot(u, v);
  const windDir = (Math.atan2(-u, -v) * RAD_TO_DEG + 360) % 360;

  const cloudPct = grid.cloud?.[ti] ? bilinearSampleFlat(grid.cloud[ti], lats, lons, lat, lon) : 0;
  const precip = grid.precip?.[ti] ? Math.max(0, bilinearSampleFlat(grid.precip[ti], lats, lons, lat, lon)) : 0;

  return { primary, temp, rh, u, v, windSpeed, windDir, cloud: Math.max(0, Math.min(1, cloudPct / 100)), precip };
}

export function sampleLiveCursorTelemetry(
  lat: number,
  lon: number,
  timeIdx: number,
  level: PressureLevel,
  grid: LiveGridPayload,
  surfaceGrid?: LiveGridPayload | null
): CursorTelemetry {
  const cur = sampleLiveGridAt(grid, timeIdx, lat, lon);
  const sfc = level === 'surface' ? cur : surfaceGrid ? sampleLiveGridAt(surfaceGrid, timeIdx, lat, lon) : null;
  const mslp = level === 'surface' ? cur.primary : sfc?.primary ?? 1013.2;
  const levelHeight = level === 'surface' ? cur.primary : cur.primary * 10; // gpm
  const precip3h = Math.round((level === 'surface' ? cur.precip : sfc?.precip ?? 0) * 10) / 10;
  const radarDbz = precip3hToDbz(precip3h);

  return {
    lat,
    lon,
    mslp: Math.round(mslp * 10) / 10,
    height500: level === '500' ? Math.round(cur.primary * 10) : 5600,
    levelHeight: Math.round(levelHeight * 10) / 10,
    temp: Math.round(cur.temp * 10) / 10,
    rh: Math.round(cur.rh),
    windDir: Math.round(cur.windDir),
    windSpeed: Math.round(cur.windSpeed * 10) / 10,
    radarDbz,
    precip3h,
  };
}

export function buildLiveStationObservations(
  stationList: StationRecord[],
  payload: LiveStationsPayload,
  timeIdx: number,
  level: PressureLevel
): StationObservation[] {
  if (level !== 'surface' && !STATION_PRESSURE_IDS.some(id => id === level)) return [];
  const maxIdx = Math.max(0, payload.times.length - 1);
  const ti = Math.max(0, Math.min(maxIdx, timeIdx));
  const prevIdx = Math.max(0, ti - 1);

  return stationList.map((st) => {
    const s = payload.stations[st.id];
    if (!s) {
      return {
        ...st,
        temperature: 0,
        dewpoint: 0,
        rh: 50,
        pressure: 1013.2,
        pressureTendency: 0,
        windDirection: 0,
        windSpeed: 0,
        visibility: 15,
        cloudCover: 0,
        weather: '缺测',
        weatherCode: 0,
        precipitation3h: 0,
        levelHeight: 5600,
        levelTemp: 0,
        levelDewpoint: 0,
        levelRh: 50,
        levelWindDir: 0,
        levelWindSpeed: 0,
      };
    }

    const t2m = s.t2m[ti] ?? 0;
    const rh2m = s.rh2m[ti] ?? 50;
    const td2m = s.td2m[ti] ?? tempRhToDewpoint(t2m, rh2m);
    const mslp = s.mslp[ti] ?? 1013.2;
    const prevMslp = ti > 0 ? (s.mslp[prevIdx] ?? mslp) : (s.mslp[Math.min(maxIdx, 1)] !== undefined ? mslp - (s.mslp[1] - mslp) : mslp);
    const ws10 = s.ws10[ti] ?? 0;
    const wd10 = s.wd10[ti] ?? 0;
    const cloudPct = s.cloud[ti] ?? 0;
    const precip3h = Math.max(0, s.precip[ti] ?? 0);
    const decoded = decodeWmoWeather(s.wmo[ti] ?? 0);

    const upper = level !== 'surface' ? s.levels[level] : null;
    const lvlH = upper ? (upper.h[ti] ?? 0) : mslp;
    const lvlT = upper ? (upper.t[ti] ?? t2m) : t2m;
    const lvlRh = upper ? (upper.rh[ti] ?? rh2m) : rh2m;
    const lvlTd = upper ? tempRhToDewpoint(lvlT, lvlRh) : td2m;
    const lvlWs = upper ? (upper.ws[ti] ?? ws10) : ws10;
    const lvlWd = upper ? (upper.wd[ti] ?? wd10) : wd10;

    return {
      ...st,
      temperature: Math.round(t2m * 10) / 10,
      dewpoint: Math.round(td2m * 10) / 10,
      rh: Math.round(rh2m),
      pressure: Math.round(mslp * 10) / 10,
      pressureTendency: Math.round((mslp - prevMslp) * 10) / 10,
      windDirection: Math.round(wd10),
      windSpeed: Math.round(ws10 * 10) / 10,
      visibility: decoded.visKm,
      cloudCover: Math.min(8, Math.max(0, Math.round((cloudPct / 100) * 8))),
      weather: decoded.label,
      weatherCode: decoded.glyphCode,
      precipitation3h: Math.round(precip3h * 10) / 10,
      levelHeight: Math.round(lvlH),
      levelTemp: Math.round(lvlT * 10) / 10,
      levelDewpoint: Math.round(lvlTd * 10) / 10,
      levelRh: Math.round(lvlRh),
      levelWindDir: Math.round(lvlWd),
      levelWindSpeed: Math.round(lvlWs * 10) / 10,
    };
  });
}

export function buildLiveStationMeteogram(
  payload: LiveStationsPayload,
  stationId: string
): MeteogramPoint[] {
  const s = payload.stations[stationId];
  if (!s) return [];
  return payload.times.map((_, i) => ({
    hour: i * 3,
    temp: Math.round((s.t2m[i] ?? 0) * 10) / 10,
    dewpoint: Math.round((s.td2m[i] ?? 0) * 10) / 10,
    pressure: Math.round((s.mslp[i] ?? 1013.2) * 10) / 10,
    windSpeed: Math.round((s.ws10[i] ?? 0) * 10) / 10,
    windDir: Math.round(s.wd10[i] ?? 0),
    precip3h: Math.round(Math.max(0, s.precip[i] ?? 0) * 10) / 10,
    rh: Math.round(s.rh2m[i] ?? 50),
  }));
}

// Compute convective instability indices from any vertical SoundingLevel[] (sorted surface -> top)
export function computeSoundingIndices(levels: SoundingLevel[]): SoundingIndices {
  if (levels.length === 0) {
    return { cape: 0, cin: 0, liftedIndex: 0, kIndex: 0, showalterIndex: 0, pwat: 0, freezingLevel: 0, minus20Level: 0, lclPressure: 950 };
  }
  const at = (p: number) =>
    levels.reduce((best, cur) => (Math.abs(cur.pressure - p) < Math.abs(best.pressure - p) ? cur : best), levels[0]);
  const l1000 = at(1000);
  const l850 = at(850);
  const l700 = at(700);
  const l500 = at(500);

  const lclHeightM = Math.max(120, 125 * Math.max(0, l1000.temp - l1000.dewpoint));
  const lclPressure = Math.round(l1000.pressure * Math.pow(Math.max(0.2, 1 - lclHeightM / 44330), 5.255));

  let cape = 0;
  let cin = 0;
  let parcelT = l1000.temp;
  let parcel500 = l500.temp;
  for (let i = 0; i < levels.length - 1; i++) {
    const cur = levels[i];
    const nxt = levels[i + 1];
    const dz = Math.max(0, nxt.height - cur.height);
    const saturated = cur.pressure <= lclPressure;
    const gammaParcel = saturated ? (parcelT > 0 ? 0.0052 : 0.0068) : 0.0098;
    const nextParcelT = parcelT - gammaParcel * dz;
    const meanEnvK = (cur.temp + nxt.temp) * 0.5 + 273.15;
    const meanParK = (parcelT + nextParcelT) * 0.5 + 273.15;
    const buoy = 9.81 * ((meanParK - meanEnvK) / meanEnvK) * dz;
    if (buoy > 0) cape += buoy;
    else if (cur.pressure > 500) cin += buoy;
    parcelT = nextParcelT;
    if (nxt.pressure === l500.pressure) parcel500 = parcelT;
  }

  const liftedIndex = Math.round((l500.temp - parcel500) * 10) / 10;
  const kIndex = Math.round((l850.temp - l500.temp + l850.dewpoint - (l700.temp - l700.dewpoint)) * 10) / 10;
  const showalterIndex = Math.round((liftedIndex + 1.4) * 10) / 10;

  const findIsoHeight = (targetC: number) => {
    for (let i = 0; i < levels.length - 1; i++) {
      if (levels[i].temp >= targetC && levels[i + 1].temp <= targetC) {
        const f = (levels[i].temp - targetC) / Math.max(0.01, levels[i].temp - levels[i + 1].temp);
        return Math.round(levels[i].height + f * (levels[i + 1].height - levels[i].height));
      }
    }
    return levels[0].temp < targetC ? 0 : 5200;
  };

  let pwat = 0;
  for (let i = 0; i < levels.length - 1; i++) {
    const dp = Math.max(0, levels[i].pressure - levels[i + 1].pressure) * 100;
    const e1 = 6.112 * Math.exp((17.67 * levels[i].dewpoint) / (levels[i].dewpoint + 243.5));
    const q1 = (0.622 * e1) / Math.max(100, levels[i].pressure);
    pwat += (q1 * dp) / 9.81;
  }

  const bulkShear = (pLow: number, pHigh: number) => {
    const lo = at(pLow);
    const hi = at(pHigh);
    const u1 = -lo.windSpeed * Math.sin(lo.windDir * DEG_TO_RAD);
    const v1 = -lo.windSpeed * Math.cos(lo.windDir * DEG_TO_RAD);
    const u2 = -hi.windSpeed * Math.sin(hi.windDir * DEG_TO_RAD);
    const v2 = -hi.windSpeed * Math.cos(hi.windDir * DEG_TO_RAD);
    return Math.round(Math.hypot(u2 - u1, v2 - v1) * 10) / 10;
  };

  return {
    cape: Math.round(cape),
    cin: Math.round(cin),
    liftedIndex,
    kIndex,
    showalterIndex,
    pwat: Math.round(pwat * 10) / 10,
    freezingLevel: findIsoHeight(0),
    minus20Level: findIsoHeight(-20),
    lclPressure,
    shear01: bulkShear(1000, 900),
    shear06: bulkShear(1000, 500),
    dt850500: Math.round((l850.temp - l500.temp) * 10) / 10,
  };
}
