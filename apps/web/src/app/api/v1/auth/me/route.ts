import {previewUser} from '@/lib/preview-listings';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const user = previewUser(req) ?? await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ user }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
}
