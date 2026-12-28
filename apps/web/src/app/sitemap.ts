import type {MetadataRoute} from 'next';
import {website,sampleId} from '@/lib/web-public';
import {createServerAdminSupabaseClient} from '@/lib/supabase';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const pages:MetadataRoute.Sitemap=['/','/search','/help','/safety','/privacy','/terms'].map(path=>({url:website+path}));
 const sb=createServerAdminSupabaseClient();
 if(!sb||process.env.PB_DEMO_LOGIN==='true')return pages;
 let cursor='';
 while(pages.length<50000){
   let query=sb.from('public_listings_view').select('id,slug').order('id').limit(500);
   if(cursor)query=query.gt('id',cursor);
   const {data,error}=await query;
   if(error)throw Error('Cannot read public listings');
   if(!data?.length)break;
   for(const item of data){
     if(pages.length<50000&&!sampleId(item.id)&&item.slug)pages.push({url:website+'/listings/'+encodeURIComponent(item.slug)});
   }
   cursor=data[data.length-1].id;
 }
 return pages;
}
