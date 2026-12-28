import fs from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
const origin='http://127.0.0.1:3100';
const root='apps/web/src/app/';
const paths=fs.readdirSync(root,{recursive:true}).map(x=>x.replaceAll('\\','/'));
const id='11111111-1111-4111-8111-111111111111';
const urlFor=file=>'/'+file.replace(/\/?(page.tsx|route.ts)$/,'').replace('[id]',id).replace('[position]','0').replace('[slug]','example');
const request=async(path,method='GET',body,jar='')=>{
 const res=await fetch(origin+path,{method,redirect:'manual',headers:{origin,'x-requested-with':'PropertyBook','x-pb-portal':jar.includes('pb_aa_access')?'area_admin':'super_admin',cookie:jar,'content-type':Buffer.isBuffer(body)?'image/png':'application/json'},body:Buffer.isBuffer(body)?body:JSON.stringify(body)});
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
    if(status===500)process.exitCode=1;
   }catch{console.error('Unavailable',path);process.exitCode=1;}
  }
 }));
 process.exit();
}
const api=async(path,body,jar='',expected=200,method=body?'POST':'GET')=>{
 const r=await request('/api/v1/'+path,method,body,jar);
 console.log(method,path,r.status);
 assert.equal(r.status,expected,path+' '+(r.data.error||''));
 return r;
};
const phone='077'+String(Date.now()).slice(-7);
const challenge=await api('auth/otp/request',{phone,purpose:'signup'});
assert.equal(challenge.data.provider_mode,'sandbox');
const proof={phone,code:challenge.data.sandbox_otp,purpose:'signup',full_name:'Sandbox Customer',consent_terms:true};
const {cookie:customer}=await api('auth/otp/verify',proof);
assert.ok(customer);
await api('auth/otp/verify',proof,'',400);
const me=await api('auth/me',undefined,customer);
assert.ok(me.data.user);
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

for(const staff_role of ['central_admin','area_admin','support','finance']){
 await api('admin/team',{action:'create_staff',full_name:'Preview '+staff_role.replace('_',' '),email:staff_role+'@example.test',password:process.env.PB_LOCAL_REVIEW_PASSWORD,staff_role,districts:staff_role==='area_admin'?['kandy']:[],permissions:staff_role==='finance'?[]:staff_role==='support'?['reports.manage']:['listings.review','verification.user','verification.property','business.review','reports.manage']},staff);
}
await api('enrolment',{kind:'business',district:'kandy',name:'Kandy Example Properties',type:'individual'},customer,201);
for(const [title,category_id,district_id,price_rupees] of [['House for rent in Peradeniya','house','kandy',65000],['Apartment for rent in Dehiwala','apartment','colombo',90000]]){
 const {data:{item}}=await api('listings',{listing_type:'rent',category_id,district_id,title,price_rupees,bedrooms:3,bathrooms:2,parking_spots:1,public_location_label:title.split(' ').at(-1),description:'Local sample for approval testing. Synthetic photos only.',answers:{power:'Single-phase',WaterBill:'Separate meter',advanceMonths:'3'}},customer,201);
 const owned='my-listings/'+item.id;
for(let i=0;i<3;i++){
 const pixels=Buffer.from(Array.from({length:4096},(_,j)=>((j%64)<(i+1)*14?230:0)));
 const img=await sharp(pixels,{raw:{width:64,height:64,channels:1}}).png().toBuffer();
 await api('media/photos/'+item.id,img,customer);
}
await api(owned,{action:'submit_for_review'},customer,200,'PATCH');
}
