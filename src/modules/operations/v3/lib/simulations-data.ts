import { seededRandom } from "./utils";

export type SimEngineMode =
  | "eq-globe"
  | "seismic-pulse"
  | "eq-timeline"
  | "magnetic-field"
  | "transparent-earth"
  | "weather-globe"
  | "wildfire-globe"
  | "solar-system"
  | "saturn"
  | "rocket"
  | "flights"
  | "financial-crash";

export type SimCategory = "Earthquake" | "Weather" | "Space" | "Data" | "Art" | "Games";

export interface SimulationItem {
  id: string;
  titleEn: string;
  titleZh: string;
  category: SimCategory;
  descZh: string;
  source: string;
  mode: SimEngineMode;
  live?: boolean;
}

export const SIMULATIONS_CATALOG: SimulationItem[] = [
  // Earthquake (10)
  { id: "3d-globe-eq", titleEn: "3D Earthquake Globe", titleZh: "3D 全球地震地球", category: "Earthquake", descZh: "可旋转 3D 地球实时绘制 USGS 地震，支持按震级与深度筛选。", source: "USGS Live", mode: "eq-globe", live: true },
  { id: "3d-eq-dash", titleEn: "3D EQ Dashboard", titleZh: "3D 地震情报面板", category: "Earthquake", descZh: "震级、深度与能量分布数据可视化看板。", source: "USGS Live", mode: "eq-globe", live: true },
  { id: "seismic-pulse", titleEn: "Seismic Pulse", titleZh: "地震波脉冲传播", category: "Earthquake", descZh: "从活跃震中向外扩散的动态 P/S 脉冲波动画。", source: "USGS Live", mode: "seismic-pulse", live: true },
  { id: "eq-time-sim", titleEn: "EQ Time Simulation", titleZh: "地震时间轴回放", category: "Earthquake", descZh: "拖动时间滑块回放全球地震序列演化。", source: "USGS", mode: "eq-timeline", live: true },
  { id: "seismic-dash", titleEn: "Seismic Dashboard", titleZh: "综合地震监测台", category: "Earthquake", descZh: "实时全球 M2.5+ 地震流与海啸标志监测。", source: "USGS Live", mode: "eq-globe", live: true },
  { id: "3d-eq-map", titleEn: "3D Earthquake Map", titleZh: "3D 震源深度地图", category: "Earthquake", descZh: "以颜色区分浅源、中源、深源地震。", source: "USGS Live", mode: "eq-globe", live: true },
  { id: "3d-mag-field", titleEn: "3D Magnetic Field", titleZh: "3D 地球磁场线", category: "Earthquake", descZh: "展示地磁偶极子磁力线、磁极与太阳风压缩交互。", source: "NOAA SWPC", mode: "magnetic-field", live: true },
  { id: "dem-mapping", titleEn: "Digital Mapping / DEM", titleZh: "数字高程地形 DEM", category: "Earthquake", descZh: "交互式地形起伏、坡度与板块边界示意。", source: "Open-Elevation", mode: "transparent-earth" },
  { id: "live-alerts", titleEn: "Live Alerts Globe", titleZh: "实时全球预警球", category: "Earthquake", descZh: "地震、风暴与野火多灾种城市脉冲告警。", source: "USGS · NASA", mode: "seismic-pulse", live: true },
  { id: "transparent-earth", titleEn: "Transparent Earth", titleZh: "透明地球内部圈层", category: "Earthquake", descZh: "透视地壳、地幔、外核与内核结构及震源深度。", source: "PREM Model", mode: "transparent-earth" },
  // Weather (6)
  { id: "weather-tracker", titleEn: "WeatherTracker", titleZh: "全球气象追踪球", category: "Weather", descZh: "交互式 3D 地球温度带、风场环流与降水云系。", source: "Open-Meteo", mode: "weather-globe", live: true },
  { id: "global-temp", titleEn: "3D Global Temperature", titleZh: "3D 全球气温梯度", category: "Weather", descZh: "展示赤道至极地气温梯度与急流波动。", source: "Open-Meteo", mode: "weather-globe", live: true },
  { id: "weather-alerts", titleEn: "3D Weather Alerts", titleZh: "3D 强天气预警球", category: "Weather", descZh: "叠加实时热带气旋与强对流活跃事件。", source: "NASA EONET", mode: "weather-globe", live: true },
  { id: "wildfire-tracker", titleEn: "3D Wildfire Tracker", titleZh: "3D 全球野火追踪", category: "Weather", descZh: "NASA EONET / FIRMS 活跃火点实时定位。", source: "NASA EONET", mode: "wildfire-globe", live: true },
  { id: "solar-weather", titleEn: "Solar Weather", titleZh: "太阳风与地磁天气", category: "Weather", descZh: "太阳辐照、Kp 指数与极光椭圆实时模拟。", source: "NOAA SWPC", mode: "magnetic-field", live: true },
  { id: "europe-drought", titleEn: "Europe Drought Map", titleZh: "欧洲干旱与热浪", category: "Weather", descZh: "欧洲及地中海流域高温少雨干旱监测。", source: "ERA5", mode: "weather-globe" },
  // Space (6)
  { id: "solar-system", titleEn: "Solar System 3D", titleZh: "太阳系八大行星", category: "Space", descZh: "八大行星绕日开普勒轨道运行，可调节时间倍速。", source: "NASA JPL", mode: "solar-system" },
  { id: "saturn-3d", titleEn: "3D Saturn", titleZh: "3D 土星与光环", category: "Space", descZh: "土星卡西尼环缝、冰晶光环与卫星轨道力学。", source: "NASA", mode: "saturn" },
  { id: "rocket-sim", titleEn: "Rocket Launch Simulator", titleZh: "火箭发射弹道模拟", category: "Space", descZh: "自由调节推力、发射角与阻力，实时追踪高度与速度。", source: "Physics Engine", mode: "rocket" },
  { id: "global-flights", titleEn: "3D Global Flights", titleZh: "3D 全球大圆航线", category: "Space", descZh: "全球主要枢纽之间的动态三维航线弧线。", source: "Great-Circle", mode: "flights" },
  { id: "global-connections", titleEn: "Global Connections", titleZh: "全球城市连接图", category: "Space", descZh: "跨洲际供应链与通信光缆可视化。", source: "Geo Network", mode: "flights" },
  { id: "artemis-2", titleEn: "Artemis II Tracker", titleZh: "阿尔忒弥斯二号轨道", category: "Space", descZh: "地月自由返回轨道（Free-Return）动态演示。", source: "NASA", mode: "solar-system" },
  // Data (4)
  { id: "brain-dash", titleEn: "Pandita Brain Engine", titleZh: "Brain 7信号融合", category: "Data", descZh: "实时多源地灾信号融合与全球风险热力球。", source: "Brain AI", mode: "eq-globe", live: true },
  { id: "magnetometer-net", titleEn: "Magnetometer Network", titleZh: "150+ 磁力计异常网", category: "Data", descZh: "全球地磁台站 Z-score 异常检测与地震回测。", source: "INTERMAGNET", mode: "magnetic-field", live: true },
  { id: "china-hazard", titleEn: "China 34-Region Hub", titleZh: "中国34省灾害联防", category: "Data", descZh: "地震、河流、AQI、台风、滑坡一体化视图。", source: "Multi-Source", mode: "weather-globe", live: true },
  { id: "japan-hazard", titleEn: "Japan Seismic Hub", titleZh: "日本列岛地震监测", category: "Data", descZh: "环太平洋俯冲带与日本近海地震实时可视化。", source: "USGS / JMA", mode: "seismic-pulse", live: true },
  // Art (3)
  { id: "santorini", titleEn: "Santorini Caldera", titleZh: "圣托里尼火山破口", category: "Art", descZh: "爱琴海火山岛弧与透明地壳艺术展示。", source: "GeoArt", mode: "transparent-earth" },
  { id: "aurora-art", titleEn: "Aurora Magnetosphere", titleZh: "极光磁层流光", category: "Art", descZh: "高能带电粒子沿磁力线沉降的极光艺术模拟。", source: "NOAA", mode: "magnetic-field" },
  { id: "orbital-rings", titleEn: "Orbital Harmonics", titleZh: "轨道共振与光环", category: "Art", descZh: "土星光环微粒与共振轨道视觉实验。", source: "NASA", mode: "saturn" },
  // Games (3)
  { id: "financial-crash", titleEn: "Financial Crash Simulator", titleZh: "系统性金融崩盘模拟", category: "Games", descZh: "调节杠杆率与巨灾冲击强度，观察保险与市场级联传染。", source: "Agent Model", mode: "financial-crash" },
  { id: "flights-game", titleEn: "3D Flights Routing", titleZh: "全球航线调度模拟", category: "Games", descZh: "避开强风暴与火山灰的跨洋航线可视化。", source: "GeoSim", mode: "flights" },
  { id: "rocket-challenge", titleEn: "Orbit Insertion Lab", titleZh: "入轨发射挑战", category: "Games", descZh: "精准控制推重比与倾角，把载荷送入目标高度。", source: "Physics", mode: "rocket" },
];

