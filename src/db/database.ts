import type {
  AcademicYear,
  ActivityLog,
  AdditionalScore,
  AppBackupData,
  Classroom,
  MasterTP,
  ReportDescription,
  SchoolProfile,
  Semester,
  Student,
  Subject,
  TpScore,
  WeightConfig,
} from '../types';

const DB_NAME = 'enilai_tp_db';
const DB_VERSION = 1;

export const STORE_NAMES = [
  'schoolProfile',
  'academicYears',
  'semesters',
  'classes',
  'students',
  'subjects',
  'masterTps',
  'tpScores',
  'additionalScores',
  'weightConfigs',
  'reportDescriptions',
  'activityLogs',
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      for (const storeName of STORE_NAMES) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Gagal membuka database IndexedDB.'));
    };
  });

  return dbPromise;
}

export async function getAllFromStore<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result ?? []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

export async function putInStore<T extends { id: string }>(
  storeName: StoreName,
  item: T
): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function putManyInStore<T extends { id: string }>(
  storeName: StoreName,
  items: T[]
): Promise<void> {
  if (items.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteFromStore(storeName: StoreName, id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteManyFromStore(storeName: StoreName, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearStore(storeName: StoreName): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function ensureInitialSetup(): Promise<{
  schoolProfile: SchoolProfile;
  academicYears: AcademicYear[];
  semesters: Semester[];
}> {
  const profiles = await getAllFromStore<SchoolProfile>('schoolProfile');
  let schoolProfile = profiles[0];
  if (!schoolProfile) {
    schoolProfile = {
      id: 'default',
      schoolName: 'SD Negeri 2 Sooka',
      teacherName: 'Destrawan Danang Indrasta',
      teacherRole: 'Guru Kelas 4',
      npsn: '',
      address: '',
      updatedAt: Date.now(),
    };
    await putInStore('schoolProfile', schoolProfile);
  }

  let academicYears = await getAllFromStore<AcademicYear>('academicYears');
  let semesters = await getAllFromStore<Semester>('semesters');

  if (academicYears.length === 0) {
    const yearId = generateId('ay');
    const initialYear: AcademicYear = {
      id: yearId,
      label: '2026/2027',
      isActive: true,
      createdAt: Date.now(),
    };
    await putInStore('academicYears', initialYear);
    academicYears = [initialYear];

    const sem1: Semester = {
      id: generateId('sem'),
      academicYearId: yearId,
      name: 'Ganjil',
      isActive: true,
      createdAt: Date.now(),
    };
    const sem2: Semester = {
      id: generateId('sem'),
      academicYearId: yearId,
      name: 'Genap',
      isActive: false,
      createdAt: Date.now() + 1,
    };
    await putManyInStore('semesters', [sem1, sem2]);
    semesters = [sem1, sem2];
  }

  return { schoolProfile, academicYears, semesters };
}

export async function exportAllBackupData(): Promise<AppBackupData> {
  const [
    schoolProfile,
    academicYears,
    semesters,
    classes,
    students,
    subjects,
    masterTps,
    tpScores,
    additionalScores,
    weightConfigs,
    reportDescriptions,
    activityLogs,
  ] = await Promise.all([
    getAllFromStore<SchoolProfile>('schoolProfile'),
    getAllFromStore<AcademicYear>('academicYears'),
    getAllFromStore<Semester>('semesters'),
    getAllFromStore<Classroom>('classes'),
    getAllFromStore<Student>('students'),
    getAllFromStore<Subject>('subjects'),
    getAllFromStore<MasterTP>('masterTps'),
    getAllFromStore<TpScore>('tpScores'),
    getAllFromStore<AdditionalScore>('additionalScores'),
    getAllFromStore<WeightConfig>('weightConfigs'),
    getAllFromStore<ReportDescription>('reportDescriptions'),
    getAllFromStore<ActivityLog>('activityLogs'),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    schoolProfile,
    academicYears,
    semesters,
    classes,
    students,
    subjects,
    masterTps,
    tpScores,
    additionalScores,
    weightConfigs,
    reportDescriptions,
    activityLogs,
  };
}

export async function restoreAllBackupData(data: AppBackupData): Promise<void> {
  if (!data || typeof data !== 'object' || data.version !== 1) {
    throw new Error('Format file backup JSON tidak valid atau versi tidak didukung.');
  }

  const requiredArrays: Array<keyof AppBackupData> = [
    'schoolProfile',
    'academicYears',
    'semesters',
    'classes',
    'students',
    'subjects',
    'masterTps',
    'tpScores',
    'additionalScores',
    'weightConfigs',
    'reportDescriptions',
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(data[key])) {
      throw new Error(`Struktur data "${key}" tidak ditemukan dalam file backup.`);
    }
  }

  for (const storeName of STORE_NAMES) {
    await clearStore(storeName);
  }

  await putManyInStore('schoolProfile', data.schoolProfile);
  await putManyInStore('academicYears', data.academicYears);
  await putManyInStore('semesters', data.semesters);
  await putManyInStore('classes', data.classes);
  await putManyInStore('students', data.students);
  await putManyInStore('subjects', data.subjects);
  await putManyInStore('masterTps', data.masterTps);
  await putManyInStore('tpScores', data.tpScores);
  await putManyInStore('additionalScores', data.additionalScores);
  await putManyInStore('weightConfigs', data.weightConfigs);
  await putManyInStore('reportDescriptions', data.reportDescriptions);
  await putManyInStore('activityLogs', Array.isArray(data.activityLogs) ? data.activityLogs : []);
}
