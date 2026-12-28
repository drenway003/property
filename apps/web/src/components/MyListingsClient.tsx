'use client';
import {LocalLabel} from '@/components/LocalLabel';
import {formRule} from '@/lib/terms';
import {Terms} from './Terms';
import {usePostingOptions} from './usePostingOptions';
import type {Answers} from '@/lib/terms';
import {fieldsFor} from '@/lib/posting';
import {PhotoManager,ReplacePhoto} from './PhotoManager';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { formatLkrPrice } from '@property-book/contracts';
import { useAppState } from './AppState';
import { BottomNav, TopBar } from './TopBar';
import { IconCheck, IconClose, IconShieldCheck } from './Icons';

interface OwnedListing {
  id: string;
  public_code: string;
  slug: string;
  listing_type: 'rent' | 'buy' | 'lease' | 'sharing';
  category_id: string; mediaCount?:number; attributes?:{answers?:Answers};
  district_id: string;
  status: string;
  title: string;
  description: string;
  price_minor: number;
  price_period: string;
  negotiable: boolean;
  deposit_text: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  parking_spots: number | null;
  land_perches: number | null;
  floor_area_sqft: number | null;
  furnishing: string | null;
  public_location_label: string;
  allow_call: boolean;
  allow_whatsapp: boolean;
  property_verified: boolean;
  beds_total: number | null;
  beds_available: number | null;
  confirmed_at: string;
  rejection_reason: string | null;
  verification?:{status:string;decision_reason?:string}; views?:number; expires_at?:string;
  edit_pending?: boolean; edit_note?:string; edit_values?:Record<string,unknown>;
  updated_at: string;
}

interface DistrictOption {
  id: string;
  name_en: string;
}

function statusTagClass(status: string): string {
  switch (status) {
    case 'active':
      return 'tag-active';
    case 'pending_review':
      return 'tag-pending';
    case 'rejected':
    case 'suspended':
      return 'tag-rejected';
    default:
      return 'tag-type';
  }
}

