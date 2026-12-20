import type { BaseWeatherOptions, WorkstationField } from './workstationFields';
const PRODUCTS: Partial<Record<WorkstationField,{product:string;format:string;nativeZoom:number}>> = {
 satellite:{product:'VIIRS_NOAA20_Brightness_Temp_BandI5_Day',format:'png',nativeZoom:9},
 sat_night:{product:'VIIRS_NOAA20_Brightness_Temp_BandI5_Night',format:'png',nativeZoom:9},
 sat_vis:{product:'VIIRS_NOAA20_CorrectedReflectance_TrueColor',format:'jpg',nativeZoom:9},
 sat_cloud_top:{product:'MODIS_Aqua_Cloud_Top_Temp_Day',format:'png',nativeZoom:6},
};
export function satelliteTile(field:WorkstationField,date:string){
 const spec=PRODUCTS[field];if(!spec)return null;
 return {...spec,url:`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${spec.product}/default/${date}/GoogleMapsCompatible_Level${spec.nativeZoom}/{z}/{y}/{x}.${spec.format}`};
}
export function radarEnabled(options:BaseWeatherOptions|undefined,active:WorkstationField[]){return options?.radar==='rainviewer'||active.some(field=>field==='radar'||field==='radar_sat');}
