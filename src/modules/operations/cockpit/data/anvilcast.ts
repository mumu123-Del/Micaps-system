export const GCS = 'https://data.anvilcast.com';
export const GCS_LIVE = 'https://storage.googleapis.com/anvilcast-output';
export const ANVILCAST_ORIGIN = 'https://anvilcast.com';
export const MAX_DAYS = 14;
export const FALLBACK_RUN = 'wn3/a/2026121100';
export const ARCHIVE_FALLBACK_RUN = 'wn3/a/2026111200';

export interface HazardDef {
  id: string;
  label: string;
  abbr: string;
  color: string;
  trial?: boolean;
}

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

export interface LegendStop {
  pct: string;
  color: string;
}

function ramp(pcts: string[], colors: string[]): LegendStop[] {
  return pcts.map((pct, i) => ({ pct, color: colors[i] }));
}

const PCT_HIGH = ['5%', '10%', '20%', '30%', '50%', '70%', '90%'];
const PCT_LOW = ['2%', '5%', '10%', '15%', '30%', '45%', '60%'];

export const HAZARD_LEGENDS: Record<string, LegendStop[]> = {
  tornado: [
    { pct: '2%', color: '#199619' },
    { pct: '5%', color: '#96593b' },
    { pct: '10%', color: '#ffcd1a' },
    { pct: '15%', color: '#fe1b19' },
    { pct: '30%', color: '#ff19ff' },
    { pct: '45%', color: '#9c41ef' },
    { pct: '60%', color: '#295f96' },
  ],
  hail: [
    { pct: '2%', color: '#D3D3D3' },
    { pct: '5%', color: '#8B4513' },
    { pct: '10%', color: '#6B3008' },
    { pct: '15%', color: '#FFC200' },
    { pct: '30%', color: '#FF0000' },
    { pct: '45%', color: '#FF00FF' },
    { pct: '60%', color: '#8A2BE2' },
  ],
  wind: [
    { pct: '2%', color: '#D3D3D3' },
    { pct: '5%', color: '#8B4513' },
    { pct: '10%', color: '#6B3008' },
    { pct: '15%', color: '#FFC200' },
    { pct: '30%', color: '#FF0000' },
    { pct: '45%', color: '#FF00FF' },
    { pct: '60%', color: '#8A2BE2' },
    { pct: '75%', color: '#1a3a8a' },
    { pct: '90%', color: '#5b9bd5' },
  ],
  lightning: [
    { pct: '10%', color: '#A88672' },
    { pct: '40%', color: '#6AC4D8' },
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
  code: string;
  id: string;
  name: string;
  dayStart: number;
  group: string;
  labelTz?: number;
  since?: string;
  dayStartFrom?: { run: string; hour: number };
  bbox?: [number, number, number, number];
}

export const REGIONS: RegionDef[] = [
  { code: 'gl', id: 'global', name: 'Global', dayStart: 0, group: 'Global', bbox: [-60, 75, -180, 180] },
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
  { code: 'af', id: 'afr', name: 'Africa', dayStart: 6, group: 'Africa', since: '2026110200', bbox: [-35, 37, -18, 52] },
  { code: 'wf', id: 'waf', name: 'West Africa', dayStart: 6, group: 'Africa', since: '2026110200', bbox: [4, 22, -18, 16] },
  { code: 'ef', id: 'eaf', name: 'East Africa', dayStart: 6, group: 'Africa', since: '2026110200', bbox: [-12, 18, 28, 52] },
  { code: 'sf', id: 'saf', name: 'Southern Africa', dayStart: 6, group: 'Africa', since: '2026110200', bbox: [-35, -10, 11, 41] },
  { code: 'in', id: 'ind', name: 'India', dayStart: 0, group: 'Asia-Pacific', bbox: [6, 36, 68, 97] },
  { code: 'se', id: 'sea', name: 'Southeast Asia', dayStart: 0, group: 'Asia-Pacific', bbox: [-11, 23, 92, 141] },
  { code: 'ph', id: 'phl', name: 'Philippines', dayStart: 0, group: 'Asia-Pacific', bbox: [4.5, 21, 116, 127] },
  { code: 'ea', id: 'eas', name: 'East Asia', dayStart: 0, dayStartFrom: { run: '2026110200', hour: 18 }, group: 'Asia-Pacific', labelTz: 9, bbox: [18, 55, 100, 155] },
  { code: 'au', id: 'aus', name: 'Australia', dayStart: 0, dayStartFrom: { run: '2026110200', hour: 18 }, group: 'Asia-Pacific', labelTz: 10, bbox: [-44, -10, 112, 155] },
  { code: 'nz', id: 'nzl', name: 'New Zealand', dayStart: 18, group: 'Asia-Pacific', labelTz: 12, since: '2026110200', bbox: [-48, -34, 166, 179] },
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

export function getDayStart(reg: RegionDef, run: string): number {
  if (reg.dayStartFrom && runDatetime(run) >= reg.dayStartFrom.run) {
    return reg.dayStartFrom.hour;
  }
  return reg.dayStart;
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

import { omFetchJson, reversePlace } from '../utils/geo';

export interface SummaryJson {
  run: string;
  region: string;
  hazards: Record<string, Record<string, SummaryPeak>>;
  source?: 'anvilcast' | 'open-meteo';
}

export const CACHED_20261211_REGIONS = new Set(['global', 'usa', 'bra', 'sam', 'eur', 'ind', 'eas', 'aus', 'nzl']);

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
const revGeoCache = new Map<string, string>();
const preloaded = new Set<string>();

export function preloadImage(url: string): void {
  if (preloaded.has(url) || preloaded.size > 60) return;
  preloaded.add(url);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
}

export async function fetchLatest(force = false): Promise<LatestJson> {
  if (latestCache && !force) return latestCache;
  for (const base of [GCS_LIVE, GCS]) {
    try {
      const r = await fetch(`${base}/latest.json?t=${Date.now()}`);
      if (!r.ok) continue;
      const data = (await r.json()) as LatestJson;
      if (data?.currentRun) {
        const runs = Array.from(new Set([FALLBACK_RUN, data.currentRun, ...(data.runs || [])])).sort().reverse();
        const normalized: LatestJson = { currentRun: runs[0] || data.currentRun, runs };
        latestCache = normalized;
        return normalized;
      }
    } catch {
      continue;
    }
  }
  if (latestCache) return latestCache;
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

async function computeOpenMeteoSummary(run: string, regionId: string): Promise<SummaryJson | null> {
  const reg = REG_BY_ID[regionId] || REG_BY_ID.global;
  const [minLat, maxLat, minLon, maxLon] = reg.bbox || [-45, 60, -140, 150];
  const lats: number[] = [];
  const lons: number[] = [];
  // 4x3 = 12 representative points inside the region bbox (low API cost)
  for (let j = 0; j < 3; j++) {
    const la = minLat + ((maxLat - minLat) * (j + 0.5)) / 3;
    for (let i = 0; i < 4; i++) {
      const lo = minLon + ((maxLon - minLon) * (i + 0.5)) / 4;
      lats.push(Number(Math.max(-62, Math.min(72, la)).toFixed(2)));
      lons.push(Number(Math.max(-175, Math.min(175, lo)).toFixed(2)));
    }
  }
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lats.join(',')}&longitude=${lons.join(',')}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max` +
      `&hourly=cape,cloud_cover,visibility,relative_humidity_2m&forecast_days=14&timezone=UTC`;
    const raw = await omFetchJson(url, 900_000);
    const arr: any[] = Array.isArray(raw) ? raw : [raw];
    const keys = [
      'tornado', 'hail', 'wind', 'lightning',
      'flash_flood', 'heavy_rain', 'snow', 'freezing_rain',
      'gusts', 'fog', 'low_cloud', 'low_visibility',
    ];
    const hazards: Record<string, Record<string, SummaryPeak>> = {};
    for (const k of keys) hazards[k] = {};

    for (let d = 1; d <= MAX_DAYS; d++) {
      const di = d - 1;
      const h0 = di * 24, h1 = h0 + 24;
      const best: Record<string, SummaryPeak> = {};
      for (const k of keys) best[k] = { p: 0, lat: lats[0], lon: lons[0] };

      arr.forEach((item, idx) => {
        const la = lats[idx], lo = lons[idx];
        const sliceMax = (key: string) => {
          const vals = (item.hourly?.[key] || []).slice(h0, h1).filter((v: any) => typeof v === 'number');
          return vals.length ? Math.max(...vals) : 0;
        };
        const sliceMin = (key: string) => {
          const vals = (item.hourly?.[key] || []).slice(h0, h1).filter((v: any) => typeof v === 'number');
          return vals.length ? Math.min(...vals) : 10000;
        };
        const cape = sliceMax('cape');
        const gust = item.daily?.wind_gusts_10m_max?.[di] ?? 0;
        const wind = item.daily?.wind_speed_10m_max?.[di] ?? 0;
        const precip = item.daily?.precipitation_sum?.[di] ?? 0;
        const snow = item.daily?.snowfall_sum?.[di] ?? 0;
        const wcode = item.daily?.weather_code?.[di] ?? 0;
        const tMax = item.daily?.temperature_2m_max?.[di] ?? 10;
        const tMin = item.daily?.temperature_2m_min?.[di] ?? 0;
        const rh = sliceMax('relative_humidity_2m');
        const cloud = sliceMax('cloud_cover');
        const vis = sliceMin('visibility');

        const probs: Record<string, number> = {
          tornado: Math.min(0.45, (cape > 800 && gust > 45 ? 0.04 : 0) + Math.max(0, (cape - 500) / 15000) + Math.max(0, (gust - 55) / 350)),
          hail: Math.min(0.60, (cape > 600 ? (cape - 400) / 9000 : 0) + (precip > 8 ? 0.04 : 0)),
          wind: Math.min(0.75, Math.max(0, (gust - 35) / 140) + (cape > 1000 ? 0.05 : 0)),
          lightning: Math.min(0.95, Math.max(0, (cape - 80) / 1800) + ([95, 96, 99].includes(wcode) ? 0.35 : 0)),
          flash_flood: Math.min(0.9, Math.max(0, (precip - 10) / 90)),
          heavy_rain: Math.min(0.95, precip / 45),
          snow: Math.min(0.95, snow / 10),
          freezing_rain: tMin <= 0.5 && tMax >= -2 && precip >= 1 ? Math.min(0.8, 0.15 + precip * 0.05) : 0,
          gusts: Math.min(0.95, Math.max(0, (gust - 45) / 80)),
          fog: rh > 85 && wind < 14 ? Math.min(0.9, (rh - 80) / 22) : Math.max(0, (rh - 90) / 25),
          low_cloud: Math.min(0.95, cloud / 100),
          low_visibility: Math.min(0.95, Math.max(0, (8000 - vis) / 8000)),
        };

        for (const k of keys) {
          if (probs[k] > best[k].p) {
            best[k] = { p: Number(probs[k].toFixed(4)), lat: la, lon: lo };
          }
        }
      });

      for (const k of keys) hazards[k][String(d)] = best[k];
    }

    return { run, region: regionId, hazards, source: 'open-meteo' };
  } catch {
    return null;
  }
}

let upstreamSummaryDead = false;

export async function fetchSummary(run: string, regionId: string): Promise<SummaryJson | null> {
  const key = `${run}:${regionId}`;
  if (summaryCache.has(key)) return summaryCache.get(key)!;

  if (!upstreamSummaryDead) {
    try {
      const r = await fetch(`${GCS_LIVE}/${run}/summary/${regionId}.json`);
      if (r.ok) {
        const data = (await r.json()) as SummaryJson;
        data.source = 'anvilcast';
        summaryCache.set(key, data);
        return data;
      }
      if (r.status === 404) upstreamSummaryDead = true;
    } catch {
      // fall through
    }
  }

  const live = await computeOpenMeteoSummary(run, regionId);
  if (live) summaryCache.set(key, live);
  return live;
}

let upstreamSpotDead = false;

export async function fetchSpot(run: string, regionId: string): Promise<SpotJson | null> {
  const key = `${run}:${regionId}`;
  if (spotCache.has(key)) return spotCache.get(key)!;
  if (upstreamSpotDead) return null;
  try {
    const r = await fetch(`${GCS_LIVE}/${run}/spot/${regionId}.json`);
    if (!r.ok) {
      if (r.status === 404) upstreamSpotDead = true;
      return null;
    }
    const data = (await r.json()) as SpotJson;
    spotCache.set(key, data);
    return data;
  } catch {
    return null;
  }
}

export async function reverseGeocode(lat: number, lon: number): Promise<string> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (revGeoCache.has(key)) return revGeoCache.get(key)!;
  const label = await reversePlace(lat, lon, 'en');
  revGeoCache.set(key, label);
  return label;
}

/** Bilinear interpolation matching anvilcast.js interpolateGrid */
function findBracket(arr: number[], val: number): [number, number] {
  if (arr.length < 2) return [0, 0];
  const asc = arr[0] < arr[arr.length - 1];
  let idx = 0;
  if (asc) {
    if (val <= arr[0]) idx = 0;
    else if (val >= arr[arr.length - 1]) idx = arr.length - 2;
    else {
      for (let i = 0; i < arr.length - 1; i++) {
        if (val >= arr[i] && val <= arr[i + 1]) { idx = i; break; }
      }
    }
  } else {
    if (val >= arr[0]) idx = 0;
    else if (val <= arr[arr.length - 1]) idx = arr.length - 2;
    else {
      for (let i = 0; i < arr.length - 1; i++) {
        if (val <= arr[i] && val >= arr[i + 1]) { idx = i; break; }
      }
    }
  }
  const range = arr[idx + 1] - arr[idx];
  const f = range !== 0 ? Math.max(0, Math.min(1, (val - arr[idx]) / range)) : 0;
  return [idx, f];
}

export function interpolateSpotSeries(
  lats: number[],
  lons: number[],
  grid: number[],
  nLen: number,
  scale: number,
  lat: number,
  lon: number
): number[] {
  const nLon = lons.length;
  const [li, fy] = findBracket(lats, lat);
  const [lj, fx] = findBracket(lons, lon);
  const li1 = Math.min(lats.length - 1, li + 1);
  const lj1 = Math.min(lons.length - 1, lj + 1);
  const b00 = (li * nLon + lj) * nLen;
  const b01 = (li * nLon + lj1) * nLen;
  const b10 = (li1 * nLon + lj) * nLen;
  const b11 = (li1 * nLon + lj1) * nLen;
  const out = new Array<number>(nLen);
  for (let s = 0; s < nLen; s++) {
    const v00 = (grid[b00 + s] || 0) * scale;
    const v01 = (grid[b01 + s] || 0) * scale;
    const v10 = (grid[b10 + s] || 0) * scale;
    const v11 = (grid[b11 + s] || 0) * scale;
    const top = v00 * (1 - fx) + v01 * fx;
    const bot = v10 * (1 - fx) + v11 * fx;
    out[s] = top * (1 - fy) + bot * fy;
  }
  return out;
}

export function pickRegionForCoords(lat: number, lon: number): RegionDef {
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
  return `${v.toFixed(1)}%`;
}
