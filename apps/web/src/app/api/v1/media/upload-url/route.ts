import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, checkRateLimit, requireUser } from '@/lib/auth';
import { createR2PresignedUrl, isR2Configured } from '@/lib/r2';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const ALLOWED_MIMES = new Map<string, string>([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB per Master Plan §12
const MAX_PHOTOS_PER_LISTING = 15;

export async function POST(req: NextRequest) {
  // Phase 1 fix: require signed-in session before issuing any R2 upload URL.
  const auth = await requireUser(req);
  if ('response' in auth) return auth.response;
  if (!assertOriginSafeForCookieMutation(req)) return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403 });
  const { user } = auth;

  const limit = (await checkRateLimit(`media:user:${user.id}`, 30, 10 * 60_000));
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Upload limit reached. Please wait a few minutes.' },
      { status: 429, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      {
        error: 'CLOUDFLARE_R2_NOT_CONFIGURED',
        message: 'Cloudflare R2 credentials are not configured on the server yet.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: { listing_id?: string; mime_type?: string; size_bytes?: number; is_cover?: boolean; sort_order?: number };
  try {
    body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: { 'Cache-Control': 'no-store' } });
  }

  const ext = ALLOWED_MIMES.get(body.mime_type || '');
  if (!ext) {
    return NextResponse.json({ error: 'UNSUPPORTED_TYPE', message: 'Only JPEG, PNG, and WebP images are allowed.' }, { status: 422, headers: { 'Cache-Control': 'no-store' } });
  }

  const sizeBytes = Number(body.size_bytes || 0);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_BYTES) {
    return NextResponse.json({ error: 'INVALID_SIZE', message: 'Image must be between 1 byte and 10 MB.' }, { status: 422, headers: { 'Cache-Control': 'no-store' } });
  }

  const sb = createServerAdminSupabaseClient();
  if (!sb || !body.listing_id || !/^[0-9a-f-]{36}$/i.test(body.listing_id)) return NextResponse.json({error:'DRAFT_REQUIRED'},{status:422});
  let mediaRow = null;
  if (body.listing_id && /^[0-9a-f-]{36}$/i.test(body.listing_id) && sb) {
    // Enforce listing ownership and 15-photo cap
    const { data: listing } = await sb
      .from('listings')
      .select('id, owner_profile_id')
      .eq('id', body.listing_id)
      .maybeSingle();

    if (!listing || listing.owner_profile_id !== user.id) {
      return NextResponse.json({ error: 'FORBIDDEN', message: 'You do not own this listing.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }

    const { count } = await sb
      .from('listing_media')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', body.listing_id)
      .neq('moderation_status', 'purged');

    if ((count ?? 0) >= MAX_PHOTOS_PER_LISTING) {
      return NextResponse.json(
        { error: 'PHOTO_LIMIT_REACHED', message: `Maximum ${MAX_PHOTOS_PER_LISTING} photos per listing.` },
        { status: 422, headers: { 'Cache-Control': 'no-store' } }
      );
    }
  }

  const listingId = body.listing_id ? String(body.listing_id) : 'draft';
  const objectKey = `raw/${user.id}/${listingId}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;

  const signed = createR2PresignedUrl({
    method: 'PUT',
    bucketRole: 'temp',
    objectKey,
    expiresSeconds: 300,
  });

  if (body.listing_id && /^[0-9a-f-]{36}$/i.test(body.listing_id) && sb) {
    const { data } = await sb
      .from('listing_media')
      .insert({
        listing_id: body.listing_id,
        bucket: 'uploads-temp',
        object_key: objectKey,
        mime_type: body.mime_type,
        size_bytes: sizeBytes,
        is_cover: Boolean(body.is_cover),
        sort_order: Number(body.sort_order || 0),
        moderation_status: 'pending',
      })
      .select('id, object_key, moderation_status')
      .single();
    if (!data) return NextResponse.json({error:'UPLOAD_UNAVAILABLE'},{status:409});
    mediaRow = data;
  }

  return NextResponse.json(
    {
      upload_url: signed.url,
      bucket: signed.bucket,
      object_key: signed.objectKey,
      expires_in: signed.expiresIn,
      media: mediaRow,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
