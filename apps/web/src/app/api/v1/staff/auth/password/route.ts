import { NextRequest, NextResponse } from 'next/server';
import {
  assertOriginSafeForCookieMutation,
  requireStaff,
  validatePasswordStrength,
} from '@/lib/auth';
import { isDevAccountsEnabled } from '@/lib/dev-accounts';
import { createPublicSupabaseClient, createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Staff self-service password change.
// Verifies current password against the actual Supabase Auth email (never phoneToAuthEmail).
// In dev mode only (when authenticated via /dev-accounts), allows setting a known password directly.
export async function PATCH(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  const auth = await requireStaff(req);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  let body: { current_password?: string; new_password?: string; dev_set_password?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const currentPassword = String(body.current_password || '');
  const newPassword = String(body.new_password || '');
  const allowDevSet = Boolean(body.dev_set_password && isDevAccountsEnabled());

  if (!allowDevSet && !currentPassword) {
    return NextResponse.json({ error: 'CURRENT_PASSWORD_REQUIRED', message: 'Enter your current password.' }, { status: 422, headers: NO_STORE });
  }
  const pwErr = validatePasswordStrength(newPassword);
  if (pwErr) {
    return NextResponse.json({ error: 'WEAK_PASSWORD', message: pwErr }, { status: 422, headers: NO_STORE });
  }
  if (!allowDevSet && currentPassword === newPassword) {
    return NextResponse.json({ error: 'SAME_PASSWORD', message: 'New password must be different from current password.' }, { status: 422, headers: NO_STORE });
  }

  const sbPublic = createPublicSupabaseClient();
  const sbAdmin = createServerAdminSupabaseClient();
  if (!sbPublic || !sbAdmin) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const { data: profile } = await sbAdmin.from('profiles').select('auth_user_id').eq('id', user.id).maybeSingle();
  if (!profile?.auth_user_id) {
    return NextResponse.json({ error: 'ACCOUNT_UNAVAILABLE' }, { status: 404, headers: NO_STORE });
  }

  if (!allowDevSet) {
    const { data: authLookup } = await sbAdmin.auth.admin.getUserById(profile.auth_user_id);
    const authEmail = authLookup?.user?.email;
    if (!authEmail) {
      return NextResponse.json({ error: 'AUTH_IDENTIFIER_MISSING' }, { status: 400, headers: NO_STORE });
    }

    const { error: verifyErr } = await sbPublic.auth.signInWithPassword({
      email: authEmail,
      password: currentPassword,
    });
    if (verifyErr) {
      return NextResponse.json({ error: 'WRONG_CURRENT_PASSWORD', message: 'Current password is incorrect.' }, { status: 401, headers: NO_STORE });
    }
  }

  const { error: updErr } = await sbAdmin.auth.admin.updateUserById(profile.auth_user_id, {
    password: newPassword,
    email_confirm: true,
  });
  if (updErr) {
    return NextResponse.json({ error: 'PASSWORD_UPDATE_FAILED', message: updErr.message || 'Could not update password.' }, { status: 500, headers: NO_STORE });
  }
  await sbAdmin
    .from('profiles')
    .update({ email_verified_at: new Date().toISOString() })
    .eq('id', user.id)
    .is('email_verified_at', null);

  await sbAdmin.from('audit_logs').insert({
    actor_profile_id: user.id,
    actor_staff_id: user.staff_id,
    action: allowDevSet ? 'staff.password_set_dev' : 'staff.password_changed',
    object_type: 'staff_account',
    object_id: user.staff_id,
  });

  return NextResponse.json({ ok: true, message: 'Staff password updated.' }, { headers: NO_STORE });
}
