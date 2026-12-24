import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, clearSessionCookies, extractBearerOrCookieToken } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

// Revokes every refresh token for the signed-in person on all devices, then clears this device's cookies.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403 });
  }
  const { token } = extractBearerOrCookieToken(req);
  const sb = createServerAdminSupabaseClient();
  if (token && sb) {
    await sb.auth.admin.signOut(token, 'global').catch(() => undefined);
  }
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  clearSessionCookies(res, req);
  return res;
}
