const { createServer } = require('node:https');
const { X509Certificate } = require('node:crypto');
const { isIPv4 } = require('node:net');
const { networkInterfaces } = require('node:os');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const dir = path.resolve(__dirname, '..');
process.env.NODE_ENV = 'production';
process.env.NEXT_TELEMETRY_DISABLED = '1';
// Public startup must never silently fall back to a workstation's .env.local.
const dmz = process.env.MICAPS_WEB_PUBLIC === '1';
const explicitDmz = dmz && process.env.MICAPS_WEB_DMZ === '1' && Boolean(process.env.DATABASE_URL && process.env.MICAPS_ACCOUNT_KEY);
if (!dmz) require('@next/env').loadEnvConfig(dir);
process.env.MICAPS_WEB_MODE = '1';

async function start() {
  if (!process.env.DATABASE_URL || !/^[a-f0-9]{64}$/i.test(process.env.MICAPS_ACCOUNT_KEY || '')) throw new Error('Configure DATABASE_URL and MICAPS_ACCOUNT_KEY.');
  const database = new URL(process.env.DATABASE_URL);
  // This entrypoint is for the workstation's local PostgreSQL only.
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(database.hostname)) throw new Error('Use loopback PostgreSQL with this entrypoint.');
  const origin = new URL(process.env.MICAPS_WEB_ORIGIN || 'https://localhost:3443');
  if (origin.protocol !== 'https:' || origin.origin !== process.env.MICAPS_WEB_ORIGIN) throw new Error('Configure MICAPS_WEB_ORIGIN as an exact HTTPS origin without trailing slash.');
  const root = path.join(process.env.LOCALAPPDATA || dir, 'MicapsDesktop', 'web-tls');
  const publicMode = process.env.MICAPS_WEB_PUBLIC === '1';
  const tls = {
    key: readFileSync(process.env.MICAPS_WEB_TLS_KEY || path.join(root, 'localhost.key')),
    cert: readFileSync(process.env.MICAPS_WEB_TLS_CERT || path.join(root, 'localhost.crt')),
    minVersion: publicMode ? 'TLSv1.3' : 'TLSv1.2',
  };
  const port = Number(origin.port || 443);
  const host = publicMode ? process.env.MICAPS_WEB_BIND_IPV4 : '127.0.0.1';
  // Only this validated TLS listener enables administrator routes.
  process.env.MICAPS_ADMIN_LISTENER = !publicMode ? 'local' : process.env.MICAPS_WEB_ADMIN === '1' ? 'production' : 'off';
  if (publicMode) {
    if (!explicitDmz) throw new Error('Public mode requires a dedicated DMZ host and explicit DATABASE_URL and MICAPS_ACCOUNT_KEY in the process environment.');
    if (database.pathname !== '/micaps_dmz' || database.username !== 'micaps_dmz_web' || database.search) throw new Error('Use the dedicated DMZ PostgreSQL database micaps_dmz and role micaps_dmz_web without connection URI overrides.');
    // Next.js may load project env files during prepare; never stage workstation env files in the DMZ.
    if (require('node:fs').readdirSync(dir).some(name => /^\.env(?:$|\.)/.test(name) && name !== '.env.example')) throw new Error('Remove environment files from the DMZ release; inject the dedicated secrets through the service environment.');
    if (origin.origin !== 'https://micaps.szsza.cn') throw new Error('Public mode requires https://micaps.szsza.cn.');
    if (!isIPv4(host ?? '') || !Object.values(networkInterfaces()).flat().some(n => n && !n.internal && n.address === host)) throw new Error('Set MICAPS_WEB_BIND_IPV4 to an assigned non-loopback IPv4 address.');
    checkPublicCertificate(tls.cert, origin.hostname);
  }
  if (!process.env.MICAPS_TURNSTILE_SITE_KEY || !process.env.MICAPS_TURNSTILE_SECRET || !process.env.MICAPS_PRIVACY_CONTACT?.trim()) throw Error('Configure Turnstile keys and MICAPS_PRIVACY_CONTACT.');
  if (!publicMode && !process.argv.includes('--check')) {
    const client = new (require('pg').Client)({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000});
    try {
      await client.connect();
      await client.query(readFileSync(path.join(__dirname,'accounts.sql'),'utf8'));
    } finally { await client.end(); }
  }
  const checkOnly = process.argv.includes('--check');
  if (publicMode || checkOnly) {
    if (!publicMode) throw Error('Deployment checks require public mode.');
    require('node:tls').createSecureContext(tls);
    require('node:fs').accessSync(path.join(dir, '.next', 'BUILD_ID'));
    const client = new (require('pg').Client)({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000, query_timeout: 5000 });
    try {
      await client.connect();
      const { rows } = await client.query(`SELECT current_database() AS db, current_user AS role, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles WHERE rolname = current_user`);
      const role = rows[0];
      if (role?.db !== 'micaps_dmz' || role.role !== 'micaps_dmz_web' || role.rolsuper || role.rolcreatedb || role.rolcreaterole || role.rolreplication || role.rolbypassrls) throw Error('Invalid DMZ role.');
      const grants = await client.query("SELECT has_column_privilege(current_user, 'public.web_accounts', 'role', 'INSERT') AS enabled");
      if (grants.rows[0].enabled !== (process.env.MICAPS_ADMIN_LISTENER === 'production')) throw Error('Account database mode mismatch');
      await client.query('SELECT id, username_key, password_hash, role FROM public.web_accounts LIMIT 0');
      await client.query('SELECT token_hash, account_id, expires_at FROM public.web_sessions LIMIT 0');
      await client.query('SELECT cache_key, payload, fetched_at, expires_at FROM public.weather_cache LIMIT 0');
    } finally { await client.end(); }
    console.log('DMZ certificate, binding, build and PostgreSQL read checks passed.');
    if (checkOnly) return;
  }
  const web = require('next')({ dev: false, dir, hostname: host, port });
  await web.prepare();
  const handle = web.getRequestHandler();
  const limits = new Map();
  const server = createServer({ ...tls, maxHeaderSize: 8192, headersTimeout: 10_000, requestTimeout: 20_000, keepAliveTimeout: 5_000 }, (req, res) => {
    if (req.headers.host !== origin.host) { res.writeHead(421).end(); return; }
    res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive, nosnippet');
    let route;
    try { route = new URL(`https://${origin.host}${req.url?.startsWith('/') ? req.url : '/'}`).pathname; }
    catch { res.writeHead(400).end(); return; }
    if (!route.startsWith('/_next/static/')) {
      const client = req.socket.remoteAddress;
      const auth = route === '/api/account' && !req.url?.endsWith('?action=logout');
      const group = auth ? 'auth' : route.startsWith('/api/') ? 'api' : 'page';
      if (!client || !allow(limits, `${group}:${client}`, Date.now(), auth ? 8 : group === 'api' ? 180 : 90)) {
        res.writeHead(429, { 'Retry-After': '60', 'Cache-Control': 'no-store' }).end(); return;
      }
    }
    if (publicMode) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000');
      for (const name of ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-port', 'x-forwarded-proto', 'x-real-ip']) delete req.headers[name];

    }
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'");
    res.setHeader('Cache-Control', 'private, no-store');
    void handle(req, res).catch(() => { if (!res.headersSent) res.writeHead(500); res.end(); });
  });
  server.maxConnections = publicMode ? 128 : 0;
  server.on('error', failed);
  server.listen(port, host, () => console.log(`MICAPS Web: ${origin.origin}/account (${publicMode ? 'public TLS listener' : 'loopback only'})`));
}

