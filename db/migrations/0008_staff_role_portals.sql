-- ===========================================================================
-- Property Book — 0008_staff_role_portals.sql
-- Role-based portal isolation, hierarchy catalog, missing unique indexes,
-- and hiding staff accounts from public advertiser views.
-- Safe & idempotent: can be re-run in Supabase SQL Editor.
-- ===========================================================================

-- 1. Staff role & dedicated portal catalog (single source of truth for all 5 roles)
CREATE TABLE IF NOT EXISTS public.staff_roles (
  id                  text PRIMARY KEY,
  portal_key          text NOT NULL UNIQUE,
  display_name        text NOT NULL,
  login_path          text NOT NULL UNIQUE,
  console_path        text NOT NULL UNIQUE,
  hierarchy_rank      integer NOT NULL UNIQUE, -- lower = higher authority
  can_manage_roles    text[] NOT NULL DEFAULT '{}'::text[],
  default_permissions text[] NOT NULL DEFAULT '{}'::text[],
  requires_district   boolean NOT NULL DEFAULT false,
  enabled             boolean NOT NULL DEFAULT true,
  description         text NOT NULL DEFAULT '',
  created_at          timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.staff_roles (
  id, portal_key, display_name, login_path, console_path,
  hierarchy_rank, can_manage_roles, default_permissions, requires_district, description
) VALUES
  (
    'super_admin', 'super_admin', 'Super Admin', '/super-admin/login', '/super-admin',
    1,
    ARRAY['central_admin', 'area_admin', 'support', 'finance'],
    ARRAY['*'],
    false,
    'Full platform governance, staff provisioning, permissions, audit log, and FREE mode lock.'
  ),
  (
    'central_admin', 'central_admin', 'Central Admin', '/central-admin/login', '/central-admin',
    2,
    ARRAY['area_admin', 'support', 'finance'],
    ARRAY['listings.review', 'verification.user', 'verification.property', 'business.review', 'reports.manage'],
    false,
    'All-district moderation, verification queues, and operational staff account control.'
  ),
  (
    'area_admin', 'area_admin', 'Area Admin', '/area-admin/login', '/area-admin',
    3,
    ARRAY[]::text[],
    ARRAY['listings.review', 'verification.user', 'verification.property', 'business.review', 'reports.manage'],
    true,
    'District-scoped moderation, listing review, verification, business review, and reports.'
  ),
  (
    'support', 'support', 'Support Agent', '/support/login', '/support',
    4,
    ARRAY[]::text[],
    ARRAY['reports.manage'],
    false,
    'Abuse reports and account deletion queue operations only.'
  ),
  (
    'finance', 'finance', 'Finance Officer', '/finance/login', '/finance',
    5,
    ARRAY[]::text[],
    ARRAY[]::text[],
    false,
    'Read-only audit log and FREE mode lock status (billing dormant in FREE mode).'
  )
ON CONFLICT (id) DO UPDATE SET
  portal_key          = EXCLUDED.portal_key,
  display_name        = EXCLUDED.display_name,
  login_path          = EXCLUDED.login_path,
  console_path        = EXCLUDED.console_path,
  hierarchy_rank      = EXCLUDED.hierarchy_rank,
  can_manage_roles    = EXCLUDED.can_manage_roles,
  default_permissions = EXCLUDED.default_permissions,
  requires_district   = EXCLUDED.requires_district,
  description         = EXCLUDED.description;

ALTER TABLE public.staff_roles ENABLE ROW LEVEL SECURITY;

-- 2. Separate customer vs staff account kind on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_kind text NOT NULL DEFAULT 'customer';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_account_kind_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_account_kind_check
      CHECK (account_kind IN ('customer', 'staff'));
  END IF;
END $$;

-- Backfill existing staff profiles to account_kind = 'staff'
UPDATE public.profiles p
SET account_kind = 'staff', updated_at = now()
WHERE EXISTS (SELECT 1 FROM public.staff_accounts s WHERE s.profile_id = p.id)
  AND p.account_kind <> 'staff';

-- 3. Enhance public.staff_accounts with portal binding & lifecycle fields
ALTER TABLE public.staff_accounts
  ADD COLUMN IF NOT EXISTS portal_key       text,
  ADD COLUMN IF NOT EXISTS suspended_reason text,
  ADD COLUMN IF NOT EXISTS last_login_at    timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at       timestamptz NOT NULL DEFAULT now();

UPDATE public.staff_accounts
SET portal_key = staff_role
WHERE portal_key IS NULL OR portal_key <> staff_role;

ALTER TABLE public.staff_accounts
  ALTER COLUMN portal_key SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'staff_accounts_staff_role_fkey'
  ) THEN
    ALTER TABLE public.staff_accounts
      ADD CONSTRAINT staff_accounts_staff_role_fkey
      FOREIGN KEY (staff_role) REFERENCES public.staff_roles(id);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'staff_accounts_portal_matches_role_check'
  ) THEN
    ALTER TABLE public.staff_accounts
      ADD CONSTRAINT staff_accounts_portal_matches_role_check
      CHECK (portal_key = staff_role);
  END IF;
