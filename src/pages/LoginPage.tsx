import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface LoginPageProps {
  routeNotice?: string | null;
  onDismissNotice?: () => void;
}

export function LoginPage({ routeNotice, onDismissNotice }: LoginPageProps) {
  const { signInWithGoogle, isSigningIn, authError, clearAuthError } = useAuth();

  const capabilities = [
    {
      icon: ShieldCheck,
      title: 'Role-Based Institutional Access (ADMIN & FACULTY)',
      detail:
        'Administrators provision authorized faculty accounts. Public self-registration is disabled at both the UI and Firestore security rule layers.',
    },
    {
      icon: UserCheck,
      title: 'Isolated Faculty Student Workspaces',
      detail:
        'Faculty members can sign in, evaluate students across Semesters 1–8, and access strictly their own student records.',
    },
    {
      icon: FileSpreadsheet,
      title: 'Batch Excel Ingestion & Export',
      detail:
        'Process department spreadsheets via XLSX and download structured risk and faculty recommendation reports.',
    },
    {
      icon: BarChart3,
      title: 'Cohort Analytics & Modular ML Ready',
      detail:
        'Backed by Cloud Firestore and a Node.js service boundary ready for a separate Python Scikit-learn API.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#080D1A] text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle architectural navy/blue/purple ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(37,99,235,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(124,58,237,0.12),transparent_50%)]"
      />

      {/* Minimal Institutional Top Bar */}
      <header className="relative z-10 w-full max-w-[1320px] mx-auto px-6 py-5 flex items-center justify-between border-b border-slate-800/70">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <span className="text-base font-semibold text-white tracking-tight whitespace-nowrap">
            AI-Based Student Performance Prediction System
          </span>
        </div>
        <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">
          Authorized Faculty &amp; Administration Portal
        </span>
      </header>

      {/* Main 2-Column Split */}
      <main className="relative z-10 flex-1 w-full max-w-[1320px] mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left Column: Academic Domain Overview */}
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-4 max-w-2xl">
            <p className="text-xs font-medium text-blue-400 tracking-wide">
              Protected Academic Portal · Invite-Only Access
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold text-white leading-[1.15] tracking-tight">
              Early academic risk identification for college departments.
            </h1>
            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              Sign in with your administrator-provisioned Google account to
              access the dashboard. Unregistered public accounts cannot
              self-register.
            </p>
          </div>

          <div className="divide-y divide-slate-800/80 border-y border-slate-800/80 max-w-2xl">
            {capabilities.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="py-4 flex items-start gap-4">
                  <div className="w-9 h-9 rounded-lg bg-[#0F172A] border border-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4 text-blue-400" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-sm font-semibold text-slate-100">
                      {item.title}
                    </h2>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Authentication Card */}
        <div className="lg:col-span-5 flex justify-center lg:justify-end">
          <div className="w-full max-w-md rounded-xl bg-[#0F172A] border border-slate-800/90 p-7 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-purple-300 font-medium">
                <Lock className="w-3.5 h-3.5" />
                <span>Restricted Institutional Sign In</span>
              </div>
              <h2 className="text-xl font-semibold text-white">
                Faculty &amp; Admin Login
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Public self-registration is disabled. Only accounts provisioned
                by an Administrator can access dashboard modules.
              </p>
            </div>

            {routeNotice && !authError && (
              <div
                role="status"
                className="rounded-lg bg-amber-950/40 border border-amber-500/30 p-3.5 flex items-start gap-3 text-sm text-amber-200"
              >
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1">
                  <p className="leading-snug">{routeNotice}</p>
                  {onDismissNotice && (
                    <button
                      type="button"
                      onClick={onDismissNotice}
                      className="text-xs text-amber-300 underline hover:text-white"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="rounded-lg bg-rose-950/50 border border-rose-500/30 p-3.5 flex items-start gap-3 text-sm text-rose-200"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1.5">
                  <p className="leading-snug">{authError}</p>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    className="text-xs text-rose-300 underline hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-4">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>
                  {isSigningIn ? 'Verifying account...' : 'Sign in with Google'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <div className="pt-4 border-t border-slate-800/80 space-y-2 text-xs text-slate-400">
              <div className="flex items-center justify-between">
                <span>Authentication Provider</span>
                <span className="text-slate-300 font-medium">Firebase Auth</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Supported Roles</span>
                <span className="text-slate-300 font-medium">
                  ADMIN · FACULTY
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Public Registration</span>
                <span className="text-rose-300 font-medium">Disabled</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 w-full max-w-[1320px] mx-auto px-6 py-4 border-t border-slate-800/60 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <span>AI-Based Student Performance Prediction System</span>
        <span>Phase 2 · Firebase Auth, Roles &amp; Security Rules</span>
      </footer>
    </div>
  );
}
