import {NextRequest,NextResponse} from 'next/server';
import {checkRateLimit,assertOriginSafeForCookieMutation} from '@/lib/auth';
import {createServerAdminSupabaseClient} from '@/lib/supabase';
import {localSandbox,sandbox} from '@/lib/sandbox';
import {activeTestListings} from '@/lib/local-feed';

export async function POST(req:NextRequest,{params}:{params:Promise<{slug:string}>}){
 const reply=(status:number)=>new NextResponse(null,{status,headers:{'Cache-Control':'no-store'}});
 if(!assertOriginSafeForCookieMutation(req))return reply(403);
 const {slug}=await params;
 if(!slug||slug.length>180)return reply(404);
 const ip=req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'local';
 if(!(await checkRateLimit('impression:'+ip,90,60000)).allowed)return reply(429);
 const db=createServerAdminSupabaseClient();
 if(localSandbox(req)){
   const item=activeTestListings().find(r=>r.slug===slug);
   if(!item)return reply(404);
   sandbox.views.set(item.id,(sandbox.views.get(item.id)||0)+1);
   return reply(204);
 }
 if(!db)return reply(503);
 const listing=await db.from('public_listings_view').select('id').eq('slug',slug).maybeSingle();
 if(listing.error)return reply(503);
 if(!listing.data)return reply(404);
 const listing_id=listing.data.id;
 const metric_date=new Date(Date.now()+19800000).toISOString().slice(0,10);
 for(let attempt=0;attempt<4;attempt++){
   const match={listing_id,metric_date};
   const current=await db.from('listing_daily_metrics').select('views').match(match).maybeSingle();
   if(current.error)return reply(503);
   if(!current.data){
     const result=await db.from('listing_daily_metrics').insert({...match,views:1});
     if(!result.error)return reply(204);
     if(result.error.code!=='23505')return reply(503);
   }else{
     const views=current.data.views;
     const result=await db.from('listing_daily_metrics').update({views:views+1}).match({...match,views}).select('views').maybeSingle();
     if(result.error)return reply(503);
     if(result.data)return reply(204);
   }
 }
 return reply(503);
}
