import { createDefaultLayerState } from '@/lib/layers';
import type { LayerStateMap, SynopticAnnotation, WarningSeverity, WarningType } from '@/lib/types';

export interface SeedStation {
  id: string;
  name: string;
  province: string;
  region: string;
  lat: number;
  lon: number;
  altitude: number;
  hasSounding: boolean;
  isFavorite: boolean;
}

export const SEED_STATIONS: SeedStation[] = [
  // 华北
  { id: '54511', name: '北京', province: '北京', region: '华北', lat: 39.80, lon: 116.47, altitude: 32, hasSounding: true, isFavorite: true },
  { id: '54527', name: '天津', province: '天津', region: '华北', lat: 39.08, lon: 117.07, altitude: 5, hasSounding: false, isFavorite: false },
  { id: '53698', name: '石家庄', province: '河北', region: '华北', lat: 38.03, lon: 114.42, altitude: 81, hasSounding: false, isFavorite: false },
  { id: '53772', name: '太原', province: '山西', region: '华北', lat: 37.78, lon: 112.55, altitude: 779, hasSounding: true, isFavorite: false },
  { id: '53463', name: '呼和浩特', province: '内蒙古', region: '华北', lat: 40.82, lon: 111.68, altitude: 1063, hasSounding: true, isFavorite: false },
  { id: '53487', name: '大同', province: '山西', region: '华北', lat: 40.10, lon: 113.33, altitude: 1067, hasSounding: false, isFavorite: false },
  { id: '53068', name: '二连浩特', province: '内蒙古', region: '华北', lat: 43.65, lon: 111.97, altitude: 965, hasSounding: true, isFavorite: false },
  { id: '54102', name: '锡林浩特', province: '内蒙古', region: '华北', lat: 43.95, lon: 116.07, altitude: 990, hasSounding: true, isFavorite: false },
  { id: '54423', name: '承德', province: '河北', region: '华北', lat: 40.97, lon: 117.93, altitude: 385, hasSounding: false, isFavorite: false },
  // 东北
  { id: '54342', name: '沈阳', province: '辽宁', region: '东北', lat: 41.73, lon: 123.52, altitude: 49, hasSounding: true, isFavorite: false },
  { id: '54662', name: '大连', province: '辽宁', region: '东北', lat: 38.90, lon: 121.63, altitude: 92, hasSounding: true, isFavorite: false },
  { id: '54161', name: '长春', province: '吉林', region: '东北', lat: 43.90, lon: 125.22, altitude: 237, hasSounding: true, isFavorite: false },
  { id: '50953', name: '哈尔滨', province: '黑龙江', region: '东北', lat: 45.75, lon: 126.77, altitude: 142, hasSounding: true, isFavorite: true },
  { id: '50527', name: '海拉尔', province: '内蒙古', region: '东北', lat: 49.22, lon: 119.75, altitude: 610, hasSounding: true, isFavorite: false },
  { id: '50774', name: '伊春', province: '黑龙江', region: '东北', lat: 47.72, lon: 128.92, altitude: 241, hasSounding: true, isFavorite: false },
  { id: '54094', name: '牡丹江', province: '黑龙江', region: '东北', lat: 44.57, lon: 129.60, altitude: 241, hasSounding: false, isFavorite: false },
  { id: '50353', name: '漠河', province: '黑龙江', region: '东北', lat: 52.97, lon: 122.52, altitude: 433, hasSounding: false, isFavorite: false },
  // 华东
  { id: '58362', name: '上海', province: '上海', region: '华东', lat: 31.40, lon: 121.46, altitude: 6, hasSounding: true, isFavorite: true },
  { id: '58238', name: '南京', province: '江苏', region: '华东', lat: 31.93, lon: 118.90, altitude: 35, hasSounding: true, isFavorite: false },
  { id: '58457', name: '杭州', province: '浙江', region: '华东', lat: 30.23, lon: 120.17, altitude: 42, hasSounding: true, isFavorite: false },
  { id: '58321', name: '合肥', province: '安徽', region: '华东', lat: 31.78, lon: 117.30, altitude: 28, hasSounding: false, isFavorite: false },
  { id: '58847', name: '福州', province: '福建', region: '华东', lat: 26.08, lon: 119.28, altitude: 84, hasSounding: true, isFavorite: false },
  { id: '59134', name: '厦门', province: '福建', region: '华东', lat: 24.48, lon: 118.07, altitude: 139, hasSounding: true, isFavorite: false },
  { id: '58606', name: '南昌', province: '江西', region: '华东', lat: 28.60, lon: 115.92, altitude: 47, hasSounding: true, isFavorite: false },
  { id: '54823', name: '济南', province: '山东', region: '华东', lat: 36.60, lon: 117.05, altitude: 170, hasSounding: false, isFavorite: false },
  { id: '54857', name: '青岛', province: '山东', region: '华东', lat: 36.07, lon: 120.33, altitude: 77, hasSounding: true, isFavorite: false },
  { id: '58027', name: '徐州', province: '江苏', region: '华东', lat: 34.28, lon: 117.15, altitude: 41, hasSounding: true, isFavorite: false },
  { id: '58150', name: '射阳', province: '江苏', region: '华东', lat: 33.77, lon: 120.25, altitude: 2, hasSounding: true, isFavorite: false },
  { id: '58659', name: '温州', province: '浙江', region: '华东', lat: 28.03, lon: 120.67, altitude: 28, hasSounding: false, isFavorite: false },
  // 华中
  { id: '57083', name: '郑州', province: '河南', region: '华中', lat: 34.72, lon: 113.65, altitude: 110, hasSounding: true, isFavorite: false },
  { id: '57494', name: '武汉', province: '湖北', region: '华中', lat: 30.62, lon: 114.13, altitude: 23, hasSounding: true, isFavorite: true },
  { id: '57687', name: '长沙', province: '湖南', region: '华中', lat: 28.22, lon: 112.92, altitude: 68, hasSounding: true, isFavorite: false },
  { id: '57461', name: '宜昌', province: '湖北', region: '华中', lat: 30.70, lon: 111.30, altitude: 133, hasSounding: true, isFavorite: false },
  { id: '57749', name: '怀化', province: '湖南', region: '华中', lat: 27.57, lon: 110.00, altitude: 260, hasSounding: true, isFavorite: false },
  // 华南
  { id: '59287', name: '广州', province: '广东', region: '华南', lat: 23.17, lon: 113.33, altitude: 71, hasSounding: true, isFavorite: true },
  { id: '59493', name: '深圳', province: '广东', region: '华南', lat: 22.55, lon: 114.10, altitude: 63, hasSounding: false, isFavorite: false },
  { id: '59316', name: '汕头', province: '广东', region: '华南', lat: 23.40, lon: 116.68, altitude: 3, hasSounding: true, isFavorite: false },
  { id: '59658', name: '湛江', province: '广东', region: '华南', lat: 21.22, lon: 110.40, altitude: 26, hasSounding: false, isFavorite: false },
  { id: '59431', name: '南宁', province: '广西', region: '华南', lat: 22.63, lon: 108.22, altitude: 122, hasSounding: true, isFavorite: false },
  { id: '57957', name: '桂林', province: '广西', region: '华南', lat: 25.32, lon: 110.30, altitude: 164, hasSounding: true, isFavorite: false },
  { id: '59758', name: '海口', province: '海南', region: '华南', lat: 20.00, lon: 110.25, altitude: 64, hasSounding: true, isFavorite: false },
  { id: '59948', name: '三亚', province: '海南', region: '华南', lat: 18.23, lon: 109.52, altitude: 419, hasSounding: false, isFavorite: false },
  // 西南
  { id: '56187', name: '成都', province: '四川', region: '西南', lat: 30.75, lon: 103.86, altitude: 547, hasSounding: true, isFavorite: true },
  { id: '57516', name: '重庆', province: '重庆', region: '西南', lat: 29.58, lon: 106.47, altitude: 259, hasSounding: true, isFavorite: false },
  { id: '57816', name: '贵阳', province: '贵州', region: '西南', lat: 26.58, lon: 106.73, altitude: 1224, hasSounding: true, isFavorite: false },
  { id: '56778', name: '昆明', province: '云南', region: '西南', lat: 25.00, lon: 102.65, altitude: 1887, hasSounding: true, isFavorite: false },
  { id: '56571', name: '西昌', province: '四川', region: '西南', lat: 27.90, lon: 102.27, altitude: 1591, hasSounding: true, isFavorite: false },
  { id: '56964', name: '普洱', province: '云南', region: '西南', lat: 22.78, lon: 100.97, altitude: 1302, hasSounding: true, isFavorite: false },
  // 青藏
  { id: '55591', name: '拉萨', province: '西藏', region: '青藏', lat: 29.67, lon: 91.13, altitude: 3649, hasSounding: true, isFavorite: false },
  { id: '56137', name: '昌都', province: '西藏', region: '青藏', lat: 31.15, lon: 97.17, altitude: 3306, hasSounding: true, isFavorite: false },
  { id: '56029', name: '玉树', province: '青海', region: '青藏', lat: 33.00, lon: 96.97, altitude: 3717, hasSounding: true, isFavorite: false },
  { id: '52818', name: '格尔木', province: '青海', region: '青藏', lat: 36.42, lon: 94.90, altitude: 2808, hasSounding: true, isFavorite: false },
  { id: '55299', name: '那曲', province: '西藏', region: '青藏', lat: 31.48, lon: 92.07, altitude: 4507, hasSounding: true, isFavorite: false },
  // 西北
  { id: '57036', name: '西安', province: '陕西', region: '西北', lat: 34.43, lon: 108.97, altitude: 410, hasSounding: true, isFavorite: false },
  { id: '53845', name: '延安', province: '陕西', region: '西北', lat: 36.60, lon: 109.50, altitude: 959, hasSounding: true, isFavorite: false },
  { id: '52889', name: '兰州', province: '甘肃', region: '西北', lat: 36.05, lon: 103.88, altitude: 1517, hasSounding: true, isFavorite: false },
  { id: '52866', name: '西宁', province: '青海', region: '西北', lat: 36.73, lon: 101.75, altitude: 2295, hasSounding: true, isFavorite: false },
  { id: '53614', name: '银川', province: '宁夏', region: '西北', lat: 38.47, lon: 106.20, altitude: 1111, hasSounding: true, isFavorite: false },
  { id: '52533', name: '酒泉', province: '甘肃', region: '西北', lat: 39.77, lon: 98.48, altitude: 1477, hasSounding: true, isFavorite: false },
  { id: '52203', name: '哈密', province: '新疆', region: '西北', lat: 42.82, lon: 93.52, altitude: 737, hasSounding: true, isFavorite: false },
  { id: '51463', name: '乌鲁木齐', province: '新疆', region: '西北', lat: 43.78, lon: 87.65, altitude: 935, hasSounding: true, isFavorite: false },
  { id: '51709', name: '喀什', province: '新疆', region: '西北', lat: 39.47, lon: 75.98, altitude: 1289, hasSounding: true, isFavorite: false },
  { id: '51828', name: '和田', province: '新疆', region: '西北', lat: 37.13, lon: 79.93, altitude: 1375, hasSounding: true, isFavorite: false },
  // 港澳台及周边关键锚点站
  { id: '45004', name: '香港', province: '香港', region: '港澳台', lat: 22.31, lon: 114.17, altitude: 65, hasSounding: true, isFavorite: false },
  { id: '46692', name: '台北', province: '台湾', region: '港澳台', lat: 25.03, lon: 121.51, altitude: 26, hasSounding: true, isFavorite: false },
  { id: '47108', name: '首尔', province: '韩国', region: '周边', lat: 37.57, lon: 126.97, altitude: 86, hasSounding: true, isFavorite: false },
];

