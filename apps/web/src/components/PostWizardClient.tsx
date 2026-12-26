'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAppState } from './AppState';
import { IconCheck, IconClose, IconImage, IconShieldCheck } from './Icons';

export function PostWizardClient() {
  const { user, accessToken, showToast } = useAppState();
  const [step, setStep] = useState(5); // Starts on Step 5 (matches approved Room Sharing screen 04) or jump to any step 1..8
  const [listingType, setListingType] = useState<'rent' | 'buy' | 'lease' | 'sharing'>('sharing');
  const [sharingType, setSharingType] = useState<'bed_space' | 'private_room' | 'boarding_house'>('bed_space');
  const [bedsTotal, setBedsTotal] = useState(2);
  const [bedsAvail, setBedsAvail] = useState(1);
  const [rentPerPerson, setRentPerPerson] = useState('12,000');
  const [deposit, setDeposit] = useState('1 month');
  const [minStay, setMinStay] = useState('3 months');
  const [district, setDistrict] = useState('kandy');
  const [area, setArea] = useState('Peradeniya');
  const [title, setTitle] = useState('Bed in shared room, 5 minutes from the university');
  const [suitability, setSuitability] = useState<string[]>(['Female', 'Working people']);
  const [included, setIncluded] = useState<string[]>(['Electricity', 'Water', 'Wi-Fi']);
  const [livesInHouse, setLivesInHouse] = useState(true);
  const [visitors, setVisitors] = useState(true);
  const [smoking, setSmoking] = useState(false);
  const [gateTime, setGateTime] = useState('10:00 pm');
  const [nicInput, setNicInput] = useState('');
  const [dobInput, setDobInput] = useState('');
  const [nicResult, setNicResult] = useState<{ valid: boolean; masked?: string; errors?: string[]; note?: string } | null>(null);
  const [description, setDescription] = useState('Safe shared room in a quiet family house, 5 minutes walk to the bus route. Study desk, cupboard and separate meter.');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [attested, setAttested] = useState(false);

  const toggleItem = (arr: string[], setter: (v: string[]) => void, item: string) => {
    setter(arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item]);
  };

  const checkNic = async () => {
    const res = await fetch('/api/v1/identity/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nic: nicInput, dob: dobInput || undefined }),
    });
    const data = await res.json();
    setNicResult(data);
  };

  if (submitted) {
    return (
      <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
        <header className="topbar">
          <span className="logo">Property Book</span>
        </header>
        <main className="pb-narrow page-pad">
          <div className="card empty">
            <div className="empty-icon">
              <IconCheck size={32} />
            </div>
            <h1 className="lg bold">Submitted for review</h1>
            <p className="sm muted">
              Your listing is saved as pending review. Every public listing is checked by an admin before it goes live.
            </p>
            <div className="notice notice-info" style={{ width: '100%', textAlign: 'left' }}>
              <span>Review target: within 24 hours. You will be notified once approved or if corrections are needed.</span>
            </div>
            <div className="row gap-2" style={{ width: '100%' }}>
              <Link href="/" className="btn btn-primary grow">Back to home</Link>
              <Link href="/my-listings" className="btn grow">My listings</Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar">
        <Link href="/" className="icon-btn" aria-label="Close" style={{ marginLeft: -8 }}>
          <IconClose size={22} />
        </Link>
        <span className="grow bold">{listingType === 'sharing' ? 'Post room sharing' : 'Post property'}</span>
        <span className="xs muted">Step {step} of 8</span>
      </header>

      <div style={{ background: 'var(--c-surface)', padding: '0 16px 12px', borderBottom: '1px solid var(--c-border)' }}>
        <div className="pb-narrow">
          <div className="progress" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={8}>
            <span style={{ width: `${(step / 8) * 100}%` }} />
          </div>
        </div>
      </div>

      <main className="pb-narrow page-pad col gap-5" style={{ flex: 1, paddingBottom: 32 }}>
        {/* Step switcher pills for quick preview/editing */}
        <div className="chip-scroll">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <button key={n} type="button" className={`chip ${step === n ? 'on' : ''}`} onClick={() => setStep(n)}>
              {n}
            </button>
          ))}
        </div>

        {step === 1 && (
          <div className="col gap-3">
            <h1 className="section-title">What are you posting?</h1>
            {(['rent', 'buy', 'lease', 'sharing'] as const).map((t) => (
              <button key={t} type="button" className={`opt ${listingType === t ? 'on' : ''}`} onClick={() => setListingType(t)}>
                <span className="radio" />
                <div className="col">
                  <span className="bold" style={{ textTransform: 'capitalize' }}>
                    {t === 'buy' ? 'Sale' : t === 'sharing' ? 'Room sharing / boarding' : t}
                  </span>
                  <span className="xs muted">Free to post within active allowance after identity verification</span>
                </div>
              </button>
            ))}
          </div>
        )}

        {step === 2 && (
          <div className="col gap-3">
            <h1 className="section-title">Location</h1>
            <label className="col gap-1">
              <span className="field-label">District</span>
              <select className="field" value={district} onChange={(e) => setDistrict(e.target.value)}>
                <option value="kandy">Kandy</option>
                <option value="colombo">Colombo</option>
              </select>
            </label>
            <label className="col gap-1">
              <span className="field-label">City or area (public)</span>
              <input className="field" value={area} onChange={(e) => setArea(e.target.value)} />
            </label>
            <label className="col gap-1">
              <span className="field-label">Listing title</span>
              <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div className="notice notice-info">
              <span>Exact street address stays private for admin verification only. Guests see the approximate area.</span>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="col gap-3">
            <h1 className="section-title">Price &amp; terms</h1>
            <label className="col gap-1">
              <span className="field-label">Monthly rent per person (Rs.)</span>
              <input className="field" value={rentPerPerson} onChange={(e) => setRentPerPerson(e.target.value)} />
            </label>
            <div className="row gap-3">
              <label className="col gap-1 grow">
                <span className="field-label">Deposit</span>
                <input className="field" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
              </label>
              <label className="col gap-1 grow">
                <span className="field-label">Minimum stay</span>
                <input className="field" value={minStay} onChange={(e) => setMinStay(e.target.value)} />
              </label>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="col gap-3">
            <h1 className="section-title">Description &amp; ownership claim</h1>
            <textarea
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <label className="col gap-1">
              <span className="field-label">Deed type (if applicable)</span>
              <select className="field">
                <option>Freehold (Sinnakkara)</option>
                <option>Bim Saviya</option>
                <option>Leasehold</option>
              </select>
            </label>
          </div>
        )}

        {/* Exact approved Screen 04: Room Sharing Details */}
        {step === 5 && (
          <>
            <div className="col gap-3">
              <h2 className="section-title">What are you sharing?</h2>
              <button type="button" className={`opt ${sharingType === 'bed_space' ? 'on' : ''}`} onClick={() => setSharingType('bed_space')}>
                <span className="radio" />
                <div className="col">
                  <span className="bold">A bed in my room</span>
                  <span className="xs muted">You and another person share one room</span>
                </div>
              </button>
              <button type="button" className={`opt ${sharingType === 'private_room' ? 'on' : ''}`} onClick={() => setSharingType('private_room')}>
                <span className="radio" />
                <div className="col">
                  <span className="bold">A private room in my house</span>
                  <span className="xs muted">The room is only for the tenant</span>
                </div>
              </button>
              <button type="button" className={`opt ${sharingType === 'boarding_house' ? 'on' : ''}`} onClick={() => setSharingType('boarding_house')}>
                <span className="radio" />
                <div className="col">
                  <span className="bold">A boarding house</span>
                  <span className="xs muted">Many rooms and beds in one place</span>
                </div>
              </button>
            </div>

            <div className="col gap-3">
              <h2 className="section-title">Beds</h2>
              <div className="row between">
                <div className="col">
                  <span className="bold">Beds in the room</span>
                  <span className="xs muted">Total, including yours</span>
                </div>
                <div className="stepper">
                  <button
                    type="button"
                    aria-label="Fewer beds"
                    onClick={() => {
                      const next = Math.max(1, bedsTotal - 1);
                      setBedsTotal(next);
                      setBedsAvail(Math.min(bedsAvail, next));
                    }}
                  >
                    −
                  </button>
                  <span>{bedsTotal}</span>
                  <button type="button" aria-label="More beds" onClick={() => setBedsTotal(bedsTotal + 1)}>
                    +
                  </button>
                </div>
              </div>

              <div className="row between">
                <div className="col">
                  <span className="bold">Beds available now</span>
                  <span className="xs muted">The post hides itself when this reaches 0</span>
                </div>
                <div className="stepper">
                  <button type="button" aria-label="Fewer available" onClick={() => setBedsAvail(Math.max(0, bedsAvail - 1))}>
                    −
                  </button>
                  <span>{bedsAvail}</span>
                  <button type="button" aria-label="More available" onClick={() => setBedsAvail(Math.min(bedsTotal, bedsAvail + 1))}>
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="col gap-3">
              <h2 className="section-title">Cost per person</h2>
              <label className="col gap-1">
                <span className="field-label">Monthly rent per person (Rs.)</span>
                <input className="field" value={rentPerPerson} onChange={(e) => setRentPerPerson(e.target.value)} />
              </label>
              <div className="row gap-3">
                <label className="col gap-1 grow">
                  <span className="field-label">Deposit</span>
                  <input className="field" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
                </label>
                <label className="col gap-1 grow">
                  <span className="field-label">Minimum stay</span>
                  <input className="field" value={minStay} onChange={(e) => setMinStay(e.target.value)} />
                </label>
              </div>
            </div>

            <div className="col gap-3">
              <h2 className="section-title">Who is it for?</h2>
              <div className="row gap-2 wrap">
                {['Male', 'Female', 'Students', 'Working people', 'Couples', 'Anyone'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`chip chip-lg ${suitability.includes(opt) ? 'on' : ''}`}
                    aria-pressed={suitability.includes(opt)}
                    onClick={() => toggleItem(suitability, setSuitability, opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="col gap-1">
              <h2 className="section-title" style={{ marginBottom: 4 }}>Included in the price</h2>
              {['Electricity', 'Water', 'Wi-Fi', 'Gas', 'Meals'].map((inc) => {
                const on = included.includes(inc);
                return (
                  <button
                    key={inc}
                    type="button"
                    className="check"
                    style={{ minHeight: 44, background: 'none', border: 0, textAlign: 'left', padding: 0 }}
                    onClick={() => toggleItem(included, setIncluded, inc)}
                  >
                    <span className={`check-box ${on ? 'on' : ''}`}>{on && <IconCheck size={12} />}</span>
                    {inc}
                  </button>
                );
              })}
            </div>

            <div className="col gap-3">
              <h2 className="section-title">House rules</h2>
              <div className="row between">
                <span>Owner lives in the house</span>
                <button type="button" role="switch" aria-checked={livesInHouse} className={`switch ${livesInHouse ? 'on' : ''}`} onClick={() => setLivesInHouse((v) => !v)} />
              </div>
              <div className="row between">
                <span>Visitors allowed</span>
                <button type="button" role="switch" aria-checked={visitors} className={`switch ${visitors ? 'on' : ''}`} onClick={() => setVisitors((v) => !v)} />
              </div>
              <div className="row between">
                <span>Smoking allowed</span>
                <button type="button" role="switch" aria-checked={smoking} className={`switch ${smoking ? 'on' : ''}`} onClick={() => setSmoking((v) => !v)} />
              </div>
              <label className="col gap-1">
                <span className="field-label">Gate closing time</span>
                <input className="field" value={gateTime} onChange={(e) => setGateTime(e.target.value)} />
              </label>
            </div>

            <div className="notice notice-info">
              <span>
                Your exact address stays hidden. People see only the area until they contact you. Do not show faces or personal items in photos.
              </span>
            </div>
          </>
        )}

        {step === 6 && (
          <div className="col gap-3">
            <h1 className="section-title">Photos (3–15 required)</h1>
            <div className="upload-box" style={{ minHeight: 140 }}>
              <IconImage size={28} />
              <span className="bold">Add property photos</span>
              <span>JPG / WebP · Max 10 MB · EXIF/GPS automatically stripped</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {['Cover', 'Bathroom', 'Kitchen'].map((lbl, i) => (
                <div key={lbl} className={`photo ${i === 1 ? 'b' : i === 2 ? 'c' : ''}`} style={{ height: 96, borderRadius: 12, position: 'relative' }}>
                  {lbl}
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="col gap-4">
            <h1 className="section-title">Identity gate (first post only)</h1>
            <p className="sm muted">
              Guests never need an account. Before submitting your first listing for approval, verify your identity with Sri Lankan NIC &amp; DOB. Raw NIC is never shown publicly or stored in logs.
            </p>
            <div className="card pad col gap-3">
              <label className="col gap-1">
                <span className="field-label">NIC number (old 9+V/X or new 12-digit)</span>
                <input className="field" placeholder="e.g. 199512345678" value={nicInput} onChange={(e) => setNicInput(e.target.value)} />
              </label>
              <label className="col gap-1">
                <span className="field-label">Date of birth (YYYY-MM-DD)</span>
                <input type="date" className="field" value={dobInput} onChange={(e) => setDobInput(e.target.value)} />
              </label>
              <button type="button" className="btn btn-primary" onClick={checkNic}>
                <IconShieldCheck size={16} />
                Validate NIC format
              </button>
              {nicResult && (
                <div className={`notice ${nicResult.valid ? 'notice-success' : 'notice-danger'}`}>
                  {nicResult.valid
                    ? `Format valid (${nicResult.masked}). ${nicResult.note}`
                    : (nicResult.errors || ['Invalid NIC']).join(' ')}
                </div>
              )}
            </div>
          </div>
        )}

        {step === 8 && (
          <div className="col gap-4">
            <h1 className="section-title">Preview &amp; submit</h1>
            <div className="card pad col gap-2">
              <span className="tag tag-type" style={{ alignSelf: 'flex-start' }}>{listingType.toUpperCase()}</span>
              <span className="md bold">{title}</span>
              <span className="price">Rs. {rentPerPerson} <span className="sm muted" style={{ fontWeight: 400 }}>/ person / month</span></span>
              <span className="xs muted">{area}, {district} · {bedsAvail} of {bedsTotal} beds available</span>
            </div>
            <label className="check">
              <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} className="sr-only" />
              <span className={`check-box ${attested ? 'on' : ''}`}>{attested && <IconCheck size={12} />}</span>
              I confirm this listing is genuine, accurate, and authorized.
            </label>
            {!user && (
              <div className="notice">
                <span>Sign in on <Link href="/auth?next=/post" className="bold" style={{ textDecoration: 'underline' }}>/auth</Link> to save drafts across devices.</span>
              </div>
            )}
          </div>
        )}
      </main>

      <div className="footer-bar">
        <div className="pb-narrow row gap-2" style={{ margin: '0 auto' }}>
          <button
            type="button"
            className="btn grow"
            onClick={() => (step > 1 ? setStep(step - 1) : showToast('Draft saved locally'))}
          >
            {step > 1 ? 'Back' : 'Save draft'}
          </button>
          <button
            type="button"
            className="btn btn-primary grow"
            disabled={submitting}
            style={{ flex: 2 }}
            onClick={async () => {
              if (step < 8) {
                setStep(step + 1);
                return;
              }
              if (!attested) {
                showToast('Please confirm accuracy attestation first');
                return;
              }
              if (!user) {
                showToast('Please log in first to submit your listing');
                return;
              }
              setSubmitting(true);
              try {
                const res = await fetch('/api/v1/listings', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'PropertyBook',
                    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                  },
                  credentials: 'same-origin',
                  body: JSON.stringify({
                    title,
                    description,
                    listing_type: listingType,
                    category_id: listingType === 'sharing' ? sharingType : 'house',
                    district_id: district,
                    public_location_label: area,
                    price_rupees: rentPerPerson,
                    deposit_text: deposit,
                    sharing_subtype: listingType === 'sharing' ? sharingType : undefined,
                    beds_total: listingType === 'sharing' ? bedsTotal : undefined,
                    beds_available: listingType === 'sharing' ? bedsAvail : undefined,
                    attributes: { min_stay: minStay, suitability, included, lives_in_house: livesInHouse, visitors, smoking, gate_time: gateTime },
                    submit: true,
                  }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  showToast(data.message || 'Could not submit listing');
                  return;
                }
                setSubmitted(true);
              } catch {
                showToast('Network error. Please try again.');
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {submitting ? 'Submitting...' : step === 5 ? 'Next: photos' : step < 8 ? 'Continue' : 'Submit for approval'}
          </button>
        </div>
      </div>
    </div>
  );
}
