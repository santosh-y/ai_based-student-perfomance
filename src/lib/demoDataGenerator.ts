import type {
  AcademicRiskStatus,
  PerformanceCategory,
  StudentRecord,
} from '../types/academic';

export const DEMO_SEMESTER_DISTRIBUTION: readonly {
  semester: number;
  count: number;
}[] = [
  { semester: 1, count: 200 },
  { semester: 2, count: 115 },
  { semester: 3, count: 115 },
  { semester: 4, count: 115 },
  { semester: 5, count: 115 },
  { semester: 6, count: 115 },
  { semester: 7, count: 115 },
  { semester: 8, count: 110 },
];

export const DEMO_TOTAL_TARGET = 1000;
export const DEMO_RECORD_ID_PREFIX = 'demo_stu_';
export const DEMO_MODEL_VERSION = 'SYNTHETIC_DEMO_V1';

const FIRST_NAMES = [
  'Aarav', 'Aditi', 'Akshay', 'Ananya', 'Arjun', 'Avani', 'Bhavna', 'Chaitanya',
  'Darshan', 'Deepika', 'Devika', 'Dhruv', 'Divya', 'Esha', 'Farhan', 'Gaurav',
  'Harini', 'Harsh', 'Ishaan', 'Jhanvi', 'Kabir', 'Kalyani', 'Karthik', 'Kavya',
  'Kiran', 'Kriti', 'Lakshmi', 'Madhav', 'Manish', 'Meera', 'Mihir', 'Nandini',
  'Neha', 'Nikhil', 'Nisha', 'Omkar', 'Pallavi', 'Pranav', 'Priya', 'Rahul',
  'Rhea', 'Rohan', 'Roshni', 'Sahil', 'Sakshi', 'Sanjay', 'Shreya', 'Siddharth',
  'Sneha', 'Tanvi',
];

const LAST_NAMES = [
  'Agarwal', 'Bhat', 'Chatterjee', 'Chauhan', 'Desai', 'Deshmukh', 'Dutta', 'Garg',
  'Ghosh', 'Gowda', 'Gupta', 'Iyer', 'Jain', 'Joshi', 'Kapoor', 'Khan',
  'Kulkarni', 'Kumar', 'Mahajan', 'Malhotra', 'Mehta', 'Menon', 'Mishra', 'Mukherjee',
  'Murthy', 'Naidu', 'Nair', 'Nambiar', 'Pandey', 'Patel', 'Pillai', 'Prasad',
  'Raghavan', 'Rao', 'Reddy', 'Roy', 'Sahu', 'Saxena', 'Sen', 'Sharma',
  'Shetty', 'Shukla', 'Singh', 'Sinha', 'Srinivasan', 'Subramanian', 'Tiwari', 'Trivedi',
  'Varma', 'Verma',
];

type AcademicProfileTier = 'EXCELLENT' | 'GOOD' | 'AVERAGE' | 'POOR';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInRange(
  rng: () => number,
  min: number,
  max: number,
  decimals = 1
): number {
  const raw = min + rng() * (max - min);
  const factor = 10 ** decimals;
  return Math.round(raw * factor) / factor;
}

function randomInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundOneDecimal(val: number): number {
  return Math.round(val * 10) / 10;
}

