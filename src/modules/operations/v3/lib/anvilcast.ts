import { classifySpcFromProbs, pad2, seededRandom, type SpcCategory } from "./utils";

export const ANVILCAST_CDN = "https://data.anvilcast.com";
export const DEFAULT_RUN = "wn3/a/2026121000";
export const MAX_DAYS = 14;

export interface HazardDef {
  id: string;
  en: string;
  zh: string;
  abbr: string;
  group: "core" | "trial" | "spread";
  color: string;
  unit: string;
  descZh: string;
  descEn: string;
}

export const HAZARDS: HazardDef[] = [
  { id: "categorical", en: "Categorical", zh: "综合", abbr: "CAT", group: "core", color: "#f59e0b", unit: "SPC", descZh: "SPC风格综合分级展望（TSTM至HIGH）", descEn: "SPC-style combined categorical risk outlook" },
  { id: "tornado", en: "Tornado", zh: "龙卷风", abbr: "TOR", group: "core", color: "#ef4444", unit: "%", descZh: "40公里范围内发生龙卷风的概率", descEn: "Probability of a tornado within 40 km" },
  { id: "hail", en: "Hail", zh: "冰雹", abbr: "HAIL", group: "core", color: "#eab308", unit: "%", descZh: "40公里范围内发生强冰雹（≥1英寸）概率", descEn: "Probability of severe hail (≥1 in) within 40 km" },
  { id: "wind", en: "Wind", zh: "大风", abbr: "WIND", group: "core", color: "#f97316", unit: "%", descZh: "40公里范围内破坏性大风（≥50节）概率", descEn: "Probability of damaging wind (≥50 kt) within 40 km" },
  { id: "lightning", en: "Lightning", zh: "闪电", abbr: "LTG", group: "core", color: "#38bdf8", unit: "%", descZh: "40公里范围内发生云地闪电概率", descEn: "Probability of cloud-to-ground lightning" },
  { id: "hazards", en: "All Hazards", zh: "多灾种", abbr: "HAZ", group: "core", color: "#a855f7", unit: "%", descZh: "三类主要强对流灾害叠加视图", descEn: "Combined severe hazard overlay" },
  // Trial layers (13-layer Storm Center suite)
  { id: "flash_flood", en: "Flash Flood", zh: "山洪", abbr: "FF", group: "trial", color: "#06b6d4", unit: "%", descZh: "短时强降水诱发山洪暴发概率（试验）", descEn: "Flash flood probability (trial)" },
  { id: "heavy_rain", en: "Heavy Rain", zh: "暴雨", abbr: "RAIN", group: "trial", color: "#3b82f6", unit: "%", descZh: "24小时强降水超阈值概率（试验）", descEn: "Heavy rainfall threshold probability (trial)" },
  { id: "gusts", en: "Gusts 90+", zh: "强阵风", abbr: "GUST", group: "trial", color: "#fb923c", unit: "%", descZh: "非对流/对流 90+ km/h 强阵风概率（试验）", descEn: "90+ km/h wind gust probability (trial)" },
  { id: "snow", en: "Snow", zh: "降雪", abbr: "SNOW", group: "trial", color: "#93c5fd", unit: "%", descZh: "显著降雪过程概率（试验）", descEn: "Significant snowfall probability (trial)" },
  { id: "freezing_rain", en: "Freezing Rain", zh: "冻雨", abbr: "FZRA", group: "trial", color: "#c084fc", unit: "%", descZh: "冻雨与道路结冰概率（试验）", descEn: "Freezing rain probability (trial)" },
  { id: "fog", en: "Fog", zh: "大雾", abbr: "FOG", group: "trial", color: "#94a3b8", unit: "%", descZh: "浓雾发生概率（试验）", descEn: "Dense fog probability (trial)" },
  { id: "low_cloud", en: "Low Cloud", zh: "低云", abbr: "CLD", group: "trial", color: "#64748b", unit: "%", descZh: "低云幕（航空影响）概率（试验）", descEn: "Low ceiling cloud probability (trial)" },
  { id: "low_visibility", en: "Low Visibility", zh: "低能见度", abbr: "VIS", group: "trial", color: "#475569", unit: "%", descZh: "低能见度（<1 km）概率（试验）", descEn: "Low visibility (<1 km) probability (trial)" },
  // Spread layers (32-member pooled)
  { id: "quarter_categorical", en: "Stormier Quarter", zh: "偏强25%·综合", abbr: "SQ", group: "spread", color: "#ec4899", unit: "SPC", descZh: "32成员集合中至少四分之一达到的偏强情景", descEn: "Level reached by at least 25% of 32-member ensemble" },
  { id: "quarter_tornado", en: "Stormier: Tornado", zh: "偏强25%·龙卷", abbr: "SQ-T", group: "spread", color: "#f43f5e", unit: "%", descZh: "偏强情景龙卷风概率", descEn: "Stormier-quarter tornado probability" },
  { id: "quarter_hail", en: "Stormier: Hail", zh: "偏强25%·冰雹", abbr: "SQ-H", group: "spread", color: "#facc15", unit: "%", descZh: "偏强情景冰雹概率", descEn: "Stormier-quarter hail probability" },
  { id: "quarter_wind", en: "Stormier: Wind", zh: "偏强25%·大风", abbr: "SQ-W", group: "spread", color: "#fb7185", unit: "%", descZh: "偏强情景大风概率", descEn: "Stormier-quarter wind probability" },
];

