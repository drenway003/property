import {forgetPreview} from '@/lib/preview-listings';
import {NextRequest,NextResponse} from 'next/server';
import {randomInt,randomUUID} from 'node:crypto';
import {assertOriginSafeForCookieMutation,checkRateLimit,getClientIp,ACCESS_COOKIE,REFRESH_COOKIE} from '@/lib/auth';
import {sandbox,testCustomer} from '@/lib/sandbox';

const options={httpOnly:true,secure:true,sameSite:'strict' as const,path:'/'};
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req:NextRequest){
  if(process.env.PB_DEMO_LOGIN!=='true')return reply({},404);
  if(!assertOriginSafeForCookieMutation(req)||req.cookies.has(ACCESS_COOKIE)||req.cookies.has(REFRESH_COOKIE))return reply({message:'Sign out first or open the test in a private tab.'},403);
  const body=await req.json().catch(()=>null);
  if(body?.phone!=='0000000000'||!['login','signup'].includes(body.purpose))return reply({message:'Use the demo number only.'},400);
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
    sandbox.demoCodes.set(key,{code,purpose:body.purpose,expires:now+300000,tries:0});
    const res=reply({sandbox_otp:code});
    res.cookies.set('__Host-pbChallenge',key,{...options,maxAge:300});
    return res;
  }
  if(body.action!=='verify'||!current||current.purpose!==body.purpose||current.code!==body.code){
    if(current&&++current.tries>=5)sandbox.demoCodes.delete(id);
    return reply({message:'Invalid or expired demo code.'},400);
  }
  sandbox.demoCodes.delete(id);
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
