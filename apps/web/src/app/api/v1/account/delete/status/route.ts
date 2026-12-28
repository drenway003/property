import {localSandbox,sandbox} from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

// Public deletion status lookup by receipt code (exposes NO personal data).
export async function GET(req: NextRequest) {
  const receipt = req.nextUrl.searchParams.get('receipt')?.trim().toUpperCase();
  if (!receipt || !/^DEL-[A-Z0-9]{4,12}$/.test(receipt)) {
    return NextResponse.json({ error: 'INVALID_RECEIPT' }, { status: 422, headers: { 'Cache-Control': 'no-store' } });
  }

  if(localSandbox(req)){
    const request=sandbox.receipts.get(receipt);
    return NextResponse.json(request?{request}:{error:'NOT_FOUND'},{status:request?200:404,headers:{'Cache-Control':'no-store'}});
  }
  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503 });

  const { data, error } = await sb
    .from('deletion_requests')
    .select('receipt_code, source, status, due_at, completed_at, created_at')
    .eq('receipt_code', receipt)
    .maybeSingle();

  if (error) return NextResponse.json({ error: 'DB_ERROR' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  return NextResponse.json({ request: data }, { headers: { 'Cache-Control': 'no-store' } });
}
