import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { sortStudentRecordsNewestFirst } from '../lib/analyticsHelpers';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { StudentRecord } from '../types/academic';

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
          .filter((r) => r.isDemo !== true);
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

  return {
    records,
    loading,
    deleteStudentRecord,
  };
}
