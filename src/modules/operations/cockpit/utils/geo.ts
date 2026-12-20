/* ═══════════════════════════════════════════════════════════════
   Shared Geo, Water Lookup & Throttled Open-Meteo Utilities
   Uses CORS-friendly public APIs (Open-Meteo Geocoding, Photon,
   BigDataCloud) so nothing breaks with Nominatim 403 or Overpass XML.
   ═══════════════════════════════════════════════════════════════ */

export interface GeoPlace {
  label: string;
  lat: number;
  lon: number;
  countryCode?: string;
}

const searchCache = new Map<string, GeoPlace[]>();
const reverseCache = new Map<string, string>();
const waterCache = new Map<string, { distM: number | null; type: string }>();

function formatCoord(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
}

/**
 * Multi-provider forward geocoder (Open-Meteo Geocoding + Photon Komoot).
 * Handles Chinese/English city names, street addresses, and "lat, lon".
 */
export async function searchPlaces(
  query: string,
  opts?: { limit?: number; countryCode?: string; lang?: 'zh' | 'en' }
): Promise<GeoPlace[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const limit = opts?.limit ?? 6;
  const lang = opts?.lang ?? (/[\u4e00-\u9fa5]/.test(q) ? 'zh' : 'en');

  // Direct coordinate input
  const cm = q.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (cm) {
    const la = parseFloat(cm[1]);
    const lo = parseFloat(cm[2]);
    if (la >= -90 && la <= 90 && lo >= -180 && lo <= 180) {
      return [{ label: formatCoord(la, lo), lat: la, lon: lo }];
    }
  }

  const cacheKey = `${lang}|${opts?.countryCode || ''}|${limit}|${q.toLowerCase()}`;
  if (searchCache.has(cacheKey)) return searchCache.get(cacheKey)!;

  const results: GeoPlace[] = [];
  const seen = new Set<string>();
  const push = (item: GeoPlace) => {
    const k = `${item.lat.toFixed(2)},${item.lon.toFixed(2)}`;
    if (seen.has(k)) return;
    seen.add(k);
    results.push(item);
  };

  // Run Photon (supports streets & addresses) and Open-Meteo (fast, great zh/en cities)
  const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${limit}`;
  const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=${limit}&language=${lang}&format=json`;

  const [omRes, phRes] = await Promise.allSettled([
    fetch(omUrl).then((r) => (r.ok ? r.json() : null)),
    fetch(photonUrl).then((r) => (r.ok ? r.json() : null)),
  ]);

  if (omRes.status === 'fulfilled' && Array.isArray(omRes.value?.results)) {
    for (const r of omRes.value.results) {
      if (opts?.countryCode && String(r.country_code || '').toUpperCase() !== opts.countryCode.toUpperCase()) continue;
      const parts = [r.name, r.admin1, r.country].filter(Boolean);
      push({
        label: parts.join(', '),
        lat: Number(r.latitude),
        lon: Number(r.longitude),
        countryCode: r.country_code,
      });
    }
  }

  if (phRes.status === 'fulfilled' && Array.isArray(phRes.value?.features)) {
    for (const f of phRes.value.features) {
      const p = f.properties || {};
      if (opts?.countryCode && String(p.countrycode || '').toUpperCase() !== opts.countryCode.toUpperCase()) continue;
      const [lon, lat] = f.geometry?.coordinates || [];
      if (typeof lat !== 'number' || typeof lon !== 'number') continue;
      const parts = [p.name, p.street && p.name !== p.street ? p.street : '', p.city || p.district, p.state, p.country].filter(Boolean);
      push({
        label: parts.slice(0, 4).join(', ') || formatCoord(lat, lon),
        lat,
        lon,
        countryCode: p.countrycode,
      });
    }
  }

  const out = results.slice(0, limit);
  if (out.length) searchCache.set(cacheKey, out);
  return out;
}

/**
 * Multi-provider reverse geocoder (BigDataCloud client API + Photon reverse).
 * Never throws; returns formatted coordinates if offline.
 */
