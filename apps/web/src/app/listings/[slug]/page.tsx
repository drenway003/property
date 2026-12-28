import {cache} from 'react';
import {website,sampleId} from '@/lib/web-public';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatLkrPrice } from '@property-book/contracts';
import { fetchListingBySlug } from '@/lib/repository';
import { ListingDetailClient } from '@/components/ListingDetailClient';

const details=cache(fetchListingBySlug);
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { listing } = await details(slug);
  if (!listing) return { title: 'Listing unavailable — Property Book' };
  const url=website+'/listings/'+encodeURIComponent(listing.slug);
  const images=listing.attributes?.processed_photos?[website+'/api/v1/media/photos/'+listing.id+'/0']:[];
  const price = formatLkrPrice(listing.price_minor);
  // NEVER include phone numbers or private addresses in Open Graph metadata!
  return {
    title: `${listing.title} (${price}) — Property Book`,
    description: `${listing.public_location_label} · ${listing.listing_type.toUpperCase()} · ${listing.description.slice(0, 140)}`,
    alternates:{canonical:url},
    robots:{index:!sampleId(listing.id)&&process.env.PB_DEMO_LOGIN!=='true'},
    twitter:{card:images.length?'summary_large_image':'summary',title:listing.title,images},
    openGraph: {
      url, images,
      title: `${listing.title} — ${price}`,
      description: `${listing.public_location_label} · Property Book`,
      type: 'article',
    },
  };
}

export default async function ListingDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { listing } = await details(slug);
  if (!listing) notFound();
  return <ListingDetailClient listing={listing} />;
}
