import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
} from 'drizzle-orm/pg-core';
import type { LayerStateMap, SynopticAnnotation } from '@/lib/types';

export const webAccounts = pgTable('web_accounts', {
  id: text('id').primaryKey(),
  usernameKey: text('username_key').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  profileCipher: text('profile_cipher').notNull(),
  role: text('role').notNull().default('viewer'),
});

export const webSessions = pgTable('web_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  accountId: text('account_id').notNull().references(() => webAccounts.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const stations = pgTable('stations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  province: text('province').notNull(),
  region: text('region').notNull(),
  lat: doublePrecision('lat').notNull(),
  lon: doublePrecision('lon').notNull(),
  altitude: integer('altitude').notNull(),
  hasSounding: boolean('has_sounding').notNull().default(false),
  isFavorite: boolean('is_favorite').notNull().default(false),
});

export const synopticAnalyses = pgTable('synoptic_analyses', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  analyst: text('analyst').notNull().default('值班预报员'),
  baseDate: text('base_date').notNull().default('2025-05-18'),
  forecastHour: integer('forecast_hour').notNull().default(0),
  pressureLevel: text('pressure_level').notNull().default('surface'),
  model: text('model').notNull().default('OBS'),
  shadedField: text('shaded_field').notNull().default('none'),
  basemap: text('basemap').notNull().default('dark'),
  centerLat: doublePrecision('center_lat').notNull().default(34.5),
  centerLon: doublePrecision('center_lon').notNull().default(109.5),
  zoom: integer('zoom').notNull().default(4),
  layerState: jsonb('layer_state').$type<LayerStateMap>().notNull(),
  annotations: jsonb('annotations').$type<SynopticAnnotation[]>().notNull(),
  isPreset: boolean('is_preset').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const weatherWarnings = pgTable('weather_warnings', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  warningType: text('warning_type').notNull(),
  severity: text('severity').notNull(),
  region: text('region').notNull(),
  polygon: jsonb('polygon').$type<[number, number][]>().notNull(),
  centerLat: doublePrecision('center_lat').notNull(),
  centerLon: doublePrecision('center_lon').notNull(),
  description: text('description').notNull(),
  guideline: text('guideline').notNull().default(''),
  issuedBy: text('issued_by').notNull().default('值班分析台'),
  active: boolean('active').notNull().default(true),
  status: text('status').notNull().default('active'),
  validHours: integer('valid_hours').notNull().default(24),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
});

export const forecastBulletins = pgTable('forecast_bulletins', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  shiftType: text('shift_type').notNull().default('早间会商'),
  forecaster: text('forecaster').notNull().default('首席预报员'),
  severityLevel: text('severity_level').notNull().default('重要'),
  validPeriod: text('valid_period').notNull().default('未来24小时'),
  synopticSummary: text('synoptic_summary').notNull(),
  keyRegions: text('key_regions').notNull(),
  conclusion: text('conclusion').notNull(),
  analysisId: integer('analysis_id').references(() => synopticAnalyses.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const weatherCache = pgTable('weather_cache', {
  cacheKey: text('cache_key').primaryKey(),
  source: text('source').notNull(),
  payload: jsonb('payload').notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const gridEdits = pgTable('grid_edits', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  forecaster: text('forecaster').notNull().default('值班预报员'),
  status: text('status').notNull().default('draft'), // 'draft' | 'submitted'
  model: text('model').notNull().default('OBS'),
  level: text('level').notNull().default('surface'),
  field: text('field').notNull().default('temp'),
  validTime: text('valid_time').notNull().default(''),
  forecastHour: integer('forecast_hour').notNull().default(0),
  lats: jsonb('lats').$type<number[]>().notNull(),
  lons: jsonb('lons').$type<number[]>().notNull(),
  values: jsonb('values').$type<number[]>().notNull(),
  baseline: jsonb('baseline').$type<number[]>().notNull(),
  editedCells: integer('edited_cells').notNull().default(0),
  minDelta: doublePrecision('min_delta').notNull().default(0),
  maxDelta: doublePrecision('max_delta').notNull().default(0),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