export const STORM_CENTER_13_LAYERS = [
  "categorical", "tornado", "hail", "wind", "lightning",
  "flash_flood", "heavy_rain", "gusts", "snow", "freezing_rain",
  "fog", "low_cloud", "low_visibility",
];

export interface RegionDef {
  code: string;
  id: string;
  en: string;
  zh: string;
  group: "global" | "americas" | "europe" | "africa" | "apac";
  dayStart: number;
  labelTz?: number;
  center: [number, number]; // [lon, lat]
  scale: number;
  experimental?: boolean;
  bounds: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
  hotspots: Array<{ lat: number; lon: number; zh: string; en: string }>;
}

export const REGIONS: RegionDef[] = [
  {
    code: "gl", id: "global", en: "Global", zh: "全球", group: "global", dayStart: 0,
    center: [10, 18], scale: 135, experimental: true, bounds: [-175, -60, 175, 72],
    hotspots: [
      { lat: -35.0, lon: -68.25, zh: "阿根廷门多萨省南部", en: "Southern Mendoza, Argentina" },
      { lat: 46.75, lon: -0.5, zh: "法国西部卢瓦尔河一带", en: "Loire Valley, France" },
      { lat: 35.4, lon: -97.5, zh: "美国俄克拉荷马州中部", en: "Central Oklahoma, USA" },
      { lat: -25.75, lon: 126.5, zh: "澳大利亚西澳吉布森沙漠", en: "Gibson Desert, Australia" },
    ],
  },
  {
    code: "us", id: "usa", en: "United States", zh: "美国", group: "americas", dayStart: 12,
    center: [-96, 38], scale: 680, bounds: [-126, 23, -66, 51],
    hotspots: [
      { lat: 35.2, lon: -97.4, zh: "俄克拉荷马州诺曼附近", en: "Near Norman, OK" },
      { lat: 32.8, lon: -96.8, zh: "得克萨斯州达拉斯—沃斯堡", en: "Dallas-Fort Worth, TX" },
      { lat: 38.6, lon: -90.2, zh: "密苏里州圣路易斯一带", en: "St. Louis, MO" },
      { lat: 33.5, lon: -86.8, zh: "亚拉巴马州伯明翰附近", en: "Birmingham, AL" },
      { lat: 30.2, lon: -92.0, zh: "路易斯安那州拉斐特", en: "Lafayette, LA" },
    ],
  },
  {
    code: "ca", id: "can", en: "Canada", zh: "加拿大", group: "americas", dayStart: 12,
    center: [-98, 56], scale: 460, experimental: true, bounds: [-140, 42, -52, 70],
    hotspots: [
      { lat: 51.0, lon: -114.0, zh: "艾伯塔省卡尔加里", en: "Calgary, AB" },
      { lat: 43.7, lon: -79.4, zh: "安大略省南部多伦多", en: "Southern Ontario" },
    ],
  },
  {
    code: "mx", id: "mex", en: "Mexico", zh: "墨西哥", group: "americas", dayStart: 12,
    center: [-102, 23], scale: 820, experimental: true, bounds: [-118, 14, -86, 33],
    hotspots: [
      { lat: 25.7, lon: -100.3, zh: "新莱昂州蒙特雷", en: "Monterrey, NL" },
      { lat: 28.6, lon: -106.1, zh: "奇瓦瓦州中部", en: "Chihuahua" },
    ],
  },
  {
    code: "cm", id: "cam", en: "Central America", zh: "中美洲", group: "americas", dayStart: 12,
    center: [-85, 14], scale: 1100, experimental: true, bounds: [-96, 6, -74, 22],
    hotspots: [{ lat: 14.6, lon: -90.5, zh: "危地马拉高原", en: "Guatemala Highlands" }],
  },
  {
    code: "co", id: "col", en: "Colombia", zh: "哥伦比亚", group: "americas", dayStart: 12,
    center: [-74, 4], scale: 1250, experimental: true, bounds: [-82, -5, -66, 13],
    hotspots: [{ lat: 4.7, lon: -74.1, zh: "波哥大高原及马格达莱纳谷", en: "Bogotá / Magdalena Valley" }],
  },
  {
    code: "br", id: "bra", en: "Brazil", zh: "巴西", group: "americas", dayStart: 12,
    center: [-52, -14], scale: 520, experimental: true, bounds: [-74, -34, -34, 6],
    hotspots: [
      { lat: -25.4, lon: -49.3, zh: "巴拉那州库里蒂巴", en: "Curitiba, PR" },
      { lat: -29.7, lon: -53.8, zh: "南里奥格兰德州中部", en: "Rio Grande do Sul" },
    ],
  },
  {
    code: "ar", id: "arg", en: "Argentina", zh: "阿根廷", group: "americas", dayStart: 12,
    center: [-64, -34], scale: 580, experimental: true, bounds: [-76, -55, -52, -21],
    hotspots: [
      { lat: -31.75, lon: -64.0, zh: "科尔多瓦附近", en: "Near Córdoba" },
      { lat: -35.0, lon: -68.25, zh: "门多萨省南部", en: "Southern Mendoza" },
    ],
  },
  {
    code: "sa", id: "sam", en: "South America", zh: "南美洲", group: "americas", dayStart: 12,
    center: [-60, -22], scale: 360, experimental: true, bounds: [-84, -56, -34, 13],
    hotspots: [
      { lat: -32.0, lon: -65.0, zh: "阿根廷圣路易斯省梅尔洛附近", en: "Merlo, San Luis, Argentina" },
      { lat: -35.0, lon: -68.25, zh: "阿根廷门多萨省南部（圣拉斐尔以南）", en: "South of San Rafael, Mendoza" },
      { lat: -30.25, lon: -63.0, zh: "阿根廷科尔多瓦省北部", en: "Northern Córdoba, Argentina" },
      { lat: -27.4, lon: -55.9, zh: "巴拉圭—阿根廷边境", en: "Paraguay-Argentina border" },
    ],
  },
  {
    code: "eu", id: "eur", en: "Europe", zh: "欧洲", group: "europe", dayStart: 6,
    center: [12, 50], scale: 560, experimental: true, bounds: [-15, 34, 42, 68],
    hotspots: [
      { lat: 60.25, lon: 5.25, zh: "挪威卑尔根附近", en: "Near Bergen, Norway" },
      { lat: 46.75, lon: -0.5, zh: "法国西部卢瓦尔河一带", en: "Loire Valley, France" },
      { lat: 40.0, lon: 8.5, zh: "意大利撒丁岛西部", en: "Western Sardinia, Italy" },
      { lat: 45.4, lon: 11.9, zh: "意大利波河平原—亚得里亚海", en: "Po Valley, Italy" },
    ],
  },
  {
    code: "fr", id: "fra", en: "France", zh: "法国", group: "europe", dayStart: 6,
    center: [2.5, 46.6], scale: 1650, experimental: true, bounds: [-6, 41, 10, 52],
    hotspots: [{ lat: 46.75, lon: -0.5, zh: "卢瓦尔河谷索米尔附近", en: "Near Saumur, Loire" }],
  },
  {
    code: "de", id: "deu", en: "Germany", zh: "德国", group: "europe", dayStart: 6,
    center: [10.4, 51.1], scale: 1850, experimental: true, bounds: [5, 47, 16, 56],
    hotspots: [{ lat: 48.8, lon: 9.2, zh: "巴登-符腾堡州斯图加特", en: "Stuttgart, BW" }],
  },
  {
    code: "it", id: "ita", en: "Italy", zh: "意大利", group: "europe", dayStart: 6,
    center: [12.5, 42.5], scale: 1550, experimental: true, bounds: [6, 36, 19, 48],
    hotspots: [{ lat: 45.1, lon: 10.8, zh: "波河平原曼托瓦", en: "Po Valley, Italy" }],
  },
  {
    code: "pl", id: "pol", en: "Poland", zh: "波兰", group: "europe", dayStart: 6,
    center: [19.1, 52.0], scale: 1850, experimental: true, bounds: [13, 48.5, 25, 55.5],
    hotspots: [{ lat: 51.8, lon: 19.5, zh: "波兰中部罗兹", en: "Łódź, Poland" }],
  },
  {
    code: "tr", id: "tur", en: "Türkiye", zh: "土耳其", group: "europe", dayStart: 6,
    center: [35.2, 39.0], scale: 1300, experimental: true, bounds: [25, 35, 45, 43],
    hotspots: [{ lat: 36.9, lon: 30.7, zh: "安塔利亚沿海", en: "Antalya Coast" }],
  },
  {
    code: "me", id: "mea", en: "Middle East", zh: "中东", group: "europe", dayStart: 6,
    center: [45, 28], scale: 680, experimental: true, bounds: [28, 12, 62, 42],
    hotspots: [{ lat: 25.2, lon: 55.3, zh: "波斯湾南岸", en: "Southern Persian Gulf" }],
  },
  {
    code: "af", id: "afr", en: "Africa", zh: "非洲", group: "africa", dayStart: 6,
    center: [20, 2], scale: 340, experimental: true, bounds: [-20, -36, 52, 38],
    hotspots: [{ lat: -26.2, lon: 28.0, zh: "南非豪滕高原", en: "Gauteng Highveld, SA" }],
  },
  {
    code: "wf", id: "waf", en: "West Africa", zh: "西非", group: "africa", dayStart: 6,
    center: [-2, 11], scale: 780, experimental: true, bounds: [-18, 2, 16, 22],
    hotspots: [{ lat: 9.1, lon: 7.5, zh: "尼日利亚中部", en: "Central Nigeria" }],
  },
  {
    code: "ef", id: "eaf", en: "East Africa", zh: "东非", group: "africa", dayStart: 6,
    center: [37, 2], scale: 760, experimental: true, bounds: [26, -12, 52, 18],
    hotspots: [{ lat: -0.4, lon: 34.7, zh: "维多利亚湖盆地", en: "Lake Victoria Basin" }],
  },
  {
    code: "sf", id: "saf", en: "Southern Africa", zh: "南部非洲", group: "africa", dayStart: 6,
    center: [24, -24], scale: 780, experimental: true, bounds: [10, -36, 38, -10],
    hotspots: [{ lat: -29.8, lon: 31.0, zh: "夸祖鲁-纳塔尔省", en: "KwaZulu-Natal, SA" }],
  },
  {
    code: "in", id: "ind", en: "India", zh: "印度", group: "apac", dayStart: 0,
    center: [80, 22], scale: 780, experimental: true, bounds: [66, 6, 98, 36],
    hotspots: [{ lat: 22.6, lon: 88.4, zh: "恒河三角洲—孟加拉", en: "Ganges Delta / Bengal" }],
  },
  {
    code: "se", id: "sea", en: "Southeast Asia", zh: "东南亚", group: "apac", dayStart: 0,
    center: [108, 10], scale: 620, experimental: true, bounds: [90, -10, 130, 26],
    hotspots: [{ lat: 13.7, lon: 100.5, zh: "泰国中部平原", en: "Central Thailand" }],
  },
  {
    code: "ph", id: "phl", en: "Philippines", zh: "菲律宾", group: "apac", dayStart: 0,
    center: [122, 13], scale: 1450, experimental: true, bounds: [115, 4, 128, 22],
    hotspots: [{ lat: 14.6, lon: 121.0, zh: "吕宋岛中部马尼拉", en: "Central Luzon" }],
  },
  {
    code: "ea", id: "eas", en: "East Asia", zh: "东亚", group: "apac", dayStart: 18, labelTz: 9,
    center: [126, 36], scale: 560, experimental: true, bounds: [100, 18, 155, 55],
    hotspots: [
      { lat: 24.1, lon: 120.7, zh: "中国台湾西部沿海", en: "Western Taiwan" },
      { lat: 36.6, lon: 136.6, zh: "日本本州日本海一侧（北陆）", en: "Hokuriku Coast, Japan" },
      { lat: 31.2, lon: 121.5, zh: "长江三角洲（上海—江苏）", en: "Yangtze River Delta" },
      { lat: 23.1, lon: 113.3, zh: "珠江三角洲（广州—佛山）", en: "Pearl River Delta" },
    ],
  },
  {
    code: "au", id: "aus", en: "Australia", zh: "澳大利亚", group: "apac", dayStart: 18, labelTz: 10,
    center: [134, -27], scale: 620, experimental: true, bounds: [112, -44, 156, -10],
    hotspots: [
      { lat: -29.25, lon: 153.0, zh: "新南威尔士州北海岸格拉夫顿—拜伦湾", en: "Grafton-Byron Bay, NSW" },
      { lat: -22.0, lon: 122.25, zh: "西澳大利亚州皮尔巴拉地区", en: "Pilbara, WA" },
      { lat: -26.0, lon: 123.75, zh: "西澳大利亚州内陆威卢纳一带", en: "Wiluna, WA" },
      { lat: -27.5, lon: 153.0, zh: "昆士兰州东南部布里斯班", en: "SE Queensland" },
    ],
  },
  {
    code: "nz", id: "nzl", en: "New Zealand", zh: "新西兰", group: "apac", dayStart: 18, labelTz: 12,
    center: [173, -41], scale: 1350, experimental: true, bounds: [165, -48, 179, -33],
    hotspots: [
      { lat: -37.5, lon: 175.25, zh: "北岛怀卡托（汉密尔顿附近）", en: "Waikato, North Island" },
      { lat: -36.25, lon: 174.25, zh: "北岛奥克兰以北（沃克沃思）", en: "North of Auckland" },
      { lat: -34.75, lon: 173.5, zh: "北岛北部（凯塔亚以东）", en: "Far North, NZ" },
    ],
  },
];

