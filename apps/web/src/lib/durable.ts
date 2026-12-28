import {createR2PresignedUrl} from './r2';
import {createServerAdminSupabaseClient} from './supabase';
type Store=NonNullable<ReturnType<typeof createServerAdminSupabaseClient>>;
export async function keepImage(key:string){
 const source=createR2PresignedUrl({method:'GET',bucketRole:'temp',objectKey:key});
 const target=createR2PresignedUrl({method:'PUT',bucketRole:'private',objectKey:key});
 const read=await fetch(source.url,{cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!read.ok)throw Error('Missing staged image');
 const bytes=await read.arrayBuffer();
 if(!bytes.byteLength||bytes.byteLength>10485760)throw Error('Invalid size');
 const upload=await fetch(target.url,{method:'PUT',body:bytes,headers:{'Content-Type':'image/webp'},signal:AbortSignal.timeout(15000)});
 if(!upload.ok)throw Error('Photo storage unavailable');
}
export async function discardImage(key:string,role:'temp'|'private'|'public'){
 const target=createR2PresignedUrl({method:'DELETE',bucketRole:role,objectKey:key});
 return fetch(target.url,{method:'DELETE',signal:AbortSignal.timeout(6000)}).then(r=>r.ok).catch(()=>false);
}
export async function promoteGallery(db:Store,id:string,owner:string){
 const images=await db.from('listing_media').select('id,bucket,object_key').eq('listing_id',id).eq('exif_stripped',true).in('moderation_status',['approved','pending']);
 if(images.error||images.data.length<3||images.data.length>15)throw Error('Check gallery');
 for(const image of images.data){
   if(image.bucket!=='uploads-temp')continue;
   const key=image.object_key;
   if(!key.startsWith('processed/'+owner+'/'+id+'/'))throw Error('Unexpected key');
   await keepImage(key);
   const result=await db.from('listing_media').update({bucket:'photos-private',moderation_status:'approved'}).eq('id',image.id).eq('object_key',key).select('id').single();
   if(result.error)throw Error('Attachment failed');
   await discardImage(key,'temp');
 }
}

export async function removePhotos(db:Store,id:string,owner:string,whole=false){
  const prefix='processed/'+owner+'/'+id+'/';
  const listing=await db.from('listings').select('status').eq('id',id).eq('owner_profile_id',owner).single();
  if(!listing.data || (whole && listing.data.status!=='removed'))return false;
  const pending=await db.from('deletion_requests').select('id').eq('profile_id',owner).limit(1);
  if(pending.error||pending.data.length)return false; // account worker checks retention exceptions
  const old=await db.from('retired_media').select('object_key,bucket').eq('owner_id',owner).like('object_key',prefix+'%');
  if(old.error||old.data.length>=1000)return false;
  const keys=new Map<string,string>();
  for(const m of old.data)keys.set(m.object_key,m.bucket);
  if(whole){
    const media=await db.from('listing_media').select('object_key,bucket').eq('listing_id',id);
    const edits=await db.from('listing_revisions').select('snapshot').eq('listing_id',id);
    if(media.error||edits.error||edits.data.length>=1000||media.data.length>=1000)return false;
    for(const r of edits.data)if(r.snapshot?.photo)keys.set(r.snapshot.photo.object_key,'uploads-temp');
    for(const m of media.data)keys.set(m.object_key,m.bucket);
  }
  for(const [key,bucket] of keys){
    if(!key.startsWith(prefix)||key.includes('..'))return false;
    const deleted=await Promise.all([discardImage(key,'temp'),discardImage(key,'private'),
      bucket==='photos-public'?discardImage(key,'public'):true]);
    if(!deleted.every(Boolean))return false;
  }
  if(old.data.length && (await db.from('retired_media').delete().eq('owner_id',owner).in('object_key',old.data.map(m=>m.object_key))).error)return false;
  return true;
}
