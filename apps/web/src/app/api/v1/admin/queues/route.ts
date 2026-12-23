import { NextRequest, NextResponse } from 'next/server';
import { createServerAdminSupabaseClient, getPlatformMode } from '@/lib/supabase';
import { IN_MEMORY_QUEUES } from '@/lib/in-memory-store';

export async function GET(req: NextRequest) {
  const district = req.nextUrl.searchParams.get('district') || 'all';
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    const matchDistrict = <T extends { district_id?: string | null; assigned_district_id?: string | null }>(rows: T[]) =>
      district === 'all' ? rows : rows.filter((r) => (r.district_id ?? r.assigned_district_id) === district);
    return NextResponse.json(
      {
        platform_mode: getPlatformMode(),
        listings: matchDistrict(IN_MEMORY_QUEUES.listings),
        user_verif: matchDistrict(IN_MEMORY_QUEUES.user_verif),
        prop_verif: matchDistrict(IN_MEMORY_QUEUES.prop_verif),
        business: matchDistrict(IN_MEMORY_QUEUES.business),
        reports: matchDistrict(IN_MEMORY_QUEUES.reports),
        deletions: IN_MEMORY_QUEUES.deletions,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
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

  if (district !== 'all') {
    pendingListingsQ = pendingListingsQ.eq('district_id', district);
    userVerifQ = userVerifQ.eq('assigned_district_id', district);
    propVerifQ = propVerifQ.eq('district_id', district);
    businessQ = businessQ.eq('district_id', district);
    reportsQ = reportsQ.eq('district_id', district);
  }

  const [settingsRes, listingsRes, userVerifRes, propVerifRes, businessRes, reportsRes, deletionsRes] = await Promise.all([
    sb.from('platform_settings').select('platform_mode, config_version').eq('id', 1).maybeSingle(),
    pendingListingsQ.limit(50),
    userVerifQ.limit(50),
    propVerifQ.limit(50),
    businessQ.limit(50),
    reportsQ.limit(50),
    deletionsQ.limit(50),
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
    return NextResponse.json({ error: 'DB_ERROR', message: firstErr.message }, { status: 503 });
  }

  return NextResponse.json(
    {
      platform_mode: settingsRes.data?.platform_mode || getPlatformMode(),
      listings: listingsRes.data || [],
      user_verif: userVerifRes.data || [],
      prop_verif: propVerifRes.data || [],
      business: businessRes.data || [],
      reports: reportsRes.data || [],
      deletions: deletionsRes.data || [],
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
