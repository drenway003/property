import { Suspense } from 'react';
import { MyListingsClient } from '@/components/MyListingsClient';

export const dynamic = 'force-dynamic';

export default function MyListingsPage() {
  return (
    <Suspense fallback={null}>
      <MyListingsClient />
    </Suspense>
  );
}
