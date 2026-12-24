import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, requireUser } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ('response' in auth) return auth.response;
  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  const { data, error } = await sb
    .from('user_sessions')
    .select('id, device_label, platform, last_active_at, expires_at, created_at, revoked_at')
    .eq('profile_id', auth.user.id)
    .is('revoked_at', null)
    .order('last_active_at', { ascending: false });

  if (error) return NextResponse.json({ error: 'DB_ERROR' }, { status: 500, headers: NO_STORE });
  return NextResponse.json({ sessions: data || [] }, { headers: NO_STORE });
}

export async function DELETE(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }
  const auth = await requireUser(req);
  if ('response' in auth) return auth.response;
  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  const sessionId = req.nextUrl.searchParams.get('id');
  if (!sessionId) return NextResponse.json({ error: 'SESSION_ID_REQUIRED' }, { status: 422, headers: NO_STORE });

  await sb
    .from('user_sessions')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', sessionId)
    .eq('profile_id', auth.user.id);

  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
