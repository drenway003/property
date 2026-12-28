import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  assertOriginSafeForCookieMutation,
  clearSessionCookies,
  REFRESH_COOKIE,
  resolveAuthUserFromProfile,
  setSessionCookies,
} from '@/lib/auth';
import { createPublicSupabaseClient, createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Rotates the Supabase refresh token and updates user_sessions atomically.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value?.trim();
  if (!refreshToken) {
    return NextResponse.json({ error: 'NO_REFRESH_TOKEN' }, { status: 401, headers: NO_STORE });
  }

  const sbPublic = createPublicSupabaseClient();
  const sbAdmin = createServerAdminSupabaseClient();
  if (!sbPublic || !sbAdmin) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const oldHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const {data:tracked}=await sbAdmin.from('user_sessions').select('profile_id').eq('token_hash',oldHash).is('revoked_at',null).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(!tracked)return NextResponse.json({error:'SESSION_EXPIRED'},{status:401,headers:NO_STORE});
  const { data, error } = await sbPublic.auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data.session || !data.user) {
    const res = NextResponse.json({ error: 'SESSION_EXPIRED' }, { status: 401, headers: NO_STORE });
    clearSessionCookies(res, req);
    return res;
  }

  const user = await resolveAuthUserFromProfile(sbAdmin, data.user.id);
  if (!user || user.staff_role || tracked.profile_id!==user.id) {
    const res = NextResponse.json({ error: 'ACCOUNT_UNAVAILABLE' }, { status: 403, headers: NO_STORE });
    clearSessionCookies(res, req);
    return res;
  }

  const newHash = crypto.createHash('sha256').update(data.session.refresh_token).digest('hex');
  await sbAdmin
    .from('user_sessions')
    .update({
      token_hash: newHash,
      last_active_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 14 * 86400_000).toISOString(),
    })
    .eq('token_hash', oldHash);

  const res = NextResponse.json({ user }, { headers: NO_STORE });
  setSessionCookies(res, req, data.session.access_token, data.session.refresh_token);
  return res;
}
