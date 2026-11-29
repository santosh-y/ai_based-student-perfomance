import type { NavRouteId, UserRole } from '../types/academic';

export const BOOTSTRAP_ADMIN_EMAIL = 'ssantoshy51@gmail.com';

/**
 * Normalizes an email into a deterministic Firestore document key matching ^[a-zA-Z0-9_-]+$.
 * Mirrors emailToKey() in firestore.rules.
 */
export function emailToAccountKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidInstitutionalEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  if (normalized.length < 5 || normalized.length > 120) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: string }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in was cancelled before completion. Please try again.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in popup is already open. Please complete or close it first.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and retry.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Check your internet connection and retry.';
    case 'auth/user-disabled':
      return 'This authentication account has been disabled in Firebase. Contact your system administrator.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Authentication settings.';
    case 'auth/too-many-requests':
      return 'Too many authentication attempts. Please wait a moment before signing in again.';
    default:
      if (error instanceof Error && error.message.trim().length > 0) {
        return error.message;
      }
      return 'Authentication failed. Please try again or contact your administrator.';
  }
}

export function canAccessRoute(
  route: NavRouteId,
  isAuthenticated: boolean,
  role: UserRole | null
): { allowed: boolean; reason?: string } {
  if (!isAuthenticated || !role) {
    return {
      allowed: false,
      reason: 'Authentication required. Please sign in to access dashboard pages.',
    };
  }

  if (route === 'admin' && role !== 'ADMIN') {
    return {
      allowed: false,
      reason:
        'Access restricted. Only users with the ADMIN role can access the Admin Panel.',
    };
  }

  return { allowed: true };
}