export const REGION_BY_ID = Object.fromEntries(REGIONS.map((r) => [r.id, r]));
export const REGION_BY_CODE = Object.fromEntries(REGIONS.map((r) => [r.code, r]));
export const HAZARD_BY_ID = Object.fromEntries(HAZARDS.map((h) => [h.id, h]));

export function buildAnvilcastImageUrl(
  run: string,
  hazard: string,
  regionId: string,
  day: number,
  theme: "dark" | "light"
): string {
  return `${ANVILCAST_CDN}/${run}/images/${hazard}_${regionId}_day${pad2(day)}_spc_${theme}.png`;
}

export function parseRunDate(run: string): Date {
  const m = run.match(/(\d{4})(\d{2})(\d{2})(\d{2})$/);
  if (!m) return new Date("2026-12-10T00:00:00Z");
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]));
}

export function formatRunLabel(run: string): string {
  const m = run.match(/(\d{4})(\d{2})(\d{2})(\d{2})$/);
  if (!m) return run;
  return `${m[1]}-${m[2]}-${m[3]} ${m[4]}Z`;
}

export function getRunModel(run: string): string {
  if (run.startsWith("wn3/")) return "WN3";
  if (run.startsWith("weathernext/")) return "WN2";
  if (run.startsWith("aifs")) return "AIFS";
  return "WN3";
}

