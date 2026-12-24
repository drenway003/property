-- Property Book — 0007_bump_and_boost.sql
-- Dormant Bump up / Boost / Featured district slot model (Phase PB08).
-- Strictly enforced CLOSED whenever platform_settings.platform_mode = 'FREE'.
-- NEVER grants verification badges. NEVER sells on pending/rejected/expired/reported listings.

-- 1. Allow 'bump' in promotions.promotion_type alongside 'boost' and 'featured'
DO $$
DECLARE
  v_constraint text;
BEGIN
  SELECT conname INTO v_constraint
  FROM pg_constraint
  WHERE conrelid = 'public.promotions'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%promotion_type%';

  IF v_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.promotions DROP CONSTRAINT %I', v_constraint);
  END IF;
END $$;

ALTER TABLE public.promotions
  ADD CONSTRAINT promotions_promotion_type_check
  CHECK (promotion_type IN ('bump', 'boost', 'featured'));

-- 2. Add bump tracking and entitlement ledger reference
ALTER TABLE public.promotions
  ADD COLUMN IF NOT EXISTS bump_count integer NOT NULL DEFAULT 0 CHECK (bump_count >= 0),
  ADD COLUMN IF NOT EXISTS last_bumped_at timestamptz,
  ADD COLUMN IF NOT EXISTS credit_ledger_id uuid REFERENCES public.entitlement_ledger(id) ON DELETE RESTRICT;

-- 3. Prevent two active boosts for the same listing in the same district
CREATE UNIQUE INDEX IF NOT EXISTS idx_promotions_one_active_boost_per_district
  ON public.promotions (listing_id, district_id)
  WHERE promotion_type = 'boost' AND status = 'active';

-- 4. Transactional start_promotion function:
-- Checks PAID mode, verifies listing status & advertiser verification (for boost/featured),
-- verifies atomic credit balance in entitlement_ledger, enforces 24h bump cooldown,
-- and writes both the ledger debit and promotion row inside ONE transaction.
CREATE OR REPLACE FUNCTION public.start_promotion(
  p_profile_id uuid,
  p_listing_id uuid,
  p_promotion_type text,
  p_duration_days integer DEFAULT 7,
  p_reference_id text DEFAULT NULL
) RETURNS TABLE(promotion_id uuid, ledger_id uuid, status text, ends_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_mode text;
  v_listing public.listings%ROWTYPE;
  v_verified boolean;
  v_credit_type text;
  v_balance integer;
  v_ledger_id uuid;
  v_promo_id uuid;
  v_ends_at timestamptz;
BEGIN
  -- 1. Master FREE lock check
  SELECT platform_mode INTO v_mode FROM public.platform_settings WHERE id = 1;
  IF COALESCE(v_mode, 'FREE') <> 'PAID' THEN
    RAISE EXCEPTION 'COMMERCIAL_MODE_DISABLED';
  END IF;

  IF p_promotion_type NOT IN ('bump', 'boost', 'featured') THEN
    RAISE EXCEPTION 'INVALID_PROMOTION_TYPE';
  END IF;

  -- 2. Lock listing row & verify eligibility
  SELECT * INTO v_listing FROM public.listings WHERE id = p_listing_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LISTING_NOT_FOUND';
  END IF;
  IF v_listing.owner_profile_id <> p_profile_id THEN
    RAISE EXCEPTION 'NOT_LISTING_OWNER';
  END IF;
  IF v_listing.status <> 'active' THEN
    RAISE EXCEPTION 'LISTING_NOT_ACTIVE';
  END IF;

  -- Block promotions on listings with open scam reports
  IF EXISTS (
    SELECT 1 FROM public.reports
    WHERE target_type = 'listing' AND target_id = p_listing_id
      AND reason = 'scam' AND status IN ('open', 'reviewing', 'upheld')
  ) THEN
    RAISE EXCEPTION 'LISTING_UNDER_SCAM_REVIEW';
  END IF;

  -- Boost & Featured require verified advertiser
  IF p_promotion_type IN ('boost', 'featured') THEN
    SELECT (user_verification_status = 'verified' AND (user_verified_until IS NULL OR user_verified_until > now()))
    INTO v_verified
    FROM public.profiles WHERE id = p_profile_id;
    IF NOT COALESCE(v_verified, false) THEN
      RAISE EXCEPTION 'ADVERTISER_NOT_VERIFIED';
    END IF;
  END IF;

  -- Bump cooldown: max once per 24 hours per listing
  IF p_promotion_type = 'bump' AND EXISTS (
    SELECT 1 FROM public.promotions
    WHERE listing_id = p_listing_id
      AND promotion_type = 'bump'
      AND last_bumped_at > now() - interval '24 hours'
  ) THEN
    RAISE EXCEPTION 'BUMP_COOLDOWN_ACTIVE';
  END IF;

  -- 3. Atomic credit balance check (map bump -> boost credit pool if separate pool not seeded)
  v_credit_type := CASE WHEN p_promotion_type = 'featured' THEN 'featured' ELSE 'boost' END;
  PERFORM 1 FROM public.profiles WHERE id = p_profile_id FOR UPDATE;

  SELECT COALESCE(SUM(delta), 0) INTO v_balance
  FROM public.entitlement_ledger
  WHERE profile_id = p_profile_id
    AND credit_type = v_credit_type
    AND (expires_at IS NULL OR expires_at > now());

  IF v_balance < 1 THEN
    RAISE EXCEPTION 'INSUFFICIENT_CREDITS';
  END IF;

  -- 4. Write ledger debit + promotion row atomically
  INSERT INTO public.entitlement_ledger (profile_id, credit_type, delta, reason, reference_id)
  VALUES (p_profile_id, v_credit_type, -1, 'start_promotion:' || p_promotion_type, p_reference_id)
  RETURNING id INTO v_ledger_id;

  v_ends_at := now() + make_interval(days => GREATEST(1, LEAST(90, p_duration_days)));

  INSERT INTO public.promotions (
    listing_id, promotion_type, district_id, starts_at, ends_at, status,
    bump_count, last_bumped_at, credit_ledger_id
  ) VALUES (
    p_listing_id, p_promotion_type, v_listing.district_id, now(), v_ends_at, 'active',
    CASE WHEN p_promotion_type = 'bump' THEN 1 ELSE 0 END,
    CASE WHEN p_promotion_type = 'bump' THEN now() ELSE NULL END,
    v_ledger_id
  )
  RETURNING id INTO v_promo_id;

  -- Only Boost/Featured set is_promoted (Bump is unlabelled)
  IF p_promotion_type = 'bump' THEN
    UPDATE public.listings SET confirmed_at = now(), updated_at = now() WHERE id = p_listing_id;
  ELSE
    UPDATE public.listings SET is_promoted = true, updated_at = now() WHERE id = p_listing_id;
  END IF;

  RETURN QUERY SELECT v_promo_id, v_ledger_id, 'active'::text, v_ends_at;
END;
$$;
