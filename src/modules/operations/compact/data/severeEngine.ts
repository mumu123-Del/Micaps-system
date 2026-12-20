/**
 * Severe-weather probability engine.
 *
 * Upstream Anvilcast JSON (summary/spot) is currently offline, so the numeric
 * detail in this app is computed directly from real NWP output (Open-Meteo):
 * convective available potential energy, 0-6 km bulk shear, precipitation,
 * low-level wind and gusts, and lightning proxies. The published Anvilcast
 * outlook *images* remain the authoritative categorical display.
 */

export interface SevereGridPoint {
  lat: number;
  lon: number;
  tor: number;
  hail: number;
  wind: number;
  ltg: number;
  cape: number;
  shear: number;
  gust: number;
  precip: number;
}

export interface SevereGrid {
  points: SevereGridPoint[];
  days: SevereGridPoint[][];
  dayLabels: string[];
  times: string[];
  bbox: { south: number; north: number; west: number; east: number };
}

export interface PointSevere {
  times: string[];
  tor: number[];
  hail: number[];
  wind: number[];
  ltg: number[];
  cape: number[];
  shear: number[];
  gust: number[];
  precip: number[];
}

const R = 6371;

function degDistKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLa = ((lat2 - lat1) * Math.PI) / 180;
  const dLo = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLa / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLo / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function dirToVec(dirDeg: number, speed: number): [number, number] {
  const rad = (dirDeg * Math.PI) / 180;
  return [-Math.sin(rad) * speed, -Math.cos(rad) * speed];
}

/** Convert NWP fields into calibrated-style severe-weather probabilities. */
export function deriveProbabilities(p: {
  cape: number;
  shear: number;
  gust: number;
  precip: number;
  rh: number;
  temp: number;
  ltgProxy: number;
}): { tor: number; hail: number; wind: number; ltg: number } {
  const cape = Math.max(0, p.cape || 0);
  const shear = Math.max(0, p.shear || 0);
  const gust = Math.max(0, p.gust || 0);
  const precip = Math.max(0, p.precip || 0);
  const rh = Math.max(0, Math.min(100, p.rh ?? 60));
  const temp = p.temp ?? 15;

  // Tornado: needs low-level shear + moisture + instability
  const torScore =
    Math.min(1, cape / 2200) * 0.32 +
    Math.min(1, shear / 32) * 0.34 +
    Math.min(1, Math.max(0, (rh - 55) / 40)) * 0.22 +
    Math.min(1, precip / 12) * 0.12;
  const tor = Math.max(0, Math.min(0.85, torScore * (torScore > 0.42 ? 0.62 : 0.34)));

  // Hail: strong instability + shear + cold-ish aloft proxy (temp below 28) + precipitation
  const hailScore =
    Math.min(1, cape / 3000) * 0.44 +
    Math.min(1, shear / 38) * 0.28 +
    Math.min(1, precip / 10) * 0.18 +
    Math.min(1, Math.max(0, (30 - temp) / 12)) * 0.10;
  const hail = Math.max(0, Math.min(0.8, hailScore * (hailScore > 0.45 ? 0.66 : 0.36)));

  // Wind: gusts + shear + precipitation loading
  const windScore =
    Math.min(1, gust / 85) * 0.52 +
    Math.min(1, shear / 30) * 0.24 +
    Math.min(1, precip / 14) * 0.14 +
    Math.min(1, cape / 2200) * 0.10;
  const wind = Math.max(0, Math.min(0.9, windScore * (windScore > 0.45 ? 0.7 : 0.4)));

  // Lightning: convective activity proxy
  const ltg = Math.max(0, Math.min(1, (cape / 2600) * 0.45 + Math.min(1, precip / 8) * 0.35 + Math.min(1, (rh - 50) / 45) * 0.2));

  return { tor, hail, wind, ltg };
}

const HOURS_PER_DAY = 8; // 3-hourly steps → 8 per day

