import {eraser} from '@/lib/erasure.mjs';
import {createR2PresignedUrl} from '@/lib/r2';
import {localSandbox,sandbox} from '@/lib/sandbox';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { normalizeSriLankanPhone } from '@property-book/contracts';
import {
  assertOriginSafeForCookieMutation,
  checkRateLimit,
  clearSessionCookies,
  getAuthenticatedUser,
  getClientIp,
  isStaffProfileId,
} from '@/lib/auth';
import { consumeOtp } from '@/lib/otp';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Phase 1 fix: genuine authenticated account deletion.
// - in_app: requires active session, calls initiate_account_deletion SQL RPC, clears cookies,
//   and reports ONLY steps that actually ran.
// - web_public: requires OTP verification (sandbox blocked until SMS gateway is configured)
//   and returns one neutral message.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  const ip = getClientIp(req);
  if (!(await checkRateLimit(`delete:ip:${ip}`, 5, 60 * 60_000)).allowed) {
    return NextResponse.json({ error: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' }, { status: 429, headers: NO_STORE });
  }

  let body: { phone?: string; confirm?: string; reason?: string; source?: string; otp?: string };
  try {
    body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  if (body.confirm?.trim().toUpperCase() !== 'DELETE') {
    return NextResponse.json(
      { error: 'CONFIRMATION_REQUIRED', message: 'Please type DELETE to confirm permanent account deletion.' },
      { status: 422, headers: NO_STORE }
    );
  }

  if(localSandbox(req)){
    const account=await getAuthenticatedUser(req);
    if(!account)return NextResponse.json({error:'AUTH_REQUIRED',message:'Sign in to delete a local test account.'},{status:401});
    const receipt_code='DEL-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
    const time=new Date().toISOString();
    sandbox.users.delete(account.phone_e164);sandbox.library.delete(account.id);
    for(const [id,t] of sandbox.tickets)if(t.profile_id===account.id)sandbox.tickets.delete(id);
    for(const [key,s] of sandbox.sessions)if(s.user.id===account.id)sandbox.sessions.delete(key);
    for(const [id,row] of sandbox.listings)if(row.owner_profile_id===account.id){sandbox.listings.delete(id);sandbox.images.delete(id)}
    for(const [digest,id] of sandbox.claims)if(id===account.id)sandbox.claims.delete(digest);
    sandbox.requests.delete('identity'+account.id);sandbox.requests.delete('business'+account.id);
    sandbox.receipts.set(receipt_code,{receipt_code,status:'completed',created_at:time,completed_at:time,due_at:time,source:'in_app'});
    const response=NextResponse.json({receipt_code,due_at:time,message:'Local test account deleted.',steps:[{name:'Local profile, sessions and listings removed',status:'completed'}]},{headers:NO_STORE});
    clearSessionCookies(response,req);
    return response;
  }
  const sb = createServerAdminSupabaseClient();
  if (!sb) {
    return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }

  const signedInUser = await getAuthenticatedUser(req);
  if (signedInUser) {
    // In-app / authenticated flow: execute atomic SQL function initiate_account_deletion
    const idempotencyKey = `del-user-${signedInUser.id}-${new Date().toISOString().slice(0, 10)}`;
    const { data, error } = await sb.rpc('initiate_account_deletion', {
      p_profile_id: signedInUser.id,
      p_source: 'in_app',
      p_reason: body.reason?.slice(0, 500) || null,
      p_idempotency_key: idempotencyKey,
    });

    if (error || !data || !Array.isArray(data) || data.length === 0) {
      return NextResponse.json(
        { error: 'DELETION_FAILED', message: 'Could not initiate deletion right now. Please try again.' },
        { status: 500, headers: NO_STORE }
      );
    }

    const row = data[0] as { request_id: string; receipt_code: string; status: string; due_at: string };
    // Only accelerate a newly confirmed customer's own revocation.
    const now=new Date().toISOString();
    const due=await sb.from('deletion_requests').update({due_at:now})
      .eq('id',row.request_id).eq('profile_id',signedInUser.id).eq('status','access_revoked').select('id').maybeSingle();
    if(due.data){
      row.due_at=now;
      const result=await eraser(createR2PresignedUrl)(sb,row.request_id,true).catch(()=>'pending');
      if(result==='completed')row.status='completed';
    }
    const res = NextResponse.json(
      {
        receipt_code: row.receipt_code,
        status: row.status,
        source: 'in_app',
        due_at: row.due_at,
        steps: [
          { name: 'Account marked deletion in progress & sessions revoked', status: 'completed' },
          { name: 'Public listings & business profile unpublished', status: 'completed' },
          row.status==='completed'?{ name:'Account and media erased. Backup handling requires separate review.',status:'completed' }:{ name: 'Media and profile deletion pending. Backup handling requires separate review.', status: 'pending' },
        ],
      },
      { status: row.status==='completed'?200:202, headers: NO_STORE }
    );
    clearSessionCookies(res, req);
    return res;
  }

  // Public web request (unauthenticated): require valid mobile number + OTP
  const norm = normalizeSriLankanPhone(body.phone || '');
  if (!norm.valid) {
    return NextResponse.json(
      { error: 'INVALID_PHONE', message: 'Enter your registered Sri Lankan mobile number.' },
      { status: 422, headers: NO_STORE }
    );
  }

  const otp = String(body.otp || '').trim();
  if (!/^\d{6}$/.test(otp)) {
    return NextResponse.json(
      {
        error: 'OTP_REQUIRED',
        message: 'Request and enter the 6-digit OTP to verify ownership of your registered number.',
      },
      { status: 401, headers: NO_STORE }
    );
  }

  const verifiedOtp = consumeOtp(norm.e164, 'delete_account', otp);
  if (!verifiedOtp.ok) {
    return NextResponse.json(
      { error: verifiedOtp.error, message: verifiedOtp.message },
      { status: verifiedOtp.error === 'TOO_MANY_ATTEMPTS' ? 429 : 400, headers: NO_STORE }
    );
  }

  // Record a verified deletion request (neutral message avoids enumerating phone existence)
  const receipt = 'DEL-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  const dueAt = new Date(Date.now() + 30 * 86400_000).toISOString();
  const { data: matchedProfile,error:lookupFailed } = await sb.from('profiles').select('id').eq('phone_e164', norm.e164).maybeSingle();

  if(lookupFailed)return NextResponse.json({error:"UNAVAILABLE"},{status:503,headers:NO_STORE});
  if (matchedProfile?.id && !(await isStaffProfileId(sb, matchedProfile.id))) {
    const { data: rpcData } = await sb.rpc('initiate_account_deletion', {
      p_profile_id: matchedProfile.id,
      p_source: 'web_public',
      p_reason: body.reason?.slice(0, 500) || null,
      p_idempotency_key: `del-pub-${matchedProfile.id}-${new Date().toISOString().slice(0, 10)}`,
    });
    const row = Array.isArray(rpcData) ? rpcData[0] : null;
    if (row?.receipt_code) {
      return NextResponse.json(
        {
          receipt_code: row.receipt_code,
          status: row.status,
          source: 'web_public',
          due_at: row.due_at,

          message: 'If an account matches this number, your deletion request has been verified and queued.',
          steps: [
            { name: 'Deletion request received', status: 'completed' },
            { name: 'Phone ownership verified via one-time OTP', status: 'completed' },
            { name: 'Unpublish & permanent purge', status: 'pending' },
          ],
        },
        { status: 202, headers: NO_STORE }
      );
    }
    return NextResponse.json({error:"UNAVAILABLE"},{status:503,headers:NO_STORE});
  }

  const received=await sb.from('deletion_requests').insert({
    receipt_code: receipt,
    source: 'web_public',
    optional_reason: body.reason?.slice(0, 500) || null,
    status: 'received',
    due_at: dueAt,
  });

  if(received.error)return NextResponse.json({error:"UNAVAILABLE"},{status:503,headers:NO_STORE});
  // Neutral message so we never leak whether a phone number has an account
  return NextResponse.json(
    {
      receipt_code: receipt,
      status: 'received',
      source: 'web_public',
      due_at: dueAt,
      message: 'If an account matches this number, your deletion request has been verified and queued.',
      steps: [
        { name: 'Deletion request received', status: 'completed' },
        { name: 'Phone ownership verified via one-time OTP', status: 'completed' },
        { name: 'Unpublish & permanent purge', status: 'pending' },
      ],
    },
    { status: 202, headers: NO_STORE }
  );
}
