import { notFound } from 'next/navigation';
import { DevSwitchClient } from '@/components/DevSwitchClient';
import { findDevAccount, isDevAccountsEnabled } from '@/lib/dev-accounts';

export const dynamic = 'force-dynamic';

export default async function DevAccountSwitchPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!isDevAccountsEnabled()) {
    notFound();
  }
  const { slug } = await params;
  const spec = findDevAccount(slug);
  if (!spec) {
    notFound();
  }
  return <DevSwitchClient accountKey={spec.key} label={spec.label} redirectTo={spec.redirectTo} />;
}
