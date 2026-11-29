import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { canAccessRoute } from './lib/authHelpers';
import { AdminPanelPage } from './pages/AdminPanelPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { BulkPredictionPage } from './pages/BulkPredictionPage';
import { DashboardPage } from './pages/DashboardPage';
import { IndividualPredictionPage } from './pages/IndividualPredictionPage';
import { LoginPage } from './pages/LoginPage';
import { ModuleBlueprintPage } from './pages/ModuleBlueprintPage';
import { StudentRecordsPage } from './pages/StudentRecordsPage';
import { NAVIGATION_ITEMS, type NavRouteId } from './types/academic';

function parseHashRoute(): { route: NavRouteId; hadExplicitHash: boolean } {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  const valid = NAVIGATION_ITEMS.some((item) => item.id === raw);
  return {
    route: valid ? (raw as NavRouteId) : 'dashboard',
    hadExplicitHash: raw.length > 0,
  };
}

function AppContent() {
  const { user, role, isAuthReady } = useAuth();
  const initial = parseHashRoute();
  const [activeRoute, setActiveRoute] = useState<NavRouteId>(initial.route);
  const [routeNotice, setRouteNotice] = useState<string | null>(() => {
    if (initial.hadExplicitHash) {
      const target = NAVIGATION_ITEMS.find((i) => i.id === initial.route);
      return `Please sign in to access ${target?.label ?? 'the dashboard'}.`;
    }
    return null;
  });

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setActiveRoute(parsed.route);
      if (!user && parsed.hadExplicitHash) {
        const target = NAVIGATION_ITEMS.find((i) => i.id === parsed.route);
        setRouteNotice(
          `Authentication required: Sign in to open ${
            target?.label ?? 'protected dashboard pages'
          }.`
        );
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [user]);

  const handleSelectRoute = (route: NavRouteId) => {
    setActiveRoute(route);
    window.location.hash = `#/${route}`;
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#080D1A] text-slate-200 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm text-slate-400">
            Verifying institutional session...
          </p>
        </div>
      </div>
    );
  }

  const access = canAccessRoute(activeRoute, Boolean(user), user ? role : null);
  if (!user || !access.allowed) {
    if (!user) {
      return (
        <LoginPage
          routeNotice={routeNotice}
          onDismissNotice={() => setRouteNotice(null)}
        />
      );
    }
  }

  return (
    <DashboardLayout
      activeRoute={activeRoute}
      onSelectRoute={handleSelectRoute}
    >
      {activeRoute === 'dashboard' ? (
        <DashboardPage onNavigate={handleSelectRoute} />
      ) : activeRoute === 'individual-prediction' ? (
        <IndividualPredictionPage onNavigate={handleSelectRoute} />
      ) : activeRoute === 'bulk-prediction' ? (
        <BulkPredictionPage onNavigate={handleSelectRoute} />
      ) : activeRoute === 'student-records' ? (
        <StudentRecordsPage onNavigate={handleSelectRoute} />
      ) : activeRoute === 'analytics' ? (
        <AnalyticsPage onNavigate={handleSelectRoute} />
      ) : activeRoute === 'admin' ? (
        <AdminPanelPage onNavigate={handleSelectRoute} />
      ) : (
        <ModuleBlueprintPage
          route="about"
          onNavigate={handleSelectRoute}
        />
      )}
    </DashboardLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
