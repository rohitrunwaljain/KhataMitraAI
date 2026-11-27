'use client';

import { usePathname } from 'next/navigation';
import { BottomNav } from '@/components/bottom-nav';

/**
 * Wraps the app layout. Shows the BottomNav (sidebar/mobile nav)
 * only on application routes, not on the landing page.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLandingPage = pathname === '/';

  return (
    <>
      {!isLandingPage && <BottomNav />}
      {children}
    </>
  );
}
