import { notFound } from 'next/navigation';
import { DevAccountsClient } from '@/components/DevAccountsClient';
import { isDevAccountsEnabled } from '@/lib/dev-accounts';

export const dynamic = 'force-dynamic';

export default function DevAccountsPage() {
  if (!isDevAccountsEnabled()) {
    notFound();
  }
  return <DevAccountsClient />;
}
