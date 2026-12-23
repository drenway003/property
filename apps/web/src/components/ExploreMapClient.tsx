'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatLkrPrice, formatShortPricePin, relativeTimeLabel, type PublicListing } from '@property-book/contracts';
import { BottomNav } from './TopBar';
import { ContactSheet } from './ContactSheet';
import { IconCheck, IconLocate, IconSearch, IconSliders } from './Icons';

const PIN_POSITIONS = [
  { x: 40, y: 40 },
  { x: 64, y: 31 },
  { x: 25, y: 49 },
  { x: 66, y: 50 },
  { x: 20, y: 28 },
  { x: 52, y: 60 },
];

export function ExploreMapClient({ listings }: { listings: PublicListing[] }) {
  const [district, setDistrict] = useState<'all' | 'kandy' | 'colombo'>('kandy');
  const [radiusKm, setRadiusKm] = useState<1 | 2 | 5>(2);
  const [nearMe, setNearMe] = useState(true);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const visible = district === 'all' ? listings : listings.filter((l) => l.district_id === district);
  const [selectedId, setSelectedId] = useState<string>(visible[0]?.id || listings[0]?.id || '');
  const [contactChannel, setContactChannel] = useState<'call' | 'whatsapp' | null>(null);

  const activeListing = visible.find((l) => l.id === selectedId) || visible[0] || null;

  const requestLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoMessage('Location unavailable — showing selected launch area.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => {
        setNearMe(true);
        setGeoMessage('Approximate area updated from your location.');
      },
      () => {
        setNearMe(false);
        setGeoMessage('Location permission denied. Select Kandy or Colombo manually.');
      }
    );
  };

  return (
    <div style={{ position: 'relative', width: '100%', minHeight: '100vh', background: 'var(--c-map-bg)', overflow: 'hidden' }}>
      {/* Approximate area vector map matching approved screen 09 (replace with licensed tile provider in production) */}
      <svg
        viewBox="0 0 390 780"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: 'fixed', inset: 0, width: '100%', height: '100%' }}
        role="img"
        aria-label="Approximate area map with search radius circle"
      >
        <rect width="390" height="780" fill="#E6EAE5" />
        <rect x="-20" y="470" width="190" height="130" rx="24" fill="#D3E3D0" />
        <path d="M250 780 L270 640 Q290 560 390 540 L390 780 Z" fill="#C9DCEB" />
        <g stroke="#FFFFFF" strokeLinecap="round" fill="none">
          <path d="M-10 250 L400 330" strokeWidth="12" />
          <path d="M120 -10 L200 800" strokeWidth="12" />
          <path d="M-10 520 L400 470" strokeWidth="8" />
          <path d="M300 -10 L260 420" strokeWidth="8" />
          <path d="M-10 110 L400 150" strokeWidth="6" />
          <path d="M40 360 L90 780" strokeWidth="6" />
        </g>
        <text x="210" y="290" fontSize="12" fill="#5B6470" fontFamily="Inter, sans-serif">
          {district === 'colombo' ? 'Colombo' : 'Peradeniya'}
        </text>
        <text x="22" y="548" fontSize="11" fill="#4F6B4C" fontFamily="Inter, sans-serif">
          {district === 'colombo' ? 'Viharamahadevi Park' : 'Botanic gardens'}
        </text>
        <circle
          cx="195"
          cy="350"
          r={radiusKm === 1 ? 70 : radiusKm === 2 ? 112 : 155}
          fill="#1B64D6"
          fillOpacity="0.1"
          stroke="#1B64D6"
          strokeWidth="2"
        />
      </svg>

      {/* Approximate public pins */}
      <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none' }}>
        {visible.map((l, idx) => {
          const pos = PIN_POSITIONS[idx % PIN_POSITIONS.length];
          const isOn = activeListing?.id === l.id;
          return (
            <button
              key={l.id}
              type="button"
              className={`pin ${isOn ? 'on' : ''}`}
              style={{ left: `${pos.x}%`, top: `${pos.y}%`, pointerEvents: 'auto' }}
              onClick={() => setSelectedId(l.id)}
            >
              {formatShortPricePin(l.price_minor, l.listing_type)}
            </button>
          );
        })}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '44%',
            transform: 'translate(-50%, -50%)',
            width: 20,
            height: 20,
            borderRadius: 10,
            background: 'var(--c-primary)',
            border: '3px solid #fff',
            boxShadow: 'var(--shadow-card)',
          }}
          role="img"
          aria-label="Approximate area centre"
        />
      </div>

      {/* Top search & radius chips */}
      <div style={{ position: 'fixed', left: 12, right: 12, top: 12, zIndex: 20, maxWidth: 640, margin: '0 auto' }} className="col gap-2">
        <div
          className="row gap-2"
          style={{
            height: 48,
            padding: '0 8px 0 16px',
            background: 'var(--c-surface)',
            border: '1px solid var(--c-border)',
            borderRadius: 999,
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <IconSearch size={18} />
          <Link href="/search" className="grow sm" style={{ color: 'var(--c-text)' }}>
            {nearMe ? 'Near me · ' : ''}
            {district === 'colombo' ? 'Colombo' : district === 'kandy' ? 'Peradeniya, Kandy' : 'All launch districts'}
          </Link>
          <Link href="/" className="icon-btn" aria-label="List filters" style={{ width: 40, height: 40 }}>
            <IconSliders size={20} />
          </Link>
        </div>

        <div className="chip-scroll">
          <button
            type="button"
            className={`chip chip-lg ${nearMe ? 'on' : ''}`}
            style={{ boxShadow: 'var(--shadow-card)' }}
            onClick={requestLocation}
          >
            {nearMe && <IconCheck size={14} />}
            Near me
          </button>
          {([1, 2, 5] as const).map((km) => (
            <button
              key={km}
              type="button"
              className={`chip chip-lg ${radiusKm === km ? 'on' : ''}`}
              style={{ boxShadow: 'var(--shadow-card)' }}
              onClick={() => setRadiusKm(km)}
            >
              {km} km
            </button>
          ))}
          <button
            type="button"
            className={`chip chip-lg ${district === 'kandy' ? 'on' : ''}`}
            style={{ boxShadow: 'var(--shadow-card)' }}
            onClick={() => setDistrict('kandy')}
          >
            Kandy
          </button>
          <button
            type="button"
            className={`chip chip-lg ${district === 'colombo' ? 'on' : ''}`}
            style={{ boxShadow: 'var(--shadow-card)' }}
            onClick={() => setDistrict('colombo')}
          >
            Colombo
          </button>
        </div>

        {geoMessage && (
          <div className="notice notice-info" style={{ boxShadow: 'var(--shadow-card)' }}>
            {geoMessage}
          </div>
        )}
      </div>

      {/* Re-centre button */}
      <button
        type="button"
        className="btn"
        style={{ position: 'fixed', right: 12, top: 140, width: 44, padding: 0, zIndex: 20, boxShadow: 'var(--shadow-card)' }}
        aria-label="Centre on my location"
        onClick={requestLocation}
      >
        <IconLocate size={20} />
      </button>

      {/* Bottom selected property card */}
      {activeListing && (
        <div
          className="card"
          style={{
            position: 'fixed',
            left: 12,
            right: 12,
            bottom: 76,
            padding: 12,
            zIndex: 20,
            maxWidth: 460,
            margin: '0 auto',
          }}
        >
          <Link href={`/listings/${activeListing.slug}`} className="row gap-3">
            <div className="photo" style={{ width: 84, height: 72, borderRadius: 12, flex: 'none' }}>
              Photo
            </div>
            <div className="grow col gap-1">
              <span className="sm bold">{activeListing.title}</span>
              <span className="price md">
                {formatLkrPrice(activeListing.price_minor)}{' '}
                <span className="xs muted" style={{ fontWeight: 400 }}>
                  {activeListing.price_period === 'month' ? '/ month' : activeListing.price_period === 'person_month' ? '/ person / month' : '/ perch'}
                </span>
              </span>
              <span className="xs muted">
                Approx. area · Confirmed {relativeTimeLabel(activeListing.confirmed_at)}
              </span>
            </div>
          </Link>
          <div className="row gap-2" style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-sm grow btn-primary" onClick={() => setContactChannel('call')}>
              Call
            </button>
            <button type="button" className="btn btn-sm grow" onClick={() => setContactChannel('whatsapp')}>
              WhatsApp
            </button>
            <Link href="/" className="btn btn-sm grow">
              List view
            </Link>
          </div>
        </div>
      )}

      {activeListing && contactChannel && (
        <ContactSheet listing={activeListing} initialChannel={contactChannel} onClose={() => setContactChannel(null)} />
      )}

      <BottomNav />
    </div>
  );
}
