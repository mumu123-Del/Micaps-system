/**
 * Unified geocoding + geo-analysis helpers.
 * Primary: Photon (Komoot, CORS-friendly, no UA policy).
 * Fallback: Nominatim (OSM) — may rate-limit, so used second.
 * Last resort: built-in gazetteer of major cities so search NEVER dead-ends.
 */

export interface GeoResult {
  name: string;
  detail: string;
  lat: number;
  lon: number;
  source: 'photon' | 'nominatim' | 'local';
}

export interface Suggestion {
  display_name: string;
  lat: string;
  lon: string;
}

const LOCAL_PLACES: Array<{ name: string; detail: string; lat: number; lon: number }> = [
  { name: 'Tokyo', detail: 'Japan', lat: 35.6762, lon: 139.6503 },
  { name: 'Osaka', detail: 'Japan', lat: 34.6937, lon: 135.5023 },
  { name: 'Sapporo', detail: 'Japan', lat: 43.0618, lon: 141.3545 },
  { name: 'Fukuoka', detail: 'Japan', lat: 33.5904, lon: 130.4017 },
  { name: 'Seoul', detail: 'South Korea', lat: 37.5665, lon: 126.978 },
  { name: 'Beijing', detail: 'China', lat: 39.9042, lon: 116.4074 },
  { name: 'Shanghai', detail: 'China', lat: 31.2304, lon: 121.4737 },
  { name: 'Shenzhen', detail: 'China', lat: 22.5431, lon: 114.0579 },
  { name: 'Guangzhou', detail: 'China', lat: 23.1291, lon: 113.2644 },
  { name: 'Chengdu', detail: 'China', lat: 30.5728, lon: 104.0668 },
  { name: 'Hong Kong', detail: 'China', lat: 22.3193, lon: 114.1694 },
  { name: 'Taipei', detail: 'Taiwan', lat: 25.033, lon: 121.5654 },
  { name: 'Manila', detail: 'Philippines', lat: 14.5995, lon: 120.9842 },
  { name: 'Bangkok', detail: 'Thailand', lat: 13.7563, lon: 100.5018 },
  { name: 'Hanoi', detail: 'Vietnam', lat: 21.0278, lon: 105.8342 },
  { name: 'Jakarta', detail: 'Indonesia', lat: -6.2088, lon: 106.8456 },
  { name: 'Singapore', detail: 'Singapore', lat: 1.3521, lon: 103.8198 },
  { name: 'Kolkata', detail: 'India', lat: 22.5726, lon: 88.3639 },
  { name: 'Mumbai', detail: 'India', lat: 19.076, lon: 72.8777 },
  { name: 'New Delhi', detail: 'India', lat: 28.6139, lon: 77.209 },
  { name: 'Dubai', detail: 'UAE', lat: 25.2048, lon: 55.2708 },
  { name: 'Riyadh', detail: 'Saudi Arabia', lat: 24.7136, lon: 46.6753 },
  { name: 'Tehran', detail: 'Iran', lat: 35.6892, lon: 51.389 },
  { name: 'Istanbul', detail: 'Türkiye', lat: 41.0082, lon: 28.9784 },
  { name: 'Moscow', detail: 'Russia', lat: 55.7558, lon: 37.6173 },
  { name: 'Kyiv', detail: 'Ukraine', lat: 50.4501, lon: 30.5234 },
  { name: 'Berlin', detail: 'Germany', lat: 52.52, lon: 13.405 },
  { name: 'Munich', detail: 'Germany', lat: 48.1351, lon: 11.582 },
  { name: 'Hamburg', detail: 'Germany', lat: 53.5511, lon: 9.9937 },
  { name: 'Paris', detail: 'France', lat: 48.8566, lon: 2.3522 },
  { name: 'Marseille', detail: 'France', lat: 43.2965, lon: 5.3698 },
  { name: 'Lyon', detail: 'France', lat: 45.764, lon: 4.8357 },
  { name: 'Madrid', detail: 'Spain', lat: 40.4168, lon: -3.7038 },
  { name: 'Barcelona', detail: 'Spain', lat: 41.3874, lon: 2.1686 },
  { name: 'Valencia', detail: 'Spain', lat: 39.4699, lon: -0.3763 },
  { name: 'Seville', detail: 'Spain', lat: 37.3891, lon: -5.9845 },
  { name: 'Bilbao', detail: 'Spain', lat: 43.263, lon: -2.935 },
  { name: 'Lisbon', detail: 'Portugal', lat: 38.7223, lon: -9.1393 },
  { name: 'Rome', detail: 'Italy', lat: 41.9028, lon: 12.4964 },
  { name: 'Milan', detail: 'Italy', lat: 45.4642, lon: 9.19 },
  { name: 'Naples', detail: 'Italy', lat: 40.8518, lon: 14.2681 },
  { name: 'London', detail: 'United Kingdom', lat: 51.5074, lon: -0.1278 },
  { name: 'Manchester', detail: 'United Kingdom', lat: 53.4808, lon: -2.2426 },
  { name: 'Dublin', detail: 'Ireland', lat: 53.3498, lon: -6.2603 },
  { name: 'Amsterdam', detail: 'Netherlands', lat: 52.3676, lon: 4.9041 },
  { name: 'Brussels', detail: 'Belgium', lat: 50.8503, lon: 4.3517 },
  { name: 'Zurich', detail: 'Switzerland', lat: 47.3769, lon: 8.5417 },
  { name: 'Vienna', detail: 'Austria', lat: 48.2082, lon: 16.3738 },
  { name: 'Prague', detail: 'Czechia', lat: 50.0755, lon: 14.4378 },
  { name: 'Warsaw', detail: 'Poland', lat: 52.2297, lon: 21.0122 },
  { name: 'Budapest', detail: 'Hungary', lat: 47.4979, lon: 19.0402 },
  { name: 'Bucharest', detail: 'Romania', lat: 44.4268, lon: 26.1025 },
  { name: 'Athens', detail: 'Greece', lat: 37.9838, lon: 23.7275 },
  { name: 'Stockholm', detail: 'Sweden', lat: 59.3293, lon: 18.0686 },
  { name: 'Oslo', detail: 'Norway', lat: 59.9139, lon: 10.7522 },
  { name: 'Copenhagen', detail: 'Denmark', lat: 55.6761, lon: 12.5683 },
  { name: 'Helsinki', detail: 'Finland', lat: 60.1699, lon: 24.9384 },
  { name: 'Reykjavik', detail: 'Iceland', lat: 64.1466, lon: -21.9426 },
  { name: 'New York', detail: 'United States', lat: 40.7128, lon: -74.006 },
  { name: 'Washington', detail: 'United States', lat: 38.9072, lon: -77.0369 },
  { name: 'Miami', detail: 'United States', lat: 25.7617, lon: -80.1918 },
  { name: 'Orlando', detail: 'United States', lat: 28.5383, lon: -81.3792 },
  { name: 'Houston', detail: 'United States', lat: 29.7604, lon: -95.3698 },
  { name: 'Dallas', detail: 'United States', lat: 32.7767, lon: -96.797 },
  { name: 'Oklahoma City', detail: 'United States', lat: 35.4676, lon: -97.5164 },
  { name: 'Kansas City', detail: 'United States', lat: 39.0997, lon: -94.5786 },
  { name: 'Denver', detail: 'United States', lat: 39.7392, lon: -104.9903 },
  { name: 'Phoenix', detail: 'United States', lat: 33.4484, lon: -112.074 },
  { name: 'Los Angeles', detail: 'United States', lat: 34.0522, lon: -118.2437 },
  { name: 'San Francisco', detail: 'United States', lat: 37.7749, lon: -122.4194 },
  { name: 'Seattle', detail: 'United States', lat: 47.6062, lon: -122.3321 },
  { name: 'Chicago', detail: 'United States', lat: 41.8781, lon: -87.6298 },
  { name: 'Atlanta', detail: 'United States', lat: 33.749, lon: -84.388 },
  { name: 'New Orleans', detail: 'United States', lat: 29.9511, lon: -90.0715 },
  { name: 'Toronto', detail: 'Canada', lat: 43.6532, lon: -79.3832 },
  { name: 'Vancouver', detail: 'Canada', lat: 49.2827, lon: -123.1207 },
  { name: 'Mexico City', detail: 'Mexico', lat: 19.4326, lon: -99.1332 },
  { name: 'Havana', detail: 'Cuba', lat: 23.1136, lon: -82.3666 },
  { name: 'Bogotá', detail: 'Colombia', lat: 4.711, lon: -74.0721 },
  { name: 'Lima', detail: 'Peru', lat: -12.0464, lon: -77.0428 },
  { name: 'Santiago', detail: 'Chile', lat: -33.4489, lon: -70.6693 },
  { name: 'São Paulo', detail: 'Brazil', lat: -23.5505, lon: -46.6333 },
  { name: 'Rio de Janeiro', detail: 'Brazil', lat: -22.9068, lon: -43.1729 },
  { name: 'Buenos Aires', detail: 'Argentina', lat: -34.6037, lon: -58.3816 },
  { name: 'Córdoba', detail: 'Argentina', lat: -31.4201, lon: -64.1888 },
  { name: 'Santiago de Chile', detail: 'Chile', lat: -33.4489, lon: -70.6693 },
  { name: 'Sydney', detail: 'Australia', lat: -33.8688, lon: 151.2093 },
  { name: 'Melbourne', detail: 'Australia', lat: -37.8136, lon: 144.9631 },
  { name: 'Perth', detail: 'Australia', lat: -31.9505, lon: 115.8605 },
  { name: 'Darwin', detail: 'Australia', lat: -12.4634, lon: 130.8456 },
  { name: 'Brisbane', detail: 'Australia', lat: -27.4698, lon: 153.0251 },
  { name: 'Auckland', detail: 'New Zealand', lat: -36.8485, lon: 174.7633 },
  { name: 'Wellington', detail: 'New Zealand', lat: -41.2865, lon: 174.7762 },
  { name: 'Christchurch', detail: 'New Zealand', lat: -43.5321, lon: 172.6362 },
  { name: 'Cairo', detail: 'Egypt', lat: 30.0444, lon: 31.2357 },
  { name: 'Lagos', detail: 'Nigeria', lat: 6.5244, lon: 3.3792 },
  { name: 'Nairobi', detail: 'Kenya', lat: -1.2921, lon: 36.8219 },
  { name: 'Cape Town', detail: 'South Africa', lat: -33.9249, lon: 18.4241 },
  { name: 'Johannesburg', detail: 'South Africa', lat: -26.2041, lon: 28.0473 },
  { name: 'Casablanca', detail: 'Morocco', lat: 33.5731, lon: -7.5898 },
  { name: 'Algiers', detail: 'Algeria', lat: 36.7538, lon: 3.0588 },
  { name: 'Anchorage', detail: 'United States', lat: 61.2181, lon: -149.9003 },
  { name: 'Honolulu', detail: 'United States', lat: 21.3069, lon: -157.8583 },
  { name: 'Mexico', detail: 'Mexico', lat: 23.6345, lon: -102.5528 },
];

