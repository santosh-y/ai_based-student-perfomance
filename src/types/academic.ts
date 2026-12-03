export type NavRouteId =
  | 'dashboard'
  | 'individual-prediction'
  | 'bulk-prediction'
  | 'student-records'
  | 'analytics'
  | 'about'
  | 'admin';

export type UserRole = 'FACULTY' | 'ADMIN';

export type AuthorizedAccountStatus = 'PENDING' | 'ACTIVE' | 'DISABLED';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  department?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuthorizedAccount {
  accountKey: string;
  email: string;
  displayName: string;
  department: string;
  role: UserRole;
  status: AuthorizedAccountStatus;
  linkedUid?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AcademicRiskStatus = 'At Risk' | 'Not At Risk';
export type PerformanceCategory = 'Excellent' | 'Good' | 'Average' | 'Poor';

export const CSE_BRANCH = 'CSE' as const;
export type CseBranch = typeof CSE_BRANCH;
export const CSE_SECTIONS = ['A', 'B', 'C'] as const;
export type CseSection = (typeof CSE_SECTIONS)[number];

export interface StudentAcademicInput {
  studentId: string;
  studentName: string;
  branch?: CseBranch;
  section?: CseSection;
  currentSemester: number; // 1 - 8
  previousSemesterSgpa: number | null; // Hidden & null for Semester 1; 0 - 10 for Semesters 2 - 8
  overallCgpa: number | null; // Hidden & null for Semester 1; 0 - 10 for Semesters 2 - 8
  attendancePercent: number; // 0 - 100
  internalMarks: number; // 0 - 50
  assignmentMarks: number; // 0 - 10
  previousBacklogs: number; // >= 0
}

export type PredictionStatusType = 'ML_PREDICTED' | 'DEMO_RULE_BASED';

export interface PredictionOutput {
  academicRisk: AcademicRiskStatus;
  performanceCategory: PerformanceCategory;
  academicScore: number;
  riskScore: number;
  predictionReasons: string[];
  facultyRecommendations: string[];
  predictionSource: string;
  modelVersion?: string;
  predictionStatus?: PredictionStatusType;
  predictionEndpoint?: string;
}

export interface StudentRecord extends StudentAcademicInput, PredictionOutput {
  recordId: string;
  ownerUid: string;
  isDemo?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NavItemConfig {
  id: NavRouteId;
  label: string;
  shortLabel: string;
  description: string;
  section: 'core' | 'records' | 'system';
  adminOnly?: boolean;
}

export const NAVIGATION_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    description: 'Overview of evaluated student cohorts and risk indicators.',
    section: 'core',
  },
  {
    id: 'individual-prediction',
    label: 'Individual Prediction',
    shortLabel: 'Individual',
    description: 'Evaluate a single student with Semester 1–8 adaptive validation.',
    section: 'core',
  },
  {
    id: 'bulk-prediction',
    label: 'Bulk Excel Prediction',
    shortLabel: 'Bulk Excel',
    description: 'Upload XLSX spreadsheets for batch evaluation and export.',
    section: 'core',
  },
  {
    id: 'student-records',
    label: 'Student Records',
    shortLabel: 'Records',
    description: 'Searchable Cloud Firestore repository of evaluated students.',
    section: 'records',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    shortLabel: 'Analytics',
    description: 'Chart.js visualizations of semester distribution and risk factors.',
    section: 'records',
  },
  {
    id: 'about',
    label: 'About the Project',
    shortLabel: 'About',
    description: 'Architecture, semester rules, and modular Scikit-learn API design.',
    section: 'system',
  },
  {
    id: 'admin',
    label: 'Admin Panel',
    shortLabel: 'Admin',
    description: 'Create faculty accounts, manage roles, and configure thresholds.',
    section: 'system',
    adminOnly: true,
  },
];
