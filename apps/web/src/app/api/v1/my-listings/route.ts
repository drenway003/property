import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Returns ONLY the signed-in customer's own posted listings (all non-removed statuses).
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const [listingsRes, districtsRes] = await Promise.all([
    sb
      .from('listings')
      .select(
        'id, public_code, slug, listing_type, category_id, district_id, status, title, description, price_minor, currency, price_period, negotiable, deposit_text, bedrooms, bathrooms, parking_spots, land_perches, floor_area_sqft, furnishing, public_location_label, allow_call, allow_whatsapp, property_verified, sharing_subtype, beds_total, beds_available, confirmed_at, published_at, expires_at, rejection_reason, created_at, updated_at'
      )
      .eq('owner_profile_id', user.id)
      .neq('status', 'removed')
      .order('updated_at', { ascending: false }),
    sb.from('districts').select('id, name_en').eq('enabled', true).order('launch_order', { ascending: true }),
  ]);

  if (listingsRes.error) {
    return NextResponse.json({ error: 'DB_ERROR', message: listingsRes.error.message }, { status: 503, headers: NO_STORE });
  }

  return NextResponse.json(
    {
      items: listingsRes.data || [],
      districts: districtsRes.data || [],
    },
    { headers: NO_STORE }
  );
}
