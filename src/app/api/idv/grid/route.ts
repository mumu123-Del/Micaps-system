import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { GET as aifsSource } from '@/lib/aifsSource';
import { writeFile, copyFile, mkdtemp, readdir, realpath, rm, stat } from 'node:fs/promises';
import { fields, type Field, type ArchiveGrid } from '@/lib/archiveGrid';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const run = promisify(execFile);
const root = process.env.MICAPS_IDV_PRODUCTS_DIR || '';
const home = process.env.MICAPS_IDV_HOME || '';
const stems: Record<string, Partial<Record<Field, string>>> = {
  gfs: {
    msl: 'PRMSL_mean_sea_level',
    t2: 'TMP_2_m_above_ground',
    u: 'UGRD_10_m_above_ground',
    v: 'VGRD_10_m_above_ground',
    z500: 'HGT_500_mb',
  },
  aifs: { msl: 'msl', t2: '2t', u: '10u', v: '10v' },
};
const expected = {
  msl: /^Pressure.*msl$/i,
  t2: /^Temperature_height/,
  u: /^u-component/,
  v: /^v-component/,
  z500: /^Geopotential_height_isobaric/,
};
const cache = new Map<string, ArchiveGrid>();
const pending = new Map<string, Promise<ArchiveGrid>>();
async function decode(file: string | Buffer, key: Field, valid: number) {
  const cwd = await mkdtemp(path.join(tmpdir(), 'micaps-grid-'));
  const options = { cwd, timeout: 20000, windowsHide: true, maxBuffer: 2000000 };
  try {
    const input = path.join(cwd, 'input.grib2');
    if (typeof file === 'string') await copyFile(file, input);
    else await writeFile(input, file);
    if (!path.isAbsolute(home)) throw Error('Configure MICAPS_IDV_HOME');
    const jars = ['ncIdv.jar', 'visad.jar'].map((j) => path.join(home, j)).join(path.delimiter);
    await run(
      'javac',
      ['-proc:none', '--release', '17', '-cp', jars, '-d', cwd, path.resolve('scripts/MicapsGrid.java')],
      options,
    );
    const { stdout } = await run(
      path.join(home, 'jre/bin/java'),
      [
        '-Xmx512m',
        '-Djava.awt.headless=true',
        '-cp',
        cwd + path.delimiter + path.join(home, '*'),
        'MicapsGrid',
        path.join(cwd, 'input.grib2'),
        fields[key][1],
      ],
      options,
    );
    const grid: ArchiveGrid = JSON.parse(stdout);
    if (
      !expected[key].test(grid.field) ||
      Date.parse(grid.valid) !== valid ||
      grid.width * grid.height !== grid.values.length
    )
      throw Error('Field or time mismatch');
    return grid;
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 });
  }
}
export async function GET(req: Request) {
  if (process.env.MICAPS_WEB_PUBLIC === '1') return new Response(null, { status: 403 });
  const q = new URL(req.url).searchParams;
  const source = q.get('source'),
    key = q.get('field') as Field,
    lead = q.get('lead') || '';
  if (source === 'aifs-online' && key === 'msl' && lead === '000') {
    const cycle = q.get('cycle');
    const fetchSource = (suffix: string) =>
      aifsSource(new Request(new URL('/api/idv/source' + suffix, req.url)));
    if (!cycle) {
      const response = await fetchSource('');
      if (!response.ok) return response;
      const { run, stale } = await response.json();
      if (stale) return new Response(null, { status: 503 });
      return Response.json([run.slice(0, 8) + '_' + run.slice(8)]);
    }
    if (!/^\d{8}_(00|06|12|18)$/.test(cycle)) return new Response(null, { status: 400 });
    const id = source + cycle;
    const valid = Date.UTC(+cycle.slice(0, 4), +cycle.slice(4, 6) - 1, +cycle.slice(6, 8), +cycle.slice(-2));
    if (valid > Date.now() || Date.now() - valid >= 48 * 3600000) return new Response(null, { status: 404 });
    try {
      if (!cache.has(id) && !pending.has(id)) {
        if (pending.size >= 2) return new Response(null, { status: 429 });
        pending.set(
          id,
          fetchSource('?run=' + cycle.replace('_', ''))
            .then(async (response) => {
              if (!response.ok) throw Error('AIFS unavailable');
              const grid = await decode(Buffer.from(await response.arrayBuffer()), key, valid);
              if (cache.size >= 8) cache.delete(cache.keys().next().value!);
              cache.set(id, grid);
              return grid;
            })
            .finally(() => pending.delete(id)),
        );
      }
      return Response.json(cache.get(id) ?? (await pending.get(id)!), {
        headers: { 'Cache-Control': 'no-store' },
      });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  if (
    (source !== 'gfs' && source !== 'aifs') ||
    !Object.hasOwn(fields, key) ||
    !stems[source][key] ||
    !/^(000|006|012|018|024)$/.test(lead)
  )
    return new Response(null, { status: 400 });
  try {
    if (!path.isAbsolute(root)) throw Error('Configure MICAPS_IDV_PRODUCTS_DIR');
    const base = await realpath(root);
    const runs = (await readdir(path.join(base, source)))
      .filter((s) => /^\d{8}_(00|06|12|18)$/.test(s))
      .sort()
      .reverse();
    const cycle = q.get('cycle');
    if (!cycle) return Response.json(runs);
    if (!runs.includes(cycle)) return new Response(null, { status: 404 });
    const hour = cycle.slice(-2);
    const name = `${source}_${stems[source][key]}_${hour}_${source === 'gfs' ? 'f' + lead : lead + 'h'}.grib2`;
    const file = await realpath(path.join(base, source, cycle, name));
    const rel = path.relative(base, file),
      info = await stat(file);
    if (rel.startsWith('..') || path.isAbsolute(rel) || !info.isFile() || info.size > 32 * 1024 * 1024)
      throw Error('Invalid archive');
    const id = file + ':' + info.mtimeMs;
    let data = cache.get(id);
    if (!data) {
      if (!pending.has(id)) {
        if (pending.size >= 2) return new Response(null, { status: 429 });
        const valid = Date.UTC(
          +cycle.slice(0, 4),
          +cycle.slice(4, 6) - 1,
          +cycle.slice(6, 8),
          +hour + Number(lead),
        );
        pending.set(
          id,
          decode(file, key, valid).finally(() => pending.delete(id)),
        );
      }
      data = await pending.get(id)!;
      if (cache.size >= 8) cache.delete(cache.keys().next().value!);
      cache.set(id, data);
    }
    return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('Archive grid unavailable', e);
    return Response.json({ error: '本机格点或 IDV 运行环境不可用' }, { status: 503 });
  }
}