export function formatValidWindow(run: string, region: RegionDef, day: number): {
  windowUtc: string;
  localDateZh: string;
  localDateEn: string;
} {
  const base = parseRunDate(run);
  const start = new Date(base.getTime());
  start.setUTCHours(region.dayStart, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() + (day - 1));
  const end = new Date(start.getTime() + 24 * 3600 * 1000);

  const fmt = (d: Date) => `${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}Z`;
  const labelRef = region.labelTz
    ? new Date(start.getTime() + (region.labelTz + 6) * 3600 * 1000)
    : start;
  return {
    windowUtc: `${fmt(start)} – ${fmt(end)}`,
    localDateZh: `${labelRef.getUTCMonth() + 1}月${labelRef.getUTCDate()}日`,
    localDateEn: labelRef.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
  };
}

export interface PeakMetric {
  value: number;
  lat: number;
  lon: number;
  placeZh: string;
  placeEn: string;
}

export interface RegionDaySummary {
  run: string;
  regionId: string;
  day: number;
  category: SpcCategory;
  cig: "NONE" | "NOTABLE" | "SIGNIFICANT" | "EXTREME";
  peaks: {
    tornado: PeakMetric;
    hail: PeakMetric;
    wind: PeakMetric;
    lightning: PeakMetric;
    flash_flood: PeakMetric;
    heavy_rain: PeakMetric;
    gusts: PeakMetric;
    snow: PeakMetric;
    freezing_rain: PeakMetric;
    fog: PeakMetric;
    low_cloud: PeakMetric;
    low_visibility: PeakMetric;
  };
  tipZh: string;
  tipEn: string;
  bulletinZh: string;
  bulletinEn: string;
}

