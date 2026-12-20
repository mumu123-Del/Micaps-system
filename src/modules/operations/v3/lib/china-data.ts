export interface ChinaRegion {
  code: string;
  zh: string;
  en: string;
  lat: number;
  lon: number;
  susceptibility: number; // terrain landslide susceptibility 0..1
}

export const CHINA_34_REGIONS: ChinaRegion[] = [
  { code: "BJ", zh: "北京", en: "Beijing", lat: 39.9, lon: 116.4, susceptibility: 0.42 },
  { code: "TJ", zh: "天津", en: "Tianjin", lat: 39.13, lon: 117.2, susceptibility: 0.2 },
  { code: "HE", zh: "河北", en: "Hebei", lat: 38.04, lon: 114.51, susceptibility: 0.48 },
  { code: "SX", zh: "山西", en: "Shanxi", lat: 37.87, lon: 112.55, susceptibility: 0.62 },
  { code: "NM", zh: "内蒙古", en: "Inner Mongolia", lat: 40.82, lon: 111.75, susceptibility: 0.35 },
  { code: "LN", zh: "辽宁", en: "Liaoning", lat: 41.8, lon: 123.43, susceptibility: 0.44 },
  { code: "JL", zh: "吉林", en: "Jilin", lat: 43.82, lon: 125.32, susceptibility: 0.4 },
  { code: "HL", zh: "黑龙江", en: "Heilongjiang", lat: 45.75, lon: 126.64, susceptibility: 0.34 },
  { code: "SH", zh: "上海", en: "Shanghai", lat: 31.23, lon: 121.47, susceptibility: 0.12 },
  { code: "JS", zh: "江苏", en: "Jiangsu", lat: 32.06, lon: 118.8, susceptibility: 0.18 },
  { code: "ZJ", zh: "浙江", en: "Zhejiang", lat: 30.27, lon: 120.15, susceptibility: 0.64 },
  { code: "AH", zh: "安徽", en: "Anhui", lat: 31.82, lon: 117.23, susceptibility: 0.45 },
  { code: "FJ", zh: "福建", en: "Fujian", lat: 26.07, lon: 119.3, susceptibility: 0.72 },
  { code: "JX", zh: "江西", en: "Jiangxi", lat: 28.68, lon: 115.86, susceptibility: 0.58 },
  { code: "SD", zh: "山东", en: "Shandong", lat: 36.65, lon: 117.12, susceptibility: 0.36 },
  { code: "HA", zh: "河南", en: "Henan", lat: 34.75, lon: 113.62, susceptibility: 0.46 },
  { code: "HB", zh: "湖北", en: "Hubei", lat: 30.59, lon: 114.3, susceptibility: 0.66 },
  { code: "HN", zh: "湖南", en: "Hunan", lat: 28.23, lon: 112.94, susceptibility: 0.68 },
  { code: "GD", zh: "广东", en: "Guangdong", lat: 23.13, lon: 113.26, susceptibility: 0.62 },
  { code: "GX", zh: "广西", en: "Guangxi", lat: 22.82, lon: 108.37, susceptibility: 0.74 },
  { code: "HI", zh: "海南", en: "Hainan", lat: 20.04, lon: 110.2, susceptibility: 0.48 },
  { code: "CQ", zh: "重庆", en: "Chongqing", lat: 29.56, lon: 106.55, susceptibility: 0.84 },
  { code: "SC", zh: "四川", en: "Sichuan", lat: 30.57, lon: 104.07, susceptibility: 0.92 },
  { code: "GZ", zh: "贵州", en: "Guizhou", lat: 26.65, lon: 106.63, susceptibility: 0.82 },
  { code: "YN", zh: "云南", en: "Yunnan", lat: 25.04, lon: 102.71, susceptibility: 0.9 },
  { code: "XZ", zh: "西藏", en: "Tibet", lat: 29.65, lon: 91.11, susceptibility: 0.88 },
  { code: "SN", zh: "陕西", en: "Shaanxi", lat: 34.34, lon: 108.94, susceptibility: 0.72 },
  { code: "GS", zh: "甘肃", en: "Gansu", lat: 36.06, lon: 103.83, susceptibility: 0.79 },
  { code: "QH", zh: "青海", en: "Qinghai", lat: 36.62, lon: 101.78, susceptibility: 0.68 },
  { code: "NX", zh: "宁夏", en: "Ningxia", lat: 38.49, lon: 106.23, susceptibility: 0.5 },
  { code: "XJ", zh: "新疆", en: "Xinjiang", lat: 43.83, lon: 87.62, susceptibility: 0.56 },
  { code: "TW", zh: "台湾", en: "Taiwan", lat: 25.03, lon: 121.56, susceptibility: 0.89 },
  { code: "HK", zh: "香港", en: "Hong Kong", lat: 22.32, lon: 114.17, susceptibility: 0.65 },
  { code: "MO", zh: "澳门", en: "Macau", lat: 22.2, lon: 113.55, susceptibility: 0.3 },
];

