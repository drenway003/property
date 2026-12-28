'use client';
import { sampleFor, SamplePhoto } from './SamplePhoto';
import {LocalLabel} from '@/components/LocalLabel';

import {AreaMap} from './AreaPin';
import {Summary} from './Terms';
import React, { useState } from 'react';
import Link from 'next/link';
import { formatLkrPrice, relativeTimeLabel, type PublicListing } from '@property-book/contracts';
import { useAppState } from './AppState';
import { ContactSheet } from './ContactSheet';
import { ShareSheet } from './ShareSheet';
import {
  IconBack,
  IconBookmark,
  IconCheck,
  IconClose,
  IconPhone,
  IconPin,
  IconShare,
  IconShieldCheck,
  IconWarning,
  IconWhatsApp,
} from './Icons';

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function ListingDetailClient({ listing }: { listing: PublicListing }) {
  const { user, t, savedIds, toggleSaved, followedSlugs, toggleFollow, showToast } = useAppState();
  React.useEffect(()=>{
    const timer=setTimeout(()=>{
      if(document.visibilityState==='visible')void fetch('/api/v1/listings/'+encodeURIComponent(listing.slug)+'/view',{method:'POST',headers:{'X-Requested-With':'PropertyBook'}}).catch(()=>{});
    },1200);
    return ()=>clearTimeout(timer);
  },[listing.slug]);
  const [contactChannel, setContactChannel] = useState<'call' | 'whatsapp' | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('scam');

  const isSaved = savedIds.includes(listing.id);
  const isFollowed = followedSlugs.includes(listing.advertiser_slug);
  const isOwner = Boolean(user && user.public_slug === listing.advertiser_slug);
  const [photoIndex,setPhotoIndex]=useState(0);
  const sample = listing.attributes?.processed_photos ? null : sampleFor(listing.id);
  const photoCount = listing.attributes?.photo_count ?? 4;
  const priceSuffix =
    listing.price_period === 'lease_total'?'total lease':listing.price_period === 'month'
      ? '/ month'
      : listing.price_period === 'person_month'
        ? (listing.attributes?.summary?.['Sharing price basis']==='Per room'?'/ room / month':'/ person / month')
        : listing.price_period === 'perch'
          ? '/ perch'
          : '';
  const typeTag =
    listing.listing_type === 'rent'
      ? 'FOR RENT'
      : listing.listing_type === 'buy'
        ? 'FOR SALE'
        : listing.listing_type === 'lease'
          ? 'FOR LEASE'
          : 'ROOM SHARING';

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/v1/listings/${encodeURIComponent(listing.slug)}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reportReason }),
      });
      if (!res.ok) throw new Error('Could not submit report');
      setReportOpen(false);
      showToast('Report submitted to Supabase moderation queue');
    } catch {
      showToast('Report failed — ensure database grants are applied');
    }
  };

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <span className="grow bold">Property details</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Save property"
          onClick={() => toggleSaved(listing.id)}
          style={{ color: isSaved ? 'var(--c-primary)' : undefined }}
        >
          <IconBookmark size={22} filled={isSaved} />
        </button>
        <button type="button" className="icon-btn" aria-label="Share property" onClick={() => setShareOpen(true)} style={{ marginRight: -8 }}>
          <IconShare size={22} />
        </button>
      </header>

      <main className="pb-detail-shell col" style={{ flex: 1 }}>
        {sample ? <SamplePhoto src={sample}/> : (listing.attributes?.processed_photos||listing.public_code.startsWith('TEST-'))?<div className="col gap-2">
          <img className="pb-detail-image" alt={listing.title} src={'/api/v1/media/photos/'+listing.id+'/'+photoIndex}/>
          <div className="chip-scroll">{Array.from({length:photoCount},(_,i)=><button className={'chip '+(i===photoIndex?'on':'')} key={i} onClick={()=>setPhotoIndex(i)}><LocalLabel text={"Photo"}/> {i+1}</button>)}</div>
        </div>:<>        <div className="photo" style={{ width: '100%', height: 260 }}>
          Photo 1 of {photoCount}
        </div>
        <div className="row" style={{ gap: 2, background: 'var(--c-surface)' }}>
          <div className="photo b" style={{ flex: 1, height: 64 }}><LocalLabel text={"Photo"}/></div>
          <div className="photo c" style={{ flex: 1, height: 64 }}><LocalLabel text={"Photo"}/></div>
          <div className="photo b" style={{ flex: 1, height: 64 }}><LocalLabel text={"Photo"}/></div>
          <div className="photo c" style={{ flex: 1, height: 64 }}>
            {photoCount > 4 ? `+ ${photoCount - 4}` : 'Photo'}
          </div>
        </div>

        </>}
        <section className="col gap-3" style={{ background: 'var(--c-surface)', padding: 16, borderBottom: '1px solid var(--c-border)' }}>
          <div className="row gap-3 wrap">
            <span className="tag tag-type">{typeTag}</span>
            {listing.property_verified && (
              <span className="badge badge-prop">
                <IconShieldCheck size={14} />
                {t.verifiedProperty}
              </span>
            )}
            {listing.listing_type === 'sharing' && listing.beds_available !== null && listing.beds_total !== null && (
              <span className="tag tag-active">
                {listing.beds_available===0?'Fully occupied':listing.beds_available+' of '+listing.beds_total+' beds available'}
              </span>
            )}
          </div>
          <h1 className="lg bold">{listing.title}</h1>
          <div className="price xl">
            {formatLkrPrice(listing.price_minor)}{' '}
            {priceSuffix && (
              <span className="sm muted" style={{ fontWeight: 400 }}>
                {priceSuffix}
              </span>
            )}
          </div>
          <div className="row gap-2 sm muted">
            <IconPin size={16} />
            <span>
              {listing.public_location_label} · Posted {relativeTimeLabel(listing.published_at || listing.created_at)}
            </span>
          </div>
          <div className="row">
            <span className="badge badge-prop">
              <IconCheck size={14} />
              Owner confirmed this is available {relativeTimeLabel(listing.confirmed_at)}
            </span>
          </div>
        </section>

        <section style={{ background: 'var(--c-surface)', padding: 16, borderBottom: '1px solid var(--c-border)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
            {listing.bedrooms !== null && (
              <div className="col gap-1"><span className="xs muted">Bedrooms</span><span className="bold">{listing.bedrooms}</span></div>
            )}
            {listing.bathrooms !== null && (
              <div className="col gap-1"><span className="xs muted">Bathrooms</span><span className="bold">{listing.bathrooms}</span></div>
            )}
            {listing.parking_spots !== null && (
              <div className="col gap-1"><span className="xs muted">Parking</span><span className="bold">{listing.parking_spots} vehicle</span></div>
            )}
            {listing.land_perches !== null && (
              <div className="col gap-1"><span className="xs muted">Land size</span><span className="bold">{listing.land_perches} perches</span></div>
            )}
            {listing.furnishing && (
              <div className="col gap-1">
                <span className="xs muted">Furnishing</span>
                <span className="bold" style={{ textTransform: 'capitalize' }}>
                  {listing.furnishing.replace('_', ' ')}
                </span>
              </div>
            )}
            <Summary data={listing.attributes?.summary}/>{listing.attributes?.summary?.['Exact location']&&<AreaMap point={listing.attributes.summary['Exact location']}/>}{listing.attributes?.summary?.['Approximate location']&&<AreaMap point={listing.attributes.summary['Approximate location']}/>}
          {listing.deposit_text && (
              <div className="col gap-1"><span className="xs muted">Advance</span><span className="bold">{listing.deposit_text}</span></div>
            )}
            {listing.attributes?.water && (
              <div className="col gap-1"><span className="xs muted"><LocalLabel text={"Water"}/></span><span className="bold">{listing.attributes.water}</span></div>
            )}
            {listing.attributes?.main_road_distance && (
              <div className="col gap-1"><span className="xs muted">Main road</span><span className="bold">{listing.attributes.main_road_distance}</span></div>
            )}
            {listing.attributes?.deed && (
              <div className="col gap-1"><span className="xs muted">Deed</span><span className="bold">{listing.attributes.deed}</span></div>
            )}
            <div className="col gap-1"><span className="xs muted">Price</span><span className="bold">{listing.negotiable ? 'Negotiable' : 'Fixed'}</span></div>
          </div>
        </section>

        <section className="col gap-2" style={{ background: 'var(--c-surface)', padding: 16, borderBottom: '1px solid var(--c-border)' }}>
          <h2 className="md bold">Description</h2>
          <p className="sm">{listing.description}</p>
        </section>

        <section style={{ background: 'var(--c-surface)', padding: 16, borderBottom: '1px solid var(--c-border)' }}>
          <div className="row gap-3">
            <Link href={`/advertisers/${listing.advertiser_slug}`} className="avatar">
              {getInitials(listing.advertiser_name)}
            </Link>
            <Link href={`/advertisers/${listing.advertiser_slug}`} className="grow col">
              <span className="bold">{listing.advertiser_name}</span>
              {listing.advertiser_verified && (
                <span className="badge badge-adv">
                  <IconShieldCheck size={14} />
                  {listing.advertiser_category === 'agent' ? t.verifiedAgent : t.verifiedOwner}
                </span>
              )}
              <span className="xs muted">Listing code: {listing.public_code}</span>
            </Link>
            <button type="button" className={`btn btn-sm ${isFollowed ? 'btn-primary' : ''}`} onClick={() => toggleFollow(listing.advertiser_slug)}>
              {isFollowed ? 'Following' : 'Follow'}
            </button>
          </div>
        </section>

        <section className="col gap-3" style={{ padding: 16 }}>
          <div className="notice">
            <IconWarning size={18} />
            <span>
              {t.neverPayNotice}{' '}
              <button
                type="button"
                className="bold"
                style={{ textDecoration: 'underline', background: 'none', border: 0, color: 'inherit', padding: 0, cursor: 'pointer' }}
                onClick={() => setReportOpen(true)}
              >
                {t.reportListing}
              </button>
            </span>
          </div>

          <div className="row gap-2 wrap">
            {isOwner && (
              <Link href={`/my-listings?edit=${encodeURIComponent(listing.id)}`} className="btn btn-sm btn-primary grow">
                Edit my listing
              </Link>
            )}
            <Link href={`/listings/${listing.slug}/qr`} className="btn btn-sm grow">
              Print To Let QR board
            </Link>
            <button type="button" className="btn btn-sm grow" onClick={() => setShareOpen(true)}>
              Share preview
            </button>
          </div>
        </section>
      </main>

      <div className="footer-bar">
        <div className="pb-detail-shell row gap-2" style={{ margin: '0 auto' }}>
          {listing.allow_call&&<button type="button" className="btn btn-primary grow" onClick={() => setContactChannel('call')}>
            <IconPhone size={18} />
            {t.callOwner}
          </button>}
          {listing.allow_whatsapp&&<button type="button" className="btn grow" onClick={() => setContactChannel('whatsapp')}>
            <IconWhatsApp size={18} />
            {t.whatsapp}
          </button>}
        </div>
      </div>

      {contactChannel && (
        <ContactSheet listing={listing} initialChannel={contactChannel} onClose={() => setContactChannel(null)} />
      )}
      {shareOpen && <ShareSheet listing={listing} onClose={() => setShareOpen(false)} />}

      {reportOpen && (
        <div className="scrim" role="dialog" aria-modal="true" aria-label="Report listing" onClick={() => setReportOpen(false)}>
          <form className="sheet" onSubmit={submitReport} onClick={(e) => e.stopPropagation()}>
            <div className="handle" />
            <div className="row between">
              <h2 className="md bold">{t.reportListing}</h2>
              <button type="button" className="icon-btn" onClick={() => setReportOpen(false)} aria-label="Close">
                <IconClose size={20} />
              </button>
            </div>
            <label className="col gap-1">
              <span className="field-label">Reason</span>
              <select className="field" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                <option value="scam">Suspected scam / advance payment request</option>
                <option value="wrong_price">Wrong or misleading price</option>
                <option value="sold_rented">Already rented or sold</option>
                <option value="duplicate">Duplicate listing</option>
                <option value="unsafe">Unsafe or abusive content</option>
              </select>
            </label>
            <button type="submit" className="btn btn-danger-solid btn-block">
              Submit report
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