export interface SeedAnalysis {
  title: string;
  description: string;
  analyst: string;
  baseDate: string;
  forecastHour: number;
  pressureLevel: string;
  model: string;
  shadedField: string;
  basemap: string;
  centerLat: number;
  centerLon: number;
  zoom: number;
  layerState: LayerStateMap;
  annotations: SynopticAnnotation[];
  isPreset: boolean;
}

export function buildSeedAnalyses(): SeedAnalysis[] {
  const sfcLayers = createDefaultLayerState();
  sfcLayers['shaded-field'] = { visible: true, opacity: 0.36 };
  sfcLayers['radar-cref'] = { visible: true, opacity: 0.68 };

  const upper500Layers = createDefaultLayerState();
  upper500Layers['shaded-field'] = { visible: true, opacity: 0.44 };
  upper500Layers['streamlines'] = { visible: true, opacity: 0.55 };
  upper500Layers['radar-cref'] = { visible: false, opacity: 0.65 };
  upper500Layers['warnings'] = { visible: false, opacity: 0.8 };

  const radarLayers = createDefaultLayerState();
  radarLayers['shaded-field'] = { visible: false, opacity: 0.4 };
  radarLayers['contour-primary'] = { visible: false, opacity: 0.9 };
  radarLayers['isotherm'] = { visible: false, opacity: 0.7 };
  radarLayers['satellite-ir'] = { visible: true, opacity: 0.48 };
  radarLayers['radar-cref'] = { visible: true, opacity: 0.86 };
  radarLayers['lightning'] = { visible: true, opacity: 1 };
  radarLayers['station-precip'] = { visible: true, opacity: 1 };

  const nowIso = '2025-05-18T00:00:00.000Z';

  return [
    {
      title: '江淮气旋与冷锋强降水综合分析',
      description: '2025年5月18日08时(BT)地面综合分析，含人工订正冷暖锋及暖区切变标注，重点关注长江中下游强对流发展与2502号台风外围互动。',
      analyst: '张明远（首席）',
      baseDate: '2025-05-18',
      forecastHour: 0,
      pressureLevel: 'surface',
      model: 'OBS',
      shadedField: 'temp',
      basemap: 'dark',
      centerLat: 33.8,
      centerLon: 111.5,
      zoom: 4,
      layerState: sfcLayers,
      annotations: [
        {
          id: 'seed-ann-1',
          kind: 'text',
          points: [[32.4, 114.2]],
          label: '锋前强回波带 · 关注短时强降水',
          level: 'surface',
          createdAt: nowIso,
        },
        {
          id: 'seed-ann-2',
          kind: 'jet',
          points: [
            [22.5, 110.8],
            [25.6, 112.4],
            [28.8, 114.1],
            [31.8, 115.6],
          ],
          label: '暖湿水汽通道',
          level: 'all',
          createdAt: nowIso,
        },
      ],
      isPreset: true,
    },
    {
      title: '500hPa 西风槽与副高 588 线东退演变',
      description: 'ECMWF 细网格 500hPa 环流形势跟踪，贝加尔湖至河套冷槽东移加深，西太平洋副热带高压 588 dagpm 脊线稳定于南海北部至台湾以东。',
      analyst: '李思源（中短期）',
      baseDate: '2025-05-18',
      forecastHour: 12,
      pressureLevel: '500',
      model: 'ECMWF',
      shadedField: 'pressure_height',
      basemap: 'dark',
      centerLat: 35.5,
      centerLon: 109.0,
      zoom: 4,
      layerState: upper500Layers,
      annotations: [
        {
          id: 'seed-ann-3',
          kind: 'trough',
          points: [
            [45.5, 112.2],
            [40.2, 110.4],
            [34.8, 108.1],
          ],
          label: '阶梯槽订正轴',
          level: '500',
          createdAt: nowIso,
        },
        {
          id: 'seed-ann-4',
          kind: 'cold-center',
          points: [[44.2, 99.5]],
          label: 'C -26℃',
          level: '500',
          createdAt: nowIso,
        },
      ],
      isPreset: true,
    },
    {
      title: '长江中游强对流雷达短临会商底图',
      description: '叠加 FY-4B 红外增强云图、组合反射率及地闪定位资料，追踪湖北东部、安徽南部至江西北部飑线回波演变。',
      analyst: '王嘉宁（短临）',
      baseDate: '2025-05-18',
      forecastHour: 6,
      pressureLevel: 'surface',
      model: 'OBS',
      shadedField: 'none',
      basemap: 'slate',
      centerLat: 30.2,
      centerLon: 114.2,
      zoom: 5,
      layerState: radarLayers,
      annotations: [
        {
          id: 'seed-ann-5',
          kind: 'text',
          points: [[29.1, 113.6]],
          label: '强回波质心 >55dBZ · 警惕雷暴大风',
          level: 'surface',
          createdAt: nowIso,
        },
      ],
      isPreset: true,
    },
  ];
}

