'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppState } from './AppState';
import { BottomNav } from './TopBar';
import { IconBack, IconCheck, IconClose } from './Icons';
import type { AuthUser } from '@/lib/auth';

const LANGUAGES = [
  { id: 'en', label: 'English' },
  { id: 'si', label: 'සිංහල' },
  { id: 'ta', label: 'தமிழ்' },
] as const;

type PrefsPatch = {
  display_name?: string;
  email?: string;
  preferred_language?: 'en' | 'si' | 'ta';
  contact_visibility?: { call?: boolean; whatsapp?: boolean };
  notification_prefs?: { alerts?: boolean; marketing?: boolean };
};

function verificationLabel(status: string): string {
  switch (status) {
    case 'verified': return 'Verified';
    case 'pending':
    case 'under_review': return 'Under review';
    case 'info_required': return 'More information needed';
    case 'rejected': return 'Not approved';
    case 'revoked': return 'Removed';
    case 'expired': return 'Expired, renew it';
    default: return 'Not verified yet';
  }
}

function businessLabel(status: string): string {
  switch (status) {
    case 'approved': return 'Business profile active';
    case 'draft':
    case 'submitted':
    case 'under_review': return 'Business profile in review';
    case 'info_required': return 'More information needed';
    case 'suspended': return 'Suspended';
    default: return 'Not set up';
  }
}