export interface RiverStation {
  id: string;
  zh: string;
  en: string;
  riverZh: string;
  lat: number;
  lon: number;
  tier: "MAJOR" | "MINOR";
  warningM3s: number;
  color: string;
}

export const CHINA_12_RIVERS: RiverStation[] = [
  { id: "yz-yc", zh: "长江·宜昌", en: "Yangtze (Yichang)", riverZh: "长江", lat: 30.7, lon: 111.29, tier: "MAJOR", warningM3s: 45000, color: "#38bdf8" },
  { id: "yz-wh", zh: "长江·武汉", en: "Yangtze (Wuhan)", riverZh: "长江", lat: 30.58, lon: 114.27, tier: "MAJOR", warningM3s: 55000, color: "#0ea5e9" },
  { id: "yz-dt", zh: "长江·大通", en: "Yangtze (Datong)", riverZh: "长江", lat: 30.77, lon: 117.62, tier: "MAJOR", warningM3s: 65000, color: "#0284c7" },
  { id: "pr-wz", zh: "珠江·梧州", en: "Pearl (Wuzhou)", riverZh: "珠江", lat: 23.48, lon: 111.3, tier: "MAJOR", warningM3s: 28000, color: "#22d3ee" },
  { id: "mk-jh", zh: "澜沧江·景洪", en: "Mekong (Jinghong)", riverZh: "澜沧江", lat: 22.01, lon: 100.8, tier: "MAJOR", warningM3s: 9500, color: "#2dd4bf" },
  { id: "yl-lz", zh: "雅鲁藏布江·奴下", en: "Yarlung (Nuxia)", riverZh: "雅鲁藏布江", lat: 29.46, lon: 94.57, tier: "MAJOR", warningM3s: 8000, color: "#34d399" },
  { id: "yr-lz", zh: "黄河·兰州", en: "Yellow (Lanzhou)", riverZh: "黄河", lat: 36.06, lon: 103.82, tier: "MINOR", warningM3s: 3000, color: "#f59e0b" },
  { id: "yr-zz", zh: "黄河·花园口", en: "Yellow (Zhengzhou)", riverZh: "黄河", lat: 34.91, lon: 113.66, tier: "MINOR", warningM3s: 4500, color: "#eab308" },
  { id: "yr-jn", zh: "黄河·利津", en: "Yellow (Lijin)", riverZh: "黄河", lat: 37.5, lon: 118.25, tier: "MINOR", warningM3s: 4000, color: "#fbbf24" },
  { id: "hr-bb", zh: "淮河·蚌埠", en: "Huai (Bengbu)", riverZh: "淮河", lat: 32.94, lon: 117.39, tier: "MINOR", warningM3s: 6000, color: "#a78bfa" },
  { id: "sh-hb", zh: "松花江·哈尔滨", en: "Songhua (Harbin)", riverZh: "松花江", lat: 45.77, lon: 126.62, tier: "MINOR", warningM3s: 5500, color: "#818cf8" },
  { id: "lh-tl", zh: "辽河·铁岭", en: "Liao (Tieling)", riverZh: "辽河", lat: 42.29, lon: 123.84, tier: "MINOR", warningM3s: 2200, color: "#f472b6" },
];

