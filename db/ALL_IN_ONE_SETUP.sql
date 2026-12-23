-- Property Book — Combined Migrations (0001..0006) + Reference Seed (0001)
-- Paste this entire script into Supabase Dashboard -> SQL Editor -> Run.
-- Safe to re-run (uses IF NOT EXISTS / ON CONFLICT DO NOTHING).

-- ===========================================================================
-- FILE: 0001_foundation.sql
-- ===========================================================================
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


-- ===========================================================================
-- FILE: 0002_marketplace_listings.sql
-- ===========================================================================
-- Property Book — 0002_marketplace_listings.sql
-- Listings, revisions, sharing rooms/beds (atomic), media, saves, follows,
-- saved searches, alerts, contact events, view counters.

CREATE TABLE IF NOT EXISTS public.listings (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_code           text NOT NULL UNIQUE DEFAULT ('PB-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6))),
  slug                  text NOT NULL UNIQUE,
  owner_profile_id      uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_profile_id   uuid,
  listing_type          text NOT NULL CHECK (listing_type IN ('rent', 'buy', 'lease', 'sharing')),
  category_id           text NOT NULL REFERENCES public.categories(id),
  district_id           text NOT NULL REFERENCES public.districts(id),
  city_id               text REFERENCES public.cities(id),
  area_id               text REFERENCES public.areas(id),
  status                text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_review', 'active', 'rejected', 'paused', 'sold_rented', 'expired', 'removed', 'suspended')),
  published_revision_id uuid,
  title                 text NOT NULL,
  description           text NOT NULL DEFAULT '',
  price_minor           bigint NOT NULL CHECK (price_minor >= 0),
  currency              text NOT NULL DEFAULT 'LKR',
  price_period          text NOT NULL DEFAULT 'month' CHECK (price_period IN ('total', 'month', 'person_month', 'perch', 'year', 'lease_total')),
  negotiable            boolean NOT NULL DEFAULT false,
  deposit_text          text,
  bedrooms              integer CHECK (bedrooms IS NULL OR bedrooms >= 0),
  bathrooms             integer CHECK (bathrooms IS NULL OR bathrooms >= 0),
  parking_spots         integer CHECK (parking_spots IS NULL OR parking_spots >= 0),
  land_perches          numeric(10,2) CHECK (land_perches IS NULL OR land_perches >= 0),
  floor_area_sqft       integer CHECK (floor_area_sqft IS NULL OR floor_area_sqft >= 0),
  furnishing            text CHECK (furnishing IS NULL OR furnishing IN ('unfurnished', 'semi_furnished', 'furnished')),
  deed_type_id          text REFERENCES public.deed_types(id),
  attributes            jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Approximate public coordinates (safe for map & guests)
  public_location_label text NOT NULL,
  public_geo            geography(Point, 4326),
  -- Private exact address & coordinates (NEVER exposed publicly)
  private_address       text,
  private_geo           geography(Point, 4326),
  -- Contact visibility preferences (raw phone resolved only via rate-limited contact API)
  allow_call            boolean NOT NULL DEFAULT true,
  allow_whatsapp        boolean NOT NULL DEFAULT true,
  qr_public_phone_opt_in boolean NOT NULL DEFAULT false,
  -- Independent green property verification badge (tied to verified revision)
  property_verified     boolean NOT NULL DEFAULT false,
  property_verified_revision_id uuid,
  property_verified_at  timestamptz,
  -- Sharing derived summary
  sharing_subtype       text CHECK (sharing_subtype IS NULL OR sharing_subtype IN ('bed_space', 'private_room', 'boarding_house')),
  beds_total            integer CHECK (beds_total IS NULL OR beds_total >= 1),
  beds_available        integer CHECK (beds_available IS NULL OR beds_available >= 0),
  -- Moderation & lifecycle
  is_promoted           boolean NOT NULL DEFAULT false, -- Always filtered out when platform_mode = FREE
  confirmed_at          timestamptz NOT NULL DEFAULT now(),
  published_at          timestamptz,
  expires_at            timestamptz,
  rejection_reason      text,
  is_synthetic_fixture  boolean NOT NULL DEFAULT false,
  version               integer NOT NULL DEFAULT 1,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_beds_available_le_total CHECK (beds_available IS NULL OR beds_total IS NULL OR beds_available <= beds_total)
);

CREATE INDEX IF NOT EXISTS idx_listings_feed ON public.listings (district_id, status, created_at DESC) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_listings_type_cat ON public.listings (listing_type, category_id, price_minor) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_listings_owner ON public.listings (owner_profile_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_geo ON public.listings USING GIST (public_geo) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_listings_fts ON public.listings USING GIN (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(public_location_label, '')));

CREATE TABLE IF NOT EXISTS public.listing_revisions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id        uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  revision_number   integer NOT NULL,
  snapshot          jsonb NOT NULL,
  is_material       boolean NOT NULL DEFAULT true,
  review_status     text NOT NULL DEFAULT 'pending' CHECK (review_status IN ('draft', 'pending', 'approved', 'rejected', 'superseded')),
  submitted_by      uuid NOT NULL REFERENCES public.profiles(id),
  reviewed_by_staff uuid,
  review_note       text,
  submitted_at      timestamptz,
  reviewed_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (listing_id, revision_number)
);

