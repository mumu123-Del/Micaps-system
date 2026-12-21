/** Shared per-process Open-Meteo cooldown across profiles and workstation grids. */
const cooldown = ((globalThis as typeof globalThis & { micapsOpenMeteo?: { until: number } }).micapsOpenMeteo ??= { until: 0 });
export function upstreamAvailable(){
  if(Date.now()<cooldown.until)throw Error(`Open-Meteo 限流（429），本机最早重试时间：${new Date(cooldown.until).toISOString()}；不保证届时恢复。`);
}
export function upstreamLimited(response:Response,text:string){
  if(response.status!==429)return;
  const retry=response.headers.get('retry-after');
  let wait=retry?Number(retry)*1000:NaN;
  if(!Number.isFinite(wait)&&retry)wait=Date.parse(retry)-Date.now();
  if(!Number.isFinite(wait)||wait<=0)wait=/daily|day|tomorrow/i.test(text)?3600000:60000;
  cooldown.until=Math.max(cooldown.until,Date.now()+Math.ceil(wait));
  upstreamAvailable();
}
