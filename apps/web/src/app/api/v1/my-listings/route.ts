import {previewUser} from '@/lib/preview-listings';
import {localSandbox,sandbox} from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Returns ONLY the signed-in customer's own posted listings (all non-removed statuses).
export async function GET(req: NextRequest) {
  const preview=previewUser(req);
  const auth = preview ? {user:preview} : await requireUser(req);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  if(preview||localSandbox(req)){
    const items=Array.from(sandbox.listings.values()).filter(row=>row.owner_profile_id===user.id && row.status!=='removed').reverse().map(r=>({...r,views:sandbox.views.get(String(r.id))||0,edit_pending:sandbox.edits.has(String(r.id))&&!sandbox.edits.get(String(r.id))?.note,edit_note:sandbox.edits.get(String(r.id))?.note,edit_values:sandbox.edits.get(String(r.id))?.note?sandbox.edits.get(String(r.id))?.patch:undefined,mediaCount:sandbox.images.get(String(r.id))?.size||0}));
    return NextResponse.json({items},{headers:NO_STORE});
  }
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const [listingsRes, districtsRes] = await Promise.all([
    sb
      .from('listings')
      .select(
        'id, public_code, slug, listing_type, category_id, listing_media(count), property_verifications(status,decision_reason,created_at), listing_daily_metrics(views), listing_revisions(review_status,snapshot,review_note,revision_number), attributes, district_id, status, title, description, price_minor, currency, price_period, negotiable, deposit_text, bedrooms, bathrooms, parking_spots, land_perches, floor_area_sqft, furnishing, public_location_label, allow_call, allow_whatsapp, property_verified, sharing_subtype, beds_total, beds_available, confirmed_at, published_at, expires_at, rejection_reason, created_at, updated_at'
      )
      .eq('owner_profile_id', user.id)
      .neq('status', 'removed')
      .order('updated_at', { ascending: false }),
    sb.from('districts').select('id, name_en').eq('enabled', true).order('launch_order', { ascending: true }),
  ]);

  if (listingsRes.error) {
    return NextResponse.json({ error: 'DB_ERROR', message: 'Could not load listings.' }, { status: 503, headers: NO_STORE });
  }

  return NextResponse.json(
    {
      items: (listingsRes.data||[]).map(({listing_media,property_verifications,listing_daily_metrics,listing_revisions,...item})=>{
        const latest=listing_revisions?.sort((a,b)=>b.revision_number-a.revision_number)[0];
        const pending=item.status==='active' && latest?.review_status==='pending' && latest.snapshot?.base===item.updated_at;
        const rejected=item.status==='active' && latest?.review_status==='rejected' && latest.snapshot?.base===item.updated_at;
        return {...item,verification:property_verifications?.sort((a,b)=>b.created_at.localeCompare(a.created_at))[0],views:listing_daily_metrics?.reduce((total,day)=>total+day.views,0)||0,mediaCount:listing_media?.[0]?.count||0,edit_pending:pending,edit_note:rejected?latest.review_note:null,edit_values:rejected?latest.snapshot.patch:null};
      }),
      districts: districtsRes.data || [],
    },
    { headers: NO_STORE }
  );
}
