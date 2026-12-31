'use client';
import {LocalLabel} from '@/components/LocalLabel';

import {Challenge} from './Challenge';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { StaffPortal } from '@/lib/auth';
import { IconShieldCheck } from './Icons';

interface PortalMeta {
  title: string;
  subtitle: string;
  badge: string;
  homePath: string;
  emailPlaceholder: string;
  devSwitchKey: string;
}

const PORTAL_META: Record<StaffPortal, PortalMeta> = {
  super_admin: {
    title: 'Super Admin Portal',
    subtitle: 'Full platform governance, staff account provisioning, audit logs, and FREE mode lock.',
    badge: 'Super Admin',
    homePath: '/super-admin',
    emailPlaceholder: 'admin@propertybook.lk',
    devSwitchKey: 'super-admin',
  },
  central_admin: {
    title: 'Central Admin Portal',
    subtitle: 'All-district verification, moderation queues, and operational staff account management.',
    badge: 'Central Admin',
    homePath: '/central-admin',
    emailPlaceholder: 'central@propertybook.lk',
    devSwitchKey: 'central-admin',
  },
  area_admin: {
    title: 'Area Admin Portal',
    subtitle: 'District-scoped listing moderation, verification queues, business review, and abuse reports.',
    badge: 'Area Admin',
    homePath: '/area-admin',
    emailPlaceholder: 'area.kandy@propertybook.lk',
    devSwitchKey: 'area-admin-kandy',
  },
  support: {
    title: 'Support Agent Portal',
    subtitle: 'Abuse reports handling, user safety reviews, and account deletion queue.',
    badge: 'Support Agent',
    homePath: '/support',
    emailPlaceholder: 'support@propertybook.lk',
    devSwitchKey: 'support-staff',
  },
  finance: {
    title: 'Finance Officer Portal',
    subtitle: 'Read-only audit log inspection and platform FREE mode lock monitoring.',
    badge: 'Finance Officer',
    homePath: '/finance',
    emailPlaceholder: 'finance@propertybook.lk',
    devSwitchKey: 'finance-staff',
  },
};

export function StaffLoginClient({ portal, devMode = false }: { portal: StaffPortal; devMode?: boolean }) {
  const router = useRouter();
  const meta = PORTAL_META[portal];

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challenge,setChallenge]=useState('');
  const [attempt,resetChallenge]=useState(0);
  const [setup,setSetup]=useState<{id:string;qr:string}|null>(null);
  const [totp,setTotp]=useState('');
  const [localCode,setLocalCode]=useState(false);
  const [second,askSecond]=useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // If already signed in to THIS exact portal's isolated session, go straight to its console.
  useEffect(() => {
    let active = true;
    fetch(`/api/v1/staff/auth/me?portal=${encodeURIComponent(portal)}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'X-PB-Portal': portal },
    })
      .then(async (res) => (res.ok ? res.json() : { staff: null }))
      .then((data) => {
        if (!active) return;
        const role = data?.staff?.staff_role;
        if (role === portal) {
          router.replace(meta.homePath);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [portal, meta.homePath, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/v1/staff/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'PropertyBook',
          'X-PB-Portal': portal,
        },
        credentials: 'same-origin',
        body: JSON.stringify({turnstile_token:challenge, email: email.trim().toLowerCase(), password, portal, totp, setupId:setup?.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if(data.error==='SETUP_EXPIRED'){setSetup(null);askSecond(false);setTotp('');}
        if(data.error==='SETUP_SCAN'){
          setSetup({id:data.setupId,qr:data.qr});askSecond(true);
        }else if(data.error==='LOCAL_CODE_REQUIRED'){setLocalCode(true);askSecond(true)}else if(data.error==='TOTP_REQUIRED')askSecond(true);
        setError(data.message || 'Invalid credentials or wrong portal.');
        return;
      }
      router.replace(data.redirect_to || meta.homePath);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setChallenge('');resetChallenge(n=>n+1);setBusy(false);
    }
  };

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <span className="logo">Property Book</span>
        <span className="tag tag-promoted">{meta.badge}</span>
      </header>

      <main className="pb-narrow page-pad col gap-4" style={{ paddingTop: 40 }}>
        <div className="card pad col gap-4">
          <div className="row gap-2">
            <IconShieldCheck size={20} />
            <h1 className="lg bold"><LocalLabel text={meta.title}/></h1>
          </div>
          <p className="sm muted">{meta.subtitle}</p>

          <div className="notice notice-info">
            <span>
              <LocalLabel text="Internal access only. Staff accounts cannot self-register — accounts are created and managed by Super Admin or Central Admin."/>
            </span>
          </div>

          {checking ? (
            <div className="sm muted"><LocalLabel text="Checking staff session..."/></div>
          ) : (
            <form className="col gap-4" onSubmit={handleSubmit}>
              {setup&&<img width={224} height={224} src={setup.qr} alt="Private authenticator setup QR code"/>}
              {second&&<label>{localCode?"Local test code":<LocalLabel text={"Authenticator code"}/>}<input className="field" required autoComplete="one-time-code" inputMode="numeric" pattern={localCode?"[0-9]{8}":"[0-9]{6}"} value={totp} onChange={e=>setTotp(e.target.value)}/></label>}
              <Challenge key={attempt} onCode={setChallenge}/>
              <label className="col gap-1">
                <span className="field-label"><LocalLabel text={"Staff email"}/></span>
                <input
                  className="input"
                  type="email"
                  autoComplete="username"
                  placeholder={meta.emailPlaceholder}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>

              <label className="col gap-1">
                <span className="field-label"><LocalLabel text={"Password"}/></span>
                <input
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>

              {error && (
                <div className="notice notice-danger" role="alert">
                  <div className="col gap-1">
                    <span>{error}</span>
                    {devMode && (
                      <span className="xs">
                        Dev testing: seeded staff accounts start with a random password. Open{' '}
                        <a href={`/dev-accounts/${meta.devSwitchKey}`} style={{ textDecoration: 'underline', fontWeight: 600 }}>
                          dev access for {meta.badge}
                        </a>
                        , click <strong><LocalLabel text={"Password"}/></strong> in the top bar to set one, then sign in here with <code>{meta.emailPlaceholder}</code>.
                      </span>
                    )}
                  </div>
                </div>
              )}

              <button type="submit" disabled={busy||Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY&&!challenge)} className="btn btn-primary btn-block">
                {busy ? <LocalLabel text="Signing in..."/> : <LocalLabel text="Log in"/>}
              </button>
            </form>
          )}
        </div>

        <p className="xs muted" style={{ textAlign: 'center' }}>
          All sign-ins and administrative actions are recorded in the append-only audit log.
        </p>
      </main>
    </div>
  );
}
