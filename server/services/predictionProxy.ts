/**
 * Modular Prediction Service Adapter (Backend)
 *
 * Prepared for external Python FastAPI / Scikit-learn microservice integration.
 * - Routes Semester 1 and Semester 2-8 students to separate FastAPI endpoints.
 * - Attaches server-side API key headers (never exposed to browser clients).
 * - Enforces strict no-silent-fallback: when PYTHON_ML_API_URL is configured,
 *   any ML failure or unavailable model returns an explicit 503/502/504 error
 *   and NEVER silently falls back to rule-based scoring.
 * - When PYTHON_ML_API_URL is unset, stays usable in Demo Rule-Based Standby mode.
 */

import { randomUUID } from 'node:crypto';
import {
  FASTAPI_ENDPOINTS,
  FASTAPI_ML_CONTRACT_VERSION,
  toFastApiSemester1Payload,
  toFastApiSemester2To8Payload,
  validateFastApiPredictionResponse,
  type FastApiHealthResponse,
} from './predictionContract.ts';

export type PredictionStatusCode = 'ML_PREDICTED' | 'DEMO_RULE_BASED';

export interface StudentEvaluationInput {
  studentId: string;
  studentName: string;
  branch?: 'CSE';
  section?: 'A' | 'B' | 'C';
  currentSemester: number;
  previousSemesterSgpa: number | null;
  overallCgpa: number | null;
  attendancePercent: number;
  internalMarks: number;
  assignmentMarks: number;
  previousBacklogs: number;
}

export interface StudentEvaluationResult {
  academicRisk: 'At Risk' | 'Not At Risk';
  performanceCategory: 'Excellent' | 'Good' | 'Average' | 'Poor';
  academicScore: number;
  riskScore: number;
  predictionReasons: string[];
  facultyRecommendations: string[];
  predictionSource: string;
  modelVersion: string;
  predictionStatus: PredictionStatusCode;
  predictionEndpoint: string;
  isDemoPrediction: boolean;
}

export interface ValidationLimitsConfig {
  internalMaxMarks: number;
  assignmentMaxMarks: number;
}

export interface PredictionEngineConfig {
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
  validationLimits: ValidationLimitsConfig;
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

export class MlServiceError extends Error {
  readonly statusCode: 502 | 503 | 504;
  readonly predictionStatus: 'ML_UNAVAILABLE' | 'ML_ERROR';
  readonly errorCode: string;
  readonly endpointAttempted: string;
  readonly fallbackUsed = false;

  constructor(params: {
    message: string;
    statusCode: 502 | 503 | 504;
    predictionStatus: 'ML_UNAVAILABLE' | 'ML_ERROR';
    errorCode: string;
    endpointAttempted: string;
  }) {
    super(params.message);
    this.name = 'MlServiceError';
    this.statusCode = params.statusCode;
    this.predictionStatus = params.predictionStatus;
    this.errorCode = params.errorCode;
    this.endpointAttempted = params.endpointAttempted;
  }
}

export class BatchValidationError extends Error {
  readonly invalid: { rowNumber: number; error: string }[];
  readonly duplicateStudentIds: string[];

  constructor(
    message: string,
    invalid: { rowNumber: number; error: string }[],
    duplicateStudentIds: string[]
  ) {
    super(message);
    this.name = 'BatchValidationError';
    this.invalid = invalid;
    this.duplicateStudentIds = duplicateStudentIds;
  }
}

export interface ExternalMlRuntimeOptions {
  baseUrl?: string;
  apiKey?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  validationConfig?: Partial<ValidationLimitsConfig>;
  strictValidation?: boolean;
}

function getConfiguredTimeoutMs(override?: number): number {
  const raw = override ?? Number(process.env.PYTHON_ML_API_TIMEOUT_MS || '8000');
  if (!Number.isFinite(raw)) return 8000;
  return Math.min(30000, Math.max(1000, Math.round(raw)));
}

export function validateConfiguredMlBaseUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new MlServiceError({
      message: 'Configured PYTHON_ML_API_URL is not a valid URL.',
      statusCode: 503,
      predictionStatus: 'ML_UNAVAILABLE',
      errorCode: 'INVALID_ML_BASE_URL',
      endpointAttempted: 'configuration',
    });
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new MlServiceError({
      message: 'PYTHON_ML_API_URL must use http:// or https://.',
      statusCode: 503,
      predictionStatus: 'ML_UNAVAILABLE',
      errorCode: 'UNSUPPORTED_ML_PROTOCOL',
      endpointAttempted: 'configuration',
    });
  }

  if (parsed.username || parsed.password) {
    throw new MlServiceError({
      message: 'PYTHON_ML_API_URL must not contain embedded credentials; use PYTHON_ML_API_KEY instead.',
      statusCode: 503,
      predictionStatus: 'ML_UNAVAILABLE',
      errorCode: 'EMBEDDED_CREDENTIALS_DISALLOWED',
      endpointAttempted: 'configuration',
    });
  }

  return parsed;
}

