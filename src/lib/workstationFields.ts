import { WINDY_LAYERS, LAYER_GROUPS } from '@/modules/operations/interactive/components/windy/windyConfig';
import type { CloudStep } from './cloudGrid';

export { WINDY_LAYERS as WORKSTATION_FIELDS, LAYER_GROUPS as WORKSTATION_FIELD_GROUPS };
export type WorkstationField = (typeof WINDY_LAYERS)[number]['id'];
export type FieldSnapshot = {
  field: WorkstationField; unit: string; source: string; method: string; fetchedAt: string;
  stale?: boolean; lats: number[]; lons: number[]; times: string[]; values: (number | null)[][];
};
export type BaseWeatherOptions = {
  field: WorkstationField | 'none'; step: CloudStep;
  radar: 'off' | 'rainviewer' | 'reflectivity' | 'velocity'; site: 'TLX' | 'HGX' | 'OKX' | 'LOT' | 'ATX';
};

export const FIELD_SOURCES: Partial<Record<WorkstationField, { variable: string; unit: string; api?: 'marine' | 'aq' }>> = {
  wind:{variable:'wind_speed_10m',unit:'m/s'},gust:{variable:'wind_gusts_10m',unit:'m/s'},wind_100m:{variable:'wind_speed_100m',unit:'m/s'},jet_stream:{variable:'wind_speed_200hPa',unit:'m/s'},
  rain:{variable:'precipitation',unit:'mm/h'},showers:{variable:'showers',unit:'mm/h'},precip_prob:{variable:'precipitation_probability',unit:'%'},snow:{variable:'snowfall',unit:'cm/h'},snow_depth:{variable:'snow_depth',unit:'m'},
  temp:{variable:'temperature_2m',unit:'°C'},feels_like:{variable:'apparent_temperature',unit:'°C'},dewpoint:{variable:'dew_point_2m',unit:'°C'},wetbulb:{variable:'wet_bulb_temperature_2m',unit:'°C'},humidity:{variable:'relative_humidity_2m',unit:'%'},vpd:{variable:'vapour_pressure_deficit',unit:'kPa'},pressure:{variable:'pressure_msl',unit:'hPa'},surface_press:{variable:'surface_pressure',unit:'hPa'},freezing:{variable:'freezing_level_height',unit:'m'},
  clouds:{variable:'cloud_cover',unit:'%'},low_clouds:{variable:'cloud_cover_low',unit:'%'},mid_clouds:{variable:'cloud_cover_mid',unit:'%'},high_clouds:{variable:'cloud_cover_high',unit:'%'},visibility:{variable:'visibility',unit:'m'},cape:{variable:'cape',unit:'J/kg'},cin:{variable:'convective_inhibition',unit:'J/kg'},lifted_index:{variable:'lifted_index',unit:'K'},thermals:{variable:'boundary_layer_height',unit:'m'},shortwave:{variable:'shortwave_radiation',unit:'W/m²'},uv:{variable:'uv_index',unit:'index'},
  waves:{variable:'wave_height',unit:'m',api:'marine'},swell1:{variable:'swell_wave_height',unit:'m',api:'marine'},swell2:{variable:'secondary_swell_wave_height',unit:'m',api:'marine'},wind_waves:{variable:'wind_wave_height',unit:'m',api:'marine'},wave_period:{variable:'wave_period',unit:'s',api:'marine'},sst:{variable:'sea_surface_temperature',unit:'°C',api:'marine'},currents:{variable:'ocean_current_velocity',unit:'m/s',api:'marine'},sea_level:{variable:'sea_level_height_msl',unit:'m',api:'marine'},
  aqi:{variable:'us_aqi',unit:'US AQI',api:'aq'},pm25:{variable:'pm2_5',unit:'µg/m³',api:'aq'},pm10:{variable:'pm10',unit:'µg/m³',api:'aq'},no2:{variable:'nitrogen_dioxide',unit:'µg/m³',api:'aq'},so2:{variable:'sulphur_dioxide',unit:'µg/m³',api:'aq'},ozone:{variable:'ozone',unit:'µg/m³',api:'aq'},co:{variable:'carbon_monoxide',unit:'µg/m³',api:'aq'},dust:{variable:'dust',unit:'µg/m³',api:'aq'},aod:{variable:'aerosol_optical_depth',unit:'1',api:'aq'},pollen:{variable:'grass_pollen',unit:'grains/m³',api:'aq'},
  soil_moisture:{variable:'soil_moisture_0_to_1cm',unit:'m³/m³'},soil_moisture_deep:{variable:'soil_moisture_27_to_81cm',unit:'m³/m³'},soil_temp:{variable:'soil_temperature_0cm',unit:'°C'},et0:{variable:'et0_fao_evapotranspiration',unit:'mm/h'},
};

export function sourceStatus(field: WorkstationField) {
  if(['radar','radar_sat','satellite','sat_night','sat_vis','sat_cloud_top'].includes(field))return '观测瓦片';
  if(field==='cloud_base')return '机场观测点';
  return FIELD_SOURCES[field]?'模式/网格源':'尚未接源';
}

export function fieldRange(field: WorkstationField) {
  const definition = WINDY_LAYERS.find(d=>d.id===field)!;
  // The inherited display uses km/h for wind; the workstation requests m/s.
  return FIELD_SOURCES[field]?.unit === 'm/s' && ['wind','gust','wind_100m','jet_stream','currents'].includes(field) ? { min: definition.min/3.6, max: definition.max/3.6 } : { min: definition.min, max: definition.max };
}
