// Shared contracts, validation rules, Free-Mode guard, NIC validator,
// smart search parser (EN/SI/TA), and phone/price helpers for Property Book.

export type Locale = 'en' | 'si' | 'ta';
export type PlatformMode = 'FREE' | 'PAID';
export type ListingType = 'all' | 'rent' | 'buy' | 'lease' | 'sharing';
export type PropertyCategory =
  | 'all_types'
  | 'house'
  | 'apartment'
  | 'land'
  | 'room'
  | 'commercial'
  | 'annex'
  | 'all_rooms'
  | 'bed_space'
  | 'private_room'
  | 'boarding_house';

export type PricePeriod = 'total' | 'month' | 'person_month' | 'perch' | 'year' | 'lease_total';

export type AccountState =
  | 'active'
  | 'restricted'
  | 'suspended'
  | 'deletion_requested'
  | 'deletion_in_progress'
  | 'deleted';

export type VerificationStatus =
  | 'not_requested'
  | 'pending'
  | 'under_review'
  | 'info_required'
  | 'verified'
  | 'rejected'
  | 'revoked'
  | 'expired';

export type BusinessStatus =
  | 'none'
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'info_required'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'closed';

export type ListingStatus =
  | 'draft'
  | 'pending_review'
  | 'active'
  | 'rejected'
  | 'paused'
  | 'sold_rented'
  | 'expired'
  | 'removed'
  | 'suspended';

export interface PublicListing {
  id: string;
  public_code: string;
  slug: string;
  listing_type: Exclude<ListingType, 'all'>;
  category_id: Exclude<PropertyCategory, 'all_types' | 'all_rooms'>;
  district_id: string;
  city_id: string | null;
  title: string;
  description: string;
  price_minor: number;
  currency: string;
  price_period: PricePeriod;
  negotiable: boolean;
  deposit_text: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  parking_spots: number | null;
  land_perches: number | null;
  furnishing: 'unfurnished' | 'semi_furnished' | 'furnished' | null;
  attributes: {
    summary?: Record<string,string>;
    water?: string;
    main_road_distance?: string;
    photo_count?: number;
    processed_photos?: boolean;
    deed?: string;
    min_stay?: string;
    suitability?: string[];
    included?: string[];
    house_rules?: string;
    lives_in_house?: boolean;
  };
  public_location_label: string;
  public_lat: number | null;
  public_lng: number | null;
  allow_call: boolean;
  allow_whatsapp: boolean;
  property_verified: boolean;
  sharing_subtype: 'bed_space' | 'private_room' | 'boarding_house' | null;
  beds_total: number | null;
  beds_available: number | null;
  confirmed_at: string;
  published_at: string | null;
  created_at: string;
  advertiser_slug: string;
  advertiser_name: string;
  advertiser_category: 'owner' | 'agent' | 'developer' | 'company';
  advertiser_verified: boolean;
  advertiser_is_business: boolean;
  // Always false in FREE mode (enforced server-side and in DB view)
  is_promoted: boolean;
}

export interface PublicAdvertiserProfile {
  public_slug: string;
  display_name: string;
  advertiser_category: 'owner' | 'agent' | 'developer' | 'company';
  is_verified_user: boolean;
  email_confirmed: boolean;
  phone_confirmed: boolean;
  is_business: boolean;
  joined_at: string;
  listings_renewed_on_time: number;
  upheld_scam_reports: number;
  typical_reply_label?: string | null;
}

export interface PublicConfig {
  platform_mode: PlatformMode;
  config_version: number;
  launch_districts: Array<{ id: string; name_en: string; name_si: string; name_ta: string; enabled: boolean }>;
  free_personal_quota: number;
  free_business_quota: number;
  listing_expiry_days: number;
  features: Record<string, boolean>;
  // Never populated in FREE mode
  commercial_enabled: boolean;
}

// ---------------------------------------------------------------------------
// Currency / Price & Sri Lankan phone formatting
// ---------------------------------------------------------------------------
export function formatLkrPrice(priceMinor: number): string {
  const rupees = Math.round(priceMinor / 100);
  return 'Rs. ' + rupees.toLocaleString('en-LK');
}

export function formatShortPricePin(priceMinor: number, listingType: string): string {
  const rupees = Math.round(priceMinor / 100);
  let txt: string;
  if (rupees >= 1_000_000) {
    txt = `Rs. ${(rupees / 1_000_000).toFixed(rupees % 1_000_000 === 0 ? 0 : 1)}M`;
  } else if (rupees >= 1_000) {
    txt = `Rs. ${Math.round(rupees / 1_000)}K`;
  } else {
    txt = `Rs. ${rupees}`;
  }
  return listingType === 'sharing' ? `${txt} room` : txt;
}

