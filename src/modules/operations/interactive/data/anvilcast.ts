export const GCS = 'https://data.anvilcast.com';
export const GCS_LIVE = 'https://storage.googleapis.com/anvilcast-output';
export const ANVILCAST_ORIGIN = 'https://anvilcast.com';
export const MAX_DAYS = 14;
export const FALLBACK_RUN = 'wn3/a/2026121000';
export const ARCHIVE_FALLBACK_RUN = 'wn3/a/2026111200';

export interface HazardDef { id: string; label: string; abbr: string; color: string; trial?: boolean; }

export const CORE_HAZARDS: HazardDef[] = [
  { id: 'categorical', label: 'Categorical', abbr: 'Cat', color: '#6fd59a' },
  { id: 'hazards', label: 'Hazards', abbr: 'Haz', color: '#a0a0a0' },
  { id: 'tornado', label: 'Tornado', abbr: 'Tor', color: '#dc5250' },
  { id: 'wind', label: 'Wind', abbr: 'Wind', color: '#e89953' },
  { id: 'hail', label: 'Hail', abbr: 'Hail', color: '#e5c65c' },
  { id: 'lightning', label: 'Lightning', abbr: 'Lt', color: '#6fd59a' },
];

export const TRIAL_HAZARDS: HazardDef[] = [
  { id: 'flash_flood', label: 'Flash flood', abbr: 'FF', color: '#2C8FBF', trial: true },
  { id: 'heavy_rain', label: 'Heavy rain', abbr: 'Rain', color: '#34A853', trial: true },
  { id: 'snow', label: 'Snow', abbr: 'Snow', color: '#7AA6D6', trial: true },
  { id: 'freezing_rain', label: 'Freezing rain', abbr: 'FzRa', color: '#D65FA2', trial: true },
  { id: 'gusts', label: 'Gusts 90+', abbr: 'Gust', color: '#5A7F9A', trial: true },
  { id: 'fog', label: 'Fog', abbr: 'Fog', color: '#C9A55A', trial: true },
  { id: 'low_cloud', label: 'Low cloud', abbr: 'Cld', color: '#6A7FB0', trial: true },
  { id: 'low_visibility', label: 'Low visibility', abbr: 'Vis', color: '#4E9C98', trial: true },
];

export const HAZARDS: HazardDef[] = [...CORE_HAZARDS, ...TRIAL_HAZARDS];

export interface LegendStop { pct: string; color: string; }
function ramp(pcts: string[], colors: string[]): LegendStop[] {
  return pcts.map((pct, i) => ({ pct, color: colors[i] }));
}
const PCT_HIGH = ['5%', '10%', '20%', '30%', '50%', '70%', '90%'];
const PCT_LOW = ['2%', '5%', '10%', '15%', '30%', '45%', '60%'];

export const HAZARD_LEGENDS: Record<string, LegendStop[]> = {
  tornado: [
    { pct: '2%', color: '#199619' }, { pct: '5%', color: '#96593b' },
    { pct: '10%', color: '#ffcd1a' }, { pct: '15%', color: '#fe1b19' },
    { pct: '30%', color: '#ff19ff' }, { pct: '45%', color: '#9c41ef' },
    { pct: '60%', color: '#295f96' },
  ],
  hail: [
    { pct: '2%', color: '#D3D3D3' }, { pct: '5%', color: '#8B4513' },
    { pct: '10%', color: '#6B3008' }, { pct: '15%', color: '#FFC200' },
    { pct: '30%', color: '#FF0000' }, { pct: '45%', color: '#FF00FF' },
    { pct: '60%', color: '#8A2BE2' },
  ],
  wind: [
    { pct: '2%', color: '#D3D3D3' }, { pct: '5%', color: '#8B4513' },
    { pct: '10%', color: '#6B3008' }, { pct: '15%', color: '#FFC200' },
    { pct: '30%', color: '#FF0000' }, { pct: '45%', color: '#FF00FF' },
    { pct: '60%', color: '#8A2BE2' }, { pct: '75%', color: '#1a3a8a' },
    { pct: '90%', color: '#5b9bd5' },
  ],
  lightning: [
    { pct: '10%', color: '#A88672' }, { pct: '40%', color: '#6AC4D8' },
    { pct: '70%', color: '#C22C3E' },
  ],
  flash_flood: ramp(PCT_LOW, ['#D3D3D3', '#9FD0DC', '#5CB3CC', '#2C8FBF', '#2F5FC0', '#8A4FD0', '#D050C8']),
  heavy_rain: ramp(PCT_LOW, ['#D3D3D3', '#A6DCA0', '#6CC464', '#34A853', '#1F8A5A', '#E0B020', '#E05A20']),
  snow: ramp(PCT_HIGH, ['#D3D3D3', '#A9C8E8', '#7AA6D6', '#4F82C0', '#4060D0', '#7A50D8', '#B060E0']),
  freezing_rain: ramp(PCT_LOW, ['#D3D3D3', '#EDB3D0', '#E38AB9', '#D65FA2', '#C8408C', '#E0306A', '#F05A3C']),
  gusts: ramp(PCT_LOW, ['#D3D3D3', '#A9BCC8', '#7F9CB0', '#5A7F9A', '#3B6384', '#22476B', '#0F2C4C']),
  fog: ramp(PCT_HIGH, ['#D3D3D3', '#BDB6A6', '#A39A84', '#C9A55A', '#D98C2B', '#C9572B', '#A8306E']),
  low_cloud: ramp(PCT_HIGH, ['#D3D3D3', '#AEB8C6', '#8A9CB4', '#6A7FB0', '#5560C0', '#8048C8', '#B040C0']),
  low_visibility: ramp(PCT_HIGH, ['#D3D3D3', '#A9C9C4', '#7DB3AC', '#4E9C98', '#2E7FA8', '#5A5FC0', '#9A48C0']),
};

