import { eq } from 'drizzle-orm';
import { gunzipSync } from 'node:zlib';
import { decodeRadarGrid } from './nexradDecode';
import type { RadarGrid, RadarProduct, RadarSite } from './nexradGrid';
import { parseMetarCloudBases, type CloudBaseSnapshot } from './metarCloudBase';
import { db } from '@/db';
import { SEED_STATIONS } from '@/db/seedData';
import { ensureSeeded } from '@/db/ensureSeed';
import { stations as stationsTable, weatherCache } from '@/db/schema';
import type {
  LiveCrossSectionPayload,
  LiveGridPayload,
  LiveRadarPayload,
  LiveSoundingPayload,
  LiveStationSeries,
  LiveStationsPayload,
  NwpModel,
  PressureLevel,
  SoundingLevel,
} from './types';
import { haversineKm, tempRhToDewpoint } from './weatherData';

const GRID_TTL_MS = 10 * 60 * 1000; // 10 min
import { CLOUD_FIELDS, cloudAxes, type CloudGrid, type CloudStep } from './cloudGrid';
import { monitoringGrid, wrapLongitude } from './monitoringRegion';
const STATIONS_TTL_MS = 10 * 60 * 1000; // 10 min
const SOUNDING_TTL_MS = 15 * 60 * 1000; // 15 min
const RADAR_TTL_MS = 5 * 60 * 1000; // 5 min
const UPSTREAM_TIMEOUT_MS = 15000;

export const UPSTREAM_MODEL_MAP: Record<NwpModel, { apiModel: string; label: string }> = {
  OBS: { apiModel: 'gfs_global', label: 'NOAA GFS 实时分析' },
  ECMWF: { apiModel: 'ecmwf_ifs025', label: 'ECMWF IFS 0.25°' },
  GRAPES: { apiModel: 'cma_grapes_global', label: 'CMA-GFS / GRAPES' },
};

const UPPER_LEVELS: Exclude<PressureLevel, 'surface'>[] = ['925', '850', '700', '500', '200'];
const SOUNDING_PRESSURES = [1000, 975, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300, 250, 200, 150, 100];
const CROSS_SECTION_PRESSURES = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200];


interface MemEntry<T> {
  payload: T;
  fetchedAt: string;
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __micapsMemCache?: Map<string, MemEntry<unknown>>;
  __micapsInflight?: Map<string, Promise<unknown>>;
};
const memCache = g.__micapsMemCache ?? new Map<string, MemEntry<unknown>>();
const inflight = g.__micapsInflight ?? new Map<string, Promise<unknown>>();
g.__micapsMemCache = memCache;
g.__micapsInflight = inflight;

function round1(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.round(n * 10) / 10;
}

function round0(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.round(n);
}

