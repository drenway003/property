'use client';
import {LocalLabel} from '@/components/LocalLabel';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatLkrPrice, type PublicAdvertiserProfile, type PublicListing } from '@property-book/contracts';
import { useAppState } from './AppState';
import { ContactSheet } from './ContactSheet';
import { IconBack, IconCheck, IconShieldCheck } from './Icons';

export function AdvertiserProfileClient({
  profile,
  listings,
}: {
  profile: PublicAdvertiserProfile;
  listings: PublicListing[];
}) {
  const { followedSlugs, toggleFollow, showToast } = useAppState();
  const [contactChannel, setContactChannel] = useState<'call' | 'whatsapp' | null>(null);
  const isFollowed = followedSlugs.includes(profile.public_slug);
  const initials = profile.display_name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  const joinedLabel = new Date(profile.joined_at).toLocaleDateString('en-LK', { month: 'short', year: 'numeric' });
  const firstListing = listings[0] || null;

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold">Advertiser profile</span>
        {profile.is_business && <span className="tag tag-promoted">Business</span>}
      </header>

      <main className="pb-narrow col" style={{ paddingBottom: 32 }}>
        <section
          className="col gap-3"
          style={{
            background: 'var(--c-surface)',
            padding: '20px 16px',
            borderBottom: '1px solid var(--c-border)',
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          <div className="avatar" style={{ width: 72, height: 72, borderRadius: 36, fontSize: 24 }}>
            {initials}
          </div>
          <div className="col" style={{ alignItems: 'center' }}>
            <h1 className="lg bold">{profile.display_name}</h1>
            {profile.is_verified_user && (
              <span className="badge badge-adv" style={{ marginTop: 4 }}>
                <IconShieldCheck size={14} />
                {profile.advertiser_category === 'agent' ? 'Verified agent' : 'Verified owner'}
              </span>
            )}
          </div>
          <div className="row gap-2 wrap" style={{ justifyContent: 'center' }}>
            {profile.is_verified_user && <span className="tag tag-active">Identity verified</span>}
            <span className="xs muted">Member since {joinedLabel}</span>
          </div>
          {firstListing && (
            <div className="row gap-2" style={{ width: '100%' }}>
              <button type="button" className="btn btn-primary grow" onClick={() => setContactChannel('call')}>
                Call
              </button>
              <button type="button" className="btn grow" onClick={() => setContactChannel('whatsapp')}>
                WhatsApp
              </button>
              <button
                type="button"
                className={`btn grow ${isFollowed ? 'btn-primary' : ''}`}
                onClick={() => toggleFollow(profile.public_slug)}
              >
                {isFollowed ? 'Following' : 'Follow'}
              </button>
            </div>
          )}
        </section>

        {/* Factual trust signals only (Master Plan §1: customer star ratings are out of v1) */}
        <section className="card" style={{ margin: '12px 16px 0' }}>
          <div className="pad col gap-3">
            <h2 className="section-title">Trust signals</h2>
            <div className="row gap-3">
              <span className="badge badge-prop"><IconCheck size={16} /></span>
              <span className="grow">
                {profile.is_verified_user ? 'Identity checked by an admin' : 'Identity verification not completed'}
              </span>
            </div>
            <div className="row gap-3">
              <span className="badge badge-prop"><IconCheck size={16} /></span>
              <span className="grow">
                {profile.email_confirmed ? 'Phone and email confirmed' : 'Mobile phone confirmed'}
              </span>
            </div>
            {profile.typical_reply_label && (
              <div className="row gap-3">
                <span className="badge badge-prop"><IconCheck size={16} /></span>
                <span className="grow">{profile.typical_reply_label}</span>
              </div>
            )}
            <div className="row gap-3">
              <span className="badge badge-prop"><IconCheck size={16} /></span>
              <span className="grow">{profile.upheld_scam_reports} scam reports upheld</span>
            </div>
            <div className="row gap-3">
              <span className="badge badge-prop"><IconCheck size={16} /></span>
              <span className="grow">{profile.listings_renewed_on_time} listings renewed on time</span>
            </div>
            <p className="xs muted">
              Blue badge confirms identity ownership reviewed by an admin — it cannot be bought and does not guarantee property title.
            </p>
          </div>
        </section>

        <section className="card" style={{ margin: '12px 16px 0' }}>
          <div className="pad col gap-3">
            <h2 className="section-title">Active listings ({listings.length})</h2>
            {listings.map((l, i) => (
              <Link key={l.id} href={`/listings/${l.slug}`} className="row gap-3">
                <div className={`photo ${i % 2 === 1 ? 'b' : ''}`} style={{ width: 72, height: 56, borderRadius: 12, flex: 'none' }}>
                  <LocalLabel text={"Photo"}/>
                </div>
                <div className="grow col">
                  <span className="sm bold">{l.title}</span>
                  <span className="xs muted">
                    {l.listing_type.toUpperCase()} · {formatLkrPrice(l.price_minor)}
                    {l.price_period === 'month' ? ' / month' : l.price_period === 'person_month' ? ' / person / month' : ''}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <div style={{ padding: 16 }}>
          <button
            type="button"
            className="sm bold"
            style={{ color: 'var(--c-danger)', background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
            onClick={() => showToast('Report opened for moderation team')}
          >
            Report this advertiser
          </button>
        </div>
      </main>

      {firstListing && contactChannel && (
        <ContactSheet listing={firstListing} initialChannel={contactChannel} onClose={() => setContactChannel(null)} />
      )}
    </div>
  );
}
