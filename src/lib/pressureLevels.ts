export const PRESSURE_IDS = ['surface', '1000', '950', '925', '900', '850', '800', '750', '700', '650', '600', '550', '500', '450', '400', '350', '300', '250', '200', '150', '100', '50'] as const;
export const STATION_PRESSURE_IDS = ['925', '850', '700', '500', '200'] as const;
export type PressureLevel = (typeof PRESSURE_IDS)[number];
export const ANNOTATION_PRESSURE_IDS = [...PRESSURE_IDS, 'all'] as const;

// Approximate plotting bounds only; never used as meteorological fallback values.
export function pressurePlotBounds(level: PressureLevel) {
  const p = level === 'surface' ? 1013.25 : Number(level);
  const height = p >= 226.32 ? 4433.1 * (1 - (p / 1013.25) ** 0.190263) : 1100 + 634.2 * Math.log(226.32 / p);
  const temperature = Math.max(-56.5, 15 - 0.065 * height);
  return { height, temperature };
}
