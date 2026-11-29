/**
 * External Python FastAPI Machine-Learning API Contract (v1.0.0)
 *
 * Defines strict request/response schemas, separate Semester 1 and Semester 2-8
 * endpoints, health-check contract, and runtime response validation.
 *
 * IMPORTANT:
 * - No fabricated accuracy, precision, recall, or F1 scores are included.
 * - Semester 1 payloads omit SGPA and CGPA completely (never sent as 0).
 */

import type { StudentEvaluationInput } from './predictionProxy.ts';

export const FASTAPI_ML_CONTRACT_VERSION = '1.0.0';

export const FASTAPI_ENDPOINTS = {
  health: '/health',
  semester1: '/api/v1/predict/semester-1',
  semester2to8: '/api/v1/predict/semester-2-8',
  semester1Batch: '/api/v1/predict/semester-1/batch',
  semester2to8Batch: '/api/v1/predict/semester-2-8/batch',
} as const;

export interface FastApiSemester1Request {
  student_id: string;
  student_name: string;
  current_semester: 1;
  attendance_percent: number;
  internal_marks: number;
  assignment_marks: number;
  previous_backlogs: number;
}

export interface FastApiSemester2To8Request {
  student_id: string;
  student_name: string;
  current_semester: number;
  previous_semester_sgpa: number;
  overall_cgpa: number;
  attendance_percent: number;
  internal_marks: number;
  assignment_marks: number;
  previous_backlogs: number;
}

export interface FastApiPredictionResponse {
  academic_risk: 'At Risk' | 'Not At Risk';
  performance_category: 'Excellent' | 'Good' | 'Average' | 'Poor';
  academic_score: number;
  risk_score: number;
  prediction_reasons: string[];
  faculty_recommendations: string[];
  model_version: string;
  prediction_status?: string;
  prediction_source?: string;
  endpoint_used?: string;
}

export interface FastApiHealthResponse {
  status: 'ready' | 'degraded' | 'unavailable';
  service?: string;
  models?: {
    semester1?: {
      available: boolean;
      model_version?: string | null;
      message?: string;
    };
    semester2to8?: {
      available: boolean;
      model_version?: string | null;
      message?: string;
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

export function getFastApiContractSpec(): FastApiContractSpec {
  return {
    contractVersion: FASTAPI_ML_CONTRACT_VERSION,
    authentication: {
      mechanism: 'Server-side shared API key via environment variable PYTHON_ML_API_KEY',
      headers: ['Authorization: Bearer <key>', 'X-API-Key: <key>', 'X-Contract-Version: 1.0.0'],
      serverSideOnly: true,
    },
    endpoints: { ...FASTAPI_ENDPOINTS },
    semester1PayloadFields: [
      'student_id',
      'student_name',
      'current_semester (1)',
      'attendance_percent (0-100)',
      'internal_marks (0-50)',
      'assignment_marks (0-10)',
      'previous_backlogs (0-50)',
    ],
    semester2to8PayloadFields: [
      'student_id',
      'student_name',
      'current_semester (2-8)',
      'previous_semester_sgpa (0-10)',
      'overall_cgpa (0-10)',
      'attendance_percent (0-100)',
      'internal_marks (0-50)',
      'assignment_marks (0-10)',
      'previous_backlogs (0-50)',
    ],
    responseFields: [
      'academic_risk ("At Risk" | "Not At Risk")',
      'performance_category ("Excellent" | "Good" | "Average" | "Poor")',
      'academic_score (0-100)',
      'risk_score (0-100)',
      'prediction_reasons (string[])',
      'faculty_recommendations (string[])',
      'model_version (non-empty string)',
      'prediction_status ("ML_PREDICTED")',
    ],
    failurePolicy:
      'Strict fail-closed: when PYTHON_ML_API_URL is configured, failed, timed-out, or unavailable ML predictions return an explicit 503/502 error and never silently fall back to rule-based scoring.',
  };
}

export function toFastApiSemester1Payload(
  input: StudentEvaluationInput
): FastApiSemester1Request {
  if (input.currentSemester !== 1) {
    throw new Error('Semester 1 payload builder called for non-Semester 1 student.');
  }
  return {
    student_id: input.studentId,
    student_name: input.studentName,
    current_semester: 1,
    attendance_percent: input.attendancePercent,
    internal_marks: input.internalMarks,
    assignment_marks: input.assignmentMarks,
    previous_backlogs: input.previousBacklogs,
  };
}

export function toFastApiSemester2To8Payload(
  input: StudentEvaluationInput
): FastApiSemester2To8Request {
  if (
    input.currentSemester < 2 ||
    input.currentSemester > 8 ||
    input.previousSemesterSgpa === null ||
    input.overallCgpa === null
  ) {
    throw new Error(
      'Semester 2-8 payload builder requires semester 2-8 and valid SGPA/CGPA.'
    );
  }
  return {
    student_id: input.studentId,
    student_name: input.studentName,
    current_semester: input.currentSemester,
    previous_semester_sgpa: input.previousSemesterSgpa,
    overall_cgpa: input.overallCgpa,
    attendance_percent: input.attendancePercent,
    internal_marks: input.internalMarks,
    assignment_marks: input.assignmentMarks,
    previous_backlogs: input.previousBacklogs,
  };
}

export function validateFastApiPredictionResponse(
  raw: unknown,
  endpointUsed: string
):
  | {
      valid: true;
      data: {
        academicRisk: 'At Risk' | 'Not At Risk';
        performanceCategory: 'Excellent' | 'Good' | 'Average' | 'Poor';
        academicScore: number;
        riskScore: number;
        predictionReasons: string[];
        facultyRecommendations: string[];
        modelVersion: string;
        predictionSource: string;
        predictionStatus: 'ML_PREDICTED';
        predictionEndpoint: string;
      };
    }
  | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'FastAPI response must be a JSON object.' };
  }

