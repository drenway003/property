-- ===========================================================================
-- Property Book — 0003_grants_and_all_demo_data.sql
-- 1. Fixes Supabase role grants (resolves HTTP 403 / 42501 for service_role & anon)
-- 2. Seeds ALL demo/sample data into Supabase so ZERO mock data lives in frontend code
-- Safe to re-run (uses ON CONFLICT DO NOTHING).
-- NOTE: For DEV/STAGING ONLY. Do NOT load synthetic demo listings into production.
-- ===========================================================================

-- 1. Schema & table grants for Supabase PostgREST roles
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Safe public read-only grants (protected by RLS & safe views)
GRANT SELECT ON public.districts, public.cities, public.areas, public.categories, public.facilities, public.deed_types TO anon, authenticated;
GRANT SELECT ON public.public_listings_view, public.public_profiles_view TO anon, authenticated;

-- 2. Reference taxonomy (in case not already seeded)
INSERT INTO public.platform_settings (id, platform_mode, config_version)
VALUES (1, 'FREE', 1)
ON CONFLICT (id) DO NOTHING;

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

-- 3. Demo Advertiser Profiles (replaces dev-fixtures.ts)
INSERT INTO public.profiles (
  id, public_slug, full_name, display_name, phone_e164, phone_verified_at,
  email, email_verified_at, preferred_language, advertiser_category, account_state,
  user_verification_status, user_verified_until, business_status, last_confirmed_at, joined_at
) VALUES
  ('11111111-1111-4111-8111-111111111101', 'kasun-perera-demo', 'Kasun Perera', 'Kasun Perera', '+94770000101', now(), 'kasun.demo@example.invalid', now(), 'en', 'owner', 'active', 'verified', now() + interval '12 months', 'none', now() - interval '2 days', '2026-10-01T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111102', 'nadeesha-silva-demo', 'Nadeesha Silva', 'Nadeesha Silva', '+94770000102', now(), NULL, NULL, 'si', 'owner', 'active', 'verified', now() + interval '12 months', 'none', now() - interval '1 hour', '2026-09-12T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111103', 'nimali-fernando-demo', 'Nimali Fernando', 'Nimali Fernando', '+94770000103', now(), 'nimali.demo@example.invalid', now(), 'en', 'agent', 'active', 'verified', now() + interval '12 months', 'approved', now() - interval '5 hours', '2026-08-19T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111104', 'sample-owner-a', 'Sample Owner A', 'Sample Owner A', '+94770000104', now(), NULL, NULL, 'en', 'owner', 'active', 'pending', NULL, 'none', now() - interval '3 hours', '2026-12-20T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111105', 'sample-agent-b', 'Sample Agent B', 'Sample Agent B', '+94770000105', now(), NULL, NULL, 'en', 'agent', 'active', 'info_required', NULL, 'under_review', now() - interval '7 hours', '2026-12-18T00:00:00Z')
ON CONFLICT (id) DO NOTHING;