import {upstreamAvailable,upstreamLimited} from './upstreamCooldown';
async function fetchJsonTimeout<T>(url: string, timeoutMs = UPSTREAM_TIMEOUT_MS): Promise<T> {
  if(process.env.MICAPS_CACHE_ONLY==='1') throw new Error('离线核验：已暂停实时取数。');
  if(new URL(url).hostname.endsWith('open-meteo.com'))upstreamAvailable();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      if(new URL(url).hostname.endsWith('open-meteo.com'))upstreamLimited(res,body);
      throw new Error(`Upstream HTTP ${res.status}: ${body.slice(0, 180)}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function remember(key: string, entry: MemEntry<unknown>) {
  memCache.set(key, entry);
  if (!key.startsWith('live:field:')) return;
  const keys = [...memCache.keys()].filter(k => k.startsWith('live:field:'));
  if (keys.length > 40) memCache.delete(keys[0]);
}

export async function withTwoTierCache<T extends { fetchedAt: string; expiresAt?: string; cached: boolean; stale?: boolean }>(
  cacheKey: string,
  source: string,
  ttlMs: number,
  force: boolean,
  fetcher: (fetchedAtIso: string, expiresAtIso: string) => Promise<T>
): Promise<T> {
  const now = Date.now();
  let staleCandidate: T | null = null;

  // 1. Check in-memory cache
  const mem = memCache.get(cacheKey) as MemEntry<T> | undefined;
  if (mem) {
    staleCandidate = mem.payload;
    if (!force && mem.expiresAt > now) {
      return { ...mem.payload, cached: true, stale: false };
    }
  }

  // 2. Check PostgreSQL persistent cache
  if (!force || !staleCandidate) {
    try {
      const [row] = await db
        .select()
        .from(weatherCache)
        .where(eq(weatherCache.cacheKey, cacheKey))
        .limit(1);
      if (row) {
        const expMs = row.expiresAt.getTime();
        const stored = row.payload as T;
        staleCandidate = {
          ...stored,
          fetchedAt: row.fetchedAt.toISOString(),
          expiresAt: row.expiresAt.toISOString(),
        };
        remember(cacheKey, { payload: staleCandidate, fetchedAt: staleCandidate.fetchedAt, expiresAt: expMs });
        if (!force && expMs > now) {
          return { ...staleCandidate, cached: true, stale: false };
        }
      }
    } catch (dbErr) {
      console.warn(`weather_cache read warning (${cacheKey}):`, dbErr);
    }
  }

  if (process.env.MICAPS_CACHE_ONLY === '1') {
    if (!staleCandidate) throw new Error('离线核验：无匹配缓存，未向上游请求。');
    return { ...staleCandidate, cached: true, stale: true };
  }

  // 3. Deduplicate concurrent upstream fetches
  const existingJob = inflight.get(cacheKey) as Promise<T> | undefined;
  if (existingJob) {
    return existingJob;
  }

  const job = (async (): Promise<T> => {
    const fetchedAtDate = new Date();
    const expiresAtDate = new Date(fetchedAtDate.getTime() + ttlMs);
    const fetchedAtIso = fetchedAtDate.toISOString();
    const expiresAtIso = expiresAtDate.toISOString();
    try {
      const fresh = await Promise.resolve().then(() => fetcher(fetchedAtIso, expiresAtIso));
      remember(cacheKey, {
        payload: fresh,
        fetchedAt: fetchedAtIso,
        expiresAt: expiresAtDate.getTime(),
      });
      await db
        .insert(weatherCache)
        .values({
          cacheKey,
          source,
          payload: fresh,
          fetchedAt: fetchedAtDate,
          expiresAt: expiresAtDate,
        })
        .onConflictDoUpdate({
          target: weatherCache.cacheKey,
          set: {
            source,
            payload: fresh,
            fetchedAt: fetchedAtDate,
            expiresAt: expiresAtDate,
          },
        })
        .catch((err) => console.warn(`weather_cache write warning (${cacheKey}):`, err));
      return { ...fresh, cached: false, stale: false };
    } catch (err) {
      if (staleCandidate) {
        console.warn(`Upstream fetch failed for ${cacheKey}, serving stale cached snapshot:`, err);
        return { ...staleCandidate, cached: true, stale: true };
      }
      throw err;
    } finally {
      inflight.delete(cacheKey);
    }
  })();

  inflight.set(cacheKey, job);
  return job;
}

interface OpenMeteoPointResponse {
  elevation?: number;
  hourly?: {
    time?: string[];
    [key: string]: (number | null)[] | string[] | undefined;
  };
}

function asArrayResponse(raw: OpenMeteoPointResponse | OpenMeteoPointResponse[]): OpenMeteoPointResponse[] {
  return Array.isArray(raw) ? raw : [raw];
}

export async function getLiveStations(model: NwpModel, force = false): Promise<LiveStationsPayload> {
  const m = UPSTREAM_MODEL_MAP[model];
  const cacheKey = `live:stations:v1:${model}`;

  return withTwoTierCache<LiveStationsPayload>(cacheKey, m.apiModel, STATIONS_TTL_MS, force, async (fetchedAt, expiresAt) => {
    const t0 = Date.now();
    // The DMZ uses only the bundled public station catalog, not business seed tables.
    const stationRows = await (async () => {
      if (process.env.MICAPS_WEB_PUBLIC === '1' && process.env.MICAPS_WEB_DMZ === '1') return SEED_STATIONS;
      await ensureSeeded();
      return db.select().from(stationsTable);
    })();
    const hourlyVars = [
      'pressure_msl',
      'temperature_2m',
      'relative_humidity_2m',
      'dew_point_2m',
      'wind_speed_10m',
      'wind_direction_10m',
      'cloud_cover',
      'precipitation',
      'weather_code',
      ...UPPER_LEVELS.flatMap((l) => [
        `geopotential_height_${l}hPa`,
        `temperature_${l}hPa`,
        `relative_humidity_${l}hPa`,
        `wind_speed_${l}hPa`,
        `wind_direction_${l}hPa`,
      ]),
    ].join(',');

    // Split into 2 parallel batches for fastest tail latency
    const mid = Math.ceil(stationRows.length / 2);
    const chunks = [stationRows.slice(0, mid), stationRows.slice(mid)].filter((c) => c.length > 0);
    const results = await Promise.all(
      chunks.map(async (chunk) => {
        const lats = chunk.map((s) => s.lat.toFixed(2)).join(',');
        const lons = chunk.map((s) => s.lon.toFixed(2)).join(',');
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&models=${m.apiModel}&hourly=${hourlyVars}&forecast_hours=51&temporal_resolution=hourly_3&wind_speed_unit=ms&timezone=GMT`;
        const json = await fetchJsonTimeout<OpenMeteoPointResponse | OpenMeteoPointResponse[]>(url);
        return asArrayResponse(json);
      })
    );

    const flat = results.flat();
    const times = (flat[0]?.hourly?.time as string[] | undefined) ?? [];
    const stationsMap: Record<string, LiveStationSeries> = {};

    const numSeries = (h: NonNullable<OpenMeteoPointResponse['hourly']>, key: string, integer = false, fb = 0) => {
      const src = (h[key] as (number | null)[] | undefined) ?? [];
      return times.map((_, i) => (integer ? round0(src[i], fb) : round1(src[i], fb)));
    };

    stationRows.forEach((st, idx) => {
      const h = flat[idx]?.hourly;
      if (!h) return;
      const t2m = numSeries(h, 'temperature_2m', false, 10);
      const rh2m = numSeries(h, 'relative_humidity_2m', true, 50);
      const tdRaw = h.dew_point_2m as (number | null)[] | undefined;
      const td2m = times.map((_, i) =>
        typeof tdRaw?.[i] === 'number' && Number.isFinite(tdRaw[i] as number)
          ? round1(tdRaw[i])
          : round1(tempRhToDewpoint(t2m[i], rh2m[i]))
      );
      const levels = {} as LiveStationSeries['levels'];
      for (const lvl of UPPER_LEVELS) {
        levels[lvl] = {
          h: numSeries(h, `geopotential_height_${lvl}hPa`, true, 0),
          t: numSeries(h, `temperature_${lvl}hPa`, false, 0),
          rh: numSeries(h, `relative_humidity_${lvl}hPa`, true, 50),
          ws: numSeries(h, `wind_speed_${lvl}hPa`, false, 0),
          wd: numSeries(h, `wind_direction_${lvl}hPa`, true, 0),
        };
      }
      stationsMap[st.id] = {
        mslp: numSeries(h, 'pressure_msl', false, 1013.2),
        t2m,
        td2m,
        rh2m,
        ws10: numSeries(h, 'wind_speed_10m', false, 0),
        wd10: numSeries(h, 'wind_direction_10m', true, 0),
        cloud: numSeries(h, 'cloud_cover', true, 0),
        precip: numSeries(h, 'precipitation', false, 0),
        wmo: numSeries(h, 'weather_code', true, 0),
        levels,
      };
    });

    return {
      model,
      upstreamModel: m.apiModel,
      sourceLabel: m.label,
      times,
      fetchedAt,
      expiresAt,
      cached: false,
      latencyMs: Date.now() - t0,
      stationCount: Object.keys(stationsMap).length,
      stations: stationsMap,
    };
  });
}

