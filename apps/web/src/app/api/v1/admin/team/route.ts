import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, requireStaff } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Super Admin ONLY: list staff team, assigned districts & granular permissions.
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ['super_admin']);
  if ('response' in auth) return auth.response;

  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  const [staffRes, profilesRes, distsRes, permsRes] = await Promise.all([
    sb.from('staff_accounts').select('id, profile_id, staff_role, mfa_enabled, active, granted_at, revoked_at').order('granted_at', { ascending: true }),
    sb.from('profiles').select('id, display_name, phone_e164, email'),
    sb.from('admin_districts').select('staff_id, district_id, valid_until'),
    sb.from('admin_permissions').select('staff_id, permission, valid_until'),
  ]);

  if (staffRes.error) {
    return NextResponse.json({ error: 'DB_ERROR', message: staffRes.error.message }, { status: 500, headers: NO_STORE });
  }

  const profileMap = new Map((profilesRes.data || []).map((p) => [p.id, p]));
  const team = (staffRes.data || []).map((s) => {
    const p = profileMap.get(s.profile_id);
    return {
      ...s,
      display_name: p?.display_name || 'Staff',
      phone_e164: p?.phone_e164 || '',
      email: p?.email || null,
      districts: (distsRes.data || []).filter((d) => d.staff_id === s.id).map((d) => d.district_id),
      permissions: (permsRes.data || []).filter((pm) => pm.staff_id === s.id).map((pm) => pm.permission),
    };
  });

  return NextResponse.json({ team }, { headers: NO_STORE });
}

// Super Admin ONLY: toggle district assignment or permission on a staff account.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }
  const auth = await requireStaff(req, ['super_admin']);
  if ('response' in auth) return auth.response;

  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  let body: { action?: string; staff_id?: string; district_id?: string; permission?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  if (!body.staff_id) {
    return NextResponse.json({ error: 'MISSING_STAFF_ID' }, { status: 422, headers: NO_STORE });
  }

  if (body.action === 'assign_district' && body.district_id) {
    await sb
      .from('admin_districts')
      .upsert({ staff_id: body.staff_id, district_id: body.district_id, assigned_by: auth.user.staff_id }, { onConflict: 'staff_id,district_id' });
    await sb.from('audit_logs').insert({
      actor_profile_id: auth.user.id,
      actor_staff_id: auth.user.staff_id,
      action: 'staff.assign_district',
      object_type: 'staff_account',
      object_id: body.staff_id,
      district_id: body.district_id,
    });
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  if (body.action === 'remove_district' && body.district_id) {
    await sb.from('admin_districts').delete().eq('staff_id', body.staff_id).eq('district_id', body.district_id);
    await sb.from('audit_logs').insert({
      actor_profile_id: auth.user.id,
      actor_staff_id: auth.user.staff_id,
      action: 'staff.remove_district',
      object_type: 'staff_account',
      object_id: body.staff_id,
      district_id: body.district_id,
    });
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  if (body.action === 'grant_permission' && body.permission) {
    await sb
      .from('admin_permissions')
      .upsert({ staff_id: body.staff_id, permission: body.permission, granted_by: auth.user.staff_id }, { onConflict: 'staff_id,permission' });
    await sb.from('audit_logs').insert({
      actor_profile_id: auth.user.id,
      actor_staff_id: auth.user.staff_id,
      action: 'staff.grant_permission',
      object_type: 'staff_account',
      object_id: body.staff_id,
      new_values: { permission: body.permission },
    });
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  return NextResponse.json({ error: 'INVALID_ACTION' }, { status: 422, headers: NO_STORE });
}
