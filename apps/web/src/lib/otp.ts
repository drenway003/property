// Shared OTP helper with sandbox one-time code generation.
// When SMS_PROVIDER is 'sandbox' or 'fake', the generated 6-digit code is returned
// so it can be shown on the same page for testing.
// When a real SMS provider is connected (e.g. SMS_PROVIDER=twilio or notifylk),
// or EXPOSE_SANDBOX_OTP=false, the code is NEVER returned in API responses.
import crypto from 'node:crypto';

export type OtpPurpose = 'login' | 'signup' | 'delete_account' | 'verify_phone';

export interface OtpRecord {
  codeHash: string;
  purpose: OtpPurpose;
  expiresAt: number;
  attempts: number;
  cooldownUntil: number;
}

const GLOBAL_KEY = '__pbSandboxOtpStore' as const;

export function getOtpStore(): Map<string, OtpRecord> {
  const g = globalThis as unknown as Record<string, Map<string, OtpRecord> | undefined>;
  if (!g[GLOBAL_KEY]) {
    g[GLOBAL_KEY] = new Map<string, OtpRecord>();
  }
  return g[GLOBAL_KEY]!;
}

export function isSandboxSmsMode(): boolean {
  const provider = (process.env.SMS_PROVIDER || 'sandbox').trim().toLowerCase();
  return provider === 'sandbox' || provider === 'fake' || provider === '';
}

export function shouldExposeSandboxOtp(): boolean {
  if (process.env.NODE_ENV === 'production' && process.env.PB_TEST_ENVIRONMENT !== 'true') return false;
  if (!isSandboxSmsMode()) return false;
  if (process.env.EXPOSE_SANDBOX_OTP === 'false') return false;
  return true;
}

export function hashOtpCode(phoneE164: string, purpose: OtpPurpose, code: string): string {
  const secret = process.env.SESSION_SECRET || 'dev-local-only-replace-in-production-32bytes';
  return crypto.createHmac('sha256', secret).update(`${purpose}:${phoneE164}:${code}`).digest('hex');
}

export function issueOtp(phoneE164: string, purpose: OtpPurpose): {
  ok: true;
  code: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  exposeCode: boolean;
} | {
  ok: false;
  retryAfterSeconds: number;
} {
  const store = getOtpStore();
  const key = `${purpose}:${phoneE164}`;
  const now = Date.now();
  const existing = store.get(key);
  if (existing && existing.cooldownUntil > now) {
    return { ok: false, retryAfterSeconds: Math.ceil((existing.cooldownUntil - now) / 1000) };
  }

  const code = String(crypto.randomInt(100000, 999999));
  const expiresInSeconds = 300; // 5 minutes
  const resendAfterSeconds = 60; // 60 seconds cooldown

  store.set(key, {
    codeHash: hashOtpCode(phoneE164, purpose, code),
    purpose,
    expiresAt: now + expiresInSeconds * 1000,
    attempts: 0,
    cooldownUntil: now + resendAfterSeconds * 1000,
  });

  return {
    ok: true,
    code,
    expiresInSeconds,
    resendAfterSeconds,
    exposeCode: shouldExposeSandboxOtp(),
  };
}

export function consumeOtp(
  phoneE164: string,
  purpose: OtpPurpose,
  codeInput: string
): { ok: true } | { ok: false; error: 'INVALID_CODE' | 'TOO_MANY_ATTEMPTS'; message: string } {
  const store = getOtpStore();
  const key = `${purpose}:${phoneE164}`;
  const record = store.get(key);

  if (!record || record.expiresAt <= Date.now()) {
    store.delete(key);
    return { ok: false, error: 'INVALID_CODE', message: 'Invalid or expired verification code.' };
  }

  if (record.attempts >= 5) {
    store.delete(key);
    return { ok: false, error: 'TOO_MANY_ATTEMPTS', message: 'Too many invalid attempts. Request a new code.' };
  }

  const expected = Buffer.from(record.codeHash, 'hex');
  const actual = Buffer.from(hashOtpCode(phoneE164, purpose, codeInput), 'hex');
  const match = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

  if (!match) {
    record.attempts += 1;
    if (record.attempts >= 5) {
      store.delete(key);
      return { ok: false, error: 'TOO_MANY_ATTEMPTS', message: 'Too many invalid attempts. Request a new code.' };
    }
    return { ok: false, error: 'INVALID_CODE', message: 'Invalid or expired verification code.' };
  }

  // Strictly one-time: delete immediately on success
  store.delete(key);
  return { ok: true };
}
