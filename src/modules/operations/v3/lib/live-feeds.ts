import { DEFAULT_RUN } from "./anvilcast";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memCache = new Map<string, CacheEntry<unknown>>();

async function cachedFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  fallback: T
): Promise<T> {
  const now = Date.now();
  const hit = memCache.get(key) as CacheEntry<T> | undefined;
  if (hit && hit.expiresAt > now) return hit.value;
  try {
    const val = await fetcher();
    memCache.set(key, { value: val, expiresAt: now + ttlMs });
    return val;
  } catch {
    if (hit) return hit.value;
    return fallback;
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "StormPulse-Geohazard/1.0" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export interface AnvilcastLatest {
  currentRun: string;
  runs: string[];
  updatedAt: string;
  source: "live" | "fallback";
}

export async function getAnvilcastLatest(): Promise<AnvilcastLatest> {
  const fallback: AnvilcastLatest = {
    currentRun: DEFAULT_RUN,
    runs: [
      "wn3/a/2026121000",
      "wn3/a/2026120900",
      "wn3/a/2026120800",
      "wn3/a/2026120700",
      "wn3/a/2026111200",
    ],
    updatedAt: "2026-12-10T10:47:58Z",
    source: "fallback",
  };
  return cachedFetch<AnvilcastLatest>(
    "anvilcast:latest",
    5 * 60 * 1000,
    async () => {
      const data = (await fetchJsonWithTimeout("https://data.anvilcast.com/latest.json", 6000)) as {
        currentRun?: string;
        runs?: string[];
        updatedAt?: string;
      };
      if (!data?.currentRun || !Array.isArray(data.runs)) throw new Error("Invalid latest.json");
      const runs = data.runs.slice(0, 35);
      if (!runs.includes("wn3/a/2026111200")) runs.push("wn3/a/2026111200");
      return {
        currentRun: data.currentRun,
        runs,
        updatedAt: data.updatedAt ?? new Date().toISOString(),
        source: "live",
      };
    },
    fallback
  );
}

export interface QuakeItem {
  id: string;
  mag: number;
  place: string;
  time: number;
  lat: number;
  lon: number;
  depthKm: number;
  tsunami: boolean;
  alert: string | null;
  url: string;
}

const FALLBACK_QUAKES: QuakeItem[] = [
  { id: "fb1", mag: 5.4, place: "42 km E of Hualien, Taiwan", time: Date.now() - 3600_000 * 3, lat: 23.98, lon: 122.02, depthKm: 18, tsunami: false, alert: "green", url: "https://earthquake.usgs.gov" },
  { id: "fb2", mag: 4.8, place: "Near coast of Honshu, Japan", time: Date.now() - 3600_000 * 6, lat: 37.2, lon: 141.5, depthKm: 34, tsunami: false, alert: "green", url: "https://earthquake.usgs.gov" },
  { id: "fb3", mag: 5.9, place: "68 km SW of Valparaíso, Chile", time: Date.now() - 3600_000 * 10, lat: -33.5, lon: -72.1, depthKm: 25, tsunami: false, alert: "green", url: "https://earthquake.usgs.gov" },
  { id: "fb4", mag: 4.3, place: "Southern Xinjiang, China", time: Date.now() - 3600_000 * 14, lat: 41.2, lon: 78.6, depthKm: 12, tsunami: false, alert: null, url: "https://earthquake.usgs.gov" },
  { id: "fb5", mag: 4.1, place: "Sichuan, China", time: Date.now() - 3600_000 * 28, lat: 30.8, lon: 103.1, depthKm: 15, tsunami: false, alert: null, url: "https://earthquake.usgs.gov" },
  { id: "fb6", mag: 5.1, place: "Mindanao, Philippines", time: Date.now() - 3600_000 * 20, lat: 6.8, lon: 126.4, depthKm: 48, tsunami: false, alert: "green", url: "https://earthquake.usgs.gov" },
];

export async function getUsgsEarthquakes(
  period: "day" | "week" | "month" = "day",
  minMag: "2.5" | "4.5" = "2.5",
  bbox?: { minLat: number; maxLat: number; minLon: number; maxLon: number }
): Promise<{ quakes: QuakeItem[]; source: "live" | "fallback" }> {
  const key = `usgs:${minMag}:${period}:${bbox ? `${bbox.minLat},${bbox.maxLat},${bbox.minLon},${bbox.maxLon}` : "global"}`;
  return cachedFetch<{ quakes: QuakeItem[]; source: "live" | "fallback" }>(
    key,
    3 * 60 * 1000,
    async () => {
      let url = `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${minMag}_${period}.geojson`;
      if (bbox) {
        const days = period === "month" ? 30 : period === "week" ? 7 : 1;
        const start = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
        url = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${start}&minmagnitude=${minMag}&minlatitude=${bbox.minLat}&maxlatitude=${bbox.maxLat}&minlongitude=${bbox.minLon}&maxlongitude=${bbox.maxLon}&limit=250&orderby=time`;
      }
      const data = (await fetchJsonWithTimeout(url, 9000)) as {
        features?: Array<{
          id: string;
          properties: { mag: number; place: string; time: number; tsunami: number; alert: string | null; url: string };
          geometry: { coordinates: [number, number, number] };
        }>;
      };
      const quakes: QuakeItem[] = (data.features ?? [])
        .filter((f) => f.geometry?.coordinates && typeof f.properties?.mag === "number")
        .slice(0, 250)
        .map((f) => ({
          id: f.id,
          mag: +f.properties.mag.toFixed(1),
          place: f.properties.place ?? "Unknown",
          time: f.properties.time,
          lon: +f.geometry.coordinates[0].toFixed(3),
          lat: +f.geometry.coordinates[1].toFixed(3),
          depthKm: +Math.max(0, f.geometry.coordinates[2] ?? 10).toFixed(1),
          tsunami: Boolean(f.properties.tsunami),
          alert: f.properties.alert ?? null,
          url: f.properties.url ?? "https://earthquake.usgs.gov",
        }));
      return { quakes, source: "live" as const };
    },
    { quakes: FALLBACK_QUAKES, source: "fallback" as const }
  );
}

export interface SpaceWeatherData {
  currentKp: number;
  gScale: string;
  gLabelZh: string;
  solarWindSpeed: number;
  solarWindDensity: number;
  bzNt: number;
  auroraMinLat: number;
  series: Array<{ time: string; kp: number }>;
  source: "live" | "fallback";
}

function kpToGScale(kp: number): { g: string; zh: string; auroraLat: number } {
  if (kp >= 9) return { g: "G5", zh: "极端地磁暴", auroraLat: 40 };
  if (kp >= 8) return { g: "G4", zh: "严重地磁暴", auroraLat: 45 };
  if (kp >= 7) return { g: "G3", zh: "强地磁暴", auroraLat: 50 };
  if (kp >= 6) return { g: "G2", zh: "中等地磁暴", auroraLat: 55 };
  if (kp >= 5) return { g: "G1", zh: "弱地磁暴", auroraLat: 60 };
  return { g: "G0", zh: "地磁平静", auroraLat: 67 };
}

export async function getSpaceWeather(): Promise<SpaceWeatherData> {
  const fallback: SpaceWeatherData = {
    currentKp: 1.7,
    gScale: "G0",
    gLabelZh: "地磁平静",
    solarWindSpeed: 412,
    solarWindDensity: 5.4,
    bzNt: -1.8,
    auroraMinLat: 67,
    series: Array.from({ length: 16 }, (_, i) => ({
      time: `${String((i * 3) % 24).padStart(2, "0")}:00`,
      kp: +(1 + Math.abs(Math.sin(i * 0.5)) * 2.2).toFixed(2),
    })),
    source: "fallback",
  };
  return cachedFetch(
    "noaa:spaceweather",
    5 * 60 * 1000,
    async () => {
      const [kpRaw, plasmaRaw, magRaw] = await Promise.allSettled([
        fetchJsonWithTimeout("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json", 7000),
        fetchJsonWithTimeout("https://services.swpc.noaa.gov/products/solar-wind/plasma-2-hour.json", 7000),
        fetchJsonWithTimeout("https://services.swpc.noaa.gov/products/solar-wind/mag-2-hour.json", 7000),
      ]);

      let series: Array<{ time: string; kp: number }> = [];
      if (kpRaw.status === "fulfilled" && Array.isArray(kpRaw.value)) {
        const arr = kpRaw.value as Array<Record<string, unknown> | string[]>;
        series = arr
          .slice(-24)
          .map((row) => {
            if (Array.isArray(row)) {
              const kp = parseFloat(String(row[1]));
              return { time: String(row[0]).slice(5, 16), kp: Number.isFinite(kp) ? kp : 0 };
            }
            const kp = parseFloat(String(row.Kp ?? row.kp ?? 0));
            return { time: String(row.time_tag ?? "").slice(5, 16).replace("T", " "), kp: Number.isFinite(kp) ? kp : 0 };
          })
          .filter((d) => d.time && !d.time.includes("time"));
      }
      if (series.length === 0) throw new Error("No Kp data");
      const currentKp = series[series.length - 1].kp;
      const gInfo = kpToGScale(currentKp);

      let solarWindSpeed = 415;
      let solarWindDensity = 5.2;
      if (plasmaRaw.status === "fulfilled" && Array.isArray(plasmaRaw.value) && plasmaRaw.value.length > 2) {
        const last = plasmaRaw.value[plasmaRaw.value.length - 1] as string[];
        const d = parseFloat(last[1]);
        const s = parseFloat(last[2]);
        if (Number.isFinite(d)) solarWindDensity = +d.toFixed(1);
        if (Number.isFinite(s)) solarWindSpeed = Math.round(s);
      }

      let bzNt = -1.2;
      if (magRaw.status === "fulfilled" && Array.isArray(magRaw.value) && magRaw.value.length > 2) {
        const last = magRaw.value[magRaw.value.length - 1] as string[];
        const bz = parseFloat(last[3]);
        if (Number.isFinite(bz)) bzNt = +bz.toFixed(1);
      }

      return {
        currentKp: +currentKp.toFixed(2),
        gScale: gInfo.g,
        gLabelZh: gInfo.zh,
        solarWindSpeed,
        solarWindDensity,
        bzNt,
        auroraMinLat: gInfo.auroraLat,
        series,
        source: "live" as const,
      };
    },
    fallback
  );
}

export interface EonetEvent {
  id: string;
  title: string;
  category: string;
  lat: number;
  lon: number;
  date: string;
  link: string;
}

export async function getEonetEvents(limit = 60): Promise<{ events: EonetEvent[]; source: "live" | "fallback" }> {
  const fallback: EonetEvent[] = [
    { id: "e1", title: "Wildfire — Sichuan Highlands", category: "wildfires", lat: 28.5, lon: 102.2, date: new Date().toISOString(), link: "https://eonet.gsfc.nasa.gov" },
    { id: "e2", title: "Wildfire — Western Australia", category: "wildfires", lat: -29.4, lon: 117.1, date: new Date().toISOString(), link: "https://eonet.gsfc.nasa.gov" },
    { id: "e3", title: "Volcanic Activity — Sakurajima", category: "volcanoes", lat: 31.59, lon: 130.66, date: new Date().toISOString(), link: "https://eonet.gsfc.nasa.gov" },
    { id: "e4", title: "Severe Storm — South Atlantic", category: "severeStorms", lat: -32.1, lon: -58.4, date: new Date().toISOString(), link: "https://eonet.gsfc.nasa.gov" },
  ];
  return cachedFetch<{ events: EonetEvent[]; source: "live" | "fallback" }>(
    `eonet:${limit}`,
    10 * 60 * 1000,
    async () => {
      const data = (await fetchJsonWithTimeout(
        `https://eonet.gsfc.nasa.gov/api/operations/v3/v3/events?status=open&limit=${limit}`,
        9000
      )) as {
        events?: Array<{
          id: string;
          title: string;
          link: string;
          categories?: Array<{ id: string; title: string }>;
          geometry?: Array<{ date: string; coordinates: [number, number] | number[][][] }>;
        }>;
      };
      const events: EonetEvent[] = [];
      for (const ev of data.events ?? []) {
        const g = ev.geometry?.[ev.geometry.length - 1];
        if (!g || !Array.isArray(g.coordinates) || typeof g.coordinates[0] !== "number") continue;
        events.push({
          id: ev.id,
          title: ev.title,
          category: ev.categories?.[0]?.id ?? "other",
          lon: +(g.coordinates[0] as number).toFixed(3),
          lat: +(g.coordinates[1] as number).toFixed(3),
          date: g.date,
          link: ev.link,
        });
      }
      return { events, source: "live" as const };
    },
    { events: fallback, source: "fallback" as const }
  );
}

export async function geocodeLocation(query: string): Promise<
  Array<{ name: string; country: string; admin1?: string; lat: number; lon: number; elevation?: number }>
> {
  const q = query.trim();
  if (!q) return [];
  return cachedFetch(
    `geo:${q.toLowerCase()}`,
    60 * 60 * 1000,
    async () => {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=zh&format=json`;
      const data = (await fetchJsonWithTimeout(url, 7000)) as {
        results?: Array<{ name: string; country?: string; admin1?: string; latitude: number; longitude: number; elevation?: number }>;
      };
      return (data.results ?? []).map((r) => ({
        name: r.name,
        country: r.country ?? "",
        admin1: r.admin1,
        lat: r.latitude,
        lon: r.longitude,
        elevation: r.elevation,
      }));
    },
    []
  );
}

export async function fetchOpenMeteoPoint(lat: number, lon: number) {
  const key = `om:pt:${lat.toFixed(2)},${lon.toFixed(2)}`;
  return cachedFetch(
    key,
    10 * 60 * 1000,
    async () => {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max,cape_max&forecast_days=14&timezone=UTC`;
      return (await fetchJsonWithTimeout(url, 8000)) as {
        elevation?: number;
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          precipitation?: number;
          wind_speed_10m?: number;
          wind_gusts_10m?: number;
        };
        daily?: {
          time: string[];
          temperature_2m_max: number[];
          temperature_2m_min: number[];
          precipitation_sum: number[];
          wind_gusts_10m_max: number[];
          cape_max?: number[];
        };
      };
    },
    {
      elevation: 120,
      current: { temperature_2m: 16, relative_humidity_2m: 62, precipitation: 0.4, wind_speed_10m: 18, wind_gusts_10m: 32 },
      daily: {
        time: Array.from({ length: 14 }, (_, i) => new Date(Date.now() + i * 86400_000).toISOString().slice(0, 10)),
        temperature_2m_max: Array.from({ length: 14 }, (_, i) => +(16 + Math.sin(i * 0.5) * 5).toFixed(1)),
        temperature_2m_min: Array.from({ length: 14 }, (_, i) => +(8 + Math.sin(i * 0.5) * 4).toFixed(1)),
        precipitation_sum: Array.from({ length: 14 }, (_, i) => +(Math.max(0, Math.sin(i * 0.9) * 18)).toFixed(1)),
        wind_gusts_10m_max: Array.from({ length: 14 }, (_, i) => +(28 + Math.abs(Math.cos(i * 0.7)) * 38).toFixed(1)),
        cape_max: Array.from({ length: 14 }, (_, i) => Math.round(Math.max(0, Math.sin(i * 0.8) * 1400))),
      },
    }
  );
}

