export type WindyLayerGroup =
  | 'radar'
  | 'wind'
  | 'rain'
  | 'temp'
  | 'clouds'
  | 'waves'
  | 'aq'
  | 'drought';

export type WindyFetchGroup = 'core' | 'aviation' | 'hydro' | 'marine' | 'aq' | 'tile';

export type WindyLayerId =
  // Radar & Satellite (6)
  | 'radar'
  | 'radar_sat'
  | 'satellite'
  | 'sat_night'
  | 'sat_vis'
  | 'sat_cloud_top'
  // Wind (5)
  | 'wind'
  | 'gust'
  | 'wind_acc'
  | 'wind_100m'
  | 'jet_stream'
  // Rain, Thunder & Snow (11)
  | 'rain'
  | 'showers'
  | 'precip_prob'
  | 'rain_acc_12'
  | 'rain_acc_24'
  | 'rain_acc_72'
  | 'rain_acc_120'
  | 'thunder'
  | 'snow'
  | 'snow_acc'
  | 'snow_depth'
  | 'precip_type'
  // Temperature & Pressure (9)
  | 'temp'
  | 'feels_like'
  | 'dewpoint'
  | 'wetbulb'
  | 'humidity'
  | 'vpd'
  | 'pressure'
  | 'surface_press'
  | 'freezing'
  | 'lapse_rate'
  // Clouds & Aviation (14)
  | 'clouds'
  | 'low_clouds'
  | 'mid_clouds'
  | 'high_clouds'
  | 'fog'
  | 'cloud_base'
  | 'cloud_top'
  | 'visibility'
  | 'cape'
  | 'cin'
  | 'lifted_index'
  | 'thermals'
  | 'shear'
  | 'turbulence'
  | 'icing'
  | 'shortwave'
  | 'uv'
  // Waves & Sea (8)
  | 'waves'
  | 'swell1'
  | 'swell2'
  | 'wind_waves'
  | 'wave_period'
  | 'sst'
  | 'currents'
  | 'sea_level'
  // Air Quality (10)
  | 'aqi'
  | 'pm25'
  | 'pm10'
  | 'no2'
  | 'so2'
  | 'ozone'
  | 'co'
  | 'dust'
  | 'aod'
  | 'pollen'
  // Drought, Fire & Soil (6)
  | 'soil_moisture'
  | 'soil_moisture_deep'
  | 'soil_temp'
  | 'et0'
  | 'drought'
  | 'fire';

export type WindyAltitudeId =
  | 'surface'
  | '100m'
  | '975hPa'
  | '950hPa'
  | '925hPa'
  | '900hPa'
  | '850hPa'
  | '800hPa'
  | '700hPa'
  | '600hPa'
  | '500hPa'
  | '400hPa'
  | '300hPa'
  | '250hPa'
  | '200hPa'
  | '150hPa';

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
export type AltUnit = 'm' | 'ft';

export interface WindyUnits {
  wind: WindUnit;
  temp: TempUnit;
  pressure: PressUnit;
  rain: RainUnit;
  alt: AltUnit;
}

export interface WindyLayerDef {
  id: WindyLayerId;
  group: WindyLayerGroup;
  fetchGroup: WindyFetchGroup;
  label: string;
  labelCn: string;
  icon: string;
  desc: string;
  min: number;
  max: number;
  stops: Array<[number, [number, number, number, number]]>;
  supportsAltitude?: boolean;
  particles?: 'wind' | 'wave' | 'current' | false;
  tileLayer?: 'radar' | 'radar_sat' | 'satellite' | 'sat_night' | 'sat_vis' | 'sat_cloud_top';
}

export const LAYER_GROUPS: Array<{ id: WindyLayerGroup; label: string; labelCn: string; icon: string }> = [
  { id: 'radar', label: 'Radar & Satellite', labelCn: '雷达与卫星', icon: '📡' },
  { id: 'wind', label: 'Wind', labelCn: '风场与急流', icon: '💨' },
  { id: 'rain', label: 'Rain, Thunder & Snow', labelCn: '降水与降雪', icon: '🌧️' },
  { id: 'temp', label: 'Temperature & Pressure', labelCn: '温湿与气压', icon: '🌡️' },
  { id: 'clouds', label: 'Clouds & Aviation', labelCn: '云量与航空', icon: '☁️' },
  { id: 'waves', label: 'Waves & Sea', labelCn: '海浪与海洋', icon: '🌊' },
  { id: 'aq', label: 'Air Quality', labelCn: '空气质量', icon: '🌫️' },
  { id: 'drought', label: 'Drought, Fire & Soil', labelCn: '干旱与火险', icon: '🔥' },
];

export const DEFAULT_PINNED_LAYERS: WindyLayerId[] = [
  'radar',
  'satellite',
  'wind',
  'gust',
  'rain',
  'thunder',
  'temp',
  'clouds',
  'waves',
  'currents',
  'pressure',
  'aqi',
  'fire',
];

export const WINDY_ALTITUDES: Array<{
  id: WindyAltitudeId;
  label: string;
  meters: number;
  fl: string;
  hPa: number | null;
}> = [
  { id: '150hPa', label: '150hPa', meters: 13500, fl: 'FL450', hPa: 150 },
  { id: '200hPa', label: '200hPa', meters: 11800, fl: 'FL390', hPa: 200 },
  { id: '250hPa', label: '250hPa', meters: 10400, fl: 'FL340', hPa: 250 },
  { id: '300hPa', label: '300hPa', meters: 9000, fl: 'FL300', hPa: 300 },
  { id: '400hPa', label: '400hPa', meters: 7200, fl: 'FL240', hPa: 400 },
  { id: '500hPa', label: '500hPa', meters: 5500, fl: 'FL180', hPa: 500 },
  { id: '600hPa', label: '600hPa', meters: 4200, fl: 'FL140', hPa: 600 },
  { id: '700hPa', label: '700hPa', meters: 3000, fl: 'FL100', hPa: 700 },
  { id: '800hPa', label: '800hPa', meters: 2000, fl: 'FL065', hPa: 800 },
  { id: '850hPa', label: '850hPa', meters: 1500, fl: 'FL050', hPa: 850 },
  { id: '900hPa', label: '900hPa', meters: 1000, fl: 'FL033', hPa: 900 },
  { id: '925hPa', label: '925hPa', meters: 750, fl: '2500ft', hPa: 925 },
  { id: '950hPa', label: '950hPa', meters: 600, fl: '2000ft', hPa: 950 },
  { id: '975hPa', label: '975hPa', meters: 300, fl: '1000ft', hPa: 975 },
  { id: '100m', label: '100m', meters: 100, fl: '330ft', hPa: null },
  { id: 'surface', label: 'SFC', meters: 10, fl: '10m', hPa: null },
];

export const WINDY_MODELS: Array<{ id: WindyModelId; label: string; desc: string; color: string }> = [
  { id: 'best_match', label: 'AUTO', desc: 'Best Match Blend', color: '#ff9800' },
  { id: 'ecmwf_ifs025', label: 'ECMWF', desc: 'IFS 0.25° (Global)', color: '#4fc3f7' },
  { id: 'gfs_seamless', label: 'GFS', desc: 'NOAA GFS 22km', color: '#81c784' },
  { id: 'icon_seamless', label: 'ICON', desc: 'DWD ICON Seamless', color: '#ffb74d' },
  { id: 'jma_seamless', label: 'JMA', desc: 'JMA GSM/MSM', color: '#f06292' },
  { id: 'gem_seamless', label: 'GEM', desc: 'CMC GEM Canada', color: '#ba68c8' },
];

