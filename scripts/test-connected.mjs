import {createHmac} from 'node:crypto';
import {chromium} from '@playwright/test';
function code(secret){
 const bits=Array.from(secret.replace(/=+$/,''),x=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(x).toString(2).padStart(5,'0')).join('');
 const key=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2)));
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const h=createHmac('sha1',key).update(counter).digest();
 return String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0');
}
// Only for an explicitly approved disposable test run on this project.
import assert from 'node:assert/strict';
import {randomUUID,randomInt} from 'node:crypto';
import sharp from 'sharp';
import {createClient} from '@supabase/supabase-js';
import {createR2PresignedUrl} from '../apps/web/src/lib/r2.ts';
const env=process.env;
assert.equal(env.PB_TEST_RECORDS,'approved');
assert.equal(new URL(env.SUPABASE_URL).hostname,'splilaiowqucsdmdvdld.supabase.co');
assert.equal(env.CLOUDFLARE_R2_ACCOUNT_ID,'3f3cbb6e6d634add51e2115550a1a157');
const db=createClient(env.SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const hosted=env.PB_HOSTED_TEST==='approved';
const origin=hosted?'https://book.staginternational.co':'http://127.0.0.1:'+(process.env.PB_CANDIDATE==='1'?'3131':'3101');
const client=()=>createClient(env.SUPABASE_URL,env.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
async function staffSession(portal){
 const sb=client();
 const result=await check(sb.auth.signInWithPassword({email:staffMail(portal),password}),'staff password');
 const key={super_admin:'sa',central_admin:'ca',area_admin:'aa',support:'sup',finance:'fin'}[portal];
 const session=token=>({cookie:'pb_'+key+'_access='+token,portal});
 if(env.PB_HOSTED_TEST==='approved'&&env.PB_TEST_PASSWORD_ONLY==='true'){
   await api('admin/queues',session(result.session.access_token));
   return session(result.session.access_token);
 }
 await api('admin/queues',session(result.session.access_token),undefined,401);
 const factor=await check(sb.auth.mfa.enroll({factorType:'totp'}),'factor');
 const verified=await check(sb.auth.mfa.challengeAndVerify({factorId:factor.id,code:code(factor.totp.secret)}),'staff totp');
 return session(verified.access_token);
}
async function hostedCustomer(language,number){
 const sb=client(),email=staffMail('test'+language);
 const {user}=await check(db.auth.admin.createUser({email,password,email_confirm:true}),'customer auth');
 accounts.push(user.id);
 await check(db.from('profiles').insert({auth_user_id:user.id,full_name:name,display_name:name,public_slug:'test-'+randomUUID(),preferred_language:language,phone_e164:'+94'+number.slice(1),phone_verified_at:new Date().toISOString(),contact_visibility:{call:false,whatsapp:false}}),'profile');
 const result=await check(sb.auth.signInWithPassword({email,password}),'customer session');
 const cookie='pb_access_token='+result.session.access_token;
 const {data}=await api('auth/me',{cookie});
 assert.ok(data.user?.id);
 return {cookie,data};
}
async function matrix(customer){
 const browser=await chromium.launch({channel:'msedge'});
 try{
 const page=await browser.newPage({baseURL:origin,viewport:{width:390,height:840}});
 await page.context().addCookies([{name:'pb_access_token',value:customer.cookie.split('=')[1],url:origin,httpOnly:true,secure:true}]);
 const btn=(p,name)=>p.getByRole('button',{name,exact:true});
 let stage='';
 await page.goto('/post');
 await page.getByLabel('Listing title').waitFor();
 const catalog={Rent:['house','apartment','room','annex','land','commercial'],Sale:['house','apartment','land','commercial'],Lease:['house','apartment','room','annex','land','commercial'],'Room sharing':['bed_space','private_room','boarding_house']};
   for(const [type,options] of Object.entries(catalog)){
     await btn(page,type).click();
     const selector=page.getByLabel('Property category');
     assert.deepEqual(await selector.locator('option').evaluateAll(opts=>opts.map(o=>o.value)),options);
     for(const option of options){
       await selector.selectOption(option);
       stage=type+' '+option;
       await page.getByRole('heading',{name:new RegExp('^'+option.replaceAll('_',' ')+' details$','i')}).waitFor();
       const fields=await page.locator('input[type=number]').evaluateAll(ns=>ns.map(n=>n.name));
       assert.equal(fields.includes('land_perches'),['land','house'].includes(option));
       assert.equal(fields.includes('beds_available'),type==='Room sharing');
       assert.equal(fields.includes('bedrooms'),['house','apartment','annex'].includes(option));
       assert.equal(fields.includes('floor_area_sqft'),type!=='Room sharing'&&option!=='land');
     }
   }
   console.log('19 category combinations passed'); }finally{await browser.close()}
}
const run=randomUUID().slice(0,10);
const name='Demo only - unavailable '+run;
const password=randomUUID()+'!a8A';
const staffMail=role=>'pb-'+role.replaceAll('_','')+'-'+run+'@example.com';
const phone='077'+String(randomInt(1000000,9999999));
const accounts=[],tickets=[];
let reportId;
let customer,listing;
const check=async(q,where)=>{
 const r=await q;
 if(r.error)throw Error(where+' '+r.error.code);
 return r.data;
};
const api=async(path,session,body,expected=200,method=body?'POST':'GET')=>{
 const r=await fetch(origin+'/api/v1/'+path,{method,headers:{origin,'X-Requested-With':'PropertyBook','Content-Type':Buffer.isBuffer(body)?'image/png':'application/json',cookie:session?.cookie||'','X-PB-Portal':session?.portal||''},body:Buffer.isBuffer(body)?body:JSON.stringify(body)});
 const d=r.headers.get('content-type')?.includes('json')?await r.json():{};
 console.log(path.split('?')[0].replace(/[0-9a-f-]{36}/g,'item'),r.status);
 if(r.status!==expected)throw Error('Unexpected status '+r.status+' '+String(d.error||'').replace(/[^A-Z_]/g,'').slice(0,45)+' '+String(d.message||'').match(/column [\w.]+ does not exist|[a-z_]+_check|[a-z_]+_key/i)?.[0]);
 return {data:d,cookie:r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; '),portal:body?.portal};
};
const roles=['super_admin','central_admin','area_admin','support','finance'];
const sessions={},staffIds={};
try{
 const config=await api('posting-options');
 assert.equal(config.data.require_nic,false);
 assert.equal(config.data.categories.length,9);
 assert.equal((await api('health')).data.supabase.schema_ready,true);
 assert.equal((await api('health?ready=1')).data.ready,true);
 const email=staffMail('super_admin');
 const admin=await check(db.auth.admin.createUser({email,password,email_confirm:true}),'test staff auth');
 accounts.push(admin.user.id);
 const root=await check(db.from('profiles').insert({auth_user_id:admin.user.id,full_name:name,display_name:name,email,public_slug:'qa-'+run}).select('id').single(),'test staff profile');
 await check(db.from('staff_accounts').insert({profile_id:root.id,staff_role:'super_admin',active:true}),'test role');
 async function testRole(portal){
   if(portal!=='super_admin'){
     const created=await api('admin/team',sessions.super_admin,{action:'create_staff',full_name:name,email:staffMail(portal),password,staff_role:portal,districts:portal==='area_admin'?['colombo']:[]},201);
     staffIds[portal]=created.data.staff_id;
     const member=await check(db.from('profiles').select('auth_user_id').eq('email',staffMail(portal)).single(),'created profile');
     accounts.push(member.auth_user_id);
   }
   const session=(hosted||portal!=='super_admin')?await staffSession(portal):await api('staff/auth/login',null,{portal,email:staffMail(portal),password});
   sessions[portal]=session;
   assert.equal((await api('staff/auth/me?portal='+portal,session)).data.staff.staff_role,portal);
   await api('admin/queues',session);
   await api('admin/audit',session);
   await api('admin/team',session,undefined,['super_admin','central_admin'].includes(portal)?200:403);
   await api('admin/controls',session,undefined,['super_admin','central_admin'].includes(portal)?200:403);
   console.log(portal,'PASS');
 }
 await testRole('super_admin');
 const results=await Promise.allSettled(roles.slice(1).map(testRole));
 for(const r of results)if(r.status==='rejected')throw r.reason;
 const boss=sessions.super_admin;
 const controls=(await api('admin/controls',boss)).data;
 assert.equal(controls.boost_enabled,false);
 assert.equal(controls.require_nic,false);
 await api('admin/controls',sessions.central_admin,{op:'require_nic',target:'identity',flag:true,version_seen:controls.config_version,note:'Test denial'},403,'PATCH');
 const before=await check(db.from('profiles').select('id').eq('phone_e164','+94'+phone.slice(1)),'check unused number');
 assert.equal(before.length,0);
 if(hosted){customer=await hostedCustomer("en",phone);await matrix(customer)}else{
 const code=(await api('auth/otp/request',null,{phone,purpose:'signup'})).data.sandbox_otp;
 assert.ok(code);
 customer=await api('auth/otp/verify',null,{phone,code,purpose:'signup',full_name:name,consent_terms:true,language:'en'},201);
 }
 const own=await check(db.from('profiles').select('id,auth_user_id').eq('id',customer.data.user.id).eq('full_name',name).single(),'created customer');
 if(!hosted)accounts.push(own.auth_user_id);
 await api('admin/queues',customer,undefined,401);
 await api('account/preferences',customer,{preferred_language:'si'},200,'PATCH');
 await api('account/library',customer);
 await api('enrolment',customer,{kind:'business',district:'kandy',type:'individual',name},201);
 const q=(await api('admin/queues',boss)).data;
 const business=q.business.find(row=>row.trading_name===name);
 assert.ok(business);
 await api('admin/actions',boss,{queue:'business',id:business.id,decision:'approve',reason:'Temporary test'});
 const phone2='077'+String(randomInt(1000000,9999999));
 const secondCode=hosted?null:(await api('auth/otp/request',null,{phone:phone2,purpose:'signup'})).data.sandbox_otp;
 const watcher=hosted?await hostedCustomer('si',phone2):await api('auth/otp/verify',null,{phone:phone2,code:secondCode,purpose:'signup',full_name:name,consent_terms:true,language:'si'},201);
 await api('account/preferences',watcher,{notification_prefs:{alerts:true}},200,'PATCH');
 const search=await api('searches',watcher,{action:'save',q:name,district:'kandy',purpose:'buy'},201);
 assert.ok((await api('searches',watcher)).data.items.some(r=>r.id===search.data.id));
 await api('account/preferences',customer,{contact_visibility:{call:false,whatsapp:false}},422,'PATCH');
 await api('account/preferences',customer,{display_name:name+' edited',contact_visibility:{call:true,whatsapp:false}},200,'PATCH');
 const refreshed=(await api('auth/me',customer)).data.user;
 assert.equal(refreshed.display_name,name+' edited');
 assert.equal(refreshed.preferred_language,'si');
 assert.equal(refreshed.contact_visibility.whatsapp,false);
 for(const category of ['support','appeal']){
   const {id}=(await api('tickets',customer,{category,subject:name,body:'Disposable QA ticket for '+category},201)).data;
   tickets.push(id);
   assert.ok(!(await api('tickets',watcher)).data.items.some(x=>x.id===id));
   await api('admin/actions',sessions.support,{queue:'tickets',id,decision:'resolved',reason:'QA resolution'});
   assert.equal((await api('tickets',customer)).data.items.find(x=>x.id===id).status,'resolved');
 }
 console.log('Profile, language persistence, tickets, appeals and isolation PASS');
 const post={listing_type:'buy',category_id:'land',title:name,district_id:'kandy',public_location_label:'Test',land_perches:10,price_rupees:950000,description:'Synthetic test listing for workflow verification',allow_call:false,allow_whatsapp:false};
 listing=(await api('listings',customer,post,201)).data.item;
 const path='my-listings/'+listing.id;
 await api('my-listings',customer);
 for(const kind of ['saves','likes']){
   await api('account/library',customer,{kind,key:listing.id,on:true},200,'PATCH');
   assert.ok((await api('account/library',customer)).data[kind].includes(listing.id));
   const other=createClient(env.SUPABASE_URL,env.SUPABASE_PUBLISHABLE_KEY||env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false}});
   await check(other.auth.signInWithPassword({email,password}),'other account');
   assert.equal((await check(other.from(kind).select('listing_id').eq('listing_id',listing.id),'row isolation')).length,0);
   await api('account/library',customer,{kind,key:listing.id,on:false},200,'PATCH');
 }
 await api(path,customer,{action:'save_edit',price_rupees:990000},200,'PATCH');
 for(let i=0;i<3;i++){
   const pixels=Buffer.from(Array.from({length:4096},(_,j)=>((j%64)<(i+1)*14?230:0)));
   const img=await sharp(pixels,{raw:{width:64,height:64,channels:1}}).png().toBuffer();
   await api('media/photos/'+listing.id,customer,img);
 }
 const order='media/photos/'+listing.id+'/order';
 await api(order,watcher,{remove:true,from:1,total:3},403,'PATCH');
 await api(order,customer,{from:2,to:0,total:3},200,'PATCH');
 const removed=await api(order,customer,{remove:true,from:1,total:3},200,'PATCH');
 assert.equal(removed.data.count,2);
 await api(order,customer,{remove:true,from:1,total:3},409,'PATCH');
 await api('media/photos/'+listing.id,customer,await sharp('apps/web/src/components/samples/1.webp').png().toBuffer());
 console.log('R2 reorder, owner removal, stale refusal and re-upload PASS');
 await api(path,customer,{action:'submit_for_review'},200,'PATCH');
 const limited=await api('admin/queues?district=kandy',sessions.area_admin);
 assert.ok(!limited.data.listings.some(r=>r.id===listing.id));
 const action={queue:'listings',id:listing.id,decision:'approve',reason:'Temporary test'};
 await api('admin/actions',sessions.area_admin,action,403);
 await api('admin/actions',sessions.central_admin,{...action,decision:'request_changes'});
 await api(path,customer,{action:'save_edit',title:name+' revised',submit_for_review:true},200,'PATCH');
 await api('listings/'+listing.slug,null,undefined,404);
 await api('media/photos/'+listing.id+'/0',null,undefined,404);
 await api('media/photos/'+listing.id+'/0',customer);
 await api('media/photos/'+listing.id+'/0?portal=super_admin',boss);
 await api('admin/actions',boss,action);
 await api('listings/'+listing.slug);
{
 assert.ok((await api('searches',watcher)).data.alerts.some(a=>a.link_path==='/listings/'+listing.slug));
 await api('searches',watcher,{action:'pause',id:search.data.id});
 await api('searches',watcher,{action:'remove',id:search.data.id});
 console.log('New listing matched saved search PASS');
 const mediaPath='media/photos/'+listing.id;
 const photo=async(session,suffix='',status=200)=>{
   const r=await fetch(origin+'/api/v1/'+mediaPath+'/0'+suffix,{headers:{cookie:session?.cookie||'','X-PB-Portal':session?.portal||''}});
   assert.equal(r.status,status);
   return Buffer.from(await r.arrayBuffer());
 };
 const before=await photo(null);
 const replacement=await sharp(Buffer.from(Array.from({length:4096},(_,i)=>i<2048?10:220)),{raw:{width:64,height:64,channels:1}}).png().toBuffer();
 await api(mediaPath+'?replace=0',customer,replacement);
 const change=(await api('admin/queues',boss)).data.listings.find(x=>x.id===listing.id);
 assert.equal(change.photo_position,0);
 const suffix='?revision='+change.revision_id;
 await photo(null,suffix,404);
 const proposed=await photo(boss,suffix+'&portal=super_admin');
 assert.ok(before.equals(await photo(null))&&!proposed.equals(before));
 await api('admin/actions',boss,{...action,revision_id:change.revision_id});
 assert.ok(proposed.equals(await photo(null)));
 const preserved=await check(db.from('listing_media').select('bucket').eq('listing_id',listing.id),'gallery check');
 assert.equal(preserved.filter(r=>r.bucket==='photos-private').length,3);
 console.log('Durable storage, replacement privacy and publication PASS');
 const publicPrice=async()=>Number((await api('listings/'+listing.slug)).data.item.price_minor);
 const original=await publicPrice();
 await api('listings/'+listing.slug+'/view',null,{},204);
 const mine=async()=>(await api('my-listings',customer)).data.items.find(row=>row.id===listing.id);
 assert.ok((await mine()).views>=1);
 const verifyProperty=async(decision)=>{
   await api(path,customer,{action:'request_verification'},200,'PATCH');
   await api(path,customer,{action:'request_verification'},409,'PATCH');
   const row=(await api('admin/queues',boss)).data.prop_verif.find(r=>r.listing_id===listing.id&&r.status==='pending');
   assert.ok(row?.id);
   const payload={queue:'prop_verif',id:row.id,reason:'Synthetic test review',decision,checked:true};
   if(decision==='verify')await api('admin/actions',boss,{...payload,checked:false},422);
   await api('admin/actions',boss,payload);
   await api('admin/actions',boss,payload,409);
   const current=await mine();
   assert.equal(current.property_verified,decision==='verify');
   assert.equal(current.verification.status,decision==='verify'?'verified':decision);
   return payload;
 };
 await verifyProperty('info_required');
 const decisionPayload=await verifyProperty('verify');
 await api('admin/actions',boss,{...decisionPayload,decision:'revoke'});
 assert.equal((await mine()).property_verified,false);
 await verifyProperty('verify');
 console.log('Property request, resubmission, review, revoke, duplicate protections PASS');
 const update=(price,expected=200)=>api(path,customer,{action:'save_edit',price_rupees:price},expected,'PATCH');
 await update(-10,422);
 for(const decision of ['request_changes','approve']){
   await update(1234567);
   assert.equal((await mine()).edit_pending,true);
   assert.equal(await publicPrice(),original);
   await update(1324567,409);
   const row=(await api('admin/queues',boss)).data.listings.find(r=>r.id===listing.id);
   assert.ok(row?.revision_id);
   assert.equal(Number(row.previous.price_minor),original);
   const review={queue:'listings',decision,reason:'Check the amount',id:listing.id,revision_id:row.revision_id};
   await api('admin/actions',boss,review);
   await api('admin/actions',boss,review,409);
   assert.equal(await publicPrice(),decision==='approve'?123456700:original);
   assert.equal((await mine()).edit_pending,false);
 }
 assert.equal((await mine()).property_verified,false);
 console.log('Live version, view counter, correction, approval and duplicate decision PASS');
}
 await api('media/photos/'+listing.id+'/1');
 await api('listings/'+listing.slug+'/contact',null,{channel:'call'},404);
 const {expireListings}=await import('./expire-listings.mjs');
 assert.equal((await expireListings(db,{apply:true,only:listing.id})).expired,0);
 const future=new Date('2099-01-01');
 assert.equal((await expireListings(db,{apply:true,only:listing.id,clock:future})).expired,1);
 assert.equal((await expireListings(db,{apply:true,only:listing.id,clock:future})).expired,0);
 await api('listings/'+listing.slug,null,undefined,404);
 await api(path,customer,{action:'submit_for_review'},200,'PATCH');
 await api('admin/actions',boss,action);
 console.log('Expiry and renewed approval PASS');
 const profile=customer.data.user.public_slug;
 for(const on of [true,false]){
   await api('account/library',watcher,{kind:'follows',key:profile,on},200,'PATCH');
   assert.equal((await api('account/library',watcher)).data.follows.includes(profile),on);
 }
 reportId=(await api('listings/'+listing.slug+'/report',watcher,{reason:'other',details:name},201)).data.report.id;
 await api('admin/actions',boss,{queue:'reports',id:reportId,decision:'dismiss',reason:'Synthetic report'});
 console.log('Follow, unfollow, report and dismissal PASS');
 await api(path,customer,{action:'pause'},200,'PATCH');
 await api('listings/'+listing.slug,null,undefined,404);
 await api('media/photos/'+listing.id+'/1',null,undefined,404);
 const resumed=await api(path,customer,{action:'resume'},200,'PATCH');
 assert.equal(resumed.data.item.status,'pending_review');
 await api(path,customer,{action:'mark_sold_rented'},422,'PATCH');
 await api('admin/actions',boss,action);
 await api(path,customer,{action:'mark_sold_rented'},200,'PATCH');
 await api('listings/'+listing.slug,null,undefined,404);
 console.log('Resume and mark sold PASS');
 await api(path,customer,undefined,200,'DELETE');
 for(const flag of [false,true])await api('admin/controls',boss,{op:'customer',target:own.id,flag,version_seen:controls.config_version,note:'Temporary test'},200,'PATCH');
 const staff_id=staffIds.area_admin;
 assert.ok(staff_id);
 for(const action of ['assign_district','remove_district','grant_permission','revoke_permission','suspend_staff','reactivate_staff','revoke_sessions']){
   await api('admin/team',boss,{action,staff_id,district_id:'kandy',permission:'listings.review',reason:'Test admin controls'});
   if(action==='suspend_staff')await api('admin/queues',sessions.area_admin,undefined,401);
   console.log(action,'PASS');
 }
 if(hosted){
   const target=customer.data.user.id;
   const admin=sessions.super_admin;
   const controls=(await api('admin/controls',admin)).data;
   const setState=(flag,actor=admin,status=200)=>api('admin/controls',actor,{op:'customer',flag,target,version_seen:controls.config_version,note:'Disposable permission test'},status,'PATCH');
   await setState(false,sessions.area_admin,403);
   await setState(false);
   await api('my-listings',customer,undefined,401);
   await setState(true);
   await api('my-listings',customer);
   const setFixture=async state=>check(db.from('profiles').update({account_state:state}).eq('id',target).eq('full_name',name).select('id').single(),'synthetic restriction');
   try{
     await setFixture('restricted');
     await api('my-listings',customer,undefined,401);
   }finally{await setFixture('active')}
   await api('my-listings',customer);
   const lost=await check(db.from('support_tickets').insert({category:'recovery',subject:name,body:'Fictional callback for recovery QA'}).select('id').single(),'recovery test');
   tickets.push(lost.id);
   const close={queue:'tickets',id:lost.id,decision:'resolved',reason:'QA review',checked:true,external_method:'unconfirmed'};
   await api('admin/actions',sessions.area_admin,close,403);
   await api('admin/actions',sessions.support,close,422);
   await api('admin/actions',sessions.support,{...close,decision:'in_progress'});
   await api('admin/actions',sessions.support,{...close,checked:false},422);
   await api('admin/actions',sessions.support,close);
   const clean=await check(db.from('support_tickets').select('status,body').eq('id',lost.id).single(),'review result');
   assert.deepEqual(clean,{status:'resolved',body:'Recovery review closed'});
   await api('admin/actions',sessions.support,close,409);
   console.log('Recovery role, review order, outcome, callback redaction and replay PASS');
   console.log('PASS scoped suspension, restricted fixture access denial and restoration');
 }
console.log('CONNECTED PASS');
}catch(error){console.log('FAILED',error.name,error.message.slice(0,125));process.exitCode=1}
finally{
 if(tickets.length)await check(db.from('support_tickets').delete().in('id',tickets).eq('subject',name),'cleanup tickets');
 if(reportId&&listing)await check(db.from('reports').delete().eq('id',reportId).eq('target_id',listing.id),'cleanup report');
 const generated=await check(db.from('profiles').select('id,auth_user_id').eq('full_name',name),'cleanup ids');
 if(listing){
   const objects=await check(db.from('listing_media').select('object_key,bucket').eq('listing_id',listing.id),'list test images');
   objects.push(...await check(db.from('retired_media').select('object_key,bucket').eq('owner_id',customer.data.user.id),'test retired media'));
   for(const row of objects){
     if(!row.object_key.startsWith('processed/'+customer.data.user.id+'/'+listing.id+'/'))throw Error('Unexpected key');
     const signed=createR2PresignedUrl({bucketRole:row.bucket==='photos-private'?'private':'temp',method:'DELETE',objectKey:row.object_key});
     const r=await fetch(signed.url,{method:'DELETE'}).catch(()=>null);
     console.log('cleanup test image',r?.status);
     if(r?.ok)await db.from('retired_media').delete().eq('owner_id',customer.data.user.id).eq('object_key',row.object_key);
   }
 }
 for(const row of generated)if(!accounts.includes(row.auth_user_id))accounts.push(row.auth_user_id);
 if(listing&&customer&&generated.some(p=>p.id===customer.data.user.id)){
   await check(db.from('property_verifications').delete().eq('listing_id',listing.id).eq('requester_profile_id',customer.data.user.id),'temporary verification');
   await check(db.from('listing_revisions').delete().eq('listing_id',listing.id).eq('submitted_by',customer.data.user.id),'temporary revisions');
 }
 for(const uuid of accounts.reverse()){
   const p=generated.find(r=>r.auth_user_id===uuid);
   if(p){
     const member=await db.from('staff_accounts').select('id').eq('profile_id',p.id).maybeSingle();
     if(member.data){
       await db.from('staff_accounts').update({active:false}).eq('id',member.data.id);
       await db.from('admin_permissions').delete().eq('staff_id',member.data.id);
       await db.from('admin_districts').delete().eq('staff_id',member.data.id);
       const removed=await db.from('staff_accounts').delete().eq('id',member.data.id);
       if(removed.error)console.log('staff cleanup',removed.error.code);
     }
     const deletion=await db.from('profiles').delete().eq('id',p.id).eq('full_name',name);
     if(deletion.error)console.log('profile cleanup',deletion.error.code);
   }
   const removal=await db.auth.admin.deleteUser(uuid);
   if(removal.error)console.log('auth cleanup',removal.error.code);
 }
 const left=(await check(db.from('profiles').select('id').eq('full_name',name),'check cleanup')).length;
 console.log('Test profiles left',left);
 assert.equal(left,0);
}
