import {
  ConvectiveIndices,
  LayerComparisonRow,
  SoundingLevel,
  VerificationSummary,
} from '../types/sounding';

const RD = 287.05; // J/(kg·K)
const CP = 1004.0; // J/(kg·K)
const EPSILON = 0.622; // Rd / Rv
const G = 9.80665; // m/s²
const KELVIN = 273.15;

/** Saturation vapor pressure (hPa) from temperature T (°C) - Bolton (1980) */
export function satVaporPressure(tempC: number): number {
  return 6.112 * Math.exp((17.67 * tempC) / (tempC + 243.5));
}

/** Mixing ratio (kg/kg) from pressure (hPa) and temperature/dewpoint (°C) */
export function mixingRatio(pressureHpa: number, tempC: number): number {
  const e = satVaporPressure(tempC);
  const denom = Math.max(pressureHpa - e, 0.1);
  return (EPSILON * e) / denom;
}

/** Mixing ratio in g/kg */
export function mixingRatioGkg(pressureHpa: number, tempC: number): number {
  return mixingRatio(pressureHpa, tempC) * 1000;
}

/** Temperature (°C) from saturation mixing ratio (g/kg) and pressure (hPa) */
export function tempFromMixingRatio(pressureHpa: number, wGkg: number): number {
  const w = wGkg / 1000;
  const e = (w * pressureHpa) / (EPSILON + w);
  const lnVal = Math.log(Math.max(e, 0.001) / 6.112);
  return (243.5 * lnVal) / (17.67 - lnVal);
}

/** Relative Humidity (%) from T (°C) and Td (°C) */
export function calcRH(tempC: number, dewpointC: number): number {
  const es = satVaporPressure(tempC);
  const e = satVaporPressure(Math.min(dewpointC, tempC));
  return Math.max(1, Math.min(100, (e / es) * 100));
}

/** Virtual temperature (°C) */
export function virtualTemp(pressureHpa: number, tempC: number, dewpointC: number): number {
  const w = mixingRatio(pressureHpa, dewpointC);
  const tk = tempC + KELVIN;
  return tk * (1 + 0.61 * w) - KELVIN;
}

/** Dry adiabat: Temperature (°C) at pressure p (hPa) for potential temperature thetaC (°C) */
export function dryAdiabatTemp(thetaC: number, pressureHpa: number): number {
  const thetaK = thetaC + KELVIN;
  return thetaK * Math.pow(pressureHpa / 1000, RD / CP) - KELVIN;
}

/** Latent heat of vaporization (J/kg) */
function latentHeat(tempC: number): number {
  return (2501 - 2.37 * tempC) * 1000;
}

/** Moist pseudoadiabatic lapse rate dT/dp (K / hPa) */
function moistDtdp(pressureHpa: number, tempC: number): number {
  const tk = tempC + KELVIN;
  const rs = mixingRatio(pressureHpa, tempC);
  const lv = latentHeat(tempC);
  const num = (RD * tk) / pressureHpa + (lv * rs) / pressureHpa;
  const denom = CP + (lv * lv * rs * EPSILON) / (RD * tk * tk);
  return num / denom;
}

