import { fetch, ProxyAgent } from 'undici';
import { discover, subset } from '@/lib/dapGrid';
const hosts = { ucar: 'thredds.ucar.edu', met: 'thredds.met.no' };
let proxy: ProxyAgent | undefined,
  active = 0;
const cache = new Map<string, { until: number; value: ReturnType<typeof discover> }>();
async function read(url: string, signal: AbortSignal) {
  if (process.env.MICAPS_THREDDS_PROXY) proxy ??= new ProxyAgent(process.env.MICAPS_THREDDS_PROXY);
  const r = await fetch(url, { signal, dispatcher: proxy, redirect: 'error' });
  if (!r.ok || !r.body) {
    await r.body?.cancel();
    throw Error();
  }
  const reader = r.body.getReader(),
    parts: Uint8Array[] = [];
  let n = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((n += value.length) > 2000000) throw Error();
      parts.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(parts).toString();
}
export async function POST(req: Request) {
  const origin = req.headers.get('origin') ?? '';
  if (
    process.env.MICAPS_WEB_PUBLIC === '1' ||
    process.env.MICAPS_WEB_DMZ === '1' ||
    !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(origin) ||
    new URL(origin).host !== req.headers.get('host') ||
    (process.env.MICAPS_WEB_MODE === '1' && origin !== process.env.MICAPS_WEB_ORIGIN)
  )
    return new Response(null, { status: 403 });
  const q = new URL(req.url).searchParams,
    server = q.get('server'),
    path = q.get('path'),
    field = q.get('field');
  if (
    !server ||
    !Object.hasOwn(hosts, server) ||
    !path ||
    path.length > 350 ||
    !/^(?:[\w.-]+\/)*[\w.-]+$/.test(path) ||
    path.split('/').some((s) => s === '.' || s === '..')
  )
    return new Response(null, { status: 400 });
  if (active >= 2) return new Response(null, { status: 429 });
  active++;
  const base = `https://${hosts[server as keyof typeof hosts]}/thredds/dodsC/${path}`,
    signal = AbortSignal.any([req.signal, AbortSignal.timeout(30000)]);
  try {
    let entry = cache.get(base);
    if (!entry || entry.until < Date.now()) {
      if (cache.size >= 12) cache.delete(cache.keys().next().value!);
      cache.set(base, { until: Date.now() + 15000, value: [] });
      const value = discover(await read(base + '.dds', signal), await read(base + '.das', signal));
      entry = { value, until: Date.now() + 60000 };
      cache.set(base, entry);
    }
    if (!entry.value.length) throw Error();
    if (!field) return Response.json(entry.value);
    const v = entry.value.find((x) => x.name === field);
    if (!v) throw Error();
    const indices = q.get('indices');
    const s = subset(v, indices ? indices.split(',').map(Number) : []);
    const grid = s.decode(await read(base + '.ascii?' + s.query, signal));
    return Response.json({ ...grid, field: `${server}/${path} · ${grid.field}` });
  } catch {
    return new Response(null, { status: 422 });
  } finally {
    active--;
  }
}
