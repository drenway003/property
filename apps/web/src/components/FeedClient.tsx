'use client';
import {LocalLabel} from '@/components/LocalLabel';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { ListingType, PropertyCategory, PublicConfig, PublicListing } from '@property-book/contracts';
import { useAppState } from './AppState';
import { BottomNav, TopBar } from './TopBar';
import { PropertyCard } from './PropertyCard';
import {
  IconBed,
  IconBuilding,
  IconCheck,
  IconClose,
  IconGrid,
  IconImage,
  IconLand,
  IconSliders,
  IconStore,
} from './Icons';

interface FeedClientProps {
  initialListings: PublicListing[];
  config: PublicConfig;
  dbError: string | null;
  initialType?: ListingType;
  initialCategory?: PropertyCategory;
  initialDistrict?: string;
}

export function FeedClient({
  initialListings,
  config,
  dbError,
  initialType = 'all',
  initialCategory = 'all_types',
  initialDistrict = 'all',
}: FeedClientProps) {
  const { t } = useAppState();
  const [listingType, setListingType] = useState<ListingType>(initialType);
  const [category, setCategory] = useState<PropertyCategory>(initialCategory);
  const [district, setDistrict] = useState<string>(initialDistrict);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minBeds, setMinBeds] = useState<number>(0);
  const [amenities,setAmenities]=useState<Record<string,string>>({});
  const facets=useMemo(()=>{
    const keys=['Property subtype','Water supply','Water bill','Electricity connection','Electricity bill','Internet bill','Parking arrangement','Parking cover','Furnishing level','Air conditioning','Lift','Kitchen','Attached bathroom','Meals included','Pets allowed','Backup power','Sharing price basis'];
    return keys.map(key=>({key,options:Array.from(new Set(initialListings.map(l=>l.attributes?.summary?.[key]).filter((v):v is string=>!!v))).sort()})).filter(f=>f.options.length);
  },[initialListings]);
  const [parking, setParking] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [recent7d, setRecent7d] = useState(false);
  const [sort, setSort] = useState<'newest' | 'price_asc' | 'price_desc' | 'confirmed'>('newest');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const activeFilterCount =
    (district !== 'all' ? 1 : 0) +
    (minPrice ? 1 : 0) +
    (maxPrice ? 1 : 0) +
    (minBeds > 0 ? 1 : 0) +
    Object.values(amenities).filter(Boolean).length + (parking ? 1 : 0) +
    (verifiedOnly ? 1 : 0) +
    (recent7d ? 1 : 0);

  const filtered = useMemo(() => {
    let out = [...initialListings];
    if (listingType !== 'all') out = out.filter((l) => l.listing_type === listingType);
    if (category !== 'all_types' && category !== 'all_rooms') {
      out = out.filter((l) => l.category_id === category);
    }
    if (district !== 'all') out = out.filter((l) => l.district_id === district);
    if (minPrice) out = out.filter((l) => l.price_minor >= Number(minPrice) * 100);
    if (maxPrice) out = out.filter((l) => l.price_minor <= Number(maxPrice) * 100);
    if (minBeds > 0) out = out.filter((l) => (l.bedrooms ?? 0) >= minBeds);
    for(const [key,value] of Object.entries(amenities))if(value)out=out.filter(l=>l.attributes?.summary?.[key]===value);
    if (parking) out = out.filter((l) => (l.parking_spots ?? 0) >= 1);
    if (verifiedOnly) out = out.filter((l) => l.property_verified);
    if (recent7d) {
      const cutoff = Date.now() - 7 * 86400_000;
      out = out.filter((l) => new Date(l.created_at).getTime() >= cutoff);
    }
    if (sort === 'price_asc') out.sort((a, b) => a.price_minor - b.price_minor);
    else if (sort === 'price_desc') out.sort((a, b) => b.price_minor - a.price_minor);
    else if (sort === 'confirmed') out.sort((a, b) => new Date(b.confirmed_at).getTime() - new Date(a.confirmed_at).getTime());
    else out.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return out;
  }, [initialListings, listingType, category, district, minPrice, maxPrice, minBeds, amenities, parking, verifiedOnly, recent7d, sort]);

  const clearAll = () => {
    setListingType('all');
    setCategory('all_types');
    setDistrict('all');
    setMinPrice('');
    setMaxPrice('');
    setMinBeds(0);
    setAmenities({});setParking(false);
    setVerifiedOnly(false);
    setRecent7d(false);
  };

  const handleTypeSelect = (next: ListingType) => {
    setListingType(next);
    setCategory(next === 'sharing' ? 'all_rooms' : 'all_types');
  };

  const categoryChips: Array<{ id: PropertyCategory; label: string; icon: React.ReactNode }> =
    listingType === 'sharing'
      ? [
          { id: 'all_rooms', label: t.catAllRooms, icon: <IconGrid size={18} /> },
          { id: 'bed_space', label: t.catBedSpace, icon: <IconBed size={18} /> },
          { id: 'private_room', label: t.catPrivateRoom, icon: <IconBed size={18} /> },
          { id: 'boarding_house', label: t.catBoardingHouse, icon: <IconBuilding size={18} /> },
        ]
      : [
          { id: 'all_types', label: t.catAllTypes, icon: <IconGrid size={18} /> },
          { id: 'house', label: t.catHouse, icon: <IconCheck size={14} /> },
          { id: 'apartment', label: t.catApartment, icon: <IconBuilding size={18} /> },
          { id: 'land', label: t.catLand, icon: <IconLand size={18} /> },
          { id: 'room', label: t.catRoom, icon: <IconBed size={18} /> },
          { id: 'commercial', label: t.catCommercial, icon: <IconStore size={18} /> },
          { id: 'annex', label: t.catAnnex, icon: <IconBuilding size={18} /> },
        ];

  for(const l of initialListings){
    if((listingType==='all'||listingType===l.listing_type)&&!categoryChips.some(c=>c.id===l.category_id))categoryChips.push({id:l.category_id as PropertyCategory,label:l.category_id==='bed_space'?t.catBedSpace:l.category_id.replaceAll('_',' '),icon:<IconGrid size={18}/>});
  }
  const filterControls = (
    <>
      <div className="row between">
        <h2 className="md bold">{t.filters}</h2>
        <button
          type="button"
          className="xs bold"
          style={{ color: 'var(--c-primary)', background: 'none', border: 0, cursor: 'pointer', padding: 4 }}
          onClick={clearAll}
        >
          {t.clearAll}
        </button>
      </div>

      {!!facets.length&&<details className="col gap-2"><summary className="bold"><LocalLabel text={"Facilities and utilities"}/></summary>
      {facets.map(({key,options})=><label key={key}>{key}<select className="field" value={amenities[key]||''} onChange={e=>setAmenities({...amenities,[key]:e.target.value})}><option value="">Any</option>{options.map(v=><option key={v}>{v}</option>)}</select></label>)}</details>}
      <div className="col gap-1">
        <label htmlFor="flt-district" className="field-label">
          District
        </label>
        <select
          id="flt-district"
          className="field"
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
        >
          <option value="all">All launch districts</option>
          {config.launch_districts
            .filter((d) => d.enabled)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name_en}
              </option>
            ))}
        </select>
      </div>

      <div className="col gap-1">
        <span className="field-label">Price (Rs.)</span>
        <div className="row gap-2">
          <input
            type="number"
            className="field grow"
            placeholder="Min"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
          />
          <input
            type="number"
            className="field grow"
            placeholder="Max"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
          />
        </div>
      </div>

      <div className="col gap-2">
        <span className="field-label">Bedrooms</span>
        <div className="row gap-2 wrap">
          {[0, 1, 2, 3].map((b) => (
            <button
              key={b}
              type="button"
              className={`chip ${minBeds === b ? 'on' : ''}`}
              onClick={() => setMinBeds(b)}
            >
              {b === 0 ? 'Any' : b === 3 ? '3+' : b}
            </button>
          ))}
        </div>
      </div>

      <div className="col gap-1">
        <label className="check">
          <input
            type="checkbox"
            checked={parking}
            onChange={(e) => setParking(e.target.checked)}
            className="sr-only"
          />
          <span className={`check-box ${parking ? 'on' : ''}`}>{parking && <IconCheck size={12} />}</span>
          Parking
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={verifiedOnly}
            onChange={(e) => setVerifiedOnly(e.target.checked)}
            className="sr-only"
          />
          <span className={`check-box ${verifiedOnly ? 'on' : ''}`}>{verifiedOnly && <IconCheck size={12} />}</span>
          <LocalLabel text={"Verified properties only"}/>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={recent7d}
            onChange={(e) => setRecent7d(e.target.checked)}
            className="sr-only"
          />
          <span className={`check-box ${recent7d ? 'on' : ''}`}>{recent7d && <IconCheck size={12} />}</span>
          Posted in the last 7 days
        </label>
      </div>

      <div className="col gap-1">
        <label htmlFor="flt-sort" className="field-label">
          <LocalLabel text={"Sort by"}/>
        </label>
        <select
          id="flt-sort"
          className="field"
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
        >
          <option value="newest"><LocalLabel text={"Newest first"}/></option>
          <option value="confirmed">Recently confirmed</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
        </select>
      </div>

      <button
        type="button"
        className="btn btn-primary btn-block"
        onClick={() => setFiltersOpen(false)}
      >
        Show {filtered.length} {filtered.length === 1 ? 'property' : 'properties'}
      </button>
    </>
  );

  const segmentedAndChips = (
    <>
      <div className="seg" role="group" aria-label="Listing type">
        {([
          ['all', t.typeAll],
          ['rent', t.typeRent],
          ['buy', t.typeBuy],
          ['lease', t.typeLease],
          ['sharing', t.typeSharing],
        ] as Array<[ListingType, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`seg-item ${listingType === id ? 'on' : ''}`}
            aria-pressed={listingType === id}
            onClick={() => handleTypeSelect(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="chip-scroll" role="group" aria-label={listingType === 'sharing' ? 'Room type' : 'Property type'}>
        <button
          type="button"
          className="chip chip-lg pb-mobile-inline-flex"
          style={{ width: 40, padding: 0, justifyContent: 'center', position: 'relative', flex: 'none' }}
          aria-label={`More filters, ${activeFilterCount} active`}
          onClick={() => setFiltersOpen(true)}
        >
          <IconSliders size={20} />
          {activeFilterCount > 0 && <span className="count">{activeFilterCount}</span>}
        </button>
        {categoryChips.map((chip) => {
          const isOn = category === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              className={`chip chip-lg ${isOn ? 'on' : ''}`}
              aria-pressed={isOn}
              onClick={() => setCategory(chip.id)}
            >
              {isOn && chip.id !== 'all_types' && chip.id !== 'all_rooms' ? <IconCheck size={14} /> : chip.icon}
              {chip.label}
            </button>
          );
        })}
      </div>
    </>
  );

  return (
    <div className="col" style={{ minHeight: '100vh' }}>
      <TopBar />

      {/* Mobile sticky 2-row filter (matches approved screen 01 & 03) */}
      <div className="pb-mobile-sticky-filters pb-mobile-only" style={{ display: undefined }}>
        {segmentedAndChips}
      </div>

      {/* Main responsive 3-column desktop / 1-column mobile layout (matches approved screen 06) */}
      <div className="pb-desktop-layout pb-mobile-pad">
        {/* Desktop left filter sidebar */}
        <aside className="card pad col gap-4 pb-desktop-only pb-sidebar-left" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          {filterControls}
        </aside>

        {/* Center feed */}
        <main className="pb-feed-col">
          {/* Composer bar */}
          <div className="card pb-card-margin" style={{ padding: '10px 16px' }}>
            <Link href="/post" className="row gap-3">
              <div className="avatar">You</div>
              <div className="composer grow">{t.composerPrompt}</div>
              <span className="icon-btn" style={{ color: 'var(--c-primary)' }} aria-label="Add photos">
                <IconImage size={22} />
              </span>
            </Link>
          </div>

          {/* Desktop 2-row filter card */}
          <div className="card pad col gap-3 pb-desktop-only" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            {segmentedAndChips}
          </div>

          {dbError && (
            <div className="pb-card-margin">
              <div className="notice notice-danger">
                <span>
                  <strong>Database error:</strong> {dbError}.{' '}
                  {/fetch failed|enotfound|econnrefused|etimedout/i.test(dbError) ? (
                    <>Check that <code>SUPABASE_URL</code> is reachable (no quotes, spaces, or trailing slash) and outbound HTTPS to Supabase is allowed.</>
                  ) : (
                    <>Run <code>db/seeds/0003_grants_and_all_demo_data.sql</code> in Supabase SQL Editor to grant role access and load data.</>
                  )}
                </span>
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="card pb-card-margin empty">
              <div className="empty-icon">
                <IconGrid size={28} />
              </div>
              <h2 className="md bold">{t.noResultsTitle}</h2>
              <p className="sm muted">{t.noResultsBody}</p>
              <button type="button" className="btn btn-primary" onClick={clearAll}>
                {t.resetFilters}
              </button>
            </div>
          ) : (
            filtered.map((listing) => <PropertyCard key={listing.id} listing={listing} />)
          )}
        </main>

        {/* Desktop right sidebar (NO paid Featured slot in Free Mode!) */}
        <aside className="col gap-4 pb-desktop-only pb-sidebar-right" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div className="card pad col gap-3">
            <h2 className="md bold">{t.popularLocations}</h2>
            {config.launch_districts
              .filter((d) => d.enabled)
              .map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="row between sm"
                  style={{ background: 'none', border: 0, padding: '4px 0', cursor: 'pointer', color: 'var(--c-text)' }}
                  onClick={() => setDistrict(d.id)}
                >
                  <span>{d.name_en}</span>
                  <span className="xs bold" style={{ color: 'var(--c-primary)' }}>
                    View
                  </span>
                </button>
              ))}
            <Link href="/explore" className="btn btn-sm btn-block" style={{ marginTop: 4 }}>
              Open map search
            </Link>
          </div>

          <div className="card pad col gap-3">
            <h2 className="md bold">{t.safetyTitle}</h2>
            <p className="sm muted">{t.safetyBody}</p>
            <Link href="/safety" className="sm bold" style={{ color: 'var(--c-primary)' }}>
              {t.readTips}
            </Link>
          </div>

          <div className="card pad col gap-2">
            <h2 className="md bold">Privacy &amp; tools</h2>
            <Link href="/search" className="sm" style={{ color: 'var(--c-primary)' }}>
              Smart search (EN / සි / த)
            </Link>
            <Link href="/account/delete" className="sm muted">
              Account deletion request
            </Link>
            <Link href="/privacy" className="sm muted">
              <LocalLabel text={"Privacy & data retention"}/>
            </Link>
          </div>
        </aside>
      </div>

      {/* Mobile More Filters bottom sheet */}
      {filtersOpen && (
        <div className="scrim" role="dialog" aria-modal="true" aria-label="More filters" onClick={() => setFiltersOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="handle" />
            <div className="row between">
              <span className="bold md">{t.filters}</span>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setFiltersOpen(false)}>
                <IconClose size={20} />
              </button>
            </div>
            <div className="col gap-4">{filterControls}</div>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
