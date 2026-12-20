export type WindyLayerId =
  | 'wind'
  | 'gust'
  | 'rain'
  | 'radar'
  | 'satellite'
  | 'temp'
  | 'humidity'
  | 'dewpoint'
  | 'clouds'
  | 'pressure'
  | 'cape'
  | 'waves'
  | 'aqi'
  | 'snow'
  | 'freezing'
  | 'visibility'
  | 'sst';

export type WindyAltitudeId =
  | 'surface'
  | '100m'
  | '925hPa'
  | '850hPa'
  | '700hPa'
  | '500hPa'
  | '300hPa'
  | '200hPa';

export type WindyModelId =
  | 'best_match'
  | 'ecmwf_ifs025'
  | 'gfs_seamless'
  | 'icon_seamless'
  | 'jma_seamless'
  | 'gem_seamless';

export type WindUnit = 'kt' | 'ms' | 'kmh' | 'mph';
export type TempUnit = 'C' | 'F';
export type PressUnit = 'hPa' | 'inHg';
export type RainUnit = 'mm' | 'in';

export interface WindyUnits {
  wind: WindUnit;
  temp: TempUnit;
  pressure: PressUnit;
  rain: RainUnit;
}

export interface WindyLayerDef {
  id: WindyLayerId;
  label: string;
  labelCn: string;
  icon: string;
  min: number;
  max: number;
  stops: Array<[number, [number, number, number, number]]>; // [value, [r,g,b,a]]
  supportsAltitude?: boolean;
  particles?: 'wind' | 'wave' | false;
  tileLayer?: 'radar' | 'satellite';
}

export const WINDY_ALTITUDES: Array<{ id: WindyAltitudeId; label: string; heightLabel: string; hPa: number | null }> = [
  { id: '200hPa', label: '200hPa', heightLabel: '12 km Jet', hPa: 200 },
  { id: '300hPa', label: '300hPa', heightLabel: '9 km', hPa: 300 },
  { id: '500hPa', label: '500hPa', heightLabel: '5.5 km', hPa: 500 },
  { id: '700hPa', label: '700hPa', heightLabel: '3 km', hPa: 700 },
  { id: '850hPa', label: '850hPa', heightLabel: '1.5 km', hPa: 850 },
  { id: '925hPa', label: '925hPa', heightLabel: '750 m', hPa: 925 },
  { id: '100m', label: '100m', heightLabel: '100 m', hPa: null },
  { id: 'surface', label: 'SFC', heightLabel: '10 m', hPa: null },
];

export const WINDY_MODELS: Array<{ id: WindyModelId; label: string; desc: string; color: string }> = [
  { id: 'best_match', label: 'AUTO', desc: 'Best Match Blend', color: '#ff9800' },
  { id: 'ecmwf_ifs025', label: 'ECMWF', desc: 'IFS 0.25° (Global)', color: '#4fc3f7' },
  { id: 'gfs_seamless', label: 'GFS', desc: 'NOAA GFS 22km', color: '#81c784' },
  { id: 'icon_seamless', label: 'ICON', desc: 'DWD ICON Seamless', color: '#ffb74d' },
  { id: 'jma_seamless', label: 'JMA', desc: 'JMA GSM/MSM', color: '#f06292' },
  { id: 'gem_seamless', label: 'GEM', desc: 'CMC GEM Canada', color: '#ba68c8' },
];

