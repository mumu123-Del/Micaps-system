import type { ReadableStream } from 'node:stream/web';
import { ProxyAgent, fetch } from 'undici';

const base = 'https://data.ecmwf.int/forecasts';
const maxMessage = 2 * 1024 * 1024;
const proxyUrl = process.env.MICAPS_IDV_HTTP_PROXY ?? 'http://127.0.0.1:7890';
let proxy: ProxyAgent;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

function request(url: string, range?: string) {
  const options = { redirect: 'error' as const, signal: AbortSignal.timeout(12_000), headers: range ? { Range: range } : {} };
  if (process.env.MICAPS_WEB_PUBLIC === '1' && process.env.MICAPS_WEB_DMZ === '1') return fetch(url, options);
  proxy ??= new ProxyAgent(proxyUrl);
  return fetch(url, { ...options, dispatcher: proxy });
}

function source(run: string) {
  return `${base}/${run.slice(0, 8)}/${run.slice(8)}z/aifs-single/0p25/oper/${run}0000-0h-oper-fc`;
}

async function readLimited(body: ReadableStream<Uint8Array> | null, limit: number) {
  if (!body) throw new Error('No body');
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks);
      size += value.length;
      if (size > limit) throw new Error('Upstream response too large');
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
}

async function pressureIndex(run: string) {
  const response = await request(`${source(run)}.index`);
  if (!response.ok) { await response.body?.cancel(); return null; }
  const text = (await readLimited(response.body, 4 * 1024 * 1024)).toString('utf8');
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const record = JSON.parse(line);
    const offset = record._offset, length = record._length;
    if (record.param === 'msl' && record.levtype === 'sfc' && Number.isSafeInteger(offset) && offset >= 0 && Number.isSafeInteger(length) && length >= 20 && length <= maxMessage) return { offset: offset as number, length: length as number };
  }
  return null;
}

function recentRuns() {
  const interval = 6 * 3600_000;
  return Array.from({ length: 8 }, (_, i) => new Date((Math.floor(Date.now() / interval) - i) * interval).toISOString().slice(0, 13).replace(/[-T]/g, ''));
}

type Snapshot = { run: string; checkedAt: string };
let snapshot: Snapshot | null = null;
let pending: Promise<Snapshot | null> | null = null;
let lastAttempt = 0;
let stale = false;
async function discover(): Promise<Snapshot | null> {
  const runs = recentRuns();
  for (let i = 0; i < runs.length; i += 4) {
    const group = runs.slice(i, i + 4);
    const matches = await Promise.all(group.map(async run => await pressureIndex(run).catch(() => null) ? run : null));
    const run = matches.find(Boolean);
    if (run) return { run, checkedAt: new Date().toISOString() };
  }
  return null;
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(requestUrl: Request) {
  const run = new URL(requestUrl.url).searchParams.get('run');
  if (run !== null && !recentRuns().includes(run)) return Response.json({ error: 'Invalid or expired model run' }, { status: 400, headers });
  try {
    if (!run) {
      if (!pending && Date.now() - lastAttempt > 300_000) {
        pending = discover().then(next => {
          if (next) snapshot = next;
          stale = !next;
          return next;
        }).finally(() => { lastAttempt = Date.now(); pending = null; });
      }
      await pending;
      if (!snapshot) throw new Error('No verified source run');
      return Response.json({ ...snapshot, stale, source: 'ECMWF AIFS Single Open Data', parameter: 'msl', leadHours: 0 }, { headers });
    }
    const metadata = await pressureIndex(run);
    if (!metadata) throw new Error('No pressure index');
    const { offset, length } = metadata;
    const end = offset + length - 1;
    const response = await request(`${source(run)}.grib2`, `bytes=${offset}-${end}`);
    if (response.status !== 206 || !response.headers.get('content-range')?.startsWith(`bytes ${offset}-${end}/`)) {
      await response.body?.cancel();
      throw new Error('Upstream did not return exact GRIB byte range');
    }
    const bytes = await readLimited(response.body, length);
    if (bytes.length !== length || bytes.toString('ascii', 0, 4) !== 'GRIB' || bytes[7] !== 2 || bytes.toString('ascii', length - 4) !== '7777') throw new Error('Invalid GRIB2 record');
    return new Response(new Uint8Array(bytes), { headers: { ...headers, 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="aifs_msl_${run}_f000.grib2"` } });
  } catch {
    return Response.json({ error: 'ECMWF AIFS source unavailable via configured proxy' }, { status: 502, headers });
  }
}
