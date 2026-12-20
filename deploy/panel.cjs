// Panel entrypoint: never start Next's unauthenticated local preview on a server.
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
process.chdir(root);
if (Number(process.versions.node.split('.')[0]) < 24) throw Error('Install Node.js 24 LTS or newer');
if (process.env.MICAPS_WEB_PUBLIC !== '1' || process.env.MICAPS_WEB_DMZ !== '1')
  throw Error('Panel requires explicit MICAPS_WEB_PUBLIC=1 and MICAPS_WEB_DMZ=1');
for (const key of [
  'MICAPS_WEB_TLS_KEY',
  'MICAPS_WEB_TLS_CERT',
  'MICAPS_WEB_BIND_IPV4',
  'MICAPS_WEB_ORIGIN',
  'DATABASE_URL',
  'MICAPS_ACCOUNT_KEY',
]) {
  if (!process.env[key]) throw Error(`Missing panel setting: ${key}`);
}
const entry = path.join(root, 'desktop/web.cjs');
if (!process.argv.includes('--check')) {
  const result = spawnSync(process.execPath, [entry, '--check'], { stdio: 'inherit', timeout: 20000 });
  if (result.status !== 0) process.exit(1);
}
require(entry);