export interface RegionDef {
  code: string; id: string; name: string; dayStart: number; group: string;
  labelTz?: number; bbox?: [number, number, number, number];
}

export const REGIONS: RegionDef[] = [
  { code: 'gl', id: 'global', name: 'Global', dayStart: 0, group: 'Global', bbox: [-58, 74, -180, 180] },
  { code: 'us', id: 'usa', name: 'United States', dayStart: 12, group: 'Americas', bbox: [24, 50, -125, -66] },
  { code: 'ca', id: 'can', name: 'Canada', dayStart: 12, group: 'Americas', bbox: [42, 70, -141, -52] },
  { code: 'mx', id: 'mex', name: 'Mexico', dayStart: 12, group: 'Americas', bbox: [14, 33, -118, -86] },
  { code: 'cm', id: 'cam', name: 'Central America', dayStart: 12, group: 'Americas', bbox: [7, 20, -93, -77] },
  { code: 'co', id: 'col', name: 'Colombia', dayStart: 12, group: 'Americas', bbox: [-4, 13, -79, -66] },
  { code: 'br', id: 'bra', name: 'Brazil', dayStart: 12, group: 'Americas', bbox: [-34, 6, -74, -34] },
  { code: 'ar', id: 'arg', name: 'Argentina', dayStart: 12, group: 'Americas', bbox: [-55, -21, -74, -53] },
  { code: 'sa', id: 'sam', name: 'South America', dayStart: 12, group: 'Americas', bbox: [-56, 13, -82, -34] },
  { code: 'eu', id: 'eur', name: 'Europe', dayStart: 6, group: 'Europe & Middle East', bbox: [35, 71, -12, 42] },
  { code: 'fr', id: 'fra', name: 'France', dayStart: 6, group: 'Europe & Middle East', bbox: [41, 51.5, -5.5, 9.8] },
  { code: 'de', id: 'deu', name: 'Germany', dayStart: 6, group: 'Europe & Middle East', bbox: [47, 55.2, 5.8, 15.2] },
  { code: 'it', id: 'ita', name: 'Italy', dayStart: 6, group: 'Europe & Middle East', bbox: [36.5, 47.2, 6.5, 18.8] },
  { code: 'pl', id: 'pol', name: 'Poland', dayStart: 6, group: 'Europe & Middle East', bbox: [49, 55, 14, 24.2] },
  { code: 'tr', id: 'tur', name: 'Türkiye', dayStart: 6, group: 'Europe & Middle East', bbox: [35.8, 42.3, 25.6, 44.8] },
  { code: 'me', id: 'mea', name: 'Middle East', dayStart: 6, group: 'Europe & Middle East', bbox: [12, 42, 32, 63] },
  { code: 'af', id: 'afr', name: 'Africa', dayStart: 6, group: 'Africa', bbox: [-35, 37, -18, 52] },
  { code: 'wf', id: 'waf', name: 'West Africa', dayStart: 6, group: 'Africa', bbox: [4, 22, -18, 16] },
  { code: 'ef', id: 'eaf', name: 'East Africa', dayStart: 6, group: 'Africa', bbox: [-12, 18, 28, 52] },
  { code: 'sf', id: 'saf', name: 'Southern Africa', dayStart: 6, group: 'Africa', bbox: [-35, -10, 11, 41] },
  { code: 'in', id: 'ind', name: 'India', dayStart: 0, group: 'Asia-Pacific', bbox: [6, 36, 68, 97] },
  { code: 'se', id: 'sea', name: 'Southeast Asia', dayStart: 0, group: 'Asia-Pacific', bbox: [-11, 23, 92, 141] },
  { code: 'ph', id: 'phl', name: 'Philippines', dayStart: 0, group: 'Asia-Pacific', bbox: [4.5, 21, 116, 127] },
  { code: 'ea', id: 'eas', name: 'East Asia', dayStart: 18, group: 'Asia-Pacific', labelTz: 9, bbox: [18, 55, 100, 155] },
  { code: 'au', id: 'aus', name: 'Australia', dayStart: 18, group: 'Asia-Pacific', labelTz: 10, bbox: [-44, -10, 112, 155] },
  { code: 'nz', id: 'nzl', name: 'New Zealand', dayStart: 18, group: 'Asia-Pacific', labelTz: 12, bbox: [-48, -34, 166, 179] },
];

