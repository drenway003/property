import { SavedClient } from '@/components/SavedClient';
import { fetchListings } from '@/lib/repository';

export const dynamic = 'force-dynamic';

export default async function SavedPage() {
  const { listings } = await fetchListings();
  return <SavedClient allListings={listings} />;
}
