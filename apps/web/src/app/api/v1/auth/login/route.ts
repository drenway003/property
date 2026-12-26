import { NextRequest, NextResponse } from 'next/server';
import {
  assertOriginSafeForCookieMutation,
  checkRateLimit,
  getClientIp,
  recordUserSession,
  resolveAuthUserFromProfile,
  resolveLoginIdentifierToEmail,
  setSessionCookies,
  verifyTurnstileToken,
} from '@/lib/auth';
import { createPublicSupabaseClient, createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Sign in using publishable-key client (never service-role client for signInWithPassword!).
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  const ip = getClientIp(req);
  const ipLimit = checkRateLimit(`login:ip:${ip}`, 15, 15 * 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: `Too many login attempts. Try again in ${ipLimit.retryAfterSec}s.` },
      { status: 429, headers: NO_STORE }
    );
  }

  let body: { identifier?: string; password?: string; turnstile_token?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const turnstile = await verifyTurnstileToken(body.turnstile_token, ip);
  if (!turnstile.ok) {
    return NextResponse.json({ error: 'BOT_CHECK_FAILED', message: 'Verification failed. Please try again.' }, { status: 403, headers: NO_STORE });
  }

  const resolved = resolveLoginIdentifierToEmail(body.identifier || '');
  const password = String(body.password || '');
  if (!resolved || !password) {
    return NextResponse.json({ error: 'INVALID_CREDENTIALS', message: 'Invalid phone/email or password.' }, { status: 401, headers: NO_STORE });
  }

  const idLimit = checkRateLimit(`login:id:${resolved.email}`, 8, 15 * 60_000);
  if (!idLimit.allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Too many attempts for this account. Please wait and try again.' },
      { status: 429, headers: NO_STORE }
    );
  }

  const sbPublic = createPublicSupabaseClient();
  const sbAdmin = createServerAdminSupabaseClient();
  if (!sbPublic || !sbAdmin) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED', message: 'Authentication service unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const { data, error } = await sbPublic.auth.signInWithPassword({
    email: resolved.email,
    password,
  });

  if (error || !data.session || !data.user) {
    const err = error as { message?: string; status?: number } | null;
    const msg = String(err?.message || '');
    const status = Number(err?.status || 0);
    if (/invalid api key|apikey|jwt/i.test(msg) || status >= 500) {
      return NextResponse.json(
        {
          error: 'AUTH_SERVICE_ERROR',
          message: /invalid api key|apikey|jwt/i.test(msg)
            ? 'Authentication service key is invalid. Check SUPABASE_PUBLISHABLE_KEY.'
            : 'Authentication service is temporarily unavailable. Please try again.',
        },
        { status: 503, headers: NO_STORE }
      );
    }
    return NextResponse.json({ error: 'INVALID_CREDENTIALS', message: 'Invalid phone/email or password.' }, { status: 401, headers: NO_STORE });
  }

  const user = await resolveAuthUserFromProfile(sbAdmin, data.user.id);
  if (!user) {
    return NextResponse.json({ error: 'ACCOUNT_UNAVAILABLE', message: 'This account cannot sign in right now.' }, { status: 403, headers: NO_STORE });
  }

  // Strictly separate customer portal from staff/admin portals.
  if (user.staff_role) {
    await sbAdmin.auth.admin.signOut(data.session.access_token, 'local').catch(() => undefined);
    return NextResponse.json(
      { error: 'INVALID_CREDENTIALS', message: 'Invalid phone/email or password.' },
      { status: 401, headers: NO_STORE }
    );
  }

  await recordUserSession({ profileId: user.id, refreshToken: data.session.refresh_token, req });

  const res = NextResponse.json({ user, access_token: data.session.access_token }, { headers: NO_STORE });
  setSessionCookies(res, req, data.session.access_token, data.session.refresh_token);
  return res;
}
