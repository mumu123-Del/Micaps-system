import {pool} from '@/db';
import {notFound} from 'next/navigation';
import type {FieldSnapshot,WorkstationField} from '@/lib/workstationFields';
import type {CloudGrid} from '@/lib/cloudGrid';
import type {LiveGridPayload} from '@/lib/types';
import Review from './Review';

export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{page?:string}>}){
  if(process.env.MICAPS_WEB_PUBLIC==='1'||process.env.MICAPS_WEB_MODE==='1')notFound();
  const n=Number((await searchParams).page??1);
  if(!Number.isSafeInteger(n)||n<1||n>100000)notFound();
  const {rows}=await pool.query(`select cache_key,payload from weather_cache where cache_key in ('live:cloud:v3:OBS:34:112:0.25','live:grid:v2:OBS:surface') or cache_key like 'review:oisst:v1:%' or cache_key like 'review:power:v1:%' or cache_key like 'review:gfs:v1:%' or cache_key like 'live:field:v1:%' order by fetched_at desc,cache_key limit 49 offset $1`,[(n-1)*48]);
  const data:FieldSnapshot[]=[];
  for(const {cache_key:key,payload:p} of rows.slice(0,48)){
    if(key.startsWith('live:cloud:')){
      const c=p as CloudGrid;
      for(const [field,values] of Object.entries({clouds:c.fields.cloud_cover,high_clouds:c.fields.cloud_cover_high,mid_clouds:c.fields.cloud_cover_mid,low_clouds:c.fields.cloud_cover_low})){
        data.push({field:field as WorkstationField,source:c.model,unit:'%',fetchedAt:c.fetchedAt,lats:c.lats,lons:c.lons,method:c.method,times:c.times,values});
      }
    }else if(key.startsWith('live:grid:')){
      const g=p as LiveGridPayload;
      for(const field of ['wind','gust'] as const){
        const values=field==='wind'?g.wind10mRaw:g.gust10mRaw;
        if(values)data.push({field,values,lats:g.lats,lons:g.lons,times:g.times,source:g.upstreamModel+' 10 m',unit:'m/s',method:'nearest',fetchedAt:g.fetchedAt});
      }
    }else if(key.startsWith('live:field:')){
      data.push({...p,source:`${p.source} · 请求层 ${key.split(':')[5]}`});
    }else data.push(p);
  }
  return <Review key={n} page={n} more={rows.length>48} data={data.filter(d=>d.values.some(r=>r.some(Number.isFinite)))} />;
}
