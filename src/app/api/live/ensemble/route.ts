import { ensembleModels, pressures, type Sample } from '@/modules/profile/ensemble';
import { utc } from '@/modules/profile/reference';

let active = 0;
const cache = new Map<string, { until: number; rows: Sample[] }>();
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const model = q.get('model') ?? '',
    time = q.get('time') ?? '',
    lat = Number(q.get('lat')),
    lon = Number(q.get('lon'));
  const fail = (error: string, status = 400) => Response.json({ error }, { status });
  const stamp = utc(time);
  if (
    !Object.hasOwn(ensembleModels, model) ||
    !q.get('lat')?.trim() ||
    !q.get('lon')?.trim() ||
    !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180) ||
    !Number.isFinite(stamp) ||
    stamp % 3600000 !== 0 ||
    Math.abs(stamp - Date.now()) > 8 * 86400000
  )
    return fail('模式、坐标或 UTC 时次无效');
  const hour = new Date(stamp).toISOString().slice(0, 16);
  const levels = [...new Set((q.get('levels') ?? '').split(',').map(Number))];
  if (!levels.length || levels.some((p) => !pressures.includes(p))) return fail('不支持的等压层');
  const key = JSON.stringify([model, lat, lon, hour, levels]);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return Response.json(hit.rows);
  if (active >= 3) return fail('集合请求繁忙，请稍后重试', 429);
  active++;
  try {
    const url = new URL('https://ensemble-api.open-meteo.com/v1/ensemble');
    url.search = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      models: model,
      start_hour: hour,
      end_hour: hour,
      timezone: 'GMT',
      hourly: levels.map((p) => `temperature_${p}hPa`).join(','),
    }).toString();
    const response = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
      cache: 'no-store',
    });
    if (!response.ok) return fail(`Open-Meteo HTTP ${response.status}`, 502);
    const { hourly, hourly_units: units, utc_offset_seconds: offset } = await response.json();
    if (offset !== 0 || hourly?.time?.length !== 1 || hourly.time[0] !== hour)
      return fail('集合时次不匹配', 422);
    const rows = levels
      .map((pressure) => {
        const re = new RegExp(`^temperature_${pressure}hPa(?:_member[0-9]+)?$`);
        const members = Object.keys(hourly)
          .filter((k) => re.test(k) && units?.[k] === '°C' && Array.isArray(hourly[k]))
          .map((k) => hourly[k][0])
          .filter(Number.isFinite);
        return { pressure, members };
      })
      .filter((row) => row.members.length >= 2);
    if (!rows.length) return fail('当前区域、时次或等压层无足够温度成员，请换模式或时次', 422);
    if (cache.size >= 128) cache.delete(cache.keys().next().value!);
    cache.set(key, { until: Date.now() + 600000, rows });
    return Response.json(rows);
  } catch {
    return fail('集合预报读取失败或超时', 502);
  } finally {
    active--;
  }
}