export interface MagnetometerStation {
  code: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  baselineNt: number;
  deltaNt: number;
  zScore: number;
  status: "NORMAL" | "ELEVATED" | "ANOMALY";
}

const CORE_MAG_STATIONS = [
  ["KAK", "Kakioka", "Japan", 36.23, 140.19],
  ["MMB", "Memambetsu", "Japan", 43.91, 144.19],
  ["BMT", "Beijing Ming Tombs", "China", 40.3, 116.2],
  ["LZH", "Lanzhou", "China", 36.09, 103.85],
  ["GZH", "Guangzhou", "China", 23.09, 113.34],
  ["BOU", "Boulder", "USA", 40.14, -105.24],
  ["FRN", "Fresno", "USA", 37.09, -119.72],
  ["TUC", "Tucson", "USA", 32.17, -110.73],
  ["CMO", "College", "USA", 64.87, -147.86],
  ["HON", "Honolulu", "USA", 21.32, -158.0],
  ["SPT", "San Pablo Toledo", "Spain", 39.55, -4.35],
  ["EBR", "Ebro", "Spain", 40.82, 0.49],
  ["CLF", "Chambon-la-Forêt", "France", 48.03, 2.26],
  ["NGK", "Niemegk", "Germany", 52.07, 12.68],
  ["ESK", "Eskdalemuir", "UK", 55.31, -3.21],
  ["AQU", "L'Aquila", "Italy", 42.38, 13.32],
  ["IZN", "Iznik", "Turkey", 40.5, 29.73],
  ["TEO", "Teoloyucan", "Mexico", 19.75, -99.18],
  ["HUA", "Huancayo", "Peru", -12.04, -75.32],
  ["VSS", "Vassouras", "Brazil", -22.4, -43.65],
  ["PIL", "Pilar", "Argentina", -31.67, -63.88],
  ["CNB", "Canberra", "Australia", -35.32, 149.36],
  ["ASP", "Alice Springs", "Australia", -23.76, 133.88],
  ["EYR", "Eyrewell", "New Zealand", -43.42, 172.35],
  ["HER", "Hermanus", "South Africa", -34.43, 19.23],
  ["MBO", "Mbour", "Senegal", 14.39, -16.96],
  ["AAE", "Addis Ababa", "Ethiopia", 9.03, 38.77],
  ["ABG", "Alibag", "India", 18.62, 72.87],
  ["PHU", "Phu Thuy", "Vietnam", 21.03, 105.96],
  ["KDU", "Kakadu", "Australia", -12.69, 132.47],
] as const;

