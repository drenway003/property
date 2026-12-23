import QRCode from 'qrcode';
import { notFound } from 'next/navigation';
import { fetchListingBySlug } from '@/lib/repository';
import { QrBoardClient } from '@/components/QrBoardClient';

export const dynamic = 'force-dynamic';

export default async function QrBoardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { listing } = await fetchListingBySlug(slug);
  if (!listing) notFound();

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const targetUrl = `${appUrl}/listings/${listing.slug}`;
  const qrSvg = await QRCode.toString(targetUrl, { type: 'svg', margin: 1, color: { dark: '#1B1F24', light: '#FFFFFF' } });

  return <QrBoardClient listing={listing} qrSvg={qrSvg} />;
}
