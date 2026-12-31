import { localSandbox, sandbox } from './sandbox';
// Auth, session, RBAC, rate-limiting & Turnstile helper for Property Book.
// Keeps secrets strictly server-side. Uses publishable-key client for sign-in,
// SameSite=Lax cookies on the website, and origin checks on cookie mutations.
import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { normalizeSriLankanPhone, type Locale } from '@property-book/contracts';
import { getSupabaseUrl, createServerAdminSupabaseClient } from './supabase';

export const ACCESS_COOKIE = 'pb_access_token';
export const REFRESH_COOKIE = 'pb_refresh_token';
// Legacy constants kept only for cleanup; each staff portal now uses its own isolated cookies.
export const STAFF_ACCESS_COOKIE = 'pb_staff_access_token';
export const STAFF_REFRESH_COOKIE = 'pb_staff_refresh_token';

export type StaffRole = 'super_admin' | 'central_admin' | 'area_admin' | 'support' | 'finance';
export type StaffPortal = StaffRole;

export const ALL_STAFF_PORTALS: StaffPortal[] = ['super_admin', 'central_admin', 'area_admin', 'support', 'finance'];

export const PORTAL_COOKIES: Record<StaffPortal, { access: string; refresh: string }> = {
  super_admin: { access: 'pb_sa_access', refresh: 'pb_sa_refresh' },
  central_admin: { access: 'pb_ca_access', refresh: 'pb_ca_refresh' },
  area_admin: { access: 'pb_aa_access', refresh: 'pb_aa_refresh' },
  support: { access: 'pb_sup_access', refresh: 'pb_sup_refresh' },
  finance: { access: 'pb_fin_access', refresh: 'pb_fin_refresh' },
};

export function isValidStaffPortal(raw: string | null | undefined): raw is StaffPortal {
  return typeof raw === 'string' && ALL_STAFF_PORTALS.includes(raw as StaffPortal);
}

export function getRequestedPortal(req: NextRequest): StaffPortal | null {
  const fromHeader = req.headers.get('x-pb-portal')?.trim();
  if (isValidStaffPortal(fromHeader)) return fromHeader;
  const fromQuery = req.nextUrl.searchParams.get('portal')?.trim();
  if (isValidStaffPortal(fromQuery)) return fromQuery;
  return null;
}

export const ALL_STAFF_PERMISSIONS = [
  { id: 'listings.review', label: 'Review listings' },
  { id: 'verification.user', label: 'User verification (blue)' },
  { id: 'verification.property', label: 'Property verification (green)' },
  { id: 'business.review', label: 'Business enrollment review' },
  { id: 'reports.manage', label: 'Abuse reports & safety' },
] as const;

export function getPortalForStaffRole(role: StaffRole): StaffPortal {
  return role;
}

export function getPortalHomePath(role: StaffRole): string {
  switch (role) {
    case 'super_admin':
      return '/super-admin';
    case 'central_admin':
      return '/central-admin';
    case 'area_admin':
      return '/area-admin';
    case 'support':
      return '/support';
    case 'finance':
      return '/finance';
  }
}

export function getPortalLoginPath(portal: StaffPortal): string {
  return `${getPortalHomePath(portal)}/login`;
}

export function doesRoleMatchPortal(role: StaffRole, portal: StaffPortal): boolean {
  return role === portal;
}

// Role hierarchy:
// - super_admin creates & controls central_admin, area_admin, support, finance
// - central_admin creates & controls area_admin, support, finance (never super_admin or central_admin)
export function getManageableStaffRoles(actorRole: StaffRole | null | undefined): StaffRole[] {
  if (actorRole === 'super_admin') return ['central_admin', 'area_admin', 'support', 'finance'];
  if (actorRole === 'central_admin') return ['area_admin', 'support', 'finance'];
  return [];
}

export function canManageStaffRole(actorRole: StaffRole | null | undefined, targetRole: StaffRole): boolean {
  return getManageableStaffRoles(actorRole).includes(targetRole);
}

export function getDefaultPermissionsForRole(role: StaffRole): string[] {
  switch (role) {
    case 'super_admin':
      return ['*'];
    case 'central_admin':
    case 'area_admin':
      return ['listings.review', 'verification.user', 'verification.property', 'business.review', 'reports.manage'];
    case 'support':
      return ['reports.manage'];
    case 'finance':
      return [];
  }
}

