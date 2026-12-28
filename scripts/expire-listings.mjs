import {createClient} from '@supabase/supabase-js';
import {pathToFileURL} from 'node:url';

// Always recheck both status and deadline when claiming a batch. Never touch renewed listings.
export async function expireListings(db,{only,clock=new Date(),apply=false}={}){
 const cutoff=clock.toISOString();
 let count=0;
 if(only!==undefined&&!/^[0-9a-f-]{36}$/i.test(only))throw Error('Invalid test listing');
 for(let i=0;i<100;i++){
   let query=db.from('listings').select('id').eq('status','active').lte('expires_at',cutoff).order('expires_at').limit(100);
   if(only)query=query.eq('id',only);
   const batch=await query;
   if(batch.error)throw Error('Expiry scan failed');
   if(!apply)return {preview:true,firstBatch:batch.data.length};
   if(!batch.data.length)return {expired:count};
   const changed=await db.from('listings').update({status:'expired',updated_at:cutoff})
     .in('id',batch.data.map(r=>r.id)).eq('status','active').lte('expires_at',cutoff).select('id');
   if(changed.error)throw Error('Expiry update failed');
   count+=changed.data.length;
 }
 throw Error('Batch limit reached. Run the worker again.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 console.log(await expireListings(db,{apply:process.argv.includes('--apply')}));
}
