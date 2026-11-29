import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Lock,
  Play,
  RotateCcw,
  Server,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_EXCEL_VALIDATION_CONFIG,
  downloadExcelTemplate,
  downloadPredictionResultsExcel,
  downloadValidationReportExcel,
  parseExcelArrayBuffer,
  REQUIRED_EXCEL_COLUMNS,
  validateAndParseWorksheetRows,
  type BulkEvaluatedRow,
  type ExcelValidationConfig,
  type ParsedWorkbookResult,
  type ValidationErrorCategory,
} from '../lib/excelPredictionHelpers';
import {
  evaluateStudentBatchViaApi,
  fetchMlServiceHealth,
  fetchPredictionConfig,
  PredictionApiError,
  saveBulkPredictionsToFirestore,
  type BackendPredictionConfig,
  type MlServiceHealthStatus,
} from '../services/predictionService';
import type { NavRouteId } from '../types/academic';

interface BulkPredictionPageProps {
  onNavigate: (route: NavRouteId) => void;
}

const MAX_EXCEL_BYTES = 5 * 1024 * 1024; // 5 MB

const CATEGORY_LABELS: Record<ValidationErrorCategory, string> = {
  MISSING_VALUE: 'Missing Value',
  OUT_OF_RANGE: 'Out of Range',
  DUPLICATE_ID: 'Duplicate ID',
  INVALID_FORMAT: 'Invalid Format',
};