CREATE TABLE IF NOT EXISTS public.rooms (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id        uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  label             text NOT NULL,
  room_type         text NOT NULL CHECK (room_type IN ('bed_space', 'private_room', 'dorm')),
  beds_total        integer NOT NULL CHECK (beds_total >= 1),
  beds_available    integer NOT NULL CHECK (beds_available >= 0 AND beds_available <= beds_total),
  monthly_rent_minor bigint NOT NULL CHECK (monthly_rent_minor >= 0),
  attributes        jsonb NOT NULL DEFAULT '{}'::jsonb,
  version           integer NOT NULL DEFAULT 1,
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.listing_media (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id        uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  revision_id       uuid REFERENCES public.listing_revisions(id) ON DELETE SET NULL,
  bucket            text NOT NULL DEFAULT 'uploads-temp' CHECK (bucket IN ('uploads-temp', 'photos-public')),
  object_key        text NOT NULL,
  variant_keys      jsonb NOT NULL DEFAULT '{}'::jsonb, -- {thumb_320, card_640, detail_1280}
  perceptual_hash   text,
  mime_type         text NOT NULL,
  size_bytes        bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  width             integer,
  height            integer,
  is_cover          boolean NOT NULL DEFAULT false,
  sort_order        integer NOT NULL DEFAULT 0,
  label             text,
  exif_stripped     boolean NOT NULL DEFAULT false,
  moderation_status text NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'rejected', 'purged')),
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_listing_media_listing ON public.listing_media (listing_id, sort_order);

-- Atomic bed fill / free RPC (prevents negative beds or race conditions)
CREATE OR REPLACE FUNCTION public.update_sharing_bed_count(
  p_listing_id uuid,
  p_delta integer,
  p_expected_version integer
) RETURNS TABLE(beds_available integer, new_status text, new_version integer)
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_row public.listings%ROWTYPE;
  v_next integer;
  v_status text;
BEGIN
  SELECT * INTO v_row FROM public.listings WHERE id = p_listing_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LISTING_NOT_FOUND';
  END IF;
  IF v_row.listing_type <> 'sharing' OR v_row.beds_total IS NULL THEN
    RAISE EXCEPTION 'NOT_SHARING_LISTING';
  END IF;
  IF v_row.version <> p_expected_version THEN
    RAISE EXCEPTION 'VERSION_CONFLICT';
  END IF;
  v_next := GREATEST(0, LEAST(v_row.beds_total, COALESCE(v_row.beds_available, 0) + p_delta));
  v_status := CASE WHEN v_next = 0 AND v_row.status = 'active' THEN 'paused' ELSE v_row.status END;

  UPDATE public.listings
  SET beds_available = v_next,
      status = v_status,
      confirmed_at = now(),
      version = version + 1,
      updated_at = now()
  WHERE id = p_listing_id;

  RETURN QUERY SELECT v_next, v_status, v_row.version + 1;
END;
$$;

-- Customer saves, follows, saved searches, alerts
CREATE TABLE IF NOT EXISTS public.saves (
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  listing_id        uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, listing_id)
);

CREATE TABLE IF NOT EXISTS public.likes (
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  listing_id        uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, listing_id)
);

CREATE TABLE IF NOT EXISTS public.follows (
  follower_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  advertiser_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_profile_id, advertiser_profile_id),
  CHECK (follower_profile_id <> advertiser_profile_id)
);

