import { availableRuns, fetchVolume } from '@/lib/threddsVolume';
import { selection } from '@/lib/ucarProducts';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const cache = new Map<string, { until: number; json: string }>();
const pending = new Map<string, Promise<string>>();
const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' };
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  if (q.size === 1 && q.get('catalog') === 'runs') {
    try {
      return Response.json(
        (await availableRuns()).map((r) => r.time),
        { headers },
      );
    } catch {
      return Response.json({ error: '目录不可用' }, { status: 503 });
    }
  }
  const choice = selection(q);
  if (!choice) return Response.json({ error: '无效变量或时效' }, { status: 400 });
  const { key, lead, run, tile, native } = choice,
    id = `${run}:${key}:${lead}:${tile}:${native}`;
  if (run !== 'latest') {
    try {
      if (!(await availableRuns()).some((r) => r.time === run))
        return Response.json({ error: '目录没有该起报' }, { status: 404 });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  for (const [k, t] of backoff) if (t <= Date.now()) backoff.delete(k);
  const hit = cache.get(id);
  if (hit && hit.until > Date.now()) return new Response(hit.json, { headers });
  const failure = () =>
    Response.json(
      { error: 'UCAR 资料暂不可用，请稍后重试。' },
      { status: 503, headers: { 'Retry-After': '120' } },
    );
  if ((backoff.get(id) ?? 0) > Date.now()) return failure();
  if (!pending.has(id)) {
    if (pending.size >= 2) return new Response(null, { status: 429, headers: { 'Retry-After': '15' } });
    pending.set(
      id,
      fetchVolume(key, lead, run, tile, native)
        .then((data) => {
          const json = JSON.stringify(data);
          cache.delete(id);
          if (cache.size >= 5) cache.delete(cache.keys().next().value!);
          cache.set(id, { json, until: Date.now() + 900000 });
          return json;
        })
        .finally(() => pending.delete(id)),
    );
  }
  try {
    return new Response(await pending.get(id)!, { headers });
  } catch {
    backoff.set(id, Date.now() + 120000);
    return failure();
  }
}
const backoff = new Map<string, number>();
