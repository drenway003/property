'use client';
import {LocalLabel} from '@/components/LocalLabel';

import {Recovery} from './AccountTools';
import {Challenge} from './Challenge';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAppState } from './AppState';
import { IconBack, IconCheck } from './Icons';

export function AuthClient({demo=false}:{demo?:boolean}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get('next');
  const blockedStaffPrefixes = ['/admin', '/super-admin', '/central-admin', '/area-admin', '/support', '/finance', '/staff'];
  const nextPath =
    nextRaw &&
    nextRaw.startsWith('/') &&
    !nextRaw.includes('\\') && !nextRaw.startsWith('//') &&
    !blockedStaffPrefixes.some((p) => nextRaw === p || nextRaw.startsWith(`${p}/`))
      ? nextRaw
      : '/profile';

  const { locale, setLocale, setSession, showToast } = useAppState();
  const [mode, setMode] = useState<'login' | 'signup'>(searchParams.get('mode') === 'signup' ? 'signup' : 'login');
  const [step, setStep] = useState<'details' | 'otp'>('details');

  const [identifier, setIdentifier] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [consentTerms, setConsentTerms] = useState(false);
  const [consentMarketing, setConsentMarketing] = useState(false);

  const [otpInput, setOtpInput] = useState('');
  const [sandboxOtp, setSandboxOtp] = useState<string | null>(null);
  const [challenge,setChallenge]=useState('');
  const [attempt,resetChallenge]=useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const resetFeedback = () => {
    setError(null);
    setInfo(null);
    setSandboxOtp(null);
    setOtpInput('');
    setStep('details');
  };

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSandboxOtp(null);

    if (mode === 'signup') {
      if (name.trim().length < 2) {
        setError('Enter your full name.');
        return;
      }
      if (!consentTerms) {
        setError('Please accept the Terms and Privacy Notice.');
        return;
      }
    }

    setBusy(true);
    try {
      const res = await fetch(demo?'/api/v1/auth/demo':'/api/v1/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' },
        credentials: 'same-origin',
        body: JSON.stringify({turnstile_token:challenge,
          ...(demo?{action:'request'}:{}),phone: demo?'0000000000':identifier,
          purpose: mode === 'signup' ? 'signup' : 'login',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || 'Could not generate OTP.');
        return;
      }
      setOtpInput('');
      setStep('otp');
      setInfo(data.message || 'Enter the 6-digit verification code.');
      if (data.sandbox_otp) {
        setSandboxOtp(String(data.sandbox_otp));
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setChallenge('');resetChallenge(n=>n+1);setBusy(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(otpInput.trim())) {
      setError('Enter the 6-digit OTP code.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(demo?'/api/v1/auth/demo':'/api/v1/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' },
        credentials: 'same-origin',
        body: JSON.stringify({turnstile_token:challenge,
          phone: demo?'0000000000':identifier,
          ...(demo?{action:'verify'}:{}),code: otpInput.trim(),
          purpose: mode === 'signup' ? 'signup' : 'login',
          ...(mode === 'signup'
            ? {
                full_name: name.trim(),
                email: email.trim() || undefined,
                language: locale,
                consent_terms: consentTerms,
                consent_marketing: consentMarketing,
              }
            : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || 'Invalid or expired code.');
        return;
      }
      if (data.user) {
        setSession(data.user, data.access_token || null);
        showToast(demo?'Demo signed in for 30 minutes':mode === 'signup' ? 'Account created & phone verified' : 'Signed in with OTP');
        router.push(nextPath);
      } else {
        setInfo(data.message || 'Verified. You can continue.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setChallenge('');resetChallenge(n=>n+1);setBusy(false);
    }
  };

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold"><LocalLabel text={mode === 'login' ? 'Log in' : 'Create account'}/></span>
      </header>

      <main className="pb-narrow page-pad col gap-4"><Challenge key={attempt} onCode={setChallenge}/>
        <div className="seg" role="group" aria-label="Authentication mode">
          <button
            type="button"
            className={`seg-item ${mode === 'login' ? 'on' : ''}`}
            onClick={() => { setMode('login'); resetFeedback(); }}
          >
            <LocalLabel text={"Log in"}/>
          </button>
          <button
            type="button"
            className={`seg-item ${mode === 'signup' ? 'on' : ''}`}
            onClick={() => { setMode('signup'); resetFeedback(); }}
          >
            <LocalLabel text={"Create account"}/>
          </button>
        </div>

        <div className="notice notice-info">
          {demo?<span><LocalLabel text={"Sandbox only. Use the preset test number. No SMS is sent. Your 30-minute preview cannot publish or change real accounts."}/></span>:<span>One account for buyers, tenants, owners, and businesses.</span>}
        </div>


        {step === 'otp' ? (
          <form className="card pad col gap-4" onSubmit={verifyOtp}>
            <h1 className="md bold"><LocalLabel text={"Enter 6-digit one-time OTP"}/></h1>

            {sandboxOtp && (
              <div className="notice notice-success col gap-2" role="status">
                <div className="row between" style={{ width: '100%' }}>
                  <span>
                    <strong><LocalLabel text={"Sandbox code (no SMS sent):"}/></strong>{' '}
                    <span className="lg bold" style={{ letterSpacing: '0.18em' }}>{sandboxOtp}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setOtpInput(sandboxOtp)}
                  >
                    <LocalLabel text={"Fill code"}/>
                  </button>
                </div>
                <span className="xs muted">
                  Shown on this page until the live SMS provider is connected. Once connected, this box is hidden automatically.
                </span>
              </div>
            )}

            <label className="col gap-1">
              <span className="field-label"><LocalLabel text={"Enter the six-digit code"}/></span>
              <input
                className="input"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{ textAlign: 'center', letterSpacing: '0.3em', fontSize: 20, fontWeight: 600 }}
                required
              />
            </label>

            {error && <div className="notice notice-danger" role="alert">{error}</div>}
            {info && !sandboxOtp && <div className="notice notice-info" role="status">{info}</div>}

            <button type="submit" disabled={busy} className="btn btn-primary btn-block">
              {busy ? 'Verifying...' : mode === 'signup' ? <LocalLabel text={"Verify OTP & create account"}/> : <LocalLabel text={"Verify OTP & log in"}/>}
            </button>

            <button type="button" className="btn btn-block" disabled={busy} onClick={requestOtp}><LocalLabel text={"Resend code after 60 seconds"}/></button>
            <button type="button" className="btn btn-block" disabled={busy} onClick={() => setStep('details')}>
              <LocalLabel text={"Change number"}/>
            </button>
          </form>
        ) : (
          <form className="card pad col gap-4" onSubmit={requestOtp}>
            <div className="col gap-2">
              <span className="field-label"><LocalLabel text={"Preferred language"}/></span>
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
                <span className="field-label"><LocalLabel text={"Full name"}/></span>
                <input className="input" placeholder="e.g. Amal Perera" value={name} onChange={(e) => setName(e.target.value)} required />
              </label>
            )}

            <label className="col gap-1">
              <span className="field-label"><LocalLabel text={"Sri Lankan mobile number"}/></span>
              <input
                className="input"
                type="tel"
                placeholder="077 123 4567"
                readOnly={demo} value={demo?'0000000000':identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
            </label>

            {mode === 'signup' && (
              <>
                <label className="col gap-1">
                  <span className="field-label"><LocalLabel text={"Email (optional)"}/></span>
                  <input className="input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                </label>

                <label className="check">
                  <input type="checkbox" checked={consentTerms} onChange={(e) => setConsentTerms(e.target.checked)} className="sr-only" />
                  <span className={`check-box ${consentTerms ? 'on' : ''}`}>{consentTerms && <IconCheck size={12} />}</span>
                  <span className="xs"><LocalLabel text={"I accept the Privacy Notice and Terms of Use."}/></span>
                </label>

                <label className="check">
                  <input type="checkbox" checked={consentMarketing} onChange={(e) => setConsentMarketing(e.target.checked)} className="sr-only" />
                  <span className={`check-box ${consentMarketing ? 'on' : ''}`}>{consentMarketing && <IconCheck size={12} />}</span>
                  <span className="xs"><LocalLabel text={"Send me optional property news and offers (unchecked by default)."}/></span>
                </label>
              </>
            )}

            {error && <div className="notice notice-danger" role="alert">{error}</div>}
            {info && <div className="notice notice-info" role="status">{info}</div>}

            <button type="submit" disabled={busy} className="btn btn-primary btn-block">
              {busy ? 'Generating OTP...' : <LocalLabel text={"Send 6-digit OTP"}/>}
            </button>
          </form>
        )}

        <p className="xs muted" style={{ textAlign: 'center' }}>
          <LocalLabel text={"Want to browse first?"}/> <Link href="/" className="bold" style={{ color: 'var(--c-primary)' }}><LocalLabel text={"Continue as guest"}/></Link> — always free.
        </p>
      <Recovery/></main>
    </div>
  );
}
