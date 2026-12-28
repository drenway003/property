import {localSandbox} from '@/lib/sandbox';
import {testTeam} from '@/lib/test-team';
import { NextRequest, NextResponse } from 'next/server';
import { normalizeSriLankanPhone } from '@property-book/contracts';
import {
  ALL_STAFF_PERMISSIONS,
  assertOriginSafeForCookieMutation,
  buildPublicSlug,
  canManageStaffRole,
  getDefaultPermissionsForRole,
  getManageableStaffRoles,
  requireStaff,
  validatePasswordStrength,
  type StaffRole,
} from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };
const VALID_PERMISSIONS = new Set<string>(ALL_STAFF_PERMISSIONS.map((p) => p.id));

// Super Admin & Central Admin: list staff team strictly isolated from customer profiles.
// - super_admin can view all staff and manage central_admin, area_admin, support, finance.
// - central_admin can view all staff and manage area_admin, support, finance only.
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ['super_admin', 'central_admin']);
  if ('response' in auth) return auth.response;
  const actor = auth.user;
  if(localSandbox(req))return testTeam(req,actor);

  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  const { data: staffRows, error: staffErr } = await sb
    .from('staff_accounts')
    .select('id, profile_id, staff_role, mfa_enabled, active, granted_by, granted_at, revoked_at')
    .order('granted_at', { ascending: true });

  if (staffErr) {
    return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 500, headers: NO_STORE });
  }

  const staffProfileIds = (staffRows || []).map((s) => s.profile_id);
  const [profilesRes, distsRes, permsRes, districtCatalogRes] = await Promise.all([
    staffProfileIds.length > 0
      ? sb.from('profiles').select('id, auth_user_id, display_name, full_name, phone_e164, email, preferred_language').in('id', staffProfileIds)
      : Promise.resolve({ data: [], error: null }),
    sb.from('admin_districts').select('staff_id, district_id, valid_until'),
    sb.from('admin_permissions').select('staff_id, permission, valid_until'),
    sb.from('districts').select('id, name_en, enabled').order('launch_order', { ascending: true }),
  ]);

  const profileMap = new Map((profilesRes.data || []).map((p) => [p.id, p]));
  const authEmailMap = new Map<string, string>();
  const authConfirmedMap = new Map<string, boolean>();
  const authSignInMap = new Map<string, string | null>();
  await Promise.all(
    (profilesRes.data || []).map(async (p) => {
      if (!p.auth_user_id) return;
      const { data: lookup } = await sb.auth.admin.getUserById(p.auth_user_id);
      if (lookup?.user?.email) authEmailMap.set(p.id, lookup.user.email);
      if (lookup?.user) {
        authConfirmedMap.set(p.id, Boolean(lookup.user.email_confirmed_at));
        authSignInMap.set(p.id, lookup.user.last_sign_in_at || null);
      }
    })
  );
  const manageableRoles = getManageableStaffRoles(actor.staff_role);

  const team = (staffRows || []).map((s) => {
    const p = profileMap.get(s.profile_id);
    const role = s.staff_role as StaffRole;
    const isSelf = s.id === actor.staff_id;
    return {
      ...s,
      display_name: p?.display_name || p?.full_name || 'Staff',
      phone_e164: p?.phone_e164 || '',
      email: p?.email || null,
      auth_email: authEmailMap.get(s.profile_id) || null,
      auth_email_confirmed: authConfirmedMap.get(s.profile_id) ?? false,
      last_sign_in_at: authSignInMap.get(s.profile_id) || null,
      preferred_language: p?.preferred_language || 'en',
      districts: (distsRes.data || []).filter((d) => d.staff_id === s.id).map((d) => d.district_id),
      permissions: (permsRes.data || []).filter((pm) => pm.staff_id === s.id).map((pm) => pm.permission),
      is_self: isSelf,
      can_manage: !isSelf && canManageStaffRole(actor.staff_role, role),
    };
  });

  return NextResponse.json(
    {
      team,
      manageable_roles: manageableRoles,
      available_districts: (districtCatalogRes.data || []).filter((d) => d.enabled),
      available_permissions: ALL_STAFF_PERMISSIONS,
    },
    { headers: NO_STORE }
  );
}