function checkPublicCertificate(pem, hostname) {
  const certificates = pem.toString('ascii').match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
  if (certificates.length < 2) throw new Error('Provide the public CA full chain, not a local certificate or leaf alone.');
  const chain = certificates.map(block => new X509Certificate(block));
  const leaf = chain[0];
  if (leaf.ca || !leaf.checkHost(hostname, { subject: 'never', wildcards: false })) throw new Error('Use a non-wildcard TLS certificate with the exact public hostname in SAN.');
  for (let i = 0; i < chain.length; i++) {
    const cert = chain[i];
    if (cert.validFromDate > new Date() || cert.validToDate <= new Date()) throw new Error('TLS certificate chain is outside its validity period.');
    if (i + 1 < chain.length && (!cert.checkIssued(chain[i + 1]) || !cert.verify(chain[i + 1].publicKey))) throw new Error('TLS certificate chain is incomplete or unordered.');
  }
  const trusted = require('node:tls').getCACertificates('bundled');
  const tail = chain.at(-1);
  if (!trusted.some(pem => {
    const root = new X509Certificate(pem);
    return root.validFromDate <= new Date() && root.validToDate > new Date() && (tail.fingerprint256 === root.fingerprint256 || (tail.checkIssued(root) && tail.verify(root.publicKey)));
  })) throw new Error('TLS chain does not terminate at a bundled public trust anchor.');
}

function allow(entries, key, now, max) {
  let entry = entries.get(key);
  if (!entry || now >= entry.until) {
    if (entries.size >= 4096) {
      for (const [id, record] of entries) if (now >= record.until) entries.delete(id);
      if (entries.size >= 4096) return false;
    }
    entry = { count: 0, until: now + 60_000 };
    entries.set(key, entry);
  }
  return ++entry.count <= max;
}

function failed(error) { console.error(`MICAPS Web startup failed: ${error.code || error.message}`); process.exitCode = 1; }
void start().catch(failed);
