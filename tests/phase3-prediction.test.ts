import test from 'node:test';
import assert from 'node:assert/strict';
import {
  runDemoRuleBasedPrediction,
  validateStudentInput,
} from '../server/services/predictionProxy.ts';
import {
  isFirstSemester,
  validateStudentFormDraft,
} from '../src/services/predictionService.ts';

test('Semester 1 omits SGPA and CGPA and never treats missing GPA as zero', () => {
  assert.equal(isFirstSemester(1), true);
  assert.equal(isFirstSemester(2), false);

  const serverCheck = validateStudentInput({
    studentId: 'CS2026-001',
    studentName: 'Aarav Kulkarni',
    currentSemester: 1,
    previousSemesterSgpa: 0,
    overallCgpa: 0,
    attendancePercent: 92,
    internalMarks: 45,
    assignmentMarks: 9,
    previousBacklogs: 0,
  });

  assert.equal(serverCheck.valid, true);
  if (serverCheck.valid) {
    assert.equal(serverCheck.data.previousSemesterSgpa, null);
    assert.equal(serverCheck.data.overallCgpa, null);

    const result = runDemoRuleBasedPrediction(serverCheck.data);
    assert.equal(result.isDemoPrediction, true);
    assert.equal(result.predictionSource, 'DEMO_RULE_BASED_V1');
    assert.equal(result.academicRisk, 'Not At Risk');
    assert.equal(result.performanceCategory, 'Excellent');
    assert.ok(result.academicScore >= 85);
  }
});

test('Semesters 2-8 require valid SGPA and CGPA between 0 and 10', () => {
  const missingGpa = validateStudentInput({
    studentId: 'CS2026-002',
    studentName: 'Meera Nair',
    currentSemester: 4,
    previousSemesterSgpa: null,
    overallCgpa: 7.5,
    attendancePercent: 85,
    internalMarks: 35,
    assignmentMarks: 8,
    previousBacklogs: 0,
  });
  assert.equal(missingGpa.valid, false);

  const outOfRange = validateStudentInput({
    studentId: 'CS2026-002',
    studentName: 'Meera Nair',
    currentSemester: 4,
    previousSemesterSgpa: 10.5,
    overallCgpa: 7.5,
    attendancePercent: 85,
    internalMarks: 35,
    assignmentMarks: 8,
    previousBacklogs: 0,
  });
  assert.equal(outOfRange.valid, false);
});

test('Boundary validation enforces attendance (0-100), internal (0-50), assignment (0-10)', () => {
  const { errors } = validateStudentFormDraft({
    studentId: 'CS_101',
    studentName: 'Rohan Verma',
    currentSemester: 3,
    previousSemesterSgpa: '7.2',
    overallCgpa: '7.0',
    attendancePercent: '105',
    internalMarks: '55',
    assignmentMarks: '12',
    previousBacklogs: '0',
  });

  assert.ok(errors.attendancePercent);
  assert.ok(errors.internalMarks);
  assert.ok(errors.assignmentMarks);
});

test('At-risk indicators trigger At Risk status with actionable reasons and recommendations', () => {
  const result = runDemoRuleBasedPrediction({
    studentId: 'CS2026-099',
    studentName: 'Vikram Singh',
    currentSemester: 5,
    previousSemesterSgpa: 4.8,
    overallCgpa: 5.1,
    attendancePercent: 62,
    internalMarks: 16,
    assignmentMarks: 4,
    previousBacklogs: 3,
  });

  assert.equal(result.academicRisk, 'At Risk');
  assert.equal(result.performanceCategory, 'Poor');
  assert.ok(result.riskScore >= 45);
  assert.ok(result.predictionReasons.length >= 3);
  assert.ok(result.facultyRecommendations.length >= 3);
});
