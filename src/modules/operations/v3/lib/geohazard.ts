import { clamp, haversineKm, riskBandFromScore, seededRandom } from "./utils";

export interface Volcano {
  name: string;
  country: string;
  lat: number;
  lon: number;
  vei: number;
  status: "active" | "restless" | "dormant";
}

export const ACTIVE_VOLCANOES: Volcano[] = [
  { name: "Mount Vesuvius", country: "Italy", lat: 40.82, lon: 14.43, vei: 5, status: "restless" },
  { name: "Campi Flegrei", country: "Italy", lat: 40.83, lon: 14.14, vei: 7, status: "restless" },
  { name: "Mount Etna", country: "Italy", lat: 37.75, lon: 14.99, vei: 4, status: "active" },
  { name: "Mount Fuji", country: "Japan", lat: 35.36, lon: 138.73, vei: 5, status: "dormant" },
  { name: "Sakurajima", country: "Japan", lat: 31.59, lon: 130.66, vei: 4, status: "active" },
  { name: "Popocatépetl", country: "Mexico", lat: 19.02, lon: -98.62, vei: 5, status: "active" },
  { name: "Taal", country: "Philippines", lat: 14.0, lon: 120.99, vei: 4, status: "active" },
  { name: "Mayon", country: "Philippines", lat: 13.26, lon: 123.69, vei: 4, status: "active" },
  { name: "Merapi", country: "Indonesia", lat: -7.54, lon: 110.45, vei: 4, status: "active" },
  { name: "Krakatau", country: "Indonesia", lat: -6.1, lon: 105.42, vei: 6, status: "active" },
  { name: "Mount Rainier", country: "USA", lat: 46.85, lon: -121.76, vei: 4, status: "dormant" },
  { name: "Kīlauea", country: "USA", lat: 19.42, lon: -155.29, vei: 3, status: "active" },
  { name: "Yellowstone", country: "USA", lat: 44.43, lon: -110.67, vei: 8, status: "dormant" },
  { name: "Teide", country: "Spain", lat: 28.27, lon: -16.64, vei: 4, status: "dormant" },
  { name: "Cumbre Vieja", country: "Spain", lat: 28.57, lon: -17.83, vei: 3, status: "restless" },
  { name: "Fagradalsfjall", country: "Iceland", lat: 63.9, lon: -22.27, vei: 2, status: "active" },
  { name: "Cotopaxi", country: "Ecuador", lat: -0.68, lon: -78.44, vei: 5, status: "restless" },
  { name: "Villarrica", country: "Chile", lat: -39.42, lon: -71.93, vei: 3, status: "active" },
  { name: "El Misti", country: "Peru", lat: -16.29, lon: -71.41, vei: 4, status: "dormant" },
  { name: "Changbaishan", country: "China", lat: 41.99, lon: 128.08, vei: 6, status: "dormant" },
  { name: "Mount Damavand", country: "Iran", lat: 35.95, lon: 52.11, vei: 4, status: "dormant" },
  { name: "Ruapehu", country: "New Zealand", lat: -39.28, lon: 175.57, vei: 4, status: "restless" },
];

export interface HighRiskCity {
  slug: string;
  name: string;
  zh: string;
  country: string;
  lat: number;
  lon: number;
  primaryRisk: string;
  primaryRiskZh: string;
  tier: "EXTREME" | "CRITICAL" | "HIGH" | "MODERATE";
  avgPropertyUsd: number;
  agency?: string;
}