// Canonical Windy-inspired RGBA color ramps (base units: km/h wind, °C temp, mm/3h rain, hPa press, J/kg cape, m wave, µg/m³ pm2.5)
export const WINDY_LAYERS: WindyLayerDef[] = [
  {
    id: 'wind',
    label: 'Wind',
    labelCn: '风速',
    icon: '💨',
    min: 0,
    max: 140,
    supportsAltitude: true,
    particles: 'wind',
    stops: [
      [0, [98, 113, 183, 140]],
      [12, [57, 97, 159, 175]],
      [25, [74, 148, 169, 190]],
      [40, [77, 141, 123, 200]],
      [55, [119, 172, 65, 210]],
      [72, [214, 182, 34, 215]],
      [90, [224, 96, 26, 225]],
      [115, [186, 33, 62, 232]],
      [140, [145, 42, 168, 240]],
    ],
  },
  {
    id: 'gust',
    label: 'Wind Gusts',
    labelCn: '阵风',
    icon: '🌬️',
    min: 0,
    max: 160,
    particles: 'wind',
    stops: [
      [0, [70, 90, 140, 130]],
      [20, [50, 135, 160, 175]],
      [40, [75, 165, 95, 195]],
      [65, [225, 190, 35, 210]],
      [90, [235, 95, 30, 225]],
      [120, [195, 25, 70, 235]],
      [160, [160, 35, 185, 245]],
    ],
  },
  {
    id: 'rain',
    label: 'Rain & Thunder',
    labelCn: '降水雷暴',
    icon: '🌧️',
    min: 0,
    max: 25,
    particles: 'wind',
    stops: [
      [0, [0, 0, 0, 0]],
      [0.2, [58, 132, 178, 120]],
      [1.0, [48, 168, 214, 170]],
      [3.0, [76, 195, 88, 200]],
      [7.0, [242, 210, 42, 215]],
      [14.0, [235, 102, 32, 230]],
      [25.0, [206, 30, 108, 242]],
    ],
  },
  {
    id: 'radar',
    label: 'Weather Radar',
    labelCn: '实时雷达',
    icon: '📡',
    min: 0,
    max: 50,
    particles: false,
    tileLayer: 'radar',
    stops: [
      [0, [40, 120, 200, 180]],
      [10, [40, 200, 90, 200]],
      [25, [255, 215, 0, 220]],
      [40, [255, 75, 20, 235]],
      [50, [210, 20, 180, 245]],
    ],
  },
  {
    id: 'satellite',
    label: 'Satellite IR',
    labelCn: '红外卫星',
    icon: '🛰️',
    min: -80,
    max: 40,
    particles: false,
    tileLayer: 'satellite',
    stops: [
      [-80, [195, 45, 220, 220]],
      [-55, [250, 250, 255, 220]],
      [-30, [160, 175, 195, 190]],
      [0, [70, 95, 120, 160]],
      [40, [20, 32, 46, 140]],
    ],
  },
  {
    id: 'temp',
    label: 'Temperature',
    labelCn: '气温',
    icon: '🌡️',
    min: -35,
    max: 45,
    supportsAltitude: true,
    particles: 'wind',
    stops: [
      [-35, [130, 70, 190, 210]],
      [-20, [70, 90, 210, 205]],
      [-10, [40, 145, 220, 200]],
      [0, [50, 195, 195, 195]],
      [10, [95, 195, 85, 195]],
      [20, [225, 205, 55, 200]],
      [30, [235, 120, 35, 210]],
      [38, [205, 40, 45, 220]],
      [45, [120, 20, 40, 230]],
    ],
  },
  {
    id: 'humidity',
    label: 'Humidity',
    labelCn: '湿度',
    icon: '💧',
    min: 0,
    max: 100,
    supportsAltitude: true,
    particles: false,
    stops: [
      [0, [195, 108, 32, 200]],
      [25, [220, 178, 72, 190]],
      [50, [120, 190, 130, 185]],
      [75, [48, 165, 200, 195]],
      [100, [32, 78, 180, 215]],
    ],
  },
  {
    id: 'dewpoint',
    label: 'Dew Point',
    labelCn: '露点',
    icon: '💦',
    min: -20,
    max: 30,
    particles: false,
    stops: [
      [-20, [160, 110, 70, 190]],
      [0, [215, 200, 120, 185]],
      [10, [95, 195, 130, 190]],
      [18, [45, 175, 200, 200]],
      [24, [65, 95, 215, 215]],
      [30, [165, 45, 185, 225]],
    ],
  },
  {
    id: 'clouds',
    label: 'Clouds',
    labelCn: '云量',
    icon: '☁️',
    min: 0,
    max: 100,
    particles: false,
    stops: [
      [0, [0, 0, 0, 0]],
      [20, [160, 175, 195, 50]],
      [50, [205, 214, 226, 115]],
      [80, [232, 238, 245, 175]],
      [100, [252, 253, 255, 220]],
    ],
  },
  {
    id: 'pressure',
    label: 'Pressure',
    labelCn: '气压/等压线',
    icon: '🧭',
    min: 970,
    max: 1045,
    particles: 'wind',
    stops: [
      [970, [155, 45, 180, 210]],
      [990, [55, 85, 215, 195]],
      [1005, [45, 175, 195, 180]],
      [1015, [110, 190, 95, 165]],
      [1025, [225, 185, 45, 180]],
      [1035, [225, 95, 35, 195]],
      [1045, [175, 28, 52, 210]],
    ],
  },
  {
    id: 'cape',
    label: 'CAPE Index',
    labelCn: '对流能量',
    icon: '⚡',
    min: 0,
    max: 3500,
    particles: 'wind',
    stops: [
      [0, [0, 0, 0, 0]],
      [150, [62, 130, 185, 110]],
      [500, [62, 190, 130, 170]],
      [1200, [235, 210, 42, 200]],
      [2200, [235, 95, 32, 220]],
      [3500, [205, 22, 130, 235]],
    ],
  },
  {
    id: 'waves',
    label: 'Waves & Swell',
    labelCn: '海浪涌浪',
    icon: '🌊',
    min: 0,
    max: 9,
    particles: 'wave',
    stops: [
      [0, [32, 74, 135, 150]],
      [0.8, [34, 136, 178, 175]],
      [1.8, [42, 186, 165, 190]],
      [3.2, [198, 198, 42, 205]],
      [5.0, [232, 96, 36, 220]],
      [7.0, [198, 28, 92, 235]],
      [9.0, [152, 42, 202, 242]],
    ],
  },
  {
    id: 'aqi',
    label: 'Air Quality',
    labelCn: '空气质量',
    icon: '🌫️',
    min: 0,
    max: 150,
    particles: false,
    stops: [
      [0, [35, 190, 115, 150]],
      [15, [130, 205, 65, 170]],
      [35, [235, 195, 35, 195]],
      [60, [235, 108, 32, 210]],
      [100, [205, 35, 80, 225]],
      [150, [135, 25, 145, 240]],
    ],
  },
  {
    id: 'freezing',
    label: 'Freezing Level',
    labelCn: '零度层高度',
    icon: '🧊',
    min: 0,
    max: 6000,
    particles: false,
    stops: [
      [0, [40, 90, 160, 210]],
      [1000, [90, 160, 220, 200]],
      [2500, [180, 220, 255, 195]],
      [4000, [255, 190, 120, 190]],
      [6000, [230, 90, 70, 210]],
    ],
  },
  {
    id: 'visibility',
    label: 'Visibility',
    labelCn: '能见度',
    icon: '👁️',
    min: 0,
    max: 30,
    particles: false,
    stops: [
      [0, [200, 40, 90, 235]],
      [2, [235, 120, 60, 215]],
      [6, [240, 200, 70, 190]],
      [14, [120, 200, 120, 175]],
      [30, [80, 170, 230, 170]],
    ],
  },
  {
    id: 'sst',
    label: 'Sea Surface Temp',
    labelCn: '海表温度',
    icon: '🌊',
    min: -2,
    max: 32,
    particles: false,
    stops: [
      [-2, [120, 30, 160, 220]],
      [8, [40, 90, 200, 205]],
      [14, [60, 190, 190, 195]],
      [20, [235, 200, 60, 195]],
      [26, [230, 100, 45, 205]],
      [32, [190, 30, 60, 215]],
    ],
  },
  {
    id: 'snow',
    label: 'Snowfall',
    labelCn: '降雪',
    icon: '❄️',
    min: 0,
    max: 12,
    particles: false,
    stops: [
      [0, [0, 0, 0, 0]],
      [0.2, [145, 195, 245, 130]],
      [1.5, [95, 155, 235, 185]],
      [4.0, [120, 95, 225, 210]],
      [8.0, [205, 75, 210, 225]],
      [12.0, [248, 210, 255, 240]],
    ],
  },
];

