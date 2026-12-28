import type {NextRequest} from 'next/server';
import {sandbox} from './sandbox';
import {ACCESS_COOKIE,REFRESH_COOKIE,requireUser} from './auth';

// A preview identity is accepted only by the private listing workspace.
// It is never passed to Supabase, R2, moderation, or the public feed.
export function previewUser(req:NextRequest){
 if(process.env.PB_DEMO_LOGIN!=='true'||req.cookies.has(ACCESS_COOKIE)||req.cookies.has(REFRESH_COOKIE)||req.headers.has('authorization'))return null;
 const demo=sandbox.demoSessions.get(req.cookies.get('__Host-pbDemo')?.value||'');
 return demo&&demo.expires>Date.now()?demo.user:null;
}
export async function listingSession(req:NextRequest){
 const user=previewUser(req);
 return user?{user,preview:true}:requireUser(req);
}
export function forgetPreview(key:string){
 const session=sandbox.demoSessions.get(key);
 if(!session)return;
 sandbox.demoSessions.delete(key);
 for(const [id,row] of sandbox.listings){
   if(row.owner_profile_id!==session.user.id)continue;
   sandbox.images.delete(id);
   sandbox.edits.delete(id);
   sandbox.replacements.delete(id);
   sandbox.listings.delete(id);
 }
}
export function previewFull(bytes:number){
 for(const images of sandbox.images.values())for(const image of images.values())bytes+=image.byteLength;
 return bytes>64*1024*1024;
}
