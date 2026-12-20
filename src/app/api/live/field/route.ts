import { getWorkstationField } from '@/lib/workstationFieldServer';
import { WORKSTATION_FIELDS, type WorkstationField } from '@/lib/workstationFields';
import { CLOUD_STEPS, type CloudStep } from '@/lib/cloudGrid';
import { PRESSURE_IDS } from '@/lib/pressureLevels';
import type { NwpModel, PressureLevel } from '@/lib/types';
const requests = new Map<string,{start:number;count:number}>();

export async function GET(request: Request) {
  if(process.env.MICAPS_WEB_PUBLIC==='1') return Response.json({error:'公网基础数值要素尚未纳入气象出口许可；仅本机可用。'},{status:403});
  const client=new URL(request.url).hostname;const now=Date.now();const previous=requests.get(client);
  if(previous&&now-previous.start<60000){if(++previous.count>90)return Response.json({error:'请求频率过高，请稍后重试。'},{status:429});}else requests.set(client,{start:now,count:1});
  if(requests.size>32)requests.delete(requests.keys().next().value!);
  const q=new URL(request.url).searchParams;const field=q.get('field'),model=q.get('model')||'OBS',level=q.get('level')||'surface',step=q.get('step')||'0.25';
  const lat=Number(q.get('lat')),lon=Number(q.get('lon'));const headers={'Cache-Control':'no-store'};
  if(!WORKSTATION_FIELDS.some(f=>f.id===field)||!['OBS','ECMWF','GRAPES'].includes(model)||!(level==='surface'||PRESSURE_IDS.includes(level as never))||!CLOUD_STEPS.includes(step as CloudStep)||!q.has('lat')||!q.has('lon')||!Number.isFinite(lat)||Math.abs(lat)>85||!Number.isFinite(lon)||Math.abs(lon)>180) return Response.json({error:'无效要素、层次或网格参数。'},{status:400,headers});
  try{return Response.json(await getWorkstationField(field as WorkstationField,model as NwpModel,level as PressureLevel,lat,lon,step as CloudStep),{headers});}
  catch(error){return Response.json({error:error instanceof Error?error.message:'资料暂不可用'},{status:502,headers});}
}