export const LAYER_BY_ID: Record<WindyLayerId, WindyLayerDef> = Object.fromEntries(
  WINDY_LAYERS.map((l) => [l.id, l])
) as Record<WindyLayerId, WindyLayerDef>;

export function sampleRamp(layer: WindyLayerDef, val: number): [number, number, number, number] {
  const s = layer.stops;
  if (val <= s[0][0]) return s[0][1];
  for (let i = 0; i < s.length - 1; i++) {
    const [v0, c0] = s[i];
    const [v1, c1] = s[i + 1];
    if (val <= v1) {
      const t = (val - v0) / Math.max(1e-6, v1 - v0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * t),
        Math.round(c0[1] + (c1[1] - c0[1]) * t),
        Math.round(c0[2] + (c1[2] - c0[2]) * t),
        Math.round(c0[3] + (c1[3] - c0[3]) * t),
      ];
    }
  }
  return s[s.length - 1][1];
}

export function buildGradientCss(layer: WindyLayerDef): string {
  const span = layer.max - layer.min || 1;
  const parts = layer.stops.map(([v, [r, g, b]]) => {
    const pct = Math.max(0, Math.min(100, ((v - layer.min) / span) * 100));
    return `rgb(${r},${g},${b}) ${pct.toFixed(1)}%`;
  });
  return `linear-gradient(90deg, ${parts.join(', ')})`;
}