export async function getLiveGrid(
  model: NwpModel,
  level: PressureLevel,
  force = false,
  region = 'east-asia',
): Promise<LiveGridPayload> {
  const m = UPSTREAM_MODEL_MAP[model];
  const cacheKey = `live:grid:${level === 'surface' ? 'v2' : 'v1'}:${model}:${level}${region === 'east-asia' ? '' : `:${region}`}`;
  const { lats: gridLats, lons: gridLons } = monitoringGrid(region);

  return withTwoTierCache<LiveGridPayload>(cacheKey, m.apiModel, GRID_TTL_MS, force, async (fetchedAt, expiresAt) => {
    const t0 = Date.now();
    const coords: [number, number][] = [];
    for (const lat of gridLats) {
      for (const lon of gridLons) {
        coords.push([lat, lon]);
      }
    }

    const isSurface = level === 'surface';
    const upperFields = [`geopotential_height_${level}hPa`, `temperature_${level}hPa`, `relative_humidity_${level}hPa`, `wind_speed_${level}hPa`, `wind_direction_${level}hPa`];
    const hourlyVars = isSurface
      ? 'pressure_msl,temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,cloud_cover,precipitation'
      : upperFields.join(',');

    const mid = Math.ceil(coords.length / 2);
    const chunks = [coords.slice(0, mid), coords.slice(mid)];
    const parts = await Promise.all(
      chunks.map(async (chunk) => {
        const lats = chunk.map((c) => c[0]).join(',');
        const lons = chunk.map((c) => wrapLongitude(c[1])).join(',');
        const requestGrid = async (vars: string) => {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&models=${m.apiModel}&hourly=${vars}&forecast_hours=51&temporal_resolution=hourly_3&wind_speed_unit=ms&timezone=GMT`;
          return asArrayResponse(await fetchJsonTimeout<OpenMeteoPointResponse | OpenMeteoPointResponse[]>(url));
        };
        if (!isSurface) return requestGrid(hourlyVars);
        try {
          return await requestGrid(`${hourlyVars},wind_gusts_10m`);
        } catch {
          // Some upstream models do not supply gusts. Preserve the mean-wind product.
          return requestGrid(hourlyVars);
        }
      })
    );

    if (parts.some((part, i) => part.length !== chunks[i].length)) throw new Error('格点响应数量不匹配');
    const flat = parts.flat();
    const times = (flat[0]?.hourly?.time as string[] | undefined) ?? [];
    if (!times.length) throw new Error('网格未返回有效时次');
    if (!isSurface && flat.some(point => upperFields.some(key => {
      const values = point.hourly?.[key];
      return !Array.isArray(values) || values.length !== times.length || values.some(v => typeof v !== 'number' || !Number.isFinite(v));
    }))) throw new Error(`${m.label} ${level} hPa 当前网格资料缺测或不完整；不以其他层代替。`);
    const nPts = coords.length;
    const nT = times.length;

    const primary: number[][] = Array.from({ length: nT }, () => new Array<number>(nPts));
    const temp: number[][] = Array.from({ length: nT }, () => new Array<number>(nPts));
    const rh: number[][] = Array.from({ length: nT }, () => new Array<number>(nPts));
    const windSpeed: number[][] = Array.from({ length: nT }, () => new Array<number>(nPts));
    const windDir: number[][] = Array.from({ length: nT }, () => new Array<number>(nPts));
    const wind10mRaw = isSurface ? times.map(() => new Array<number | null>(nPts).fill(null)) : undefined;
    const gust10mRaw = isSurface ? times.map(() => new Array<number | null>(nPts).fill(null)) : undefined;
    const cloud = isSurface ? Array.from({ length: nT }, () => new Array<number>(nPts)) : undefined;
    const precip = isSurface ? Array.from({ length: nT }, () => new Array<number>(nPts)) : undefined;

    const pKey = isSurface ? 'pressure_msl' : `geopotential_height_${level}hPa`;
    const tKey = isSurface ? 'temperature_2m' : `temperature_${level}hPa`;
    const rKey = isSurface ? 'relative_humidity_2m' : `relative_humidity_${level}hPa`;
    const wsKey = isSurface ? 'wind_speed_10m' : `wind_speed_${level}hPa`;
    const wdKey = isSurface ? 'wind_direction_10m' : `wind_direction_${level}hPa`;

    for (let p = 0; p < nPts; p++) {
      const h = flat[p]?.hourly;
      const pArr = h?.[pKey] as (number | null)[] | undefined;
      const tArr = h?.[tKey] as (number | null)[] | undefined;
      const rArr = h?.[rKey] as (number | null)[] | undefined;
      const wsArr = h?.[wsKey] as (number | null)[] | undefined;
      const wdArr = h?.[wdKey] as (number | null)[] | undefined;
      const gustArr = h?.wind_gusts_10m as (number | null)[] | undefined;
      const utcIndex = new Map((h?.time as string[] | undefined)?.map((time, i) => [time, i]));
      const cArr = isSurface ? (h?.cloud_cover as (number | null)[] | undefined) : undefined;
      const prArr = isSurface ? (h?.precipitation as (number | null)[] | undefined) : undefined;

      for (let t = 0; t < nT; t++) {
        const rawP = pArr?.[t];
        // Convert upper-air gpm to dagpm to follow MICAPS convention
        primary[t][p] = isSurface
          ? round1(rawP, 1013.2)
          : round1(typeof rawP === 'number' ? rawP / 10 : 560, 560);
        temp[t][p] = round1(tArr?.[t], 0);
        rh[t][p] = round0(rArr?.[t], 50);
        windSpeed[t][p] = round1(wsArr?.[t], 0);
        windDir[t][p] = round0(wdArr?.[t], 0);
        const i = utcIndex.get(times[t]);
        if (i !== undefined) {
          const ws = wsArr?.[i], gust = gustArr?.[i];
          if (wind10mRaw && typeof ws === 'number' && Number.isFinite(ws) && ws >= 0) wind10mRaw[t][p] = ws;
          if (gust10mRaw && typeof gust === 'number' && Number.isFinite(gust) && gust >= 0) gust10mRaw[t][p] = gust;
        }
        if (cloud) cloud[t][p] = round0(cArr?.[t], 0);
        if (precip) precip[t][p] = round1(prArr?.[t], 0);
      }
    }

    return {
      model,
      upstreamModel: m.apiModel,
      sourceLabel: m.label,
      level,
      region,
      lats: gridLats,
      lons: gridLons,
      times,
      fetchedAt,
      expiresAt,
      cached: false,
      latencyMs: Date.now() - t0,
      primary,
      temp,
      rh,
      windSpeed,
      windDir,
      wind10mRaw,
      gust10mRaw,
      cloud,
      precip,
    };
  });
}

let cloudJobs = 0;
export async function getCloudGrid(model: NwpModel, lat: number, lon: number, step: CloudStep): Promise<CloudGrid> {
  const { centerLat, centerLon, lats, lons } = cloudAxes(lat, lon, step);
  const source = UPSTREAM_MODEL_MAP[model].apiModel;
  return withTwoTierCache(`live:cloud:v3:${model}:${centerLat}:${centerLon}:${step}`, source, GRID_TTL_MS, false, async (fetchedAt, expiresAt) => {
    if (cloudJobs >= 2) throw new Error('云量源繁忙，请稍后重试');
    cloudJobs++;
    try {
      // Interpolate only within the finite source stencil. Its spacing is not the model's native resolution.
      const bilinear = step === '0.10';
      const sourceAxes = bilinear ? cloudAxes(centerLat, centerLon, '0.25') : { lats, lons };
      const coords = sourceAxes.lats.flatMap(la => sourceAxes.lons.map(lo => [la, wrapLongitude(lo)]));
      const flat: OpenMeteoPointResponse[] = [];
      // Limit each URL and total work; finer grids are regional rather than global mosaics.
      for (let start = 0; start < coords.length; start += 180) {
        const results = await Promise.all([coords.slice(start, start + 90), coords.slice(start + 90, start + 180)].filter(c => c.length).map(async chunk => {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${chunk.map(v => v[0]).join(',')}&longitude=${chunk.map(v => v[1]).join(',')}&models=${source}&hourly=${CLOUD_FIELDS.join(',')}&forecast_days=2&cell_selection=nearest&timezone=GMT`;
          const points = asArrayResponse(await fetchJsonTimeout<OpenMeteoPointResponse | OpenMeteoPointResponse[]>(url, 9000));
          if (points.length !== chunk.length) throw new Error('云量响应点数不匹配');
          return points;
        }));
        flat.push(...results.flat());
      }
      const times = (flat[0]?.hourly?.time as string[] | undefined) ?? [];
      if (!times.length) throw new Error('无有效云量时次');
      const aligned = flat.map(point => new Map((point.hourly?.time as string[] | undefined)?.map((time, i) => [time, i])));
      const fields = Object.fromEntries(CLOUD_FIELDS.map(key => [key, times.map(time => flat.map((point, p) => {
        const i = aligned[p].get(time);
        const raw = point.hourly?.[key];
        const value = i !== undefined && Array.isArray(raw) ? raw[i] : null;
        return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
      }))])) as CloudGrid['fields'];
      if (bilinear) for (const key of CLOUD_FIELDS) {
        fields[key] = fields[key].map(row => lats.flatMap(lat => lons.map(lon => {
          const y = (lat - sourceAxes.lats[0]) * 4, x = (lon - sourceAxes.lons[0]) * 4;
          const r = Math.min(7, Math.floor(y)), c = Math.min(7, Math.floor(x));
          const sum = [[r, c, (1 - y + r) * (1 - x + c)], [r + 1, c, (y - r) * (1 - x + c)],
            [r, c + 1, (1 - y + r) * (x - c)], [r + 1, c + 1, (y - r) * (x - c)]] as const;
          let value = 0;
          for (const [iy, ix, weight] of sum) {
            if (weight <= 1e-8) continue;
            const point = row[iy * sourceAxes.lons.length + ix];
            if (point == null) return null;
            value += point * weight;
          }
          return Math.round(value * 10) / 10;
        })));
      }
      return { model: source, fetchedAt, expiresAt, cached: false, lats, lons, times, fields, method: bilinear ? 'bilinear' : 'nearest' };
    } finally { cloudJobs--; }
  });
}

