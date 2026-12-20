import assert from 'node:assert/strict';
import { compareProfiles, matchingProfile } from '../../src/modules/profile/comparison';
import type { LiveSoundingPayload } from '../../src/lib/types';
import { csvHeader, parseReference } from '../../src/modules/profile/reference';
import { computeLayerVerification } from '../../src/modules/profile/utils/thermo';
import { GET } from '../../src/app/api/idv/grid/route';

const time = '2026-10-02T12:00Z';
const line = `${time},30.62,114.13,1000,110,15,10,0,5`;
const parse = (rows:string) => parseReference(`${csvHeader}\n${rows}`,30.62,114.13,time);
for (const bad of ['',line.replace('12:00','11:00'),line.replace('30.62','30.6'),line.replace(',15,',',,'),line+'\n'+line]) assert.throws(()=>parse(bad));
const obs = parse(`${line}\n${time},30.62,114.13,850,1510,5,0,90,5`);
const model = obs.map((row,i)=>({...row,temp:row.temp+(i?-1:3),windDir:row.windDir+180}));
const check = computeLayerVerification(obs,model,[1000,925,850]);
assert.deepEqual(check.rows.map(r=>r.pressure),[1000,850]);
assert.equal(check.summary.tempBias,1);
assert.equal(check.summary.tempRmse,2.24);
assert.equal(check.summary.windVectorRmse,10);
assert.equal(computeLayerVerification(obs,model,[925]).rows.length,0);
const models = {GFS:model, ECMWF:model.slice(1), CMA_GFS:model};
const comparison = compareProfiles(obs, models);
assert.deepEqual(comparison?.map(c=>[c.id,c.rows.length,c.rows[0].pressure,c.summary.tempBias]),
  [['GFS',1,850,-1],['ECMWF',1,850,-1],['CMA_GFS',1,850,-1]]);
assert.equal(compareProfiles(obs,{...models,CMA_GFS:model.slice(0,1)}),null);
const snapshot: LiveSoundingPayload = {lat:30.62,lon:114.13,model:'OBS',upstreamModel:'gfs_global',sourceLabel:'fixture',cached:false,fetchedAt:time,times:[time],levelsByTime:[model.map(r=>({...r,rh:75}))]};
const match=(data:LiveSoundingPayload)=>matchingProfile(data,'GFS',30.62,114.13,time);
assert.equal(match(snapshot)?.length,2);
for(const mismatch of [{stale:true},{upstreamModel:'gfs_seamless'},{lat:30.6},{times:['2026-10-02T13:00Z']}]) assert.equal(match({...snapshot,...mismatch}),null);
console.log('PASS three-model intersection, source, stale, time and coordinate checks');
process.env.MICAPS_WEB_PUBLIC='1';
GET(new Request('http://localhost/api/idv/grid?source=gfs&field=msl&lead=000')).then(response=>{
  assert.equal(response.status,403);
  console.log('PASS reference validation, common levels, T bias/RMSE, vector RMSE, public grid denial');
});
