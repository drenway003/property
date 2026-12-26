import { StaffLoginClient } from '@/components/StaffLoginClient';
import { isDevAccountsEnabled } from '@/lib/dev-accounts';

export const dynamic = 'force-dynamic';

export default function FinanceLoginPage() {
  return <StaffLoginClient portal="finance" devMode={isDevAccountsEnabled()} />;
}
