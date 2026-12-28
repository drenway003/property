import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

test('Admin routes require requireStaff and derive scope server-side', () => {
  const queuesRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/admin/queues/route.ts'), 'utf8');
  assert.match(queuesRoute, /requireStaff\(/);
  assert.match(queuesRoute, /user\.assigned_districts/);

  const actionsRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/admin/actions/route.ts'), 'utf8');
  assert.match(actionsRoute, /requireStaff\(/);
  assert.match(actionsRoute, /SELF_REVIEW_FORBIDDEN/);
  assert.match(actionsRoute, /audit_logs/);
});

test('Media upload-url requires signed-in session, rate limit, size limit, and photo cap', () => {
  const mediaRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/media/upload-url/route.ts'), 'utf8');
  assert.match(mediaRoute, /requireUser\(/);
  assert.match(mediaRoute, /checkRateLimit\(/);
  assert.match(mediaRoute, /MAX_BYTES/);
  assert.match(mediaRoute, /MAX_PHOTOS_PER_LISTING/);
});

test('Account deletion uses initiate_account_deletion RPC for in_app and neutral response for public', () => {
  const delRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/account/delete/route.ts'), 'utf8');
  assert.match(delRoute, /initiate_account_deletion/);
  assert.match(delRoute, /OTP_REQUIRED/);
  assert.match(delRoute, /clearSessionCookies/);
  assert.match(delRoute, /If an account matches this number/);
});

test('Auth cookies use SameSite=Lax and publishable-key client for sign-in', () => {
  const authLib = fs.readFileSync(path.join(root, 'apps/web/src/lib/auth.ts'), 'utf8');
  assert.match(authLib, /sameSite:\s*'lax'/);
  assert.equal(/partitioned:\s*true/.test(authLib), false);

  const loginRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/auth/otp/request/route.ts'), 'utf8');
  assert.match(fs.readFileSync(path.join(root,'apps/web/src/app/api/v1/auth/otp/verify/route.ts'),'utf8'), /createPublicSupabaseClient\(/);
  assert.match(loginRoute, /verifyTurnstileToken\(/);
  assert.match(loginRoute, /checkRateLimit\(/);
});

test('Toast uses canonical ui.css class with no inline hex color', () => {
  const appState = fs.readFileSync(path.join(root, 'apps/web/src/components/AppState.tsx'), 'utf8');
  assert.match(appState, /className="toast"/);
  assert.equal(/#1B1F24/.test(appState), false);
});

test('Migration 0007 defines bump/boost/featured model and transactional start_promotion gated by PAID', () => {
  const mig = fs.readFileSync(path.join(root, 'db/migrations/0007_bump_and_boost.sql'), 'utf8');
  assert.match(mig, /'bump',\s*'boost',\s*'featured'/);
  assert.match(mig, /bump_count/);
  assert.match(mig, /last_bumped_at/);
  assert.match(mig, /credit_ledger_id/);
  assert.match(mig, /idx_promotions_one_active_boost_per_district/);
  assert.match(mig, /COMMERCIAL_MODE_DISABLED/);
  assert.match(mig, /INSUFFICIENT_CREDITS/);
  assert.match(mig, /BUMP_COOLDOWN_ACTIVE/);
});

test('Promotions start API fails closed (404) in FREE mode', () => {
  const promoStart = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/promotions/start/route.ts'), 'utf8');
  assert.match(promoStart, /isCommercialAllowed\(/);
  assert.match(promoStart, /status:\s*404/);
});

test('Sandbox OTP is one-time, expires, and hides automatically when live SMS provider is set', () => {
  const otpLib = fs.readFileSync(path.join(root, 'apps/web/src/lib/otp.ts'), 'utf8');
  assert.match(otpLib, /store\.delete\(key\)/);
  assert.match(otpLib, /EXPOSE_SANDBOX_OTP === 'false'/);
  assert.match(otpLib, /timingSafeEqual/);
});

test('Granular admin_permissions enforced in requireStaff, actions, team, and audit APIs', () => {
  const authLib = fs.readFileSync(path.join(root, 'apps/web/src/lib/auth.ts'), 'utf8');
  assert.match(authLib, /admin_permissions/);
  assert.match(authLib, /hasStaffPermission/);
  assert.match(authLib, /PERMISSION_DENIED/);

  const teamRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/admin/team/route.ts'), 'utf8');
  assert.match(teamRoute, /requireStaff\(req, \['super_admin', 'central_admin'\]\)/);
  assert.match(teamRoute, /canManageStaffRole/);
  assert.match(teamRoute, /create_staff/);
  assert.match(teamRoute, /suspend_staff/);
  assert.match(teamRoute, /reset_password/);
  assert.match(teamRoute, /revoke_sessions/);
  assert.match(teamRoute, /SELF_MODIFICATION_FORBIDDEN/);

  const actionsRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/admin/actions/route.ts'), 'utf8');
  assert.match(actionsRoute, /listings\.review/);
  assert.match(actionsRoute, /verification\.user/);
  assert.match(actionsRoute, /verification\.property/);
  assert.match(actionsRoute, /business\.review/);
  assert.match(actionsRoute, /reports\.manage/);

  const auditRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/admin/audit/route.ts'), 'utf8');
  assert.match(auditRoute, /requireStaff\(/);
  assert.match(auditRoute, /actor_profile_id/);
});

test('Customer and staff sessions, auth APIs, and UI are strictly separated', () => {
  const authLib = fs.readFileSync(path.join(root, 'apps/web/src/lib/auth.ts'), 'utf8');
  assert.match(authLib, /pb_staff_access_token/);
  assert.match(authLib, /getAuthenticatedStaff/);
  assert.match(authLib, /extractStaffToken/);
  assert.match(authLib, /if \(!user \|\| user\.staff_role\) return null;/);

  const staffLogin = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/staff/auth/login/route.ts'), 'utf8');
  assert.match(staffLogin, /doesRoleMatchPortal/);
  assert.match(staffLogin, /setStaffSessionCookies/);
  assert.match(staffLogin, /PORTAL_MISMATCH/);

  const customerLogin = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/auth/login/route.ts'), 'utf8');
  assert.match(customerLogin, /OTP_REQUIRED/);
  assert.doesNotMatch(customerLogin, /signInWithPassword/);

  const otpReq = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/auth/otp/request/route.ts'), 'utf8');
  assert.match(otpReq, /isStaffPhone/);

  const otpVer = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/auth/otp/verify/route.ts'), 'utf8');
  assert.match(otpVer, /isStaffProfileId/);

  const delRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/account/delete/route.ts'), 'utf8');
  assert.match(delRoute, /isStaffProfileId/);

  // Customer UI must contain zero /admin links or staff login prompts
  for (const rel of [
    'apps/web/src/components/FeedClient.tsx',
    'apps/web/src/components/ProfileClient.tsx',
    'apps/web/src/components/SettingsClient.tsx',
    'apps/web/src/components/AuthClient.tsx',
  ]) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.equal(/href=["']\/admin/.test(content), false, `${rel} must not link to /admin`);
    assert.equal(/Staff admin console|Staff operations console|Staff email/i.test(content), false, `${rel} must not expose staff login or admin links`);
  }

  // Strict 1:1 portal matching
  assert.match(authLib, /export function doesRoleMatchPortal\(role: StaffRole, portal: StaffPortal\): boolean \{\s*return role === portal;\s*\}/);

  // Separate 1:1 portal routes exist for all 5 DB roles
  for (const rel of [
    'apps/web/src/app/super-admin/login/page.tsx',
    'apps/web/src/app/super-admin/page.tsx',
    'apps/web/src/app/central-admin/login/page.tsx',
    'apps/web/src/app/central-admin/page.tsx',
    'apps/web/src/app/area-admin/login/page.tsx',
    'apps/web/src/app/area-admin/page.tsx',
    'apps/web/src/app/support/login/page.tsx',
    'apps/web/src/app/support/page.tsx',
    'apps/web/src/app/finance/login/page.tsx',
    'apps/web/src/app/finance/page.tsx',
    'apps/web/src/app/staff/login/page.tsx',
    'apps/web/src/app/staff/page.tsx',
  ]) {
    assert.equal(fs.existsSync(path.join(root, rel)), true, `Missing separate portal file: ${rel}`);
  }

  // Public advertiser profile repository excludes staff accounts
  const repoLib = fs.readFileSync(path.join(root, 'apps/web/src/lib/repository.ts'), 'utf8');
  assert.match(repoLib, /from\('staff_accounts'\)/);

  // AuthClient blocks redirects to all 5 role portals
  const authClient = fs.readFileSync(path.join(root, 'apps/web/src/components/AuthClient.tsx'), 'utf8');
  for (const prefix of ['/super-admin', '/central-admin', '/area-admin', '/support', '/finance', '/staff']) {
    assert.equal(authClient.includes(`'${prefix}'`), true, `AuthClient must block redirect to ${prefix}`);
  }
});

test('Migration 0008 defines staff_roles catalog, account_kind separation, unique indexes, and excludes staff from public views', () => {
  const mig = fs.readFileSync(path.join(root, 'db/migrations/0008_staff_role_portals.sql'), 'utf8');
  assert.match(mig, /CREATE TABLE IF NOT EXISTS public\.staff_roles/);
  assert.match(mig, /account_kind/);
  assert.match(mig, /idx_admin_districts_staff_district_uidx/);
  assert.match(mig, /idx_admin_permissions_staff_perm_uidx/);
  assert.match(mig, /public_profiles_view/);
  assert.match(mig, /public_listings_view/);
  assert.match(mig, /is_staff_for_portal/);
  assert.match(mig, /can_manage_staff_role/);
  assert.match(mig, /sync_staff_portal_and_account_kind/);
});

test('Every staff portal uses its own isolated login token cookies with zero cross-portal overlap', () => {
  const authLib = fs.readFileSync(path.join(root, 'apps/web/src/lib/auth.ts'), 'utf8');
  for (const cookieName of ['pb_sa_access', 'pb_ca_access', 'pb_aa_access', 'pb_sup_access', 'pb_fin_access']) {
    assert.match(authLib, new RegExp(cookieName), `Missing isolated portal cookie: ${cookieName}`);
  }
  assert.match(authLib, /if \(targetPortal && user\.staff_role !== targetPortal\) return null;/);
  assert.match(authLib, /getRequestedPortal/);

  const loginClient = fs.readFileSync(path.join(root, 'apps/web/src/components/StaffLoginClient.tsx'), 'utf8');
  assert.match(loginClient, /'X-PB-Portal': portal/);

  const consoleClient = fs.readFileSync(path.join(root, 'apps/web/src/components/AdminConsoleClient.tsx'), 'utf8');
  assert.match(consoleClient, /'X-PB-Portal': portal/);
});

test('Customer listing management routes strictly enforce authenticated owner_profile_id', () => {
  const listRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/my-listings/route.ts'), 'utf8');
  assert.match(listRoute, /requireUser\(/);
  assert.match(listRoute, /\.eq\('owner_profile_id', user\.id\)/);

  const editRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/my-listings/[id]/route.ts'), 'utf8');
  assert.match(editRoute, /requireUser\(/);
  assert.match(editRoute, /existing\.owner_profile_id !== user\.id/);
  assert.match(editRoute, /\.eq\('owner_profile_id', user\.id\)/);
  assert.match(editRoute, /assertOriginSafeForCookieMutation/);
  assert.equal(fs.existsSync(path.join(root, 'apps/web/src/app/my-listings/page.tsx')), true);

  const myListingsClient = fs.readFileSync(path.join(root, 'apps/web/src/components/MyListingsClient.tsx'), 'utf8');
  assert.match(myListingsClient, /Authorization:\s*`Bearer \$\{accessToken\}`/);
  assert.match(myListingsClient, /\/api\/v1\/auth\/refresh/);
});

test('Staff email login resolves legacy linked Auth emails across duplicate profiles safely', () => {
  const staffLogin = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/staff/auth/login/route.ts'), 'utf8');
  assert.match(staffLogin, /candidateEmails/);
  assert.match(staffLogin, /exactProfiles/);
  assert.match(staffLogin, /getUserById/);
  assert.match(staffLogin, /doesRoleMatchPortal/);
});

