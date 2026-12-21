const { randomBytes } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const keys = ['MICAPS_DB_ADMIN', 'MICAPS_DB_PASSWORD', 'MICAPS_METEO_TOKEN'];
const data = keys.map(key => `${key}=${randomBytes(32).toString('hex')}\n`).join('');
writeFileSync('.env', data + 'MICAPS_LIVE_REFRESH=1\n', { flag: 'wx', mode: 0o600 });
console.log('Created private .env. Keep this file with your database backup.');
