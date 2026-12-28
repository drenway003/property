'use client';
import {LocalLabel} from '@/components/LocalLabel';
import {usePostingOptions} from '@/components/usePostingOptions';

import React from 'react';
import Link from 'next/link';
import { useAppState } from './AppState';
import { BottomNav, TopBar } from './TopBar';
import { IconShieldCheck } from './Icons';

export function ProfileClient() {
  const options=usePostingOptions();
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
          </div>
          {!user ? (
            <Link href="/auth" className="btn btn-primary btn-sm"><LocalLabel text={"Log in"}/></Link>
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
              <span><LocalLabel text={"Post a property"}/></span>
              <span className="sub">8-step wizard with room sharing</span>
            </div>
          </Link>
          <Link href="/my-listings" className="menu-row go">
            <div className="grow">
              <span><LocalLabel text={"My listings"}/></span>
              <span className="sub">Edit details, pause, mark sold/rented, or remove</span>
            </div>
          </Link>
          {options?.require_nic&&<Link href="/identity" className="menu-row go">
            <IconShieldCheck size={18} />
            <div className="grow">
              <span>Identity verification (blue badge)</span>
              <span className="sub">Required before your first public listing</span>
            </div>
          </Link>}
          <Link href="/business" className="menu-row go"><div className="grow"><LocalLabel text={"Business profile"}/><span className="sub">Individual or registered company · {user?.business_status || "Apply"}</span></div></Link>
          <Link href="/saved" className="menu-row go">
            <span><LocalLabel text={"Saved properties"}/></span>
            <span className="val">{savedIds.length}</span>
          </Link>
        </div>

        <Link href="/settings" className="menu-row go card" style={{ borderRadius: 'var(--radius)' }}>
          <div className="grow">
            <span><LocalLabel text={"Settings"}/></span>
            <span className="sub">Profile, contact choices, notifications, sessions</span>
          </div>
        </Link>

        <div className="overline"><LocalLabel text={"Language"}/></div>
        <div className="card pad row gap-2 wrap">
          {(['en', 'si', 'ta'] as const).map((l) => (
            <button key={l} type="button" className={`chip chip-lg ${locale === l ? 'on' : ''}`} onClick={() => setLocale(l)}>
              {l === 'en' ? 'English' : l === 'si' ? 'සිංහල' : 'தமிழ்'}
            </button>
          ))}
        </div>

        <div className="overline" id="notifications">Privacy &amp; controls</div>
        <div className="menu">
          <Link className="menu-row go" href="/notifications"><LocalLabel text={"Notifications and support"}/></Link>
          <Link href="/safety" className="menu-row go">
            <span><LocalLabel text={"Safety guidelines"}/></span>
          </Link>
          <Link href="/privacy" className="menu-row go">
            <span>Privacy notice &amp; data retention</span>
          </Link>
          <Link href="/account/delete" className="menu-row danger go">
            <span><LocalLabel text={"Delete account"}/></span>
            <span className="sub">Permanent erasure, not deactivation</span>
          </Link>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