export const STORM_REGION_IDS = ['usa', 'eas', 'sam', 'aus', 'nzl', 'global', 'eur'];

export const REG_BY_CODE: Record<string, RegionDef> = Object.fromEntries(REGIONS.map((r) => [r.code, r]));
export const REG_BY_ID: Record<string, RegionDef> = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

export type CatLevel = 'none' | 'tstm' | 'mrgl' | 'slgt' | 'enh' | 'mdt' | 'high';

export const CAT_META: Record<CatLevel, { code: string; name: string; color: string; desc: string }> = {
  none: { code: '—', name: 'No severe risk', color: '#4d4b44', desc: 'Below general thunderstorm threshold.' },
  tstm: { code: 'TSTM', name: 'General Thunder', color: '#87a387', desc: 'General non-severe thunderstorms possible.' },
  mrgl: { code: 'MRGL', name: 'Marginal Risk', color: '#66a366', desc: 'Isolated severe storms possible; limited in duration and/or coverage.' },
  slgt: { code: 'SLGT', name: 'Slight Risk', color: '#ffe066', desc: 'Scattered severe storms possible; short-lived and/or not widespread.' },
  enh: { code: 'ENH', name: 'Enhanced Risk', color: '#ffa64d', desc: 'Numerous severe storms possible with varying levels of intensity.' },
  mdt: { code: 'MDT', name: 'Moderate Risk', color: '#ff6666', desc: 'Widespread severe storms likely; long-lived, intense events possible.' },
  high: { code: 'HIGH', name: 'High Risk', color: '#ff99cc', desc: 'Severe weather outbreak expected; sustained, high-impact storms.' },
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

export function pad2(n: number): string { return String(n).padStart(2, '0'); }

export function imgUrl(run: string, hazard: string, regionId: string, day: number, theme: 'dark' | 'light'): string {
  return `${GCS}/${run}/images/${hazard}_${regionId}_day${pad2(day)}_spc_${theme}.png`;
}

export function runDatetime(run: string): string {
  const parts = run.split('/');
  return parts[parts.length - 1] || '2026121000';
}

export function parseRunDate(run: string): Date {
  const dt = runDatetime(run);
  const y = Number(dt.slice(0, 4)) || 2026;
  const m = (Number(dt.slice(4, 6)) || 12) - 1;
  const d = Number(dt.slice(6, 8)) || 10;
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
  return new Date(base.getTime() + (day - 1) * 86400000 + labelTz * 3600000);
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

export interface LatestJson { currentRun: string; runs: string[]; updatedAt?: string; }

/* ── Availability probing (the CDN only publishes a subset per run) ── */
const availCache = new Map<string, boolean>();
const availInFlight = new Map<string, Promise<boolean>>();

export async function isAvailable(url: string): Promise<boolean> {
  const cached = availCache.get(url);
  if (cached !== undefined) return cached;
  const inflight = availInFlight.get(url);
  if (inflight) return inflight;
  const p = fetch(url, { method: 'HEAD' })
    .then((r) => { availCache.set(url, r.ok); availInFlight.delete(url); return r.ok; })
    .catch(() => { availCache.set(url, false); availInFlight.delete(url); return false; });
  availInFlight.set(url, p);
  return p;
}

export async function availableDays(run: string, regionId: string, theme: 'dark' | 'light' = 'dark'): Promise<number[]> {
  const res = await Promise.all(
    Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map(async (d) =>
      (await isAvailable(imgUrl(run, 'categorical', regionId, d, theme))) ? d : 0
    )
  );
  return res.filter(Boolean) as number[];
}

export async function availableRegions(run: string, theme: 'dark' | 'light' = 'dark'): Promise<string[]> {
  const out: string[] = [];
  await Promise.all(REGIONS.map(async (r) => {
    if (await isAvailable(imgUrl(run, 'categorical', r.id, 1, theme))) out.push(r.id);
  }));
  return out;
}

/* ── Outlook image analysis (categorical level read from the PNG) ── */
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rr = r / 255, gg = g / 255, bb = b / 255;
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rr) h = ((gg - bb) / d + (gg < bb ? 6 : 0)) * 60;
    else if (max === gg) h = ((bb - rr) / d + 2) * 60;
    else h = ((rr - gg) / d + 4) * 60;
  }
  return [h, s, l];
}

