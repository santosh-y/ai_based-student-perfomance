import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  canAccessRoute,
  emailToAccountKey,
  formatFirebaseAuthError,
  isValidInstitutionalEmail,
} from '../src/lib/authHelpers.ts';

test('emailToAccountKey normalizes emails into valid Firestore document IDs', () => {
  const key = emailToAccountKey('  Prof.Ananya+CS@College.EDU ');
  assert.equal(key, 'prof_ananya_cs_college_edu');
  assert.match(key, /^[a-zA-Z0-9_-]+$/);
});

test('isValidInstitutionalEmail validates email structure and length', () => {
  assert.equal(isValidInstitutionalEmail('faculty@college.edu'), true);
  assert.equal(isValidInstitutionalEmail('bad-email'), false);
  assert.equal(isValidInstitutionalEmail('a@b'), false);
});

test('canAccessRoute blocks unauthenticated users from all protected dashboard routes', () => {
  const routes = [
    'dashboard',
    'individual-prediction',
    'bulk-prediction',
    'student-records',
    'analytics',
    'about',
    'admin',
  ] as const;

  for (const route of routes) {
    const result = canAccessRoute(route, false, null);
    assert.equal(result.allowed, false, `Expected ${route} to block unauthenticated access`);
    assert.ok(result.reason && result.reason.length > 0);
  }
});

test('canAccessRoute restricts Admin Panel to ADMIN and allows FACULTY on faculty routes', () => {
  assert.equal(canAccessRoute('admin', true, 'FACULTY').allowed, false);
  assert.equal(canAccessRoute('admin', true, 'ADMIN').allowed, true);
  assert.equal(canAccessRoute('dashboard', true, 'FACULTY').allowed, true);
  assert.equal(canAccessRoute('student-records', true, 'FACULTY').allowed, true);
});

test('formatFirebaseAuthError produces clear messages for common Firebase Auth errors', () => {
  assert.match(
    formatFirebaseAuthError({ code: 'auth/popup-blocked' }),
    /blocked the Google sign-in popup/i
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/user-disabled' }),
    /disabled/i
  );
});

test('firestore.rules enforces no public self-registration and faculty record isolation', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /hasActiveAuthorizedAccount\(\)/);
  assert.match(rules, /allow create: if isAdmin\(\)/);
  assert.match(rules, /existing\(\)\.ownerUid == request\.auth\.uid \|\| isAdmin\(\)/);
  assert.match(rules, /resource\.data\.ownerUid == request\.auth\.uid \|\| isBootstrapAdmin\(\)/);
});
