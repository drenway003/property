import {controls} from '@/lib/controls';
import { requireUser } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';
import { validateSriLankanNic } from '@property-book/contracts';

// Never logs raw NIC or DOB! Returns only masked summary + keyed HMAC fingerprint status.
export async function POST(req: NextRequest) {
  const auth=await requireUser(req);
  if ('response' in auth) return auth.response;
  if(!(await controls()).require_nic)return NextResponse.json({error:'NOT_FOUND'},{status:404});
  let body: { nic?: string; dob?: string };
  try {
    body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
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



  return NextResponse.json(
    {
      valid: true,
      format: result.format,
      masked: result.masked,
      requires_manual_review: Boolean(result.requiresManualReview),
      note: 'Syntactic validation only. Official conversion rules require registrar confirmation before live production approval.',
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
