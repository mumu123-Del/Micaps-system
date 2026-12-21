import {upstreamAvailable,upstreamLimited} from './upstreamCooldown';
import { cloudAxes, type CloudStep } from './cloudGrid';
import { FIELD_SOURCES, type FieldSnapshot, type WorkstationField } from './workstationFields';
let activeJobs=0;
async function boundedJson(response:Response) {
  if (!response.body || Number(response.headers.get('content-length'))>2_000_000) throw new Error('上游响应超过大小限制');
  const reader=response.body.getReader();const chunks:Uint8Array[]=[];let size=0;
  try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>2_000_000)throw new Error('上游响应超过大小限制');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
import type { NwpModel, PressureLevel } from './types';

type Point = { hourly?: { time?: string[]; [key: string]: unknown } };
import { withTwoTierCache } from './liveWeatherServer';
const modelIds = {OBS:'gfs_global',ECMWF:'ecmwf_ifs025',GRAPES:'cma_grapes_global'} as const;

type Batch = {variables:Set<string>; result:Promise<Point[]>};
const batches=new Map<string,Batch>();
function combined(key:string,variable:string,load:(vars:string)=>Promise<Point[]>){
  const prev=batches.get(key);
  if(prev){prev.variables.add(variable);return prev.result;}
  const variables=new Set([variable]);
  const result=new Promise<void>(resolve=>setTimeout(resolve,60)).then(async()=>{
    batches.delete(key);
    if(activeJobs>=2)throw Error('基础资料服务忙，请稍后重试');
    activeJobs++;
    try {
      const vars=[...variables].sort();
      const first=await load(vars.slice(0,8).join(','));
      for(let i=8;i<vars.length;i+=8){
        const extra=await load(vars.slice(i,i+8).join(','));
        first.forEach((p,j)=>{
          if(JSON.stringify(p.hourly?.time)!==JSON.stringify(extra[j]?.hourly?.time))throw Error('合并资料时次不一致');
          p.hourly={...p.hourly,...extra[j].hourly};
        });
      }
      return first;
    }finally{activeJobs--;}
  });
  batches.set(key,{variables,result});
  return result;
}

export async function getWorkstationField(field: WorkstationField, model: NwpModel, level: PressureLevel, lat: number, lon: number, step: CloudStep): Promise<FieldSnapshot> {
  const spec = FIELD_SOURCES[field];
  if (!spec) throw new Error('该图层暂无可信数值资料，不用其他要素或模拟值替代。');
  let variable = spec.variable;
  if (level !== 'surface' && ['wind','temp','humidity'].includes(field)) variable = `${field === 'wind' ? 'wind_speed' : field === 'temp' ? 'temperature' : 'relative_humidity'}_${level}hPa`;
  const output = cloudAxes(lat,lon,step);
  const input = step === '0.10' ? cloudAxes(lat,lon,'0.25') : output;
  const key = [field,model,level,output.centerLat,output.centerLon,step].join(':');
  const source = spec.api ?? modelIds[model];
  return withTwoTierCache<FieldSnapshot & {cached:boolean}>(`live:field:v1:${key}`,source,600000,false,async (fetchedAt) => {
    const batchKey=[source,model,level,output.centerLat,output.centerLon,step].join(':');
    const points=await combined(batchKey,variable,async variables=>{
      const host = spec.api === 'marine' ? 'https://marine-api.open-meteo.com/v1/marine' : spec.api === 'aq' ? 'https://air-quality-api.open-meteo.com/v1/air-quality' : 'https://api.open-meteo.com/v1/forecast';
      const coords = input.lats.flatMap(a=>input.lons.map(b=>[a,((b+180)%360+360)%360-180]));
      const points: Point[] = [];
      for (let i=0;i<coords.length;i+=81) {
        const chunk=coords.slice(i,i+81);
        const url = new URL(host);
        url.search = new URLSearchParams({latitude:chunk.map(c=>c[0]).join(','),longitude:chunk.map(c=>c[1]).join(','),hourly:variables,forecast_days:'2',timezone:'GMT',...(spec.api ? {} : {models:modelIds[model],wind_speed_unit:'ms',cell_selection:'nearest'})}).toString();
        upstreamAvailable();
        const res=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
        if(!res.ok){const text=await res.text();upstreamLimited(res,text);throw Error('上游不支持该要素或资料暂不可用。');}
        const body:Point|Point[]=await boundedJson(res);const data=Array.isArray(body)?body:[body];
        if(data.length!==chunk.length)throw new Error('网格资料点数不匹配。');points.push(...data);
      }
      return points;
    });
      const times=points[0]?.hourly?.time??[];if(!times.length)throw new Error('没有有效资料时次。');
      const values=times.map(time=>points.map(p=>{
        const index=p.hourly?.time?.indexOf(time)??-1;const row=p.hourly?.[variable];const value=index>=0&&Array.isArray(row)?row[index]:null;
        return typeof value==='number'&&Number.isFinite(value)?spec.api==='marine'&&field==='currents'?value/3.6:value:null;
      }));
      if(step==='0.10') for(let t=0;t<values.length;t++) {
        const row=values[t];values[t]=output.lats.flatMap(a=>output.lons.map(b=>{
          const y=(a-input.lats[0])*4,x=(b-input.lons[0])*4,r=Math.min(input.lats.length-2,Math.floor(y)),c=Math.min(input.lons.length-2,Math.floor(x));
          let result=0;for(const [iy,ix,w] of [[r,c,(1-y+r)*(1-x+c)],[r+1,c,(y-r)*(1-x+c)],[r,c+1,(1-y+r)*(x-c)],[r+1,c+1,(y-r)*(x-c)]]) {
            if(w<1e-8)continue;const v=row[iy*input.lons.length+ix];if(v==null)return null;result+=v*w;
          }return Math.round(result*100)/100;
        }));
      }
      if(!values.some(r=>r.some(v=>v!==null)))throw new Error('该模式、层次或区域无有效资料；不以别层替代。');
      return {field,unit:spec.unit,source,method:step==='0.10'?'bilinear':'nearest',fetchedAt,cached:false,lats:output.lats,lons:output.lons,times,values};
  });
}