function buildMlRequestHeaders(apiKey?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Contract-Version': FASTAPI_ML_CONTRACT_VERSION,
    'X-Request-Id': randomUUID(),
  };

  const resolvedKey = (apiKey ?? process.env.PYTHON_ML_API_KEY ?? '').trim();
  if (resolvedKey) {
    headers.Authorization = `Bearer ${resolvedKey}`;
    headers['X-API-Key'] = resolvedKey;
  }

  return headers;
}

export function resolveValidationLimits(
  override?: Partial<ValidationLimitsConfig>
): ValidationLimitsConfig {
  const envInternal = Number(process.env.INTERNAL_MARKS_MAX || '50');
  const envAssignment = Number(process.env.ASSIGNMENT_MARKS_MAX || '10');
  const rawInternal = override?.internalMaxMarks ?? envInternal;
  const rawAssignment = override?.assignmentMaxMarks ?? envAssignment;

  const internalMaxMarks =
    Number.isFinite(rawInternal) && rawInternal >= 1 && rawInternal <= 50
      ? Math.round(rawInternal * 100) / 100
      : 50;
  const assignmentMaxMarks =
    Number.isFinite(rawAssignment) && rawAssignment >= 1 && rawAssignment <= 10
      ? Math.round(rawAssignment * 100) / 100
      : 10;

  return { internalMaxMarks, assignmentMaxMarks };
}