export function normalizeSriLankanPhone(input: string): { valid: boolean; e164: string; masked: string } {
  const digits = input.replace(/[^\d+]/g, '');
  let normalized = digits;
  if (digits.startsWith('0') && digits.length === 10) {
    normalized = '+94' + digits.slice(1);
  } else if (digits.startsWith('94') && digits.length === 11) {
    normalized = '+' + digits;
  } else if (/^7\d{8}$/.test(digits)) {
    normalized = '+94' + digits;
  }
  const valid = /^\+947[01245678]\d{7}$/.test(normalized);
  const masked = valid ? `+94 •• ••• ${normalized.slice(-4)}` : '';
  return { valid, e164: valid ? normalized : '', masked };
}

export function relativeTimeLabel(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  const months = Math.floor(days / 30);
  return `${months} ${months === 1 ? 'month' : 'months'} ago`;
}

// ---------------------------------------------------------------------------
// Sri Lankan NIC validator (old 9-digit + V/X & new 12-digit)
// NOTE: Authoritative official conversion spec & sanctioned corpus must be
// owner/registrar-confirmed before enabling live production approvals.
// ---------------------------------------------------------------------------
export interface NicValidationResult {
  valid: boolean;
  format?: 'old_9_plus_suffix' | 'new_12_digit';
  canonical?: string;
  masked?: string;
  birthYear?: number;
  dayOfYear?: number;
  gender?: 'male' | 'female';
  derivedDob?: string; // YYYY-MM-DD (note: Sri Lankan NIC day-of-year always uses leap-year 366 calendar)
  errors: string[];
  requiresManualReview?: boolean;
}

function dayOfYearToMonthDay(doy: number): { month: number; day: number } | null {
  // Sri Lanka Department of Registration of Persons uses 366-day mapping (Feb = 29 days)
  const monthDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (doy < 1 || doy > 366) return null;
  let remaining = doy;
  for (let m = 0; m < monthDays.length; m++) {
    if (remaining <= monthDays[m]) return { month: m + 1, day: remaining };
    remaining -= monthDays[m];
  }
  return null;
}

export function validateSriLankanNic(rawInput: string, expectedDob?: string): NicValidationResult {
  const cleaned = (rawInput || '').trim().toUpperCase().replace(/\s+/g, '');
  const errors: string[] = [];

  let format: 'old_9_plus_suffix' | 'new_12_digit' | undefined;
  let year: number | undefined;
  let rawDays: number | undefined;
  let canonical: string | undefined;
  let requiresManualReview = false;

  if (/^\d{9}[VX]$/.test(cleaned)) {
    format = 'old_9_plus_suffix';
    const yy = Number(cleaned.slice(0, 2));
    year = 1900 + yy;
    rawDays = Number(cleaned.slice(2, 5));
    // Canonical provisional mapping (flag suffix X / ambiguous century for manual check)
    canonical = `${year}${cleaned.slice(2, 5)}0${cleaned.slice(5, 9)}`;
    if (cleaned.endsWith('X')) requiresManualReview = true;
  } else if (/^\d{12}$/.test(cleaned)) {
    format = 'new_12_digit';
    year = Number(cleaned.slice(0, 4));
    rawDays = Number(cleaned.slice(4, 7));
    canonical = cleaned;
  } else {
    return { valid: false, errors: ['Enter a valid Sri Lankan NIC (9 digits + V/X or 12 digits).'] };
  }

  if (year < 1900 || year > new Date().getFullYear() - 16) {
    errors.push('Encoded birth year is outside permitted advertiser age range.');
  }

  let gender: 'male' | 'female' = 'male';
  let doy = rawDays;
  if (rawDays >= 501 && rawDays <= 866) {
    gender = 'female';
    doy = rawDays - 500;
  } else if (rawDays < 1 || rawDays > 366) {
    errors.push('Encoded day-of-year is invalid.');
  }

  const md = dayOfYearToMonthDay(doy);
  if (!md) {
    errors.push('Encoded birth date is impossible.');
  }

  let derivedDob: string | undefined;
  if (md) {
    // Guard against Feb 29 on non-leap years (possible in 366-table old NICs -> flag review)
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (md.month === 2 && md.day === 29 && !isLeap) {
      requiresManualReview = true;
    }
    derivedDob = `${year}-${String(md.month).padStart(2, '0')}-${String(md.day).padStart(2, '0')}`;
  }

  if (expectedDob && derivedDob && expectedDob !== derivedDob) {
    errors.push('Date of birth does not match the encoded NIC birth date.');
  }

  const masked = cleaned.length === 10
    ? `****${cleaned.slice(4)}`
    : `********${cleaned.slice(8)}`;

  return {
    valid: errors.length === 0,
    format,
    canonical: errors.length === 0 ? canonical : undefined,
    masked: errors.length === 0 ? masked : undefined,
    birthYear: year,
    dayOfYear: doy,
    gender,
    derivedDob,
    errors,
    requiresManualReview,
  };
}

