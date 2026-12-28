import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const baseURL='https://book.staginternational.co';
const browser=await chromium.launch({channel:'msedge'});
try{
 const ctx=await browser.newContext({baseURL});
 const page=await ctx.newPage();
 page.setDefaultTimeout(15000);
 const examples=(await (await ctx.request.get('/api/v1/listings')).json()).items.filter(i=>i.id.startsWith('22222222-2222-4222-8222-22222222220'));
 const detail='/listings/'+examples[0].slug;
 const sitemap=await (await ctx.request.get('/sitemap.xml')).text();
 assert.ok(sitemap.includes('<urlset')&&!sitemap.includes(examples[0].slug));
 const result=await ctx.request.get('/robots.txt');
 assert.ok(result.ok());
 const visits=['/','/search',detail,'/auth','/auth?mode=signup','/settings','/post','/business','/notifications','/admin/login','/super-admin/login','/central-admin/login','/area-admin/login','/support/login','/finance/login','/terms','/privacy','/help','/safety','/account/delete'];
 const paths=new Set();
 for(const path of visits){
  const res=await page.goto(path,{waitUntil:'domcontentloaded'});
  if(!res.ok()){console.log('STATUS',path,res.status());paths.add(path);continue}
  await page.locator('body').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await page.locator('a[href]:visible,button:enabled:visible,input:enabled:visible,select:enabled:visible,summary:visible').first().waitFor();
  if(path==='/post')await page.locator('a[href="/auth?next=/post"]').waitFor();
  if(path.endsWith('/login')&&path!=='/admin/login')await page.locator('input[type="email"]').waitFor();
  await page.keyboard.press('Tab');
  const focus=await page.evaluate(()=>{const el=document.activeElement;return el!==document.body&&!!el?.getClientRects().length});
  if(!focus){console.log('KEYBOARD',path);paths.add(path)}
  if(path===detail){
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),baseURL+detail);
    assert.ok((await page.locator('meta[name=robots]').first().getAttribute('content')).includes('noindex'));
    assert.ok(await page.locator('meta[property="og:title"]').count());
    assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'),baseURL+detail);
    assert.ok(await page.locator('meta[name="twitter:card"]').count());
    console.log('PASS canonical, Open Graph, sample noindex and sitemap exclusion');
  }
  if(path==='/support/login'){
   const widget=page.locator('input[name="cf-turnstile-response"]');
   await widget.first().waitFor({state:'attached',timeout:12000});
   assert.equal(await page.locator('script[src*="challenges.cloudflare.com"]').count(),1);
   console.log('PASS Cloudflare script and response field mounted');
  }
  for(const width of [360,390,768,1440]){
    await page.setViewportSize({width,height:840});
    const dx=await page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return document.documentElement.scrollWidth-innerWidth});
    if(dx>1){paths.add(path);console.log('OVERFLOW',path,width,dx)}
  }
  console.log('LOADED',path);
 }
 console.log('checked',visits.length,'paths at four widths, issues',paths.size);
 assert.equal(paths.size,0);
}finally{await browser.close()}
