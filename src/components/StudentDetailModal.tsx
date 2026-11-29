import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { StudentRecord } from '../types/academic';

interface StudentDetailModalProps {
  record: StudentRecord | null;
  onClose: () => void;
}

export function StudentDetailModal({
  record,
  onClose,
}: StudentDetailModalProps) {
  if (!record) return null;

  const modelVersion = record.modelVersion || record.predictionSource;
  const predictionStatus =
    record.predictionStatus ||
    (record.predictionSource.startsWith('DEMO')
      ? 'DEMO_RULE_BASED'
      : 'ML_PREDICTED');
  const isDemo = predictionStatus === 'DEMO_RULE_BASED';
  const endpointUsed =
    record.predictionEndpoint ||
    (record.currentSemester === 1 ? 'demo://semester-1' : 'demo://semester-2-8');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-detail-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#0F172A] border border-slate-800 p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-800/80">
          <div className="space-y-1">
            <div className="text-xs font-mono text-blue-400">
              {record.studentId} · Semester {record.currentSemester}
              {record.isDemo ? ' · SYNTHETIC DEMO (isDemo: true)' : ''}
            </div>
            <h3
              id="student-detail-title"
              className="text-lg font-semibold text-white"
            >
              {record.studentName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close student details"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Model Version & Prediction Status */}
        <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <div className="text-slate-400">Prediction Status</div>
            <div
              className={`font-mono font-medium mt-0.5 ${
                isDemo ? 'text-amber-300' : 'text-emerald-400'
              }`}
            >
              {predictionStatus}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Model Version</div>
            <div className="font-mono text-slate-100 mt-0.5 truncate">
              {modelVersion}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Endpoint Route</div>
            <div className="font-mono text-blue-300 mt-0.5 truncate">
              {endpointUsed}
            </div>
          </div>
        </div>

        {isDemo && (
          <div className="rounded-lg bg-amber-950/35 border border-amber-500/30 p-3 flex items-start gap-2.5 text-xs text-amber-200">
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Demo Rule-Based Evaluation:</strong> Computed via{' '}
              <span className="font-mono">{modelVersion}</span> while external
              FastAPI ML service is in standby (not a trained ML model).
            </span>
          </div>
        )}

        {/* Academic Input Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3 space-y-1">
            <div className="text-slate-400">Previous SGPA</div>
            <div className="font-mono tabular-nums text-sm text-slate-100">
              {record.currentSemester === 1
                ? 'N/A (Sem 1)'
                : record.previousSemesterSgpa ?? '—'}
            </div>
          </div>
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3 space-y-1">
            <div className="text-slate-400">Overall CGPA</div>
            <div className="font-mono tabular-nums text-sm text-slate-100">
              {record.currentSemester === 1
                ? 'N/A (Sem 1)'
                : record.overallCgpa ?? '—'}
            </div>
          </div>
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3 space-y-1">
            <div className="text-slate-400">Attendance</div>
            <div className="font-mono tabular-nums text-sm text-slate-100">
              {record.attendancePercent}%
            </div>
          </div>
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3 space-y-1">
            <div className="text-slate-400">Internal Marks</div>
            <div className="font-mono tabular-nums text-sm text-slate-100">
              {record.internalMarks} / 50
            </div>
          </div>
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3 space-y-1">
            <div className="text-slate-400">Assignment Marks</div>
            <div className="font-mono tabular-nums text-sm text-slate-100">
              {record.assignmentMarks} / 10
            </div>
          </div>
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3 space-y-1">
            <div className="text-slate-400">Previous Backlogs</div>
            <div className="font-mono tabular-nums text-sm text-slate-100">
              {record.previousBacklogs}
            </div>
          </div>
        </div>

        {/* Prediction Outcome */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3 space-y-1">
            <div className="text-slate-400">Academic Risk</div>
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              {record.academicRisk === 'At Risk' ? (
                <>
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="text-rose-400">At Risk</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-emerald-400">Not At Risk</span>
                </>
              )}
            </div>
          </div>
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3 space-y-1">
            <div className="text-slate-400">Performance</div>
            <div className="text-sm font-semibold text-white">
              {record.performanceCategory}
            </div>
          </div>
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3 space-y-1">
            <div className="text-slate-400">Academic Score</div>
            <div className="font-mono tabular-nums text-sm font-semibold text-blue-300">
              {record.academicScore} / 100
            </div>
          </div>
          <div className="rounded-lg bg-[#080D1A] border border-slate-800/80 p-3 space-y-1">
            <div className="text-slate-400">Risk Score</div>
            <div className="font-mono tabular-nums text-sm font-semibold text-purple-300">
              {record.riskScore} / 100
            </div>
          </div>
        </div>

        {/* Reasons & Recommendations */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-slate-800/80">
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-300">
              Prediction Reasons
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
              {record.predictionReasons.map((reason, idx) => (
                <li key={idx}>• {reason}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-300">
              Faculty Recommendations
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
              {record.facultyRecommendations.map((rec, idx) => (
                <li key={idx}>• {rec}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-500 font-mono">
          <span className="truncate">Record: {record.recordId}</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-sans text-xs font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
