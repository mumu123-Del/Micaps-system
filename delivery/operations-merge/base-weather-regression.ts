import assert from 'node:assert/strict';
import { WORKSTATION_FIELDS } from '../../src/lib/workstationFields';
import { LAYER_CATALOG, createDefaultLayerState, mergeLayerState } from '../../src/lib/layers';
import { satelliteTile } from '../../src/lib/weatherTiles';
import { getWorkstationField } from '../../src/lib/workstationFieldServer';
import { sampleScalar, createEmptyGrid } from '../../src/modules/operations/interactive/components/windy/windyData';

async function regression() {
assert.equal(WORKSTATION_FIELDS.length,74);
assert.equal(LAYER_CATALOG.filter(item=>item.id.startsWith('weather-')).length,74);
const state=createDefaultLayerState();state['weather-clouds']={visible:true,opacity:0.37};
assert.deepEqual(mergeLayerState(state)['weather-clouds'],state['weather-clouds']);
assert.match(satelliteTile('sat_cloud_top','2026-12-20')!.url,/Cloud_Top_Temp/);
const grid=createEmptyGrid({south:10,north:15,west:110,east:115},'best_match');grid.nSteps=1;
grid.scalars.temp=new Float32Array(36).fill(12);grid.scalars.temp[7]=NaN;
assert.ok(Number.isNaN(sampleScalar(grid,'temp',10.5,110.5,0)),'missing interpolation corner must not be renormalized');
assert.ok(Number.isNaN(sampleScalar(grid,'temp',11,111,0,'500hPa')),'missing altitude must not use surface');
let calls=0;
const originalFetch=globalThis.fetch;
globalThis.fetch=async input=>{
 calls++;const url=new URL(String(input));const lat=url.searchParams.get('latitude')!.split(',');
 return Response.json(lat.map(()=>({hourly:{time:['2026-12-20T07:00','2026-12-20T08:00'],temperature_2m:[12,14]}})));
};
try {
 const options=['temp','OBS','surface',40,110,'0.10'] as const;
 const [a,b]=await Promise.all([getWorkstationField(...options),getWorkstationField(...options)]);
 assert.equal(calls,1,'identical inflight requests should share one fetch');assert.equal(a,b);
 assert.equal(a.lats.length,21);assert.equal(a.values[0].length,441);assert.ok(a.values[0].every(value=>value===12));
 await assert.rejects(()=>getWorkstationField('cloud_top','OBS','surface',40,110,'1.0'),/暂无可信/);
}finally{globalThis.fetch=originalFetch;}
console.log('PASS 74-layer catalog, state persistence, no source/altitude substitution, strict interpolation, request deduplication');
}
void regression().catch(error=>{console.error(error);process.exitCode=1;});
