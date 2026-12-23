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
