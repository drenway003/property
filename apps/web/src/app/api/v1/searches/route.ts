import {NextRequest,NextResponse} from 'next/server';
import {requireUser,extractBearerOrCookieToken,assertOriginSafeForCookieMutation,checkRateLimit} from '@/lib/auth';
import {createPublicSupabaseClient} from '@/lib/supabase';
import {localSandbox,sandbox} from '@/lib/sandbox';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:NextRequest){
 const auth=await requireUser(req);if('response'in auth)return auth.response;
 const id=auth.user.id;
 const enabled=!!auth.user.notification_prefs.alerts;
 if(localSandbox(req))return reply({enabled,items:Array.from(sandbox.searches.values()).filter(x=>x.profile_id===id),alerts:Array.from(sandbox.alerts.values()).filter(x=>x.profile_id===id).reverse()});
 const db=createPublicSupabaseClient(extractBearerOrCookieToken(req).token);
 if(!db)return reply({},503);
 const [items,alerts]=await Promise.all([
 db.from('saved_searches').select('id,name,filters,alerts_enabled').eq('profile_id',id).order('created_at',{ascending:false}),
 db.from('alerts').select('id,title,body,link_path').eq('profile_id',id).eq('kind','saved_search').order('created_at',{ascending:false}).limit(50)]);
 if(items.error||alerts.error)return reply({},503);
 return reply({enabled,items:items.data,alerts:alerts.data.filter(a=>/^\/listings\/[a-zA-Z0-9_-]+$/.test(a.link_path))});
}
export async function POST(req:NextRequest){
 const auth=await requireUser(req);if('response'in auth)return auth.response;
 if(!assertOriginSafeForCookieMutation(req))return reply({},403);
 const profile_id=auth.user.id;
 if(!(await checkRateLimit('search:'+profile_id,60,60000)).allowed)return reply({},429);
 const b=await req.json().catch(()=>null);
 const local=localSandbox(req);
 const db=createPublicSupabaseClient(extractBearerOrCookieToken(req).token);
 if(!local&&!db)return reply({},503);
 if(b?.id&&typeof b.id==='string'&&['remove','pause','enable'].includes(b.action)){
   const alerts_enabled=b.action==='enable';
   if(local){
     const row=sandbox.searches.get(b.id);
     if(!row||row.profile_id!==profile_id)return reply({},404);
     if(b.action==='remove')sandbox.searches.delete(b.id);else row.alerts_enabled=alerts_enabled;
   }else{
     const q=db!.from('saved_searches');
     const r=await (b.action==='remove'?q.delete():q.update({alerts_enabled})).match({id:b.id,profile_id}).select('id').maybeSingle();
     if(r.error||!r.data)return reply({},404);
   }
   return reply({ok:true});
 }
 const q=String(b?.q||'').trim(),district=String(b?.district||''),purpose=String(b?.purpose||'');
 if(b?.action!=='save'||(!q&&!district&&!purpose)||q.length>80||!/^[a-z_-]{0,64}$/.test(district)||!['','buy','rent','lease','sharing'].includes(purpose))return reply({error:'INVALID_SEARCH'},422);
 const row={id:crypto.randomUUID(),profile_id,name:[q,district,purpose].filter(Boolean).join(' / '),filters:{q,district,purpose,version:'pb1'},alerts_enabled:true};
 if(local)sandbox.searches.set(row.id,row);
 else if((await db!.from('saved_searches').insert(row)).error)return reply({},503);
 return reply({id:row.id},201);
}
