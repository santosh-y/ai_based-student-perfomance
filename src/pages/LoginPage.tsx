import { AlertCircle, ArrowRight, GraduationCap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface LoginPageProps {
  routeNotice?: string | null;
  onDismissNotice?: () => void;
}

export function LoginPage({ routeNotice, onDismissNotice }: LoginPageProps) {
  const { signInWithGoogle, isSigningIn, authError, clearAuthError } =
    useAuth();

  return (
    <div className="min-h-screen bg-[#080D1A] text-slate-100 flex items-center justify-center p-6 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(37,99,235,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(124,58,237,0.12),transparent_50%)]"
      />

      <main className="relative z-10 w-full max-w-md rounded-2xl bg-[#0F172A] border border-slate-800/90 p-8 space-y-6 shadow-2xl">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center shadow-lg">
            <GraduationCap className="w-6 h-6 text-white" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-semibold text-white tracking-tight">
              CSE Student Performance Prediction
            </h1>
            <p className="text-sm text-slate-400">
              Sign in with your authorized Google account to continue.
            </p>
          </div>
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
            {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </main>
    </div>
  );
}
