import {NextRequest,NextResponse} from 'next/server';
import {assertOriginSafeForCookieMutation,requireStaff} from '@/lib/auth';
import {controls,localControls} from '@/lib/controls';
import {localSandbox,sandbox} from '@/lib/sandbox';
import {createServerAdminSupabaseClient} from '@/lib/supabase';

const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:NextRequest){
  const auth=await requireStaff(req,['super_admin','central_admin']);
  if('response'in auth)return auth.response;
  const db=createServerAdminSupabaseClient();
  try{
    const settings=await controls();
    const customers=db?await db.from('profiles').select('id,display_name,account_state,business_status,user_verification_status,public_slug').eq('account_kind','customer').in('account_state',['active','suspended']).order('joined_at',{ascending:false}).limit(500):
      {data:Array.from(sandbox.users.values()).map(u=>({id:u.id,display_name:u.display_name,public_slug:u.public_slug,business_status:u.business_status,user_verification_status:u.user_verification_status,account_state:sandbox.blocked.has(u.id)?'suspended':'active'})),error:null};
    if(customers.error)throw Error();
    return reply({...settings,customers:customers.data,canConfigure:auth.user.staff_role==='super_admin'});
  }catch{return reply({message:'Could not load controls.'},503)}
}
export async function PATCH(req:NextRequest){
  if(!assertOriginSafeForCookieMutation(req))return reply({error:'INVALID_ORIGIN'},403);
  const auth=await requireStaff(req,['super_admin','central_admin']);
  if('response'in auth)return auth.response;
  const payload=await req.json().catch(()=>null);
  const {op,target,flag,version_seen}=payload||{};
  const note=String(payload?.note||'').trim().slice(0,300);
  if(!['customer','category','district','require_nic','boost_enabled'].includes(op)||typeof flag!=='boolean'||typeof target!=='string'||note.length<3||!Number.isInteger(version_seen))return reply({message:'A reason and current version are required.'},422);
  if(op!=='customer'&&auth.user.staff_role!=='super_admin')return reply({message:'Super Admin required.'},403);
  if(op==='require_nic'&&flag&&!localSandbox(req)&&(process.env.NIC_HMAC_SECRET||'').length<32)return reply({message:'Configure a persistent identity key before enabling NIC.'},409);
  if(localSandbox(req)){
    if(version_seen!==localControls.config_version)return reply({message:'Reload the settings.'},409);
    if(op==='customer'){
      if(!Array.from(sandbox.users.values()).some(u=>u.id===target))return reply({error:'NOT_FOUND'},404);
      if(flag)sandbox.blocked.delete(target);
      else{
        sandbox.blocked.add(target);
        for(const [key,s] of sandbox.sessions)if(s.user.id===target)sandbox.sessions.delete(key);
        for(const row of sandbox.listings.values())if(row.owner_profile_id===target&&['active','pending_review'].includes(String(row.status)))row.status='paused';
      }
    }else{
      if(op==='category'||op==='district'){
        const option=(op==='category'?localControls.categories:localControls.districts).find(r=>r.id===target);
        if(!option)return reply({error:'NOT_FOUND'},404);
        option.enabled=flag;
      }else if(op==='boost_enabled')localControls.boost_enabled=flag;
      else localControls.require_nic=flag;
      localControls.config_version++;
    }
    sandbox.audit.unshift({id:crypto.randomUUID(),action:'control.'+op,object_id:target,object_type:op,actor_staff_id:auth.user.id,reason:note,created_at:new Date().toISOString()});
  }else{
    const db=createServerAdminSupabaseClient();
    if(!db)return reply({error:'UNAVAILABLE'},503);
    const {error}=await db.rpc('apply_staff_control',{actor:auth.user.staff_id,op,target,flag,version_seen,note});
    if(error)return reply({message:'Could not update. Reload and verify the account or settings.'},409);
  }
  return reply({ok:true});
}
