import {
  collection,
  doc,
  getDocsFromServer,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  DEMO_TOTAL_TARGET,
  generateSyntheticDemoStudents,
} from '../lib/demoDataGenerator';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

const BATCH_SIZE = 200; // Controlled batch size well below Firestore's 500-op batch ceiling

export interface DemoBatchProgress {
  phase: 'checking' | 'writing' | 'deleting' | 'verifying' | 'completed';
  processed: number;
  total: number;
  succeeded: number;
  failed: number;
  currentBatch: number;
  totalBatches: number;
}

export interface DemoGenerationSummary {
  generatedCount: number;
  succeededCount: number;
  failedCount: number;
  verifiedSavedCount: number;
  semesterCounts: Record<number, number>;
}

export interface DemoDeletionSummary {
  deletedCount: number;
  remainingDemoCount: number;
}

async function fetchDemoSnapshotsFromServer(
  ownerUid: string,
  isBootstrapAdmin: boolean
): Promise<QueryDocumentSnapshot<DocumentData>[]> {
  const collectionPath = 'students';
  const q = isBootstrapAdmin
    ? query(collection(db, collectionPath), where('isDemo', '==', true))
    : query(collection(db, collectionPath), where('ownerUid', '==', ownerUid));

  try {
    const snapshot = await getDocsFromServer(q);
    return snapshot.docs.filter((d) => d.data().isDemo === true);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionPath);
  }
}

export async function getVerifiedDemoRecordCount(
  ownerUid: string,
  isBootstrapAdmin: boolean
): Promise<number> {
  const docs = await fetchDemoSnapshotsFromServer(ownerUid, isBootstrapAdmin);
  return docs.length;
}