export function classifyCategoricalPixel(r: number, g: number, b: number): CatLevel | null {
  const [h, s, l] = rgbToHsl(r, g, b);
  if (s < 0.16 || l < 0.06) return null;
  const avg = (r + g + b) / 3;
  if (h >= 70 && h <= 175) {
    if (s >= 0.26) return 'mrgl';
    return avg >= 150 ? 'tstm' : 'mrgl';
  }
  if (h >= 38 && h < 70) return 'slgt';
  if (h >= 16 && h < 38) return 'enh';
  if (h >= 345 || h < 14) return 'mdt';
  if (h >= 262 && h < 345) return 'high';
  if (h >= 175 && h < 205) return 'tstm';
  return null;
}

export interface DayAnalysis { day: number; level: CatLevel; areaPct: number; counts: Partial<Record<CatLevel, number>>; }

const dayAnalysisCache = new Map<string, DayAnalysis[]>();

function loadImageCORS(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = url;
  });
}

export async function analyzeOutlookDays(
  run: string,
  regionId: string,
  theme: 'dark' | 'light' = 'dark',
  onProgress?: (done: number, total: number) => void
): Promise<DayAnalysis[]> {
  const cacheKey = `${run}:${regionId}:${theme}`;
  const cached = dayAnalysisCache.get(cacheKey);
  if (cached) return cached;

  const days = await availableDays(run, regionId, theme);
  const results: DayAnalysis[] = [];
  let done = 0;

  for (const d of days) {
    const url = imgUrl(run, 'categorical', regionId, d, theme);
    let analysis: DayAnalysis = { day: d, level: 'none', areaPct: 0, counts: {} };
    try {
      const img = await loadImageCORS(url);
      const cv = document.createElement('canvas');
      const w = 320;
      const h = Math.max(120, Math.round((img.height / img.width) * w));
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        const counts: Partial<Record<CatLevel, number>> = {};
        let total = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lvl = classifyCategoricalPixel(data[i], data[i + 1], data[i + 2]);
          if (!lvl) continue;
          counts[lvl] = (counts[lvl] || 0) + 1;
          total++;
        }
        if (total > 0) {
          const order: CatLevel[] = ['tstm', 'mrgl', 'slgt', 'enh', 'mdt', 'high'];
          let best: CatLevel = 'tstm';
          for (const o of order) if ((counts[o] || 0) > 0) best = o;
          analysis = { day: d, level: best, areaPct: +(((counts[best] || 0) / total) * 100).toFixed(1), counts };
        }
      }
    } catch { /* keep default */ }
    results.push(analysis);
    done++;
    onProgress?.(done, days.length);
  }

  dayAnalysisCache.set(cacheKey, results);
  return results;
}

/* ── Run pointer ── */
let latestCache: LatestJson | null = null;

export async function fetchLatest(force = false): Promise<LatestJson> {
  if (latestCache && !force) return latestCache;
  for (const base of [GCS, GCS_LIVE]) {
    try {
      const r = await fetch(`${base}/latest.json?t=${Date.now()}`);
      if (!r.ok) continue;
      const data = (await r.json()) as LatestJson;
      if (data?.currentRun) { latestCache = data; return data; }
    } catch { /* try next base */ }
  }
  if (latestCache) return latestCache;
  const fallback: LatestJson = {
    currentRun: FALLBACK_RUN,
    runs: ['wn3/a/2026121000', 'wn3/a/2026120900', 'wn3/a/2026120800', 'wn3/a/2026120700', 'wn3/a/2026120600', 'wn3/a/2026120500', 'wn3/a/2026120400'],
  };
  latestCache = fallback;
  return fallback;
}

export { reverseGeocodeName as reverseGeocode } from './geo';
