import {normalizeSriLankanPhone} from '@property-book/contracts';
import {createPublicSupabaseClient,createServerAdminSupabaseClient} from '@/lib/supabase';
import {resolveAuthUserFromProfile,recordUserSession,setSessionCookies} from '@/lib/auth';
import {forgetPreview} from '@/lib/preview-listings';
import {NextRequest,NextResponse} from 'next/server';
import {createHmac,randomBytes,randomInt,randomUUID} from 'node:crypto';
import {assertOriginSafeForCookieMutation,checkRateLimit,getClientIp,ACCESS_COOKIE,REFRESH_COOKIE} from '@/lib/auth';
import {sandbox,testCustomer} from '@/lib/sandbox';

const options={httpOnly:true,secure:true,sameSite:'strict' as const,path:'/'};
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req:NextRequest){
  if(process.env.PB_DEMO_LOGIN!=='true')return reply({},404);
  if(!assertOriginSafeForCookieMutation(req)||req.cookies.has(ACCESS_COOKIE)||req.cookies.has(REFRESH_COOKIE))return reply({message:'Sign out first or open the test in a private tab.'},403);
  const body=await req.json().catch(()=>null);
  const preview=body?.phone==='0000000000';
  const normalized=normalizeSriLankanPhone(typeof body?.phone==='string'?body.phone:'');
  if(!body||(!preview&&!normalized.valid)||!['login','signup'].includes(body.purpose))return reply({message:'Enter a valid Sri Lankan mobile number.'},400);
  const phone=preview?'preview':normalized.e164;
  const saved=req.cookies.get('__Host-pbSandboxDevice')?.value||'';
  const device=/^[a-f0-9]{64}$/.test(saved)?saved:randomBytes(32).toString('hex');
  const binding=createHmac('sha256',preview?sandbox.key:device).update(phone).digest('hex');
  if(!(await checkRateLimit('demo:'+getClientIp(req),30,600000)).allowed)return reply({message:'Please retry later.'},429);
  const now=Date.now();
  for(const [key,item] of sandbox.demoCodes)if(item.expires<=now)sandbox.demoCodes.delete(key);
  for(const [key,item] of sandbox.demoSessions)if(item.expires<=now)forgetPreview(key);
  const id=req.cookies.get('__Host-pbChallenge')?.value||'';
  const current=sandbox.demoCodes.get(id);
  if(body.action==='request'){
    if(current&&current.expires-now>240000)return reply({message:'Wait one minute before requesting another code.'},429);
    if(sandbox.demoCodes.size>=500)return reply({message:'Demo busy. Try later.'},429);
    sandbox.demoCodes.delete(id);
    const code=String(randomInt(100000,1000000)),key=randomUUID();
    sandbox.demoCodes.set(key,{code,binding,purpose:body.purpose,expires:now+300000,tries:0});
    const res=reply({sandbox_otp:code});
    if(!preview)res.cookies.set('__Host-pbSandboxDevice',device,{...options,maxAge:2592000});
    res.cookies.set('__Host-pbChallenge',key,{...options,maxAge:300});
    return res;
  }
  if(body.action!=='verify'||!current||current.binding!==binding||current.purpose!==body.purpose||current.code!==body.code){
    if(current&&++current.tries>=5)sandbox.demoCodes.delete(id);
    return reply({message:'Invalid or expired demo code.'},400);
  }
  sandbox.demoCodes.delete(id);
  if(!preview)return connected(req,body,phone,device);
  if(sandbox.demoSessions.size>=500)return reply({message:'Demo busy. Try later.'},429);
  const user=testCustomer('0000000000','Demo visitor',body.language);
  user.phone_verified=false;
  user.contact_visibility={call:false,whatsapp:false};
  const key=randomUUID();
  forgetPreview(req.cookies.get("__Host-pbDemo")?.value||"");
  setTimeout(()=>forgetPreview(key),1800000).unref();
  sandbox.demoSessions.set(key,{user,expires:now+1800000});
  const res=reply({user});
  res.cookies.set('__Host-pbChallenge','',{...options,maxAge:0});
  res.cookies.set('__Host-pbDemo',key,{...options,maxAge:1800});
  return res;
}

// A code shown on screen proves no ownership. A separate browser credential
// identifies a sandbox account. Never look up or claim an actual phone profile.
async function connected(req:NextRequest,body:Record<string,unknown>,phone:string,device:string){
  const db=createServerAdminSupabaseClient(),client=createPublicSupabaseClient();
  const unavailable=()=>reply({message:'Test account unavailable. Please try again later.'},503);
  if(!db||!client)return unavailable();
  const derive=(purpose:string)=>createHmac('sha256',device).update(purpose+phone).digest('hex');
  const email='sandbox-'+derive('identity').slice(0,40)+'@example.com';
  const password=derive('credential')+'!Aa9';
  if(body.purpose==='signup'){
    const name=typeof body.full_name==='string'?body.full_name.trim():'';
    if(name.length<2||name.length>80||body.consent_terms!==true)return reply({message:'Enter your name and accept the terms.'},422);
    if(!(await checkRateLimit('sandbox-new:'+getClientIp(req),6,3600000)).allowed)return reply({message:'Registration limit reached. Try later.'},429);
    const created=await db.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{pb_sandbox_customer:true}});
    if(created.error){
      if(['email_exists','user_already_exists'].includes(created.error.code||''))return reply({message:'Already registered in this browser. Choose Log in.'},409);
      return unavailable();
    }
    const uid=created.data.user.id;
    const profile=await db.from('profiles').insert({auth_user_id:uid,public_slug:'sandbox-'+randomUUID(),full_name:name,display_name:'Test · '+name,
      preferred_language:body.language==='ta'||body.language==='si'?body.language:'en',contact_visibility:{call:false,whatsapp:false}}).select('id').single();
    const consent=profile.data&&await db.from('consent_records').insert(['terms','privacy','marketing'].map(consent_type=>({
      profile_id:profile.data.id,consent_type,policy_version:process.env.POLICY_VERSION||'v1.0-draft',source:'web',
      granted:consent_type!=='marketing'||body.consent_marketing===true
    })));
    if(!consent||consent.error){
      if(profile.data)await db.from('profiles').delete().eq('id',profile.data.id).eq('auth_user_id',uid);
      await db.auth.admin.deleteUser(uid);
      return unavailable();
    }
  }
  const login=await client.auth.signInWithPassword({email,password});
  const {session,user:identity}=login.data;
  if(!session||identity?.app_metadata.pb_sandbox_customer!==true)
    return reply({message:'No sandbox login available here. Create an account first or use the browser you registered with.'},401);
  const user=await resolveAuthUserFromProfile(db,identity.id);
  if(!user||user.staff_role){
    await client.auth.signOut({scope:'local'});
    return reply({message:'This test account cannot sign in.'},403);
  }
  await recordUserSession({profileId:user.id,refreshToken:session.refresh_token,req});
  const response=reply({user});
  response.cookies.set('__Host-pbChallenge','',{...options,maxAge:0});
  response.cookies.set('__Host-pbSandboxDevice',device,{...options,maxAge:2592000});
  response.cookies.set('__Host-pbDemo','',{...options,maxAge:0});
  setSessionCookies(response,req,session.access_token,session.refresh_token);
  return response;
}
