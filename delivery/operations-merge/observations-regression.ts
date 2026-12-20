import assert from 'node:assert/strict';
import {parseIgra} from '../../src/modules/profile/observations';
function fixed(parts:[number,string][],length:number){const chars=Array(length).fill(' ');for(const [offset,text] of parts)for(let i=0;i<text.length;i++)chars[offset+i]=text[i];return chars.join('')}
const header=fixed([[0,'#CHM00058457'],[13,'2026'],[18,'12'],[21,'18'],[24,'00'],[32,'   2'],[55,' 302333'],[63,' 1201667']],72);
const row=(p:string,h:string,t:string,dp:string)=>fixed([[0,'10'],[9,p],[16,h],[22,t],[34,dp],[40,'   90'],[46,'   50']],52);
const text=header+'\n'+row('100000','  100','  100','   20')+'\n'+row(' 85000',' 1500','   20','   10');
const profile=parseIgra(text,'CHM00058457')[0];
assert.equal(profile.time,'2026-12-18T00:00:00.000Z');
assert.equal(profile.lat,30.2333);assert.equal(profile.lon,120.1667);
assert.deepEqual(profile.levels.map(l=>[l.pressure,l.temp,l.dewpoint,l.windSpeed]),[[1000,10,8,5],[850,2,1,5]]);
assert.throws(()=>parseIgra(text,'CHM00057494'));
assert.throws(()=>parseIgra(header+'\n','CHM00058457'));
assert.equal(parseIgra(text.replace('100000',' -9999'),'CHM00058457')[0].levels.length,1);
console.log('PASS IGRA fixed columns, station identity, time, units, missing values and truncated records');
