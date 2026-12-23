import { NextRequest, NextResponse } from 'next/server';
import { DEV_CONTACT_PHONES } from '@/lib/dev-fixtures';
import { fetchListingBySlug } from '@/lib/repository';

// Simple in-memory rate limit (per IP/slug window) for local dev; use Redis/DB rate limiter in production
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

  const { listing } = await fetchListingBySlug(slug);
  if (!listing) {
    return NextResponse.json({ error: 'LISTING_UNAVAILABLE' }, { status: 404 });
  }

  let channel = 'call';
  try {
    const body = await req.json();
    if (body?.channel === 'whatsapp' || body?.channel === 'call') channel = body.channel;
  } catch {
    // default call
  }

  const phone = DEV_CONTACT_PHONES[listing.advertiser_slug] || '+94770000100';
  const cleanDigits = phone.replace(/[^\d]/g, '');
  const safeShareUrl = `${req.nextUrl.origin}/listings/${listing.slug}`;

  return NextResponse.json(
    {
      channel,
      phone_display: phone,
      tel_href: `tel:${phone}`,
      whatsapp_href: `https://wa.me/${cleanDigits}`,
      default_message: `Hello ${listing.advertiser_name}, I saw your listing "${listing.title}" on Property Book. Is it still available? ${safeShareUrl}`,
      safety_notice: 'Never pay money before you have visited the property and met the owner.',
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