// ── Unit Conversion Helpers ──
export function fmtWind(kmh: number | null | undefined, u: WindUnit): string {
  if (kmh === null || kmh === undefined || Number.isNaN(kmh)) return '—';
  if (u === 'kt') return `${Math.round(kmh * 0.539957)} kt`;
  if (u === 'ms') return `${(kmh / 3.6).toFixed(1)} m/s`;
  if (u === 'mph') return `${Math.round(kmh * 0.621371)} mph`;
  return `${Math.round(kmh)} km/h`;
}

export function windVal(kmh: number, u: WindUnit): number {
  if (u === 'kt') return Math.round(kmh * 0.539957);
  if (u === 'ms') return +(kmh / 3.6).toFixed(1);
  if (u === 'mph') return Math.round(kmh * 0.621371);
  return Math.round(kmh);
}

export function fmtTemp(c: number | null | undefined, u: TempUnit): string {
  if (c === null || c === undefined || Number.isNaN(c)) return '—';
  return u === 'F' ? `${Math.round((c * 9) / 5 + 32)}°F` : `${Math.round(c)}°C`;
}

export function fmtPress(hpa: number | null | undefined, u: PressUnit): string {
  if (hpa === null || hpa === undefined || Number.isNaN(hpa)) return '—';
  return u === 'inHg' ? `${(hpa * 0.02953).toFixed(2)} inHg` : `${Math.round(hpa)} hPa`;
}

export function fmtRain(mm: number | null | undefined, u: RainUnit): string {
  if (mm === null || mm === undefined || Number.isNaN(mm)) return '—';
  return u === 'in' ? `${(mm / 25.4).toFixed(2)} in` : `${mm.toFixed(1)} mm`;
}

export function fmtLayerValue(layerId: WindyLayerId, raw: number | null | undefined, units: WindyUnits): string {
  if (raw === null || raw === undefined || Number.isNaN(raw)) return '—';
  switch (layerId) {
    case 'wind':
    case 'gust':
      return fmtWind(raw, units.wind);
    case 'temp':
    case 'dewpoint':
      return fmtTemp(raw, units.temp);
    case 'humidity':
    case 'clouds':
      return `${Math.round(raw)}%`;
    case 'rain':
      return fmtRain(raw, units.rain);
    case 'snow':
      return `${raw.toFixed(1)} cm`;
    case 'pressure':
      return fmtPress(raw, units.pressure);
    case 'cape':
      return `${Math.round(raw)} J/kg`;
    case 'waves':
      return `${raw.toFixed(1)} m`;
    case 'aqi':
      return `${Math.round(raw)} µg/m³`;
    case 'freezing':
      return `${Math.round(raw)} m`;
    case 'visibility':
      return `${(raw / 1000).toFixed(1)} km`;
    case 'sst':
      return `${raw.toFixed(1)}°C`;
    default:
      return `${raw.toFixed(1)}`;
  }
}

export function formatLegendTicks(layer: WindyLayerDef, units: WindyUnits): string[] {
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => layer.min + (layer.max - layer.min) * f);
  return ticks.map((v) => {
    if (layer.id === 'wind' || layer.id === 'gust') return String(windVal(v, units.wind));
    if (layer.id === 'temp' || layer.id === 'dewpoint') return units.temp === 'F' ? `${Math.round((v * 9) / 5 + 32)}°` : `${Math.round(v)}°`;
    if (layer.id === 'pressure') return units.pressure === 'inHg' ? (v * 0.02953).toFixed(1) : String(Math.round(v));
    if (layer.id === 'rain') return units.rain === 'in' ? (v / 25.4).toFixed(1) : String(Math.round(v));
    if (layer.id === 'waves') return `${v.toFixed(1)}m`;
    if (layer.id === 'freezing') return `${Math.round(v)}m`;
    if (layer.id === 'visibility') return `${(v / 1000).toFixed(0)}km`;
    if (layer.id === 'sst') return `${v.toFixed(0)}°`;
    if (layer.id === 'humidity' || layer.id === 'clouds') return `${Math.round(v)}%`;
    return String(Math.round(v));
  });
}

export function wmoIcon(code: number | undefined): string {
  if (code === undefined) return '🌤️';
  if (code === 0) return '☀️';
  if (code <= 2) return '⛅';
  if (code === 3) return '☁️';
  if (code <= 48) return '🌫️';
  if (code <= 57) return '🌦️';
  if (code <= 67) return '🌧️';
  if (code <= 77) return '❄️';
  if (code <= 82) return '🌧️';
  if (code <= 86) return '🌨️';
  return '⛈️';
}

export function cardinalDir(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
}
