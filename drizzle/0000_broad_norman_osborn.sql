CREATE TABLE "forecast_bulletins" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"shift_type" text DEFAULT '早间会商' NOT NULL,
	"forecaster" text DEFAULT '首席预报员' NOT NULL,
	"severity_level" text DEFAULT '重要' NOT NULL,
	"valid_period" text DEFAULT '未来24小时' NOT NULL,
	"synoptic_summary" text NOT NULL,
	"key_regions" text NOT NULL,
	"conclusion" text NOT NULL,
	"analysis_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grid_edits" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"forecaster" text DEFAULT '值班预报员' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"model" text DEFAULT 'OBS' NOT NULL,
	"level" text DEFAULT 'surface' NOT NULL,
	"field" text DEFAULT 'temp' NOT NULL,
	"valid_time" text DEFAULT '' NOT NULL,
	"forecast_hour" integer DEFAULT 0 NOT NULL,
	"lats" jsonb NOT NULL,
	"lons" jsonb NOT NULL,
	"values" jsonb NOT NULL,
	"baseline" jsonb NOT NULL,
	"edited_cells" integer DEFAULT 0 NOT NULL,
	"min_delta" double precision DEFAULT 0 NOT NULL,
	"max_delta" double precision DEFAULT 0 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stations" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"province" text NOT NULL,
	"region" text NOT NULL,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"altitude" integer NOT NULL,
	"has_sounding" boolean DEFAULT false NOT NULL,
	"is_favorite" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "synoptic_analyses" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"analyst" text DEFAULT '值班预报员' NOT NULL,
	"base_date" text DEFAULT '2025-05-18' NOT NULL,
	"forecast_hour" integer DEFAULT 0 NOT NULL,
	"pressure_level" text DEFAULT 'surface' NOT NULL,
	"model" text DEFAULT 'OBS' NOT NULL,
	"shaded_field" text DEFAULT 'none' NOT NULL,
	"basemap" text DEFAULT 'dark' NOT NULL,
	"center_lat" double precision DEFAULT 34.5 NOT NULL,
	"center_lon" double precision DEFAULT 109.5 NOT NULL,
	"zoom" integer DEFAULT 4 NOT NULL,
	"layer_state" jsonb NOT NULL,
	"annotations" jsonb NOT NULL,
	"is_preset" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weather_cache" (
	"cache_key" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"payload" jsonb NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weather_warnings" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"warning_type" text NOT NULL,
	"severity" text NOT NULL,
	"region" text NOT NULL,
	"polygon" jsonb NOT NULL,
	"center_lat" double precision NOT NULL,
	"center_lon" double precision NOT NULL,
	"description" text NOT NULL,
	"guideline" text DEFAULT '' NOT NULL,
	"issued_by" text DEFAULT '值班分析台' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"valid_hours" integer DEFAULT 24 NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "web_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"username_key" text NOT NULL,
	"password_hash" text NOT NULL,
	"profile_cipher" text NOT NULL,
	"role" text DEFAULT 'viewer' NOT NULL,
	CONSTRAINT "web_accounts_username_key_unique" UNIQUE("username_key")
);
--> statement-breakpoint
CREATE TABLE "web_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ops_v3_alert_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"asset_id" integer,
	"severity" varchar(24) DEFAULT 'MODERATE' NOT NULL,
	"category" varchar(32) DEFAULT 'seismic' NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"lat" double precision,
	"lon" double precision,
	"source" varchar(48) DEFAULT 'Brain Engine' NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ops_v3_api_keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"key_prefix" varchar(24) NOT NULL,
	"key_hash" text NOT NULL,
	"tier" varchar(24) DEFAULT 'underwriting' NOT NULL,
	"daily_quota" integer DEFAULT 1000 NOT NULL,
	"requests_today" integer DEFAULT 0 NOT NULL,
	"total_requests" integer DEFAULT 0 NOT NULL,
	"last_reset_date" varchar(16) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ops_v3_api_keys_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
