import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  emailToAccountKey,
  formatFirebaseAuthError,
  normalizeEmail,
} from '../lib/authHelpers';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  AuthorizedAccount,
  UserProfile,
  UserRole,
} from '../types/academic';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  isAdmin: boolean;
  isBootstrapAdmin: boolean;
  isAuthReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole>('FACULTY');
  const [isBootstrapAdmin, setIsBootstrapAdmin] = useState(false);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setRole('FACULTY');
        setIsBootstrapAdmin(false);
        setIsAuthReady(true);
        return;
      }

      try {
        if (!firebaseUser.email || !firebaseUser.emailVerified) {
          await signOut(auth);
          setUser(null);
          setProfile(null);
          setRole('FACULTY');
          setIsBootstrapAdmin(false);
          setAuthError(
            'A verified institutional Google email is required to sign in.'
          );
          setIsAuthReady(true);
          return;
        }

        const emailLower = normalizeEmail(firebaseUser.email);
        const bootstrapAdmin = emailLower === BOOTSTRAP_ADMIN_EMAIL;
        const accountKey = emailToAccountKey(emailLower);
        const authAccPath = `authorizedAccounts/${accountKey}`;

        let authorizedAccount: AuthorizedAccount | null = null;
        if (!bootstrapAdmin) {
          let authAccSnap;
          try {
            authAccSnap = await getDoc(doc(db, 'authorizedAccounts', accountKey));
          } catch (err) {
            handleFirestoreError(err, OperationType.GET, authAccPath);
          }

          if (!authAccSnap || !authAccSnap.exists()) {
            await signOut(auth);
            setUser(null);
            setProfile(null);
            setRole('FACULTY');
            setIsBootstrapAdmin(false);
            setAuthError(
              `Access denied: Public self-registration is disabled. Your email (${emailLower}) has not been provisioned by an administrator. Please ask your Admin to create a faculty account.`
            );
            setIsAuthReady(true);
            return;
          }

          authorizedAccount = authAccSnap.data() as AuthorizedAccount;

          if (authorizedAccount.email !== emailLower) {
            await signOut(auth);
            setUser(null);
            setProfile(null);
            setRole('FACULTY');
            setIsBootstrapAdmin(false);
            setAuthError(
              `Access denied: Account verification mismatch for ${emailLower}. Contact your administrator.`
            );
            setIsAuthReady(true);
            return;
          }

          if (authorizedAccount.status === 'DISABLED') {
            await signOut(auth);
            setUser(null);
            setProfile(null);
            setRole('FACULTY');
            setIsBootstrapAdmin(false);
            setAuthError(
              `Account disabled: Faculty access for ${emailLower} has been suspended by an administrator.`
            );
            setIsAuthReady(true);
            return;
          }

          if (authorizedAccount.status === 'PENDING') {
            try {
              await updateDoc(doc(db, 'authorizedAccounts', accountKey), {
                status: 'ACTIVE',
                linkedUid: firebaseUser.uid,
                updatedAt: serverTimestamp(),
              });
              authorizedAccount = {
                ...authorizedAccount,
                status: 'ACTIVE',
                linkedUid: firebaseUser.uid,
              };
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, authAccPath);
            }
          }
        }

        let resolvedRole: UserRole = bootstrapAdmin
          ? 'ADMIN'
          : authorizedAccount?.role === 'ADMIN'
          ? 'ADMIN'
          : 'FACULTY';

        if (!bootstrapAdmin && resolvedRole !== 'ADMIN') {
          const adminDocPath = `admins/${firebaseUser.uid}`;
          try {
            const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
            if (adminSnap.exists()) {
              resolvedRole = 'ADMIN';
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.GET, adminDocPath);
          }
        }

        const userDocPath = `users/${firebaseUser.uid}`;
        const userRef = doc(db, 'users', firebaseUser.uid);
        let userSnap;
        try {
          userSnap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, userDocPath);
        }

        if (userSnap && userSnap.exists()) {
          const existingProfile = userSnap.data() as UserProfile;
          const syncedRole: UserRole =
            resolvedRole === 'ADMIN' || existingProfile.role === 'ADMIN'
              ? resolvedRole
              : 'FACULTY';
          setUser(firebaseUser);
          setProfile({ ...existingProfile, role: syncedRole });
          setRole(syncedRole);
          setIsBootstrapAdmin(bootstrapAdmin);
          setAuthError(null);
        } else {
          const displayName = (
            authorizedAccount?.displayName ||
            firebaseUser.displayName ||
            emailLower.split('@')[0] ||
            'Faculty Member'
          ).slice(0, 120);

          const department = (
            authorizedAccount?.department ||
            (bootstrapAdmin ? 'Administration' : 'Academic Affairs')
          ).slice(0, 100);

          const newProfilePayload: Record<string, unknown> = {
            uid: firebaseUser.uid,
            email: emailLower,
            displayName,
            role: resolvedRole,
            department,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

          if (firebaseUser.photoURL) {
            newProfilePayload.photoURL = firebaseUser.photoURL.slice(0, 512);
          }

          try {
            await setDoc(userRef, newProfilePayload);
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, userDocPath);
          }

          setUser(firebaseUser);
          setProfile({
            uid: firebaseUser.uid,
            email: emailLower,
            displayName,
            photoURL: firebaseUser.photoURL || undefined,
            role: resolvedRole,
            department,
          });
          setRole(resolvedRole);
          setIsBootstrapAdmin(bootstrapAdmin);
          setAuthError(null);
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to verify institutional authorization.';
        setAuthError(message);
        await signOut(auth);
        setUser(null);
        setProfile(null);
        setRole('FACULTY');
        setIsBootstrapAdmin(false);
      } finally {
        setIsAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const logout = async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    }
  };

  const clearAuthError = () => setAuthError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role,
        isAdmin: role === 'ADMIN',
        isBootstrapAdmin,
        isAuthReady,
        isSigningIn,
        authError,
        signInWithGoogle,
        logout,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
