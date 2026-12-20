-- Local PostgreSQL only. Public deployments use dmz-postgres.sql instead.
BEGIN;
CREATE TABLE IF NOT EXISTS public.web_accounts (
  id text PRIMARY KEY,
  username_key text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  profile_cipher text NOT NULL,
  role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('viewer','admin'))
);
CREATE TABLE IF NOT EXISTS public.web_sessions (
  token_hash text PRIMARY KEY,
  account_id text NOT NULL REFERENCES public.web_accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS web_sessions_expires_at_idx ON public.web_sessions(expires_at);
REVOKE ALL ON public.web_accounts, public.web_sessions FROM PUBLIC;
COMMIT;
