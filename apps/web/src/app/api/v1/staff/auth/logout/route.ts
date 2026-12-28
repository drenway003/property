import {localSandbox,sandbox} from '@/lib/sandbox';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  assertOriginSafeForCookieMutation,
  clearStaffSessionCookies,
  extractStaffToken,
  getRequestedPortal,
  isValidStaffPortal,
  PORTAL_COOKIES,
} from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Clears ONLY the specified portal's isolated cookies; never affects other portals or customer sessions.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  let bodyPortal: string | undefined;
  try {
    const body = (await req.json()) as { portal?: string };
    bodyPortal = body?.portal;
  } catch {
    bodyPortal = undefined;
  }

  const portal = getRequestedPortal(req) ?? (isValidStaffPortal(bodyPortal) ? bodyPortal : null);
  if (!portal) {
    return NextResponse.json({ error: 'INVALID_PORTAL', message: 'Missing portal identifier.' }, { status: 400, headers: NO_STORE });
  }

  const { token } = extractStaffToken(req, portal);
  if(token && localSandbox(req))sandbox.staff.delete(token);
  const refresh = req.cookies.get(PORTAL_COOKIES[portal].refresh)?.value?.trim();
  const sb = createServerAdminSupabaseClient();

  if (sb) {
    if (refresh) {
      const tokenHash = crypto.createHash('sha256').update(refresh).digest('hex');
      await sb.from('user_sessions').update({ revoked_at: new Date().toISOString() }).eq('token_hash', tokenHash);
    }
    if (token) {
      await sb.auth.admin.signOut(token, 'local').catch(() => undefined);
    }
  }

  const res = NextResponse.json({ ok: true, portal }, { headers: NO_STORE });
  clearStaffSessionCookies(res, req, portal);
  return res;
}
