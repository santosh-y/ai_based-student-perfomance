# External Python FastAPI ML Service API Contract (v1.0.0)

This Node.js backend proxies authenticated prediction requests from the AI-Based Student Performance Prediction System to an external Python FastAPI / Scikit-learn microservice configured via server-side environment variables.

## Server-Side Environment Configuration

Set these variables exclusively on the Node.js server (never in `VITE_*` browser variables):

- `PYTHON_ML_API_URL`: Base URL of the FastAPI service (e.g., `https://ml-service.example.edu`). When unset, the application stays usable in **Demo Rule-Based Standby** mode (`DEMO_RULE_BASED_V1`).
- `PYTHON_ML_API_KEY`: Shared server-to-server secret sent in both `Authorization: Bearer <key>` and `X-API-Key: <key>` headers.
- `PYTHON_ML_API_TIMEOUT_MS`: Request timeout in milliseconds (default `8000`, range `1000`–`30000`).

## Failure & No-Silent-Fallback Policy

When `PYTHON_ML_API_URL` is configured:
- Every evaluation **must** be answered by the external FastAPI service.
- If the FastAPI service is unreachable, times out, returns `4xx`/`5xx`, reports an unavailable model, or returns an invalid JSON payload, the Node backend returns HTTP `503` / `502` / `504` with `predictionStatus: "ML_UNAVAILABLE"` or `"ML_ERROR"` and `fallbackUsed: false`.
- **Rule-based scoring is never silently substituted for a failed ML prediction.**

## Endpoints

### 1. Service & Model Health (`GET /health`)

Response (`200 OK`):

```json
{
  "status": "ready",
  "service": "student-performance-fastapi",
  "models": {
    "semester1": {
      "available": true,
      "model_version": "sem1-rf-v1.0.0"
    },
    "semester2to8": {
      "available": true,
      "model_version": "sem2-8-gb-v1.2.0"
    }
  }
}
```

### 2. Semester 1 Prediction (`POST /api/v1/predict/semester-1`)

Semester 1 requests omit `previous_semester_sgpa` and `overall_cgpa` completely (never passed as `0`).

Request body:

```json
{
  "student_id": "CS2026001",
  "student_name": "Ananya Rao",
  "current_semester": 1,
  "attendance_percent": 86.5,
  "internal_marks": 41.0,
  "assignment_marks": 8.5,
  "previous_backlogs": 0
}
```

### 3. Semesters 2–8 Prediction (`POST /api/v1/predict/semester-2-8`)

Request body:

```json
{
  "student_id": "CS2024014",
  "student_name": "Karthik Menon",
  "current_semester": 4,
  "previous_semester_sgpa": 7.8,
  "overall_cgpa": 7.65,
  "attendance_percent": 82.0,
  "internal_marks": 36.0,
  "assignment_marks": 8.0,
  "previous_backlogs": 0
}
```

### 4. Batch Endpoints

- `POST /api/v1/predict/semester-1/batch`
- `POST /api/v1/predict/semester-2-8/batch`

Request body:

```json
{
  "rows": [
    {
      "row_number": 2,
      "student": { "...": "semester-specific payload" }
    }
  ]
}
```

Response body:

```json
{
  "results": [
    {
      "row_number": 2,
      "prediction": { "...": "standard prediction response" }
    }
  ]
}
```

### Standard Single Prediction Response

```json
{
  "academic_risk": "Not At Risk",
  "performance_category": "Good",
  "academic_score": 78.4,
  "risk_score": 21.6,
  "prediction_reasons": [
    "Attendance and internal marks exceed institutional benchmarks."
  ],
  "faculty_recommendations": [
    "Continue current coursework schedule."
  ],
  "model_version": "sem2-8-gb-v1.2.0",
  "prediction_status": "ML_PREDICTED",
  "prediction_source": "FASTAPI_SKLEARN_SERVICE"
}
```
