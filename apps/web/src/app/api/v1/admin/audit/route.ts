import {localSandbox,sandbox} from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Scoped append-only audit log viewer:
// - super_admin: all events
// - central_admin: up to 100 latest non-sensitive events
// - area_admin / support / finance: own actions only
export async function GET(req: NextRequest) {
  const auth = await requireStaff(req, ['super_admin', 'central_admin', 'area_admin', 'support', 'finance']);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  if(localSandbox(req))return NextResponse.json({logs:sandbox.audit.filter(a=>user.staff_role==="super_admin"||a.actor_staff_id===user.id)},{headers:NO_STORE});
  const sb = createServerAdminSupabaseClient();
  if (!sb) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  let q = sb
    .from('audit_logs')
    .select('id, actor_profile_id, actor_staff_id, action, object_type, object_id, district_id, reason, created_at')
    .order('created_at', { ascending: false })
    .limit(100);

  if (user.staff_role !== 'super_admin' && user.staff_role !== 'central_admin') {
    q = q.eq('actor_profile_id', user.id);
  }

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 500, headers: NO_STORE });

  return NextResponse.json({ logs: data || [] }, { headers: NO_STORE });
}
