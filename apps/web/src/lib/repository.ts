// Unified server data repository: queries LIVE Supabase first,
// gracefully falls back to synthetic dev fixtures ONLY when ALLOW_DEV_SEED_FALLBACK=true
// (and never in production). Enforces FREE mode on every projection.
import {
  filterPublicConfigForMode,
  sanitizePublicListingForMode,
  type PublicAdvertiserProfile,
  type PublicConfig,
  type PublicListing,
} from '@property-book/contracts';
import { DEV_CONFIG, DEV_LISTINGS, DEV_PROFILES } from './dev-fixtures';
import { createServerAdminSupabaseClient, getPlatformMode, isDevFallbackAllowed } from './supabase';

export interface ListingsFilter {
  listingType?: string;
  category?: string;
  district?: string;
  minPriceMinor?: number;
  maxPriceMinor?: number;
  bedrooms?: number;
  parking?: boolean;
  verifiedOnly?: boolean;
  recent7d?: boolean;
  q?: string;
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'confirmed';
}

export async function fetchPublicConfig(): Promise<{ config: PublicConfig; source: 'supabase' | 'dev_fixture' }> {
  const envMode = getPlatformMode();
  const sb = createServerAdminSupabaseClient();
  if (sb) {
    try {
      const [{ data: settings }, { data: districts }, { data: flags }] = await Promise.all([
        sb.from('platform_settings').select('*').eq('id', 1).maybeSingle(),
        sb.from('districts').select('id, name_en, name_si, name_ta, enabled').order('launch_order', { ascending: true }),
        sb.from('feature_flags').select('key, enabled, is_commercial'),
      ]);
      if (settings && districts) {
        const mode = settings.platform_mode === 'PAID' && envMode === 'PAID' ? 'PAID' : 'FREE';
        const featMap: Record<string, boolean> = {};
        for (const f of flags || []) {
          if (f.is_commercial && mode === 'FREE') continue;
          featMap[f.key] = Boolean(f.enabled);
        }
        return {
          config: filterPublicConfigForMode({
            platform_mode: mode,
            config_version: settings.config_version ?? 1,
            launch_districts: districts,
            free_personal_quota: settings.free_personal_quota ?? 3,
            free_business_quota: settings.free_business_quota ?? 10,
            listing_expiry_days: settings.listing_expiry_days ?? 45,
            features: featMap,
            commercial_enabled: mode === 'PAID',
          }),
          source: 'supabase',
        };
      }
    } catch {
      // Fall through to dev fixture check below
    }
  }
  if (!isDevFallbackAllowed()) {
    return { config: filterPublicConfigForMode({ ...DEV_CONFIG, platform_mode: 'FREE' }), source: 'dev_fixture' };
  }
  return { config: filterPublicConfigForMode({ ...DEV_CONFIG, platform_mode: envMode }), source: 'dev_fixture' };
}

function applyClientFilters(items: PublicListing[], f: ListingsFilter): PublicListing[] {
  let out = [...items];
  if (f.listingType && f.listingType !== 'all') {
    out = out.filter((i) => i.listing_type === f.listingType);
  }
  if (f.category && f.category !== 'all_types' && f.category !== 'all_rooms') {
    out = out.filter((i) => i.category_id === f.category);
  }
  if (f.district && f.district !== 'all') {
    out = out.filter((i) => i.district_id === f.district);
  }
  if (typeof f.minPriceMinor === 'number' && f.minPriceMinor > 0) {
    out = out.filter((i) => i.price_minor >= f.minPriceMinor!);
  }
  if (typeof f.maxPriceMinor === 'number' && f.maxPriceMinor > 0) {
    out = out.filter((i) => i.price_minor <= f.maxPriceMinor!);
  }
  if (typeof f.bedrooms === 'number' && f.bedrooms > 0) {
    out = out.filter((i) => (i.bedrooms ?? 0) >= f.bedrooms!);
  }
  if (f.parking) {
    out = out.filter((i) => (i.parking_spots ?? 0) >= 1);
  }
  if (f.verifiedOnly) {
    out = out.filter((i) => i.property_verified);
  }
  if (f.recent7d) {
    const cutoff = Date.now() - 7 * 86400_000;
    out = out.filter((i) => new Date(i.created_at).getTime() >= cutoff);
  }
  if (f.q) {
    const needle = f.q.toLowerCase();
    out = out.filter(
      (i) =>
        i.title.toLowerCase().includes(needle) ||
        i.public_location_label.toLowerCase().includes(needle) ||
        i.description.toLowerCase().includes(needle)
    );
  }
  if (f.sort === 'price_asc') out.sort((a, b) => a.price_minor - b.price_minor);
  else if (f.sort === 'price_desc') out.sort((a, b) => b.price_minor - a.price_minor);
  else if (f.sort === 'confirmed') out.sort((a, b) => new Date(b.confirmed_at).getTime() - new Date(a.confirmed_at).getTime());
  else out.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return out;
}