export interface SeedWarning {
  title: string;
  warningType: WarningType;
  severity: WarningSeverity;
  region: string;
  polygon: [number, number][];
  centerLat: number;
  centerLon: number;
  description: string;
  guideline: string;
  issuedBy: string;
  active: boolean;
  validHours: number;
}

export const SEED_WARNINGS: SeedWarning[] = [
  {
    title: '长江中下游暴雨橙色预警',
    warningType: 'rainstorm',
    severity: 'orange',
    region: '湖北东部、安徽中南部、江西北部、湖南东北部',
    polygon: [
      [32.2, 112.1],
      [32.8, 115.6],
      [31.7, 118.4],
      [29.5, 117.8],
      [28.2, 115.1],
      [28.6, 112.4],
      [30.5, 111.5],
    ],
    centerLat: 30.5,
    centerLon: 114.8,
    description: '受江淮气旋及冷暖空气交汇影响，预计未来24小时上述地区有大到暴雨，局地大暴雨（100～160毫米），最大小时雨强50～75毫米。',
    guideline: '政府及相关部门做好防暴雨应急工作；切断低洼地带危险室外电源；注意防范中小河流洪水、山洪及城市内涝。',
    issuedBy: '中央气象台',
    active: true,
    validHours: 24,
  },
  {
    title: '华北东部及渤海大风蓝色预警',
    warningType: 'gale',
    severity: 'blue',
    region: '北京东部、天津、河北沿海、山东半岛及渤海',
    polygon: [
      [40.9, 116.1],
      [41.2, 121.3],
      [38.8, 122.6],
      [36.7, 121.2],
      [37.2, 117.1],
      [38.9, 115.6],
    ],
    centerLat: 38.9,
    centerLon: 118.9,
    description: '受气旋后部冷空气南下影响，预计未来24小时将有5～6级偏北风，阵风7～9级，渤海及黄海北部阵风可达9～10级。',
    guideline: '妥善安置易受大风影响的室外物品；海上作业船只注意回港避风；高空及水上户外作业注意安全。',
    issuedBy: '中央气象台',
    active: true,
    validHours: 24,
  },
  {
    title: '江南中部强对流雷电黄色预警',
    warningType: 'thunderstorm',
    severity: 'yellow',
    region: '湖南中南部、江西中南部、广西东北部',
    polygon: [
      [28.1, 108.8],
      [28.4, 113.8],
      [26.2, 115.2],
      [24.3, 112.9],
      [24.8, 109.1],
    ],
    centerLat: 26.4,
    centerLon: 111.9,
    description: '锋前暖区不稳定能量充沛（CAPE > 1500 J/kg），预计未来12小时有较强雷电活动，局地伴有8～10级雷暴大风或冰雹。',
    guideline: '减少户外活动，远离金属构筑物与高大孤立树木；机场、高速与电力部门做好强对流应对准备。',
    issuedBy: '中央气象台',
    active: true,
    validHours: 12,
  },
  {
    title: '台风“珊瑚”蓝色预警',
    warningType: 'typhoon',
    severity: 'blue',
    region: '台湾以东洋面、巴士海峡、东海东南部及钓鱼岛海域',
    polygon: [
      [26.8, 120.8],
      [26.5, 128.4],
      [19.2, 129.6],
      [18.8, 121.8],
      [22.4, 120.2],
    ],
    centerLat: 22.7,
    centerLon: 124.8,
    description: '今年第2号台风“珊瑚”（强台风级）正以每小时15～18公里速度向西北方向移动，台湾以东洋面风力逐渐加大至9～11级。',
    guideline: '相关水域水上作业及过往船舶应当回港避风；东南沿海做好防台风应急准备与滚动监测。',
    issuedBy: '中央气象台',
    active: true,
    validHours: 48,
  },
];

