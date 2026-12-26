import { StaffLoginClient } from '@/components/StaffLoginClient';
import { isDevAccountsEnabled } from '@/lib/dev-accounts';

export const dynamic = 'force-dynamic';

export default function AreaAdminLoginPage() {
  return <StaffLoginClient portal="area_admin" devMode={isDevAccountsEnabled()} />;
}
