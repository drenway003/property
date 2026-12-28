import {localSandbox,sandbox} from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import {
  assertOriginSafeForCookieMutation,
  clearStaffSessionCookies,
  extractStaffToken,
  getAuthenticatedStaff,
  getRequestedPortal,
  isValidStaffPortal,
} from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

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
  const staff = await getAuthenticatedStaff(req, portal);
  if(!staff)return NextResponse.json({error:'STAFF_AUTH_REQUIRED'},{status:401});
  if(localSandbox(req))for(const [key,s] of sandbox.staff)if(s.user.id===staff.id)sandbox.staff.delete(key);
  const sb = createServerAdminSupabaseClient();

  if (sb) {
    if (staff) {
      await sb
        .from('user_sessions')
        .update({ revoked_at: new Date().toISOString() })
        .eq('profile_id', staff.id)
        .is('revoked_at', null);
    }
    if (token) {
      await sb.auth.admin.signOut(token, 'global').catch(() => undefined);
    }
  }

  const res = NextResponse.json({ ok: true, portal }, { headers: NO_STORE });
  clearStaffSessionCookies(res, req, portal);
  return res;
}
