import {localSandbox,sandbox} from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import { hasStaffPermission, requireStaff } from '@/lib/auth';
import { createServerAdminSupabaseClient, getPlatformMode } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Protected with requireStaff(). District scope is derived from staff_accounts + admin_districts,
// NEVER trusted from URL query parameters for area_admin.
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ['super_admin', 'central_admin', 'area_admin', 'support', 'finance']);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  if(localSandbox(req)){
    const district=req.nextUrl.searchParams.get('district')||'all';
    const can=(p:string)=>['super_admin','central_admin','area_admin'].includes(user.staff_role||'')&&hasStaffPermission(user,p);
    const inScope=(d:string)=>(district==='all'||d===district)&&(user.staff_role!=='area_admin'||user.assigned_districts.includes(d));
    const requests=Array.from(sandbox.requests.values()).filter(r=>inScope(r.district));
    return NextResponse.json({platform_mode:'FREE',listings:Array.from(sandbox.listings.values()).filter(r=>can('listings.review')&&inScope(String(r.district_id))).flatMap(r=>{
      const edit=sandbox.edits.get(String(r.id)),photo_count=sandbox.images.get(String(r.id))?.size;
      if(r.status==='pending_review')return [{...r,photo_count}];
      if(r.status==='active'&&edit&&!edit.note&&inScope(String(edit.patch.district_id??r.district_id)))return [{...r,...edit.patch,revision_id:edit.id,photo_position:sandbox.replacements.get(String(r.id))?.position,previous:r,photo_count}];
      return [];
    }),
      user_verif:requests.filter(r=>can('verification.user')&&r.kind==='identity').map(r=>({id:r.owner,profile_id:r.owner,status:'pending',assigned_district_id:r.district})),
      business:requests.filter(r=>can('business.review')&&r.kind==='business').map(r=>({id:r.owner,trading_name:r.name,district_id:r.district,status:'submitted',business_type:'Local test'})),
      tickets:['super_admin','central_admin','support'].includes(user.staff_role||'')?Array.from(sandbox.tickets.values()).filter(t=>t.status!=='resolved'):[],reports:[],deletions:[],prop_verif:Array.from(sandbox.listings.values()).filter(r=>can('verification.property')&&inScope(String(r.district_id))&&r.status==='active'&&['pending','verified'].includes((r.verification as any)?.status)).map(r=>({...r.verification as object,listing_id:r.id,district_id:r.district_id,listings:{title:r.title,slug:r.slug}}))},{headers:NO_STORE});
  }
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const isCentralOrSuper = user.staff_role === 'super_admin' || user.staff_role === 'central_admin';
  const requestedDistrict = req.nextUrl.searchParams.get('district') || 'all';

  // Area admins are STRICTLY limited to their DB-assigned districts regardless of query string.
  let effectiveDistricts: string[] | null = null;
  if (isCentralOrSuper) {
    effectiveDistricts = requestedDistrict !== 'all' ? [requestedDistrict] : null;
  } else if (user.staff_role === 'area_admin') {
    if (user.assigned_districts.length === 0) {
      return NextResponse.json(
        {
          platform_mode: getPlatformMode(),
          staff_role: user.staff_role,
          assigned_districts: [],
          listings: [],
          user_verif: [],
          prop_verif: [],
          business: [],
          reports: [],
          deletions: [],
        },
        { headers: NO_STORE }
      );
    }
    if (requestedDistrict !== 'all' && user.assigned_districts.includes(requestedDistrict)) {
      effectiveDistricts = [requestedDistrict];
    } else {
      effectiveDistricts = user.assigned_districts;
    }
  } else {
    // support / finance have no direct access to identity/property/listing review queues
    effectiveDistricts = [];
  }

  let pendingListingsQ = sb
    .from('listings')
    .select('id, public_code, title, category_id, attributes, description, price_minor, public_location_label, district_id, status, created_at')
    .eq('status', 'pending_review')
    .order('created_at', { ascending: true });

  let userVerifQ = sb
    .from('user_verifications')
    .select('id, profile_id, assigned_district_id, status, external_method, minimal_note, created_at')
    .in('status',['pending','under_review']).order('created_at', { ascending: true });

  let propVerifQ = sb
    .from('property_verifications')
    .select('id, listing_id, district_id, status, evidence_types, minimal_note, created_at,listings(title,slug)')
    .in('status',['pending','under_review','verified'])
    .order('created_at', { ascending: true });

  let businessQ = sb
    .from('business_profiles')
    .select('id, trading_name, business_type, registration_no_normalized, district_id, status, created_at')
    .in('status',['submitted','under_review']).order('created_at', { ascending: true });

  let reportsQ = sb
    .from('reports')
    .select('id, target_type, target_id, district_id, reason, credible, status, created_at')
    .order('created_at', { ascending: false });

  const deletionsQ = sb
    .from('deletion_requests')
    .select('id, receipt_code, source, status, due_at, created_at')
    .order('created_at', { ascending: false });

  if (effectiveDistricts && effectiveDistricts.length > 0) {
    pendingListingsQ = pendingListingsQ.in('district_id', effectiveDistricts);
    userVerifQ = userVerifQ.in('assigned_district_id', effectiveDistricts);
    propVerifQ = propVerifQ.in('district_id', effectiveDistricts);
    businessQ = businessQ.in('district_id', effectiveDistricts);
    reportsQ = reportsQ.in('district_id', effectiveDistricts);
  }

  const canSeeReviewQueues = isCentralOrSuper || user.staff_role === 'area_admin';
  const canSeeReports = canSeeReviewQueues || user.staff_role === 'support';
  const canSeeDeletions = isCentralOrSuper || user.staff_role === 'support';

  const tickets=canSeeDeletions?await sb.from('support_tickets').select('id,subject,body,category,status,created_at').in('status',['open','in_progress','waiting_user']).limit(50):{data:[],error:null};
  const [settingsRes, listingsRes, userVerifRes, propVerifRes, businessRes, reportsRes, deletionsRes] = await Promise.all([
    sb.from('platform_settings').select('platform_mode, config_version').eq('id', 1).maybeSingle(),
    canSeeReviewQueues && hasStaffPermission(user, 'listings.review') ? pendingListingsQ.limit(50) : Promise.resolve({ data: [], error: null }),
    canSeeReviewQueues && hasStaffPermission(user, 'verification.user') ? userVerifQ.limit(50) : Promise.resolve({ data: [], error: null }),
    canSeeReviewQueues && hasStaffPermission(user, 'verification.property') ? propVerifQ.limit(50) : Promise.resolve({ data: [], error: null }),
    canSeeReviewQueues && hasStaffPermission(user, 'business.review') ? businessQ.limit(50) : Promise.resolve({ data: [], error: null }),
    canSeeReports && hasStaffPermission(user, 'reports.manage') ? reportsQ.limit(50) : Promise.resolve({ data: [], error: null }),
    canSeeDeletions ? deletionsQ.limit(50) : Promise.resolve({ data: [], error: null }),
  ]);

  const queueRows:Record<string,any>[]=[...(listingsRes.data||[])];
  if(canSeeReviewQueues&&hasStaffPermission(user,'listings.review')){
    let edits=sb.from('listing_revisions').select('id,submitted_at,snapshot,listings!inner(id,public_code,title,category_id,attributes,description,price_minor,public_location_label,district_id,status,updated_at,expires_at)')
      .eq('review_status','pending').eq('listings.status','active').order('submitted_at',{ascending:true});
    if(effectiveDistricts)edits=edits.in('listings.district_id',effectiveDistricts);
    const result=await edits;
    if(result.error)return NextResponse.json({message:'Cannot load listing changes.'},{status:503});
    for(const revision of result.data){
      const live:any=revision.listings,patch=revision.snapshot?.patch;
      if(!patch||live.updated_at!==revision.snapshot.base||Date.parse(live.expires_at)<=Date.now())continue;
      if(effectiveDistricts&&patch.district_id&&!effectiveDistricts.includes(patch.district_id))continue;
      queueRows.push({...live,...patch,id:live.id,revision_id:revision.id,photo_position:revision.snapshot.photo?.position,previous:live,created_at:revision.submitted_at});
    }
  }
  const pendingIds=queueRows.map(r=>r.id);
  const media=pendingIds.length?await sb.from('listing_media').select('listing_id').in('listing_id',pendingIds).eq('exif_stripped',true).in('moderation_status',['pending','approved']):{data:[],error:null};
  const firstErr = media.error ||
    tickets.error || settingsRes.error ||
    listingsRes.error ||
    userVerifRes.error ||
    propVerifRes.error ||
    businessRes.error ||
    reportsRes.error ||
    deletionsRes.error;

  if (firstErr) {
    return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to load review queues.' }, { status: 503, headers: NO_STORE });
  }

  return NextResponse.json(
    {
      platform_mode: settingsRes.data?.platform_mode || getPlatformMode(),
      staff_role: user.staff_role,
      assigned_districts: user.assigned_districts,
      tickets:tickets.data||[],
      listings: queueRows.map(r=>({...r,photo_count:media.data?.filter(m=>m.listing_id===r.id).length||0})),
      user_verif: userVerifRes.data || [],
      prop_verif: propVerifRes.data || [],
      business: businessRes.data || [],
      reports: reportsRes.data || [],
      deletions: deletionsRes.data || [],
    },
    { headers: NO_STORE }
  );
}
