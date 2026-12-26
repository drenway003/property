import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, recordUserSession, setSessionCookies, setStaffSessionCookies } from '@/lib/auth';
import { findDevAccount, isDevAccountsEnabled, issueDevSessionForAccount } from '@/lib/dev-accounts';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  if (!isDevAccountsEnabled()) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  }
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  let body: { key?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const spec = findDevAccount(String(body.key || '').trim());
  if (!spec) {
    return NextResponse.json({ error: 'UNKNOWN_DEV_ACCOUNT', message: 'Dev account key not found.' }, { status: 404, headers: NO_STORE });
  }

  try {
    const { user, accessToken, refreshToken } = await issueDevSessionForAccount(spec);
    await recordUserSession({ profileId: user.id, refreshToken, req });

    const res = NextResponse.json(
      {
        user,
        access_token: accessToken,
        redirect_to: spec.redirectTo,
        label: spec.label,
        account_group: spec.group,
      },
      { headers: NO_STORE }
    );
    if (spec.group === 'staff' && spec.staff) {
      setStaffSessionCookies(res, req, accessToken, refreshToken, spec.staff.role);
    } else {
      setSessionCookies(res, req, accessToken, refreshToken);
    }
    return res;
  } catch (e) {
    return NextResponse.json(
      { error: 'DEV_SWITCH_FAILED', message: (e as Error).message },
      { status: 500, headers: NO_STORE }
    );
  }
}
