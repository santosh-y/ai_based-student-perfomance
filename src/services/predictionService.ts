import {
  doc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import type { BulkEvaluatedRow } from '../lib/excelPredictionHelpers';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  CSE_BRANCH,
  CSE_SECTIONS,
  type CseBranch,
  type CseSection,
  type PredictionOutput,
  type StudentAcademicInput,
} from '../types/academic';

export interface BackendHealthStatus {
  status: string;
  service: string;
  phase: number;
  timestamp: string;
}

export interface BackendPredictionConfig {
  mode: 'demo-rule-based-standby' | 'external-fastapi-ml';
  externalApiConfigured: boolean;
  apiKeyConfigured: boolean;
  contractVersion: string;
  endpoints: {
    health: string;
    semester1: string;
    semester2to8: string;
    semester1Batch: string;
    semester2to8Batch: string;
  };
  timeoutMs: number;
  fallbackPolicy: 'STRICT_NO_SILENT_FALLBACK';
  validationLimits?: {
    internalMaxMarks: number;
    assignmentMaxMarks: number;
  };
  semesterRules: {
    semester1HidesGpa: boolean;
    treatMissingSemester1GpaAsZero: boolean;
  };
}

export interface MlServiceHealthStatus {
  status: 'ML_READY' | 'ML_DEGRADED' | 'ML_UNAVAILABLE' | 'DEMO_STANDBY';
  externalApiConfigured: boolean;
  apiKeyConfigured: boolean;
  contractVersion: string;
  checkedAt: string;
  message: string;
  models: {
    semester1: {
      available: boolean;
      modelVersion: string | null;
      endpoint: string;
    };
    semester2to8: {
      available: boolean;
      modelVersion: string | null;
      endpoint: string;
    };
  };
}

export interface FastApiContractSpec {
  contractVersion: string;
  authentication: {
    mechanism: string;
    headers: string[];
    serverSideOnly: boolean;
  };
  endpoints: {
    health: string;
    semester1: string;
    semester2to8: string;
    semester1Batch: string;
    semester2to8Batch: string;
  };
  semester1PayloadFields: string[];
  semester2to8PayloadFields: string[];
  responseFields: string[];
  failurePolicy: string;
}

export class PredictionApiError extends Error {
  readonly predictionStatus?: 'ML_UNAVAILABLE' | 'ML_ERROR';
  readonly errorCode?: string;
  readonly endpointAttempted?: string;
  readonly fallbackUsed?: boolean;

  constructor(
    message: string,
    meta?: {
      predictionStatus?: 'ML_UNAVAILABLE' | 'ML_ERROR';
      errorCode?: string;
      endpointAttempted?: string;
      fallbackUsed?: boolean;
    }
  ) {
    super(message);
    this.name = 'PredictionApiError';
    this.predictionStatus = meta?.predictionStatus;
    this.errorCode = meta?.errorCode;
    this.endpointAttempted = meta?.endpointAttempted;
    this.fallbackUsed = meta?.fallbackUsed;
  }
}

export interface PredictionEvaluationResponse {
  input: StudentAcademicInput;
  prediction: PredictionOutput & { isDemoPrediction?: boolean };
}

export interface StudentFormDraft {
  studentId: string;
  studentName: string;
  branch: CseBranch;
  section: CseSection;
  currentSemester: number;
  previousSemesterSgpa: string;
  overallCgpa: string;
  attendancePercent: string;
  internalMarks: string;
  assignmentMarks: string;
  previousBacklogs: string;
}

export type StudentFieldErrors = Partial<Record<keyof StudentFormDraft, string>>;

/**
 * Enforces domain rule:
 * - Semester 1: SGPA and CGPA are hidden and treated as null (never 0).
 * - Semesters 2-8: Both SGPA and CGPA are required within 0..10.
 */
export function isFirstSemester(semester: number): boolean {
  return semester === 1;
}

export function normalizeStudentInput(
  input: StudentAcademicInput
): StudentAcademicInput {
  if (isFirstSemester(input.currentSemester)) {
    return {
      ...input,
      previousSemesterSgpa: null,
      overallCgpa: null,
    };
  }
  return input;
}

