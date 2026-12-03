import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Info,
  RotateCcw,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  evaluateStudentViaApi,
  isFirstSemester,
  PredictionApiError,
  saveStudentPredictionToFirestore,
  validateStudentFormDraft,
  type StudentFieldErrors,
  type StudentFormDraft,
} from '../services/predictionService';
import {
  CSE_BRANCH,
  CSE_SECTIONS,
  type CseSection,
  type NavRouteId,
  type PredictionOutput,
  type StudentAcademicInput,
} from '../types/academic';

interface IndividualPredictionPageProps {
  onNavigate: (route: NavRouteId) => void;
}

const INITIAL_DRAFT: StudentFormDraft = {
  studentId: '',
  studentName: '',
  branch: CSE_BRANCH,
  section: 'A',
  currentSemester: 2,
  previousSemesterSgpa: '',
  overallCgpa: '',
  attendancePercent: '',
  internalMarks: '',
  assignmentMarks: '',
  previousBacklogs: '0',
};

interface SavedPredictionState {
  recordId: string;
  input: StudentAcademicInput;
  prediction: PredictionOutput & { isDemoPrediction?: boolean };
}

export function IndividualPredictionPage({
  onNavigate,
}: IndividualPredictionPageProps) {
  const { user } = useAuth();
  const [draft, setDraft] = useState<StudentFormDraft>(INITIAL_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<StudentFieldErrors>({});
  const [submitError, setSubmitError] = useState<{
    message: string;
    predictionStatus?: string;
    errorCode?: string;
    endpointAttempted?: string;
    fallbackUsed?: boolean;
  } | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [savedResult, setSavedResult] = useState<SavedPredictionState | null>(
    null
  );

  const semesterIsOne = isFirstSemester(draft.currentSemester);

  const updateField = <K extends keyof StudentFormDraft>(
    key: K,
    value: StudentFormDraft[K]
  ) => {
    setDraft((prev) => {
      if (key === 'currentSemester' && Number(value) === 1) {
        return {
          ...prev,
          currentSemester: 1,
          previousSemesterSgpa: '',
          overallCgpa: '',
        };
      }
      return { ...prev, [key]: value };
    });

    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleReset = () => {
    setDraft(INITIAL_DRAFT);
    setFieldErrors({});
    setSubmitError(null);
    setSavedResult(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!user) {
      setSubmitError({
        message: 'You must be signed in to evaluate and save predictions.',
      });
      return;
    }

    const { errors, parsed } = validateStudentFormDraft(draft);
    if (!parsed || Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setIsEvaluating(true);

    try {
      const evaluation = await evaluateStudentViaApi(parsed);
      const recordId = await saveStudentPredictionToFirestore(
        evaluation.input,
        evaluation.prediction,
        user.uid
      );

      setSavedResult({
        recordId,
        input: evaluation.input,
        prediction: evaluation.prediction,
      });
    } catch (err) {
      if (err instanceof PredictionApiError) {
        setSubmitError({
          message: err.message,
          predictionStatus: err.predictionStatus,
          errorCode: err.errorCode,
          endpointAttempted: err.endpointAttempted,
          fallbackUsed: err.fallbackUsed,
        });
      } else {
        setSubmitError({
          message:
            err instanceof Error
              ? err.message
              : 'Unable to evaluate and save student prediction.',
        });
      }
    } finally {
      setIsEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-semibold text-white">
            Individual Student Prediction (CSE)
          </h2>
          <p className="text-sm text-slate-400">
            Enter CSE student academic metrics and section (A, B, or C) to
            compute an evaluation and save the record.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Intake Form */}
        <section className="xl:col-span-6 rounded-xl bg-[#0F172A] border border-slate-800/80 p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-4 h-4 text-blue-400 shrink-0" />
              <h3 className="text-base font-semibold text-white">
                Student Academic Parameters
              </h3>
            </div>
            <span className="text-xs text-slate-400 font-mono">
              Sem {draft.currentSemester}
            </span>
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-lg bg-rose-950/50 border border-rose-500/30 p-3.5 flex items-start gap-3 text-sm text-rose-200"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <div>{submitError.message}</div>
                {(submitError.predictionStatus ||
                  submitError.endpointAttempted) && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-rose-300/90 pt-1 border-t border-rose-500/20">
                    {submitError.predictionStatus && (
                      <span>Status: {submitError.predictionStatus}</span>
                    )}
                    {submitError.errorCode && (
                      <span>Code: {submitError.errorCode}</span>
                    )}
                    {submitError.endpointAttempted && (
                      <span>Endpoint: {submitError.endpointAttempted}</span>
                    )}
                    {submitError.fallbackUsed === false && (
                      <span>Fallback Substituted: No</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Student ID */}
              <div className="space-y-1.5">
                <label
                  htmlFor="student-id"
                  className="block text-xs font-medium text-slate-300"
                >
                  Student ID
                </label>
                <input
                  id="student-id"
                  type="text"
                  value={draft.studentId}
                  onChange={(e) => updateField('studentId', e.target.value)}
                  placeholder="e.g. CS2026-041"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 font-mono placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {fieldErrors.studentId && (
                  <p className="text-xs text-rose-400">
                    {fieldErrors.studentId}
                  </p>
                )}
              </div>

              {/* Semester */}
              <div className="space-y-1.5">
                <label
                  htmlFor="current-semester"
                  className="block text-xs font-medium text-slate-300"
                >
                  Semester (1–8)
                </label>
                <select
                  id="current-semester"
                  value={draft.currentSemester}
                  onChange={(e) =>
                    updateField('currentSemester', Number(e.target.value))
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                    <option key={sem} value={sem}>
                      Semester {sem}
                    </option>
                  ))}
                </select>
                {fieldErrors.currentSemester && (
                  <p className="text-xs text-rose-400">
                    {fieldErrors.currentSemester}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Branch (CSE Only) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="student-branch"
                  className="block text-xs font-medium text-slate-300"
                >
                  Branch
                </label>
                <input
                  id="student-branch"
                  type="text"
                  value="CSE (Computer Science & Engineering)"
                  readOnly
                  aria-readonly="true"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A]/70 border border-slate-700/80 text-sm text-blue-300 font-medium cursor-not-allowed focus:outline-none"
                />
              </div>

              {/* Section (A, B, C only) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="student-section"
                  className="block text-xs font-medium text-slate-300"
                >
                  Section (CSE)
                </label>
                <select
                  id="student-section"
                  value={draft.section}
                  onChange={(e) =>
                    updateField('section', e.target.value as CseSection)
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {CSE_SECTIONS.map((sec) => (
                    <option key={sec} value={sec}>
                      Section {sec}
                    </option>
                  ))}
                </select>
                {fieldErrors.section && (
                  <p className="text-xs text-rose-400">{fieldErrors.section}</p>
                )}
              </div>
            </div>

            {/* Student Name */}
            <div className="space-y-1.5">
              <label
                htmlFor="student-name"
                className="block text-xs font-medium text-slate-300"
              >
                Student Name
              </label>
              <input
                id="student-name"
                type="text"
                value={draft.studentName}
                onChange={(e) => updateField('studentName', e.target.value)}
                placeholder="e.g. Aarav Kulkarni"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {fieldErrors.studentName && (
                <p className="text-xs text-rose-400">
                  {fieldErrors.studentName}
                </p>
              )}
            </div>

            {/* Semester 1 Rule vs Semesters 2-8 GPA Fields */}
            {semesterIsOne ? (
              <div className="rounded-lg bg-blue-950/25 border border-blue-500/25 p-3.5 flex items-start gap-3 text-xs text-slate-300">
                <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <span className="font-medium text-slate-100">
                    Semester 1 Rule Active:
                  </span>{' '}
                  Previous Semester SGPA and Overall CGPA fields are hidden and
                  stored as <span className="font-mono text-blue-300">null</span>{' '}
                  so missing first-semester GPAs are never treated as zero.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="previous-sgpa"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Previous Semester SGPA (0–10)
                  </label>
                  <input
                    id="previous-sgpa"
                    type="number"
                    step="0.01"
                    min="0"
                    max="10"
                    value={draft.previousSemesterSgpa}
                    onChange={(e) =>
                      updateField('previousSemesterSgpa', e.target.value)
                    }
                    placeholder="e.g. 7.85"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 font-mono tabular-nums placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {fieldErrors.previousSemesterSgpa && (
                    <p className="text-xs text-rose-400">
                      {fieldErrors.previousSemesterSgpa}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="overall-cgpa"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Overall CGPA (0–10)
                  </label>
                  <input
                    id="overall-cgpa"
                    type="number"
                    step="0.01"
                    min="0"
                    max="10"
                    value={draft.overallCgpa}
                    onChange={(e) => updateField('overallCgpa', e.target.value)}
                    placeholder="e.g. 7.60"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 font-mono tabular-nums placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {fieldErrors.overallCgpa && (
                    <p className="text-xs text-rose-400">
                      {fieldErrors.overallCgpa}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Attendance & Internal Marks */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="attendance-percent"
                  className="block text-xs font-medium text-slate-300"
                >
                  Attendance (0–100%)
                </label>
                <input
                  id="attendance-percent"
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={draft.attendancePercent}
                  onChange={(e) =>
                    updateField('attendancePercent', e.target.value)
                  }
                  placeholder="e.g. 84"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 font-mono tabular-nums placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {fieldErrors.attendancePercent && (
                  <p className="text-xs text-rose-400">
                    {fieldErrors.attendancePercent}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="internal-marks"
                  className="block text-xs font-medium text-slate-300"
                >
                  Internal Marks (0–50)
                </label>
                <input
                  id="internal-marks"
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  value={draft.internalMarks}
                  onChange={(e) => updateField('internalMarks', e.target.value)}
                  placeholder="e.g. 38"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 font-mono tabular-nums placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {fieldErrors.internalMarks && (
                  <p className="text-xs text-rose-400">
                    {fieldErrors.internalMarks}
                  </p>
                )}
              </div>
            </div>

            {/* Assignment Marks & Previous Backlogs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="assignment-marks"
                  className="block text-xs font-medium text-slate-300"
                >
                  Assignment Marks (0–10)
                </label>
                <input
                  id="assignment-marks"
                  type="number"
                  step="0.5"
                  min="0"
                  max="10"
                  value={draft.assignmentMarks}
                  onChange={(e) =>
                    updateField('assignmentMarks', e.target.value)
                  }
                  placeholder="e.g. 8.5"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 font-mono tabular-nums placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {fieldErrors.assignmentMarks && (
                  <p className="text-xs text-rose-400">
                    {fieldErrors.assignmentMarks}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="previous-backlogs"
                  className="block text-xs font-medium text-slate-300"
                >
                  Previous Backlogs (0–50)
                </label>
                <input
                  id="previous-backlogs"
                  type="number"
                  step="1"
                  min="0"
                  max="50"
                  value={draft.previousBacklogs}
                  onChange={(e) =>
                    updateField('previousBacklogs', e.target.value)
                  }
                  placeholder="e.g. 0"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 font-mono tabular-nums placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {fieldErrors.previousBacklogs && (
                  <p className="text-xs text-rose-400">
                    {fieldErrors.previousBacklogs}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={isEvaluating}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span>
                  {isEvaluating
                    ? 'Evaluating & Saving...'
                    : 'Evaluate & Save Prediction'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                disabled={isEvaluating}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#080D1A] hover:bg-slate-800 border border-slate-700/80 text-slate-300 text-sm font-medium transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Reset</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right Column: Prediction Results */}
        <section className="xl:col-span-6 rounded-xl bg-[#0F172A] border border-slate-800/80 p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <h3 className="text-base font-semibold text-white">
              Prediction Output &amp; Faculty Advising
            </h3>
            <span className="text-xs text-slate-400 font-mono">
              {savedResult ? `CSE · Section ${savedResult.input.section ?? 'A'}` : 'Awaiting Input'}
            </span>
          </div>

          {!savedResult ? (
            <div className="py-10 text-center space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#141F38] border border-slate-800 mx-auto flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-purple-400" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h4 className="text-sm font-semibold text-slate-100">
                  Ready for CSE Student Evaluation
                </h4>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Complete the CSE academic parameter form and submit to run
                  the prediction and save the student record.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Saved Student Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pb-3 border-b border-slate-800/70">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-100 font-medium text-sm">
                    {savedResult.input.studentName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">
                    {savedResult.input.studentId}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-blue-300">
                    CSE - Sec {savedResult.input.section ?? 'A'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Semester {savedResult.input.currentSemester}</span>
                </div>
                <span className="font-mono text-emerald-400">
                  Saved to Firestore
                </span>
              </div>

              {/* 4 Primary Output Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-4 space-y-1.5">
                  <div className="text-xs text-slate-400">Academic Risk</div>
                  <div className="flex items-center gap-2 text-lg font-semibold">
                    {savedResult.prediction.academicRisk === 'At Risk' ? (
                      <>
                        <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                        <span className="text-rose-400">At Risk</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        <span className="text-emerald-400">Not At Risk</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-4 space-y-1.5">
                  <div className="text-xs text-slate-400">
                    Performance Category
                  </div>
                  <div className="text-lg font-semibold text-white">
                    {savedResult.prediction.performanceCategory}
                  </div>
                </div>

                <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Academic Score</span>
                    <span className="font-mono tabular-nums text-blue-300 font-medium">
                      {savedResult.prediction.academicScore} / 100
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all"
                      style={{
                        width: `${savedResult.prediction.academicScore}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Risk Score</span>
                    <span className="font-mono tabular-nums text-purple-300 font-medium">
                      {savedResult.prediction.riskScore} / 100
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        savedResult.prediction.riskScore >= 45
                          ? 'bg-rose-500'
                          : 'bg-purple-500'
                      }`}
                      style={{
                        width: `${savedResult.prediction.riskScore}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Reasons */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-300">
                  Reasons for Prediction
                </h4>
                <ul className="space-y-1.5 text-sm text-slate-300">
                  {savedResult.prediction.predictionReasons.map((reason, idx) => (
                    <li
                      key={`${idx}-${reason.slice(0, 16)}`}
                      className="flex items-start gap-2.5 leading-relaxed"
                    >
                      <span className="font-mono text-xs text-blue-400 mt-1 shrink-0">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Faculty Recommendations */}
              <div className="pt-3 border-t border-slate-800/80 space-y-2">
                <h4 className="text-xs font-semibold text-slate-300">
                  Faculty Recommendations
                </h4>
                <ul className="space-y-1.5 text-sm text-slate-300">
                  {savedResult.prediction.facultyRecommendations.map(
                    (rec, idx) => (
                      <li
                        key={`${idx}-${rec.slice(0, 16)}`}
                        className="flex items-start gap-2.5 leading-relaxed"
                      >
                        <span className="font-mono text-xs text-purple-400 mt-1 shrink-0">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span>{rec}</span>
                      </li>
                    )
                  )}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <span className="font-mono truncate">
                  Record ID: {savedResult.recordId}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="text-blue-400 hover:text-blue-300 font-medium whitespace-nowrap"
                >
                  View on Dashboard
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
