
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
;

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
;

CREATE TABLE "ops_v3_api_usage_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"api_key_id" integer NOT NULL,
	"endpoint" text NOT NULL,
	"status_code" integer DEFAULT 200 NOT NULL,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
;

CREATE TABLE "ops_v3_chat_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" varchar(64) DEFAULT 'default' NOT NULL,
	"role" varchar(16) NOT NULL,
	"content" text NOT NULL,
	"meta_json" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
;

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
;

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
;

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
;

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
;

CREATE TABLE "ops_satellite_channel_presets" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(80) NOT NULL,
	"description" text NOT NULL,
	"channel_keys" jsonb NOT NULL,
	"recommended_format" varchar(24) NOT NULL,
	"is_builtin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
;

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
;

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
;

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
;

ALTER TABLE "ops_v3_alert_events" ADD CONSTRAINT "ops_v3_alert_events_asset_id_ops_v3_portfolio_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."ops_v3_portfolio_assets"("id") ON DELETE set null ON UPDATE no action;;

ALTER TABLE "ops_v3_api_usage_logs" ADD CONSTRAINT "ops_v3_api_usage_logs_api_key_id_ops_v3_api_keys_id_fk" FOREIGN KEY ("api_key_id") REFERENCES "public"."ops_v3_api_keys"("id") ON DELETE cascade ON UPDATE no action;;

ALTER TABLE "ops_satellite_imagery_frames" ADD CONSTRAINT "ops_satellite_imagery_frames_event_id_ops_satellite_typhoon_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."ops_satellite_typhoon_events"("id") ON DELETE cascade ON UPDATE no action;;

ALTER TABLE "ops_satellite_imagery_frames" ADD CONSTRAINT "ops_satellite_imagery_frames_channel_key_ops_satellite_spectral_channels_channel_key_fk" FOREIGN KEY ("channel_key") REFERENCES "public"."ops_satellite_spectral_channels"("channel_key") ON DELETE cascade ON UPDATE no action;;

CREATE INDEX "idx_frames_event_code" ON "ops_satellite_imagery_frames" USING btree ("event_code");;

CREATE INDEX "idx_frames_channel_key" ON "ops_satellite_imagery_frames" USING btree ("channel_key");;

CREATE INDEX "idx_frames_obs_time" ON "ops_satellite_imagery_frames" USING btree ("obs_time");;

CREATE INDEX "idx_frames_satellite" ON "ops_satellite_imagery_frames" USING btree ("satellite");
