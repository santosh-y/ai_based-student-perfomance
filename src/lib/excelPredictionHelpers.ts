import * as XLSX from 'xlsx';
import { computeSectionPerformanceReport } from './analyticsHelpers';
import {
  CSE_BRANCH,
  CSE_SECTIONS,
  type CseSection,
  type PredictionOutput,
  type StudentAcademicInput,
} from '../types/academic';

export type CanonicalColumnKey =
  | 'studentId'
  | 'studentName'
  | 'branch'
  | 'section'
  | 'currentSemester'
  | 'previousSemesterSgpa'
  | 'overallCgpa'
  | 'attendancePercent'
  | 'internalMarks'
  | 'assignmentMarks'
  | 'previousBacklogs';

export interface RequiredColumnSpec {
  key: CanonicalColumnKey;
  label: string;
}

export const REQUIRED_EXCEL_COLUMNS: RequiredColumnSpec[] = [
  { key: 'studentId', label: 'Student ID' },
  { key: 'studentName', label: 'Student Name' },
  { key: 'currentSemester', label: 'Semester' },
  { key: 'previousSemesterSgpa', label: 'Previous Semester SGPA' },
  { key: 'overallCgpa', label: 'Overall CGPA' },
  { key: 'attendancePercent', label: 'Attendance' },
  { key: 'internalMarks', label: 'Internal Marks' },
  { key: 'assignmentMarks', label: 'Assignment Marks' },
  { key: 'previousBacklogs', label: 'Previous Backlogs' },
];

export interface ExcelValidationConfig {
  internalMaxMarks: number;
  assignmentMaxMarks: number;
}

export const DEFAULT_EXCEL_VALIDATION_CONFIG: ExcelValidationConfig = {
  internalMaxMarks: 50,
  assignmentMaxMarks: 10,
};

export type ValidationErrorCategory =
  | 'MISSING_VALUE'
  | 'OUT_OF_RANGE'
  | 'DUPLICATE_ID'
  | 'INVALID_FORMAT';

export interface RowValidationIssue {
  category: ValidationErrorCategory;
  field: string;
  message: string;
}

export interface DuplicateStudentIdDetail {
  studentId: string;
  firstRow: number;
  duplicateRows: number[];
}

export interface DatasetValidationReport {
  totalRecords: number;
  validCount: number;
  invalidCount: number;
  duplicateStudentIdCount: number;
  duplicateStudentIds: DuplicateStudentIdDetail[];
  missingValueCount: number;
  missingValueRowCount: number;
  outOfRangeCount: number;
  outOfRangeRowCount: number;
  invalidFormatCount: number;
  sem1NullGpaPreservedCount: number;
  passedValidation: boolean;
}

export interface ValidParsedExcelRow {
  rowNumber: number;
  input: StudentAcademicInput;
}

export interface InvalidParsedExcelRow {
  rowNumber: number;
  rawStudentId: string;
  rawStudentName: string;
  errors: string[];
  issues: RowValidationIssue[];
}

export interface ParsedWorkbookResult {
  sheetName: string;
  detectedFormat?: string;
  hasSectionColumn?: boolean;
  headerValid: boolean;
  missingColumns: string[];
  duplicateColumns: string[];
  unexpectedColumns: string[];
  totalDataRows: number;
  validRows: ValidParsedExcelRow[];
  invalidRows: InvalidParsedExcelRow[];
  validationReport: DatasetValidationReport;
  configUsed: ExcelValidationConfig;
  rawMatrix?: unknown[][];
  headerRowOffset?: number;
}

export interface BulkEvaluatedRow {
  rowNumber: number;
  recordId?: string;
  input: StudentAcademicInput;
  prediction: PredictionOutput & { isDemoPrediction?: boolean };
}

function resolveValidationConfig(
  config?: Partial<ExcelValidationConfig>
): ExcelValidationConfig {
  const internalRaw = Number(
    config?.internalMaxMarks ?? DEFAULT_EXCEL_VALIDATION_CONFIG.internalMaxMarks
  );
  const assignmentRaw = Number(
    config?.assignmentMaxMarks ??
      DEFAULT_EXCEL_VALIDATION_CONFIG.assignmentMaxMarks
  );

  const internalMaxMarks =
    Number.isFinite(internalRaw) && internalRaw > 0
      ? Math.round(internalRaw * 100) / 100
      : DEFAULT_EXCEL_VALIDATION_CONFIG.internalMaxMarks;
  const assignmentMaxMarks =
    Number.isFinite(assignmentRaw) && assignmentRaw > 0
      ? Math.round(assignmentRaw * 100) / 100
      : DEFAULT_EXCEL_VALIDATION_CONFIG.assignmentMaxMarks;

  return { internalMaxMarks, assignmentMaxMarks };
}

/**
 * Recognizes blank cells and explicit null/NaN markers.
 */
function isNullLikeCell(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'number') {
    return Number.isNaN(value);
  }
  if (typeof value === 'string') {
    const t = value.trim().toLowerCase();
    return (
      t === '' ||
      t === 'na' ||
      t === 'n/a' ||
      t === 'null' ||
      t === 'nan' ||
      t === '-'
    );
  }
  return false;
}

function isRawCellEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'number') return Number.isNaN(value);
  if (typeof value === 'string') return value.trim() === '';
  return false;
}

function parseStrictNumber(
  value: unknown,
  options: { allowPercentSuffix?: boolean } = {}
): { kind: 'empty' } | { kind: 'invalid' } | { kind: 'number'; value: number } {
  if (isNullLikeCell(value)) {
    return { kind: 'empty' };
  }
  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? { kind: 'number', value }
      : { kind: 'invalid' };
  }
  if (typeof value === 'boolean') {
    return { kind: 'invalid' };
  }
  let str = String(value).trim();
  if (options.allowPercentSuffix && str.endsWith('%')) {
    str = str.slice(0, -1).trim();
  }
  if (!/^[+-]?\d+(\.\d+)?$/.test(str)) {
    return { kind: 'invalid' };
  }
  const num = Number(str);
  return Number.isFinite(num)
    ? { kind: 'number', value: num }
    : { kind: 'invalid' };
}

/**
 * Prevents spreadsheet formula injection (=, +, -, @, tab, CR) on exported text cells.
 */
export function sanitizeSpreadsheetCell(value: unknown): string | number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : '';
  }
  const text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

function buildEmptyReport(): DatasetValidationReport {
  return {
    totalRecords: 0,
    validCount: 0,
    invalidCount: 0,
    duplicateStudentIdCount: 0,
    duplicateStudentIds: [],
    missingValueCount: 0,
    missingValueRowCount: 0,
    outOfRangeCount: 0,
    outOfRangeRowCount: 0,
    invalidFormatCount: 0,
    sem1NullGpaPreservedCount: 0,
    passedValidation: false,
  };
}

const COLUMN_ALIASES: Record<string, CanonicalColumnKey> = {
  'student id': 'studentId',
  studentid: 'studentId',
  id: 'studentId',
  'roll no': 'studentId',
  'roll number': 'studentId',
  usn: 'studentId',
  'reg no': 'studentId',
  'student name': 'studentName',
  studentname: 'studentName',
  name: 'studentName',
  'full name': 'studentName',
  branch: 'branch',
  department: 'branch',
  dept: 'branch',
  section: 'section',
  sec: 'section',
  'cse section': 'section',
  semester: 'currentSemester',
  sem: 'currentSemester',
  'current semester': 'currentSemester',
  currentsemester: 'currentSemester',
  'previous semester sgpa': 'previousSemesterSgpa',
  previoussemestersgpa: 'previousSemesterSgpa',
  'prev sgpa': 'previousSemesterSgpa',
  'previous sgpa': 'previousSemesterSgpa',
  sgpa: 'previousSemesterSgpa',
  'overall cgpa': 'overallCgpa',
  overallcgpa: 'overallCgpa',
  cgpa: 'overallCgpa',
  attendance: 'attendancePercent',
  'attendance %': 'attendancePercent',
  'attendance percent': 'attendancePercent',
  attendancepercent: 'attendancePercent',
  'internal marks': 'internalMarks',
  internalmarks: 'internalMarks',
  internals: 'internalMarks',
  internal: 'internalMarks',
  'assignment marks': 'assignmentMarks',
  assignmentmarks: 'assignmentMarks',
  assignments: 'assignmentMarks',
  assignment: 'assignmentMarks',
  'previous backlogs': 'previousBacklogs',
  previousbacklogs: 'previousBacklogs',
  backlogs: 'previousBacklogs',
  arrears: 'previousBacklogs',
};

