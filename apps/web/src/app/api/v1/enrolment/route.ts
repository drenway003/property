import {controls} from '@/lib/controls';
import {NextRequest, NextResponse} from 'next/server';
import {createHmac} from 'node:crypto';
import {validateSriLankanNic} from '@property-book/contracts';
import {requireUser, assertOriginSafeForCookieMutation, checkRateLimit} from '@/lib/auth';
import {localSandbox, sandbox} from '@/lib/sandbox';
import {createServerAdminSupabaseClient} from '@/lib/supabase';

const reply = (message:string,status=422)=>NextResponse.json({message},{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:NextRequest){
  const auth=await requireUser(req);
  if('response' in auth) return auth.response;
  const {user}=auth;
  if(!assertOriginSafeForCookieMutation(req)) return reply('Invalid origin',403);
  if(!(await checkRateLimit('enrol:'+user.id,10,600000)).allowed) return reply('Try later',429);
  const b=await req.json().catch(()=>null);
  if(!b || typeof b.name!=='string'|| b.name.trim().length<2 || b.name.length>120 || !(await controls()).districts.some(d=>d.id===b.district&&d.enabled)) return reply('Check the name and district.');
  const {kind,district}=b;
  const name=b.name.trim();
  let details;
  const conflict=()=>reply('Unable to submit. Check your status or contact support.',409);
  if(kind==='identity'){
    if(!(await controls()).require_nic)return reply('Identity collection is off.',404);
    if(!['not_requested','unverified','info_required','expired'].includes(user.user_verification_status)) return conflict();
    if(!['owner','agent','developer','company'].includes(b.category)||typeof b.nic!=='string'||typeof b.birth!=='string'||!b.birth) return reply('Complete all identity fields.');
    const result=validateSriLankanNic(b.nic,b.birth);
    if(!result.valid||!result.canonical) return reply('Check the document number and birth date.');
    const key=localSandbox(req)?sandbox.key:process.env.NIC_HMAC_SECRET;
    if(!key || key.length<32) return reply('Identity service unavailable.',503);
    const digest=createHmac('sha256',key).update(result.canonical).digest('hex');
    details={kind,name,digest,category:b.category,format:result.format,mask:result.masked,birth:b.birth};
  } else if(kind==='business'){
    if(!['none','draft','info_required'].includes(user.business_status)) return conflict();
    if(!['registered_company','individual'].includes(b.type)) return reply('Choose a business type.');
    const registration=b.type==='registered_company'?String(b.registration||'').toUpperCase().replace(/[^A-Z0-9]/g,''):null;
    if(registration!==null && (registration.length<3||registration.length>64)) return reply('Check registration number.');
    details={kind,name,type:b.type,registration};
  } else return reply('Invalid request.');
  if(localSandbox(req)){
    const unique=details.digest || details.registration;
    if(unique && sandbox.claims.has(unique) && sandbox.claims.get(unique)!==user.id) return conflict();
    if(unique) sandbox.claims.set(unique,user.id);
    if(kind==='business') user.business_status='submitted';
    else {user.user_verification_status='pending';user.advertiser_category=b.category;}
    sandbox.requests.set(kind+user.id,{kind,name,district,owner:user.id});
    return reply('Queued locally for test review. Test data resets on restart.',201);
  }
  const db=createServerAdminSupabaseClient();
  if(!db) return reply('Service unavailable.',503);
  const {error}=await db.rpc('submit_enrolment',{person:user.id,district,details});
  if(error) return error.code==='23505'?conflict():reply('Submission unavailable. Check your status or try later.',503);
  return reply('Submitted for review.',201);
}
