import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatLkrPrice } from '@property-book/contracts';
import { fetchListingBySlug } from '@/lib/repository';
import { ListingDetailClient } from '@/components/ListingDetailClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { listing } = await fetchListingBySlug(slug);
  if (!listing) return { title: 'Listing unavailable — Property Book' };
  const price = formatLkrPrice(listing.price_minor);
  // NEVER include phone numbers or private addresses in Open Graph metadata!
  return {
    title: `${listing.title} (${price}) — Property Book`,
    description: `${listing.public_location_label} · ${listing.listing_type.toUpperCase()} · ${listing.description.slice(0, 140)}`,
    openGraph: {
      title: `${listing.title} — ${price}`,
      description: `${listing.public_location_label} · Property Book`,
      type: 'article',
    },
  };
}

export default async function ListingDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { listing } = await fetchListingBySlug(slug);
  if (!listing) notFound();
  return <ListingDetailClient listing={listing} />;
}
