import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, requireStaff } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Staff moderation & verification decision endpoint (with conflict-of-interest check & audit log).
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }
  const auth = await requireStaff(req, ['super_admin', 'central_admin', 'area_admin', 'support']);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  let body: { queue?: string; id?: string; decision?: string; reason?: string };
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

  if (queue === 'listings') {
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

  if (queue === 'reports') {
    if (!['dismiss', 'uphold'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const nextStatus = decision === 'uphold' ? 'upheld' : 'dismissed';
    const { error } = await sb
      .from('reports')
      .update({ status: nextStatus, resolution_note: reason, resolved_at: new Date().toISOString() })
      .eq('id', id);
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });

    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      action: `report.${decision}`,
      object_type: 'report',
      object_id: id,
      reason,
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  return NextResponse.json({ error: 'UNSUPPORTED_QUEUE' }, { status: 422, headers: NO_STORE });
}