export function validateStudentFormDraft(draft: StudentFormDraft): {
  errors: StudentFieldErrors;
  parsed: StudentAcademicInput | null;
} {
  const errors: StudentFieldErrors = {};

  const studentId = draft.studentId.trim();
  const studentName = draft.studentName.trim();
  const branch = CSE_BRANCH;
  const section = draft.section;
  const semester = Number(draft.currentSemester);

  if (!CSE_SECTIONS.includes(section)) {
    errors.section = 'Select Section A, B, or C.';
  }

  if (!/^[a-zA-Z0-9_-]{2,40}$/.test(studentId)) {
    errors.studentId =
      'Use 2–40 characters (letters, numbers, hyphens, or underscores).';
  }

  if (studentName.length < 2 || studentName.length > 120) {
    errors.studentName = 'Enter a student name between 2 and 120 characters.';
  }

  if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
    errors.currentSemester = 'Select a semester between 1 and 8.';
  }

  let sgpaValue: number | null = null;
  let cgpaValue: number | null = null;

  if (!isFirstSemester(semester)) {
    const rawSgpa = draft.previousSemesterSgpa.trim();
    const rawCgpa = draft.overallCgpa.trim();
    const parsedSgpa = Number(rawSgpa);
    const parsedCgpa = Number(rawCgpa);

    if (
      rawSgpa === '' ||
      !Number.isFinite(parsedSgpa) ||
      parsedSgpa < 0 ||
      parsedSgpa > 10
    ) {
      errors.previousSemesterSgpa =
        'Previous Semester SGPA must be between 0 and 10.';
    } else {
      sgpaValue = parsedSgpa;
    }

    if (
      rawCgpa === '' ||
      !Number.isFinite(parsedCgpa) ||
      parsedCgpa < 0 ||
      parsedCgpa > 10
    ) {
      errors.overallCgpa = 'Overall CGPA must be between 0 and 10.';
    } else {
      cgpaValue = parsedCgpa;
    }
  }

  const rawAttendance = draft.attendancePercent.trim();
  const attendancePercent = Number(rawAttendance);
  if (
    rawAttendance === '' ||
    !Number.isFinite(attendancePercent) ||
    attendancePercent < 0 ||
    attendancePercent > 100
  ) {
    errors.attendancePercent = 'Attendance must be between 0 and 100%.';
  }

  const rawInternal = draft.internalMarks.trim();
  const internalMarks = Number(rawInternal);
  if (
    rawInternal === '' ||
    !Number.isFinite(internalMarks) ||
    internalMarks < 0 ||
    internalMarks > 50
  ) {
    errors.internalMarks = 'Internal marks must be between 0 and 50.';
  }

  const rawAssignment = draft.assignmentMarks.trim();
  const assignmentMarks = Number(rawAssignment);
  if (
    rawAssignment === '' ||
    !Number.isFinite(assignmentMarks) ||
    assignmentMarks < 0 ||
    assignmentMarks > 10
  ) {
    errors.assignmentMarks = 'Assignment marks must be between 0 and 10.';
  }

  const rawBacklogs = draft.previousBacklogs.trim();
  const previousBacklogs = Number(rawBacklogs);
  if (
    rawBacklogs === '' ||
    !Number.isInteger(previousBacklogs) ||
    previousBacklogs < 0 ||
    previousBacklogs > 50
  ) {
    errors.previousBacklogs =
      'Previous backlogs must be a whole number from 0 to 50.';
  }

  if (Object.keys(errors).length > 0) {
    return { errors, parsed: null };
  }

  return {
    errors: {},
    parsed: normalizeStudentInput({
      studentId,
      studentName,
      branch,
      section,
      currentSemester: semester,
      previousSemesterSgpa: sgpaValue,
      overallCgpa: cgpaValue,
      attendancePercent,
      internalMarks,
      assignmentMarks,
      previousBacklogs,
    }),
  };
}

export async function fetchBackendHealth(): Promise<BackendHealthStatus> {
  const response = await fetch('/api/health');
  if (!response.ok) {
    throw new Error(`Backend health check failed (${response.status})`);
  }
  return (await response.json()) as BackendHealthStatus;
}

export async function fetchPredictionConfig(): Promise<BackendPredictionConfig> {
  const response = await fetch('/api/prediction/config');
  if (!response.ok) {
    throw new Error(`Prediction config check failed (${response.status})`);
  }
  return (await response.json()) as BackendPredictionConfig;
}

export async function fetchPredictionContract(): Promise<FastApiContractSpec> {
  const response = await fetch('/api/prediction/contract');
  if (!response.ok) {
    throw new Error(`FastAPI contract fetch failed (${response.status})`);
  }
  return (await response.json()) as FastApiContractSpec;
}