function localSearch(q: string): Suggestion[] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  return LOCAL_PLACES.filter((p) => p.name.toLowerCase().includes(s) || p.detail.toLowerCase().includes(s))
    .slice(0, 6)
    .map((p) => ({ display_name: `${p.name}, ${p.detail}`, lat: String(p.lat), lon: String(p.lon) }));
}

export async function geocodeSearch(q: string, limit = 6): Promise<Suggestion[]> {
  const query = q.trim();
  if (query.length < 2) return [];

  // Raw coordinates ("35.68, 139.69") resolve directly
  const coord = query.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (coord) {
    const la = parseFloat(coord[1]);
    const lo = parseFloat(coord[2]);
    if (la >= -90 && la <= 90 && lo >= -180 && lo <= 180) {
      const name = await reverseGeocodeName(la, lo);
      return [{ display_name: name, lat: String(la), lon: String(lo) }];
    }
  }

  // 1) Photon (fast, CORS-friendly, no UA policy)
  try {
    const r = await fetch(`https://photon.komoot.io/api/?limit=${limit}&lang=en&q=${encodeURIComponent(query)}`);
    if (r.ok) {
      const d = await r.json();
      const feats = d?.features || [];
      if (feats.length) {
        return feats.map((f: any) => {
          const p = f.properties || {};
          const c = f.geometry?.coordinates || [0, 0];
          const bits = [p.name, p.district, p.city, p.state, p.country].filter(Boolean);
          const name = p.name || p.street || query;
          const detail = bits.filter((b: string) => b && b !== name).slice(0, 2).join(', ');
          return {
            display_name: detail ? `${name}, ${detail}` : name,
            lat: String(c[1]),
            lon: String(c[0]),
          };
        });
      }
    }
  } catch { /* fall through */ }

  // 2) Nominatim (OSM)
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=${limit}&q=${encodeURIComponent(query)}`);
    if (r.ok) {
      const d = await r.json();
      if (Array.isArray(d) && d.length) {
        return d.map((x: any) => ({ display_name: x.display_name, lat: x.lat, lon: x.lon }));
      }
    }
  } catch { /* fall through */ }

  // 3) Built-in gazetteer — search always works
  return localSearch(query);
}

export async function geocodeOne(q: string): Promise<GeoResult | null> {
  const list = await geocodeSearch(q, 1);
  if (!list.length) return null;
  const s = list[0];
  return {
    name: s.display_name.split(',')[0].trim(),
    detail: s.display_name.split(',').slice(1).join(',').trim(),
    lat: parseFloat(s.lat),
    lon: parseFloat(s.lon),
    source: list === localSearch(q) ? 'local' : 'photon',
  };
}

export async function reverseGeocodeName(lat: number, lon: number): Promise<string> {
  const coordStr = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;

  // 1) Nominatim reverse (best accuracy when it is not rate-limited)
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (r.ok) {
      const d = await r.json();
      const a = d?.address || {};
      const primary = a.city || a.town || a.village || a.municipality || a.county || a.state || d?.name;
      const secondary = a.state || a.country;
      if (primary) return secondary && primary !== secondary ? `${primary}, ${secondary}` : primary;
    }
  } catch { /* fall through to offline gazetteer */ }

  // 2) Offline gazetteer — nearest major place, always available
  let best: { name: string; detail: string; km: number } | null = null;
  for (const p of LOCAL_PLACES) {
    const km = haversineM(lat, lon, p.lat, p.lon) / 1000;
    if (!best || km < best.km) best = { name: p.name, detail: p.detail, km };
  }
  if (best && best.km < 220) return `${best.name}, ${best.detail} · ${Math.round(best.km)} km`;

  // 3) Coordinate fallback
  return coordStr;
}

export function haversineM(la1: number, lo1: number, la2: number, lo2: number): number {
  const R = 6371000;
  const dLa = ((la2 - la1) * Math.PI) / 180;
  const dLo = ((lo2 - lo1) * Math.PI) / 180;
  const a = Math.sin(dLa / 2) ** 2 + Math.cos((la1 * Math.PI) / 180) * Math.cos((la2 * Math.PI) / 180) * Math.sin(dLo / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Distance to the nearest coastline, computed from the real Open-Meteo DEM.
 * Sea cells return elevation 0, so we scan an expanding grid for the first
 * sea cell and measure the distance to it.
 */
export async function distanceToCoast(lat: number, lon: number, maxRadiusKm = 120): Promise<{ meters: number | null; bearing: string }> {
  const steps = [0.05, 0.15, 0.35, 0.75, 1.4, 2.4];
  for (const step of steps) {
    const lats: number[] = [];
    const lons: number[] = [];
    const pts: Array<[number, number]> = [];
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        const la = +(lat + i * step).toFixed(4);
        const lo = +(lon + j * step).toFixed(4);
        lats.push(la);
        lons.push(lo);
        pts.push([la, lo]);
      }
    }
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lats.join(',')}&longitude=${lons.join(',')}`);
      if (!r.ok) continue;
      const d = await r.json();
      const elev: number[] = d?.elevation || [];
      let best: { meters: number; bearing: string } | null = null;
      for (let i = 0; i < pts.length; i++) {
        const e = elev[i];
        if (e === null || e === undefined) continue;
        if (e > 0.5) continue; // land
        const [pla, plo] = pts[i];
        const meters = haversineM(lat, lon, pla, plo);
        if (!best || meters < best.meters) {
          const brg = ((Math.atan2(pla - lat, plo - lon) * 180) / Math.PI + 360) % 360;
          best = { meters, bearing: compass(brg) };
        }
      }
      if (best && best.meters <= maxRadiusKm * 1000) return best;
      if (best && step >= 2.4) return best;
    } catch { /* retry larger step */ }
  }
  return { meters: null, bearing: '—' };
}