CREATE TABLE IF NOT EXISTS public.saved_searches (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name              text NOT NULL,
  filters           jsonb NOT NULL,
  alerts_enabled    boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.alerts (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind              text NOT NULL,
  title             text NOT NULL,
  body              text NOT NULL,
  link_path         text,
  read_at           timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- Minimal pseudonymous contact taps & daily aggregates
CREATE TABLE IF NOT EXISTS public.contact_events (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id        uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  channel           text NOT NULL CHECK (channel IN ('call', 'whatsapp', 'share')),
  actor_hash        text,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.listing_daily_metrics (
  listing_id        uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  metric_date       date NOT NULL,
  views             integer NOT NULL DEFAULT 0,
  saves             integer NOT NULL DEFAULT 0,
  call_taps         integer NOT NULL DEFAULT 0,
  whatsapp_taps     integer NOT NULL DEFAULT 0,
  shares            integer NOT NULL DEFAULT 0,
  PRIMARY KEY (listing_id, metric_date)
);


-- ===========================================================================
-- FILE: 0003_verification_business.sql
-- ===========================================================================
-- Property Book — 0003_verification_business.sql
-- Protected identity verification (keyed HMAC uniqueness, no public SELECT, no permanent ID photos),
-- independent user (blue) & property (green) badges, and free business enrollment.

CREATE TABLE IF NOT EXISTS public.user_identities (
  profile_id        uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  legal_full_name   text NOT NULL,
  -- Keyed HMAC-SHA256 fingerprint using server-only NIC_HMAC_SECRET.
  -- Uniqueness enforced atomically across personal and business accounts.
  nic_hmac_fingerprint text NOT NULL UNIQUE,
  nic_format        text NOT NULL CHECK (nic_format IN ('old_9_plus_suffix', 'new_12_digit')),
  nic_masked        text NOT NULL, -- e.g. "****56789V"
  dob               date NOT NULL,
  provenance        text NOT NULL DEFAULT 'user_submitted',
  valid_until       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.business_profiles (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_profile_id  uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_type     text NOT NULL CHECK (business_type IN ('individual', 'registered_company')),
  trading_name      text NOT NULL,
  legal_name        text,
  registration_no_normalized text UNIQUE, -- Only for registered_company; NULL for individual
  business_phone_e164 text,
  business_email    text,
  district_id       text REFERENCES public.districts(id),
  status            text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'under_review', 'info_required', 'approved', 'rejected', 'suspended', 'closed')),
  representative_verified boolean NOT NULL DEFAULT false,
  approved_at       timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.private_documents (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_profile_id  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  purpose           text NOT NULL CHECK (purpose IN ('user_verification', 'property_verification', 'business_verification', 'support_evidence')),
  bucket            text NOT NULL DEFAULT 'docs-private' CHECK (bucket = 'docs-private'),
  object_key        text NOT NULL,
  mime_type         text NOT NULL,
  size_bytes        bigint NOT NULL CHECK (size_bytes > 0),
  retain_until      timestamptz, -- Set to immediate/bounded purge after adjudication
  purged_at         timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_verifications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_district_id text REFERENCES public.districts(id),
  assigned_staff_id uuid REFERENCES public.staff_accounts(id),
  claimed_until     timestamptz,
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'info_required', 'verified', 'rejected', 'revoked', 'expired')),
  external_method   text CHECK (external_method IS NULL OR external_method IN ('phone_call', 'whatsapp_call', 'external_video', 'in_person')),
  external_verified_at timestamptz,
  checklist         jsonb NOT NULL DEFAULT '{}'::jsonb,
  minimal_note      text,
  decision_reason   text,
  expires_at        timestamptz,
  decided_by_staff  uuid REFERENCES public.staff_accounts(id),
  decided_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.property_verifications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id        uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  revision_id       uuid REFERENCES public.listing_revisions(id),
  requester_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  district_id       text NOT NULL REFERENCES public.districts(id),
  assigned_staff_id uuid REFERENCES public.staff_accounts(id),
  claimed_until     timestamptz,
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'info_required', 'verified', 'rejected', 'revoked', 'expired')),
  evidence_types    text[] NOT NULL DEFAULT '{}',
  checklist         jsonb NOT NULL DEFAULT '{}'::jsonb,
  minimal_note      text,
  decision_reason   text,
  decided_by_staff  uuid REFERENCES public.staff_accounts(id),
  decided_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.business_verifications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_profile_id uuid NOT NULL REFERENCES public.business_profiles(id) ON DELETE CASCADE,
  assigned_staff_id uuid REFERENCES public.staff_accounts(id),
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'info_required', 'approved', 'rejected', 'revoked')),
  checklist         jsonb NOT NULL DEFAULT '{}'::jsonb,
  decision_reason   text,
  decided_by_staff  uuid REFERENCES public.staff_accounts(id),
  decided_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);


-- ===========================================================================
-- FILE: 0004_admin_moderation_deletion.sql
-- ===========================================================================
-- Property Book — 0004_admin_moderation_deletion.sql
-- Reports, moderation cases, appeals, support tickets,
-- genuine account deletion workflow, tasks, retention exceptions & backup replay ledger.