export const CHINA_25_AQI_CITIES = [
  { zh: "北京", en: "Beijing", lat: 39.9, lon: 116.4 },
  { zh: "上海", en: "Shanghai", lat: 31.23, lon: 121.47 },
  { zh: "广州", en: "Guangzhou", lat: 23.13, lon: 113.26 },
  { zh: "深圳", en: "Shenzhen", lat: 22.54, lon: 114.06 },
  { zh: "成都", en: "Chengdu", lat: 30.57, lon: 104.07 },
  { zh: "重庆", en: "Chongqing", lat: 29.56, lon: 106.55 },
  { zh: "武汉", en: "Wuhan", lat: 30.59, lon: 114.3 },
  { zh: "西安", en: "Xi'an", lat: 34.34, lon: 108.94 },
  { zh: "杭州", en: "Hangzhou", lat: 30.27, lon: 120.15 },
  { zh: "南京", en: "Nanjing", lat: 32.06, lon: 118.8 },
  { zh: "天津", en: "Tianjin", lat: 39.13, lon: 117.2 },
  { zh: "郑州", en: "Zhengzhou", lat: 34.75, lon: 113.62 },
  { zh: "沈阳", en: "Shenyang", lat: 41.8, lon: 123.43 },
  { zh: "哈尔滨", en: "Harbin", lat: 45.75, lon: 126.64 },
  { zh: "昆明", en: "Kunming", lat: 25.04, lon: 102.71 },
  { zh: "长沙", en: "Changsha", lat: 28.23, lon: 112.94 },
  { zh: "青岛", en: "Qingdao", lat: 36.07, lon: 120.38 },
  { zh: "厦门", en: "Xiamen", lat: 24.48, lon: 118.09 },
  { zh: "大连", en: "Dalian", lat: 38.91, lon: 121.61 },
  { zh: "济南", en: "Jinan", lat: 36.65, lon: 117.12 },
  { zh: "兰州", en: "Lanzhou", lat: 36.06, lon: 103.83 },
  { zh: "乌鲁木齐", en: "Urumqi", lat: 43.83, lon: 87.62 },
  { zh: "台北", en: "Taipei", lat: 25.03, lon: 121.56 },
  { zh: "香港", en: "Hong Kong", lat: 22.32, lon: 114.17 },
  { zh: "澳门", en: "Macau", lat: 22.2, lon: 113.55 },
];

export interface TyphoonRecord {
  id: string;
  nameEn: string;
  nameZh: string;
  year: number;
  cmaCat: "Super TY" | "STY" | "TY" | "STS";
  maxWindKmh: number;
  minPressureHpa: number;
  landfallZh: string;
  track: Array<[number, number]>; // [lon, lat]
  color: string;
}

