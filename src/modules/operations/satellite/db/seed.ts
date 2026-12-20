import { db } from "./index";
import {
  typhoonEvents,
  spectralChannels,
  imageryFrames,
  channelPresets,
  batchDownloadJobs,
  type TrackPoint,
} from "./schema";
import { sql, eq, inArray } from "drizzle-orm";

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }
  seedPromise = runSeedInternal().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

async function ensureTablesExist() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ops_satellite_typhoon_events (
      id SERIAL PRIMARY KEY,
      code VARCHAR(32) NOT NULL UNIQUE,
      name_zh VARCHAR(64) NOT NULL,
      name_en VARCHAR(64) NOT NULL,
      season INTEGER NOT NULL,
      peak_category VARCHAR(48) NOT NULL,
      max_wind_ms INTEGER NOT NULL,
      min_pressure_hpa INTEGER NOT NULL,
      min_tbb_k REAL NOT NULL,
      start_time TIMESTAMPTZ NOT NULL,
      end_time TIMESTAMPTZ NOT NULL,
      bbox_north REAL NOT NULL,
      bbox_south REAL NOT NULL,
      bbox_west REAL NOT NULL,
      bbox_east REAL NOT NULL,
      base_image_path VARCHAR(128) NOT NULL,
      track_json JSONB NOT NULL,
      description TEXT NOT NULL
    )
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ops_satellite_spectral_channels (
      id SERIAL PRIMARY KEY,
      channel_key VARCHAR(40) NOT NULL UNIQUE,
      satellite VARCHAR(32) NOT NULL,
      sensor VARCHAR(32) NOT NULL,
      band_code VARCHAR(24) NOT NULL,
      name_zh VARCHAR(64) NOT NULL,
      wavelength VARCHAR(32) NOT NULL,
      category VARCHAR(24) NOT NULL,
      resolution_km REAL NOT NULL,
      unit VARCHAR(32) NOT NULL,
      lut_mode VARCHAR(32) NOT NULL,
      avg_png_mb REAL NOT NULL,
      avg_geotiff_mb REAL NOT NULL,
      avg_netcdf_mb REAL NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      application_note TEXT NOT NULL
    )
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ops_satellite_imagery_frames (
      id SERIAL PRIMARY KEY,
      frame_uid VARCHAR(120) NOT NULL UNIQUE,
      event_id INTEGER NOT NULL REFERENCES ops_satellite_typhoon_events(id) ON DELETE CASCADE,
      event_code VARCHAR(32) NOT NULL,
      channel_key VARCHAR(40) NOT NULL REFERENCES ops_satellite_spectral_channels(channel_key) ON DELETE CASCADE,
      satellite VARCHAR(32) NOT NULL,
      obs_time TIMESTAMPTZ NOT NULL,
      scan_mode VARCHAR(32) NOT NULL,
      center_lat REAL NOT NULL,
      center_lon REAL NOT NULL,
      typhoon_wind_ms INTEGER NOT NULL,
      typhoon_pressure_hpa INTEGER NOT NULL,
      min_tbb_k REAL NOT NULL,
      max_albedo_pct REAL NOT NULL,
      solar_zenith_deg REAL NOT NULL,
      cloud_cover_pct REAL NOT NULL,
      quality_flag VARCHAR(24) NOT NULL,
      size_kb_png INTEGER NOT NULL,
      size_kb_geotiff INTEGER NOT NULL,
      size_kb_netcdf INTEGER NOT NULL,
      rotation_deg REAL NOT NULL
    )
  `);

  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS idx_frames_event_code ON ops_satellite_imagery_frames(event_code)`
  );
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS idx_frames_channel_key ON ops_satellite_imagery_frames(channel_key)`
  );
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS idx_frames_obs_time ON ops_satellite_imagery_frames(obs_time)`
  );
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS idx_frames_satellite ON ops_satellite_imagery_frames(satellite)`
  );

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ops_satellite_channel_presets (
      id SERIAL PRIMARY KEY,
      name VARCHAR(80) NOT NULL,
      description TEXT NOT NULL,
      channel_keys JSONB NOT NULL,
      recommended_format VARCHAR(24) NOT NULL,
      is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ops_satellite_batch_download_jobs (
      id SERIAL PRIMARY KEY,
      job_code VARCHAR(40) NOT NULL UNIQUE,
      title VARCHAR(140) NOT NULL,
      event_code VARCHAR(32) NOT NULL,
      satellite_filter VARCHAR(64) NOT NULL,
      channels_json JSONB NOT NULL,
      frame_ids_json JSONB NOT NULL,
      frame_count INTEGER NOT NULL,
      data_format VARCHAR(24) NOT NULL,
      delivery_mode VARCHAR(24) NOT NULL,
      naming_template VARCHAR(32) NOT NULL,
      total_estimated_mb REAL NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'READY',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function runSeedInternal(): Promise<void> {
  await ensureTablesExist();

  const existing = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(imageryFrames);
  if ((existing[0]?.count ?? 0) > 0) {
    return;
  }

  // 1. Seed 15 Spectral Channels across FY-4B, Himawari-9, GK-2A
  const channelsData = [
    {
      channelKey: "FY4B_C02_VIS",
      satellite: "FY-4B",
      sensor: "AGRI",
      bandCode: "C02",
      nameZh: "高分红光可见光",
      wavelength: "0.65 μm",
      category: "VIS",
      resolutionKm: 0.5,
      unit: "Albedo (%)",
      lutMode: "vis_albedo",
      avgPngMb: 4.8,
      avgGeotiffMb: 36.0,
      avgNetcdfMb: 92.0,
      sortOrder: 1,
      applicationNote:
        "500米星下点最高空间分辨率，精细刻画台风针眼内壁中尺度涡旋、眼墙重力波及上冲云顶阴影纹理。",
    },
    {
      channelKey: "FY4B_C03_NIR",
      satellite: "FY-4B",
      sensor: "AGRI",
      bandCode: "C03",
      nameZh: "近红外植被与水陆边界",
      wavelength: "0.825 μm",
      category: "NIR_SWIR",
      resolutionKm: 1.0,
      unit: "Albedo (%)",
      lutMode: "nir_veg",
      avgPngMb: 2.8,
      avgGeotiffMb: 19.5,
      avgNetcdfMb: 54.0,
      sortOrder: 2,
      applicationNote:
        "增强海陆海岸线对比度，用于台风登陆前后中心精确地理定位及低层积云识别。",
    },
    {
      channelKey: "FY4B_C06_SWIR",
      satellite: "FY-4B",
      sensor: "AGRI",
      bandCode: "C06",
      nameZh: "短波红外云相态微物理",
      wavelength: "2.22 μm",
      category: "NIR_SWIR",
      resolutionKm: 2.0,
      unit: "Refl (%)",
      lutMode: "swir_ice",
      avgPngMb: 2.1,
      avgGeotiffMb: 14.2,
      avgNetcdfMb: 38.5,
      sortOrder: 3,
      applicationNote:
        "区分水云与冰晶卷云有效粒子半径，追踪台风眼墙强上升气流顶部小冰晶核生成区。",
    },
    {
      channelKey: "FY4B_C09_WVH",
      satellite: "FY-4B",
      sensor: "AGRI",
      bandCode: "C09",
      nameZh: "对流层高层水汽通道",
      wavelength: "6.25 μm",
      category: "WV",
      resolutionKm: 4.0,
      unit: "TBB (K)",
      lutMode: "wv_upper",
      avgPngMb: 2.3,
      avgGeotiffMb: 15.8,
      avgNetcdfMb: 42.0,
      sortOrder: 4,
      applicationNote:
        "反演300–200 hPa对流层上部水汽分布，清晰揭示台风赤道向/极向双通道高空辐散急流与高空冷涡。",
    },
    {
      channelKey: "FY4B_C10_WVM",
      satellite: "FY-4B",
      sensor: "AGRI",
      bandCode: "C10",
      nameZh: "对流层中层水汽通道",
      wavelength: "6.95 μm",
      category: "WV",
      resolutionKm: 4.0,
      unit: "TBB (K)",
      lutMode: "wv_mid",
      avgPngMb: 2.2,
      avgGeotiffMb: 15.4,
      avgNetcdfMb: 41.5,
      sortOrder: 5,
      applicationNote:
        "探测500–400 hPa中层水汽及副热带高压外围干冷空气侵入，预判台风眼墙非对称减弱或变性。",
    },
    {
      channelKey: "FY4B_C12_IR",
      satellite: "FY-4B",
      sensor: "AGRI",
      bandCode: "C12",
      nameZh: "长波红外洁净窗区 (Dvorak BD)",
      wavelength: "10.80 μm",
      category: "IR",
      resolutionKm: 4.0,
      unit: "TBB (K)",
      lutMode: "ir_dvorak_bd",
      avgPngMb: 2.6,
      avgGeotiffMb: 18.0,
      avgNetcdfMb: 48.0,
      sortOrder: 6,
      applicationNote:
        "全天候台风监测主力通道，采用Dvorak BD定量亮温色阶，直接读取眼区暖心与眼墙极低温（<190K）定强。",
    },
    {
      channelKey: "FY4B_C13_SPLIT",
      satellite: "FY-4B",
      sensor: "AGRI",
      bandCode: "C13",
      nameZh: "红外分裂窗水汽订正通道",
      wavelength: "12.00 μm",
      category: "IR",
      resolutionKm: 4.0,
      unit: "TBB (K)",
      lutMode: "ir_split",
      avgPngMb: 2.5,
      avgGeotiffMb: 17.6,
      avgNetcdfMb: 47.2,
      sortOrder: 7,
      applicationNote:
        "配合10.8μm计算分裂窗亮温差（BTD），有效剥离外围薄卷云羽与致密深对流云团。",
    },
    {
      channelKey: "FY4B_SANDWICH",
      satellite: "FY-4B",
      sensor: "AGRI",
      bandCode: "RGB-SW",
      nameZh: "三明治强对流合成 (VIS+IR)",
      wavelength: "0.65+10.8 μm",
      category: "RGB",
      resolutionKm: 0.5,
      unit: "TBB (K)",
      lutMode: "rgb_sandwich",
      avgPngMb: 5.4,
      avgGeotiffMb: 41.0,
      avgNetcdfMb: 108.0,
      sortOrder: 8,
      applicationNote:
        "融合500米可见光立体阴影纹理与10.8μm亮温伪彩色，兼具结构精细度与热力强度定量判读能力。",
    },
    {
      channelKey: "FY4B_TRUECOLOR",
      satellite: "FY-4B",
      sensor: "AGRI",
      bandCode: "RGB-TC",
      nameZh: "昼夜真彩色自然合成",
      wavelength: "GeoColor RGB",
      category: "RGB",
      resolutionKm: 1.0,
      unit: "TrueColor",
      lutMode: "rgb_truecolor",
      avgPngMb: 3.9,
      avgGeotiffMb: 28.0,
      avgNetcdfMb: 74.0,
      sortOrder: 9,
      applicationNote:
        "多波段大气瑞利散射订正真彩色产品，夜间无缝切换红外多层低云雾融合图层。",
    },
    {
      channelKey: "H9_B03_VIS",
      satellite: "Himawari-9",
      sensor: "AHI",
      bandCode: "B03",
      nameZh: "靶区快扫高分红光通道",
      wavelength: "0.64 μm",
      category: "VIS",
      resolutionKm: 0.5,
      unit: "Albedo (%)",
      lutMode: "vis_albedo",
      avgPngMb: 4.9,
      avgGeotiffMb: 37.5,
      avgNetcdfMb: 96.0,
      sortOrder: 10,
      applicationNote:
        "葵花9号机动靶区（Target Area）2.5分钟超高速快扫红光波段，捕捉台风眼区瞬态中尺度涡旋旋转。",
    },
    {
      channelKey: "H9_B08_WV",
      satellite: "Himawari-9",
      sensor: "AHI",
      bandCode: "B08",
      nameZh: "高层水汽急流追踪通道",
      wavelength: "6.20 μm",
      category: "WV",
      resolutionKm: 2.0,
      unit: "TBB (K)",
      lutMode: "wv_upper",
      avgPngMb: 2.7,
      avgGeotiffMb: 20.5,
      avgNetcdfMb: 55.0,
      sortOrder: 11,
      applicationNote:
        "2公里高分辨率水汽通道，用于反演大气运动矢量（AMV）高层导引气流及高层辐散通量。",
    },
    {
      channelKey: "H9_B13_IR",
      satellite: "Himawari-9",
      sensor: "AHI",
      bandCode: "B13",
      nameZh: "洁净长波红外 (RBTOP增强)",
      wavelength: "10.40 μm",
      category: "IR",
      resolutionKm: 2.0,
      unit: "TBB (K)",
      lutMode: "ir_rbtop",
      avgPngMb: 3.1,
      avgGeotiffMb: 22.4,
      avgNetcdfMb: 60.0,
      sortOrder: 12,
      applicationNote:
        "大气水汽吸收极小的10.4μm洁净红外窗区，配以JMA业务RBTOP冷云顶高亮色阶，精准锁定极端热塔。",
    },
    {
      channelKey: "H9_B16_CO2",
      satellite: "Himawari-9",
      sensor: "AHI",
      bandCode: "B16",
      nameZh: "CO2吸收带云顶定高通道",
      wavelength: "13.30 μm",
      category: "IR",
      resolutionKm: 2.0,
      unit: "TBB (K)",
      lutMode: "ir_co2",
      avgPngMb: 2.6,
      avgGeotiffMb: 19.2,
      avgNetcdfMb: 51.0,
      sortOrder: 13,
      applicationNote:
        "二氧化碳切片法（CO2 Slicing）核心波段，定量反演台风外围半透明卷云顶气压与对流层顶高度。",
    },
    {
      channelKey: "H9_AIRMASS",
      satellite: "Himawari-9",
      sensor: "AHI",
      bandCode: "RGB-AM",
      nameZh: "气团与位涡干侵入合成",
      wavelength: "WV-O3-IR RGB",
      category: "RGB",
      resolutionKm: 2.0,
      unit: "Airmass RGB",
      lutMode: "rgb_airmass",
      avgPngMb: 3.5,
      avgGeotiffMb: 26.0,
      avgNetcdfMb: 68.0,
      sortOrder: 14,
      applicationNote:
        "利用水汽与臭氧通道差值合成：暖棕红色指示平流层高PV干空气下沉侵入，深绿指示热带暖湿气团。",
    },
    {
      channelKey: "GK2A_IR105",
      satellite: "GK-2A",
      sensor: "AMI",
      bandCode: "IR105",
      nameZh: "128.2°E洁净红外窗区",
      wavelength: "10.50 μm",
      category: "IR",
      resolutionKm: 2.0,
      unit: "TBB (K)",
      lutMode: "ir_dvorak_bd",
      avgPngMb: 2.9,
      avgGeotiffMb: 21.0,
      avgNetcdfMb: 56.0,
      sortOrder: 15,
      applicationNote:
        "韩国千千里眼2A星（128.2°E理想东亚视角）长波红外通道，低卫星天顶角视差，适合东海及台湾海峡交叉验证。",
    },
  ];

  await db.insert(spectralChannels).values(channelsData);

  // 2. Seed 4 Typhoon & Synoptic Events
  const yagiTrack: TrackPoint[] = [
    { timeUtc: "2024-09-05T06:00:00Z", lat: 19.1, lon: 115.2, windMs: 58, pressureHpa: 922, category: "超强台风" },
    { timeUtc: "2024-09-05T08:00:00Z", lat: 19.2, lon: 114.9, windMs: 60, pressureHpa: 918, category: "超强台风" },
    { timeUtc: "2024-09-05T10:00:00Z", lat: 19.3, lon: 114.5, windMs: 62, pressureHpa: 915, category: "超强台风" },
    { timeUtc: "2024-09-05T12:00:00Z", lat: 19.3, lon: 114.1, windMs: 65, pressureHpa: 910, category: "超强台风" },
    { timeUtc: "2024-09-05T14:00:00Z", lat: 19.4, lon: 113.8, windMs: 68, pressureHpa: 905, category: "超强台风" },
    { timeUtc: "2024-09-05T16:00:00Z", lat: 19.5, lon: 113.4, windMs: 68, pressureHpa: 905, category: "超强台风" },
    { timeUtc: "2024-09-05T18:00:00Z", lat: 19.6, lon: 113.0, windMs: 66, pressureHpa: 908, category: "超强台风" },
    { timeUtc: "2024-09-05T20:00:00Z", lat: 19.7, lon: 112.6, windMs: 65, pressureHpa: 910, category: "超强台风" },
    { timeUtc: "2024-09-05T22:00:00Z", lat: 19.8, lon: 112.2, windMs: 65, pressureHpa: 910, category: "超强台风" },
    { timeUtc: "2024-09-06T00:00:00Z", lat: 19.9, lon: 111.8, windMs: 65, pressureHpa: 912, category: "超强台风" },
    { timeUtc: "2024-09-06T02:00:00Z", lat: 19.9, lon: 111.4, windMs: 63, pressureHpa: 915, category: "超强台风" },
    { timeUtc: "2024-09-06T04:00:00Z", lat: 20.0, lon: 111.1, windMs: 62, pressureHpa: 916, category: "超强台风" },
  ];

  const krathonTrack: TrackPoint[] = [
    { timeUtc: "2024-10-01T00:00:00Z", lat: 20.5, lon: 120.1, windMs: 52, pressureHpa: 932, category: "超强台风" },
    { timeUtc: "2024-10-01T02:00:00Z", lat: 20.6, lon: 119.9, windMs: 55, pressureHpa: 926, category: "超强台风" },
    { timeUtc: "2024-10-01T04:00:00Z", lat: 20.8, lon: 119.8, windMs: 58, pressureHpa: 920, category: "超强台风" },
    { timeUtc: "2024-10-01T06:00:00Z", lat: 21.0, lon: 119.7, windMs: 58, pressureHpa: 920, category: "超强台风" },
    { timeUtc: "2024-10-01T08:00:00Z", lat: 21.2, lon: 119.7, windMs: 56, pressureHpa: 924, category: "超强台风" },
    { timeUtc: "2024-10-01T10:00:00Z", lat: 21.4, lon: 119.7, windMs: 55, pressureHpa: 925, category: "超强台风" },
    { timeUtc: "2024-10-01T12:00:00Z", lat: 21.5, lon: 119.8, windMs: 54, pressureHpa: 928, category: "超强台风" },
    { timeUtc: "2024-10-01T14:00:00Z", lat: 21.7, lon: 119.8, windMs: 52, pressureHpa: 930, category: "超强台风" },
    { timeUtc: "2024-10-01T16:00:00Z", lat: 21.9, lon: 119.9, windMs: 50, pressureHpa: 935, category: "强台风" },
    { timeUtc: "2024-10-01T18:00:00Z", lat: 22.1, lon: 120.0, windMs: 48, pressureHpa: 940, category: "强台风" },
  ];

  const kongreyTrack: TrackPoint[] = [
    { timeUtc: "2024-10-30T06:00:00Z", lat: 19.2, lon: 124.8, windMs: 55, pressureHpa: 925, category: "超强台风" },
    { timeUtc: "2024-10-30T08:00:00Z", lat: 19.6, lon: 124.4, windMs: 58, pressureHpa: 920, category: "超强台风" },
    { timeUtc: "2024-10-30T10:00:00Z", lat: 20.0, lon: 124.0, windMs: 60, pressureHpa: 915, category: "超强台风" },
    { timeUtc: "2024-10-30T12:00:00Z", lat: 20.4, lon: 123.6, windMs: 60, pressureHpa: 915, category: "超强台风" },
    { timeUtc: "2024-10-30T14:00:00Z", lat: 20.8, lon: 123.1, windMs: 58, pressureHpa: 918, category: "超强台风" },
    { timeUtc: "2024-10-30T16:00:00Z", lat: 21.2, lon: 122.7, windMs: 58, pressureHpa: 920, category: "超强台风" },
    { timeUtc: "2024-10-30T18:00:00Z", lat: 21.6, lon: 122.3, windMs: 55, pressureHpa: 925, category: "超强台风" },
    { timeUtc: "2024-10-30T20:00:00Z", lat: 22.0, lon: 121.9, windMs: 53, pressureHpa: 928, category: "超强台风" },
    { timeUtc: "2024-10-30T22:00:00Z", lat: 22.4, lon: 121.6, windMs: 52, pressureHpa: 930, category: "超强台风" },
    { timeUtc: "2024-10-31T00:00:00Z", lat: 22.8, lon: 121.4, windMs: 50, pressureHpa: 935, category: "强台风" },
  ];

  const synopticTrack: TrackPoint[] = [
    { timeUtc: "2025-08-18T00:00:00Z", lat: 24.5, lon: 129.0, windMs: 30, pressureHpa: 986, category: "全域天气尺度" },
    { timeUtc: "2025-08-18T02:00:00Z", lat: 24.8, lon: 129.4, windMs: 32, pressureHpa: 984, category: "全域天气尺度" },
    { timeUtc: "2025-08-18T04:00:00Z", lat: 25.1, lon: 129.8, windMs: 33, pressureHpa: 982, category: "全域天气尺度" },
    { timeUtc: "2025-08-18T06:00:00Z", lat: 25.4, lon: 130.2, windMs: 35, pressureHpa: 980, category: "全域天气尺度" },
    { timeUtc: "2025-08-18T08:00:00Z", lat: 25.7, lon: 130.7, windMs: 36, pressureHpa: 978, category: "全域天气尺度" },
    { timeUtc: "2025-08-18T10:00:00Z", lat: 26.0, lon: 131.1, windMs: 38, pressureHpa: 976, category: "全域天气尺度" },
    { timeUtc: "2025-08-18T12:00:00Z", lat: 26.3, lon: 131.6, windMs: 37, pressureHpa: 977, category: "全域天气尺度" },
    { timeUtc: "2025-08-18T14:00:00Z", lat: 26.6, lon: 132.1, windMs: 36, pressureHpa: 978, category: "全域天气尺度" },
    { timeUtc: "2025-08-18T16:00:00Z", lat: 27.0, lon: 132.6, windMs: 35, pressureHpa: 980, category: "全域天气尺度" },
    { timeUtc: "2025-08-18T18:00:00Z", lat: 27.4, lon: 133.2, windMs: 34, pressureHpa: 982, category: "全域天气尺度" },
  ];

  const insertedEvents = await db
    .insert(typhoonEvents)
    .values([
      {
        code: "TY2411",
        nameZh: "摩羯",
        nameEn: "YAGI",
        season: 2024,
        peakCategory: "超强台风 (Super TY)",
        maxWindMs: 68,
        minPressureHpa: 905,
        minTbbK: 185.8,
        startTime: new Date("2024-09-05T06:00:00Z"),
        endTime: new Date("2024-09-06T04:00:00Z"),
        bboxNorth: 25.0,
        bboxSouth: 14.0,
        bboxWest: 106.5,
        bboxEast: 120.5,
        baseImagePath: "/images/typhoon-yagi.jpg",
        trackJson: yagiTrack,
        description:
          "2024年第11号超强台风“摩羯”，南海北部极端快速增强（RI）经典个例，呈现完美体育场效应针眼与眼墙置换，最低云顶亮温低至185.8K。",
      },
      {
        code: "TY2418",
        nameZh: "山陀儿",
        nameEn: "KRATHON",
        season: 2024,
        peakCategory: "超强台风 (Super TY)",
        maxWindMs: 58,
        minPressureHpa: 920,
        minTbbK: 189.2,
        startTime: new Date("2024-10-01T00:00:00Z"),
        endTime: new Date("2024-10-01T18:00:00Z"),
        bboxNorth: 26.5,
        bboxSouth: 16.5,
        bboxWest: 115.0,
        bboxEast: 126.5,
        baseImagePath: "/images/typhoon-krathon.jpg",
        trackJson: krathonTrack,
        description:
          "2024年第18号超强台风“山陀儿”，巴士海峡准静止爆发增强过程，具备典型双同心眼墙（CEW）与极向卷云急流羽结构。",
      },
      {
        code: "TY2421",
        nameZh: "康妮",
        nameEn: "KONG-REY",
        season: 2024,
        peakCategory: "超强台风 (Super TY)",
        maxWindMs: 60,
        minPressureHpa: 915,
        minTbbK: 187.5,
        startTime: new Date("2024-10-30T06:00:00Z"),
        endTime: new Date("2024-10-31T00:00:00Z"),
        bboxNorth: 27.5,
        bboxSouth: 15.5,
        bboxWest: 118.0,
        bboxEast: 131.5,
        baseImagePath: "/images/typhoon-kongrey.jpg",
        trackJson: kongreyTrack,
        description:
          "2024年第21号超强台风“康妮”，秋台风巨型环流代表，直径超1000公里CDO致密云区配以直径90公里清晰大风眼。",
      },
      {
        code: "WPAC_SYNOPTIC",
        nameZh: "西北太平洋全域天气过程",
        nameEn: "WPAC FULL-SECTOR",
        season: 2025,
        peakCategory: "全域天气尺度 (Synoptic)",
        maxWindMs: 38,
        minPressureHpa: 976,
        minTbbK: 196.4,
        startTime: new Date("2025-08-18T00:00:00Z"),
        endTime: new Date("2025-08-18T18:00:00Z"),
        bboxNorth: 42.0,
        bboxSouth: 10.0,
        bboxWest: 108.0,
        bboxEast: 148.0,
        baseImagePath: "/images/fulldisk-wpac.jpg",
        trackJson: synopticTrack,
        description:
          "东亚及西北太平洋全扇区天气尺度联合观测：中高纬斜压锋面逗点云系与热带辐合带（ITCZ）多涡旋群协同演化。",
      },
    ])
    .returning();

  // 3. Seed 630 Imagery Frames (42 timestamps across 4 events x 15 channels)
  const frameBatch: Array<typeof imageryFrames.$inferInsert> = [];

  for (const ev of insertedEvents) {
    const track = ev.trackJson;
    for (let tIdx = 0; tIdx < track.length; tIdx++) {
      const pt = track[tIdx];
      const obsDate = new Date(pt.timeUtc);
      const compactTime = pt.timeUtc.replace(/[-:TZ]/g, "").slice(0, 14);
      const utcHour = obsDate.getUTCHours();
      // Approximate local solar time at ~120E (UTC+8)
      const localHour = (utcHour + 8) % 24;
      const solarZenith = Number(
        Math.max(8, Math.min(118, Math.abs(localHour - 12) * 11.2 + 8)).toFixed(1)
      );

      for (const ch of channelsData) {
        const satPrefix =
          ch.satellite === "FY-4B"
            ? "FY4B-_AGRI--_N_REGC_1050E_L1B"
            : ch.satellite === "Himawari-9"
              ? "HS_H09_AHI_TARGET_1407E_L1B"
              : "GK2A_AMI_L1B_EA020LC";

        const frameUid = `${satPrefix}_${compactTime}_${ch.bandCode}_${ev.code}`;
        const scanMode =
          ch.satellite === "Himawari-9"
            ? "靶区快扫 2.5min"
            : ch.satellite === "FY-4B"
              ? "中国加密 5min"
              : "东亚扇区 10min";

        // Realistic frame-level TBB fluctuation around event minimum
        const tbbJitter = Math.sin(tIdx * 0.9 + ch.sortOrder * 0.4) * 2.4;
        const intensityFactor = (68 - pt.windMs) * 0.22;
        const minTbbK = Number(
          (ev.minTbbK + intensityFactor + tbbJitter).toFixed(1)
        );

        const isDaylight = solarZenith < 86;
        const maxAlbedoPct = isDaylight
          ? Number((94.8 - solarZenith * 0.14 + Math.cos(tIdx) * 1.6).toFixed(1))
          : Number((14.2 + Math.cos(tIdx) * 1.2).toFixed(1));

        const sizeScale = 0.94 + ((tIdx + ch.sortOrder) % 7) * 0.025;

        frameBatch.push({
          frameUid,
          eventId: ev.id,
          eventCode: ev.code,
          channelKey: ch.channelKey,
          satellite: ch.satellite,
          obsTime: obsDate,
          scanMode,
          centerLat: pt.lat,
          centerLon: pt.lon,
          typhoonWindMs: pt.windMs,
          typhoonPressureHpa: pt.pressureHpa,
          minTbbK,
          maxAlbedoPct,
          solarZenithDeg: solarZenith,
          cloudCoverPct: Number((66.5 + (tIdx % 5) * 2.4).toFixed(1)),
          qualityFlag: solarZenith < 85 ? "NOMINAL_DAY" : "NOMINAL_IR_NIGHT",
          sizeKbPng: Math.round(ch.avgPngMb * 1024 * sizeScale),
          sizeKbGeotiff: Math.round(ch.avgGeotiffMb * 1024 * sizeScale),
          sizeKbNetcdf: Math.round(ch.avgNetcdfMb * 1024 * sizeScale),
          // Counter-clockwise cyclonic rotation per 2h step
          rotationDeg: Number((-tIdx * 7.5).toFixed(1)),
        });
      }
    }
  }

  // Insert in chunks of 150 to keep PostgreSQL parameter count well below limits
  for (let i = 0; i < frameBatch.length; i += 150) {
    await db.insert(imageryFrames).values(frameBatch.slice(i, i + 150));
  }

  // 4. Seed 5 Built-in Channel Presets
  await db.insert(channelPresets).values([
    {
      name: "台风定强 Dvorak 核心四通道组",
      description:
        "业务预报员最常用组合：0.5km红光可见光 + 6.25μm高层水汽 + 10.8μm Dvorak BD长波红外 + 三明治强对流合成。",
      channelKeys: [
        "FY4B_C02_VIS",
        "FY4B_C09_WVH",
        "FY4B_C12_IR",
        "FY4B_SANDWICH",
      ],
      recommendedFormat: "PNG_QUANT",
      isBuiltin: true,
    },
    {
      name: "风云四号B (FY-4B AGRI) 全9通道科研归档包",
      description:
        "一次性勾选FY-4B全部可见光、近红外、短波红外、双水汽、双红外窗区及合成RGB通道，适合深度学习训练与辐射传输反演。",
      channelKeys: [
        "FY4B_C02_VIS",
        "FY4B_C03_NIR",
        "FY4B_C06_SWIR",
        "FY4B_C09_WVH",
        "FY4B_C10_WVM",
        "FY4B_C12_IR",
        "FY4B_C13_SPLIT",
        "FY4B_SANDWICH",
        "FY4B_TRUECOLOR",
      ],
      recommendedFormat: "NETCDF4_RAW",
      isBuiltin: true,
    },
    {
      name: "葵花9号 (Himawari-9) 靶区快扫强对流五件套",
      description:
        "针对台风眼壁置换（ERC）高频演变：B03靶区高分可见光 + B08水汽 + B13 RBTOP红外 + B16云顶定高 + 气团RGB。",
      channelKeys: [
        "H9_B03_VIS",
        "H9_B08_WV",
        "H9_B13_IR",
        "H9_B16_CO2",
        "H9_AIRMASS",
      ],
      recommendedFormat: "GEOTIFF_L1B",
      isBuiltin: true,
    },
    {
      name: "水汽急流与干冷空气侵入三维诊断组",
      description:
        "联合FY-4B高/中层双水汽通道与Himawari-9气团RGB，精准追踪台风高层流出急流与中纬度干侵入变性过程。",
      channelKeys: ["FY4B_C09_WVH", "FY4B_C10_WVM", "H9_B08_WV", "H9_AIRMASS"],
      recommendedFormat: "GEOTIFF_L1B",
      isBuiltin: true,
    },
    {
      name: "三卫星长波红外交叉定标对比组 (FY-4B + H9 + GK-2A)",
      description:
        "同步提取105°E、128.2°E、140.7°E三颗静止卫星10.4–10.8μm洁净红外窗区亮温，消除高纬度视差并开展GSICS交叉定标。",
      channelKeys: ["FY4B_C12_IR", "H9_B13_IR", "GK2A_IR105"],
      recommendedFormat: "NETCDF4_RAW",
      isBuiltin: true,
    },
  ]);

  // 5. Seed 3 Initial Sample Batch Download Jobs referencing actual seeded frame IDs
  const yagiDvorakFrames = await db
    .select({ id: imageryFrames.id })
    .from(imageryFrames)
    .where(eq(imageryFrames.eventCode, "TY2411"));

  const yagiSubsetIds = yagiDvorakFrames.slice(0, 24).map((f) => f.id);

  const krathonFrames = await db
    .select({ id: imageryFrames.id })
    .from(imageryFrames)
    .where(
      inArray(imageryFrames.channelKey, [
        "H9_B03_VIS",
        "H9_B08_WV",
        "H9_B13_IR",
        "H9_AIRMASS",
      ])
    );
  const krathonSubsetIds = krathonFrames.slice(0, 20).map((f) => f.id);

  await db.insert(batchDownloadJobs).values([
    {
      jobCode: "DL-TY2411-DVORAK24",
      title: "TY2411 超强台风摩羯 · 巅峰增强期多通道定量归档包",
      eventCode: "TY2411",
      satelliteFilter: "FY-4B / Himawari-9",
      channelsJson: [
        "FY4B_C02_VIS",
        "FY4B_C09_WVH",
        "FY4B_C12_IR",
        "FY4B_SANDWICH",
      ],
      frameIdsJson: yagiSubsetIds,
      frameCount: yagiSubsetIds.length,
      dataFormat: "PNG_QUANT",
      deliveryMode: "ZIP_STREAM",
      namingTemplate: "BY_CHANNEL_DIR",
      totalEstimatedMb: 86.4,
      status: "READY",
    },
    {
      jobCode: "DL-H9-TARGET20",
      title: "葵花9号靶区快扫 · 四通道GeoTIFF配准栅格集",
      eventCode: "TY2418",
      satelliteFilter: "Himawari-9",
      channelsJson: ["H9_B03_VIS", "H9_B08_WV", "H9_B13_IR", "H9_AIRMASS"],
      frameIdsJson: krathonSubsetIds,
      frameCount: krathonSubsetIds.length,
      dataFormat: "GEOTIFF_L1B",
      deliveryMode: "ARIA2_SCRIPT",
      namingTemplate: "BY_TIME_DIR",
      totalEstimatedMb: 532.0,
      status: "READY",
    },
  ]);
}
