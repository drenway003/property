import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { validateSriLankanNic } from '@property-book/contracts';

// Never logs raw NIC or DOB! Returns only masked summary + keyed HMAC fingerprint status.
export async function POST(req: NextRequest) {
  let body: { nic?: string; dob?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  }

  const result = validateSriLankanNic(body.nic || '', body.dob || undefined);
  if (!result.valid || !result.canonical) {
    return NextResponse.json(
      {
        valid: false,
        errors: result.errors,
        note: 'Validation does not verify ownership. Admin confirms identity externally.',
      },
      { status: 422 }
    );
  }

  const hmacSecret = process.env.NIC_HMAC_SECRET || 'dev-local-only-replace-in-production-32bytes';
  const fingerprintPrefix = crypto
    .createHmac('sha256', hmacSecret)
    .update(result.canonical)
    .digest('hex')
    .slice(0, 12);

  return NextResponse.json(
    {
      valid: true,
      format: result.format,
      masked: result.masked,
      derived_dob: result.derivedDob,
      requires_manual_review: Boolean(result.requiresManualReview),
      fingerprint_preview: `hmac:${fingerprintPrefix}...`,
      note: 'Syntactic validation only. Official conversion rules require registrar confirmation before live production approval.',
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
