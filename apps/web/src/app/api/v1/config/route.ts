import { NextResponse } from 'next/server';
import { fetchPublicConfig } from '@/lib/repository';

export async function GET() {
  const { config, source } = await fetchPublicConfig();
  return NextResponse.json(config, {
    headers: {
      'Cache-Control': 'no-store',
      'X-Property-Book-Source': source,
      'X-Property-Book-Mode': config.platform_mode,
    },
  });
}