function statusLabel(status: string): string {
  switch (status) {
    case 'pending_review':
      return 'Pending review';
    case 'sold_rented':
      return 'Sold / Rented';
    default:
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

export function MyListingsClient() {
  const searchParams = useSearchParams();
  const { user, authLoading, accessToken, setSession, showToast } = useAppState();

  const [items, setItems] = useState<OwnedListing[]>([]);
  const [districts, setDistricts] = useState<DistrictOption[]>([
    { id: 'kandy', name_en: 'Kandy' },
    { id: 'colombo', name_en: 'Colombo' },
  ]);
  const [filter, setFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Edit sheet state
  const forms=usePostingOptions();
  const [answers,setAnswers]=useState<Answers>({});
  const [editing, setEditing] = useState<OwnedListing | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editNegotiable, setEditNegotiable] = useState(false);
  const [editDeposit, setEditDeposit] = useState('');
  const [editDistrict, setEditDistrict] = useState('kandy');
  const [editLocation, setEditLocation] = useState('');
  const [editBedrooms, setEditBedrooms] = useState('');
  const [editBathrooms, setEditBathrooms] = useState('');
  const [editParking, setEditParking] = useState('');
  const [editLand, setEditLand] = useState('');
  const [editSqft, setEditSqft] = useState('');
  const [editFurnishing, setEditFurnishing] = useState('');
  const [editBedsTotal, setEditBedsTotal] = useState('');
  const [editBedsAvail, setEditBedsAvail] = useState('');
  const [editCall, setEditCall] = useState(true);
  const [editWa, setEditWa] = useState(true);
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Inline remove confirmation (zero window.confirm)
  const [removeTarget, setRemoveTarget] = useState<OwnedListing | null>(null);

  const openEditor = useCallback((item: OwnedListing) => {
    setAnswers(item.attributes?.answers||{});setEditing(item);
    setEditTitle(item.title);
    setEditDesc(item.description || '');
    setEditPrice(String(Math.round(Number(item.price_minor || 0) / 100)));
    setEditNegotiable(Boolean(item.negotiable));
    setEditDeposit(item.deposit_text || '');
    setEditDistrict(item.district_id);
    setEditLocation(item.public_location_label || '');
    setEditBedrooms(item.bedrooms !== null && item.bedrooms !== undefined ? String(item.bedrooms) : '');
    setEditBathrooms(item.bathrooms !== null && item.bathrooms !== undefined ? String(item.bathrooms) : '');
    setEditParking(item.parking_spots !== null && item.parking_spots !== undefined ? String(item.parking_spots) : '');
    setEditLand(item.land_perches !== null && item.land_perches !== undefined ? String(item.land_perches) : '');
    setEditSqft(item.floor_area_sqft !== null && item.floor_area_sqft !== undefined ? String(item.floor_area_sqft) : '');
    setEditFurnishing(item.furnishing || '');
    setEditBedsTotal(item.beds_total !== null && item.beds_total !== undefined ? String(item.beds_total) : '');
    setEditBedsAvail(item.beds_available !== null && item.beds_available !== undefined ? String(item.beds_available) : '');
    setEditCall(item.allow_call !== false);
    setEditWa(item.allow_whatsapp !== false);
    setEditError(null);
  }, []);

  const getAuthHeaders = useCallback(
    (extra?: Record<string, string>): Record<string, string> => ({
      ...(extra || {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    }),
    [accessToken]
  );

  const loadListings = useCallback(async () => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let res = await fetch('/api/v1/my-listings', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: getAuthHeaders(),
      });
      if (res.status === 401) {
        // Attempt silent token refresh once before failing.
        const refRes = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          headers: { 'X-Requested-With': 'PropertyBook' },
          credentials: 'same-origin',
        });
        if (refRes.ok) {
          const refData = await refRes.json().catch(() => ({}));
          if (refData?.user) {
            setSession(refData.user, refData.access_token);
            res = await fetch('/api/v1/my-listings', {
              cache: 'no-store',
              credentials: 'same-origin',

            });
          }
        }
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setItems([]);
        setError('Your session expired. Please sign in again to view your listings.');
        return;
      }
      if (!res.ok) throw new Error(data.message || data.error || 'Could not load your listings');
      const rows = (data.items || []) as OwnedListing[];
      setItems(rows);
      if (Array.isArray(data.districts) && data.districts.length > 0) {
        setDistricts(data.districts);
      }
      const editId = searchParams.get('edit');
      if (editId) {
        const hit = rows.find((r) => r.id === editId);
        if (hit && hit.status !== 'suspended') {
          openEditor(hit);
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [user, searchParams, openEditor, getAuthHeaders, setSession]);

  useEffect(() => {
    if (!authLoading) void loadListings();
  }, [authLoading, loadListings]);

  const runAction = async (
    item: OwnedListing,
    action: 'request_verification' | 'pause' | 'resume' | 'mark_sold_rented' | 'submit_for_review' | 'reconfirm',
    successMsg: string
  ) => {
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/v1/my-listings/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' }),
        credentials: 'same-origin',
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.message || 'Could not update listing');
        return;
      }
      showToast(data.message || successMsg);
      void loadListings();
    } catch {
      showToast('Network error. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    setBusyId(removeTarget.id);
    try {
      const res = await fetch(`/api/v1/my-listings/${encodeURIComponent(removeTarget.id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders({ 'X-Requested-With': 'PropertyBook' }),
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.message || 'Could not remove listing');
        return;
      }
      setRemoveTarget(null);
      showToast('Listing removed');
      void loadListings();
    } catch {
      showToast('Network error. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const saveEdit = async (e: React.FormEvent, submitForReview = false) => {
    e.preventDefault();
    if (!editing) return;
    setEditError(null);
    if (editTitle.trim().length < 5) {
      setEditError('Title must be at least 5 characters.');
      return;
    }
    const numericPrice = Number(editPrice.replaceAll(',',''));
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setEditError('Enter a valid price in LKR.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/my-listings/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json', 'X-Requested-With': 'PropertyBook' }),
        credentials: 'same-origin',
        body: JSON.stringify({
          action: 'save_edit',
          title: editTitle.trim(),
          description: editDesc.trim(),
          price_rupees: numericPrice,answers,
          negotiable: editNegotiable,
          deposit_text: editDeposit.trim() || null,
          district_id: editDistrict,
          public_location_label: editLocation.trim(),
          bedrooms: editBedrooms === '' ? null : Number(editBedrooms),
          bathrooms: editBathrooms === '' ? null : Number(editBathrooms),
          parking_spots: editParking === '' ? null : Number(editParking),
          land_perches: editLand === '' ? null : Number(editLand),
          floor_area_sqft: editSqft === '' ? null : Number(editSqft),
          furnishing: editFurnishing || null,
          allow_call: editCall,
          allow_whatsapp: editWa,
          ...(editing.listing_type === 'sharing'
            ? {
                beds_total: editBedsTotal === '' ? null : Number(editBedsTotal),
                beds_available: editBedsAvail === '' ? null : Number(editBedsAvail),
              }
            : {}),
          submit_for_review: submitForReview,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditError(data.message || 'Could not save changes.');
        return;
      }
      setEditing(null);
      showToast(data.message || 'Listing updated');
      void loadListings();
    } catch {
      setEditError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const visibleItems = filter === 'all' ? items : items.filter((i) => i.status === filter);

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <TopBar />
      <main className="pb-narrow page-pad pb-mobile-pad col gap-4">
        {user?.phone_e164==="0000000000"&&<p className="notice notice-info"><LocalLabel text="Test workspace. Save up to three drafts and try submission here. Only you can see them. They disappear on logout, restart or after 30 minutes."/></p>}
        <div className="row between wrap gap-2">
          <div className="col">
            <h1 className="lg bold"><LocalLabel text={"My listings"}/></h1>
            <span className="xs muted">Edit details, update availability, pause, or remove your posted properties.</span>
          </div>
          <Link href="/post" className="btn btn-primary btn-sm">+ Post property</Link>
        </div>

        {authLoading ? (
          <div className="card pad sm muted"><LocalLabel text={"Checking your session..."}/></div>
        ) : !user ? (
          <div className="card pad col gap-3">
            <span className="md bold">Log in to manage your posts</span>
            <p className="sm muted">Sign in with your Sri Lankan mobile number to view, edit, pause, or remove your posted properties.</p>
            <Link href="/auth?next=/my-listings" className="btn btn-primary btn-block"><LocalLabel text={"Log in"}/></Link>
          </div>
        ) : (
          <>
            <div className="chip-scroll">
              {[
                { id: 'all', label: `All (${items.length})` },
                { id: 'active', label: 'Active' },
                { id: 'pending_review', label: 'Pending' },
                { id: 'draft', label: 'Draft' },
                { id: 'paused', label: 'Paused' },
                { id: 'rejected', label: 'Rejected' },
                { id: 'sold_rented', label: 'Sold/Rented' },
              ].map((c) => (
                <button key={c.id} type="button" className={`chip ${filter === c.id ? 'on' : ''}`} onClick={() => setFilter(c.id)}>
                  {c.label}
                </button>
              ))}
            </div>

            {error && (
              <div className="notice notice-danger row between wrap gap-2">
                <span>{error}</span>
                {error.toLowerCase().includes('session expired') && (
                  <Link href="/auth?next=/my-listings" className="btn btn-sm btn-primary">Sign in again</Link>
                )}
              </div>
            )}

            {loading ? (
              <div className="card pad sm muted">Loading your listings...</div>
            ) : visibleItems.length === 0 ? (
              <div className="card empty">
                <span className="md bold">No listings here yet</span>
                <p className="sm muted">Create your first listing and manage it anytime from this page.</p>
                <Link href="/post" className="btn btn-primary btn-sm"><LocalLabel text={"Post a property"}/></Link>
              </div>
            ) : (
              <div className="col gap-3">
                {visibleItems.map((item) => {
                  const busy = busyId === item.id;
                  return (
                    <div key={item.id} className="card pad col gap-3">
                      <div className="row between wrap gap-2">
                        <div className="row gap-2 wrap">
                          <span className={`tag ${statusTagClass(item.status)}`}>{statusLabel(item.status)}</span>
                          <span className="tag tag-type">{item.listing_type.toUpperCase()}</span>
                          {item.property_verified && (
                            <span className="badge badge-prop">
                              <IconShieldCheck size={12} /> Verified
                            </span>
                          )}
                        </div>
                        <span className="xs muted">{item.public_code}</span>
                      </div>

                      <div className="col gap-1">
                        <span className="md bold">{item.title}</span>
                        <span className="price">{formatLkrPrice(item.price_minor)}</span>
                        <span className="xs muted">
                          {item.public_location_label} · {item.district_id}
                          {item.listing_type === 'sharing' && item.beds_total !== null
                            ? ` · ${item.beds_available ?? 0}/${item.beds_total} beds left`
                            : ''}
                        </span>
                      </div>

                      {item.status==='active'&&<p className="sm">{item.views??0} listing views{item.expires_at?' · Expires '+new Date(item.expires_at).toLocaleDateString('en-GB',{timeZone:'Asia/Colombo'}):''}</p>}
                      {item.status==='active'&&!item.property_verified&&<details className="card pad"><summary>Property verification · {item.verification?.status?.replaceAll('_',' ')||'Optional'}</summary>
                        <p>Staff will arrange an external check. Do not upload personal documents or ID photos.</p>
                        {item.verification?.decision_reason&&<p>{item.verification.decision_reason}</p>}
                        {!['pending','under_review'].includes(item.verification?.status||'')&&<button type="button" className="btn" disabled={busy||item.edit_pending} onClick={()=>runAction(item,'request_verification','Verification requested')}><LocalLabel text={"Request property verification"}/></button>}
                      </details>}
                      {item.status==='active'&&!item.edit_pending&&!!item.mediaCount&&<ReplacePhoto id={item.id} count={item.mediaCount} reload={loadListings}/>}
                      {item.edit_pending&&<p role="status">Changes awaiting review. Your approved version is still live.</p>}
                      {item.edit_note&&<p>Changes requested: {item.edit_note}. Your approved version is still live.</p>}
                      {item.status === 'rejected' && item.rejection_reason && (
                        <div className="notice notice-danger">
                          <span><strong>Needs update:</strong> {item.rejection_reason}</span>
                        </div>
                      )}

                      {['draft','expired','rejected'].includes(item.status)&&<PhotoManager id={item.id} initial={item.mediaCount}/>}
                      <div className="row gap-2 wrap">
                        {item.status !== 'suspended' && (
                          <button type="button" className="btn btn-sm btn-primary" disabled={busy||item.edit_pending} onClick={() => openEditor({...item,...item.edit_values})}>
                            <LocalLabel text={"Edit post"}/>
                          </button>
                        )}
                        {item.status === 'active' && (
                          <>
                            <Link href={`/listings/${item.slug}`} className="btn btn-sm"><LocalLabel text={"View live"}/></Link>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={busy}
                              onClick={() => runAction(item, 'reconfirm', 'Confirmed still available')}
                            >
                              <IconCheck size={14} /> Still available
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={busy}
                              onClick={() => runAction(item, 'pause', 'Listing paused')}
                            >
                              <LocalLabel text={"Pause"}/>
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={busy}
                              onClick={() => runAction(item, 'mark_sold_rented', 'Marked sold/rented')}
                            >
                              <LocalLabel text={"Mark sold/rented"}/>
                            </button>
                          </>
                        )}
                        {item.status === 'pending_review' && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={busy}
                            onClick={() => runAction(item, 'pause', 'Listing paused')}
                          >
                            <LocalLabel text={"Pause"}/>
                          </button>
                        )}
                        {item.status === 'paused' && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={busy}
                            onClick={() => runAction(item, 'resume', 'Sent for review')}
                          >
                            <LocalLabel text={"Resume"}/>
                          </button>
                        )}
                        {['draft', 'rejected', 'expired'].includes(item.status) && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={busy}
                            onClick={() => runAction(item, 'submit_for_review', user?.phone_e164==='0000000000'?'Test submission saved privately':'Submitted for review')}
                          >
                            Submit for review
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          disabled={busy}
                          onClick={() => setRemoveTarget(item)}
                        >
                          <LocalLabel text={"Remove"}/>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      {/* Edit Listing Sheet */}
      {editing && (
        <div className="scrim" role="presentation" onClick={() => setEditing(null)}>
          <form
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-listing-title"
            style={{ maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => saveEdit(e, false)}
          >
            <div className="handle" />
            <div className="row between">
              <h2 className="section-title" id="edit-listing-title">Edit listing ({editing.public_code})</h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setEditing(null)}>
                <IconClose size={20} />
              </button>
            </div>

            {editing.status === 'active' && (
              <div className="notice notice-info">
                <span>Changing title, description, price, district, or area on an active post sends it back for quick admin review.</span>
              </div>
            )}

            <label className="col gap-1">
              <span className="field-label">Title</span>
              <input className="input" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={140} required />
            </label>

            <div className="row gap-3">
              <label className="col gap-1 grow">
                <span className="field-label">Price (LKR)</span>
                <input className="input" inputMode="numeric" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} required />
              </label>
              {editing.listing_type!=='buy'&&<label className="col gap-1 grow">
                <span className="field-label">Deposit / advance</span>
                <input className="input" value={editDeposit} onChange={(e) => setEditDeposit(e.target.value)} placeholder="e.g. 2 months" />
              </label>}
            </div>

            <label className="check">
              <input type="checkbox" checked={editNegotiable} onChange={(e) => setEditNegotiable(e.target.checked)} className="sr-only" />
              <span className={`check-box ${editNegotiable ? 'on' : ''}`}>{editNegotiable && <IconCheck size={12} />}</span>
              <span className="sm">Price is negotiable</span>
            </label>

            <div className="row gap-3">
              <label className="col gap-1 grow">
                <span className="field-label">District</span>
                <select className="field" value={editDistrict} onChange={(e) => setEditDistrict(e.target.value)}>
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>{d.name_en}</option>
                  ))}
                </select>
              </label>
              <label className="col gap-1 grow">
                <span className="field-label">Public area / town</span>
                <input className="input" value={editLocation} onChange={(e) => setEditLocation(e.target.value)} required />
              </label>
            </div>

            <label className="col gap-1">
              <span className="field-label">Description</span>
              <textarea className="textarea" rows={4} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} maxLength={4000} />
            </label>

            {editing.listing_type === 'sharing' ? (
              <div className="row gap-3">
                <label className="col gap-1 grow">
                  <span className="field-label">Total beds</span>
                  <input className="input" type="number" min={1} value={editBedsTotal} onChange={(e) => setEditBedsTotal(e.target.value)} />
                </label>
                <label className="col gap-1 grow">
                  <span className="field-label">Beds available now</span>
                  <input className="input" type="number" min={0} value={editBedsAvail} onChange={(e) => setEditBedsAvail(e.target.value)} />
                </label>
                <label className="col gap-1 grow">Bathrooms<input className="input" type="number" min={1} required={['house','room','annex','apartment'].includes(editing.category_id)} value={editBathrooms} onChange={e=>setEditBathrooms(e.target.value)}/></label>
              </div>
            ) : (
              <div className="row gap-2 wrap">
                {fieldsFor(editing.category_id).includes('bedrooms') && (<label className="col gap-1 grow" style={{ minWidth: 90 }}>
                  <span className="field-label">Bedrooms</span>
                  <input className="input" type="number" min={1} required value={editBedrooms} onChange={(e) => setEditBedrooms(e.target.value)} />
                </label>)}
                {fieldsFor(editing.category_id).includes('bathrooms') && (<label className="col gap-1 grow" style={{ minWidth: 90 }}>
                  <span className="field-label">Bathrooms</span>
                  <input className="input" type="number" min={0} value={editBathrooms} onChange={(e) => setEditBathrooms(e.target.value)} />
                </label>)}
                {fieldsFor(editing.category_id).includes('parking_spots') && (<label className="col gap-1 grow" style={{ minWidth: 90 }}>
                  <span className="field-label">Parking</span>
                  <input className="input" type="number" min={0} value={editParking} onChange={(e) => setEditParking(e.target.value)} />
                </label>)}
              </div>
            )}

            <div className="row gap-2 wrap">
              {fieldsFor(editing.category_id).includes('land_perches') && (<label className="col gap-1 grow" style={{ minWidth: 110 }}>
                <span className="field-label">Land (perches)</span>
                <input className="input" type="number" step="0.01" min={editing.category_id==='land'?0.01:0} required={editing.category_id==='land'} value={editLand} onChange={(e) => setEditLand(e.target.value)} />
              </label>)}
              {fieldsFor(editing.category_id).includes('floor_area_sqft') && (<label className="col gap-1 grow" style={{ minWidth: 110 }}>
                <span className="field-label">Floor area (sq ft)</span>
                <input className="input" type="number" min={editing.category_id==='commercial'?1:0} required={editing.category_id==='commercial'} value={editSqft} onChange={(e) => setEditSqft(e.target.value)} />
              </label>)}
              {editing.furnishing && (<label className="col gap-1 grow" style={{ minWidth: 120 }}>
                <span className="field-label">Furnishing</span>
                <select className="field" value={editFurnishing} onChange={(e) => setEditFurnishing(e.target.value)}>
                  <option value="">Not set</option>
                  <option value="unfurnished">Unfurnished</option>
                  <option value="semi_furnished">Semi-furnished</option>
                  <option value="furnished">Furnished</option>
                </select>
              </label>)}
            </div>

            <div className="row gap-4">
              <label className="check">
                <input type="checkbox" checked={editCall} onChange={(e) => setEditCall(e.target.checked)} className="sr-only" />
                <span className={`check-box ${editCall ? 'on' : ''}`}>{editCall && <IconCheck size={12} />}</span>
                <span className="sm">Allow calls</span>
              </label>
              <label className="check">
                <input type="checkbox" checked={editWa} onChange={(e) => setEditWa(e.target.checked)} className="sr-only" />
                <span className={`check-box ${editWa ? 'on' : ''}`}>{editWa && <IconCheck size={12} />}</span>
                <span className="sm">Allow WhatsApp</span>
              </label>
            </div>

            <Terms type={editing.listing_type} category={editing.category_id} rule={formRule(forms?.rules||{},editing.listing_type,editing.category_id,answers)} values={answers} set={setAnswers} price={+editPrice} area={+editLand}/>
            {editError && <div className="notice notice-danger" role="alert">{editError}</div>}

            <div className="row gap-2">
              <button type="submit" className="btn btn-primary grow" disabled={saving}>
                {saving ? 'Saving...' : <LocalLabel text={"Save changes"}/>}
              </button>
              {['draft', 'rejected', 'expired'].includes(editing.status) && (
                <button
                  type="button"
                  className="btn grow"
                  disabled={saving}
                  onClick={(e) => saveEdit(e, true)}
                >
                  Save &amp; submit
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Remove confirmation sheet */}
      {removeTarget && (
        <div className="scrim" role="presentation" onClick={() => setRemoveTarget(null)}>
          <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="handle" />
            <h2 className="section-title">Remove listing?</h2>
            <p className="sm muted">
              &ldquo;{removeTarget.title}&rdquo; ({removeTarget.public_code}) will be removed from public listings and your active list.
            </p>
            <div className="row gap-2">
              <button type="button" className="btn grow" onClick={() => setRemoveTarget(null)}><LocalLabel text={"Cancel"}/></button>
              <button type="button" className="btn btn-danger-solid grow" disabled={busyId === removeTarget.id} onClick={confirmRemove}>
                {busyId === removeTarget.id ? 'Removing...' : 'Remove listing'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
