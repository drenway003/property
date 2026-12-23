import { notFound } from 'next/navigation';
import { fetchAdvertiserProfile } from '@/lib/repository';
import { AdvertiserProfileClient } from '@/components/AdvertiserProfileClient';

export const dynamic = 'force-dynamic';

export default async function AdvertiserPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { profile, listings } = await fetchAdvertiserProfile(slug);
  if (!profile) notFound();
  return <AdvertiserProfileClient profile={profile} listings={listings} />;
}