function SwitchRow({
  id,
  title,
  sub,
  on,
  disabled,
  onToggle,
}: {
  id: string;
  title: string;
  sub?: string;
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="menu-row" style={{ cursor: 'default' }}>
      <div className="grow">
        <span id={`${id}-label`}>{title}</span>
        {sub && <span className="sub" id={`${id}-sub`}>{sub}</span>}
      </div>
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-label`}
        aria-describedby={sub ? `${id}-sub` : undefined}
        disabled={disabled}
        className={`switch ${on ? 'on' : ''}`}
        onClick={onToggle}
        style={disabled ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
      />
    </div>
  );
}

export function SettingsClient() {
  const router = useRouter();
  const { user, authLoading, accessToken, setSession, clearSession, locale, setLocale, showToast } = useAppState();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);

  const save = async (patch: PrefsPatch, okMessage = 'Saved'): Promise<AuthUser | null> => {
    setBusy(true);
    try {
      const res = await fetch('/api/v1/account/preferences', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'PropertyBook',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        credentials: 'same-origin',
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.message || 'Could not save. Please try again.');
        return null;
      }
      setSession(data.user, accessToken);
      showToast(okMessage);
      return data.user as AuthUser;
    } catch {
      showToast('Network error. Please try again.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const changeLanguage = (l: 'en' | 'si' | 'ta') => {
    setLocale(l);
    if (user) void save({ preferred_language: l }, 'Language saved');
  };

  const openEditor = () => {
    if (!user) return;
    setName(user.display_name);
    setEmail(user.email || '');
    setFormError(null);
    setEditing(true);
  };

  const submitEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setFormError('Enter your name (at least 2 characters).');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const res = await fetch('/api/v1/account/preferences', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'PropertyBook',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        credentials: 'same-origin',
        body: JSON.stringify({ display_name: name.trim(), email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.message || 'Could not save. Please try again.');
        return;
      }
      setSession(data.user, accessToken);
      setEditing(false);
      showToast('Profile saved');
    } catch {
      setFormError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const logoutThisDevice = async () => {
    await clearSession();
    showToast('Signed out');
    router.push('/');
  };

  const logoutEverywhere = async () => {
    setBusy(true);
    try {
      await fetch('/api/v1/auth/logout-all', {
        method: 'POST',
        headers: {
          'X-Requested-With': 'PropertyBook',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        credentials: 'same-origin',
      });
    } catch {
      // cookies are cleared locally below either way
    }
    await clearSession();
    setBusy(false);
    showToast('Signed out on all devices');
    router.push('/');
  };

  return (
    <div className="col" style={{ minHeight: '100vh' }}>
      <header className="topbar">
        <Link href="/profile" className="icon-btn" aria-label="Back to profile" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <h1 className="grow bold md">Settings</h1>
      </header>

      <main className="pb-narrow page-pad pb-mobile-pad col gap-4">
        {/* Account card */}
        {authLoading ? (
          <div className="card pad" role="status">Checking your session...</div>
        ) : user ? (
          <div className="card pad col gap-3">
            <div className="row gap-3">
              <div className="avatar" style={{ width: 56, height: 56, borderRadius: 28, fontSize: 'var(--fs-md)' }}>
                {user.display_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="grow col">
                <span className="bold md">{user.display_name}</span>
                <span className="xs muted">{user.phone_e164}{user.phone_verified ? '' : ' · number not verified yet'}</span>
                {user.verified && (
                  <span className="badge badge-adv" style={{ marginTop: 4 }}>
                    <IconCheck size={14} />Verified user
                  </span>
                )}
              </div>
              <button type="button" className="btn btn-sm" onClick={openEditor}>Edit</button>
            </div>
          </div>
        ) : (
          <div className="card pad col gap-3">
            <div className="col">
              <span className="bold md">You are browsing as a guest</span>
              <span className="xs muted">Log in to save across devices and post properties. Browsing, calling and sharing stay free.</span>
            </div>
            <div className="row gap-2">
              <Link href="/auth?next=/settings" className="btn btn-primary grow">Log in</Link>
              <Link href="/auth?mode=signup&next=/settings" className="btn grow">Create account</Link>
            </div>
          </div>
        )}

        {/* Language: available to guests too */}
        <div className="overline">Language</div>
        <div className="card pad row gap-2 wrap" role="radiogroup" aria-label="Language">
          {LANGUAGES.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={locale === l.id}
              className={`chip chip-lg ${locale === l.id ? 'on' : ''}`}
              onClick={() => changeLanguage(l.id)}
            >
              {locale === l.id && <IconCheck size={14} />}
              {l.label}
            </button>
          ))}
        </div>

        {user && (
          <>
            <div className="overline">Account</div>
            <div className="menu">
              <button type="button" className="menu-row go" onClick={openEditor}>
                <div className="grow">
                  <span>Name and email</span>
                  <span className="sub">{user.email || 'No email added'}</span>
                </div>
              </button>
              <Link href="/post" className="menu-row go">
                <div className="grow">
                  <span>Identity verification</span>
                  <span className="sub">Needed before your first public listing. Never shown to others.</span>
                </div>
                <span className="val">{verificationLabel(user.user_verification_status)}</span>
              </Link>
              <Link href="/profile" className="menu-row go">
                <div className="grow">
                  <span>Business profile</span>
                  <span className="sub">Same account, keeps your listings and history</span>
                </div>
                <span className="val">{businessLabel(user.business_status)}</span>
              </Link>
              <Link href="/my-listings" className="menu-row go">
                <div className="grow">
                  <span>My listings</span>
                  <span className="sub">Edit, pause, mark sold/rented, or remove your posts</span>
                </div>
              </Link>
              <Link href="/saved" className="menu-row go">
                <span className="grow">Saved properties</span>
              </Link>
            </div>

            <div className="overline">Contact choices</div>
            <div className="menu">
              <SwitchRow
                id="sw-call"
                title="Allow calls"
                sub="People can tap Call on your listings"
                on={user.contact_visibility.call}
                disabled={busy}
                onToggle={() => save({ contact_visibility: { call: !user.contact_visibility.call } })}
              />
              <SwitchRow
                id="sw-wa"
                title="Allow WhatsApp"
                sub="People can tap WhatsApp on your listings"
                on={user.contact_visibility.whatsapp}
                disabled={busy}
                onToggle={() => save({ contact_visibility: { whatsapp: !user.contact_visibility.whatsapp } })}
              />
            </div>
            <p className="xs muted" style={{ marginTop: -8 }}>
              Your number is never shown in the feed. It is only used when someone taps Call or WhatsApp.
            </p>

            <div className="overline" id="notifications">Notifications</div>
            <div className="menu">
              <SwitchRow
                id="sw-tx"
                title="Account and listing updates"
                sub="Approvals, rejections, verification results. Always on."
                on
                disabled
                onToggle={() => undefined}
              />
              <SwitchRow
                id="sw-alerts"
                title="Saved search alerts"
                sub="New properties that match your searches"
                on={user.notification_prefs.alerts}
                disabled={busy}
                onToggle={() => save({ notification_prefs: { alerts: !user.notification_prefs.alerts } })}
              />
              <SwitchRow
                id="sw-mkt"
                title="News and offers"
                sub="Off unless you choose to turn it on"
                on={user.notification_prefs.marketing}
                disabled={busy}
                onToggle={() => save({ notification_prefs: { marketing: !user.notification_prefs.marketing } })}
              />
            </div>

            <div className="overline">Security &amp; sessions</div>
            <div className="menu">
              <button
                type="button"
                className="menu-row go"
                onClick={() => {
                  setCurrentPassword('');
                  setNewPassword('');
                  setConfirmPassword('');
                  setPwError(null);
                  setPwOpen(true);
                }}
              >
                <div className="grow">
                  <span>Change password</span>
                  <span className="sub">Update your account password</span>
                </div>
              </button>
              <a href="/api/v1/account/export" className="menu-row go">
                <div className="grow">
                  <span>Download my data</span>
                  <span className="sub">Export your profile, listings, saves and consents (JSON)</span>
                </div>
              </a>
              <button type="button" className="menu-row" onClick={logoutThisDevice} disabled={busy}>
                <span className="grow">Log out</span>
              </button>
              <button type="button" className="menu-row" onClick={logoutEverywhere} disabled={busy}>
                <div className="grow">
                  <span>Log out of all devices</span>
                  <span className="sub">Use this if you lost a phone or shared your login</span>
                </div>
              </button>
            </div>
          </>
        )}

        <div className="overline">Safety and privacy</div>
        <div className="menu">
          <Link href="/safety" className="menu-row go"><span className="grow">Safety guidelines</span></Link>
          <Link href="/privacy" className="menu-row go">
            <div className="grow">
              <span>Privacy notice and data retention</span>
              <span className="sub">What we keep, for how long, and your rights</span>
            </div>
          </Link>
        </div>

        {user && (
          <div className="menu">
            <Link href="/account/delete" className="menu-row danger go">
              <div className="grow">
                <span>Delete my account</span>
                <span className="sub">Permanent erasure, not just deactivation</span>
              </div>
            </Link>
          </div>
        )}

        <p className="xs muted" style={{ textAlign: 'center' }}>Property Book is free to browse, call and message.</p>
      </main>

      {editing && user && (
        <div className="scrim" role="presentation" onClick={() => setEditing(false)}>
          <form
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitEditor}
          >
            <div className="handle" />
            <div className="row between">
              <h2 className="section-title" id="edit-title">Name and email</h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setEditing(false)}>
                <IconClose size={20} />
              </button>
            </div>
            <label className="col gap-1">
              <span className="field-label">Name shown on your profile</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} />
            </label>
            <label className="col gap-1">
              <span className="field-label">Email (optional)</span>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
            </label>
            <p className="xs muted">Your legal name and NIC are only asked when you verify your identity, and are never shown here.</p>
            {formError && <div className="notice notice-danger" role="alert">{formError}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
          </form>
        </div>
      )}

      {pwOpen && user && (
        <div className="scrim" role="presentation" onClick={() => setPwOpen(false)}>
          <form
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pw-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setPwError(null);
              if (newPassword.length < 8) {
                setPwError('New password must be at least 8 characters.');
                return;
              }
              if (newPassword !== confirmPassword) {
                setPwError('New passwords do not match.');
                return;
              }
              setBusy(true);
              try {
                const res = await fetch('/api/v1/account/password', {
                  method: 'PATCH',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'PropertyBook',
                    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                  },
                  credentials: 'same-origin',
                  body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  setPwError(data.message || 'Could not update password.');
                  return;
                }
                setPwOpen(false);
                showToast('Password updated');
              } catch {
                setPwError('Network error. Please try again.');
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="handle" />
            <div className="row between">
              <h2 className="section-title" id="pw-title">Change password</h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setPwOpen(false)}>
                <IconClose size={20} />
              </button>
            </div>
            <label className="col gap-1">
              <span className="field-label">Current password</span>
              <input className="input" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
            </label>
            <label className="col gap-1">
              <span className="field-label">New password</span>
              <input className="input" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            </label>
            <label className="col gap-1">
              <span className="field-label">Confirm new password</span>
              <input className="input" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
            </label>
            {pwError && <div className="notice notice-danger" role="alert">{pwError}</div>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Updating...' : 'Update password'}</button>
          </form>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
