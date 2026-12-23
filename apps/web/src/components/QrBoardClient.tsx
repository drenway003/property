'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatLkrPrice, type PublicListing } from '@property-book/contracts';
import { IconBack } from './Icons';

export function QrBoardClient({ listing, qrSvg }: { listing: PublicListing; qrSvg: string }) {
  const [showPhone, setShowPhone] = useState(false);
  const [phoneInput, setPhoneInput] = useState('077 000 0101');
  const headline = listing.listing_type === 'buy' ? 'FOR SALE' : 'TO LET';
  const periodLabel =
    listing.price_period === 'month' ? 'per month' : listing.price_period === 'person_month' ? 'per person / month' : listing.price_period === 'perch' ? 'per perch' : '';

  const facts = [
    listing.bedrooms ? `${listing.bedrooms} bedrooms` : null,
    listing.bathrooms ? `${listing.bathrooms} bathrooms` : null,
    listing.parking_spots ? 'Parking' : null,
    listing.land_perches ? `${listing.land_perches} perches` : null,
    listing.public_location_label,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar pb-no-print">
        <Link href={`/listings/${listing.slug}`} className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold">Printable {headline} QR board</span>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
          Print A4
        </button>
      </header>

      <div className="pb-no-print page-pad pb-detail-shell">
        <div className="card pad col gap-3">
          <div className="row between">
            <div>
              <div className="bold sm">Show public phone number on printed board</div>
              <div className="xs muted">Optional opt-in. Your phone is never shown in online QR previews.</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showPhone}
              className={`switch ${showPhone ? 'on' : ''}`}
              onClick={() => setShowPhone((v) => !v)}
            />
          </div>
          {showPhone && (
            <input
              type="tel"
              className="field"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="07X XXX XXXX"
            />
          )}
        </div>
      </div>

      {/* Exact approved screen 11: A4 printable To Let board with QR */}
      <div style={{ padding: '0 16px 32px', display: 'flex', justifyContent: 'center' }}>
        <div
          className="card pb-qr-print"
          style={{
            width: '100%',
            maxWidth: 595,
            minHeight: 780,
            padding: 32,
            display: 'flex',
            flexDirection: 'column',
            gap: 24,
            background: '#FFFFFF',
            color: 'var(--c-text)',
          }}
        >
          <div
            style={{
              background: 'var(--c-primary)',
              color: '#fff',
              borderRadius: 32,
              padding: '32px 36px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 72, lineHeight: 1, fontWeight: 600 }}>{headline}</span>
            <span style={{ fontSize: 22 }}>{listing.title}</span>
          </div>

          <div className="col gap-2" style={{ padding: '0 8px' }}>
            <span style={{ fontSize: 38, fontWeight: 600, lineHeight: 1.1 }}>
              {formatLkrPrice(listing.price_minor)}{' '}
              {periodLabel && (
                <span style={{ fontSize: 18, fontWeight: 400, color: 'var(--c-text-muted)' }}>{periodLabel}</span>
              )}
            </span>
            <span style={{ fontSize: 18, color: 'var(--c-text-muted)' }}>{facts}</span>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 24,
              alignItems: 'center',
              border: '2px solid var(--c-border)',
              borderRadius: 32,
              padding: 24,
            }}
          >
            <div
              style={{
                width: 196,
                height: 196,
                flex: 'none',
                borderRadius: 20,
                background: '#FFFFFF',
                border: '1px solid var(--c-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 8,
              }}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <div className="col gap-3 grow" style={{ minWidth: 200 }}>
              <span style={{ fontSize: 24, fontWeight: 600, lineHeight: 1.2 }}>
                Scan to see photos, price and call the owner
              </span>
              <span style={{ fontSize: 15, color: 'var(--c-text-muted)' }}>
                Open the camera on your phone and point it at the code.
              </span>
            </div>
          </div>

          {showPhone && (
            <div className="col gap-1" style={{ padding: '0 8px' }}>
              <span style={{ fontSize: 15, color: 'var(--c-text-muted)' }}>Or call</span>
              <span style={{ fontSize: 28, fontWeight: 600 }}>{phoneInput}</span>
            </div>
          )}

          <div style={{ flex: 1 }} />

          <div
            className="row between"
            style={{ borderTop: '2px solid var(--c-border)', paddingTop: 16 }}
          >
            <span style={{ fontSize: 20, fontWeight: 600, color: 'var(--c-primary)' }}>Property Book</span>
            <span style={{ fontSize: 14, color: 'var(--c-text-muted)' }}>
              Listing {listing.public_code}
              {listing.advertiser_verified ? ' · Verified owner' : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
