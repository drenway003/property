import type { AuthUser } from './auth';
import { getSupabaseUrl, getSupabaseSecretKey } from './supabase';
import type { NextRequest } from 'next/server';

// Only an unconnected local dev process can issue an in-memory session.
export function localSandbox(req: NextRequest) {
  return (process.env.NODE_ENV === 'development'||(process.env.PB_TEST_ENVIRONMENT==='true'&&process.env.PB_LOCAL_ONLY==='true')) &&
    ['localhost', '127.0.0.1'].includes(req.nextUrl.hostname) &&
    !getSupabaseUrl() && !getSupabaseSecretKey();
}
type State = {
  demoCodes:Map<string,{code:string;binding:string;purpose:string;expires:number;tries:number}>;
  demoSessions:Map<string,{user:AuthUser;expires:number}>;
  blocked:Set<string>;
  searches:Map<string,{id:string;profile_id:string;name:string;filters:Record<string,string>;alerts_enabled:boolean}>;
  alerts:Map<string,{id:string;profile_id:string;title:string;body:string;link_path:string}>;
  tickets:Map<string,Record<string,string>>;
  library:Map<string,Record<string,string[]>>;
  receipts:Map<string,Record<string,string>>;
  audit:Record<string,unknown>[]; staff:Map<string,{user:AuthUser;expires:number}>;
  images: Map<string,Map<string,Buffer>>;
  claims: Map<string,string>; key:string; requests:Map<string,{kind:string;name:string;district:string;owner:string}>;
  users: Map<string, AuthUser>;
  sessions: Map<string, {user: AuthUser; expires: number; id:string}>;
  views:Map<string,number>;
  replacements:Map<string,{position:number;hash:string;bytes:Buffer}>;
  edits:Map<string,{id:string;patch:Record<string,unknown>;note?:string}>;
  listings: Map<string, Record<string, unknown>>;
};
const host = globalThis as typeof globalThis & {pbTestData?: State};
export const sandbox: State = host.pbTestData ??= {
  demoCodes:new Map(),demoSessions:new Map(),blocked:new Set(),searches:new Map(),alerts:new Map(),tickets:new Map(),library:new Map(),receipts:new Map(),staff:new Map(),audit:[],images:new Map(),claims:new Map(), key:crypto.randomUUID(), requests:new Map(),
  users: new Map<string, AuthUser>(), sessions: new Map<string, {user: AuthUser; expires: number; id:string}>(),
  views:new Map(),
  replacements:new Map(),
  edits:new Map(),
  listings: new Map<string, Record<string, unknown>>()
};
export function testCustomer(phone: string, name: string, language?: string): AuthUser {
  const id = crypto.randomUUID();
  return {id, public_slug: id, full_name:name, display_name:name, phone_e164:phone, phone_verified:true,
    preferred_language: language === 'si' || language === 'ta' ? language : 'en', email:null,
    advertiser_category:'owner', user_verification_status:'unverified', business_status:'none',
    verified:false, business:false, staff_role:null, staff_id:null, staff_mfa_enabled:false,
    assigned_districts:[], admin_permissions:[], contact_visibility:{call:true,whatsapp:true},
    notification_prefs:{transactional:true,alerts:false,marketing:false}};
}
