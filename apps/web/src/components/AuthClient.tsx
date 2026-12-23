'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { normalizeSriLankanPhone } from '@property-book/contracts';
import { useAppState } from './AppState';
import { IconBack, IconCheck } from './Icons';

export function AuthClient() {
  const router = useRouter();
  const { locale, setLocale, setDemoUser, showToast } = useAppState();
  const [stage, setStage] = useState<'form' | 'otp'>('form');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);

  const requestOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizeSriLankanPhone(phone);
    if (!norm.valid) {
      setError('Enter a valid Sri Lankan mobile number (e.g. 077 123 4567).');
      return;
    }
    if (!name.trim()) {
      setError('Enter your full name.');
      return;
    }
    if (!consent) {
      setError('Please accept the Terms and Privacy Notice to continue.');
      return;
    }
    setError(null);
    setStage('otp');
    showToast('Local preview OTP: enter any 6 digits (SMS gateway pending)');
  };

  const verifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit code.');
      return;
    }
    const norm = normalizeSriLankanPhone(phone);
    setDemoUser({ name: name.trim(), phone: norm.e164, verified: false, business: false });
    showToast('Signed in (local preview session)');
    router.push('/profile');
  };

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold">Sign in or create account</span>
      </header>

      <main className="pb-narrow page-pad col gap-4">
        <div className="notice notice-info">
          <span>One account for buyers, tenants, owners, and businesses. No NIC or DOB required to sign up.</span>
        </div>

        {stage === 'form' ? (
          <form className="card pad col gap-4" onSubmit={requestOtp}>
            <div className="col gap-2">
              <span className="field-label">Preferred language</span>
              <div className="row gap-2">
                {(['en', 'si', 'ta'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    className={`chip ${locale === l ? 'on' : ''}`}
                    onClick={() => setLocale(l)}
                  >
                    {l === 'en' ? 'English' : l === 'si' ? 'සිංහල' : 'தமிழ்'}
                  </button>
                ))}
              </div>
            </div>

            <label className="col gap-1">
              <span className="field-label">Full name</span>
              <input className="input" placeholder="e.g. Amal Perera" value={name} onChange={(e) => setName(e.target.value)} />
            </label>

            <label className="col gap-1">
              <span className="field-label">Sri Lankan mobile number</span>
              <input className="input" type="tel" placeholder="077 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>

            <label className="col gap-1">
              <span className="field-label">Email (optional)</span>
              <input className="input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>

            <label className="check">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="sr-only" />
              <span className={`check-box ${consent ? 'on' : ''}`}>{consent && <IconCheck size={12} />}</span>
              <span className="xs">I accept the Privacy Notice and Terms of Use.</span>
            </label>

            {error && <div className="notice notice-danger">{error}</div>}

            <button type="submit" className="btn btn-primary btn-block">
              Send OTP
            </button>
          </form>
        ) : (
          <form className="card pad col gap-4" onSubmit={verifyOtp}>
            <h1 className="md bold">Enter 6-digit OTP</h1>
            <p className="sm muted">Sent to {normalizeSriLankanPhone(phone).masked}. Local preview accepts any 6 digits.</p>
            <input
              className="input"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              style={{ textAlign: 'center', letterSpacing: '0.3em', fontSize: 20, fontWeight: 600 }}
            />
            {error && <div className="notice notice-danger">{error}</div>}
            <button type="submit" className="btn btn-primary btn-block">
              Verify &amp; continue
            </button>
            <button type="button" className="btn btn-block" onClick={() => setStage('form')}>
              Change number
            </button>
          </form>
        )}

        <p className="xs muted" style={{ textAlign: 'center' }}>
          Want to browse first? <Link href="/" className="bold" style={{ color: 'var(--c-primary)' }}>Continue as guest</Link> — always free.
        </p>
      </main>
    </div>
  );
}