/** Step saturated parcel from pStart to pEnd (ascending if pEnd < pStart, descending if pEnd > pStart) */
export function stepMoistAdiabat(
  pStart: number,
  tStartC: number,
  pEnd: number,
  stepHpa = 5
): number {
  if (pStart === pEnd) return tStartC;
  let p = pStart;
  let t = tStartC;
  const steps = Math.max(1, Math.ceil(Math.abs(pEnd - pStart) / stepHpa));
  const dp = (pEnd - pStart) / steps;

  for (let i = 0; i < steps; i++) {
    const k1 = moistDtdp(p, t);
    const k2 = moistDtdp(p + 0.5 * dp, t + 0.5 * dp * k1);
    const k3 = moistDtdp(p + 0.5 * dp, t + 0.5 * dp * k2);
    const k4 = moistDtdp(p + dp, t + dp * k3);
    t += (dp / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    p += dp;
  }
  return t;
}

/** Generate points along a moist adiabat referenced to thetaW (°C) at 1000 hPa */
export function generateMoistAdiabatCurve(
  thetaW1000: number,
  pBottom = 1050,
  pTop = 100,
  step = 20
): { pressure: number; temp: number }[] {
  const pts: { pressure: number; temp: number }[] = [];
  // First step from 1000 to pBottom if needed
  const tBottom = stepMoistAdiabat(1000, thetaW1000, pBottom, 5);
  let p = pBottom;
  let t = tBottom;
  pts.push({ pressure: p, temp: t });
  while (p > pTop) {
    const nextP = Math.max(pTop, p - step);
    t = stepMoistAdiabat(p, t, nextP, 5);
    p = nextP;
    pts.push({ pressure: p, temp: t });
  }
  return pts;
}

/** Convert wind direction (deg from) and speed (m/s) to u, v components (m/s) */
export function windToUV(dirDeg: number, speed: number): { u: number; v: number } {
  const rad = (dirDeg * Math.PI) / 180;
  return {
    u: -speed * Math.sin(rad),
    v: -speed * Math.cos(rad),
  };
}

/** Convert u, v components (m/s) to meteorological wind direction (deg) and speed (m/s) */
export function uvToWind(u: number, v: number): { dir: number; speed: number } {
  const speed = Math.hypot(u, v);
  if (speed < 0.01) return { dir: 0, speed: 0 };
  let dir = (Math.atan2(-u, -v) * 180) / Math.PI;
  if (dir < 0) dir += 360;
  return { dir, speed };
}

/** Interpolate SoundingLevel at any target pressure using log-p linear interpolation */
export function interpolateAtPressure(
  levels: SoundingLevel[],
  targetP: number
): SoundingLevel {
  const sorted = [...levels].sort((a, b) => b.pressure - a.pressure); // surface (high p) -> top (low p)
  if (targetP >= sorted[0].pressure) return sorted[0];
  if (targetP <= sorted[sorted.length - 1].pressure) return sorted[sorted.length - 1];

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (targetP <= a.pressure && targetP >= b.pressure) {
      const logA = Math.log(a.pressure);
      const logB = Math.log(b.pressure);
      const logT = Math.log(targetP);
      const f = (logT - logA) / (logB - logA);

      const uvA = windToUV(a.windDir, a.windSpeed);
      const uvB = windToUV(b.windDir, b.windSpeed);
      const u = uvA.u + f * (uvB.u - uvA.u);
      const v = uvA.v + f * (uvB.v - uvA.v);
      const wind = uvToWind(u, v);

      return {
        pressure: targetP,
        height: a.height + f * (b.height - a.height),
        temp: a.temp + f * (b.temp - a.temp),
        dewpoint: a.dewpoint + f * (b.dewpoint - a.dewpoint),
        windDir: wind.dir,
        windSpeed: wind.speed,
      };
    }
  }
  return sorted[0];
}

/** Interpolate SoundingLevel at target height AGL (m) */
export function interpolateAtHeight(
  levels: SoundingLevel[],
  targetHeightAgl: number
): SoundingLevel {
  const sorted = [...levels].sort((a, b) => a.height - b.height);
  const sfcH = sorted[0].height;
  const targetAbsH = sfcH + targetHeightAgl;
  if (targetAbsH <= sorted[0].height) return sorted[0];
  if (targetAbsH >= sorted[sorted.length - 1].height) return sorted[sorted.length - 1];

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (targetAbsH >= a.height && targetAbsH <= b.height) {
      const f = (targetAbsH - a.height) / Math.max(b.height - a.height, 0.1);
      const uvA = windToUV(a.windDir, a.windSpeed);
      const uvB = windToUV(b.windDir, b.windSpeed);
      const wind = uvToWind(uvA.u + f * (uvB.u - uvA.u), uvA.v + f * (uvB.v - uvA.v));
      return {
        pressure: Math.exp(Math.log(a.pressure) + f * (Math.log(b.pressure) - Math.log(a.pressure))),
        height: targetAbsH,
        temp: a.temp + f * (b.temp - a.temp),
        dewpoint: a.dewpoint + f * (b.dewpoint - a.dewpoint),
        windDir: wind.dir,
        windSpeed: wind.speed,
      };
    }
  }
  return sorted[0];
}

