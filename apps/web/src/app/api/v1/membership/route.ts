import { NextResponse } from 'next/server';
import { isCommercialAllowed } from '@property-book/contracts';
import { getPlatformMode } from '@/lib/supabase';

export async function GET() {
  if (!isCommercialAllowed(getPlatformMode(), false)) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ status: 'none' }, { headers: { 'Cache-Control': 'no-store' } });
}