export interface AuthUser {
  id: string;
  public_slug: string;
  full_name: string;
  display_name: string;
  phone_e164: string;
  phone_verified: boolean;
  email: string | null;
  preferred_language: Locale;
  advertiser_category: 'owner' | 'agent' | 'developer' | 'company';
  user_verification_status: string;
  business_status: string;
  verified: boolean;
  business: boolean;
  staff_role: 'super_admin' | 'central_admin' | 'area_admin' | 'support' | 'finance' | null;
  staff_id: string | null;
  staff_mfa_enabled: boolean;
  assigned_districts: string[];
  admin_permissions: string[];
  contact_visibility: { call: boolean; whatsapp: boolean };
  notification_prefs: { transactional: boolean; alerts: boolean; marketing: boolean };
}

export function phoneToAuthEmail(e164: string): string {
  const digits = e164.replace(/[^\d]/g, '');
  return `p_${digits}@auth.propertybook.lk`;
}

export function isHttpsRequest(req: NextRequest): boolean {
  if(process.env.NODE_ENV==='production'&&process.env.PB_TEST_ENVIRONMENT!=='true')return true;
  const proto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (proto) return proto === 'https';
  return req.nextUrl.protocol === 'https:';
}

// SameSite=Lax for the website (prevents cross-site cookie CSRF).
export function setSessionCookies(
  res: NextResponse,
  req: NextRequest,
  accessToken: string,
  refreshToken: string
): void {
  const secure = isHttpsRequest(req);
  const common = {
    httpOnly: true,
    path: '/',
    secure,
    sameSite: 'lax' as const,
  };
  res.cookies.set(ACCESS_COOKIE, accessToken, { ...common, maxAge: 60 * 60 }); // 1 hour
  res.cookies.set(REFRESH_COOKIE, refreshToken, { ...common, maxAge: 60 * 60 * 24 * 14 }); // 14 days
}

export function clearSessionCookies(res: NextResponse, req: NextRequest): void {
  const secure = isHttpsRequest(req);
  const common = {
    httpOnly: true,
    path: '/',
    secure,
    sameSite: 'lax' as const,
    maxAge: 0,
  };
  res.cookies.set(ACCESS_COOKIE, '', common);
  res.cookies.set(REFRESH_COOKIE, '', common);
}

export function setStaffSessionCookies(
  res: NextResponse,
  req: NextRequest,
  accessToken: string,
  refreshToken: string,
  portal: StaffPortal
): void {
  const secure = isHttpsRequest(req);
  const common = {
    httpOnly: true,
    path: '/',
    secure,
    sameSite: 'lax' as const,
  };
  const pair = PORTAL_COOKIES[portal];
  res.cookies.set(pair.access, accessToken, { ...common, maxAge: 60 * 60 }); // 1 hour
  res.cookies.set(pair.refresh, refreshToken, { ...common, maxAge: 60 * 60 * 24 * 7 }); // 7 days
}

export function clearStaffSessionCookies(res: NextResponse, req: NextRequest, portal: StaffPortal): void {
  const secure = isHttpsRequest(req);
  const common = {
    httpOnly: true,
    path: '/',
    secure,
    sameSite: 'lax' as const,
    maxAge: 0,
  };
  const pair = PORTAL_COOKIES[portal];
  res.cookies.set(pair.access, '', common);
  res.cookies.set(pair.refresh, '', common);
}

export function assertOriginSafeForCookieMutation(req: NextRequest): boolean {
  const authHeader = req.headers.get('authorization');
  if (authHeader?.toLowerCase().startsWith('bearer ')) return true;

  const origin = req.headers.get('origin');
  if(process.env.NODE_ENV==='production'&&process.env.PB_TEST_ENVIRONMENT!=='true'){
    try{
      const site=new URL(process.env.NEXT_PUBLIC_SITE_URL||'');
      return site.protocol==='https:' && origin===site.origin;
    }catch{return false}
  }
  if (!origin) return req.headers.get('x-requested-with')==='PropertyBook';
  const expectedHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim();
  if (!expectedHost) return false;
  try {
    return new URL(origin).host === expectedHost;
  } catch {
    return false;
  }
}

export function extractBearerOrCookieToken(req: NextRequest): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.get('authorization');
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    return { token: token || null, viaCookie: false };
  }
  const cookieToken = req.cookies.get(ACCESS_COOKIE)?.value?.trim();
  return { token: cookieToken || null, viaCookie: Boolean(cookieToken) };
}

export function extractStaffToken(
  req: NextRequest,
  portal?: StaffPortal | null
): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.get('authorization');
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    return { token: token || null, viaCookie: false };
  }
  const targetPortal = portal ?? getRequestedPortal(req);
  if (!targetPortal) {
    // Strictly refuse cookie fallback across portals.
    return { token: null, viaCookie: false };
  }
  const cookieToken = req.cookies.get(PORTAL_COOKIES[targetPortal].access)?.value?.trim();
  return { token: cookieToken || null, viaCookie: Boolean(cookieToken) };
}

