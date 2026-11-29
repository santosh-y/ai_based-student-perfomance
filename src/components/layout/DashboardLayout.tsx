import React, { useState } from 'react';
import type { NavRouteId } from '../../types/academic';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';

interface DashboardLayoutProps {
  activeRoute: NavRouteId;
  onSelectRoute: (route: NavRouteId) => void;
  children: React.ReactNode;
}

export function DashboardLayout({
  activeRoute,
  onSelectRoute,
  children,
}: DashboardLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#080D1A] text-slate-100 flex">
      <Sidebar
        activeRoute={activeRoute}
        onSelectRoute={onSelectRoute}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopHeader
          activeRoute={activeRoute}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={onSelectRoute}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
