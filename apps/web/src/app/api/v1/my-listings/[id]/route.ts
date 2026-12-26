import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, requireUser } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };
const VALID_FURNISHING = new Set(['unfurnished', 'semi_furnished', 'furnished']);

function parseOptionalInt(val: unknown, min = 0, max = 100000): number | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return undefined;
  const intVal = Math.trunc(n);
  if (intVal < min || intVal > max) return undefined;
  return intVal;
}

function parseOptionalNumeric(val: unknown, min = 0, max = 100000): number | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return n;
}

// Customer self-service listing edit & status control.
// Strictly verifies owner_profile_id === user.id on every mutation.
export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }
  const auth = await requireUser(req);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const { id } = await context.params;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'INVALID_ID', message: 'Invalid listing ID.' }, { status: 400, headers: NO_STORE });
  }

  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const { data: existing, error: fetchErr } = await sb
    .from('listings')
    .select(
      'id, owner_profile_id, status, listing_type, title, description, price_minor, district_id, public_location_label, property_verified, beds_total, beds_available'
    )
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) {
    return NextResponse.json({ error: 'DB_ERROR', message: fetchErr.message }, { status: 503, headers: NO_STORE });
  }
  if (!existing || existing.status === 'removed') {
    return NextResponse.json({ error: 'NOT_FOUND', message: 'Listing not found.' }, { status: 404, headers: NO_STORE });
  }
  if (existing.owner_profile_id !== user.id) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'You can only edit your own listings.' }, { status: 403, headers: NO_STORE });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const action = String(body.action || 'save_edit').trim();
  const nowIso = new Date().toISOString();

  // Status control actions (no direct self-approval of draft/rejected/suspended listings!)
  if (action === 'pause') {
    if (!['active', 'pending_review'].includes(existing.status)) {
      return NextResponse.json({ error: 'INVALID_TRANSITION', message: 'Only active or pending listings can be paused.' }, { status: 422, headers: NO_STORE });
    }
    const { data: updated, error } = await sb
      .from('listings')
      .update({ status: 'paused', updated_at: nowIso })
      .eq('id', id)
      .eq('owner_profile_id', user.id)
      .select('id, status, updated_at')
      .single();
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });
    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      action: 'listing.owner_paused',
      object_type: 'listing',
      object_id: id,
      district_id: existing.district_id,
      old_values: { status: existing.status },
      new_values: { status: 'paused' },
    });
    return NextResponse.json({ ok: true, item: updated }, { headers: NO_STORE });
  }

  if (action === 'resume') {
    if (existing.status !== 'paused') {
      return NextResponse.json({ error: 'INVALID_TRANSITION', message: 'Only paused listings can be resumed.' }, { status: 422, headers: NO_STORE });
    }
    const { data: updated, error } = await sb
      .from('listings')
      .update({ status: 'pending_review', updated_at: nowIso })
      .eq('id', id)
      .eq('owner_profile_id', user.id)
      .select('id, status, updated_at')
      .single();
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });
    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      action: 'listing.owner_resumed',
      object_type: 'listing',
      object_id: id,
      district_id: existing.district_id,
      old_values: { status: existing.status },
      new_values: { status: 'pending_review' },
    });
    return NextResponse.json({ ok: true, item: updated, message: 'Sent back for quick review before going live.' }, { headers: NO_STORE });
  }

  if (action === 'mark_sold_rented') {
    if (!['active', 'paused'].includes(existing.status)) {
      return NextResponse.json({ error: 'INVALID_TRANSITION', message: 'Only active or paused listings can be marked sold/rented.' }, { status: 422, headers: NO_STORE });
    }
    const { data: updated, error } = await sb
      .from('listings')
      .update({ status: 'sold_rented', updated_at: nowIso })
      .eq('id', id)
      .eq('owner_profile_id', user.id)
      .select('id, status, updated_at')
      .single();
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });
    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      action: 'listing.owner_sold_rented',
      object_type: 'listing',
      object_id: id,
      district_id: existing.district_id,
      old_values: { status: existing.status },
      new_values: { status: 'sold_rented' },
    });
    return NextResponse.json({ ok: true, item: updated }, { headers: NO_STORE });
  }

  if (action === 'submit_for_review') {
    if (!['draft', 'rejected', 'expired'].includes(existing.status)) {
      return NextResponse.json({ error: 'INVALID_TRANSITION', message: 'This listing cannot be submitted from its current state.' }, { status: 422, headers: NO_STORE });
    }
    const { data: updated, error } = await sb
      .from('listings')
      .update({ status: 'pending_review', rejection_reason: null, updated_at: nowIso })
      .eq('id', id)
      .eq('owner_profile_id', user.id)
      .select('id, status, updated_at')
      .single();
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });
    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      action: 'listing.owner_submitted',
      object_type: 'listing',
      object_id: id,
      district_id: existing.district_id,
      old_values: { status: existing.status },
      new_values: { status: 'pending_review' },
    });
    return NextResponse.json({ ok: true, item: updated }, { headers: NO_STORE });
  }

  if (action === 'reconfirm') {
    if (existing.status !== 'active') {
      return NextResponse.json({ error: 'INVALID_TRANSITION', message: 'Only active listings can be confirmed available.' }, { status: 422, headers: NO_STORE });
    }
    const { data: updated, error } = await sb
      .from('listings')
      .update({ confirmed_at: nowIso, updated_at: nowIso })
      .eq('id', id)
      .eq('owner_profile_id', user.id)
      .select('id, status, confirmed_at, updated_at')
      .single();
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });
    return NextResponse.json({ ok: true, item: updated }, { headers: NO_STORE });
  }

  // Content edit flow (never allowed on suspended listings)
  if (existing.status === 'suspended') {
    return NextResponse.json({ error: 'LISTING_SUSPENDED', message: 'Suspended listings cannot be edited.' }, { status: 403, headers: NO_STORE });
  }

  const patch: Record<string, unknown> = { updated_at: nowIso };
  let isMaterialEdit = false;

  if (body.title !== undefined) {
    const title = String(body.title).trim();
    if (title.length < 5 || title.length > 140) {
      return NextResponse.json({ error: 'INVALID_TITLE', message: 'Title must be 5–140 characters.' }, { status: 422, headers: NO_STORE });
    }
    patch.title = title;
    if (title !== existing.title) isMaterialEdit = true;
  }

  if (body.description !== undefined) {
    const desc = String(body.description).trim().slice(0, 4000);
    patch.description = desc;
    if (desc !== existing.description) isMaterialEdit = true;
  }

  if (body.price_rupees !== undefined) {
    const priceRupees = Number(String(body.price_rupees).replace(/[^\d.]/g, ''));
    if (!Number.isFinite(priceRupees) || priceRupees <= 0 || priceRupees > 100_000_000_000) {
      return NextResponse.json({ error: 'INVALID_PRICE', message: 'Enter a valid price in LKR.' }, { status: 422, headers: NO_STORE });
    }
    const priceMinor = Math.round(priceRupees * 100);
    patch.price_minor = priceMinor;
    if (priceMinor !== Number(existing.price_minor)) isMaterialEdit = true;
  }

  if (body.district_id !== undefined) {
    const districtId = String(body.district_id).trim();
    const { data: dist } = await sb.from('districts').select('id').eq('id', districtId).eq('enabled', true).maybeSingle();
    if (!dist) {
      return NextResponse.json({ error: 'INVALID_DISTRICT', message: 'Choose a valid enabled district.' }, { status: 422, headers: NO_STORE });
    }
    patch.district_id = districtId;
    if (districtId !== existing.district_id) isMaterialEdit = true;
  }

  if (body.public_location_label !== undefined) {
    const label = String(body.public_location_label).trim().slice(0, 100);
    if (!label) {
      return NextResponse.json({ error: 'INVALID_LOCATION', message: 'Area label is required.' }, { status: 422, headers: NO_STORE });
    }
    patch.public_location_label = label;
    if (label !== existing.public_location_label) isMaterialEdit = true;
  }

  if (body.negotiable !== undefined) patch.negotiable = Boolean(body.negotiable);
  if (body.deposit_text !== undefined) {
    patch.deposit_text = body.deposit_text ? String(body.deposit_text).trim().slice(0, 80) : null;
  }
  if (body.allow_call !== undefined) patch.allow_call = Boolean(body.allow_call);
  if (body.allow_whatsapp !== undefined) patch.allow_whatsapp = Boolean(body.allow_whatsapp);

  const bedrooms = parseOptionalInt(body.bedrooms, 0, 50);
  if (bedrooms !== undefined) patch.bedrooms = bedrooms;
  const bathrooms = parseOptionalInt(body.bathrooms, 0, 50);
  if (bathrooms !== undefined) patch.bathrooms = bathrooms;
  const parking = parseOptionalInt(body.parking_spots, 0, 50);
  if (parking !== undefined) patch.parking_spots = parking;
  const floorSqft = parseOptionalInt(body.floor_area_sqft, 0, 500000);
  if (floorSqft !== undefined) patch.floor_area_sqft = floorSqft;
  const landPerches = parseOptionalNumeric(body.land_perches, 0, 100000);
  if (landPerches !== undefined) patch.land_perches = landPerches;

  if (body.furnishing !== undefined) {
    const f = body.furnishing ? String(body.furnishing).trim() : null;
    if (f && !VALID_FURNISHING.has(f)) {
      return NextResponse.json({ error: 'INVALID_FURNISHING', message: 'Invalid furnishing option.' }, { status: 422, headers: NO_STORE });
    }
    patch.furnishing = f;
  }

  if (existing.listing_type === 'sharing') {
    const bedsTotal = parseOptionalInt(body.beds_total, 1, 200);
    if (bedsTotal !== undefined && bedsTotal !== null) patch.beds_total = bedsTotal;
    const bedsAvail = parseOptionalInt(body.beds_available, 0, 200);
    if (bedsAvail !== undefined && bedsAvail !== null) {
      const cap = (typeof patch.beds_total === 'number' ? patch.beds_total : existing.beds_total) ?? 200;
      patch.beds_available = Math.min(bedsAvail, cap);
    }
  }

  // Material edits on an active listing require re-review and clear stale property verification.
  let sentForReview = false;
  if (isMaterialEdit && existing.status === 'active') {
    patch.status = 'pending_review';
    patch.property_verified = false;
    patch.property_verified_at = null;
    sentForReview = true;
  } else if (body.submit_for_review === true && ['draft', 'rejected', 'expired'].includes(existing.status)) {
    patch.status = 'pending_review';
    patch.rejection_reason = null;
    sentForReview = true;
  }

  const { data: updated, error: updErr } = await sb
    .from('listings')
    .update(patch)
    .eq('id', id)
    .eq('owner_profile_id', user.id)
    .select(
      'id, public_code, slug, listing_type, category_id, district_id, status, title, description, price_minor, currency, price_period, negotiable, deposit_text, bedrooms, bathrooms, parking_spots, land_perches, floor_area_sqft, furnishing, public_location_label, allow_call, allow_whatsapp, property_verified, sharing_subtype, beds_total, beds_available, confirmed_at, published_at, expires_at, rejection_reason, created_at, updated_at'
    )
    .single();

  if (updErr) {
    return NextResponse.json({ error: 'DB_ERROR', message: updErr.message }, { status: 500, headers: NO_STORE });
  }

  await sb.from('audit_logs').insert({
    actor_profile_id: user.id,
    action: 'listing.owner_edit',
    object_type: 'listing',
    object_id: id,
    district_id: (patch.district_id as string) || existing.district_id,
    new_values: { is_material_edit: isMaterialEdit, sent_for_review: sentForReview },
  });

  return NextResponse.json(
    {
      ok: true,
      item: updated,
      sent_for_review: sentForReview,
      message: sentForReview
        ? 'Changes saved and sent for admin review before going live.'
        : 'Listing updated.',
    },
    { headers: NO_STORE }
  );
}

// Soft-remove owner's own listing (preserves audit trail).
export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }
  const auth = await requireUser(req);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const { id } = await context.params;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'INVALID_ID', message: 'Invalid listing ID.' }, { status: 400, headers: NO_STORE });
  }

  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const { data: existing } = await sb
    .from('listings')
    .select('id, owner_profile_id, district_id, status')
    .eq('id', id)
    .maybeSingle();

  if (!existing || existing.status === 'removed') {
    return NextResponse.json({ error: 'NOT_FOUND', message: 'Listing not found.' }, { status: 404, headers: NO_STORE });
  }
  if (existing.owner_profile_id !== user.id) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'You can only remove your own listings.' }, { status: 403, headers: NO_STORE });
  }

  const { error } = await sb
    .from('listings')
    .update({ status: 'removed', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('owner_profile_id', user.id);

  if (error) {
    return NextResponse.json({ error: 'DB_ERROR', message: error.message }, { status: 500, headers: NO_STORE });
  }

  await sb.from('audit_logs').insert({
    actor_profile_id: user.id,
    action: 'listing.owner_removed',
    object_type: 'listing',
    object_id: id,
    district_id: existing.district_id,
    old_values: { status: existing.status },
    new_values: { status: 'removed' },
  });

  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
