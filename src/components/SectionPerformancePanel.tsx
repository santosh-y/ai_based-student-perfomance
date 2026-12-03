import { Award, BarChart3, TrendingDown, Users } from 'lucide-react';
import type { OverallSectionReport } from '../lib/analyticsHelpers';
import {
  OverallStudentPerformanceChart,
  SectionPerformanceComparisonChart,
} from './charts/AcademicCharts';

interface SectionPerformancePanelProps {
  report: OverallSectionReport;
  title?: string;
  subtitle?: string;
}

const PERFORMANCE_BADGE: Record<string, string> = {
  Excellent: 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300',
  Good: 'bg-blue-950/60 border-blue-500/40 text-blue-300',
  Average: 'bg-amber-950/60 border-amber-500/40 text-amber-300',
  Poor: 'bg-rose-950/60 border-rose-500/40 text-rose-300',
};

export function SectionPerformancePanel({
  report,
  title = 'CSE Section-Wise Overall Performance (Sections A, B & C)',
  subtitle = 'Overall performance prediction across all CSE sections with best and worst performers highlighted per section.',
}: SectionPerformancePanelProps) {
  if (report.totalStudents === 0) {
    return null;
  }

  return (
    <section
      aria-label="CSE Section-Wise Performance Summary"
      className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-400 shrink-0" />
            <h3 className="text-base sm:text-lg font-semibold text-white">
              {title}
            </h3>
          </div>
          <p className="text-xs text-slate-400">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="rounded-lg bg-[#080D1A] border border-slate-800 px-3 py-2">
            <span className="text-slate-400">Total CSE Students: </span>
            <span className="font-mono font-semibold text-white">
              {report.totalStudents}
            </span>
          </div>
          <div className="rounded-lg bg-[#080D1A] border border-slate-800 px-3 py-2">
            <span className="text-slate-400">Overall Avg Score: </span>
            <span className="font-mono font-semibold text-blue-300">
              {report.overallAvgScore ?? '—'} / 100
            </span>
          </div>
          {report.overallPerformance && (
            <span
              className={`font-mono font-semibold px-3 py-2 rounded-lg border ${
                PERFORMANCE_BADGE[report.overallPerformance] ||
                'bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              Overall: {report.overallPerformance}
            </span>
          )}
        </div>
      </div>

      {/* Overall Best & Worst Across All Sections */}
      {(report.overallBestPerformer || report.overallWorstPerformer) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {report.overallBestPerformer && (
            <div className="rounded-lg bg-emerald-950/20 border border-emerald-500/30 p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <Award className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                    Overall Best Performer (CSE)
                  </div>
                  <div className="text-sm font-semibold text-white truncate mt-0.5">
                    {report.overallBestPerformer.studentName}
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    {report.overallBestPerformer.studentId} · Section{' '}
                    {report.overallBestPerformer.section} · Sem{' '}
                    {report.overallBestPerformer.currentSemester}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-mono font-bold text-emerald-400">
                  {report.overallBestPerformer.academicScore}
                </div>
                <div className="text-[11px] text-emerald-200/80">
                  {report.overallBestPerformer.performanceCategory}
                </div>
              </div>
            </div>
          )}

          {report.overallWorstPerformer && (
            <div className="rounded-lg bg-rose-950/20 border border-rose-500/30 p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <TrendingDown className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-rose-300">
                    Overall Worst Performer (CSE)
                  </div>
                  <div className="text-sm font-semibold text-white truncate mt-0.5">
                    {report.overallWorstPerformer.studentName}
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    {report.overallWorstPerformer.studentId} · Section{' '}
                    {report.overallWorstPerformer.section} · Sem{' '}
                    {report.overallWorstPerformer.currentSemester}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-mono font-bold text-rose-400">
                  {report.overallWorstPerformer.academicScore}
                </div>
                <div className="text-[11px] text-rose-200/80">
                  {report.overallWorstPerformer.academicRisk}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section A, B, C Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {report.sections.map((sec) => (
          <div
            key={sec.section}
            className="rounded-xl bg-[#080D1A] border border-slate-800/90 p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
              <div>
                <h4 className="text-sm font-semibold text-white">
                  CSE · Section {sec.section}
                </h4>
                <div className="text-xs text-slate-400 font-mono mt-0.5">
                  {sec.totalStudents} student{sec.totalStudents === 1 ? '' : 's'}
                </div>
              </div>

              {sec.overallPerformance ? (
                <span
                  className={`font-mono text-xs px-2.5 py-1 rounded border ${
                    PERFORMANCE_BADGE[sec.overallPerformance] ||
                    'bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  {sec.overallPerformance}
                </span>
              ) : (
                <span className="font-mono text-xs px-2.5 py-1 rounded border bg-slate-900 border-slate-800 text-slate-500">
                  No Data
                </span>
              )}
            </div>

            {sec.totalStudents === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No evaluated students in Section {sec.section} yet.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-[#0F172A] border border-slate-800/70 p-2">
                    <div className="text-[10px] text-slate-400">Avg Score</div>
                    <div className="text-sm font-mono font-semibold text-blue-300 mt-0.5">
                      {sec.avgAcademicScore}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0F172A] border border-slate-800/70 p-2">
                    <div className="text-[10px] text-slate-400">Attendance</div>
                    <div className="text-sm font-mono font-semibold text-slate-200 mt-0.5">
                      {sec.avgAttendance}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0F172A] border border-slate-800/70 p-2">
                    <div className="text-[10px] text-slate-400">At Risk</div>
                    <div
                      className={`text-sm font-mono font-semibold mt-0.5 ${
                        sec.atRiskCount > 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {sec.atRiskCount}
                    </div>
                  </div>
                </div>

                {/* Best Performer in Section */}
                {sec.bestPerformer && (
                  <div className="rounded-lg bg-emerald-950/25 border border-emerald-500/25 p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-semibold text-emerald-300 flex items-center gap-1">
                        <Award className="w-3.5 h-3.5" />
                        Best Performance
                      </span>
                      <span className="font-mono font-bold text-emerald-400">
                        {sec.bestPerformer.academicScore} / 100
                      </span>
                    </div>
                    <div className="text-xs font-medium text-white truncate">
                      {sec.bestPerformer.studentName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {sec.bestPerformer.studentId} · Sem{' '}
                      {sec.bestPerformer.currentSemester} ·{' '}
                      {sec.bestPerformer.performanceCategory}
                    </div>
                  </div>
                )}

                {/* Worst Performer in Section */}
                {sec.worstPerformer && (
                  <div className="rounded-lg bg-rose-950/25 border border-rose-500/25 p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-semibold text-rose-300 flex items-center gap-1">
                        <TrendingDown className="w-3.5 h-3.5" />
                        Worst Performance
                      </span>
                      <span className="font-mono font-bold text-rose-400">
                        {sec.worstPerformer.academicScore} / 100
                      </span>
                    </div>
                    <div className="text-xs font-medium text-white truncate">
                      {sec.worstPerformer.studentName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {sec.worstPerformer.studentId} · Sem{' '}
                      {sec.worstPerformer.currentSemester} ·{' '}
                      {sec.worstPerformer.academicRisk}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      {/* Overall Student Performance & Section Comparison Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
        <div className="rounded-xl bg-[#080D1A] border border-slate-800/90 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-400 shrink-0" />
              <h4 className="text-sm font-semibold text-white">
                Section-Wise Performance Comparison (A, B, C)
              </h4>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Mean · Best · Worst
            </span>
          </div>
          <SectionPerformanceComparisonChart report={report} />
        </div>

        <div className="rounded-xl bg-[#080D1A] border border-slate-800/90 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-purple-400 shrink-0" />
              <h4 className="text-sm font-semibold text-white">
                Overall Student Performance Prediction Graph
              </h4>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {report.students.length > 40
                ? `Top 40 of ${report.students.length}`
                : `${report.students.length} students`}
            </span>
          </div>
          <OverallStudentPerformanceChart report={report} />
        </div>
      </div>
    </section>
  );
}