CREATE TABLE IF NOT EXISTS public.reports (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type       text NOT NULL CHECK (target_type IN ('listing', 'advertiser')),
  target_id         uuid NOT NULL,
  district_id       text REFERENCES public.districts(id),
  reporter_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reporter_hash     text,
  reason            text NOT NULL CHECK (reason IN ('scam', 'wrong_price', 'duplicate', 'sold_rented', 'abusive', 'unsafe', 'other')),
  details           text,
  credible          boolean NOT NULL DEFAULT true,
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'upheld', 'dismissed')),
  reviewed_by_staff uuid REFERENCES public.staff_accounts(id),
  resolution_note   text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  resolved_at       timestamptz
);

CREATE TABLE IF NOT EXISTS public.appeals (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  object_type       text NOT NULL,
  object_id         uuid NOT NULL,
  original_staff_id uuid REFERENCES public.staff_accounts(id),
  assigned_staff_id uuid REFERENCES public.staff_accounts(id),
  reason            text NOT NULL,
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'upheld', 'rejected')),
  decision_note     text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  resolved_at       timestamptz,
  CHECK (assigned_staff_id IS NULL OR assigned_staff_id <> original_staff_id)
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  category          text NOT NULL,
  subject           text NOT NULL,
  body              text NOT NULL,
  status            text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_user', 'resolved', 'closed')),
  assigned_staff_id uuid REFERENCES public.staff_accounts(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Genuine permanent account deletion ledger (launch-blocking requirement)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.deletion_requests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_code      text NOT NULL UNIQUE DEFAULT ('DEL-' || upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8))),
  profile_id        uuid, -- Nullable once hard-purged; kept as tombstone reference only
  source            text NOT NULL CHECK (source IN ('in_app', 'web_public', 'admin_assisted')),
  optional_reason   text,
  status            text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'verified', 'access_revoked', 'purging', 'completed', 'exception_review')),
  idempotency_key   text UNIQUE,
  due_at            timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  access_revoked_at timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.deletion_tasks (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deletion_request_id uuid NOT NULL REFERENCES public.deletion_requests(id) ON DELETE CASCADE,
  task_name         text NOT NULL, -- e.g. unpublish_listings, revoke_sessions, purge_r2_media, purge_identity, cancel_billing
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'skipped')),
  attempts          integer NOT NULL DEFAULT 0,
  last_error        text,
  completed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (deletion_request_id, task_name)
);

CREATE TABLE IF NOT EXISTS public.retention_exceptions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deletion_request_id uuid NOT NULL REFERENCES public.deletion_requests(id) ON DELETE CASCADE,
  category          text NOT NULL CHECK (category IN ('invoice_statutory', 'legal_hold', 'fraud_prevention_marker')),
  legal_basis       text NOT NULL,
  owner_role        text NOT NULL,
  retain_until      timestamptz NOT NULL,
  storage_ref       text,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- Atomic account deletion initiation RPC