CREATE TABLE "ops_v3_api_usage_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"api_key_id" integer NOT NULL,
	"endpoint" text NOT NULL,
	"status_code" integer DEFAULT 200 NOT NULL,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ops_v3_chat_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" varchar(64) DEFAULT 'default' NOT NULL,
	"role" varchar(16) NOT NULL,
	"content" text NOT NULL,
	"meta_json" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ops_v3_geohazard_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_type" varchar(24) DEFAULT 'global' NOT NULL,
	"role" varchar(24) DEFAULT 'underwriter' NOT NULL,
	"location_name" text NOT NULL,
	"country" text DEFAULT '' NOT NULL,
	"cadastral_ref" text,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"property_value_usd" double precision DEFAULT 350000 NOT NULL,
	"composite_score" integer NOT NULL,
	"risk_band" varchar(24) NOT NULL,
	"signals_json" jsonb NOT NULL,
	"economic_json" jsonb NOT NULL,
	"narrative" text NOT NULL,
	"sources_json" jsonb NOT NULL,
	"raw_annex_json" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ops_v3_portfolio_assets" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"address" text NOT NULL,
	"country" text DEFAULT '' NOT NULL,
	"asset_type" varchar(32) DEFAULT 'commercial' NOT NULL,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"insured_value_usd" double precision NOT NULL,
	"alert_threshold" integer DEFAULT 65 NOT NULL,
	"last_score" integer DEFAULT 0 NOT NULL,
	"last_risk_band" varchar(24) DEFAULT 'LOW' NOT NULL,
	"last_checked_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ops_v3_saved_locations" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"country" text DEFAULT '' NOT NULL,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"region_code" varchar(16) DEFAULT 'gl' NOT NULL,
	"notes" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ops_satellite_batch_download_jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"job_code" varchar(40) NOT NULL,
	"title" varchar(140) NOT NULL,
	"event_code" varchar(32) NOT NULL,
	"satellite_filter" varchar(64) NOT NULL,
	"channels_json" jsonb NOT NULL,
	"frame_ids_json" jsonb NOT NULL,
	"frame_count" integer NOT NULL,
	"data_format" varchar(24) NOT NULL,
	"delivery_mode" varchar(24) NOT NULL,
	"naming_template" varchar(32) NOT NULL,
	"total_estimated_mb" real NOT NULL,
	"status" varchar(24) DEFAULT 'READY' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_satellite_batch_download_jobs_job_code_unique" UNIQUE("job_code")
);
--> statement-breakpoint
CREATE TABLE "ops_satellite_channel_presets" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(80) NOT NULL,
	"description" text NOT NULL,
	"channel_keys" jsonb NOT NULL,
	"recommended_format" varchar(24) NOT NULL,
	"is_builtin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ops_satellite_imagery_frames" (
	"id" serial PRIMARY KEY NOT NULL,
	"frame_uid" varchar(120) NOT NULL,
	"event_id" integer NOT NULL,
	"event_code" varchar(32) NOT NULL,
	"channel_key" varchar(40) NOT NULL,
	"satellite" varchar(32) NOT NULL,
	"obs_time" timestamp with time zone NOT NULL,
	"scan_mode" varchar(32) NOT NULL,
	"center_lat" real NOT NULL,
	"center_lon" real NOT NULL,
	"typhoon_wind_ms" integer NOT NULL,
	"typhoon_pressure_hpa" integer NOT NULL,
	"min_tbb_k" real NOT NULL,
	"max_albedo_pct" real NOT NULL,
	"solar_zenith_deg" real NOT NULL,
	"cloud_cover_pct" real NOT NULL,
	"quality_flag" varchar(24) NOT NULL,
	"size_kb_png" integer NOT NULL,
	"size_kb_geotiff" integer NOT NULL,
	"size_kb_netcdf" integer NOT NULL,
	"rotation_deg" real NOT NULL,
	CONSTRAINT "ops_satellite_imagery_frames_frame_uid_unique" UNIQUE("frame_uid")
);
--> statement-breakpoint
CREATE TABLE "ops_satellite_spectral_channels" (
	"id" serial PRIMARY KEY NOT NULL,
	"channel_key" varchar(40) NOT NULL,
	"satellite" varchar(32) NOT NULL,
	"sensor" varchar(32) NOT NULL,
	"band_code" varchar(24) NOT NULL,
	"name_zh" varchar(64) NOT NULL,
	"wavelength" varchar(32) NOT NULL,
	"category" varchar(24) NOT NULL,
	"resolution_km" real NOT NULL,
	"unit" varchar(32) NOT NULL,
	"lut_mode" varchar(32) NOT NULL,
	"avg_png_mb" real NOT NULL,
	"avg_geotiff_mb" real NOT NULL,
	"avg_netcdf_mb" real NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"application_note" text NOT NULL,
	CONSTRAINT "ops_satellite_spectral_channels_channel_key_unique" UNIQUE("channel_key")
);
--> statement-breakpoint
CREATE TABLE "ops_satellite_typhoon_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(32) NOT NULL,
	"name_zh" varchar(64) NOT NULL,
	"name_en" varchar(64) NOT NULL,
	"season" integer NOT NULL,
	"peak_category" varchar(48) NOT NULL,
	"max_wind_ms" integer NOT NULL,
	"min_pressure_hpa" integer NOT NULL,
	"min_tbb_k" real NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL,
	"bbox_north" real NOT NULL,
	"bbox_south" real NOT NULL,
	"bbox_west" real NOT NULL,
	"bbox_east" real NOT NULL,
	"base_image_path" varchar(128) NOT NULL,
	"track_json" jsonb NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "ops_satellite_typhoon_events_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "forecast_bulletins" ADD CONSTRAINT "forecast_bulletins_analysis_id_synoptic_analyses_id_fk" FOREIGN KEY ("analysis_id") REFERENCES "public"."synoptic_analyses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "web_sessions" ADD CONSTRAINT "web_sessions_account_id_web_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."web_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops_v3_alert_events" ADD CONSTRAINT "ops_v3_alert_events_asset_id_ops_v3_portfolio_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."ops_v3_portfolio_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops_v3_api_usage_logs" ADD CONSTRAINT "ops_v3_api_usage_logs_api_key_id_ops_v3_api_keys_id_fk" FOREIGN KEY ("api_key_id") REFERENCES "public"."ops_v3_api_keys"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops_satellite_imagery_frames" ADD CONSTRAINT "ops_satellite_imagery_frames_event_id_ops_satellite_typhoon_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."ops_satellite_typhoon_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ops_satellite_imagery_frames" ADD CONSTRAINT "ops_satellite_imagery_frames_channel_key_ops_satellite_spectral_channels_channel_key_fk" FOREIGN KEY ("channel_key") REFERENCES "public"."ops_satellite_spectral_channels"("channel_key") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_frames_event_code" ON "ops_satellite_imagery_frames" USING btree ("event_code");--> statement-breakpoint
CREATE INDEX "idx_frames_channel_key" ON "ops_satellite_imagery_frames" USING btree ("channel_key");--> statement-breakpoint
CREATE INDEX "idx_frames_obs_time" ON "ops_satellite_imagery_frames" USING btree ("obs_time");--> statement-breakpoint
CREATE INDEX "idx_frames_satellite" ON "ops_satellite_imagery_frames" USING btree ("satellite");