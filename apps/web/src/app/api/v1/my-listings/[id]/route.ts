import {removePhotos} from '@/lib/durable';
import {previewUser} from '@/lib/preview-listings';
import {completeSpecs} from '@/lib/posting';
import {formRule} from '@/lib/terms';
import {details,denied} from '@/lib/terms';
import {controls} from '@/lib/controls';
import {localSandbox} from '@/lib/sandbox';
import {isDeepStrictEqual} from 'node:util';
import {changeTestListing} from '@/lib/test-listings';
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
  const preview=previewUser(req);
  const auth = preview ? {user:preview} : await requireUser(req);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const { id } = await context.params;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'INVALID_ID', message: 'Invalid listing ID.' }, { status: 400, headers: NO_STORE });
  }

  if(preview||localSandbox(req))return changeTestListing(req,id,user);
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const { data: existing, error: fetchErr } = await sb
    .from('listings')
    .select(
      'id, owner_profile_id, updated_at, published_revision_id, expires_at, parking_spots, furnishing, status, listing_type, category_id, bedrooms, bathrooms, floor_area_sqft, attributes, land_perches, title, description, price_minor, district_id, public_location_label, property_verified, beds_total, beds_available'
    )
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) {
    return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 503, headers: NO_STORE });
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
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const action = String(body.action || 'save_edit').trim();
  const nowIso = new Date().toISOString();

  let terms;
  if(action==='request_verification'){
    if(existing.status!=='active'||existing.property_verified||Date.parse(existing.expires_at)<=Date.now())return NextResponse.json({message:'Choose an active, unverified listing.'},{status:409});
    const attempt=await sb.from('property_verifications').insert({listing_id:id,requester_profile_id:user.id,district_id:existing.district_id,revision_id:existing.published_revision_id,evidence_types:[],minimal_note:'External property check requested'});
    if(attempt.error)return NextResponse.json({message:attempt.error.code==='23505'?'Verification is already pending.':'Could not request verification.'},{status:attempt.error.code==='23505'?409:503});
    return NextResponse.json({ok:true,message:'Verification requested. Staff will arrange a property check.'},{headers:NO_STORE});
  }
  if(!['save_edit','resume','submit_for_review','pause','mark_sold_rented','reconfirm'].includes(action))
    return NextResponse.json({message:'Choose a valid listing action.'},{status:422});
  if(['save_edit','resume','submit_for_review'].includes(action)){
    if(!completeSpecs(existing.category_id,action==='save_edit'?{...existing,...body}:existing,true))return NextResponse.json({message:'Complete the required property measurements first.'},{status:422});
    const config=await controls();
    const rule=formRule(config.rules,existing.listing_type,existing.category_id,body.answers??existing.attributes?.answers);
    const reason=denied(rule,user);
    if(reason)return NextResponse.json({message:reason},{status:403});
    try{
      terms=details(existing.listing_type,existing.category_id,body.answers??existing.attributes?.answers,rule,Number(body.price_rupees??existing.price_minor/100),Number(body.land_perches??existing.land_perches));
    }catch(e){return NextResponse.json({message:(e as Error).message},{status:422})}
  }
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
    if (error) return listingFailure(error);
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
    if (error) return listingFailure(error);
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
    if (error) return listingFailure(error);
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
    if (error) return listingFailure(error);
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
    if (error) return listingFailure(error);
    return NextResponse.json({ ok: true, item: updated }, { headers: NO_STORE });
  }

  // Content edit flow (never allowed on suspended listings)
  if (existing.status === 'suspended') {
    return NextResponse.json({ error: 'LISTING_SUSPENDED', message: 'Suspended listings cannot be edited.' }, { status: 403, headers: NO_STORE });
  }

  const patch: Record<string, unknown> = { updated_at: nowIso };
  if(terms)patch.attributes={...existing.attributes,...terms};
  let isMaterialEdit = !isDeepStrictEqual(terms?.answers??{},existing.attributes?.answers??{});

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
    const priceRupees = Number(body.price_rupees);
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
  if (['bedrooms','bathrooms','land_perches','floor_area_sqft','parking_spots','furnishing','beds_total'].some(key=>key in patch && patch[key]!==Reflect.get(existing,key))) isMaterialEdit=true;
  if (isMaterialEdit && existing.status === 'active') {
    const last=await sb.from('listing_revisions').select('revision_number,review_status,snapshot')
      .eq('listing_id',id).order('revision_number',{ascending:false}).limit(1).maybeSingle();
    if(last.error)return NextResponse.json({message:'Review history unavailable.'},{status:503});
    if(last.data?.review_status==='pending' && last.data.snapshot?.base===existing.updated_at)
      return NextResponse.json({message:'Your changes are already awaiting review.'},{status:409});
    const result=await sb.from('listing_revisions').insert({
      listing_id:id,revision_number:(last.data?.revision_number||0)+1,
      snapshot:{base:existing.updated_at,patch},submitted_by:user.id,submitted_at:nowIso,review_status:'pending'
    });
    if(result.error)return NextResponse.json({message:'Could not send changes. Refresh your listings.'},{status:result.error.code==='23505'?409:503});
    return NextResponse.json({ok:true,sent_for_review:true,message:'Changes sent for review. The previous version stays live.'},{headers:NO_STORE});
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
    return listingFailure(updErr);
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
  const preview=previewUser(req);
  const auth = preview ? {user:preview} : await requireUser(req);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const { id } = await context.params;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'INVALID_ID', message: 'Invalid listing ID.' }, { status: 400, headers: NO_STORE });
  }

  if(preview||localSandbox(req))return changeTestListing(req,id,user);
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const { data: existing } = await sb
    .from('listings')
    .select('id, owner_profile_id, district_id, status')
    .eq('id', id)
    .maybeSingle();

  if (!existing) {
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
    return listingFailure(error);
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

  if(!await removePhotos(sb,id,user.id,true).catch(()=>false))
    return NextResponse.json({message:'Listing hidden. Photo cleanup pending.'},{status:503,headers:NO_STORE});
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

function listingFailure(error:{message:string;code:string}){
 const known=['You have reached your listing limit.','Identity review required','Add 3 to 15 processed photos','Category or district unavailable'];
 const blocked=error.code==='P0001'&&known.includes(error.message);
 return NextResponse.json({error:blocked?'POSTING_REQUIREMENT':'UPDATE_FAILED',message:blocked?error.message:'Could not update this listing. Check its details and try again.'},{status:blocked?422:error.code==='23514'?422:500,headers:NO_STORE});
}
