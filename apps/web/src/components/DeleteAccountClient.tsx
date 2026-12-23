'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAppState } from './AppState';
import { IconBack, IconCheck, IconWarning } from './Icons';

export function DeleteAccountClient() {
  const { setDemoUser } = useAppState();
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{
    receipt_code: string;
    status: string;
    due_at: string;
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, reason, confirm, source: 'web_public' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not initiate deletion');
      setDemoUser(null);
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
        <Link href="/profile" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold">Delete account</span>
      </header>

      <main className="pb-narrow page-pad col gap-4">
        {receipt ? (
          <div className="card pad col gap-4">
            <div className="row gap-2">
              <span className="tag tag-active">Request received</span>
              <span className="xs muted">{receipt.receipt_code}</span>
            </div>
            <h1 className="lg bold">Your deletion request is active</h1>
            <p className="sm muted">
              Target completion within 30 calendar days ({new Date(receipt.due_at).toLocaleDateString('en-LK')}).
              Public content is hidden immediately and backups age out on schedule with erasure replay.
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
            <Link href="/" className="btn btn-primary btn-block">Return to Property Book</Link>
          </div>
        ) : (
          <form className="card pad col gap-4" onSubmit={submit}>
            <div className="notice notice-danger">
              <IconWarning size={18} />
              <span>
                <strong>Permanent account deletion (not deactivation).</strong> Public listings and business profiles are unpublished immediately, active sessions are revoked, and saves/alerts/verification are permanently purged.
              </span>
            </div>

            <div className="col gap-1 xs muted">
              <span>• No NIC required if your account was never verified.</span>
              <span>• Limited statutory/legal exceptions (if any) are isolated with documented expiry.</span>
              <span>• Re-registering later creates a brand-new account.</span>
            </div>

            <label className="col gap-1">
              <span className="field-label">Registered mobile number (for OTP verification in production)</span>
              <input className="input" type="tel" placeholder="077 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>

            <label className="col gap-1">
              <span className="field-label">Reason (optional)</span>
              <textarea className="textarea" style={{ minHeight: 72 }} placeholder="Skip if you prefer" value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>

            <label className="col gap-1">
              <span className="field-label">Type DELETE to confirm</span>
              <input className="input" placeholder="DELETE" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </label>

            {error && <div className="notice notice-danger">{error}</div>}

            <button type="submit" disabled={submitting} className="btn btn-danger-solid btn-block">
              {submitting ? 'Submitting...' : 'Permanently delete my account'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