// ---------------------------------------------------------------------------
// Trilingual Smart Search Parser (English, Sinhala, Tamil)
// ---------------------------------------------------------------------------
export interface ParsedSearchQuery {
  raw: string;
  listingType?: Exclude<ListingType, 'all'>;
  category?: Exclude<PropertyCategory, 'all_types' | 'all_rooms'>;
  district?: string;
  city?: string;
  bedrooms?: number;
  maxPriceMinor?: number;
  minPerches?: number;
  suitability?: string;
  chips: Array<{ key: string; label: string; value: string }>;
}

const LOCATION_ALIASES: Array<{ patterns: string[]; district: string; city?: string; label: string }> = [
  { patterns: ['peradeniya', 'pera', 'පේරාදෙණිය', 'பேராதெனிய'], district: 'kandy', city: 'peradeniya', label: 'Peradeniya' },
  { patterns: ['katugastota', 'කටුගස්තොට'], district: 'kandy', city: 'katugastota', label: 'Katugastota' },
  { patterns: ['kandy', 'මහනුවර', 'නුවර', 'கண்டி'], district: 'kandy', label: 'Kandy' },
  { patterns: ['colombo 05', 'colombo 5', 'havelock', 'කොළඹ 05', 'கொழும்பு 05'], district: 'colombo', city: 'colombo_05', label: 'Colombo 05' },
  { patterns: ['colombo 07', 'colombo 7', 'cinnamon gardens', 'කොළඹ 07', 'கொழும்பு 07'], district: 'colombo', city: 'colombo_07', label: 'Colombo 07' },
  { patterns: ['nugegoda', 'නුගේගොඩ', 'நுகேகொடை'], district: 'colombo', city: 'nugegoda', label: 'Nugegoda' },
  { patterns: ['dehiwala', 'දෙහිවල', 'தெஹிவளை'], district: 'colombo', city: 'dehiwala', label: 'Dehiwala' },
  { patterns: ['colombo', 'කොළඹ', 'கொழும்பு'], district: 'colombo', label: 'Colombo' },
  { patterns: ['galle', 'ගාල්ල', 'காலி'], district: 'galle', label: 'Galle' },
  { patterns: ['kurunegala', 'කුරුණෑගල', 'குருநாகல்'], district: 'kurunegala', label: 'Kurunegala' },
];

