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
