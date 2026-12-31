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
assert.equal(env.PB_HOSTED_TEST,'approved');
const origin='https://book.staginternational.co';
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
const browserSignup=process.argv.includes('--sandbox-signup');
async function signInSandbox(){
 for(const mode of ['signup','login']){
   stage='sandbox '+mode;
   await page.goto('/auth?mode='+mode+'&next=/post');
   await page.getByText(/Create an account first with any Sri Lankan/).waitFor({timeout:12000});
   if(mode==='signup'){
     await page.getByPlaceholder('e.g. Amal Perera').fill(name);
     await page.getByText('I accept the Privacy Notice and Terms of Use.').click();
   }
   await page.locator('input[type=tel]').first().fill(mode==='signup'?phone:'+94'+phone.slice(1));
   const endpoint='/api/v1/auth/demo';
   const request=page.waitForResponse(r=>r.url().endsWith(endpoint));
   await btn(page,'Send 6-digit OTP').click();
   assert.equal((await request).status(),200);
   await btn(page,'Fill code').click();
   const response=page.waitForResponse(r=>r.url().endsWith(endpoint));
   await page.getByRole('button',{name:/Verify OTP/}).click();
   const result=await response;
   console.log(stage,result.status());
   if(!result.ok())throw Error((await result.json()).message);
   const account=(await result.json()).user;
   if(mode==='signup'){
     owner=account.id;
     const item=await check(db.from('profiles').select('auth_user_id').eq('id',owner).eq('full_name',name).single(),'disposable signup');
     accounts.push(item.auth_user_id);
   }
   assert.equal(account.id,owner);
   assert.equal(account.phone_verified,false);
   await page.waitForURL(u=>u.pathname==='/post');
   await page.reload();
   await page.getByLabel('Listing title').waitFor();
   if(mode==='signup'){
     assert.ok((await page.request.post('/api/v1/auth/logout',{headers:{origin}})).ok());
     const send=data=>guest.request.post(endpoint,{headers:{origin},data});
     const challenge=await send({phone,purpose:'login',action:'request'});
     const code=(await challenge.json()).sandbox_otp;
     assert.ok(code);
     assert.equal((await send({phone,purpose:'login',action:'verify',code})).status(),401);
     console.log('PASS same number blocked in unrelated browser');
   }
 }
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
import {processRequest} from './purge-due.mjs';
assert.equal(env.PB_HOSTED_TEST,"approved");
const baseURL=origin;
const browser=await chromium.launch({channel:'msedge'});
const open=async()=>{const p=await browser.newPage({baseURL,viewport:{width:1360,height:920}});p.setDefaultTimeout(90000);return p};
const page=await open(),staff=await open(),guest=await open();
let stage='setup',owner,adminId,requestId,staffId;
const tracked=new Map(),ids=[];
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
async function bind(p,s){
 const [name,value]=s.cookie.split('=');
 await p.context().addCookies([{url:origin,name,value,secure:true,httpOnly:true,sameSite:'Lax'}]);
}
async function track(id){
 const media=await check(db.from('listing_media').select('id,object_key,bucket').eq('listing_id',id).order('sort_order'),'media');
 for(const m of media){
  assert.ok(m.object_key.startsWith('processed/'+owner+'/'+id+'/'));
  tracked.set(m.object_key,id);
 }
 return media;
}
async function status(key,role){
 assert.ok(tracked.has(key)&&key.startsWith('processed/'+owner+'/'));
 const {url}=createR2PresignedUrl({bucketRole:role,method:'GET',objectKey:key});
 const r=await fetch(url,{headers:{Range:'bytes=0-0'},redirect:'error',signal:AbortSignal.timeout(20000)});
 await r.arrayBuffer();
 if(![200,206,404].includes(r.status))throw Error('storage read '+role+' '+r.status);
 return r.status!==404;
}
async function probe(label,keys){
 const counts={temp:0,private:0,public:0};
 for(const key of keys)await Promise.all(Object.keys(counts).map(async r=>{if(await status(key,r))counts[r]++}));
 console.log(label,keys.length,'tracked objects',JSON.stringify(counts));
 return counts;
}
async function decision(row,identity=false){
 await btn(row,'Verify').click();
 await staff.locator('textarea[name=reason]').fill('Synthetic QA decision only. No real identity or property checked.');
 if(identity)await staff.getByLabel('External verification method').selectOption('in_person');
 await staff.locator('[name=checked]').check();
 const reply=staff.waitForResponse(r=>r.url().includes('/admin/actions'));
 await btn(staff,'Confirm decision').click();
 assert.equal((await reply).status(),200);
}
async function member(){
 const r=await page.request.get('/api/v1/auth/me');
 return (await r.json()).user;
}
async function submitAccount(){
 await page.goto('/account/delete');
 await page.getByText(name,{exact:true}).waitFor();
 await page.getByPlaceholder('DELETE',{exact:true}).fill('DELETE');
 const res=page.waitForResponse(r=>r.url().endsWith('/api/v1/account/delete')&&r.request().method()==='POST');
 await btn(page,'Permanently delete my account').click();
 const reply=await res;
 const receipt=await reply.json();
 assert.equal(reply.status(),200);
 assert.equal(receipt.status,'completed');
 const req=await check(db.from('deletion_requests').select('id,profile_id,optional_reason,status').eq('receipt_code',receipt.receipt_code).single(),'receipt');
 requestId=req.id;
 assert.equal(req.profile_id,null);
 assert.equal(req.optional_reason,null);
 assert.equal(req.status,'completed');
 console.log('PASS detached receipt');

}
async function purge(){
 if(!await check(db.from('profiles').select('id').eq('id',owner).maybeSingle(),'profile status')){
   assert.equal((await db.auth.admin.getUserById(accounts[0])).error?.status,404);
   for(const [table,key] of [['listings','owner_profile_id'],['business_profiles','owner_profile_id'],['retired_media','owner_id'],['user_verifications','profile_id']])
     assert.equal((await check(db.from(table).select(key).eq(key,owner),table)).length,0);
   if(requestId)assert.equal(await processRequest(db,requestId,true),'completed');
   console.log('PASS auth, customer, business, listings, verification and media records erased');
   return;
 }
 const own=await check(db.from('profiles').select('id,auth_user_id').eq('full_name',name).eq('id',owner).single(),'confirm fixture');
 assert.ok(accounts.includes(own.auth_user_id));
 if(!requestId){
   const current=await check(db.from('deletion_requests').select('id').eq('profile_id',owner).maybeSingle(),'existing receipt');
   requestId=current?.id||(await check(db.rpc('initiate_account_deletion',{p_profile_id:owner,p_source:'in_app',p_reason:null,p_idempotency_key:'qa-'+run}),'cleanup request'))[0].request_id;
 }
 await check(db.from('deletion_requests').update({due_at:new Date(Date.now()-60000).toISOString()}).eq('id',requestId).eq('profile_id',owner),'advance only synthetic clock');
 assert.equal(await processRequest(db,requestId,true),'completed');
 assert.equal(await processRequest(db,requestId,true),'completed');
 const result=await probe('After due purge',[...tracked.keys()]);
 assert.equal(Object.values(result).reduce((a,b)=>a+b,0),0);
 assert.equal((await db.auth.admin.getUserById(own.auth_user_id)).error?.status,404);
 assert.equal((await check(db.from('profiles').select('id').eq('id',owner),'erased')).length,0);
 console.log('PASS auth, profile and all tracked images erased, retry safe');
}
const review=async(title,business=false,decision='Approve')=>{
 stage='review '+title;
 await staff.reload();
 await staff.locator('aside').getByText(business?'Business enrollment':'Listing review queue').click();
 const row=staff.locator('tr').filter({hasText:title});
 await row.waitFor();
 if(!business){
   await row.getByText('Review details').click();
   await row.locator('img').nth(2).waitFor();
   if(await row.getByText('Replacement for photo 1').count())await row.getByAltText('Proposed replacement').waitFor();
   if(title.includes(' shop example'))await row.getByText('Three-phase',{exact:true}).waitFor();
   await row.locator('img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
 }
 await btn(row,decision).click();
 await staff.locator('textarea[name=reason]').fill('Synthetic workflow check');
 await staff.locator('[name=checked]').check();
 const response=staff.waitForResponse(r=>r.url().includes('/admin/actions'));
 await btn(staff,'Confirm decision').click();
 assert.equal((await response).status(),200);
 await row.waitFor({state:'detached'});
 console.log(decision,title);
};
try{
 const email=staffMail('super_admin');
 const auth=await check(db.auth.admin.createUser({email,password,email_confirm:true}),'test staff auth');
 adminId=auth.user.id;
 const root=await check(db.from('profiles').insert({auth_user_id:adminId,full_name:name+' reviewer',display_name:name+' reviewer',email,public_slug:'qa-'+run}).select('id').single(),'staff profile');
 staffId=root.id;
 await check(db.from('staff_accounts').insert({profile_id:staffId,staff_role:'super_admin',active:true}),'test role');
 await bind(staff,await staffSession('super_admin'));
 await staff.goto('/super-admin');await staff.locator('.pb-admin-shell').waitFor();
 if(browserSignup)await signInSandbox();
 else {const customer=await hostedCustomer('en',phone);owner=customer.data.user.id;await bind(page,customer)}
 assert.equal((await member()).business,false);
 console.log('PASS authenticated personal customer and staff reviewer');
 const cases=browserSignup?[['Room sharing','private_room',{beds_available:1,beds_total:1}]]:[['Sale','land',{land_perches:12}],['Room sharing','boarding_house',{beds_total:5,beds_available:2}],['Room sharing','bed_space',{beds_total:5,beds_available:2}]];
 for(const [purpose,category,values] of cases){
   const title=name+' '+category,shop=false,sharing=purpose==='Room sharing';
   if(category==='boarding_house'){
     stage='business';
     await page.goto('/business');
     await page.getByLabel('Trading name').fill(name);
     await page.getByLabel('Business type').selectOption('registered_company');
     await page.getByLabel('Registration number').fill('TEST'+run.replaceAll('-',''));
     await page.getByLabel('Review district').selectOption('kandy');
     const enrolled=page.waitForResponse(r=>r.url().includes('/enrolment')&&r.request().method()==='POST');
     await btn(page,'Submit for review').click();assert.equal((await enrolled).status(),201);
     await review(name,true);
     assert.equal((await member()).business,true);
     console.log('PASS existing customer converted to approved business');
   }
   stage='draft '+category;
   await page.goto('/post');
   await btn(page,purpose).click();
   await page.getByLabel('Property category').selectOption(category);
   await page.getByRole('heading',{name:new RegExp('^'+category.replaceAll('_',' ')+' details','i')}).waitFor();
   await page.getByLabel('Listing title').fill(title);
   await page.getByLabel('District').selectOption('kandy');
   await page.getByLabel('Town or area').fill('Kandy');
   for(const [k,v] of Object.entries({...values,price_rupees:75000}))await page.locator('[name='+k+']').fill(String(v));
   if(shop){
     await page.getByText(/Map pin · optional/).click();
     await btn(page,'Kandy').click();await page.getByRole('application').click({position:{x:80,y:90}});
     assert.ok(!(await page.getByText(/Pin at/).innerText()).includes('7.290000, 80.640000'));
     await page.getByLabel('Latitude, longitude').fill('7.290571, 80.633726');
     await btn(page,'Place pin').click();
     await page.getByText(/Pin at 7.290571, 80.633726/).waitFor();
     assert.equal(await page.getByLabel('Publish this exact pin').isChecked(),false);
     await page.getByLabel('Publish this exact pin').check();
     await page.getByLabel('Property subtype').selectOption('Shop');
     await page.getByLabel('Agreement duration').fill('12');
     await page.getByLabel('Advance in months').fill('6');
     await page.getByText('Utilities',{exact:true}).click();
     await page.getByLabel(/Water bill/i).selectOption('Fixed monthly fee');
     await page.getByLabel(/Water monthly fee/).fill('1500');
     await page.getByLabel('Electricity connection').selectOption('Three-phase');
     await page.getByLabel('Electricity bill').selectOption('Separate meter');
     await page.getByText('Parking',{exact:true}).click();
     await page.getByLabel('Parking arrangement').selectOption('Private');
   }else if(purpose==='Lease'){
     await page.getByLabel('Property subtype').selectOption('Shop');await page.getByLabel('Lease duration').fill('36');
     await page.locator('[name=price_rupees]').fill('2400000');
   }else if(purpose==='Sale'){
     await page.getByLabel('Price per perch').fill('500000');
     assert.equal(await page.locator('[name=price_rupees]').inputValue(),'6000000');
   }else if(sharing)await page.getByLabel('Sharing price basis').selectOption('Per room');
   else {await page.getByText('Agreement',{exact:true}).click();await page.getByLabel('Minimum stay').fill('3');}
   await page.getByLabel('Description').fill('Test property for local review only.');
   await btn(page,'Review details').click();
   const saved=page.waitForResponse(r=>r.url().endsWith('/listings')&&r.request().method()==='POST');
   await btn(page,'Save draft and add photos').click();
   const result=await saved;assert.equal(result.status(),201);
   const id=(await result.json()).item.id;

   ids.push(id);
   const photos=[1,2,3,4].map(i=>'apps/web/src/components/samples/'+i+'.webp');
   await page.locator('input[type=file]').setInputFiles(photos.slice(0,category==='land'?4:3));
   await page.getByText(category==='land'?/4 photos saved/:/3 photos saved/).waitFor();
   const before=await track(id);
   if(category==='land'){
     const key=before[3].object_key;
     assert.ok(await status(key,'temp'));
     page.once('dialog',d=>d.accept());
     await btn(page,'Remove').last().click();await page.getByText('Photo removed from this draft.').waitFor();
     assert.equal((await track(id)).length,3);
     assert.deepEqual(await probe('After draft photo removal',[key]),{temp:0,private:0,public:0});
   }
   await page.getByText('Continue to My listings to submit').click();
   const card=page.locator('.card').filter({hasText:title}).filter({has:btn(page,'Submit for review')}).last();
   const sent=page.waitForResponse(r=>r.url().endsWith('/'+id)&&r.request().method()==='PATCH');
   await btn(card,'Submit for review').click();
   assert.equal((await sent).status(),200);
   assert.equal((await guest.request.get('/api/v1/media/photos/'+id+'/0')).status(),404);
   if(browserSignup){
     stage='verify pending room in admin';
     await staff.reload();
     await staff.locator('aside').getByText('Listing review queue').click();
     await staff.locator('tr').filter({hasText:title}).waitFor();
     const objects=await track(id);
     assert.equal(objects.length,3);
     assert.equal((await probe('Pending room',objects.map(o=>o.object_key))).temp,3);
     console.log('PASS connected sandbox private room visible to staff reviewer');
     break;
   }
   await review(title);
   const published=(await track(id)).map(x=>x.object_key);
   const active=await probe('Approved '+category,published);
   assert.equal(active.private,3);assert.equal(active.public,0);
   await page.reload();
   const own=page.locator('.card').filter({hasText:title}).last();
   const owned=(await (await page.request.get('/api/v1/my-listings')).json()).items.find(x=>x.id===id);
   assert.equal(owned.status,'active');
   if(category==='land'){
     stage='customer approval';
     const record=await check(db.from('user_verifications').insert({profile_id:owner,minimal_note:name,assigned_district_id:'kandy',status:'pending'}).select('id').single(),'synthetic verification request');
     await staff.reload();await staff.locator('aside').getByText(/User verification/).click();
     await decision(staff.locator('tr').filter({hasText:record.id.slice(0,8)}),true);
     assert.equal((await member()).verified,true);
     console.log('PASS synthetic customer approval (NIC off)');
   }
   stage='property verification '+category;
   await own.getByText(/Property verification .*Optional/).click();
   const verify=page.waitForResponse(r=>r.url().endsWith('/'+id)&&r.request().method()==='PATCH');
   await btn(own,'Request property verification').click();
   assert.equal((await verify).status(),200);
   await staff.reload();await staff.locator('aside').getByText(/Property verification/).click();
   await decision(staff.locator('tr').filter({hasText:title}));
   await guest.goto('/listings/'+owned.slug);
   await guest.locator('.badge-prop').first().waitFor();
   for(let n=0;n<3;n++){
     await btn(guest,'Photo '+(n+1)).click();
     const image=guest.locator('img.pb-detail-image[src="/api/v1/media/photos/'+id+'/'+n+'"]');
     await image.waitFor();assert.ok(await image.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
   }
   console.log('PASS verified guest gallery',category);
   if(sharing){
    await page.reload();
    await btn(own,'Edit post').click();
    await page.getByLabel('Beds available now').fill('0');
    const changed=page.waitForResponse(r=>r.url().endsWith('/'+id)&&r.request().method()==='PATCH');
    await btn(page,'Save changes').click();assert.equal((await changed).status(),200);
    await guest.reload();await guest.getByText('Fully occupied',{exact:true}).waitFor();
    console.log('PASS fully occupied',category);
   }
   if(category==='bed_space')continue;
   stage='finish '+category;
   await page.goto('/my-listings');
   await btn(own,'Mark sold/rented').click();
   await own.getByText('Sold / Rented',{exact:true}).waitFor();
   assert.equal((await guest.request.get('/api/v1/listings/'+owned.slug)).status(),404);
   await btn(own,'Remove').click();
   const removal=page.waitForResponse(r=>r.url().endsWith('/'+id)&&r.request().method()==='DELETE');
   await btn(page,'Remove listing').click();assert.equal((await removal).status(),200);
   await own.waitFor({state:'detached'});
   assert.equal((await guest.request.get('/api/v1/media/photos/'+id+'/0')).status(),404);
   assert.deepEqual(await probe('After sold and deleted '+category,published),{temp:0,private:0,public:0});
 }
 if(!browserSignup){
 stage='account removal';
 await submitAccount();
 assert.equal(await member(),null);
 for(const id of ids)assert.equal((await guest.request.get('/api/v1/media/photos/'+id+'/0')).status(),404);
 assert.deepEqual(await probe('After account deletion request',[...tracked.keys()]),{temp:0,private:0,public:0});
 console.log('PASS all visitor routes hidden');}
}catch(err){
 console.log('FAILED',stage,err.name);
 process.exitCode=1;
}finally{
 await browser.close();
 try{
 if(owner){for(const id of ids)await track(id);await purge()}
 }catch(e){console.log('PURGE ERROR',e.name,e.message.slice(0,110));process.exitCode=1}
 if(staffId){
   await check(db.from('staff_accounts').update({active:false}).eq('profile_id',staffId),'disable staff');
   await check(db.from('staff_accounts').delete().eq('profile_id',staffId),'remove staff');
   await check(db.from('profiles').delete().eq('id',staffId).eq('auth_user_id',adminId),'remove staff profile');
 }
 if(adminId)await check(db.auth.admin.deleteUser(adminId),'remove reviewer');
 console.log('Reviewer cleanup complete');
}