/** Compute Bunkers Right-Moving Storm Motion (u, v in m/s) */
export function computeBunkersMotion(levels: SoundingLevel[]): {
  right: { u: number; v: number };
  left: { u: number; v: number };
  mean06: { u: number; v: number };
} {
  // Mean wind 0-6 km sampled every 500m
  let sumU = 0;
  let sumV = 0;
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const lvl = interpolateAtHeight(levels, (i * 6000) / steps);
    const uv = windToUV(lvl.windDir, lvl.windSpeed);
    sumU += uv.u;
    sumV += uv.v;
  }
  const meanU = sumU / (steps + 1);
  const meanV = sumV / (steps + 1);

  // 0-500m mean wind & 5.5-6.0km mean wind
  const low0 = interpolateAtHeight(levels, 0);
  const low500 = interpolateAtHeight(levels, 500);
  const uv0 = windToUV(low0.windDir, low0.windSpeed);
  const uv500 = windToUV(low500.windDir, low500.windSpeed);
  const uLow = 0.5 * (uv0.u + uv500.u);
  const vLow = 0.5 * (uv0.v + uv500.v);

  const high55 = interpolateAtHeight(levels, 5500);
  const high60 = interpolateAtHeight(levels, 6000);
  const uv55 = windToUV(high55.windDir, high55.windSpeed);
  const uv60 = windToUV(high60.windDir, high60.windSpeed);
  const uHigh = 0.5 * (uv55.u + uv60.u);
  const vHigh = 0.5 * (uv55.v + uv60.v);

  const du = uHigh - uLow;
  const dv = vHigh - vLow;
  const shearMag = Math.max(Math.hypot(du, dv), 0.1);
  const D = 7.5; // m/s deviation

  // Cross product k x shear = (-dv, du) -> right is (dv, -du)
  const rightU = meanU + (D * dv) / shearMag;
  const rightV = meanV - (D * du) / shearMag;
  const leftU = meanU - (D * dv) / shearMag;
  const leftV = meanV + (D * du) / shearMag;

  return {
    right: { u: rightU, v: rightV },
    left: { u: leftU, v: leftV },
    mean06: { u: meanU, v: meanV },
  };
}

/** Compute SRH (m²/s²) from 0 to topHeightAgl (m) relative to storm motion */
function computeSRH(
  levels: SoundingLevel[],
  topHeightAgl: number,
  stormU: number,
  stormV: number
): number {
  const n = Math.max(10, Math.round(topHeightAgl / 100));
  let srh = 0;
  let prev = interpolateAtHeight(levels, 0);
  let prevUV = windToUV(prev.windDir, prev.windSpeed);

  for (let i = 1; i <= n; i++) {
    const curr = interpolateAtHeight(levels, (i * topHeightAgl) / n);
    const currUV = windToUV(curr.windDir, curr.windSpeed);
    const su1 = prevUV.u - stormU;
    const sv1 = prevUV.v - stormV;
    const su2 = currUV.u - stormU;
    const sv2 = currUV.v - stormV;
    // SRH increment: (u2*v1 - u1*v2) = -(su1*sv2 - su2*sv1)
    srh += su2 * sv1 - su1 * sv2;
    prev = curr;
    prevUV = currUV;
  }
  return srh;
}

