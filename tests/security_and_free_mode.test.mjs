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

  const loginRoute = fs.readFileSync(path.join(root, 'apps/web/src/app/api/v1/auth/login/route.ts'), 'utf8');
  assert.match(loginRoute, /createPublicSupabaseClient\(/);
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
  assert.match(teamRoute, /requireStaff\(req, \['super_admin'\]\)/);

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
