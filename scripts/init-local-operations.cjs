const fs = require('node:fs');
const { Client } = require('pg');
require('@next/env').loadEnvConfig(process.cwd());

(async () => {
  const url = new URL(process.env.DATABASE_URL);
  if (!['127.0.0.1','localhost'].includes(url.hostname) || url.pathname !== '/micaps') throw new Error('Only the local micaps operational database is permitted');
  const file = fs.readdirSync('drizzle').find(n => n.endsWith('.sql'));
  const blocks = fs.readFileSync('drizzle/'+file,'utf8').split('--> statement-breakpoint');
  const allowed = blocks.filter(b => /^(CREATE TABLE|CREATE (?:UNIQUE )?INDEX|ALTER TABLE) /m.test(b.trim()) && /^(CREATE TABLE|ALTER TABLE) "(?:public"\.")?ops_|^CREATE (?:UNIQUE )?INDEX .* ON "ops_/m.test(b.trim()));
  if (!allowed.length || allowed.some(s => /^(DROP|DELETE|UPDATE|TRUNCATE)\b/im.test(s))) throw new Error('Invalid additive migration');
  fs.mkdirSync('delivery/operations-merge',{recursive:true});
  fs.writeFileSync('delivery/operations-merge/add-operations.sql',allowed.join(';\n')+'\n');
  const c = new Client({connectionString:process.env.DATABASE_URL});
  await c.connect();
  const remaining = [];
  for (const statement of allowed) {
    const table = statement.match(/^\s*CREATE TABLE "([^"]+)"/);
    if (table) {
      const result = await c.query('select to_regclass($1) as table_name',[table[1]]);
      if (result.rows[0].table_name) continue;
    }
    const index = statement.match(/^\s*CREATE (?:UNIQUE )?INDEX "([^"]+)"/);
    if (index) {
      const result = await c.query('select to_regclass($1) as index_name',[index[1]]);
      if (result.rows[0].index_name) continue;
    }
    const constraint = statement.match(/ADD CONSTRAINT "([^"]+)"/);
    if (constraint) {
      const result = await c.query('select 1 from pg_constraint where conname=$1',[constraint[1]]);
      if (result.rowCount) continue;
    }
    remaining.push(statement);
  }
  try {
    await c.query('BEGIN');
    for (const statement of remaining) await c.query(statement);
    await c.query('COMMIT');
    console.log('Applied additive operations DDL:',remaining.length,'statements');
  } catch(e) { await c.query('ROLLBACK'); throw e; } finally { await c.end(); }
})().catch(e=>{console.error(e.message);process.exitCode=1});
