import {forgetPreview} from '@/lib/preview-listings';
import { localSandbox, sandbox } from '@/lib/sandbox';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  assertOriginSafeForCookieMutation,
  clearSessionCookies,
  extractBearerOrCookieToken,
  REFRESH_COOKIE,
} from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

// Origin-checked logout that also revokes the active refresh token & marks user_sessions revoked.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403 });
  }
  const { token } = extractBearerOrCookieToken(req);
  if (token && localSandbox(req)) sandbox.sessions.delete(token);
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value?.trim();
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

  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  forgetPreview(req.cookies.get('__Host-pbDemo')?.value||'');
  res.cookies.set('__Host-pbDemo','',{secure:true,httpOnly:true,path:'/',maxAge:0});
  clearSessionCookies(res, req);
  return res;
}
