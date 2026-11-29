import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { verifyFirebaseBearerToken } from './server/lib/verifyFirebaseToken.ts';
import { getFastApiContractSpec } from './server/services/predictionContract.ts';
import {
  BatchValidationError,
  evaluateStudentBatch,
  evaluateStudentPerformance,
  getPredictionEngineConfig,
  MlServiceError,
  probeExternalMlHealth,
  validateStudentInput,
} from './server/services/predictionProxy.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'student-performance-prediction-backend',
      phase: 6,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/prediction/config', (_req, res) => {
    res.json(getPredictionEngineConfig());
  });

  app.get('/api/prediction/contract', (_req, res) => {
    res.json(getFastApiContractSpec());
  });

  app.get('/api/prediction/ml-health', async (req, res) => {
    try {
      await verifyFirebaseBearerToken(req.headers.authorization);
    } catch (authErr) {
      const msg =
        authErr instanceof Error ? authErr.message : 'Unauthorized request.';
      res.status(401).json({ error: msg });
      return;
    }

    const healthStatus = await probeExternalMlHealth();
    res.json(healthStatus);
  });

  app.post('/api/prediction/evaluate', async (req, res) => {
    try {
      await verifyFirebaseBearerToken(req.headers.authorization);
    } catch (authErr) {
      const msg =
        authErr instanceof Error ? authErr.message : 'Unauthorized request.';
      res.status(401).json({ error: msg });
      return;
    }

    const body =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>)
        : {};
    const validation = validateStudentInput(body);
    if (validation.valid === false) {
      res.status(400).json({ error: validation.error });
      return;
    }

    try {
      const result = await evaluateStudentPerformance(validation.data);
      res.json({
        input: validation.data,
        prediction: result,
      });
    } catch (err) {
      if (err instanceof MlServiceError) {
        res.status(err.statusCode).json({
          error: err.message,
          predictionStatus: err.predictionStatus,
          errorCode: err.errorCode,
          endpointAttempted: err.endpointAttempted,
          fallbackUsed: err.fallbackUsed,
        });
        return;
      }
      const msg =
        err instanceof Error ? err.message : 'Prediction evaluation failed.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/prediction/evaluate-batch', async (req, res) => {
    try {
      await verifyFirebaseBearerToken(req.headers.authorization);
    } catch (authErr) {
      const msg =
        authErr instanceof Error ? authErr.message : 'Unauthorized request.';
      res.status(401).json({ error: msg });
      return;
    }

    const rawRows =
      req.body &&
      typeof req.body === 'object' &&
      Array.isArray((req.body as { rows?: unknown }).rows)
        ? ((req.body as { rows: unknown[] }).rows as unknown[])
        : null;

    if (!rawRows || rawRows.length === 0) {
      res.status(400).json({ error: 'Provide a non-empty rows array.' });
      return;
    }

    if (rawRows.length > 500) {
      res
        .status(400)
        .json({ error: 'Batch size exceeds the 500-row limit per upload.' });
      return;
    }

    const formattedRows = rawRows.map((entry, idx) => {
      const obj =
        entry && typeof entry === 'object'
          ? (entry as Record<string, unknown>)
          : {};
      const rowNumber =
        typeof obj.rowNumber === 'number' ? obj.rowNumber : idx + 2;
      const data =
        obj.data && typeof obj.data === 'object'
          ? (obj.data as Record<string, unknown>)
          : obj;
      return { rowNumber, data };
    });

    const rawValidationConfig =
      req.body &&
      typeof req.body === 'object' &&
      req.body.validationConfig &&
      typeof req.body.validationConfig === 'object'
        ? (req.body.validationConfig as {
            internalMaxMarks?: unknown;
            assignmentMaxMarks?: unknown;
          })
        : undefined;

    const validationConfig = rawValidationConfig
      ? {
          internalMaxMarks:
            typeof rawValidationConfig.internalMaxMarks === 'number'
              ? rawValidationConfig.internalMaxMarks
              : undefined,
          assignmentMaxMarks:
            typeof rawValidationConfig.assignmentMaxMarks === 'number'
              ? rawValidationConfig.assignmentMaxMarks
              : undefined,
        }
      : undefined;

    try {
      const result = await evaluateStudentBatch(formattedRows, {
        validationConfig,
        strictValidation: true,
      });
      res.json(result);
    } catch (err) {
      if (err instanceof BatchValidationError) {
        res.status(400).json({
          error: err.message,
          invalid: err.invalid,
          duplicateStudentIds: err.duplicateStudentIds,
        });
        return;
      }
      if (err instanceof MlServiceError) {
        res.status(err.statusCode).json({
          error: err.message,
          predictionStatus: err.predictionStatus,
          errorCode: err.errorCode,
          endpointAttempted: err.endpointAttempted,
          fallbackUsed: err.fallbackUsed,
        });
        return;
      }
      const msg =
        err instanceof Error ? err.message : 'Batch evaluation failed.';
      res.status(502).json({ error: msg });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
