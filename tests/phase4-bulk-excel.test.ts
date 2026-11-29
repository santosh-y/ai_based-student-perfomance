import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  parseExcelArrayBuffer,
  sanitizeSpreadsheetCell,
  validateAndParseWorksheetRows,
} from '../src/lib/excelPredictionHelpers.ts';
import {
  BatchValidationError,
  evaluateStudentBatch,
} from '../server/services/predictionProxy.ts';

const EXACT_HEADERS = [
  'Student ID',
  'Student Name',
  'Semester',
  'Previous Semester SGPA',
  'Overall CGPA',
  'Attendance',
  'Internal Marks',
  'Assignment Marks',
  'Previous Backlogs',
];

test('validateAndParseWorksheetRows enforces exact column names ignoring only leading/trailing spaces', () => {
  // Missing columns
  const missingResult = validateAndParseWorksheetRows([
    ['Student ID', 'Student Name', 'Semester', 'Attendance'],
    ['CS01', 'Test User', 2, 85],
  ]);
  assert.equal(missingResult.headerValid, false);
  assert.ok(missingResult.missingColumns.includes('Previous Semester SGPA'));
  assert.ok(missingResult.missingColumns.includes('Overall CGPA'));
  assert.ok(missingResult.missingColumns.includes('Internal Marks'));

  // Wrong casing or internal extra spaces must NOT match
  const caseMismatch = validateAndParseWorksheetRows([
    [
      'student id',
      'Student  Name',
      'Semester',
      'Previous Semester SGPA',
      'Overall CGPA',
      'Attendance',
      'Internal Marks',
      'Assignment Marks',
      'Previous Backlogs',
    ],
  ]);
  assert.equal(caseMismatch.headerValid, false);
  assert.ok(caseMismatch.missingColumns.includes('Student ID'));
  assert.ok(caseMismatch.missingColumns.includes('Student Name'));
  assert.ok(caseMismatch.unexpectedColumns.includes('student id'));
  assert.ok(caseMismatch.unexpectedColumns.includes('Student  Name'));

  // Leading and trailing spaces MUST be accepted
  const trimmedMatch = validateAndParseWorksheetRows([
    EXACT_HEADERS.map((h) => `  ${h}   `),
    ['CS101', 'Diya Nair', 1, 'NaN', 'null', 91, 44, 9, 0],
  ]);
  assert.equal(trimmedMatch.headerValid, true);
  assert.equal(trimmedMatch.validationReport.passedValidation, true);
  assert.equal(trimmedMatch.validRows[0].input.previousSemesterSgpa, null);
  assert.equal(trimmedMatch.validRows[0].input.overallCgpa, null);
});

test('validateAndParseWorksheetRows enforces Semester 1 GPA rules, catches missing/out-of-range values, and tracks full validation report', () => {
  const matrix: unknown[][] = [
    EXACT_HEADERS,
    // Row 2: Valid Semester 1 student with blank SGPA/CGPA
    ['CS2026-01', 'Aarav Kulkarni', 1, '', '', 90, 42, 9, 0],
    // Row 3: Valid Semester 4 student
    ['CS2026-02', 'Meera Nair', 4, 8.1, 7.9, 86, 40, 8, 0],
    // Row 4: Duplicate Student ID
    ['CS2026-01', 'Duplicate Student', 2, 7.0, 7.0, 80, 35, 7, 0],
    // Row 5: Missing SGPA for Semester 3 and out-of-range attendance/marks/backlogs
    ['CS2026-03', 'Invalid Marks', 3, '', 7.1, 120, 60, 12, -1],
  ];

  const parsed = validateAndParseWorksheetRows(matrix, 'Roster');
  assert.equal(parsed.headerValid, true);
  assert.equal(parsed.validRows.length, 2);
  assert.equal(parsed.invalidRows.length, 2);

  // Validation report counters
  assert.equal(parsed.validationReport.totalRecords, 4);
  assert.equal(parsed.validationReport.validCount, 2);
  assert.equal(parsed.validationReport.invalidCount, 2);
  assert.equal(parsed.validationReport.duplicateStudentIdCount, 1);
  assert.equal(parsed.validationReport.duplicateStudentIds.length, 1);
  assert.equal(parsed.validationReport.duplicateStudentIds[0].firstRow, 2);
  assert.deepEqual(
    parsed.validationReport.duplicateStudentIds[0].duplicateRows,
    [4]
  );
  assert.equal(parsed.validationReport.missingValueCount, 1);
  assert.equal(parsed.validationReport.outOfRangeCount, 4);
  assert.equal(parsed.validationReport.sem1NullGpaPreservedCount, 1);
  assert.equal(parsed.validationReport.passedValidation, false);

  // Semester 1 null GPA verification
  assert.equal(parsed.validRows[0].input.currentSemester, 1);
  assert.equal(parsed.validRows[0].input.previousSemesterSgpa, null);
  assert.equal(parsed.validRows[0].input.overallCgpa, null);

  // Duplicate row error check with exact Excel row number
  assert.equal(parsed.invalidRows[0].rowNumber, 4);
  assert.match(parsed.invalidRows[0].errors.join(' '), /Duplicate Student ID/i);

  // Invalid row errors check with exact Excel row number
  assert.equal(parsed.invalidRows[1].rowNumber, 5);
  const row5Errors = parsed.invalidRows[1].errors.join(' ');
  assert.match(row5Errors, /Previous Semester SGPA is required/i);
  assert.match(row5Errors, /Attendance must be between 0 and 100/i);
  assert.match(row5Errors, /Internal Marks must be between 0 and 50/i);
  assert.match(row5Errors, /Assignment Marks must be between 0 and 10/i);
  assert.match(row5Errors, /Previous Backlogs must be a non-negative integer/i);
});

