import {localSandbox,sandbox} from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

// Download my data (privacy rights export — excludes internal secrets/HMAC fingerprints).
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  if(localSandbox(req))return NextResponse.json({profile:user,listings:Array.from(sandbox.listings.values()).filter(l=>l.owner_profile_id===user.id)},{headers:{'Cache-Control':'no-store','Content-Disposition':'attachment; filename="property-book-test.json"'}});
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503 });
  }

  const [profileRes, listingsRes, savesRes, consentsRes] = await Promise.all([
    sb
      .from('profiles')
      .select('public_slug, full_name, display_name, phone_e164, email, preferred_language, advertiser_category, account_state, user_verification_status, business_status, contact_visibility, notification_prefs, joined_at')
      .eq('id', user.id)
      .maybeSingle(),
    sb
      .from('listings')
      .select('public_code, slug, listing_type, category_id, district_id, status, title, description, price_minor, price_period, public_location_label, created_at')
      .eq('owner_profile_id', user.id),
    sb.from('saves').select('listing_id, created_at').eq('profile_id', user.id),
    sb.from('consent_records').select('consent_type, policy_version, granted, recorded_at').eq('profile_id', user.id),
  ]);

  return new NextResponse(
    JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        profile: profileRes.data,
        listings: listingsRes.data || [],
        saves: savesRes.data || [],
        consents: consentsRes.data || [],
      },
      null,
      2
    ),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="property-book-my-data.json"',
        'Cache-Control': 'no-store',
      },
    }
  );
}
