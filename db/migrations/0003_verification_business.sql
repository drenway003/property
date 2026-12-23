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
