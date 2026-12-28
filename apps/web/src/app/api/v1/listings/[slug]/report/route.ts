import {checkRateLimit,getClientIp} from '@/lib/auth';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createServerAdminSupabaseClient } from '@/lib/supabase';
import { IN_MEMORY_LISTINGS, IN_MEMORY_QUEUES } from '@/lib/in-memory-store';

const ALLOWED_REASONS = new Set(['scam', 'wrong_price', 'duplicate', 'sold_rented', 'abusive', 'unsafe', 'other']);

export async function POST(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  if(!(await checkRateLimit('report:'+getClientIp(req),12,600000)).allowed)return NextResponse.json({error:'RATE_LIMITED'},{status:429});
  const { slug } = await context.params;

  let body: { reason?: string; details?: string };
  try {
    body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  }

  const reason = ALLOWED_REASONS.has(body.reason || '') ? String(body.reason) : 'other';

  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    const listing = IN_MEMORY_LISTINGS.find((l) => l.slug === slug);
    if (!listing) return NextResponse.json({ error: 'LISTING_UNAVAILABLE' }, { status: 404 });
    const report = {
      id: crypto.randomUUID(),
      target_type: 'listing',
      target_id: listing.id,
      district_id: listing.district_id,
      reason,
      credible: true,
      status: 'open',
    };
    IN_MEMORY_QUEUES.reports.unshift(report);
    return NextResponse.json({ report: { id: report.id, status: report.status } }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  }

  const { data: listing, error: lErr } = await sb
    .from('public_listings_view')
    .select('id, district_id')
    .eq('slug', slug)
    .maybeSingle();

  if (lErr) return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 503 });
  if (!listing) return NextResponse.json({ error: 'LISTING_UNAVAILABLE' }, { status: 404 });

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const reporterHash = crypto.createHash('sha256').update(`${ip}:${listing.id}`).digest('hex').slice(0, 16);

  const { data, error } = await sb
    .from('reports')
    .insert({
      target_type: 'listing',
      target_id: listing.id,
      district_id: listing.district_id,
      reporter_hash: reporterHash,
      reason,
      details: typeof body.details==='string'?body.details.slice(0,500):null,
      status: 'open',
    })
    .select('id, status')
    .single();

  if (error) return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 400 });
  return NextResponse.json({ report: data }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
