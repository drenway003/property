import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createR2PresignedUrl, isR2Configured } from '@/lib/r2';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const ALLOWED_MIMES = new Map<string, string>([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB per Master Plan §12

export async function POST(req: NextRequest) {
  if (!isR2Configured()) {
    return NextResponse.json(
      {
        error: 'CLOUDFLARE_R2_NOT_CONFIGURED',
        message: 'Set CLOUDFLARE_R2_ACCOUNT_ID, CLOUDFLARE_R2_ACCESS_KEY_ID, and CLOUDFLARE_R2_SECRET_ACCESS_KEY in apps/web/.env.local.',
      },
      { status: 503 }
    );
  }

  let body: { listing_id?: string; mime_type?: string; size_bytes?: number; is_cover?: boolean; sort_order?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  }

  const ext = ALLOWED_MIMES.get(body.mime_type || '');
  if (!ext) {
    return NextResponse.json({ error: 'UNSUPPORTED_TYPE', message: 'Only JPEG, PNG, and WebP images are allowed.' }, { status: 422 });
  }

  const sizeBytes = Number(body.size_bytes || 0);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_BYTES) {
    return NextResponse.json({ error: 'INVALID_SIZE', message: 'Image must be between 1 byte and 10 MB.' }, { status: 422 });
  }

  const listingId = body.listing_id ? String(body.listing_id) : 'draft';
  const objectKey = `raw/${listingId}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;

  const signed = createR2PresignedUrl({
    method: 'PUT',
    bucketRole: 'temp',
    objectKey,
    expiresSeconds: 300,
  });

  // Record pending media metadata in Supabase when listing_id is a real UUID
  let mediaRow = null;
  if (body.listing_id && /^[0-9a-f-]{36}$/i.test(body.listing_id)) {
    const sb = createServerAdminSupabaseClient();
    if (sb) {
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
      mediaRow = data;
    }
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
