import {NextRequest,NextResponse} from 'next/server';
import {requireUser,extractBearerOrCookieToken,assertOriginSafeForCookieMutation} from '@/lib/auth';
import {createPublicSupabaseClient} from '@/lib/supabase';
import {localSandbox,sandbox} from '@/lib/sandbox';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:NextRequest){
  const auth=await requireUser(req);
  if('response' in auth)return auth.response;
  const id=auth.user.id;
  if(localSandbox(req))return reply(sandbox.library.get(id)||{saves:[],likes:[],follows:[]});
  const db=createPublicSupabaseClient(extractBearerOrCookieToken(req).token);
  if(!db)return reply({error:'UNAVAILABLE'},503);
  const [s,l,f]=await Promise.all([db.from('saves').select('listing_id').eq('profile_id',id),
    db.from('likes').select('listing_id').eq('profile_id',id),db.rpc('my_follows')]);
  if(s.error||l.error||f.error)return reply({error:'UNAVAILABLE'},503);
  return reply({saves:s.data.map(r=>r.listing_id),likes:l.data.map(r=>r.listing_id),follows:f.data.map((r:{slug:string})=>r.slug)});
}
export async function PATCH(req:NextRequest){
  const auth=await requireUser(req);
  if('response' in auth)return auth.response;
  if(!assertOriginSafeForCookieMutation(req))return reply({error:'INVALID_ORIGIN'},403);
  const b=await req.json().catch(()=>null);
  if(!b||!['saves','likes','follows'].includes(b.kind)||typeof b.key!=='string'||!b.key||b.key.length>180||typeof b.on!=='boolean')return reply({error:'INVALID_ITEM'},422);
  const id=auth.user.id;
  if(localSandbox(req)){
    const state:Record<string,string[]>=sandbox.library.get(id)||{saves:[],likes:[],follows:[]};
    const values=new Set(state[b.kind]);
    if(b.on)values.add(b.key);else values.delete(b.key);
    state[b.kind]=Array.from(values);sandbox.library.set(id,state);
  }else{
    const db=createPublicSupabaseClient(extractBearerOrCookieToken(req).token);
    if(!db)return reply({error:'UNAVAILABLE'},503);
    const target={listing_id:b.key,profile_id:id};
    const result=b.kind==='follows'?await db.rpc('change_follow',{slug:b.key,enabled:b.on}):
      b.on?await db.from(b.kind).upsert(target,{ignoreDuplicates:true}):await db.from(b.kind).delete().match(target);
    if(result.error)return reply({error:'UPDATE_FAILED'},409);
  }
  return reply({ok:true});
}
