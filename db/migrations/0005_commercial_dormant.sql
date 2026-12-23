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