-- 4. Demo Active Listings (6) + Pending Review Listings (2 for Admin Queue)
INSERT INTO public.listings (
  id, public_code, slug, owner_profile_id, listing_type, category_id, district_id, city_id,
  status, title, description, price_minor, price_period, negotiable, deposit_text,
  bedrooms, bathrooms, parking_spots, land_perches, furnishing,
  public_location_label, public_geo, property_verified, property_verified_at,
  sharing_subtype, beds_total, beds_available, attributes,
  confirmed_at, published_at, expires_at, is_synthetic_fixture
) VALUES
  (
    '22222222-2222-4222-8222-222222222201', 'PB-KND101', 'modern-3-bedroom-house-peradeniya-kandy',
    '11111111-1111-4111-8111-111111111101', 'rent', 'house', 'kandy', 'peradeniya',
    'active', 'Modern 3-bedroom house in Kandy',
    'Beautiful family house near the main road with a private garden and separate electricity connection. Quiet lane, close to the bus route and schools.',
    4500000, 'month', true, '6 months',
    3, 2, 1, 8.0, 'unfurnished',
    'Peradeniya, Kandy', ST_SetSRID(ST_MakePoint(80.5938, 7.2699), 4326)::geography,
    true, now() - interval '1 day', NULL, NULL, NULL,
    '{"water": "Pipe-borne", "main_road_distance": "150 m", "photo_count": 11}'::jsonb,
    now() - interval '2 days', now() - interval '2 hours', now() + interval '43 days', true
  ),
  (
    '22222222-2222-4222-8222-222222222202', 'PB-KND102', 'bed-shared-room-peradeniya-university',
    '11111111-1111-4111-8111-111111111102', 'sharing', 'bed_space', 'kandy', 'peradeniya',
    'active', 'Bed in shared room, 5 minutes from the university',
    'Safe shared room in a family house close to Peradeniya university bus stop. Separate study desk and cupboard included.',
    1200000, 'person_month', false, '1 month',
    1, 1, 0, NULL, 'furnished',
    'Peradeniya, Kandy', ST_SetSRID(ST_MakePoint(80.5975, 7.2665), 4326)::geography,
    false, NULL, 'bed_space', 2, 1,
    '{"min_stay": "3 months", "suitability": ["Female only", "Students", "Working people"], "included": ["Electricity", "Water", "Wi-Fi", "Attached bathroom"], "house_rules": "no smoking · visitors until 8 pm · gate closes 10 pm", "lives_in_house": true, "photo_count": 3}'::jsonb,
    now() - interval '1 hour', now() - interval '1 hour', now() + interval '44 days', true
  ),
  (
    '22222222-2222-4222-8222-222222222203', 'PB-CMB103', '2-bedroom-apartment-colombo-07',
    '11111111-1111-4111-8111-111111111103', 'rent', 'apartment', 'colombo', 'colombo_07',
    'active', '2-bedroom apartment in Colombo 07',
    'Bright upper-floor apartment with balcony, dedicated parking bay and 24-hour security near Cinnamon Gardens.',
    8500000, 'month', true, '3 months',
    2, 2, 1, NULL, 'semi_furnished',
    'Colombo 07', ST_SetSRID(ST_MakePoint(79.8648, 6.9114), 4326)::geography,
    true, now() - interval '3 days', NULL, NULL, NULL,
    '{"water": "Pipe-borne", "main_road_distance": "100 m", "photo_count": 7}'::jsonb,
    now() - interval '1 day', now() - interval '5 hours', now() + interval '44 days', true
  ),
  (
    '22222222-2222-4222-8222-222222222204', 'PB-KND104', 'annex-separate-entrance-peradeniya',
    '11111111-1111-4111-8111-111111111101', 'rent', 'annex', 'kandy', 'peradeniya',
    'active', 'Annex with separate entrance',
    'Clean 1-bedroom annex with pantry, attached bathroom and separate electricity meter. Ideal for a couple or working professional.',
    2800000, 'month', false, '3 months',
    1, 1, 1, NULL, 'unfurnished',
    'Peradeniya, Kandy', ST_SetSRID(ST_MakePoint(80.5902, 7.2741), 4326)::geography,
    false, NULL, NULL, NULL, NULL,
    '{"water": "Pipe-borne", "main_road_distance": "200 m", "photo_count": 5}'::jsonb,
    now() - interval '3 days', now() - interval '1 day', now() + interval '42 days', true
  ),
  (
    '22222222-2222-4222-8222-222222222205', 'PB-CMB105', '15-perch-residential-land-nugegoda',
    '11111111-1111-4111-8111-111111111103', 'buy', 'land', 'colombo', 'nugegoda',
    'active', '15-perch residential land in Nugegoda',
    'Flat rectangular plot with 20 ft carpeted access road, clear Bim Saviya deed, electricity and pipe-borne water ready.',
    240000000, 'perch', true, NULL,
    NULL, NULL, NULL, 15.0, NULL,
    'Nugegoda, Colombo', ST_SetSRID(ST_MakePoint(79.8997, 6.8649), 4326)::geography,
    true, now() - interval '4 days', NULL, NULL, NULL,
    '{"deed": "Bim Saviya", "main_road_distance": "350 m", "photo_count": 6}'::jsonb,
    now() - interval '2 days', now() - interval '2 days', now() + interval '43 days', true
  ),
  (
    '22222222-2222-4222-8222-222222222206', 'PB-CMB106', 'commercial-space-colombo-05-lease',
    '11111111-1111-4111-8111-111111111103', 'lease', 'commercial', 'colombo', 'colombo_05',
    'active', 'Ground-floor commercial space in Colombo 05',
    'Road-facing showroom or office unit with 1,200 sq ft floor area, glass frontage and customer parking for 3 vehicles.',
    14500000, 'month', true, '6 months',
    NULL, 1, 3, NULL, 'unfurnished',
    'Colombo 05', ST_SetSRID(ST_MakePoint(79.8744, 6.8856), 4326)::geography,
    false, NULL, NULL, NULL, NULL,
    '{"water": "Pipe-borne", "main_road_distance": "0 m", "photo_count": 4}'::jsonb,
    now() - interval '4 days', now() - interval '3 days', now() + interval '42 days', true
  ),
  -- Pending review queue items (for /admin)
  (
    '22222222-2222-4222-8222-222222222207', 'PB-LST401', '2br-house-katugastota-pending',
    '11111111-1111-4111-8111-111111111104', 'rent', 'house', 'kandy', 'katugastota',
    'pending_review', '2BR House in Katugastota',
    'Two-bedroom family home in Katugastota town awaiting moderation approval.',
    3500000, 'month', true, '4 months',
    2, 1, 1, 6.0, 'unfurnished',
    'Katugastota, Kandy', ST_SetSRID(ST_MakePoint(80.6254, 7.3260), 4326)::geography,
    false, NULL, NULL, NULL, NULL,
    '{"photo_count": 4}'::jsonb,
    now() - interval '3 hours', NULL, NULL, true
  ),
  (
    '22222222-2222-4222-8222-222222222208', 'PB-LST402', 'bed-space-havelock-town-pending',
    '11111111-1111-4111-8111-111111111105', 'sharing', 'bed_space', 'colombo', 'colombo_05',
    'pending_review', 'Bed space near Havelock Town',
    'Shared room bed space near Havelock Town awaiting moderation review.',
    1600000, 'person_month', false, '1 month',
    1, 1, 0, NULL, 'furnished',
    'Colombo 05', ST_SetSRID(ST_MakePoint(79.8744, 6.8856), 4326)::geography,
    false, NULL, 'bed_space', 2, 1,
    '{"photo_count": 3}'::jsonb,
    now() - interval '7 hours', NULL, NULL, true
  )
