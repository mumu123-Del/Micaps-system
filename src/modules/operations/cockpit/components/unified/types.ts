export interface SharedLocation {
  lat: number;
  lon: number;
  label: string;
}

export interface GlobalPulseStats {
  eqCount: number;
  peakMag: number;
  peakPlace: string;
  tsunamiFlags: number;
  eonetCount: number;
  liveCyclones: number;
  kp: number | null;
  noaaG: string;
}

export const QUICK_CITIES: SharedLocation[] = [
  { label: 'Beijing, China', lat: 39.9042, lon: 116.4074 },
  { label: 'Shanghai, China', lat: 31.2304, lon: 121.4737 },
  { label: 'Tokyo, Japan', lat: 35.6762, lon: 139.6503 },
  { label: 'Oklahoma City, USA', lat: 35.4676, lon: -97.5164 },
  { label: 'Prague, Czechia', lat: 50.0755, lon: 14.4378 },
  { label: 'Valencia, Spain', lat: 39.4699, lon: -0.3763 },
  { label: 'Paris, France', lat: 48.8566, lon: 2.3522 },
  { label: 'London, UK', lat: 51.5074, lon: -0.1278 },
  { label: 'Buenos Aires, Argentina', lat: -34.6037, lon: -58.3816 },
  { label: 'Sydney, Australia', lat: -33.8688, lon: 151.2093 },
];