const WIND_STOPS: Array<[number, [number, number, number, number]]> = [
  [0, [98, 113, 183, 140]],
  [12, [57, 97, 159, 175]],
  [25, [74, 148, 169, 190]],
  [40, [77, 141, 123, 200]],
  [55, [119, 172, 65, 210]],
  [72, [214, 182, 34, 215]],
  [90, [224, 96, 26, 225]],
  [115, [186, 33, 62, 232]],
  [140, [145, 42, 168, 240]],
];

const RAIN_STOPS: Array<[number, [number, number, number, number]]> = [
  [0, [0, 0, 0, 0]],
  [0.2, [58, 132, 178, 115]],
  [1.0, [48, 168, 214, 168]],
  [3.0, [76, 195, 88, 198]],
  [7.0, [242, 210, 42, 215]],
  [14.0, [235, 102, 32, 230]],
  [25.0, [206, 30, 108, 242]],
];

const TEMP_STOPS: Array<[number, [number, number, number, number]]> = [
  [-35, [130, 70, 190, 210]],
  [-20, [70, 90, 210, 205]],
  [-10, [40, 145, 220, 200]],
  [0, [50, 195, 195, 195]],
  [10, [95, 195, 85, 195]],
  [20, [225, 205, 55, 200]],
  [30, [235, 120, 35, 210]],
  [38, [205, 40, 45, 220]],
  [45, [120, 20, 40, 230]],
];

const CLOUD_STOPS: Array<[number, [number, number, number, number]]> = [
  [0, [0, 0, 0, 0]],
  [15, [160, 175, 195, 45]],
  [45, [205, 214, 226, 112]],
  [75, [232, 238, 245, 172]],
  [100, [252, 253, 255, 220]],
];

const WAVE_STOPS: Array<[number, [number, number, number, number]]> = [
  [0, [32, 74, 135, 150]],
  [0.8, [34, 136, 178, 175]],
  [1.8, [42, 186, 165, 190]],
  [3.2, [198, 198, 42, 205]],
  [5.0, [232, 96, 36, 220]],
  [7.0, [198, 28, 92, 235]],
  [9.0, [152, 42, 202, 242]],
];

