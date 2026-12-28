import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:3130';
const health=await (await fetch(origin+'/api/v1/health')).json();
assert.equal(health.supabase.configured,false);
const browser=await chromium.launch({channel:'msedge'});
try{
 const page=await browser.newPage({baseURL:origin,viewport:{width:360,height:800}});
 page.setDefaultTimeout(12000);
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto('/auth?mode=signup&next=/notifications');
 await page.getByLabel('Full name').waitFor();
 for(const locale of ['si','ta','en']){
   await page.getByRole('button',{name:locale==='si'?/\u0dc3/:locale==='ta'?/\u0ba4/:/^English$/}).first().click();
   await page.locator('html[lang='+locale+']').waitFor({state:'attached'});
   if(locale!=='en')assert.equal(await page.getByLabel('Full name').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 console.log('PASS signup language switch at 360px');
 await page.getByText('Lost your SIM?',{exact:true}).click();
 await page.getByLabel('Registered mobile',{exact:true}).fill('0771234567');
 await page.getByLabel('Different callback number').fill('0712345678');
 await button('Request a callback').click();
 await page.getByText('Request received',{exact:true}).waitFor();
 console.log('PASS signed-out callback request');
 await page.getByLabel('Full name').fill('Local search tester');
 await page.getByLabel('Sri Lankan mobile number').fill('077'+String(Date.now()).slice(-7));
 await page.getByText(/I accept/).click();
 await button('Send 6-digit OTP').click();
 await button('Fill code').click();
 await button('Verify OTP & create account').click();
 await page.getByLabel('Title or town').fill('Peradeniya');
 const alerts=page.getByLabel('Show new matches here');
 if(!await alerts.isChecked())await alerts.click();
 await page.locator('input[type=checkbox]:checked:enabled').waitFor();
 await button('Save search').click();
 await page.locator('div.row').filter({hasText:'Peradeniya'}).last().waitFor();
 await page.reload();
 await page.locator('div.row').filter({hasText:'Peradeniya'}).last().waitFor();
 await button('Pause').click();await button('Resume').click();await button('Remove').click();
 await page.locator('div.row').filter({hasText:'Peradeniya'}).last().waitFor({state:'detached'});
 console.log('PASS saved search create, reload, pause, resume and remove');
}finally{await browser.close()}
