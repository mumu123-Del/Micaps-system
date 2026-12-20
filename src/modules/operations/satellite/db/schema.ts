import {
  pgTable,
  serial,
  varchar,
  integer,
  real,
  text,
  timestamp,
  boolean,
  jsonb,
  index,
} from "drizzle-orm/pg-core";

export interface TrackPoint {
  timeUtc: string;
  lat: number;
  lon: number;
  windMs: number;
  pressureHpa: number;
  category: string;
}

export const typhoonEvents = pgTable("ops_satellite_typhoon_events", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  nameZh: varchar("name_zh", { length: 64 }).notNull(),
  nameEn: varchar("name_en", { length: 64 }).notNull(),
  season: integer("season").notNull(),
  peakCategory: varchar("peak_category", { length: 48 }).notNull(),
  maxWindMs: integer("max_wind_ms").notNull(),
  minPressureHpa: integer("min_pressure_hpa").notNull(),
  minTbbK: real("min_tbb_k").notNull(),
  startTime: timestamp("start_time", { withTimezone: true }).notNull(),
  endTime: timestamp("end_time", { withTimezone: true }).notNull(),
  bboxNorth: real("bbox_north").notNull(),
  bboxSouth: real("bbox_south").notNull(),
  bboxWest: real("bbox_west").notNull(),
  bboxEast: real("bbox_east").notNull(),
  baseImagePath: varchar("base_image_path", { length: 128 }).notNull(),
  trackJson: jsonb("track_json").$type<TrackPoint[]>().notNull(),
  description: text("description").notNull(),
});

export const spectralChannels = pgTable("ops_satellite_spectral_channels", {
  id: serial("id").primaryKey(),
  channelKey: varchar("channel_key", { length: 40 }).notNull().unique(),
  satellite: varchar("satellite", { length: 32 }).notNull(),
  sensor: varchar("sensor", { length: 32 }).notNull(),
  bandCode: varchar("band_code", { length: 24 }).notNull(),
  nameZh: varchar("name_zh", { length: 64 }).notNull(),
  wavelength: varchar("wavelength", { length: 32 }).notNull(),
  category: varchar("category", { length: 24 }).notNull(), // VIS | NIR_SWIR | WV | IR | RGB
  resolutionKm: real("resolution_km").notNull(),
  unit: varchar("unit", { length: 32 }).notNull(),
  lutMode: varchar("lut_mode", { length: 32 }).notNull(),
  avgPngMb: real("avg_png_mb").notNull(),
  avgGeotiffMb: real("avg_geotiff_mb").notNull(),
  avgNetcdfMb: real("avg_netcdf_mb").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  applicationNote: text("application_note").notNull(),
});

export const imageryFrames = pgTable(
  "ops_satellite_imagery_frames",
  {
    id: serial("id").primaryKey(),
    frameUid: varchar("frame_uid", { length: 120 }).notNull().unique(),
    eventId: integer("event_id")
      .notNull()
      .references(() => typhoonEvents.id, { onDelete: "cascade" }),
    eventCode: varchar("event_code", { length: 32 }).notNull(),
    channelKey: varchar("channel_key", { length: 40 })
      .notNull()
      .references(() => spectralChannels.channelKey, { onDelete: "cascade" }),
    satellite: varchar("satellite", { length: 32 }).notNull(),
    obsTime: timestamp("obs_time", { withTimezone: true }).notNull(),
    scanMode: varchar("scan_mode", { length: 32 }).notNull(),
    centerLat: real("center_lat").notNull(),
    centerLon: real("center_lon").notNull(),
    typhoonWindMs: integer("typhoon_wind_ms").notNull(),
    typhoonPressureHpa: integer("typhoon_pressure_hpa").notNull(),
    minTbbK: real("min_tbb_k").notNull(),
    maxAlbedoPct: real("max_albedo_pct").notNull(),
    solarZenithDeg: real("solar_zenith_deg").notNull(),
    cloudCoverPct: real("cloud_cover_pct").notNull(),
    qualityFlag: varchar("quality_flag", { length: 24 }).notNull(),
    sizeKbPng: integer("size_kb_png").notNull(),
    sizeKbGeotiff: integer("size_kb_geotiff").notNull(),
    sizeKbNetcdf: integer("size_kb_netcdf").notNull(),
    rotationDeg: real("rotation_deg").notNull(),
  },
  (table) => [
    index("idx_frames_event_code").on(table.eventCode),
    index("idx_frames_channel_key").on(table.channelKey),
    index("idx_frames_obs_time").on(table.obsTime),
    index("idx_frames_satellite").on(table.satellite),
  ]
);

export const channelPresets = pgTable("ops_satellite_channel_presets", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  description: text("description").notNull(),
  channelKeys: jsonb("channel_keys").$type<string[]>().notNull(),
  recommendedFormat: varchar("recommended_format", { length: 24 }).notNull(),
  isBuiltin: boolean("is_builtin").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const batchDownloadJobs = pgTable("ops_satellite_batch_download_jobs", {
  id: serial("id").primaryKey(),
  jobCode: varchar("job_code", { length: 40 }).notNull().unique(),
  title: varchar("title", { length: 140 }).notNull(),
  eventCode: varchar("event_code", { length: 32 }).notNull(),
  satelliteFilter: varchar("satellite_filter", { length: 64 }).notNull(),
  channelsJson: jsonb("channels_json").$type<string[]>().notNull(),
  frameIdsJson: jsonb("frame_ids_json").$type<number[]>().notNull(),
  frameCount: integer("frame_count").notNull(),
  dataFormat: varchar("data_format", { length: 24 }).notNull(), // PNG_QUANT | GEOTIFF_L1B | NETCDF4_RAW
  deliveryMode: varchar("delivery_mode", { length: 24 }).notNull(), // ZIP_STREAM | ARIA2_SCRIPT | WGET_SH | PYTHON_SDK
  namingTemplate: varchar("naming_template", { length: 32 }).notNull(), // WMO_STD | BY_CHANNEL_DIR | BY_TIME_DIR
  totalEstimatedMb: real("total_estimated_mb").notNull(),
  status: varchar("status", { length: 24 }).notNull().default("READY"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type TyphoonEvent = typeof typhoonEvents.$inferSelect;
export type SpectralChannel = typeof spectralChannels.$inferSelect;
export type ImageryFrame = typeof imageryFrames.$inferSelect;
export type ChannelPreset = typeof channelPresets.$inferSelect;
export type BatchDownloadJob = typeof batchDownloadJobs.$inferSelect;
