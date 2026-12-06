export interface SchoolProfile {
  id: string; // 'default'
  schoolName: string;
  teacherName: string;
  teacherRole: string;
  npsn?: string;
  address?: string;
  updatedAt: number;
}

export interface AcademicYear {
  id: string;
  label: string; // e.g., "2026/2027"
  isActive: boolean;
  createdAt: number;
}

export interface Semester {
  id: string;
  academicYearId: string;
  name: 'Ganjil' | 'Genap';
  isActive: boolean;
  createdAt: number;
}

export interface Classroom {
  id: string;
  academicYearId: string;
  name: string; // e.g., "Kelas 4A"
  gradeLevel: string; // e.g., "4"
  createdAt: number;
}

export interface Student {
  id: string;
  classId: string;
  nisn: string; // Always stored as string to preserve leading zeros
  nis: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface Subject {
  id: string;
  classId: string;
  name: string;
  shortCode: string;
  createdAt: number;
}

export interface MasterTP {
  id: string;
  subjectId: string;
  classId: string;
  academicYearId: string;
  semesterId: string;
  code: string; // e.g., "TP 1"
  order: number;
  bab: string;
  materi: string;
  deskripsi: string;
  createdAt: number;
  updatedAt: number;
}

export interface TpScore {
  id: string; // `${studentId}_${tpId}`
  studentId: string;
  tpId: string;
  subjectId: string;
  classId: string;
  academicYearId: string;
  semesterId: string;
  score: number | null;
  updatedAt: number;
}

export interface AdditionalScore {
  id: string; // `${studentId}_${subjectId}_${semesterId}`
  studentId: string;
  subjectId: string;
  classId: string;
  academicYearId: string;
  semesterId: string;
  sts: number | null;
  proyek: number | null;
  sas: number | null;
  updatedAt: number;
}

export type RoundingMode = 'nearest' | 'two_decimals' | 'ceil' | 'floor';

export interface WeightConfig {
  id: string; // `${subjectId}_${semesterId}` or 'default'
  subjectId: string;
  semesterId: string;
  tpWeight: number; // 0-100
  stsWeight: number; // 0-100
  proyekWeight: number; // 0-100
  sasWeight: number; // 0-100
  roundingMode: RoundingMode;
  updatedAt: number;
}

export interface ReportDescription {
  id: string; // `${studentId}_${subjectId}_${semesterId}`
  studentId: string;
  subjectId: string;
  semesterId: string;
  highestCustom: string | null;
  lowestCustom: string | null;
  updatedAt: number;
}

export interface ActivityLog {
  id: string;
  action: string;
  detail: string;
  timestamp: number;
}

export type MenuId =
  | 'dashboard'
  | 'classes-students'
  | 'master-tp'
  | 'grade-input'
  | 'grade-analysis'
  | 'export-reports';

export interface StudentAnalysisResult {
  student: Student;
  tpScoresMap: Record<string, number | null>;
  scoredTps: Array<{ tp: MasterTP; score: number }>;
  tpAverage: number | null;
  sts: number | null;
  proyek: number | null;
  sas: number | null;
  reportScore: number | null;
  reportStatus: 'lengkap' | 'belum_lengkap';
  missingComponents: string[];
  analysisStatus: 'lengkap' | 'belum_lengkap';
  highestTps: Array<{ tp: MasterTP; score: number }>;
  highestScore: number | null;
  lowestTps: Array<{ tp: MasterTP; score: number }>;
  lowestScore: number | null;
  autoHighestDesc: string;
  autoLowestDesc: string;
  finalHighestDesc: string;
  finalLowestDesc: string;
  isHighestEdited: boolean;
  isLowestEdited: boolean;
  eraporCodes: Record<string, 'T' | 'R' | ''>;
}

export interface ClassTpSummary {
  tp: MasterTP;
  scoredCount: number;
  totalStudents: number;
  average: number | null;
  min: number | null;
  max: number | null;
  optimalCount: number; // >= 75
  needsSupportCount: number; // < 75
}

export interface AppBackupData {
  version: number;
  exportedAt: string;
  schoolProfile: SchoolProfile[];
  academicYears: AcademicYear[];
  semesters: Semester[];
  classes: Classroom[];
  students: Student[];
  subjects: Subject[];
  masterTps: MasterTP[];
  tpScores: TpScore[];
  additionalScores: AdditionalScore[];
  weightConfigs: WeightConfig[];
  reportDescriptions: ReportDescription[];
  activityLogs: ActivityLog[];
}