export function getPredictionEngineConfig(): PredictionEngineConfig {
  const rawUrl = process.env.PYTHON_ML_API_URL?.trim() || '';
  const hasExternalApi = rawUrl.length > 0;
  const hasApiKey = Boolean(process.env.PYTHON_ML_API_KEY?.trim());

  return {
    mode: hasExternalApi ? 'external-fastapi-ml' : 'demo-rule-based-standby',
    externalApiConfigured: hasExternalApi,
    apiKeyConfigured: hasApiKey,
    contractVersion: FASTAPI_ML_CONTRACT_VERSION,
    endpoints: { ...FASTAPI_ENDPOINTS },
    timeoutMs: getConfiguredTimeoutMs(),
    fallbackPolicy: 'STRICT_NO_SILENT_FALLBACK',
    validationLimits: resolveValidationLimits(),
    semesterRules: {
      semester1HidesGpa: true,
      treatMissingSemester1GpaAsZero: false,
    },
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundOneDecimal(val: number): number {
  return Math.round(val * 10) / 10;
}

export function validateStudentInput(
  raw: Record<string, unknown>,
  limits?: Partial<ValidationLimitsConfig>
): { valid: true; data: StudentEvaluationInput } | { valid: false; error: string } {
  const resolvedLimits = resolveValidationLimits(limits);
  const studentId = typeof raw.studentId === 'string' ? raw.studentId.trim() : '';
  const studentName = typeof raw.studentName === 'string' ? raw.studentName.trim() : '';
  const rawBranch = typeof raw.branch === 'string' ? raw.branch.trim().toUpperCase() : 'CSE';
  const rawSection = typeof raw.section === 'string' ? raw.section.trim().toUpperCase() : 'A';
  const currentSemester = Number(raw.currentSemester);
  const attendancePercent = Number(raw.attendancePercent);
  const internalMarks = Number(raw.internalMarks);
  const assignmentMarks = Number(raw.assignmentMarks);
  const previousBacklogs = Number(raw.previousBacklogs);

  if (rawBranch !== 'CSE') {
    return {
      valid: false,
      error: 'Only CSE branch is supported.',
    };
  }

  if (rawSection !== 'A' && rawSection !== 'B' && rawSection !== 'C') {
    return {
      valid: false,
      error: 'Section must be A, B, or C.',
    };
  }

  const branch: 'CSE' = 'CSE';
  const section: 'A' | 'B' | 'C' = rawSection;

  if (!/^[a-zA-Z0-9_-]{2,40}$/.test(studentId)) {
    return {
      valid: false,
      error:
        'Student ID must be 2–40 characters using only letters, numbers, hyphens, or underscores.',
    };
  }

  if (studentName.length < 2 || studentName.length > 120) {
    return {
      valid: false,
      error: 'Student Name must be between 2 and 120 characters.',
    };
  }

  if (!Number.isInteger(currentSemester) || currentSemester < 1 || currentSemester > 8) {
    return {
      valid: false,
      error: 'Semester must be a whole number between 1 and 8.',
    };
  }

  if (!Number.isFinite(attendancePercent) || attendancePercent < 0 || attendancePercent > 100) {
    return {
      valid: false,
      error: 'Attendance must be a number between 0 and 100.',
    };
  }

  if (
    !Number.isFinite(internalMarks) ||
    internalMarks < 0 ||
    internalMarks > resolvedLimits.internalMaxMarks
  ) {
    return {
      valid: false,
      error: `Internal Marks must be a number between 0 and ${resolvedLimits.internalMaxMarks}.`,
    };
  }

  if (
    !Number.isFinite(assignmentMarks) ||
    assignmentMarks < 0 ||
    assignmentMarks > resolvedLimits.assignmentMaxMarks
  ) {
    return {
      valid: false,
      error: `Assignment Marks must be a number between 0 and ${resolvedLimits.assignmentMaxMarks}.`,
    };
  }

  if (!Number.isInteger(previousBacklogs) || previousBacklogs < 0 || previousBacklogs > 50) {
    return {
      valid: false,
      error: 'Previous Backlogs must be a whole number between 0 and 50.',
    };
  }

  if (currentSemester === 1) {
    return {
      valid: true,
      data: {
        studentId,
        studentName,
        branch,
        section,
        currentSemester: 1,
        previousSemesterSgpa: null,
        overallCgpa: null,
        attendancePercent,
        internalMarks,
        assignmentMarks,
        previousBacklogs,
      },
    };
  }

  const previousSemesterSgpa = Number(raw.previousSemesterSgpa);
  const overallCgpa = Number(raw.overallCgpa);

  if (
    raw.previousSemesterSgpa === null ||
    raw.previousSemesterSgpa === undefined ||
    raw.previousSemesterSgpa === '' ||
    !Number.isFinite(previousSemesterSgpa) ||
    previousSemesterSgpa < 0 ||
    previousSemesterSgpa > 10
  ) {
    return {
      valid: false,
      error: 'Previous Semester SGPA must be between 0 and 10 for Semesters 2–8.',
    };
  }

  if (
    raw.overallCgpa === null ||
    raw.overallCgpa === undefined ||
    raw.overallCgpa === '' ||
    !Number.isFinite(overallCgpa) ||
    overallCgpa < 0 ||
    overallCgpa > 10
  ) {
    return {
      valid: false,
      error: 'Overall CGPA must be between 0 and 10 for Semesters 2–8.',
    };
  }

  return {
    valid: true,
    data: {
      studentId,
      studentName,
      branch,
      section,
      currentSemester,
      previousSemesterSgpa,
      overallCgpa,
      attendancePercent,
      internalMarks,
      assignmentMarks,
      previousBacklogs,
    },
  };
}

/**
 * Temporary deterministic rule-based demo evaluator.
 * Only used when PYTHON_ML_API_URL is unconfigured (Standby Mode).
 * Never silently invoked when an external ML service call fails.
 */
export function runDemoRuleBasedPrediction(
  input: StudentEvaluationInput
): StudentEvaluationResult {
  const attendanceNorm = clamp(input.attendancePercent, 0, 100);
  const internalNorm = clamp((input.internalMarks / 50) * 100, 0, 100);
  const assignmentNorm = clamp((input.assignmentMarks / 10) * 100, 0, 100);

  const reasons: string[] = [];
  const recommendations: string[] = [];

  let weightedBase = 0;
  if (input.currentSemester === 1) {
    weightedBase =
      attendanceNorm * 0.3 + internalNorm * 0.5 + assignmentNorm * 0.2;
    reasons.push(
      'Semester 1 profile: Previous SGPA and Overall CGPA are excluded rather than treated as zero.'
    );
  } else {
    const sgpaNorm = clamp(((input.previousSemesterSgpa ?? 0) / 10) * 100, 0, 100);
    const cgpaNorm = clamp(((input.overallCgpa ?? 0) / 10) * 100, 0, 100);
    weightedBase =
      sgpaNorm * 0.25 +
      cgpaNorm * 0.2 +
      attendanceNorm * 0.2 +
      internalNorm * 0.25 +
      assignmentNorm * 0.1;

    if ((input.previousSemesterSgpa ?? 0) < 5.5) {
      reasons.push(
        `Previous Semester SGPA (${input.previousSemesterSgpa}) indicates recent academic difficulty.`
      );
      recommendations.push(
        'Review course load and schedule mid-semester academic progress check-ins.'
      );
    } else if ((input.previousSemesterSgpa ?? 0) >= 8.0) {
      reasons.push(
        `Strong Previous Semester SGPA (${input.previousSemesterSgpa}/10) supports positive trajectory.`
      );
    }

    if ((input.overallCgpa ?? 0) < 5.5) {
      reasons.push(
        `Overall CGPA (${input.overallCgpa}/10) is below the 5.5 cumulative benchmark.`
      );
      recommendations.push(
        'Develop a semester-long GPA recovery plan with target scores per course.'
      );
    }
  }

  const backlogPenalty = Math.min(30, input.previousBacklogs * 7.5);
  const academicScore = roundOneDecimal(
    clamp(weightedBase - backlogPenalty, 0, 100)
  );

  let riskBoost = 0;
  if (input.attendancePercent < 75) {
    riskBoost += input.attendancePercent < 65 ? 18 : 10;
    reasons.push(
      `Attendance (${input.attendancePercent}%) is below the 75% minimum requirement.`
    );
    recommendations.push(
      'Notify faculty advisor and monitor weekly attendance until compliance exceeds 75%.'
    );
  } else {
    reasons.push(
      `Attendance (${input.attendancePercent}%) meets institutional participation standards.`
    );
  }

  if (input.internalMarks < 20) {
    riskBoost += 14;
    reasons.push(
      `Internal Marks (${input.internalMarks}/50) are below the 40% internal passing threshold.`
    );
    recommendations.push(
      'Assign targeted remedial tutoring and practice assessments prior to final exams.'
    );
  } else if (input.internalMarks >= 40) {
    reasons.push(
      `High Internal Marks (${input.internalMarks}/50) reflect strong subject mastery.`
    );
  }

  if (input.assignmentMarks < 5) {
    riskBoost += 8;
    reasons.push(
      `Assignment Marks (${input.assignmentMarks}/10) show incomplete or low-scoring coursework.`
    );
    recommendations.push(
      'Require structured check-ins for upcoming lab and assignment deadlines.'
    );
  }

  if (input.previousBacklogs > 0) {
    riskBoost += Math.min(24, input.previousBacklogs * 8);
    reasons.push(
      `Student carries ${input.previousBacklogs} previous backlog${
        input.previousBacklogs === 1 ? '' : 's'
      }, adding exam clearance load.`
    );
    recommendations.push(
      'Prioritize backlog clearance timetable alongside current semester coursework.'
    );
  }

  const riskScore = roundOneDecimal(
    clamp(100 - academicScore + riskBoost * 0.45, 0, 100)
  );

  const isAtRisk =
    riskScore >= 45 ||
    input.attendancePercent < 75 ||
    input.internalMarks < 20 ||
    input.previousBacklogs >= 2 ||
    (input.currentSemester >= 2 && (input.overallCgpa ?? 10) < 5.5);

  const academicRisk = isAtRisk ? 'At Risk' : 'Not At Risk';

  let performanceCategory: 'Excellent' | 'Good' | 'Average' | 'Poor' = 'Average';
  if (academicScore >= 80) {
    performanceCategory = 'Excellent';
  } else if (academicScore >= 65) {
    performanceCategory = 'Good';
  } else if (academicScore >= 50) {
    performanceCategory = 'Average';
  } else {
    performanceCategory = 'Poor';
  }

  if (recommendations.length === 0) {
    recommendations.push(
      'Continue regular faculty check-ins and encourage participation in peer mentoring or advanced electives.'
    );
  }

  const predictionEndpoint =
    input.currentSemester === 1 ? 'demo://semester-1' : 'demo://semester-2-8';

  return {
    academicRisk,
    performanceCategory,
    academicScore,
    riskScore,
    predictionReasons: reasons.slice(0, 10),
    facultyRecommendations: recommendations.slice(0, 10),
    predictionSource: 'DEMO_RULE_BASED_V1',
    modelVersion: 'DEMO_RULE_BASED_V1',
    predictionStatus: 'DEMO_RULE_BASED',
    predictionEndpoint,
    isDemoPrediction: true,
  };
}

async function callFastApiEndpoint(params: {
  baseUrl: URL;
  endpointPath: string;
  method: 'GET' | 'POST';
  body?: unknown;
  apiKey?: string;
  timeoutMs: number;
  fetchFn: typeof fetch;
}): Promise<{ status: number; json: unknown }> {
  const targetUrl = new URL(params.endpointPath, params.baseUrl).toString();
  const headers = buildMlRequestHeaders(params.apiKey);

  let response: Response;
  try {
    response = await params.fetchFn(targetUrl, {
      method: params.method,
      headers,
      body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
      signal: AbortSignal.timeout(params.timeoutMs),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new MlServiceError({
      message: isTimeout
        ? `External FastAPI ML service timed out after ${params.timeoutMs}ms on ${params.endpointPath}. Rule-based scoring was NOT substituted.`
        : `Unable to reach the external FastAPI ML service on ${params.endpointPath}. Rule-based scoring was NOT substituted.`,
      statusCode: isTimeout ? 504 : 503,
      predictionStatus: 'ML_UNAVAILABLE',
      errorCode: isTimeout ? 'ML_SERVICE_TIMEOUT' : 'ML_SERVICE_UNREACHABLE',
      endpointAttempted: params.endpointPath,
    });
  }

  let parsedBody: unknown = null;
  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    const detail =
      parsedBody &&
      typeof parsedBody === 'object' &&
      'detail' in parsedBody &&
      typeof (parsedBody as { detail: unknown }).detail === 'string'
        ? (parsedBody as { detail: string }).detail
        : parsedBody &&
          typeof parsedBody === 'object' &&
          'error' in parsedBody &&
          typeof (parsedBody as { error: unknown }).error === 'string'
        ? (parsedBody as { error: string }).error
        : null;

    if (response.status === 503 || response.status === 502 || response.status === 504) {
      throw new MlServiceError({
        message:
          detail ||
          `ML model is currently unavailable on ${params.endpointPath} (HTTP ${response.status}). Rule-based scoring was NOT substituted.`,
        statusCode: 503,
        predictionStatus: 'ML_UNAVAILABLE',
        errorCode: 'ML_MODEL_UNAVAILABLE',
        endpointAttempted: params.endpointPath,
      });
    }

    throw new MlServiceError({
      message:
        detail ||
        `External FastAPI ML service rejected the request on ${params.endpointPath} (HTTP ${response.status}). Rule-based scoring was NOT substituted.`,
      statusCode: 502,
      predictionStatus: 'ML_ERROR',
      errorCode: `ML_HTTP_${response.status}`,
      endpointAttempted: params.endpointPath,
    });
  }

  return { status: response.status, json: parsedBody };
}

/**
 * Modular Prediction Entrypoint
 * - When PYTHON_ML_API_URL is set, routes Semester 1 and Semesters 2-8 to separate
 *   FastAPI endpoints and fails explicitly without silent fallback if ML fails.
 * - When PYTHON_ML_API_URL is unset, uses the clearly labeled Demo Standby engine.
 */
export async function evaluateStudentPerformance(
  input: StudentEvaluationInput,
  options: ExternalMlRuntimeOptions = {}
): Promise<StudentEvaluationResult> {
  const rawUrl = (options.baseUrl ?? process.env.PYTHON_ML_API_URL ?? '').trim();

  if (!rawUrl) {
    return runDemoRuleBasedPrediction(input);
  }

  const baseUrl = validateConfiguredMlBaseUrl(rawUrl);
  const timeoutMs = getConfiguredTimeoutMs(options.timeoutMs);
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  const isSem1 = input.currentSemester === 1;
  const endpointPath = isSem1
    ? FASTAPI_ENDPOINTS.semester1
    : FASTAPI_ENDPOINTS.semester2to8;
  const requestPayload = isSem1
    ? toFastApiSemester1Payload(input)
    : toFastApiSemester2To8Payload(input);

  const { json } = await callFastApiEndpoint({
    baseUrl,
    endpointPath,
    method: 'POST',
    body: requestPayload,
    apiKey: options.apiKey,
    timeoutMs,
    fetchFn,
  });

  const validated = validateFastApiPredictionResponse(json, endpointPath);
  if (validated.valid === false) {
    throw new MlServiceError({
      message: `Invalid ML prediction payload from ${endpointPath}: ${validated.error} Rule-based scoring was NOT substituted.`,
      statusCode: 502,
      predictionStatus: 'ML_ERROR',
      errorCode: 'INVALID_ML_RESPONSE_SCHEMA',
      endpointAttempted: endpointPath,
    });
  }

  return {
    ...validated.data,
    isDemoPrediction: false,
  };
}

export interface BatchEvaluationItemResult {
  rowNumber: number;
  input: StudentEvaluationInput;
  prediction: StudentEvaluationResult;
}

async function evaluateFastApiSemesterGroupBatch(params: {
  baseUrl: URL;
  batchEndpoint: string;
  singleEndpoint: string;
  rows: { rowNumber: number; input: StudentEvaluationInput }[];
  buildPayload: (input: StudentEvaluationInput) => unknown;
  apiKey?: string;
  timeoutMs: number;
  fetchFn: typeof fetch;
}): Promise<BatchEvaluationItemResult[]> {
  if (params.rows.length === 0) return [];

  const targetBatchUrl = new URL(params.batchEndpoint, params.baseUrl).toString();
  const headers = buildMlRequestHeaders(params.apiKey);

  let response: Response;
  try {
    response = await params.fetchFn(targetBatchUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        rows: params.rows.map((r) => ({
          row_number: r.rowNumber,
          student: params.buildPayload(r.input),
        })),
      }),
      signal: AbortSignal.timeout(params.timeoutMs),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new MlServiceError({
      message: isTimeout
        ? `External FastAPI ML batch service timed out on ${params.batchEndpoint}. Rule-based scoring was NOT substituted.`
        : `Unable to reach the external FastAPI ML service on ${params.batchEndpoint}. Rule-based scoring was NOT substituted.`,
      statusCode: isTimeout ? 504 : 503,
      predictionStatus: 'ML_UNAVAILABLE',
      errorCode: isTimeout ? 'ML_SERVICE_TIMEOUT' : 'ML_SERVICE_UNREACHABLE',
      endpointAttempted: params.batchEndpoint,
    });
  }

  // If the FastAPI microservice only implements the single-student endpoint so far,
  // route each row explicitly to that FastAPI endpoint (still never falling back to demo rules).
  if (response.status === 404 || response.status === 405) {
    const results: BatchEvaluationItemResult[] = [];
    for (const row of params.rows) {
      const { json } = await callFastApiEndpoint({
        baseUrl: params.baseUrl,
        endpointPath: params.singleEndpoint,
        method: 'POST',
        body: params.buildPayload(row.input),
        apiKey: params.apiKey,
        timeoutMs: params.timeoutMs,
        fetchFn: params.fetchFn,
      });
      const validated = validateFastApiPredictionResponse(
        json,
        params.singleEndpoint
      );
      if (validated.valid === false) {
        throw new MlServiceError({
          message: `Invalid ML response for row ${row.rowNumber} on ${params.singleEndpoint}: ${validated.error}`,
          statusCode: 502,
          predictionStatus: 'ML_ERROR',
          errorCode: 'INVALID_ML_RESPONSE_SCHEMA',
          endpointAttempted: params.singleEndpoint,
        });
      }
      results.push({
        rowNumber: row.rowNumber,
        input: row.input,
        prediction: { ...validated.data, isDemoPrediction: false },
      });
    }
    return results;
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new MlServiceError({
      message: `External FastAPI batch endpoint ${params.batchEndpoint} returned HTTP ${response.status}. Rule-based scoring was NOT substituted.`,
      statusCode: response.status === 503 ? 503 : 502,
      predictionStatus: response.status === 503 ? 'ML_UNAVAILABLE' : 'ML_ERROR',
      errorCode: `ML_HTTP_${response.status}`,
      endpointAttempted: params.batchEndpoint,
    });
  }

  const rawResults =
    body &&
    typeof body === 'object' &&
    Array.isArray((body as { results?: unknown }).results)
      ? ((body as { results: unknown[] }).results as unknown[])
      : null;

  if (!rawResults || rawResults.length !== params.rows.length) {
    throw new MlServiceError({
      message: `Invalid batch response from ${params.batchEndpoint}: expected ${params.rows.length} prediction entries.`,
      statusCode: 502,
      predictionStatus: 'ML_ERROR',
      errorCode: 'INVALID_ML_BATCH_SCHEMA',
      endpointAttempted: params.batchEndpoint,
    });
  }

  const rowMap = new Map(params.rows.map((r) => [r.rowNumber, r.input]));
  const out: BatchEvaluationItemResult[] = [];

  for (let i = 0; i < rawResults.length; i += 1) {
    const item = rawResults[i] as Record<string, unknown>;
    const rowNum =
      typeof item?.row_number === 'number'
        ? item.row_number
        : params.rows[i].rowNumber;
    const matchedInput = rowMap.get(rowNum) ?? params.rows[i].input;
    const rawPred = item?.prediction ?? item;
    const validated = validateFastApiPredictionResponse(
      rawPred,
      params.batchEndpoint
    );
    if (validated.valid === false) {
      throw new MlServiceError({
        message: `Invalid ML response for row ${rowNum} on ${params.batchEndpoint}: ${validated.error}`,
        statusCode: 502,
        predictionStatus: 'ML_ERROR',
        errorCode: 'INVALID_ML_RESPONSE_SCHEMA',
        endpointAttempted: params.batchEndpoint,
      });
    }
    out.push({
      rowNumber: rowNum,
      input: matchedInput,
      prediction: { ...validated.data, isDemoPrediction: false },
    });
  }

  return out;
}

export async function evaluateStudentBatch(
  rows: { rowNumber: number; data: Record<string, unknown> }[],
  options: ExternalMlRuntimeOptions = {}
): Promise<{
  evaluated: BatchEvaluationItemResult[];
  invalid: { rowNumber: number; error: string }[];
}> {
  const validRows: { rowNumber: number; input: StudentEvaluationInput }[] = [];
  const invalid: { rowNumber: number; error: string }[] = [];
  const seenStudentIds = new Map<string, number>();
  const duplicateStudentIds = new Set<string>();
  const resolvedLimits = resolveValidationLimits(options.validationConfig);

  for (const row of rows) {
    const check = validateStudentInput(row.data, resolvedLimits);
    if (check.valid === false) {
      invalid.push({ rowNumber: row.rowNumber, error: check.error });
      continue;
    }

    const normalizedKey = check.data.studentId.toLowerCase();
    const firstRow = seenStudentIds.get(normalizedKey);
    if (firstRow !== undefined) {
      duplicateStudentIds.add(check.data.studentId);
      invalid.push({
        rowNumber: row.rowNumber,
        error: `Duplicate Student ID "${check.data.studentId}" (first seen on row ${firstRow}).`,
      });
      continue;
    }

    seenStudentIds.set(normalizedKey, row.rowNumber);
    validRows.push({ rowNumber: row.rowNumber, input: check.data });
  }

  if (options.strictValidation && invalid.length > 0) {
    throw new BatchValidationError(
      `Dataset failed strict validation (${invalid.length} invalid row${
        invalid.length === 1 ? '' : 's'
      }). Predictions were not executed.`,
      invalid,
      Array.from(duplicateStudentIds)
    );
  }

  const rawUrl = (options.baseUrl ?? process.env.PYTHON_ML_API_URL ?? '').trim();
  if (!rawUrl) {
    const evaluated = validRows.map((row) => ({
      rowNumber: row.rowNumber,
      input: row.input,
      prediction: runDemoRuleBasedPrediction(row.input),
    }));
    return { evaluated, invalid };
  }

  const baseUrl = validateConfiguredMlBaseUrl(rawUrl);
  const timeoutMs = getConfiguredTimeoutMs(options.timeoutMs);
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  const sem1Rows = validRows.filter((r) => r.input.currentSemester === 1);
  const sem2To8Rows = validRows.filter((r) => r.input.currentSemester >= 2);

  const [sem1Evaluated, sem2To8Evaluated] = await Promise.all([
    evaluateFastApiSemesterGroupBatch({
      baseUrl,
      batchEndpoint: FASTAPI_ENDPOINTS.semester1Batch,
      singleEndpoint: FASTAPI_ENDPOINTS.semester1,
      rows: sem1Rows,
      buildPayload: toFastApiSemester1Payload,
      apiKey: options.apiKey,
      timeoutMs,
      fetchFn,
    }),
    evaluateFastApiSemesterGroupBatch({
      baseUrl,
      batchEndpoint: FASTAPI_ENDPOINTS.semester2to8Batch,
      singleEndpoint: FASTAPI_ENDPOINTS.semester2to8,
      rows: sem2To8Rows,
      buildPayload: toFastApiSemester2To8Payload,
      apiKey: options.apiKey,
      timeoutMs,
      fetchFn,
    }),
  ]);

  const combined = [...sem1Evaluated, ...sem2To8Evaluated].sort(
    (a, b) => a.rowNumber - b.rowNumber
  );

  return { evaluated: combined, invalid };
}

export async function probeExternalMlHealth(
  options: ExternalMlRuntimeOptions = {}
): Promise<MlServiceHealthStatus> {
  const checkedAt = new Date().toISOString();
  const rawUrl = (options.baseUrl ?? process.env.PYTHON_ML_API_URL ?? '').trim();
  const apiKeyConfigured = Boolean(
    (options.apiKey ?? process.env.PYTHON_ML_API_KEY ?? '').trim()
  );

  if (!rawUrl) {
    return {
      status: 'DEMO_STANDBY',
      externalApiConfigured: false,
      apiKeyConfigured: false,
      contractVersion: FASTAPI_ML_CONTRACT_VERSION,
      checkedAt,
      message:
        'External FastAPI ML URL is not configured. App remains usable in Demo Rule-Based Standby mode.',
      models: {
        semester1: {
          available: false,
          modelVersion: 'DEMO_RULE_BASED_V1',
          endpoint: FASTAPI_ENDPOINTS.semester1,
        },
        semester2to8: {
          available: false,
          modelVersion: 'DEMO_RULE_BASED_V1',
          endpoint: FASTAPI_ENDPOINTS.semester2to8,
        },
      },
    };
  }

  try {
    const baseUrl = validateConfiguredMlBaseUrl(rawUrl);
    const timeoutMs = getConfiguredTimeoutMs(options.timeoutMs);
    const fetchFn = options.fetchFn ?? globalThis.fetch;

    const { json } = await callFastApiEndpoint({
      baseUrl,
      endpointPath: FASTAPI_ENDPOINTS.health,
      method: 'GET',
      apiKey: options.apiKey,
      timeoutMs,
      fetchFn,
    });

    const health = (json ?? {}) as FastApiHealthResponse;
    const sem1 = health.models?.semester1;
    const sem2to8 = health.models?.semester2to8;
    const sem1Avail = Boolean(sem1?.available);
    const sem2Avail = Boolean(sem2to8?.available);

    let derivedStatus: MlServiceHealthStatus['status'] = 'ML_UNAVAILABLE';
    if (health.status === 'ready' && sem1Avail && sem2Avail) {
      derivedStatus = 'ML_READY';
    } else if (sem1Avail || sem2Avail || health.status === 'degraded') {
      derivedStatus = 'ML_DEGRADED';
    }

    return {
      status: derivedStatus,
      externalApiConfigured: true,
      apiKeyConfigured,
      contractVersion: FASTAPI_ML_CONTRACT_VERSION,
      checkedAt,
      message:
        derivedStatus === 'ML_READY'
          ? 'External Python FastAPI models for Semester 1 and Semesters 2–8 are ready.'
          : derivedStatus === 'ML_DEGRADED'
          ? 'External FastAPI service responded in degraded state; check individual semester model availability.'
          : 'External FastAPI service reported models as unavailable.',
      models: {
        semester1: {
          available: sem1Avail,
          modelVersion: sem1?.model_version ?? null,
          endpoint: FASTAPI_ENDPOINTS.semester1,
        },
        semester2to8: {
          available: sem2Avail,
          modelVersion: sem2to8?.model_version ?? null,
          endpoint: FASTAPI_ENDPOINTS.semester2to8,
        },
      },
    };
  } catch (err) {
    return {
      status: 'ML_UNAVAILABLE',
      externalApiConfigured: true,
      apiKeyConfigured,
      contractVersion: FASTAPI_ML_CONTRACT_VERSION,
      checkedAt,
      message:
        err instanceof Error
          ? err.message
          : 'External FastAPI ML service could not be reached.',
      models: {
        semester1: {
          available: false,
          modelVersion: null,
          endpoint: FASTAPI_ENDPOINTS.semester1,
        },
        semester2to8: {
          available: false,
          modelVersion: null,
          endpoint: FASTAPI_ENDPOINTS.semester2to8,
        },
      },
    };
  }
}
