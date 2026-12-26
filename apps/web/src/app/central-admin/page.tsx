import { AdminConsoleClient } from '@/components/AdminConsoleClient';
import { isDevAccountsEnabled } from '@/lib/dev-accounts';
import { getPlatformMode } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export default function CentralAdminPage() {
  return <AdminConsoleClient platformMode={getPlatformMode()} portal="central_admin" devMode={isDevAccountsEnabled()} />;
}