export async function generateAndSaveDemoDataset(params: {
  ownerUid: string;
  isBootstrapAdmin: boolean;
  onProgress?: (progress: DemoBatchProgress) => void;
}): Promise<DemoGenerationSummary> {
  const { ownerUid, isBootstrapAdmin, onProgress } = params;

  onProgress?.({
    phase: 'checking',
    processed: 0,
    total: DEMO_TOTAL_TARGET,
    succeeded: 0,
    failed: 0,
    currentBatch: 0,
    totalBatches: Math.ceil(DEMO_TOTAL_TARGET / BATCH_SIZE),
  });

  const existingDemoDocs = await fetchDemoSnapshotsFromServer(
    ownerUid,
    isBootstrapAdmin
  );
  if (existingDemoDocs.length > 0) {
    throw new Error(
      `${existingDemoDocs.length} synthetic demo records already exist in Firestore. Delete existing demo data first to prevent duplicate records.`
    );
  }

  const records = generateSyntheticDemoStudents(ownerUid);
  if (records.length !== DEMO_TOTAL_TARGET) {
    throw new Error(
      `Generator produced ${records.length} records instead of ${DEMO_TOTAL_TARGET}.`
    );
  }

  const totalBatches = Math.ceil(records.length / BATCH_SIZE);
  let succeededCount = 0;
  let failedCount = 0;
  const semesterCounts: Record<number, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
    7: 0,
    8: 0,
  };

  for (let batchIdx = 0; batchIdx < totalBatches; batchIdx += 1) {
    const start = batchIdx * BATCH_SIZE;
    const chunk = records.slice(start, start + BATCH_SIZE);
    const batch = writeBatch(db);

    for (const rec of chunk) {
      const docRef = doc(db, 'students', rec.recordId);
      const payload: Record<string, unknown> = {
        recordId: rec.recordId,
        studentId: rec.studentId,
        studentName: rec.studentName,
        currentSemester: rec.currentSemester,
        attendancePercent: rec.attendancePercent,
        internalMarks: rec.internalMarks,
        assignmentMarks: rec.assignmentMarks,
        previousBacklogs: rec.previousBacklogs,
        academicRisk: rec.academicRisk,
        performanceCategory: rec.performanceCategory,
        academicScore: rec.academicScore,
        riskScore: rec.riskScore,
        predictionReasons: rec.predictionReasons,
        facultyRecommendations: rec.facultyRecommendations,
        predictionSource: rec.predictionSource,
        modelVersion: rec.modelVersion,
        predictionStatus: rec.predictionStatus,
        predictionEndpoint: rec.predictionEndpoint,
        isDemo: true,
        ownerUid: rec.ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (rec.currentSemester === 1) {
        payload.previousSemesterSgpa = null;
        payload.overallCgpa = null;
      } else {
        payload.previousSemesterSgpa = rec.previousSemesterSgpa;
        payload.overallCgpa = rec.overallCgpa;
      }

      batch.set(docRef, payload);
    }

    try {
      await batch.commit();
      succeededCount += chunk.length;
      for (const rec of chunk) {
        semesterCounts[rec.currentSemester] =
          (semesterCounts[rec.currentSemester] ?? 0) + 1;
      }
    } catch (err) {
      failedCount += chunk.length;
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }

    onProgress?.({
      phase: 'writing',
      processed: start + chunk.length,
      total: records.length,
      succeeded: succeededCount,
      failed: failedCount,
      currentBatch: batchIdx + 1,
      totalBatches,
    });

    if (batchIdx < totalBatches - 1) {
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
  }

  onProgress?.({
    phase: 'verifying',
    processed: records.length,
    total: records.length,
    succeeded: succeededCount,
    failed: failedCount,
    currentBatch: totalBatches,
    totalBatches,
  });

  const verifiedDocs = await fetchDemoSnapshotsFromServer(
    ownerUid,
    isBootstrapAdmin
  );

  onProgress?.({
    phase: 'completed',
    processed: records.length,
    total: records.length,
    succeeded: succeededCount,
    failed: failedCount,
    currentBatch: totalBatches,
    totalBatches,
  });

  return {
    generatedCount: records.length,
    succeededCount,
    failedCount,
    verifiedSavedCount: verifiedDocs.length,
    semesterCounts,
  };
}

export async function deleteAllDemoRecords(params: {
  ownerUid: string;
  isBootstrapAdmin: boolean;
  onProgress?: (progress: DemoBatchProgress) => void;
}): Promise<DemoDeletionSummary> {
  const { ownerUid, isBootstrapAdmin, onProgress } = params;

  onProgress?.({
    phase: 'checking',
    processed: 0,
    total: 0,
    succeeded: 0,
    failed: 0,
    currentBatch: 0,
    totalBatches: 0,
  });

  // Strict guard: only snapshots explicitly marked isDemo === true are eligible
  const demoSnapshots = (
    await fetchDemoSnapshotsFromServer(ownerUid, isBootstrapAdmin)
  ).filter((snap) => snap.data().isDemo === true);

  if (demoSnapshots.length === 0) {
    return { deletedCount: 0, remainingDemoCount: 0 };
  }

  const total = demoSnapshots.length;
  const totalBatches = Math.ceil(total / BATCH_SIZE);
  let deletedCount = 0;

  for (let batchIdx = 0; batchIdx < totalBatches; batchIdx += 1) {
    const start = batchIdx * BATCH_SIZE;
    const chunk = demoSnapshots.slice(start, start + BATCH_SIZE);
    const batch = writeBatch(db);

    for (const snap of chunk) {
      if (snap.data().isDemo === true) {
        batch.delete(snap.ref);
      }
    }

    try {
      await batch.commit();
      deletedCount += chunk.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'students');
    }

    onProgress?.({
      phase: 'deleting',
      processed: start + chunk.length,
      total,
      succeeded: deletedCount,
      failed: 0,
      currentBatch: batchIdx + 1,
      totalBatches,
    });

    if (batchIdx < totalBatches - 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  onProgress?.({
    phase: 'verifying',
    processed: total,
    total,
    succeeded: deletedCount,
    failed: 0,
    currentBatch: totalBatches,
    totalBatches,
  });

  const remainingDocs = await fetchDemoSnapshotsFromServer(
    ownerUid,
    isBootstrapAdmin
  );

  onProgress?.({
    phase: 'completed',
    processed: total,
    total,
    succeeded: deletedCount,
    failed: 0,
    currentBatch: totalBatches,
    totalBatches,
  });

  return {
    deletedCount,
    remainingDemoCount: remainingDocs.length,
  };
}
