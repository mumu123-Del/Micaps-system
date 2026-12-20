import { fetch, ProxyAgent } from 'undici';
const hosts = { ucar: 'thredds.ucar.edu', met: 'thredds.met.no' };
const pending = new Map<string, Promise<string>>(),
  cache = new Map<string, { until: number; text: string }>();
let proxy: ProxyAgent | undefined;
async function read(url: string) {
  if (process.env.MICAPS_THREDDS_PROXY) proxy ??= new ProxyAgent(process.env.MICAPS_THREDDS_PROXY);
  const r = await fetch(url, { dispatcher: proxy, redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!r.ok || !r.body) {
    await r.body?.cancel();
    throw Error();
  }
  const reader = r.body.getReader(),
    chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((bytes += value.length) > 2000000) throw Error();
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const text = Buffer.concat(chunks).toString();
  if (/<!DOCTYPE|<!ENTITY/i.test(text) || !/<catalog[ >\s]/.test(text)) throw Error();
  return text;
}
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams,
    server = q.get('server'),
    path = q.get('path');
  if (
    q.size !== 2 ||
    !server ||
    !Object.hasOwn(hosts, server) ||
    !path ||
    path.length > 350 ||
    !/^\/thredds\/catalog\/(?:[\w.-]+\/)*[\w.-]+\.xml$/.test(path) ||
    path.split('/').some((p) => p === '.' || p === '..')
  )
    return new Response(null, { status: 400 });
  const url = `https://${hosts[server as keyof typeof hosts]}${path}`;
  const hit = cache.get(url);
  if (!hit || hit.until < Date.now()) {
    if (!pending.has(url)) {
      if (pending.size >= 2) return new Response(null, { status: 429 });
      pending.set(
        url,
        read(url)
          .catch(() => '')
          .then((text) => {
            cache.delete(url);
            if (cache.size >= 12) cache.delete(cache.keys().next().value!);
            cache.set(url, { text, until: Date.now() + (text ? 300000 : 60000) });
            return text;
          })
          .finally(() => pending.delete(url)),
      );
    }
    await pending.get(url);
  }
  const text = cache.get(url)?.text;
  return text ? Response.json({ url, text }) : new Response(null, { status: 503 });
}
