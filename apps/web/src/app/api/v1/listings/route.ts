import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { fetchListings } from '@/lib/repository';
import { createServerAdminSupabaseClient } from '@/lib/supabase';
import { IN_MEMORY_QUEUES } from '@/lib/in-memory-store';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const { listings, dbError } = await fetchListings({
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

  if (dbError) {
    return NextResponse.json(
      { items: [], total: 0, error: dbError },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    { items: listings, total: listings.length, data_source: createServerAdminSupabaseClient() ? 'supabase' : 'in-memory' },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

// Create a draft or pending_review listing in Supabase (or in-memory stub when unconfigured)
export async function POST(req: NextRequest) {
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
    }
    const title = String(body.title || '').trim();
    const districtId = String(body.district_id || 'kandy');
    const priceRupees = Number(String(body.price_rupees || '0').replace(/[^\d.]/g, ''));
    if (!title || !Number.isFinite(priceRupees) || priceRupees <= 0) {
      return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Title and valid price are required.' }, { status: 422 });
    }
    const slugBase = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    const slug = `${slugBase}-${crypto.randomBytes(3).toString('hex')}`;
    const publicCode = `PB-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const status = body.submit === true ? 'pending_review' : 'draft';
    const item = {
      id: crypto.randomUUID(),
      public_code: publicCode,
      slug,
      status,
    };
    if (status === 'pending_review') {
      IN_MEMORY_QUEUES.listings.unshift({
        id: item.id,
        public_code: publicCode,
        title,
        district_id: districtId,
        status,
        created_at: new Date().toISOString(),
      });
    }
    return NextResponse.json({ item }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  }

  const title = String(body.title || '').trim();
  const listingType = String(body.listing_type || 'rent');
  const categoryId = String(body.category_id || (listingType === 'sharing' ? 'bed_space' : 'house'));
  const districtId = String(body.district_id || 'kandy');
  const areaLabel = String(body.public_location_label || districtId).trim();
  const priceRupees = Number(String(body.price_rupees || '0').replace(/[^\d.]/g, ''));

  if (!title || !Number.isFinite(priceRupees) || priceRupees <= 0) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', message: 'Title and valid price are required.' }, { status: 422 });
  }

  // Resolve owner profile by phone or fallback to first active profile only when no auth session exists yet
  let ownerProfileId: string | null = null;
  if (typeof body.owner_phone_e164 === 'string' && body.owner_phone_e164) {
    const { data: p } = await sb.from('profiles').select('id').eq('phone_e164', body.owner_phone_e164).maybeSingle();
    if (p?.id) ownerProfileId = p.id;
  }
  if (!ownerProfileId) {
    return NextResponse.json(
      { error: 'AUTH_REQUIRED', message: 'Please sign in with a registered profile before submitting to the database.' },
      { status: 401 }
    );
  }

  const slugBase = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  const slug = `${slugBase}-${crypto.randomBytes(3).toString('hex')}`;
  const status = body.submit === true ? 'pending_review' : 'draft';

  const { data, error } = await sb
    .from('listings')
    .insert({
      slug,
      owner_profile_id: ownerProfileId,
      listing_type: listingType,
      category_id: categoryId,
      district_id: districtId,
      status,
      title,
      description: String(body.description || ''),
      price_minor: Math.round(priceRupees * 100),
      price_period: listingType === 'sharing' ? 'person_month' : listingType === 'buy' ? 'total' : 'month',
      deposit_text: body.deposit_text ? String(body.deposit_text) : null,
      public_location_label: areaLabel,
      sharing_subtype: listingType === 'sharing' ? String(body.sharing_subtype || 'bed_space') : null,
      beds_total: listingType === 'sharing' && body.beds_total ? Number(body.beds_total) : null,
      beds_available: listingType === 'sharing' && body.beds_available !== undefined ? Number(body.beds_available) : null,
      attributes: typeof body.attributes === 'object' && body.attributes ? body.attributes : {},
    })
    .select('id, public_code, slug, status')
    .single();

  if (error) {
    return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 400 });
  }

  return NextResponse.json({ item: data }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
