import { ProxyAgent, fetch } from 'undici';
import { grid, products, type Product } from './ucarProducts';
import type { Volume } from './volume';
const base = 'https://thredds.ucar.edu/thredds/';
const region = 'grib/NCEP/GFS/Global_0p25deg/';
let agent: ProxyAgent | undefined;
async function read(path: string, signal: AbortSignal) {
  const proxy = process.env.MICAPS_THREDDS_PROXY;
  if (proxy) agent ??= new ProxyAgent(proxy);
  const res = await fetch(base + path, { signal, dispatcher: agent, redirect: 'error' });
  if (!res.ok || !res.body) {
    await res.body?.cancel();
    throw Error('UCAR unavailable');
  }
  const reader = res.body.getReader(),
    chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 3500000) throw Error('DAP size');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks).toString('utf8');
}
export function latestRun(xml: string) {
  const match =
    /\burlPath="grib\/NCEP\/GFS\/Global_0p25deg\/(GFS_Global_0p25deg_(\d{4})(\d\d)(\d\d)_(00|06|12|18)00\.grib2)"/.exec(
      xml,
    );
  if (!match) throw Error('Unexpected THREDDS dataset');
  const time = `${match[2]}-${match[3]}-${match[4]}T${match[5]}:00:00Z`;
  if (new Date(time).toISOString().replace('.000Z', 'Z') !== time) throw Error('Invalid run');
  return { file: match[1], time };
}
export function decodeVolume(
  time: string,
  das: string,
  text: string,
  key: Product | 'surface',
  lead: number,
  tile = 'east',
  native = false,
): Volume {
  const { x, y: top, width, height, stride = 1 } = grid(tile),
    depth = native ? 41 : 21;
  const surface = key === 'surface';
  const {
    id,
    unit: expected,
    label,
    min,
    max,
  } = surface
    ? { id: 'Pressure_surface', unit: 'Pa', label: '地面气压', min: 20000, max: 115000 }
    : products[key];
  const timeAxis = text.match(/^[\w-]+\.(time\d*)\[1\]\r?$/m)?.[1];
  if (!timeAxis) throw Error('Missing time axis');
  function unit(name: string) {
    return new RegExp(`\\n\\s*${name}\\s*\\{[^}]*?String units "([^"]+)"`).exec(das)?.[1];
  }
  if (
    unit(id) !== expected ||
    unit('lat') !== 'degrees_north' ||
    unit('lon') !== 'degrees_east' ||
    unit('isobaric') !== 'Pa' ||
    unit(timeAxis) !== 'Hour since ' + time
  )
    throw Error('Unexpected UCAR units/run');
  const lines = text.replaceAll('\r', '').split('\n');
  function axis(name: string, n: number) {
    const index = lines.indexOf(`${id}.${name}[${n}]`);
    const values = lines[index + 1]?.split(',').map((v) => (v.trim() ? Number(v) : NaN));
    if (index < 0 || values?.length !== n || !values.every(Number.isFinite)) throw Error('Missing DAP axis');
    return values;
  }
  const lat = axis('lat', height),
    lon = axis('lon', width),
    levels = surface ? [0] : axis('isobaric', depth).map((p) => p / 100);
  if (
    axis(timeAxis, 1)[0] !== lead ||
    lat.some((v, i) => v !== 90 - (top + i * stride) * 0.25) ||
    lon.some((v, i) => v !== (x + i * stride) * 0.25) ||
    (!surface && (levels[0] !== (native ? 0.01 : 100) || levels[depth - 1] !== 1000)) ||
    levels.some((v, i) => i > 0 && v <= levels[i - 1])
  )
    throw Error('Unexpected DAP coordinates');
  const values: (number | null)[] = [];
  const start = lines.indexOf(`${id}.${id}[1]${surface ? '' : `[${depth}]`}[${height}][${width}]`);
  if (start < 0) throw Error('Missing DAP array');
  // Reorder into increasing longitude, latitude and decreasing pressure.
  for (let k = levels.length - 1; k >= 0; k--)
    for (let y = height - 1; y >= 0; y--) {
      const [index, ...row] = lines[start + 1 + k * height + y].split(',');
      if (index !== `[0]${surface ? '' : `[${k}]`}[${y}]` || row.length !== width)
        throw Error('Incomplete DAP row');
      for (const token of row) {
        if (token.trim() === 'NaN') {
          values.push(null);
          continue;
        }
        const v = Number(token);
        if (!token.trim() || !(v >= min && v <= (native && key === 'height' ? 100000 : max)))
          throw Error('Unexpected DAP value');
        values.push(v);
      }
    }
  if (!values.some((v) => v !== null)) throw Error('Missing volume');
  return {
    field: `UCAR · GFS 0.25° · ${label} · 起报 ${time} +${lead}h · 有效`,
    valid: new Date(Date.parse(time) + lead * 3600000).toISOString().replace('.000Z', 'Z'),
    unit: expected,
    source: tile === 'globe' && key !== 'surface' ? { key, run: time, lead } : undefined,
    globe: tile === 'globe',
    projection:
      tile === 'globe'
        ? '全球 · 3.75° 抽样 · 径向夸大'
        : `${x / 4}–${(x + width - 1) / 4}°E / ${90 - (top + height - 1) / 4}–${90 - top / 4}°N · 原生 0.25°`,
    width,
    height,
    levels: levels.reverse(),
    levelUnit: 'hPa',
    values,
  };
}
let catalogRequest: Promise<ReturnType<typeof latestRun>[]> | undefined;
let expires = 0;
export async function availableRuns() {
  if (!catalogRequest || Date.now() > expires) {
    expires = Date.now() + 300000;
    catalogRequest = read(`catalog/${region}catalog.xml`, AbortSignal.timeout(12000))
      .then((xml) => {
        const names = new Set(
          Array.from(xml.matchAll(/xlink:title="(GFS_Global_0p25deg_\d{8}_\d{4}\.grib2)"/g), (m) => m[1]),
        );
        if (!names.size) throw Error('No GFS runs');
        return Array.from(names)
          .sort()
          .reverse()
          .slice(0, 8)
          .map((file) => latestRun(`urlPath="${region}${file}"`));
      })
      .catch((e) => {
        expires = Date.now() + 60000;
        throw e;
      });
  }
  return catalogRequest;
}
export async function fetchVolume(key: Product, lead: number, run = 'latest', tile = 'east', native = false) {
  const { x, y, width, height, stride = 1 } = grid(tile);
  const signal = AbortSignal.timeout(35000);
  const selected =
    run === 'latest'
      ? latestRun(await read(`catalog/${region}latest.xml`, signal))
      : (await availableRuns()).find((r) => r.time === run);
  if (!selected) throw Error('Run unavailable');
  const { file, time } = selected;
  const path = `dodsC/${region}${file}`;
  const das = await read(path + '.das', signal);
  const index = lead / 3;
  async function load(k: Product | 'surface') {
    const param = k === 'surface' ? 'Pressure_surface' : products[k].id;
    const text = await read(
      `${path}.ascii?${param}[${index}:1:${index}]${k === 'surface' ? '' : native ? '[0:1:40]' : '[20:1:40]'}[${y}:${stride}:${y + (height - 1) * stride}][${x}:${stride}:${x + (width - 1) * stride}]`,
      signal,
    );
    return decodeVolume(time, das, text, k, lead, tile, native);
  }
  const [field, heights, pressure] = await Promise.all([
    load(key),
    native || key === 'height' ? null : load('height'),
    load('surface'),
  ]);
  if (native) {
    const size = width * height;
    const values = field.values.map((v, i) => {
      const p = pressure.values[i % size];
      return p == null || field.levels[Math.floor(i / size)] * 100 > p ? null : v;
    });
    if (!values.some((v) => v !== null)) throw Error('No valid levels');
    return { ...field, vertical: 'isobaric' as const, values };
  }
  return onHeight(field, heights ?? field, pressure);
}

