import { Menu, Plus } from 'lucide-react';
import { NAVIGATION_ITEMS, type NavRouteId } from '../../types/academic';
import { useAuth } from '../../context/AuthContext';

interface TopHeaderProps {
  activeRoute: NavRouteId;
  onOpenMobileMenu: () => void;
  onNavigate: (route: NavRouteId) => void;
}

export function TopHeader({
  activeRoute,
  onOpenMobileMenu,
  onNavigate,
}: TopHeaderProps) {
  const { profile, user, role } = useAuth();
  const currentItem =
    NAVIGATION_ITEMS.find((item) => item.id === activeRoute) ||
    NAVIGATION_ITEMS[0];

  return (
    <header className="h-16 bg-[#0B1224]/95 backdrop-blur-sm border-b border-slate-800/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
      {/* Left Zone: Mobile Drawer Trigger & Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60 border border-slate-800"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
            Student Performance System
          </span>
          <span className="hidden sm:inline text-slate-600" aria-hidden="true">
            /
          </span>
          <h1 className="text-base font-semibold text-white truncate">
            {currentItem.label}
          </h1>
        </div>
      </div>

      {/* Right Zone: User Context + Primary Action */}
      <div className="flex items-center gap-4 shrink-0">
        <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
          <span className="text-slate-200 font-medium">
            {profile?.displayName || user?.displayName || 'Faculty'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-blue-300">{role}</span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('individual-prediction')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New Prediction</span>
        </button>
      </div>
    </header>
  );
}