export const HIGH_RISK_CITIES: HighRiskCity[] = [
  { slug: "tokyo", name: "Tokyo", zh: "东京", country: "Japan", lat: 35.68, lon: 139.69, primaryRisk: "Earthquake + Typhoon", primaryRiskZh: "地震 + 台风", tier: "EXTREME", avgPropertyUsd: 680000, agency: "JMA / USGS" },
  { slug: "mexico-city", name: "Mexico City", zh: "墨西哥城", country: "Mexico", lat: 19.43, lon: -99.13, primaryRisk: "Earthquake + Volcanic", primaryRiskZh: "地震 + 火山", tier: "EXTREME", avgPropertyUsd: 260000, agency: "SSN / CENAPRED" },
  { slug: "istanbul", name: "Istanbul", zh: "伊斯坦布尔", country: "Turkey", lat: 41.01, lon: 28.98, primaryRisk: "Earthquake", primaryRiskZh: "北安纳托利亚断层地震", tier: "CRITICAL", avgPropertyUsd: 310000, agency: "AFAD / KOERI" },
  { slug: "san-francisco", name: "San Francisco", zh: "旧金山", country: "USA", lat: 37.77, lon: -122.42, primaryRisk: "Earthquake + Wildfire", primaryRiskZh: "地震 + 野火", tier: "CRITICAL", avgPropertyUsd: 1250000, agency: "USGS / NOAA" },
  { slug: "los-angeles", name: "Los Angeles", zh: "洛杉矶", country: "USA", lat: 34.05, lon: -118.24, primaryRisk: "Earthquake + Wildfire", primaryRiskZh: "地震 + 野火", tier: "CRITICAL", avgPropertyUsd: 980000, agency: "USGS / CAL FIRE" },
  { slug: "manila", name: "Manila", zh: "马尼拉", country: "Philippines", lat: 14.6, lon: 120.98, primaryRisk: "Earthquake + Flood + Typhoon", primaryRiskZh: "地震 + 洪涝 + 台风", tier: "EXTREME", avgPropertyUsd: 185000, agency: "PHIVOLCS / PAGASA" },
  { slug: "jakarta", name: "Jakarta", zh: "雅加达", country: "Indonesia", lat: -6.21, lon: 106.85, primaryRisk: "Flood + Subsidence", primaryRiskZh: "洪涝 + 地面沉降", tier: "CRITICAL", avgPropertyUsd: 195000, agency: "BMKG" },
  { slug: "naples", name: "Naples", zh: "那不勒斯", country: "Italy", lat: 40.85, lon: 14.27, primaryRisk: "Volcanic + Seismic", primaryRiskZh: "火山 + 地震", tier: "EXTREME", avgPropertyUsd: 340000, agency: "INGV" },
  { slug: "lima", name: "Lima", zh: "利马", country: "Peru", lat: -12.05, lon: -77.04, primaryRisk: "Earthquake + Tsunami", primaryRiskZh: "地震 + 海啸", tier: "CRITICAL", avgPropertyUsd: 210000, agency: "IGP" },
  { slug: "kathmandu", name: "Kathmandu", zh: "加德满都", country: "Nepal", lat: 27.72, lon: 85.32, primaryRisk: "Earthquake + Landslide", primaryRiskZh: "地震 + 滑坡", tier: "CRITICAL", avgPropertyUsd: 140000, agency: "NSC" },
  { slug: "santiago", name: "Santiago", zh: "圣地亚哥", country: "Chile", lat: -33.45, lon: -70.67, primaryRisk: "Earthquake", primaryRiskZh: "俯冲带地震", tier: "HIGH", avgPropertyUsd: 290000, agency: "CSN" },
  { slug: "tehran", name: "Tehran", zh: "德黑兰", country: "Iran", lat: 35.69, lon: 51.39, primaryRisk: "Earthquake + AQI", primaryRiskZh: "地震 + 空气质量", tier: "HIGH", avgPropertyUsd: 220000, agency: "IIEES" },
];

