export const CLOUD_STEPS = ['1.0', '0.5', '0.25', '0.10'] as const;
export type CloudStep = (typeof CLOUD_STEPS)[number];
export const CLOUD_FIELDS = ['cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'cloud_cover'] as const;
export type CloudField = (typeof CLOUD_FIELDS)[number];
export type CloudGrid = {
  model: string; fetchedAt: string; expiresAt: string; cached: boolean; stale?: boolean;
  lats: number[]; lons: number[]; times: string[];
  method: 'nearest' | 'bilinear';
  fields: Record<CloudField, (number | null)[][]>;
};

export function cloudAxes(lat: number, lon: number, step: CloudStep) {
  const centerLat = Math.max(-84, Math.min(84, Math.round(lat)));
  const centerLon = ((Math.round(lon) + 180) % 360 + 360) % 360 - 180;
  const increment = Number(step);
  const axis = (center: number) => Array.from({ length: Math.round(2 / increment) + 1 }, (_, i) => Number((center - 1 + i * increment).toFixed(2)));
  return { centerLat, centerLon, lats: axis(centerLat), lons: axis(centerLon) };
}
