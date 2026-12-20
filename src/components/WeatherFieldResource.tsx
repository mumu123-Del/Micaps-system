'use client';
import { useEffect, useMemo } from 'react';
import { useBaseWeather } from './useBaseWeather';
import type { BaseWeatherOptions, WorkstationField } from '@/lib/workstationFields';
import type { NwpModel, PressureLevel } from '@/lib/types';
export type WeatherLayerData = ReturnType<typeof useBaseWeather>;

// Each active layer owns its resource and exact valid-time selection. Layers never replace manual edits.
export function WeatherFieldResource({field,options,center,model,level,validTime,live,onData}:{
 field:WorkstationField;options:BaseWeatherOptions;center:{lat:number;lon:number};model:NwpModel;level:PressureLevel;validTime:string|null;live:boolean;
 onData:(field:WorkstationField,data:WeatherLayerData|null)=>void;
}) {
 const config=useMemo(()=>({...options,field,radar:'off' as const}),[field,options]);
 const data=useBaseWeather(config,center,model,level,validTime,live);
 useEffect(()=>{onData(field,data);},[field,onData,data]);
 useEffect(()=>()=>onData(field,null),[field,onData]);
 return null;
}