export const SEED_BULLETINS = [
  {
    title: '第 138 期：江淮气旋暴雨过程及 2502 号台风“珊瑚”早间天气会商纪要',
    shiftType: '早间会商',
    forecaster: '张明远 / 李思源',
    severityLevel: '重要',
    validPeriod: '05月18日 08时 — 05月20日 08时 (BT)',
    synopticSummary:
      '500hPa 贝加尔湖至河套宽广低槽携带较强冷空气东移，850hPa 低空西南急流（16～22m/s）源源不断向长江中下游输送暖湿水汽；地面江淮气旋（中心约997hPa）配合冷锋缓慢东移北抬。西北太平洋第2号台风“珊瑚”位于副高南侧，受副高588线引导向西北移动。',
    keyRegions: '湖北东部、安徽中南部、江西北部、湖南东北部、台湾以东洋面',
    conclusion:
      '1. 维持长江中下游暴雨橙色预警，重点加密14时至次日02时雷达外推短临服务。\n2. ECMWF 较 CMA-GFS 移速偏快约 1.5°/24h 且气旋略深 2～3hPa，主观订正倾向折中偏 EC。\n3. 持续跟踪台风“珊瑚”北抬后与副高断裂带的转向角度，评估对华东沿海的间接风雨影响。',
  },
  {
    title: '短临加密提示：湖北东南部至江西西北部飑线回波触发',
    shiftType: '强天气加密',
    forecaster: '王嘉宁',
    severityLevel: '关注',
    validPeriod: '05月18日 11时 — 05月18日 17时 (BT)',
    synopticSummary:
      '武汉、南昌探空显示 850/500hPa 温差达 25℃ 以上，边界层露点 >20℃，低层垂直风切变增强。组合反射率已在锋前暖区形成组织化窄带强回波（局部 55～62 dBZ），伴有密集负地闪活动。',
    keyRegions: '武汉、黄石、九江、岳阳、景德镇及长江干流航道',
    conclusion:
      '预计未来3～6小时回波带向偏东方向以 35～45 km/h 推进，沿线注意防范短时强降水（40～65mm/h）及 8～10 级阵性大风，建议港口与内河航运采取临时管控。',
  },
];