export async function fetchFloodPoint(lat: number, lon: number): Promise<{ times: string[]; discharge: number[] }> {
  const key = `om:flood:${lat.toFixed(2)},${lon.toFixed(2)}`;
  return cachedFetch(
    key,
    30 * 60 * 1000,
    async () => {
      const url = `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&forecast_days=7`;
      const d = (await fetchJsonWithTimeout(url, 8000)) as {
        daily?: { time?: string[]; river_discharge?: Array<number | null> };
      };
      return {
        times: d.daily?.time ?? [],
        discharge: (d.daily?.river_discharge ?? []).map((v) => (typeof v === "number" ? +v.toFixed(1) : 0)),
      };
    },
    {
      times: Array.from({ length: 7 }, (_, i) => new Date(Date.now() + i * 86400_000).toISOString().slice(0, 10)),
      discharge: [120, 132, 128, 145, 139, 130, 124],
    }
  );
}

export async function fetchAqiPoint(lat: number, lon: number) {
  const key = `om:aqi:${lat.toFixed(2)},${lon.toFixed(2)}`;
  return cachedFetch(
    key,
    20 * 60 * 1000,
    async () => {
      const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide`;
      const d = (await fetchJsonWithTimeout(url, 8000)) as {
        current?: {
          us_aqi?: number;
          pm2_5?: number;
          pm10?: number;
          ozone?: number;
          nitrogen_dioxide?: number;
          sulphur_dioxide?: number;
          carbon_monoxide?: number;
        };
      };
      return {
        aqi: Math.round(d.current?.us_aqi ?? 45),
        pm25: +(d.current?.pm2_5 ?? 12).toFixed(1),
        pm10: +(d.current?.pm10 ?? 24).toFixed(1),
        o3: +(d.current?.ozone ?? 58).toFixed(1),
        no2: +(d.current?.nitrogen_dioxide ?? 18).toFixed(1),
        so2: +(d.current?.sulphur_dioxide ?? 6).toFixed(1),
        co: +(d.current?.carbon_monoxide ?? 280).toFixed(0),
      };
    },
    { aqi: 52, pm25: 14.2, pm10: 29.5, o3: 54.0, no2: 19.3, so2: 5.8, co: 310 }
  );
}