// Authentic anchored peaks for Storm Center's reference run 2026111200
const ANCHORED_PEAKS: Record<string, Partial<Record<"tornado" | "hail" | "wind" | "lightning", PeakMetric>>> = {
  "wn3/a/2026111200:usa:1": {
    tornado: { value: 10.3, lat: 33.2, lon: -92.5, placeZh: "阿肯色州南部—路易斯安那州北部", placeEn: "Southern AR / Northern LA" },
    hail: { value: 19.1, lat: 34.8, lon: -95.2, placeZh: "俄克拉荷马州东南部", placeEn: "SE Oklahoma" },
    wind: { value: 10.5, lat: 32.5, lon: -93.7, placeZh: "路易斯安那州什里夫波特附近", placeEn: "Near Shreveport, LA" },
    lightning: { value: 99.7, lat: 31.8, lon: -94.1, placeZh: "得克萨斯州东部", placeEn: "East Texas" },
  },
  "wn3/a/2026111200:eas:1": {
    tornado: { value: 0.06, lat: 24.0, lon: 120.8, placeZh: "中国台湾中部", placeEn: "Central Taiwan" },
    hail: { value: 0.06, lat: 34.5, lon: 135.5, placeZh: "日本关西海域", placeEn: "Kansai Coast, Japan" },
    wind: { value: 0.12, lat: 36.2, lon: 136.4, placeZh: "日本本州日本海一侧", placeEn: "Sea of Japan Coast" },
    lightning: { value: 30.1, lat: 22.8, lon: 121.2, placeZh: "台湾东南海域", placeEn: "SE of Taiwan" },
  },
  "wn3/a/2026111200:sam:5": {
    tornado: { value: 6.0, lat: -32.0, lon: -65.0, placeZh: "阿根廷圣路易斯省梅尔洛附近", placeEn: "Near Merlo, San Luis, AR" },
    hail: { value: 56.9, lat: -35.0, lon: -68.25, placeZh: "阿根廷门多萨省南部（圣拉斐尔以南）", placeEn: "South of San Rafael, Mendoza" },
    wind: { value: 44.0, lat: -30.25, lon: -63.0, placeZh: "阿根廷科尔多瓦省北部", placeEn: "Northern Córdoba, AR" },
    lightning: { value: 99.5, lat: -31.75, lon: -64.0, placeZh: "阿根廷科尔多瓦附近", placeEn: "Near Córdoba, AR" },
  },
  "wn3/a/2026111200:aus:5": {
    tornado: { value: 4.1, lat: -26.0, lon: 123.75, placeZh: "西澳大利亚州内陆（威卢纳一带）", placeEn: "Wiluna, WA" },
    hail: { value: 17.0, lat: -22.0, lon: 122.25, placeZh: "西澳大利亚州皮尔巴拉地区", placeEn: "Pilbara, WA" },
    wind: { value: 23.9, lat: -23.75, lon: 122.5, placeZh: "西澳大利亚州皮尔巴拉地区", placeEn: "Pilbara, WA" },
    lightning: { value: 99.9, lat: -25.75, lon: 126.5, placeZh: "西澳大利亚州吉布森沙漠一带", placeEn: "Gibson Desert, WA" },
  },
  "wn3/a/2026111200:nzl:5": {
    tornado: { value: 0.37, lat: -37.5, lon: 175.25, placeZh: "北岛怀卡托（汉密尔顿附近）", placeEn: "Waikato, NZ" },
    hail: { value: 0.12, lat: -36.25, lon: 174.25, placeZh: "北岛奥克兰以北（沃克沃思附近）", placeEn: "North of Auckland, NZ" },
    wind: { value: 1.67, lat: -37.75, lon: 174.75, placeZh: "北岛奥克兰南部（普科科希附近）", placeEn: "South Auckland, NZ" },
    lightning: { value: 32.5, lat: -34.75, lon: 173.5, placeZh: "北岛北部（凯塔亚以东）", placeEn: "Far North, NZ" },
  },
  "wn3/a/2026111200:global:5": {
    tornado: { value: 7.4, lat: 46.75, lon: -0.5, placeZh: "法国西部卢瓦尔河一带（索米尔附近）", placeEn: "Loire Valley, France" },
    hail: { value: 56.9, lat: -35.0, lon: -68.25, placeZh: "阿根廷门多萨省南部（圣拉斐尔以南）", placeEn: "Southern Mendoza, AR" },
    wind: { value: 44.0, lat: -30.25, lon: -63.0, placeZh: "阿根廷科尔多瓦省北部", placeEn: "Northern Córdoba, AR" },
    lightning: { value: 99.9, lat: -25.75, lon: 126.5, placeZh: "澳大利亚西澳吉布森沙漠一带", placeEn: "Gibson Desert, WA" },
  },
  "wn3/a/2026111200:eur:3": {
    tornado: { value: 4.2, lat: 60.25, lon: 5.25, placeZh: "挪威卑尔根附近", placeEn: "Near Bergen, Norway" },
    hail: { value: 9.5, lat: 40.0, lon: 8.5, placeZh: "意大利撒丁岛西部（奥里斯塔诺附近）", placeEn: "Western Sardinia, Italy" },
    wind: { value: 19.8, lat: 63.75, lon: 7.75, placeZh: "挪威海海域（特伦德拉格海岸以西）", placeEn: "Norwegian Sea" },
    lightning: { value: 99.9, lat: 41.0, lon: 8.0, placeZh: "地中海海域（撒丁岛西北外）", placeEn: "Mediterranean NW of Sardinia" },
  },
};

