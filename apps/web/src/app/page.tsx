import {website} from '@/lib/web-public';
export const metadata={alternates:{canonical:website+'/'},openGraph:{title:'Property Book Sri Lanka',url:website+'/',type:'website'}};
import { FeedClient } from '@/components/FeedClient';
import { fetchListings, fetchPublicConfig } from '@/lib/repository';
import type { ListingType, PropertyCategory } from '@property-book/contracts';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; category?: string; district?: string }>;
}) {
  const sp = await searchParams;
  const [{ config, dbError: cfgErr }, { listings, dbError: listErr }] = await Promise.all([
    fetchPublicConfig(),
    fetchListings(),
  ]);

  const validTypes: ListingType[] = ['all', 'rent', 'buy', 'lease', 'sharing'];
  const initialType = validTypes.includes(sp.type as ListingType) ? (sp.type as ListingType) : 'all';

  return (
    <FeedClient
      initialListings={listings}
      config={config}
      dbError={cfgErr || listErr}
      initialType={initialType}
      initialCategory={(sp.category as PropertyCategory) || (initialType === 'sharing' ? 'all_rooms' : 'all_types')}
      initialDistrict={sp.district || 'all'}
    />
  );
}
