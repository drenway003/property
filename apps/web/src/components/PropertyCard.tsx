'use client';

import {LocalLabel} from '@/components/LocalLabel';
import { sampleFor, SamplePhoto } from './SamplePhoto';
import React, { useState } from 'react';
import Link from 'next/link';
import { formatLkrPrice, relativeTimeLabel, type PublicListing } from '@property-book/contracts';
import { useAppState } from './AppState';
import { ContactSheet } from './ContactSheet';
import { ShareSheet } from './ShareSheet';
import {
  IconBath,
  IconBed,
  IconBookmark,
  IconCar,
  IconCheck,
  IconHeart,
  IconMore,
  IconPhone,
  IconPin,
  IconShare,
  IconShieldCheck,
  IconWhatsApp,
} from './Icons';

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function periodSuffix(p: PublicListing['price_period']): string {
  if (p === 'lease_total') return 'total lease';
  if (p === 'month') return '/ month';
  if (p === 'person_month') return '/ person / month';
  if (p === 'perch') return '/ perch';
  if (p === 'year') return '/ year';
  return '';
}

function typeTag(t: PublicListing['listing_type']): string {
  if (t === 'rent') return 'FOR RENT';
  if (t === 'buy') return 'FOR SALE';
  if (t === 'lease') return 'FOR LEASE';
  return 'ROOM SHARING';
}