export async function fetchMlServiceHealth(): Promise<MlServiceHealthStatus> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sign in required to check ML service health.');
  }
  const idToken = await currentUser.getIdToken();
  const response = await fetch('/api/prediction/ml-health', {
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (!response.ok) {
    throw new Error(`ML service health probe failed (${response.status})`);
  }
  return (await response.json()) as MlServiceHealthStatus;
}

export async function evaluateStudentViaApi(
  input: StudentAcademicInput
): Promise<PredictionEvaluationResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in to run a student evaluation.');
  }

  const idToken = await currentUser.getIdToken();
  const normalized = normalizeStudentInput(input);

  const response = await fetch('/api/prediction/evaluate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(normalized),
  });

  const payload = (await response.json()) as
    | PredictionEvaluationResponse
    | {
        error?: string;
        predictionStatus?: 'ML_UNAVAILABLE' | 'ML_ERROR';
        errorCode?: string;
        endpointAttempted?: string;
        fallbackUsed?: boolean;
      };

  if (!response.ok) {
    const errPayload = payload as {
      error?: string;
      predictionStatus?: 'ML_UNAVAILABLE' | 'ML_ERROR';
      errorCode?: string;
      endpointAttempted?: string;
      fallbackUsed?: boolean;
    };
    throw new PredictionApiError(
      errPayload.error || `Prediction request failed (${response.status}).`,
      {
        predictionStatus: errPayload.predictionStatus,
        errorCode: errPayload.errorCode,
        endpointAttempted: errPayload.endpointAttempted,
        fallbackUsed: errPayload.fallbackUsed,
      }
    );
  }

  return payload as PredictionEvaluationResponse;
}

export async function saveStudentPredictionToFirestore(
  input: StudentAcademicInput,
  prediction: PredictionOutput,
  ownerUid: string
): Promise<string> {
  const normalized = normalizeStudentInput(input);
  const safeStudentSlug = normalized.studentId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const recordId = `stu_${safeStudentSlug}_${Date.now()}`.slice(0, 128);
  const docPath = `students/${recordId}`;

  const sanitizedReasons = prediction.predictionReasons
    .slice(0, 10)
    .map((r) => String(r).slice(0, 300));
  const sanitizedRecommendations = prediction.facultyRecommendations
    .slice(0, 10)
    .map((r) => String(r).slice(0, 300));

  const documentData: Record<string, unknown> = {
    recordId,
    studentId: normalized.studentId.slice(0, 40),
    studentName: normalized.studentName.slice(0, 120),
    branch: CSE_BRANCH,
    section: CSE_SECTIONS.includes(normalized.section as CseSection)
      ? normalized.section
      : 'A',
    currentSemester: normalized.currentSemester,
    attendancePercent: normalized.attendancePercent,
    internalMarks: normalized.internalMarks,
    assignmentMarks: normalized.assignmentMarks,
    previousBacklogs: normalized.previousBacklogs,
    academicRisk: prediction.academicRisk,
    performanceCategory: prediction.performanceCategory,
    academicScore: prediction.academicScore,
    riskScore: prediction.riskScore,
    predictionReasons: sanitizedReasons,
    facultyRecommendations: sanitizedRecommendations,
    predictionSource: String(
      prediction.predictionSource || 'DEMO_RULE_BASED_V1'
    ).slice(0, 60),
    modelVersion: String(
      prediction.modelVersion || prediction.predictionSource || 'DEMO_RULE_BASED_V1'
    ).slice(0, 60),
    predictionStatus:
      prediction.predictionStatus === 'ML_PREDICTED'
        ? 'ML_PREDICTED'
        : 'DEMO_RULE_BASED',
    predictionEndpoint: String(
      prediction.predictionEndpoint ||
        (normalized.currentSemester === 1
          ? 'demo://semester-1'
          : 'demo://semester-2-8')
    ).slice(0, 80),
    ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (normalized.currentSemester === 1) {
    documentData.previousSemesterSgpa = null;
    documentData.overallCgpa = null;
  } else {
    documentData.previousSemesterSgpa = normalized.previousSemesterSgpa;
    documentData.overallCgpa = normalized.overallCgpa;
  }

  try {
    await setDoc(doc(db, 'students', recordId), documentData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }

  return recordId;
}

export interface BatchApiResponse {
  evaluated: BulkEvaluatedRow[];
  invalid: { rowNumber: number; error: string }[];
}

export async function evaluateStudentBatchViaApi(
  rows: { rowNumber: number; input: StudentAcademicInput }[],
  validationConfig?: { internalMaxMarks: number; assignmentMaxMarks: number }
): Promise<BatchApiResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in to run bulk predictions.');
  }

  const idToken = await currentUser.getIdToken();
  const payloadRows = rows.map((row) => ({
    rowNumber: row.rowNumber,
    data: normalizeStudentInput(row.input),
  }));

  const response = await fetch('/api/prediction/evaluate-batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ rows: payloadRows, validationConfig }),
  });

  const payload = (await response.json()) as
    | BatchApiResponse
    | {
        error?: string;
        predictionStatus?: 'ML_UNAVAILABLE' | 'ML_ERROR';
        errorCode?: string;
        endpointAttempted?: string;
        fallbackUsed?: boolean;
      };

  if (!response.ok) {
    const errPayload = payload as {
      error?: string;
      predictionStatus?: 'ML_UNAVAILABLE' | 'ML_ERROR';
      errorCode?: string;
      endpointAttempted?: string;
      fallbackUsed?: boolean;
    };
    throw new PredictionApiError(
      errPayload.error || `Bulk evaluation failed (${response.status}).`,
      {
        predictionStatus: errPayload.predictionStatus,
        errorCode: errPayload.errorCode,
        endpointAttempted: errPayload.endpointAttempted,
        fallbackUsed: errPayload.fallbackUsed,
      }
    );
  }

  return payload as BatchApiResponse;
}

