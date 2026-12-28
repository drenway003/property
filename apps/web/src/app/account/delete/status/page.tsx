'use client';
import {LocalLabel} from '@/components/LocalLabel';

import React, { useState } from 'react';
import Link from 'next/link';
import { IconBack } from '@/components/Icons';

export default function DeletionStatusPage() {
  const [receipt, setReceipt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    receipt_code: string;
    source: string;
    status: string;
    due_at: string;
    completed_at: string | null;
    created_at: string;
  } | null>(null);

  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setData(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/account/delete/status?receipt=${encodeURIComponent(receipt.trim().toUpperCase())}`, {
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error === 'NOT_FOUND' ? 'Receipt code not found.' : 'Enter a valid receipt code (e.g. DEL-8A2C1234).');
      setData(json.request);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/account/delete" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold"><LocalLabel text={"Deletion status"}/></span>
      </header>

      <main className="pb-narrow page-pad col gap-4">
        <form className="card pad col gap-3" onSubmit={check}>
          <h1 className="md bold"><LocalLabel text={"Check your deletion receipt"}/></h1>
          <label className="col gap-1">
            <span className="field-label"><LocalLabel text={"Receipt code"}/></span>
            <input className="input" placeholder="DEL-XXXXXXXX" value={receipt} onChange={(e) => setReceipt(e.target.value)} required />
          </label>
          {error && <div className="notice notice-danger">{error}</div>}
          <button type="submit" disabled={busy} className="btn btn-primary btn-block">
            <LocalLabel text={busy ? 'Checking...' : 'Check status'}/>
          </button>
        </form>

        {data && (
          <div className="card pad col gap-2">
            <div className="row between">
              <span className="bold">{data.receipt_code}</span>
              <span className="tag tag-active">{data.status}</span>
            </div>
            <span className="xs muted">Source: {data.source}</span>
            <span className="xs muted">Submitted: {new Date(data.created_at).toLocaleDateString('en-LK')}</span>
            <span className="xs muted">Target completion: {new Date(data.due_at).toLocaleDateString('en-LK')}</span>
            {data.completed_at && (
              <span className="xs bold" style={{ color: 'var(--c-success)' }}>
                Completed: {new Date(data.completed_at).toLocaleDateString('en-LK')}
              </span>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
