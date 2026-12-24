'use client';

import React from 'react';
import Link from 'next/link';
import { useAppState } from './AppState';
import { BottomNav, TopBar } from './TopBar';
import { IconShieldCheck } from './Icons';

export function ProfileClient() {
  const { user, authLoading, clearSession, locale, setLocale, savedIds, showToast } = useAppState();

  return (
    <div className="col" style={{ minHeight: '100vh' }}>
      <TopBar />
      <main className="pb-narrow page-pad pb-mobile-pad col gap-4">
        <div className="card pad row gap-3">
          <div className="avatar" style={{ width: 56, height: 56, borderRadius: 28, fontSize: 18 }}>
            {user ? user.display_name.slice(0, 2).toUpperCase() : 'G'}
          </div>
          <div className="grow col">
            <h1 className="md bold">{authLoading ? 'Checking session...' : user ? user.display_name : 'Guest'}</h1>
            <span className="xs muted">
              {user
                ? `${user.phone_e164}${user.phone_verified ? '' : ' · OTP pending'} · ${
                    user.verified ? 'Identity verified' : 'Basic account'
                  }`
                : 'Browsing free without an account'}
            </span>
            {user?.staff_role && (
              <span className="tag tag-promoted" style={{ alignSelf: 'flex-start', marginTop: 4 }}>
                Staff: {user.staff_role.replace('_', ' ')}
              </span>
            )}
          </div>
          {!user ? (
            <Link href="/auth" className="btn btn-primary btn-sm">Log in</Link>
          ) : (
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                await clearSession();
                showToast('Signed out');
              }}
            >
              Log out
            </button>
          )}
        </div>

        <div className="overline">Account &amp; advertiser</div>
        <div className="menu">
          <Link href="/post" className="menu-row go">
            <div className="grow">
              <span>Post a property</span>
              <span className="sub">8-step wizard with room sharing</span>
            </div>
          </Link>
          <Link href="/post" className="menu-row go">
            <IconShieldCheck size={18} />
            <div className="grow">
              <span>Identity verification (blue badge)</span>
              <span className="sub">Required before your first public listing</span>
            </div>
          </Link>
          <button
            type="button"
            className="menu-row go"
            onClick={() => {
              if (!user) {
                showToast('Sign in first to enroll a business profile');
                return;
              }
              showToast('Business enrollment workflow coming next');
            }}
          >
            <div className="grow">
              <span>{user?.business ? 'Manage business profile' : 'Become a business'}</span>
              <span className="sub">Same account, keeps all history and listings</span>
            </div>
          </button>
          <Link href="/saved" className="menu-row go">
            <span>Saved properties</span>
            <span className="val">{savedIds.length}</span>
          </Link>
        </div>

        <Link href="/settings" className="menu-row go card" style={{ borderRadius: 'var(--radius)' }}>
          <div className="grow">
            <span>Settings</span>
            <span className="sub">Profile, contact choices, notifications, sessions</span>
          </div>
        </Link>

        <div className="overline">Language</div>
        <div className="card pad row gap-2 wrap">
          {(['en', 'si', 'ta'] as const).map((l) => (
            <button key={l} type="button" className={`chip chip-lg ${locale === l ? 'on' : ''}`} onClick={() => setLocale(l)}>
              {l === 'en' ? 'English' : l === 'si' ? 'සිංහල' : 'தமிழ்'}
            </button>
          ))}
        </div>

        <div className="overline" id="notifications">Privacy &amp; controls</div>
        <div className="menu">
          <Link href="/safety" className="menu-row go">
            <span>Safety guidelines</span>
          </Link>
          <Link href="/privacy" className="menu-row go">
            <span>Privacy notice &amp; data retention</span>
          </Link>
          <Link href="/admin" className="menu-row go">
            <span>Staff admin console</span>
            <span className="val">{user?.staff_role ? user.staff_role.replace('_', ' ') : 'Scoped'}</span>
          </Link>
          <Link href="/account/delete" className="menu-row danger go">
            <span>Delete account</span>
            <span className="sub">Permanent erasure, not deactivation</span>
          </Link>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