export async function reversePlace(lat: number, lon: number, lang: 'zh' | 'en' = 'en'): Promise<string> {
  const key = `${lang}|${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (reverseCache.has(key)) return reverseCache.get(key)!;

  try {
    const r = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&localityLanguage=${lang}`
    );
    if (r.ok) {
      const d = await r.json();
      const parts = [d.locality || d.city, d.principalSubdivision, d.countryName].filter(Boolean);
      const unique = Array.from(new Set(parts));
      if (unique.length) {
        const label = unique.slice(0, 2).join(', ');
        reverseCache.set(key, label);
        return label;
      }
    }
  } catch {
    // try fallback
  }

  try {
    const r = await fetch(`https://photon.komoot.io/reverse?lon=${lon.toFixed(4)}&lat=${lat.toFixed(4)}`);
    if (r.ok) {
      const d = await r.json();
      const p = d?.features?.[0]?.properties;
      if (p) {
        const parts = [p.city || p.name || p.district, p.state || p.country].filter(Boolean);
        const label = parts.join(', ');
        if (label) {
          reverseCache.set(key, label);
          return label;
        }
      }
    }
  } catch {
    // coordinate fallback
  }

  return formatCoord(lat, lon);
}

function haversineM(la1: number, lo1: number, la2: number, lo2: number): number {
  const R = 6371000;
  const dLa = ((la2 - la1) * Math.PI) / 180;
  const dLo = ((lo2 - lo1) * Math.PI) / 180;
  const a =
    Math.sin(dLa / 2) ** 2 +
    Math.cos((la1 * Math.PI) / 180) * Math.cos((la2 * Math.PI) / 180) * Math.sin(dLo / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Finds nearest waterway/coastline using Overpass with strict JSON Content-Type checks
 * and mirror fallback. Returns { distM: null, type: '' } gracefully if mirrors are busy.
 */
export async function findNearestWater(
  lat: number,
  lon: number,
  radiusM = 5000
): Promise<{ distM: number | null; type: string }> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}:${radiusM}`;
  if (waterCache.has(key)) return waterCache.get(key)!;

  const query = `[out:json][timeout:6];(way(around:${radiusM},${lat},${lon})["waterway"~"river|stream|canal"];way(around:${radiusM},${lat},${lon})["natural"~"water|coastline"];);out center 10;`;
  const endpoints = [
    `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`,
    `https://overpass.kumi.systems/api/interpreter?data=${encodeURIComponent(query)}`,
  ];

  for (const url of endpoints) {
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 5500);
      const r = await fetch(url, { signal: ctrl.signal });
      window.clearTimeout(timer);
      if (!r.ok) continue;
      const ct = r.headers.get('content-type') || '';
      if (!ct.includes('json')) continue;
      const j = await r.json();
      if (!Array.isArray(j?.elements) || !j.elements.length) {
        const res = { distM: null, type: '' };
        waterCache.set(key, res);
        return res;
      }
      let bestDist: number | null = null;
      let bestType = '';
      for (const el of j.elements) {
        if (!el.center) continue;
        const dm = Math.round(haversineM(lat, lon, el.center.lat, el.center.lon));
        if (bestDist === null || dm < bestDist) {
          bestDist = dm;
          bestType = el.tags?.name || el.tags?.waterway || el.tags?.natural || 'waterway';
        }
      }
      const res = { distM: bestDist, type: bestType };
      waterCache.set(key, res);
      return res;
    } catch {
      continue;
    }
  }

  return { distM: null, type: '' };
}

/* ── Open-Meteo throttled JSON fetcher with cache + 429 retry ── */

const omResponseCache = new Map<string, { ts: number; data: any }>();
const omInflight = new Map<string, Promise<any>>();
let omLastReq = 0;

export async function omFetchJson(url: string, ttlMs = 600_000, retries = 2): Promise<any> {
  const cached = omResponseCache.get(url);
  if (cached && Date.now() - cached.ts < ttlMs) return cached.data;
  if (omInflight.has(url)) return omInflight.get(url)!;

  const task = (async () => {
    for (let attempt = 0; attempt <= retries; attempt++) {
      // Polite spacing to avoid burst 429s from Open-Meteo free tier
      const wait = Math.max(0, omLastReq + 180 - Date.now());
      if (wait > 0) await new Promise((res) => setTimeout(res, wait));
      omLastReq = Date.now();
      try {
        const r = await fetch(url);
        if (r.status === 429) {
          if (attempt < retries) {
            await new Promise((res) => setTimeout(res, 1200 * (attempt + 1)));
            continue;
          }
          throw new Error('Open-Meteo rate limit (429) — please retry shortly');
        }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        omResponseCache.set(url, { ts: Date.now(), data });
        if (omResponseCache.size > 120) {
          const oldest = omResponseCache.keys().next().value;
          if (oldest) omResponseCache.delete(oldest);
        }
        return data;
      } catch (err) {
        if (attempt >= retries) throw err;
        await new Promise((res) => setTimeout(res, 600 * (attempt + 1)));
      }
    }
  })().finally(() => {
    omInflight.delete(url);
  });

  omInflight.set(url, task);
  return task;
}
