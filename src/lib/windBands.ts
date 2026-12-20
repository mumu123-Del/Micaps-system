// Selected lower boundaries of the commonly used extended wind-force scale (m/s).
// The same numeric bands are visualization only for gusts, not a gust warning scale.
export const WIND_BANDS = [
  { min: 0, label: '＜6级', color: '#16a34a' },
  { min: 10.8, label: '6–7级', color: '#22d3ee' },
  { min: 17.2, label: '8–9级', color: '#facc15' },
  { min: 24.5, label: '10–11级', color: '#fb923c' },
  { min: 32.7, label: '12–13级', color: '#f87171' },
  { min: 41.5, label: '14–15级', color: '#db2777' },
  { min: 51.0, label: '≥16级', color: '#a855f7' },
] as const;

export function windBand(speed: unknown) {
  if (typeof speed !== 'number' || !Number.isFinite(speed) || speed < 0) return null;
  for (let i = WIND_BANDS.length - 1; i >= 0; i--) {
    if (speed >= WIND_BANDS[i].min) return WIND_BANDS[i];
  }
  return null;
}