function normalizeHeaderName(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function normalizeSectionValue(raw: unknown): CseSection | null {
  if (isNullLikeCell(raw)) return null;
  let text = String(raw).trim().toUpperCase();
  if (text.startsWith('SECTION ')) {
    text = text.slice('SECTION '.length).trim();
  } else if (text.startsWith('SEC ')) {
    text = text.slice('SEC '.length).trim();
  }
  if (text === 'A' || text === 'B' || text === 'C') {
    return text;
  }
  return null;
}

export function validateAndParseWorksheetRows(
  matrix: unknown[][],
  sheetName = 'Sheet1',
  headerRowOffset = 0,
  config?: Partial<ExcelValidationConfig>,
  defaultSection: CseSection = 'A'
): ParsedWorkbookResult {
  const resolvedConfig = resolveValidationConfig(config);

  if (!matrix || matrix.length === 0) {
    return {
      sheetName,
      headerValid: false,
      missingColumns: REQUIRED_EXCEL_COLUMNS.map((c) => c.label),
      duplicateColumns: [],
      unexpectedColumns: [],
      totalDataRows: 0,
      validRows: [],
      invalidRows: [],
      validationReport: buildEmptyReport(),
      configUsed: resolvedConfig,
      rawMatrix: matrix,
      headerRowOffset,
    };
  }

  const headerRow = matrix[0] || [];
  const columnIndexByKey = new Map<CanonicalColumnKey, number>();
  const duplicateColumnsSet = new Set<string>();
  const unexpectedColumns: string[] = [];

  headerRow.forEach((cell, colIdx) => {
    const trimmedHeader = String(cell ?? '').trim();
    if (!trimmedHeader) return;

    const exactSpec = REQUIRED_EXCEL_COLUMNS.find(
      (spec) => spec.label === trimmedHeader
    );
    const normalizedKey =
      exactSpec?.key ?? COLUMN_ALIASES[normalizeHeaderName(trimmedHeader)];

    if (!normalizedKey) {
      unexpectedColumns.push(trimmedHeader);
      return;
    }

    const displayLabel =
      REQUIRED_EXCEL_COLUMNS.find((spec) => spec.key === normalizedKey)
        ?.label ?? trimmedHeader;

    if (columnIndexByKey.has(normalizedKey)) {
      duplicateColumnsSet.add(displayLabel);
    } else {
      columnIndexByKey.set(normalizedKey, colIdx);
    }
  });

  const missingColumns = REQUIRED_EXCEL_COLUMNS.filter(
    (spec) => !columnIndexByKey.has(spec.key)
  ).map((spec) => spec.label);
  const duplicateColumns = Array.from(duplicateColumnsSet);

  if (missingColumns.length > 0 || duplicateColumns.length > 0) {
    return {
      sheetName,
      headerValid: false,
      missingColumns,
      duplicateColumns,
      unexpectedColumns,
      totalDataRows: 0,
      validRows: [],
      invalidRows: [],
      validationReport: buildEmptyReport(),
      configUsed: resolvedConfig,
      rawMatrix: matrix,
      headerRowOffset,
    };
  }

  // Trim only trailing completely-empty rows at the end of the sheet;
  // keep any interior rows so exact Excel row numbers are preserved and nothing is silently skipped.
  let lastDataMatrixIndex = 0;
  for (let i = matrix.length - 1; i >= 1; i -= 1) {
    const row = matrix[i] || [];
    const hasAnyNonEmpty = row.some((cell) => !isRawCellEmpty(cell));
    if (hasAnyNonEmpty) {
      lastDataMatrixIndex = i;
      break;
    }
  }

  const validRows: ValidParsedExcelRow[] = [];
  const invalidRows: InvalidParsedExcelRow[] = [];
  const seenStudentIds = new Map<
    string,
    { firstRow: number; displayId: string; duplicateRows: number[] }
  >();

  let totalDataRows = 0;
  let missingValueCount = 0;
  let missingValueRowCount = 0;
  let outOfRangeCount = 0;
  let outOfRangeRowCount = 0;
  let invalidFormatCount = 0;
  let duplicateStudentIdCount = 0;
  let sem1NullGpaPreservedCount = 0;

  for (let i = 1; i <= lastDataMatrixIndex; i += 1) {
    const row = matrix[i] || [];
    const excelRowNumber = headerRowOffset + i + 1;

    totalDataRows += 1;
    const rowIssues: RowValidationIssue[] = [];

    const addIssue = (
      category: ValidationErrorCategory,
      field: string,
      message: string
    ) => {
      rowIssues.push({ category, field, message });
    };

    const rawIdCell = row[columnIndexByKey.get('studentId')!];
    const rawNameCell = row[columnIndexByKey.get('studentName')!];
    const rawBranchCell = columnIndexByKey.has('branch')
      ? row[columnIndexByKey.get('branch')!]
      : undefined;
    const rawSectionCell = columnIndexByKey.has('section')
      ? row[columnIndexByKey.get('section')!]
      : undefined;
    const rawSemCell = row[columnIndexByKey.get('currentSemester')!];
    const rawSgpaCell = row[columnIndexByKey.get('previousSemesterSgpa')!];
    const rawCgpaCell = row[columnIndexByKey.get('overallCgpa')!];
    const rawAttCell = row[columnIndexByKey.get('attendancePercent')!];
    const rawIntCell = row[columnIndexByKey.get('internalMarks')!];
    const rawAssignCell = row[columnIndexByKey.get('assignmentMarks')!];
    const rawBacklogsCell = row[columnIndexByKey.get('previousBacklogs')!];

    // Optional Branch validation (CSE only)
    if (rawBranchCell !== undefined && !isNullLikeCell(rawBranchCell)) {
      const branchText = String(rawBranchCell).trim().toUpperCase();
      if (branchText !== 'CSE' && branchText !== 'COMPUTER SCIENCE' && branchText !== 'COMPUTER SCIENCE AND ENGINEERING') {
        addIssue(
          'INVALID_FORMAT',
          'Branch',
          `Branch "${String(rawBranchCell).trim()}" is not supported. Only CSE branch is allowed.`
        );
      }
    }

    // Optional Section validation (A, B, C only; defaults to defaultSection when column omitted)
    let resolvedSection: CseSection = CSE_SECTIONS.includes(defaultSection)
      ? defaultSection
      : 'A';
    if (columnIndexByKey.has('section')) {
      if (isNullLikeCell(rawSectionCell)) {
        addIssue(
          'MISSING_VALUE',
          'Section',
          'Section is missing (must be A, B, or C).'
        );
      } else {
        const parsedSection = normalizeSectionValue(rawSectionCell);
        if (!parsedSection) {
          addIssue(
            'INVALID_FORMAT',
            'Section',
            `Invalid Section "${String(rawSectionCell).trim()}". Only A, B, or C sections are allowed.`
          );
        } else {
          resolvedSection = parsedSection;
        }
      }
    }

    // 1. Student ID (required, unique, valid format)
    const studentId = isNullLikeCell(rawIdCell) ? '' : String(rawIdCell).trim();
    if (!studentId) {
      addIssue('MISSING_VALUE', 'Student ID', 'Student ID is missing.');
    } else if (!/^[a-zA-Z0-9_-]{2,40}$/.test(studentId)) {
      addIssue(
        'INVALID_FORMAT',
        'Student ID',
        'Student ID must be 2–40 characters using letters, numbers, hyphens, or underscores.'
      );
    } else {
      const normalizedIdKey = studentId.toLowerCase();
      const existing = seenStudentIds.get(normalizedIdKey);
      if (existing) {
        existing.duplicateRows.push(excelRowNumber);
        addIssue(
          'DUPLICATE_ID',
          'Student ID',
          `Duplicate Student ID "${studentId}" (first seen on Excel Row ${existing.firstRow}).`
        );
      } else {
        seenStudentIds.set(normalizedIdKey, {
          firstRow: excelRowNumber,
          displayId: studentId,
          duplicateRows: [],
        });
      }
    }

    // 2. Student Name (required, 2..120 chars)
    const studentName = isNullLikeCell(rawNameCell)
      ? ''
      : String(rawNameCell).trim();
    if (!studentName) {
      addIssue('MISSING_VALUE', 'Student Name', 'Student Name is missing.');
    } else if (studentName.length < 2 || studentName.length > 120) {
      addIssue(
        'OUT_OF_RANGE',
        'Student Name',
        'Student Name must be between 2 and 120 characters.'
      );
    }

    // 3. Semester (required integer 1..8)
    const semParsed = parseStrictNumber(rawSemCell);
    let semester: number | null = null;
    if (semParsed.kind === 'empty') {
      addIssue('MISSING_VALUE', 'Semester', 'Semester is missing.');
    } else if (semParsed.kind === 'invalid') {
      addIssue(
        'INVALID_FORMAT',
        'Semester',
        'Semester must be a whole number between 1 and 8.'
      );
    } else if (
      !Number.isInteger(semParsed.value) ||
      semParsed.value < 1 ||
      semParsed.value > 8
    ) {
      addIssue(
        'OUT_OF_RANGE',
        'Semester',
        'Semester must be an integer between 1 and 8.'
      );
    } else {
      semester = semParsed.value;
    }

    // 4 & 5. Previous Semester SGPA & Overall CGPA
    let sgpa: number | null = null;
    let cgpa: number | null = null;

    if (semester === 1) {
      // Semester 1 rule: Previous Semester SGPA and Overall CGPA must be stored as null, never zero.
      const sgpaParsed = parseStrictNumber(rawSgpaCell);
      if (sgpaParsed.kind === 'invalid') {
        addIssue(
          'INVALID_FORMAT',
          'Previous Semester SGPA',
          'Semester 1 Previous Semester SGPA must be blank/null/NaN (invalid text found).'
        );
      } else if (
        sgpaParsed.kind === 'number' &&
        (sgpaParsed.value < 0 || sgpaParsed.value > 10)
      ) {
        addIssue(
          'OUT_OF_RANGE',
          'Previous Semester SGPA',
          'Previous Semester SGPA is out of range (0–10) and must be blank/null for Semester 1.'
        );
      }

      const cgpaParsed = parseStrictNumber(rawCgpaCell);
      if (cgpaParsed.kind === 'invalid') {
        addIssue(
          'INVALID_FORMAT',
          'Overall CGPA',
          'Semester 1 Overall CGPA must be blank/null/NaN (invalid text found).'
        );
      } else if (
        cgpaParsed.kind === 'number' &&
        (cgpaParsed.value < 0 || cgpaParsed.value > 10)
      ) {
        addIssue(
          'OUT_OF_RANGE',
          'Overall CGPA',
          'Overall CGPA is out of range (0–10) and must be blank/null for Semester 1.'
        );
      }

      sgpa = null;
      cgpa = null;
    } else if (semester !== null) {
      // Semesters 2-8: SGPA and CGPA are mandatory and must be between 0 and 10
      const sgpaParsed = parseStrictNumber(rawSgpaCell);
      if (sgpaParsed.kind === 'empty') {
        addIssue(
          'MISSING_VALUE',
          'Previous Semester SGPA',
          `Previous Semester SGPA is required for Semester ${semester}.`
        );
      } else if (sgpaParsed.kind === 'invalid') {
        addIssue(
          'INVALID_FORMAT',
          'Previous Semester SGPA',
          'Previous Semester SGPA must be a valid number between 0 and 10.'
        );
      } else if (sgpaParsed.value < 0 || sgpaParsed.value > 10) {
        addIssue(
          'OUT_OF_RANGE',
          'Previous Semester SGPA',
          'Previous Semester SGPA must be between 0 and 10.'
        );
      } else {
        sgpa = sgpaParsed.value;
      }

      const cgpaParsed = parseStrictNumber(rawCgpaCell);
      if (cgpaParsed.kind === 'empty') {
        addIssue(
          'MISSING_VALUE',
          'Overall CGPA',
          `Overall CGPA is required for Semester ${semester}.`
        );
      } else if (cgpaParsed.kind === 'invalid') {
        addIssue(
          'INVALID_FORMAT',
          'Overall CGPA',
          'Overall CGPA must be a valid number between 0 and 10.'
        );
      } else if (cgpaParsed.value < 0 || cgpaParsed.value > 10) {
        addIssue(
          'OUT_OF_RANGE',
          'Overall CGPA',
          'Overall CGPA must be between 0 and 10.'
        );
      } else {
        cgpa = cgpaParsed.value;
      }
    } else {
      // Semester itself is missing/invalid; still validate GPA cells if provided as out-of-range/invalid
      const sgpaParsed = parseStrictNumber(rawSgpaCell);
      if (sgpaParsed.kind === 'invalid') {
        addIssue(
          'INVALID_FORMAT',
          'Previous Semester SGPA',
          'Previous Semester SGPA must be a valid number between 0 and 10.'
        );
      } else if (
        sgpaParsed.kind === 'number' &&
        (sgpaParsed.value < 0 || sgpaParsed.value > 10)
      ) {
        addIssue(
          'OUT_OF_RANGE',
          'Previous Semester SGPA',
          'Previous Semester SGPA must be between 0 and 10.'
        );
      }

      const cgpaParsed = parseStrictNumber(rawCgpaCell);
      if (cgpaParsed.kind === 'invalid') {
        addIssue(
          'INVALID_FORMAT',
          'Overall CGPA',
          'Overall CGPA must be a valid number between 0 and 10.'
        );
      } else if (
        cgpaParsed.kind === 'number' &&
        (cgpaParsed.value < 0 || cgpaParsed.value > 10)
      ) {
        addIssue(
          'OUT_OF_RANGE',
          'Overall CGPA',
          'Overall CGPA must be between 0 and 10.'
        );
      }
    }

    // 6. Attendance (0..100)
    const attParsed = parseStrictNumber(rawAttCell, { allowPercentSuffix: true });
    let attendancePercent: number | null = null;
    if (attParsed.kind === 'empty') {
      addIssue('MISSING_VALUE', 'Attendance', 'Attendance is missing.');
    } else if (attParsed.kind === 'invalid') {
      addIssue(
        'INVALID_FORMAT',
        'Attendance',
        'Attendance must be a valid number between 0 and 100.'
      );
    } else if (attParsed.value < 0 || attParsed.value > 100) {
      addIssue(
        'OUT_OF_RANGE',
        'Attendance',
        'Attendance must be between 0 and 100.'
      );
    } else {
      attendancePercent = attParsed.value;
    }

    // 7. Internal Marks (0..configured internalMaxMarks)
    const intParsed = parseStrictNumber(rawIntCell);
    let internalMarks: number | null = null;
    if (intParsed.kind === 'empty') {
      addIssue('MISSING_VALUE', 'Internal Marks', 'Internal Marks is missing.');
    } else if (intParsed.kind === 'invalid') {
      addIssue(
        'INVALID_FORMAT',
        'Internal Marks',
        `Internal Marks must be a valid number between 0 and ${resolvedConfig.internalMaxMarks}.`
      );
    } else if (
      intParsed.value < 0 ||
      intParsed.value > resolvedConfig.internalMaxMarks
    ) {
      addIssue(
        'OUT_OF_RANGE',
        'Internal Marks',
        `Internal Marks must be between 0 and ${resolvedConfig.internalMaxMarks}.`
      );
    } else {
      internalMarks = intParsed.value;
    }

    // 8. Assignment Marks (0..configured assignmentMaxMarks)
    const assignParsed = parseStrictNumber(rawAssignCell);
    let assignmentMarks: number | null = null;
    if (assignParsed.kind === 'empty') {
      addIssue(
        'MISSING_VALUE',
        'Assignment Marks',
        'Assignment Marks is missing.'
      );
    } else if (assignParsed.kind === 'invalid') {
      addIssue(
        'INVALID_FORMAT',
        'Assignment Marks',
        `Assignment Marks must be a valid number between 0 and ${resolvedConfig.assignmentMaxMarks}.`
      );
    } else if (
      assignParsed.value < 0 ||
      assignParsed.value > resolvedConfig.assignmentMaxMarks
    ) {
      addIssue(
        'OUT_OF_RANGE',
        'Assignment Marks',
        `Assignment Marks must be between 0 and ${resolvedConfig.assignmentMaxMarks}.`
      );
    } else {
      assignmentMarks = assignParsed.value;
    }

    // 9. Previous Backlogs (non-negative integer 0..50)
    const backlogsParsed = parseStrictNumber(rawBacklogsCell);
    let previousBacklogs: number | null = null;
    if (backlogsParsed.kind === 'empty') {
      addIssue(
        'MISSING_VALUE',
        'Previous Backlogs',
        'Previous Backlogs is missing.'
      );
    } else if (
      backlogsParsed.kind === 'invalid' ||
      !Number.isInteger(backlogsParsed.value)
    ) {
      addIssue(
        'INVALID_FORMAT',
        'Previous Backlogs',
        'Previous Backlogs must be a non-negative integer.'
      );
    } else if (backlogsParsed.value < 0 || backlogsParsed.value > 50) {
      addIssue(
        'OUT_OF_RANGE',
        'Previous Backlogs',
        'Previous Backlogs must be a non-negative integer between 0 and 50.'
      );
    } else {
      previousBacklogs = backlogsParsed.value;
    }

    if (rowIssues.length > 0) {
      let rowHasMissing = false;
      let rowHasOutOfRange = false;

      for (const issue of rowIssues) {
        if (issue.category === 'MISSING_VALUE') {
          missingValueCount += 1;
          rowHasMissing = true;
        } else if (issue.category === 'OUT_OF_RANGE') {
          outOfRangeCount += 1;
          rowHasOutOfRange = true;
        } else if (issue.category === 'INVALID_FORMAT') {
          invalidFormatCount += 1;
        } else if (issue.category === 'DUPLICATE_ID') {
          duplicateStudentIdCount += 1;
        }
      }

      if (rowHasMissing) missingValueRowCount += 1;
      if (rowHasOutOfRange) outOfRangeRowCount += 1;

      invalidRows.push({
        rowNumber: excelRowNumber,
        rawStudentId: studentId || '(missing)',
        rawStudentName: studentName || '(missing)',
        errors: rowIssues.map((issue) => issue.message),
        issues: rowIssues,
      });
    } else if (
      semester !== null &&
      attendancePercent !== null &&
      internalMarks !== null &&
      assignmentMarks !== null &&
      previousBacklogs !== null
    ) {
      if (semester === 1) {
        sem1NullGpaPreservedCount += 1;
      }
      validRows.push({
        rowNumber: excelRowNumber,
        input: {
          studentId,
          studentName,
          branch: CSE_BRANCH,
          section: resolvedSection,
          currentSemester: semester,
          previousSemesterSgpa: semester === 1 ? null : sgpa,
          overallCgpa: semester === 1 ? null : cgpa,
          attendancePercent,
          internalMarks,
          assignmentMarks,
          previousBacklogs,
        },
      });
    }
  }

  const duplicateStudentIds: DuplicateStudentIdDetail[] = [];
  for (const entry of seenStudentIds.values()) {
    if (entry.duplicateRows.length > 0) {
      duplicateStudentIds.push({
        studentId: entry.displayId,
        firstRow: entry.firstRow,
        duplicateRows: entry.duplicateRows,
      });
    }
  }

  const passedValidation =
    totalDataRows > 0 &&
    invalidRows.length === 0 &&
    validRows.length === totalDataRows;

  return {
    sheetName,
    hasSectionColumn: columnIndexByKey.has('section'),
    headerValid: true,
    missingColumns: [],
    duplicateColumns: [],
    unexpectedColumns,
    totalDataRows,
    validRows,
    invalidRows,
    validationReport: {
      totalRecords: totalDataRows,
      validCount: validRows.length,
      invalidCount: invalidRows.length,
      duplicateStudentIdCount,
      duplicateStudentIds,
      missingValueCount,
      missingValueRowCount,
      outOfRangeCount,
      outOfRangeRowCount,
      invalidFormatCount,
      sem1NullGpaPreservedCount,
      passedValidation,
    },
    configUsed: resolvedConfig,
    rawMatrix: matrix,
    headerRowOffset,
  };
}

export function parseExcelArrayBuffer(
  buffer: ArrayBuffer,
  config?: Partial<ExcelValidationConfig>,
  defaultSection: CseSection = 'A'
): ParsedWorkbookResult {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      sheetName: '',
      headerValid: false,
      missingColumns: REQUIRED_EXCEL_COLUMNS.map((c) => c.label),
      duplicateColumns: [],
      unexpectedColumns: [],
      totalDataRows: 0,
      validRows: [],
      invalidRows: [],
      validationReport: buildEmptyReport(),
      configUsed: resolveValidationConfig(config),
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const ref = sheet['!ref'];
  const decodedRange = ref ? XLSX.utils.decode_range(ref) : null;
  const startRowOffset = decodedRange ? decodedRange.s.r : 0;

  // Preserve blank rows inside the range so Excel row numbers match 1-to-1
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: true,
  });

  return validateAndParseWorksheetRows(
    matrix,
    firstSheetName,
    startRowOffset,
    config,
    defaultSection
  );
}

