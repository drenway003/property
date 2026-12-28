import {chromium} from '@playwright/test';
import axe from 'axe-core';
import assert from 'node:assert/strict';
const issues=[];
const browser=await chromium.launch({channel:'msedge'});
try{
const baseURL=process.env.PB_AUDIT_LOCAL?'http://127.0.0.1:3135':'https://book.staginternational.co';
for(const lang of ['si','ta']){
const page=await browser.newPage({baseURL,bypassCSP:true,viewport:{width:lang==='si'?360:768,height:880}});
await page.addInitScript(l=>localStorage.setItem('pb_locale',l),lang);
for(const path of ['/','/search','/auth','/settings','/post','/business','/admin/login','/terms','/privacy','/help','/safety','/account/delete','/account/delete/status']){
 await page.goto(path,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(l=>document.documentElement.lang===l,lang,{timeout:10000});
 await page.addScriptTag({content:axe.source});
 const data=await page.evaluate(async()=>{
 const scan=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']},iframes:false});
 return {violations:scan.violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target[0]]),overflow:document.documentElement.scrollWidth>innerWidth+1,english:document.body.innerText.split('\n').filter(s=>/^[a-zA-Z][a-zA-Z ,.!?'-]{3,}$/.test(s))};
 });
 if(data.overflow||data.violations.length)issues.push([lang,path,data.violations]);
 console.log(lang,path,JSON.stringify(data));
}
await page.close();
}
assert.deepEqual(issues,[]);
}finally{await browser.close()}