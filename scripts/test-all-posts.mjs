import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import sharp from 'sharp';
import {categories} from '../apps/web/src/lib/posting.ts';
const origin='http://127.0.0.1:3136';
async function api(path,body,cookie='',method=body?'POST':'GET'){
 const image=Buffer.isBuffer(body);
 const r=await fetch(origin+'/api/v1/'+path,{method,headers:{cookie,origin,'X-PB-Portal':'super_admin','X-Requested-With':'PropertyBook','Content-Type':image?'image/png':'application/json'},body:image?body:JSON.stringify(body)});
 const data=await r.json();
 if(!r.ok)throw Error([path,r.status,data.error,data.message].join(' '));
 return {data,cookie:r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')};
}
const photos=await Promise.all([0,1,2].map(i=>sharp(Buffer.from(Array.from({length:4096},(_,j)=>j%64<(i+1)*14?230:0)),{raw:{width:64,height:64,channels:1}}).png().toBuffer()));
for(const [type,options] of Object.entries(categories)){
 const password=randomUUID()+'Aa1!';
 const child=spawn(process.execPath,['apps/web/.next/standalone/apps/web/server.js'],{windowsHide:true,stdio:'ignore',env:{SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,PORT:'3136',HOSTNAME:'127.0.0.1',PB_LOCAL_REVIEW_PASSWORD:password,PB_TEST_ENVIRONMENT:'true',PB_LOCAL_ONLY:'true',PLATFORM_MODE:'FREE',EXPOSE_SANDBOX_OTP:'true'}});
 try{
 let ready=false;
 for(let i=0;i<60&&!ready;i++){await wait(250);assert.equal(child.exitCode,null);ready=await fetch(origin+'/api/v1/health').then(r=>r.json()).then(d=>d.supabase.configured===false).catch(()=>false)}
 assert.ok(ready);
 const phone='077'+String(Date.now()).slice(-7);
 const challenge=await api('auth/otp/request',{phone,purpose:'signup'});
 const {cookie:user}=await api('auth/otp/verify',{phone,purpose:'signup',code:challenge.data.sandbox_otp,full_name:'Local tester',consent_terms:true});
 const {cookie:admin}=await api('staff/auth/login',{portal:'super_admin',email:'reviewer@example.test',password});
 if(type==='rent'){
   const callback='076'+phone.slice(-7);
   await api('recovery',{registered:phone,callback});
   const tickets=(await api('admin/queues',undefined,admin)).data.tickets;
   const ticket=tickets.find(x=>x.category==='recovery');
   assert.ok(ticket);
   for(const decision of ['in_progress','resolved'])await api('admin/actions',{queue:'tickets',id:ticket.id,decision,reason:'Synthetic local check',checked:true,external_method:'unconfirmed'},admin);
   assert.ok(!(await api('admin/queues',undefined,admin)).data.tickets.some(t=>t.id===ticket.id));
   console.log('PASS local lost-SIM request and support queue review');
 }
 for(const c of options){
 const answers={lat:'7.29',lng:'80.63',publishExact:'yes'};
 if(type==='lease')answers.months='12';
 if(c==='commercial'){answers.subtype='Shop';if(type==='rent')Object.assign(answers,{months:'12',advanceMonths:'3'})}
 if(type==='sharing')answers.basis='Per room';
 const specs=type==='sharing'?{beds_total:3,beds_available:1}:c==='commercial'?{floor_area_sqft:550}:c==='land'?{land_perches:12}:c==='room'?{bathrooms:1}:{bedrooms:2,bathrooms:1};
 const {data:{item}}=await api('listings',{listing_type:type,category_id:c,title:'Local test '+type+' '+c,district_id:'kandy',public_location_label:'Kandy',price_rupees:120000,...specs,answers},user);
 const path='my-listings/'+item.id;
 for(const img of photos)await api('media/photos/'+item.id,img,user);
 await api(path,{action:'submit_for_review'},user,'PATCH');
 await api('admin/actions',{queue:'listings',decision:'approve',id:item.id,reason:'Local approval'},admin);
 const pub=await api('listings/'+item.slug);
 assert.equal(pub.data.item.category_id,c);
 assert.equal(pub.data.item.listing_type,type);
 if(c==='house'){
   const html=await (await fetch(origin+'/listings/'+item.slug)).text();
   assert.ok(html.includes('property="og:image"')&&html.includes('/api/v1/media/photos/'+item.id+'/0'));
 }
 await api(path,undefined,user,'DELETE');
 console.log('PASS',type,c);
 }
 }finally{if(child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r))}}
}