import {controls} from '@/lib/controls';
import { NextRequest, NextResponse } from 'next/server';
import { isCommercialAllowed } from '@property-book/contracts';
import { assertOriginSafeForCookieMutation, requireUser } from '@/lib/auth';
import { createServerAdminSupabaseClient, getPlatformMode } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Dormant paid-mode promotion start route (Boost only).
// Strictly returns 404 whenever platform_mode === 'FREE'.
export async function POST(req: NextRequest) {
  if (!isCommercialAllowed(getPlatformMode())) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  }

  if (!assertOriginSafeForCookieMutation(req))return NextResponse.json({error:'INVALID_ORIGIN'},{status:403});
  const settings=await controls().catch(()=>null);
  if(!settings?.boost_enabled||settings.platform_mode!=='PAID')return NextResponse.json({error:'NOT_FOUND'},{status:404,headers:NO_STORE});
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

  if(body?.promotion_type!=='boost')return NextResponse.json({error:'NOT_FOUND'},{status:404,headers:NO_STORE});
  if(!body.reference_id || !/^[a-z0-9-]{16,64}$/i.test(body.reference_id))return NextResponse.json({error:'INVALID_REFERENCE'},{status:422});
  const { data, error } = await sb.rpc('start_promotion', {
    p_profile_id: auth.user.id,
    p_listing_id: body.listing_id,
    p_promotion_type: body.promotion_type,
    p_duration_days: Number(body.duration_days || 7),
    p_reference_id: 'service:'+auth.user.id+':'+body.reference_id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 409, headers: NO_STORE });
  }

  return NextResponse.json({ promotion: Array.isArray(data) ? data[0] : data }, { status: 201, headers: NO_STORE });
}
