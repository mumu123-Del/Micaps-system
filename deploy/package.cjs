// Reproducible panel source ZIP from a committed revision. Never include local env, caches or runtime files.
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
process.chdir(path.resolve(__dirname, '..'));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const revision = git('rev-parse', 'HEAD');
const files = ['deploy','desktop/accounts.sql','README.md', 'desktop/web.cjs', 'desktop/dmz-postgres.sql', 'package.json','package-lock.json', 'next.config.ts', 'next-env.d.ts', 'postcss.config.mjs', 'tsconfig.json','public','src'];
const entries = git('ls-tree','-r','--name-only',revision,'--',...files).split('\n');
if(entries.some(name=>/(^|\/)\.env|\.(pem|key|pfx|sqlitedb|nc|grib2|zip)$/i.test(name))) throw Error('Unexpected file in deployment tree');
const target = `micaps-panel-${revision.slice(0,10)}.zip`;
fs.mkdirSync('releases',{recursive:true});
const out=path.join('releases',target);
git('archive','--format=zip','-o',out,revision,'--',...files);
const digest=createHash('sha256').update(fs.readFileSync(out)).digest('hex');
fs.writeFileSync(out+'.sha256',`${digest}  ${target}\n`);
console.log(out,entries.length,digest);
