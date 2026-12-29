'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Turns Google Analytics off for good (until a full page load) as soon as a
// private page shows. The rules are in lib/analytics.ts.
export default function AnalyticsGuard() {
  const pathname = usePathname();
  useEffect(() => {
    (window as unknown as { __lsAnalyticsCheck?: () => boolean }).__lsAnalyticsCheck?.();
  }, [pathname]);
  return null;
}
