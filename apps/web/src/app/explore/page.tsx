import { ExploreMapClient } from '@/components/ExploreMapClient';
import { fetchListings } from '@/lib/repository';

export const dynamic = 'force-dynamic';

export default async function ExplorePage() {
  const { listings } = await fetchListings();
  return <ExploreMapClient listings={listings} />;
}
