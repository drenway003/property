'use client';
import {LocalLabel} from '@/components/LocalLabel';

import React, { useEffect, useState } from 'react';
import { formatLkrPrice, type PublicListing } from '@property-book/contracts';
import { IconClose, IconPhone, IconWarning, IconWhatsApp } from './Icons';

interface ContactSheetProps {
  listing: PublicListing;
  initialChannel: 'call' | 'whatsapp';
  onClose: () => void;
}

const QUICK_REPLIES = [
  'Is it still available?',
  'Can I visit tomorrow?',
  'Is the price negotiable?',
];

export function ContactSheet({ listing, initialChannel, onClose }: ContactSheetProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contact, setContact] = useState<{
    phone_display: string;
    tel_href: string;
    whatsapp_href: string;
    default_message: string;
  } | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/v1/listings/${encodeURIComponent(listing.slug)}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: initialChannel }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(res.status === 429 ? 'Too many requests. Please wait a minute.' : 'Contact unavailable');
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        setContact(data);
        setMessage(data.default_message);
      })
      .catch((e: Error) => {
        if (!active) return;
        setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [listing.slug, initialChannel]);

  const firstName = listing.advertiser_name.split(' ')[0];
  const priceLabel = `${formatLkrPrice(listing.price_minor)}${
    listing.price_period === 'month' ? ' / month' : listing.price_period === 'person_month' ? ' / person / month' : listing.price_period === 'perch' ? ' / perch' : ''
  }`;

  const waHref = contact ? `${contact.whatsapp_href}?text=${encodeURIComponent(message)}` : '#';

  return (
    <div className="scrim" role="dialog" aria-modal="true" aria-label={`Message ${firstName} on WhatsApp`} onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="handle" />
        <div className="row between">
          <h2 className="md bold">
            {initialChannel === 'whatsapp' ? `Message ${firstName} on WhatsApp` : `Contact ${firstName}`}
          </h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose} style={{ marginRight: -8 }}>
            <IconClose size={20} />
          </button>
        </div>

        <div className="row gap-3" style={{ padding: 10, border: '1px solid var(--c-border)', borderRadius: 'var(--radius)' }}>
          <div className="photo" style={{ width: 64, height: 52, borderRadius: 12, flex: 'none' }}>
            <LocalLabel text={"Photo"}/>
          </div>
          <div className="grow col">
            <span className="sm bold">{listing.title}</span>
            <span className="xs muted">
              {priceLabel} · {listing.public_location_label}
            </span>
          </div>
        </div>

        {loading && <div className="sm muted">Loading verified contact...</div>}
        {error && <div className="notice notice-danger">{error}</div>}

        {contact && (
          <>
            <div className="col gap-2">
              <label htmlFor="wa-message" className="field-label">
                Your message (you can edit it)
              </label>
              <textarea
                id="wa-message"
                className="textarea"
                style={{ minHeight: 112 }}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>

            <div className="col gap-2">
              <span className="xs muted">Quick replies</span>
              <div className="row gap-2 wrap">
                {QUICK_REPLIES.map((qr) => (
                  <button
                    key={qr}
                    type="button"
                    className="chip chip-lg"
                    onClick={() => setMessage(`Hello ${firstName}, regarding "${listing.title}" on Property Book: ${qr}`)}
                  >
                    {qr}
                  </button>
                ))}
              </div>
            </div>

            <div className="notice">
              <IconWarning size={18} />
              <span>Never pay money before you have visited the property and met the owner.</span>
            </div>

            <div className="col gap-2">
              {contact.whatsapp_href&&<a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-block"
              >
                <IconWhatsApp size={18} />
                Open WhatsApp
              </a>}
              {contact.tel_href&&<a href={contact.tel_href} className="btn btn-block">
                <IconPhone size={18} />
                Call {contact.phone_display}
              </a>}
            </div>
            <p className="xs muted" style={{ textAlign: 'center' }}>
              WhatsApp opens with this message ready. Nothing is sent until you press send.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
