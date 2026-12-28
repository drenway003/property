import { localSandbox, sandbox, testCustomer } from '@/lib/sandbox';
import { ACCESS_COOKIE } from '@/lib/auth';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { normalizeSriLankanPhone } from '@property-book/contracts';
import {
  verifyTurnstileToken,getClientIp,checkRateLimit,assertOriginSafeForCookieMutation,
  buildPublicSlug,
  getAuthenticatedUser,
  isStaffProfileId,
  phoneToAuthEmail,
  recordUserSession,
  resolveAuthUserFromProfile,
  setSessionCookies,
} from '@/lib/auth';
import { consumeOtp, type OtpPurpose } from '@/lib/otp';
import { createPublicSupabaseClient, createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };
const VALID_PURPOSES = new Set<OtpPurpose>(['login', 'signup', 'delete_account', 'verify_phone']);

export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  let body: {
    phone?: string;
    code?: string;turnstile_token?:string;
    purpose?: string;
    full_name?: string;
    email?: string;
    language?: string;
    consent_terms?: boolean;
    consent_marketing?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const norm = normalizeSriLankanPhone(String(body.phone || ''));
  const code = String(body.code || '').trim();
  const purpose: OtpPurpose = VALID_PURPOSES.has(body.purpose as OtpPurpose)
    ? (body.purpose as OtpPurpose)
    : 'login';

  if (!norm.valid || !/^\d{6}$/.test(code)) {
    return NextResponse.json(
      { error: 'INVALID_CODE', message: 'Invalid or expired verification code.' },
      { status: 400, headers: NO_STORE }
    );
  }

  const ip=getClientIp(req);
  if(!(await checkRateLimit('otp-verify:'+ip,40,600000)).allowed)return NextResponse.json({message:'Try again later.'},{status:429,headers:NO_STORE});
  if(!(await verifyTurnstileToken(body.turnstile_token,ip)).ok)return NextResponse.json({message:'Complete the security check.'},{status:403,headers:NO_STORE});
  const consumed = consumeOtp(norm.e164, purpose, code);
  if (!consumed.ok) {
    return NextResponse.json(
      { error: consumed.error, message: consumed.message },
      { status: consumed.error === 'TOO_MANY_ATTEMPTS' ? 429 : 400, headers: NO_STORE }
    );
  }

  if (localSandbox(req) && (purpose === 'signup' || purpose === 'login')) {
    let user = sandbox.users.get(norm.e164);
    if (purpose === 'signup' && !user && body.consent_terms === true && typeof body.full_name === 'string' && body.full_name.trim().length >= 2) {
      user = testCustomer(norm.e164, body.full_name.trim(), body.language);
      user.notification_prefs.marketing = body.consent_marketing === true;
      user.email = body.email || null;
      sandbox.users.set(norm.e164, user);
    }
    if (!user || sandbox.blocked.has(user.id)) return NextResponse.json({message:'Create a test account first or check your details.'},{status:400,headers:NO_STORE});
    const key = crypto.randomUUID();
    sandbox.sessions.set(key, {id:crypto.randomUUID(),user, expires: Date.now() + 3600000});
    const res = NextResponse.json({user, sandbox:true},{headers:NO_STORE});
    res.cookies.set(ACCESS_COOKIE,key,{httpOnly:true,sameSite:'lax',path:'/',maxAge:3600});
    return res;
  }
  const sbAdmin = createServerAdminSupabaseClient();
  const sbPublic = createPublicSupabaseClient();

  if (!sbAdmin || !sbPublic) {
    return NextResponse.json(
      { error: 'SUPABASE_NOT_CONFIGURED', message: 'Authentication service is not configured.' },
      { status: 503, headers: NO_STORE }
    );
  }

  // Purpose: verify_phone for an already signed-in user
  if (purpose === 'verify_phone') {
    const user = await getAuthenticatedUser(req);
    if (user && user.phone_e164 === norm.e164) {
      await sbAdmin
        .from('profiles')
        .update({ phone_verified_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', user.id);
    }
    return NextResponse.json({ ok: true, phone_verified: true }, { headers: NO_STORE });
  }

  const authEmail = phoneToAuthEmail(norm.e164);

  // Purpose: signup — create auth user + profile (with phone_verified_at) + consent records, then sign in
  if (purpose === 'signup') {
    const fullName = String(body.full_name || '').trim();
    const lang = ['en', 'si', 'ta'].includes(String(body.language)) ? String(body.language) : 'en';
    const optionalEmail = String(body.email || '').trim().toLowerCase() || null;

    if (fullName.length < 2) {
      return NextResponse.json({ error: 'INVALID_NAME', message: 'Enter your full name.' }, { status: 422, headers: NO_STORE });
    }
    if (!body.consent_terms) {
      return NextResponse.json({ error: 'CONSENT_REQUIRED', message: 'Please accept the Terms and Privacy Notice.' }, { status: 422, headers: NO_STORE });
    }

    const { data: existing } = await sbAdmin
      .from('profiles')
      .select('id, auth_user_id, account_state')
      .eq('phone_e164', norm.e164)
      .maybeSingle();

    if (existing && (existing.account_state!=='active'||await isStaffProfileId(sbAdmin, existing.id))) {
      return NextResponse.json(
        { error: 'ACCOUNT_UNAVAILABLE', message: 'This number cannot be registered through customer signup.' },
        { status: 403, headers: NO_STORE }
      );
    }

    let authUserId = existing?.auth_user_id || null;

    if (!existing) {
      const randomPassword = crypto.randomBytes(24).toString('base64url');
      const { data: created, error: createErr } = await sbAdmin.auth.admin.createUser({
        email: authEmail,
        password: randomPassword,
        email_confirm: true,
        user_metadata: { full_name: fullName, phone_e164: norm.e164 },
      });

      if (createErr || !created.user) {
        return NextResponse.json(
          { error: 'SIGNUP_FAILED', message: 'Could not create account. Please try again.' },
          { status: 500, headers: NO_STORE }
        );
      }

      authUserId = created.user.id;
      const nowIso = new Date().toISOString();
      const { data: profile, error: profErr } = await sbAdmin
        .from('profiles')
        .insert({
          auth_user_id: authUserId,
          public_slug: buildPublicSlug(fullName),
          full_name: fullName,
          display_name: fullName,
          phone_e164: norm.e164,
          phone_verified_at: nowIso,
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
        await sbAdmin.auth.admin.deleteUser(authUserId).catch(() => undefined);
        return NextResponse.json(
          { error: 'SIGNUP_FAILED', message: 'Could not create profile. Please try again.' },
          { status: 500, headers: NO_STORE }
        );
      }

      const policyVersion = process.env.POLICY_VERSION || 'v1.0-draft';
      await sbAdmin.from('consent_records').insert([
        { profile_id: profile.id, consent_type: 'terms', policy_version: policyVersion, granted: true, source: 'web' },
        { profile_id: profile.id, consent_type: 'privacy', policy_version: policyVersion, granted: true, source: 'web' },
        { profile_id: profile.id, consent_type: 'marketing', policy_version: policyVersion, granted: Boolean(body.consent_marketing), source: 'web' },
      ]);
    } else {
      await sbAdmin
        .from('profiles')
        .update({ phone_verified_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', existing.id);
    }

    // Issue real Supabase session via magiclink token_hash (no password exposed)
    const { data: linkData, error: linkErr } = await sbAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: authEmail,
    });
    if (linkErr || !linkData?.properties?.hashed_token || !authUserId) {
      return NextResponse.json({ message: 'Unable to start the session. Please sign in.' }, { status: 503, headers: NO_STORE });
    }

    const { data: sessionData, error: sessErr } = await sbPublic.auth.verifyOtp({
      token_hash: linkData.properties.hashed_token,
      type: 'magiclink',
    });

    const user = await resolveAuthUserFromProfile(sbAdmin, authUserId);
    if (!sessErr && sessionData.session && sessionData.session.user.id===authUserId && user && !user.staff_role) {
      await recordUserSession({ profileId: user.id, refreshToken: sessionData.session.refresh_token, req });
      const res = NextResponse.json(
        { ok: true, phone_verified: true, user },
        { status: 201, headers: NO_STORE }
      );
      setSessionCookies(res, req, sessionData.session.access_token, sessionData.session.refresh_token);
      return res;
    }

    return NextResponse.json({ message: 'Could not start session. Sign in again.' }, { status: 503, headers: NO_STORE });
  }

  // Purpose: login — verify existing phone profile & issue real Supabase session
  const { data: profile } = await sbAdmin
    .from('profiles')
    .select('id, auth_user_id, account_state')
    .eq('phone_e164', norm.e164)
    .maybeSingle();

  if (!profile || !profile.auth_user_id || profile.account_state !== 'active') {
    return NextResponse.json(
      { error: 'ACCOUNT_NOT_FOUND', message: 'No active account found for this number. Create an account to continue.' },
      { status: 404, headers: NO_STORE }
    );
  }

  // Strictly block staff/admin accounts from authenticating through customer OTP.
  if (await isStaffProfileId(sbAdmin, profile.id)) {
    return NextResponse.json(
      { error: 'ACCOUNT_NOT_FOUND', message: 'No active account found for this number. Create an account to continue.' },
      { status: 404, headers: NO_STORE }
    );
  }

  await sbAdmin
    .from('profiles')
    .update({ phone_verified_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', profile.id);

  const linked = await sbAdmin.auth.admin.getUserById(profile.auth_user_id);
  if (!linked.data.user?.email) return NextResponse.json({error:'ACCOUNT_UNAVAILABLE'}, {status:403,headers:NO_STORE});
  const { data: linkData, error: linkErr } = await sbAdmin.auth.admin.generateLink({
    type: 'magiclink',
    email: linked.data.user.email,
  });

  if (linkErr || !linkData?.properties?.hashed_token) {
    return NextResponse.json(
      { error: 'SESSION_FAILED', message: 'Could not start session. Please try again.' },
      { status: 500, headers: NO_STORE }
    );
  }

  const { data: sessionData, error: sessErr } = await sbPublic.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: 'magiclink',
  });

  if (sessErr || !sessionData.session || sessionData.session.user.id !== profile.auth_user_id) {
    return NextResponse.json(
      { error: 'SESSION_FAILED', message: 'Could not verify session. Please try again.' },
      { status: 500, headers: NO_STORE }
    );
  }

  const user = await resolveAuthUserFromProfile(sbAdmin, profile.auth_user_id);
  if (!user || user.staff_role) {
    return NextResponse.json(
      { error: 'ACCOUNT_UNAVAILABLE', message: 'This account cannot sign in right now.' },
      { status: 403, headers: NO_STORE }
    );
  }

  await recordUserSession({ profileId: user.id, refreshToken: sessionData.session.refresh_token, req });
  const res = NextResponse.json(
    { ok: true, phone_verified: true, user },
    { headers: NO_STORE }
  );
  setSessionCookies(res, req, sessionData.session.access_token, sessionData.session.refresh_token);
  return res;
}
