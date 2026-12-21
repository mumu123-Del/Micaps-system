// Import public review snapshots only; never overwrite live fields.
require('@next/env').loadEnvConfig(process.cwd());
const db = new (require('pg').Client)({connectionString: process.env.DATABASE_URL});
async function main(){
  const rows = require('fs').readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(line=>JSON.parse(line));
  await db.connect();
  try {
    await db.query('BEGIN');
    for(const row of rows){
      const {field,source,times,lats,lons,values,fetchedAt}=row;
      const daily=source==='NASA POWER MERRA2 daily UTC';
      const ocean=source==='NOAA OISST v2.1 final daily';
      const shape=ocean ? field==='sst'&&row.unit==='°C'&&times.length===1&&lats.length===100&&lons.length===140 : daily ? field==='temp'&&row.unit==='°C'&&times.length===3&&lats.length===13&&lons.length===12 : source==='NOAA GFS F000'&&times.length===1&&lats.length===49&&lons.length===65;
      if(!shape||!/^\w+$/.test(field)||!times.every(t=>Number.isFinite(Date.parse((daily||ocean)?t:t+'Z')))||values.length!==times.length||!values.every(a=>a.length===lats.length*lons.length&&a.some(Number.isFinite)&&a.every(x=>x===null||Number.isFinite(x))))throw Error('Invalid review grid');
      await db.query(`insert into weather_cache(cache_key,source,payload,fetched_at,expires_at) values($1,$2,$3,$4,$4) on conflict(cache_key) do nothing`,[`review:${ocean?'oisst':daily?'power':'gfs'}:v1:${field}:${times[0]}`,source,row,fetchedAt]);
    }
    await db.query('COMMIT');
    console.log('Verified records:',rows.length);
  } finally {await db.end();}
}
main().catch(()=>{console.error('Review import failed');process.exitCode=1;});