export function parseSmartSearch(query: string): ParsedSearchQuery {
  const raw = (query || '').trim();
  const q = raw.toLowerCase();
  const result: ParsedSearchQuery = { raw, chips: [] };

  // Bedrooms
  const bedMatch = q.match(/(\d+)\s*(?:bed(?:room)?s?|br|කාමර|அறை)/i);
  if (bedMatch) {
    result.bedrooms = Number(bedMatch[1]);
    result.chips.push({ key: 'bedrooms', label: `${result.bedrooms} bedrooms`, value: String(result.bedrooms) });
  }

  // Perches
  const perchMatch = q.match(/(\d+)\s*(?:perch(?:es)?|පර්චස්|பேர்ச்)/i);
  if (perchMatch) {
    result.minPerches = Number(perchMatch[1]);
    result.chips.push({ key: 'perches', label: `${result.minPerches} perches`, value: String(result.minPerches) });
  }

  // Categories
  if (/(bed\s*space|ඇඳ\s*ඉඩ|படுக்கை)/i.test(q)) {
    result.category = 'bed_space';
    result.listingType = 'sharing';
    result.chips.push({ key: 'category', label: 'Bed space', value: 'bed_space' });
  } else if (/(boarding|බෝඩිං|தங்குமிடம்)/i.test(q)) {
    result.category = 'boarding_house';
    result.listingType = 'sharing';
    result.chips.push({ key: 'category', label: 'Boarding house', value: 'boarding_house' });
  } else if (/(annex|ඇනෙක්ස්|இணைப்பு)/i.test(q)) {
    result.category = 'annex';
    result.chips.push({ key: 'category', label: 'Annex', value: 'annex' });
  } else if (/(apartment|flat|මහල්\s*නිවාස|அடுக்குமாடி)/i.test(q)) {
    result.category = 'apartment';
    result.chips.push({ key: 'category', label: 'Apartment', value: 'apartment' });
  } else if (/(land|ඉඩම|ඉඩම්|காணி)/i.test(q)) {
    result.category = 'land';
    result.chips.push({ key: 'category', label: 'Land', value: 'land' });
  } else if (/(commercial|shop|office|ව්‍යාපාරික|வணிக)/i.test(q)) {
    result.category = 'commercial';
    result.chips.push({ key: 'category', label: 'Commercial', value: 'commercial' });
  } else if (/(house|නිවස|ගෙදර|வீடு)/i.test(q)) {
    result.category = 'house';
    result.chips.push({ key: 'category', label: 'House', value: 'house' });
  } else if (/(room|කාමර|அறை)/i.test(q)) {
    result.category = 'room';
    result.chips.push({ key: 'category', label: 'Room', value: 'room' });
  }

  // Listing type
  if (!result.listingType) {
    if (/(for sale|buy|sale|විකිණීමට|විකුණන|விற்பனை)/i.test(q)) {
      result.listingType = 'buy';
      result.chips.push({ key: 'listing_type', label: 'For sale', value: 'buy' });
    } else if (/(lease|බදු|குத்தகை)/i.test(q)) {
      result.listingType = 'lease';
      result.chips.push({ key: 'listing_type', label: 'Lease', value: 'lease' });
    } else if (/(sharing|share|roommate|බෙදාගැනීම)/i.test(q)) {
      result.listingType = 'sharing';
      result.chips.push({ key: 'listing_type', label: 'Sharing', value: 'sharing' });
    } else if (/(rent|කුලියට|කුලී|வாடகை)/i.test(q)) {
      result.listingType = 'rent';
      result.chips.push({ key: 'listing_type', label: 'Rent', value: 'rent' });
    }
  }

  // Location
  for (const loc of LOCATION_ALIASES) {
    if (loc.patterns.some((p) => q.includes(p.toLowerCase()))) {
      result.district = loc.district;
      if (loc.city) result.city = loc.city;
      result.chips.push({ key: 'location', label: loc.label, value: loc.city || loc.district });
      break;
    }
  }

  // Suitability
  if (/(girl|female|ladies|women|ගැහැණු|பெண்கள்)/i.test(q)) {
    result.suitability = 'Female only';
    result.chips.push({ key: 'suitability', label: 'Female only', value: 'female' });
  } else if (/(boy|male|gentlemen|පිරිමි|ஆண்கள்)/i.test(q)) {
    result.suitability = 'Male only';
    result.chips.push({ key: 'suitability', label: 'Male only', value: 'male' });
  }

  // Max price ("under 50k", "below 1.5m", "50,000ට අඩු")
  const priceMatch = q.match(/(?:under|below|max|less than)\s*(?:rs\.?\s*|lkr\s*)?([\d.,]+)\s*(k|m|lakh|lakhs)?/i)
    || q.match(/([\d.,]+)\s*(k|m)\s*(?:ට\s*අඩු|குறைவு)/i);
  if (priceMatch) {
    let val = Number(priceMatch[1].replace(/,/g, ''));
    const unit = (priceMatch[2] || '').toLowerCase();
    if (unit === 'k') val *= 1000;
    else if (unit === 'm') val *= 1_000_000;
    else if (unit.startsWith('lakh')) val *= 100_000;
    if (Number.isFinite(val) && val > 0) {
      result.maxPriceMinor = Math.round(val * 100);
      result.chips.push({
        key: 'max_price',
        label: `Under Rs. ${Math.round(val).toLocaleString('en-LK')}`,
        value: String(result.maxPriceMinor),
      });
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Free-Mode Master Lock Guard
// ---------------------------------------------------------------------------
export function isCommercialAllowed(mode: PlatformMode, childFlag = true): boolean {
  // Master FREE strictly overrides every child flag and client cache
  return mode === 'PAID' && childFlag === true;
}

export function sanitizePublicListingForMode(listing: PublicListing, mode: PlatformMode): PublicListing {
  if (mode === 'FREE') {
    return { ...listing, is_promoted: false };
  }
  return listing;
}

export function filterPublicConfigForMode(config: PublicConfig): PublicConfig {
  if (config.platform_mode === 'FREE') {
    const cleanFeatures: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(config.features)) {
      if (!k.startsWith('commerce.')) cleanFeatures[k] = v;
    }
    return {
      ...config,
      features: cleanFeatures,
      commercial_enabled: false,
    };
  }
  return { ...config, commercial_enabled: true };
}
