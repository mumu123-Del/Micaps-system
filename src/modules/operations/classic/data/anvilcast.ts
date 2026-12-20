export const GCS = 'https://data.anvilcast.com';
export const GCS_LIVE = 'https://storage.googleapis.com/anvilcast-output';
export const ANVILCAST_ORIGIN = 'https://anvilcast.com';
export const MAX_DAYS = 14;
export const FALLBACK_RUN = 'wn3/a/2026121100';

export interface HazardDef {
  id: string;
  label: string;
  abbr: string;
  color?: string;
}

export const HAZARDS: HazardDef[] = [
  { id: 'categorical', label: 'Categorical', abbr: 'Cat', color: '#6fd59a' },
  { id: 'hazards', label: 'Hazards', abbr: 'Haz', color: '#a0a0a0' },
  { id: 'tornado', label: 'Tornado', abbr: 'Tor', color: '#dc5250' },
  { id: 'wind', label: 'Wind', abbr: 'Wind', color: '#e89953' },
  { id: 'hail', label: 'Hail', abbr: 'Hail', color: '#e5c65c' },
  { id: 'lightning', label: 'Lightning', abbr: 'Lt', color: '#6fd59a' },
];

export interface RegionDef {
  code: string;
  id: string;
  name: string;
  dayStart: number;
  group: string;
  labelTz?: number;
  bbox?: [number, number, number, number]; // [minLat, maxLat, minLon, maxLon]
}

export const REGIONS: RegionDef[] = [
  { code: 'gl', id: 'global', name: 'Global', dayStart: 0, group: 'Global', bbox: [-60, 75, -180, 180] },
  // Americas
  { code: 'us', id: 'usa', name: 'United States', dayStart: 12, group: 'Americas', bbox: [24, 50, -125, -66] },
  { code: 'ca', id: 'can', name: 'Canada', dayStart: 12, group: 'Americas', bbox: [42, 70, -141, -52] },
  { code: 'mx', id: 'mex', name: 'Mexico', dayStart: 12, group: 'Americas', bbox: [14, 33, -118, -86] },
  { code: 'cm', id: 'cam', name: 'Central America', dayStart: 12, group: 'Americas', bbox: [7, 20, -93, -77] },
  { code: 'co', id: 'col', name: 'Colombia', dayStart: 12, group: 'Americas', bbox: [-4, 13, -79, -66] },
  { code: 'br', id: 'bra', name: 'Brazil', dayStart: 12, group: 'Americas', bbox: [-34, 6, -74, -34] },
  { code: 'ar', id: 'arg', name: 'Argentina', dayStart: 12, group: 'Americas', bbox: [-55, -21, -74, -53] },
  { code: 'sa', id: 'sam', name: 'South America', dayStart: 12, group: 'Americas', bbox: [-56, 13, -82, -34] },
  // Europe & Middle East
  { code: 'eu', id: 'eur', name: 'Europe', dayStart: 6, group: 'Europe & Middle East', bbox: [35, 71, -12, 42] },
  { code: 'fr', id: 'fra', name: 'France', dayStart: 6, group: 'Europe & Middle East', bbox: [41, 51.5, -5.5, 9.8] },
  { code: 'de', id: 'deu', name: 'Germany', dayStart: 6, group: 'Europe & Middle East', bbox: [47, 55.2, 5.8, 15.2] },
  { code: 'it', id: 'ita', name: 'Italy', dayStart: 6, group: 'Europe & Middle East', bbox: [36.5, 47.2, 6.5, 18.8] },
  { code: 'pl', id: 'pol', name: 'Poland', dayStart: 6, group: 'Europe & Middle East', bbox: [49, 55, 14, 24.2] },
  { code: 'tr', id: 'tur', name: 'Türkiye', dayStart: 6, group: 'Europe & Middle East', bbox: [35.8, 42.3, 25.6, 44.8] },
  { code: 'me', id: 'mea', name: 'Middle East', dayStart: 6, group: 'Europe & Middle East', bbox: [12, 42, 32, 63] },
  // Africa
  { code: 'af', id: 'afr', name: 'Africa', dayStart: 6, group: 'Africa', bbox: [-35, 37, -18, 52] },
  { code: 'wf', id: 'waf', name: 'West Africa', dayStart: 6, group: 'Africa', bbox: [4, 22, -18, 16] },
  { code: 'ef', id: 'eaf', name: 'East Africa', dayStart: 6, group: 'Africa', bbox: [-12, 18, 28, 52] },
  { code: 'sf', id: 'saf', name: 'Southern Africa', dayStart: 6, group: 'Africa', bbox: [-35, -10, 11, 41] },
  // Asia-Pacific
  { code: 'in', id: 'ind', name: 'India', dayStart: 0, group: 'Asia-Pacific', bbox: [6, 36, 68, 97] },
  { code: 'se', id: 'sea', name: 'Southeast Asia', dayStart: 0, group: 'Asia-Pacific', bbox: [-11, 23, 92, 141] },
  { code: 'ph', id: 'phl', name: 'Philippines', dayStart: 0, group: 'Asia-Pacific', bbox: [4.5, 21, 116, 127] },
  { code: 'ea', id: 'eas', name: 'East Asia', dayStart: 18, group: 'Asia-Pacific', labelTz: 9, bbox: [18, 55, 100, 155] },
  { code: 'au', id: 'aus', name: 'Australia', dayStart: 18, group: 'Asia-Pacific', labelTz: 10, bbox: [-44, -10, 112, 155] },
  { code: 'nz', id: 'nzl', name: 'New Zealand', dayStart: 18, group: 'Asia-Pacific', labelTz: 12, bbox: [-48, -34, 166, 179] },
];