function evaluateSyntheticStudent(params: {
  currentSemester: number;
  previousSemesterSgpa: number | null;
  overallCgpa: number | null;
  attendancePercent: number;
  internalMarks: number;
  assignmentMarks: number;
  previousBacklogs: number;
}): {
  academicRisk: AcademicRiskStatus;
  performanceCategory: PerformanceCategory;
  academicScore: number;
  riskScore: number;
  predictionReasons: string[];
  facultyRecommendations: string[];
} {
  const attendanceNorm = clamp(params.attendancePercent, 0, 100);
  const internalNorm = clamp((params.internalMarks / 50) * 100, 0, 100);
  const assignmentNorm = clamp((params.assignmentMarks / 10) * 100, 0, 100);

  const reasons: string[] = [];
  const recommendations: string[] = [];

  let weightedBase = 0;
  if (params.currentSemester === 1) {
    weightedBase =
      attendanceNorm * 0.3 + internalNorm * 0.5 + assignmentNorm * 0.2;
    reasons.push(
      'Semester 1 synthetic profile: SGPA and CGPA omitted (never treated as zero).'
    );
  } else {
    const sgpa = params.previousSemesterSgpa ?? 0;
    const cgpa = params.overallCgpa ?? 0;
    const sgpaNorm = clamp((sgpa / 10) * 100, 0, 100);
    const cgpaNorm = clamp((cgpa / 10) * 100, 0, 100);
    weightedBase =
      sgpaNorm * 0.25 +
      cgpaNorm * 0.2 +
      attendanceNorm * 0.2 +
      internalNorm * 0.25 +
      assignmentNorm * 0.1;

    if (sgpa < 5.5) {
      reasons.push(
        `Previous Semester SGPA (${sgpa}/10) indicates recent academic difficulty.`
      );
      recommendations.push(
        'Review course load and schedule mid-semester academic progress check-ins.'
      );
    } else if (sgpa >= 8.0) {
      reasons.push(
        `Strong Previous Semester SGPA (${sgpa}/10) supports positive trajectory.`
      );
    }

    if (cgpa < 5.5) {
      reasons.push(
        `Overall CGPA (${cgpa}/10) is below the 5.5 cumulative benchmark.`
      );
      recommendations.push(
        'Develop a semester-long GPA recovery plan with target scores per course.'
      );
    }
  }

  const backlogPenalty = Math.min(30, params.previousBacklogs * 7.5);
  const academicScore = roundOneDecimal(
    clamp(weightedBase - backlogPenalty, 0, 100)
  );

  let riskBoost = 0;
  if (params.attendancePercent < 75) {
    riskBoost += params.attendancePercent < 65 ? 18 : 10;
    reasons.push(
      `Attendance (${params.attendancePercent}%) is below the 75% minimum requirement.`
    );
    recommendations.push(
      'Notify faculty advisor and monitor weekly attendance until compliance exceeds 75%.'
    );
  } else {
    reasons.push(
      `Attendance (${params.attendancePercent}%) meets institutional participation standards.`
    );
  }

  if (params.internalMarks < 20) {
    riskBoost += 14;
    reasons.push(
      `Internal Marks (${params.internalMarks}/50) are below the 40% internal passing threshold.`
    );
    recommendations.push(
      'Assign targeted remedial tutoring and practice assessments prior to final exams.'
    );
  } else if (params.internalMarks >= 40) {
    reasons.push(
      `High Internal Marks (${params.internalMarks}/50) reflect strong subject mastery.`
    );
  }

  if (params.assignmentMarks < 5) {
    riskBoost += 8;
    reasons.push(
      `Assignment Marks (${params.assignmentMarks}/10) show incomplete or low-scoring coursework.`
    );
    recommendations.push(
      'Require structured check-ins for upcoming lab and assignment deadlines.'
    );
  }

  if (params.previousBacklogs > 0) {
    riskBoost += Math.min(24, params.previousBacklogs * 8);
    reasons.push(
      `Student carries ${params.previousBacklogs} previous backlog${
        params.previousBacklogs === 1 ? '' : 's'
      }, adding exam clearance load.`
    );
    recommendations.push(
      'Prioritize backlog clearance timetable alongside current semester coursework.'
    );
  }

  const riskScore = roundOneDecimal(
    clamp(100 - academicScore + riskBoost * 0.45, 0, 100)
  );

  const isAtRisk =
    riskScore >= 45 ||
    params.attendancePercent < 75 ||
    params.internalMarks < 20 ||
    params.previousBacklogs >= 2 ||
    (params.currentSemester >= 2 && (params.overallCgpa ?? 10) < 5.5);

  const academicRisk: AcademicRiskStatus = isAtRisk ? 'At Risk' : 'Not At Risk';

  let performanceCategory: PerformanceCategory = 'Average';
  if (academicScore >= 80) {
    performanceCategory = 'Excellent';
  } else if (academicScore >= 65) {
    performanceCategory = 'Good';
  } else if (academicScore >= 50) {
    performanceCategory = 'Average';
  } else {
    performanceCategory = 'Poor';
  }

  if (recommendations.length === 0) {
    recommendations.push(
      'Continue regular faculty check-ins and encourage peer mentoring or advanced electives.'
    );
  }

  return {
    academicRisk,
    performanceCategory,
    academicScore,
    riskScore,
    predictionReasons: reasons.slice(0, 10),
    facultyRecommendations: recommendations.slice(0, 10),
  };
}

function chooseTierForIndex(indexInSemester: number): AcademicProfileTier {
  const mod = indexInSemester % 20;
  if (mod < 4) return 'EXCELLENT'; // 20%
  if (mod < 11) return 'GOOD'; // 35%
  if (mod < 16) return 'AVERAGE'; // 25%
  return 'POOR'; // 20%
}

export type GeneratedDemoStudentRecord = Omit<
  StudentRecord,
  'createdAt' | 'updatedAt'
> & {
  isDemo: true;
};

/**
 * Deterministically builds exactly 1,000 realistic synthetic student records
 * conforming to all Semester 1 and Semesters 2-8 rules.
 */
