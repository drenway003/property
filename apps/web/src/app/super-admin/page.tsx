import { AdminConsoleClient } from '@/components/AdminConsoleClient';
import { isDevAccountsEnabled } from '@/lib/dev-accounts';
import { getPlatformMode } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export default function SuperAdminPage() {
  return <AdminConsoleClient platformMode={getPlatformMode()} portal="super_admin" devMode={isDevAccountsEnabled()} />;
}
