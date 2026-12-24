import { NextRequest, NextResponse } from 'next/server';
import { isCommercialAllowed } from '@property-book/contracts';
import { requireUser } from '@/lib/auth';
import { createServerAdminSupabaseClient, getPlatformMode } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Dormant paid-mode promotion start route (Bump up / Boost / Featured).
// Strictly returns 404 whenever platform_mode === 'FREE'.
export async function POST(req: NextRequest) {
  if (!isCommercialAllowed(getPlatformMode(), false)) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  }

  const auth = await requireUser(req);
  if ('response' in auth) return auth.response;

  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  let body: { listing_id?: string; promotion_type?: string; duration_days?: number; reference_id?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const { data, error } = await sb.rpc('start_promotion', {
    p_profile_id: auth.user.id,
    p_listing_id: body.listing_id,
    p_promotion_type: body.promotion_type,
    p_duration_days: Number(body.duration_days || 7),
    p_reference_id: body.reference_id || null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 409, headers: NO_STORE });
  }

  return NextResponse.json({ promotion: Array.isArray(data) ? data[0] : data }, { status: 201, headers: NO_STORE });
}