// Regional convective climatology scaling factor (Dec/Nov hemisphere-aware)
const REGION_ACTIVITY: Record<string, number> = {
  global: 1.35, sam: 1.3, arg: 1.25, bra: 1.0, aus: 1.15, usa: 0.9,
  eur: 0.72, fra: 0.65, ita: 0.75, deu: 0.5, pol: 0.45, tur: 0.6,
  eas: 0.48, sea: 0.65, phl: 0.7, ind: 0.55, nzl: 0.35, can: 0.35,
  mex: 0.55, cam: 0.55, col: 0.6, mea: 0.4, afr: 0.95, saf: 1.0,
  eaf: 0.75, waf: 0.65,
};

export function getRegionDaySummary(run: string, regionId: string, day: number): RegionDaySummary {
  const region = REGION_BY_ID[regionId] ?? REGIONS[0];
  const key = `${run}:${regionId}:${day}`;
  const rng = seededRandom(key);
  const act = REGION_ACTIVITY[regionId] ?? 0.6;
  // Synoptic wave modulation across 14 days
  const wave = 0.55 + 0.75 * Math.abs(Math.sin(day * 0.65 + (rng() * 1.4)));
  const decay = day > 8 ? 0.82 : 1.0; // slight smoothing in extended range
  const factor = act * wave * decay;

  const pickSpot = (offset: number) => {
    const hs = region.hotspots[(Math.floor(rng() * region.hotspots.length) + offset) % region.hotspots.length];
    return {
      lat: +(hs.lat + (rng() - 0.5) * 2.2).toFixed(2),
      lon: +(hs.lon + (rng() - 0.5) * 2.6).toFixed(2),
      placeZh: hs.zh,
      placeEn: hs.en,
    };
  };

  const anchored = ANCHORED_PEAKS[key] ?? {};
  const torVal = anchored.tornado?.value ?? +Math.min(34, Math.max(0.05, rng() * 12.5 * factor)).toFixed(factor < 0.4 ? 2 : 1);
  const hailVal = anchored.hail?.value ?? +Math.min(62, Math.max(0.08, rng() * 34 * factor)).toFixed(1);
  const windVal = anchored.wind?.value ?? +Math.min(58, Math.max(0.15, rng() * 32 * factor)).toFixed(1);
  const ltgVal = anchored.lightning?.value ?? +Math.min(99.9, Math.max(12, 35 + rng() * 64 * Math.min(1.2, factor + 0.25))).toFixed(1);

  const mk = (val: number, idx: number): PeakMetric => ({ value: val, ...pickSpot(idx) });
  const isCold = ["usa", "can", "eur", "deu", "pol", "eas", "global"].includes(regionId);

  const peaks = {
    tornado: anchored.tornado ?? mk(torVal, 0),
    hail: anchored.hail ?? mk(hailVal, 1),
    wind: anchored.wind ?? mk(windVal, 2),
    lightning: anchored.lightning ?? mk(ltgVal, 3),
    flash_flood: mk(+Math.min(65, (8 + rng() * 38) * Math.min(1.2, factor + 0.2)).toFixed(1), 1),
    heavy_rain: mk(+Math.min(88, (18 + rng() * 58) * Math.min(1.15, factor + 0.25)).toFixed(1), 2),
    gusts: mk(+Math.min(92, (12 + rng() * 60) * Math.min(1.2, factor + 0.2)).toFixed(1), 0),
    snow: mk(+(isCold ? 15 + rng() * 68 : rng() * 8).toFixed(1), 3),
    freezing_rain: mk(+(isCold ? 2 + rng() * 24 : rng() * 1.5).toFixed(1), 2),
    fog: mk(+(20 + rng() * 62).toFixed(1), 1),
    low_cloud: mk(+(35 + rng() * 58).toFixed(1), 0),
    low_visibility: mk(+(18 + rng() * 55).toFixed(1), 3),
  };

  const category = classifySpcFromProbs(peaks.tornado.value, peaks.hail.value, peaks.wind.value, peaks.lightning.value);
  let cig: RegionDaySummary["cig"] = "NONE";
  if (peaks.tornado.value >= 15 || peaks.hail.value >= 45 || peaks.wind.value >= 45) cig = "EXTREME";
  else if (peaks.tornado.value >= 8 || peaks.hail.value >= 25 || peaks.wind.value >= 28) cig = "SIGNIFICANT";
  else if (peaks.tornado.value >= 3 || peaks.hail.value >= 12 || peaks.wind.value >= 15) cig = "NOTABLE";

  const tipZh = `第 ${day} 天${region.zh}峰值信号：冰雹 ${peaks.hail.value}%（${peaks.hail.placeZh}）、大风 ${peaks.wind.value}%、龙卷风 ${peaks.tornado.value}%。综合图色标与 SPC 分级一致，叠加纹理代表条件强度（CIG）。`;
  const tipEn = `Day ${day} ${region.en} peak signals: Hail ${peaks.hail.value}% (${peaks.hail.placeEn}), Wind ${peaks.wind.value}%, Tornado ${peaks.tornado.value}%. Hatching overlays denote Conditional Intensity Groups (CIG).`;

  const bulletinZh = `...${region.zh}第 ${day} 天强对流概率展望（${formatRunLabel(run)} 起报）...\n综合等级：${category} · 条件强度：${cig === "EXTREME" ? "极端 (交叉线纹)" : cig === "SIGNIFICANT" ? "显著 (斜线纹)" : cig === "NOTABLE" ? "一般 (稀疏点纹)" : "无显著加成"}。\n重点关注 ${peaks.hail.placeZh} 与 ${peaks.tornado.placeZh} 一带。不稳定能量与深层风切变在局地叠加，可能触发局地强雷暴、冰雹或短时大风。本展望为实验性资料，生命安全请以官方气象预警为准。`;
  const bulletinEn = `...DAY ${day} CONVECTIVE OUTLOOK FOR ${region.en.toUpperCase()} (RUN ${formatRunLabel(run)})...\nCATEGORICAL: ${category} | CIG: ${cig}.\nPrimary corridor near ${peaks.hail.placeEn} and ${peaks.tornado.placeEn}. Overlap of buoyancy and deep-layer shear supports isolated to scattered severe convection. Experimental guidance — rely on official warnings for life safety.`;

  return { run, regionId, day, category, cig, peaks, tipZh, tipEn, bulletinZh, bulletinEn };
}

