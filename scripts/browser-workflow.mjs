import {chromium} from '@playwright/test';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import {randomUUID,randomInt} from 'node:crypto';
const live=process.env.PB_TEST_RECORDS==='approved';
const baseURL='http://127.0.0.1:'+(process.env.PB_CANDIDATE==='1'?(live?'3131':'3130'):(live?'3101':'3100'));
const run=randomUUID().slice(0,9), name='QA '+run, phone='077'+randomInt(1000000,9999999);
const password=randomUUID()+'Aa1!';
const email=live?'pb-'+run+'@example.com':'reviewer@example.test';
let cleanup=async()=>{}, stage='setup';
const browser=await chromium.launch({channel:'msedge'});
const errors=[];
const open=async()=>{
 const p=await browser.newPage({baseURL});await p.route('https://tile.openstreetmap.org/**',r=>r.abort());p.setDefaultTimeout(live?45000:8500);
 p.on('pageerror',e=>errors.push(e.name));
 p.on('response',r=>{if(r.status()>=400&&r.url().includes('/api/'))console.log(stage,r.request().method(),r.url().split('?')[0].replace(/[a-f0-9-]{36}/g,'ID'),r.status())});
 return p
};
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const page=await open(),staff=await open();
const login=async(p,role,mail,key)=>{
 await p.goto('/'+role.replace('_','-')+'/login');
 await p.locator('input[type=email]').fill(mail);
 await p.locator('input[type=password]').fill(key);
 await p.locator('button[type=submit]').click();
 await p.locator('.pb-admin-shell').waitFor();
 console.log(role,'signed in')
};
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
 if(live)cleanup=await setup();
 if(process.argv.includes('--roles-only')){await login(staff,'super_admin',email,live?password:process.env.PB_LOCAL_REVIEW_PASSWORD)}else{
 stage='guest';
 await page.goto('/post');await page.getByText('Sign in to post').waitFor();
 assert.equal((await page.request.post('/api/v1/listings',{data:{},headers:{origin:baseURL}})).status(),401);
 await page.getByText('Create account',{exact:true}).click();
 await page.getByLabel('Full name').fill(name);
 await page.getByLabel('Sri Lankan mobile number').fill(phone);
 await page.getByText(/I accept/).click();
 await btn(page,'Send 6-digit OTP').click();await page.getByText('Fill code').click();
 await btn(page,'Verify OTP & create account').click();
 await page.getByLabel('Listing title').waitFor();
 console.log('guest and customer passed');
 await login(staff,'super_admin',email,live?password:process.env.PB_LOCAL_REVIEW_PASSWORD);
 if(!live){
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
   console.log('19 category combinations passed');
 }
 const cases=[['Rent','house',{bedrooms:2,bathrooms:1}],['Sale','land',{land_perches:12}],['Lease','commercial',{floor_area_sqft:825}],['Room sharing','bed_space',{beds_total:5,beds_available:2}],['Rent','commercial',{floor_area_sqft:850,parking_spots:3}]];
 for(const [purpose,category,values] of cases){
   const shop=purpose==='Rent'&&category==='commercial',title=name+' '+purpose+(shop?' shop':'')+' example',sharing=purpose==='Room sharing';
   stage='post '+purpose;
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
   const files=await Promise.all([1,2,3].map(async n=>({name:'photo'+n+'.png',mimeType:'image/png',buffer:await sharp(Buffer.from(Array.from({length:65536},(_,j)=>j%256<56*n?226:20)),{raw:{width:256,height:256,channels:1}}).png().toBuffer()})));
   await page.locator('input[type=file]').setInputFiles(files);
   await page.getByText(/3 photos saved/).waitFor();
   if(shop){
     const image=async n=>(await page.request.get('/api/v1/media/photos/'+id+'/'+n)).body();
     const second=await image(1);
     await btn(page,'Make cover').first().click();
     await page.getByText('Photo order saved.').waitFor();
     assert.ok(second.equals(await image(0)));
     console.log('photo order persisted');
   }
   if(!live&&purpose==='Rent'&&!shop){
     await page.locator('input[type=file]').setInputFiles(files[0]);
     await page.getByText(/duplicate photo/i).waitFor();
   }
   await page.getByText('Continue to My listings to submit').click();
   const submit=async()=>{
     await page.getByText(title,{exact:true}).waitFor();
     const res=page.waitForResponse(r=>r.url().endsWith('/'+id)&&r.request().method()==='PATCH');
     await btn(page,'Submit for review').first().click();
     return (await res).status();
   };
   if(sharing){
     const status=await submit();console.log('personal limit',status);assert.ok([403,409,422].includes(status));
     await page.goto('/business');
     await page.getByLabel('Trading name').fill(name);
     if(!live){await page.getByLabel('Business type').selectOption('registered_company');await page.getByLabel('Registration number').fill('TEST'+run)}
     await page.getByLabel('Review district').selectOption('kandy');
     const enrolled=page.waitForResponse(r=>r.url().includes('/enrolment'));
     await btn(page,'Submit for review').click();assert.equal((await enrolled).status(),201);
     await review(name,true);await page.goto('/my-listings');
   }
   assert.equal(await submit(),200);
   await review(title);
   await page.reload();await page.getByText(title,{exact:true}).waitFor();
   const owned=(await (await page.request.get('/api/v1/my-listings')).json()).items.find(x=>x.id===id);
   const expected=shop?'LKR 450,000':sharing?'Per room':purpose==='Sale'?'LKR 500,000':purpose==='Lease'?'LKR 66,666.67':'3';
   assert.ok(Object.values(owned.attributes.summary).includes(expected),'missing saved '+expected);
   stage='public gallery '+category;
   const visitor=await open();
   await visitor.goto('/listings/'+owned.slug);
   for(let n=0;n<3;n++){
     await visitor.getByRole('button',{name:'Photo '+(n+1),exact:true}).click();
     const img=visitor.locator('img.pb-detail-image[src="/api/v1/media/photos/'+id+'/'+n+'"]');
     await img.waitFor({state:'visible'});
     assert.ok(await img.evaluate(async e=>{await e.decode();return e.naturalWidth>0&&e.naturalHeight>0}));
   }
   if(shop){
     const href=await visitor.getByText('View area on OpenStreetMap').getAttribute('href');
     assert.ok(href.includes('7.290571&mlon=80.633726'));
     console.log('Guest exact pin link passed');
   }
   await visitor.close();
   console.log('Guest gallery passed',category, purpose);
   const pub=await page.request.get('/api/v1/listings/'+owned.slug);
   assert.ok(pub.ok());assert.ok((await pub.text()).includes(expected),'missing public '+expected);
   if(shop){
     assert.equal(owned.attributes.summary['Exact location'],'7.290571, 80.633726');
     await page.goto('/listings/'+owned.slug);
     await page.getByText('Three-phase',{exact:true}).waitFor();
     await page.getByText('LKR 450,000',{exact:true}).waitFor();
     if(!live){
       const guest=await open();
       await guest.setViewportSize({width:1440,height:1000});
       await guest.goto('/explore');
       await guest.getByRole('link',{name:'View '+title}).waitFor();
       assert.ok((await guest.getByText('View area on OpenStreetMap').getAttribute('href')).includes('7.290571&mlon=80.633726'));
       await guest.goto('/');
       await guest.getByText('Facilities and utilities',{exact:true}).first().click();
       await guest.getByLabel(/Electricity connection/).first().selectOption('Three-phase');
       await guest.getByText(title,{exact:true}).first().waitFor();
       assert.equal(await guest.getByText(name+' Lease example',{exact:true}).count(),0);
       console.log('map marker and utility filter passed');
       await guest.close();
       const matches=await page.request.get('/api/v1/listings?q=Three-phase');
       assert.ok((await matches.json()).items.some(x=>x.id===id));
     }
     await page.goto('/my-listings');
   }
   console.log('saved and public',category,expected);
   assert.equal(owned.status,'active');assert.equal(owned.category_id,category);
   for(const [k,v] of Object.entries(values))assert.equal(Number(owned[k]),v);
   if(!live&&sharing){
     stage='sharing availability';
     for(const n of [0,2]){
       await btn(page.locator('.card').filter({hasText:title}),'Edit post').click();
       await page.getByLabel('Beds available now').fill(String(n));
       const changed=page.waitForResponse(r=>r.url().endsWith('/'+id)&&r.request().method()==='PATCH');
       await btn(page,'Save changes').click();
       assert.equal((await changed).status(),200);
       await page.goto('/listings/'+owned.slug);
       await page.getByText(n?'2 of 5 beds available':'Fully occupied',{exact:true}).waitFor();
       await page.goto('/my-listings');
     }
     console.log('occupied and reopened passed');
   }
   if(!live&&purpose==='Rent'&&!shop){
     stage='customer rework';
     const card=page.locator('.card').filter({hasText:title});
     const click=async(scope,label,method='PATCH')=>{
       const r=page.waitForResponse(r=>r.url().endsWith('/'+id)&&r.request().method()===method);
       await btn(scope,label).click();assert.equal((await r).status(),200);
     };
     await click(card,'Still available');
     await card.getByText(/Property verification .*Optional/).click();
     await click(card,'Request property verification');
     await staff.reload();
     await staff.locator('aside').getByText(/Property verification/).click();
     const requestRow=staff.locator('tr').filter({hasText:title});
     await btn(requestRow,'Verify').click();
     await staff.locator('textarea[name=reason]').fill('Synthetic property review');
     await staff.locator('[name=checked]').check();
     const decision=staff.waitForResponse(r=>r.url().includes('/admin/actions'));
     await btn(staff,'Confirm decision').click();
     assert.equal((await decision).status(),200);
     await page.reload();
     await card.locator('.badge-prop').waitFor();
     console.log('Property badge approved and visible to owner');
     await btn(card,'Edit post').click();
     await page.locator('input[maxlength="140"]').fill(title+' updated');
     await click(page,'Save changes');
     await page.getByText(/Changes awaiting review/).waitFor();
     assert.equal((await (await page.request.get('/api/v1/listings/'+owned.slug)).json()).item.title,title);
     await review(title+' updated');
     await page.reload();
     await page.getByText(title+' updated',{exact:true}).waitFor();
     assert.equal(await card.locator('.badge-prop').count(),0);
     console.log('Live edit and approval passed');
     const imagePath='/api/v1/media/photos/'+id+'/0';
     const oldCover=await (await page.request.get(imagePath)).body();
     await card.getByText('Replace a photo',{exact:true}).click();
     const buffer=await sharp(Buffer.from(Array.from({length:65536},(_,j)=>j<32768?230:0)),{raw:{width:256,height:256,channels:1}}).png().toBuffer();
     await card.locator('input[type=file]').setInputFiles({name:'replacement.png',mimeType:'image/png',buffer});
     await btn(card,'Send replacement for review').click();
     await page.getByText(/Changes awaiting review/).waitFor();
     assert.ok(oldCover.equals(await (await page.request.get(imagePath)).body()));
     await review(title+' updated');
     assert.ok(!oldCover.equals(await (await page.request.get(imagePath)).body()));
     await page.reload();
     console.log('Replacement image changed only after approval PASS');
     await click(card,'Pause');
     await click(card,'Resume');
     await review(title,false,'Request changes');
     await page.reload();
     await btn(card,'Edit post').click();
     await page.locator('input[maxlength="140"]').fill(title+' revised');
     await click(page,'Save & submit');
     await review(title+' revised');
     await page.reload();await page.getByText(title+' revised',{exact:true}).waitFor();
     console.log('availability, pause, resume, correction and resubmission passed');
   }
 }
 if(!live){
   stage='close listing';
   const sold=page.locator('.card').filter({hasText:name+' Sale example'});
   await btn(sold,'Mark sold/rented').click();
   await sold.getByText('Sold / Rented',{exact:true}).waitFor();
   await btn(sold,'Remove').click();
   await btn(page,'Remove listing').click();
   await sold.waitFor({state:'detached'});
   console.log('sale completion and removal passed');
   stage='customer controls';
   await staff.locator('aside').getByText('Customers').click();
   await staff.getByPlaceholder('Name, profile or account state').fill(name);
   const customer=staff.getByRole('switch',{name,exact:true});
   for(const action of ['Suspend','Reactivate']){
     await customer.filter({hasText:action}).click();
     await staff.getByLabel('Reason for audit').fill('Temporary customer eligibility test');
     await btn(staff,'Confirm change').click();
     await customer.filter({hasText:action==='Suspend'?'Reactivate':'Suspend'}).waitFor();
     assert.equal((await page.request.post('/api/v1/listings',{data:{},headers:{origin:baseURL}})).status(),401);
   }
   console.log('customer controls and revoked session passed');
 }
 }
 await roles();
 assert.deepEqual(errors,[]);console.log('BROWSER PASS');
}catch(e){console.log('FAIL',stage,e.name,e.stack?.split('\n').find(line=>line.includes('browser-workflow')),e.message.split('\n').slice(0,9).join(' ').slice(0,450));process.exitCode=1}
finally{await browser.close();await cleanup()}