test('validateAndParseWorksheetRows validates internal and assignment marks against configured max marks and preserves exact row numbers across blank rows', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    EXACT_HEADERS,
    ['CS10', 'Valid Row 2', 2, 7.5, 7.4, 82, 28, 4.5, 0],
    ['', '', '', '', '', '', '', '', ''], // Blank Row 3 inside dataset must not be silently skipped or shift Row 4
    ['CS11', 'Exceeds Configured Max', 2, 7.5, 7.4, 82, 35, 6, 1.5], // Row 4: fractional backlogs + exceeds 30/5
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'ConfiguredLimits');

  const nodeBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  const arrayBuf = Uint8Array.from(nodeBuf).buffer;

  const parsed = parseExcelArrayBuffer(arrayBuf, {
    internalMaxMarks: 30,
    assignmentMaxMarks: 5,
  });

  assert.equal(parsed.headerValid, true);
  assert.equal(parsed.validationReport.totalRecords, 3);
  assert.equal(parsed.validationReport.validCount, 1);
  assert.equal(parsed.validationReport.invalidCount, 2);
  assert.equal(parsed.validationReport.passedValidation, false);

  // Blank interior Row 3 is reported on Row 3
  assert.equal(parsed.invalidRows[0].rowNumber, 3);

  // Row 4 is reported accurately as Excel Row 4 (not shifted to 3)
  assert.equal(parsed.invalidRows[1].rowNumber, 4);
  const row4Errors = parsed.invalidRows[1].errors.join(' ');
  assert.match(row4Errors, /Internal Marks must be between 0 and 30/i);
  assert.match(row4Errors, /Assignment Marks must be between 0 and 5/i);
  assert.match(row4Errors, /Previous Backlogs must be a non-negative integer/i);
});

test('parseExcelArrayBuffer parses a valid .xlsx workbook, preserves Semester 1 null GPAs, and evaluates all rows', async () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet([
    {
      'Student ID': 'ECE101',
      'Student Name': 'Priya Menon',
      Semester: 1,
      'Previous Semester SGPA': '',
      'Overall CGPA': '',
      Attendance: 88,
      'Internal Marks': 39,
      'Assignment Marks': 8,
      'Previous Backlogs': 0,
    },
    {
      'Student ID': 'ECE102',
      'Student Name': 'Karan Patel',
      Semester: 5,
      'Previous Semester SGPA': 4.5,
      'Overall CGPA': 5.0,
      Attendance: 64,
      'Internal Marks': 17,
      'Assignment Marks': 4,
      'Previous Backlogs': 2,
    },
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Students');

  const nodeBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  const arrayBuf = Uint8Array.from(nodeBuf).buffer;

  const parsed = parseExcelArrayBuffer(arrayBuf);
  assert.equal(parsed.headerValid, true);
  assert.equal(parsed.validationReport.passedValidation, true);
  assert.equal(parsed.validRows.length, 2);
  assert.equal(parsed.validRows[0].input.previousSemesterSgpa, null);
  assert.equal(parsed.validRows[0].input.overallCgpa, null);

  const batchResult = await evaluateStudentBatch(
    parsed.validRows.map((r) => ({
      rowNumber: r.rowNumber,
      data: { ...r.input } as Record<string, unknown>,
    })),
    { strictValidation: true }
  );
  assert.equal(batchResult.evaluated.length, 2);
  assert.equal(batchResult.evaluated[0].input.previousSemesterSgpa, null);
  assert.equal(batchResult.evaluated[0].input.overallCgpa, null);
  assert.equal(batchResult.evaluated[0].prediction.academicRisk, 'Not At Risk');
  assert.equal(batchResult.evaluated[1].prediction.academicRisk, 'At Risk');
});

test('evaluateStudentBatch blocks predictions when strictValidation is enabled and any row is invalid or duplicated', async () => {
  await assert.rejects(
    () =>
      evaluateStudentBatch(
        [
          {
            rowNumber: 2,
            data: {
              studentId: 'CS101',
              studentName: 'Valid Student',
              currentSemester: 1,
              previousSemesterSgpa: null,
              overallCgpa: null,
              attendancePercent: 90,
              internalMarks: 40,
              assignmentMarks: 8,
              previousBacklogs: 0,
            },
          },
          {
            rowNumber: 3,
            data: {
              studentId: 'CS101', // Duplicate ID
              studentName: 'Duplicate Row',
              currentSemester: 2,
              previousSemesterSgpa: 7.5,
              overallCgpa: 7.5,
              attendancePercent: 85,
              internalMarks: 35,
              assignmentMarks: 7,
              previousBacklogs: 0,
            },
          },
        ],
        { strictValidation: true }
      ),
    (err: unknown) => {
      assert.ok(err instanceof BatchValidationError);
      assert.equal(err.invalid.length, 1);
      assert.deepEqual(err.duplicateStudentIds, ['CS101']);
      return true;
    }
  );
});

test('sanitizeSpreadsheetCell neutralizes formula injection prefixes', () => {
  assert.equal(sanitizeSpreadsheetCell('=CMD()'), "'=CMD()");
  assert.equal(sanitizeSpreadsheetCell('+123'), "'+123");
  assert.equal(sanitizeSpreadsheetCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(sanitizeSpreadsheetCell('Normal Name'), 'Normal Name');
});