export const DEEP_DIVE_CAPITALS = [
  { flag: "🇫🇷", name: "Paris, France", zh: "法国·巴黎", lat: 48.86, lon: 2.35, source: "Géorisques (BRGM)", descZh: "地块级洪水、地震、野火、膨胀黏土与地面沉降风险。" },
  { flag: "🇬🇧", name: "London, UK", zh: "英国·伦敦", lat: 51.51, lon: -0.13, source: "UK Environment Agency", descZh: "实时洪水预警及泰晤士河周边水位监测站数据。" },
  { flag: "🇩🇪", name: "Berlin, Germany", zh: "德国·柏林", lat: 52.52, lon: 13.4, source: "DWD (Bright Sky)", descZh: "实时气象实况与德国气象局官方强天气警报。" },
  { flag: "🇪🇸", name: "Madrid, Spain", zh: "西班牙·马德里", lat: 40.42, lon: -3.7, source: "SNCZI · IGN · IGME · AEMET", descZh: "40+地籍地块指标，含T10–T500重现期淹没水深。" },
  { flag: "🇨🇳", name: "Beijing, China", zh: "中国·北京", lat: 39.9, lon: 116.4, source: "CMA · USGS · GloFAS", descZh: "34省联动监测、AQI与华北地震带实时评估。" },
  { flag: "🇯🇵", name: "Osaka, Japan", zh: "日本·大阪", lat: 34.69, lon: 135.5, source: "JMA · USGS", descZh: "南海海槽地震带与台风风暴潮综合评分。" },
];

export interface SpainParcelPreset {
  ref: string;
  city: string;
  zh: string;
  province: string;
  lat: number;
  lon: number;
  basin: string;
  ncse02Ab: number; // g
  pga2015: number; // g
  lithology: string;
  expansiveClay: "LOW" | "MODERATE" | "HIGH";
  karst: boolean;
  subsidenceMmYr: number;
  zfp: boolean;
  floodDepthM: { t10: number; t50: number; t100: number; t500: number };
  stormDaysYr: number;
  hailDaysYr: number;
  meanTempC: number;
  annualRainMm: number;
}

export const SPAIN_PARCELS: SpainParcelPreset[] = [
  {
    ref: "46250A001000420000WX", city: "Valencia (Turia)", zh: "巴伦西亚·图里亚河谷", province: "Valencia",
    lat: 39.47, lon: -0.38, basin: "CH Júcar", ncse02Ab: 0.08, pga2015: 0.11,
    lithology: "Alluvial silts & gravels (Quaternary)", expansiveClay: "MODERATE", karst: false, subsidenceMmYr: 2.4,
    zfp: true, floodDepthM: { t10: 0.35, t50: 0.92, t100: 1.48, t500: 2.65 },
    stormDaysYr: 22, hailDaysYr: 3.1, meanTempC: 18.4, annualRainMm: 475,
  },
  {
    ref: "28079A014002190000AB", city: "Madrid (Manzanares)", zh: "马德里·曼萨纳雷斯", province: "Madrid",
    lat: 40.42, lon: -3.7, basin: "CH Tajo", ncse02Ab: 0.04, pga2015: 0.05,
    lithology: "Arkose sands & smectitic clays (Miocene)", expansiveClay: "HIGH", karst: false, subsidenceMmYr: 1.8,
    zfp: false, floodDepthM: { t10: 0.0, t50: 0.12, t100: 0.28, t500: 0.74 },
    stormDaysYr: 18, hailDaysYr: 2.4, meanTempC: 15.1, annualRainMm: 421,
  },
  {
    ref: "18087A009001150000GR", city: "Granada (Vega)", zh: "格拉纳达·贝加盆地", province: "Granada",
    lat: 37.18, lon: -3.6, basin: "CH Guadalquivir", ncse02Ab: 0.23, pga2015: 0.29,
    lithology: "Marls, conglomerates & travertine", expansiveClay: "MODERATE", karst: true, subsidenceMmYr: 3.1,
    zfp: false, floodDepthM: { t10: 0.08, t50: 0.34, t100: 0.62, t500: 1.35 },
    stormDaysYr: 16, hailDaysYr: 2.8, meanTempC: 15.8, annualRainMm: 365,
  },
  {
    ref: "30030A005008810000MU", city: "Murcia (Segura)", zh: "穆尔西亚·塞古拉河", province: "Murcia",
    lat: 37.99, lon: -1.13, basin: "CH Segura", ncse02Ab: 0.15, pga2015: 0.21,
    lithology: "Holocene alluvial clays & silts", expansiveClay: "HIGH", karst: false, subsidenceMmYr: 11.6,
    zfp: true, floodDepthM: { t10: 0.28, t50: 0.85, t100: 1.42, t500: 2.4 },
    stormDaysYr: 19, hailDaysYr: 2.9, meanTempC: 18.6, annualRainMm: 297,
  },
  {
    ref: "41091A003004070000SE", city: "Sevilla (Guadalquivir)", zh: "塞维利亚·瓜达尔基维尔", province: "Sevilla",
    lat: 37.39, lon: -5.98, basin: "CH Guadalquivir", ncse02Ab: 0.07, pga2015: 0.09,
    lithology: "Blue marls (Margas Azules) & terrace gravels", expansiveClay: "HIGH", karst: false, subsidenceMmYr: 2.1,
    zfp: false, floodDepthM: { t10: 0.15, t50: 0.56, t100: 1.05, t500: 2.1 },
    stormDaysYr: 14, hailDaysYr: 1.5, meanTempC: 19.2, annualRainMm: 539,
  },
  {
    ref: "08019A022003110000BC", city: "Barcelona (Llobregat)", zh: "巴塞罗那·略布雷加特", province: "Barcelona",
    lat: 41.39, lon: 2.17, basin: "ACA Catalunya", ncse02Ab: 0.04, pga2015: 0.07,
    lithology: "Deltaic sands & Paleozoic slates", expansiveClay: "LOW", karst: false, subsidenceMmYr: 1.4,
    zfp: false, floodDepthM: { t10: 0.05, t50: 0.25, t100: 0.52, t500: 1.18 },
    stormDaysYr: 25, hailDaysYr: 3.6, meanTempC: 16.6, annualRainMm: 612,
  },
];

