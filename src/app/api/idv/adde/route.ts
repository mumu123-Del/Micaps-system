import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const run = promisify(execFile);
async function retrieve() {
  const home = process.env.MICAPS_IDV_HOME;
  if (!home) throw Error();
  const dir = await mkdtemp(path.join(tmpdir(), 'mc-adde-'));
  try {
    const jars = path.join(home, '*');
    await run(
      'javac',
      ['-proc:none', '--release', '17', '-cp', jars, '-d', dir, path.resolve('scripts/MicapsAdde.java')],
      { timeout: 15000, windowsHide: true },
    );
    const { stdout } = await run(
      path.join(home, 'jre/bin/java'),
      ['-Xmx128m', '-Djava.awt.headless=true', '-cp', dir + path.delimiter + jars, 'MicapsAdde'],
      { timeout: 22000, maxBuffer: 180000, windowsHide: true },
    );
    const data = JSON.parse(stdout);
    if (!/^iVBOR[\w+/=]+$/.test(data.png) || !Number.isFinite(Date.parse(data.time))) throw Error();
    return data;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
let request: ReturnType<typeof retrieve> | undefined,
  until = 0;
export async function POST(req: Request) {
  if (
    process.env.MICAPS_WEB_PUBLIC === '1' ||
    process.env.MICAPS_WEB_DMZ === '1' ||
    !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.get('origin') ?? '') ||
    new URL(req.headers.get('origin')!).host !== req.headers.get('host') ||
    (process.env.MICAPS_WEB_MODE === '1' && req.headers.get('origin') !== process.env.MICAPS_WEB_ORIGIN)
  )
    return new Response(null, { status: 403 });
  if (!request || Date.now() > until) {
    until = Date.now() + 300000;
    request = retrieve().catch((e) => {
      until = Date.now() + 60000;
      throw e;
    });
  }
  try {
    return Response.json(await request, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
