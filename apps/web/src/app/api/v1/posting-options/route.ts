import {NextResponse} from 'next/server';
import {controls} from '@/lib/controls';
export async function GET(){
  const headers={'Cache-Control':'no-store'};
  try{
    const config=await controls();
    return NextResponse.json({rules:config.rules,ruleVersion:config.ruleVersion,require_nic:config.require_nic,categories:config.categories.filter(c=>c.enabled),districts:config.districts.filter(d=>d.enabled)},{headers});
  }catch{return NextResponse.json({error:'CATALOG_UNAVAILABLE'},{status:503,headers})}
}
