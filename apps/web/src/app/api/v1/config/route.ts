import { NextResponse } from 'next/server';
import { fetchPublicConfig } from '@/lib/repository';

export async function GET() {
  const { config, dbError } = await fetchPublicConfig();
  return NextResponse.json(config, {
    status: dbError ? 503 : 200,
    headers: {
      'Cache-Control': 'no-store',
      'X-Property-Book-Source': 'supabase',
      'X-Property-Book-Mode': config.platform_mode,
      ...(dbError ? { 'X-Property-Book-DB-Error': dbError.slice(0, 120) } : {}),
    },
  });
}
