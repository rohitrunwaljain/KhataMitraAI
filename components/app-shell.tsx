'use client';

import { usePathname } from 'next/navigation';
import { BottomNav } from '@/components/bottom-nav';

/**
 * Wraps the app layout. Shows the BottomNav (sidebar/mobile nav)
 * only on application routes.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPublicPage = pathname === '/' || pathname === '/demo';

  return (
    <>
      {!isPublicPage && <BottomNav />}
      {children}
    </>
  );
}