async function roles(){
 if(!live){
   stage='settings';
   await staff.locator('aside').getByText('Posting settings').click();
   await staff.getByText('Configure posting forms',{exact:true}).click();
   const extra=staff.getByLabel('Additional text fields',{exact:false});
   await extra.fill('Shop licence notes');
   await staff.locator('[name=field-minimum]').selectOption('required');
   await staff.locator('[name=field-garbage_collection]').selectOption('hidden');
   await staff.getByLabel('Reason for form change').fill('Isolated test of posting controls');
   await btn(staff,'Save posting form').click();
   await staff.getByText('Posting form saved.',{exact:true}).waitFor();
   const opts=await (await staff.request.get('/api/v1/posting-options')).json();
   assert.ok(opts.rules['rent/commercial'].required.includes('minimum'));
   assert.equal(opts.rules['lease/commercial'],undefined);
   const prior=staff.getByLabel('Load a prior configuration');
   await prior.locator('option').nth(2).waitFor({state:'attached'});
   await prior.selectOption({index:2});
   assert.equal(await staff.locator('[name=field-minimum]').inputValue(),'optional');
   await staff.getByLabel('Reason for form change').fill('Restore former rules');
   const restore=staff.waitForResponse(r=>r.url().includes('/admin/forms')&&r.request().method()==='PATCH');
   await btn(staff,'Save posting form').click();
   assert.equal((await restore).status(),200);
   await staff.getByLabel('Configure subtype').selectOption('Shop');
   await staff.getByLabel('Posting eligibility').selectOption('business');
   await staff.getByLabel('Reason for form change').fill('Test shop only');
   const update=staff.waitForResponse(r=>r.url().includes('/admin/forms')&&r.request().method()==='PATCH');
   await btn(staff,'Save posting form').click();
   assert.equal((await update).status(),200);
   assert.equal((await (await staff.request.get('/api/v1/posting-options')).json()).rules['rent/commercial/Shop'].access,'business');
   await staff.getByText('Add property category',{exact:true}).click();
   const custom='Workshop '+run.replace(/-/g,'');
   await staff.getByLabel('New category name').fill(custom);
   await staff.locator('input[name=types][value=rent]').check();
   await staff.getByLabel('Reason for new category').fill('Temporary local category');
   await btn(staff,'Add category').click();
   await staff.getByText('Category created.',{exact:true}).waitFor();
   assert.ok((await (await staff.request.get('/api/v1/posting-options')).json()).categories.some(c=>c.name_en===custom));
   console.log('custom category and subtype passed');
   await staff.getByText('Configure posting forms',{exact:true}).click();
   console.log('independent admin settings passed');
   for(const label of ['Require NIC for posting','Paid listing boosts',/^land$/i,/^kandy$/i]){
     const control=staff.getByRole('switch',{name:label});
     for(let i=0;i<2;i++){
       const prev=await control.getAttribute('aria-checked');
       await control.click();await staff.getByLabel('Reason for audit').fill('Temporary browser test');
       await btn(staff,'Confirm change').click();
       await staff.locator('[role=switch][aria-checked="'+(prev==='false')+'"]').and(control).waitFor();
     }
     console.log(label,'toggle passed');
   }
 }
 stage='staff creation';
 await staff.locator('aside').getByText(/Staff accounts/).click();
 for(const role of ['central_admin','area_admin','support','finance']){
   const mail='qa'+role.replace('_','')+run+'@example.com';
   await staff.getByText('+ Create staff account',{exact:true}).click();
   await staff.getByLabel('Full name').fill(name);
   await staff.getByLabel(/Staff email/).fill(mail);
   await staff.getByLabel('Initial password').fill(password);
   await staff.getByLabel('Staff role').selectOption(role);
   if(role==='area_admin'){const k=staff.getByRole('dialog').getByRole('button',{name:/^kandy$/i});if(!(await k.getAttribute('class')).includes(' on'))await k.click()}
   const done=staff.waitForResponse(r=>r.url().includes('/admin/team')&&r.request().method()==='POST');
   await btn(staff,'Create staff account').click();
   const r=await done;assert.ok(r.ok(),'create '+role+' '+r.status());
   const p=await open();await login(p,role,mail,password);
   const menu=p.locator('aside');await menu.waitFor();
   assert.equal(await menu.getByText(/Staff accounts/).count(),role==='central_admin'?1:0);
   const row=staff.locator('tr').filter({hasText:mail});
   await row.waitFor();
   for(const action of ['Suspend','Reactivate']){
     const response=staff.waitForResponse(r=>r.url().includes('/admin/team')&&r.request().method()==='POST');
     await btn(row,action).click();
     assert.ok((await response).ok());
     if(action==='Suspend')assert.equal((await p.request.get('/api/v1/admin/queues?portal='+role)).status(),401);
   }
   console.log(role,'account control passed');
 }
}
async function setup(){
 const env=process.env;
 assert.equal(new URL(env.SUPABASE_URL).hostname,'splilaiowqucsdmdvdld.supabase.co');
 assert.equal(env.CLOUDFLARE_R2_ACCOUNT_ID,'3f3cbb6e6d634add51e2115550a1a157');
 const {createClient}=await import('@supabase/supabase-js');
 const {createR2PresignedUrl}=await import('../apps/web/src/lib/r2.ts');
 const db=createClient(env.SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false}});
 const data=async q=>{const r=await q;if(r.error)throw Error(r.error.code);return r.data};
 assert.equal((await data(db.from('profiles').select('id').eq('phone_e164','+94'+phone.slice(1)))).length,0);
 assert.equal((await data(db.from('profiles').select('id').eq('full_name',name))).length,0);
 const {user}=await data(db.auth.admin.createUser({email,password,email_confirm:true}));
 cleanup=async()=>{
   const rows=await data(db.from('profiles').select('id,auth_user_id').eq('full_name',name));
   let count=0;
   for(const row of rows.filter(r=>r.auth_user_id!==user.id).concat(rows.filter(r=>r.auth_user_id===user.id))){
     const listings=await data(db.from('listings').select('id').eq('owner_profile_id',row.id));
     for(const listing of listings){
       for(const img of await data(db.from('listing_media').select('object_key,bucket').eq('listing_id',listing.id))){
         assert.ok(img.object_key.startsWith('processed/'+row.id+'/'+listing.id+'/'));
         const signed=createR2PresignedUrl({bucketRole:img.bucket==='photos-private'?'private':'temp',method:'DELETE',objectKey:img.object_key});
         assert.ok((await fetch(signed.url,{method:'DELETE'})).ok);count++;
       }
     }
     await data(db.from('staff_accounts').delete().eq('profile_id',row.id));
     await data(db.from('profiles').delete().eq('id',row.id).eq('full_name',name));
     if(row.auth_user_id!==user.id)await data(db.auth.admin.deleteUser(row.auth_user_id));
   }
   await data(db.auth.admin.deleteUser(user.id));
   console.log('cleaned',count,'photos',rows.length,'profiles');
 };
 const root=await data(db.from('profiles').insert({auth_user_id:user.id,full_name:name,display_name:name,email,public_slug:'qa-'+run}).select('id').single());
 await data(db.from('staff_accounts').insert({profile_id:root.id,staff_role:'super_admin',active:true}));
 return cleanup;
}
