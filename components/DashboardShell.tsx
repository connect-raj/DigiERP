'use client';

import { CSSProperties, ReactNode, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { BreadcrumbProvider } from './BreadcrumbContext';
import { CommandPalette } from './CommandPalette';
import Sidebar from './ui/Sidebar';
import Header from './ui/Header';

export interface SessionUser {
  username: string;
  role: string;
}

const SIDEBAR_STORAGE_KEY = 'digierp-sidebar-collapsed';

export default function DashboardShell({
  children,
  user = null,
}: {
  children: ReactNode;
  user?: SessionUser | null;
}) {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === 'true') {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setIsCollapsed(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    // Close mobile nav on route change
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMobileNavOpen(false);
  }, [pathname]);

  const toggleNav = () => setIsMobileNavOpen((prev) => !prev);
  const closeNav = () => setIsMobileNavOpen(false);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const sidebarWidth = isCollapsed ? '64px' : '248px';

  return (
    <BreadcrumbProvider>
      <div
        style={{ '--sidebar-width': sidebarWidth } as CSSProperties}
        className="text-on-surface font-body-md text-body-md selection:bg-surface-container-highest bg-background flex h-screen overflow-hidden"
      >
        <Sidebar
          isOpen={isMobileNavOpen}
          onClose={closeNav}
          collapsed={isCollapsed}
          onToggleCollapse={toggleCollapse}
          user={user}
        />

        <div className="flex w-full flex-1 flex-col overflow-hidden transition-[padding] duration-200 lg:pl-[var(--sidebar-width)]">
          <Header
            onToggleSidebar={toggleNav}
            onOpenCommand={() => setIsCommandOpen(true)}
            user={user}
          />
          <main className="bg-background flex-1 overflow-y-auto p-4 sm:p-5 lg:p-6">
            <div className="mx-auto flex min-h-full w-full max-w-[1640px] flex-col gap-5">
              {children}
            </div>
          </main>
        </div>

        <CommandPalette open={isCommandOpen} onOpenChange={setIsCommandOpen} role={user?.role} />
      </div>
    </BreadcrumbProvider>
  );
}