/** Compute full convective indices and parcel ascent curve (using lowest 50 hPa mixed layer parcel for robustness) */
export function computeConvectiveIndices(levels: SoundingLevel[]): ConvectiveIndices {
  const sorted = [...levels].sort((a, b) => b.pressure - a.pressure);
  const sfc = sorted[0];

  // Mixed-layer (lowest 50 hPa) parcel properties for stable realistic CAPE/CIN
  let sumTheta = 0;
  let sumW = 0;
  const mlSamples = 6;
  for (let i = 0; i < mlSamples; i++) {
    const p = sfc.pressure - (i * 50) / (mlSamples - 1);
    const lvl = interpolateAtPressure(sorted, p);
    const theta = (lvl.temp + KELVIN) * Math.pow(1000 / p, RD / CP);
    sumTheta += theta;
    sumW += mixingRatioGkg(p, lvl.dewpoint);
  }
  const mlThetaK = sumTheta / mlSamples;
  const mlW = sumW / mlSamples;
  const parcelStartT = mlThetaK * Math.pow(sfc.pressure / 1000, RD / CP) - KELVIN;

  // Find LCL by stepping up 2 hPa at a time until dry adiabat meets mixing ratio line
  let lclP = sfc.pressure;
  let lclT = parcelStartT;
  for (let p = sfc.pressure; p >= 200; p -= 2) {
    const tDry = mlThetaK * Math.pow(p / 1000, RD / CP) - KELVIN;
    const tdIso = tempFromMixingRatio(p, mlW);
    if (tDry <= tdIso) {
      lclP = p;
      lclT = tDry;
      break;
    }
  }
  const lclLevel = interpolateAtPressure(sorted, lclP);
  const lclHeight = Math.max(0, lclLevel.height - sfc.height);

  // Build parcel curve from surface to 100 hPa at 10 hPa resolution
  const parcelCurve: { pressure: number; temp: number }[] = [];
  let pCurr = lclP;
  let tCurr = lclT;

  for (let p = sfc.pressure; p >= 100; p -= 10) {
    if (p >= lclP) {
      const tDry = mlThetaK * Math.pow(p / 1000, RD / CP) - KELVIN;
      parcelCurve.push({ pressure: p, temp: tDry });
    } else {
      const tMoist = stepMoistAdiabat(pCurr, tCurr, p, 2);
      pCurr = p;
      tCurr = tMoist;
      parcelCurve.push({ pressure: p, temp: tMoist });
    }
  }

  // Integrate CAPE and CIN with virtual temperature correction
  let cape = 0;
  let cin = 0;
  let lfcPressure: number | null = null;
  let elPressure: number | null = null;

  for (let i = 0; i < parcelCurve.length - 1; i++) {
    const p1 = parcelCurve[i].pressure;
    const p2 = parcelCurve[i + 1].pressure;
    const pMid = 0.5 * (p1 + p2);
    const tParcelMid = 0.5 * (parcelCurve[i].temp + parcelCurve[i + 1].temp);
    const tdParcelMid = pMid >= lclP ? tempFromMixingRatio(pMid, mlW) : tParcelMid;
    const tvParcel = virtualTemp(pMid, tParcelMid, tdParcelMid) + KELVIN;

    const envMid = interpolateAtPressure(sorted, pMid);
    const tvEnv = virtualTemp(pMid, envMid.temp, envMid.dewpoint) + KELVIN;

    const dLnP = Math.log(p1 / p2);
    const buoyancy = RD * (tvParcel - tvEnv) * dLnP;

    if (buoyancy > 0) {
      cape += buoyancy;
      if (lfcPressure === null && pMid <= lclP + 20) {
        lfcPressure = pMid;
      }
      elPressure = pMid;
    } else if (lfcPressure === null && pMid >= 350) {
      cin += Math.abs(buoyancy);
    }
  }

  // Standard indices: K, SI, LI, PWAT
  const lvl850 = interpolateAtPressure(sorted, 850);
  const lvl700 = interpolateAtPressure(sorted, 700);
  const lvl500 = interpolateAtPressure(sorted, 500);

  const kIndex =
    lvl850.temp - lvl500.temp + lvl850.dewpoint - (lvl700.temp - lvl700.dewpoint);

  // Showalter Index: lift 850 hPa parcel to 500 hPa
  const w850 = mixingRatioGkg(850, lvl850.dewpoint);
  let siLclP = 850;
  let siLclT = lvl850.temp;
  const theta850 = (lvl850.temp + KELVIN) * Math.pow(1000 / 850, RD / CP);
  for (let p = 850; p >= 500; p -= 2) {
    const tDry = theta850 * Math.pow(p / 1000, RD / CP) - KELVIN;
    const tdIso = tempFromMixingRatio(p, w850);
    if (tDry <= tdIso) {
      siLclP = p;
      siLclT = tDry;
      break;
    }
    if (p <= 502) {
      siLclP = 500;
      siLclT = tDry;
    }
  }
  const tParcel850at500 =
    siLclP > 500 ? stepMoistAdiabat(siLclP, siLclT, 500, 5) : siLclT;
  const siIndex = lvl500.temp - tParcel850at500;

  // Lifted Index (500 hPa env - ML parcel at 500 hPa)
  const parcel500 = parcelCurve.find((pt) => Math.abs(pt.pressure - 500) <= 5)?.temp ?? tParcel850at500;
  const liIndex = lvl500.temp - parcel500;

  // PWAT (mm): (1 / g) * integral q dp (with p in Pa -> 100 * dp in hPa / g)
  let pwat = 0;
  for (let p = sfc.pressure; p > 200; p -= 10) {
    const pNext = Math.max(200, p - 10);
    const l1 = interpolateAtPressure(sorted, p);
    const l2 = interpolateAtPressure(sorted, pNext);
    const q1 = mixingRatio(p, l1.dewpoint);
    const q2 = mixingRatio(pNext, l2.dewpoint);
    const qMid = 0.5 * (q1 + q2);
    pwat += (qMid * (p - pNext) * 100) / G;
  }

  // Bulk Vertical Wind Shear (0-1, 0-3, 0-6 km)
  const calcShear = (topH: number) => {
    const bot = interpolateAtHeight(sorted, 0);
    const top = interpolateAtHeight(sorted, topH);
    const uvBot = windToUV(bot.windDir, bot.windSpeed);
    const uvTop = windToUV(top.windDir, top.windSpeed);
    return Math.hypot(uvTop.u - uvBot.u, uvTop.v - uvBot.v);
  };

  const bunkers = computeBunkersMotion(sorted);
  const srh01 = computeSRH(sorted, 1000, bunkers.right.u, bunkers.right.v);
  const srh03 = computeSRH(sorted, 3000, bunkers.right.u, bunkers.right.v);

  return {
    cape: Math.round(cape),
    cin: Math.round(cin),
    lclPressure: Math.round(lclP),
    lclHeight: Math.round(lclHeight),
    lfcPressure: lfcPressure ? Math.round(lfcPressure) : null,
    elPressure: elPressure ? Math.round(elPressure) : null,
    kIndex: Number(kIndex.toFixed(1)),
    siIndex: Number(siIndex.toFixed(1)),
    liIndex: Number(liIndex.toFixed(1)),
    pwat: Number(pwat.toFixed(1)),
    shear01: Number(calcShear(1000).toFixed(1)),
    shear03: Number(calcShear(3000).toFixed(1)),
    shear06: Number(calcShear(6000).toFixed(1)),
    srh01: Math.round(srh01),
    srh03: Math.round(srh03),
    parcelCurve,
  };
}

