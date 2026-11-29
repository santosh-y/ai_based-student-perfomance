import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Database,
  Download,
  Eye,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { StudentDetailModal } from '../components/StudentDetailModal';
import { useAuth } from '../context/AuthContext';
import { useStudentRecords } from '../hooks/useStudentRecords';
import {
  filterStudentRecords,
  type RecordOriginFilter,
  type StudentRecordFilters,
} from '../lib/analyticsHelpers';
import { downloadPredictionResultsExcel } from '../lib/excelPredictionHelpers';
import type {
  AcademicRiskStatus,
  NavRouteId,
  PerformanceCategory,
  StudentRecord,
} from '../types/academic';

interface StudentRecordsPageProps {
  onNavigate: (route: NavRouteId) => void;
}

const DEFAULT_FILTERS: StudentRecordFilters = {
  searchQuery: '',
  semester: 'ALL',
  academicRisk: 'ALL',
  performanceCategory: 'ALL',
  recordOrigin: 'ALL',
};

const PAGE_SIZE = 50;

export function StudentRecordsPage({ onNavigate }: StudentRecordsPageProps) {
  const { isBootstrapAdmin } = useAuth();
  const { records, loading, deleteStudentRecord } = useStudentRecords();

  const [filters, setFilters] = useState<StudentRecordFilters>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [selectedRecord, setSelectedRecord] = useState<StudentRecord | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredRecords = useMemo(
    () => filterStudentRecords(records, filters),
    [records, filters]
  );

  useEffect(() => {
    setPage(1);
  }, [filters]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, safePage]);

  const hasActiveFilters =
    filters.searchQuery.trim() !== '' ||
    filters.semester !== 'ALL' ||
    filters.academicRisk !== 'ALL' ||
    filters.performanceCategory !== 'ALL' ||
    (filters.recordOrigin ?? 'ALL') !== 'ALL';

  const handleExportFiltered = () => {
    if (filteredRecords.length === 0) return;
    downloadPredictionResultsExcel(
      filteredRecords.map((r, idx) => ({
        rowNumber: idx + 1,
        recordId: r.recordId,
        input: {
          studentId: r.studentId,
          studentName: r.studentName,
          currentSemester: r.currentSemester,
          previousSemesterSgpa: r.previousSemesterSgpa,
          overallCgpa: r.overallCgpa,
          attendancePercent: r.attendancePercent,
          internalMarks: r.internalMarks,
          assignmentMarks: r.assignmentMarks,
          previousBacklogs: r.previousBacklogs,
        },
        prediction: {
          academicRisk: r.academicRisk,
          performanceCategory: r.performanceCategory,
          academicScore: r.academicScore,
          riskScore: r.riskScore,
          predictionReasons: r.predictionReasons,
          facultyRecommendations: r.facultyRecommendations,
          predictionSource: r.predictionSource,
        },
      })),
      []
    );
  };

  const handleDelete = async (recordId: string) => {
    setDeletingId(recordId);
    try {
      await deleteStudentRecord(recordId);
      setConfirmDeleteId(null);
      if (selectedRecord?.recordId === recordId) {
        setSelectedRecord(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-semibold text-white">
            Student Records
          </h2>
          <p className="text-sm text-slate-400">
            {isBootstrapAdmin
              ? 'Viewing all evaluated student records across the institution.'
              : 'Viewing only student records created under your faculty account.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={filteredRecords.length === 0}
            onClick={handleExportFiltered}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 border border-slate-700/80 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-blue-400" />
            <span>Export (.xlsx)</span>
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

      {/* Search & Filter Controls */}
      <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 p-4 space-y-3">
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
              aria-label="Filter by record origin"
              value={filters.recordOrigin ?? 'ALL'}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  recordOrigin: e.target.value as RecordOriginFilter,
                }))
              }
              className="flex-1 px-3 py-2 rounded-lg bg-[#080D1A] border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">All Sources</option>
              <option value="REAL_ONLY">Real Records</option>
              <option value="DEMO_ONLY">Synthetic Demo</option>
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

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono tabular-nums">
          <span>
            Showing {filteredRecords.length} of {records.length} permitted records
          </span>
          {totalPages > 1 && (
            <span>
              Page {safePage} of {totalPages} ({PAGE_SIZE} per page)
            </span>
          )}
        </div>
      </section>

      {/* Records Table */}
      <section className="rounded-xl bg-[#0F172A] border border-slate-800/80 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="h-11 rounded-lg bg-slate-800/50 animate-pulse"
              />
            ))}
          </div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center space-y-4">
            <div className="w-11 h-11 rounded-xl bg-[#141F38] border border-slate-800 mx-auto flex items-center justify-center">
              <Database className="w-5 h-5 text-blue-400" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h3 className="text-sm font-semibold text-slate-100">
                No Permitted Student Records Found
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Evaluate a student individually or upload an Excel batch to save
                records into Cloud Firestore.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('individual-prediction')}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
              >
                Individual Prediction
              </button>
              <button
                type="button"
                onClick={() => onNavigate('bulk-prediction')}
                className="px-4 py-2 rounded-lg bg-[#141F38] hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-sm font-medium"
              >
                Bulk Excel Prediction
              </button>
            </div>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-200">
              No records match your current search or filter selection.
            </p>
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400 bg-[#0B1224]/60">
                  <th className="py-3 px-4">Student ID</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4 text-right">Sem</th>
                  <th className="py-3 px-4 text-right">SGPA / CGPA</th>
                  <th className="py-3 px-4 text-right">Attendance</th>
                  <th className="py-3 px-4 text-right">Internal</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4 text-right">Risk</th>
                  <th className="py-3 px-4">Academic Risk</th>
                  <th className="py-3 px-4">Performance</th>
                  <th className="py-3 px-4">Model / Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {paginatedRecords.map((record) => {
                  const confirmingDelete = confirmDeleteId === record.recordId;
                  const isBusy = deletingId === record.recordId;
                  const modelVersion =
                    record.modelVersion || record.predictionSource;
                  const predStatus =
                    record.predictionStatus ||
                    (record.predictionSource.startsWith('DEMO')
                      ? 'DEMO_RULE_BASED'
                      : 'ML_PREDICTED');
                  return (
                    <tr
                      key={record.recordId}
                      className="hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-200">
                        <div>{record.studentId}</div>
                        {record.isDemo && (
                          <div className="text-[10px] text-amber-300/90 mt-0.5">
                            SYNTHETIC DEMO
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-100 font-medium">
                        {record.studentName}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                        {record.currentSemester}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-300">
                        {record.currentSemester === 1
                          ? 'N/A (Sem 1)'
                          : `${record.previousSemesterSgpa ?? '—'} / ${
                              record.overallCgpa ?? '—'
                            }`}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                        {record.attendancePercent}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                        {record.internalMarks}/50
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-300">
                        {record.academicScore}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-purple-300">
                        {record.riskScore}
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
                      <td className="py-3 px-4 text-xs text-slate-200 font-medium">
                        {record.performanceCategory}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">
                        <div className="text-slate-200 truncate max-w-[140px]">
                          {modelVersion}
                        </div>
                        <div
                          className={
                            predStatus === 'ML_PREDICTED'
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                          }
                        >
                          {predStatus}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {confirmingDelete ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(record.recordId)}
                              className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium whitespace-nowrap"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedRecord(record)}
                              className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-medium whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(record.recordId)}
                              aria-label={`Delete ${record.studentName}`}
                              className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800/70"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && !loading && filteredRecords.length > 0 && (
          <div className="px-5 py-3.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-mono text-slate-400 tabular-nums">
              Rows {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredRecords.length)} of{' '}
              {filteredRecords.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage(1)}
                className="px-2.5 py-1.5 rounded bg-[#080D1A] hover:bg-slate-800 disabled:opacity-40 border border-slate-700/80 text-slate-200"
              >
                First
              </button>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1.5 rounded bg-[#080D1A] hover:bg-slate-800 disabled:opacity-40 border border-slate-700/80 text-slate-200"
              >
                Previous
              </button>
              <span className="font-mono text-slate-300 px-2 tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1.5 rounded bg-[#080D1A] hover:bg-slate-800 disabled:opacity-40 border border-slate-700/80 text-slate-200"
              >
                Next
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage(totalPages)}
                className="px-2.5 py-1.5 rounded bg-[#080D1A] hover:bg-slate-800 disabled:opacity-40 border border-slate-700/80 text-slate-200"
              >
                Last
              </button>
            </div>
          </div>
        )}
      </section>

      <StudentDetailModal
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
      />
    </div>
  );
}
