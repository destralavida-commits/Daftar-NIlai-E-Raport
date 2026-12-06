import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  deleteFromStore,
  deleteManyFromStore,
  ensureInitialSetup,
  exportAllBackupData,
  generateId,
  getAllFromStore,
  putInStore,
  putManyInStore,
  restoreAllBackupData,
} from '../db/database';
import type {
  AcademicYear,
  ActivityLog,
  AdditionalScore,
  AppBackupData,
  Classroom,
  MasterTP,
  MenuId,
  ReportDescription,
  SchoolProfile,
  Semester,
  Student,
  Subject,
  TpScore,
  WeightConfig,
} from '../types';
import { DEFAULT_WEIGHTS } from '../utils/calculations';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface AppDataContextValue {
  loading: boolean;
  saveStatus: SaveStatus;
  lastSavedAt: number | null;
  activeMenu: MenuId;
  setActiveMenu: (menu: MenuId) => void;

  // Data collections
  schoolProfile: SchoolProfile;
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

  // Active global selectors
  activeAcademicYearId: string;
  setActiveAcademicYearId: (id: string) => void;
  activeSemesterId: string;
  setActiveSemesterId: (id: string) => void;
  activeClassId: string;
  setActiveClassId: (id: string) => void;
  activeSubjectId: string;
  setActiveSubjectId: (id: string) => void;

  // Derived active objects
  activeAcademicYear: AcademicYear | undefined;
  activeSemester: Semester | undefined;
  activeClass: Classroom | undefined;
  activeSubject: Subject | undefined;

  // CRUD methods
  updateSchoolProfile: (patch: Partial<SchoolProfile>) => Promise<void>;
  addAcademicYear: (label: string) => Promise<AcademicYear>;
  setCurrentAcademicYearAndSemester: (yearId: string, semesterId: string) => Promise<void>;

  addClassroom: (name: string, gradeLevel: string) => Promise<Classroom>;
  updateClassroom: (id: string, name: string, gradeLevel: string) => Promise<void>;
  deleteClassroom: (id: string) => Promise<void>;

  addStudent: (data: { classId: string; nisn: string; nis: string; name: string }) => Promise<Student>;
  updateStudent: (id: string, data: { nisn: string; nis: string; name: string }) => Promise<void>;
  deleteStudent: (id: string) => Promise<void>;
  importStudentsBulk: (
    classId: string,
    rows: Array<{ nisn: string; nis: string; name: string }>
  ) => Promise<{ added: number; updated: number }>;

  addSubject: (classId: string, name: string, shortCode: string) => Promise<Subject>;
  updateSubject: (id: string, name: string, shortCode: string) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;

  addMasterTps: (
    items: Array<{ bab: string; materi: string; deskripsi: string }>,
    subjectId: string,
    classId: string
  ) => Promise<MasterTP[]>;
  updateMasterTp: (
    id: string,
    patch: Partial<Pick<MasterTP, 'code' | 'bab' | 'materi' | 'deskripsi'>>
  ) => Promise<void>;
  reorderMasterTp: (id: string, direction: 'up' | 'down') => Promise<void>;
  deleteMasterTp: (id: string) => Promise<void>;

  upsertTpScore: (
    studentId: string,
    tpId: string,
    score: number | null,
    subjectId: string,
    classId: string
  ) => Promise<void>;
  upsertTpScoresBulk: (
    entries: Array<{
      studentId: string;
      tpId: string;
      score: number | null;
      subjectId: string;
      classId: string;
    }>,
    logDetail?: string
  ) => Promise<void>;

  upsertAdditionalScore: (
    studentId: string,
    subjectId: string,
    classId: string,
    patch: Partial<Pick<AdditionalScore, 'sts' | 'proyek' | 'sas'>>
  ) => Promise<void>;
  upsertAdditionalScoresBulk: (
    entries: Array<{
      studentId: string;
      subjectId: string;
      classId: string;
      sts: number | null;
      proyek: number | null;
      sas: number | null;
    }>,
    logDetail?: string
  ) => Promise<void>;

  getWeightConfig: (subjectId: string, semesterId: string) => WeightConfig;
  saveWeightConfig: (
    subjectId: string,
    semesterId: string,
    config: Pick<WeightConfig, 'tpWeight' | 'stsWeight' | 'proyekWeight' | 'sasWeight' | 'roundingMode'>
  ) => Promise<void>;

  saveReportDescription: (
    studentId: string,
    subjectId: string,
    semesterId: string,
    highestCustom: string | null,
    lowestCustom: string | null
  ) => Promise<void>;

  createBackupJson: () => Promise<AppBackupData>;
  restoreFromBackupJson: (data: AppBackupData) => Promise<void>;
  logActivity: (action: string, detail: string) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [activeMenu, setActiveMenu] = useState<MenuId>('dashboard');

  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile>({
    id: 'default',
    schoolName: 'SD Negeri 2 Sooka',
    teacherName: 'Destrawan Danang Indrasta',
    teacherRole: 'Guru Kelas 4',
    npsn: '',
    address: '',
    updatedAt: Date.now(),
  });
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [masterTps, setMasterTps] = useState<MasterTP[]>([]);
  const [tpScores, setTpScores] = useState<TpScore[]>([]);
  const [additionalScores, setAdditionalScores] = useState<AdditionalScore[]>([]);
  const [weightConfigs, setWeightConfigs] = useState<WeightConfig[]>([]);
  const [reportDescriptions, setReportDescriptions] = useState<ReportDescription[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);

  const [activeAcademicYearId, setActiveAcademicYearId] = useState('');
  const [activeSemesterId, setActiveSemesterId] = useState('');
  const [activeClassId, setActiveClassId] = useState('');
  const [activeSubjectId, setActiveSubjectId] = useState('');

  const markSaving = useCallback(() => setSaveStatus('saving'), []);
  const markSaved = useCallback(() => {
    setSaveStatus('saved');
    setLastSavedAt(Date.now());
  }, []);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      const initial = await ensureInitialSetup();
      const [
        clsList,
        stuList,
        subList,
        tpList,
        tpScoreList,
        addScoreList,
        weightList,
        descList,
        logList,
      ] = await Promise.all([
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

      setSchoolProfile(initial.schoolProfile);
      setAcademicYears(initial.academicYears.sort((a, b) => a.createdAt - b.createdAt));
      setSemesters(initial.semesters.sort((a, b) => a.createdAt - b.createdAt));
      setClasses(clsList.sort((a, b) => a.createdAt - b.createdAt));
      setStudents(stuList.sort((a, b) => a.name.localeCompare(b.name, 'id')));
      setSubjects(subList.sort((a, b) => a.createdAt - b.createdAt));
      setMasterTps(tpList.sort((a, b) => a.order - b.order));
      setTpScores(tpScoreList);
      setAdditionalScores(addScoreList);
      setWeightConfigs(weightList);
      setReportDescriptions(descList);
      setActivityLogs(logList.sort((a, b) => b.timestamp - a.timestamp).slice(0, 50));

      const activeYear =
        initial.academicYears.find((y) => y.isActive) ?? initial.academicYears[0];
      const activeSem =
        initial.semesters.find(
          (s) => s.academicYearId === activeYear?.id && s.isActive
        ) ?? initial.semesters.find((s) => s.academicYearId === activeYear?.id);

      setActiveAcademicYearId(activeYear?.id ?? '');
      setActiveSemesterId(activeSem?.id ?? '');

      const classesInYear = clsList.filter((c) => c.academicYearId === activeYear?.id);
      const firstClass = classesInYear[0] ?? clsList[0];
      setActiveClassId(firstClass?.id ?? '');

      const subjectsInClass = subList.filter((s) => s.classId === firstClass?.id);
      setActiveSubjectId(subjectsInClass[0]?.id ?? '');
    } catch (err) {
      console.error('Gagal memuat data IndexedDB:', err);
      setSaveStatus('error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // Keep activeClassId & activeSubjectId valid when parent changes
  useEffect(() => {
    if (!activeAcademicYearId) return;
    const classesInYear = classes.filter((c) => c.academicYearId === activeAcademicYearId);
    if (classesInYear.length > 0 && !classesInYear.some((c) => c.id === activeClassId)) {
      setActiveClassId(classesInYear[0].id);
    } else if (classesInYear.length === 0 && activeClassId !== '') {
      setActiveClassId('');
    }
  }, [activeAcademicYearId, activeClassId, classes]);

  useEffect(() => {
    if (!activeClassId) {
      if (activeSubjectId !== '') setActiveSubjectId('');
      return;
    }
    const subjectsInClass = subjects.filter((s) => s.classId === activeClassId);
    if (subjectsInClass.length > 0 && !subjectsInClass.some((s) => s.id === activeSubjectId)) {
      setActiveSubjectId(subjectsInClass[0].id);
    } else if (subjectsInClass.length === 0 && activeSubjectId !== '') {
      setActiveSubjectId('');
    }
  }, [activeClassId, activeSubjectId, subjects]);

  const logActivity = useCallback(async (action: string, detail: string) => {
    const entry: ActivityLog = {
      id: generateId('log'),
      action,
      detail,
      timestamp: Date.now(),
    };
    await putInStore('activityLogs', entry);
    setActivityLogs((prev) => [entry, ...prev].slice(0, 50));
  }, []);

  const updateSchoolProfile = useCallback(
    async (patch: Partial<SchoolProfile>) => {
      markSaving();
      const next: SchoolProfile = {
        ...schoolProfile,
        ...patch,
        id: 'default',
        updatedAt: Date.now(),
      };
      await putInStore('schoolProfile', next);
      setSchoolProfile(next);
      await logActivity('Identitas Sekolah', `Memperbarui profil ${next.schoolName}`);
      markSaved();
    },
    [schoolProfile, logActivity, markSaving, markSaved]
  );

  const addAcademicYear = useCallback(
    async (label: string) => {
      markSaving();
      const yearId = generateId('ay');
      const newYear: AcademicYear = {
        id: yearId,
        label: label.trim(),
        isActive: false,
        createdAt: Date.now(),
      };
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
      await putInStore('academicYears', newYear);
      await putManyInStore('semesters', [sem1, sem2]);
      setAcademicYears((prev) => [...prev, newYear]);
      setSemesters((prev) => [...prev, sem1, sem2]);
      await logActivity('Tahun Ajaran', `Menambahkan tahun ajaran ${newYear.label}`);
      markSaved();
      return newYear;
    },
    [logActivity, markSaving, markSaved]
  );

  const setCurrentAcademicYearAndSemester = useCallback(
    async (yearId: string, semesterId: string) => {
      markSaving();
      const updatedYears = academicYears.map((y) => ({
        ...y,
        isActive: y.id === yearId,
      }));
      const updatedSems = semesters.map((s) => ({
        ...s,
        isActive: s.id === semesterId,
      }));
      await putManyInStore('academicYears', updatedYears);
      await putManyInStore('semesters', updatedSems);
      setAcademicYears(updatedYears);
      setSemesters(updatedSems);
      setActiveAcademicYearId(yearId);
      setActiveSemesterId(semesterId);
      markSaved();
    },
    [academicYears, semesters, markSaving, markSaved]
  );

  const addClassroom = useCallback(
    async (name: string, gradeLevel: string) => {
      markSaving();
      const cls: Classroom = {
        id: generateId('cls'),
        academicYearId: activeAcademicYearId,
        name: name.trim(),
        gradeLevel: gradeLevel.trim(),
        createdAt: Date.now(),
      };
      await putInStore('classes', cls);
      setClasses((prev) => [...prev, cls]);
      setActiveClassId(cls.id);
      await logActivity('Data Kelas', `Menambahkan kelas ${cls.name}`);
      markSaved();
      return cls;
    },
    [activeAcademicYearId, logActivity, markSaving, markSaved]
  );

  const updateClassroom = useCallback(
    async (id: string, name: string, gradeLevel: string) => {
      markSaving();
      const target = classes.find((c) => c.id === id);
      if (!target) return;
      const updated: Classroom = {
        ...target,
        name: name.trim(),
        gradeLevel: gradeLevel.trim(),
      };
      await putInStore('classes', updated);
      setClasses((prev) => prev.map((c) => (c.id === id ? updated : c)));
      await logActivity('Data Kelas', `Memperbarui kelas ${updated.name}`);
      markSaved();
    },
    [classes, logActivity, markSaving, markSaved]
  );

  const deleteClassroom = useCallback(
    async (id: string) => {
      markSaving();
      const cls = classes.find((c) => c.id === id);
      const stuIds = students.filter((s) => s.classId === id).map((s) => s.id);
      const subIds = subjects.filter((s) => s.classId === id).map((s) => s.id);
      const tpIds = masterTps.filter((t) => t.classId === id).map((t) => t.id);
      const scoreIds = tpScores.filter((s) => s.classId === id).map((s) => s.id);
      const addIds = additionalScores.filter((s) => s.classId === id).map((s) => s.id);
      const descIds = reportDescriptions
        .filter((d) => stuIds.includes(d.studentId))
        .map((d) => d.id);

      await deleteFromStore('classes', id);
      await deleteManyFromStore('students', stuIds);
      await deleteManyFromStore('subjects', subIds);
      await deleteManyFromStore('masterTps', tpIds);
      await deleteManyFromStore('tpScores', scoreIds);
      await deleteManyFromStore('additionalScores', addIds);
      await deleteManyFromStore('reportDescriptions', descIds);

      setClasses((prev) => prev.filter((c) => c.id !== id));
      setStudents((prev) => prev.filter((s) => s.classId !== id));
      setSubjects((prev) => prev.filter((s) => s.classId !== id));
      setMasterTps((prev) => prev.filter((t) => t.classId !== id));
      setTpScores((prev) => prev.filter((s) => s.classId !== id));
      setAdditionalScores((prev) => prev.filter((s) => s.classId !== id));
      setReportDescriptions((prev) => prev.filter((d) => !stuIds.includes(d.studentId)));

      if (cls) {
        await logActivity('Data Kelas', `Menghapus kelas ${cls.name}`);
      }
      markSaved();
    },
    [
      classes,
      students,
      subjects,
      masterTps,
      tpScores,
      additionalScores,
      reportDescriptions,
      logActivity,
      markSaving,
      markSaved,
    ]
  );

  const addStudent = useCallback(
    async (data: { classId: string; nisn: string; nis: string; name: string }) => {
      markSaving();
      const now = Date.now();
      const stu: Student = {
        id: generateId('stu'),
        classId: data.classId,
        nisn: data.nisn.trim(),
        nis: data.nis.trim(),
        name: data.name.trim(),
        createdAt: now,
        updatedAt: now,
      };
      await putInStore('students', stu);
      setStudents((prev) => [...prev, stu].sort((a, b) => a.name.localeCompare(b.name, 'id')));
      await logActivity('Data Siswa', `Menambahkan siswa ${stu.name} (NISN: ${stu.nisn})`);
      markSaved();
      return stu;
    },
    [logActivity, markSaving, markSaved]
  );

  const updateStudent = useCallback(
    async (id: string, data: { nisn: string; nis: string; name: string }) => {
      markSaving();
      const existing = students.find((s) => s.id === id);
      if (!existing) return;
      const updated: Student = {
        ...existing,
        nisn: data.nisn.trim(),
        nis: data.nis.trim(),
        name: data.name.trim(),
        updatedAt: Date.now(),
      };
      await putInStore('students', updated);
      setStudents((prev) =>
        prev
          .map((s) => (s.id === id ? updated : s))
          .sort((a, b) => a.name.localeCompare(b.name, 'id'))
      );
      await logActivity('Data Siswa', `Memperbarui data siswa ${updated.name}`);
      markSaved();
    },
    [students, logActivity, markSaving, markSaved]
  );

  const deleteStudent = useCallback(
    async (id: string) => {
      markSaving();
      const target = students.find((s) => s.id === id);
      const scoreIds = tpScores.filter((s) => s.studentId === id).map((s) => s.id);
      const addIds = additionalScores.filter((s) => s.studentId === id).map((s) => s.id);
      const descIds = reportDescriptions.filter((d) => d.studentId === id).map((d) => d.id);

      await deleteFromStore('students', id);
      await deleteManyFromStore('tpScores', scoreIds);
      await deleteManyFromStore('additionalScores', addIds);
      await deleteManyFromStore('reportDescriptions', descIds);

      setStudents((prev) => prev.filter((s) => s.id !== id));
      setTpScores((prev) => prev.filter((s) => s.studentId !== id));
      setAdditionalScores((prev) => prev.filter((s) => s.studentId !== id));
      setReportDescriptions((prev) => prev.filter((d) => d.studentId !== id));

      if (target) {
        await logActivity('Data Siswa', `Menghapus siswa ${target.name}`);
      }
      markSaved();
    },
    [students, tpScores, additionalScores, reportDescriptions, logActivity, markSaving, markSaved]
  );

  const importStudentsBulk = useCallback(
    async (
      classId: string,
      rows: Array<{ nisn: string; nis: string; name: string }>
    ): Promise<{ added: number; updated: number }> => {
      markSaving();
      const now = Date.now();
      const existingInClass = students.filter((s) => s.classId === classId);
      const byNisn = new Map(existingInClass.map((s) => [s.nisn, s]));

      const toPut: Student[] = [];
      let added = 0;
      let updated = 0;

      for (const row of rows) {
        const cleanNisn = row.nisn.trim();
        const existing = byNisn.get(cleanNisn);
        if (existing) {
          toPut.push({
            ...existing,
            nis: row.nis.trim() || existing.nis,
            name: row.name.trim(),
            updatedAt: now,
          });
          updated++;
        } else {
          toPut.push({
            id: generateId('stu'),
            classId,
            nisn: cleanNisn,
            nis: row.nis.trim(),
            name: row.name.trim(),
            createdAt: now,
            updatedAt: now,
          });
          added++;
        }
      }

      await putManyInStore('students', toPut);
      const updatedMap = new Map(toPut.map((s) => [s.id, s]));
      setStudents((prev) => {
        const remaining = prev.filter((s) => !updatedMap.has(s.id));
        return [...remaining, ...toPut].sort((a, b) => a.name.localeCompare(b.name, 'id'));
      });
      await logActivity(
        'Impor Siswa',
        `Mengimpor ${added} siswa baru dan memperbarui ${updated} siswa`
      );
      markSaved();
      return { added, updated };
    },
    [students, logActivity, markSaving, markSaved]
  );

  const addSubject = useCallback(
    async (classId: string, name: string, shortCode: string) => {
      markSaving();
      const sub: Subject = {
        id: generateId('sub'),
        classId,
        name: name.trim(),
        shortCode: shortCode.trim().toUpperCase(),
        createdAt: Date.now(),
      };
      await putInStore('subjects', sub);
      setSubjects((prev) => [...prev, sub]);
      setActiveSubjectId(sub.id);
      await logActivity('Mata Pelajaran', `Menambahkan mata pelajaran ${sub.name}`);
      markSaved();
      return sub;
    },
    [logActivity, markSaving, markSaved]
  );

  const updateSubject = useCallback(
    async (id: string, name: string, shortCode: string) => {
      markSaving();
      const existing = subjects.find((s) => s.id === id);
      if (!existing) return;
      const updated: Subject = {
        ...existing,
        name: name.trim(),
        shortCode: shortCode.trim().toUpperCase(),
      };
      await putInStore('subjects', updated);
      setSubjects((prev) => prev.map((s) => (s.id === id ? updated : s)));
      await logActivity('Mata Pelajaran', `Memperbarui mata pelajaran ${updated.name}`);
      markSaved();
    },
    [subjects, logActivity, markSaving, markSaved]
  );

  const deleteSubject = useCallback(
    async (id: string) => {
      markSaving();
      const sub = subjects.find((s) => s.id === id);
      const tpIds = masterTps.filter((t) => t.subjectId === id).map((t) => t.id);
      const scoreIds = tpScores.filter((s) => s.subjectId === id).map((s) => s.id);
      const addIds = additionalScores.filter((s) => s.subjectId === id).map((s) => s.id);
      const weightIds = weightConfigs.filter((w) => w.subjectId === id).map((w) => w.id);
      const descIds = reportDescriptions.filter((d) => d.subjectId === id).map((d) => d.id);

      await deleteFromStore('subjects', id);
      await deleteManyFromStore('masterTps', tpIds);
      await deleteManyFromStore('tpScores', scoreIds);
      await deleteManyFromStore('additionalScores', addIds);
      await deleteManyFromStore('weightConfigs', weightIds);
      await deleteManyFromStore('reportDescriptions', descIds);

      setSubjects((prev) => prev.filter((s) => s.id !== id));
      setMasterTps((prev) => prev.filter((t) => t.subjectId !== id));
      setTpScores((prev) => prev.filter((s) => s.subjectId !== id));
      setAdditionalScores((prev) => prev.filter((s) => s.subjectId !== id));
      setWeightConfigs((prev) => prev.filter((w) => w.subjectId !== id));
      setReportDescriptions((prev) => prev.filter((d) => d.subjectId !== id));

      if (sub) {
        await logActivity('Mata Pelajaran', `Menghapus mata pelajaran ${sub.name}`);
      }
      markSaved();
    },
    [
      subjects,
      masterTps,
      tpScores,
      additionalScores,
      weightConfigs,
      reportDescriptions,
      logActivity,
      markSaving,
      markSaved,
    ]
  );

  const addMasterTps = useCallback(
    async (
      items: Array<{ bab: string; materi: string; deskripsi: string }>,
      subjectId: string,
      classId: string
    ) => {
      markSaving();
      const existingInContext = masterTps.filter(
        (t) =>
          t.subjectId === subjectId &&
          t.classId === classId &&
          t.semesterId === activeSemesterId
      );
      let nextOrder =
        existingInContext.length > 0
          ? Math.max(...existingInContext.map((t) => t.order)) + 1
          : 1;

      const existingNumbers = existingInContext
        .map((t) => {
          const m = t.code.match(/\d+/);
          return m ? Number(m[0]) : 0;
        })
        .filter((n) => n > 0);
      let nextCodeNum = existingNumbers.length > 0 ? Math.max(...existingNumbers) + 1 : 1;

      const now = Date.now();
      const formatLowerStart = (val: string) => {
        const t = val.trim();
        return t ? t.charAt(0).toLowerCase() + t.slice(1) : '';
      };
      const newTps: MasterTP[] = items.map((item) => {
        const tp: MasterTP = {
          id: generateId('tp'),
          subjectId,
          classId,
          academicYearId: activeAcademicYearId,
          semesterId: activeSemesterId,
          code: `TP ${nextCodeNum}`,
          order: nextOrder,
          bab: item.bab.trim(),
          materi: item.materi.trim(),
          deskripsi: formatLowerStart(item.deskripsi),
          createdAt: now,
          updatedAt: now,
        };
        nextOrder++;
        nextCodeNum++;
        return tp;
      });

      await putManyInStore('masterTps', newTps);
      setMasterTps((prev) => [...prev, ...newTps].sort((a, b) => a.order - b.order));
      const subName = subjects.find((s) => s.id === subjectId)?.name ?? 'Mapel';
      await logActivity(
        'Master TP',
        `Menambahkan ${newTps.length} Tujuan Pembelajaran untuk ${subName}`
      );
      markSaved();
      return newTps;
    },
    [masterTps, activeAcademicYearId, activeSemesterId, subjects, logActivity, markSaving, markSaved]
  );

  const updateMasterTp = useCallback(
    async (
      id: string,
      patch: Partial<Pick<MasterTP, 'code' | 'bab' | 'materi' | 'deskripsi'>>
    ) => {
      markSaving();
      const existing = masterTps.find((t) => t.id === id);
      if (!existing) return;
      const normalizedPatch = { ...patch };
      if (typeof normalizedPatch.deskripsi === 'string') {
        const t = normalizedPatch.deskripsi.trim();
        normalizedPatch.deskripsi = t ? t.charAt(0).toLowerCase() + t.slice(1) : '';
      }
      const updated: MasterTP = {
        ...existing,
        ...normalizedPatch,
        updatedAt: Date.now(),
      };
      await putInStore('masterTps', updated);
      setMasterTps((prev) => prev.map((t) => (t.id === id ? updated : t)));
      await logActivity('Master TP', `Memperbarui ${updated.code}: ${updated.deskripsi.slice(0, 45)}...`);
      markSaved();
    },
    [masterTps, logActivity, markSaving, markSaved]
  );

  const reorderMasterTp = useCallback(
    async (id: string, direction: 'up' | 'down') => {
      const target = masterTps.find((t) => t.id === id);
      if (!target) return;
      const siblings = masterTps
        .filter(
          (t) =>
            t.subjectId === target.subjectId &&
            t.classId === target.classId &&
            t.semesterId === target.semesterId
        )
        .sort((a, b) => a.order - b.order);

      const idx = siblings.findIndex((t) => t.id === id);
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;

      markSaving();
      const a = siblings[idx];
      const b = siblings[swapIdx];
      const updatedA: MasterTP = { ...a, order: b.order, updatedAt: Date.now() };
      const updatedB: MasterTP = { ...b, order: a.order, updatedAt: Date.now() };

      await putManyInStore('masterTps', [updatedA, updatedB]);
      setMasterTps((prev) =>
        prev
          .map((t) => (t.id === updatedA.id ? updatedA : t.id === updatedB.id ? updatedB : t))
          .sort((x, y) => x.order - y.order)
      );
      markSaved();
    },
    [masterTps, markSaving, markSaved]
  );

  const deleteMasterTp = useCallback(
    async (id: string) => {
      markSaving();
      const target = masterTps.find((t) => t.id === id);
      const relatedScoreIds = tpScores.filter((s) => s.tpId === id).map((s) => s.id);
      await deleteFromStore('masterTps', id);
      await deleteManyFromStore('tpScores', relatedScoreIds);
      setMasterTps((prev) => prev.filter((t) => t.id !== id));
      setTpScores((prev) => prev.filter((s) => s.tpId !== id));
      if (target) {
        await logActivity('Master TP', `Menghapus ${target.code}`);
      }
      markSaved();
    },
    [masterTps, tpScores, logActivity, markSaving, markSaved]
  );

  const upsertTpScore = useCallback(
    async (
      studentId: string,
      tpId: string,
      score: number | null,
      subjectId: string,
      classId: string
    ) => {
      markSaving();
      const id = `${studentId}_${tpId}`;
      const record: TpScore = {
        id,
        studentId,
        tpId,
        subjectId,
        classId,
        academicYearId: activeAcademicYearId,
        semesterId: activeSemesterId,
        score,
        updatedAt: Date.now(),
      };
      await putInStore('tpScores', record);
      setTpScores((prev) => {
        const exists = prev.some((s) => s.id === id);
        if (exists) return prev.map((s) => (s.id === id ? record : s));
        return [...prev, record];
      });
      markSaved();
    },
    [activeAcademicYearId, activeSemesterId, markSaving, markSaved]
  );

  const upsertTpScoresBulk = useCallback(
    async (
      entries: Array<{
        studentId: string;
        tpId: string;
        score: number | null;
        subjectId: string;
        classId: string;
      }>,
      logDetail?: string
    ) => {
      if (entries.length === 0) return;
      markSaving();
      const now = Date.now();
      const records: TpScore[] = entries.map((e) => ({
        id: `${e.studentId}_${e.tpId}`,
        studentId: e.studentId,
        tpId: e.tpId,
        subjectId: e.subjectId,
        classId: e.classId,
        academicYearId: activeAcademicYearId,
        semesterId: activeSemesterId,
        score: e.score,
        updatedAt: now,
      }));
      await putManyInStore('tpScores', records);
      const map = new Map(records.map((r) => [r.id, r]));
      setTpScores((prev) => {
        const kept = prev.filter((s) => !map.has(s.id));
        return [...kept, ...records];
      });
      if (logDetail) {
        await logActivity('Input Nilai', logDetail);
      }
      markSaved();
    },
    [activeAcademicYearId, activeSemesterId, logActivity, markSaving, markSaved]
  );

  const upsertAdditionalScore = useCallback(
    async (
      studentId: string,
      subjectId: string,
      classId: string,
      patch: Partial<Pick<AdditionalScore, 'sts' | 'proyek' | 'sas'>>
    ) => {
      markSaving();
      const id = `${studentId}_${subjectId}_${activeSemesterId}`;
      const existing = additionalScores.find((a) => a.id === id);
      const record: AdditionalScore = {
        id,
        studentId,
        subjectId,
        classId,
        academicYearId: activeAcademicYearId,
        semesterId: activeSemesterId,
        sts: patch.sts !== undefined ? patch.sts : existing?.sts ?? null,
        proyek: patch.proyek !== undefined ? patch.proyek : existing?.proyek ?? null,
        sas: patch.sas !== undefined ? patch.sas : existing?.sas ?? null,
        updatedAt: Date.now(),
      };
      await putInStore('additionalScores', record);
      setAdditionalScores((prev) => {
        const exists = prev.some((a) => a.id === id);
        if (exists) return prev.map((a) => (a.id === id ? record : a));
        return [...prev, record];
      });
      markSaved();
    },
    [additionalScores, activeAcademicYearId, activeSemesterId, markSaving, markSaved]
  );

  const upsertAdditionalScoresBulk = useCallback(
    async (
      entries: Array<{
        studentId: string;
        subjectId: string;
        classId: string;
        sts: number | null;
        proyek: number | null;
        sas: number | null;
      }>,
      logDetail?: string
    ) => {
      if (entries.length === 0) return;
      markSaving();
      const now = Date.now();
      const records: AdditionalScore[] = entries.map((e) => ({
        id: `${e.studentId}_${e.subjectId}_${activeSemesterId}`,
        studentId: e.studentId,
        subjectId: e.subjectId,
        classId: e.classId,
        academicYearId: activeAcademicYearId,
        semesterId: activeSemesterId,
        sts: e.sts,
        proyek: e.proyek,
        sas: e.sas,
        updatedAt: now,
      }));
      await putManyInStore('additionalScores', records);
      const map = new Map(records.map((r) => [r.id, r]));
      setAdditionalScores((prev) => {
        const kept = prev.filter((a) => !map.has(a.id));
        return [...kept, ...records];
      });
      if (logDetail) {
        await logActivity('Input Nilai Tambahan', logDetail);
      }
      markSaved();
    },
    [activeAcademicYearId, activeSemesterId, logActivity, markSaving, markSaved]
  );

  const getWeightConfig = useCallback(
    (subjectId: string, semesterId: string): WeightConfig => {
      const id = `${subjectId}_${semesterId}`;
      const found = weightConfigs.find((w) => w.id === id);
      if (found) return found;
      return {
        id,
        subjectId,
        semesterId,
        ...DEFAULT_WEIGHTS,
        updatedAt: Date.now(),
      };
    },
    [weightConfigs]
  );

  const saveWeightConfig = useCallback(
    async (
      subjectId: string,
      semesterId: string,
      config: Pick<
        WeightConfig,
        'tpWeight' | 'stsWeight' | 'proyekWeight' | 'sasWeight' | 'roundingMode'
      >
    ) => {
      markSaving();
      const id = `${subjectId}_${semesterId}`;
      const record: WeightConfig = {
        id,
        subjectId,
        semesterId,
        ...config,
        updatedAt: Date.now(),
      };
      await putInStore('weightConfigs', record);
      setWeightConfigs((prev) => {
        const exists = prev.some((w) => w.id === id);
        if (exists) return prev.map((w) => (w.id === id ? record : w));
        return [...prev, record];
      });
      const subName = subjects.find((s) => s.id === subjectId)?.name ?? 'Mapel';
      await logActivity('Bobot Penilaian', `Memperbarui bobot nilai rapor ${subName}`);
      markSaved();
    },
    [subjects, logActivity, markSaving, markSaved]
  );

  const saveReportDescription = useCallback(
    async (
      studentId: string,
      subjectId: string,
      semesterId: string,
      highestCustom: string | null,
      lowestCustom: string | null
    ) => {
      markSaving();
      const id = `${studentId}_${subjectId}_${semesterId}`;
      const record: ReportDescription = {
        id,
        studentId,
        subjectId,
        semesterId,
        highestCustom,
        lowestCustom,
        updatedAt: Date.now(),
      };
      await putInStore('reportDescriptions', record);
      setReportDescriptions((prev) => {
        const exists = prev.some((d) => d.id === id);
        if (exists) return prev.map((d) => (d.id === id ? record : d));
        return [...prev, record];
      });
      await logActivity('Deskripsi Rapor', 'Menyimpan penyesuaian deskripsi rapor siswa');
      markSaved();
    },
    [logActivity, markSaving, markSaved]
  );

  const createBackupJson = useCallback(async () => {
    return exportAllBackupData();
  }, []);

  const restoreFromBackupJson = useCallback(
    async (data: AppBackupData) => {
      markSaving();
      await restoreAllBackupData(data);
      await loadAllData();
      markSaved();
    },
    [loadAllData, markSaving, markSaved]
  );

  const activeAcademicYear = useMemo(
    () => academicYears.find((y) => y.id === activeAcademicYearId),
    [academicYears, activeAcademicYearId]
  );
  const activeSemester = useMemo(
    () => semesters.find((s) => s.id === activeSemesterId),
    [semesters, activeSemesterId]
  );
  const activeClass = useMemo(
    () => classes.find((c) => c.id === activeClassId),
    [classes, activeClassId]
  );
  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === activeSubjectId),
    [subjects, activeSubjectId]
  );

  const value: AppDataContextValue = {
    loading,
    saveStatus,
    lastSavedAt,
    activeMenu,
    setActiveMenu,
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
    activeAcademicYearId,
    setActiveAcademicYearId,
    activeSemesterId,
    setActiveSemesterId,
    activeClassId,
    setActiveClassId,
    activeSubjectId,
    setActiveSubjectId,
    activeAcademicYear,
    activeSemester,
    activeClass,
    activeSubject,
    updateSchoolProfile,
    addAcademicYear,
    setCurrentAcademicYearAndSemester,
    addClassroom,
    updateClassroom,
    deleteClassroom,
    addStudent,
    updateStudent,
    deleteStudent,
    importStudentsBulk,
    addSubject,
    updateSubject,
    deleteSubject,
    addMasterTps,
    updateMasterTp,
    reorderMasterTp,
    deleteMasterTp,
    upsertTpScore,
    upsertTpScoresBulk,
    upsertAdditionalScore,
    upsertAdditionalScoresBulk,
    getWeightConfig,
    saveWeightConfig,
    saveReportDescription,
    createBackupJson,
    restoreFromBackupJson,
    logActivity,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
};

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData harus digunakan di dalam AppDataProvider');
  return ctx;
}
