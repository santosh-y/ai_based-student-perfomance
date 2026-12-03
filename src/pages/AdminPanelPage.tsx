import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  emailToAccountKey,
  isValidInstitutionalEmail,
  normalizeEmail,
} from '../lib/authHelpers';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AuthorizedAccount,
  NavRouteId,
  UserRole,
} from '../types/academic';

interface AdminPanelPageProps {
  onNavigate: (route: NavRouteId) => void;
}

export function AdminPanelPage({ onNavigate }: AdminPanelPageProps) {
  const { user, isAdmin, isBootstrapAdmin, isAuthReady } = useAuth();

  const [accounts, setAccounts] = useState<AuthorizedAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [role, setRole] = useState<UserRole>('FACULTY');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthReady || !user || !isAdmin) {
      setLoadingAccounts(false);
      return;
    }

    const collectionPath = 'authorizedAccounts';
    const accountsQuery = isBootstrapAdmin
      ? query(collection(db, collectionPath), orderBy('createdAt', 'desc'))
      : query(
          collection(db, collectionPath),
          where('createdBy', '==', user.uid)
        );

    const getMillis = (ts: unknown): number => {
      if (!ts) return 0;
      if (typeof ts === 'number') return ts;
      if (
        typeof ts === 'object' &&
        ts !== null &&
        'toMillis' in ts &&
        typeof (ts as { toMillis: unknown }).toMillis === 'function'
      ) {
        return (ts as { toMillis: () => number }).toMillis();
      }
      if (
        typeof ts === 'object' &&
        ts !== null &&
        'seconds' in ts &&
        typeof (ts as { seconds: unknown }).seconds === 'number'
      ) {
        return (ts as { seconds: number }).seconds * 1000;
      }
      return 0;
    };

    const unsubscribe = onSnapshot(
      accountsQuery,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => d.data() as AuthorizedAccount)
          .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
        setAccounts(list);
        setLoadingAccounts(false);
      },
      (error) => {
        setLoadingAccounts(false);
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );

    return () => unsubscribe();
  }, [isAuthReady, user, isAdmin, isBootstrapAdmin]);

  if (!isAdmin) {
    return (
      <div className="max-w-2xl rounded-xl bg-[#0F172A] border border-rose-500/30 p-8 space-y-5">
        <div className="flex items-center gap-3 text-rose-400">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <h2 className="text-lg font-semibold text-white">
            403 · Administrator Access Required
          </h2>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">
          Your account has the <span className="font-mono text-slate-100">FACULTY</span>{' '}
          role. Creating faculty accounts and managing system-wide permissions are
          restricted strictly to users with the{' '}
          <span className="font-mono text-slate-100">ADMIN</span> role.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Dashboard
        </button>
      </div>
    );
  }

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!user) {
      setFormError('You must be signed in as an administrator.');
      return;
    }

    const trimmedName = displayName.trim();
    const normalizedEmail = normalizeEmail(email);
    const trimmedDept = department.trim();

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      setFormError('Faculty name must be between 2 and 120 characters.');
      return;
    }

    if (!isValidInstitutionalEmail(normalizedEmail)) {
      setFormError('Please enter a valid institutional email address.');
      return;
    }

    if (trimmedDept.length < 2 || trimmedDept.length > 100) {
      setFormError('Department name must be between 2 and 100 characters.');
      return;
    }

    const accountKey = emailToAccountKey(normalizedEmail);
    const docPath = `authorizedAccounts/${accountKey}`;

    setIsSubmitting(true);
    try {
      const accountRef = doc(db, 'authorizedAccounts', accountKey);
      let existingSnap;
      try {
        existingSnap = await getDoc(accountRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, docPath);
      }

      if (existingSnap && existingSnap.exists()) {
        setFormError(
          `An account for ${normalizedEmail} is already provisioned.`
        );
        setIsSubmitting(false);
        return;
      }

      const payload = {
        accountKey,
        email: normalizedEmail,
        displayName: trimmedName,
        department: trimmedDept,
        role,
        status: 'PENDING',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(accountRef, payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      }

      setFormSuccess(
        `${role} account provisioned for ${normalizedEmail}. They can now sign in with Google.`
      );
      setDisplayName('');
      setEmail('');
      setRole('FACULTY');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Failed to create faculty account.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (account: AuthorizedAccount) => {
    setFormError(null);
    setFormSuccess(null);
    const nextStatus = account.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED';
    const docPath = `authorizedAccounts/${account.accountKey}`;
    setBusyKey(account.accountKey);
    try {
      await updateDoc(doc(db, 'authorizedAccounts', account.accountKey), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setFormSuccess(
        `Account ${account.email} marked as ${nextStatus}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleRole = async (account: AuthorizedAccount) => {
    setFormError(null);
    setFormSuccess(null);
    const nextRole: UserRole = account.role === 'FACULTY' ? 'ADMIN' : 'FACULTY';
    const docPath = `authorizedAccounts/${account.accountKey}`;
    setBusyKey(account.accountKey);
    try {
      await updateDoc(doc(db, 'authorizedAccounts', account.accountKey), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });

      if (account.linkedUid) {
        const userDocPath = `users/${account.linkedUid}`;
        try {
          await updateDoc(doc(db, 'users', account.linkedUid), {
            role: nextRole,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, userDocPath);
        }
      }

      setFormSuccess(`Updated ${account.email} role to ${nextRole}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteAccount = async (account: AuthorizedAccount) => {
    setFormError(null);
    setFormSuccess(null);
    const docPath = `authorizedAccounts/${account.accountKey}`;
    setBusyKey(account.accountKey);
    try {
      await deleteDoc(doc(db, 'authorizedAccounts', account.accountKey));
      setConfirmDeleteKey(null);
      setFormSuccess(
        `Removed authorization for ${account.email}. They can no longer access the portal.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, docPath);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-purple-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Administrator Console · Role-Protected</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold text-white">
            Faculty Account &amp; Role Management
          </h2>
          <p className="text-sm text-slate-400">
            Provision institutional Google accounts for faculty members. Only
            accounts listed here can sign in.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-950/50 border border-rose-500/30 p-4 flex items-start gap-3 text-sm text-rose-200"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span className="flex-1">{formError}</span>
        </div>
      )}

      {formSuccess && (
        <div
          role="status"
          className="rounded-xl bg-emerald-950/40 border border-emerald-500/30 p-4 flex items-start gap-3 text-sm text-emerald-200"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span className="flex-1">{formSuccess}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Create Faculty Account Form */}
        <section className="xl:col-span-5 rounded-xl bg-[#0F172A] border border-slate-800/80 p-6 space-y-5">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-800/80">
            <UserPlus className="w-4 h-4 text-blue-400 shrink-0" />
            <h3 className="text-base font-semibold text-white">
              Create Faculty Account
            </h3>
          </div>

          <form onSubmit={(e) => void handleCreateAccount(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="faculty-name"
                className="block text-xs font-medium text-slate-300"
              >
                Full Name
              </label>
              <input
                id="faculty-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Dr. Kavita Sharma"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="faculty-email"
                className="block text-xs font-medium text-slate-300"
              >
                Institutional Google Email
              </label>
              <input
                id="faculty-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. kavita.sharma@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="faculty-dept"
                  className="block text-xs font-medium text-slate-300"
                >
                  Department
                </label>
                <input
                  id="faculty-dept"
                  type="text"
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Computer Science"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="faculty-role"
                  className="block text-xs font-medium text-slate-300"
                >
                  Assigned Role
                </label>
                <select
                  id="faculty-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="FACULTY">FACULTY</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:opacity-60 text-white text-sm font-medium transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>
                {isSubmitting ? 'Provisioning...' : 'Create Faculty Account'}
              </span>
            </button>
          </form>
        </section>

        {/* Provisioned Accounts Directory */}
        <section className="xl:col-span-7 rounded-xl bg-[#0F172A] border border-slate-800/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-purple-400 shrink-0" />
              <div>
                <h3 className="text-base font-semibold text-white">
                  Provisioned Accounts
                </h3>
                <p className="text-xs text-slate-400">
                  {accounts.length} authorized{' '}
                  {accounts.length === 1 ? 'account' : 'accounts'} in Cloud
                  Firestore
                </p>
              </div>
            </div>
          </div>

          {loadingAccounts ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-11 rounded-lg bg-slate-800/50 animate-pulse"
                />
              ))}
            </div>
          ) : accounts.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-200">
                No Faculty Accounts Provisioned Yet
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Use the form on the left to authorize a faculty member&apos;s
                Google email. Public self-registration remains blocked for all
                unlisted emails.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400 bg-[#0B1224]/60">
                    <th className="py-3 px-4">Faculty / Email</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-sm">
                  {accounts.map((acc) => {
                    const isBusy = busyKey === acc.accountKey;
                    const confirmingDelete =
                      confirmDeleteKey === acc.accountKey;
                    return (
                      <tr
                        key={acc.accountKey}
                        className="hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-100">
                            {acc.displayName}
                          </div>
                          <div className="text-xs text-slate-400 font-mono">
                            {acc.email}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-300 text-xs">
                          {acc.department}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleRole(acc)}
                            title="Click to switch role between FACULTY and ADMIN"
                            className="font-mono text-xs text-blue-300 hover:text-blue-200 underline underline-offset-2 disabled:opacity-50"
                          >
                            {acc.role}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono">
                          <span
                            className={
                              acc.status === 'ACTIVE'
                                ? 'text-emerald-400'
                                : acc.status === 'DISABLED'
                                ? 'text-rose-400'
                                : 'text-amber-300'
                            }
                          >
                            {acc.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {confirmingDelete ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteAccount(acc)}
                                className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium whitespace-nowrap"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs whitespace-nowrap"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleStatus(acc)}
                                className="px-2.5 py-1 rounded bg-[#080D1A] hover:bg-slate-800 border border-slate-700/80 text-xs text-slate-200 whitespace-nowrap disabled:opacity-50"
                              >
                                {acc.status === 'DISABLED'
                                  ? 'Enable'
                                  : 'Disable'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setConfirmDeleteKey(acc.accountKey)
                                }
                                aria-label={`Remove ${acc.email}`}
                                className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800/70 disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
