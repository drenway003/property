-- Property Book — 0001_foundation.sql
-- Core extensions, platform settings (FREE mode enforced by default),
-- taxonomy/locations, profiles, sessions, staff scopes, audit & outbox.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- ---------------------------------------------------------------------------
-- Platform settings & versioned feature flags (FREE master lock)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id                integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  platform_mode     text NOT NULL DEFAULT 'FREE' CHECK (platform_mode IN ('FREE', 'PAID')),
  config_version    integer NOT NULL DEFAULT 1,
  free_personal_quota integer NOT NULL DEFAULT 3 CHECK (free_personal_quota >= 1),
  free_business_quota integer NOT NULL DEFAULT 10 CHECK (free_business_quota >= 1),
  listing_expiry_days integer NOT NULL DEFAULT 45 CHECK (listing_expiry_days >= 7),
  identity_renewal_months integer NOT NULL DEFAULT 12 CHECK (identity_renewal_months >= 1),
  max_promoted_ratio numeric(4,3) NOT NULL DEFAULT 0.166 CHECK (max_promoted_ratio BETWEEN 0 AND 0.25),
  updated_by        uuid,
  updated_at        timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (id, platform_mode, config_version)
VALUES (1, 'FREE', 1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.feature_flags (
  key               text PRIMARY KEY,
  enabled           boolean NOT NULL DEFAULT false,
  is_commercial     boolean NOT NULL DEFAULT false,
  version           integer NOT NULL DEFAULT 1,
  description       text,
  updated_by        uuid,
  updated_at        timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.feature_flags (key, enabled, is_commercial, description) VALUES
  ('marketplace.browse', true, false, 'Public guest browsing, search, map, and contact'),
  ('marketplace.sharing', true, false, 'Room sharing and bed availability feed'),
  ('marketplace.qr_board', true, false, 'Printable A4 To Let QR board'),
  ('marketplace.smart_search', true, false, 'Trilingual rules-based smart search'),
  ('commerce.catalog', false, true, 'Paid plan catalog (overridden by FREE master mode)'),
  ('commerce.checkout', false, true, 'Paid checkout & orders (overridden by FREE master mode)'),
  ('commerce.boosts', false, true, 'Promoted/boost placements (overridden by FREE master mode)'),
  ('commerce.subscriptions', false, true, 'Business Plus/Pro subscriptions (overridden by FREE master mode)')
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Locations & taxonomy (controlled by Central/Super Admin; never destructively deleted)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.districts (
  id                text PRIMARY KEY,
  name_en           text NOT NULL,
  name_si           text NOT NULL,
  name_ta           text NOT NULL,
  province          text NOT NULL,
  center_lat        double precision NOT NULL,
  center_lng        double precision NOT NULL,
  enabled           boolean NOT NULL DEFAULT false,
  launch_order      integer NOT NULL DEFAULT 99,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cities (
  id                text PRIMARY KEY,
  district_id       text NOT NULL REFERENCES public.districts(id) ON DELETE RESTRICT,
  name_en           text NOT NULL,
  name_si           text NOT NULL,
  name_ta           text NOT NULL,
  aliases           text[] NOT NULL DEFAULT '{}',
  lat               double precision NOT NULL,
  lng               double precision NOT NULL,
  enabled           boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.areas (
  id                text PRIMARY KEY,
  city_id           text NOT NULL REFERENCES public.cities(id) ON DELETE RESTRICT,
  district_id       text NOT NULL REFERENCES public.districts(id) ON DELETE RESTRICT,
  name_en           text NOT NULL,
  name_si           text NOT NULL,
  name_ta           text NOT NULL,
  aliases           text[] NOT NULL DEFAULT '{}',
  enabled           boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.categories (
  id                text PRIMARY KEY,
  slug              text NOT NULL UNIQUE,
  listing_types     text[] NOT NULL,
  name_en           text NOT NULL,
  name_si           text NOT NULL,
  name_ta           text NOT NULL,
  sort_order        integer NOT NULL DEFAULT 0,
  enabled           boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.facilities (
  id                text PRIMARY KEY,
  name_en           text NOT NULL,
  name_si           text NOT NULL,
  name_ta           text NOT NULL,
  scope             text NOT NULL DEFAULT 'general' CHECK (scope IN ('general', 'sharing')),
  enabled           boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.deed_types (
  id                text PRIMARY KEY,
  name_en           text NOT NULL,
  name_si           text NOT NULL,
  name_ta           text NOT NULL,
  enabled           boolean NOT NULL DEFAULT true
);

-- ---------------------------------------------------------------------------
-- Customer profiles & sessions (one account for customer + advertiser + business)
-- Auth identity links to auth.users(id) when Supabase Auth is used.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_slug           text NOT NULL UNIQUE DEFAULT ('adv-' || encode(gen_random_bytes(6), 'hex')),
  auth_user_id          uuid UNIQUE,
  full_name             text NOT NULL,
  display_name          text NOT NULL,
  phone_e164            text UNIQUE,
  phone_verified_at     timestamptz,
  email                 text,
  email_verified_at     timestamptz,
  preferred_language    text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'si', 'ta')),
  advertiser_category   text NOT NULL DEFAULT 'owner' CHECK (advertiser_category IN ('owner', 'agent', 'developer', 'company')),
  account_state         text NOT NULL DEFAULT 'active' CHECK (account_state IN ('active', 'restricted', 'suspended', 'deletion_requested', 'deletion_in_progress', 'deleted')),
  user_verification_status text NOT NULL DEFAULT 'not_requested' CHECK (user_verification_status IN ('not_requested', 'pending', 'under_review', 'info_required', 'verified', 'rejected', 'revoked', 'expired')),
  user_verified_until   timestamptz,
  business_status       text NOT NULL DEFAULT 'none' CHECK (business_status IN ('none', 'draft', 'submitted', 'under_review', 'info_required', 'approved', 'rejected', 'suspended', 'closed')),
  contact_visibility    jsonb NOT NULL DEFAULT '{"call": true, "whatsapp": true}'::jsonb,
  notification_prefs    jsonb NOT NULL DEFAULT '{"transactional": true, "alerts": false, "marketing": false}'::jsonb,
  last_confirmed_at     timestamptz,
  joined_at             timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  deleted_at            timestamptz
);

CREATE TABLE IF NOT EXISTS public.user_sessions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash        text NOT NULL UNIQUE,
  device_label      text,
  platform          text NOT NULL DEFAULT 'web' CHECK (platform IN ('web', 'android', 'ios')),
  mfa_verified_at   timestamptz,
  last_active_at    timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL,
  revoked_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Staff administration & district authority (separate from customer capabilities)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_accounts (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  staff_role        text NOT NULL CHECK (staff_role IN ('super_admin', 'central_admin', 'area_admin', 'support', 'finance')),
  mfa_enabled       boolean NOT NULL DEFAULT false,
  active            boolean NOT NULL DEFAULT true,
  granted_by        uuid REFERENCES public.staff_accounts(id),
  granted_at        timestamptz NOT NULL DEFAULT now(),
  revoked_at        timestamptz
);

CREATE TABLE IF NOT EXISTS public.admin_permissions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id          uuid NOT NULL REFERENCES public.staff_accounts(id) ON DELETE CASCADE,
  permission        text NOT NULL,
  valid_until       timestamptz,
  granted_by        uuid REFERENCES public.staff_accounts(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (staff_id, permission)
);

CREATE TABLE IF NOT EXISTS public.admin_districts (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id          uuid NOT NULL REFERENCES public.staff_accounts(id) ON DELETE CASCADE,
  district_id       text NOT NULL REFERENCES public.districts(id) ON DELETE RESTRICT,
  valid_until       timestamptz,
  assigned_by       uuid REFERENCES public.staff_accounts(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (staff_id, district_id)
);

-- ---------------------------------------------------------------------------
-- Consent records, append-only audit logs, and durable outbox jobs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.consent_records (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  consent_type      text NOT NULL CHECK (consent_type IN ('terms', 'privacy', 'marketing', 'alerts', 'qr_public_phone')),
  policy_version    text NOT NULL,
  granted           boolean NOT NULL,
  recorded_at       timestamptz NOT NULL DEFAULT now(),
  source            text NOT NULL DEFAULT 'web'
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_profile_id  uuid,
  actor_staff_id    uuid,
  action            text NOT NULL,
  object_type       text NOT NULL,
  object_id         text,
  district_id       text,
  reason            text,
  old_values        jsonb,
  new_values        jsonb,
  request_id        text,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_object ON public.audit_logs (object_type, object_id);

CREATE TABLE IF NOT EXISTS public.outbox_jobs (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type          text NOT NULL,
  idempotency_key   text NOT NULL UNIQUE,
  payload           jsonb NOT NULL DEFAULT '{}'::jsonb,
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'dead_letter')),
  attempts          integer NOT NULL DEFAULT 0,
  max_attempts      integer NOT NULL DEFAULT 5,
  last_error        text,
  run_after         timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending ON public.outbox_jobs (status, run_after) WHERE status IN ('pending', 'failed');
