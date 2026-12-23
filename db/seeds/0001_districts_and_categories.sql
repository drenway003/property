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
