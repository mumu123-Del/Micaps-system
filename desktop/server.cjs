const { createServer } = require('node:http');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { loadEnvConfig } = require('@next/env');
const next = require('next');

const dir = path.resolve(__dirname, '..');
const web = next({ dev: false, dir, hostname: '127.0.0.1' });
const handle = web.getRequestHandler();
const databaseRoute = /^\/api\/(analyses|bulletins|grid-edits|health|stations|warnings)(?:\/|\?|$)/;

function startLocalDatabase() {
  loadEnvConfig(dir);
  process.env.MICAPS_WEB_MODE = '0';
  if (process.platform !== 'win32' || process.env.MICAPS_DESKTOP_LOCAL_POSTGRES !== '1') return;
  const root = path.join(process.env.LOCALAPPDATA, 'MicapsDesktop');
  const ctl = path.join(root, 'pgsql-17.12', 'package', 'native', 'bin', 'pg_ctl.exe');
  const data = path.join(root, 'postgres-data');
  const options = { windowsHide: true, stdio: 'ignore', timeout: 20000 };
  try {
    execFileSync(ctl, ['-D', data, 'status'], options);
  } catch (error) {
    if (error.status !== 3) throw error;
    execFileSync(ctl, ['-D', data, '-l', path.join(root, 'postgres.log'), '-w', '-t', '15', 'start'], options);
  }
}

async function run() {
  startLocalDatabase();
  await web.prepare();
  const server = createServer((req, res) => {
    const address = server.address();
    if (req.headers.host !== `127.0.0.1:${address.port}`) {
      res.writeHead(403).end();
      return;
    }
    if (!process.env.DATABASE_URL && databaseRoute.test(req.url ?? '')) {
      res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ error: '未配置 PostgreSQL，业务记录不可用。' }));
      return;
    }
    void handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  server.on('error', fatal);
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    console.log(`MICAPS desktop ready: http://127.0.0.1:${port}`);
    process.send?.({ port, databaseConfigured: Boolean(process.env.DATABASE_URL) });
  });
}

function fatal(error) {
  console.error(error);
  process.exit(1);
}
process.on('disconnect', () => process.exit(0));
void run().catch(fatal);