CREATE OR REPLACE FUNCTION public.initiate_account_deletion(
  p_profile_id uuid,
  p_source text,
  p_reason text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
) RETURNS TABLE(request_id uuid, receipt_code text, status text, due_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_req public.deletion_requests%ROWTYPE;
BEGIN
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_req FROM public.deletion_requests WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN QUERY SELECT v_req.id, v_req.receipt_code, v_req.status, v_req.due_at;
      RETURN;
    END IF;
  END IF;

  INSERT INTO public.deletion_requests (profile_id, source, optional_reason, status, idempotency_key, access_revoked_at)
  VALUES (p_profile_id, p_source, p_reason, 'access_revoked', p_idempotency_key, now())
  RETURNING * INTO v_req;

  -- Immediately revoke access, unpublish listings & business, revoke sessions
  UPDATE public.profiles SET account_state = 'deletion_in_progress', updated_at = now() WHERE id = p_profile_id;
  UPDATE public.user_sessions SET revoked_at = now() WHERE profile_id = p_profile_id AND revoked_at IS NULL;
  UPDATE public.listings SET status = 'removed', qr_public_phone_opt_in = false, updated_at = now() WHERE owner_profile_id = p_profile_id AND status <> 'removed';
  UPDATE public.business_profiles SET status = 'closed', updated_at = now() WHERE owner_profile_id = p_profile_id AND status <> 'closed';

  -- Queue idempotent purge worker tasks
  INSERT INTO public.deletion_tasks (deletion_request_id, task_name) VALUES
    (v_req.id, 'invalidate_caches_and_qr'),
    (v_req.id, 'stop_notifications_and_alerts'),
    (v_req.id, 'cancel_future_billing_if_any'),
    (v_req.id, 'purge_listing_media'),
    (v_req.id, 'purge_private_documents'),
    (v_req.id, 'purge_identity_and_profile'),
    (v_req.id, 'purge_auth_user')
  ON CONFLICT DO NOTHING;

  INSERT INTO public.outbox_jobs (job_type, idempotency_key, payload)
  VALUES ('account.deletion.purge', 'del-' || v_req.id::text, jsonb_build_object('deletion_request_id', v_req.id, 'profile_id', p_profile_id))
  ON CONFLICT DO NOTHING;

  RETURN QUERY SELECT v_req.id, v_req.receipt_code, v_req.status, v_req.due_at;
END;
$$;


-- ===========================================================================
-- FILE: 0005_commercial_dormant.sql
-- ===========================================================================
-- Property Book — 0005_commercial_dormant.sql
-- Dormant commercial infrastructure built BEFORE launch.
-- Enforced CLOSED by default whenever platform_settings.platform_mode = 'FREE'.
-- NO hardcoded prices, NO badge purchases, NO auto-enrollment.

CREATE TABLE IF NOT EXISTS public.membership_plans (
  id                text PRIMARY KEY, -- e.g. registered_free, business_plus, business_pro
  audience          text NOT NULL CHECK (audience IN ('personal', 'business')),
  display_order     integer NOT NULL DEFAULT 0,
  is_active         boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.plan_versions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id           text NOT NULL REFERENCES public.membership_plans(id) ON DELETE RESTRICT,
  version_number    integer NOT NULL,
  status            text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  name_en           text NOT NULL,
  name_si           text NOT NULL,
  name_ta           text NOT NULL,
  description_en    text,
  description_si    text,
  description_ta    text,
  currency          text NOT NULL DEFAULT 'LKR',
  price_minor       bigint NOT NULL CHECK (price_minor >= 0),
  billing_period    text NOT NULL CHECK (billing_period IN ('none', 'monthly', 'quarterly', 'yearly', 'one_time')),
  included_active_ads integer NOT NULL DEFAULT 2 CHECK (included_active_ads >= 0),
  extra_ad_fee_minor bigint NOT NULL DEFAULT 0 CHECK (extra_ad_fee_minor >= 0),
  listing_validity_days integer NOT NULL DEFAULT 45,
  max_photos        integer NOT NULL DEFAULT 15,
  boost_credits     integer NOT NULL DEFAULT 0,
  featured_credits  integer NOT NULL DEFAULT 0,
  analytics_tier    text NOT NULL DEFAULT 'basic' CHECK (analytics_tier IN ('basic', 'extended', 'advanced')),
  -- Explicitly forbidden: verification badges can NEVER be granted by a plan
  grants_verification_badge boolean NOT NULL DEFAULT false CHECK (grants_verification_badge = false),
  published_at      timestamptz,
  created_by_staff  uuid REFERENCES public.staff_accounts(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.memberships (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_version_id   uuid NOT NULL REFERENCES public.plan_versions(id),
  status            text NOT NULL CHECK (status IN ('trial', 'active', 'grace', 'canceled_at_period_end', 'expired', 'suspended')),
  is_complimentary  boolean NOT NULL DEFAULT false,
  granted_reason    text,
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz,
  auto_renew        boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.entitlement_ledger (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  credit_type       text NOT NULL CHECK (credit_type IN ('extra_listing', 'boost', 'featured')),
  delta             integer NOT NULL,
  reason            text NOT NULL,
  reference_id      text UNIQUE, -- idempotent grant/use
  expires_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number      text NOT NULL UNIQUE DEFAULT ('ORD-' || upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8))),
  profile_id        uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  plan_version_id   uuid REFERENCES public.plan_versions(id),
  provider          text NOT NULL, -- sandbox, payhere, bank_transfer, play_billing
  amount_minor      bigint NOT NULL CHECK (amount_minor >= 0),
  currency          text NOT NULL DEFAULT 'LKR',
  status            text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'pending', 'authorized', 'paid', 'failed', 'canceled', 'refunded', 'partially_refunded', 'disputed')),
  idempotency_key   text NOT NULL UNIQUE,
  provider_ref      text UNIQUE,
  explicit_consent_at timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_events (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider          text NOT NULL,
  provider_event_id text NOT NULL,
  order_id          uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  signature_valid   boolean NOT NULL DEFAULT false,
  payload_redacted  jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_event_id)
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number    text NOT NULL UNIQUE,
  order_id          uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  subtotal_minor    bigint NOT NULL,
  tax_minor         bigint NOT NULL DEFAULT 0,
  total_minor       bigint NOT NULL,
  currency          text NOT NULL DEFAULT 'LKR',
  issued_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.refunds (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id          uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  amount_minor      bigint NOT NULL CHECK (amount_minor > 0),
  reason            text NOT NULL,
  status            text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'processed', 'rejected')),
  approved_by_staff uuid REFERENCES public.staff_accounts(id),
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.promotions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id        uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  promotion_type    text NOT NULL CHECK (promotion_type IN ('boost', 'featured')),
  district_id       text NOT NULL REFERENCES public.districts(id),
  starts_at         timestamptz NOT NULL,
  ends_at           timestamptz NOT NULL,
  status            text NOT NULL DEFAULT 'paused' CHECK (status IN ('scheduled', 'active', 'paused', 'expired', 'canceled')),
  created_at        timestamptz NOT NULL DEFAULT now()
);