export async function fetchListings(
  filter: ListingsFilter = {}
): Promise<{ listings: PublicListing[]; source: 'supabase' | 'dev_fixture' }> {
  const mode = getPlatformMode();
  const sb = createServerAdminSupabaseClient();
  if (sb) {
    try {
      const { data, error } = await sb.from('public_listings_view').select('*').limit(100);
      if (!error && Array.isArray(data)) {
        const sanitized = (data as PublicListing[]).map((item) => sanitizePublicListingForMode(item, mode));
        return { listings: applyClientFilters(sanitized, filter), source: 'supabase' };
      }
    } catch {
      // Table/view not yet migrated — fall through to dev fixture if allowed
    }
  }
  if (!isDevFallbackAllowed()) return { listings: [], source: 'supabase' };
  const sanitized = DEV_LISTINGS.map((item) => sanitizePublicListingForMode(item, mode));
  return { listings: applyClientFilters(sanitized, filter), source: 'dev_fixture' };
}

export async function fetchListingBySlug(slug: string): Promise<{ listing: PublicListing | null; source: 'supabase' | 'dev_fixture' }> {
  const mode = getPlatformMode();
  const sb = createServerAdminSupabaseClient();
  if (sb) {
    try {
      const { data, error } = await sb.from('public_listings_view').select('*').eq('slug', slug).maybeSingle();
      if (!error && data) {
        return { listing: sanitizePublicListingForMode(data as PublicListing, mode), source: 'supabase' };
      }
      if (!error && !data) {
        return { listing: null, source: 'supabase' };
      }
    } catch {
      // Fall through if schema not yet applied
    }
  }
  if (!isDevFallbackAllowed()) return { listing: null, source: 'supabase' };
  const found = DEV_LISTINGS.find((l) => l.slug === slug) || null;
  return { listing: found ? sanitizePublicListingForMode(found, mode) : null, source: 'dev_fixture' };
}

export async function fetchAdvertiserProfile(
  slug: string
): Promise<{ profile: PublicAdvertiserProfile | null; listings: PublicListing[]; source: 'supabase' | 'dev_fixture' }> {
  const mode = getPlatformMode();
  const sb = createServerAdminSupabaseClient();
  if (sb) {
    try {
      const { data: prof, error } = await sb.from('public_profiles_view').select('*').eq('public_slug', slug).maybeSingle();
      if (!error && prof) {
        const { data: listData } = await sb.from('public_listings_view').select('*').eq('advertiser_slug', slug);
        return {
          profile: {
            ...(prof as Omit<PublicAdvertiserProfile, 'listings_renewed_on_time' | 'upheld_scam_reports'>),
            listings_renewed_on_time: 0,
            upheld_scam_reports: 0,
          },
          listings: ((listData as PublicListing[]) || []).map((l) => sanitizePublicListingForMode(l, mode)),
          source: 'supabase',
        };
      }
      if (!error && !prof) return { profile: null, listings: [], source: 'supabase' };
    } catch {
      // Fall through if schema not yet applied
    }
  }
  if (!isDevFallbackAllowed()) return { profile: null, listings: [], source: 'supabase' };
  const prof = DEV_PROFILES[slug] || null;
  const list = DEV_LISTINGS.filter((l) => l.advertiser_slug === slug).map((l) => sanitizePublicListingForMode(l, mode));
  return { profile: prof, listings: list, source: 'dev_fixture' };
}
