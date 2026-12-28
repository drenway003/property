import { Suspense } from 'react';
import { AuthClient } from '@/components/AuthClient';

export const dynamic='force-dynamic';
export default function AuthPage() {
  return (
    <Suspense fallback={<div className="page-pad sm muted">Loading...</div>}>
      <AuthClient demo={process.env.PB_DEMO_LOGIN==='true'} />
    </Suspense>
  );
}
