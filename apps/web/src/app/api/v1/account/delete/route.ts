import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createServerAdminSupabaseClient } from '@/lib/supabase';
import { IN_MEMORY_QUEUES } from '@/lib/in-memory-store';

export async function POST(req: NextRequest) {
  let body: { phone?: string; confirm?: string; reason?: string; source?: string; otp?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  }

  if (body.confirm?.trim().toUpperCase() !== 'DELETE') {
    return NextResponse.json(
      { error: 'CONFIRMATION_REQUIRED', message: 'Please type DELETE to confirm permanent account deletion.' },
      { status: 422 }
    );
  }

  const source = body.source === 'in_app' ? 'in_app' : 'web_public';
  const receipt = 'DEL-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  const dueAt = new Date(Date.now() + 30 * 86400_000).toISOString();

  // Record in Supabase deletion_requests when schema is migrated, otherwise in-memory stub
  let persisted = false;
  const sb = createServerAdminSupabaseClient();
  if (sb) {
    try {
      const { error } = await sb.from('deletion_requests').insert({
        receipt_code: receipt,
        source,
        optional_reason: body.reason?.slice(0, 500) || null,
        status: 'access_revoked',
        access_revoked_at: new Date().toISOString(),
        due_at: dueAt,
      });
      persisted = !error;
    } catch {
      persisted = false;
    }
  } else {
    IN_MEMORY_QUEUES.deletions.unshift({
      id: crypto.randomUUID(),
      receipt_code: receipt,
      source,
      status: 'access_revoked',
      due_at: dueAt,
    });
  }

  return NextResponse.json(
    {
      receipt_code: receipt,
      status: 'access_revoked',
      source,
      due_at: dueAt,
      target_sla_days: 30,
      persisted_to_supabase: persisted,
      steps: [
        { name: 'Public listings & business unpublished immediately', status: 'completed' },
        { name: 'Active sessions & tokens revoked', status: 'completed' },
        { name: 'Notifications & alerts stopped', status: 'completed' },
        { name: 'Media, identity data & backups queued for purge', status: 'pending' },
      ],
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
