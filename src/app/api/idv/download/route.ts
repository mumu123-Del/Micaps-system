import { fetch, ProxyAgent } from 'undici';
const hosts = { ucar: 'thredds.ucar.edu', met: 'thredds.met.no' };
let active = 0,
  proxy: ProxyAgent | undefined;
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
    file = q.get('file');
  if (
    !server ||
    !Object.hasOwn(hosts, server) ||
    !file ||
    file.length > 350 ||
    !/^(?:[\w.-]+\/)*[\w.-]+\.(nc4?|cdf|grib2?|grb2?)$/i.test(file) ||
    file.split('/').some((s) => s === '.' || s === '..')
  )
    return new Response(null, { status: 400 });
  if (active >= 2) return new Response(null, { status: 429 });
  active++;
  try {
    if (process.env.MICAPS_THREDDS_PROXY) proxy ??= new ProxyAgent(process.env.MICAPS_THREDDS_PROXY);
    const res = await fetch(`https://${hosts[server as keyof typeof hosts]}/thredds/fileServer/${file}`, {
      signal: AbortSignal.timeout(30000),
      redirect: 'error',
      dispatcher: proxy,
    });
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      throw Error();
    }
    const reader = res.body.getReader(),
      parts: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if ((size += value.length) > 32 * 1024 * 1024) return new Response(null, { status: 413 });
        parts.push(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    const data = Buffer.concat(parts);
    if (
      !['GRIB', 'CDF'].some((s) => data.subarray(0, s.length).toString() === s) &&
      !data.subarray(0, 8).equals(Buffer.from([137, 72, 68, 70, 13, 10, 26, 10]))
    )
      throw Error();
    return new Response(data, {
      headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' },
    });
  } catch {
    return new Response(null, { status: 502 });
  } finally {
    active--;
  }
}
