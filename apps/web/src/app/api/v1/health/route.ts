import { NextResponse } from 'next/server';
import { createServerAdminSupabaseClient, getPlatformMode, getSupabaseUrl } from '@/lib/supabase';
import { isR2Configured } from '@/lib/r2';

export async function GET() {
  const url = getSupabaseUrl();
  const mode = getPlatformMode();
  let supabaseReachable = false;
  let schemaReady = false;
  let dbError: string | null = null;
  let activeListings = 0;

  const sb = createServerAdminSupabaseClient();
  if (sb && url) {
    try {
      const { error, count } = await sb
        .from('public_listings_view')
        .select('id', { count: 'exact', head: true });
      supabaseReachable = true;
      if (error) {
        schemaReady = false;
        dbError = error.message;
      } else {
        schemaReady = true;
        activeListings = count ?? 0;
      }
    } catch (e) {
      dbError = (e as Error).message;
    }
  }

  return NextResponse.json({
    status: 'ok',
    service: 'property-book-web',
    platform_mode: mode,
    supabase: {
      configured: Boolean(url),
      reachable: supabaseReachable,
      schema_ready: schemaReady,
      active_listings: activeListings,
      error: dbError,
    },
    cloudflare_r2: {
      configured: isR2Configured(),
    },
    pwa_disabled: true,
    timestamp: new Date().toISOString(),
  });
}
