import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {processRequest} from './purge-due.mjs';
const env=process.env;
assert.equal(env.PB_TEST_RECORDS,'approved');
assert.equal(new URL(env.SUPABASE_URL).hostname,'splilaiowqucsdmdvdld.supabase.co');
const db=createClient(env.SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false}});
const run=crypto.randomUUID();
const name='Erasure test '+run;
const ok=async query=>{const {data,error}=await query;if(error)throw Error('Test operation failed '+error.code);return data};
const {user}=await ok(db.auth.admin.createUser({email:'purge-'+run+'@example.com',password:crypto.randomUUID()+'aA!1'}));
let request;
try{
 const p=await ok(db.from('profiles').insert({public_slug:'purge-'+run,auth_user_id:user.id,full_name:name,display_name:name}).select('id').single());
 const [receipt]=await ok(db.rpc('initiate_account_deletion',{p_profile_id:p.id,p_source:'in_app',p_reason:null,p_idempotency_key:'purge-test-'+run}));
 request=receipt.request_id;
 assert.equal(await processRequest(db,request,true),'scheduled');
 await ok(db.from('deletion_requests').update({due_at:new Date(Date.now()-60000).toISOString()}).eq('id',request).eq('profile_id',p.id));
 const hold=await ok(db.from('retention_exceptions').insert({deletion_request_id:request,category:'legal_hold',legal_basis:'Synthetic test only',owner_role:'test',retain_until:new Date(Date.now()+3600000).toISOString()}).select('id').single());
 assert.equal(await processRequest(db,request,true),'held');
 await ok(db.from('retention_exceptions').delete().eq('deletion_request_id',request).eq('id',hold.id));
 assert.equal(await processRequest(db,request),'due');
 assert.equal(await processRequest(db,request,true),'completed');
 assert.equal(await processRequest(db,request,true),'completed');
 assert.equal((await ok(db.from('profiles').select('id').eq('id',p.id))).length,0);
 assert.equal((await db.auth.admin.getUserById(user.id)).error?.status,404);
 assert.equal((await ok(db.from('deletion_tasks').select('status').eq('deletion_request_id',request))).filter(t=>t.status==='completed').length,7);
 console.log('PASS scheduled, held, dry run, due, auth and profile erasure, receipt and retry');
}finally{
 if(request){
   await ok(db.from('outbox_jobs').delete().eq('idempotency_key','del-'+request));
   await ok(db.from('deletion_requests').delete().eq('id',request));
 }
 await ok(db.from('profiles').delete().eq('full_name',name).eq('auth_user_id',user.id));
 await db.auth.admin.deleteUser(user.id);
}