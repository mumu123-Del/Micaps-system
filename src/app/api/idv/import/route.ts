import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';

export type GridCatalog = {
  variables: {
    id: string;
    name: string;
    unit: string;
    times: string[];
    levels: number[];
    levelUnit: string;
  }[];
};
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const run = promisify(execFile);
let active = 0;
/** No arbitrary URLs or host paths. Browser uploads stay in a private temporary directory. */
export async function POST(request: Request) {
  if (process.env.MICAPS_WEB_PUBLIC === '1') return new Response(null, { status: 403 });
  const origin = request.headers.get('origin');
  if (!origin) return new Response(null, { status: 403 });
  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return new Response(null, { status: 403 });
  }
  if (!['http:', 'https:'].includes(originUrl.protocol) || originUrl.host !== request.headers.get('host'))
    return new Response(null, { status: 403 });
  if (process.env.MICAPS_WEB_MODE === '1' && origin !== process.env.MICAPS_WEB_ORIGIN)
    return new Response(null, { status: 403 });
  if (active >= 2) return new Response(null, { status: 429 });
  active++;
  let dir: string | undefined;
  try {
    const reader = request.body?.getReader();
    if (!reader) return new Response(null, { status: 400 });
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 32 * 1024 * 1024) throw Error('File exceeds 32 MiB');
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    const bytes = Buffer.concat(chunks);
    const signature = bytes.subarray(0, 4).toString('ascii');
    if (
      signature !== 'GRIB' &&
      !signature.startsWith('CDF') &&
      !bytes.subarray(0, 8).equals(Buffer.from([137, 72, 68, 70, 13, 10, 26, 10]))
    )
      return Response.json({ error: '请选择 GRIB 或 NetCDF 文件' }, { status: 400 });
    const q = new URL(request.url).searchParams;
    const field = q.get('field');
    const ti = q.get('time') ?? '0',
      zi = q.get('level') ?? '0';
    if (field && (!/^[A-Za-z0-9_.-]{1,200}$/.test(field) || !/^\d{1,5}$/.test(ti) || !/^\d{1,5}$/.test(zi)))
      return new Response(null, { status: 400 });
    dir = await mkdtemp(path.join(tmpdir(), 'micaps-import-'));
    const input = path.join(dir, 'input');
    await writeFile(input, bytes);
    const home = process.env.MICAPS_IDV_HOME || '';
    if (!path.isAbsolute(home)) throw Error('Configure MICAPS_IDV_HOME');
    const jars = ['ncIdv.jar', 'visad.jar'].map((j) => path.join(home, j)).join(path.delimiter);
    const options = { cwd: dir, timeout: 25000, windowsHide: true, maxBuffer: 8000000 };
    await run(
      'javac',
      ['-proc:none', '--release', '17', '-cp', jars, '-d', dir, path.resolve('scripts/MicapsGrid.java')],
      options,
    );
    const mode = q.get('mode') === 'volume' ? 'volume' : 'native';
    const args = field ? [mode, field, ti, zi] : ['catalog'];
    const { stdout } = await run(
      path.join(home, 'jre/bin/java'),
      [
        '-Xmx512m',
        '-Djava.awt.headless=true',
        '-cp',
        dir + path.delimiter + path.join(home, '*'),
        'MicapsGrid',
        input,
        ...args,
      ],
      options,
    );
    return Response.json(JSON.parse(stdout), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json(
      { error: '不能读取所选网格。请核对投影、变量和时次；体场限 2–256 层、6400 万输入点，需本机 IDV/JDK。' },
      { status: 422 },
    );
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 3 });
    active--;
  }
}