-- ===========================================================================
-- FILE: 0006_rls_policies.sql
-- ===========================================================================
-- Property Book — 0006_rls_policies.sql
-- Row Level Security across all exposed tables + safe public views.
-- Least privilege: NO public access to user_identities, private_documents, orders,
-- deletion_requests, audit_logs, or staff tables.

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deed_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outbox_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_daily_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appeals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deletion_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.retention_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entitlement_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;

-- Public taxonomy reads (enabled only)
DROP POLICY IF EXISTS districts_public_read ON public.districts;
CREATE POLICY districts_public_read ON public.districts FOR SELECT USING (enabled = true);
DROP POLICY IF EXISTS cities_public_read ON public.cities;
CREATE POLICY cities_public_read ON public.cities FOR SELECT USING (enabled = true);
DROP POLICY IF EXISTS areas_public_read ON public.areas;
CREATE POLICY areas_public_read ON public.areas FOR SELECT USING (enabled = true);
DROP POLICY IF EXISTS categories_public_read ON public.categories;
CREATE POLICY categories_public_read ON public.categories FOR SELECT USING (enabled = true);
DROP POLICY IF EXISTS facilities_public_read ON public.facilities;
CREATE POLICY facilities_public_read ON public.facilities FOR SELECT USING (enabled = true);
DROP POLICY IF EXISTS deed_types_public_read ON public.deed_types;
CREATE POLICY deed_types_public_read ON public.deed_types FOR SELECT USING (enabled = true);

-- Helper: resolve current profile UUID from Supabase auth.uid()
CREATE OR REPLACE FUNCTION public.current_profile_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT id FROM public.profiles WHERE auth_user_id = auth.uid() AND account_state <> 'deleted' LIMIT 1;
$$;

-- Helper: check if current auth user is an active staff member with district scope
CREATE OR REPLACE FUNCTION public.is_staff_for_district(p_district_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_accounts s
    JOIN public.profiles p ON p.id = s.profile_id
    WHERE p.auth_user_id = auth.uid()
      AND s.active = true
      AND s.revoked_at IS NULL
      AND (
        s.staff_role IN ('super_admin', 'central_admin')
        OR (
          s.staff_role = 'area_admin'
          AND EXISTS (
            SELECT 1 FROM public.admin_districts ad
            WHERE ad.staff_id = s.id
              AND ad.district_id = p_district_id
              AND (ad.valid_until IS NULL OR ad.valid_until > now())
          )
        )
      )
  );
$$;

-- Profiles: own read/update; no public raw phone/email select directly (use public_profiles_view)
DROP POLICY IF EXISTS profiles_own_select ON public.profiles;
CREATE POLICY profiles_own_select ON public.profiles FOR SELECT USING (auth_user_id = auth.uid());
DROP POLICY IF EXISTS profiles_own_update ON public.profiles;
CREATE POLICY profiles_own_update ON public.profiles FOR UPDATE USING (auth_user_id = auth.uid());

-- Listings: guests read ONLY active listings in enabled districts via public_listings_view;
-- owners manage own drafts/listings; area staff scoped to assigned district.
DROP POLICY IF EXISTS listings_public_active ON public.listings;
CREATE POLICY listings_public_active ON public.listings FOR SELECT USING (
  status = 'active'
  AND EXISTS (SELECT 1 FROM public.districts d WHERE d.id = district_id AND d.enabled = true)
);
DROP POLICY IF EXISTS listings_owner_all ON public.listings;
CREATE POLICY listings_owner_all ON public.listings FOR ALL USING (owner_profile_id = public.current_profile_id());
DROP POLICY IF EXISTS listings_staff_district_read ON public.listings;
CREATE POLICY listings_staff_district_read ON public.listings FOR SELECT USING (public.is_staff_for_district(district_id));

-- Listing media: public reads ONLY approved media of active listings
DROP POLICY IF EXISTS listing_media_public_read ON public.listing_media;
CREATE POLICY listing_media_public_read ON public.listing_media FOR SELECT USING (
  moderation_status = 'approved'
  AND bucket = 'photos-public'
  AND EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_id AND l.status = 'active')
);

