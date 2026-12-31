import {localReviewer} from '@/lib/test-team';
import {localSandbox,sandbox} from '@/lib/sandbox';
import {testCustomer} from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import {
  assertOriginSafeForCookieMutation,
  checkRateLimit,
  passwordOnlyStaffTest,
  doesRoleMatchPortal,
  getClientIp,
  getPortalHomePath,
  recordUserSession,
  resolveAuthUserFromProfile,
  setStaffSessionCookies,
  verifyTurnstileToken,
  type StaffPortal,
} from '@/lib/auth';
import { createPublicSupabaseClient, createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };
const VALID_PORTALS = new Set<StaffPortal>(['super_admin', 'central_admin', 'area_admin', 'support', 'finance']);

// Dedicated staff & admin login endpoint.
// Strictly isolated from customer auth: sets pb_staff_* cookies only,
// verifies an active staff_accounts record, and enforces portal role match.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  const ip = getClientIp(req);
  const ipLimit = (await checkRateLimit(`staff-login:ip:${ip}`, 12, 15 * 60_000));
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: `Too many sign-in attempts. Try again in ${ipLimit.retryAfterSec}s.` },
      { status: 429, headers: NO_STORE }
    );
  }

  let body: { setupId?:string; totp?:string;email?: string; password?: string; portal?: string; turnstile_token?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const turnstile = await verifyTurnstileToken(body.turnstile_token, ip);
  if (!turnstile.ok) {
    return NextResponse.json({ error: 'BOT_CHECK_FAILED', message: 'Verification failed. Please try again.' }, { status: 403, headers: NO_STORE });
  }

  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const portal = String(body.portal || '').trim() as StaffPortal;

  if (!VALID_PORTALS.has(portal)) {
    return NextResponse.json({ error: 'INVALID_PORTAL', message: 'Invalid staff portal.' }, { status: 400, headers: NO_STORE });
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
    return NextResponse.json(
      { error: 'INVALID_CREDENTIALS', message: 'Enter a valid staff email and password.' },
      { status: 401, headers: NO_STORE }
    );
  }

  const idLimit = (await checkRateLimit(`staff-login:id:${email}`, 8, 15 * 60_000));
  if (!idLimit.allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Too many attempts for this staff account. Please wait and try again.' },
      { status: 429, headers: NO_STORE }
    );
  }

  if(localSandbox(req)){
    const root=portal==='super_admin'&&email==='reviewer@example.test'&&process.env.PB_LOCAL_REVIEW_PASSWORD&&password===process.env.PB_LOCAL_REVIEW_PASSWORD;
    const user=root?testCustomer('', 'Local test reviewer'):localReviewer(email,password,portal);
    if(!user)
      return NextResponse.json({message:'Local test reviewer credentials required.'},{status:401,headers:NO_STORE});

    const localCode=process.env.PB_LOCAL_STAFF_CODE;
    if(localCode&&(!/^[0-9]{8}$/.test(localCode)||body.totp!==localCode))
      return NextResponse.json({error:'LOCAL_CODE_REQUIRED',message:'Enter the eight-digit local test code.'},{status:403,headers:NO_STORE});
    user.staff_id=user.id;
    user.staff_role=portal;
    user.email=email;
    const key=crypto.randomUUID();
    sandbox.staff.set(key,{user,expires:Date.now()+3600000});
    const response=NextResponse.json({user,portal,redirect_to:getPortalHomePath(portal)},{headers:NO_STORE});
    setStaffSessionCookies(response,req,key,crypto.randomUUID(),portal);
    return response;
  }
  const sbPublic = createPublicSupabaseClient();
  const sbAdmin = createServerAdminSupabaseClient();
  if (!sbPublic || !sbAdmin) {
    return NextResponse.json(
      { error: 'SUPABASE_NOT_CONFIGURED', message: 'Authentication service unavailable.' },
      { status: 503, headers: NO_STORE }
    );
  }

  // Resolve all candidate Auth emails for this staff email (handles legacy synthetic auth emails
  // like p_94770000001@auth.propertybook.lk and duplicate dev emails like finance@propertybook.lk).
  const candidateEmails: string[] = [];
  const { data: matchedProfiles } = await sbAdmin
    .from('profiles')
    .select('id, auth_user_id, email')
    .ilike('email', email);

  const exactProfiles = (matchedProfiles || []).filter(
    (p) => (p.email || '').trim().toLowerCase() === email
  );

  if (exactProfiles.length > 0) {
    const profileIds = exactProfiles.map((p) => p.id);
    const { data: staffRows } = await sbAdmin
      .from('staff_accounts')
      .select('profile_id, staff_role, active, revoked_at')
      .in('profile_id', profileIds);

    const activeMatches = (staffRows || []).filter((s) => s.active && !s.revoked_at);
    // Prioritize rows whose staff_role matches the requested portal.
    activeMatches.sort((a, b) => (a.staff_role === portal ? -1 : b.staff_role === portal ? 1 : 0));

    for (const s of activeMatches) {
      const prof = exactProfiles.find((p) => p.id === s.profile_id);
      if (!prof?.auth_user_id) continue;
      const { data: authLookup } = await sbAdmin.auth.admin.getUserById(prof.auth_user_id);
      const linked = authLookup?.user?.email?.toLowerCase();
      if (linked && !candidateEmails.includes(linked)) {
        candidateEmails.push(linked);
      }
    }
  }
  if (!candidateEmails.includes(email)) {
    candidateEmails.push(email);
  }

  let session: { access_token: string; refresh_token: string } | null = null;
  let authUser: { id: string; app_metadata?:Record<string,unknown> } | null = null;
  let sawEmailNotConfirmed = false;
  let sawServiceError = false;
  let sawInvalidApiKey = false;
  for (const candidate of candidateEmails) {
    const attempt = await sbPublic.auth.signInWithPassword({ email: candidate, password });
    if (!attempt.error && attempt.data.session && attempt.data.user) {
      session = attempt.data.session;
      authUser = attempt.data.user;
      break;
    }
    const err = attempt.error as { message?: string; code?: string; status?: number } | null;
    if (err) {
      const msg = String(err.message || '');
      const code = String(err.code || '').toLowerCase();
      const status = Number(err.status || 0);
      if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) {
        sawEmailNotConfirmed = true;
      } else if (/invalid api key|apikey|jwt/i.test(msg)) {
        sawInvalidApiKey = true;
      } else if (status >= 500) {
        sawServiceError = true;
      }
    }
  }

  if (!session || !authUser) {
    if (sawInvalidApiKey || sawServiceError) {
      return NextResponse.json(
        {
          error: 'AUTH_SERVICE_ERROR',
          message: sawInvalidApiKey
            ? 'Authentication service key is invalid. Check SUPABASE_PUBLISHABLE_KEY.'
            : 'Authentication service is temporarily unavailable. Please try again.',
        },
        { status: 503, headers: NO_STORE }
      );
    }
    if (sawEmailNotConfirmed) {
      return NextResponse.json(
        {
          error: 'EMAIL_NOT_CONFIRMED',
          message: 'This staff email is not confirmed in Supabase Auth yet. Confirm it in Auth or reset its password from the admin console.',
        },
        { status: 403, headers: NO_STORE }
      );
    }
    return NextResponse.json(
      { error: 'INVALID_CREDENTIALS', message: 'Invalid staff email or password.' },
      { status: 401, headers: NO_STORE }
    );
  }

  const data = { session, user: authUser };

  const user = await resolveAuthUserFromProfile(sbAdmin, data.user.id);
  if (!user || !user.staff_role) {
    await sbAdmin.auth.admin.signOut(data.session.access_token, 'local').catch(() => undefined);
    return NextResponse.json(
      { error: 'STAFF_ACCESS_DENIED', message: 'This account is not authorized for this portal.' },
      { status: 403, headers: NO_STORE }
    );
  }

  if (!doesRoleMatchPortal(user.staff_role, portal)) {
    await sbAdmin.auth.admin.signOut(data.session.access_token, 'local').catch(() => undefined);
    return NextResponse.json(
      {
        error: 'PORTAL_MISMATCH',
        message: 'This account does not belong to this login portal. Use your assigned portal URL.',
      },
      { status: 403, headers: NO_STORE }
    );
  }

  if(!passwordOnlyStaffTest()){
    const factor=sbPublic.auth.mfa;
    const listed=await factor.listFactors();
    let enrolled=listed.data?.totp.find(f=>f.status==='verified');
    // Only new, explicitly provisioned staff may activate a first factor.
    // Never issue a replacement for a verified or previously enrolled account.
    if(!enrolled && !listed.error && !user.staff_mfa_enabled && authUser.app_metadata?.pb_staff_setup===true){
      if(!body.setupId){
        const setup=await factor.enroll({factorType:'totp',issuer:'Property Book'});
        await sbPublic.auth.signOut({scope:'local'});
        if(!setup.data)return NextResponse.json({message:'Unable to start setup. Contact your administrator.'},{status:409,headers:NO_STORE});
        return NextResponse.json({error:'SETUP_SCAN',setupId:setup.data.id,qr:setup.data.totp.qr_code,
          message:'Scan the QR code privately with your authenticator and enter its six-digit code.'},{status:403,headers:NO_STORE});
      }
      const pending=listed.data?.all.find(f=>f.id===body.setupId&&f.factor_type==='totp'&&f.status==='unverified');
      if(!pending){
        await sbPublic.auth.signOut({scope:'local'});
        return NextResponse.json({error:'SETUP_EXPIRED',message:'Reload to restart setup.'},{status:403,headers:NO_STORE});
      }
      enrolled=pending as NonNullable<typeof listed.data>['totp'][number];
    }
    if(authUser.app_metadata?.pb_staff_setup===true||enrolled||user.staff_mfa_enabled||process.env.REQUIRE_STAFF_MFA==='true'||process.env.NODE_ENV==='production'&&process.env.PB_TEST_ENVIRONMENT!=='true'){
      const verified=enrolled&&/^\d{6}$/.test(body.totp||'')?await factor.challengeAndVerify({factorId:enrolled.id,code:body.totp!}):null;
      if(!verified?.data?.access_token){
        await sbPublic.auth.signOut({scope:'local'});
        return NextResponse.json({error:enrolled?'TOTP_REQUIRED':'MFA_SETUP_REQUIRED',message:enrolled?'Enter a current six-digit authenticator code.':'Staff MFA enrollment is required. Contact your administrator.'},{status:403,headers:NO_STORE});
      }
      data.session=verified.data;user.staff_mfa_enabled=true;
      if(authUser.app_metadata?.pb_staff_setup===true){
        const marked=await sbAdmin.from('staff_accounts').update({mfa_enabled:true}).eq('profile_id',user.id);
        if(!marked.error)await sbAdmin.auth.admin.updateUserById(authUser.id,{app_metadata:{pb_staff_setup:false}});
      }
    }
  }
  await recordUserSession({ profileId: user.id, refreshToken: data.session.refresh_token, req });
  await sbAdmin.from('audit_logs').insert({
    actor_profile_id: user.id,
    actor_staff_id: user.staff_id,
    action: 'staff.login',
    object_type: 'staff_account',
    object_id: user.staff_id,
    new_values: { portal, role: user.staff_role },
  });

  const redirectTo = getPortalHomePath(user.staff_role);
  const res = NextResponse.json(
    {
      user,
      redirect_to: redirectTo,
      portal,
    },
    { headers: NO_STORE }
  );
  setStaffSessionCookies(res, req, data.session.access_token, data.session.refresh_token, portal);
  return res;
}
