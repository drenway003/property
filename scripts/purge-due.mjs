import {createClient} from '@supabase/supabase-js';
import {pathToFileURL} from 'node:url';
import {createR2PresignedUrl} from '../apps/web/src/lib/r2.ts';

const unwrap=async q=>{
 const {data,error}=await q;
 if(error)throw Error('Database operation failed: '+error.code);
 return data;
};
async function removeObject(objectKey,bucketRole){
 if(!objectKey||objectKey.includes('..')||objectKey.startsWith('/'))throw Error('Invalid storage reference');
 const signed=createR2PresignedUrl({objectKey,bucketRole,method:'DELETE'});
 const result=await fetch(signed.url,{method:'DELETE',signal:AbortSignal.timeout(15000)});
 if(!result.ok&&result.status!==404)throw Error('Storage deletion failed');
}
const bucket=b=>b==='photos-private'?'private':b==='photos-public'?'public':'temp';
export async function processRequest(db,id,apply=false){
 const request=await unwrap(db.from('deletion_requests').select('id,profile_id,status,due_at,access_revoked_at,updated_at').eq('id',id).single());
 if(request.status==='completed')return 'completed';
 if(!request.profile_id||!request.access_revoked_at||!['access_revoked','purging','exception_review'].includes(request.status))return 'ineligible';
 if(!(Date.parse(request.due_at)<=Date.now()))return 'scheduled';
 const held=async()=>!!(await unwrap(db.from('retention_exceptions').select('id').eq('deletion_request_id',id).gt('retain_until',new Date().toISOString()).limit(1))).length;
 if(await held())return 'held';
 const owner=request.profile_id;
 const user=await unwrap(db.from('profiles').select('id,auth_user_id,account_state,account_kind').eq('id',owner).single());
 if(user.account_state!=='deletion_in_progress'||user.account_kind!=='customer')return 'ineligible';
 if((await unwrap(db.from('staff_accounts').select('id').eq('profile_id',owner))).length)return 'ineligible';
 if(!apply)return 'due';
 if(request.status==='purging'&&Date.parse(request.updated_at)>Date.now()-3600000)return 'leased';
 const lease=new Date().toISOString();
 const claim=await unwrap(db.from('deletion_requests').update({status:'purging',updated_at:lease}).eq('id',id).eq('updated_at',request.updated_at).eq('status',request.status).select('id').maybeSingle());
 if(!claim)return 'leased';
 const guard=async()=>{if(await held())throw Error('Retention hold')};
 await guard();
 const listings=await unwrap(db.from('listings').select('id,status').eq('owner_profile_id',owner));
 if(listings.length>=1000||listings.some(l=>l.status!=='removed'))throw Error('Listing reconciliation required');
 const objects=new Map();
 for(const listing of listings){
   const media=await unwrap(db.from('listing_media').select('object_key,bucket').eq('listing_id',listing.id));
   const revisions=await unwrap(db.from('listing_revisions').select('snapshot').eq('listing_id',listing.id));
   if(media.length>=1000||revisions.length>=1000)throw Error('Media reconciliation required');
   for(const m of media)objects.set(m.object_key,bucket(m.bucket));
   for(const r of revisions)if(r.snapshot?.photo)objects.set(r.snapshot.photo.object_key,'both');
 }
 const old=await unwrap(db.from('retired_media').select('object_key,bucket').eq('owner_id',owner));
 const docs=await unwrap(db.from('private_documents').select('object_key,retain_until').eq('owner_profile_id',owner).is('purged_at',null));
 if(old.length>=1000||docs.length>=1000||docs.some(d=>Date.parse(d.retain_until)>Date.now()))throw Error('Document retention review required');
 for(const m of old)objects.set(m.object_key,bucket(m.bucket));
 for(const [key,role] of objects){
   if(!key.startsWith('processed/'+owner+'/'))throw Error('Unrecognized media owner');
   await guard();
   for(const target of role==='both'?['private','temp']:[role])await removeObject(key,target);
 }
 for(const doc of docs){
   if(!doc.object_key.split('/').includes(owner))throw Error('Document requires manual review');
   await guard();
   await removeObject(doc.object_key,'private');
 }
 await guard();
 if(user.auth_user_id){
   const result=await db.auth.admin.deleteUser(user.auth_user_id);
   if(result.error&&result.error.code!=='user_not_found')throw Error('Auth purge failed');
 }
 await guard();
 if(!await unwrap(db.rpc('finish_customer_purge',{request_id:id,owner_id:owner})))throw Error('Could not finalize erasure');
 return 'completed';
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const env=process.env,apply=process.argv.includes('--apply');
 if(apply&&(!env.PB_APPROVED_RETENTION_VERSION||env.PB_PURGE_PROJECT!==new URL(env.SUPABASE_URL).hostname||env.PLATFORM_MODE!=='FREE'))throw Error('Require approved retention version, exact project hostname and FREE mode');
 const db=createClient(env.SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const due=await unwrap(db.from('deletion_requests').select('id').in('status',['access_revoked','purging','exception_review']).lte('due_at',new Date().toISOString()).order('due_at'));
 const counts={};
 for(const {id} of due){
  try{const result=await processRequest(db,id,apply);counts[result]=(counts[result]||0)+1}
  catch{counts.failed=(counts.failed||0)+1;process.exitCode=1}
 }
 console.log({apply,counts});
}