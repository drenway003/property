import { StaffLoginClient } from '@/components/StaffLoginClient';
import { isDevAccountsEnabled } from '@/lib/dev-accounts';

export const dynamic = 'force-dynamic';

export default function SuperAdminLoginPage() {
  return <StaffLoginClient portal="super_admin" devMode={isDevAccountsEnabled()} />;
}