export async function saveBulkPredictionsToFirestore(
  rows: BulkEvaluatedRow[],
  ownerUid: string
): Promise<BulkEvaluatedRow[]> {
  const BATCH_LIMIT = 400;
  const savedRows: BulkEvaluatedRow[] = [];
  const baseTs = Date.now();

  for (let start = 0; start < rows.length; start += BATCH_LIMIT) {
    const chunk = rows.slice(start, start + BATCH_LIMIT);
    const batch = writeBatch(db);

    chunk.forEach((row, offset) => {
      const normalized = normalizeStudentInput(row.input);
      const safeStudentSlug = normalized.studentId.replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      );
      const recordId = `stu_${safeStudentSlug}_${baseTs}_${start + offset}`.slice(
        0,
        128
      );

      const sanitizedReasons = row.prediction.predictionReasons
        .slice(0, 10)
        .map((r) => String(r).slice(0, 300));
      const sanitizedRecommendations = row.prediction.facultyRecommendations
        .slice(0, 10)
        .map((r) => String(r).slice(0, 300));

      const documentData: Record<string, unknown> = {
        recordId,
        studentId: normalized.studentId.slice(0, 40),
        studentName: normalized.studentName.slice(0, 120),
        branch: CSE_BRANCH,
        section: CSE_SECTIONS.includes(normalized.section as CseSection)
          ? normalized.section
          : 'A',
        currentSemester: normalized.currentSemester,
        attendancePercent: normalized.attendancePercent,
        internalMarks: normalized.internalMarks,
        assignmentMarks: normalized.assignmentMarks,
        previousBacklogs: normalized.previousBacklogs,
        academicRisk: row.prediction.academicRisk,
        performanceCategory: row.prediction.performanceCategory,
        academicScore: row.prediction.academicScore,
        riskScore: row.prediction.riskScore,
        predictionReasons: sanitizedReasons,
        facultyRecommendations: sanitizedRecommendations,
        predictionSource: String(
          row.prediction.predictionSource || 'DEMO_RULE_BASED_V1'
        ).slice(0, 60),
        modelVersion: String(
          row.prediction.modelVersion ||
            row.prediction.predictionSource ||
            'DEMO_RULE_BASED_V1'
        ).slice(0, 60),
        predictionStatus:
          row.prediction.predictionStatus === 'ML_PREDICTED'
            ? 'ML_PREDICTED'
            : 'DEMO_RULE_BASED',
        predictionEndpoint: String(
          row.prediction.predictionEndpoint ||
            (normalized.currentSemester === 1
              ? 'demo://semester-1'
              : 'demo://semester-2-8')
        ).slice(0, 80),
        ownerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (normalized.currentSemester === 1) {
        documentData.previousSemesterSgpa = null;
        documentData.overallCgpa = null;
      } else {
        documentData.previousSemesterSgpa = normalized.previousSemesterSgpa;
        documentData.overallCgpa = normalized.overallCgpa;
      }

      batch.set(doc(db, 'students', recordId), documentData);
      savedRows.push({ ...row, input: normalized, recordId });
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }
  }

  return savedRows;
}