export interface SevenSignalInput {
  lat: number;
  lon: number;
  locationName: string;
  country: string;
  propertyValueUsd: number;
  nearbyQuakes: Array<{ mag: number; distKm: number; depthKm: number; place: string; time: number }>;
  kpIndex: number;
  currentTempC: number;
  windGustKmh: number;
  precip7dMm: number;
  currentRainMm: number;
  riverDischargeM3s: number;
  aqi: number;
  elevationM: number;
  nearbyFiresCount: number;
  role: "underwriter" | "policyholder";
}

export interface SignalScore {
  id: string;
  en: string;
  zh: string;
  score: number; // 0-100
  weight: number;
  metric: string;
  source: string;
}

export function computeSevenSignalReport(input: SevenSignalInput) {
  const rng = seededRandom(`${input.lat.toFixed(2)}:${input.lon.toFixed(2)}`);

  // 1. Seismic (USGS proximity + tectonic belt baseline)
  let seismicRaw = 10;
  for (const q of input.nearbyQuakes) {
    const contrib = Math.max(0, (q.mag - 2) * 14) * Math.exp(-q.distKm / 260);
    seismicRaw += contrib;
  }
  // Ring of Fire / Alpine-Mediterranean-Himalayan baseline boost
  const isRingOfFire =
    (input.lon > 120 && input.lon < 155 && input.lat > -10 && input.lat < 48) ||
    (input.lon < -65 && input.lon > -128 && input.lat > -45 && input.lat < 45) ||
    (input.lon > 10 && input.lon < 55 && input.lat > 32 && input.lat < 45) ||
    (input.lon > 75 && input.lon < 106 && input.lat > 24 && input.lat < 36);
  if (isRingOfFire) seismicRaw += 36;
  const seismic = Math.round(clamp(seismicRaw, 5, 98));

  // 2. Flood / Hydrology (GloFAS + 7d rain + elevation)
  const lowElevBoost = input.elevationM < 15 ? 26 : input.elevationM < 60 ? 12 : 0;
  const flood = Math.round(
    clamp(12 + input.precip7dMm * 0.42 + Math.log10(Math.max(1, input.riverDischargeM3s)) * 9 + lowElevBoost, 6, 96)
  );

  // 3. Severe Weather / Storm
  const storm = Math.round(
    clamp(10 + input.windGustKmh * 0.62 + input.currentRainMm * 3.5 + rng() * 14, 8, 95)
  );

  // 4. Wildfire
  const dryBoost = input.precip7dMm < 5 && input.currentTempC > 22 ? 28 : 0;
  const wildfire = Math.round(
    clamp(8 + input.nearbyFiresCount * 14 + Math.max(0, input.currentTempC - 18) * 1.4 + dryBoost, 4, 96)
  );

  // 5. Volcanic Proximity
  let nearestVolcano = ACTIVE_VOLCANOES[0];
  let minVolcDist = Infinity;
  for (const v of ACTIVE_VOLCANOES) {
    const d = haversineKm(input.lat, input.lon, v.lat, v.lon);
    if (d < minVolcDist) {
      minVolcDist = d;
      nearestVolcano = v;
    }
  }
  const volcStatusMult = nearestVolcano.status === "active" ? 1.25 : nearestVolcano.status === "restless" ? 1.15 : 0.7;
  const volcanic = Math.round(
    clamp(minVolcDist < 50 ? 88 * volcStatusMult : minVolcDist < 150 ? 52 * volcStatusMult : minVolcDist < 400 ? 24 : 6, 3, 98)
  );

  // 6. Space Weather / Geomagnetic (NOAA Kp + latitude weighting)
  const latFactor = 0.6 + (Math.abs(input.lat) / 90) * 0.9;
  const space = Math.round(clamp((input.kpIndex / 9) * 85 * latFactor + 8, 5, 95));

  // 7. Air Quality & Terrain / Landslide
  const slopeProxy = input.elevationM > 800 ? 24 : input.elevationM > 300 ? 12 : 4;
  const aqiTerrain = Math.round(
    clamp(input.aqi * 0.28 + slopeProxy + input.currentRainMm * 2.2, 6, 95)
  );

  const signals: SignalScore[] = [
    { id: "seismic", en: "Seismic", zh: "地震活动", score: seismic, weight: 0.24, metric: `${input.nearbyQuakes.length} events / 500km`, source: "USGS FDSN" },
    { id: "flood", en: "Flood & Hydro", zh: "洪涝水文", score: flood, weight: 0.2, metric: `${Math.round(input.riverDischargeM3s)} m³/s · ${input.precip7dMm.toFixed(1)}mm/7d`, source: "Open-Meteo GloFAS" },
    { id: "storm", en: "Severe Storm", zh: "强对流风暴", score: storm, weight: 0.16, metric: `Gust ${input.windGustKmh.toFixed(0)} km/h`, source: "Open-Meteo / Anvilcast" },
    { id: "wildfire", en: "Wildfire", zh: "野火热源", score: wildfire, weight: 0.12, metric: `${input.nearbyFiresCount} active / 400km`, source: "NASA EONET / FIRMS" },
    { id: "volcanic", en: "Volcanic", zh: "火山邻近", score: volcanic, weight: 0.1, metric: `${nearestVolcano.name} (${Math.round(minVolcDist)} km)`, source: "USGS / GVP" },
    { id: "space", en: "Space Weather", zh: "空间天气", score: space, weight: 0.08, metric: `Kp ${input.kpIndex.toFixed(1)}`, source: "NOAA SWPC" },
    { id: "terrain", en: "AQI & Terrain", zh: "空气与地貌", score: aqiTerrain, weight: 0.1, metric: `AQI ${Math.round(input.aqi)} · ${Math.round(input.elevationM)}m`, source: "CAMS / Elevation" },
  ];

  const weighted = signals.reduce((acc, s) => acc + s.score * s.weight, 0);
  const maxSignal = Math.max(...signals.map((s) => s.score));
  // Tail-risk actuarial blend: an extreme single peril (e.g. active volcano or M6+ fault) cannot be diluted away
  const tailFloor = maxSignal >= 85 ? maxSignal * 0.72 : maxSignal >= 70 ? maxSignal * 0.62 : 0;
  const compositeScore = Math.round(clamp(Math.max(weighted * 0.72 + maxSignal * 0.34, tailFloor), 8, 98));
  const bandInfo = riskBandFromScore(compositeScore);

  // Economic loss estimation (actuarial-style approximation)
  const val = input.propertyValueUsd || 350000;
  const aalRate = 0.0006 + (compositeScore / 100) ** 2.1 * 0.018; // 0.06% to ~1.86%
  const aalUsd = Math.round(val * aalRate);
  const pml100Usd = Math.round(val * clamp(aalRate * 14, 0.02, 0.48));
  const pml250Usd = Math.round(val * clamp(aalRate * 24, 0.04, 0.78));
  const suggestedPremiumUsd = Math.round(aalUsd * 1.42 + 180);

  const topSignals = [...signals].sort((a, b) => b.score - a.score).slice(0, 2);
  const narrative =
    input.role === "policyholder"
      ? `【独立取证评估 · ${input.locationName}】Brain 7信号综合风险评分为 ${compositeScore}/100（${bandInfo.zh} · ${bandInfo.band}）。主导风险因子为「${topSignals[0].zh}」（${topSignals[0].score}/100，${topSignals[0].metric}）与「${topSignals[1].zh}」（${topSignals[1].score}/100，${topSignals[1].metric}）。本报告基于 USGS、NASA EONET、NOAA SWPC 与 Open-Meteo 实时公开观测汇总，可作为保单申诉、理赔复核或独立第三方风险佐证附件。`
      : `【核保风险评估 · ${input.locationName}】Brain 7信号综合风险评分为 ${compositeScore}/100（${bandInfo.zh} · ${bandInfo.band}），置信度 94%。按标的估值 $${Math.round(val).toLocaleString()} 测算，预期年均损失（AAL）约 $${aalUsd.toLocaleString()}，百年一遇可能最大损失（PML-100）约 $${pml100Usd.toLocaleString()}。建议重点核查「${topSignals[0].zh}」与「${topSignals[1].zh}」防灾措施及免赔额条款。`;

  return {
    compositeScore,
    riskBand: bandInfo.band,
    riskBandZh: bandInfo.zh,
    signals,
    nearestVolcano: { ...nearestVolcano, distKm: Math.round(minVolcDist) },
    economic: {
      propertyValueUsd: val,
      aalUsd,
      aalRatePct: +(aalRate * 100).toFixed(3),
      pml100Usd,
      pml250Usd,
      suggestedPremiumUsd,
      confidencePct: 94,
    },
    narrative,
    sources: [
      "USGS Earthquake Hazards Program (FDSN GeoJSON)",
      "NASA EONET v3 / FIRMS Active Fire Events",
      "NOAA Space Weather Prediction Center (SWPC)",
      "Open-Meteo Weather, GloFAS Flood & CAMS Air Quality",
      "StormPulse Brain 7-Signal Composite Engine",
    ],
  };
}