const NEXRAD_SOURCE = 'https://unidata-nexrad-level3.s3.amazonaws.com/';
let nexradJobs = 0;
export async function getNexradGrid(site: RadarSite, product: RadarProduct, step: CloudStep): Promise<RadarGrid> {
  return withTwoTierCache(`live:nexrad:v1:${site}:${product}:${step}`, 'noaa-nexrad-level3', RADAR_TTL_MS, false, async (fetchedAt, expiresAt) => {
    if (nexradJobs >= 3) throw new Error('雷达服务忙');
    nexradJobs++;
    try {
      const signal = AbortSignal.timeout(25_000);
      const now = Date.parse(fetchedAt);
      let key: string | undefined;
      for (const time of [now, now - 86400_000]) {
        const prefix = `${site}_${product}_${new Date(time).toISOString().slice(0, 10).replaceAll('-', '_')}_`;
        const list = await fetch(`${NEXRAD_SOURCE}?list-type=2&prefix=${prefix}`, { signal, cache: 'no-store', redirect: 'error' });
        if (!list.ok || Number(list.headers.get('content-length')) > 1_000_000) throw new Error('雷达目录不可用');
        const xml = await list.text();
        if (xml.length > 1_000_000 || xml.includes('<IsTruncated>true</IsTruncated>')) throw new Error('雷达目录不完整');
        key = [...xml.matchAll(/<Key>([A-Z]{3}_N0[BG]_\d{4}(?:_\d{2}){5})<\/Key>/g)].map(m => m[1]).filter(k => k.startsWith(prefix)).sort().at(-1);
        if (key) break;
      }
      if (!key) throw new Error('没有雷达扫描');
      const res = await fetch(`${NEXRAD_SOURCE}${key}`, { signal, cache: 'no-store', redirect: 'error' });
      const bytes = Number(res.headers.get('content-length'));
      if (!res.ok || bytes < 150 || bytes > 2_000_000) throw new Error('雷达报文不可用');
      const grid = decodeRadarGrid(Buffer.from(await res.arrayBuffer()), product, step);
      const age = now - Date.parse(grid.scanTime);
      if (age > 90 * 60_000 || age < -5 * 60_000) throw new Error('无近期雷达扫描');
      return { ...grid, site, product, fetchedAt, expiresAt, cached: false };
    } finally { nexradJobs--; }
  });
}

