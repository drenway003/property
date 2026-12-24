import { NextRequest, NextResponse } from 'next/server';
import { normalizeSriLankanPhone } from '@property-book/contracts';
import {
  assertOriginSafeForCookieMutation,
  buildPublicSlug,
  checkRateLimit,
  getClientIp,
  phoneToAuthEmail,
  recordUserSession,
  resolveAuthUserFromProfile,
  setSessionCookies,
  validatePasswordStrength,
  verifyTurnstileToken,
} from '@/lib/auth';
import { createPublicSupabaseClient, createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Neutral signup error to prevent account enumeration.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  const ip = getClientIp(req);
  if (!checkRateLimit(`signup:ip:${ip}`, 10, 60 * 60_000).allowed) {
    return NextResponse.json({ error: 'RATE_LIMITED', message: 'Too many signup attempts. Please try again later.' }, { status: 429, headers: NO_STORE });
  }

  let body: {
    full_name?: string;
    phone?: string;
    email?: string;
    password?: string;
    language?: string;
    consent_terms?: boolean;
    consent_marketing?: boolean;
    turnstile_token?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const turnstile = await verifyTurnstileToken(body.turnstile_token, ip);
  if (!turnstile.ok) {
    return NextResponse.json({ error: 'BOT_CHECK_FAILED', message: 'Verification failed. Please try again.' }, { status: 403, headers: NO_STORE });
  }

  const fullName = String(body.full_name || '').trim();
  const norm = normalizeSriLankanPhone(String(body.phone || ''));
  const lang = ['en', 'si', 'ta'].includes(String(body.language || 'en')) ? String(body.language) : 'en';
  const optionalEmail = String(body.email || '').trim().toLowerCase() || null;
  const password = String(body.password || '');

  if (fullName.length < 2) {
    return NextResponse.json({ error: 'INVALID_NAME', message: 'Enter your full name.' }, { status: 422, headers: NO_STORE });
  }
  if (!norm.valid) {
    return NextResponse.json({ error: 'INVALID_PHONE', message: 'Enter a valid Sri Lankan mobile number (e.g. 077 123 4567).' }, { status: 422, headers: NO_STORE });
  }
  if (!body.consent_terms) {
    return NextResponse.json({ error: 'CONSENT_REQUIRED', message: 'Please accept the Terms and Privacy Notice.' }, { status: 422, headers: NO_STORE });
  }
  const pwErr = validatePasswordStrength(password);
  if (pwErr) {
    return NextResponse.json({ error: 'WEAK_PASSWORD', message: pwErr }, { status: 422, headers: NO_STORE });
  }

  const sbAdmin = createServerAdminSupabaseClient();
  const sbPublic = createPublicSupabaseClient();
  if (!sbAdmin || !sbPublic) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const authEmail = phoneToAuthEmail(norm.e164);

  // Check duplicate without enumerating whether the phone exists
  const { data: existing } = await sbAdmin.from('profiles').select('id').eq('phone_e164', norm.e164).maybeSingle();
  if (existing) {
    return NextResponse.json(
      { ok: true, message: 'If this mobile number is eligible, you can sign in or verify via OTP.' },
      { status: 202, headers: NO_STORE }
    );
  }

  const { data: created, error: createErr } = await sbAdmin.auth.admin.createUser({
    email: authEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, phone_e164: norm.e164 },
  });

  if (createErr || !created.user) {
    return NextResponse.json(
      { ok: true, message: 'If this mobile number is eligible, you can sign in or verify via OTP.' },
      { status: 202, headers: NO_STORE }
    );
  }

  const { data: profile, error: profErr } = await sbAdmin
    .from('profiles')
    .insert({
      auth_user_id: created.user.id,
      public_slug: buildPublicSlug(fullName),
      full_name: fullName,
      display_name: fullName,
      phone_e164: norm.e164,
      email: optionalEmail,
      preferred_language: lang,
      notification_prefs: {
        transactional: true,
        alerts: false,
        marketing: Boolean(body.consent_marketing),
      },
    })
    .select('id')
    .single();

  if (profErr || !profile) {
    await sbAdmin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
    return NextResponse.json({ error: 'SIGNUP_FAILED', message: 'Could not create account. Please try again.' }, { status: 500, headers: NO_STORE });
  }

  const policyVersion = process.env.POLICY_VERSION || 'v1.0-draft';
  await sbAdmin.from('consent_records').insert([
    { profile_id: profile.id, consent_type: 'terms', policy_version: policyVersion, granted: true, source: 'web' },
    { profile_id: profile.id, consent_type: 'privacy', policy_version: policyVersion, granted: true, source: 'web' },
    { profile_id: profile.id, consent_type: 'marketing', policy_version: policyVersion, granted: Boolean(body.consent_marketing), source: 'web' },
  ]);

  const { data: signInData } = await sbPublic.auth.signInWithPassword({ email: authEmail, password });
  const user = await resolveAuthUserFromProfile(sbAdmin, created.user.id);

  if (signInData.session && user) {
    await recordUserSession({ profileId: user.id, refreshToken: signInData.session.refresh_token, req });
    const res = NextResponse.json({ user, access_token: signInData.session.access_token }, { status: 201, headers: NO_STORE });
    setSessionCookies(res, req, signInData.session.access_token, signInData.session.refresh_token);
    return res;
  }

  return NextResponse.json({ user }, { status: 201, headers: NO_STORE });
}
