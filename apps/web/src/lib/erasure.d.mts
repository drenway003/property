import type {SupabaseClient} from '@supabase/supabase-js';
export function eraser(sign:typeof import('./r2').createR2PresignedUrl):(db:SupabaseClient,id:string,apply:boolean)=>Promise<string>;
