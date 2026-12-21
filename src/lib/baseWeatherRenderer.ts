import type { FieldSnapshot } from './workstationFields';
import { WORKSTATION_FIELDS, fieldRange } from './workstationFields';
import { longitudeNear } from './monitoringRegion';
import type { RadarGrid } from './nexradGrid';
import type { CloudBaseSnapshot } from './metarCloudBase';

export function drawBaseWeather(ctx:CanvasRenderingContext2D, project:(lat:number,lon:number)=>{x:number;y:number}, centerLon:number, snapshot:FieldSnapshot|null|undefined, index:number, radar:RadarGrid|null|undefined, airports:CloudBaseSnapshot|null|undefined, opacity=0.6, reviewRange?:{min:number;max:number}) {
  const drawGrid=(lats:number[],lons:number[],values:(number|null)[],color:(v:number)=>string)=>{
    const dy=lats.length>1?Math.abs(lats[1]-lats[0])/2:0.1,dx=lons.length>1?Math.abs(lons[1]-lons[0])/2:0.1;
    let i=0;ctx.save();for(const lat of lats)for(const lon of lons){const v=values[i++];if(v==null||!Number.isFinite(v))continue;const near=longitudeNear(lon,centerLon);const a=project(lat+dy,near-dx),b=project(lat-dy,near+dx);ctx.fillStyle=color(v);ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);}ctx.restore();
  };
  if(snapshot&&index>=0&&snapshot.values[index]){
    const definition=WORKSTATION_FIELDS.find(f=>f.id===snapshot.field);if(definition){const {min,max}=reviewRange??fieldRange(snapshot.field);drawGrid(snapshot.lats,snapshot.lons,snapshot.values[index],v=>{const ratio=Math.max(0,Math.min(1,(v-min)/(max-min)));const stops=definition.stops;const c=stops[Math.min(stops.length-1,Math.round(ratio*(stops.length-1)))][1];return `rgba(${c[0]},${c[1]},${c[2]},${opacity})`;});}
  }
  if(radar)drawGrid(radar.lats,radar.lons,radar.values,v=>radar.product==='N0G'?(Math.abs(v)<0.5?'rgba(226,232,240,0.5)':v<0?'rgba(34,197,94,0.7)':'rgba(244,63,94,0.7)'):v>=50?'rgba(225,29,72,0.75)':v>=35?'rgba(245,158,11,0.7)':v>=20?'rgba(132,204,22,0.7)':'rgba(56,189,248,0.55)');
  if(airports){ctx.save();for(const station of airports.reports){const p=project(station.lat,longitudeNear(station.lon,centerLon));const base=Math.min(...station.layers.map(l=>l.baseFtAgl));ctx.fillStyle=base<1000?'#f87171':base<3000?'#fbbf24':'#60a5fa';ctx.beginPath();ctx.arc(p.x,p.y,4,0,2*Math.PI);ctx.fill();}ctx.restore();}
}
