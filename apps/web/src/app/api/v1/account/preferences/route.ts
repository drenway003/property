import {localSandbox,sandbox} from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, getAuthenticatedUser, resolveAuthUserFromProfile } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Self-service profile settings: name, optional email, language, contact choices, notification consent.
// Only the signed-in person can change their own row; every field is validated server-side.
export async function PATCH(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'AUTH_REQUIRED', message: 'Please log in first.' }, { status: 401, headers: NO_STORE });
  }
  const sb = createServerAdminSupabaseClient();


  let body: Record<string, unknown>;
  try {
    body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const update: Record<string, unknown> = {};
  const consents: Array<{ consent_type: 'marketing' | 'alerts'; granted: boolean }> = [];

  if (body.display_name !== undefined) {
    const name = String(body.display_name).trim();
    if (name.length < 2 || name.length > 100) {
      return NextResponse.json({ error: 'INVALID_NAME', message: 'Enter a name of 2 to 100 characters.' }, { status: 422, headers: NO_STORE });
    }
    update.display_name = name;
  }

  if (body.email !== undefined) {
    const email = String(body.email || '').trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'INVALID_EMAIL', message: 'Enter a valid email or leave it blank.' }, { status: 422, headers: NO_STORE });
    }
    update.email = email || null;
    update.email_verified_at = null; // a changed address is unverified until proven
  }

  if (body.preferred_language !== undefined) {
    if (!['en', 'si', 'ta'].includes(String(body.preferred_language))) {
      return NextResponse.json({ error: 'INVALID_LANGUAGE' }, { status: 422, headers: NO_STORE });
    }
    update.preferred_language = body.preferred_language;
  }

  if (body.contact_visibility !== undefined) {
    const cv = body.contact_visibility as Record<string, unknown>;
    const next = {
      call: typeof cv?.call === 'boolean' ? cv.call : user.contact_visibility.call,
      whatsapp: typeof cv?.whatsapp === 'boolean' ? cv.whatsapp : user.contact_visibility.whatsapp,
    };
    if (!next.call && !next.whatsapp) {
      return NextResponse.json(
        { error: 'CONTACT_REQUIRED', message: 'Choose at least one contact option. You can turn off contact on individual listings.' },
        { status: 422, headers: NO_STORE }
      );
    }
    update.contact_visibility = next;
  }

  if (body.notification_prefs !== undefined) {
    const np = body.notification_prefs as Record<string, unknown>;
    const next = { ...user.notification_prefs, transactional: true };
    if (typeof np?.alerts === 'boolean') next.alerts = np.alerts;
    if (typeof np?.marketing === 'boolean') next.marketing = np.marketing;
    if (next.alerts !== user.notification_prefs.alerts) consents.push({ consent_type: 'alerts', granted: next.alerts });
    if (next.marketing !== user.notification_prefs.marketing) consents.push({ consent_type: 'marketing', granted: next.marketing });
    update.notification_prefs = next;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'NOTHING_TO_UPDATE' }, { status: 422, headers: NO_STORE });
  }

  if(localSandbox(req)){
    const {email_verified_at,...fields}=update;
    Object.assign(user,fields);
    return NextResponse.json({user},{headers:NO_STORE});
  }
  if(!sb)return NextResponse.json({error:'NOT_CONFIGURED'},{status:503});
  update.updated_at = new Date().toISOString();
  const { error } = await sb.from('profiles').update(update).eq('id', user.id);
  if (error) {
    return NextResponse.json({ error: 'UPDATE_FAILED', message: 'Could not save. Please try again.' }, { status: 500, headers: NO_STORE });
  }

  if (consents.length) {
    await sb.from('consent_records').insert(
      consents.map((c) => ({ profile_id: user.id, consent_type: c.consent_type, policy_version: process.env.POLICY_VERSION || 'v1.0-draft', granted: c.granted, source: 'web' }))
    );
  }
  await sb.from('audit_logs').insert({
    actor_profile_id: user.id,
    action: 'profile.preferences_updated',
    object_type: 'profile',
    object_id: user.id,
    new_values: { fields: Object.keys(update).filter((k) => k !== 'updated_at') },
  });

  const { data: authLookup } = await sb.from('profiles').select('auth_user_id').eq('id', user.id).maybeSingle();
  const fresh = authLookup?.auth_user_id ? await resolveAuthUserFromProfile(sb, authLookup.auth_user_id) : null;
  return NextResponse.json({ user: fresh ?? user }, { headers: NO_STORE });
}