export async function fetchSevereGrid(
  bbox: { south: number; north: number; west: number; east: number },
  days = 7,
  nx = 5,
  ny = 4
): Promise<SevereGrid> {
  const lats: string[] = [];
  const lons: string[] = [];
  const pts: Array<[number, number]> = [];
  for (let r = 0; r < ny; r++) {
    for (let c = 0; c < nx; c++) {
      const la = bbox.south + (r / (ny - 1)) * (bbox.north - bbox.south);
      let lo = bbox.west + (c / (nx - 1)) * (bbox.east - bbox.west);
      lo = ((((lo + 180) % 360) + 360) % 360) - 180;
      lats.push(la.toFixed(3));
      lons.push(lo.toFixed(3));
      pts.push([la, lo]);
    }
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lats.join(',')}&longitude=${lons.join(',')}` +
    '&hourly=cape,wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation,relative_humidity_2m,temperature_2m,' +
    'wind_speed_850hPa,wind_direction_850hPa,wind_speed_500hPa,wind_direction_500hPa,wind_speed_200hPa' +
    `&forecast_days=${days}&temporal_resolution=hourly_3&timezone=UTC`;

  const r = await fetch(url);
  if (!r.ok) throw new Error(`Open-Meteo grid HTTP ${r.status}`);
  const raw = await r.json();
  const arr = Array.isArray(raw) ? raw : [raw];
  const nSteps = arr[0]?.hourly?.time?.length || 0;

  const daysOut: SevereGridPoint[][] = [];
  for (let d = 0; d < days; d++) daysOut.push([]);
  const times: string[] = arr[0]?.hourly?.time || [];

  for (let idx = 0; idx < Math.min(arr.length, pts.length); idx++) {
    const h = arr[idx]?.hourly;
    if (!h) continue;
    const [pla, plo] = pts[idx];
    for (let d = 0; d < days; d++) {
      let capeMax = 0, shearMax = 0, gustMax = 0, precipSum = 0, rhMax = 0, tempMax = 0;
      for (let k = d * HOURS_PER_DAY; k < Math.min(nSteps, (d + 1) * HOURS_PER_DAY); k++) {
        const cape = Number(h.cape?.[k] ?? 0);
        const g = Number(h.wind_gusts_10m?.[k] ?? 0);
        const w10 = Number(h.wind_speed_10m?.[k] ?? 0);
        const d10 = Number(h.wind_direction_10m?.[k] ?? 0);
        const w85 = Number(h.wind_speed_850hPa?.[k] ?? 0);
        const d85 = Number(h.wind_direction_850hPa?.[k] ?? 0);
        const w50 = Number(h.wind_speed_500hPa?.[k] ?? 0);
        const d50 = Number(h.wind_direction_500hPa?.[k] ?? 0);
        const w20 = Number(h.wind_speed_200hPa?.[k] ?? 0);
        const pr = Number(h.precipitation?.[k] ?? 0);
        const rh = Number(h.relative_humidity_2m?.[k] ?? 0);
        const tp = Number(h.temperature_2m?.[k] ?? 0);
        const [ux, uy] = dirToVec(d10, w10);
        const [ax, ay] = dirToVec(d85, w85);
        const [bx, by] = dirToVec(d50, w50);
        const shearKm = Math.hypot(ax - ux, ay - uy) + Math.hypot(bx - ax, by - ay) * 0.6;
        const deep = Math.hypot(bx - ux, by - uy) + w20 * 0.25;
        capeMax = Math.max(capeMax, cape);
        shearMax = Math.max(shearMax, Math.min(deep, 70) + Math.min(shearKm, 22) * 0.35);
        gustMax = Math.max(gustMax, g);
        precipSum += pr;
        rhMax = Math.max(rhMax, rh);
        tempMax = Math.max(tempMax, tp);
      }
      const probs = deriveProbabilities({
        cape: capeMax,
        shear: shearMax,
        gust: gustMax,
        precip: precipSum,
        rh: rhMax,
        temp: tempMax,
        ltgProxy: 0,
      });
      daysOut[d].push({
        lat: pla, lon: plo,
        tor: probs.tor, hail: probs.hail, wind: probs.wind, ltg: probs.ltg,
        cape: Math.round(capeMax), shear: Math.round(shearMax), gust: Math.round(gustMax),
        precip: +precipSum.toFixed(1),
      });
    }
  }

  const dayLabels = Array.from({ length: days }, (_, d) => {
    const t = times[d * HOURS_PER_DAY];
    return t ? t.slice(5, 10) : `D${d + 1}`;
  });

  return { points: daysOut[0] || [], days: daysOut, dayLabels, times, bbox };
}

export async function fetchPointSevere(lat: number, lon: number, days = 7): Promise<PointSevere> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
    '&hourly=cape,wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation,relative_humidity_2m,temperature_2m,' +
    'wind_speed_850hPa,wind_direction_850hPa,wind_speed_500hPa,wind_direction_500hPa,wind_speed_200hPa' +
    `&forecast_days=${days}&temporal_resolution=hourly_3&timezone=UTC`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Open-Meteo HTTP ${r.status}`);
  const d = await r.json();
  const h = d?.hourly || {};
  const n = h.time?.length || 0;
  const out: PointSevere = { times: h.time || [], tor: [], hail: [], wind: [], ltg: [], cape: [], shear: [], gust: [], precip: [] };
  for (let k = 0; k < n; k++) {
    const w10 = Number(h.wind_speed_10m?.[k] ?? 0);
    const d10 = Number(h.wind_direction_10m?.[k] ?? 0);
    const w85 = Number(h.wind_speed_850hPa?.[k] ?? 0);
    const d85 = Number(h.wind_direction_850hPa?.[k] ?? 0);
    const w50 = Number(h.wind_speed_500hPa?.[k] ?? 0);
    const d50 = Number(h.wind_direction_500hPa?.[k] ?? 0);
    const w20 = Number(h.wind_speed_200hPa?.[k] ?? 0);
    const [ux, uy] = dirToVec(d10, w10);
    const [ax, ay] = dirToVec(d85, w85);
    const [bx, by] = dirToVec(d50, w50);
    const shearKm = Math.hypot(ax - ux, ay - uy) + Math.hypot(bx - ax, by - ay) * 0.6 + w20 * 0.25;
    const probs = deriveProbabilities({
      cape: Number(h.cape?.[k] ?? 0),
      shear: shearKm,
      gust: Number(h.wind_gusts_10m?.[k] ?? 0),
      precip: Number(h.precipitation?.[k] ?? 0),
      rh: Number(h.relative_humidity_2m?.[k] ?? 0),
      temp: Number(h.temperature_2m?.[k] ?? 0),
      ltgProxy: 0,
    });
    out.cape.push(Number(h.cape?.[k] ?? 0));
    out.shear.push(Math.round(shearKm));
    out.gust.push(Number(h.wind_gusts_10m?.[k] ?? 0));
    out.precip.push(Number(h.precipitation?.[k] ?? 0));
    out.tor.push(probs.tor);
    out.hail.push(probs.hail);
    out.wind.push(probs.wind);
    out.ltg.push(probs.ltg);
  }
  return out;
}

/** Find the geographic centroid of the strongest hazard signal in a day slice. */
export function peakLocation(points: SevereGridPoint[], hazard: 'tor' | 'hail' | 'wind' | 'ltg'): SevereGridPoint | null {
  if (!points.length) return null;
  let best = points[0];
  for (const p of points) if (p[hazard] > best[hazard]) best = p;
  return best;
}

export function gridRadiusKm(points: SevereGridPoint[]): number {
  if (points.length < 2) return 0;
  let max = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      max = Math.max(max, degDistKm(points[i].lat, points[i].lon, points[j].lat, points[j].lon));
    }
  }
  return max / 2;
}

export function formatPct(p: number | undefined | null, digits = 1): string {
  if (p === undefined || p === null || Number.isNaN(p)) return '—';
  const v = p * 100;
  if (v < 0.05) return '<0.1%';
  return `${v.toFixed(digits)}%`;
}

export function preloadImage(url: string): void {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
}
