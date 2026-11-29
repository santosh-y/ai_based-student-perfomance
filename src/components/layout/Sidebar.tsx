import React from 'react';
import {
  BarChart3,
  BookOpen,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { NAVIGATION_ITEMS, type NavRouteId } from '../../types/academic';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  activeRoute: NavRouteId;
  onSelectRoute: (route: NavRouteId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const ROUTE_ICONS: Record<NavRouteId, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  'individual-prediction': UserCheck,
  'bulk-prediction': FileSpreadsheet,
  'student-records': Users,
  analytics: BarChart3,
  about: BookOpen,
  admin: ShieldCheck,
};

export function Sidebar({
  activeRoute,
  onSelectRoute,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { profile, user, role, isAdmin, logout } = useAuth();

  const visibleItems = NAVIGATION_ITEMS.filter(
    (item) => !item.adminOnly || isAdmin
  );
  const coreItems = visibleItems.filter((item) => item.section === 'core');
  const recordItems = visibleItems.filter((item) => item.section === 'records');
  const systemItems = visibleItems.filter((item) => item.section === 'system');

  const handleNavigate = (route: NavRouteId) => {
    onSelectRoute(route);
    onCloseMobile();
  };

  const renderNavSection = (title: string, items: typeof NAVIGATION_ITEMS) => (
    <div className="space-y-1">
      <div className="px-3 pb-1 text-xs font-medium text-slate-400">
        {title}
      </div>
      {items.map((item) => {
        const Icon = ROUTE_ICONS[item.id];
        const isActive = activeRoute === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavigate(item.id)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isActive
                ? 'bg-gradient-to-r from-blue-600/20 to-purple-600/15 text-white border border-blue-500/30'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent'
            }`}
          >
            <Icon
              className={`w-4 h-4 shrink-0 ${
                isActive ? 'text-blue-400' : 'text-slate-400'
              }`}
            />
            <span className="truncate whitespace-nowrap">{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  const sidebarContent = (
    <aside className="flex flex-col h-full w-[264px] bg-[#0B1224] border-r border-slate-800/80 select-none">
      {/* Brand Area */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center shrink-0 shadow-sm">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">
              AcademicPredict
            </div>
            <div className="text-xs text-slate-400 truncate">
              College Portal
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav
        aria-label="Primary Sidebar Navigation"
        className="flex-1 overflow-y-auto px-3 py-5 space-y-6"
      >
        {renderNavSection('Prediction Workspace', coreItems)}
        {renderNavSection('Records & Insights', recordItems)}
        {renderNavSection('Administration', systemItems)}
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-slate-800/80 space-y-2 shrink-0">
        <div className="px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-800/70">
          <div className="text-sm font-medium text-slate-100 truncate">
            {profile?.displayName || user?.displayName || 'Faculty Account'}
          </div>
          <div className="text-xs text-slate-400 truncate">
            <span className="font-mono text-blue-300">{role}</span> ·{' '}
            {profile?.email || user?.email}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 border border-slate-800/80 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 text-slate-400" />
          Sign Out
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Static Sidebar */}
      <div className="hidden lg:block shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </div>

      {/* Mobile & Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
