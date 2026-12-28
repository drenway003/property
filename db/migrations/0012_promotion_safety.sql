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
  SELECT platform_mode INTO v_mode FROM public.platform_settings WHERE id = 1 AND boost_enabled FOR SHARE;
  IF COALESCE(v_mode, 'FREE') <> 'PAID' THEN
    RAISE EXCEPTION 'COMMERCIAL_MODE_DISABLED';
  END IF;

  IF p_promotion_type IS DISTINCT FROM 'boost' THEN
    RAISE EXCEPTION 'INVALID_PROMOTION_TYPE';
  END IF;

  -- 2. Lock listing row & verify eligibility
  SELECT * INTO v_listing FROM public.listings WHERE id = p_listing_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LISTING_NOT_FOUND';
  END IF;
  IF v_listing.owner_profile_id IS DISTINCT FROM p_profile_id THEN
    RAISE EXCEPTION 'NOT_LISTING_OWNER';
  END IF;
  IF v_listing.status <> 'active' OR v_listing.expires_at<=now() THEN
    RAISE EXCEPTION 'LISTING_NOT_ACTIVE';
  END IF;

  -- Block promotions on listings with open scam reports
  IF EXISTS (
    SELECT 1 FROM public.reports
    WHERE target_type = 'listing' AND target_id = p_listing_id
      AND reason = 'scam' AND reports.status IN ('open', 'reviewing', 'upheld')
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

-- Keep 0007 immutable. Only a trusted server may supply the profile identifier.
alter function public.start_promotion(uuid,uuid,text,integer,text) set search_path=public,pg_temp;
revoke all on function public.start_promotion(uuid,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.start_promotion(uuid,uuid,text,integer,text) to service_role;

create or replace function public.end_listing_promotions(target uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform 1 from listings where id=target for update;
 with stopped as (
   update promotions set status='canceled' where listing_id=target and status in ('active','scheduled','paused')
   returning id,credit_ledger_id,ends_at
 )
 insert into entitlement_ledger(profile_id,credit_type,delta,reason,reference_id)
 select l.profile_id,l.credit_type,1,'unused promotion credit','cancel:'||s.id
 from stopped s join entitlement_ledger l on l.id=s.credit_ledger_id
 where l.delta=-1 and s.ends_at>now()
 on conflict(reference_id) do nothing;
 update listings set is_promoted=false where id=target and is_promoted;
end $$;
revoke all on function public.end_listing_promotions(uuid) from public,anon,authenticated;

create or replace function public.stop_unsafe_promotions() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_table_name='reports' then
   if new.target_type='listing' and new.status in ('open','reviewing','upheld') then perform end_listing_promotions(new.target_id); end if;
 elsif new.status<>'active' and old.status='active' then perform end_listing_promotions(new.id);
 end if;
 return new;
end $$;
drop trigger if exists stop_reported on public.reports;
create trigger stop_reported after insert or update of status on public.reports for each row execute function public.stop_unsafe_promotions();
drop trigger if exists stop_inactive on public.listings;
create trigger stop_inactive after update of status on public.listings for each row execute function public.stop_unsafe_promotions();
