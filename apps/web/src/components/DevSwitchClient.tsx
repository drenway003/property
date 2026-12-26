'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppState } from './AppState';
import { IconBack } from './Icons';

export function DevSwitchClient({ accountKey, label, redirectTo }: { accountKey: string; label: string; redirectTo: string }) {
  const router = useRouter();
  const { setSession, showToast } = useAppState();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/dev/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' },
      credentials: 'same-origin',
      body: JSON.stringify({ key: accountKey }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || data.error || 'Could not switch account');
        return data;
      })
      .then((data) => {
        if (!active) return;
        if (data.account_group !== 'staff') {
          setSession(data.user, data.access_token || null);
        }
        showToast(`Signed in as ${data.label || label}`);
        router.replace(data.redirect_to || redirectTo);
      })
      .catch((e) => {
        if (active) setError((e as Error).message);
      });
    return () => {
      active = false;
    };
  }, [accountKey, label, redirectTo, router, setSession, showToast]);

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/dev-accounts" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold">Switching dev account...</span>
      </header>
      <main className="pb-narrow page-pad col gap-4">
        <div className="card pad col gap-3">
          {error ? (
            <>
              <h1 className="md bold">Could not sign in as {label}</h1>
              <div className="notice notice-danger">{error}</div>
              <Link href="/dev-accounts" className="btn btn-primary btn-block">Back to all dev accounts</Link>
            </>
          ) : (
            <>
              <h1 className="md bold">Signing in as {label}</h1>
              <p className="sm muted">
                Provisioning account if needed, issuing a real Supabase Auth session, and redirecting to <code>{redirectTo}</code>...
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