export async function getMetarCloudBases(): Promise<CloudBaseSnapshot> {
  return withTwoTierCache('live:metar-cloud-base:v1', 'noaa-awc-metar', RADAR_TTL_MS, false, async (fetchedAt, expiresAt) => {
    const res = await fetch('https://aviationweather.gov/data/cache/metars.cache.csv.gz', {
      cache: 'no-store', signal: AbortSignal.timeout(12_000), redirect: 'error',
    });
    if (!res.ok || !res.body) throw new Error(`METAR HTTP ${res.status}`);
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 2 * 1024 * 1024) throw new Error('METAR 压缩快照超过大小限制');
        chunks.push(value);
      }
    } finally { await reader.cancel().catch(() => {}); }
    const csv = gunzipSync(Buffer.concat(chunks), { maxOutputLength: 8 * 1024 * 1024 }).toString('utf8');
    return { fetchedAt, expiresAt, cached: false, reports: parseMetarCloudBases(csv, fetchedAt) };
  });
}

export async function getLiveRadar(force = false): Promise<LiveRadarPayload> {
  const cacheKey = 'live:radar:rainviewer:v1';
  return withTwoTierCache<LiveRadarPayload>(cacheKey, 'rainviewer', RADAR_TTL_MS, force, async (fetchedAt, expiresAt) => {
    const raw = await fetchJsonTimeout<{
      host: string;
      generated: number;
      radar?: { past?: { time: number; path: string }[]; nowcast?: { time: number; path: string }[] };
    }>('https://api.rainviewer.com/public/weather-maps.json', 10000);
    const frames = [...(raw.radar?.past ?? []), ...(raw.radar?.nowcast ?? [])];
    return {
      host: raw.host || 'https://tilecache.rainviewer.com',
      generated: raw.generated || Math.floor(Date.now() / 1000),
      fetchedAt,
      expiresAt,
      cached: false,
      frames,
    };
  });
}