// 76 real Windy-grade weather, aviation, marine, air quality & drought layers
export const WINDY_LAYERS: WindyLayerDef[] = [
  // ── 1. RADAR & SATELLITE (6) ──
  {
    id: 'radar', group: 'radar', fetchGroup: 'tile', tileLayer: 'radar',
    label: 'Weather Radar', labelCn: '实时雷达', icon: '📡',
    desc: 'Live RainViewer composite Doppler radar reflectivity tiles.',
    min: 0, max: 60, particles: false,
    stops: [[0,[40,120,200,180]],[15,[40,200,90,200]],[30,[255,215,0,220]],[45,[255,75,20,235]],[60,[210,20,180,245]]],
  },
  {
    id: 'radar_sat', group: 'radar', fetchGroup: 'core', tileLayer: 'radar_sat',
    label: 'Radar+', labelCn: '雷达+云图', icon: '🛰️',
    desc: 'Live RainViewer radar overlaid with forecast total cloud cover & wind.',
    min: 0, max: 100, particles: 'wind', stops: CLOUD_STOPS,
  },
  {
    id: 'satellite', group: 'radar', fetchGroup: 'tile', tileLayer: 'satellite',
    label: 'Satellite IR', labelCn: '红外卫星(日)', icon: '🛸',
    desc: 'NASA GIBS NOAA-20 VIIRS Band I5 daytime brightness temperature.',
    min: -80, max: 40, particles: false,
    stops: [[-80,[195,45,220,220]],[-55,[250,250,255,220]],[-30,[160,175,195,190]],[0,[70,95,120,160]],[40,[20,32,46,140]]],
  },
  {
    id: 'sat_night', group: 'radar', fetchGroup: 'tile', tileLayer: 'sat_night',
    label: 'Satellite IR Night', labelCn: '红外卫星(夜)', icon: '🌙',
    desc: 'NASA GIBS NOAA-20 VIIRS Band I5 nighttime infrared cloud imagery.',
    min: -80, max: 40, particles: false,
    stops: [[-80,[180,60,240,225]],[-50,[240,245,255,215]],[-20,[110,130,165,180]],[10,[40,55,80,150]],[40,[15,20,30,130]]],
  },
  {
    id: 'sat_vis', group: 'radar', fetchGroup: 'tile', tileLayer: 'sat_vis',
    label: 'Satellite Visible', labelCn: '可见光真彩', icon: '🌍',
    desc: 'NASA GIBS NOAA-20 VIIRS true-color corrected reflectance.',
    min: 0, max: 100, particles: false,
    stops: [[0,[20,45,85,180]],[35,[55,115,65,180]],[70,[195,195,190,190]],[100,[255,255,255,220]]],
  },
  {
    id: 'sat_cloud_top', group: 'radar', fetchGroup: 'tile', tileLayer: 'sat_cloud_top',
    label: 'Cloud Tops (Sat)', labelCn: '卫星云顶温度', icon: '☁️',
    desc: 'NASA GIBS MODIS Aqua cloud top temperature satellite retrieval.',
    min: -80, max: 20, particles: false,
    stops: [[-80,[210,30,160,230]],[-60,[245,90,35,220]],[-40,[245,210,45,205]],[-20,[70,185,220,185]],[20,[40,80,150,150]]],
  },

  // ── 2. WIND (5) ──
  {
    id: 'wind', group: 'wind', fetchGroup: 'core',
    label: 'Wind', labelCn: '风速', icon: '💨',
    desc: 'Sustained wind speed & animated streamlines across 16 altitude levels.',
    min: 0, max: 140, supportsAltitude: true, particles: 'wind', stops: WIND_STOPS,
  },
  {
    id: 'gust', group: 'wind', fetchGroup: 'core',
    label: 'Wind Gusts', labelCn: '阵风', icon: '🌬️',
    desc: 'Peak 10 m wind gust speed with wind particle flow.',
    min: 0, max: 160, particles: 'wind',
    stops: [[0,[70,90,140,130]],[20,[50,135,160,175]],[40,[75,165,95,195]],[65,[225,190,35,210]],[90,[235,95,30,225]],[120,[195,25,70,235]],[160,[160,35,185,245]]],
  },
  {
    id: 'wind_acc', group: 'wind', fetchGroup: 'core',
    label: 'Wind Accumulation', labelCn: '5日最大阵风', icon: '🌀',
    desc: 'Maximum forecast wind gust envelope over the next 5 days.',
    min: 0, max: 160, particles: 'wind',
    stops: [[0,[65,80,130,120]],[30,[45,145,165,175]],[60,[225,190,35,210]],[90,[235,90,28,225]],[125,[195,20,75,235]],[160,[150,30,195,245]]],
  },
  {
    id: 'wind_100m', group: 'wind', fetchGroup: 'aviation',
    label: 'Wind 100m (Turbine)', labelCn: '100米风速', icon: '🌬',
    desc: 'Hub-height wind speed at 100 m AGL for wind energy & drones.',
    min: 0, max: 140, particles: 'wind', stops: WIND_STOPS,
  },
  {
    id: 'jet_stream', group: 'wind', fetchGroup: 'aviation',
    label: 'Jet Stream (200hPa)', labelCn: '高空急流', icon: '✈️',
    desc: 'Upper-tropospheric jet stream speed near 200 hPa (~FL390).',
    min: 0, max: 280, particles: 'wind',
    stops: [[0,[40,55,95,110]],[60,[45,130,180,160]],[120,[75,185,110,190]],[180,[240,200,40,210]],[230,[235,85,30,225]],[280,[195,30,175,242]]],
  },

  // ── 3. RAIN, THUNDER & SNOW (12) ──
  {
    id: 'rain', group: 'rain', fetchGroup: 'core',
    label: 'Rain, Thunder', labelCn: '降水雷暴', icon: '🌧️',
    desc: 'Total precipitation (mm / 3h) with wind particles.',
    min: 0, max: 25, particles: 'wind', stops: RAIN_STOPS,
  },
  {
    id: 'showers', group: 'rain', fetchGroup: 'core',
    label: 'Showers', labelCn: '对流阵雨', icon: '🌦️',
    desc: 'Convective shower precipitation rate (mm / 3h).',
    min: 0, max: 20, particles: false, stops: RAIN_STOPS,
  },
  {
    id: 'precip_prob', group: 'rain', fetchGroup: 'core',
    label: 'Rain Probability', labelCn: '降水概率', icon: '☂️',
    desc: 'Probability of measurable precipitation (%).',
    min: 0, max: 100, particles: false,
    stops: [[0,[0,0,0,0]],[20,[65,145,205,95]],[45,[48,180,215,155]],[70,[55,120,225,200]],[100,[110,55,215,230]]],
  },
  {
    id: 'rain_acc_12', group: 'rain', fetchGroup: 'core',
    label: 'Rain Accum 12h', labelCn: '12h累积降水', icon: '💧',
    desc: 'Cumulative precipitation over the next 12 hours from active time.',
    min: 0, max: 60, particles: false,
    stops: [[0,[0,0,0,0]],[1,[58,132,178,120]],[5,[48,175,210,170]],[15,[80,198,90,200]],[30,[242,205,40,218]],[60,[210,30,115,240]]],
  },
  {
    id: 'rain_acc_24', group: 'rain', fetchGroup: 'core',
    label: 'Rain Accum 24h', labelCn: '24h累积降水', icon: '💦',
    desc: 'Cumulative precipitation over the next 24 hours from active time.',
    min: 0, max: 100, particles: false,
    stops: [[0,[0,0,0,0]],[2,[58,132,178,120]],[10,[48,175,210,170]],[25,[80,198,90,200]],[50,[242,205,40,218]],[100,[210,30,115,240]]],
  },
  {
    id: 'rain_acc_72', group: 'rain', fetchGroup: 'core',
    label: 'Rain Accum 3d', labelCn: '3日累积降水', icon: '🌊',
    desc: 'Cumulative precipitation over the next 72 hours.',
    min: 0, max: 180, particles: false,
    stops: [[0,[0,0,0,0]],[5,[58,132,178,120]],[20,[48,175,210,170]],[50,[80,198,90,200]],[100,[242,205,40,218]],[180,[195,25,135,242]]],
  },
  {
    id: 'rain_acc_120', group: 'rain', fetchGroup: 'core',
    label: 'Rain Accum 5d', labelCn: '5日累积降水', icon: '☔',
    desc: 'Total 5-day cumulative precipitation.',
    min: 0, max: 250, particles: false,
    stops: [[0,[0,0,0,0]],[5,[58,132,178,120]],[25,[48,175,210,170]],[70,[80,198,90,200]],[140,[242,205,40,218]],[250,[175,20,165,242]]],
  },
  {
    id: 'thunder', group: 'rain', fetchGroup: 'core',
    label: 'Thunderstorms', labelCn: '雷暴指数', icon: '⛈️',
    desc: 'Composite thunderstorm potential from CAPE, showers & precipitation.',
    min: 0, max: 100, particles: 'wind',
    stops: [[0,[0,0,0,0]],[15,[75,145,200,110]],[35,[125,200,90,165]],[60,[245,205,35,205]],[80,[240,85,30,225]],[100,[205,20,140,242]]],
  },
  {
    id: 'snow', group: 'rain', fetchGroup: 'core',
    label: 'New Snow', labelCn: '新增降雪', icon: '❄️',
    desc: 'Fresh snowfall amount (cm / 3h).',
    min: 0, max: 12, particles: false,
    stops: [[0,[0,0,0,0]],[0.2,[145,195,245,130]],[1.5,[95,155,235,185]],[4,[120,95,225,210]],[8,[205,75,210,225]],[12,[248,210,255,240]]],
  },
  {
    id: 'snow_acc', group: 'rain', fetchGroup: 'core',
    label: 'Snow Accum 5d', labelCn: '5日累积降雪', icon: '🌨️',
    desc: 'Total 5-day cumulative snowfall (cm).',
    min: 0, max: 60, particles: false,
    stops: [[0,[0,0,0,0]],[1,[145,195,245,130]],[8,[95,155,235,185]],[20,[120,95,225,210]],[40,[205,75,210,225]],[60,[250,225,255,245]]],
  },
  {
    id: 'snow_depth', group: 'rain', fetchGroup: 'hydro',
    label: 'Snow Depth', labelCn: '积雪深度', icon: '🏔️',
    desc: 'Total snowpack depth on the ground (m).',
    min: 0, max: 2.0, particles: false,
    stops: [[0,[0,0,0,0]],[0.02,[170,215,248,140]],[0.15,[110,175,240,185]],[0.5,[95,115,225,210]],[1.2,[175,80,220,230]],[2.0,[245,190,255,242]]],
  },
  {
    id: 'precip_type', group: 'rain', fetchGroup: 'core',
    label: 'Precip Type', labelCn: '降水相态', icon: '🧊',
    desc: 'Classified precipitation: 0 none, 1 rain, 2 freezing rain, 3 sleet, 4 snow.',
    min: 0, max: 4, particles: false,
    stops: [[0,[0,0,0,0]],[0.5,[0,0,0,0]],[1,[48,175,225,195]],[2,[240,70,130,225]],[3,[175,110,235,215]],[4,[225,240,255,225]]],
  },

  // ── 4. TEMPERATURE & PRESSURE (10) ──
  {
    id: 'temp', group: 'temp', fetchGroup: 'core',
    label: 'Temperature', labelCn: '气温', icon: '🌡️',
    desc: 'Air temperature across 16 altitude levels.',
    min: -35, max: 45, supportsAltitude: true, particles: 'wind', stops: TEMP_STOPS,
  },
  {
    id: 'feels_like', group: 'temp', fetchGroup: 'core',
    label: 'Feels Like', labelCn: '体感温度', icon: '🥵',
    desc: 'Apparent temperature combining wind chill, humidity & solar radiation.',
    min: -35, max: 48, particles: false, stops: TEMP_STOPS,
  },
  {
    id: 'dewpoint', group: 'temp', fetchGroup: 'core',
    label: 'Dew Point', labelCn: '露点温度', icon: '💦',
    desc: '2 m dew point temperature — measures absolute atmospheric moisture.',
    min: -20, max: 30, particles: false,
    stops: [[-20,[160,110,70,190]],[0,[215,200,120,185]],[10,[95,195,130,190]],[18,[45,175,200,200]],[24,[65,95,215,215]],[30,[165,45,185,225]]],
  },
  {
    id: 'wetbulb', group: 'temp', fetchGroup: 'hydro',
    label: 'Wet Bulb Temp', labelCn: '湿球温度', icon: '🌡',
    desc: '2 m wet-bulb temperature — key heat-stress & rain/snow indicator.',
    min: -20, max: 35, particles: false,
    stops: [[-20,[70,110,210,195]],[0,[50,195,195,190]],[12,[110,200,90,190]],[22,[235,195,45,205]],[28,[235,90,30,225]],[35,[180,20,120,240]]],
  },
  {
    id: 'humidity', group: 'temp', fetchGroup: 'core',
    label: 'Humidity', labelCn: '相对湿度', icon: '💧',
    desc: 'Relative humidity (%) across 16 altitude levels.',
    min: 0, max: 100, supportsAltitude: true, particles: false,
    stops: [[0,[195,108,32,200]],[25,[220,178,72,190]],[50,[120,190,130,185]],[75,[48,165,200,195]],[100,[32,78,180,215]]],
  },
  {
    id: 'vpd', group: 'temp', fetchGroup: 'hydro',
    label: 'Vapor Pressure Deficit', labelCn: '饱和水汽压差', icon: '🌵',
    desc: 'Atmospheric drying power (kPa) for agriculture & wildfire risk.',
    min: 0, max: 5, particles: false,
    stops: [[0,[40,145,195,165]],[0.8,[75,190,115,175]],[1.8,[225,200,45,195]],[3.2,[235,105,30,215]],[5,[185,25,65,232]]],
  },
  {
    id: 'pressure', group: 'temp', fetchGroup: 'core',
    label: 'Pressure', labelCn: '海平面气压', icon: '🧭',
    desc: 'Mean sea-level pressure (hPa) with Marching-Squares isobars & H/L centers.',
    min: 970, max: 1045, particles: 'wind',
    stops: [[970,[155,45,180,210]],[990,[55,85,215,195]],[1005,[45,175,195,180]],[1015,[110,190,95,165]],[1025,[225,185,45,180]],[1035,[225,95,35,195]],[1045,[175,28,52,210]]],
  },
  {
    id: 'surface_press', group: 'temp', fetchGroup: 'core',
    label: 'Surface Pressure', labelCn: '地面气压', icon: '⏲️',
    desc: 'Actual atmospheric pressure at terrain elevation (hPa).',
    min: 600, max: 1040, particles: false,
    stops: [[600,[155,60,200,200]],[750,[70,110,220,190]],[880,[50,185,175,180]],[980,[175,205,70,180]],[1040,[225,90,40,205]]],
  },
  {
    id: 'freezing', group: 'temp', fetchGroup: 'aviation',
    label: 'Freezing Altitude', labelCn: '零度层高度', icon: '🧊',
    desc: 'Altitude of the 0°C isotherm above sea level (m / ft).',
    min: 0, max: 6000, particles: false,
    stops: [[0,[55,105,195,210]],[1000,[85,170,230,200]],[2500,[120,215,165,190]],[4000,[245,195,75,195]],[6000,[230,85,55,215]]],
  },
  {
    id: 'lapse_rate', group: 'temp', fetchGroup: 'aviation',
    label: 'Lapse Rate', labelCn: '气温递减率', icon: '📉',
    desc: 'Mid-level temperature lapse rate (°C/km) between 850 & 500 hPa.',
    min: 3, max: 9.5, particles: false,
    stops: [[3,[55,105,185,165]],[5.5,[65,185,140,175]],[7,[235,205,45,195]],[8.2,[235,100,30,220]],[9.5,[195,25,115,238]]],
  },

  // ── 5. CLOUDS & AVIATION (17) ──
  {
    id: 'clouds', group: 'clouds', fetchGroup: 'core',
    label: 'Clouds', labelCn: '总云量', icon: '☁️',
    desc: 'Total cloud area fraction across all altitudes (%).',
    min: 0, max: 100, particles: false, stops: CLOUD_STOPS,
  },
  {
    id: 'low_clouds', group: 'clouds', fetchGroup: 'aviation',
    label: 'Low Clouds', labelCn: '低云', icon: '🌥️',
    desc: 'Low-level cloud cover below ~2 km (stratus / fog / cumulus).',
    min: 0, max: 100, particles: false,
    stops: [[0,[0,0,0,0]],[20,[185,195,210,60]],[55,[215,210,190,130]],[85,[240,225,175,185]],[100,[255,240,200,225]]],
  },
  {
    id: 'mid_clouds', group: 'clouds', fetchGroup: 'aviation',
    label: 'Medium Clouds', labelCn: '中云', icon: '⛅',
    desc: 'Mid-level cloud cover 2–6 km (altostratus / altocumulus).',
    min: 0, max: 100, particles: false,
    stops: [[0,[0,0,0,0]],[20,[140,185,220,55]],[55,[160,205,240,125]],[85,[195,225,250,180]],[100,[230,242,255,220]]],
  },
  {
    id: 'high_clouds', group: 'clouds', fetchGroup: 'aviation',
    label: 'High Clouds', labelCn: '高云', icon: '🌤️',
    desc: 'High-level cloud cover above 6 km (cirrus / cirrostratus).',
    min: 0, max: 100, particles: false,
    stops: [[0,[0,0,0,0]],[20,[185,170,225,50]],[55,[205,195,240,120]],[85,[225,220,250,175]],[100,[245,242,255,220]]],
  },
  {
    id: 'fog', group: 'clouds', fetchGroup: 'aviation',
    label: 'Fog', labelCn: '大雾风险', icon: '🌁',
    desc: 'Fog probability derived from visibility, humidity & dewpoint depression.',
    min: 0, max: 100, particles: false,
    stops: [[0,[0,0,0,0]],[20,[195,185,155,80]],[50,[225,205,120,155]],[75,[235,155,55,200]],[100,[210,75,45,232]]],
  },
  {
    id: 'cloud_base', group: 'clouds', fetchGroup: 'core',
    label: 'Cloud Base (LCL)', labelCn: '云底高度', icon: '📏',
    desc: 'Estimated cumulus cloud base via Espy LCL formula: 125 × (T − Td).',
    min: 0, max: 4000, particles: false,
    stops: [[0,[195,35,65,220]],[300,[235,120,40,205]],[900,[235,205,55,190]],[2000,[80,190,125,180]],[4000,[55,145,225,175]]],
  },
  {
    id: 'cloud_top', group: 'clouds', fetchGroup: 'aviation',
    label: 'Cloud Tops', labelCn: '云顶高度', icon: '🗻',
    desc: 'Estimated cloud top altitude from upper-air humidity profile.',
    min: 0, max: 12000, particles: false,
    stops: [[0,[0,0,0,0]],[1500,[110,165,215,120]],[4000,[80,195,175,165]],[7000,[235,205,60,195]],[10000,[235,95,45,220]],[12000,[205,35,165,238]]],
  },
  {
    id: 'visibility', group: 'clouds', fetchGroup: 'aviation',
    label: 'Visibility', labelCn: '能见度', icon: '👁️',
    desc: 'Horizontal surface visibility (km).',
    min: 0, max: 30000, particles: false,
    stops: [[0,[200,35,85,235]],[2000,[235,115,45,215]],[5000,[240,200,60,190]],[12000,[95,195,115,165]],[30000,[55,145,215,135]]],
  },
  {
    id: 'cape', group: 'clouds', fetchGroup: 'core',
    label: 'CAPE Index', labelCn: '对流能量', icon: '⚡',
    desc: 'Convective Available Potential Energy (J/kg).',
    min: 0, max: 3500, particles: 'wind',
    stops: [[0,[0,0,0,0]],[150,[62,130,185,110]],[500,[62,190,130,170]],[1200,[235,210,42,200]],[2200,[235,95,32,220]],[3500,[205,22,130,235]]],
  },
  {
    id: 'cin', group: 'clouds', fetchGroup: 'aviation',
    label: 'CIN (Cap)', labelCn: '对流抑制', icon: '🛡️',
    desc: 'Convective Inhibition (J/kg) — cap suppressing storm initiation.',
    min: -300, max: 0, particles: false,
    stops: [[-300,[185,40,75,215]],[-150,[235,130,45,195]],[-60,[235,205,65,175]],[-15,[95,190,130,140]],[0,[0,0,0,0]]],
  },
  {
    id: 'lifted_index', group: 'clouds', fetchGroup: 'aviation',
    label: 'Lifted Index', labelCn: '抬升指数', icon: '⬆️',
    desc: 'Atmospheric stability at 500 hPa (negative = unstable).',
    min: -10, max: 12, particles: false,
    stops: [[-10,[205,25,135,235]],[-6,[235,85,35,218]],[-2,[240,205,45,195]],[2,[75,185,125,165]],[12,[50,115,195,145]]],
  },
  {
    id: 'thermals', group: 'clouds', fetchGroup: 'aviation',
    label: 'Thermals (BLH)', labelCn: '热气流/边界层', icon: '🪂',
    desc: 'Planetary boundary layer height (m) for paragliding & soaring.',
    min: 0, max: 3500, particles: false,
    stops: [[0,[55,85,140,120]],[600,[60,165,190,165]],[1400,[85,200,105,190]],[2400,[240,195,40,210]],[3500,[235,85,35,230]]],
  },
  {
    id: 'shear', group: 'clouds', fetchGroup: 'aviation',
    label: 'Wind Shear 0-6km', labelCn: '垂直风切变', icon: '✂️',
    desc: 'Bulk vector wind shear between 10 m and 500 hPa (~6 km).',
    min: 0, max: 120, particles: 'wind',
    stops: [[0,[50,95,155,125]],[30,[60,175,145,170]],[55,[235,205,45,200]],[80,[235,95,30,220]],[120,[195,25,135,240]]],
  },
  {
    id: 'turbulence', group: 'clouds', fetchGroup: 'aviation',
    label: 'CAT Turbulence', labelCn: '晴空湍流', icon: '〰️',
    desc: 'Clear-air turbulence index (500–200 hPa vertical wind shear).',
    min: 0, max: 100, particles: 'wind',
    stops: [[0,[0,0,0,0]],[20,[85,185,140,100]],[45,[240,205,45,175]],[70,[235,100,30,215]],[100,[195,25,95,240]]],
  },
  {
    id: 'icing', group: 'clouds', fetchGroup: 'aviation',
    label: 'Icing Risk', labelCn: '航空结冰', icon: '🌨',
    desc: 'In-flight icing index (850/700/500 hPa supercooled cloud layer).',
    min: 0, max: 100, particles: false,
    stops: [[0,[0,0,0,0]],[20,[105,195,240,110]],[50,[65,135,235,175]],[80,[145,65,225,215]],[100,[235,45,165,240]]],
  },
  {
    id: 'shortwave', group: 'clouds', fetchGroup: 'aviation',
    label: 'Solar Power (GHI)', labelCn: '太阳辐射', icon: '☀️',
    desc: 'Shortwave downward solar radiation (W/m²).',
    min: 0, max: 1000, particles: false,
    stops: [[0,[18,24,42,160]],[150,[65,95,160,175]],[400,[215,185,45,195]],[700,[245,135,30,215]],[1000,[255,240,145,235]]],
  },
  {
    id: 'uv', group: 'clouds', fetchGroup: 'aviation',
    label: 'UV Index', labelCn: '紫外线指数', icon: '🕶️',
    desc: 'Clear/cloud-adjusted surface UV index.',
    min: 0, max: 12, particles: false,
    stops: [[0,[30,45,75,110]],[2,[75,190,95,165]],[5,[240,210,40,195]],[7,[240,120,25,215]],[10,[215,30,60,232]],[12,[160,40,210,242]]],
  },

  // ── 6. WAVES & SEA (8) ──
  {
    id: 'waves', group: 'waves', fetchGroup: 'marine',
    label: 'Waves', labelCn: '有效浪高', icon: '🌊',
    desc: 'Significant total wave height (m) with animated wave direction.',
    min: 0, max: 9, particles: 'wave', stops: WAVE_STOPS,
  },
  {
    id: 'swell1', group: 'waves', fetchGroup: 'marine',
    label: 'Swell 1', labelCn: '主涌浪', icon: '〰',
    desc: 'Primary ocean swell height (m).',
    min: 0, max: 7, particles: 'wave', stops: WAVE_STOPS,
  },
  {
    id: 'swell2', group: 'waves', fetchGroup: 'marine',
    label: 'Swell 2', labelCn: '次涌浪', icon: '〜',
    desc: 'Secondary crossing swell wave height (m).',
    min: 0, max: 4, particles: false, stops: WAVE_STOPS,
  },
  {
    id: 'wind_waves', group: 'waves', fetchGroup: 'marine',
    label: 'Wind Waves', labelCn: '风浪', icon: '⛵',
    desc: 'Locally wind-generated choppy wave height (m).',
    min: 0, max: 6, particles: 'wave', stops: WAVE_STOPS,
  },
  {
    id: 'wave_period', group: 'waves', fetchGroup: 'marine',
    label: 'Wave Period', labelCn: '浪周期', icon: '⏱️',
    desc: 'Mean wave period (seconds) — longer means cleaner groundswell.',
    min: 2, max: 20, particles: false,
    stops: [[2,[55,95,165,155]],[6,[45,175,190,180]],[10,[85,200,110,195]],[14,[235,195,45,210]],[20,[215,55,115,230]]],
  },
  {
    id: 'sst', group: 'waves', fetchGroup: 'marine',
    label: 'Sea Temperature', labelCn: '海表温度', icon: '🌡️',
    desc: 'Sea surface temperature (°C / °F).',
    min: -2, max: 32, particles: false,
    stops: [[-2,[120,30,160,215]],[8,[40,90,200,205]],[14,[60,190,190,195]],[20,[235,200,60,195]],[26,[230,100,45,205]],[32,[190,30,60,220]]],
  },
  {
    id: 'currents', group: 'waves', fetchGroup: 'marine',
    label: 'Ocean Currents', labelCn: '洋流', icon: '🌀',
    desc: 'Surface ocean current speed (kt / m/s) with animated drift particles.',
    min: 0, max: 6, particles: 'current',
    stops: [[0,[25,55,115,150]],[0.8,[35,135,185,180]],[1.8,[55,195,145,200]],[3.0,[240,200,40,218]],[4.5,[235,85,30,232]],[6.0,[205,25,145,245]]],
  },
  {
    id: 'sea_level', group: 'waves', fetchGroup: 'marine',
    label: 'Sea Level / Tide', labelCn: '海平面/潮位', icon: '⚓',
    desc: 'Total sea surface height relative to MSL including tide & surge (m).',
    min: -2.5, max: 2.5, particles: false,
    stops: [[-2.5,[95,45,190,205]],[-1.0,[45,125,215,190]],[0,[75,185,155,165]],[1.0,[240,190,45,195]],[2.5,[220,45,75,220]]],
  },

  // ── 7. AIR QUALITY (10) ──
  {
    id: 'aqi', group: 'aq', fetchGroup: 'aq',
    label: 'US AQI', labelCn: '空气质量指数', icon: '🌫️',
    desc: 'US EPA Air Quality Index (0–300+).',
    min: 0, max: 250, particles: false,
    stops: [[0,[35,195,115,155]],[50,[235,210,45,180]],[100,[235,125,30,205]],[150,[210,35,65,225]],[200,[145,40,185,235]],[250,[110,15,45,242]]],
  },
  {
    id: 'pm25', group: 'aq', fetchGroup: 'aq',
    label: 'PM2.5', labelCn: '细颗粒物 PM2.5', icon: '💨',
    desc: 'Fine particulate matter ≤ 2.5 µm (µg/m³).',
    min: 0, max: 120, particles: false,
    stops: [[0,[35,190,115,150]],[15,[140,205,65,175]],[35,[235,195,35,195]],[60,[235,100,30,215]],[120,[160,25,135,240]]],
  },
  {
    id: 'pm10', group: 'aq', fetchGroup: 'aq',
    label: 'PM10', labelCn: '颗粒物 PM10', icon: '🌫',
    desc: 'Coarse particulate matter ≤ 10 µm (µg/m³).',
    min: 0, max: 200, particles: false,
    stops: [[0,[35,190,115,145]],[25,[140,205,65,170]],[60,[235,195,35,195]],[110,[235,100,30,215]],[200,[160,25,135,240]]],
  },
  {
    id: 'no2', group: 'aq', fetchGroup: 'aq',
    label: 'NO₂', labelCn: '二氧化氮', icon: '🏭',
    desc: 'Surface nitrogen dioxide concentration (µg/m³).',
    min: 0, max: 120, particles: false,
    stops: [[0,[40,145,195,135]],[20,[85,195,120,165]],[45,[240,200,45,195]],[80,[235,95,30,220]],[120,[185,25,95,240]]],
  },
  {
    id: 'so2', group: 'aq', fetchGroup: 'aq',
    label: 'SO₂', labelCn: '二氧化硫', icon: '🌋',
    desc: 'Surface sulfur dioxide (µg/m³) — industrial & volcanic plumes.',
    min: 0, max: 100, particles: false,
    stops: [[0,[40,145,195,130]],[15,[115,195,95,165]],[40,[240,195,40,200]],[70,[235,85,30,220]],[100,[195,25,135,240]]],
  },
  {
    id: 'ozone', group: 'aq', fetchGroup: 'aq',
    label: 'Ozone (O₃)', labelCn: '近地面臭氧', icon: '🧪',
    desc: 'Surface ozone concentration (µg/m³).',
    min: 20, max: 200, particles: false,
    stops: [[20,[45,120,195,145]],[70,[75,195,130,170]],[120,[240,200,45,195]],[160,[235,95,30,220]],[200,[185,25,120,240]]],
  },
  {
    id: 'co', group: 'aq', fetchGroup: 'aq',
    label: 'CO Concentration', labelCn: '一氧化碳', icon: '🚗',
    desc: 'Carbon monoxide concentration (µg/m³).',
    min: 100, max: 2000, particles: false,
    stops: [[100,[40,140,185,135]],[350,[85,190,120,165]],[750,[240,195,45,195]],[1300,[235,95,30,220]],[2000,[180,25,90,240]]],
  },
  {
    id: 'dust', group: 'aq', fetchGroup: 'aq',
    label: 'Dust Mass', labelCn: '沙尘浓度', icon: '🏜️',
    desc: 'Saharan / desert mineral dust concentration (µg/m³).',
    min: 0, max: 250, particles: 'wind',
    stops: [[0,[0,0,0,0]],[15,[215,190,125,120]],[50,[225,160,70,175]],[120,[215,105,35,215]],[250,[160,50,25,240]]],
  },
  {
    id: 'aod', group: 'aq', fetchGroup: 'aq',
    label: 'Aerosol (AOD)', labelCn: '气溶胶厚度', icon: '✨',
    desc: 'Total column Aerosol Optical Depth at 550 nm.',
    min: 0, max: 1.5, particles: false,
    stops: [[0,[45,125,195,120]],[0.2,[80,190,145,160]],[0.5,[240,200,45,195]],[1.0,[235,95,30,220]],[1.5,[175,25,120,240]]],
  },
  {
    id: 'pollen', group: 'aq', fetchGroup: 'aq',
    label: 'Pollen (EU)', labelCn: '花粉指数', icon: '🌼',
    desc: 'Combined birch, grass, alder, mugwort, olive & ragweed pollen (Europe).',
    min: 0, max: 150, particles: false,
    stops: [[0,[0,0,0,0]],[10,[115,205,95,135]],[40,[240,210,45,180]],[90,[235,115,30,215]],[150,[205,30,90,238]]],
  },

  // ── 8. DROUGHT, FIRE & SOIL (7) ──
  {
    id: 'soil_moisture', group: 'drought', fetchGroup: 'hydro',
    label: 'Soil Moisture', labelCn: '表层土壤湿度', icon: '🌱',
    desc: 'Volumetric soil water content at 0–1 cm depth (m³/m³).',
    min: 0, max: 0.55, particles: false,
    stops: [[0,[185,65,25,210]],[0.12,[230,155,45,195]],[0.24,[215,210,85,180]],[0.36,[65,185,125,190]],[0.55,[30,95,205,215]]],
  },
  {
    id: 'soil_moisture_deep', group: 'drought', fetchGroup: 'hydro',
    label: 'Moisture 40-100cm', labelCn: '深层土壤湿度', icon: '🪱',
    desc: 'Root-zone soil water content at 27–81 cm depth (m³/m³).',
    min: 0, max: 0.55, particles: false,
    stops: [[0,[175,50,25,215]],[0.15,[225,150,45,195]],[0.28,[175,205,75,180]],[0.4,[55,175,145,195]],[0.55,[25,80,195,215]]],
  },
  {
    id: 'soil_temp', group: 'drought', fetchGroup: 'hydro',
    label: 'Soil Temperature', labelCn: '地表土壤温度', icon: '🪵',
    desc: 'Surface skin / 0 cm soil temperature (°C / °F).',
    min: -25, max: 50, particles: false, stops: TEMP_STOPS,
  },
  {
    id: 'et0', group: 'drought', fetchGroup: 'hydro',
    label: 'Evapotranspiration', labelCn: '蒸发散 ET₀', icon: '💨',
    desc: 'FAO Penman-Monteith reference evapotranspiration (mm / 3h).',
    min: 0, max: 2.0, particles: false,
    stops: [[0,[40,95,160,120]],[0.4,[70,185,145,165]],[0.9,[240,205,45,195]],[1.4,[235,105,30,220]],[2.0,[190,25,70,235]]],
  },
  {
    id: 'drought', group: 'drought', fetchGroup: 'hydro',
    label: 'Drought Intensity', labelCn: '干旱强度', icon: '🏜',
    desc: 'Composite drought stress index from soil moisture deficit, VPD & ET₀.',
    min: 0, max: 100, particles: false,
    stops: [[0,[45,145,115,130]],[25,[165,200,75,165]],[50,[240,195,40,195]],[75,[235,95,25,220]],[100,[150,18,30,240]]],
  },
  {
    id: 'fire', group: 'drought', fetchGroup: 'hydro',
    label: 'Fire Danger (FWI)', labelCn: '森林火险指数', icon: '🔥',
    desc: 'Fire weather danger index from temperature, low RH, wind & dryness.',
    min: 0, max: 100, particles: 'wind',
    stops: [[0,[0,0,0,0]],[20,[95,185,95,120]],[45,[240,205,40,180]],[70,[235,100,25,215]],[90,[205,25,45,235]],[100,[140,10,120,245]]],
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

export function fmtAlt(m: number | null | undefined, u: AltUnit): string {
  if (m === null || m === undefined || Number.isNaN(m)) return '—';
  return u === 'ft' ? `${Math.round(m * 3.28084)} ft` : `${Math.round(m)} m`;
}

const PRECIP_LABELS = ['None', 'Rain', 'Freezing Rain', 'Sleet/Mix', 'Snow'];

export function fmtLayerValue(layerId: WindyLayerId, raw: number | null | undefined, units: WindyUnits): string {
  if (raw === null || raw === undefined || Number.isNaN(raw)) return '—';
  switch (layerId) {
    case 'wind':
    case 'gust':
    case 'wind_acc':
    case 'wind_100m':
    case 'jet_stream':
    case 'shear':
      return fmtWind(raw, units.wind);
    case 'temp':
    case 'feels_like':
    case 'dewpoint':
    case 'wetbulb':
    case 'soil_temp':
      return fmtTemp(raw, units.temp);
    case 'sst':
      return units.temp === 'F' ? `${((raw * 9) / 5 + 32).toFixed(1)}°F` : `${raw.toFixed(1)}°C`;
    case 'humidity':
    case 'clouds':
    case 'radar_sat':
    case 'low_clouds':
    case 'mid_clouds':
    case 'high_clouds':
    case 'precip_prob':
    case 'fog':
      return `${Math.round(raw)}%`;
    case 'rain':
    case 'showers':
    case 'rain_acc_12':
    case 'rain_acc_24':
    case 'rain_acc_72':
    case 'rain_acc_120':
    case 'et0':
      return fmtRain(raw, units.rain);
    case 'snow':
    case 'snow_acc':
      return `${raw.toFixed(1)} cm`;
    case 'snow_depth':
      return `${(raw * 100).toFixed(0)} cm`;
    case 'precip_type':
      return PRECIP_LABELS[Math.max(0, Math.min(4, Math.round(raw)))] || 'None';
    case 'pressure':
    case 'surface_press':
      return fmtPress(raw, units.pressure);
    case 'freezing':
    case 'cloud_base':
    case 'cloud_top':
    case 'thermals':
      return fmtAlt(raw, units.alt);
    case 'visibility':
      return `${(raw / 1000).toFixed(1)} km`;
    case 'cape':
    case 'cin':
      return `${Math.round(raw)} J/kg`;
    case 'lifted_index':
      return `${raw.toFixed(1)} K`;
    case 'lapse_rate':
      return `${raw.toFixed(1)} °C/km`;
    case 'vpd':
      return `${raw.toFixed(2)} kPa`;
    case 'shortwave':
      return `${Math.round(raw)} W/m²`;
    case 'uv':
      return raw.toFixed(1);
    case 'thunder':
    case 'turbulence':
    case 'icing':
    case 'drought':
    case 'fire':
      return `${Math.round(raw)}/100`;
    case 'waves':
    case 'swell1':
    case 'swell2':
    case 'wind_waves':
    case 'sea_level':
      return `${raw.toFixed(2)} m`;
    case 'wave_period':
      return `${raw.toFixed(1)} s`;
    case 'currents':
      return units.wind === 'kt' ? `${(raw * 0.539957).toFixed(1)} kt` : `${(raw / 3.6).toFixed(2)} m/s`;
    case 'aqi':
      return `${Math.round(raw)} AQI`;
    case 'pm25':
    case 'pm10':
    case 'no2':
    case 'so2':
    case 'ozone':
    case 'co':
    case 'dust':
      return `${Math.round(raw)} µg/m³`;
    case 'aod':
      return raw.toFixed(2);
    case 'pollen':
      return `${Math.round(raw)} gr/m³`;
    case 'soil_moisture':
    case 'soil_moisture_deep':
      return `${Math.round(raw * 100)}%`;
    default:
      return raw.toFixed(1);
  }
}

export function fmtShortMapLabel(layerId: WindyLayerId, raw: number, units: WindyUnits): string {
  if (Number.isNaN(raw)) return '';
  if (['wind','gust','wind_acc','wind_100m','jet_stream','shear'].includes(layerId)) return `${windVal(raw, units.wind)}`;
  if (['temp','feels_like','dewpoint','wetbulb','soil_temp','sst'].includes(layerId)) return `${units.temp === 'F' ? Math.round((raw * 9) / 5 + 32) : Math.round(raw)}°`;
  if (['humidity','clouds','low_clouds','mid_clouds','high_clouds','precip_prob'].includes(layerId)) return `${Math.round(raw)}%`;
  if (layerId === 'pressure' || layerId === 'surface_press') return `${Math.round(raw)}`;
  if (['waves','swell1','swell2','wind_waves'].includes(layerId)) return `${raw.toFixed(1)}m`;
  if (layerId === 'visibility') return `${(raw / 1000).toFixed(0)}k`;
  if (layerId === 'soil_moisture' || layerId === 'soil_moisture_deep') return `${Math.round(raw * 100)}%`;
  if (raw >= 100) return `${Math.round(raw)}`;
  if (raw >= 10) return raw.toFixed(0);
  return raw.toFixed(1);
}

export function formatLegendTicks(layer: WindyLayerDef, units: WindyUnits): string[] {
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => layer.min + (layer.max - layer.min) * f);
  return ticks.map((v) => {
    if (['wind','gust','wind_acc','wind_100m','jet_stream','shear'].includes(layer.id)) return String(windVal(v, units.wind));
    if (['temp','feels_like','dewpoint','wetbulb','soil_temp','sst'].includes(layer.id)) return units.temp === 'F' ? `${Math.round((v * 9) / 5 + 32)}°` : `${Math.round(v)}°`;
    if (layer.id === 'pressure' || layer.id === 'surface_press') return units.pressure === 'inHg' ? (v * 0.02953).toFixed(1) : String(Math.round(v));
    if (['rain','showers','rain_acc_12','rain_acc_24','rain_acc_72','rain_acc_120'].includes(layer.id)) return units.rain === 'in' ? (v / 25.4).toFixed(1) : String(Math.round(v));
    if (['freezing','cloud_base','cloud_top','thermals'].includes(layer.id)) return units.alt === 'ft' ? `${Math.round((v * 3.28084) / 1000)}kft` : `${(v / 1000).toFixed(1)}km`;
    if (layer.id === 'visibility') return `${(v / 1000).toFixed(0)}km`;
    if (['waves','swell1','swell2','wind_waves','sea_level'].includes(layer.id)) return `${v.toFixed(1)}m`;
    if (['humidity','clouds','low_clouds','mid_clouds','high_clouds','precip_prob','fog'].includes(layer.id)) return `${Math.round(v)}%`;
    if (layer.id === 'soil_moisture' || layer.id === 'soil_moisture_deep') return `${Math.round(v * 100)}%`;
    if (layer.id === 'precip_type') return PRECIP_LABELS[Math.round(v)]?.slice(0, 4) || '';
    if (layer.id === 'currents') return `${units.wind === 'kt' ? (v * 0.54).toFixed(1) : (v / 3.6).toFixed(1)}`;
    if (layer.max <= 12) return v.toFixed(1);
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
  return dirs[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

export function moonPhaseEmoji(date: Date): { icon: string; name: string } {
  const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14);
  const synodic = 29.53058867;
  const days = ((date.getTime() - knownNewMoon) / 86400000) % synodic;
  const age = days < 0 ? days + synodic : days;
  const idx = Math.floor((age / synodic) * 8) % 8;
  return [
    { icon: '🌑', name: 'New Moon' },
    { icon: '🌒', name: 'Waxing Crescent' },
    { icon: '🌓', name: 'First Quarter' },
    { icon: '🌔', name: 'Waxing Gibbous' },
    { icon: '🌕', name: 'Full Moon' },
    { icon: '🌖', name: 'Waning Gibbous' },
    { icon: '🌗', name: 'Last Quarter' },
    { icon: '🌘', name: 'Waning Crescent' },
  ][idx];
}

// 36 major international airports for live VFR/MVFR/IFR/LIFR flight-category overlay
export const MAJOR_AIRPORTS: Array<{ icao: string; name: string; lat: number; lon: number }> = [
  { icao: 'RJTT', name: 'Tokyo Haneda', lat: 35.55, lon: 139.78 },
  { icao: 'RJAA', name: 'Tokyo Narita', lat: 35.76, lon: 140.39 },
  { icao: 'RJBB', name: 'Osaka Kansai', lat: 34.43, lon: 135.24 },
  { icao: 'RKSI', name: 'Seoul Incheon', lat: 37.46, lon: 126.44 },
  { icao: 'ZBAA', name: 'Beijing Capital', lat: 40.08, lon: 116.58 },
  { icao: 'ZSPD', name: 'Shanghai Pudong', lat: 31.14, lon: 121.81 },
  { icao: 'ZGGG', name: 'Guangzhou Baiyun', lat: 23.39, lon: 113.30 },
  { icao: 'VHHH', name: 'Hong Kong', lat: 22.31, lon: 113.91 },
  { icao: 'RCTP', name: 'Taipei Taoyuan', lat: 25.08, lon: 121.23 },
  { icao: 'WSSS', name: 'Singapore Changi', lat: 1.36, lon: 103.99 },
  { icao: 'VTBS', name: 'Bangkok Suvarnabhumi', lat: 13.69, lon: 100.75 },
  { icao: 'RPLL', name: 'Manila NAIA', lat: 14.51, lon: 121.02 },
  { icao: 'VIDP', name: 'Delhi IGI', lat: 28.56, lon: 77.10 },
  { icao: 'VABB', name: 'Mumbai CSIA', lat: 19.09, lon: 72.87 },
  { icao: 'OMDB', name: 'Dubai Intl', lat: 25.25, lon: 55.36 },
  { icao: 'LTFM', name: 'Istanbul Airport', lat: 41.28, lon: 28.75 },
  { icao: 'EGLL', name: 'London Heathrow', lat: 51.47, lon: -0.45 },
  { icao: 'LFPG', name: 'Paris CDG', lat: 49.01, lon: 2.55 },
  { icao: 'EDDF', name: 'Frankfurt', lat: 50.03, lon: 8.57 },
  { icao: 'EHAM', name: 'Amsterdam Schiphol', lat: 52.31, lon: 4.77 },
  { icao: 'LEMD', name: 'Madrid Barajas', lat: 40.47, lon: -3.56 },
  { icao: 'LIRF', name: 'Rome Fiumicino', lat: 41.80, lon: 12.24 },
  { icao: 'LSZH', name: 'Zurich', lat: 47.46, lon: 8.55 },
  { icao: 'LOWW', name: 'Vienna', lat: 48.11, lon: 16.57 },
  { icao: 'KJFK', name: 'New York JFK', lat: 40.64, lon: -73.78 },
  { icao: 'KATL', name: 'Atlanta', lat: 33.64, lon: -84.43 },
  { icao: 'KORD', name: 'Chicago O-Hare', lat: 41.98, lon: -87.90 },
  { icao: 'KDFW', name: 'Dallas/Fort Worth', lat: 32.90, lon: -97.04 },
  { icao: 'KDEN', name: 'Denver', lat: 39.86, lon: -104.67 },
  { icao: 'KLAX', name: 'Los Angeles', lat: 33.94, lon: -118.41 },
  { icao: 'KSFO', name: 'San Francisco', lat: 37.62, lon: -122.38 },
  { icao: 'KMIA', name: 'Miami', lat: 25.80, lon: -80.29 },
  { icao: 'CYYZ', name: 'Toronto Pearson', lat: 43.68, lon: -79.63 },
  { icao: 'SBGR', name: 'São Paulo Guarulhos', lat: -23.44, lon: -46.47 },
  { icao: 'SAEZ', name: 'Buenos Aires Ezeiza', lat: -34.82, lon: -58.54 },
  { icao: 'YSSY', name: 'Sydney Kingsford', lat: -33.95, lon: 151.18 },
];

export const OUTDOOR_SPOTS: Array<{ name: string; kind: 'surf' | 'pg'; lat: number; lon: number }> = [
  { name: 'Pipeline, Hawaii', kind: 'surf', lat: 21.66, lon: -158.05 },
  { name: 'Nazaré, Portugal', kind: 'surf', lat: 39.60, lon: -9.09 },
  { name: 'Uluwatu, Bali', kind: 'surf', lat: -8.83, lon: 115.09 },
  { name: 'Bondi Beach, Sydney', kind: 'surf', lat: -33.89, lon: 151.27 },
  { name: 'Shonan / Chiba, JP', kind: 'surf', lat: 35.30, lon: 139.48 },
  { name: 'Riyue Bay, Hainan', kind: 'surf', lat: 18.63, lon: 110.22 },
  { name: 'Jeffreys Bay, ZA', kind: 'surf', lat: -34.03, lon: 24.93 },
  { name: 'Hossegor, France', kind: 'surf', lat: 43.66, lon: -1.44 },
  { name: 'Trestles, California', kind: 'surf', lat: 33.38, lon: -117.59 },
  { name: 'Raglan, NZ', kind: 'surf', lat: -37.82, lon: 174.80 },
  { name: 'Interlaken, Alps', kind: 'pg', lat: 46.69, lon: 7.86 },
  { name: 'Annecy, France', kind: 'pg', lat: 45.82, lon: 6.23 },
  { name: 'Ölüdeniz, Türkiye', kind: 'pg', lat: 36.55, lon: 29.12 },
  { name: 'Bir Billing, India', kind: 'pg', lat: 32.04, lon: 76.72 },
  { name: 'Queenstown, NZ', kind: 'pg', lat: -45.03, lon: 168.66 },
  { name: 'Asagiri Plateau, JP', kind: 'pg', lat: 35.42, lon: 138.58 },
  { name: 'Fuyang Yongan, CN', kind: 'pg', lat: 29.97, lon: 119.72 },
  { name: 'Torrey Pines, USA', kind: 'pg', lat: 32.89, lon: -117.25 },
];
