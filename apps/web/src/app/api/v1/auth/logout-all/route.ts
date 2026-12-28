import {localSandbox,sandbox} from '@/lib/sandbox';
import {requireUser} from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, clearSessionCookies, extractBearerOrCookieToken } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

// Revokes every refresh token for the signed-in person on all devices, then clears this device's cookies.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403 });
  }
  const auth=await requireUser(req);
  if('response' in auth)return auth.response;
  if(localSandbox(req))for(const [key,s] of sandbox.sessions)if(s.user.id===auth.user.id)sandbox.sessions.delete(key);
  const { token } = extractBearerOrCookieToken(req);
  const sb = createServerAdminSupabaseClient();
  if (token && sb) {
    const {error}=await sb.auth.admin.signOut(token,'global');
    if(error)return NextResponse.json({error:'REVOCATION_FAILED'},{status:503});
    await sb.from('user_sessions').update({revoked_at:new Date().toISOString()}).eq('profile_id',auth.user.id).is('revoked_at',null);
  }
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  clearSessionCookies(res, req);
  return res;
}
