import { SmartSearchClient } from '@/components/SmartSearchClient';
import { fetchListings } from '@/lib/repository';

export const dynamic = 'force-dynamic';

export default async function SearchPage() {
  const { listings } = await fetchListings();
  return <SmartSearchClient listings={listings} />;
}