function buildMatrixFromJsonObjects(rows: Record<string, unknown>[]): unknown[][] {
  if (rows.length === 0) return [];
  const headerSet = new Set<string>();
  for (const row of rows) {
    if (row && typeof row === 'object' && !Array.isArray(row)) {
      for (const key of Object.keys(row)) {
        headerSet.add(key);
      }
    }
  }
  const headers = Array.from(headerSet);
  const matrix: unknown[][] = [headers];
  for (const row of rows) {
    matrix.push(headers.map((h) => (row && typeof row === 'object' ? row[h] ?? '' : '')));
  }
  return matrix;
}

/**
 * Parses any tabular or spreadsheet file format (.xlsx, .xls, .xlsm, .xlsb,
 * .ods, .csv, .tsv, .txt, .json) into a validated ParsedWorkbookResult.
 */
export function parseSpreadsheetFileBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  config?: Partial<ExcelValidationConfig>,
  defaultSection: CseSection = 'A'
): ParsedWorkbookResult {
  const lower = fileName.toLowerCase();
  const extMatch = lower.match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : 'xlsx';

  if (ext === 'json') {
    const text = new TextDecoder('utf-8').decode(buffer).trim();
    const parsedJson = JSON.parse(text) as unknown;
    let matrix: unknown[][] = [];
    if (Array.isArray(parsedJson)) {
      if (parsedJson.length > 0 && Array.isArray(parsedJson[0])) {
        matrix = parsedJson as unknown[][];
      } else {
        matrix = buildMatrixFromJsonObjects(
          parsedJson as Record<string, unknown>[]
        );
      }
    } else if (parsedJson && typeof parsedJson === 'object') {
      const obj = parsedJson as Record<string, unknown>;
      const list = Array.isArray(obj.students)
        ? obj.students
        : Array.isArray(obj.data)
        ? obj.data
        : Array.isArray(obj.rows)
        ? obj.rows
        : [];
      matrix = buildMatrixFromJsonObjects(list as Record<string, unknown>[]);
    }

    const res = validateAndParseWorksheetRows(
      matrix,
      'JSON Data',
      0,
      config,
      defaultSection
    );
    return { ...res, detectedFormat: 'JSON' };
  }

  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
    const text = new TextDecoder('utf-8').decode(buffer);
    const workbook = XLSX.read(text, { type: 'string' });
    const firstSheetName = workbook.SheetNames[0] || ext.toUpperCase();
    const sheet = workbook.Sheets[firstSheetName];
    const matrix = sheet
      ? XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          defval: '',
          blankrows: true,
        })
      : [];
    const res = validateAndParseWorksheetRows(
      matrix,
      firstSheetName,
      0,
      config,
      defaultSection
    );
    return { ...res, detectedFormat: ext.toUpperCase() };
  }

  const res = parseExcelArrayBuffer(buffer, config, defaultSection);
  return { ...res, detectedFormat: ext.toUpperCase() };
}