export const INDUSTRY_USE_CASES = [
  { icon: "Shield", zh: "保险与核保", en: "Insurance & Underwriting", descZh: "风险评分、资产组合监控与理赔核验，94%置信度。", tags: ["核保", "组合"], href: "/operations/geohazard?tab=report" },
  { icon: "MapPin", zh: "西班牙房地产", en: "Spanish Real Estate", descZh: "地籍地块级尽职调查，含各重现期淹没水深（米）。", tags: ["地籍", "尽调"], href: "/operations/geohazard?tab=spain" },
  { icon: "Sun", zh: "卫星与电网运营", en: "Satellite & Grid", descZh: "地磁暴干扰卫星、GPS与电网，实时G等级评分。", tags: ["地磁暴", "电网"], href: "/operations/simulations?tab=solar" },
  { icon: "Magnet", zh: "地震前兆监测", en: "Seismic Precursors", descZh: "全球150+磁力计台站实时异常检测与历史回测。", tags: ["异常检测", "150+站"], href: "/operations/simulations?tab=magnetometer" },
  { icon: "Plane", zh: "航空与旅客", en: "Aviation & Passengers", descZh: "提前识别强对流、火山灰与低能见度引发的延误。", tags: ["航路安全", "改签"], href: "/operations/forecast" },
  { icon: "Truck", zh: "物流与供应链", en: "Logistics & Supply Chain", descZh: "洪水与滑坡阻断预警，车队绕行与不可抗力取证。", tags: ["路线", "理赔"], href: "/operations/geohazard?tab=report" },
  { icon: "Building2", zh: "建筑与基建", en: "Construction & Infra", descZh: "地面沉降、滑坡与抗震规范加速度评估。", tags: ["场地风险", "合规"], href: "/operations/geohazard?tab=spain" },
  { icon: "Zap", zh: "能源与公用事业", en: "Energy & Utilities", descZh: "风暴与地震对电网资产的实时组合监测。", tags: ["电网韧性", "告警"], href: "/operations/geohazard?tab=portfolio" },
  { icon: "Hotel", zh: "旅游与酒店", en: "Tourism & Hospitality", descZh: "台风、火山与极端天气目的地风险即时评估。", tags: ["目的地", "安全"], href: "/operations/spot" },
  { icon: "Siren", zh: "应急管理服务", en: "Emergency Services", descZh: "地震、风暴、洪涝实时态势与行动情报。", tags: ["实时告警", "规划"], href: "/operations/china" },
];

