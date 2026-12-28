import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const baseURL='https://book.staginternational.co';
const b=await chromium.launch({channel:'msedge'});
try {
const ctx=await b.newContext({baseURL,viewport:{width:390,height:860}});
const p=await ctx.newPage();
p.setDefaultTimeout(15000);
const go=async path=>{const r=await p.goto(path,{waitUntil:'domcontentloaded'});assert.equal(r.status(),200)};
await go('/');
const images=p.getByAltText('AI-generated sample property');
await images.first().waitFor();
const items=(await (await ctx.request.get('/api/v1/listings')).json()).items;
const samples=items.filter(i=>i.id.startsWith('22222222-2222-4222-8222-22222222220'));
console.log('home images',await images.count());
const urls=new Set();
for(const i of samples){
 await go('/listings/'+i.slug);
 await images.first().waitFor();
 assert.ok(await images.first().evaluate(async el=>{await el.decode();return el.naturalWidth>400}));
 urls.add(await images.first().getAttribute('src'));
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
}
assert.equal(urls.size,6);console.log('PASS 6 unique sample detail images');
await go('/auth');
const button=name=>p.getByRole('button',{name});
await button(/Send 6-digit OTP/).click();
await button(/Fill code/).waitFor();
const code=await p.locator('span.lg.bold').filter({hasText:/^\d{6}$/}).innerText();
const data={action:'verify',phone:'0000000000',purpose:'login',code};
const endpoint=baseURL+'/api/v1/auth/demo',headers={origin:baseURL};
assert.equal((await fetch(endpoint,{method:'POST',headers,body:JSON.stringify(data)})).status,400);
await button(/Fill code/).click();
await button(/Verify OTP/i).click();
await p.waitForURL(url=>url.pathname!='/auth');
assert.equal((await (await ctx.request.get('/api/v1/auth/me')).json()).user.display_name,'Demo visitor');
assert.equal((await ctx.request.post(endpoint,{headers,data})).status(),400);
for(const path of ['/api/v1/admin/queues','/api/v1/searches'])assert.equal((await ctx.request.get(path)).status(),401);
assert.equal((await ctx.request.post(endpoint,{headers,data:{...data,phone:'0771234567',action:'request'}})).status(),400);
assert.ok((await ctx.request.post('/api/v1/auth/logout',{headers})).ok());
assert.equal((await (await ctx.request.get('/api/v1/auth/me')).json()).user,null);
console.log('PASS demo login, browser binding, replay rejection, real number rejection, protected routes and logout');
} finally {await b.close()}
