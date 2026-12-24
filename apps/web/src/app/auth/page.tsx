import { Suspense } from 'react';
import { AuthClient } from '@/components/AuthClient';

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="page-pad sm muted">Loading...</div>}>
      <AuthClient />
    </Suspense>
  );
}
