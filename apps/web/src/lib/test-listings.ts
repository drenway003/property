import {isDeepStrictEqual} from 'node:util';
import {formRule} from '@/lib/terms';
import {details,denied} from './terms';
import {controls,localControls as defaults} from './controls';
import {NextRequest,NextResponse} from 'next/server';
import {sandbox} from './sandbox';
import type {AuthUser} from './auth';
import {parsePost} from './posting';

export async function changeTestListing(req:NextRequest,id:string,user:AuthUser){
  const localControls=process.env.PB_DEMO_LOGIN==='true'?await controls():defaults;
  const row=sandbox.listings.get(id);
  const fail=(message:string,status=422)=>NextResponse.json({message},{status});
  const body=req.method==='DELETE'?{action:'remove'}:await req.json().catch(()=>null);
  if(!row||row.owner_profile_id!==user.id||row.status==='removed')return fail('Listing not found',404);
  if(!body||typeof body!=='object'||Array.isArray(body))return fail('Invalid request.');
  const state=String(row.status);
  if(['pause','mark_sold_rented','remove'].includes(body.action)){sandbox.edits.delete(id);sandbox.replacements.delete(id);row.verification=null;row.property_verified=false;}
  const action=body?.action;
  if(action==='request_verification'){
    if(state!=='active'||row.property_verified||['pending','under_review'].includes((row.verification as any)?.status))return fail('Verification unavailable.',409);
    row.verification={id:crypto.randomUUID(),status:'pending'};
    return NextResponse.json({ok:true});
  }
  const sending=['submit_for_review','resume'].includes(action)||(action==='save_edit'&&state!=='active'&&body.submit_for_review);
  const rule=formRule(localControls.rules,String(row.listing_type),String(row.category_id),body.answers??(row.attributes as any)?.answers);
  let attrs;
  if(sending||action==='save_edit'){
    const reason=denied(rule,user);if(reason)return fail(reason,403);
    try{attrs=details(String(row.listing_type),String(row.category_id),body.answers??(row.attributes as any)?.answers,rule,Number(body.price_rupees??Number(row.price_minor)/100),Number(body.land_perches??row.land_perches))}
    catch(e){return fail((e as Error).message)}
  }
  if(sending){
    if(!(action==='resume'?state==='paused':['draft','expired','rejected'].includes(state)))return fail('Check the current status.');
    if(localControls.require_nic&&!user.verified&&user.user_verification_status!=='pending')return fail('Submit your identity from Profile before listing review.');
    if(!localControls.categories.some(c=>c.enabled&&c.id===row.category_id)||!localControls.districts.some(d=>d.enabled&&d.id===row.district_id))return fail('Posting is disabled for this category or district.');
    if((sandbox.images.get(id)?.size||0)<3)return fail('Add at least three different photos.');
    const used=Array.from(sandbox.listings.values()).filter(r=>r.owner_profile_id===user.id&&['active','pending_review'].includes(String(r.status))).length;
    if(used>=(user.business?10:3))return fail('You have reached your listing limit.');
  }
  if(action==='remove'){row.status='removed';sandbox.images.delete(id);if(process.env.PB_DEMO_LOGIN==='true')sandbox.listings.delete(id)}
  else if(action==='save_edit'&&state!=='suspended'){
    const parsed=parsePost({...row,...body,category_id:row.category_id,listing_type:row.listing_type,price_rupees:body.price_rupees??Number(row.price_minor)/100},true,localControls.categories);
    if(!parsed)return fail('Check listing fields.');
    if(state==='active'&&(['title','description','price_minor','district_id','public_location_label','land_perches','floor_area_sqft','bedrooms','bathrooms','parking_spots','beds_total'].some(k=>(Reflect.get(parsed,k)??null)!==(row[k]??null))||!isDeepStrictEqual(attrs?.answers??{},(row.attributes as any)?.answers??{}))){
      const previous=sandbox.edits.get(id);
      if(previous&&!previous.note)return fail('Your changes are already awaiting review.',409);
      sandbox.edits.set(id,{id:crypto.randomUUID(),patch:{...parsed,attributes:{...(row.attributes as object),...attrs}}});
      return NextResponse.json({ok:true,sent_for_review:true,message:'Changes sent for review. The previous version stays live.'});
    }
    Object.assign(row,parsed,{attributes:{...(row.attributes as object),...attrs}});
  }else if(action==='pause'&&['active','pending_review'].includes(state))row.status='paused';
  else if(action==='mark_sold_rented'&&['active','paused'].includes(state))row.status='sold_rented';
  else if(action==='reconfirm'&&state==='active')row.confirmed_at=new Date().toISOString();
  else if(!sending)return fail('Invalid action.');
  if(sending)row.status='pending_review';
  row.updated_at=new Date().toISOString();
  return NextResponse.json({item:row});
}
