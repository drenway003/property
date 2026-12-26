'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppState } from './AppState';
import { IconBack, IconCheck, IconShieldCheck } from './Icons';

interface DevAccountSummary {
  key: string;
  group: 'staff' | 'customer';
  label: string;
  description: string;
  full_name: string;
  phone_e164: string;
  email: string | null;
  language: string;
  redirect_to: string;
  url: string;
  staff_role: string | null;
  districts: string[];
  permissions: string[];
  user_verification_status: string;
  business_status: string;
  phone_verified: boolean;
  profile_exists: boolean;
  auth_linked: boolean;
}

export function DevAccountsClient() {
  const router = useRouter();
  const { user, setSession, clearSession, showToast } = useAppState();
  const [accounts, setAccounts] = useState<DevAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [switchingKey, setSwitchingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/dev/accounts', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || 'Could not load dev accounts');
      setAccounts(data.accounts || []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const syncAll = async () => {
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/dev/accounts', {
        method: 'POST',
        headers: { 'X-Requested-With': 'PropertyBook' },
      });
      const data = await res.json();
      if (!res.ok && res.status !== 207) throw new Error(data.message || 'Sync failed');
      showToast(`Synced ${data.synced} of ${data.total} accounts in Supabase`);
      const failed = (data.results || []).filter((r: { ok: boolean }) => !r.ok);
      if (failed.length > 0) {
        setError(`Some accounts failed: ${failed.map((f: { key: string; error?: string }) => `${f.key} (${f.error})`).join(', ')}`);
      }
      void loadAccounts();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const signInAs = async (acc: DevAccountSummary) => {
    setSwitchingKey(acc.key);
    setError(null);
    try {
      const res = await fetch('/api/v1/dev/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' },
        credentials: 'same-origin',
        body: JSON.stringify({ key: acc.key }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not sign in');
      if (data.account_group !== 'staff') {
        setSession(data.user, data.access_token || null);
      }
      showToast(`Signed in as ${acc.label}`);
      router.push(data.redirect_to || acc.redirect_to);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSwitchingKey(null);
    }
  };

  const copyUrl = async (path: string) => {
    const full = `${origin || ''}${path}`;
    try {
      await navigator.clipboard.writeText(full);
      showToast('Copied direct URL');
    } catch {
      showToast(full);
    }
  };

  const staffAccounts = accounts.filter((a) => a.group === 'staff');
  const customerAccounts = accounts.filter((a) => a.group === 'customer');

  const renderCard = (acc: DevAccountSummary) => {
    const isCurrent = user?.phone_e164 === acc.phone_e164;
    return (
      <div key={acc.key} className="card pad col gap-3">
        <div className="row between wrap gap-2">
          <div className="row gap-2">
            <span className="avatar">{acc.full_name.slice(0, 2).toUpperCase()}</span>
            <div className="col">
              <div className="row gap-2 wrap">
                <span className="md bold">{acc.label}</span>
                {acc.staff_role && <span className="tag tag-promoted">{acc.staff_role}</span>}
                {!acc.staff_role && acc.user_verification_status === 'verified' && (
                  <span className="badge badge-adv">
                    <IconShieldCheck size={14} /> Verified
                  </span>
                )}
                {acc.business_status === 'approved' && <span className="tag tag-active">Business</span>}
                {acc.user_verification_status === 'pending' && <span className="tag tag-pending">Pending</span>}
                {acc.user_verification_status === 'info_required' && <span className="tag tag-pending">Info req</span>}
                {acc.auth_linked ? (
                  <span className="badge badge-prop">
                    <IconCheck size={12} /> Ready
                  </span>
                ) : (
                  <span className="tag tag-type">Will auto-create</span>
                )}
                {isCurrent && <span className="tag tag-active">Active now</span>}
              </div>
              <span className="xs muted">
                {acc.phone_e164}
                {acc.email ? ` · ${acc.email}` : ''} · Language: {acc.language.toUpperCase()}
              </span>
            </div>
          </div>
          <div className="row gap-2 wrap">
            <button type="button" className="btn btn-sm" onClick={() => copyUrl(acc.url)}>
              Copy URL
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={switchingKey !== null}
              onClick={() => signInAs(acc)}
            >
              {switchingKey === acc.key ? 'Signing in...' : `Open as ${acc.label.split(' (')[0]}`}
            </button>
          </div>
        </div>

        <p className="sm muted">{acc.description}</p>

        <div className="row between wrap gap-2 xs muted">
          <span>
            Direct URL:{' '}
            <Link href={acc.url} className="bold" style={{ color: 'var(--c-primary)' }}>
              {acc.url}
            </Link>
          </span>
          <span>
            Redirects to: <code>{acc.redirect_to}</code>
            {acc.districts.length > 0 ? ` · Scope: ${acc.districts.join(', ')}` : ''}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="logo">Property Book</span>
        <span className="tag tag-pending">DEV ONLY</span>
        <div className="grow" />
        {user ? (
          <button
            type="button"
            className="btn btn-sm"
            onClick={async () => {
              await clearSession();
              showToast('Signed out');
            }}
          >
            Sign out ({user.display_name.split(' ')[0]})
          </button>
        ) : (
          <Link href="/auth" className="btn btn-sm">Manual login</Link>
        )}
      </header>

      <main className="page-pad col gap-4" style={{ maxWidth: 960, width: '100%', margin: '0 auto' }}>
        <div className="notice notice-info">
          <span>
            <strong>Developer account switcher (disabled in production).</strong> Each card has its own dedicated URL that signs you into a real Supabase Auth account, linked profile, and RBAC role/district scope.
          </span>
        </div>

        <div className="card pad row between wrap gap-3">
          <div className="col">
            <h1 className="lg bold">Test all {accounts.length || 12} user &amp; admin accounts</h1>
            <span className="sm muted">
              {user
                ? `Currently signed in as ${user.display_name} (${user.staff_role || 'customer'})`
                : 'Currently browsing as Guest'}
            </span>
          </div>
          <div className="row gap-2 wrap">
            <button type="button" className="btn" disabled={loading} onClick={() => loadAccounts()}>
              Refresh status
            </button>
            <button type="button" className="btn btn-primary" disabled={syncing} onClick={syncAll}>
              {syncing ? 'Syncing to Supabase...' : 'Create / sync all in Supabase'}
            </button>
          </div>
        </div>

        {error && (
          <div className="notice notice-danger">
            <span>{error}</span>
          </div>
        )}

        <div className="overline">Staff &amp; admin roles ({staffAccounts.length})</div>
        <div className="col gap-3">
          {loading ? (
            <div className="card pad sm muted">Loading staff accounts...</div>
          ) : (
            staffAccounts.map(renderCard)
          )}
        </div>

        <div className="overline">Customer &amp; advertiser accounts ({customerAccounts.length})</div>
        <div className="col gap-3">
          {loading ? (
            <div className="card pad sm muted">Loading customer accounts...</div>
          ) : (
            customerAccounts.map(renderCard)
          )}
        </div>
      </main>
    </div>
  );
}
