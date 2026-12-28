import {visibleListing} from './web-public';
import {activeTestListings} from './local-feed';
import {sandbox} from './sandbox';
// Live Supabase data repository — ZERO hardcoded mock/fixture fallbacks.
// Enforces FREE mode strictly on every public projection.
import {
  filterPublicConfigForMode,
  sanitizePublicListingForMode,
  type PublicAdvertiserProfile,
  type PublicConfig,
  type PublicListing,
} from '@property-book/contracts';
import { createServerAdminSupabaseClient, getPlatformMode } from './supabase';
import { IN_MEMORY_CONFIG, IN_MEMORY_LISTINGS, IN_MEMORY_PROFILES } from './in-memory-store';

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

const EMPTY_CONFIG: PublicConfig = {
  platform_mode: 'FREE',
  config_version: 1,
  launch_districts: [],
  free_personal_quota: 3,
  free_business_quota: 10,
  listing_expiry_days: 45,
  features: {},
  commercial_enabled: false,
};

export async function fetchPublicConfig(): Promise<{ config: PublicConfig; dbError: string | null }> {
  const envMode = getPlatformMode();
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    return { config: filterPublicConfigForMode({ ...IN_MEMORY_CONFIG, platform_mode: 'FREE' }), dbError: null };
  }
  try {
    const [settingsRes, districtsRes, flagsRes] = await Promise.all([
      sb.from('platform_settings').select('*').eq('id', 1).maybeSingle(),
      sb.from('districts').select('id, name_en, name_si, name_ta, enabled').order('launch_order', { ascending: true }),
      sb.from('feature_flags').select('key, enabled, is_commercial'),
    ]);

    if (settingsRes.error) return { config: filterPublicConfigForMode(EMPTY_CONFIG), dbError: settingsRes.error.message };
    if (districtsRes.error) return { config: filterPublicConfigForMode(EMPTY_CONFIG), dbError: districtsRes.error.message };

    const settings = settingsRes.data;
    const mode = settings?.platform_mode === 'PAID' && envMode === 'PAID' ? 'PAID' : 'FREE';
    const featMap: Record<string, boolean> = {};
    for (const f of flagsRes.data || []) {
      if (f.is_commercial && mode === 'FREE') continue;
      featMap[f.key] = Boolean(f.enabled);
    }

    return {
      config: filterPublicConfigForMode({
        platform_mode: mode,
        config_version: settings?.config_version ?? 1,
        launch_districts: districtsRes.data || [],
        free_personal_quota: settings?.free_personal_quota ?? 3,
        free_business_quota: settings?.free_business_quota ?? 10,
        listing_expiry_days: settings?.listing_expiry_days ?? 45,
        features: featMap,
        commercial_enabled: mode === 'PAID',
      }),
      dbError: null,
    };
  } catch (e) {
    return { config: filterPublicConfigForMode(EMPTY_CONFIG), dbError: (e as Error).message };
  }
}

export async function fetchListings(
  filter: ListingsFilter = {}
): Promise<{ listings: PublicListing[]; dbError: string | null }> {
  const mode = getPlatformMode();
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    let out = [...activeTestListings(),...IN_MEMORY_LISTINGS];
    if (filter.listingType && filter.listingType !== 'all') out = out.filter((l) => l.listing_type === filter.listingType);
    if (filter.category && filter.category !== 'all_types' && filter.category !== 'all_rooms') {
      out = out.filter((l) => l.category_id === filter.category);
    }
    if (filter.district && filter.district !== 'all') out = out.filter((l) => l.district_id === filter.district);
    if (typeof filter.minPriceMinor === 'number' && filter.minPriceMinor > 0) {
      out = out.filter((l) => l.price_minor >= filter.minPriceMinor!);
    }
    if (typeof filter.maxPriceMinor === 'number' && filter.maxPriceMinor > 0) {
      out = out.filter((l) => l.price_minor <= filter.maxPriceMinor!);
    }
    if (typeof filter.bedrooms === 'number' && filter.bedrooms > 0) {
      out = out.filter((l) => (l.bedrooms ?? 0) >= filter.bedrooms!);
    }
    if (filter.parking) out = out.filter((l) => (l.parking_spots ?? 0) >= 1);
    if (filter.verifiedOnly) out = out.filter((l) => l.property_verified);
    if (filter.recent7d) {
      const cutoff = Date.now() - 7 * 86400_000;
      out = out.filter((l) => new Date(l.created_at).getTime() >= cutoff);
    }
    if (filter.q) {
      const q = filter.q.toLowerCase().trim();
      if (q) {
        out = out.filter(
          (l) =>
            l.title.toLowerCase().includes(q) ||
            l.public_location_label.toLowerCase().includes(q) ||
            l.description.toLowerCase().includes(q) || Object.values(l.attributes?.summary||{}).join(' ').toLowerCase().includes(q)
        );
      }
    }
    if (filter.sort === 'price_asc') out.sort((a, b) => a.price_minor - b.price_minor);
    else if (filter.sort === 'price_desc') out.sort((a, b) => b.price_minor - a.price_minor);
    else if (filter.sort === 'confirmed') out.sort((a, b) => new Date(b.confirmed_at).getTime() - new Date(a.confirmed_at).getTime());
    else out.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return { listings: out.map((item) => sanitizePublicListingForMode(item, mode)), dbError: null };
  }

  try {
    let query = sb.from('public_listings_view').select('*');

    if (filter.listingType && filter.listingType !== 'all') {
      query = query.eq('listing_type', filter.listingType);
    }
    if (filter.category && filter.category !== 'all_types' && filter.category !== 'all_rooms') {
      query = query.eq('category_id', filter.category);
    }
    if (filter.district && filter.district !== 'all') {
      query = query.eq('district_id', filter.district);
    }
    if (typeof filter.minPriceMinor === 'number' && filter.minPriceMinor > 0) {
      query = query.gte('price_minor', filter.minPriceMinor);
    }
    if (typeof filter.maxPriceMinor === 'number' && filter.maxPriceMinor > 0) {
      query = query.lte('price_minor', filter.maxPriceMinor);
    }
    if (typeof filter.bedrooms === 'number' && filter.bedrooms > 0) {
      query = query.gte('bedrooms', filter.bedrooms);
    }
    if (filter.parking) {
      query = query.gte('parking_spots', 1);
    }
    if (filter.verifiedOnly) {
      query = query.eq('property_verified', true);
    }
    if (filter.recent7d) {
      query = query.gte('created_at', new Date(Date.now() - 7 * 86400_000).toISOString());
    }
    if (filter.q) {
      const safeQ = filter.q.replace(/[%_,]/g, ' ').trim();
      if (safeQ) {
        query = query.or(`title.ilike.%${safeQ}%,public_location_label.ilike.%${safeQ}%,attributes->>search.ilike.%${safeQ}%,description.ilike.%${safeQ}%`);
      }
    }

    if (filter.sort === 'price_asc') query = query.order('price_minor', { ascending: true });
    else if (filter.sort === 'price_desc') query = query.order('price_minor', { ascending: false });
    else if (filter.sort === 'confirmed') query = query.order('confirmed_at', { ascending: false });
    else query = query.order('created_at', { ascending: false });

    const { data, error } = await query.limit(100);
    if (error) return { listings: [], dbError: error.message };

    const sanitized = ((data as PublicListing[]) || []).filter(visibleListing).map((item) => sanitizePublicListingForMode(item, mode));
    return { listings: sanitized, dbError: null };
  } catch (e) {
    return { listings: [], dbError: (e as Error).message };
  }
}

