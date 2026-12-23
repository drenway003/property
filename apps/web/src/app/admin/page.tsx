import { AdminConsoleClient } from '@/components/AdminConsoleClient';
import { getPlatformMode } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export default function AdminPage() {
  return <AdminConsoleClient platformMode={getPlatformMode()} />;
}
