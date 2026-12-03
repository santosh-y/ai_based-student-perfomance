import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { sortStudentRecordsNewestFirst } from '../lib/analyticsHelpers';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { StudentRecord } from '../types/academic';

function isLegacyDemoRecord(record: StudentRecord): boolean {
  if (record.isDemo === true) return true;
  if (/^DEMO-/i.test(record.studentId)) return true;
  if (
    /^STU\d{3,4}$/i.test(record.studentId) &&
    /^Student \d+$/i.test(record.studentName)
  ) {
    return true;
  }
  return false;
}

export function useStudentRecords() {
  const { user, isBootstrapAdmin, isAuthReady } = useAuth();
  const [records, setRecords] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthReady || !user) {
      setRecords([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const collectionPath = 'students';
    const studentsQuery = isBootstrapAdmin
      ? query(collection(db, collectionPath), orderBy('updatedAt', 'desc'))
      : query(
          collection(db, collectionPath),
          where('ownerUid', '==', user.uid)
        );

    const unsubscribe = onSnapshot(
      studentsQuery,
      (snapshot) => {
        const items = snapshot.docs
          .map((d) => d.data() as StudentRecord)
          .filter((r) => !isLegacyDemoRecord(r));
        setRecords(sortStudentRecordsNewestFirst(items));
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );

    return () => unsubscribe();
  }, [isAuthReady, user, isBootstrapAdmin]);

  const deleteStudentRecord = async (recordId: string) => {
    const docPath = `students/${recordId}`;
    try {
      await deleteDoc(doc(db, 'students', recordId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  };

  const clearAllRecords = async (targetRecords: StudentRecord[]) => {
    const BATCH_LIMIT = 400;
    for (let i = 0; i < targetRecords.length; i += BATCH_LIMIT) {
      const chunk = targetRecords.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const rec of chunk) {
        batch.delete(doc(db, 'students', rec.recordId));
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, 'students');
      }
    }
  };

  return {
    records,
    loading,
    deleteStudentRecord,
    clearAllRecords,
  };
}