export function generateSyntheticDemoStudents(
  ownerUid: string,
  seed = 20261129
): GeneratedDemoStudentRecord[] {
  const rng = createSeededRng(seed);
  const records: GeneratedDemoStudentRecord[] = [];
  const usedIds = new Set<string>();
  let globalIndex = 1;

  for (const bucket of DEMO_SEMESTER_DISTRIBUTION) {
    for (let i = 0; i < bucket.count; i += 1) {
      const seq = String(globalIndex).padStart(4, '0');
      const studentId = `DEMO-S${bucket.semester}-${seq}`;
      const recordId = `${DEMO_RECORD_ID_PREFIX}${seq}`;

      if (usedIds.has(studentId)) {
        throw new Error(`Duplicate generated Student ID detected: ${studentId}`);
      }
      usedIds.add(studentId);

      const firstName =
        FIRST_NAMES[(globalIndex * 7 + randomInt(rng, 0, FIRST_NAMES.length - 1)) % FIRST_NAMES.length];
      const lastName =
        LAST_NAMES[(globalIndex * 11 + randomInt(rng, 0, LAST_NAMES.length - 1)) % LAST_NAMES.length];
      const studentName = `${firstName} ${lastName}`;

      const tier = chooseTierForIndex(i);
      const isSem1 = bucket.semester === 1;

      let attendancePercent = 75;
      let internalMarks = 32;
      let assignmentMarks = 7;
      let previousBacklogs = 0;
      let previousSemesterSgpa: number | null = null;
      let overallCgpa: number | null = null;

      if (tier === 'EXCELLENT') {
        attendancePercent = clamp(randomInRange(rng, 86, 99, 1), 0, 100);
        internalMarks = clamp(randomInRange(rng, 42, 50, 1), 0, 50);
        assignmentMarks = clamp(randomInRange(rng, 8.5, 10, 1), 0, 10);
        previousBacklogs = 0;
        if (!isSem1) {
          previousSemesterSgpa = clamp(randomInRange(rng, 8.3, 9.8, 2), 0, 10);
          overallCgpa = clamp(randomInRange(rng, 8.2, 9.7, 2), 0, 10);
        }
      } else if (tier === 'GOOD') {
        attendancePercent = clamp(randomInRange(rng, 76, 90, 1), 0, 100);
        internalMarks = clamp(randomInRange(rng, 32, 39.5, 1), 0, 50);
        assignmentMarks = clamp(randomInRange(rng, 6.5, 8.5, 1), 0, 10);
        previousBacklogs = 0;
        if (!isSem1) {
          previousSemesterSgpa = clamp(randomInRange(rng, 6.7, 8.1, 2), 0, 10);
          overallCgpa = clamp(randomInRange(rng, 6.6, 8.0, 2), 0, 10);
        }
      } else if (tier === 'AVERAGE') {
        // Mix borderline low-attendance and mid-range students
        const borderlineAttendance = i % 2 === 0;
        attendancePercent = clamp(
          randomInRange(
            rng,
            borderlineAttendance ? 64 : 75,
            borderlineAttendance ? 74.5 : 83,
            1
          ),
          0,
          100
        );
        internalMarks = clamp(randomInRange(rng, 24, 31.5, 1), 0, 50);
        assignmentMarks = clamp(randomInRange(rng, 5.0, 7.2, 1), 0, 10);
        previousBacklogs = isSem1 ? 0 : i % 3 === 0 ? 1 : 0;
        if (!isSem1) {
          previousSemesterSgpa = clamp(randomInRange(rng, 5.5, 6.8, 2), 0, 10);
          overallCgpa = clamp(randomInRange(rng, 5.5, 6.7, 2), 0, 10);
        }
      } else {
        // POOR / At-Risk profile
        attendancePercent = clamp(randomInRange(rng, 38, 69, 1), 0, 100);
        internalMarks = clamp(randomInRange(rng, 7, 19.5, 1), 0, 50);
        assignmentMarks = clamp(randomInRange(rng, 1.5, 5.0, 1), 0, 10);
        previousBacklogs = isSem1 ? 0 : randomInt(rng, 1, 5);
        if (!isSem1) {
          previousSemesterSgpa = clamp(randomInRange(rng, 3.1, 5.4, 2), 0, 10);
          overallCgpa = clamp(randomInRange(rng, 3.3, 5.4, 2), 0, 10);
        }
      }

      const evaluation = evaluateSyntheticStudent({
        currentSemester: bucket.semester,
        previousSemesterSgpa,
        overallCgpa,
        attendancePercent,
        internalMarks,
        assignmentMarks,
        previousBacklogs,
      });

      records.push({
        recordId,
        ownerUid,
        isDemo: true,
        studentId,
        studentName,
        currentSemester: bucket.semester,
        previousSemesterSgpa: isSem1 ? null : previousSemesterSgpa,
        overallCgpa: isSem1 ? null : overallCgpa,
        attendancePercent,
        internalMarks,
        assignmentMarks,
        previousBacklogs,
        academicRisk: evaluation.academicRisk,
        performanceCategory: evaluation.performanceCategory,
        academicScore: evaluation.academicScore,
        riskScore: evaluation.riskScore,
        predictionReasons: evaluation.predictionReasons,
        facultyRecommendations: evaluation.facultyRecommendations,
        predictionSource: 'SYNTHETIC_DEMO_DATA_V1',
        modelVersion: DEMO_MODEL_VERSION,
        predictionStatus: 'DEMO_RULE_BASED',
        predictionEndpoint: isSem1 ? 'demo://semester-1' : 'demo://semester-2-8',
      });

      globalIndex += 1;
    }
  }

  return records;
}