export const REG_BY_CODE: Record<string, RegionDef> = Object.fromEntries(REGIONS.map((r) => [r.code, r]));
export const REG_BY_ID: Record<string, RegionDef> = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

export type CatLevel = 'none' | 'tstm' | 'mrgl' | 'slgt' | 'enh' | 'mdt' | 'high';

export const CAT_META: Record<CatLevel, { code: string; name: string; color: string; desc: string }> = {
  none: { code: '—', name: 'No severe risk', color: '#4d4b44', desc: 'Below general thunderstorm threshold.' },
  tstm: { code: 'TSTM', name: 'General Thunder', color: '#3f6b4a', desc: 'General non-severe thunderstorms possible.' },
  mrgl: { code: 'MRGL', name: 'Marginal Risk', color: '#6fb37a', desc: 'Isolated severe storms possible; limited in duration and/or coverage.' },
  slgt: { code: 'SLGT', name: 'Slight Risk', color: '#e5c65c', desc: 'Scattered severe storms possible; short-lived and/or not widespread.' },
  enh: { code: 'ENH', name: 'Enhanced Risk', color: '#e89953', desc: 'Numerous severe storms possible with varying levels of intensity.' },
  mdt: { code: 'MDT', name: 'Moderate Risk', color: '#dc5250', desc: 'Widespread severe storms likely; long-lived, intense events possible.' },
  high: { code: 'HIGH', name: 'High Risk', color: '#d85f95', desc: 'Severe weather outbreak expected; sustained, high-impact storms.' },
};

export function catFromProb(tor: number, hail: number, wind: number, ltg = 0): CatLevel {
  if (tor >= 0.30 || hail >= 0.60 || wind >= 0.60) return 'high';
  if (tor >= 0.15 || hail >= 0.45 || wind >= 0.45) return 'mdt';
  if (tor >= 0.10 || hail >= 0.30 || wind >= 0.30) return 'enh';
  if (tor >= 0.05 || hail >= 0.15 || wind >= 0.15) return 'slgt';
  if (tor >= 0.02 || hail >= 0.05 || wind >= 0.05) return 'mrgl';
  if (ltg >= 0.10 || tor >= 0.005 || hail >= 0.02 || wind >= 0.02) return 'tstm';
  return 'none';
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function imgUrl(run: string, hazard: string, regionId: string, day: number, theme: 'dark' | 'light'): string {
  return `${GCS}/${run}/images/${hazard}_${regionId}_day${pad2(day)}_spc_${theme}.png`;
}

export function runDatetime(run: string): string {
  const parts = run.split('/');
  return parts[parts.length - 1] || '2026121100';
}

export function parseRunDate(run: string): Date {
  const dt = runDatetime(run);
  const y = Number(dt.slice(0, 4)) || 2026;
  const m = (Number(dt.slice(4, 6)) || 12) - 1;
  const d = Number(dt.slice(6, 8)) || 11;
  const h = Number(dt.slice(8, 10)) || 0;
  return new Date(Date.UTC(y, m, d, h));
}

export function formatRunLabel(run: string): string {
  const dt = runDatetime(run);
  if (dt.length < 10) return run;
  return `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)} ${dt.slice(8, 10)}Z`;
}

export function dayDate(run: string, day: number, labelTz = 0): Date {
  const base = parseRunDate(run);
  const ms = base.getTime() + (day - 1) * 86400000 + labelTz * 3600000;
  return new Date(ms);
}

export function formatShortDate(d: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function formatWeekday(d: Date): string {
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
}

export function formatValidWindow(run: string, day: number, dayStart: number): string {
  const base = parseRunDate(run);
  const start = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + (day - 1), dayStart));
  const end = new Date(start.getTime() + 86400000);
  const fmt = (x: Date) => `${pad2(x.getUTCMonth() + 1)}-${pad2(x.getUTCDate())} ${pad2(x.getUTCHours())}Z`;
  return `${fmt(start)} – ${fmt(end)}`;
}

