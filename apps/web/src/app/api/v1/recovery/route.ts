import {NextRequest,NextResponse} from 'next/server';
import {normalizeSriLankanPhone} from '@property-book/contracts';
import {assertOriginSafeForCookieMutation,checkRateLimit,getClientIp,verifyTurnstileToken} from '@/lib/auth';
import {createServerAdminSupabaseClient} from '@/lib/supabase';
import {localSandbox,sandbox} from '@/lib/sandbox';
export async function POST(req:NextRequest){
 const reply=(status:number)=>NextResponse.json({received:status===202},{status,headers:{'Cache-Control':'no-store'}});
 if(!assertOriginSafeForCookieMutation(req))return reply(403);
 const b=await req.json().catch(()=>null);
 const old=normalizeSriLankanPhone(String(b?.registered||'')),next=normalizeSriLankanPhone(String(b?.callback||''));
 if(!old.valid||!next.valid||old.e164===next.e164)return reply(422);
 const ip=getClientIp(req);
 if(!(await checkRateLimit('recover:'+ip,5,3600000)).allowed||!(await checkRateLimit('recover-phone:'+old.e164,3,86400000)).allowed)return reply(429);
 if(!(await verifyTurnstileToken(b?.turnstile_token,ip)).ok)return reply(403);
 const row={id:crypto.randomUUID(),category:'recovery',subject:'Lost SIM - identity check required',status:'open',body:'Registered mobile: '+old.e164+' / Callback: '+next.e164+'. Verify identity independently before any change.'};
 if(localSandbox(req))sandbox.tickets.set(row.id,row);
 else{
   const db=createServerAdminSupabaseClient();
   if(!db||(await db.from('support_tickets').insert(row)).error)return reply(503);
 }
 return reply(202);
}
