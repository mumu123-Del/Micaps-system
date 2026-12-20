export type ModelId = 'CMA_GFS' | 'ECMWF' | 'GFS';

export type LeadTime = '06h' | '12h' | '24h' | '36h';

export interface SoundingLevel {
  pressure: number; // hPa (e.g. 1000 -> 100)
  height: number; // geopotential height (m)
  temp: number; // °C
  dewpoint: number; // °C
  windDir: number; // degrees (0-360, meteorological from-direction)
  windSpeed: number; // m/s
}

export interface SoundingProfile {
  id: 'OBS' | ModelId;
  name: string;
  shortName: string;
  color: string;
  levels: SoundingLevel[];
}

export interface ConvectiveIndices {
  cape: number; // J/kg (Surface-based or ML)
  cin: number; // J/kg (positive magnitude representing inhibition)
  lclPressure: number; // hPa
  lclHeight: number; // m AGL
  lfcPressure: number | null; // hPa
  elPressure: number | null; // hPa
  kIndex: number; // °C
  siIndex: number; // Showalter Index (°C)
  liIndex: number; // Lifted Index (°C)
  pwat: number; // Precipitable water (mm)
  shear01: number; // 0-1 km bulk shear (m/s)
  shear03: number; // 0-3 km bulk shear (m/s)
  shear06: number; // 0-6 km bulk shear (m/s)
  srh01: number; // 0-1 km storm-relative helicity (m²/s²)
  srh03: number; // 0-3 km storm-relative helicity (m²/s²)
  parcelCurve: { pressure: number; temp: number }[];
}

export interface LayerComparisonRow {
  pressure: number;
  obsHeight: number;
  obsTemp: number;
  obsTd: number;
  obsRh: number;
  obsWindDir: number;
  obsWindSpeed: number;
  modTemp: number;
  modTd: number;
  modRh: number;
  modWindDir: number;
  modWindSpeed: number;
  deltaT: number;
  deltaTd: number;
  deltaQ: number; // g/kg
  deltaWindSpeed: number;
  vectorWindError: number; // m/s
}

export interface VerificationSummary {
  tempBias: number;
  tempRmse: number;
  tdBias: number;
  tdRmse: number;
  windSpeedBias: number;
  windVectorRmse: number;
  rhBias: number;
  maxTempErrorLayer: { pressure: number; value: number };
  maxTdErrorLayer: { pressure: number; value: number };
  maxWindErrorLayer: { pressure: number; value: number };
}

export interface StationCase {
  stationId: string;
  stationName: string;
  region: string;
  lat: number;
  lon: number;
  elevation: number; // m
  validTime: string; // e.g., "2025-07-18 08:00 BJT"
  utcTime: string;
  synopticRegime: string;
  summary: string;
  obs: SoundingLevel[];
  models: Record<ModelId, Record<LeadTime, SoundingLevel[]>>;
}