// Super Admin & Central Admin: create and control staff accounts with strict hierarchy checks.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }
  const auth = await requireStaff(req, ['super_admin', 'central_admin']);
  if ('response' in auth) return auth.response;
  const actor = auth.user;
  if(localSandbox(req))return testTeam(req,actor);

  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  let body: {
    action?: string;
    staff_id?: string;
    staff_role?: string;
    district_id?: string;
    districts?: string[];
    permission?: string;
    permissions?: string[];
    full_name?: string;
    email?: string;
    phone?: string;
    password?: string;
    new_password?: string;
    language?: string;
    reason?: string;
  };
  try {
    body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const action = String(body.action || '').trim();
  const reason = String(body.reason || '').trim().slice(0, 300) || null;

  // -------------------------------------------------------------------------
  // CREATE STAFF ACCOUNT (Super Admin: central/area/support/finance; Central Admin: area/support/finance)
  // -------------------------------------------------------------------------
  if (action === 'create_staff') {
    const fullName = String(body.full_name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const rawPhone = String(body.phone || '').trim();
    const password = String(body.password || '');
    const targetRole = String(body.staff_role || '').trim() as StaffRole;
    const lang = ['en', 'si', 'ta'].includes(String(body.language)) ? String(body.language) : 'en';

    if (fullName.length < 2 || fullName.length > 100) {
      return NextResponse.json({ error: 'INVALID_NAME', message: 'Enter staff member full name (2–100 characters).' }, { status: 422, headers: NO_STORE });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'INVALID_EMAIL', message: 'Enter a valid staff email address.' }, { status: 422, headers: NO_STORE });
    }
    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
      return NextResponse.json({ error: 'WEAK_PASSWORD', message: pwErr }, { status: 422, headers: NO_STORE });
    }
    if (!canManageStaffRole(actor.staff_role, targetRole)) {
      return NextResponse.json(
        { error: 'ROLE_FORBIDDEN', message: `Your role (${actor.staff_role}) cannot create ${targetRole} accounts.` },
        { status: 403, headers: NO_STORE }
      );
    }

    let phoneE164: string | null = null;
    if (rawPhone) {
      const norm = normalizeSriLankanPhone(rawPhone);
      if (!norm.valid) {
        return NextResponse.json({ error: 'INVALID_PHONE', message: 'Enter a valid Sri Lankan mobile number or leave blank.' }, { status: 422, headers: NO_STORE });
      }
      phoneE164 = norm.e164;
      const { data: existingPhone } = await sb.from('profiles').select('id').eq('phone_e164', phoneE164).maybeSingle();
      if (existingPhone) {
        return NextResponse.json({ error: 'PHONE_IN_USE', message: 'That mobile number is already assigned to another account.' }, { status: 409, headers: NO_STORE });
      }
    }

    const { data: existingEmail } = await sb.from('profiles').select('id').eq('email', email).maybeSingle();
    if (existingEmail) {
      return NextResponse.json({ error: 'EMAIL_IN_USE', message: 'That email is already registered.' }, { status: 409, headers: NO_STORE });
    }

    // Validate requested districts against active catalog
    const requestedDistricts = Array.isArray(body.districts) ? body.districts.map((d) => String(d).trim()).filter(Boolean) : [];
    const { data: validDists } = await sb.from('districts').select('id').eq('enabled', true);
    const validDistrictSet = new Set((validDists || []).map((d) => d.id));
    const safeDistricts = [...new Set(requestedDistricts.filter((d) => validDistrictSet.has(d)))];

    if (targetRole === 'area_admin' && safeDistricts.length === 0) {
      return NextResponse.json(
        { error: 'DISTRICT_REQUIRED', message: 'Assign at least one active district for an Area Admin.' },
        { status: 422, headers: NO_STORE }
      );
    }

    // Validate permissions (fall back to role defaults if none supplied)
    const rawPerms = Array.isArray(body.permissions) ? body.permissions.map((p) => String(p).trim()).filter(Boolean) : null;
    const safePermissions =
      rawPerms !== null
        ? [...new Set(rawPerms.filter((p) => VALID_PERMISSIONS.has(p)))]
        : getDefaultPermissionsForRole(targetRole);

    // 1. Create Supabase Auth user (staff login uses real email + password)
    const { data: createdAuth, error: authErr } = await sb.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
        app_metadata: { pb_staff_setup: true },
      user_metadata: {
        full_name: fullName,
        account_kind: 'staff',
        staff_role: targetRole,
        created_by_staff_id: actor.staff_id,
      },
    });
    if (authErr || !createdAuth?.user?.id) {
      return NextResponse.json(
        { error: 'AUTH_CREATE_FAILED', message: authErr?.message || 'Could not create staff login.' },
        { status: 400, headers: NO_STORE }
      );
    }
    const authUserId = createdAuth.user.id;

    // 2. Create isolated staff profile
    const { data: profile, error: profErr } = await sb
      .from('profiles')
      .insert({
        auth_user_id: authUserId,
        public_slug: buildPublicSlug(`staff-${fullName}`),
        full_name: fullName,
        display_name: fullName,
        phone_e164: phoneE164,
        email,
        email_verified_at: new Date().toISOString(),
        preferred_language: lang,
        advertiser_category: 'company',
        account_state: 'active',
        user_verification_status: 'verified',
        business_status: 'none',
      })
      .select('id')
      .single();

    if (profErr || !profile?.id) {
      await sb.auth.admin.deleteUser(authUserId).catch(() => undefined);
      return NextResponse.json(
        { error: 'PROFILE_CREATE_FAILED', message: 'Could not create staff profile.' },
        { status: 500, headers: NO_STORE }
      );
    }

    // 3. Create staff_accounts row
    const { data: staffRow, error: staffInsertErr } = await sb
      .from('staff_accounts')
      .insert({
        profile_id: profile.id,
        staff_role: targetRole,
        mfa_enabled: false,
        active: true,
        granted_by: actor.staff_id,
      })
      .select('id')
      .single();

    if (staffInsertErr || !staffRow?.id) {
      await sb.from('profiles').delete().eq('id', profile.id).then(() => undefined, () => undefined);
      await sb.auth.admin.deleteUser(authUserId).catch(() => undefined);
      return NextResponse.json(
        { error: 'STAFF_CREATE_FAILED', message: staffInsertErr?.message || 'Could not create staff role record.' },
        { status: 500, headers: NO_STORE }
      );
    }

    async function undoAssignments(){
      const removed = await sb!.from('staff_accounts').delete().eq('id',staffRow!.id);
      if (!removed.error) {
        await sb!.from('profiles').delete().eq('id',profile!.id);
        await sb!.auth.admin.deleteUser(authUserId);
      }
      return NextResponse.json({error:'ASSIGNMENT_FAILED',message:'Staff setup failed. Reload to verify the team.'},{status:503,headers:NO_STORE});
    }
    // 4. Assign districts & permissions
    if (safeDistricts.length > 0) {
      if ((await sb.from('admin_districts').insert(
        safeDistricts.map((district_id) => ({
          staff_id: staffRow.id,
          district_id,
          assigned_by: actor.staff_id,
        }))
      )).error) return undoAssignments();
    }
    if (safePermissions.length > 0) {
      if ((await sb.from('admin_permissions').insert(
        safePermissions.map((permission) => ({
          staff_id: staffRow.id,
          permission,
          granted_by: actor.staff_id,
        }))
      )).error) return undoAssignments();
    }

    // 5. Append-only audit log
    if ((await sb.from('audit_logs').insert({
      actor_profile_id: actor.id,
      actor_staff_id: actor.staff_id,
      action: 'staff.created',
      object_type: 'staff_account',
      object_id: staffRow.id,
      reason,
      new_values: {
        role: targetRole,
        email,
        districts: safeDistricts,
        permissions: safePermissions,
      },
    })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});

    return NextResponse.json(
      {
        ok: true,
        staff_id: staffRow.id,
        email,
        staff_role: targetRole,
        districts: safeDistricts,
        permissions: safePermissions,
      },
      { status: 201, headers: NO_STORE }
    );
  }

  // -------------------------------------------------------------------------
  // ALL REMAINING ACTIONS TARGET AN EXISTING STAFF ACCOUNT
  // -------------------------------------------------------------------------
  const targetStaffId = String(body.staff_id || '').trim();
  if (!targetStaffId) {
    return NextResponse.json({ error: 'MISSING_STAFF_ID', message: 'Missing staff_id.' }, { status: 422, headers: NO_STORE });
  }

  const { data: targetStaff } = await sb
    .from('staff_accounts')
    .select('id, profile_id, staff_role, active, revoked_at')
    .eq('id', targetStaffId)
    .maybeSingle();

  if (!targetStaff) {
    return NextResponse.json({ error: 'NOT_FOUND', message: 'Staff account not found.' }, { status: 404, headers: NO_STORE });
  }

  if (targetStaff.id === actor.staff_id) {
    return NextResponse.json(
      { error: 'SELF_MODIFICATION_FORBIDDEN', message: 'You cannot modify or suspend your own staff account.' },
      { status: 403, headers: NO_STORE }
    );
  }

  const currentRole = targetStaff.staff_role as StaffRole;
  if (!canManageStaffRole(actor.staff_role, currentRole)) {
    return NextResponse.json(
      { error: 'HIERARCHY_FORBIDDEN', message: `Your role (${actor.staff_role}) cannot manage ${currentRole} accounts.` },
      { status: 403, headers: NO_STORE }
    );
  }

  if (action === 'update_role') {
    const nextRole = String(body.staff_role || '').trim() as StaffRole;
    if (!canManageStaffRole(actor.staff_role, nextRole)) {
      return NextResponse.json(
        { error: 'ROLE_FORBIDDEN', message: `Your role (${actor.staff_role}) cannot assign the ${nextRole} role.` },
        { status: 403, headers: NO_STORE }
      );
    }
    const { error } = await sb.from('staff_accounts').update({ staff_role: nextRole }).eq('id', targetStaffId);
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 500, headers: NO_STORE });

    if ((await sb.from('audit_logs').insert({
      actor_profile_id: actor.id,
      actor_staff_id: actor.staff_id,
      action: 'staff.update_role',
      object_type: 'staff_account',
      object_id: targetStaffId,
      reason,
      old_values: { staff_role: currentRole },
      new_values: { staff_role: nextRole },
    })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    return NextResponse.json({ ok: true, staff_role: nextRole }, { headers: NO_STORE });
  }

  if (action === 'assign_district' && body.district_id) {
    const districtId = String(body.district_id).trim();
    const { data: distExists } = await sb.from('districts').select('id').eq('id', districtId).maybeSingle();
    if (!distExists) {
      return NextResponse.json({ error: 'INVALID_DISTRICT', message: 'Unknown district.' }, { status: 422, headers: NO_STORE });
    }
    if ((await sb
      .from('admin_districts')
      .upsert({ staff_id: targetStaffId, district_id: districtId, assigned_by: actor.staff_id }, { onConflict: 'staff_id,district_id' })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    if ((await sb.from('audit_logs').insert({
      actor_profile_id: actor.id,
      actor_staff_id: actor.staff_id,
      action: 'staff.assign_district',
      object_type: 'staff_account',
      object_id: targetStaffId,
      district_id: districtId,
      reason,
    })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  if (action === 'remove_district' && body.district_id) {
    const districtId = String(body.district_id).trim();
    if ((await sb.from('admin_districts').delete().eq('staff_id', targetStaffId).eq('district_id', districtId)).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    if ((await sb.from('audit_logs').insert({
      actor_profile_id: actor.id,
      actor_staff_id: actor.staff_id,
      action: 'staff.remove_district',
      object_type: 'staff_account',
      object_id: targetStaffId,
      district_id: districtId,
      reason,
    })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  if (action === 'grant_permission' && body.permission) {
    const permission = String(body.permission).trim();
    if (!VALID_PERMISSIONS.has(permission)) {
      return NextResponse.json({ error: 'INVALID_PERMISSION', message: 'Unknown permission.' }, { status: 422, headers: NO_STORE });
    }
    if ((await sb
      .from('admin_permissions')
      .upsert({ staff_id: targetStaffId, permission, granted_by: actor.staff_id }, { onConflict: 'staff_id,permission' })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    if ((await sb.from('audit_logs').insert({
      actor_profile_id: actor.id,
      actor_staff_id: actor.staff_id,
      action: 'staff.grant_permission',
      object_type: 'staff_account',
      object_id: targetStaffId,
      reason,
      new_values: { permission },
    })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  if (action === 'revoke_permission' && body.permission) {
    const permission = String(body.permission).trim();
    if ((await sb.from('admin_permissions').delete().eq('staff_id', targetStaffId).eq('permission', permission)).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    if ((await sb.from('audit_logs').insert({
      actor_profile_id: actor.id,
      actor_staff_id: actor.staff_id,
      action: 'staff.revoke_permission',
      object_type: 'staff_account',
      object_id: targetStaffId,
      reason,
      old_values: { permission },
    })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  if (action === 'suspend_staff') {
    const nowIso = new Date().toISOString();
    if ((await sb.from('staff_accounts').update({ active: false, revoked_at: nowIso }).eq('id', targetStaffId)).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    if ((await sb.from('user_sessions').update({ revoked_at: nowIso }).eq('profile_id', targetStaff.profile_id).is('revoked_at', null)).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    if ((await sb.from('audit_logs').insert({
      actor_profile_id: actor.id,
      actor_staff_id: actor.staff_id,
      action: 'staff.suspended',
      object_type: 'staff_account',
      object_id: targetStaffId,
      reason,
    })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    return NextResponse.json({ ok: true, active: false }, { headers: NO_STORE });
  }

  if (action === 'reactivate_staff') {
    if ((await sb.from('staff_accounts').update({ active: true, revoked_at: null }).eq('id', targetStaffId)).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    if ((await sb.from('audit_logs').insert({
      actor_profile_id: actor.id,
      actor_staff_id: actor.staff_id,
      action: 'staff.reactivated',
      object_type: 'staff_account',
      object_id: targetStaffId,
      reason,
    })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    return NextResponse.json({ ok: true, active: true }, { headers: NO_STORE });
  }

  if (action === 'revoke_sessions') {
    const nowIso = new Date().toISOString();
    if ((await sb.from('user_sessions').update({ revoked_at: nowIso }).eq('profile_id', targetStaff.profile_id).is('revoked_at', null)).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    if ((await sb.from('audit_logs').insert({
      actor_profile_id: actor.id,
      actor_staff_id: actor.staff_id,
      action: 'staff.sessions_revoked',
      object_type: 'staff_account',
      object_id: targetStaffId,
      reason,
    })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  if (action === 'reset_password') {
    const newPassword = String(body.new_password || '');
    const pwErr = validatePasswordStrength(newPassword);
    if (pwErr) {
      return NextResponse.json({ error: 'WEAK_PASSWORD', message: pwErr }, { status: 422, headers: NO_STORE });
    }
    const { data: prof } = await sb.from('profiles').select('auth_user_id').eq('id', targetStaff.profile_id).maybeSingle();
    if (!prof?.auth_user_id) {
      return NextResponse.json({ error: 'AUTH_USER_NOT_FOUND', message: 'Linked login not found.' }, { status: 404, headers: NO_STORE });
    }
    const { error: updErr } = await sb.auth.admin.updateUserById(prof.auth_user_id, {
      password: newPassword,
      email_confirm: true,
    });
    if (updErr) {
      return NextResponse.json({ error: 'PASSWORD_RESET_FAILED', message: 'Unable to reset password.' }, { status: 500, headers: NO_STORE });
    }
    if ((await sb
      .from('user_sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('profile_id', targetStaff.profile_id)
      .is('revoked_at', null)).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    if ((await sb.from('audit_logs').insert({
      actor_profile_id: actor.id,
      actor_staff_id: actor.staff_id,
      action: 'staff.password_reset',
      object_type: 'staff_account',
      object_id: targetStaffId,
      reason,
    })).error) return NextResponse.json({ error: 'STAFF_WRITE_FAILED', message: 'A staff update failed. Reload and check the account before retrying.' }, {status:503,headers:NO_STORE});
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  return NextResponse.json({ error: 'INVALID_ACTION' }, { status: 422, headers: NO_STORE });
}