-- Customer private tables: own rows only
DROP POLICY IF EXISTS saves_own ON public.saves;
CREATE POLICY saves_own ON public.saves FOR ALL USING (profile_id = public.current_profile_id());
DROP POLICY IF EXISTS likes_own ON public.likes;
CREATE POLICY likes_own ON public.likes FOR ALL USING (profile_id = public.current_profile_id());
DROP POLICY IF EXISTS follows_own ON public.follows;
CREATE POLICY follows_own ON public.follows FOR ALL USING (follower_profile_id = public.current_profile_id());
DROP POLICY IF EXISTS saved_searches_own ON public.saved_searches;
CREATE POLICY saved_searches_own ON public.saved_searches FOR ALL USING (profile_id = public.current_profile_id());
DROP POLICY IF EXISTS alerts_own ON public.alerts;
CREATE POLICY alerts_own ON public.alerts FOR ALL USING (profile_id = public.current_profile_id());

-- Safe public projections (NO private_address, NO private_geo, NO phone, NO NIC, NO DOB)
CREATE OR REPLACE VIEW public.public_listings_view AS
SELECT
  l.id,
  l.public_code,
  l.slug,
  l.listing_type,
  l.category_id,
  l.district_id,
  l.city_id,
  l.area_id,
  l.title,
  l.description,
  l.price_minor,
  l.currency,
  l.price_period,
  l.negotiable,
  l.deposit_text,
  l.bedrooms,
  l.bathrooms,
  l.parking_spots,
  l.land_perches,
  l.floor_area_sqft,
  l.furnishing,
  l.attributes,
  l.public_location_label,
  ST_Y(l.public_geo::geometry) AS public_lat,
  ST_X(l.public_geo::geometry) AS public_lng,
  l.allow_call,
  l.allow_whatsapp,
  l.property_verified,
  l.sharing_subtype,
  l.beds_total,
  l.beds_available,
  l.confirmed_at,
  l.published_at,
  l.created_at,
  p.public_slug AS advertiser_slug,
  p.display_name AS advertiser_name,
  p.advertiser_category,
  (p.user_verification_status = 'verified' AND (p.user_verified_until IS NULL OR p.user_verified_until > now())) AS advertiser_verified,
  (p.business_status = 'approved') AS advertiser_is_business,
  -- Hide promoted signal completely in FREE mode
  CASE WHEN ps.platform_mode = 'PAID' THEN l.is_promoted ELSE false END AS is_promoted
FROM public.listings l
JOIN public.profiles p ON p.id = l.owner_profile_id
JOIN public.districts d ON d.id = l.district_id
CROSS JOIN public.platform_settings ps
WHERE l.status = 'active'
  AND p.account_state = 'active'
  AND d.enabled = true
  AND ps.id = 1;

CREATE OR REPLACE VIEW public.public_profiles_view AS
SELECT
  p.public_slug,
  p.display_name,
  p.advertiser_category,
  (p.user_verification_status = 'verified' AND (p.user_verified_until IS NULL OR p.user_verified_until > now())) AS is_verified_user,
  (p.email_verified_at IS NOT NULL) AS email_confirmed,
  (p.phone_verified_at IS NOT NULL) AS phone_confirmed,
  (p.business_status = 'approved') AS is_business,
  p.joined_at
FROM public.profiles p
WHERE p.account_state = 'active';


-- ===========================================================================
-- FILE: 0001_districts_and_categories.sql
-- ===========================================================================
-- Property Book — 0001_districts_and_categories.sql
-- Launch districts: Colombo and Kandy enabled; others disabled until staffed.

