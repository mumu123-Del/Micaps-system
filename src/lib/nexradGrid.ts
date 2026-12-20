export const RADAR_SITES = { TLX: '俄克拉荷马城', HGX: '休斯敦', OKX: '纽约', LOT: '芝加哥', ATX: '西雅图' } as const;
export type RadarSite = keyof typeof RADAR_SITES;
export const RADAR_PRODUCTS = ['N0B', 'N0G'] as const;
export type RadarProduct = (typeof RADAR_PRODUCTS)[number];
export type RadarGrid = {
  site: RadarSite; product: RadarProduct; lat: number; lon: number; elevation: number; gateKm: number; maxRangeKm: number;
  azimuthMin: number; azimuthMax: number;
  scanTime: string; productTime: string; fetchedAt: string; expiresAt: string; cached: boolean; stale?: boolean;
  lats: number[]; lons: number[]; values: (number | null)[];
};
