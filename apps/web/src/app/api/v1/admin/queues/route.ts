import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { createServerAdminSupabaseClient, getPlatformMode } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Protected with requireStaff(). District scope is derived from staff_accounts + admin_districts,
// NEVER trusted from URL query parameters for area_admin.
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ['super_admin', 'central_admin', 'area_admin', 'support', 'finance']);
  if ('response' in auth) return auth.response;
  const { user } = auth;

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
    .select('id, public_code, title, district_id, status, created_at')
    .eq('status', 'pending_review')
    .order('created_at', { ascending: true });

  let userVerifQ = sb
    .from('user_verifications')
    .select('id, profile_id, assigned_district_id, status, external_method, minimal_note, created_at')
    .order('created_at', { ascending: true });

  let propVerifQ = sb
    .from('property_verifications')
    .select('id, listing_id, district_id, status, evidence_types, minimal_note, created_at')
    .order('created_at', { ascending: true });

  let businessQ = sb
    .from('business_profiles')
    .select('id, trading_name, business_type, registration_no_normalized, district_id, status, created_at')
    .order('created_at', { ascending: true });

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

  const [settingsRes, listingsRes, userVerifRes, propVerifRes, businessRes, reportsRes, deletionsRes] = await Promise.all([
    sb.from('platform_settings').select('platform_mode, config_version').eq('id', 1).maybeSingle(),
    canSeeReviewQueues ? pendingListingsQ.limit(50) : Promise.resolve({ data: [], error: null }),
    canSeeReviewQueues ? userVerifQ.limit(50) : Promise.resolve({ data: [], error: null }),
    canSeeReviewQueues ? propVerifQ.limit(50) : Promise.resolve({ data: [], error: null }),
    canSeeReviewQueues ? businessQ.limit(50) : Promise.resolve({ data: [], error: null }),
    canSeeReports ? reportsQ.limit(50) : Promise.resolve({ data: [], error: null }),
    canSeeDeletions ? deletionsQ.limit(50) : Promise.resolve({ data: [], error: null }),
  ]);

  const firstErr =
    settingsRes.error ||
    listingsRes.error ||
    userVerifRes.error ||
    propVerifRes.error ||
    businessRes.error ||
    reportsRes.error ||
    deletionsRes.error;

  if (firstErr) {
    return NextResponse.json({ error: 'DB_ERROR', message: firstErr.message }, { status: 503, headers: NO_STORE });
  }

  return NextResponse.json(
    {
      platform_mode: settingsRes.data?.platform_mode || getPlatformMode(),
      staff_role: user.staff_role,
      assigned_districts: user.assigned_districts,
      listings: listingsRes.data || [],
      user_verif: userVerifRes.data || [],
      prop_verif: propVerifRes.data || [],
      business: businessRes.data || [],
      reports: reportsRes.data || [],
      deletions: deletionsRes.data || [],
    },
    { headers: NO_STORE }
  );
}
