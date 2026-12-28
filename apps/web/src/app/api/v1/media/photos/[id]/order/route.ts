import {NextRequest,NextResponse} from 'next/server';
import {requireUser,assertOriginSafeForCookieMutation,checkRateLimit} from '@/lib/auth';
import {localSandbox,sandbox} from '@/lib/sandbox';
import {createServerAdminSupabaseClient} from '@/lib/supabase';
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 const fail=(message:string,status=422)=>NextResponse.json({message},{status});
 const auth=await requireUser(req);
 if('response'in auth)return auth.response;
 if(!assertOriginSafeForCookieMutation(req))return fail('Invalid origin',403);
 if(!(await checkRateLimit('order:'+auth.user.id,60,60000)).allowed)return fail('Try again shortly.',429);
 if(Number(req.headers.get('content-length')||0)>1024)return fail('Request too large',413);
 const {id}=await params;
 const local=localSandbox(req),db=createServerAdminSupabaseClient();
 const row=local?sandbox.listings.get(id):(await db?.from('listings').select('owner_profile_id,status,attributes,updated_at').eq('id',id).maybeSingle())?.data;
 if(!row||auth.user.id!==row.owner_profile_id||!['draft','rejected','expired'].includes(row.status))return fail('Choose an editable draft.',403);
 const count=local?sandbox.images.get(id)?.size:(await db!.from('listing_media').select('id',{count:'exact',head:true}).eq('listing_id',id).eq('exif_stripped',true).in('moderation_status',['pending','approved'])).count;
 const {from,to,total}=await req.json().catch(()=>null)||{};
 if(!count||count!==total||count>15||![from,to].every(x=>Number.isInteger(x)&&x>=0&&x<count))return fail('Reload to check the current photos.',409);
 const order=Array.from({length:count},(_,i)=>row.attributes?.photo_order?.[i]??i);
 order.splice(to,0,order.splice(from,1)[0]);
 const patch={attributes:{...row.attributes,photo_order:order},updated_at:new Date().toISOString()};
 if(local)Object.assign(row,patch);
 else{
  const changed=await db!.from('listings').update(patch).eq('id',id).eq('owner_profile_id',auth.user.id).eq('status',row.status).eq('updated_at',row.updated_at).select('id').maybeSingle();
  if(!changed.data)return fail('Reload before trying again.',409);
 }
 return NextResponse.json({ok:true});
}