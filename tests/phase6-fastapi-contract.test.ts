import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FASTAPI_ENDPOINTS,
  FASTAPI_ML_CONTRACT_VERSION,
  getFastApiContractSpec,
  toFastApiSemester1Payload,
  toFastApiSemester2To8Payload,
  validateFastApiPredictionResponse,
} from '../server/services/predictionContract.ts';
import {
  evaluateStudentBatch,
  evaluateStudentPerformance,
  getPredictionEngineConfig,
  MlServiceError,
  probeExternalMlHealth,
  type StudentEvaluationInput,
} from '../server/services/predictionProxy.ts';

const SEM1_INPUT: StudentEvaluationInput = {
  studentId: 'CS2026-101',
  studentName: 'Ananya Rao',
  currentSemester: 1,
  previousSemesterSgpa: null,
  overallCgpa: null,
  attendancePercent: 88,
  internalMarks: 41,
  assignmentMarks: 8.5,
  previousBacklogs: 0,
};

const SEM4_INPUT: StudentEvaluationInput = {
  studentId: 'CS2024-402',
  studentName: 'Karthik Menon',
  currentSemester: 4,
  previousSemesterSgpa: 7.9,
  overallCgpa: 7.7,
  attendancePercent: 84,
  internalMarks: 37,
  assignmentMarks: 8,
  previousBacklogs: 0,
};

test('FastAPI contract defines separate Semester 1 and Semester 2-8 endpoints without fake ML metrics', () => {
  const contract = getFastApiContractSpec();
  assert.equal(contract.contractVersion, FASTAPI_ML_CONTRACT_VERSION);
  assert.equal(contract.endpoints.semester1, '/api/v1/predict/semester-1');
  assert.equal(contract.endpoints.semester2to8, '/api/v1/predict/semester-2-8');
  assert.notEqual(contract.endpoints.semester1, contract.endpoints.semester2to8);
  assert.equal(contract.authentication.serverSideOnly, true);

  const joined = JSON.stringify(contract).toLowerCase();
  assert.equal(joined.includes('accuracy'), false);
  assert.equal(joined.includes('f1'), false);
  assert.equal(joined.includes('precision'), false);
  assert.equal(joined.includes('recall'), false);
});

test('Semester 1 FastAPI payload strictly omits SGPA and CGPA while Semester 2-8 includes them', () => {
  const sem1Payload = toFastApiSemester1Payload(SEM1_INPUT);
  assert.equal('previous_semester_sgpa' in sem1Payload, false);
  assert.equal('overall_cgpa' in sem1Payload, false);
  assert.equal(sem1Payload.current_semester, 1);

  const sem4Payload = toFastApiSemester2To8Payload(SEM4_INPUT);
  assert.equal(sem4Payload.current_semester, 4);
  assert.equal(sem4Payload.previous_semester_sgpa, 7.9);
  assert.equal(sem4Payload.overall_cgpa, 7.7);
});

