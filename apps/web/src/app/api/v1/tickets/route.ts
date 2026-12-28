import {NextRequest,NextResponse} from 'next/server';
import {assertOriginSafeForCookieMutation,checkRateLimit,requireUser} from '@/lib/auth';
import {localSandbox,sandbox} from '@/lib/sandbox';
import {createServerAdminSupabaseClient} from '@/lib/supabase';
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:NextRequest){
  const auth=await requireUser(req);
  if('response'in auth)return auth.response;
  const id=auth.user.id;
  if(localSandbox(req))return reply({items:Array.from(sandbox.tickets.values()).filter(r=>r.profile_id===id)});
  const db=createServerAdminSupabaseClient();
  if(!db)return reply({error:'UNAVAILABLE'},503);
  const {data,error}=await db.from('support_tickets').select('id,subject,status,created_at').eq('profile_id',id).order('created_at',{ascending:false});
  return error?reply({error:'UNAVAILABLE'},503):reply({items:data});
}
export async function POST(req:NextRequest){
  const auth=await requireUser(req);
  if('response'in auth)return auth.response;
  if(!assertOriginSafeForCookieMutation(req))return reply({error:'INVALID_ORIGIN'},403);
  if(!(await checkRateLimit('ticket:'+auth.user.id,5,3600000)).allowed)return reply({error:'RATE_LIMITED'},429);
  const b=await req.json().catch(()=>null);
  if(!b||!['support','recovery','appeal'].includes(b.category)||typeof b.subject!=='string'||!b.subject.trim()||typeof b.body!=='string'||b.body.trim().length<10)return reply({error:'INVALID_MESSAGE'},422);
  const row={id:crypto.randomUUID(),created_at:new Date().toISOString(),profile_id:auth.user.id,subject:b.subject.trim().slice(0,120),body:b.body.trim().slice(0,1500),category:String(b.category),status:'open'};
  if(localSandbox(req))sandbox.tickets.set(row.id,row);
  else{
    const db=createServerAdminSupabaseClient();
    if(!db||(await db.from('support_tickets').insert(row)).error)return reply({error:'UNAVAILABLE'},503);
  }
  return reply({id:row.id},201);
}
