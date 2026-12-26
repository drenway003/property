import { StaffLoginClient } from '@/components/StaffLoginClient';
import { isDevAccountsEnabled } from '@/lib/dev-accounts';

export const dynamic = 'force-dynamic';

export default function CentralAdminLoginPage() {
  return <StaffLoginClient portal="central_admin" devMode={isDevAccountsEnabled()} />;
}