  const obj = raw as Record<string, unknown>;
  const academicRisk = obj.academic_risk;
  const performanceCategory = obj.performance_category;
  const academicScore = Number(obj.academic_score);
  const riskScore = Number(obj.risk_score);
  const modelVersion =
    typeof obj.model_version === 'string' ? obj.model_version.trim() : '';

  if (academicRisk !== 'At Risk' && academicRisk !== 'Not At Risk') {
    return {
      valid: false,
      error: 'FastAPI response has invalid academic_risk (expected "At Risk" or "Not At Risk").',
    };
  }

  if (
    performanceCategory !== 'Excellent' &&
    performanceCategory !== 'Good' &&
    performanceCategory !== 'Average' &&
    performanceCategory !== 'Poor'
  ) {
    return {
      valid: false,
      error:
        'FastAPI response has invalid performance_category (expected Excellent, Good, Average, or Poor).',
    };
  }

  if (!Number.isFinite(academicScore) || academicScore < 0 || academicScore > 100) {
    return {
      valid: false,
      error: 'FastAPI response academic_score must be a finite number between 0 and 100.',
    };
  }

  if (!Number.isFinite(riskScore) || riskScore < 0 || riskScore > 100) {
    return {
      valid: false,
      error: 'FastAPI response risk_score must be a finite number between 0 and 100.',
    };
  }

  if (!modelVersion || modelVersion.length > 60) {
    return {
      valid: false,
      error: 'FastAPI response must include a valid non-empty model_version (max 60 chars).',
    };
  }

  const reasons = Array.isArray(obj.prediction_reasons)
    ? obj.prediction_reasons
        .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
        .map((r) => r.trim().slice(0, 300))
        .slice(0, 10)
    : [];

  const recommendations = Array.isArray(obj.faculty_recommendations)
    ? obj.faculty_recommendations
        .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
        .map((r) => r.trim().slice(0, 300))
        .slice(0, 10)
    : [];

  if (reasons.length === 0) {
    return {
      valid: false,
      error: 'FastAPI response must include at least one explanation in prediction_reasons.',
    };
  }

  if (recommendations.length === 0) {
    return {
      valid: false,
      error:
        'FastAPI response must include at least one entry in faculty_recommendations.',
    };
  }

  const rawSource =
    typeof obj.prediction_source === 'string' && obj.prediction_source.trim().length > 0
      ? obj.prediction_source.trim().slice(0, 60)
      : 'FASTAPI_SKLEARN_SERVICE';

  return {
    valid: true,
    data: {
      academicRisk,
      performanceCategory,
      academicScore: Math.round(academicScore * 10) / 10,
      riskScore: Math.round(riskScore * 10) / 10,
      predictionReasons: reasons,
      facultyRecommendations: recommendations,
      modelVersion,
      predictionSource: rawSource,
      predictionStatus: 'ML_PREDICTED',
      predictionEndpoint: endpointUsed.slice(0, 80),
    },
  };
}
