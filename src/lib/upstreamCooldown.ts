/** Shared per-process Open-Meteo cooldown across profiles and workstation grids. */
let until=0;
export function upstreamAvailable(){
  if(Date.now()<until)throw Error(`Open-Meteo 请求限额/繁忙，暂停请求至 ${new Date(until).toISOString()}；缺测不补值。`);
}
export function upstreamLimited(response:Response,text:string){
  if(response.status!==429)return;
  const retry=response.headers.get('retry-after');
  let wait=retry?Number(retry)*1000:NaN;
  if(!Number.isFinite(wait)&&retry)wait=Date.parse(retry)-Date.now();
  if(!Number.isFinite(wait)||wait<=0)wait=/daily|day|tomorrow/i.test(text)?3600000:60000;
  until=Math.max(until,Date.now()+Math.min(wait,86400000));
}
