'use client';
import {LocalLabel} from '@/components/LocalLabel';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { parseSmartSearch, type PublicListing } from '@property-book/contracts';
import { useAppState } from './AppState';
import { IconBack, IconClose, IconMic, IconSearch } from './Icons';

const EXAMPLES = [
  '3 bedroom house Kandy under 50k',
  'room for girls near Peradeniya university',
  '15 perch land Nugegoda for sale',
  'කොළඹ මහල් නිවාස 2 bedroom',
  'கொழும்பு வீடு வாடகை',
];

export function SmartSearchClient({ listings }: { listings: PublicListing[] }) {
  const { t, locale, setLocale } = useAppState();
  const [query, setQuery] = useState('3 bedroom house Kandy under 50k');
  const [removedKeys, setRemovedKeys] = useState<string[]>([]);

  const parsed = useMemo(() => parseSmartSearch(query), [query]);
  const activeChips = parsed.chips.filter((c) => !removedKeys.includes(c.key));

  const matched = useMemo(() => {
    let out = [...listings];
    if (parsed.listingType && !removedKeys.includes('listing_type')) {
      out = out.filter((l) => l.listing_type === parsed.listingType);
    }
    if (parsed.category && !removedKeys.includes('category')) {
      out = out.filter((l) => l.category_id === parsed.category);
    }
    if (parsed.district && !removedKeys.includes('location')) {
      out = out.filter((l) => l.district_id === parsed.district);
    }
    if (parsed.bedrooms && !removedKeys.includes('bedrooms')) {
      out = out.filter((l) => (l.bedrooms ?? 0) >= parsed.bedrooms!);
    }
    if (parsed.maxPriceMinor && !removedKeys.includes('max_price')) {
      out = out.filter((l) => l.price_minor <= parsed.maxPriceMinor!);
    }
    return out;
  }, [listings, parsed, removedKeys]);

  const applyExample = (ex: string) => {
    setQuery(ex);
    setRemovedKeys([]);
  };

  const resultsHref = `/?${new URLSearchParams({
    ...(parsed.listingType && !removedKeys.includes('listing_type') ? { type: parsed.listingType } : {}),
    ...(parsed.category && !removedKeys.includes('category') ? { category: parsed.category } : {}),
    ...(parsed.district && !removedKeys.includes('location') ? { district: parsed.district } : {}),
  }).toString()}`;

  return (
    <div className="col" style={{ minHeight: '100vh', background: 'var(--c-bg)' }}>
      <header className="topbar" style={{ gap: 8 }}>
        <Link href="/" className="icon-btn" aria-label="Back" style={{ marginLeft: -8 }}>
          <IconBack size={22} />
        </Link>
        <div
          className="row gap-2 grow"
          style={{
            height: 44,
            padding: '0 4px 0 16px',
            background: 'var(--c-surface)',
            border: '2px solid var(--c-primary)',
            borderRadius: 999,
            maxWidth: 640,
          }}
        >
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setRemovedKeys([]);
            }}
            placeholder={t.searchPlaceholder}
            className="grow sm"
            style={{ border: 0, outline: 'none', background: 'transparent', color: 'var(--c-text)' }}
          />
          <button
            type="button"
            className="icon-btn"
            aria-label="Voice search (coming later)"
            title="Voice search optional in later phase"
            style={{ width: 36, height: 36, color: 'var(--c-primary)' }}
          >
            <IconMic size={20} />
          </button>
        </div>
      </header>

      <main className="pb-narrow page-pad">
        <div className="card pad col gap-3">
          <div className="row between">
            <h1 className="md bold">{t.weUnderstood}</h1>
            <span className="xs muted"><LocalLabel text={"Tap a filter to remove it"}/></span>
          </div>
          <div className="row gap-2 wrap">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                className="chip chip-lg on"
                onClick={() => setRemovedKeys((prev) => [...prev, chip.key])}
              >
                <LocalLabel text={chip.label}/>
                <IconClose size={14} />
              </button>
            ))}
            {!parsed.listingType && (
              <Link href="/?type=rent" className="chip chip-lg" style={{ borderStyle: 'dashed' }}>
                + Rent or buy?
              </Link>
            )}
          </div>
          <Link href={resultsHref} className="btn btn-primary btn-block">
            Show {matched.length} {matched.length === 1 ? 'property' : 'properties'}
          </Link>
        </div>

        <div className="col gap-2">
          <span className="field-label"><LocalLabel text={"Search language"}/></span>
          <div className="row gap-2 wrap">
            <button type="button" className={`chip chip-lg ${locale === 'si' ? 'on' : ''}`} onClick={() => setLocale('si')}>
              සිංහල
            </button>
            <button type="button" className={`chip chip-lg ${locale === 'ta' ? 'on' : ''}`} onClick={() => setLocale('ta')}>
              தமிழ்
            </button>
            <button type="button" className={`chip chip-lg ${locale === 'en' ? 'on' : ''}`} onClick={() => setLocale('en')}>
              English
            </button>
          </div>
          <span className="xs muted">The same place in any language: කොළඹ · கொழும்பு · Colombo</span>
        </div>

        <div className="col gap-2">
          <span className="field-label"><LocalLabel text={"Try asking"}/></span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              className="opt"
              style={{ minHeight: 48, borderRadius: 999 }}
              onClick={() => applyExample(ex)}
            >
              <IconSearch size={18} />
              <span className="sm"><LocalLabel text={ex}/></span>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
