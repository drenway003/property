import { NextRequest, NextResponse } from 'next/server';
import {
  assertOriginSafeForCookieMutation,
  phoneToAuthEmail,
  requireUser,
  validatePasswordStrength,
} from '@/lib/auth';
import { createPublicSupabaseClient, createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Self-service password change from Settings page.
// Requires active session + current password verification + strong new password.
export async function PATCH(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  const auth = await requireUser(req);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  let body: { current_password?: string; new_password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const currentPassword = String(body.current_password || '');
  const newPassword = String(body.new_password || '');

  if (!currentPassword) {
    return NextResponse.json({ error: 'CURRENT_PASSWORD_REQUIRED', message: 'Enter your current password.' }, { status: 422, headers: NO_STORE });
  }
  const pwErr = validatePasswordStrength(newPassword);
  if (pwErr) {
    return NextResponse.json({ error: 'WEAK_PASSWORD', message: pwErr }, { status: 422, headers: NO_STORE });
  }
  if (currentPassword === newPassword) {
    return NextResponse.json({ error: 'SAME_PASSWORD', message: 'New password must be different from current password.' }, { status: 422, headers: NO_STORE });
  }

  const sbPublic = createPublicSupabaseClient();
  const sbAdmin = createServerAdminSupabaseClient();
  if (!sbPublic || !sbAdmin) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const { data: profile } = await sbAdmin.from('profiles').select('auth_user_id, phone_e164, email').eq('id', user.id).maybeSingle();
  if (!profile?.auth_user_id) {
    return NextResponse.json({ error: 'ACCOUNT_UNAVAILABLE' }, { status: 404, headers: NO_STORE });
  }

  // Verify current password using publishable-key client (try internal phone email first, then real staff email)
  const loginEmail = profile.phone_e164 ? phoneToAuthEmail(profile.phone_e164) : profile.email;
  if (!loginEmail) {
    return NextResponse.json({ error: 'AUTH_IDENTIFIER_MISSING' }, { status: 400, headers: NO_STORE });
  }

  const { error: verifyErr } = await sbPublic.auth.signInWithPassword({
    email: loginEmail,
    password: currentPassword,
  });
  if (verifyErr) {
    return NextResponse.json({ error: 'WRONG_CURRENT_PASSWORD', message: 'Current password is incorrect.' }, { status: 401, headers: NO_STORE });
  }

  const { error: updErr } = await sbAdmin.auth.admin.updateUserById(profile.auth_user_id, {
    password: newPassword,
  });
  if (updErr) {
    return NextResponse.json({ error: 'PASSWORD_UPDATE_FAILED', message: 'Could not update password.' }, { status: 500, headers: NO_STORE });
  }

  await sbAdmin.from('audit_logs').insert({
    actor_profile_id: user.id,
    action: 'account.password_changed',
    object_type: 'profile',
    object_id: user.id,
  });

  return NextResponse.json({ ok: true, message: 'Password updated.' }, { headers: NO_STORE });
}
