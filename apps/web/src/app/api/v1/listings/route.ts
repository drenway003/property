import { NextRequest, NextResponse } from 'next/server';
import { fetchListings } from '@/lib/repository';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const { listings, source } = await fetchListings({
    listingType: sp.get('type') || undefined,
    category: sp.get('category') || undefined,
    district: sp.get('district') || undefined,
    minPriceMinor: sp.get('minPrice') ? Number(sp.get('minPrice')) * 100 : undefined,
    maxPriceMinor: sp.get('maxPrice') ? Number(sp.get('maxPrice')) * 100 : undefined,
    bedrooms: sp.get('bedrooms') ? Number(sp.get('bedrooms')) : undefined,
    parking: sp.get('parking') === 'true',
    verifiedOnly: sp.get('verifiedOnly') === 'true',
    recent7d: sp.get('recent7d') === 'true',
    q: sp.get('q') || undefined,
    sort: (sp.get('sort') as 'newest' | 'price_asc' | 'price_desc' | 'confirmed') || 'newest',
  });

  return NextResponse.json(
    { items: listings, total: listings.length, data_source: source },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