export const STANDARD_PRESSURE_LEVELS = [
  1000, 925, 850, 700, 500, 400, 300, 250, 200, 150, 100,
];

/** Build layer-by-layer verification table & overall stats between OBS and Model */
export function computeLayerVerification(
  obs: SoundingLevel[],
  model: SoundingLevel[],
  pressures: number[] = STANDARD_PRESSURE_LEVELS
): { rows: LayerComparisonRow[]; summary: VerificationSummary } {
  const validPressures = pressures.filter(p=>obs.some(l=>l.pressure===p)&&model.some(l=>l.pressure===p));

  const rows: LayerComparisonRow[] = validPressures.map((p) => {
    const o = obs.find(l=>l.pressure===p)!;
    const m = model.find(l=>l.pressure===p)!;
    const oRh = calcRH(o.temp, o.dewpoint);
    const mRh = calcRH(m.temp, m.dewpoint);
    const oQ = mixingRatioGkg(p, o.dewpoint);
    const mQ = mixingRatioGkg(p, m.dewpoint);

    const oUV = windToUV(o.windDir, o.windSpeed);
    const mUV = windToUV(m.windDir, m.windSpeed);
    const vectorErr = Math.hypot(mUV.u - oUV.u, mUV.v - oUV.v);

    return {
      pressure: p,
      obsHeight: Math.round(o.height),
      obsTemp: Number(o.temp.toFixed(1)),
      obsTd: Number(o.dewpoint.toFixed(1)),
      obsRh: Math.round(oRh),
      obsWindDir: Math.round(o.windDir),
      obsWindSpeed: Number(o.windSpeed.toFixed(1)),
      modTemp: Number(m.temp.toFixed(1)),
      modTd: Number(m.dewpoint.toFixed(1)),
      modRh: Math.round(mRh),
      modWindDir: Math.round(m.windDir),
      modWindSpeed: Number(m.windSpeed.toFixed(1)),
      deltaT: Number((m.temp - o.temp).toFixed(2)),
      deltaTd: Number((m.dewpoint - o.dewpoint).toFixed(2)),
      deltaQ: Number((mQ - oQ).toFixed(2)),
      deltaWindSpeed: Number((m.windSpeed - o.windSpeed).toFixed(2)),
      vectorWindError: Number(vectorErr.toFixed(2)),
    };
  });

  const n = rows.length || 1;
  const tempBias = rows.reduce((s, r) => s + r.deltaT, 0) / n;
  const tempRmse = Math.sqrt(rows.reduce((s, r) => s + r.deltaT * r.deltaT, 0) / n);
  const tdBias = rows.reduce((s, r) => s + r.deltaTd, 0) / n;
  const tdRmse = Math.sqrt(rows.reduce((s, r) => s + r.deltaTd * r.deltaTd, 0) / n);
  const windSpeedBias = rows.reduce((s, r) => s + r.deltaWindSpeed, 0) / n;
  const windVectorRmse = Math.sqrt(
    rows.reduce((s, r) => s + r.vectorWindError * r.vectorWindError, 0) / n
  );
  const rhBias = rows.reduce((s, r) => s + (r.modRh - r.obsRh), 0) / n;

  const maxT = rows.reduce((best, r) =>
    Math.abs(r.deltaT) > Math.abs(best.value) ? { pressure: r.pressure, value: r.deltaT } : best,
    { pressure: rows[0]?.pressure ?? 850, value: 0 }
  );
  const maxTd = rows.reduce((best, r) =>
    Math.abs(r.deltaTd) > Math.abs(best.value) ? { pressure: r.pressure, value: r.deltaTd } : best,
    { pressure: rows[0]?.pressure ?? 850, value: 0 }
  );
  const maxW = rows.reduce((best, r) =>
    Math.abs(r.vectorWindError) > Math.abs(best.value)
      ? { pressure: r.pressure, value: r.vectorWindError }
      : best,
    { pressure: rows[0]?.pressure ?? 850, value: 0 }
  );

  return {
    rows,
    summary: {
      tempBias: Number(tempBias.toFixed(2)),
      tempRmse: Number(tempRmse.toFixed(2)),
      tdBias: Number(tdBias.toFixed(2)),
      tdRmse: Number(tdRmse.toFixed(2)),
      windSpeedBias: Number(windSpeedBias.toFixed(2)),
      windVectorRmse: Number(windVectorRmse.toFixed(2)),
      rhBias: Number(rhBias.toFixed(1)),
      maxTempErrorLayer: maxT,
      maxTdErrorLayer: maxTd,
      maxWindErrorLayer: maxW,
    },
  };
}
