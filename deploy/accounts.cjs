// Run once per installation with a separate provisioning credential, never in the web process.
const { Client } = require('pg');
const fs = require('node:fs');
const path = require('node:path');
async function main() {
  const dmz = process.env.MICAPS_WEB_PUBLIC === '1';
  const url = new URL(process.env.MICAPS_PROVISION_URL);
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.search ||
    url.hash ||
    !url.username ||
    !url.password
  )
    throw Error('Invalid provisioning URL');
  const db = dmz ? 'micaps_dmz' : 'micaps';
  const connect = async (name) => {
    url.pathname = '/' + name;
    const client = new Client({ connectionString: url.href, connectionTimeoutMillis: 5000 });
    await client.connect();
    return client;
  };
  const root = await connect('postgres');
  try {
    if (dmz) {
      const role = await root.query(
        `SELECT 1 FROM pg_roles WHERE rolname='micaps_dmz_web' AND rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member=pg_roles.oid)`,
      );
      if (!role.rowCount) throw Error('Provision restricted DMZ role first');
    }
    if (!(await root.query('SELECT FROM pg_database WHERE datname=$1', [db])).rowCount) {
      await root.query(dmz ? 'CREATE DATABASE micaps_dmz' : 'CREATE DATABASE micaps');
    }
  } finally {
    await root.end();
  }
  const target = await connect(db);
  try {
    await target.query(
      fs.readFileSync(
        path.join(__dirname, '..', 'desktop', dmz ? 'dmz-postgres.sql' : 'accounts.sql'),
        'utf8',
      ),
    );
    if (dmz && process.env.MICAPS_WEB_ADMIN === '1') {
      // Explicit opt-in on a separate production instance, never the viewer-only service.
      await target.query(`BEGIN;
        ALTER TABLE public.web_accounts DROP CONSTRAINT IF EXISTS web_accounts_role_check;
        ALTER TABLE public.web_accounts ADD CONSTRAINT web_accounts_role_check CHECK (role IN ('viewer','admin'));
        GRANT INSERT (role) ON public.web_accounts TO micaps_dmz_web;
        COMMIT;`);
    }
    console.log(`${db}: account schema ready`);
    if (!dmz) {
      const result = await target.query("SELECT id FROM public.web_accounts WHERE role='admin' ORDER BY id");
      console.log(
        'Local administrator IDs:',
        result.rows.map((row) => row.id),
      );
    }
  } finally {
    await target.end();
  }
}
main().catch((error) => {
  console.error(
    'Database provisioning failed. Check loopback MICAPS_PROVISION_URL, owner and database grants.',
    error.code || 'configuration',
  );
  process.exitCode = 1;
});
