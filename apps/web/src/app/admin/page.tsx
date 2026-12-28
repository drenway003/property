import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {NextRequest} from 'next/server';
import {getAuthenticatedStaff, getPortalHomePath, PORTAL_COOKIES, type StaffPortal} from '@/lib/auth';

export const dynamic='force-dynamic';
export default async function AdminPage(){
  const incoming=await headers();
  const host=incoming.get('host');
  const request=new NextRequest(host&&/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)?'http://'+host+'/admin':'https://local.invalid/admin',{headers:incoming});
  for(const role of Object.keys(PORTAL_COOKIES) as StaffPortal[]){
    if(request.cookies.has(PORTAL_COOKIES[role].access)&&await getAuthenticatedStaff(request,role))redirect(getPortalHomePath(role));
  }
  redirect('/admin/login');
}
