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
export async function discardImage(key:string,role:'temp'|'private'){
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
