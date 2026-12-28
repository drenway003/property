'use client';
import {LocalLabel} from '@/components/LocalLabel';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAppState } from './AppState';
import { IconBack, IconCheck, IconWarning } from './Icons';

export function DeleteAccountClient() {
  const { user, clearSession } = useAppState();
  const [phone, setPhone] = useState(user?.phone_e164 || '');
  const [otp, setOtp] = useState('');
  const [sandboxOtp, setSandboxOtp] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{
    receipt_code: string;
    status: string;
    due_at: string;
    message?: string;
    steps: Array<{ name: string; status: string }>;
  } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (confirm.trim().toUpperCase() !== 'DELETE') {
      setError('Type DELETE to confirm permanent account deletion.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' },
        credentials: 'same-origin',
        body: JSON.stringify({
          phone,
          otp: user ? undefined : otp,
          reason,
          confirm,
          source: user ? 'in_app' : 'web_public',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not initiate deletion');
      if (user) await clearSession();
      setReceipt(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/settings" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold"><LocalLabel text={"Delete account"}/></span>
      </header>

      <main className="pb-narrow page-pad col gap-4">
        {receipt ? (
          <div className="card pad col gap-4">
            <div className="row gap-2">
              <span className="tag tag-active">{receipt.status==='completed'?'Completed':'Request received'}</span>
              <span className="xs muted">{receipt.receipt_code}</span>
            </div>
            <h1 className="lg bold">{receipt.status==='completed'?'Your account has been deleted':'Your deletion request is recorded'}</h1>
            <p className="sm muted">
              {receipt.status==='completed'?'Keep your receipt code for your records.':receipt.message ||
                'Deletion is pending. Use your receipt code to check the status.'}
            </p>
            <div className="col gap-3">
              {receipt.steps.map((s) => (
                <div key={s.name} className="tl">
                  <span className={`tl-dot ${s.status === 'completed' ? 'done' : 'now'}`}>
                    {s.status === 'completed' && <IconCheck size={12} />}
                  </span>
                  <div className="col">
                    <span className="sm bold">{s.name}</span>
                    <span className="xs muted" style={{ textTransform: 'capitalize' }}>{s.status}</span>
                  </div>
                </div>
              ))}
            </div>
            <Link href={`/account/delete/status?receipt=${encodeURIComponent(receipt.receipt_code)}`} className="btn btn-block">
              Track deletion status
            </Link>
            <Link href="/" className="btn btn-primary btn-block">Return to Property Book</Link>
          </div>
        ) : (
          <form className="card pad col gap-4" onSubmit={submit}>
            <div className="notice notice-danger">
              <IconWarning size={18} />
              <span>
                <strong><LocalLabel text={"Permanent account deletion (not deactivation)."}/></strong> <LocalLabel text={"Public listings and business profiles are unpublished immediately, active sessions are revoked, and saves/alerts/verification are permanently purged."}/>
              </span>
            </div>

            <div className="col gap-1 xs muted">
              <span>• No NIC required if your account was never verified.</span>
              <span>• Limited statutory/legal exceptions (if any) are isolated with documented expiry.</span>
              <span>• Re-registering later creates a brand-new account.</span>
            </div>

            {user ? (
              <div className="notice notice-info">
                <span>Signed in as <strong>{user.display_name}</strong> ({user.phone_e164}). Confirming below executes immediate unpublish and session revocation.</span>
              </div>
            ) : (
              <>
                <label className="col gap-1">
                  <span className="field-label"><LocalLabel text={"Registered mobile number"}/></span>
                  <div className="row gap-2">
                    <input className="input grow" type="tel" placeholder="077 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={otpBusy || !phone.trim()}
                      onClick={async () => {
                        setError(null);
                        setSandboxOtp(null);
                        setOtpBusy(true);
                        try {
                          const res = await fetch('/api/v1/auth/otp/request', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' },
                            body: JSON.stringify({ phone, purpose: 'delete_account' }),
                          });
                          const data = await res.json().catch(() => ({}));
                          if (!res.ok) throw new Error(data.message || 'Could not generate OTP.');
                          if (data.sandbox_otp) setSandboxOtp(String(data.sandbox_otp));
                        } catch (err) {
                          setError((err as Error).message);
                        } finally {
                          setOtpBusy(false);
                        }
                      }}
                    >
                      <LocalLabel text={otpBusy ? 'Sending...' : 'Send OTP'}/>
                    </button>
                  </div>
                </label>
                {sandboxOtp && (
                  <div className="notice notice-success row between" role="status">
                    <span>
                      <strong>Test OTP:</strong>{' '}
                      <span className="md bold" style={{ letterSpacing: '0.16em' }}>{sandboxOtp}</span>
                    </span>
                    <button type="button" className="btn btn-sm" onClick={() => setOtp(sandboxOtp)}>Fill</button>
                  </div>
                )}
                <label className="col gap-1">
                  <span className="field-label">6-digit OTP verification code</span>
                  <input className="input" inputMode="numeric" maxLength={6} placeholder="123456" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} required />
                </label>
              </>
            )}

            <label className="col gap-1">
              <span className="field-label"><LocalLabel text={"Reason (optional)"}/></span>
              <textarea className="textarea" style={{ minHeight: 72 }} placeholder="Skip if you prefer" value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>

            <label className="col gap-1">
              <span className="field-label"><LocalLabel text={"Type DELETE to confirm"}/></span>
              <input className="input" placeholder="DELETE" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </label>

            {error && <div className="notice notice-danger">{error}</div>}

            <button type="submit" disabled={submitting} className="btn btn-danger-solid btn-block">
              <LocalLabel text={submitting ? 'Submitting...' : 'Permanently delete my account'}/>
            </button>

            <Link href="/account/delete/status" className="xs bold" style={{ textAlign: 'center', color: 'var(--c-primary)' }}>
              <LocalLabel text={"Already submitted? Check deletion status"}/>
            </Link>
          </form>
        )}
      </main>
    </div>
  );
}
