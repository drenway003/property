import type {Rules} from './terms';
import {categories} from './posting';
import {createServerAdminSupabaseClient} from './supabase';
import {IN_MEMORY_CONFIG} from './in-memory-store';

const init=()=>({
  rules:{} as Rules,ruleVersion:0,require_nic:false,boost_enabled:false,config_version:1,platform_mode:'FREE',
  categories:Array.from(new Set(Object.values(categories).flat())).map(id=>({id,name_en:id.replaceAll('_',' '),enabled:true,listing_types:Object.entries(categories).filter(([,ids])=>ids.includes(id)).map(([type])=>type)})),
  districts:IN_MEMORY_CONFIG.launch_districts.map(({id,name_en,enabled})=>({id,name_en,enabled}))
});
export type Controls=ReturnType<typeof init>;
const host=globalThis as typeof globalThis & {pbControls?:Controls};
export const localControls=host.pbControls??=init();
export async function controls():Promise<Controls>{
  const db=createServerAdminSupabaseClient();
  if(!db)return localControls;
  const [settings,types,places,forms]=await Promise.all([
    db.from('platform_settings').select('config_version,require_nic,boost_enabled,platform_mode').eq('id',1).single(),
    db.from('categories').select('id,name_en,enabled,listing_types').order('sort_order'),
    db.from('districts').select('id,name_en,enabled').order('launch_order'),
    db.from('audit_logs').select('id,new_values').eq('object_type','posting_forms').eq('object_id','catalog').order('id',{ascending:false}).limit(1).maybeSingle()
  ]);
  if(forms.error||!settings.data||!types.data||!places.data)throw Error('Posting options unavailable');
  return {...settings.data,rules:forms.data?.new_values||{},ruleVersion:forms.data?.id||0,categories:types.data,districts:places.data} as Controls;
}
