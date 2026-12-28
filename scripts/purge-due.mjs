import {createClient} from '@supabase/supabase-js';
import {pathToFileURL} from 'node:url';
import {createR2PresignedUrl} from '../apps/web/src/lib/r2.ts';

const unwrap=async q=>{
 const {data,error}=await q;
 if(error)throw Error('Database operation failed: '+error.code);
 return data;
};
import {eraser} from '../apps/web/src/lib/erasure.mjs';
export const processRequest=eraser(createR2PresignedUrl);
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