ON CONFLICT (id) DO NOTHING;

-- 5. Demo Business Profile (replaces Admin MOCK_QUEUES.business)
INSERT INTO public.business_profiles (
  id, owner_profile_id, business_type, trading_name, legal_name,
  registration_no_normalized, district_id, status, representative_verified
) VALUES (
  '33333333-3333-4333-8333-333333333301',
  '11111111-1111-4111-8111-111111111105',
  'registered_company',
  'Lanka Homes Demo',
  'Lanka Homes Demo (Pvt) Ltd',
  'PV-DEMO-001',
  'colombo',
  'under_review',
  false
) ON CONFLICT (id) DO NOTHING;

-- 6. Demo Verification Queues (replaces Admin MOCK_QUEUES.user_verif & prop_verif)
INSERT INTO public.user_verifications (
  id, profile_id, assigned_district_id, status, external_method, minimal_note
) VALUES
  ('44444444-4444-4444-8444-444444444401', '11111111-1111-4111-8111-111111111104', 'kandy', 'pending', 'phone_call', 'Synthetic demo identity review'),
  ('44444444-4444-4444-8444-444444444402', '11111111-1111-4111-8111-111111111105', 'colombo', 'info_required', 'external_video', 'Synthetic demo awaiting callback')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.property_verifications (
  id, listing_id, requester_profile_id, district_id, status, evidence_types, minimal_note
) VALUES (
  '55555555-5555-4555-8555-555555555501',
  '22222222-2222-4222-8222-222222222201',
  '11111111-1111-4111-8111-111111111101',
  'kandy',
  'pending',
  ARRAY['Deed', 'Utility bill'],
  'Synthetic demo green-badge verification'
) ON CONFLICT (id) DO NOTHING;

-- 7. Demo Abuse Report & Deletion Queue (replaces Admin MOCK_QUEUES.reports & deletions)
INSERT INTO public.reports (
  id, target_type, target_id, district_id, reason, details, credible, status
) VALUES (
  '66666666-6666-4666-8666-666666666601',
  'listing',
  '22222222-2222-4222-8222-222222222204',
  'kandy',
  'wrong_price',
  'Synthetic demo report for moderation queue preview.',
  true,
  'open'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.deletion_requests (
  id, receipt_code, source, optional_reason, status, access_revoked_at, due_at
) VALUES (
  '77777777-7777-4777-8777-777777777701',
  'DEL-8A2CDEMO',
  'web_public',
  'Synthetic demo deletion request',
  'access_revoked',
  now() - interval '1 day',
  now() + interval '29 days'
) ON CONFLICT (id) DO NOTHING;

-- Refresh PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