export function generateMagnetometerStations(kpIndex: number): MagnetometerStation[] {
  const daySeed = new Date().toISOString().slice(0, 13);
  const rng = seededRandom(`mag:${daySeed}:${kpIndex.toFixed(1)}`);
  const list: MagnetometerStation[] = [];

  const add = (code: string, name: string, country: string, lat: number, lon: number) => {
    const latMult = 0.7 + (Math.abs(lat) / 90) * 1.1;
    const baselineNt = Math.round(28000 + Math.abs(lat) * 380 + rng() * 1800);
    const zRaw = (rng() * 2.2 + (kpIndex / 9) * 2.4 * latMult) * (rng() > 0.88 ? 1.55 : 0.85);
    const zScore = +zRaw.toFixed(2);
    const deltaNt = +((rng() > 0.5 ? 1 : -1) * zScore * (8 + kpIndex * 5)).toFixed(1);
    const status = zScore >= 2.8 ? "ANOMALY" : zScore >= 1.9 ? "ELEVATED" : "NORMAL";
    list.push({ code, name, country, lat, lon, baselineNt, deltaNt, zScore, status });
  };

  for (const [code, name, country, lat, lon] of CORE_MAG_STATIONS) {
    add(code, name, country, lat, lon);
  }
  // Fill out to 156 global stations across realistic continental coordinates
  const regions = [
    { c: "Global-NA", lat: [22, 62], lon: [-130, -68] },
    { c: "Global-EU", lat: [36, 68], lon: [-10, 42] },
    { c: "Global-AS", lat: [12, 58], lon: [60, 145] },
    { c: "Global-SA", lat: [-48, 8], lon: [-78, -38] },
    { c: "Global-AF", lat: [-32, 32], lon: [-12, 42] },
    { c: "Global-OC", lat: [-42, -12], lon: [115, 174] },
  ];
  for (let i = 0; i < 126; i++) {
    const reg = regions[i % regions.length];
    const lat = +(reg.lat[0] + rng() * (reg.lat[1] - reg.lat[0])).toFixed(2);
    const lon = +(reg.lon[0] + rng() * (reg.lon[1] - reg.lon[0])).toFixed(2);
    const code = `M${String(i + 101).padStart(3, "0")}`;
    add(code, `Station ${code}`, reg.c, lat, lon);
  }
  return list;
}