END $$;

-- Automatically sync portal_key and profiles.account_kind = 'staff' on insert/update
CREATE OR REPLACE FUNCTION public.sync_staff_portal_and_account_kind()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  NEW.portal_key := NEW.staff_role;
  NEW.updated_at := now();
  UPDATE public.profiles
    SET account_kind = 'staff', updated_at = now()
    WHERE id = NEW.profile_id AND account_kind <> 'staff';
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_staff_portal ON public.staff_accounts;
CREATE TRIGGER trg_sync_staff_portal
  BEFORE INSERT OR UPDATE ON public.staff_accounts
  FOR EACH ROW EXECUTE FUNCTION public.sync_staff_portal_and_account_kind();

-- 4. Deduplicate & enforce missing UNIQUE constraints required by upsert()
DELETE FROM public.admin_districts a
USING public.admin_districts b
WHERE a.ctid < b.ctid
  AND a.staff_id = b.staff_id
  AND a.district_id = b.district_id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_districts_staff_district_uidx
  ON public.admin_districts (staff_id, district_id);

DELETE FROM public.admin_permissions a
USING public.admin_permissions b
WHERE a.ctid < b.ctid
  AND a.staff_id = b.staff_id
  AND a.permission = b.permission;

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_permissions_staff_perm_uidx
  ON public.admin_permissions (staff_id, permission);

-- Check & enforce unique case-insensitive email for staff profiles (non-destructive if duplicate exists)
DO $$
DECLARE
  v_dup_count integer;
BEGIN
  SELECT count(*) INTO v_dup_count FROM (
    SELECT lower(email)
    FROM public.profiles
    WHERE account_kind = 'staff' AND email IS NOT NULL
    GROUP BY lower(email)
    HAVING count(*) > 1
  ) t;
  IF v_dup_count = 0 THEN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_staff_email_uidx
      ON public.profiles (lower(email))
      WHERE account_kind = 'staff' AND email IS NOT NULL;
  ELSE
    RAISE NOTICE 'Skipped idx_profiles_staff_email_uidx: found % duplicate staff email(s). Update duplicate row (e.g. dev finance +94770000006 -> finance-dev@propertybook.lk) and re-run 0008.', v_dup_count;
  END IF;
END $$;

-- 5. Hide ALL staff accounts from public advertiser/profile views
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
WHERE p.account_state = 'active'
  AND p.account_kind = 'customer'
  AND NOT EXISTS (SELECT 1 FROM public.staff_accounts s WHERE s.profile_id = p.id);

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
  CASE WHEN ps.platform_mode = 'PAID' THEN l.is_promoted ELSE false END AS is_promoted
FROM public.listings l
JOIN public.profiles p ON p.id = l.owner_profile_id
JOIN public.districts d ON d.id = l.district_id
CROSS JOIN public.platform_settings ps
WHERE l.status = 'active'
  AND p.account_state = 'active'
  AND p.account_kind = 'customer'
  AND d.enabled = true
  AND ps.id = 1;

-- 6. DB helper functions for portal access & staff hierarchy checks
CREATE OR REPLACE FUNCTION public.is_staff_for_portal(p_portal_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_accounts s
    JOIN public.profiles p ON p.id = s.profile_id
    WHERE p.auth_user_id = auth.uid()
      AND p.account_state = 'active'
      AND s.active = true
      AND s.revoked_at IS NULL
      AND s.portal_key = p_portal_key
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_staff_role(p_actor_role text, p_target_role text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_roles sr
    WHERE sr.id = p_actor_role
      AND sr.enabled = true
      AND p_target_role = ANY (sr.can_manage_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff_for_district(p_district_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_accounts s
    JOIN public.profiles p ON p.id = s.profile_id
    WHERE p.auth_user_id = auth.uid()
      AND p.account_state = 'active'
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

-- 7. Grants (least privilege: staff_roles & helpers accessible to service_role only)
GRANT ALL PRIVILEGES ON public.staff_roles TO service_role;
GRANT EXECUTE ON FUNCTION public.is_staff_for_portal(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.can_manage_staff_role(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_staff_for_district(text) TO service_role;
GRANT SELECT ON public.public_profiles_view, public.public_listings_view TO anon, authenticated;

-- 8. Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
