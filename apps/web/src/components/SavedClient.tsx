'use client';
import {LocalLabel} from '@/components/LocalLabel';

import React from 'react';
import Link from 'next/link';
import type { PublicListing } from '@property-book/contracts';
import { useAppState } from './AppState';
import { BottomNav, TopBar } from './TopBar';
import { PropertyCard } from './PropertyCard';
import { IconBookmark } from './Icons';

export function SavedClient({ allListings }: { allListings: PublicListing[] }) {
  const { savedIds, followedSlugs } = useAppState();
  const savedListings = allListings.filter((l) => savedIds.includes(l.id));

  return (
    <div className="col" style={{ minHeight: '100vh' }}>
      <TopBar />
      <main className="pb-detail-shell page-pad pb-mobile-pad">
        <div className="row between">
          <h1 className="big-title">Saved</h1>
          <span className="xs muted">
            {savedListings.length} properties · {followedSlugs.length} followed
          </span>
        </div>

        {savedListings.length === 0 ? (
          <div className="card empty">
            <div className="empty-icon">
              <IconBookmark size={28} />
            </div>
            <h2 className="md bold">No saved properties yet</h2>
            <p className="sm muted">Tap Save on any listing in Colombo or Kandy to keep track of it here.</p>
            <Link href="/" className="btn btn-primary">
              <LocalLabel text={"Browse listings"}/>
            </Link>
          </div>
        ) : (
          <div className="col gap-3">
            {savedListings.map((l) => (
              <PropertyCard key={l.id} listing={l} />
            ))}
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
