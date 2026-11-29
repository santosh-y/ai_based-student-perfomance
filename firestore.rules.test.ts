/**
 * Dirty Dozen Security Rule Verification Spec
 * Documents the 12 adversarial payloads that must return PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: string;
  title: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    title: 'Unauthenticated student record creation',
    collectionPath: '/students/rec_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { studentId: 'STU001', studentName: 'Test Student' },
  },
  {
    id: 'DD-02',
    title: 'Unverified email user write',
    collectionPath: '/students/rec_02',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    title: 'Self-assigned admin role during profile creation',
    collectionPath: '/users/user_a',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'user_a', role: 'admin' },
  },
  {
    id: 'DD-04',
    title: 'Faculty user escalating own role to admin on update',
    collectionPath: '/users/user_a',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'admin' },
  },
  {
    id: 'DD-05',
    title: 'Non-admin creating admin marker document',
    collectionPath: '/admins/user_a',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'user_a', email: 'attacker@college.edu' },
  },
  {
    id: 'DD-06',
    title: 'Owner UID spoofing on student record create',
    collectionPath: '/students/rec_06',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerUid: 'victim_uid' },
  },
  {
    id: 'DD-07',
    title: 'Shadow ghost field injection on student record',
    collectionPath: '/students/rec_07',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { isOverrideApproved: true },
  },
  {
    id: 'DD-08',
    title: 'Path variable ID poisoning with invalid characters',
    collectionPath: '/students/bad.id$123',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    title: 'PII blanket read of another user profile',
    collectionPath: '/users/user_b',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    title: 'Cross-owner mutation of another faculty student record',
    collectionPath: '/students/rec_user_b',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { attendancePercent: 99 },
  },
  {
    id: 'DD-11',
    title: 'Out-of-bounds academic field values',
    collectionPath: '/students/rec_11',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { currentSemester: 9, attendancePercent: 150 },
  },
  {
    id: 'DD-12',
    title: 'Client timestamp forgery bypassing request.time',
    collectionPath: '/students/rec_12',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
];