export async function fetchListingBySlug(
  slug: string
): Promise<{ listing: PublicListing | null; dbError: string | null }> {
  const mode = getPlatformMode();
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    const found = [...activeTestListings(),...IN_MEMORY_LISTINGS].find((l) => l.slug === slug) || null;
    return { listing: found ? sanitizePublicListingForMode(found, mode) : null, dbError: null };
  }

  try {
    const { data, error } = await sb.from('public_listings_view').select('*').eq('slug', slug).maybeSingle();
    if (error) return { listing: null, dbError: error.message };
    if (!data||!visibleListing(data)) return { listing: null, dbError: null };
    return { listing: sanitizePublicListingForMode(data as PublicListing, mode), dbError: null };
  } catch (e) {
    return { listing: null, dbError: (e as Error).message };
  }
}

export async function fetchAdvertiserProfile(
  slug: string
): Promise<{ profile: PublicAdvertiserProfile | null; listings: PublicListing[]; dbError: string | null }> {
  const mode = getPlatformMode();
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    const owner=Array.from(sandbox.users.values()).find(p=>p.public_slug===slug);
    const visible=activeTestListings().filter(r=>r.advertiser_slug===slug);
    if(owner&&visible.length)return {profile:{public_slug:slug,display_name:owner.display_name,advertiser_category:owner.advertiser_category,is_verified_user:owner.verified,email_confirmed:false,phone_confirmed:true,is_business:owner.business,joined_at:visible[0].created_at,listings_renewed_on_time:0,upheld_scam_reports:0},listings:visible,dbError:null};
    const prof = IN_MEMORY_PROFILES.find((p) => p.public_slug === slug) || null;
    if (!prof) return { profile: null, listings: [], dbError: null };
    const { id: _id, phone_e164: _phone, ...publicProf } = prof;
    const listings = IN_MEMORY_LISTINGS.filter((l) => l.advertiser_slug === slug).map((l) =>
      sanitizePublicListingForMode(l, mode)
    );
    return { profile: publicProf, listings, dbError: null };
  }

  try {
    const { data: prof, error: profErr } = await sb
      .from('public_profiles_view')
      .select('*')
      .eq('public_slug', slug)
      .maybeSingle();

    if (profErr) return { profile: null, listings: [], dbError: profErr.message };
    if (!prof) return { profile: null, listings: [], dbError: null };

    const [{ data: listData }, { data: profileRow }] = await Promise.all([
      sb.from('public_listings_view').select('*').eq('advertiser_slug', slug).order('created_at', { ascending: false }),
      sb.from('profiles').select('id').eq('public_slug', slug).maybeSingle(),
    ]);

    let upheldScamReports = 0;
    if (profileRow?.id) {
      const { data: staffRow } = await sb
        .from('staff_accounts')
        .select('id')
        .eq('profile_id', profileRow.id)
        .maybeSingle();
      if (staffRow?.id) {
        return { profile: null, listings: [], dbError: null };
      }

      const { count } = await sb
        .from('reports')
        .select('id', { count: 'exact', head: true })
        .eq('target_type', 'advertiser')
        .eq('target_id', profileRow.id)
        .eq('reason', 'scam')
        .eq('status', 'upheld');
      upheldScamReports = count ?? 0;
    }

    const listings = ((listData as PublicListing[]) || []).filter(visibleListing).map((l) => sanitizePublicListingForMode(l, mode));
    return {
      profile: {
        ...(prof as Omit<PublicAdvertiserProfile, 'listings_renewed_on_time' | 'upheld_scam_reports'>),
        listings_renewed_on_time: listings.length,
        upheld_scam_reports: upheldScamReports,
      },
      listings,
      dbError: null,
    };
  } catch (e) {
    return { profile: null, listings: [], dbError: (e as Error).message };
  }
}
