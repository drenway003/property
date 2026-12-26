import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedStaff, getRequestedPortal } from '@/lib/auth';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Returns the signed-in staff session strictly from the requested portal's own isolated cookie.
// Never reads customer cookies or any other portal's cookie.
export async function GET(req: NextRequest) {
  const portal = getRequestedPortal(req);
  if (!portal && !req.headers.get('authorization')?.toLowerCase().startsWith('bearer ')) {
    return NextResponse.json({ staff: null }, { status: 200, headers: NO_STORE });
  }
  const staff = await getAuthenticatedStaff(req, portal);
  if (!staff) {
    return NextResponse.json({ staff: null }, { status: 200, headers: NO_STORE });
  }
  return NextResponse.json({ staff, portal: staff.staff_role }, { status: 200, headers: NO_STORE });
}
