import { localSandbox } from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import { normalizeSriLankanPhone } from '@property-book/contracts';
import { checkRateLimit, getClientIp, isStaffPhone, verifyTurnstileToken } from '@/lib/auth';
import { isSandboxSmsMode, shouldExposeSandboxOtp, issueOtp, type OtpPurpose } from '@/lib/otp';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };
const VALID_PURPOSES = new Set<OtpPurpose>(['login', 'signup', 'delete_account', 'verify_phone']);

export async function POST(req: NextRequest) {
  if (!shouldExposeSandboxOtp() || (!localSandbox(req) && process.env.PB_TEST_ENVIRONMENT !== 'true')) {
    return NextResponse.json({error:'SMS_UNAVAILABLE', message:'SMS is not configured for this environment.'}, {status:503,headers:NO_STORE});
  }
  if (!localSandbox(req) && !createServerAdminSupabaseClient())return NextResponse.json({error:'UNAVAILABLE'},{status:503});
  const ip = getClientIp(req);
  if (!(await checkRateLimit(`otp:ip:${ip}`, 20, 15 * 60_000)).allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Too many OTP requests. Please try again later.' },
      { status: 429, headers: NO_STORE }
    );
  }

  let body: { phone?: string; purpose?: string; turnstile_token?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const turnstile = await verifyTurnstileToken(body.turnstile_token, ip);
  if (!turnstile.ok) {
    return NextResponse.json(
      { error: 'BOT_CHECK_FAILED', message: 'Verification failed. Please try again.' },
      { status: 403, headers: NO_STORE }
    );
  }

  const norm = normalizeSriLankanPhone(String(body.phone || ''));
  if (!norm.valid) {
    return NextResponse.json(
      { error: 'INVALID_PHONE', message: 'Enter a valid Sri Lankan mobile number (e.g. 077 123 4567).' },
      { status: 422, headers: NO_STORE }
    );
  }

  const purpose: OtpPurpose = VALID_PURPOSES.has(body.purpose as OtpPurpose)
    ? (body.purpose as OtpPurpose)
    : 'login';

  if (!(await checkRateLimit(`otp:phone:${norm.e164}`, 10, 60 * 60_000)).allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Too many codes requested for this number. Try again later.' },
      { status: 429, headers: NO_STORE }
    );
  }

  const loopback=/^(127\.0\.0\.1|localhost)(:\d+)?$/i;
  if(!shouldExposeSandboxOtp()||!loopback.test(req.headers.get('host')||'')||!loopback.test(req.headers.get('x-forwarded-host')||req.headers.get('host')||'')){
    return NextResponse.json({error:'SMS_UNAVAILABLE',message:'SMS sign-in is not available yet.'},{status:503,headers:NO_STORE});
  }
  // Never issue or expose OTP codes for staff/admin phone numbers on the customer portal.
  const sbAdmin = createServerAdminSupabaseClient();
  if (sbAdmin && (await isStaffPhone(sbAdmin, norm.e164))) {
    return NextResponse.json(
      {
        ok: true,
        message: 'If this number can receive SMS, a 6-digit verification code has been generated.',
        phone_masked: norm.masked,
        purpose,
        expires_in_seconds: 300,
        resend_after_seconds: 60,
        provider_mode: isSandboxSmsMode() ? 'sandbox' : 'live',
      },
      { headers: NO_STORE }
    );
  }

  const issued = issueOtp(norm.e164, purpose);
  if (!issued.ok) {
    return NextResponse.json(
      { error: 'COOLDOWN', message: `Please wait ${issued.retryAfterSeconds}s before requesting another code.` },
      { status: 429, headers: NO_STORE }
    );
  }

  // Neutral message avoids account enumeration.
  // sandbox_otp is returned ONLY when SMS_PROVIDER is sandbox/fake and EXPOSE_SANDBOX_OTP !== 'false'.
  // Once a real SMS provider is connected, sandbox_otp is omitted automatically.
  return NextResponse.json(
    {
      ok: true,
      message: 'If this number can receive SMS, a 6-digit verification code has been generated.',
      phone_masked: norm.masked,
      purpose,
      expires_in_seconds: issued.expiresInSeconds,
      resend_after_seconds: issued.resendAfterSeconds,
      provider_mode: isSandboxSmsMode() ? 'sandbox' : 'live',
      ...(issued.exposeCode ? { sandbox_otp: issued.code } : {}),
    },
    { headers: NO_STORE }
  );
}
