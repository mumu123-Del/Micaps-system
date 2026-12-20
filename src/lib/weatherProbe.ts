import { longitudeNear } from './monitoringRegion';
import type { FieldSnapshot } from './workstationFields';
import type { CloudBaseSnapshot } from './metarCloudBase';
import type { RadarGrid } from './nexradGrid';
function pointIndex(lats:number[],lons:number[],lat:number,lon:number){
 const x=longitudeNear(lon,(lons[0]+lons.at(-1)!)/2),dy=lats.length>1?Math.abs(lats[1]-lats[0])/2:0,dx=lons.length>1?Math.abs(lons[1]-lons[0])/2:0;
 if(lat<lats[0]-dy||lat>lats.at(-1)!+dy||x<lons[0]-dx||x>lons.at(-1)!+dx)return -1;
 const nearest=(axis:number[],v:number)=>axis.reduce((best,item,i)=>Math.abs(item-v)<Math.abs(axis[best]-v)?i:best,0);
 return nearest(lats,lat)*lons.length+nearest(lons,x);
}
export function fieldProbe(snapshot:FieldSnapshot,index:number,lat:number,lon:number){
 const point=pointIndex(snapshot.lats,snapshot.lons,lat,lon),value=point>=0&&index>=0?snapshot.values[index]?.[point]:null;
 return `${value==null?'缺测':`${value} ${snapshot.unit}`} · ${snapshot.source} · 有效 ${snapshot.times[index]??'缺测'} UTC · 抓取 ${snapshot.fetchedAt}`;
}
export function radarProbe(grid:RadarGrid,lat:number,lon:number){
 const point=pointIndex(grid.lats,grid.lons,lat,lon),value=point>=0?grid.values[point]:null;
 return `${grid.site} ${value==null?'缺测/站外':`${value} ${grid.product==='N0G'?'m/s':'dBZ'}`} · 扫描 ${grid.scanTime} · 产品 ${grid.productTime} · 抓取 ${grid.fetchedAt}`;
}
export function airportProbe(data:CloudBaseSnapshot,lat:number,lon:number){
 const station=data.reports.find(report=>Math.hypot(report.lat-lat,longitudeNear(report.lon,lon)-lon)<0.15);
 return station?`${station.station} · ${station.layers.map(layer=>`${layer.cover} ${layer.baseFtAgl}ft / ${Math.round(layer.baseFtAgl*0.3048)}m AGL`).join('; ')} · 观测 ${station.observedAt} · 抓取 ${data.fetchedAt}`:null;
}