INSERT INTO public.districts (id, name_en, name_si, name_ta, province, center_lat, center_lng, enabled, launch_order) VALUES
  ('kandy', 'Kandy', 'මහනුවර', 'கண்டி', 'Central', 7.2906, 80.6337, true, 1),
  ('colombo', 'Colombo', 'කොළඹ', 'கொழும்பு', 'Western', 6.9271, 79.8612, true, 2),
  ('galle', 'Galle', 'ගාල්ල', 'காலி', 'Southern', 6.0535, 80.2210, false, 3),
  ('kurunegala', 'Kurunegala', 'කුරුණෑගල', 'குருநாகல்', 'North Western', 7.4863, 80.3623, false, 4),
  ('gampaha', 'Gampaha', 'ගම්පහ', 'கம்பஹா', 'Western', 7.0873, 80.0144, false, 5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.cities (id, district_id, name_en, name_si, name_ta, aliases, lat, lng, enabled) VALUES
  ('peradeniya', 'kandy', 'Peradeniya', 'පේරාදෙණිය', 'பேராதெனிய', ARRAY['peradeniya', 'pera', 'පේරාදෙණිය', 'பேராதெனிய'], 7.2699, 80.5938, true),
  ('kandy_city', 'kandy', 'Kandy City', 'මහනුවර නගරය', 'கண்டி நகரம்', ARRAY['kandy', 'nuwara', 'මහනුවර', 'கண்டி'], 7.2906, 80.6337, true),
  ('katugastota', 'kandy', 'Katugastota', 'කටුගස්තොට', 'கட்டுகஸ்தோட்டை', ARRAY['katugastota', 'කටුගස්තොට'], 7.3260, 80.6254, true),
  ('colombo_05', 'colombo', 'Colombo 05', 'කොළඹ 05', 'கொழும்பு 05', ARRAY['colombo 5', 'colombo 05', 'havelock town', 'narahenpita', 'කොළඹ 05', 'கொழும்பு 05'], 6.8856, 79.8744, true),
  ('colombo_07', 'colombo', 'Colombo 07', 'කොළඹ 07', 'கொழும்பு 07', ARRAY['colombo 7', 'colombo 07', 'cinnamon gardens', 'කොළඹ 07', 'கொழும்பு 07'], 6.9114, 79.8648, true),
  ('nugegoda', 'colombo', 'Nugegoda', 'නුගේගොඩ', 'நுகேகொடை', ARRAY['nugegoda', 'නුගේගොඩ', 'நுகேகொடை'], 6.8649, 79.8997, true),
  ('dehiwala', 'colombo', 'Dehiwala', 'දෙහිවල', 'தெஹிவளை', ARRAY['dehiwala', 'mount lavinia', 'දෙහිවල', 'தெஹிவளை'], 6.8511, 79.8659, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.categories (id, slug, listing_types, name_en, name_si, name_ta, sort_order, enabled) VALUES
  ('house', 'house', ARRAY['rent','buy','lease'], 'House', 'නිවස', 'வீடு', 1, true),
  ('apartment', 'apartment', ARRAY['rent','buy','lease'], 'Apartment', 'මහල් නිවාස', 'அடுக்குமாடி', 2, true),
  ('land', 'land', ARRAY['rent','buy','lease'], 'Land', 'ඉඩම', 'காணி', 3, true),
  ('room', 'room', ARRAY['rent','lease'], 'Room', 'කාමරය', 'அறை', 4, true),
  ('commercial', 'commercial', ARRAY['rent','buy','lease'], 'Commercial', 'ව්‍යාපාරික', 'வணிகம்', 5, true),
  ('annex', 'annex', ARRAY['rent','lease'], 'Annex', 'ඇනෙක්ස්', 'இணைப்பு வீடு', 6, true),
  ('bed_space', 'bed-space', ARRAY['sharing'], 'Bed space', 'ඇඳ ඉඩක්', 'படுக்கை இடம்', 10, true),
  ('private_room', 'private-room', ARRAY['sharing'], 'Private room', 'තනි කාමරය', 'தனி அறை', 11, true),
  ('boarding_house', 'boarding-house', ARRAY['sharing'], 'Boarding house', 'බෝඩිං නිවස', 'தங்குமிடம்', 12, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.facilities (id, name_en, name_si, name_ta, scope, enabled) VALUES
  ('electricity', 'Electricity', 'විදුලිය', 'மின்சாரம்', 'sharing', true),
  ('water', 'Water', 'ජලය', 'நீர்', 'sharing', true),
  ('wifi', 'Wi-Fi', 'වයි-ෆයි', 'வை-பை', 'sharing', true),
  ('gas', 'Gas', 'ගෑස්', 'எரிவாயு', 'sharing', true),
  ('meals', 'Meals', 'ආහාර', 'உணவு', 'sharing', true),
  ('attached_bath', 'Attached bathroom', 'සම්බන්ධ නාන කාමරය', 'இணைந்த குளியலறை', 'sharing', true),
  ('parking', 'Parking', 'රථ ගාල', 'வாகன நிறுத்துமிடம்', 'general', true),
  ('garden', 'Garden', 'උද්‍යානය', 'தோட்டம்', 'general', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.deed_types (id, name_en, name_si, name_ta, enabled) VALUES
  ('sinnakkara', 'Freehold (Sinnakkara)', 'සින්නක්කර ඔප්පු', 'உரிமைப் பத்திரம்', true),
  ('bim_saviya', 'Bim Saviya', 'බිම් සවිය', 'பிம் சவிய', true),
  ('swarnabhumi', 'Swarnabhumi / Jayabhumi', 'ස්වර්ණභූමි / ජයභූමි', 'சுவர்ணபூமி / ஜயபூமி', true),
  ('lease_deed', 'Leasehold', 'බදු ඔප්පු', 'குத்தகை', true)
ON CONFLICT (id) DO NOTHING;