export function BulkPredictionPage({ onNavigate }: BulkPredictionPageProps) {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [internalMaxInput, setInternalMaxInput] = useState<string>(
    String(DEFAULT_EXCEL_VALIDATION_CONFIG.internalMaxMarks)
  );
  const [assignmentMaxInput, setAssignmentMaxInput] = useState<string>(
    String(DEFAULT_EXCEL_VALIDATION_CONFIG.assignmentMaxMarks)
  );

  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsedWorkbook, setParsedWorkbook] =
    useState<ParsedWorkbookResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [mlErrorMeta, setMlErrorMeta] = useState<{
    predictionStatus?: string;
    errorCode?: string;
    endpointAttempted?: string;
    fallbackUsed?: boolean;
  } | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [evaluatedRows, setEvaluatedRows] = useState<BulkEvaluatedRow[]>([]);
  const [savedToFirestore, setSavedToFirestore] = useState(false);
  const [expandedRowNumber, setExpandedRowNumber] = useState<number | null>(
    null
  );
  const [engineConfig, setEngineConfig] =
    useState<BackendPredictionConfig | null>(null);
  const [mlHealth, setMlHealth] = useState<MlServiceHealthStatus | null>(null);

  useEffect(() => {
    let active = true;
    async function loadStatus() {
      try {
        const [cfg, health] = await Promise.all([
          fetchPredictionConfig(),
          fetchMlServiceHealth(),
        ]);
        if (active) {
          setEngineConfig(cfg);
          setMlHealth(health);
          if (cfg.validationLimits) {
            setInternalMaxInput(String(cfg.validationLimits.internalMaxMarks));
            setAssignmentMaxInput(
              String(cfg.validationLimits.assignmentMaxMarks)
            );
          }
        }
      } catch {
        // Non-blocking status check
      }
    }
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const parsedInternalMax = Number(internalMaxInput);
  const parsedAssignmentMax = Number(assignmentMaxInput);
  const internalMaxValid =
    internalMaxInput.trim() !== '' &&
    Number.isFinite(parsedInternalMax) &&
    parsedInternalMax >= 1 &&
    parsedInternalMax <= 50;
  const assignmentMaxValid =
    assignmentMaxInput.trim() !== '' &&
    Number.isFinite(parsedAssignmentMax) &&
    parsedAssignmentMax >= 1 &&
    parsedAssignmentMax <= 10;
  const configValid = internalMaxValid && assignmentMaxValid;

  const activeValidationConfig: ExcelValidationConfig = {
    internalMaxMarks: internalMaxValid
      ? parsedInternalMax
      : DEFAULT_EXCEL_VALIDATION_CONFIG.internalMaxMarks,
    assignmentMaxMarks: assignmentMaxValid
      ? parsedAssignmentMax
      : DEFAULT_EXCEL_VALIDATION_CONFIG.assignmentMaxMarks,
  };

  const handleReset = () => {
    setSelectedFileName(null);
    setParsedWorkbook(null);
    setUploadError(null);
    setMlErrorMeta(null);
    setEvaluatedRows([]);
    setSavedToFirestore(false);
    setExpandedRowNumber(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const revalidateLoadedWorkbook = (nextConfig: ExcelValidationConfig) => {
    if (!parsedWorkbook?.rawMatrix) return;
    const revalidated = validateAndParseWorksheetRows(
      parsedWorkbook.rawMatrix,
      parsedWorkbook.sheetName,
      parsedWorkbook.headerRowOffset ?? 0,
      nextConfig
    );
    setParsedWorkbook(revalidated);
    setEvaluatedRows([]);
    setSavedToFirestore(false);
    setExpandedRowNumber(null);
    if (revalidated.headerValid && revalidated.validRows.length > 500) {
      setUploadError(
        `Workbook has ${revalidated.validRows.length} valid rows, exceeding the 500-row batch limit.`
      );
    } else if (revalidated.headerValid) {
      setUploadError(null);
    }
  };

  const handleInternalMaxChange = (val: string) => {
    setInternalMaxInput(val);
    const num = Number(val);
    if (val.trim() !== '' && Number.isFinite(num) && num >= 1 && num <= 50) {
      revalidateLoadedWorkbook({
        internalMaxMarks: num,
        assignmentMaxMarks: activeValidationConfig.assignmentMaxMarks,
      });
    }
  };

  const handleAssignmentMaxChange = (val: string) => {
    setAssignmentMaxInput(val);
    const num = Number(val);
    if (val.trim() !== '' && Number.isFinite(num) && num >= 1 && num <= 10) {
      revalidateLoadedWorkbook({
        internalMaxMarks: activeValidationConfig.internalMaxMarks,
        assignmentMaxMarks: num,
      });
    }
  };

  const formatHeaderFailureMessage = (parsed: ParsedWorkbookResult): string => {
    const parts: string[] = [];
    if (parsed.missingColumns.length > 0) {
      parts.push(
        `Missing required column(s): ${parsed.missingColumns.join(', ')}.`
      );
    }
    if (parsed.duplicateColumns.length > 0) {
      parts.push(
        `Duplicate column header(s): ${parsed.duplicateColumns.join(', ')}.`
      );
    }
    if (parsed.unexpectedColumns.length > 0) {
      parts.push(
        `Unrecognized header(s) found: ${parsed.unexpectedColumns.join(
          ', '
        )} (columns must match exact names ignoring only leading/trailing spaces).`
      );
    }
    return parts.join(' ');
  };

  const processSelectedFile = async (file: File) => {
    setUploadError(null);
    setMlErrorMeta(null);
    setEvaluatedRows([]);
    setSavedToFirestore(false);
    setExpandedRowNumber(null);

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setSelectedFileName(null);
      setParsedWorkbook(null);
      setUploadError(
        'Invalid file format. Only Excel (.xlsx) workbooks with the nine required columns are accepted.'
      );
      return;
    }

    if (file.size === 0) {
      setSelectedFileName(null);
      setParsedWorkbook(null);
      setUploadError('The uploaded Excel file is empty.');
      return;
    }

    if (file.size > MAX_EXCEL_BYTES) {
      setSelectedFileName(null);
      setParsedWorkbook(null);
      setUploadError('File size exceeds the 5 MB upload limit.');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseExcelArrayBuffer(buffer, activeValidationConfig);
      setSelectedFileName(file.name);
      setParsedWorkbook(parsed);

      if (!parsed.headerValid) {
        setUploadError(formatHeaderFailureMessage(parsed));
      } else if (parsed.totalDataRows === 0) {
        setUploadError(
          'The uploaded Excel sheet contains headers but zero student data rows.'
        );
      } else if (parsed.validRows.length > 500) {
        setUploadError(
          `Workbook has ${parsed.validRows.length} valid rows, exceeding the 500-row batch limit.`
        );
      }
    } catch (err) {
      setSelectedFileName(null);
      setParsedWorkbook(null);
      setUploadError(
        err instanceof Error
          ? `Failed to parse .xlsx file: ${err.message}`
          : 'Failed to read the Excel workbook.'
      );
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const datasetPassedValidation = Boolean(
    configValid &&
      parsedWorkbook &&
      parsedWorkbook.headerValid &&
      parsedWorkbook.validationReport.passedValidation &&
      parsedWorkbook.validRows.length > 0 &&
      parsedWorkbook.validRows.length <= 500
  );

  const handleEvaluateValidRows = async () => {
    if (!user) {
      setUploadError('You must be signed in to evaluate and save students.');
      return;
    }
    if (!parsedWorkbook || !datasetPassedValidation) {
      setUploadError(
        'Predictions cannot run until the uploaded Excel dataset passes 100% validation.'
      );
      return;
    }

    setUploadError(null);
    setMlErrorMeta(null);
    setIsProcessing(true);

    try {
      const apiResponse = await evaluateStudentBatchViaApi(
        parsedWorkbook.validRows,
        activeValidationConfig
      );

      if (apiResponse.evaluated.length === 0) {
        setUploadError('No rows could be evaluated by the prediction service.');
        setIsProcessing(false);
        return;
      }

      const persisted = await saveBulkPredictionsToFirestore(
        apiResponse.evaluated,
        user.uid
      );

      setEvaluatedRows(persisted);
      setSavedToFirestore(true);
    } catch (err) {
      if (err instanceof PredictionApiError) {
        setMlErrorMeta({
          predictionStatus: err.predictionStatus,
          errorCode: err.errorCode,
          endpointAttempted: err.endpointAttempted,
          fallbackUsed: err.fallbackUsed,
        });
      }
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Failed to process batch predictions.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadResults = () => {
    if (evaluatedRows.length === 0) return;
    downloadPredictionResultsExcel(
      evaluatedRows,
      parsedWorkbook?.invalidRows ?? []
    );
  };

  const hasDemoResults = evaluatedRows.some(
    (r) =>
      r.prediction.isDemoPrediction !== false ||
      r.prediction.predictionSource.startsWith('DEMO')
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-semibold text-white">
            Bulk Excel Prediction &amp; Strict Dataset Validation
          </h2>
          <p className="text-sm text-slate-400">
            Upload an <span className="font-mono text-slate-300">.xlsx</span>{' '}
            roster to enforce exact column schemas, inspect the validation
            report, and run predictions only after every row passes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={downloadExcelTemplate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-blue-400" />
            <span>Download Template (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dashboard</span>
          </button>
        </div>
      </div>

      {/* FastAPI Batch Routing Banner */}
      <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-blue-400 shrink-0" />
            <div>
              <div className="text-slate-400">Batch Engine Mode</div>
              <div className="font-mono text-slate-100 font-medium">
                {engineConfig?.externalApiConfigured
                  ? 'External Python FastAPI ML'
                  : 'Demo Rule-Based Standby'}
              </div>
            </div>
          </div>
          <div>
            <div className="text-slate-400">Service Health</div>
            <div
              className={`font-mono font-medium ${
                mlHealth?.status === 'ML_READY'
                  ? 'text-emerald-400'
                  : mlHealth?.status === 'ML_UNAVAILABLE'
                  ? 'text-rose-400'
                  : 'text-amber-300'
              }`}
            >
              {mlHealth?.status ?? 'CHECKING'}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Sem 1 / Sem 2–8 Routes</div>
            <div className="font-mono text-blue-300">
              {engineConfig?.endpoints.semester1 ?? '/api/v1/predict/semester-1'} ·{' '}
              {engineConfig?.endpoints.semester2to8 ?? '/api/v1/predict/semester-2-8'}
            </div>
          </div>
        </div>
        <div className="font-mono text-slate-400">
          Policy: STRICT_NO_SILENT_FALLBACK
        </div>
      </section>

      {/* Upload & Column Contract Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Upload Zone */}
        <section className="xl:col-span-7 rounded-xl bg-[#0F172A] border border-slate-800/80 p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-4 h-4 text-purple-400 shrink-0" />
              <h3 className="text-base font-semibold text-white">
                Upload Student Roster (.xlsx)
              </h3>
            </div>
            {selectedFileName && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear File
              </button>
            )}
          </div>

          {/* Configured Maximum Marks */}
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                Configured Maximum Marks
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Institutional Limits: Internal ≤ 50 · Assignment ≤ 10
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label
                  htmlFor="config-internal-max"
                  className="block text-xs text-slate-300"
                >
                  Internal Marks Max (1–50)
                </label>
                <input
                  id="config-internal-max"
                  type="number"
                  min={1}
                  max={50}
                  step="any"
                  value={internalMaxInput}
                  onChange={(e) => handleInternalMaxChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-700/80 text-sm font-mono text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {!internalMaxValid && (
                  <p className="text-[11px] text-rose-400">
                    Enter a configured maximum between 1 and 50.
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="config-assignment-max"
                  className="block text-xs text-slate-300"
                >
                  Assignment Marks Max (1–10)
                </label>
                <input
                  id="config-assignment-max"
                  type="number"
                  min={1}
                  max={10}
                  step="any"
                  value={assignmentMaxInput}
                  onChange={(e) => handleAssignmentMaxChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0F172A] border border-slate-700/80 text-sm font-mono text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {!assignmentMaxValid && (
                  <p className="text-[11px] text-rose-400">
                    Enter a configured maximum between 1 and 10.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className="rounded-xl border border-dashed border-slate-700 bg-[#080D1A]/70 p-8 text-center space-y-4 hover:border-blue-500/60 transition-colors"
          >
            <div className="w-11 h-11 rounded-xl bg-[#141F38] border border-slate-800 mx-auto flex items-center justify-center">
              <Upload className="w-5 h-5 text-blue-400" />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-100">
                {selectedFileName
                  ? `Loaded: ${selectedFileName}`
                  : 'Drag and drop an Excel (.xlsx) file here'}
              </p>
              <p className="text-xs text-slate-400">
                Only .xlsx files with all 9 exact columns · Max 5 MB · Up to 500
                rows
              </p>
            </div>

            <div>
              <input
                ref={fileInputRef}
                id="excel-file-upload"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleFileChange}
                className="sr-only"
              />
              <label
                htmlFor="excel-file-upload"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>
                  {selectedFileName ? 'Choose Another File' : 'Select .xlsx File'}
                </span>
              </label>
            </div>
          </div>

          {uploadError && (
            <div
              role="alert"
              className="rounded-lg bg-rose-950/50 border border-rose-500/30 p-3.5 flex items-start gap-3 text-sm text-rose-200"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <span>{uploadError}</span>
                {mlErrorMeta &&
                  (mlErrorMeta.predictionStatus ||
                    mlErrorMeta.endpointAttempted) && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-rose-300/90 pt-1 border-t border-rose-500/20">
                      {mlErrorMeta.predictionStatus && (
                        <span>Status: {mlErrorMeta.predictionStatus}</span>
                      )}
                      {mlErrorMeta.errorCode && (
                        <span>Code: {mlErrorMeta.errorCode}</span>
                      )}
                      {mlErrorMeta.endpointAttempted && (
                        <span>Endpoint: {mlErrorMeta.endpointAttempted}</span>
                      )}
                      {mlErrorMeta.fallbackUsed === false && (
                        <span>Fallback Substituted: No</span>
                      )}
                    </div>
                  )}
              </div>
            </div>
          )}
        </section>

        {/* Required Column & Rules Reference */}
        <section className="xl:col-span-5 rounded-xl bg-[#0F172A] border border-slate-800/80 p-6 space-y-4">
          <h3 className="text-base font-semibold text-white pb-3 border-b border-slate-800/80">
            Required Excel Columns &amp; Validation Rules
          </h3>

          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs text-slate-300">
            {REQUIRED_EXCEL_COLUMNS.map((col, idx) => (
              <li key={col.key} className="flex items-center gap-2">
                <span className="font-mono text-blue-400">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span className="font-mono text-slate-200">{col.label}</span>
              </li>
            ))}
          </ul>

          <div className="pt-3 border-t border-slate-800/80 space-y-2 text-xs text-slate-400 leading-relaxed">
            <p>
              <strong className="text-slate-200">Exact Column Names:</strong>{' '}
              Headers must match the nine exact column names above (only leading
              and trailing spaces are ignored).
            </p>
            <p>
              <strong className="text-slate-200">Semester 1 Rule:</strong>{' '}
              <span className="font-mono text-slate-300">
                Previous Semester SGPA
              </span>{' '}
              and <span className="font-mono text-slate-300">Overall CGPA</span>{' '}
              are preserved as{' '}
              <span className="font-mono text-blue-300">null</span> (never zero)
              throughout preprocessing and ML payloads.
            </p>
            <p>
              <strong className="text-slate-200">Semesters 2–8 Rule:</strong>{' '}
              Both SGPA and CGPA are mandatory (0–10). Attendance must be 0–100,
              Previous Backlogs a non-negative integer (0–50), and Internal /
              Assignment marks within their configured maximums.
            </p>
            <p>
              <strong className="text-slate-200">No Partial Bypass:</strong>{' '}
              Unique Student IDs are required, invalid rows are never silently
              skipped, and predictions remain locked until 100% of records pass.
            </p>
          </div>
        </section>
      </div>

      {/* Dataset Validation Report */}
      {parsedWorkbook && parsedWorkbook.headerValid && (
        <section
          aria-label="Dataset Validation Report"
          className={`rounded-xl bg-[#0F172A] border p-6 space-y-5 ${
            datasetPassedValidation
              ? 'border-emerald-500/35'
              : 'border-rose-500/35'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {datasetPassedValidation ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <Lock className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <h3 className="text-base sm:text-lg font-semibold text-white">
                  Dataset Validation Report
                </h3>
                <span
                  className={`font-mono text-xs px-2.5 py-0.5 rounded border ${
                    datasetPassedValidation
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {datasetPassedValidation
                    ? 'VALIDATION PASSED'
                    : 'VALIDATION FAILED'}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono">
                Sheet: {parsedWorkbook.sheetName} · Max Marks Configured:
                Internal ≤ {parsedWorkbook.configUsed.internalMaxMarks} ·
                Assignment ≤ {parsedWorkbook.configUsed.assignmentMaxMarks}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => downloadValidationReportExcel(parsedWorkbook)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#080D1A] hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-blue-400" />
                <span>Download Validation Report (.xlsx)</span>
              </button>

              <button
                type="button"
                disabled={!datasetPassedValidation || isProcessing}
                onClick={() => void handleEvaluateValidRows()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                <span>
                  {isProcessing
                    ? 'Running Predictions & Saving...'
                    : `Run Predictions (${parsedWorkbook.validationReport.validCount} Valid Record${
                        parsedWorkbook.validationReport.validCount === 1
                          ? ''
                          : 's'
                      })`}
                </span>
              </button>
            </div>
          </div>

          {/* 6 Required Report Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">
                Total Uploaded Records
              </div>
              <div className="text-xl font-semibold font-mono tabular-nums text-white mt-1">
                {parsedWorkbook.validationReport.totalRecords}
              </div>
            </div>

            <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">Valid Records</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-emerald-400 mt-1">
                {parsedWorkbook.validationReport.validCount}
              </div>
            </div>

            <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">Invalid Records</div>
              <div
                className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
                  parsedWorkbook.validationReport.invalidCount > 0
                    ? 'text-rose-400'
                    : 'text-slate-300'
                }`}
              >
                {parsedWorkbook.validationReport.invalidCount}
              </div>
            </div>

            <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">
                Duplicate Student IDs
              </div>
              <div
                className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
                  parsedWorkbook.validationReport.duplicateStudentIdCount > 0
                    ? 'text-rose-400'
                    : 'text-slate-300'
                }`}
              >
                {parsedWorkbook.validationReport.duplicateStudentIdCount}
              </div>
            </div>

            <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">Missing Values</div>
              <div
                className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
                  parsedWorkbook.validationReport.missingValueCount > 0
                    ? 'text-amber-300'
                    : 'text-slate-300'
                }`}
              >
                {parsedWorkbook.validationReport.missingValueCount}
              </div>
            </div>

            <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">
                Out-of-Range Values
              </div>
              <div
                className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
                  parsedWorkbook.validationReport.outOfRangeCount > 0
                    ? 'text-rose-400'
                    : 'text-slate-300'
                }`}
              >
                {parsedWorkbook.validationReport.outOfRangeCount}
              </div>
            </div>
          </div>

          {/* Sem 1 Null Preservation Confirmation */}
          {parsedWorkbook.validationReport.sem1NullGpaPreservedCount > 0 && (
            <div className="rounded-lg bg-blue-950/30 border border-blue-500/25 p-3.5 flex items-start gap-2.5 text-xs text-blue-200">
              <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>
                <strong>Semester 1 Null GPAs Preserved:</strong>{' '}
                <span className="font-mono">
                  {parsedWorkbook.validationReport.sem1NullGpaPreservedCount}
                </span>{' '}
                valid Semester 1 record(s) carry{' '}
                <span className="font-mono">
                  Previous Semester SGPA = null
                </span>{' '}
                and <span className="font-mono">Overall CGPA = null</span> (never
                converted to zero) throughout preprocessing and prediction
                routing.
              </span>
            </div>
          )}

          {/* Extra Unrecognized Columns Informational Note */}
          {parsedWorkbook.unexpectedColumns.length > 0 && (
            <div className="rounded-lg bg-amber-950/25 border border-amber-500/25 p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
              <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Non-required extra columns were ignored:{' '}
                <span className="font-mono">
                  {parsedWorkbook.unexpectedColumns.join(', ')}
                </span>
                .
              </span>
            </div>
          )}

          {/* Duplicate Student ID Summary */}
          {parsedWorkbook.validationReport.duplicateStudentIds.length > 0 && (
            <div className="rounded-lg bg-rose-950/30 border border-rose-500/30 p-3.5 space-y-1.5 text-xs text-rose-200">
              <div className="font-semibold text-rose-300">
                Duplicate Student ID Summary:
              </div>
              <ul className="space-y-1 font-mono">
                {parsedWorkbook.validationReport.duplicateStudentIds.map(
                  (dup) => (
                    <li key={dup.studentId}>
                      • {dup.studentId}: first on Excel Row {dup.firstRow},
                      duplicated on Row(s) {dup.duplicateRows.join(', ')}
                    </li>
                  )
                )}
              </ul>
            </div>
          )}

          {/* Blocked Prediction Warning */}
          {!datasetPassedValidation && parsedWorkbook.totalDataRows > 0 && (
            <div
              role="alert"
              className="rounded-lg bg-rose-950/45 border border-rose-500/35 p-4 flex items-start gap-3 text-xs sm:text-sm text-rose-200"
            >
              <Lock className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>
                <strong>Predictions Blocked:</strong> This dataset has{' '}
                <strong className="font-mono">
                  {parsedWorkbook.validationReport.invalidCount}
                </strong>{' '}
                invalid record(s)
                {parsedWorkbook.validationReport.invalidFormatCount > 0
                  ? ` (including ${parsedWorkbook.validationReport.invalidFormatCount} format/type error(s))`
                  : ''}
                . Fix every row listed below in Excel and re-upload before
                predictions can execute.
              </span>
            </div>
          )}
        </section>
      )}

      {/* Invalid Rows Error Report Table (7. Exact Excel row number & description) */}
      {parsedWorkbook && parsedWorkbook.invalidRows.length > 0 && (
        <section className="rounded-xl bg-[#0F172A] border border-rose-500/30 overflow-hidden">
          <div className="px-5 py-4 border-b border-rose-500/20 flex items-center justify-between gap-4 bg-rose-950/20">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <div>
                <h3 className="text-base font-semibold text-white">
                  Invalid Records Detail ({parsedWorkbook.invalidRows.length})
                </h3>
                <p className="text-xs text-rose-200/80">
                  Exact Excel row numbers and error descriptions for every
                  rejected record. Invalid rows are never silently skipped.
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400 bg-[#0B1224]/60">
                  <th className="py-3 px-4">Excel Row</th>
                  <th className="py-3 px-4">Student ID</th>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Issue Types</th>
                  <th className="py-3 px-4">Error Descriptions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {parsedWorkbook.invalidRows.map((row) => {
                  const uniqueCategories = Array.from(
                    new Set(row.issues.map((i) => i.category))
                  );
                  return (
                    <tr key={`err-${row.rowNumber}`} className="align-top">
                      <td className="py-3 px-4 font-mono text-xs text-rose-300 tabular-nums whitespace-nowrap">
                        Row {row.rowNumber}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-300">
                        {row.rawStudentId}
                      </td>
                      <td className="py-3 px-4 text-slate-200">
                        {row.rawStudentName}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <div className="flex flex-wrap gap-1.5">
                          {uniqueCategories.map((cat) => (
                            <span
                              key={cat}
                              className="font-mono text-[11px] px-2 py-0.5 rounded bg-rose-950/60 border border-rose-500/30 text-rose-200"
                            >
                              {CATEGORY_LABELS[cat]}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-rose-300 space-y-1">
                        {row.errors.map((msg, i) => (
                          <div key={i}>• {msg}</div>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Prediction Results Table */}
      {evaluatedRows.length > 0 && (
        <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <h3 className="text-base font-semibold text-white">
                  Processed Prediction Results ({evaluatedRows.length})
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                {savedToFirestore
                  ? 'Saved to Cloud Firestore under your faculty account.'
                  : 'Evaluated via modular prediction service.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownloadResults}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white text-sm font-medium transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <Download className="w-4 h-4" />
              <span>Download Results (.xlsx)</span>
            </button>
          </div>

          {hasDemoResults ? (
            <div className="px-5 py-3 bg-amber-950/30 border-b border-amber-500/20 flex items-center gap-2.5 text-xs text-amber-200">
              <Info className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Demo Rule-Based Evaluation:</strong> Results carry status{' '}
                <span className="font-mono">DEMO_RULE_BASED</span> (version{' '}
                <span className="font-mono">
                  {evaluatedRows[0]?.prediction.modelVersion ??
                    'DEMO_RULE_BASED_V1'}
                </span>
                ) while the external FastAPI ML URL is unconfigured.
              </span>
            </div>
          ) : (
            <div className="px-5 py-3 bg-emerald-950/25 border-b border-emerald-500/20 flex items-center gap-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong>FastAPI ML Evaluation:</strong> Status{' '}
                <span className="font-mono">ML_PREDICTED</span> · Model Version{' '}
                <span className="font-mono">
                  {evaluatedRows[0]?.prediction.modelVersion ?? 'ML_MODEL'}
                </span>
              </span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400 bg-[#0B1224]/60">
                  <th className="py-3 px-4">Row</th>
                  <th className="py-3 px-4">Student ID</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4 text-right">Sem</th>
                  <th className="py-3 px-4 text-right">SGPA / CGPA</th>
                  <th className="py-3 px-4 text-right">Attendance</th>
                  <th className="py-3 px-4 text-right">Academic</th>
                  <th className="py-3 px-4 text-right">Risk</th>
                  <th className="py-3 px-4">Academic Risk</th>
                  <th className="py-3 px-4">Performance</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {evaluatedRows.map((row) => {
                  const isExpanded = expandedRowNumber === row.rowNumber;
                  return (
                    <React.Fragment
                      key={`${row.rowNumber}-${row.input.studentId}`}
                    >
                      <tr className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 font-mono text-xs text-slate-400 tabular-nums">
                          {row.rowNumber}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-200">
                          {row.input.studentId}
                        </td>
                        <td className="py-3 px-4 text-slate-100 font-medium">
                          {row.input.studentName}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                          {row.input.currentSemester}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-300">
                          {row.input.currentSemester === 1
                            ? 'null (Sem 1)'
                            : `${row.input.previousSemesterSgpa} / ${row.input.overallCgpa}`}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                          {row.input.attendancePercent}%
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-300">
                          {row.prediction.academicScore}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-purple-300">
                          {row.prediction.riskScore}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              row.prediction.academicRisk === 'At Risk'
                                ? 'text-rose-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {row.prediction.academicRisk === 'At Risk' ? (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{row.prediction.academicRisk}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-200 font-medium">
                          {row.prediction.performanceCategory}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRowNumber(
                                isExpanded ? null : row.rowNumber
                              )
                            }
                            className="text-xs text-blue-400 hover:text-blue-300 font-medium whitespace-nowrap"
                          >
                            {isExpanded ? 'Hide Notes' : 'View Notes'}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[#080D1A]/70">
                          <td colSpan={11} className="px-6 py-4 space-y-3">
                            <div className="flex flex-wrap gap-4 text-xs font-mono text-slate-400 pb-2 border-b border-slate-800/70">
                              <span>
                                Status:{' '}
                                <span className="text-slate-200">
                                  {row.prediction.predictionStatus ??
                                    'DEMO_RULE_BASED'}
                                </span>
                              </span>
                              <span>
                                Model Version:{' '}
                                <span className="text-slate-200">
                                  {row.prediction.modelVersion ??
                                    row.prediction.predictionSource}
                                </span>
                              </span>
                              <span>
                                Endpoint:{' '}
                                <span className="text-blue-300">
                                  {row.prediction.predictionEndpoint ?? '—'}
                                </span>
                              </span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                              <div className="space-y-1.5">
                                <div className="font-semibold text-slate-200">
                                  Prediction Reasons
                                </div>
                                <ul className="space-y-1 text-slate-300">
                                  {row.prediction.predictionReasons.map(
                                    (reason, idx) => (
                                      <li key={idx}>• {reason}</li>
                                    )
                                  )}
                                </ul>
                              </div>
                              <div className="space-y-1.5">
                                <div className="font-semibold text-slate-200">
                                  Faculty Recommendations
                                </div>
                                <ul className="space-y-1 text-slate-300">
                                  {row.prediction.facultyRecommendations.map(
                                    (rec, idx) => (
                                      <li key={idx}>• {rec}</li>
                                    )
                                  )}
                                </ul>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
