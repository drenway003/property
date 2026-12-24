'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAppState } from './AppState';
import { IconBack, IconCheck } from './Icons';

export function AuthClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get('next');
  const nextPath = nextRaw && nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/profile';

  const { locale, setLocale, setSession, showToast } = useAppState();
  const [mode, setMode] = useState<'login' | 'signup'>(searchParams.get('mode') === 'signup' ? 'signup' : 'login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [consentTerms, setConsentTerms] = useState(false);
  const [consentMarketing, setConsentMarketing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' },
        credentials: 'same-origin',
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || 'Invalid phone/email or password.');
        return;
      }
      setSession(data.user, data.access_token || null);
      showToast('Signed in');
      router.push(nextPath);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!consentTerms) {
      setError('Please accept the Terms and Privacy Notice.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/v1/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' },
        credentials: 'same-origin',
        body: JSON.stringify({
          full_name: name,
          phone: identifier,
          email: email || undefined,
          password,
          language: locale,
          consent_terms: consentTerms,
          consent_marketing: consentMarketing,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || 'Could not create account.');
        return;
      }
      if (res.status === 202) {
        setInfo(data.message);
        return;
      }
      if (data.user) {
        setSession(data.user, data.access_token || null);
        showToast('Account created');
        router.push(nextPath);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold">{mode === 'login' ? 'Log in' : 'Create account'}</span>
      </header>

      <main className="pb-narrow page-pad col gap-4">
        <div className="seg" role="group" aria-label="Authentication mode">
          <button
            type="button"
            className={`seg-item ${mode === 'login' ? 'on' : ''}`}
            onClick={() => { setMode('login'); setError(null); setInfo(null); }}
          >
            Log in
          </button>
          <button
            type="button"
            className={`seg-item ${mode === 'signup' ? 'on' : ''}`}
            onClick={() => { setMode('signup'); setError(null); setInfo(null); }}
          >
            Create account
          </button>
        </div>

        <div className="notice notice-info">
          <span>One account for buyers, tenants, owners, and businesses. No NIC or DOB required to sign up.</span>
        </div>

        <form className="card pad col gap-4" onSubmit={mode === 'login' ? handleLogin : handleSignup}>
          <div className="col gap-2">
            <span className="field-label">Preferred language</span>
            <div className="row gap-2">
              {(['en', 'si', 'ta'] as const).map((l) => (
                <button key={l} type="button" className={`chip ${locale === l ? 'on' : ''}`} onClick={() => setLocale(l)}>
                  {l === 'en' ? 'English' : l === 'si' ? 'සිංහල' : 'தமிழ்'}
                </button>
              ))}
            </div>
          </div>

          {mode === 'signup' && (
            <label className="col gap-1">
              <span className="field-label">Full name</span>
              <input className="input" placeholder="e.g. Amal Perera" value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
          )}

          <label className="col gap-1">
            <span className="field-label">{mode === 'login' ? 'Mobile number or staff email' : 'Sri Lankan mobile number'}</span>
            <input
              className="input"
              placeholder={mode === 'login' ? '077 123 4567' : '077 123 4567'}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </label>

          {mode === 'signup' && (
            <label className="col gap-1">
              <span className="field-label">Email (optional)</span>
              <input className="input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
          )}

          <label className="col gap-1">
            <span className="field-label">Password</span>
            <input
              className="input"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          {mode === 'signup' && (
            <>
              <label className="check">
                <input type="checkbox" checked={consentTerms} onChange={(e) => setConsentTerms(e.target.checked)} className="sr-only" />
                <span className={`check-box ${consentTerms ? 'on' : ''}`}>{consentTerms && <IconCheck size={12} />}</span>
                <span className="xs">I accept the Privacy Notice and Terms of Use.</span>
              </label>
              <label className="check">
                <input type="checkbox" checked={consentMarketing} onChange={(e) => setConsentMarketing(e.target.checked)} className="sr-only" />
                <span className={`check-box ${consentMarketing ? 'on' : ''}`}>{consentMarketing && <IconCheck size={12} />}</span>
                <span className="xs">Send me optional property news and offers (unchecked by default).</span>
              </label>
            </>
          )}

          {error && <div className="notice notice-danger" role="alert">{error}</div>}
          {info && <div className="notice notice-info" role="status">{info}</div>}

          <button type="submit" disabled={busy} className="btn btn-primary btn-block">
            {busy ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Create account'}
          </button>
        </form>

        <p className="xs muted" style={{ textAlign: 'center' }}>
          Want to browse first? <Link href="/" className="bold" style={{ color: 'var(--c-primary)' }}>Continue as guest</Link> — always free.
        </p>
      </main>
    </div>
  );
}