export function compass(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

/**
 * Adaptive USGS query: starts at M4.0 and relaxes the threshold until
 * events are found, so quiet regions still return meaningful history.
 */
export async function fetchEarthquakesAdaptive(
  lat: number,
  lon: number,
  radiusKm = 300,
  startDate?: string
): Promise<{ events: any[]; minMag: number; windowDays: number }> {
  const start = startDate || (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 30);
    return d.toISOString().slice(0, 10);
  })();
  const windowDays = 365 * 30;
  for (const minMag of [4.0, 3.5, 3.0, 2.5, 2.0]) {
    try {
      const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${lat}&longitude=${lon}&maxradiuskm=${radiusKm}&minmagnitude=${minMag}&starttime=${start}&limit=300&orderby=magnitude`;
      const r = await fetch(url);
      if (!r.ok) continue;
      const d = await r.json();
      const feats = d?.features || [];
      if (feats.length > 0) return { events: feats, minMag, windowDays };
      if (minMag === 2.0) return { events: [], minMag, windowDays };
    } catch { /* continue */ }
  }
  return { events: [], minMag: 4.0, windowDays };
}

export interface GloFasInfo {
  discharge: number;
  elevation: number | null;
  date: string;
}

export async function fetchRiverDischarge(lat: number, lon: number): Promise<GloFasInfo | null> {
  try {
    const r = await fetch(`https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&forecast_days=3`);
    if (!r.ok) return null;
    const d = await r.json();
    const vals = (d?.daily?.river_discharge || []).map((v: any) => Number(v || 0));
    if (!vals.length) return null;
    return {
      discharge: Math.round(Math.max(...vals)),
      elevation: d?.elevation ?? null,
      date: d?.daily?.time?.[0] || '',
    };
  } catch {
    return null;
  }
}
