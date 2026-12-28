import type {MetadataRoute} from 'next';
import {website} from '@/lib/web-public';
export const dynamic='force-dynamic';
export default function robots():MetadataRoute.Robots{
 if(process.env.PB_DEMO_LOGIN==='true')return {rules:{userAgent:'*',disallow:'/'}};
 return {rules:{userAgent:'*',allow:'/',disallow:['/api/','/account/','/identity','/settings','/admin','/staff','/area-admin','/super-admin','/central-admin','/finance','/support','/my-listings','/post','/notifications','/business','/profile','/auth','/dev-accounts']},sitemap:website+'/sitemap.xml'};
}
