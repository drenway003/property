import {sandbox} from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  // Display-only guest preview. Never resolve this cookie in getAuthenticatedUser.
  if(!user && process.env.PB_DEMO_LOGIN==='true'){
    const demo=sandbox.demoSessions.get(req.cookies.get('__Host-pbDemo')?.value||'');
    if(demo&&demo.expires>Date.now())return NextResponse.json({user:demo.user},{headers:{'Cache-Control':'no-store'}});
  }
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ user }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
}
