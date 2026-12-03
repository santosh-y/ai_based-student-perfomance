import {
  CSE_SECTIONS,
  type AcademicRiskStatus,
  type CseSection,
  type PerformanceCategory,
  type StudentRecord,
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
  section?: 'ALL' | CseSection;
  semester: 'ALL' | number;
  academicRisk: 'ALL' | AcademicRiskStatus;
  performanceCategory: 'ALL' | PerformanceCategory;
  recordOrigin?: RecordOriginFilter;
}

export interface SectionPerformer {
  studentId: string;
  studentName: string;
  section: CseSection;
  currentSemester: number;
  academicScore: number;
  riskScore: number;
  attendancePercent: number;
  academicRisk: AcademicRiskStatus;
  performanceCategory: PerformanceCategory;
}

export interface SectionPerformanceSummary {
  section: CseSection;
  totalStudents: number;
  atRiskCount: number;
  notAtRiskCount: number;
  avgAcademicScore: number | null;
  avgRiskScore: number | null;
  avgAttendance: number | null;
  overallPerformance: PerformanceCategory | null;
  performanceCounts: Record<PerformanceCategory, number>;
  bestPerformer: SectionPerformer | null;
  worstPerformer: SectionPerformer | null;
}

export interface OverallSectionReport {
  totalStudents: number;
  overallAvgScore: number | null;
  overallPerformance: PerformanceCategory | null;
  sections: SectionPerformanceSummary[];
  overallBestPerformer: SectionPerformer | null;
  overallWorstPerformer: SectionPerformer | null;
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
      filters.section &&
      filters.section !== 'ALL' &&
      (record.section ?? 'A') !== filters.section
    ) {
      return false;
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

function classifyScoreToCategory(score: number): PerformanceCategory {
  if (score >= 80) return 'Excellent';
  if (score >= 65) return 'Good';
  if (score >= 45) return 'Average';
  return 'Poor';
}

function compareBestPerformer(a: SectionPerformer, b: SectionPerformer): number {
  if (b.academicScore !== a.academicScore) {
    return b.academicScore - a.academicScore;
  }
  if (a.riskScore !== b.riskScore) {
    return a.riskScore - b.riskScore;
  }
  return b.attendancePercent - a.attendancePercent;
}

function compareWorstPerformer(a: SectionPerformer, b: SectionPerformer): number {
  if (a.academicScore !== b.academicScore) {
    return a.academicScore - b.academicScore;
  }
  if (b.riskScore !== a.riskScore) {
    return b.riskScore - a.riskScore;
  }
  return a.attendancePercent - b.attendancePercent;
}

export function computeSectionPerformanceReport(
  items: {
    studentId: string;
    studentName: string;
    section?: CseSection;
    currentSemester: number;
    attendancePercent: number;
    academicScore: number;
    riskScore: number;
    academicRisk: AcademicRiskStatus;
    performanceCategory: PerformanceCategory;
  }[]
): OverallSectionReport {
  const bySection = new Map<CseSection, SectionPerformer[]>();
  for (const sec of CSE_SECTIONS) {
    bySection.set(sec, []);
  }

  const allPerformers: SectionPerformer[] = [];
  for (const item of items) {
    const sec: CseSection = CSE_SECTIONS.includes(item.section as CseSection)
      ? (item.section as CseSection)
      : 'A';
    const performer: SectionPerformer = {
      studentId: item.studentId,
      studentName: item.studentName,
      section: sec,
      currentSemester: item.currentSemester,
      academicScore: Number(item.academicScore) || 0,
      riskScore: Number(item.riskScore) || 0,
      attendancePercent: Number(item.attendancePercent) || 0,
      academicRisk: item.academicRisk,
      performanceCategory: item.performanceCategory,
    };
    bySection.get(sec)!.push(performer);
    allPerformers.push(performer);
  }

  const sections: SectionPerformanceSummary[] = CSE_SECTIONS.map((sec) => {
    const list = bySection.get(sec)!;
    const totalStudents = list.length;
    const performanceCounts: Record<PerformanceCategory, number> = {
      Excellent: 0,
      Good: 0,
      Average: 0,
      Poor: 0,
    };

    if (totalStudents === 0) {
      return {
        section: sec,
        totalStudents: 0,
        atRiskCount: 0,
        notAtRiskCount: 0,
        avgAcademicScore: null,
        avgRiskScore: null,
        avgAttendance: null,
        overallPerformance: null,
        performanceCounts,
        bestPerformer: null,
        worstPerformer: null,
      };
    }

    let atRiskCount = 0;
    let sumScore = 0;
    let sumRisk = 0;
    let sumAtt = 0;
    let best = list[0];
    let worst = list[0];

    for (const student of list) {
      if (student.academicRisk === 'At Risk') atRiskCount += 1;
      if (student.performanceCategory in performanceCounts) {
        performanceCounts[student.performanceCategory] += 1;
      }
      sumScore += student.academicScore;
      sumRisk += student.riskScore;
      sumAtt += student.attendancePercent;

      if (compareBestPerformer(student, best) < 0) best = student;
      if (compareWorstPerformer(student, worst) < 0) worst = student;
    }

    const avgAcademicScore = Math.round((sumScore / totalStudents) * 10) / 10;
    const avgRiskScore = Math.round((sumRisk / totalStudents) * 10) / 10;
    const avgAttendance = Math.round((sumAtt / totalStudents) * 10) / 10;

    return {
      section: sec,
      totalStudents,
      atRiskCount,
      notAtRiskCount: totalStudents - atRiskCount,
      avgAcademicScore,
      avgRiskScore,
      avgAttendance,
      overallPerformance: classifyScoreToCategory(avgAcademicScore),
      performanceCounts,
      bestPerformer: best,
      worstPerformer: worst,
    };
  });

  const totalStudents = allPerformers.length;
  const overallAvgScore =
    totalStudents > 0
      ? Math.round(
          (allPerformers.reduce((acc, s) => acc + s.academicScore, 0) /
            totalStudents) *
            10
        ) / 10
      : null;

  let overallBestPerformer: SectionPerformer | null = null;
  let overallWorstPerformer: SectionPerformer | null = null;
  if (totalStudents > 0) {
    overallBestPerformer = [...allPerformers].sort(compareBestPerformer)[0];
    overallWorstPerformer = [...allPerformers].sort(compareWorstPerformer)[0];
  }

  return {
    totalStudents,
    overallAvgScore,
    overallPerformance:
      overallAvgScore !== null ? classifyScoreToCategory(overallAvgScore) : null,
    sections,
    overallBestPerformer,
    overallWorstPerformer,
  };
}