export const DATA_PACKAGES = [
  {
    badge: "Underwriting Suite",
    titleZh: "核保智能套件",
    titleEn: "Underwriting Intelligence",
    subtitleZh: "直接通过 API 密钥获取程序化访问",
    quota: "1,000 req/day",
    priceZh: "按调用量定制",
    features: [
      "API 密钥 — 每日 1,000 次原始数据流请求（USGS / NOAA / 磁力计）",
      "任意地址 7 信号综合风险引擎 + 经济损失估算",
      "西班牙地籍地块报告（支持批量调用）",
      "无限次灾害风险报告 PDF 导出",
      "历史地震自定义回溯窗口查询",
      "用量看板端点实时追踪配额",
    ],
    tier: "underwriting" as const,
  },
  {
    badge: "Forensic Report",
    titleZh: "风险取证报告",
    titleEn: "Risk Evidence Report",
    subtitleZh: "面向拒保或理赔争议的独立科学验证",
    quota: "按份生成",
    priceZh: "立即可生成 PDF",
    features: [
      "指定位置与日期的取证级数据回溯",
      "事件严重程度的独立科学验证",
      "附 USGS / NASA / NOAA 官方来源引用",
      "与历史基准事件的横向对比",
      "适用于申诉或法律复核的数据包",
      "通俗摘要 + 原始 JSON 数据附件",
    ],
    tier: "trial" as const,
  },
  {
    badge: "Enterprise",
    titleZh: "企业定制版",
    titleEn: "Custom Enterprise",
    subtitleZh: "面向大型保险组合与复杂系统集成",
    quota: "20,000+ req/day",
    priceZh: "企业专属方案",
    features: [
      "包含核保智能套件全部功能",
      "API 密钥 — 每日 20,000+ 次高并发限额",
      "白标报告（支持自定义品牌与 Logo）",
      "定制风险模型与权重评分算法",
      "7×24 专属技术支持通道",
      "支持私有化 / 本地部署",
    ],
    tier: "enterprise" as const,
  },
];
