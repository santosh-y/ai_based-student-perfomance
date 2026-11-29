import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Eye,
  FileSpreadsheet,
  Server,
  Users,
} from 'lucide-react';
import {
  PerformanceDistributionChart,
  RiskDistributionChart,
  SemesterWiseAnalysisChart,
} from '../components/charts/AcademicCharts';
import { StudentDetailModal } from '../components/StudentDetailModal';
import { useAuth } from '../context/AuthContext';
import { useStudentRecords } from '../hooks/useStudentRecords';
import {
  computeCohortSummary,
  computeSemesterBreakdown,
} from '../lib/analyticsHelpers';
import {
  fetchBackendHealth,
  fetchMlServiceHealth,
  fetchPredictionConfig,
  type BackendHealthStatus,
  type BackendPredictionConfig,
  type MlServiceHealthStatus,
} from '../services/predictionService';
import type { NavRouteId, StudentRecord } from '../types/academic';

interface DashboardPageProps {
  onNavigate: (route: NavRouteId) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { user, role, isAdmin, isBootstrapAdmin } = useAuth();
  const { records, loading } = useStudentRecords();

  const [selectedRecord, setSelectedRecord] = useState<StudentRecord | null>(
    null
  );
  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus | null>(
    null
  );
  const [predictionConfig, setPredictionConfig] =
    useState<BackendPredictionConfig | null>(null);
  const [mlHealth, setMlHealth] = useState<MlServiceHealthStatus | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadBackendStatus() {
      try {
        const [health, config, mlStatus] = await Promise.all([
          fetchBackendHealth(),
          fetchPredictionConfig(),
          fetchMlServiceHealth().catch(() => null),
        ]);
        if (active) {
          setBackendHealth(health);
          setPredictionConfig(config);
          setMlHealth(mlStatus);
          setBackendError(null);
        }
      } catch (err) {
        if (active) {
          setBackendError(
            err instanceof Error
              ? err.message
              : 'Unable to reach Node.js backend.'
          );
        }
      }
    }
    void loadBackendStatus();
    return () => {
      active = false;
    };
  }, []);

  const summary = useMemo(() => computeCohortSummary(records), [records]);
  const semesters = useMemo(
    () => computeSemesterBreakdown(records),
    [records]
  );

  const primaryKpis = [
    {
      label: 'Total Students',
      value: loading ? '—' : String(summary.totalStudents),
      detail: isBootstrapAdmin
        ? 'All saved Firestore records'
        : 'Your saved Firestore records',
      icon: Users,
      accentClass: 'text-blue-400',
    },
    {
      label: 'Students At Risk',
      value: loading ? '—' : String(summary.atRiskCount),
      detail: 'Flagged for faculty advising',
      icon: AlertTriangle,
      accentClass: 'text-rose-400',
    },
    {
      label: 'Students Not At Risk',
      value: loading ? '—' : String(summary.notAtRiskCount),
      detail: 'Meeting academic benchmarks',
      icon: CheckCircle2,
      accentClass: 'text-emerald-400',
    },
    {
      label: 'Mean Academic Score',
      value:
        loading || summary.meanAcademicScore === null
          ? '—'
          : String(summary.meanAcademicScore),
      detail:
        summary.meanAttendance !== null
          ? `Mean attendance: ${summary.meanAttendance}%`
          : 'Awaiting saved evaluations',
      icon: Server,
      accentClass: 'text-purple-400',
    },
  ];

  const performanceTiers: {
    label: 'Excellent' | 'Good' | 'Average' | 'Poor';
    count: number;
    colorClass: string;
  }[] = [
    {
      label: 'Excellent',
      count: summary.performanceCounts.Excellent,
      colorClass: 'text-blue-400',
    },
    {
      label: 'Good',
      count: summary.performanceCounts.Good,
      colorClass: 'text-purple-400',
    },
    {
      label: 'Average',
      count: summary.performanceCounts.Average,
      colorClass: 'text-amber-300',
    },
    {
      label: 'Poor',
      count: summary.performanceCounts.Poor,
      colorClass: 'text-rose-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Introduction */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-semibold text-white">
            Academic Performance Overview
          </h2>
          <p className="text-sm text-slate-400">
            Live metrics computed exclusively from saved Cloud Firestore student
            records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('bulk-prediction')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-purple-400" />
            <span>Bulk Excel</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('individual-prediction')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            <span>Evaluate Student</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <section
        aria-label="Live Cohort Statistics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {primaryKpis.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-400">
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 shrink-0 ${card.accentClass}`} />
              </div>
              <div className="text-2xl sm:text-3xl font-semibold text-white font-mono tabular-nums">
                {card.value}
              </div>
              <div className="text-xs text-slate-400">{card.detail}</div>
            </div>
          );
        })}
      </section>

      {/* Performance Tier Counts (Excellent / Good / Average / Poor) */}
      <section
        aria-label="Performance Category Counts"
        className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-5"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <h3 className="text-sm font-semibold text-white">
            Performance Category Breakdown
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
          >
            Open Full Analytics
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80 pt-4">
          {performanceTiers.map((tier) => (
            <div key={tier.label} className="px-4 py-2 first:pl-0">
              <div className="text-xs text-slate-400">{tier.label}</div>
              <div
                className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${tier.colorClass}`}
              >
                {loading ? '—' : tier.count}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Charts Row: Risk Distribution & Performance Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <h3 className="text-base font-semibold text-white">
              Risk Distribution
            </h3>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {summary.totalStudents} records
            </span>
          </div>
          <RiskDistributionChart summary={summary} />
        </section>

        <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <h3 className="text-base font-semibold text-white">
              Performance Distribution
            </h3>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              4 tiers
            </span>
          </div>
          <PerformanceDistributionChart summary={summary} />
        </section>
      </div>

      {/* Semester-Wise Analysis */}
      <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
          <div>
            <h3 className="text-base font-semibold text-white">
              Semester-Wise Analysis
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Risk distribution across Semesters 1–8 from saved Firestore records
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
          >
            Detailed Breakdown
          </button>
        </div>
        <SemesterWiseAnalysisChart semesters={semesters} />
      </section>

      {/* Main Content Grid: Recent Predictions + System Configuration */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Recent Predictions Table */}
        <section className="xl:col-span-8 rounded-xl bg-[#0F172A] border border-slate-800/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-white">
                Recent Predictions
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Latest student evaluations synced from Cloud Firestore
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('student-records')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              View All Records
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-10 rounded-lg bg-slate-800/50 animate-pulse"
                />
              ))}
            </div>
          ) : records.length === 0 ? (
            <div className="p-8 sm:p-10 text-center space-y-4">
              <div className="w-11 h-11 rounded-xl bg-[#141F38] border border-slate-800 mx-auto flex items-center justify-center">
                <Database className="w-5 h-5 text-blue-400" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h4 className="text-sm font-semibold text-slate-100">
                  No Student Records Stored Yet
                </h4>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Evaluate an individual student or upload a bulk Excel roster to
                  populate live statistics and charts.
                </p>
              </div>
              <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('individual-prediction')}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
                >
                  Open Individual Prediction
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('bulk-prediction')}
                  className="px-4 py-2 rounded-lg bg-[#141F38] hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap"
                >
                  Open Bulk Excel
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400 bg-[#0B1224]/60">
                    <th className="py-3 px-4">Student ID</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4 text-right">Sem</th>
                    <th className="py-3 px-4 text-right">Score</th>
                    <th className="py-3 px-4">Performance</th>
                    <th className="py-3 px-4">Risk Status</th>
                    <th className="py-3 px-4 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-sm">
                  {records.slice(0, 8).map((record) => (
                    <tr
                      key={record.recordId}
                      className="hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-300 tabular-nums">
                        {record.studentId}
                      </td>
                      <td className="py-3 px-4 text-slate-100 font-medium">
                        {record.studentName}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                        {record.currentSemester}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-300">
                        {record.academicScore}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-200">
                        {record.performanceCategory}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            record.academicRisk === 'At Risk'
                              ? 'text-rose-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {record.academicRisk === 'At Risk' ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{record.academicRisk}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(record)}
                          className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-medium"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* System Configuration */}
        <section className="xl:col-span-4 rounded-xl bg-[#0F172A] border border-slate-800/80 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <h3 className="text-base font-semibold text-white">
              System Configuration
            </h3>
            <Server className="w-4 h-4 text-purple-400 shrink-0" />
          </div>

          {backendError ? (
            <div className="rounded-lg bg-rose-950/40 border border-rose-500/30 p-3 text-xs text-rose-200">
              {backendError}
            </div>
          ) : (
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Active Role</dt>
                <dd className="font-mono text-xs text-blue-300">{role}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Record Scope</dt>
                <dd className="font-mono text-xs text-slate-200">
                  {isBootstrapAdmin
                    ? 'All Cohort Records'
                    : 'Own Faculty Records'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Node.js Backend</dt>
                <dd className="font-mono text-xs text-slate-200">
                  {backendHealth
                    ? `Active · Phase ${backendHealth.phase}`
                    : 'Checking...'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Firebase Auth</dt>
                <dd className="font-mono text-xs text-slate-200">
                  {user ? 'Verified Session' : 'Not Signed In'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">ML Adapter Mode</dt>
                <dd className="font-mono text-xs text-slate-200">
                  {predictionConfig?.externalApiConfigured
                    ? 'External FastAPI ML'
                    : 'Demo Rule-Based Standby'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">ML Service Status</dt>
                <dd
                  className={`font-mono text-xs ${
                    mlHealth?.status === 'ML_READY'
                      ? 'text-emerald-400'
                      : mlHealth?.status === 'ML_UNAVAILABLE'
                      ? 'text-rose-400'
                      : 'text-amber-300'
                  }`}
                >
                  {mlHealth?.status ?? 'Checking...'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">FastAPI Contract</dt>
                <dd className="font-mono text-xs text-slate-200">
                  v{predictionConfig?.contractVersion ?? '1.0.0'} · No Silent Fallback
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Sem 1 / Sem 2–8</dt>
                <dd className="font-mono text-xs text-blue-300 text-right">
                  Separate Endpoints
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-400">Sem 1 GPA Policy</dt>
                <dd className="font-mono text-xs text-slate-200">
                  Hidden · Never Zero
                </dd>
              </div>
            </dl>
          )}

          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 text-xs text-slate-400">
            <span>{isAdmin ? 'Manage accounts' : 'Architecture reference'}</span>
            <button
              type="button"
              onClick={() => onNavigate(isAdmin ? 'admin' : 'about')}
              className="text-blue-400 hover:text-blue-300 font-medium"
            >
              {isAdmin ? 'Admin Panel' : 'About Project'}
            </button>
          </div>
        </section>
      </div>

      <StudentDetailModal
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
      />
    </div>
  );
}