export function isSafeNextPath(raw: string | null | undefined): string {
  if (!raw) return '/profile';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) return '/profile';
  return trimmed;
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  return null;
}

export function buildPublicSlug(name: string): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'user';
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

export function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip')?.trim() || 'local';
}

// Sliding-window in-memory rate limiter for dev/single-node; swap to Redis/Upstash in multi-instance prod.
const rateMap = new Map<string, { count: number; resetAt: number }>();

export async function checkRateLimit(key: string, maxRequests: number, windowMs: number): Promise<{ allowed: boolean; retryAfterSec: number }> {
  if(process.env.NODE_ENV==='production'&&process.env.PB_TEST_ENVIRONMENT!=='true'){
    const secret=process.env.SESSION_SECRET;
    const db=createServerAdminSupabaseClient();
    const unavailable={allowed:false,retryAfterSec:60};
    if(!db||!secret||secret.length<32)return unavailable;
    try{
      const p_key=crypto.createHmac('sha256',secret).update('rate-limit:'+key).digest('hex');
      const {data,error}=await db.rpc('consume_request_limit',{p_key,p_max:maxRequests,p_ms:windowMs});
      if(error||!Number.isInteger(data)||data<0)return unavailable;
      return {allowed:data===0,retryAfterSec:data};
    }catch{return unavailable}
  }
  const now = Date.now();
  const entry = rateMap.get(key);
  if (!entry || entry.resetAt <= now) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= maxRequests) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

// Cloudflare Turnstile verification (passes in local dev when TURNSTILE_SECRET_KEY is not configured).
export async function verifyTurnstileToken(token: string | null | undefined, ip: string): Promise<{ ok: boolean; reason?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    if(process.env.NODE_ENV==='production'&&process.env.PB_TEST_ENVIRONMENT!=='true')return {ok:false,reason:'TURNSTILE_NOT_CONFIGURED'};
    return { ok: true, reason: 'TURNSTILE_DEV_BYPASS' };
  }
  if (!token) {
    return { ok: false, reason: 'TURNSTILE_REQUIRED' };
  }
  try {
    const form = new URLSearchParams({ secret, response: token, remoteip: ip });
    if(token.length>2048)return {ok:false,reason:'TURNSTILE_FAILED'};
      const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        signal:AbortSignal.timeout(8000),
      method: 'POST',
      body: form,
    });
    const data = (await res.json()) as { success?: boolean;hostname?:string };
      if(!res.ok||data.success!==true)return {ok:false,reason:'TURNSTILE_FAILED'};
      if(process.env.NODE_ENV==='production'&&process.env.PB_TEST_ENVIRONMENT!=='true'){
        const expected=new URL(process.env.NEXT_PUBLIC_SITE_URL||'');
        if(expected.protocol!=='https:'||data.hostname!==expected.hostname)return {ok:false,reason:'TURNSTILE_HOST_MISMATCH'};
      }
    return { ok: Boolean(data.success), reason: data.success ? undefined : 'TURNSTILE_FAILED' };
  } catch {
    return { ok: false, reason: 'TURNSTILE_UNAVAILABLE' };
  }
}

