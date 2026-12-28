import { NextResponse } from 'next/server';

export function PATCH() {
  return NextResponse.json({error:'OTP_REQUIRED', message:'Request a code on the sign-in page.'},
    {status:410, headers:{'Cache-Control':'no-store'}});
}