export async function getLiveSounding(
  lat: number,
  lon: number,
  model: NwpModel,
  force = false
): Promise<LiveSoundingPayload> {
  const rLat = Number(lat.toFixed(5));
  const rLon = Number(lon.toFixed(5));
  const m = UPSTREAM_MODEL_MAP[model];
  const cacheKey = `live:sounding:v5:${model}:${rLat}:${rLon}`;

  return withTwoTierCache<LiveSoundingPayload & { expiresAt: string }>(
    cacheKey,
    m.apiModel,
    SOUNDING_TTL_MS,
    force,
    async (fetchedAt, expiresAt) => {
      const vars = SOUNDING_PRESSURES.flatMap((p) => [
        `geopotential_height_${p}hPa`,
        `temperature_${p}hPa`,
        `relative_humidity_${p}hPa`,
        `wind_speed_${p}hPa`,
        `wind_direction_${p}hPa`,
      ]).join(',');
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${rLat}&longitude=${rLon}&models=${m.apiModel}&hourly=surface_pressure,temperature_2m,relative_humidity_2m,precipitation,snowfall,snow_depth,${vars}&past_hours=24&forecast_hours=168&wind_speed_unit=ms&timezone=GMT`;
      const json = await fetchJsonTimeout<OpenMeteoPointResponse>(url);
      const usedModel = m.apiModel;
      const usedLabel = model==='OBS'?'NOAA GFS':m.label;

      const h = json.hourly ?? {};
      const times = (h.time as string[] | undefined) ?? [];
      const levelsByTime: SoundingLevel[][] = times.map((_, ti) => {
        const rows: SoundingLevel[] = [];
        for (const p of SOUNDING_PRESSURES) {
          const rawT = (h[`temperature_${p}hPa`] as (number | null)[] | undefined)?.[ti];
          const rawH = (h[`geopotential_height_${p}hPa`] as (number | null)[] | undefined)?.[ti];
          if (typeof rawT !== 'number' || typeof rawH !== 'number') continue;
          const value=(key:string)=> (h[key] as (number|null)[]|undefined)?.[ti]??NaN;
          const rhVal=value(`relative_humidity_${p}hPa`);
          const windSpeed=value(`wind_speed_${p}hPa`), windDir=value(`wind_direction_${p}hPa`);
          const surface=value('surface_pressure');
          if(![rawT,rawH,rhVal,windSpeed,windDir,surface].every(Number.isFinite)||p>surface||rhVal<=0||rhVal>100||windSpeed<0||windDir<0||windDir>360)continue;
          const tempVal = round1(rawT);
          const gamma=Math.log(rhVal/100)+17.625*tempVal/(243.04+tempVal);
          rows.push({
            pressure: p,
            height: Math.round(rawH),
            temp: tempVal,
            dewpoint: round1(243.04*gamma/(17.625-gamma)),
            rh: rhVal,
            windSpeed:round1(windSpeed),windDir:round0(windDir),
          });
        }
        return rows;
      });

      const surfaceByTime=times.map((_,ti)=>{
        const read=(key:string)=>{const n=h[key]?.[ti];return typeof n==='number'&&Number.isFinite(n)?n:null;};
        const depth=read('snow_depth');
        return {temp:read('temperature_2m'),rh:read('relative_humidity_2m'),pressure:read('surface_pressure'),precipitation:read('precipitation'),snowfall:read('snowfall'),snowDepth:depth===null?null:depth*100};
      });
      return {
        surfaceByTime,
        elevation:typeof json.elevation==='number'&&Number.isFinite(json.elevation)?json.elevation:null,
        initializationTime:null,
        lat: rLat,
        lon: rLon,
        model,
        upstreamModel: usedModel,
        sourceLabel: usedLabel,
        times,
        fetchedAt,
        expiresAt,
        cached: false,
        levelsByTime,
      };
    }
  );
}

export async function getLiveCrossSection(
  start: [number, number],
  end: [number, number],
  timeIdx: number,
  model: NwpModel
): Promise<LiveCrossSectionPayload> {
  const cols = 18;
  const coords: [number, number][] = [];
  const totalKm = Math.round(haversineKm(start, end));
  const distancesKm: number[] = [];
  for (let c = 0; c < cols; c++) {
    const f = c / (cols - 1);
    coords.push([
      Math.round((start[0] + (end[0] - start[0]) * f) * 100) / 100,
      Math.round((start[1] + (end[1] - start[1]) * f) * 100) / 100,
    ]);
    distancesKm.push(Math.round(totalKm * f));
  }

  const m = UPSTREAM_MODEL_MAP[model];
  const vars = CROSS_SECTION_PRESSURES.flatMap((p) => [
    `temperature_${p}hPa`,
    `relative_humidity_${p}hPa`,
    `wind_speed_${p}hPa`,
    `wind_direction_${p}hPa`,
  ]).join(',');
  const lats = coords.map((c) => c[0]).join(',');
  const lons = coords.map((c) => c[1]).join(',');
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&models=${m.apiModel}&hourly=${vars}&forecast_hours=51&temporal_resolution=hourly_3&wind_speed_unit=ms&timezone=GMT`;
  const raw = await fetchJsonTimeout<OpenMeteoPointResponse | OpenMeteoPointResponse[]>(url);
  const arr = asArrayResponse(raw);
  const times = (arr[0]?.hourly?.time as string[] | undefined) ?? [];
  if(!times[timeIdx])throw Error('剖面时次缺测');
  const ti=timeIdx;

  const temp: number[][] = [];
  const theta: number[][] = [];
  const rh: number[][] = [];
  const windSpeed: number[][] = [];
  const windDir: number[][] = [];

  for (let r = 0; r < CROSS_SECTION_PRESSURES.length; r++) {
    const p = CROSS_SECTION_PRESSURES[r];
    temp[r] = [];
    theta[r] = [];
    rh[r] = [];
    windSpeed[r] = [];
    windDir[r] = [];
    for (let c = 0; c < cols; c++) {
      const h = arr[c]?.hourly ?? {};
      const read=(name:string)=>{
        const n=(h[`${name}_${p}hPa`] as (number|null)[]|undefined)?.[ti];
        if(typeof n!=='number'||!Number.isFinite(n)||(h.time as string[]|undefined)?.[ti]!==times[ti])throw Error('沿线剖面资料不完整');
        return n;
      };
      const tC=round1(read('temperature'));
      temp[r][c]=tC;
      theta[r][c]=round1((tC+273.15)*Math.pow(1000/p,0.2854));
      rh[r][c]=round0(read('relative_humidity'));
      windSpeed[r][c]=round1(read('wind_speed'));
      windDir[r][c]=round0(read('wind_direction'));
    }
  }

  return {
    start,
    end,
    model,
    upstreamModel: m.apiModel,
    sourceLabel: m.label,
    validTime: times[ti],
    fetchedAt: new Date().toISOString(),
    pressures: CROSS_SECTION_PRESSURES,
    distancesKm,
    coords,
    temp,
    theta,
    rh,
    windSpeed,
    windDir,
    totalKm,
  };
}
