import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeCohortSummary,
  computeSemesterBreakdown,
  filterStudentRecords,
  sortStudentRecordsNewestFirst,
} from '../src/lib/analyticsHelpers.ts';
import type { StudentRecord } from '../src/types/academic.ts';

function makeRecord(overrides: Partial<StudentRecord> = {}): StudentRecord {
  return {
    recordId: 'rec-1',
    ownerUid: 'faculty-uid-1',
    studentId: 'CS2024001',
    studentName: 'Aarav Sharma',
    currentSemester: 4,
    previousSemesterSgpa: 8.2,
    overallCgpa: 8.0,
    attendancePercent: 88,
    internalMarks: 41,
    assignmentMarks: 8.5,
    previousBacklogs: 0,
    academicRisk: 'Not At Risk',
    performanceCategory: 'Good',
    academicScore: 81.4,
    riskScore: 18.6,
    predictionReasons: ['Consistent attendance and internal marks.'],
    facultyRecommendations: ['Maintain current study cadence.'],
    predictionSource: 'DEMO_RULE_BASED_V1',
    createdAt: { seconds: 1000 },
    updatedAt: { seconds: 1000 },
    ...overrides,
  };
}

test('computeCohortSummary returns honest zeroes and null averages when empty', () => {
  const summary = computeCohortSummary([]);
  assert.equal(summary.totalStudents, 0);
  assert.equal(summary.atRiskCount, 0);
  assert.equal(summary.notAtRiskCount, 0);
  assert.deepEqual(summary.performanceCounts, {
    Excellent: 0,
    Good: 0,
    Average: 0,
    Poor: 0,
  });
  assert.equal(summary.meanAcademicScore, null);
  assert.equal(summary.meanRiskScore, null);
  assert.equal(summary.meanAttendance, null);
});

test('computeCohortSummary aggregates risk counts, performance tiers, and means accurately', () => {
  const records: StudentRecord[] = [
    makeRecord({
      recordId: 'r1',
      currentSemester: 1,
      previousSemesterSgpa: null,
      overallCgpa: null,
      academicRisk: 'Not At Risk',
      performanceCategory: 'Excellent',
      academicScore: 90,
      riskScore: 10,
      attendancePercent: 95,
    }),
    makeRecord({
      recordId: 'r2',
      academicRisk: 'At Risk',
      performanceCategory: 'Poor',
      academicScore: 36,
      riskScore: 64,
      attendancePercent: 58,
    }),
    makeRecord({
      recordId: 'r3',
      academicRisk: 'Not At Risk',
      performanceCategory: 'Average',
      academicScore: 63,
      riskScore: 37,
      attendancePercent: 75,
    }),
    makeRecord({
      recordId: 'r4',
      academicRisk: 'At Risk',
      performanceCategory: 'Good',
      academicScore: 71,
      riskScore: 29,
      attendancePercent: 72,
    }),
  ];

  const summary = computeCohortSummary(records);
  assert.equal(summary.totalStudents, 4);
  assert.equal(summary.atRiskCount, 2);
  assert.equal(summary.notAtRiskCount, 2);
  assert.deepEqual(summary.performanceCounts, {
    Excellent: 1,
    Good: 1,
    Average: 1,
    Poor: 1,
  });
  assert.equal(summary.meanAcademicScore, 65);
  assert.equal(summary.meanRiskScore, 35);
  assert.equal(summary.meanAttendance, 75);
});

test('computeSemesterBreakdown produces Semesters 1-8 and computes per-semester stats', () => {
  const records: StudentRecord[] = [
    makeRecord({
      recordId: 's1-a',
      currentSemester: 1,
      previousSemesterSgpa: null,
      overallCgpa: null,
      academicRisk: 'Not At Risk',
      academicScore: 84,
      riskScore: 16,
      attendancePercent: 90,
    }),
    makeRecord({
      recordId: 's1-b',
      currentSemester: 1,
      previousSemesterSgpa: null,
      overallCgpa: null,
      academicRisk: 'At Risk',
      academicScore: 42,
      riskScore: 58,
      attendancePercent: 60,
    }),
    makeRecord({
      recordId: 's5-a',
      currentSemester: 5,
      academicRisk: 'Not At Risk',
      academicScore: 78,
      riskScore: 22,
      attendancePercent: 85,
    }),
  ];

  const breakdown = computeSemesterBreakdown(records);
  assert.equal(breakdown.length, 8);
  assert.equal(breakdown[0].semester, 1);
  assert.equal(breakdown[0].total, 2);
  assert.equal(breakdown[0].notAtRisk, 1);
  assert.equal(breakdown[0].atRisk, 1);
  assert.equal(breakdown[0].avgAcademicScore, 63);
  assert.equal(breakdown[0].avgAttendance, 75);

  assert.equal(breakdown[1].semester, 2);
  assert.equal(breakdown[1].total, 0);
  assert.equal(breakdown[1].avgAcademicScore, null);

  assert.equal(breakdown[4].semester, 5);
  assert.equal(breakdown[4].total, 1);
  assert.equal(breakdown[4].avgAcademicScore, 78);
});

test('filterStudentRecords filters by search query, semester, risk, and performance category', () => {
  const records: StudentRecord[] = [
    makeRecord({
      recordId: '1',
      studentId: 'CS101',
      studentName: 'Priya Nair',
      currentSemester: 1,
      previousSemesterSgpa: null,
      overallCgpa: null,
      academicRisk: 'Not At Risk',
      performanceCategory: 'Excellent',
    }),
    makeRecord({
      recordId: '2',
      studentId: 'EC202',
      studentName: 'Rohan Verma',
      currentSemester: 4,
      academicRisk: 'At Risk',
      performanceCategory: 'Poor',
    }),
    makeRecord({
      recordId: '3',
      studentId: 'CS303',
      studentName: 'Meera Iyer',
      currentSemester: 4,
      academicRisk: 'At Risk',
      performanceCategory: 'Average',
    }),
  ];

  assert.equal(
    filterStudentRecords(records, {
      searchQuery: 'priya',
      semester: 'ALL',
      academicRisk: 'ALL',
      performanceCategory: 'ALL',
    }).length,
    1
  );

  assert.equal(
    filterStudentRecords(records, {
      searchQuery: 'cs',
      semester: 4,
      academicRisk: 'At Risk',
      performanceCategory: 'Average',
    }).map((r) => r.recordId)[0],
    '3'
  );
});

test('sortStudentRecordsNewestFirst orders by updatedAt/createdAt descending', () => {
  const sorted = sortStudentRecordsNewestFirst([
    makeRecord({ recordId: 'old', updatedAt: { seconds: 100 } }),
    makeRecord({ recordId: 'newest', updatedAt: { toMillis: () => 500000 } }),
    makeRecord({ recordId: 'middle', updatedAt: undefined, createdAt: { seconds: 250 } }),
  ]);

  assert.deepEqual(
    sorted.map((r) => r.recordId),
    ['newest', 'middle', 'old']
  );
});
