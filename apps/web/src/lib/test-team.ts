import {scryptSync,randomBytes,timingSafeEqual} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import {sandbox,testCustomer} from './sandbox';
import {ALL_STAFF_PERMISSIONS,getManageableStaffRoles,type AuthUser,type StaffRole} from './auth';

type Reviewer={user:AuthUser;active:boolean;hash:Buffer;salt:Buffer};
const local=globalThis as typeof globalThis & {pbTeam?:Map<string,Reviewer>};
const team=local.pbTeam??=new Map<string,Reviewer>();
export function localReviewer(email:string,password:string,portal:StaffRole){
  const member=Array.from(team.values()).find(m=>m.user.email===email);
  if(!member?.active||member.user.staff_role!==portal||!timingSafeEqual(member.hash,scryptSync(password,member.salt,32)))return null;
  return member.user;
}
export async function testTeam(req:NextRequest,actor:AuthUser){
  const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
  const roles=getManageableStaffRoles(actor.staff_role);
  const districts=['kandy','colombo'];
  const allowed=(p:string)=>ALL_STAFF_PERMISSIONS.some(a=>a.id===p);
  if(req.method==='GET'){
    const visible=Array.from(team.values()).filter(m=>roles.includes(m.user.staff_role!));
    return reply({team:visible.map(({user,active})=>({id:user.id,display_name:user.display_name,phone_e164:user.phone_e164,email:user.email,staff_role:user.staff_role,active,districts:user.assigned_districts,permissions:user.admin_permissions,is_self:false,can_manage:true,mfa_enabled:false})),
      available_districts:districts.map(id=>({id,name_en:id})),available_permissions:ALL_STAFF_PERMISSIONS,manageable_roles:roles});
  }
  const b=await req.json().catch(()=>null);
  const invalid=()=>reply({message:'Check the staff details and role.'},422);
  if(!b)return invalid();
  let target=team.get(b.staff_id);
  if(b.action==='create_staff'){
    const email=String(b.email||'').trim().toLowerCase();
    if(!roles.includes(b.staff_role)||!email.includes('@')||email==='reviewer@example.test'||typeof b.password!=='string'||b.password.length<8||
      !Array.isArray(b.districts)||!Array.isArray(b.permissions)||Array.from(team.values()).some(m=>m.user.email===email))return invalid();
    const user=testCustomer(String(b.phone||''),String(b.full_name||''));
    user.email=email;user.staff_role=b.staff_role;user.staff_id=user.id;
    user.assigned_districts=b.districts.filter((d:string)=>districts.includes(d));
    user.admin_permissions=b.permissions.filter(allowed);
    const salt=randomBytes(16);
    target={user,active:true,salt,hash:scryptSync(b.password,salt,32)};
    team.set(user.id,target);
  }else{
    if(!target||!roles.includes(target.user.staff_role!))return reply({error:'FORBIDDEN'},403);
    const u=target.user;
    const toggle=(items:string[],id:string,add:boolean)=>add?Array.from(new Set([...items,id])):items.filter(x=>x!==id);
    if(['assign_district','remove_district'].includes(b.action)&&districts.includes(b.district_id))u.assigned_districts=toggle(u.assigned_districts,b.district_id,b.action==='assign_district');
    else if(['grant_permission','revoke_permission'].includes(b.action)&&allowed(b.permission))u.admin_permissions=toggle(u.admin_permissions,b.permission,b.action==='grant_permission');
    else if(b.action==='update_role'&&roles.includes(b.staff_role))u.staff_role=b.staff_role;
    else if(b.action==='suspend_staff'||b.action==='reactivate_staff')target.active=b.action==='reactivate_staff';
    else if(b.action==='reset_password'&&typeof b.new_password==='string'&&b.new_password.length>=8)target.hash=scryptSync(b.new_password,target.salt,32);
    else if(b.action!=='revoke_sessions')return invalid();
    for(const [key,s] of sandbox.staff)if(s.user.id===u.id)sandbox.staff.delete(key);
  }
  sandbox.audit.unshift({id:crypto.randomUUID(),actor_staff_id:actor.id,action:b.action,object_id:target.user.id,object_type:'staff',created_at:new Date().toISOString()});
  return reply({ok:true});
}
