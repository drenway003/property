import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, hasStaffPermission, requireStaff } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Unified staff decision endpoint for all moderation & verification queues.
// Enforces role, granular admin_permissions, DB-derived district scope,
// conflict-of-interest checks, and append-only audit_logs.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }
  const auth = await requireStaff(req, ['super_admin', 'central_admin', 'area_admin', 'support']);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  let body: { queue?: string; id?: string; decision?: string; reason?: string; external_method?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const { queue, id, decision } = body;
  const reason = String(body.reason || '').trim().slice(0, 500) || null;
  if (!queue || !id || !decision) {
    return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 422, headers: NO_STORE });
  }

  const isCentralOrSuper = user.staff_role === 'super_admin' || user.staff_role === 'central_admin';

  // 1. Listings queue
  if (queue === 'listings') {
    if (!hasStaffPermission(user, 'listings.review')) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', message: 'Missing permission: listings.review' }, { status: 403, headers: NO_STORE });
    }
    if (!['approve', 'reject', 'request_changes'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const { data: row } = await sb.from('listings').select('id, district_id, owner_profile_id, status').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    if (row.owner_profile_id === user.id) {
      return NextResponse.json({ error: 'SELF_REVIEW_FORBIDDEN', message: 'You cannot review your own listing.' }, { status: 403, headers: NO_STORE });
    }
    if (!isCentralOrSuper && !user.assigned_districts.includes(row.district_id)) {
      return NextResponse.json({ error: 'OUT_OF_DISTRICT_SCOPE' }, { status: 403, headers: NO_STORE });
    }

    const nextStatus = decision === 'approve' ? 'active' : 'rejected';
    const patch: Record<string, unknown> = {
      status: nextStatus,
      rejection_reason: nextStatus === 'rejected' ? reason || 'Changes requested by reviewer.' : null,
      updated_at: new Date().toISOString(),
    };
    if (nextStatus === 'active') {
      patch.published_at = new Date().toISOString();
      patch.confirmed_at = new Date().toISOString();
      patch.expires_at = new Date(Date.now() + 45 * 86400_000).toISOString();
    }
    const { error } = await sb.from('listings').update(patch).eq('id', id);
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });

    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      actor_staff_id: user.staff_id,
      action: `listing.${decision}`,
      object_type: 'listing',
      object_id: id,
      district_id: row.district_id,
      reason,
      old_values: { status: row.status },
      new_values: { status: nextStatus },
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  // 2. User verification (Blue badge — independent of payment)
  if (queue === 'user_verif') {
    if (!hasStaffPermission(user, 'verification.user')) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', message: 'Missing permission: verification.user' }, { status: 403, headers: NO_STORE });
    }
    if (!['verify', 'info_required', 'reject', 'revoke'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const { data: row } = await sb.from('user_verifications').select('id, profile_id, assigned_district_id, status').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    if (row.profile_id === user.id) {
      return NextResponse.json({ error: 'SELF_REVIEW_FORBIDDEN' }, { status: 403, headers: NO_STORE });
    }
    if (!isCentralOrSuper && row.assigned_district_id && !user.assigned_districts.includes(row.assigned_district_id)) {
      return NextResponse.json({ error: 'OUT_OF_DISTRICT_SCOPE' }, { status: 403, headers: NO_STORE });
    }

    const statusMap: Record<string, string> = {
      verify: 'verified',
      info_required: 'info_required',
      reject: 'rejected',
      revoke: 'revoked',
    };
    const nextStatus = statusMap[decision];
    const nowIso = new Date().toISOString();
    const expiresAt = nextStatus === 'verified' ? new Date(Date.now() + 365 * 86400_000).toISOString() : null;

    const { error } = await sb
      .from('user_verifications')
      .update({
        status: nextStatus,
        decision_reason: reason,
        external_method: body.external_method || undefined,
        external_verified_at: nextStatus === 'verified' ? nowIso : null,
        expires_at: expiresAt,
        decided_by_staff: user.staff_id,
        decided_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', id);
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });

    await sb
      .from('profiles')
      .update({
        user_verification_status: nextStatus,
        user_verified_until: expiresAt,
        updated_at: nowIso,
      })
      .eq('id', row.profile_id);

    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      actor_staff_id: user.staff_id,
      action: `user_verification.${decision}`,
      object_type: 'user_verification',
      object_id: id,
      district_id: row.assigned_district_id,
      reason,
      old_values: { status: row.status },
      new_values: { status: nextStatus },
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  // 3. Property verification (Green badge — optional & independent)
  if (queue === 'prop_verif') {
    if (!hasStaffPermission(user, 'verification.property')) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', message: 'Missing permission: verification.property' }, { status: 403, headers: NO_STORE });
    }
    if (!['verify', 'info_required', 'reject', 'revoke'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const { data: row } = await sb.from('property_verifications').select('id, listing_id, requester_profile_id, district_id, status').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    if (row.requester_profile_id === user.id) {
      return NextResponse.json({ error: 'SELF_REVIEW_FORBIDDEN' }, { status: 403, headers: NO_STORE });
    }
    if (!isCentralOrSuper && !user.assigned_districts.includes(row.district_id)) {
      return NextResponse.json({ error: 'OUT_OF_DISTRICT_SCOPE' }, { status: 403, headers: NO_STORE });
    }

    const statusMap: Record<string, string> = {
      verify: 'verified',
      info_required: 'info_required',
      reject: 'rejected',
      revoke: 'revoked',
    };
    const nextStatus = statusMap[decision];
    const nowIso = new Date().toISOString();

    const { error } = await sb
      .from('property_verifications')
      .update({
        status: nextStatus,
        decision_reason: reason,
        decided_by_staff: user.staff_id,
        decided_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', id);
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });

    await sb
      .from('listings')
      .update({
        property_verified: nextStatus === 'verified',
        property_verified_at: nextStatus === 'verified' ? nowIso : null,
        updated_at: nowIso,
      })
      .eq('id', row.listing_id);

    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      actor_staff_id: user.staff_id,
      action: `property_verification.${decision}`,
      object_type: 'property_verification',
      object_id: id,
      district_id: row.district_id,
      reason,
      old_values: { status: row.status },
      new_values: { status: nextStatus },
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  // 4. Business enrollment queue
  if (queue === 'business') {
    if (!hasStaffPermission(user, 'business.review')) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', message: 'Missing permission: business.review' }, { status: 403, headers: NO_STORE });
    }
    if (!['approve', 'info_required', 'reject', 'suspend'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const { data: row } = await sb.from('business_profiles').select('id, owner_profile_id, district_id, status').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    if (!isCentralOrSuper && row.district_id && !user.assigned_districts.includes(row.district_id)) {
      return NextResponse.json({ error: 'OUT_OF_DISTRICT_SCOPE' }, { status: 403, headers: NO_STORE });
    }

    const statusMap: Record<string, string> = {
      approve: 'approved',
      info_required: 'info_required',
      reject: 'rejected',
      suspend: 'suspended',
    };
    const nextStatus = statusMap[decision];
    const nowIso = new Date().toISOString();

    const { error } = await sb
      .from('business_profiles')
      .update({
        status: nextStatus,
        approved_at: nextStatus === 'approved' ? nowIso : null,
        updated_at: nowIso,
      })
      .eq('id', id);
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });

    await sb
      .from('profiles')
      .update({ business_status: nextStatus, updated_at: nowIso })
      .eq('id', row.owner_profile_id);

    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      actor_staff_id: user.staff_id,
      action: `business.${decision}`,
      object_type: 'business_profile',
      object_id: id,
      district_id: row.district_id,
      reason,
      old_values: { status: row.status },
      new_values: { status: nextStatus },
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  // 5. Abuse reports queue
  if (queue === 'reports') {
    if (!hasStaffPermission(user, 'reports.manage')) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', message: 'Missing permission: reports.manage' }, { status: 403, headers: NO_STORE });
    }
    if (!['dismiss', 'uphold'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const nextStatus = decision === 'uphold' ? 'upheld' : 'dismissed';
    const { data: rep } = await sb.from('reports').select('id, district_id, status').eq('id', id).maybeSingle();
    if (!rep) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    if (user.staff_role === 'area_admin' && rep.district_id && !user.assigned_districts.includes(rep.district_id)) {
      return NextResponse.json({ error: 'OUT_OF_DISTRICT_SCOPE' }, { status: 403, headers: NO_STORE });
    }

    const { error } = await sb
      .from('reports')
      .update({ status: nextStatus, resolution_note: reason, reviewed_by_staff: user.staff_id, resolved_at: new Date().toISOString() })
      .eq('id', id);
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });

    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      actor_staff_id: user.staff_id,
      action: `report.${decision}`,
      object_type: 'report',
      object_id: id,
      district_id: rep.district_id,
      reason,
      old_values: { status: rep.status },
      new_values: { status: nextStatus },
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  return NextResponse.json({ error: 'UNSUPPORTED_QUEUE' }, { status: 422, headers: NO_STORE });
}