export interface LatestJson {
  currentRun: string;
  runs: string[];
}

export interface SummaryPeak {
  p: number;
  lat: number;
  lon: number;
}

export interface SummaryJson {
  run: string;
  region: string;
  hazards: Record<string, Record<string, SummaryPeak>>;
}

export interface SpotJson {
  run: string;
  region: string;
  lat: number[];
  lon: number[];
  scale: number;
  steps: number[];
  step_hours?: number[];
  tornado?: number[];
  wind?: number[];
  hail?: number[];
  lightning?: number[];
  days: number[];
  daily?: Record<string, number[]>;
}

let latestCache: LatestJson | null = null;
const summaryCache = new Map<string, SummaryJson>();
const spotCache = new Map<string, SpotJson>();

export async function fetchLatest(): Promise<LatestJson> {
  if (latestCache) return latestCache;
  try {
    const r = await fetch(`${GCS_LIVE}/latest.json?t=${Date.now()}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = (await r.json()) as LatestJson;
    if (data?.currentRun) {
      latestCache = data;
      return data;
    }
  } catch {
    // fallback below
  }
  const fallback: LatestJson = {
    currentRun: FALLBACK_RUN,
    runs: [
      'wn3/a/2026121100',
      'wn3/a/2026121000',
      'wn3/a/2026120900',
      'wn3/a/2026120800',
      'wn3/a/2026120700',
      'wn3/a/2026120600',
      'wn3/a/2026120500',
      'wn3/a/2026120400',
    ],
  };
  latestCache = fallback;
  return fallback;
}

export async function fetchSummary(run: string, regionId: string): Promise<SummaryJson | null> {
  const key = `${run}:${regionId}`;
  if (summaryCache.has(key)) return summaryCache.get(key)!;
  try {
    const r = await fetch(`${GCS_LIVE}/${run}/summary/${regionId}.json`);
    if (!r.ok) return null;
    const data = (await r.json()) as SummaryJson;
    summaryCache.set(key, data);
    return data;
  } catch {
    return null;
  }
}

export async function fetchSpot(run: string, regionId: string): Promise<SpotJson | null> {
  const key = `${run}:${regionId}`;
  if (spotCache.has(key)) return spotCache.get(key)!;
  try {
    const r = await fetch(`${GCS_LIVE}/${run}/spot/${regionId}.json`);
    if (!r.ok) return null;
    const data = (await r.json()) as SpotJson;
    spotCache.set(key, data);
    return data;
  } catch {
    return null;
  }
}

export function pickRegionForCoords(lat: number, lon: number): RegionDef {
  // Prefer smallest bounding box containing the point (skip global)
  let best: RegionDef | null = null;
  let bestArea = Infinity;
  for (const r of REGIONS) {
    if (r.id === 'global' || !r.bbox) continue;
    const [minLat, maxLat, minLon, maxLon] = r.bbox;
    if (lat >= minLat && lat <= maxLat && lon >= minLon && lon <= maxLon) {
      const area = (maxLat - minLat) * (maxLon - minLon);
      if (area < bestArea) {
        bestArea = area;
        best = r;
      }
    }
  }
  return best || REG_BY_ID.global;
}

export function pickWorstDay(summary: SummaryJson | null, fallback = 1): number {
  if (!summary?.hazards) return fallback;
  let bestDay = fallback;
  let bestScore = -1;
  for (let d = 1; d <= MAX_DAYS; d++) {
    const k = String(d);
    const t = summary.hazards.tornado?.[k]?.p ?? 0;
    const h = summary.hazards.hail?.[k]?.p ?? 0;
    const w = summary.hazards.wind?.[k]?.p ?? 0;
    const score = t * 2.5 + h + w;
    if (score > bestScore) {
      bestScore = score;
      bestDay = d;
    }
  }
  return bestDay;
}

export function formatPct(p: number | undefined | null): string {
  if (p === undefined || p === null || Number.isNaN(p)) return '—';
  const v = p * 100;
  if (v < 0.05) return '<0.1%';
  if (v < 10) return `${v.toFixed(1)}%`;
  return `${v.toFixed(1)}%`;
}
