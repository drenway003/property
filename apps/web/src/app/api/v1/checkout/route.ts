import { NextResponse } from 'next/server';
import { isCommercialAllowed } from '@property-book/contracts';
import { getPlatformMode } from '@/lib/supabase';

export async function POST() {
  if (!isCommercialAllowed(getPlatformMode(), false)) {
    return NextResponse.json({ error: 'COMMERCIAL_DISABLED' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ error: 'SANDBOX_ONLY' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
}
