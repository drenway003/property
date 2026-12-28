import { NextRequest, NextResponse } from 'next/server';
import { fetchListingBySlug } from '@/lib/repository';

export async function GET(_req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const { listing, dbError } = await fetchListingBySlug(slug);
  if (dbError) {
    return NextResponse.json({ error: 'DB_ERROR', message: 'Could not load listing.' }, { status: 503 });
  }
  if (!listing) {
    return NextResponse.json({ error: 'LISTING_UNAVAILABLE', message: 'Listing not found or unavailable.' }, { status: 404 });
  }
  return NextResponse.json({ item: listing, data_source: 'supabase' }, { headers: { 'Cache-Control': 'no-store' } });
}