export const TYPHOON_ARCHIVE: TyphoonRecord[] = [
  {
    id: "ragasa-2025", nameEn: "Ragasa", nameZh: "桦加沙", year: 2025, cmaCat: "Super TY",
    maxWindKmh: 225, minPressureHpa: 910, landfallZh: "巴士海峡—广东沿海", color: "#d946ef",
    track: [[134, 15], [129, 17.5], [124, 19.6], [119.5, 20.8], [115.2, 21.6], [111.5, 21.9], [108.5, 21.8]],
  },
  {
    id: "yagi-2024", nameEn: "Yagi", nameZh: "摩羯", year: 2024, cmaCat: "Super TY",
    maxWindKmh: 230, minPressureHpa: 915, landfallZh: "海南文昌—广东徐闻—越南广宁", color: "#ef4444",
    track: [[124.5, 14.5], [121.5, 17.2], [118.2, 18.8], [114.5, 19.2], [111.0, 19.6], [108.6, 20.2], [106.5, 20.9]],
  },
  {
    id: "kongrey-2024", nameEn: "Kong-rey", nameZh: "康妮", year: 2024, cmaCat: "Super TY",
    maxWindKmh: 205, minPressureHpa: 925, landfallZh: "中国台湾台东", color: "#f97316",
    track: [[132, 15.8], [128, 17.9], [124.6, 20.5], [121.4, 23.1], [120.2, 25.5], [121.8, 28.4], [125.0, 31.2]],
  },
  {
    id: "gaemi-2024", nameEn: "Gaemi", nameZh: "格美", year: 2024, cmaCat: "Super TY",
    maxWindKmh: 200, minPressureHpa: 930, landfallZh: "台湾宜兰—福建莆田", color: "#eab308",
    track: [[126.5, 16.5], [125.2, 20.2], [122.8, 23.8], [121.6, 24.6], [119.2, 25.3], [117.1, 27.6], [115.4, 30.2]],
  },
  {
    id: "doksuri-2023", nameEn: "Doksuri", nameZh: "杜苏芮", year: 2023, cmaCat: "Super TY",
    maxWindKmh: 215, minPressureHpa: 920, landfallZh: "福建晋江", color: "#38bdf8",
    track: [[129, 14.5], [124.5, 17.8], [121.2, 20.4], [119.4, 22.8], [118.6, 24.6], [117.2, 28.0], [116.1, 33.0]],
  },
  {
    id: "saola-2023", nameEn: "Saola", nameZh: "苏拉", year: 2023, cmaCat: "Super TY",
    maxWindKmh: 220, minPressureHpa: 915, landfallZh: "广东珠海—阳江", color: "#a855f7",
    track: [[123.5, 19.5], [121.0, 20.6], [118.0, 21.6], [115.0, 22.1], [112.8, 21.8], [110.2, 21.1]],
  },
  {
    id: "lekima-2019", nameEn: "Lekima", nameZh: "利奇马", year: 2019, cmaCat: "Super TY",
    maxWindKmh: 210, minPressureHpa: 920, landfallZh: "浙江温岭—山东青岛", color: "#22c55e",
    track: [[128.5, 20.5], [125.5, 23.8], [122.8, 26.8], [121.4, 28.3], [120.2, 31.8], [120.3, 35.9], [121.2, 38.5]],
  },
  {
    id: "mangkhut-2018", nameEn: "Mangkhut", nameZh: "山竹", year: 2018, cmaCat: "Super TY",
    maxWindKmh: 235, minPressureHpa: 905, landfallZh: "菲律宾吕宋—广东台山", color: "#fb7185",
    track: [[133, 14.8], [126.5, 16.5], [121.8, 18.1], [117.4, 20.2], [113.0, 21.8], [109.2, 22.9], [106.0, 23.8]],
  },
];

