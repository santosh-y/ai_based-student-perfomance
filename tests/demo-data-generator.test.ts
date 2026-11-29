import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEMO_SEMESTER_DISTRIBUTION,
  DEMO_TOTAL_TARGET,
  generateSyntheticDemoStudents,
} from '../src/lib/demoDataGenerator.ts';

test('generateSyntheticDemoStudents creates exactly 1,000 unique synthetic records with exact semester distribution', () => {
  const records = generateSyntheticDemoStudents('admin-uid-test');
  assert.equal(records.length, 1000);
  assert.equal(records.length, DEMO_TOTAL_TARGET);

  const countBySem = new Map<number, number>();
  const seenStudentIds = new Set<string>();
  const seenRecordIds = new Set<string>();

  for (const r of records) {
    assert.equal(r.isDemo, true);
    assert.equal(r.ownerUid, 'admin-uid-test');
    assert.ok(r.recordId.startsWith('demo_stu_'));
    assert.equal(seenStudentIds.has(r.studentId), false);
    assert.equal(seenRecordIds.has(r.recordId), false);
    seenStudentIds.add(r.studentId);
    seenRecordIds.add(r.recordId);

    countBySem.set(r.currentSemester, (countBySem.get(r.currentSemester) ?? 0) + 1);
  }

  for (const bucket of DEMO_SEMESTER_DISTRIBUTION) {
    assert.equal(countBySem.get(bucket.semester), bucket.count);
  }
});

test('Semester 1 synthetic records omit SGPA/CGPA and always have 0 backlogs; Semesters 2-8 have valid GPAs', () => {
  const records = generateSyntheticDemoStudents('admin-uid-test');
  const sem1 = records.filter((r) => r.currentSemester === 1);
  const sem2to8 = records.filter((r) => r.currentSemester >= 2);

  assert.equal(sem1.length, 200);
  assert.equal(sem2to8.length, 800);

  for (const r of sem1) {
    assert.equal(r.previousSemesterSgpa, null);
    assert.equal(r.overallCgpa, null);
    assert.equal(r.previousBacklogs, 0);
  }

  for (const r of sem2to8) {
    assert.ok(typeof r.previousSemesterSgpa === 'number');
    assert.ok(r.previousSemesterSgpa >= 0 && r.previousSemesterSgpa <= 10);
    assert.ok(typeof r.overallCgpa === 'number');
    assert.ok(r.overallCgpa >= 0 && r.overallCgpa <= 10);
  }
});

test('All generated numeric metrics stay within bounds and include all performance tiers, risk outcomes, and edge patterns', () => {
  const records = generateSyntheticDemoStudents('admin-uid-test');

  const perfSet = new Set(records.map((r) => r.performanceCategory));
  const riskSet = new Set(records.map((r) => r.academicRisk));

  assert.deepEqual([...perfSet].sort(), ['Average', 'Excellent', 'Good', 'Poor']);
  assert.deepEqual([...riskSet].sort(), ['At Risk', 'Not At Risk']);

  assert.ok(records.some((r) => r.attendancePercent < 65));
  assert.ok(records.some((r) => r.internalMarks < 20));
  assert.ok(records.some((r) => r.currentSemester >= 2 && r.previousBacklogs > 0));

  for (const r of records) {
    assert.ok(r.attendancePercent >= 0 && r.attendancePercent <= 100);
    assert.ok(r.internalMarks >= 0 && r.internalMarks <= 50);
    assert.ok(r.assignmentMarks >= 0 && r.assignmentMarks <= 10);
    assert.ok(Number.isInteger(r.previousBacklogs) && r.previousBacklogs >= 0 && r.previousBacklogs <= 50);
    assert.ok(r.academicScore >= 0 && r.academicScore <= 100);
    assert.ok(r.riskScore >= 0 && r.riskScore <= 100);
  }
});
