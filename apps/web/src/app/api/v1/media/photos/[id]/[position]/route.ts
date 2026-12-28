import {previewUser} from '@/lib/preview-listings';
import {createR2PresignedUrl,isR2Configured} from '@/lib/r2';
import {createServerAdminSupabaseClient} from '@/lib/supabase';
import {NextRequest,NextResponse} from 'next/server';
import {localSandbox,sandbox} from '@/lib/sandbox';
import {getAuthenticatedUser,getAuthenticatedStaff,getRequestedPortal,hasStaffPermission,checkRateLimit} from '@/lib/auth';
import {activeTestListings} from '@/lib/local-feed';
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string;position:string}>}){
 const {id,position}=await params;
 const missing=()=>new NextResponse(null,{status:404});
 if(!/^([0-9]|1[0-4])$/.test(position))return missing();
 const demo=previewUser(req);
 if(demo&&sandbox.listings.has(id)){
   const draft=sandbox.listings.get(id)!;
   if(draft.owner_profile_id!==demo.id||draft.status==='removed')return missing();
   const index=(draft.attributes as {photo_order?:number[]})?.photo_order?.[Number(position)]??Number(position);
   const bytes=Array.from(sandbox.images.get(id)?.values()||[])[index];
   return bytes?new NextResponse(new Uint8Array(bytes),{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store'}}):missing();
 }
 const db=createServerAdminSupabaseClient();
 const row=db?(await db.from('listings').select('owner_profile_id,district_id,status,attributes,expires_at').eq('id',id).maybeSingle()).data:localSandbox(req)?sandbox.listings.get(id):null;
 if(!row||row.status==='removed')return missing();
 const user=await getAuthenticatedUser(req);
 const staff=await getAuthenticatedStaff(req,getRequestedPortal(req));
 const reviewer=staff&&hasStaffPermission(staff,'listings.review')&&(['central_admin','super_admin'].includes(staff.staff_role||'')||
    (staff.staff_role==='area_admin'&&staff.assigned_districts.includes(String(row.district_id))));
 if(user?.id!==row.owner_profile_id&&!reviewer){
   if(db){
     const visible=await db.from('public_listings_view').select('id').eq('id',id).maybeSingle();
     if(!visible.data)return missing();
   }else if(!activeTestListings().some(r=>r.id===id))return missing();
 }
 if(!(await checkRateLimit('preview:'+id,240,60000)).allowed)return new NextResponse(null,{status:429});
 const revision=req.nextUrl.searchParams.get('revision');
 if(revision){
   if(!reviewer&&user?.id!==row.owner_profile_id)return missing();
   if(!db){
     const edit=sandbox.replacements.get(id);
     return edit&&edit.position===Number(position)&&sandbox.edits.get(id)?.id===revision?new NextResponse(new Uint8Array(edit.bytes),{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store'}}):missing();
   }
   const rev=await db.from('listing_revisions').select('snapshot').eq('id',revision).eq('listing_id',id).eq('review_status','pending').maybeSingle();
   const photo=rev.data?.snapshot?.photo;
   if(photo?.position!==Number(position)||!photo.object_key.startsWith('processed/'+row.owner_profile_id+'/'+id+'/'))return missing();
   const staged=await fetch(createR2PresignedUrl({method:'GET',bucketRole:'temp',objectKey:photo.object_key}).url,{cache:'no-store'}).catch(()=>null);
   return staged?.ok?new NextResponse(staged.body,{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store'}}):missing();
 }
 const index=Reflect.get(row.attributes||{},'photo_order')?.[Number(position)]??Number(position);
 if(db){
   if(!isR2Configured())return missing();

   const {data}=await db.from('listing_media').select('object_key,bucket').eq('listing_id',id).eq('exif_stripped',true).in('moderation_status',['pending','approved']).order('sort_order').order('created_at').range(index,index).maybeSingle();
   if(!data||!data.object_key.startsWith('processed/'+row.owner_profile_id+'/'+id+'/'))return missing();
   const signed=createR2PresignedUrl({method:'GET',bucketRole:data.bucket==='photos-private'?'private':data.bucket==='photos-public'?'public':'temp',objectKey:data.object_key});
   const res=await fetch(signed.url,{cache:'no-store'}).catch(()=>null);
   if(!res?.ok)return missing();
   return new NextResponse(res.body,{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store'}});
 }
 const image=Array.from(sandbox.images.get(id)?.values()||[])[index];
 return image?new NextResponse(new Uint8Array(image),{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store'}}):missing();
}
