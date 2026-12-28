import fs from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
const origin='http://127.0.0.1:'+(process.env.PB_CANDIDATE==='1'?'3130':'3100');
const root='apps/web/src/app/';
const paths=fs.readdirSync(root,{recursive:true}).map(x=>x.replaceAll('\\','/'));
const id='11111111-1111-4111-8111-111111111111';
const urlFor=file=>'/'+file.replace(/\/?(page.tsx|route.ts)$/,'').replace('[id]',id).replace('[position]','0').replace('[slug]','example');
const request=async(path,method='GET',body,jar='')=>{
 const res=await fetch(origin+path,{method,redirect:'manual',headers:{origin,'x-requested-with':'PropertyBook','x-pb-portal':({ca:'central_admin',aa:'area_admin',sup:'support',fin:'finance'})[jar.match(/pb_(ca|aa|sup|fin)_access/)?.[1]]||'super_admin',cookie:jar,'content-type':Buffer.isBuffer(body)?'image/png':'application/json'},body:Buffer.isBuffer(body)?body:JSON.stringify(body)});
 const text=await res.text();
 let value={};
 if(res.headers.get('content-type')?.includes('application/json'))value=JSON.parse(text);
 return {status:res.status,data:value,cookie:res.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')};
};
const matrix=[];
for(const file of paths.filter(f=>f.endsWith('route.ts')||f.endsWith('page.tsx'))){
 const path=urlFor(file);
 const methods=file.endsWith('page.tsx')?['GET']:Array.from(fs.readFileSync(root+file,'utf8').matchAll(/export (?:async )?function (GET|POST|DELETE|PATCH|PUT)\(/g),m=>m[1]);
 for(const method of methods)matrix.push({method,path});
}
if(process.argv.includes('--inventory')){
 let cursor=0;
 await Promise.all(Array.from({length:3},async()=>{
  while(cursor<matrix.length){
   const {method,path}=matrix[cursor++];
   try{
    const {status,data}=await request(path,method,method==='GET'?undefined:{});
    console.log(method,path,status,data.error||'');
    const key=path.slice('/api/v1/'.length);
    let expected=200;
    if(path.startsWith('/api/v1/')){
      if(key==="auth/demo"||/^(dev\/|catalog$|checkout$|promotions|membership$|listings\/example|media\/photos\/.+\/0$)/.test(key))expected=404;
      else if(['account/password','auth/login','auth/signup'].includes(key))expected=410;
      else if(['recovery','account/delete','account/delete/status','auth/otp/request'].includes(key))expected=422;
      else if(['auth/otp/verify','staff/auth/login'].includes(key))expected=400;
      else if(!['config','health','posting-options','search/parse','auth/logout','auth/me','staff/auth/logout','staff/auth/me'].includes(key)&&!(key==='listings'&&method==='GET'))expected=401;
    }else if(path==='/admin')expected=307;
    else if(path.startsWith('/dev-accounts')||path.includes('/example'))expected=404;
    assert.equal(status,expected,method+' '+path);
   }catch(error){console.error('Unexpected result',path,error.message);process.exitCode=1;}
  }
 }));
 console.log("Inventory checked",matrix.length);process.exit(process.exitCode||0);
}
const api=async(path,body,jar='',expected=200,method=body?'POST':'GET')=>{
 const r=await request('/api/v1/'+path,method,body,jar);
 console.log(method,path,r.status);
 assert.equal(r.status,expected,path+' '+(r.data.error||''));
 return r;
};
assert.equal((await api('health?ready=1',undefined,'',503)).data.ready,false);
const phone='077'+String(Date.now()).slice(-7);
const challenge=await api('auth/otp/request',{phone,purpose:'signup'});
assert.equal(challenge.data.provider_mode,'sandbox');
const proof={phone,code:challenge.data.sandbox_otp,purpose:'signup',full_name:'Sandbox Customer',consent_terms:true};
const {cookie:customer}=await api('auth/otp/verify',proof);
assert.ok(customer);
await api('auth/otp/verify',proof,'',400);
const me=await api('auth/me',undefined,customer);
assert.ok(me.data.user);
for(const query of ['minPrice=abc','minPrice=500&maxPrice=100','bedrooms=1.5','maxPrice=-1'])await api('listings?'+query,undefined,'',422);
for(const body of [null,[],42]){
 await api('account/preferences',body,customer,422,'PATCH');
 await api('listings',body,customer,422,'POST');
 await api('search/parse',body,'',422,'POST');
}
await api('admin/queues',undefined,customer,401);
await api('account/preferences',{preferred_language:'ta'},customer,200,'PATCH');
await api('account/export',undefined,customer);
await api('account/sessions',undefined,customer);
await api('account/library',{kind:'saves',key:'test',on:true},customer,200,'PATCH');
assert.deepEqual((await api('account/library',undefined,customer)).data.saves,['test']);
const ticket=await api('tickets',{category:'appeal',subject:'Test request',body:'Test appeal for support'},customer,201);
await api('tickets',undefined,customer);
const {cookie:staff}=await api('staff/auth/login',{portal:'super_admin',email:'reviewer@example.test',password:process.env.PB_LOCAL_REVIEW_PASSWORD});
assert.ok(staff);
for(const op of ['require_nic','boost_enabled','category','district']){
 const target={category:'land',district:'kandy'}[op]||'setting';
 const current=async()=> (await api('admin/controls',undefined,staff)).data;
 const config=await current();
 for(const flag of (op==='category'||op==='district'?[false,true]:[true,false])){
   const version_seen=(await current()).config_version;
   const change={op,target,version_seen,flag,note:'Isolated test'};
   await api('admin/controls',change,staff,200,'PATCH');
   await api('admin/controls',change,staff,409,'PATCH');
   const options=(await api('posting-options')).data;
   assert.equal('boost_enabled' in options,false);
   if(op==='boost_enabled')assert.equal((await current())[op],flag);
   else if(op==='require_nic')assert.equal(options.require_nic,flag);
   else assert.equal(options[op==='category'?'categories':'districts'].some(row=>row.id===target),flag);
 }
}
assert.ok((await api('staff/auth/me?portal=super_admin',undefined,staff)).data.staff);
await api('my-listings',undefined,staff,401);
await api('admin/actions',{queue:'tickets',decision:'resolved',id:ticket.data.id,reason:'Test resolution'},staff);
const email='area'+Date.now()+'@example.test',password=crypto.randomUUID();
await api('admin/team',{action:'create_staff',full_name:'Test reviewer',email,password,staff_role:'area_admin',permissions:['listings.review'],districts:['colombo']},staff);
const team=await api('admin/team',undefined,staff);
assert.ok(team.data.team.some(m=>m.email===email));
const area=(await api('staff/auth/login',{portal:'area_admin',email,password})).cookie;
const roles={guest:'',customer,super_admin:staff,area_admin:area};
for(const portal of ['central_admin','support','finance']){
 const email=portal+Date.now()+'@example.test';
 await api('admin/team',{action:'create_staff',full_name:'Test '+portal,email,password,staff_role:portal,districts:[],permissions:portal==='finance'?[]:portal==='support'?['reports.manage']:['listings.review']},staff);
 roles[portal]=(await api('staff/auth/login',{portal,email,password})).cookie;
}
let checked=0;
for(const [role,cookies] of Object.entries(roles)){
 for(const {method,path} of matrix.filter(x=>x.path.startsWith('/api/v1/admin/'))){
  const endpoint=path.split('/').at(-1);
  const allowed=role==='super_admin'||(role==='central_admin'&&endpoint!=='forms')||(['support','area_admin','finance'].includes(role)&&(['queues','audit'].includes(endpoint)||(endpoint==='actions'&&role!=='finance')));
  const {status}=await request(path,method,method==='GET'?undefined:endpoint==='team'?{action:'create_staff'}:{},cookies);
  const expected=['guest','customer'].includes(role)?[401]:!allowed?[403]:method==='GET'?[200]:[400,422,409];
  assert.ok(expected.includes(status),[role,method,path,status].join(' '));
  checked++;
 }
}
console.log('Admin role matrix passed',checked);
const listing={listing_type:'buy',category_id:'land',title:'Test plot for sale',district_id:'kandy',public_location_label:'Test area',land_perches:20,price_rupees:1000000};
await api('listings',{...listing,category_id:'bed_space'},customer,422);
const {data:{item}}=await api('listings',listing,customer,201);
const owned='my-listings/'+item.id;
assert.ok((await api('my-listings',undefined,customer)).data.items.some(r=>r.id===item.id));
await api(owned,{action:'save_edit',price_rupees:2000000},customer,200,'PATCH');
await api(owned,{action:'submit_for_review'},customer,422,'PATCH');
await api('enrolment',{kind:'identity',name:'Test owner',district:'kandy'},customer,404);
await api('enrolment',{kind:'business',type:'individual',name:'Example business',district:'kandy'},customer,201);
for(let i=0;i<3;i++){
 const pixels=Buffer.from(Array.from({length:4096},(_,j)=>((j%64)<(i+1)*14?230:0)));
 const img=await sharp(pixels,{raw:{width:64,height:64,channels:1}}).png().toBuffer();
 await api('media/photos/'+item.id,img,customer);
}
await api(owned,{action:'submit_for_review'},customer,200,'PATCH');
await api('admin/team',undefined,area,403);
const limited=await api('admin/queues?district=kandy',undefined,area);
assert.equal(limited.data.listings.length,0);
await api('admin/actions',{queue:'listings',decision:'approve',id:item.id},area,403);
const q=await api('admin/queues',undefined,staff);
assert.ok(q.data.listings.some(r=>r.id===item.id));
for(const [queue,decision] of [['business','approve'],['listings','approve']]){
 await api('admin/actions',{queue,decision,id:queue==='listings'?item.id:me.data.user.id,reason:'Sandbox workflow',external_method:'phone_call',checked:true},staff);
}
assert.equal((await api('my-listings',undefined,customer)).data.items[0].status,'active');
assert.ok((await api('listings')).data.items.some(r=>r.id===item.id));
await api('listings/'+item.slug);
{
 const boss=staff,listing=item,path=owned;
 const check=(p,session,body,expected,method)=>api(p,body,session||'',expected,method);
 const publicPrice=async()=>Number((await check('listings/'+listing.slug)).data.item.price_minor);
 const original=await publicPrice();
 await check('listings/'+listing.slug+'/view',null,{},204);
 const mine=async()=>(await check('my-listings',customer)).data.items.find(row=>row.id===listing.id);
 assert.ok((await mine()).views>=1);
 const verifyProperty=async(decision)=>{
   await check(path,customer,{action:'request_verification'},200,'PATCH');
   await check(path,customer,{action:'request_verification'},409,'PATCH');
   const row=(await check('admin/queues',boss)).data.prop_verif.find(r=>r.listing_id===listing.id&&r.status==='pending');
   assert.ok(row?.id);
   const payload={queue:'prop_verif',id:row.id,reason:'Synthetic test review',decision,checked:true};
   if(decision==='verify')await check('admin/actions',boss,{...payload,checked:false},422);
   await check('admin/actions',boss,payload);
   await check('admin/actions',boss,payload,409);
   const current=await mine();
   assert.equal(current.property_verified,decision==='verify');
   assert.equal(current.verification.status,decision==='verify'?'verified':decision);
   return payload;
 };
 await verifyProperty('info_required');
 const decisionPayload=await verifyProperty('verify');
 await check('admin/actions',boss,{...decisionPayload,decision:'revoke'});
 assert.equal((await mine()).property_verified,false);
 await verifyProperty('verify');
 console.log('Property request, resubmission, review, revoke, duplicate protections PASS');
 const update=(price,expected=200)=>check(path,customer,{action:'save_edit',price_rupees:price},expected,'PATCH');
 await update(-10,422);
 for(const decision of ['request_changes','approve']){
   await update(1234567);
   assert.equal((await mine()).edit_pending,true);
   assert.equal(await publicPrice(),original);
   await update(1324567,409);
   const row=(await check('admin/queues',boss)).data.listings.find(r=>r.id===listing.id);
   assert.ok(row?.revision_id);
   assert.equal(Number(row.previous.price_minor),original);
   const review={queue:'listings',decision,reason:'Check the amount',id:listing.id,revision_id:row.revision_id};
   await check('admin/actions',boss,review);
   await check('admin/actions',boss,review,409);
   assert.equal(await publicPrice(),decision==='approve'?123456700:original);
   assert.equal((await mine()).edit_pending,false);
 }
 assert.equal((await mine()).property_verified,false);
 console.log('Live version, view counter, correction, approval and duplicate decision PASS');
}
await api('listings/'+item.slug+'/contact',{channel:'call'},'',404);
await api('media/photos/'+item.id+'/0');
await api(owned,{action:'pause'},customer,200,'PATCH');
await api('listings/'+item.slug,undefined,'',404);
await api('media/photos/'+item.id+'/0',undefined,'',404);
await api(owned,{action:'resume'},customer,200,'PATCH');
await api('admin/actions',{queue:'listings',decision:'request_changes',id:item.id,reason:'Test change request'},staff);
await api(owned,{action:'save_edit',title:'Revised test plot',submit_for_review:true},customer,200,'PATCH');
await api('admin/audit',undefined,staff);
await api(owned,undefined,customer,200,'DELETE');
await api('auth/logout',{},customer);
assert.equal((await api('auth/me',undefined,customer)).data.user,null);
const login=await api('auth/otp/request',{phone,purpose:'login'});
const signed=await api('auth/otp/verify',{phone,purpose:'login',code:login.data.sandbox_otp});
assert.equal(signed.data.user.preferred_language,'ta');
const del=await api('account/delete',{confirm:'DELETE'},signed.cookie);
await api('account/delete/status?receipt='+del.data.receipt_code);
assert.equal((await api('auth/me',undefined,signed.cookie)).data.user,null);
await api('staff/auth/logout',{portal:'super_admin'},staff);
console.log('PASS');
