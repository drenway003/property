import { NextResponse } from 'next/server';
import { createServerAdminSupabaseClient, getPlatformMode, getSupabaseUrl } from '@/lib/supabase';

export async function GET() {
  const url = getSupabaseUrl();
  const mode = getPlatformMode();
  let supabaseReachable = false;
  let schemaMigrated = false;
  let storageBuckets = 0;

  const sb = createServerAdminSupabaseClient();
  if (sb && url) {
    try {
      const { error } = await sb.from('platform_settings').select('platform_mode').eq('id', 1).maybeSingle();
      supabaseReachable = true;
      schemaMigrated = !error;
    } catch {
      supabaseReachable = false;
    }
    try {
      const { data: buckets, error } = await sb.storage.listBuckets();
      if (!error && Array.isArray(buckets)) {
        supabaseReachable = true;
        storageBuckets = buckets.length;
      }
    } catch {
      // ignore
    }
  }

  return NextResponse.json({
    status: 'ok',
    service: 'property-book-web',
    platform_mode: mode,
    supabase: {
      configured: Boolean(url),
      reachable: supabaseReachable,
      schema_migrated: schemaMigrated,
      storage_buckets: storageBuckets,
    },
    pwa_disabled: true,
    timestamp: new Date().toISOString(),
  });
}
