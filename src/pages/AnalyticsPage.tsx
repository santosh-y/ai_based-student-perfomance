import { useMemo, useState } from 'react';
import { ArrowLeft, BarChart3, RotateCcw, Search } from 'lucide-react';
import {
  PerformanceDistributionChart,
  RiskDistributionChart,
  SemesterWiseAnalysisChart,
} from '../components/charts/AcademicCharts';
import { SectionPerformancePanel } from '../components/SectionPerformancePanel';
import { useAuth } from '../context/AuthContext';
import { useStudentRecords } from '../hooks/useStudentRecords';
import {
  computeCohortSummary,
  computeSectionPerformanceReport,
  computeSemesterBreakdown,
  filterStudentRecords,
  type StudentRecordFilters,
} from '../lib/analyticsHelpers';
import {
  CSE_SECTIONS,
  type AcademicRiskStatus,
  type CseSection,
  type NavRouteId,
  type PerformanceCategory,
} from '../types/academic';

interface AnalyticsPageProps {
  onNavigate: (route: NavRouteId) => void;
}

const DEFAULT_FILTERS: StudentRecordFilters = {
  searchQuery: '',
  section: 'ALL',
  semester: 'ALL',
  academicRisk: 'ALL',
  performanceCategory: 'ALL',
};

export function AnalyticsPage({ onNavigate }: AnalyticsPageProps) {
  const { isBootstrapAdmin } = useAuth();
  const { records, loading } = useStudentRecords();
  const [filters, setFilters] = useState<StudentRecordFilters>(DEFAULT_FILTERS);

  const filteredRecords = useMemo(
    () => filterStudentRecords(records, filters),
    [records, filters]
  );

  const summary = useMemo(
    () => computeCohortSummary(filteredRecords),
    [filteredRecords]
  );
  const semesters = useMemo(
    () => computeSemesterBreakdown(filteredRecords),
    [filteredRecords]
  );
  const sectionReport = useMemo(
    () => computeSectionPerformanceReport(filteredRecords),
    [filteredRecords]
  );

  const hasActiveFilters =
    filters.searchQuery.trim() !== '' ||
    (filters.section ?? 'ALL') !== 'ALL' ||
    filters.semester !== 'ALL' ||
    filters.academicRisk !== 'ALL' ||
    filters.performanceCategory !== 'ALL';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>
              {isBootstrapAdmin
                ? 'All Cohort Records'
                : 'Faculty-Scoped Records'}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold text-white">
            Cohort Analytics &amp; Semester Breakdown
          </h2>
          <p className="text-sm text-slate-400">
            Visualizations computed dynamically from your permitted Cloud
            Firestore student records.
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

      {/* Filter Bar */}
      <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filters.searchQuery}
              onChange={(e) =>
                setFilters((f) => ({ ...f, searchQuery: e.target.value }))
              }
              placeholder="Search by Student ID or Name..."
              aria-label="Search student records"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            aria-label="Filter by semester"
            value={filters.semester}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                semester:
                  e.target.value === 'ALL' ? 'ALL' : Number(e.target.value),
              }))
            }
            className="px-3 py-2 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Semesters</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
              <option key={sem} value={sem}>
                Semester {sem}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by academic risk"
            value={filters.academicRisk}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                academicRisk: e.target.value as 'ALL' | AcademicRiskStatus,
              }))
            }
            className="px-3 py-2 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Risk Statuses</option>
            <option value="At Risk">At Risk</option>
            <option value="Not At Risk">Not At Risk</option>
          </select>

          <select
            aria-label="Filter by performance category"
            value={filters.performanceCategory}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                performanceCategory: e.target.value as
                  | 'ALL'
                  | PerformanceCategory,
              }))
            }
            className="px-3 py-2 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Performance</option>
            <option value="Excellent">Excellent</option>
            <option value="Good">Good</option>
            <option value="Average">Average</option>
            <option value="Poor">Poor</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by CSE section"
              value={filters.section ?? 'ALL'}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  section: e.target.value as 'ALL' | CseSection,
                }))
              }
              className="flex-1 px-3 py-2 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">All CSE Sections</option>
              {CSE_SECTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  CSE · Section {sec}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                title="Clear filters"
                className="p-2 rounded-lg bg-[#080D1A] hover:bg-slate-800 border border-slate-700/80 text-slate-300"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </section>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-xl bg-[#0F172A] border border-slate-800/80 animate-pulse" />
          <div className="h-80 rounded-xl bg-[#0F172A] border border-slate-800/80 animate-pulse" />
        </div>
      ) : (
        <>
          {/* CSE Section-Wise Overall Performance */}
          <SectionPerformancePanel report={sectionReport} />

          {/* Summary Strip */}
          <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Total', value: summary.totalStudents, color: 'text-white' },
              { label: 'At Risk', value: summary.atRiskCount, color: 'text-rose-400' },
              {
                label: 'Not At Risk',
                value: summary.notAtRiskCount,
                color: 'text-emerald-400',
              },
              {
                label: 'Excellent',
                value: summary.performanceCounts.Excellent,
                color: 'text-blue-400',
              },
              {
                label: 'Good',
                value: summary.performanceCounts.Good,
                color: 'text-purple-400',
              },
              {
                label: 'Average',
                value: summary.performanceCounts.Average,
                color: 'text-amber-300',
              },
              {
                label: 'Poor',
                value: summary.performanceCounts.Poor,
                color: 'text-rose-400',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-4 space-y-1"
              >
                <div className="text-xs text-slate-400">{item.label}</div>
                <div
                  className={`text-xl font-semibold font-mono tabular-nums ${item.color}`}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </section>

          {/* Risk & Performance Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                <h3 className="text-base font-semibold text-white">
                  Risk Distribution Chart
                </h3>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {summary.totalStudents} matched
                </span>
              </div>
              <RiskDistributionChart summary={summary} />
            </section>

            <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                <h3 className="text-base font-semibold text-white">
                  Performance Distribution Chart
                </h3>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  4 categories
                </span>
              </div>
              <PerformanceDistributionChart summary={summary} />
            </section>
          </div>

          {/* Semester-Wise Analysis Chart & Table */}
          <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-5 space-y-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Semester-Wise Analysis (Semesters 1–8)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Risk distribution and average academic scores per semester
                </p>
              </div>
            </div>

            <SemesterWiseAnalysisChart semesters={semesters} />

            <div className="overflow-x-auto pt-2 border-t border-slate-800/80">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400 bg-[#0B1224]/60">
                    <th className="py-3 px-4">Semester</th>
                    <th className="py-3 px-4 text-right">Students</th>
                    <th className="py-3 px-4 text-right">At Risk</th>
                    <th className="py-3 px-4 text-right">Not At Risk</th>
                    <th className="py-3 px-4 text-right">Avg Academic Score</th>
                    <th className="py-3 px-4 text-right">Avg Risk Score</th>
                    <th className="py-3 px-4 text-right">Avg Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-sm">
                  {semesters.map((s) => (
                    <tr
                      key={s.semester}
                      className="hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-medium text-slate-100">
                        Semester {s.semester}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                        {s.total}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-400">
                        {s.atRisk}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-400">
                        {s.notAtRisk}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-blue-300">
                        {s.avgAcademicScore ?? '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-purple-300">
                        {s.avgRiskScore ?? '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-300">
                        {s.avgAttendance !== null ? `${s.avgAttendance}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