// Interpolate only between adjacent above-ground isobars. Missing layers are never bridged.
export function onHeight(field: Volume, z: Volume, sfc: Volume): Volume {
  const size = field.width * field.height;
  if (
    z.unit !== 'gpm' ||
    sfc.unit !== 'Pa' ||
    field.levels.join() !== z.levels.join() ||
    [sfc, z].some(
      (a) =>
        a.valid !== field.valid ||
        a.width !== field.width ||
        a.height !== field.height ||
        a.projection !== field.projection,
    )
  )
    throw Error('Unpaired volume');
  const levels = Array.from({ length: 61 }, (_, k) => k * 250);
  const values = Array<number | null>(size * levels.length).fill(null);
  for (let i = 0; i < size; i++) {
    const ps = sfc.values[i];
    if (ps == null) continue;
    for (let k = 1; k < field.levels.length; k++) {
      if (field.levels[k - 1] * 100 > ps) continue;
      const a = (k - 1) * size + i,
        b = a + size;
      const low = z.values[a],
        high = z.values[b],
        v = field.values[a],
        w = field.values[b];
      if (low == null || high == null || v == null || w == null) continue;
      if (high <= low) throw Error('Invalid vertical order');
      for (let j = Math.max(0, Math.ceil(low / 250)); j < levels.length && levels[j] <= high; j++) {
        values[j * size + i] = Number((v + ((w - v) * (levels[j] - low)) / (high - low)).toFixed(5));
      }
    }
  }
  if (!values.some((v) => v !== null)) throw Error('No common heights');
  return { ...field, levels, levelUnit: 'gpm', values, vertical: 'geopotential' };
}
