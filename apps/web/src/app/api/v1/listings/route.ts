import {previewUser} from '@/lib/preview-listings';
import {formRule} from '@/lib/terms';
import {details,denied} from '@/lib/terms';
import {controls} from '@/lib/controls';
import {parsePost} from '@/lib/posting';
import {localSandbox,sandbox} from '@/lib/sandbox';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { fetchListings } from '@/lib/repository';
import { createServerAdminSupabaseClient } from '@/lib/supabase';
import { assertOriginSafeForCookieMutation, getAuthenticatedUser } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const invalid = ['minPrice','maxPrice','bedrooms'].some(key => {
    const raw = sp.get(key);
    if (!raw) return false;
    const value = Number(raw);
    return !Number.isFinite(value) || value < 0 || (key === 'bedrooms' ? !Number.isSafeInteger(value) : value > Number.MAX_SAFE_INTEGER / 100);
  });
  if (invalid || (sp.get('maxPrice') && Number(sp.get('minPrice')) > Number(sp.get('maxPrice')))) {
    return NextResponse.json({error:'INVALID_FILTER',message:'Check the price range and bedroom count.'},{status:422});
  }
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
      { items: [], total: 0, error: 'LISTINGS_UNAVAILABLE' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    { items: listings, total: listings.length, data_source: createServerAdminSupabaseClient() ? 'supabase' : 'in-memory' },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

// Create a draft or pending_review listing in Supabase
export async function POST(req: NextRequest) {
  const preview=previewUser(req);
  const sb = preview?null:createServerAdminSupabaseClient();
  if (!sb && !preview && !localSandbox(req)) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED', message: 'Listing storage is unavailable. Nothing was saved.' }, { status: 503 });

  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403 });
  }

  if(preview && Number(req.headers.get("content-length"))>65536)return NextResponse.json({message:"Draft too large."},{status:413});
  const sessionUser = preview ?? await getAuthenticatedUser(req);
  if (!sessionUser) {
    return NextResponse.json(
      { error: 'AUTH_REQUIRED', message: 'Please log in before submitting a listing.' },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  }

  const catalog=await controls().catch(()=>null);
  const parsed=parsePost(body,false,catalog?.categories);
  if(!parsed || body.submit===true) return NextResponse.json({message:'Check the category, location, price and measurements. Save a draft before sending for review.'},{status:422});

  if(!catalog?.districts.some(d=>d.enabled&&d.id===parsed.district_id)||!catalog.categories.some(c=>c.enabled&&c.id===parsed.category_id&&c.listing_types.includes(parsed.listing_type)))return NextResponse.json({message:'This category or district is unavailable. Refresh the posting options.'},{status:422});
  const rule=formRule(catalog.rules,parsed.listing_type,parsed.category_id,body.answers);
  const reason=denied(rule,sessionUser);
  if(reason)return NextResponse.json({message:reason},{status:403});
  try{
    const attrs=details(parsed.listing_type,parsed.category_id,body.answers,rule,parsed.price_minor/100,Number(body.land_perches));
    if(attrs.answers.parking==='None'&&Number(body.parking_spots)>0)throw Error('Check parking capacity.');
    Object.assign(parsed.attributes,attrs);
  }catch(e){return NextResponse.json({message:(e as Error).message},{status:422})}
  const id=crypto.randomUUID();
  const draft={...parsed,id,slug:'property-'+id,owner_profile_id:sessionUser.id,status:'draft'};
  if(!sb){
    if(preview&&Array.from(sandbox.listings.values()).filter(r=>r.owner_profile_id===preview.id&&r.status!=='removed').length>=3)return NextResponse.json({message:'You have reached your listing limit.'},{status:409});
    const item={...draft,public_code:'TEST-'+id.slice(0,6),created_at:new Date().toISOString(),updated_at:new Date().toISOString(),currency:'LKR',sandbox:true};
    sandbox.listings.set(id,item);
    return NextResponse.json({item},{status:201});
  }
  const {data:item,error}=await sb.from('listings').insert(draft).select('id,public_code,slug,status').single();
  if(error)return NextResponse.json({message:'Could not save this draft. Check the listing details.'},{status:422});
  return NextResponse.json({item},{status:201,headers:{'Cache-Control':'no-store'}});
}