export const LEARN_GUIDES = [
  {
    id: "g-eq",
    titleZh: "地震是如何产生的？震级与烈度有何区别？",
    category: "Earthquake",
    summaryZh: "板块边界长期积累的弹性应变能突然释放，产生 P 波（纵波，速度快）与 S 波（横波，破坏强）。震级（Mw）衡量能量大小，烈度（MMI）衡量地表破坏程度。",
    simMode: "seismic-pulse" as SimEngineMode,
  },
  {
    id: "g-spc",
    titleZh: "如何看懂 SPC 14 天强对流概率展望与 CIG？",
    category: "Weather",
    summaryZh: "概率数值代表“某点 40 公里半径内出现该灾害的可能性”。例如龙卷风 10% 已属显著危险（ENH 级别）。叠加斜线/交叉线纹（CIG）表示一旦发生更可能达到 EF2+ / 2英寸+冰雹 / 65节+大风。",
    simMode: "weather-globe" as SimEngineMode,
  },
  {
    id: "g-kp",
    titleZh: "地磁暴 Kp 指数与 G1–G5 等级对生活的影响",
    category: "Space",
    summaryZh: "Kp 范围 0–9。Kp≥5 为 G1 弱地磁暴；Kp=7 为 G3 强地磁暴，可引发中纬度极光、GPS 定位漂移与低轨卫星阻力增加；Kp=9（G5）可能威胁高压变压器电网。",
    simMode: "magnetic-field" as SimEngineMode,
  },
  {
    id: "g-brain",
    titleZh: "什么是 7 信号综合地灾评分（Brain Engine）？",
    category: "Data",
    summaryZh: "将地震、洪涝水文、强对流风暴、野火、火山邻近、空间天气、空气与地貌 7 路实时公开数据加权融合为 0–100 分，结合房产估值输出 AAL 与 PML 损失预估。",
    simMode: "eq-globe" as SimEngineMode,
  },
  {
    id: "g-fire",
    titleZh: "卫星如何探测野火？FRP 辐射功率解读",
    category: "Weather",
    summaryZh: "NASA VIIRS/MODIS 传感器利用中红外波段识别热异常像元，通过火点辐射功率（FRP，单位 MW）区分小型农火与高强度森林大火。",
    simMode: "wildfire-globe" as SimEngineMode,
  },
  {
    id: "g-earth",
    titleZh: "地球内部圈层与深源地震",
    category: "Earthquake",
    summaryZh: "地球由地壳（5–70 km）、地幔（至 2,890 km）、液态外核与固态内核组成。俯冲带冷板块插入地幔可在 300–700 km 深处引发深源地震。",
    simMode: "transparent-earth" as SimEngineMode,
  },
];
