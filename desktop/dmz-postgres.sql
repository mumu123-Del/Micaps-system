-- Run as the provisioning owner, connected to micaps_dmz on the DMZ host.
-- Create micaps_dmz_web separately as LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
-- NOREPLICATION, with a dedicated SCRAM credential and no role memberships.
BEGIN;
DO $$
BEGIN
  IF current_database() <> 'micaps_dmz' OR current_user = 'micaps_dmz_web' THEN
    RAISE EXCEPTION 'Use a provisioning owner on the dedicated micaps_dmz database';
  END IF;
END $$;
REVOKE ALL ON DATABASE micaps_dmz FROM PUBLIC;
GRANT CONNECT ON DATABASE micaps_dmz TO micaps_dmz_web;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO micaps_dmz_web;

CREATE TABLE IF NOT EXISTS public.web_accounts (
  id text PRIMARY KEY,
  username_key text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  profile_cipher text NOT NULL,
  role text NOT NULL DEFAULT 'viewer' CHECK (role = 'viewer')
);
CREATE TABLE IF NOT EXISTS public.web_sessions (
  token_hash text PRIMARY KEY,
  account_id text NOT NULL REFERENCES public.web_accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS web_sessions_expires_at_idx ON public.web_sessions(expires_at);
CREATE TABLE IF NOT EXISTS public.weather_cache (
  cache_key text PRIMARY KEY,
  source text NOT NULL,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
GRANT SELECT (id, username_key, password_hash, role), INSERT (id, username_key, password_hash, profile_cipher)
  ON public.web_accounts TO micaps_dmz_web;
GRANT SELECT, INSERT, DELETE ON public.web_sessions TO micaps_dmz_web;
GRANT SELECT, INSERT, UPDATE ON public.weather_cache TO micaps_dmz_web;
COMMIT;