export function downloadExcelTemplate(): void {
  const rows = [
    {
      'Student ID': 'CS2026-101',
      'Student Name': 'Sample Sem1 Student',
      Branch: 'CSE',
      Section: 'A',
      Semester: 1,
      'Previous Semester SGPA': '',
      'Overall CGPA': '',
      Attendance: 88,
      'Internal Marks': 41,
      'Assignment Marks': 8.5,
      'Previous Backlogs': 0,
    },
    {
      'Student ID': 'CS2026-204',
      'Student Name': 'Sample Sem4 Student',
      Branch: 'CSE',
      Section: 'B',
      Semester: 4,
      'Previous Semester SGPA': 7.6,
      'Overall CGPA': 7.45,
      Attendance: 79,
      'Internal Marks': 34,
      'Assignment Marks': 7.5,
      'Previous Backlogs': 1,
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
  XLSX.writeFile(workbook, 'student-prediction-template.xlsx');
}

export function downloadValidationReportExcel(
  parsed: ParsedWorkbookResult
): void {
  const workbook = XLSX.utils.book_new();

  const summaryRows = [
    {
      Metric: 'Sheet Name',
      Value: parsed.sheetName || '(none)',
    },
    {
      Metric: 'Validation Status',
      Value: parsed.validationReport.passedValidation ? 'PASSED' : 'FAILED',
    },
    {
      Metric: 'Total Uploaded Records',
      Value: parsed.validationReport.totalRecords,
    },
    {
      Metric: 'Valid Records',
      Value: parsed.validationReport.validCount,
    },
    {
      Metric: 'Invalid Records',
      Value: parsed.validationReport.invalidCount,
    },
    {
      Metric: 'Duplicate Student ID Occurrences',
      Value: parsed.validationReport.duplicateStudentIdCount,
    },
    {
      Metric: 'Missing Values Detected',
      Value: parsed.validationReport.missingValueCount,
    },
    {
      Metric: 'Out-of-Range Values Detected',
      Value: parsed.validationReport.outOfRangeCount,
    },
    {
      Metric: 'Invalid Format Errors',
      Value: parsed.validationReport.invalidFormatCount,
    },
    {
      Metric: 'Configured Internal Max Marks',
      Value: parsed.configUsed.internalMaxMarks,
    },
    {
      Metric: 'Configured Assignment Max Marks',
      Value: parsed.configUsed.assignmentMaxMarks,
    },
  ];

  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Validation Summary');

  if (parsed.invalidRows.length > 0) {
    const errorSheetData = parsed.invalidRows.map((errRow) => ({
      'Excel Row': errRow.rowNumber,
      'Student ID': sanitizeSpreadsheetCell(errRow.rawStudentId),
      'Student Name': sanitizeSpreadsheetCell(errRow.rawStudentName),
      Categories: sanitizeSpreadsheetCell(
        Array.from(new Set(errRow.issues.map((i) => i.category))).join(', ')
      ),
      'Error Descriptions': sanitizeSpreadsheetCell(errRow.errors.join(' | ')),
    }));
    const errorSheet = XLSX.utils.json_to_sheet(errorSheetData);
    XLSX.utils.book_append_sheet(workbook, errorSheet, 'Invalid Records');
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `dataset-validation-report-${dateStamp}.xlsx`);
}

export function downloadPredictionResultsExcel(
  evaluatedRows: BulkEvaluatedRow[],
  invalidRows: InvalidParsedExcelRow[]
): void {
  const workbook = XLSX.utils.book_new();

  const resultSheetData = evaluatedRows.map((row) => ({
    'Excel Row': row.rowNumber,
    'Student ID': sanitizeSpreadsheetCell(row.input.studentId),
    'Student Name': sanitizeSpreadsheetCell(row.input.studentName),
    Branch: sanitizeSpreadsheetCell(row.input.branch ?? CSE_BRANCH),
    Section: sanitizeSpreadsheetCell(row.input.section ?? 'A'),
    Semester: row.input.currentSemester,
    'Previous Semester SGPA':
      row.input.currentSemester === 1
        ? 'null (Sem 1)'
        : row.input.previousSemesterSgpa ?? '',
    'Overall CGPA':
      row.input.currentSemester === 1
        ? 'null (Sem 1)'
        : row.input.overallCgpa ?? '',
    'Attendance (%)': row.input.attendancePercent,
    'Internal Marks (0-50)': row.input.internalMarks,
    'Assignment Marks (0-10)': row.input.assignmentMarks,
    'Previous Backlogs': row.input.previousBacklogs,
    'Academic Risk': sanitizeSpreadsheetCell(row.prediction.academicRisk),
    'Performance Category': sanitizeSpreadsheetCell(
      row.prediction.performanceCategory
    ),
    'Academic Score': row.prediction.academicScore,
    'Risk Score': row.prediction.riskScore,
    Reasons: sanitizeSpreadsheetCell(row.prediction.predictionReasons.join(' | ')),
    'Faculty Recommendations': sanitizeSpreadsheetCell(
      row.prediction.facultyRecommendations.join(' | ')
    ),
    'Firestore Record ID': sanitizeSpreadsheetCell(row.recordId ?? ''),
  }));

  const resultsSheet = XLSX.utils.json_to_sheet(resultSheetData);
  XLSX.utils.book_append_sheet(workbook, resultsSheet, 'Prediction Results');

  const sectionReport = computeSectionPerformanceReport(
    evaluatedRows.map((r) => ({
      studentId: r.input.studentId,
      studentName: r.input.studentName,
      section: r.input.section ?? 'A',
      currentSemester: r.input.currentSemester,
      attendancePercent: r.input.attendancePercent,
      academicScore: r.prediction.academicScore,
      riskScore: r.prediction.riskScore,
      academicRisk: r.prediction.academicRisk,
      performanceCategory: r.prediction.performanceCategory,
    }))
  );

  const sectionSheetData = sectionReport.sections.map((sec) => ({
    'CSE Section': `Section ${sec.section}`,
    'Total Students': sec.totalStudents,
    'Overall Performance': sec.overallPerformance ?? 'N/A',
    'Mean Academic Score': sec.avgAcademicScore ?? 'N/A',
    'Mean Attendance (%)': sec.avgAttendance ?? 'N/A',
    'At Risk': sec.atRiskCount,
    'Not At Risk': sec.notAtRiskCount,
    'Best Performer': sec.bestPerformer
      ? sanitizeSpreadsheetCell(
          `${sec.bestPerformer.studentName} (${sec.bestPerformer.studentId}) - ${sec.bestPerformer.academicScore}/100`
        )
      : 'N/A',
    'Worst Performer': sec.worstPerformer
      ? sanitizeSpreadsheetCell(
          `${sec.worstPerformer.studentName} (${sec.worstPerformer.studentId}) - ${sec.worstPerformer.academicScore}/100`
        )
      : 'N/A',
  }));
  const sectionSheet = XLSX.utils.json_to_sheet(sectionSheetData);
  XLSX.utils.book_append_sheet(workbook, sectionSheet, 'Section Summary');

  if (invalidRows.length > 0) {
    const errorSheetData = invalidRows.map((errRow) => ({
      'Excel Row': errRow.rowNumber,
      'Student ID': sanitizeSpreadsheetCell(errRow.rawStudentId),
      'Student Name': sanitizeSpreadsheetCell(errRow.rawStudentName),
      'Validation Errors': sanitizeSpreadsheetCell(errRow.errors.join(' | ')),
    }));
    const errorSheet = XLSX.utils.json_to_sheet(errorSheetData);
    XLSX.utils.book_append_sheet(workbook, errorSheet, 'Validation Errors');
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `student-prediction-results-${dateStamp}.xlsx`);
}