export async function resolveAuthUserFromProfile(
  sbAdmin: NonNullable<ReturnType<typeof createServerAdminSupabaseClient>>,
  authUserId: string
): Promise<AuthUser | null> {
  const { data: profile, error } = await sbAdmin
    .from('profiles')
    .select(
      'id, public_slug, full_name, display_name, phone_e164, phone_verified_at, email, preferred_language, advertiser_category, account_state, user_verification_status, user_verified_until, business_status, contact_visibility, notification_prefs'
    )
    .eq('auth_user_id', authUserId)
    .maybeSingle();

  if (error || !profile || profile.account_state !== 'active') return null;

  let staffRole: AuthUser['staff_role'] = null;
  let staffId: string | null = null;
  let staffMfaEnabled = false;
  let assignedDistricts: string[] = [];
  let adminPermissions: string[] = [];

  const { data: staff } = await sbAdmin
    .from('staff_accounts')
    .select('id, staff_role, mfa_enabled, active, revoked_at')
    .eq('profile_id', profile.id)
    .maybeSingle();

  if (staff && (!staff.active || staff.revoked_at)) return null;
  if (staff) {
    staffRole = staff.staff_role as AuthUser['staff_role'];
    staffId = staff.id;
    staffMfaEnabled = Boolean(staff.mfa_enabled);
    const [{ data: dists }, { data: perms }] = await Promise.all([
      sbAdmin.from('admin_districts').select('district_id, valid_until').eq('staff_id', staff.id),
      sbAdmin.from('admin_permissions').select('permission, valid_until').eq('staff_id', staff.id),
    ]);
    assignedDistricts = (dists || [])
      .filter((d) => !d.valid_until || new Date(d.valid_until).getTime() > Date.now())
      .map((d) => d.district_id);
    adminPermissions = (perms || [])
      .filter((p) => !p.valid_until || new Date(p.valid_until).getTime() > Date.now())
      .map((p) => p.permission);
  }

  const verified =
    profile.user_verification_status === 'verified' &&
    (!profile.user_verified_until || new Date(profile.user_verified_until).getTime() > Date.now());

  return {
    id: profile.id,
    public_slug: profile.public_slug,
    full_name: profile.full_name,
    display_name: profile.display_name,
    phone_e164: profile.phone_e164 || '',
    phone_verified: Boolean(profile.phone_verified_at),
    email: profile.email || null,
    preferred_language: (['en', 'si', 'ta'].includes(profile.preferred_language)
      ? profile.preferred_language
      : 'en') as Locale,
    advertiser_category: profile.advertiser_category as AuthUser['advertiser_category'],
    user_verification_status: profile.user_verification_status,
    business_status: profile.business_status,
    verified,
    business: profile.business_status === 'approved',
    staff_role: staffRole,
    staff_id: staffId,
    staff_mfa_enabled: staffMfaEnabled,
    assigned_districts: assignedDistricts,
    admin_permissions: adminPermissions,
    contact_visibility: {
      call: profile.contact_visibility?.call !== false,
      whatsapp: profile.contact_visibility?.whatsapp !== false,
    },
    notification_prefs: {
      transactional: true,
      alerts: profile.notification_prefs?.alerts === true,
      marketing: profile.notification_prefs?.marketing === true,
    },
  };
}

// Customer-side session check ONLY. Never returns staff accounts on the customer portal.
export async function getAuthenticatedUser(req: NextRequest): Promise<AuthUser | null> {
  const { token } = extractBearerOrCookieToken(req);
  if (!token) return null;
  if (localSandbox(req)) {
    const session = sandbox.sessions.get(token);
    return session && session.expires > Date.now() ? session.user : null;
  }

  const sbAdmin = createServerAdminSupabaseClient();
  if (!sbAdmin) return null;

  const { data, error } = await sbAdmin.auth.getUser(token);
  if (error || !data?.user?.id) return null;

  const user = await resolveAuthUserFromProfile(sbAdmin, data.user.id);
  if (data.user.app_metadata.pb_sandbox_customer===true&&process.env.PB_DEMO_LOGIN!=='true') return null;
  if (!user || user.staff_role) return null;
  return user;
}

// Staff-side session check ONLY, strictly scoped to a single portal's isolated cookie.
// Never accepts customer cookies or another portal's cookie.
// Temporary public test policy. Disabling demo mode restores normal MFA enforcement.
export function passwordOnlyStaffTest(){
  return process.env.PB_DEMO_LOGIN==='true' &&
    getSupabaseUrl()?.replace(/\/$/,'')==='https://splilaiowqucsdmdvdld.supabase.co';
}

export async function getAuthenticatedStaff(req: NextRequest, portal?: StaffPortal | null): Promise<AuthUser | null> {
  const targetPortal = portal ?? getRequestedPortal(req);
  const { token, viaCookie } = extractStaffToken(req, targetPortal);
  if(localSandbox(req)){
    const session=token && sandbox.staff.get(token);
    return session && session.expires>Date.now() && session.user.staff_role===targetPortal ? session.user:null;
  }
  if (!token) return null;

  const sbAdmin = createServerAdminSupabaseClient();
  if (!sbAdmin) return null;

  const { data, error } = await sbAdmin.auth.getUser(token);
  if (error || !data?.user?.id) return null;

  const user = await resolveAuthUserFromProfile(sbAdmin, data.user.id);
  if (!user || !user.staff_role) return null;
  if(passwordOnlyStaffTest()){
    // Only accept password-authenticated Supabase sessions, including refreshed ones.
    try {
      const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());
      if(!claims.amr?.some((entry:{method:string})=>entry.method==='password'))return null;
    }catch{return null}
  }else if(user.staff_mfa_enabled||process.env.REQUIRE_STAFF_MFA==='true'||process.env.NODE_ENV==='production'&&process.env.PB_TEST_ENVIRONMENT!=='true'){
    // Supabase getUser has already authenticated this exact token.
    try{if(JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).aal!=='aal2')return null;user.staff_mfa_enabled=true}catch{return null}
  }
  if (targetPortal && user.staff_role !== targetPortal) return null;
  if (viaCookie && !targetPortal) return null;
  return user;
}

