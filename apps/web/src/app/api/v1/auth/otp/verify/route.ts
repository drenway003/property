import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { normalizeSriLankanPhone } from '@property-book/contracts';
import { getAuthenticatedUser } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';
import { sandboxOtpStore } from '../request/route';

const NO_STORE = { 'Cache-Control': 'no-store' };

function hashOtp(phone: string, code: string): string {
  const secret = process.env.SESSION_SECRET || 'dev-local-only-replace-in-production-32bytes';
  return crypto.createHmac('sha256', secret).update(`${phone}:${code}`).digest('hex');
}

export async function POST(req: NextRequest) {
  let body: { phone?: string; code?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const norm = normalizeSriLankanPhone(String(body.phone || ''));
  const code = String(body.code || '').trim();
  if (!norm.valid || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: 'INVALID_CODE', message: 'Invalid or expired verification code.' }, { status: 400, headers: NO_STORE });
  }

  const record = sandboxOtpStore.get(norm.e164);
  if (!record || record.expiresAt <= Date.now()) {
    sandboxOtpStore.delete(norm.e164);
    return NextResponse.json({ error: 'INVALID_CODE', message: 'Invalid or expired verification code.' }, { status: 400, headers: NO_STORE });
  }

  if (record.attempts >= 5) {
    sandboxOtpStore.delete(norm.e164);
    return NextResponse.json({ error: 'TOO_MANY_ATTEMPTS', message: 'Too many invalid attempts. Request a new code.' }, { status: 429, headers: NO_STORE });
  }

  const expected = Buffer.from(record.codeHash, 'hex');
  const actual = Buffer.from(hashOtp(norm.e164, code), 'hex');
  const match = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

  if (!match) {
    record.attempts += 1;
    return NextResponse.json({ error: 'INVALID_CODE', message: 'Invalid or expired verification code.' }, { status: 400, headers: NO_STORE });
  }

  sandboxOtpStore.delete(norm.e164);

  // If signed in and verifying their own number, set phone_verified_at in Supabase
  const user = await getAuthenticatedUser(req);
  const sb = createServerAdminSupabaseClient();
  if (user && sb && user.phone_e164 === norm.e164) {
    await sb
      .from('profiles')
      .update({ phone_verified_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', user.id);
  }

  return NextResponse.json({ ok: true, phone_verified: true }, { headers: NO_STORE });
}