export const STORM_CENTER_SECTIONS = [
  { regionId: "usa", defaultDay: 1, defaultHazard: "categorical", badgeZh: "美国展望图", descZh: "覆盖美国本土（CONUS），13种灾害图层、第1–14天齐全，支持高清缩放拖动与14天总览。" },
  { regionId: "eas", defaultDay: 1, defaultHazard: "categorical", badgeZh: "东亚展望图（实验性）", descZh: "覆盖约 18°N–55°N、100°E–155°E（中国东部、日本列岛、朝鲜半岛、蒙古及俄罗斯远东一带）。" },
  { regionId: "sam", defaultDay: 5, defaultHazard: "categorical", badgeZh: "南美洲展望图（实验性）", descZh: "重点覆盖阿根廷中部、乌拉圭、巴拉圭与巴西南部拉普拉塔盆地——全球强对流最活跃地区之一。" },
  { regionId: "aus", defaultDay: 5, defaultHazard: "categorical", badgeZh: "澳大利亚展望图（实验性）", descZh: "覆盖澳大利亚全境，18Z–18Z 当地日期划分，追踪东海岸与西澳皮尔巴拉强对流信号。" },
  { regionId: "nzl", defaultDay: 5, defaultHazard: "categorical", badgeZh: "新西兰展望图（实验性）", descZh: "覆盖新西兰北岛与南岛，18Z–18Z 当地日期划分，呈现塔斯曼海锋面与局地强风雷暴概率。" },
  { regionId: "global", defaultDay: 5, defaultHazard: "categorical", badgeZh: "全球展望图（实验性）", descZh: "一幅世界图看遍全球陆地，快速定位「今天全世界最强的强天气信号在哪里」。" },
  { regionId: "eur", defaultDay: 3, defaultHazard: "tornado", badgeZh: "欧洲展望图（实验性）", descZh: "覆盖欧洲全境（06Z–06Z），默认打开龙卷风图层第3天，追踪大西洋气旋与地中海强对流。" },
] as const;

export const PROB_LEGEND = [
  { pct: "60%", zh: "极高", en: "Extreme", color: "#d946ef" },
  { pct: "45%", zh: "很高", en: "Very High", color: "#dc2626" },
  { pct: "30%", zh: "高", en: "High", color: "#f97316" },
  { pct: "15%", zh: "中", en: "Moderate", color: "#eab308" },
  { pct: "10%", zh: "中低", en: "Low-Mod", color: "#84cc16" },
  { pct: "5%", zh: "低", en: "Low", color: "#22c55e" },
  { pct: "2%", zh: "很低", en: "Very Low", color: "#64748b" },
];