export const HAZARD_ENCYCLOPEDIA = [
  {
    id: "aqi",
    chipZh: "AQI 空气质量 (0–500)",
    chipEn: "AQI Scale (0–500)",
    source: "WHO / US EPA / CAMS",
    bodyZh: "0–50 优（绿色）；51–100 良（黄色）；101–150 轻度污染（橙色，敏感人群减少户外）；151–200 中度污染（红色）；201–300 重度污染（紫色）；301–500 严重污染（褐红）。",
  },
  {
    id: "pm",
    chipZh: "PM2.5 vs PM10 vs O₃",
    chipEn: "PM2.5 vs PM10 vs O₃",
    source: "WHO",
    bodyZh: "PM2.5（≤2.5μm）可深入肺泡与血液，主要来自燃烧与二次气溶胶；PM10（≤10μm）多来自扬尘与沙尘；近地面臭氧（O₃）为光化学污染物，夏季午后易超标。",
  },
  {
    id: "mag",
    chipZh: "里氏震级 vs 矩震级 Mw",
    chipEn: "Richter vs Moment Mw",
    source: "USGS",
    bodyZh: "震级每增加 1.0，释放能量约增加 31.6 倍。里氏震级（ML）在大地震（>6.5）时易饱和；现代 USGS 统一采用矩震级（Mw），直接衡量断层破裂面积与滑动量。",
  },
  {
    id: "typhoon",
    chipZh: "中国台风分级 (TD→Super TY)",
    chipEn: "CMA Typhoon Categories",
    source: "CMA",
    bodyZh: "热带低压 TD（10.8–17.1 m/s）、热带风暴 TS（17.2–24.4）、强热带风暴 STS（24.5–32.6）、台风 TY（32.7–41.4）、强台风 STY（41.5–50.9）、超强台风 Super TY（≥51.0 m/s，16级+）。",
  },
  {
    id: "river",
    chipZh: "河流流量阈值 (m³/s)",
    chipEn: "River Discharge Thresholds",
    source: "GloFAS / MWR",
    bodyZh: "GloFAS 提供未来 7 天日均径流量（m³/s）。长江大通站枯水期约 12,000 m³/s，汛期警戒常在 60,000+ m³/s；黄河花园口警戒约 4,500 m³/s，因此本页自动拆分为 MAJOR 与 MINOR 双图。",
  },
  {
    id: "frp",
    chipZh: "火点辐射功率 FRP (MW)",
    chipEn: "Fire Radiative Power (FRP)",
    source: "NASA FIRMS",
    bodyZh: "FRP 衡量卫星像元内火点释放的辐射能量（兆瓦 MW）。<10 MW 多为农田秸秆或小火；10–50 MW 为中等林火；>100 MW 代表高强度树冠火或大型野火。",
  },
  {
    id: "landslide",
    chipZh: "滑坡临近预报公式",
    chipEn: "Landslide Nowcast Formula",
    source: "Pandita Brain",
    bodyZh: "实时风险指数 = (当前小时降雨 mm × 6 + 未来7天累计降雨 mm × 0.5) × 省份地形易发性系数。四川(0.92)、云南(0.90)、台湾(0.89)、西藏(0.88) 属极高敏感区，划分为 LOW / MODERATE / HIGH / EXTREME 四档。",
  },
  {
    id: "cig",
    chipZh: "SPC 条件强度 CIG",
    chipEn: "SPC Conditional Intensity",
    source: "Anvilcast / SPC",
    bodyZh: "CIG 表示“一旦强天气发生，其达到显著强度的条件概率”。稀疏点纹=一般(Notable)，斜线纹=显著(Significant：EF2+龙卷/2英寸+冰雹/65节+大风)，交叉线纹=极端(Extreme：爆发级环境)。",
  },
];

export function aqiColor(aqi: number): { color: string; labelZh: string } {
  if (aqi <= 50) return { color: "#22c55e", labelZh: "优" };
  if (aqi <= 100) return { color: "#eab308", labelZh: "良" };
  if (aqi <= 150) return { color: "#f97316", labelZh: "轻度" };
  if (aqi <= 200) return { color: "#ef4444", labelZh: "中度" };
  if (aqi <= 300) return { color: "#a855f7", labelZh: "重度" };
  return { color: "#991b1b", labelZh: "严重" };
}

export function landslideBand(score: number): { band: "LOW" | "MODERATE" | "HIGH" | "EXTREME"; zh: string; color: string } {
  if (score >= 45) return { band: "EXTREME", zh: "极高", color: "#d946ef" };
  if (score >= 25) return { band: "HIGH", zh: "高", color: "#ef4444" };
  if (score >= 12) return { band: "MODERATE", zh: "中等", color: "#f59e0b" };
  return { band: "LOW", zh: "低", color: "#22c55e" };
}