export async function isStaffProfileId(
  sbAdmin: NonNullable<ReturnType<typeof createServerAdminSupabaseClient>>,
  profileId: string
): Promise<boolean> {
  const { data } = await sbAdmin
    .from('staff_accounts')
    .select('id')
    .eq('profile_id', profileId)
    .maybeSingle();
  return Boolean(data?.id);
}

export async function isStaffPhone(
  sbAdmin: NonNullable<ReturnType<typeof createServerAdminSupabaseClient>>,
  phoneE164: string
): Promise<boolean> {
  const { data: profile } = await sbAdmin
    .from('profiles')
    .select('id')
    .eq('phone_e164', phoneE164)
    .maybeSingle();
  if (!profile?.id) return false;
  return isStaffProfileId(sbAdmin, profile.id);
}

// Phase 1 security guards: requireUser (customer) & requireStaff (isolated staff session)
export async function requireUser(req: NextRequest): Promise<{ user: AuthUser } | { response: NextResponse }> {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return {
      response: NextResponse.json(
        { error: 'AUTH_REQUIRED', message: 'Please sign in to continue.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  return { user };
}

export function hasStaffPermission(user: AuthUser, permission: string): boolean {
  if (!user.staff_role) return false;
  if (user.staff_role === 'super_admin') return true;
  if (user.admin_permissions.includes('*')) return true;
  return user.admin_permissions.includes(permission);
}

export async function requireStaff(
  req: NextRequest,
  allowedRoles?: Array<NonNullable<AuthUser['staff_role']>>,
  requiredPermission?: string,
  explicitPortal?: StaffPortal | null
): Promise<{ user: AuthUser } | { response: NextResponse }> {
  const portal = explicitPortal ?? getRequestedPortal(req);
  const user = await getAuthenticatedStaff(req, portal);
  if (!user) {
    return {
      response: NextResponse.json(
        { error: 'STAFF_AUTH_REQUIRED', message: 'Please sign in through your assigned portal.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  if (!user.staff_role) {
    return {
      response: NextResponse.json(
        { error: 'FORBIDDEN', message: 'Staff access required.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  if (portal && user.staff_role !== portal) {
    return {
      response: NextResponse.json(
        { error: 'PORTAL_MISMATCH', message: 'This session does not match the requested portal.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  if (allowedRoles && !allowedRoles.includes(user.staff_role)) {
    return {
      response: NextResponse.json(
        { error: 'FORBIDDEN', message: 'Insufficient staff role for this action.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  if (requiredPermission && !hasStaffPermission(user, requiredPermission)) {
    return {
      response: NextResponse.json(
        { error: 'PERMISSION_DENIED', message: `Missing permission: ${requiredPermission}` },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  // Enforce MFA in production once staff enroll TOTP
  if (!passwordOnlyStaffTest() && process.env.REQUIRE_STAFF_MFA === 'true' && !user.staff_mfa_enabled) {
    return {
      response: NextResponse.json(
        { error: 'MFA_REQUIRED', message: 'Staff MFA verification is required.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      ),
    };
  }
  return { user };
}

// Record active device session in user_sessions (hash token only — never store raw token!)
export async function recordUserSession(params: {
  profileId: string;
  refreshToken: string;
  req: NextRequest;
}): Promise<void> {
  const sb = createServerAdminSupabaseClient();
  if (!sb) return;
  const tokenHash = crypto.createHash('sha256').update(params.refreshToken).digest('hex');
  const ua = (params.req.headers.get('user-agent') || 'Browser').slice(0, 80);
  const expiresAt = new Date(Date.now() + 14 * 86400_000).toISOString();
  await sb
    .from('user_sessions')
    .insert({
      profile_id: params.profileId,
      token_hash: tokenHash,
      device_label: ua,
      platform: 'web',
      expires_at: expiresAt,
    })
    .then(() => undefined, () => undefined);
}

// Parse a login identifier: Sri Lankan mobile number (mapped to internal email) OR real email (for staff)
export function resolveLoginIdentifierToEmail(identifier: string): { email: string; phoneE164: string | null } | null {
  const raw = (identifier || '').trim();
  if (!raw) return null;
  if (raw.includes('@')) {
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
    return validEmail ? { email: raw.toLowerCase(), phoneE164: null } : null;
  }
  const norm = normalizeSriLankanPhone(raw);
  if (!norm.valid) return null;
  return { email: phoneToAuthEmail(norm.e164), phoneE164: norm.e164 };
}
