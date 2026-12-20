'use client';
import { useMemo } from 'react';
import { useLiveResource } from '@/lib/liveRefresh';
import { cloudAxes, type CloudField, type CloudGrid } from '@/lib/cloudGrid';
import type { CloudBaseSnapshot } from '@/lib/metarCloudBase';
import type { RadarGrid } from '@/lib/nexradGrid';
import type { NwpModel, PressureLevel } from '@/lib/types';
import type { BaseWeatherOptions, FieldSnapshot } from '@/lib/workstationFields';

export function useBaseWeather(options: BaseWeatherOptions, center: {lat:number;lon:number}, model:NwpModel, level:PressureLevel, validTime:string|null, live:boolean) {
  const axes=cloudAxes(center.lat,center.lon,options.step);
  const cloudKey:Partial<Record<BaseWeatherOptions['field'],CloudField>>={clouds:'cloud_cover',low_clouds:'cloud_cover_low',mid_clouds:'cloud_cover_mid',high_clouds:'cloud_cover_high',radar_sat:'cloud_cover'};
  const field=cloudKey[options.field];
  const common=`model=${model}&lat=${axes.centerLat}&lon=${axes.centerLon}&step=${options.step}`;
  const cloud=useLiveResource<CloudGrid>(live&&field?`/api/live/cloud?${common}`:null,300000);
  const airport=useLiveResource<CloudBaseSnapshot>(live&&options.field==='cloud_base'?'/api/live/cloud-base':null,300000);
  const numeric=useLiveResource<RadarGrid>(live&&['reflectivity','velocity'].includes(options.radar)?`/api/live/nexrad?site=${options.site}&product=${options.radar==='velocity'?'N0G':'N0B'}&step=${options.step}`:null,300000);
  const tileFields=['radar','satellite','sat_night','sat_vis','sat_cloud_top'];
  const general=useLiveResource<FieldSnapshot>(live&&!field&&options.field!=='none'&&options.field!=='cloud_base'&&!tileFields.includes(options.field)?`/api/live/field?field=${options.field}&level=${level}&${common}`:null,300000);
  const timeIndex=(times:string[])=>validTime?times.findIndex(t=>Date.parse(t.endsWith('Z')?t:t+'Z')===Date.parse(validTime.endsWith('Z')?validTime:validTime+'Z')):-1;
  const cloudIndex=timeIndex(cloud.data?.times??[]),generalIndex=timeIndex(general.data?.times??[]);
  const raster=useMemo(()=>field&&cloud.data?{field:options.field,unit:'%',source:cloud.data.model,method:cloud.data.method,fetchedAt:cloud.data.fetchedAt,stale:cloud.data.stale,lats:cloud.data.lats,lons:cloud.data.lons,times:cloud.data.times,values:cloud.data.fields[field]} as FieldSnapshot:general.data,[field,cloud.data,options.field,general.data]);
  const index=field?cloudIndex:generalIndex;
  const errors=[cloud.error,airport.error,numeric.error,general.error].filter(Boolean);
  if(raster&&index<0)errors.push('所选有效时次缺测；不显示其他时次代替。');
  if(raster?.stale||numeric.data?.stale||airport.data?.stale)errors.push('保留陈旧快照，请核对资料时间。');
  const error=errors.join('；'),loading=cloud.loading||airport.loading||numeric.loading||general.loading;
  return useMemo(()=>({raster,index,airport:airport.data,numeric:numeric.data,loading,error}),[raster,index,airport.data,numeric.data,loading,error]);
}
