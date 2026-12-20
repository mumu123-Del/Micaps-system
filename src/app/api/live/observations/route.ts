import {fetch,ProxyAgent} from 'undici';
import {Readable} from 'node:stream';
import JSZip from 'jszip';
import { observedStations, parseIgra, type ObservedProfile } from '@/modules/profile/observations';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const root = 'https://www.ncei.noaa.gov/pub/data/igra/data/data-y2d/';
const cache = new Map<string, { at: number; profiles: ObservedProfile[] }>();
const pending = new Map<string, Promise<ObservedProfile[]>>();
let proxy:ProxyAgent|undefined;
function sourceFetch(url:string){
  const proxyUrl=process.env.MICAPS_OBS_HTTP_PROXY??(process.env.MICAPS_WEB_PUBLIC==='1'?'':'http://127.0.0.1:7890');
  if(proxyUrl&&!proxy)proxy=new ProxyAgent(proxyUrl);
  return fetch(url,{signal:AbortSignal.timeout(100000),redirect:'error',...(proxy?{dispatcher:proxy}:{})});
}
async function download(station: string) {
  const year = new Date().getUTCFullYear();
  let response = await sourceFetch(`${root}${station}-data-beg${year}.txt.zip`);
  if (response.status === 404)
    response = await sourceFetch(`${root}${station}-data-beg${year - 1}.txt.zip`);
  if (!response.ok || !response.body) throw Error('IGRA unavailable');
  const reader = response.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8 * 1024 * 1024) throw Error('Archive too large');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const zip = await JSZip.loadAsync(Buffer.concat(chunks));
  const entry = zip.file(station + '-data.txt');
  if (!entry) throw Error('IGRA entry missing');
  // jszip exposes central-directory size only internally: also bound decompression while streaming.
  const parts: Uint8Array[] = [];
  let expanded = 0;
  await new Promise<void>((resolve, reject) => {
    const stream = entry.nodeStream('nodebuffer') as Readable;
    stream
      .on('data', (part: Uint8Array) => {
        expanded += part.length;
        if (expanded > 24 * 1024 * 1024) {
          stream.destroy(Error('Expanded file too large'));
        } else parts.push(part);
      })
      .on('error', reject)
      .on('end', resolve);
  });
  return parseIgra(Buffer.concat(parts).toString('utf8'), station).slice(0, 30);
}
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams,
    station = q.get('station');
  if (!station || !Object.hasOwn(observedStations, station))
    return Response.json({ error: '请选择已接入实测站' }, { status: 400 });
  try {
    let item = cache.get(station);
    if (!item || Date.now() - item.at > 3600000) {
      if (!pending.has(station)) {
        if (pending.size >= 2) return new Response(null, { status: 429 });
        pending.set(
          station,
          download(station).finally(() => pending.delete(station)),
        );
      }
      const profiles = await pending.get(station)!;
      item = { at: Date.now(), profiles };
      if(cache.size>=64)cache.delete(cache.keys().next().value!);
      cache.set(station, item);
    }
    const selected = q.get('time');
    const profile = selected
      ? item.profiles.find((p) => Date.parse(p.time) === Date.parse(selected))
      : item.profiles[0];
    return Response.json(
      {
        station,
        ...observedStations[station as keyof typeof observedStations],
        source: 'NOAA NCEI IGRA 2.2 · radiosonde observations (daily archive)',
        checkedAt: new Date(item.at).toISOString(),
        available: item.profiles.map((p) => p.time),
        profile: profile ?? null,
        delayHours: profile ? Math.round((Date.now() - Date.parse(profile.time)) / 3600000) : null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return Response.json({ error: 'IGRA 延迟实测源暂不可用，不能用模式替代。' }, { status: 503 });
  }
}
