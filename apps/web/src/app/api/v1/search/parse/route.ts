import { NextRequest, NextResponse } from 'next/server';
import { parseSmartSearch } from '@property-book/contracts';

export async function POST(req: NextRequest) {
  let q = '';
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
    q = String(body?.q || '');
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  }
  const parsed = parseSmartSearch(q);
  return NextResponse.json(parsed, { headers: { 'Cache-Control': 'no-store' } });
}
