import { StaffLoginClient } from '@/components/StaffLoginClient';
import { isDevAccountsEnabled } from '@/lib/dev-accounts';

export const dynamic = 'force-dynamic';

export default function SupportLoginPage() {
  return <StaffLoginClient portal="support" devMode={isDevAccountsEnabled()} />;
}
