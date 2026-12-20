import type { SoundingLevel, SoundingSurface } from '@/lib/types';

const saturation = (t: number) => 6.112 * Math.exp((17.67 * t) / (t + 243.5));
/** Ventilated psychrometer approximation over liquid water, hPa. Not an icing model. */
export function wetBulb(temp: number | null, rh: number | null, pressure: number | null): number | null {
  if (
    temp === null ||
    rh === null ||
    pressure === null ||
    ![temp, rh, pressure].every(Number.isFinite) ||
    rh <= 0 ||
    rh > 100 ||
    pressure < 100 ||
    pressure > 1100
  )
    return null;
  const vapor = (saturation(temp) * rh) / 100;
  let lo = -120,
    hi = temp;
  for (let i = 0; i < 50; i++) {
    const t = (lo + hi) / 2;
    const value = saturation(t) - 0.00066 * (1 + 0.00115 * t) * pressure * (temp - t);
    if (value > vapor) hi = t;
    else lo = t;
  }
  return (lo + hi) / 2;
}
export function heightProfile(rows: SoundingLevel[], elevation: number | null, surface?: SoundingSurface) {
  const levels = rows
    .filter((l) => Number.isFinite(l.height))
    .map((l) => ({ ...l, wet: wetBulb(l.temp, l.rh, l.pressure) }))
    .sort((a, b) => a.height - b.height);
  if (
    elevation !== null &&
    surface &&
    surface.temp !== null &&
    surface.rh !== null &&
    surface.pressure !== null &&
    levels[0]?.height > elevation + 2
  ) {
    levels.unshift({
      height: elevation,
      pressure: surface.pressure,
      temp: surface.temp,
      rh: surface.rh,
      dewpoint: NaN,
      windSpeed: NaN,
      windDir: NaN,
      wet: wetBulb(surface.temp, surface.rh, surface.pressure),
    });
  }
  return levels;
}
export type HeightLevel = ReturnType<typeof heightProfile>[number];
/** Display interpolation only: no extrapolation, and do not bridge gaps larger than 2.5 km. */
export function atHeight(rows: HeightLevel[], height: number): HeightLevel | null {
  const exact = rows.find((l) => l.height === height);
  if (exact) return exact;
  const i = rows.findIndex((l) => l.height > height);
  if (i <= 0) return null;
  const a = rows[i - 1],
    b = rows[i];
  if (b.height - a.height > 2500) return null;
  const f = (height - a.height) / (b.height - a.height);
  const mix = (x: number | null, y: number | null) => (x === null || y === null ? null : x + (y - x) * f);
  return {
    ...a,
    height,
    temp: mix(a.temp, b.temp)!,
    rh: mix(a.rh, b.rh)!,
    pressure: mix(a.pressure, b.pressure)!,
    wet: mix(a.wet, b.wet),
  };
}
export function crossing(rows: HeightLevel[], key: 'temp' | 'wet', threshold = 0): number | null {
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i],
      x = a[key],
      y = b[key];
    if (x === null || y === null || b.height - a.height > 2500) continue;
    if (x >= threshold && y < threshold)
      return a.height + ((b.height - a.height) * (x - threshold)) / (x - y);
  }
  return null;
}
export function snowLine(
  rows: HeightLevel[],
  surface: SoundingSurface | undefined,
  elevation: number | null,
) {
  if (elevation === null || !surface || surface.precipitation === null || surface.precipitation <= 0)
    return null;
  const wet = wetBulb(surface.temp, surface.rh, surface.pressure);
  if (wet === null) return null;
  if (wet <= 0.5) return elevation;
  return crossing(rows, 'wet', 0.5);
}
export const phases = [
  ['干雪', '#b8def4'],
  ['湿雪', '#336bba'],
  ['雨夹雪', '#257c86'],
  ['冰粒', '#a970c8'],
  ['冻雨', '#ef4444'],
  ['降雨', '#4baf78'],
] as const;
/** Qualitative thermal-profile potential; no validated precipitation-type classifier. */
export function phasePotential(rows: HeightLevel[], surface: SoundingSurface | undefined): number | null {
  if (!surface || surface.precipitation === null || surface.precipitation <= 0) return null;
  const tw = wetBulb(surface.temp, surface.rh, surface.pressure);
  if (tw === null) return null;
  if (rows.length < 5 || rows[rows.length - 1].height - rows[0].height < 4000) return null;
  const warm = rows.some(
    (l) => l.wet !== null && l.wet > 1 && l.height - rows[0].height > 300 && l.height - rows[0].height < 4000,
  );
  if (tw <= 0 && warm) {
    const firstWarm = rows.find((l) => l.wet !== null && l.wet > 0);
    return firstWarm && firstWarm.height - rows[0].height > 800 && tw < -3 ? 3 : 4;
  }
  if (tw > 2) return 5;
  if (warm || tw > 0.5) return 2;
  return tw < -1 ? 0 : 1;
}
