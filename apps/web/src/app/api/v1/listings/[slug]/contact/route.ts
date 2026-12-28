import {activeTestListings} from '@/lib/local-feed';
import {sandbox} from '@/lib/sandbox';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createServerAdminSupabaseClient } from '@/lib/supabase';
import { IN_MEMORY_LISTINGS, IN_MEMORY_PROFILES } from '@/lib/in-memory-store';

const rateBucket = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const key = `${ip}:${slug}`;
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (entry && entry.resetAt > now && entry.count >= 15) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Too many contact requests. Please wait a minute and try again.' },
      { status: 429 }
    );
  }
  rateBucket.set(key, { count: entry && entry.resetAt > now ? entry.count + 1 : 1, resetAt: now + 60_000 });

  let channel: 'call' | 'whatsapp' = 'call';
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
    if (body?.channel === 'whatsapp' || body?.channel === 'call') channel = body.channel;
  } catch {
    // default call
  }

  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    const listing = [...activeTestListings(),...IN_MEMORY_LISTINGS].find((l) => l.slug === slug);
    if (!listing) return NextResponse.json({ error: 'LISTING_UNAVAILABLE' }, { status: 404 });
    const owner = [...sandbox.users.values(),...IN_MEMORY_PROFILES].find((p) => p.public_slug === listing.advertiser_slug);
    if(!(channel==='call'?listing.allow_call:listing.allow_whatsapp))return NextResponse.json({error:'CONTACT_UNAVAILABLE'},{status:404});
    if (!owner?.phone_e164) {
      return NextResponse.json({ error: 'CONTACT_UNAVAILABLE', message: 'Advertiser contact is not available.' }, { status: 404 });
    }
    const cleanDigits = owner.phone_e164.replace(/[^\d]/g, '');
    const safeShareUrl = `${req.nextUrl.origin}/listings/${listing.slug}`;
    return NextResponse.json(
      {
        channel,
        phone_display: owner.phone_e164,
        tel_href: listing.allow_call ? `tel:${owner.phone_e164}`:null,
        whatsapp_href: listing.allow_whatsapp ? `https://wa.me/${cleanDigits}`:null,
        default_message: `Hello ${owner.display_name}, I saw your listing "${listing.title}" on Property Book. Is it still available? ${safeShareUrl}`,
        safety_notice: 'Never pay money before you have visited the property and met the owner.',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { data: listing, error } = await sb
    .from('listings')
    .select('id, slug, title, status, allow_call, allow_whatsapp, owner_profile_id')
    .eq('slug', slug)
    .eq('status','active').or('expires_at.is.null,expires_at.gt.'+new Date().toISOString())
    .maybeSingle();

  if (error) return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 503 });
  if (!listing) return NextResponse.json({ error: 'LISTING_UNAVAILABLE' }, { status: 404 });

  const { data: owner } = await sb
    .from('profiles')
    .select('display_name, phone_e164, contact_visibility').eq('account_state','active')
    .eq('id', listing.owner_profile_id)
    .maybeSingle();

  listing.allow_call=listing.allow_call&&owner?.contact_visibility?.call!==false;
  listing.allow_whatsapp=listing.allow_whatsapp&&owner?.contact_visibility?.whatsapp!==false;
  if(!(channel==='call'?listing.allow_call:listing.allow_whatsapp))return NextResponse.json({error:'CONTACT_UNAVAILABLE'},{status:404});
  if (!owner?.phone_e164) {
    return NextResponse.json({ error: 'CONTACT_UNAVAILABLE', message: 'Advertiser contact is not available.' }, { status: 404 });
  }

  // Record minimal pseudonymous contact tap in Supabase
  const actorHash = crypto.createHash('sha256').update(`${ip}:${new Date().toISOString().slice(0, 10)}`).digest('hex').slice(0, 16);
  await sb.from('contact_events').insert({ listing_id: listing.id, channel, actor_hash: actorHash });

  const cleanDigits = owner.phone_e164.replace(/[^\d]/g, '');
  const safeShareUrl = `${req.nextUrl.origin}/listings/${listing.slug}`;

  return NextResponse.json(
    {
      channel,
      phone_display: owner.phone_e164,
      tel_href: listing.allow_call ? `tel:${owner.phone_e164}`:null,
      whatsapp_href: listing.allow_whatsapp ? `https://wa.me/${cleanDigits}`:null,
      default_message: `Hello ${owner.display_name}, I saw your listing "${listing.title}" on Property Book. Is it still available? ${safeShareUrl}`,
      safety_notice: 'Never pay money before you have visited the property and met the owner.',
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
