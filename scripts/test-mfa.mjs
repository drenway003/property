// Disposable test project only. Never log enrollment material or session identifiers.
import {createClient} from '@supabase/supabase-js';
import {randomUUID,createHmac} from 'node:crypto';
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const e=process.env;
assert.equal(e.PB_TEST_RECORDS,'approved');
assert.equal(new URL(e.SUPABASE_URL).hostname,'splilaiowqucsdmdvdld.supabase.co');
const make=k=>createClient(e.SUPABASE_URL,k,{auth:{persistSession:false,autoRefreshToken:false}});
const admin=make(e.SUPABASE_SECRET_KEY),client=make(e.SUPABASE_PUBLISHABLE_KEY);
const run=randomUUID(),email='pb-factor-'+run+'@example.com',password=randomUUID()+'QA8!';
const check=async q=>{const r=await q;if(r.error)throw Error('Provider failure '+r.error.code);return r.data};
function code(secret){
 const bits=Array.from(secret.replace(/=+$/,''),x=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(x).toString(2).padStart(5,'0')).join('');
 const key=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2)));
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const h=createHmac('sha1',key).update(counter).digest();
 return String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0');
}
const {user}=await check(admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{pb_staff_setup:true}}));
let profile,browser;
try{
 profile=await check(admin.from('profiles').insert({auth_user_id:user.id,full_name:'Temporary reviewer',display_name:'Temporary reviewer',email,public_slug:'qa-'+run}).select('id').single());
 await check(admin.from('staff_accounts').insert({profile_id:profile.id,staff_role:'support',active:true,mfa_enabled:false}));
 const origin='http://127.0.0.1:3101';
 const first=await fetch(origin+'/api/v1/staff/auth/login',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({email,password,portal:'support'})});
 const setup=await first.json();
 assert.equal(setup.error,'SETUP_SCAN');
 assert.ok(setup.qr.startsWith('data:image/svg+xml'));
 assert.equal(first.headers.has('set-cookie'),false);
 console.log('First-use QR issued without staff session');
 await check(client.auth.signInWithPassword({email,password}));
 await check(client.auth.mfa.unenroll({factorId:setup.setupId}));
 const factor=await check(client.auth.mfa.enroll({factorType:'totp'}));
 await check(client.auth.mfa.challengeAndVerify({factorId:factor.id,code:code(factor.totp.secret)}));
 await client.auth.signOut();
 browser=await chromium.launch({channel:'msedge'});
 const p=await browser.newPage({baseURL:'http://127.0.0.1:3101'});
 await p.goto('/support/login');
 await p.locator('input[type=email]').fill(email);
 await p.locator('input[type=password]').fill(password);
 await p.locator('button[type=submit]').click();
 await p.getByLabel('Authenticator code').waitFor();
 assert.equal((await p.request.get('/api/v1/admin/queues?portal=support')).status(),401);
 console.log('Password alone denied');
 await new Promise(r=>setTimeout(r,32000-Date.now()%30000));
 await p.getByLabel('Authenticator code').fill(code(factor.totp.secret));
 await p.locator('button[type=submit]').click();
 await p.locator('.pb-admin-shell').waitFor();
 assert.equal((await p.request.get('/api/v1/admin/queues?portal=support')).status(),200);
 console.log('TOTP verified and staff queue accessible');
}finally{
 await browser?.close();
 if(profile){
  await check(admin.from('staff_accounts').delete().eq('profile_id',profile.id));
  await check(admin.from('profiles').delete().eq('id',profile.id));
 }
 await check(admin.auth.admin.deleteUser(user.id));
 console.log('Temporary factor account removed');
}
