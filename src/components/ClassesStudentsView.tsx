import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  Edit2,
  GraduationCap,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import {
  downloadStudentTemplate,
  parseStudentImportFile,
  type StudentImportPreview,
} from '../utils/excel';
import { ConfirmDialog } from './ConfirmDialog';

export const ClassesStudentsView: React.FC = () => {
  const {
    schoolProfile,
    updateSchoolProfile,
    academicYears,
    semesters,
    activeAcademicYearId,
    activeSemesterId,
    addAcademicYear,
    setCurrentAcademicYearAndSemester,
    classes,
    activeClassId,
    setActiveClassId,
    addClassroom,
    updateClassroom,
    deleteClassroom,
    students,
    addStudent,
    updateStudent,
    deleteStudent,
    importStudentsBulk,
    subjects,
    addSubject,
    updateSubject,
    deleteSubject,
  } = useAppData();

  const [subTab, setSubTab] = useState<'students' | 'subjects' | 'school'>('students');

  // School & Year state
  const [schoolName, setSchoolName] = useState(schoolProfile.schoolName);
  const [teacherName, setTeacherName] = useState(schoolProfile.teacherName);
  const [teacherRole, setTeacherRole] = useState(schoolProfile.teacherRole);
  const [npsn, setNpsn] = useState(schoolProfile.npsn ?? '');
  const [address, setAddress] = useState(schoolProfile.address ?? '');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  const [newYearLabel, setNewYearLabel] = useState('');

  // Classroom modal/form
  const [classFormOpen, setClassFormOpen] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classNameInput, setClassNameInput] = useState('');
  const [gradeLevelInput, setGradeLevelInput] = useState('4');

  // Student form
  const [studentSearch, setStudentSearch] = useState('');
  const [studentFormOpen, setStudentFormOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [stuName, setStuName] = useState('');
  const [stuNisn, setStuNisn] = useState('');
  const [stuNis, setStuNis] = useState('');
  const [stuError, setStuError] = useState('');

  // Student Excel Import
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importPreview, setImportPreview] = useState<StudentImportPreview | null>(null);
  const [importResultMsg, setImportResultMsg] = useState('');

  // Subject form
  const [subjectNameInput, setSubjectNameInput] = useState('');
  const [subjectCodeInput, setSubjectCodeInput] = useState('');
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);

  // Confirm Dialog
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ open: false, title: '', message: '', onConfirm: () => {} });

  const classesInYear = useMemo(
    () => classes.filter((c) => c.academicYearId === activeAcademicYearId),
    [classes, activeAcademicYearId]
  );

  const selectedClass = useMemo(
    () => classesInYear.find((c) => c.id === activeClassId) ?? classesInYear[0],
    [classesInYear, activeClassId]
  );

  const studentsInClass = useMemo(() => {
    if (!selectedClass) return [];
    const query = studentSearch.trim().toLowerCase();
    return students
      .filter((s) => s.classId === selectedClass.id)
      .filter((s) =>
        query
          ? s.name.toLowerCase().includes(query) ||
            s.nisn.toLowerCase().includes(query) ||
            s.nis.toLowerCase().includes(query)
          : true
      );
  }, [students, selectedClass, studentSearch]);

  const subjectsInClass = useMemo(() => {
    if (!selectedClass) return [];
    return subjects.filter((s) => s.classId === selectedClass.id);
  }, [subjects, selectedClass]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSchoolProfile({
      schoolName: schoolName.trim() || 'SD Negeri 2 Sooka',
      teacherName: teacherName.trim() || 'Destrawan Danang Indrasta',
      teacherRole: teacherRole.trim() || 'Guru Kelas 4',
      npsn: npsn.trim(),
      address: address.trim(),
    });
    setProfileSavedMsg('Identitas sekolah dan guru berhasil disimpan.');
    setTimeout(() => setProfileSavedMsg(''), 3000);
  };

  const handleAddYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newYearLabel.trim()) return;
    const created = await addAcademicYear(newYearLabel.trim());
    const firstSem = semesters.find((s) => s.academicYearId === created.id);
    if (firstSem) {
      await setCurrentAcademicYearAndSemester(created.id, firstSem.id);
    }
    setNewYearLabel('');
  };

  const openAddClass = () => {
    setEditingClassId(null);
    setClassNameInput('');
    setGradeLevelInput('4');
    setClassFormOpen(true);
  };

  const openEditClass = (id: string, name: string, level: string) => {
    setEditingClassId(id);
    setClassNameInput(name);
    setGradeLevelInput(level);
    setClassFormOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classNameInput.trim()) return;
    if (editingClassId) {
      await updateClassroom(editingClassId, classNameInput, gradeLevelInput);
    } else {
      await addClassroom(classNameInput, gradeLevelInput);
    }
    setClassFormOpen(false);
  };

  const openAddStudent = () => {
    setEditingStudentId(null);
    setStuName('');
    setStuNisn('');
    setStuNis('');
    setStuError('');
    setStudentFormOpen(true);
  };

  const openEditStudent = (s: { id: string; name: string; nisn: string; nis: string }) => {
    setEditingStudentId(s.id);
    setStuName(s.name);
    setStuNisn(s.nisn);
    setStuNis(s.nis);
    setStuError('');
    setStudentFormOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass) return;
    const cleanNisn = stuNisn.trim();
    const cleanName = stuName.trim();
    if (!cleanNisn || !cleanName) {
      setStuError('NISN dan Nama Siswa wajib diisi.');
      return;
    }
    const duplicate = students.find(
      (s) =>
        s.classId === selectedClass.id &&
        s.nisn === cleanNisn &&
        s.id !== editingStudentId
    );
    if (duplicate) {
      setStuError(`NISN ${cleanNisn} sudah terdaftar untuk siswa ${duplicate.name}.`);
      return;
    }

    if (editingStudentId) {
      await updateStudent(editingStudentId, {
        nisn: cleanNisn,
        nis: stuNis.trim(),
        name: cleanName,
      });
    } else {
      await addStudent({
        classId: selectedClass.id,
        nisn: cleanNisn,
        nis: stuNis.trim(),
        name: cleanName,
      });
    }
    setStudentFormOpen(false);
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const preview = await parseStudentImportFile(file);
    setImportPreview(preview);
    setImportResultMsg('');
  };

  const handleConfirmImportStudents = async () => {
    if (!selectedClass || !importPreview || importPreview.validRows.length === 0) return;
    const res = await importStudentsBulk(selectedClass.id, importPreview.validRows);
    setImportPreview(null);
    setImportResultMsg(
      `Berhasil menambahkan ${res.added} siswa baru dan memperbarui ${res.updated} siswa.`
    );
    setTimeout(() => setImportResultMsg(''), 4000);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass || !subjectNameInput.trim()) return;
    const autoCode =
      subjectCodeInput.trim() ||
      subjectNameInput
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 6);

    if (editingSubjectId) {
      await updateSubject(editingSubjectId, subjectNameInput, autoCode);
      setEditingSubjectId(null);
    } else {
      await addSubject(selectedClass.id, subjectNameInput, autoCode);
    }
    setSubjectNameInput('');
    setSubjectCodeInput('');
  };

  const quickSubjects = [
    { name: 'Pendidikan Pancasila', code: 'PPKN' },
    { name: 'Bahasa Indonesia', code: 'BIND' },
    { name: 'Matematika', code: 'MTK' },
    { name: 'IPAS', code: 'IPAS' },
    { name: 'Seni Rupa', code: 'SR' },
    { name: 'PJOK', code: 'PJOK' },
    { name: 'Bahasa Inggris', code: 'BING' },
    { name: 'Bahasa Jawa', code: 'BJW' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation & Active Class Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSubTab('students')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'students'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kelas &amp; Data Siswa
          </button>
          <button
            type="button"
            onClick={() => setSubTab('subjects')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'subjects'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Mata Pelajaran
          </button>
          <button
            type="button"
            onClick={() => setSubTab('school')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'school'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Identitas Sekolah &amp; Tahun Ajaran
          </button>
        </div>

        {subTab !== 'school' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Kelas Aktif:</span>
              <select
                aria-label="Pilih Kelas Aktif"
                value={selectedClass?.id ?? ''}
                onChange={(e) => setActiveClassId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800"
              >
                {classesInYear.length === 0 && <option value="">Belum ada kelas</option>}
                {classesInYear.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Kelas {c.gradeLevel} SD)
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={openAddClass}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-700 transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Kelas
            </button>
          </div>
        )}
      </div>

      {/* Classroom List Strip when on Students or Subjects */}
      {subTab !== 'school' && classesInYear.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {classesInYear.map((cls) => {
            const countStu = students.filter((s) => s.classId === cls.id).length;
            const countSub = subjects.filter((s) => s.classId === cls.id).length;
            const isActive = cls.id === selectedClass?.id;
            return (
              <div
                key={cls.id}
                onClick={() => setActiveClassId(cls.id)}
                className={`cursor-pointer rounded-2xl border p-4 transition-colors flex items-start justify-between gap-2 ${
                  isActive
                    ? 'border-violet-500 bg-violet-50/50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <GraduationCap
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-violet-600' : 'text-slate-400'
                      }`}
                    />
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {cls.name}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Kelas {cls.gradeLevel} SD · {countStu} siswa · {countSub} mapel
                  </p>
                </div>
                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => openEditClass(cls.id, cls.name, cls.gradeLevel)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
                    aria-label={`Edit ${cls.name}`}
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: `Hapus ${cls.name}?`,
                        message: `Menghapus kelas ${cls.name} akan menghapus seluruh data siswa, mata pelajaran, Master TP, dan nilai pada kelas ini.`,
                        onConfirm: async () => {
                          await deleteClassroom(cls.id);
                          setConfirmState((s) => ({ ...s, open: false }));
                        },
                      })
                    }
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Hapus ${cls.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 1: STUDENTS */}
      {subTab === 'students' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
          {!selectedClass ? (
            <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <GraduationCap className="h-10 w-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800">
                Belum ada kelas pada tahun ajaran ini
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Buat kelas terlebih dahulu (misalnya Kelas 4A) untuk mulai menambahkan data siswa.
              </p>
              <button
                type="button"
                onClick={openAddClass}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
              >
                <Plus className="h-4 w-4" />
                Buat Kelas Pertama
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <Users className="h-4 w-4 text-violet-600" />
                    Daftar Siswa — {selectedClass.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Total {students.filter((s) => s.classId === selectedClass.id).length} siswa terdaftar (NISN disimpan sebagai teks agar angka 0 di depan tetap utuh)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Cari nama atau NISN..."
                      className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:border-blue-500 focus:bg-white focus:outline-none w-52"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadStudentTemplate(selectedClass)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5 text-blue-600" />
                    Unduh Template Siswa
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5 text-emerald-600" />
                    Impor Excel
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleImportFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={openAddStudent}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Siswa
                  </button>
                </div>
              </div>

              {importResultMsg && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  {importResultMsg}
                </div>
              )}

              {/* Import Preview Box */}
              {importPreview && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-slate-900">
                      Pratinjau Impor Data Siswa ({importPreview.validRows.length} baris valid)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setImportPreview(null)}
                      className="rounded-lg p-1 text-slate-500 hover:bg-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {importPreview.errors.length > 0 && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 space-y-1">
                      <p className="font-semibold">Ditemukan catatan kesalahan:</p>
                      {importPreview.errors.slice(0, 6).map((err, i) => (
                        <p key={i}>• {err}</p>
                      ))}
                    </div>
                  )}
                  {importPreview.validRows.length > 0 && (
                    <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-2">No</th>
                            <th className="px-3 py-2">NISN</th>
                            <th className="px-3 py-2">NIS</th>
                            <th className="px-3 py-2">Nama Siswa</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {importPreview.validRows.map((row, idx) => (
                            <tr key={idx}>
                              <td className="px-3 py-1.5 tabular-nums">{idx + 1}</td>
                              <td className="px-3 py-1.5 font-mono">{row.nisn}</td>
                              <td className="px-3 py-1.5 font-mono">{row.nis || '-'}</td>
                              <td className="px-3 py-1.5 font-medium">{row.name}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setImportPreview(null)}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
                    >
                      Batal
                    </button>
                    {importPreview.validRows.length > 0 && (
                      <button
                        type="button"
                        onClick={handleConfirmImportStudents}
                        className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Simpan {importPreview.validRows.length} Siswa
                      </button>
                    )}
                  </div>
                </div>
              )}

              {studentsInClass.length === 0 ? (
                <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                  <p className="text-sm font-medium text-slate-700">
                    {studentSearch
                      ? 'Tidak ada siswa yang cocok dengan pencarian.'
                      : `Belum ada data siswa di ${selectedClass.name}.`}
                  </p>
                  {!studentSearch && (
                    <p className="mt-1 text-xs text-slate-500">
                      Tambahkan siswa satu per satu atau unduh template Excel untuk impor massal.
                    </p>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 w-14">No</th>
                        <th className="px-4 py-3 w-40">NISN</th>
                        <th className="px-4 py-3 w-36">NIS</th>
                        <th className="px-4 py-3">Nama Lengkap Siswa</th>
                        <th className="px-4 py-3 w-28 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {studentsInClass.map((stu, idx) => (
                        <tr key={stu.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-2.5 text-slate-500 tabular-nums">{idx + 1}</td>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-800">
                            {stu.nisn}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                            {stu.nis || '-'}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{stu.name}</td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditStudent(stu)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                                aria-label={`Edit ${stu.name}`}
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    open: true,
                                    title: `Hapus siswa ${stu.name}?`,
                                    message:
                                      'Seluruh nilai sumatif, STS, Proyek, SAS, dan deskripsi siswa ini juga akan dihapus.',
                                    onConfirm: async () => {
                                      await deleteStudent(stu.id);
                                      setConfirmState((s) => ({ ...s, open: false }));
                                    },
                                  })
                                }
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                aria-label={`Hapus ${stu.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: SUBJECTS */}
      {subTab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-emerald-600" />
              {editingSubjectId ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
            </h3>
            {!selectedClass ? (
              <p className="text-xs text-slate-500">
                Buat kelas terlebih dahulu sebelum menambahkan mata pelajaran.
              </p>
            ) : (
              <form onSubmit={handleSaveSubject} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Mata Pelajaran
                  </label>
                  <input
                    type="text"
                    required
                    value={subjectNameInput}
                    onChange={(e) => setSubjectNameInput(e.target.value)}
                    placeholder="Contoh: Pendidikan Pancasila"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kode Singkat (Opsional)
                  </label>
                  <input
                    type="text"
                    value={subjectCodeInput}
                    onChange={(e) => setSubjectCodeInput(e.target.value)}
                    placeholder="Contoh: PPKN"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase font-mono focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                  >
                    {editingSubjectId ? 'Simpan Perubahan' : 'Tambah Mata Pelajaran'}
                  </button>
                  {editingSubjectId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSubjectId(null);
                        setSubjectNameInput('');
                        setSubjectCodeInput('');
                      }}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600"
                    >
                      Batal
                    </button>
                  )}
                </div>

                {!editingSubjectId && (
                  <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-medium text-slate-500 mb-2">
                      Tambah cepat mapel SD:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {quickSubjects.map((qs) => {
                        const alreadyExists = subjectsInClass.some(
                          (s) => s.name.toLowerCase() === qs.name.toLowerCase()
                        );
                        return (
                          <button
                            key={qs.code}
                            type="button"
                            disabled={alreadyExists}
                            onClick={() => addSubject(selectedClass.id, qs.name, qs.code)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                              alreadyExists
                                ? 'border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700'
                            }`}
                          >
                            + {qs.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>

          <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-1">
              Daftar Mata Pelajaran — {selectedClass?.name ?? 'Belum ada kelas'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Setiap mata pelajaran memiliki Master TP dan komponen nilai rapor masing-masing.
            </p>

            {subjectsInClass.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                <p className="text-sm text-slate-600">
                  Belum ada mata pelajaran untuk kelas ini.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 w-14">No</th>
                      <th className="px-4 py-3 w-28">Kode</th>
                      <th className="px-4 py-3">Nama Mata Pelajaran</th>
                      <th className="px-4 py-3 w-28 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {subjectsInClass.map((sub, idx) => (
                      <tr key={sub.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 text-slate-500 tabular-nums">{idx + 1}</td>
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-700">
                          {sub.shortCode}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{sub.name}</td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSubjectId(sub.id);
                                setSubjectNameInput(sub.name);
                                setSubjectCodeInput(sub.shortCode);
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                              aria-label={`Edit ${sub.name}`}
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: `Hapus mapel ${sub.name}?`,
                                  message:
                                    'Seluruh Master TP dan nilai pada mata pelajaran ini akan ikut dihapus.',
                                  onConfirm: async () => {
                                    await deleteSubject(sub.id);
                                    setConfirmState((s) => ({ ...s, open: false }));
                                  },
                                })
                              }
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                              aria-label={`Hapus ${sub.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SCHOOL PROFILE & ACADEMIC YEARS */}
      {subTab === 'school' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-600" />
              Identitas Sekolah &amp; Guru
            </h3>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Sekolah
              </label>
              <input
                type="text"
                required
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Guru
                </label>
                <input
                  type="text"
                  required
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Jabatan
                </label>
                <input
                  type="text"
                  required
                  value={teacherRole}
                  onChange={(e) => setTeacherRole(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  NPSN (Opsional)
                </label>
                <input
                  type="text"
                  value={npsn}
                  onChange={(e) => setNpsn(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Alamat Sekolah (Opsional)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {profileSavedMsg && (
              <p className="text-xs font-medium text-emerald-700">{profileSavedMsg}</p>
            )}

            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              Simpan Identitas Sekolah
            </button>
          </form>

          <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-violet-600" />
              Tahun Ajaran &amp; Semester
            </h3>

            <form onSubmit={handleAddYear} className="flex items-center gap-2">
              <input
                type="text"
                value={newYearLabel}
                onChange={(e) => setNewYearLabel(e.target.value)}
                placeholder="Tambah Tahun Ajaran (misal 2027/2028)"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Tambah
              </button>
            </form>

            <div className="space-y-2.5">
              {academicYears.map((yr) => {
                const yrSems = semesters.filter((s) => s.academicYearId === yr.id);
                const isYearActive = yr.id === activeAcademicYearId;
                return (
                  <div
                    key={yr.id}
                    className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                      isYearActive ? 'border-violet-300 bg-violet-50/40' : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Tahun Ajaran {yr.label}
                      </p>
                      <p className="text-xs text-slate-500">
                        Pilih semester untuk mengaktifkan periode kerja
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {yrSems.map((sem) => {
                        const active = isYearActive && sem.id === activeSemesterId;
                        return (
                          <button
                            key={sem.id}
                            type="button"
                            onClick={() => setCurrentAcademicYearAndSemester(yr.id, sem.id)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-violet-600 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {sem.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add/Edit Class */}
      {classFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveClass}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingClassId ? 'Edit Kelas' : 'Tambah Kelas Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setClassFormOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Kelas
              </label>
              <input
                type="text"
                required
                value={classNameInput}
                onChange={(e) => setClassNameInput(e.target.value)}
                placeholder="Contoh: Kelas 4A"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tingkat Kelas (SD)
              </label>
              <select
                value={gradeLevelInput}
                onChange={(e) => setGradeLevelInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {['1', '2', '3', '4', '5', '6'].map((lvl) => (
                  <option key={lvl} value={lvl}>
                    Kelas {lvl} SD
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClassFormOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
              >
                Simpan Kelas
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add/Edit Student */}
      {studentFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveStudent}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingStudentId ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setStudentFormOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {stuError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {stuError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                NISN (Disimpan sebagai teks)
              </label>
              <input
                type="text"
                required
                value={stuNisn}
                onChange={(e) => setStuNisn(e.target.value)}
                placeholder="Contoh: 0154892310"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nomor Induk Siswa / NIS (Opsional)
              </label>
              <input
                type="text"
                value={stuNis}
                onChange={(e) => setStuNis(e.target.value)}
                placeholder="Contoh: 2023041"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Lengkap Siswa
              </label>
              <input
                type="text"
                required
                value={stuName}
                onChange={(e) => setStuName(e.target.value)}
                placeholder="Nama lengkap sesuai rapor"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStudentFormOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Simpan Siswa
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
};
