import { NextResponse } from 'next/server';
import { DEV_ACCOUNTS, ensureDevAccountInSupabase, isDevAccountsEnabled } from '@/lib/dev-accounts';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET() {
  if (!isDevAccountsEnabled()) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  }

  const sb = createServerAdminSupabaseClient();
  const syncedPhones = new Set<string>();
  const linkedPhones = new Set<string>();
  const syncedSlugs = new Set<string>();
  const linkedSlugs = new Set<string>();

  if (sb) {
    const { data } = await sb
      .from('profiles')
      .select('public_slug, phone_e164, auth_user_id')
      .in(
        'phone_e164',
        DEV_ACCOUNTS.map((a) => a.phoneE164)
      );
    for (const row of data || []) {
      if (row.phone_e164) {
        syncedPhones.add(row.phone_e164);
        if (row.auth_user_id) linkedPhones.add(row.phone_e164);
      }
      if (row.public_slug) {
        syncedSlugs.add(row.public_slug);
        if (row.auth_user_id) linkedSlugs.add(row.public_slug);
      }
    }
  }

  const accounts = DEV_ACCOUNTS.map((a) => ({
    key: a.key,
    group: a.group,
    label: a.label,
    description: a.description,
    full_name: a.fullName,
    phone_e164: a.phoneE164,
    email: a.email.endsWith('@auth.propertybook.lk') ? null : a.email,
    language: a.language,
    redirect_to: a.redirectTo,
    url: `/dev-accounts/${a.key}`,
    staff_role: a.staff?.role || null,
    districts: a.staff?.districts || [],
    permissions: a.staff?.permissions || [],
    user_verification_status: a.userVerificationStatus,
    business_status: a.businessStatus,
    phone_verified: a.phoneVerified,
    profile_exists: syncedPhones.has(a.phoneE164) || syncedSlugs.has(a.publicSlug),
    auth_linked: linkedPhones.has(a.phoneE164) || linkedSlugs.has(a.publicSlug),
  }));

  return NextResponse.json({ accounts, supabase_configured: Boolean(sb) }, { headers: NO_STORE });
}

// Provision / sync ALL 12 dev accounts into live Supabase idempotently
export async function POST() {
  if (!isDevAccountsEnabled()) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  }

  const results: Array<{ key: string; ok: boolean; error?: string }> = [];
  for (const spec of DEV_ACCOUNTS) {
    try {
      await ensureDevAccountInSupabase(spec);
      results.push({ key: spec.key, ok: true });
    } catch (e) {
      results.push({ key: spec.key, ok: false, error: (e as Error).message });
    }
  }

  const failed = results.filter((r) => !r.ok);
  return NextResponse.json(
    {
      ok: failed.length === 0,
      synced: results.length - failed.length,
      total: results.length,
      results,
    },
    { status: failed.length === 0 ? 200 : 207, headers: NO_STORE }
  );
}