export function PropertyCard({ listing }: { listing: PublicListing }) {
  const { t, savedIds, toggleSaved, likedIds, toggleLiked } = useAppState();
  const [contactChannel, setContactChannel] = useState<'call' | 'whatsapp' | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const isSaved = savedIds.includes(listing.id);
  const isLiked = likedIds.includes(listing.id);
  const isSharing = listing.listing_type === 'sharing';
  const sample = listing.attributes?.processed_photos ? null : sampleFor(listing.id);
  const photoCount = listing.attributes?.photo_count ?? 4;
  const extraPhotos = Math.max(0, photoCount - 3);
  const districtShort = listing.public_location_label.split(',').pop()?.trim() || listing.district_id;

  return (
    <>
      <article className="card pb-card-margin">
        <div className="col gap-3" style={{ padding: '12px 16px' }}>
          <div className="row gap-3">
            <Link href={`/advertisers/${listing.advertiser_slug}`} className="avatar" aria-label={getInitials(listing.advertiser_name)+' '+listing.advertiser_name}>
              {getInitials(listing.advertiser_name)}
            </Link>
            <div className="grow col">
              <Link href={`/advertisers/${listing.advertiser_slug}`} className="bold">
                {listing.advertiser_name}
              </Link>
              <span className="xs muted row wrap" style={{ gap: 4 }}>
                {listing.advertiser_verified && (
                  <span className="badge badge-adv">
                    <IconShieldCheck size={14} />
                    {listing.advertiser_category === 'agent' ? t.verifiedAgent : t.verifiedOwner}
                  </span>
                )}
                {listing.advertiser_is_business && <span>· Business</span>}
                {isSharing && listing.attributes?.lives_in_house && <span>· Lives in the house</span>}
                <span>
                  · {relativeTimeLabel(listing.published_at || listing.created_at)} · {districtShort}
                </span>
              </span>
            </div>
            <Link href={`/listings/${listing.slug}`} className="icon-btn" aria-label="View listing options">
              <IconMore size={20} />
            </Link>
          </div>

          <div className="row gap-2 wrap">
            <span className="tag tag-type"><LocalLabel text={typeTag(listing.listing_type)}/></span>
            {isSharing && listing.beds_available !== null && listing.beds_total !== null && (
              <span className="tag tag-active">
                {listing.beds_available===0?'Fully occupied':listing.beds_available+' of '+listing.beds_total+' beds available'}
              </span>
            )}
            {isSharing && listing.attributes?.suitability?.[0] && (
              <span className="tag tag-promoted"><LocalLabel text={listing.attributes.suitability[0]}/></span>
            )}
            {listing.property_verified && (
              <span className="badge badge-prop" style={{ marginLeft: 4 }}>
                <IconShieldCheck size={14} />
                {t.verifiedProperty}
              </span>
            )}
          </div>

          <Link href={`/listings/${listing.slug}`} className="col gap-1">
            <h2 className="md bold">{listing.title}</h2>
            <div className="price">
              {formatLkrPrice(listing.price_minor)}{' '}
              {periodSuffix(listing.price_period) && (
                <span className="sm muted" style={{ fontWeight: 400 }}>
                  {listing.attributes?.summary?.['Sharing price basis']==='Per room'?'/ room / month':periodSuffix(listing.price_period)}
                </span>
              )}
            </div>
            {isSharing && (listing.deposit_text || listing.attributes?.min_stay) && (
              <span className="xs muted">
                {listing.deposit_text ? `Deposit: ${listing.deposit_text}` : ''}
                {listing.deposit_text && listing.attributes?.min_stay ? ' · ' : ''}
                {listing.attributes?.min_stay ? `Minimum stay: ${listing.attributes.min_stay}` : ''}
              </span>
            )}
          </Link>

          <div className="row gap-2 sm muted wrap">
            <IconPin size={16} />
            <span>
              {listing.public_location_label}
              {isSharing ? ' · exact address shown after contact' : ''}
            </span>
            {!isSharing && (
              <span className="badge badge-prop" style={{ marginLeft: 4 }}>
                <IconCheck size={14} />
                Confirmed {relativeTimeLabel(listing.confirmed_at)}
              </span>
            )}
          </div>

          {isSharing && listing.attributes?.included ? (
            <>
              <div className="row gap-2 wrap">
                {listing.attributes.included.map((inc) => (
                  <span key={inc} className="tag tag-promoted">
                    <LocalLabel text={inc}/>
                  </span>
                ))}
              </div>
              {listing.attributes.house_rules && (
                <p className="xs muted">House rules: {listing.attributes.house_rules}</p>
              )}
            </>
          ) : (
            <>
              <div className="facts">
                {listing.bedrooms !== null && (
                  <span className="fact">
                    <IconBed size={18} />
                    {listing.bedrooms} beds
                  </span>
                )}
                {listing.bathrooms !== null && (
                  <span className="fact">
                    <IconBath size={18} />
                    {listing.bathrooms} baths
                  </span>
                )}
                {listing.parking_spots !== null && listing.parking_spots > 0 && (
                  <span className="fact">
                    <IconCar size={18} />
                    {listing.parking_spots} parking
                  </span>
                )}
                {listing.land_perches !== null && listing.bedrooms === null && (
                  <span className="fact">{listing.land_perches} perches</span>
                )}
                {listing.attributes?.deed && <span className="fact">{listing.attributes.deed}</span>}
              </div>
              <Link href={`/listings/${listing.slug}`} className="sm clamp-2">
                {listing.description} <span className="muted bold">{t.seeMore}</span>
              </Link>
            </>
          )}
        </div>

        {sample ? <Link href={`/listings/${listing.slug}`}><SamplePhoto src={sample}/></Link> : <Link href={`/listings/${listing.slug}`} className="collage pb-collage-h" style={{ display: 'grid' }}>
          <div className="photo" style={{ width: '100%', height: '100%' }}>
            {(listing.attributes?.processed_photos||listing.public_code.startsWith('TEST-'))?<img className="pb-preview" alt={listing.title} src={'/api/v1/media/photos/'+listing.id+'/0'}/>:(isSharing ? 'Bed and room' : 'Photo')}
          </div>
          <div className="photo b" style={{ width: '100%', height: '100%' }}>
            {(listing.attributes?.processed_photos||listing.public_code.startsWith('TEST-'))?<img className="pb-preview" alt={listing.title} src={'/api/v1/media/photos/'+listing.id+'/1'}/>:(isSharing ? 'Bathroom' : 'Photo')}
          </div>
          <div className="photo c" style={{ width: '100%', height: '100%' }}>
            {(listing.attributes?.processed_photos||listing.public_code.startsWith('TEST-'))?<img className="pb-preview" alt={listing.title} src={'/api/v1/media/photos/'+listing.id+'/2'}/>:(isSharing ? 'Kitchen' : extraPhotos > 0 ? `+ ${extraPhotos} photos` : 'Photo')}
          </div>
        </Link>}

        <div className="react-row">
          <button
            type="button"
            className={`react ${isLiked ? 'on' : ''}`}
            onClick={() => toggleLiked(listing.id)}
            aria-pressed={isLiked}
          >
            <IconHeart size={18} filled={isLiked} />
            {t.like}
          </button>
          <button
            type="button"
            className={`react ${isSaved ? 'on' : ''}`}
            onClick={() => toggleSaved(listing.id)}
            aria-pressed={isSaved}
          >
            <IconBookmark size={18} filled={isSaved} />
            {isSaved ? t.saved : t.save}
          </button>
          <button type="button" className="react" onClick={() => setShareOpen(true)}>
            <IconShare size={18} />
            {t.share}
          </button>
        </div>

        <div className="row gap-2" style={{ padding: '8px 16px 12px' }}>
          {listing.allow_call&&<button type="button" className="btn btn-primary grow" onClick={() => setContactChannel('call')}>
            <IconPhone size={18} />
            {t.callOwner}
          </button>}
          {listing.allow_whatsapp&&<button type="button" className="btn grow" onClick={() => setContactChannel('whatsapp')}>
            <IconWhatsApp size={18} />
            {t.whatsapp}
          </button>}
        </div>
      </article>

      {contactChannel && (
        <ContactSheet listing={listing} initialChannel={contactChannel} onClose={() => setContactChannel(null)} />
      )}
      {shareOpen && <ShareSheet listing={listing} onClose={() => setShareOpen(false)} />}
    </>
  );
}