test('evaluateStudentPerformance routes Sem 1 and Sem 2-8 to separate FastAPI endpoints with server-side auth headers', async () => {
  const recordedCalls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    recordedCalls.push({ url, headers, body });

    const isSem1 = url.endsWith(FASTAPI_ENDPOINTS.semester1);
    return new Response(
      JSON.stringify({
        academic_risk: 'Not At Risk',
        performance_category: isSem1 ? 'Excellent' : 'Good',
        academic_score: isSem1 ? 85.5 : 78.2,
        risk_score: isSem1 ? 14.5 : 21.8,
        prediction_reasons: ['Model inference succeeded.'],
        faculty_recommendations: ['Maintain coursework schedule.'],
        model_version: isSem1 ? 'sem1-rf-v1.0.0' : 'sem2-8-gb-v1.2.0',
        prediction_status: 'ML_PREDICTED',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const sem1Result = await evaluateStudentPerformance(SEM1_INPUT, {
    baseUrl: 'https://ml.campus.edu',
    apiKey: 'secret-server-token',
    fetchFn: mockFetch,
  });

  const sem4Result = await evaluateStudentPerformance(SEM4_INPUT, {
    baseUrl: 'https://ml.campus.edu',
    apiKey: 'secret-server-token',
    fetchFn: mockFetch,
  });

  assert.equal(recordedCalls[0].url, 'https://ml.campus.edu/api/v1/predict/semester-1');
  assert.equal('previous_semester_sgpa' in recordedCalls[0].body, false);
  assert.equal(recordedCalls[0].headers.Authorization, 'Bearer secret-server-token');
  assert.equal(recordedCalls[0].headers['X-API-Key'], 'secret-server-token');
  assert.equal(sem1Result.modelVersion, 'sem1-rf-v1.0.0');
  assert.equal(sem1Result.predictionStatus, 'ML_PREDICTED');
  assert.equal(sem1Result.predictionEndpoint, '/api/v1/predict/semester-1');
  assert.equal(sem1Result.isDemoPrediction, false);

  assert.equal(recordedCalls[1].url, 'https://ml.campus.edu/api/v1/predict/semester-2-8');
  assert.equal(recordedCalls[1].body.previous_semester_sgpa, 7.9);
  assert.equal(sem4Result.modelVersion, 'sem2-8-gb-v1.2.0');
  assert.equal(sem4Result.predictionStatus, 'ML_PREDICTED');
  assert.equal(sem4Result.predictionEndpoint, '/api/v1/predict/semester-2-8');
});

test('Failed or unavailable ML service throws MlServiceError and NEVER silently falls back to rule-based scoring', async () => {
  const unavailableFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ detail: 'Semester 1 model artifact not loaded.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });

  await assert.rejects(
    () =>
      evaluateStudentPerformance(SEM1_INPUT, {
        baseUrl: 'https://ml.campus.edu',
        fetchFn: unavailableFetch,
      }),
    (err: unknown) => {
      assert.ok(err instanceof MlServiceError);
      assert.equal(err.statusCode, 503);
      assert.equal(err.predictionStatus, 'ML_UNAVAILABLE');
      assert.equal(err.endpointAttempted, '/api/v1/predict/semester-1');
      assert.equal(err.fallbackUsed, false);
      return true;
    }
  );

  const networkErrorFetch: typeof fetch = async () => {
    throw new Error('ECONNREFUSED');
  };

  await assert.rejects(
    () =>
      evaluateStudentBatch(
        [
          { rowNumber: 2, data: { ...SEM1_INPUT } },
          { rowNumber: 3, data: { ...SEM4_INPUT } },
        ],
        {
          baseUrl: 'https://ml.campus.edu',
          fetchFn: networkErrorFetch,
        }
      ),
    (err: unknown) => {
      assert.ok(err instanceof MlServiceError);
      assert.equal(err.predictionStatus, 'ML_UNAVAILABLE');
      assert.equal(err.fallbackUsed, false);
      return true;
    }
  );
});

test('validateFastApiPredictionResponse rejects incomplete or out-of-bounds ML responses', () => {
  const bad = validateFastApiPredictionResponse(
    {
      academic_risk: 'At Risk',
      performance_category: 'Poor',
      academic_score: 140,
      risk_score: 80,
      prediction_reasons: ['Reason'],
      faculty_recommendations: ['Rec'],
      model_version: 'v1',
    },
    '/api/v1/predict/semester-1'
  );
  assert.equal(bad.valid, false);
});

test('probeExternalMlHealth reports ML_READY when FastAPI models are loaded and DEMO_STANDBY when unconfigured', async () => {
  const standby = await probeExternalMlHealth({ baseUrl: '' });
  assert.equal(standby.status, 'DEMO_STANDBY');
  assert.equal(standby.externalApiConfigured, false);

  const readyHealth = await probeExternalMlHealth({
    baseUrl: 'https://ml.campus.edu',
    apiKey: 'secret',
    fetchFn: async () =>
      new Response(
        JSON.stringify({
          status: 'ready',
          models: {
            semester1: { available: true, model_version: 'sem1-v1.0' },
            semester2to8: { available: true, model_version: 'sem2-8-v1.1' },
          },
        }),
        { status: 200 }
      ),
  });
  assert.equal(readyHealth.status, 'ML_READY');
  assert.equal(readyHealth.models.semester1.available, true);
  assert.equal(readyHealth.models.semester1.modelVersion, 'sem1-v1.0');
  assert.equal(readyHealth.models.semester2to8.modelVersion, 'sem2-8-v1.1');
});

test('getPredictionEngineConfig never exposes secret API keys or internal URLs', () => {
  const config = getPredictionEngineConfig();
  assert.equal('externalApiUrl' in config, false);
  assert.equal('apiKey' in config, false);
  assert.equal(config.fallbackPolicy, 'STRICT_NO_SILENT_FALLBACK');
});
