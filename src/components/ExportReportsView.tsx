import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { AppBackupData } from '../types';
import { analyzeClassTpSummary, analyzeStudentGrades } from '../utils/calculations';
import {
  downloadAnalysisReportExcel,
  downloadERaporExcel,
  downloadMasterTpExcel,
} from '../utils/excel';
import { ConfirmDialog } from './ConfirmDialog';

export const ExportReportsView: React.FC = () => {
  const {
    schoolProfile,
    academicYears,
    semesters,
    classes,
    students,
    subjects,
    masterTps,
    tpScores,
    additionalScores,
    reportDescriptions,
    activeAcademicYearId,
    activeSemesterId,
    activeClassId,
    activeSubjectId,
    setActiveClassId,
    setActiveSubjectId,
    getWeightConfig,
    createBackupJson,
    restoreFromBackupJson,
  } = useAppData();

  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = useState<AppBackupData | null>(null);
  const [backupNotice, setBackupNotice] = useState('');
  const [backupError, setBackupError] = useState('');

  const activeAcademicYear = useMemo(
    () => academicYears.find((y) => y.id === activeAcademicYearId),
    [academicYears, activeAcademicYearId]
  );
  const activeSemester = useMemo(
    () => semesters.find((s) => s.id === activeSemesterId),
    [semesters, activeSemesterId]
  );
  const classesInYear = useMemo(
    () => classes.filter((c) => c.academicYearId === activeAcademicYearId),
    [classes, activeAcademicYearId]
  );
  const activeClass = useMemo(
    () => classesInYear.find((c) => c.id === activeClassId),
    [classesInYear, activeClassId]
  );
  const subjectsInClass = useMemo(
    () => subjects.filter((s) => s.classId === activeClassId),
    [subjects, activeClassId]
  );
  const activeSubject = useMemo(
    () => subjectsInClass.find((s) => s.id === activeSubjectId),
    [subjectsInClass, activeSubjectId]
  );
  const classStudents = useMemo(
    () => students.filter((s) => s.classId === activeClassId),
    [students, activeClassId]
  );
  const activeTps = useMemo(
    () =>
      masterTps
        .filter(
          (t) =>
            t.classId === activeClassId &&
            t.subjectId === activeSubjectId &&
            t.semesterId === activeSemesterId
        )
        .sort((a, b) => a.order - b.order),
    [masterTps, activeClassId, activeSubjectId, activeSemesterId]
  );

  const weightConfig = useMemo(
    () => getWeightConfig(activeSubjectId, activeSemesterId),
    [getWeightConfig, activeSubjectId, activeSemesterId]
  );

  const results = useMemo(() => {
    return classStudents.map((stu) => {
      const add = additionalScores.find(
        (a) =>
          a.studentId === stu.id &&
          a.subjectId === activeSubjectId &&
          a.semesterId === activeSemesterId
      );
      const descOverride = reportDescriptions.find(
        (d) =>
          d.studentId === stu.id &&
          d.subjectId === activeSubjectId &&
          d.semesterId === activeSemesterId
      );
      return analyzeStudentGrades({
        student: stu,
        tps: activeTps,
        tpScores,
        additionalScore: add,
        weightConfig,
        descriptionOverride: descOverride,
      });
    });
  }, [
    classStudents,
    activeTps,
    tpScores,
    additionalScores,
    reportDescriptions,
    activeSubjectId,
    activeSemesterId,
    weightConfig,
  ]);

  const classSummary = useMemo(
    () =>
      analyzeClassTpSummary({
        tps: activeTps,
        students: classStudents,
        tpScores,
      }),
    [activeTps, classStudents, tpScores]
  );

  const handleDownloadBackupJson = async () => {
    const data = await createBackupJson();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `Backup_ENILAI_TP_${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('Backup database JSON berhasil diunduh.');
    setTimeout(() => setBackupNotice(''), 3500);
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AppBackupData;
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.students)) {
        throw new Error('Struktur file backup JSON tidak sesuai format E-NILAI TP.');
      }
      setPendingRestore(parsed);
    } catch (err) {
      setBackupError(
        err instanceof Error ? err.message : 'File backup JSON tidak valid.'
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    try {
      await restoreFromBackupJson(pendingRestore);
      setPendingRestore(null);
      setBackupNotice('Seluruh data berhasil dipulihkan dari file backup JSON.');
      setTimeout(() => setBackupNotice(''), 4000);
    } catch (err) {
      setPendingRestore(null);
      setBackupError(err instanceof Error ? err.message : 'Gagal memulihkan backup.');
    }
  };

  const canExport = Boolean(activeClass && activeSubject && classStudents.length > 0);

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Kelas</label>
            <select
              aria-label="Pilih Kelas"
              value={activeClassId}
              onChange={(e) => setActiveClassId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800"
            >
              {classesInYear.length === 0 && <option value="">Belum ada kelas</option>}
              {classesInYear.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Mata Pelajaran
            </label>
            <select
              aria-label="Pilih Mata Pelajaran"
              value={activeSubjectId}
              onChange={(e) => setActiveSubjectId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800"
            >
              {subjectsInClass.length === 0 && <option value="">Belum ada mapel</option>}
              {subjectsInClass.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2 Primary Export Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Laporan Analisis Nilai */}
        <div className="rounded-2xl bg-white border border-slate-200 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  1. Laporan Analisis Nilai (.xlsx)
                </h2>
                <p className="text-xs text-slate-500">
                  Rekap lengkap nilai per TP, STS, Proyek, SAS, Nilai Rapor, serta deskripsi capaian
                </p>
              </div>
            </div>
            <ul className="text-xs text-slate-600 space-y-1 pt-2 pl-1">
              <li>• Sheet 1: Identitas siswa, NISN, semua nilai TP, STS, Proyek, SAS, Nilai Rapor, TP tertinggi/terendah &amp; deskripsi</li>
              <li>• Sheet 2: Ringkasan analisis ketercapaian per TP tingkat kelas</li>
            </ul>
          </div>

          <button
            type="button"
            disabled={!canExport}
            onClick={() =>
              activeClass &&
              activeSubject &&
              downloadAnalysisReportExcel({
                school: schoolProfile,
                academicYearLabel: activeAcademicYear?.label ?? '',
                semesterName: activeSemester?.name ?? '',
                classroom: activeClass,
                subject: activeSubject,
                tps: activeTps,
                results,
                classSummary,
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            <Download className="h-4 w-4" />
            Unduh Laporan Analisis Nilai (.xlsx)
          </button>
        </div>

        {/* Card 2: Format Impor e-Rapor */}
        <div className="rounded-2xl bg-white border border-slate-200 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  2. Format Impor e-Rapor (.xlsx)
                </h2>
                <p className="text-xs text-slate-500">
                  Struktur kolom siap impor e-Rapor dengan penanda otomatis kode T dan R per TP
                </p>
              </div>
            </div>
            <ul className="text-xs text-slate-600 space-y-1 pt-2 pl-1">
              <li>• Kolom berurutan: NO, NISN (teks), NAMA SISWA, NILAI RAPOR (angka), dan Kode TP</li>
              <li>• Kode T = TP optimal tertinggi, Kode R = TP perlu peningkatan terendah</li>
            </ul>
          </div>

          <button
            type="button"
            disabled={!canExport}
            onClick={() =>
              activeClass &&
              activeSubject &&
              downloadERaporExcel({
                classroom: activeClass,
                subject: activeSubject,
                tps: activeTps,
                results,
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
          >
            <Download className="h-4 w-4" />
            Unduh Format Impor e-Rapor (.xlsx)
          </button>
        </div>
      </section>

      {/* Card 3: Ekspor Daftar Master TP (Per Mapel atau Semua Mapel Multi-Sheet) */}
      <section className="rounded-2xl bg-white border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              3. Daftar Master Tujuan Pembelajaran (.xlsx)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh daftar TP untuk mata pelajaran yang dipilih atau gabungkan seluruh mata pelajaran di {activeClass?.name ?? 'kelas aktif'} ke dalam 1 file Excel dengan sheet terpisah per mapel.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!activeClass || !activeSubject || activeTps.length === 0}
            onClick={() =>
              activeClass &&
              activeSubject &&
              downloadMasterTpExcel({
                school: schoolProfile,
                academicYearLabel: activeAcademicYear?.label ?? '',
                semesterName: activeSemester?.name ?? '',
                semesterId: activeSemesterId,
                classroom: activeClass,
                subjectsToExport: [activeSubject],
                allTps: masterTps,
                mode: 'single',
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-violet-600" />
            Unduh TP Mapel Ini (.xlsx)
          </button>

          <button
            type="button"
            disabled={
              !activeClass ||
              subjectsInClass.length === 0 ||
              !masterTps.some(
                (t) => t.classId === activeClassId && t.semesterId === activeSemesterId
              )
            }
            onClick={() =>
              activeClass &&
              downloadMasterTpExcel({
                school: schoolProfile,
                academicYearLabel: activeAcademicYear?.label ?? '',
                semesterName: activeSemester?.name ?? '',
                semesterId: activeSemesterId,
                classroom: activeClass,
                subjectsToExport: subjectsInClass,
                allTps: masterTps,
                mode: 'all',
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Unduh TP Semua Mapel (Multi-Sheet)
          </button>
        </div>
      </section>

      {/* Live Preview Table Format e-Rapor */}
      {canExport && (
        <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Pratinjau Format Impor e-Rapor — {activeSubject?.name} ({activeClass?.name})
              </h3>
              <p className="text-xs text-slate-500">
                T = TP dicapai sangat optimal · R = TP perlu peningkatan · Kosong = TP lainnya
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 w-12">NO</th>
                  <th className="px-3 py-2.5 w-36">NISN</th>
                  <th className="px-3 py-2.5 min-w-[200px]">NAMA SISWA</th>
                  <th className="px-3 py-2.5 text-center w-28">NILAI RAPOR</th>
                  {activeTps.map((tp) => (
                    <th key={tp.id} className="px-3 py-2.5 text-center w-20 font-mono">
                      {tp.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((res, idx) => (
                  <tr key={res.student.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 tabular-nums text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-2 font-mono text-slate-700">{res.student.nisn}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{res.student.name}</td>
                    <td className="px-3 py-2 text-center font-bold tabular-nums text-violet-700">
                      {res.reportScore !== null ? res.reportScore : '-'}
                    </td>
                    {activeTps.map((tp) => {
                      const code = res.eraporCodes[tp.id] ?? '';
                      return (
                        <td
                          key={tp.id}
                          className={`px-3 py-2 text-center font-bold font-mono ${
                            code === 'T'
                              ? 'text-emerald-700 bg-emerald-50/50'
                              : code === 'R'
                              ? 'text-amber-700 bg-amber-50/50'
                              : 'text-slate-300'
                          }`}
                        >
                          {code}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Backup & Restore JSON */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <DatabaseBackup className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Backup &amp; Restore Database Lokal (JSON)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Cadangkan seluruh data sekolah, kelas, siswa, Master TP, nilai, dan deskripsi ke file JSON untuk berpindah perangkat atau arsip aman.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadBackupJson}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-indigo-600" />
              Backup Data (JSON)
            </button>
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Restore dari JSON
            </button>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleSelectRestoreFile}
              className="hidden"
            />
          </div>
        </div>

        {backupNotice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            {backupNotice}
          </div>
        )}

        {backupError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-medium text-rose-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {backupError}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        title="Pulihkan Data dari Backup JSON?"
        message="Memulihkan backup akan mengganti seluruh data yang saat ini tersimpan di browser dengan isi file backup JSON. Pastikan Anda sudah mencadangkan data terbaru jika diperlukan."
        confirmLabel="Ya, Pulihkan Data"
        danger={false}
        onConfirm={handleConfirmRestore}
        onCancel={() => setPendingRestore(null)}
      />
    </div>
  );
};
