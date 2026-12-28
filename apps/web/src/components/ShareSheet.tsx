'use client';
import {LocalLabel} from '@/components/LocalLabel';

import React from 'react';
import { formatLkrPrice, type PublicListing } from '@property-book/contracts';
import { useAppState } from './AppState';
import { IconClose } from './Icons';

export function ShareSheet({ listing, onClose }: { listing: PublicListing; onClose: () => void }) {
  const { showToast } = useAppState();
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const shareUrl = `${origin}/listings/${listing.slug}`;
  const priceLabel = `${formatLkrPrice(listing.price_minor)}${
    listing.price_period === 'month' ? ' / month' : listing.price_period === 'person_month' ? ' / person / month' : listing.price_period === 'perch' ? ' / perch' : ''
  }`;
  const typeLabel =
    listing.listing_type === 'rent' ? 'Rent' : listing.listing_type === 'buy' ? 'Buy' : listing.listing_type === 'lease' ? 'Lease' : 'Room sharing';

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Link copied');
    } catch {
      showToast('Copy failed — select URL manually');
    }
  };

  return (
    <div className="scrim" role="dialog" aria-modal="true" aria-label="Share listing preview" onClick={onClose}>
      <div className="sheet" style={{ background: 'var(--c-bg)' }} onClick={(e) => e.stopPropagation()}>
        <div className="handle" />
        <div className="row between">
          <span className="xs muted bold">WHAT FRIENDS SEE WHEN YOU SHARE A LISTING</span>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose} style={{ marginRight: -8 }}>
            <IconClose size={20} />
          </button>
        </div>

        <div style={{ alignSelf: 'flex-end', maxWidth: 300, width: '100%', background: 'var(--c-primary-soft)', borderRadius: '20px 20px 4px 20px', padding: 6 }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: 16, overflow: 'hidden' }}>
            <div className="photo" style={{ width: '100%', height: 150 }}>
              <LocalLabel text={"Cover photo"}/>
            </div>
            <div className="col gap-1" style={{ padding: '10px 12px 12px' }}>
              <span className="sm bold">{listing.title}</span>
              <span className="sm bold" style={{ color: 'var(--c-primary)' }}>
                {priceLabel}
              </span>
              <span className="xs muted">
                {typeLabel} · {listing.public_location_label}
                {listing.advertiser_verified ? ' · Verified ' + (listing.advertiser_category === 'agent' ? 'agent' : 'owner') : ''}
              </span>
              <span className="xs muted">Property Book</span>
            </div>
          </div>
          <div style={{ padding: '8px 8px 4px', fontSize: 'var(--fs-sm)', wordBreak: 'break-all' }}>
            Look at this property. {shareUrl}
          </div>
        </div>

        <div className="row gap-3">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`Look at this property on Property Book: ${listing.title} (${priceLabel}) ${shareUrl}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary grow"
          >
            Share on WhatsApp
          </a>
          <button type="button" className="btn grow" onClick={copyLink}>
            Copy link
          </button>
        </div>
        <p className="xs muted">
          The card is made from the listing’s first photo, price, type and area. The phone number is never inside the shared card.
        </p>
      </div>
    </div>
  );
}
