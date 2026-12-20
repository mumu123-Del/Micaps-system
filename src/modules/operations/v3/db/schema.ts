import {
  pgTable,
  serial,
  text,
  doublePrecision,
  integer,
  boolean,
  timestamp,
  jsonb,
  varchar,
} from "drizzle-orm/pg-core";

export const savedLocations = pgTable("ops_v3_saved_locations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  country: text("country").notNull().default(""),
  lat: doublePrecision("lat").notNull(),
  lon: doublePrecision("lon").notNull(),
  regionCode: varchar("region_code", { length: 16 }).notNull().default("gl"),
  notes: text("notes").default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const geohazardReports = pgTable("ops_v3_geohazard_reports", {
  id: serial("id").primaryKey(),
  reportType: varchar("report_type", { length: 24 }).notNull().default("global"), // global | spain | forensic
  role: varchar("role", { length: 24 }).notNull().default("underwriter"), // underwriter | policyholder
  locationName: text("location_name").notNull(),
  country: text("country").notNull().default(""),
  cadastralRef: text("cadastral_ref"),
  lat: doublePrecision("lat").notNull(),
  lon: doublePrecision("lon").notNull(),
  propertyValueUsd: doublePrecision("property_value_usd").notNull().default(350000),
  compositeScore: integer("composite_score").notNull(),
  riskBand: varchar("risk_band", { length: 24 }).notNull(),
  signalsJson: jsonb("signals_json").notNull(),
  economicJson: jsonb("economic_json").notNull(),
  narrative: text("narrative").notNull(),
  sourcesJson: jsonb("sources_json").notNull(),
  rawAnnexJson: jsonb("raw_annex_json").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const portfolioAssets = pgTable("ops_v3_portfolio_assets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address").notNull(),
  country: text("country").notNull().default(""),
  assetType: varchar("asset_type", { length: 32 }).notNull().default("commercial"),
  lat: doublePrecision("lat").notNull(),
  lon: doublePrecision("lon").notNull(),
  insuredValueUsd: doublePrecision("insured_value_usd").notNull(),
  alertThreshold: integer("alert_threshold").notNull().default(65),
  lastScore: integer("last_score").notNull().default(0),
  lastRiskBand: varchar("last_risk_band", { length: 24 }).notNull().default("LOW"),
  lastCheckedAt: timestamp("last_checked_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const alertEvents = pgTable("ops_v3_alert_events", {
  id: serial("id").primaryKey(),
  assetId: integer("asset_id").references(() => portfolioAssets.id, { onDelete: "set null" }),
  severity: varchar("severity", { length: 24 }).notNull().default("MODERATE"), // LOW | MODERATE | HIGH | CRITICAL
  category: varchar("category", { length: 32 }).notNull().default("seismic"),
  title: text("title").notNull(),
  description: text("description").notNull(),
  lat: doublePrecision("lat"),
  lon: doublePrecision("lon"),
  source: varchar("source", { length: 48 }).notNull().default("Brain Engine"),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const chatMessages = pgTable("ops_v3_chat_messages", {
  id: serial("id").primaryKey(),
  sessionId: varchar("session_id", { length: 64 }).notNull().default("default"),
  role: varchar("role", { length: 16 }).notNull(), // user | assistant
  content: text("content").notNull(),
  metaJson: jsonb("meta_json"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const apiKeys = pgTable("ops_v3_api_keys", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  keyPrefix: varchar("key_prefix", { length: 24 }).notNull(),
  keyHash: text("key_hash").notNull().unique(),
  tier: varchar("tier", { length: 24 }).notNull().default("underwriting"), // trial | underwriting | enterprise
  dailyQuota: integer("daily_quota").notNull().default(1000),
  requestsToday: integer("requests_today").notNull().default(0),
  totalRequests: integer("total_requests").notNull().default(0),
  lastResetDate: varchar("last_reset_date", { length: 16 }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const apiUsageLogs = pgTable("ops_v3_api_usage_logs", {
  id: serial("id").primaryKey(),
  apiKeyId: integer("api_key_id")
    .notNull()
    .references(() => apiKeys.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  statusCode: integer("status_code").notNull().default(200),
  latencyMs: integer("latency_ms").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type SavedLocation = typeof savedLocations.$inferSelect;
export type GeohazardReport = typeof geohazardReports.$inferSelect;
export type PortfolioAsset = typeof portfolioAssets.$inferSelect;
export type AlertEvent = typeof alertEvents.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type ApiKeyRow = typeof apiKeys.$inferSelect;
