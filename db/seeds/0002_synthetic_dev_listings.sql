-- Property Book — 0002_synthetic_dev_listings.sql
-- DEV / STAGING ONLY. NEVER run this seed in production!
-- Uses purely fictional synthetic advertisers and listings for Colombo & Kandy.

INSERT INTO public.profiles (
  id, public_slug, full_name, display_name, phone_e164, phone_verified_at,
  preferred_language, advertiser_category, account_state, user_verification_status,
  user_verified_until, business_status, last_confirmed_at, joined_at
) VALUES
  ('11111111-1111-4111-8111-111111111101', 'kasun-perera-demo', 'Kasun Perera', 'Kasun Perera', '+94770000101', now(), 'en', 'owner', 'active', 'verified', now() + interval '12 months', 'none', now() - interval '2 days', '2026-10-01T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111102', 'nadeesha-silva-demo', 'Nadeesha Silva', 'Nadeesha Silva', '+94770000102', now(), 'si', 'owner', 'active', 'verified', now() + interval '12 months', 'none', now() - interval '1 hour', '2026-09-12T00:00:00Z'),
  ('11111111-1111-4111-8111-111111111103', 'nimali-fernando-demo', 'Nimali Fernando', 'Nimali Fernando', '+94770000103', now(), 'en', 'agent', 'active', 'verified', now() + interval '12 months', 'approved', now() - interval '5 hours', '2026-08-19T00:00:00Z')
ON CONFLICT (id) DO NOTHING;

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
  )
ON CONFLICT (id) DO NOTHING;
