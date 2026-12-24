import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { normalizeSriLankanPhone } from '@property-book/contracts';
import { checkRateLimit, getClientIp, verifyTurnstileToken } from '@/lib/auth';

const NO_STORE = { 'Cache-Control': 'no-store' };

// In-memory sandbox OTP store (5 min TTL, max 5 attempts, 60s resend cooldown).
// Replace with Redis + approved SMS provider adapter (Twilio / Notify.lk / Dialog) before production.
export interface OtpRecord {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  cooldownUntil: number;
}
export const sandboxOtpStore = new Map<string, OtpRecord>();

function hashOtp(phone: string, code: string): string {
  const secret = process.env.SESSION_SECRET || 'dev-local-only-replace-in-production-32bytes';
  return crypto.createHmac('sha256', secret).update(`${phone}:${code}`).digest('hex');
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`otp:ip:${ip}`, 10, 15 * 60_000).allowed) {
    return NextResponse.json({ error: 'RATE_LIMITED', message: 'Too many OTP requests. Please try again later.' }, { status: 429, headers: NO_STORE });
  }

  let body: { phone?: string; turnstile_token?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const turnstile = await verifyTurnstileToken(body.turnstile_token, ip);
  if (!turnstile.ok) {
    return NextResponse.json({ error: 'BOT_CHECK_FAILED', message: 'Verification failed. Please try again.' }, { status: 403, headers: NO_STORE });
  }

  const norm = normalizeSriLankanPhone(String(body.phone || ''));
  if (!norm.valid) {
    return NextResponse.json({ error: 'INVALID_PHONE', message: 'Enter a valid Sri Lankan mobile number.' }, { status: 422, headers: NO_STORE });
  }

  if (!checkRateLimit(`otp:phone:${norm.e164}`, 5, 60 * 60_000).allowed) {
    return NextResponse.json({ error: 'RATE_LIMITED', message: 'Too many codes requested for this number. Try again later.' }, { status: 429, headers: NO_STORE });
  }

  const existing = sandboxOtpStore.get(norm.e164);
  if (existing && existing.cooldownUntil > Date.now()) {
    const wait = Math.ceil((existing.cooldownUntil - Date.now()) / 1000);
    return NextResponse.json({ error: 'COOLDOWN', message: `Please wait ${wait}s before requesting another code.` }, { status: 429, headers: NO_STORE });
  }

  const provider = (process.env.SMS_PROVIDER || 'sandbox').toLowerCase();
  const code = String(crypto.randomInt(100000, 999999));
  sandboxOtpStore.set(norm.e164, {
    codeHash: hashOtp(norm.e164, code),
    expiresAt: Date.now() + 5 * 60_000,
    attempts: 0,
    cooldownUntil: Date.now() + 60_000,
  });

  // Never log raw OTP in production. Neutral response avoids account enumeration.
  return NextResponse.json(
    {
      ok: true,
      message: 'If this number can receive SMS, a 6-digit verification code has been sent.',
      expires_in_seconds: 300,
      resend_after_seconds: 60,
      provider_mode: provider === 'sandbox' || provider === 'fake' ? 'sandbox' : 'live',
      ...(provider === 'sandbox' || provider === 'fake'
        ? { sandbox_note: 'SMS gateway is BLOCKED pending owner provider choice. Use /api/v1/auth/otp/verify with the sandbox code.' }
        : {}),
    },
    { headers: NO_STORE }
  );
}
