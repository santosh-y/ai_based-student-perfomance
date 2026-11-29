import type {
  AcademicRiskStatus,
  PerformanceCategory,
  StudentRecord,
} from '../types/academic';

export interface CohortSummary {
  totalStudents: number;
  atRiskCount: number;
  notAtRiskCount: number;
  performanceCounts: Record<PerformanceCategory, number>;
  meanAcademicScore: number | null;
  meanRiskScore: number | null;
  meanAttendance: number | null;
}

export interface SemesterStats {
  semester: number;
  total: number;
  atRisk: number;
  notAtRisk: number;
  avgAcademicScore: number | null;
  avgRiskScore: number | null;
  avgAttendance: number | null;
}

export type RecordOriginFilter = 'ALL' | 'REAL_ONLY' | 'DEMO_ONLY';

export interface StudentRecordFilters {
  searchQuery: string;
  semester: 'ALL' | number;
  academicRisk: 'ALL' | AcademicRiskStatus;
  performanceCategory: 'ALL' | PerformanceCategory;
  recordOrigin?: RecordOriginFilter;
}

function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'seconds' in ts &&
    typeof (ts as { seconds: unknown }).seconds === 'number'
  ) {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function sortStudentRecordsNewestFirst(
  records: StudentRecord[]
): StudentRecord[] {
  return [...records].sort((a, b) => {
    const aTime =
      getTimestampMillis(a.updatedAt) || getTimestampMillis(a.createdAt);
    const bTime =
      getTimestampMillis(b.updatedAt) || getTimestampMillis(b.createdAt);
    return bTime - aTime;
  });
}

export function computeCohortSummary(records: StudentRecord[]): CohortSummary {
  const totalStudents = records.length;
  const performanceCounts: Record<PerformanceCategory, number> = {
    Excellent: 0,
    Good: 0,
    Average: 0,
    Poor: 0,
  };

  let atRiskCount = 0;
  let notAtRiskCount = 0;
  let sumAcademic = 0;
  let sumRisk = 0;
  let sumAttendance = 0;

  for (const r of records) {
    if (r.academicRisk === 'At Risk') {
      atRiskCount += 1;
    } else {
      notAtRiskCount += 1;
    }

    if (r.performanceCategory in performanceCounts) {
      performanceCounts[r.performanceCategory] += 1;
    }

    sumAcademic += Number(r.academicScore) || 0;
    sumRisk += Number(r.riskScore) || 0;
    sumAttendance += Number(r.attendancePercent) || 0;
  }

  return {
    totalStudents,
    atRiskCount,
    notAtRiskCount,
    performanceCounts,
    meanAcademicScore:
      totalStudents > 0
        ? Math.round((sumAcademic / totalStudents) * 10) / 10
        : null,
    meanRiskScore:
      totalStudents > 0
        ? Math.round((sumRisk / totalStudents) * 10) / 10
        : null,
    meanAttendance:
      totalStudents > 0
        ? Math.round((sumAttendance / totalStudents) * 10) / 10
        : null,
  };
}

export function computeSemesterBreakdown(
  records: StudentRecord[]
): SemesterStats[] {
  const buckets = new Map<number, StudentRecord[]>();
  for (let sem = 1; sem <= 8; sem += 1) {
    buckets.set(sem, []);
  }

  for (const r of records) {
    const sem = Number(r.currentSemester);
    if (sem >= 1 && sem <= 8 && buckets.has(sem)) {
      buckets.get(sem)!.push(r);
    }
  }

  const result: SemesterStats[] = [];
  for (let sem = 1; sem <= 8; sem += 1) {
    const list = buckets.get(sem)!;
    const total = list.length;
    const atRisk = list.filter((r) => r.academicRisk === 'At Risk').length;
    const notAtRisk = total - atRisk;

    const avgAcademicScore =
      total > 0
        ? Math.round(
            (list.reduce((acc, r) => acc + (Number(r.academicScore) || 0), 0) /
              total) *
              10
          ) / 10
        : null;
    const avgRiskScore =
      total > 0
        ? Math.round(
            (list.reduce((acc, r) => acc + (Number(r.riskScore) || 0), 0) /
              total) *
              10
          ) / 10
        : null;
    const avgAttendance =
      total > 0
        ? Math.round(
            (list.reduce(
              (acc, r) => acc + (Number(r.attendancePercent) || 0),
              0
            ) /
              total) *
              10
          ) / 10
        : null;

    result.push({
      semester: sem,
      total,
      atRisk,
      notAtRisk,
      avgAcademicScore,
      avgRiskScore,
      avgAttendance,
    });
  }

  return result;
}

export function filterStudentRecords(
  records: StudentRecord[],
  filters: StudentRecordFilters
): StudentRecord[] {
  const q = filters.searchQuery.trim().toLowerCase();

  return records.filter((record) => {
    if (q) {
      const idMatch = record.studentId.toLowerCase().includes(q);
      const nameMatch = record.studentName.toLowerCase().includes(q);
      if (!idMatch && !nameMatch) {
        return false;
      }
    }

    if (
      filters.semester !== 'ALL' &&
      record.currentSemester !== filters.semester
    ) {
      return false;
    }

    if (
      filters.academicRisk !== 'ALL' &&
      record.academicRisk !== filters.academicRisk
    ) {
      return false;
    }

    if (
      filters.performanceCategory !== 'ALL' &&
      record.performanceCategory !== filters.performanceCategory
    ) {
      return false;
    }

    if (filters.recordOrigin === 'REAL_ONLY' && record.isDemo === true) {
      return false;
    }

    if (filters.recordOrigin === 'DEMO_ONLY' && record.isDemo !== true) {
      return false;
    }

    return true;
  });
}
