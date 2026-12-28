import {NextRequest,NextResponse} from 'next/server';
import {requireStaff,assertOriginSafeForCookieMutation} from '@/lib/auth';
import {controls,localControls} from '@/lib/controls';
import {localSandbox,sandbox} from '@/lib/sandbox';
import {createServerAdminSupabaseClient} from '@/lib/supabase';
import {categories,type Purpose} from '@/lib/posting';
import {requiredTerm,names,schema,type Rule} from '@/lib/terms';
const reply=(message:string,status=200)=>NextResponse.json({message},{status,headers:{'Cache-Control':'no-store'}});
export async function PATCH(req:NextRequest){
 if(!assertOriginSafeForCookieMutation(req))return reply('Invalid origin',403);
 const auth=await requireStaff(req,['super_admin']);
 if('response'in auth)return auth.response;
 const body=await req.json().catch(()=>null);
 const key=String(body?.key),[type,cat,sub]=key.split('/');
 const r=body?.rule,reason=String(body?.reason||'').trim();
 if(!Object.hasOwn(categories,type)||!(await controls()).categories.some(c=>c.id===cat&&c.listing_types.includes(type))||key!==type+'/'+cat+(sub?'/'+sub:'')||reason.length<3||reason.length>300||!r||typeof r.closed!=='boolean'||!['all','business','verified'].includes(r.access))return reply('Check selection and reason.',422);
 const rule:Rule={access:r.access,closed:r.closed};
 for(const k of ['extra','subtypes','hidden','required','order'] as const){
   const items=r[k]??[];
   if(!Array.isArray(items)||items.length>(k==='extra'||k==='subtypes'?15:100)||items.some(x=>typeof x!=='string'||!x.trim()||x.length>60||/[\/|<>\n]/.test(x)))return reply('Check field names.',422);
   rule[k]=Array.from(new Set<string>(items));
 }
 const keys=schema(type,cat,{extra:rule.extra,subtypes:rule.subtypes}).map(f=>f.key);
 if(rule.hidden!.some(k=>requiredTerm(type,cat,k))||[...rule.required!,...rule.hidden!].some(k=>!keys.includes(k))||rule.required!.some(k=>rule.hidden!.includes(k)))return reply('Check required and hidden fields.',422);
 const config=await controls();
 if(config.ruleVersion!==body.version)return reply('Settings changed. Reload before editing.',409);
 if(sub&&!(config.rules[type+'/'+cat]?.subtypes||names(cat)).includes(sub))return reply('Check the property subtype.',422);
 const rules={...config.rules,[key]:rule};
 const entry={action:'posting_forms.update',object_type:'posting_forms',object_id:'catalog',actor_staff_id:auth.user.staff_id,actor_profile_id:auth.user.id,reason,old_values:config.rules,new_values:rules};
 if(localSandbox(req)){
   localControls.rules=rules;localControls.ruleVersion++;
   sandbox.audit.unshift({...entry,id:crypto.randomUUID(),created_at:new Date().toISOString()});
 }else{
   const db=createServerAdminSupabaseClient();
   if(!db||(await db.from('audit_logs').insert(entry)).error)return reply('Could not save form settings.',503);
 }
 return reply('Posting form saved.');
}

export async function GET(req:NextRequest){
 const auth=await requireStaff(req,['super_admin']);
 if('response'in auth)return auth.response;
 const db=createServerAdminSupabaseClient();
 const result=localSandbox(req)?{error:null,data:sandbox.audit.filter(a=>a.object_type==='posting_forms').slice(0,20)}:
 await db?.from('audit_logs').select('id,created_at,reason,old_values').eq('object_type','posting_forms').eq('object_id','catalog').order('id',{ascending:false}).limit(20);
 if(!result?.data||result.error)return reply('Could not read previous forms.',503);
 return NextResponse.json(result.data.map(r=>({id:r.id,at:r.created_at,reason:r.reason,rules:r.old_values})),{headers:{'Cache-Control':'no-store'}});
}

export async function POST(req:NextRequest){
 if(!assertOriginSafeForCookieMutation(req))return reply('Invalid origin',403);
 const auth=await requireStaff(req,['super_admin']);
 if('response'in auth)return auth.response;
 const b=await req.json().catch(()=>null);
 const name_en=String(b?.name||'').trim(),reason=String(b?.reason||'').trim();
 const id=name_en.toLowerCase().replace(/ +/g,'_');
 const listing_types=['rent','buy','lease'].filter(t=>b?.types?.includes?.(t));
 if(!/^[a-z][a-z0-9_]{2,35}$/.test(id)||!listing_types.length||reason.length<3||reason.length>300||['all','sharing','all_rooms','all_types'].includes(id))return reply('Enter a unique English name, purpose and reason.',422);
 const current=await controls();
 if(current.categories.some(c=>c.id===id))return reply('Category already exists.',409);
 const item={id,name_en,listing_types,enabled:true};
 const entry={action:'category.create',object_type:'category',object_id:id,actor_staff_id:auth.user.staff_id,actor_profile_id:auth.user.id,reason,new_values:item};
 if(localSandbox(req)){
   localControls.categories.push(item);
   localControls.config_version++;
   sandbox.audit.unshift({...entry,id:crypto.randomUUID(),created_at:new Date().toISOString()});
 }else{
   const db=createServerAdminSupabaseClient();
   if(!db)return reply('Storage unavailable.',503);
   const added=await db.from('categories').insert({...item,slug:id.replaceAll('_','-'),sort_order:100+current.categories.length,name_si:String(b.si||name_en).slice(0,70),name_ta:String(b.ta||name_en).slice(0,70)});
   if(added.error)return reply('Could not add the category. Check its name.',409);
   if((await db.from('audit_logs').insert(entry)).error)return reply('Category created but audit failed. Reload before continuing.',503);
 }
 return reply('Category created.',201);
}
