import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardEdit,
  Download,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { RoundingMode } from '../types';
import { analyzeStudentGrades } from '../utils/calculations';
import {
  downloadGradeTemplate,
  parseGradeImportFile,
  type GradeImportPreview,
} from '../utils/excel';

type FilterMode = 'all' | 'incomplete' | 'complete';

export const GradeInputView: React.FC = () => {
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
    setActiveMenu,
    upsertTpScore,
    upsertTpScoresBulk,
    upsertAdditionalScore,
    upsertAdditionalScoresBulk,
    getWeightConfig,
    saveWeightConfig,
  } = useAppData();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [weightPanelOpen, setWeightPanelOpen] = useState(false);
  const [validationAlert, setValidationAlert] = useState('');

  // Excel import state
  const gradeFileInputRef = useRef<HTMLInputElement | null>(null);
  const [importPreview, setImportPreview] = useState<GradeImportPreview | null>(null);
  const [importFeedback, setImportFeedback] = useState('');

  // Weight form local state
  const currentWeightConfig = useMemo(
    () => getWeightConfig(activeSubjectId, activeSemesterId),
    [getWeightConfig, activeSubjectId, activeSemesterId]
  );
  const [tpW, setTpW] = useState(currentWeightConfig.tpWeight);
  const [stsW, setStsW] = useState(currentWeightConfig.stsWeight);
  const [proyekW, setProyekW] = useState(currentWeightConfig.proyekWeight);
  const [sasW, setSasW] = useState(currentWeightConfig.sasWeight);
  const [roundingMode, setRoundingMode] = useState<RoundingMode>(
    currentWeightConfig.roundingMode
  );
  const [weightMsg, setWeightMsg] = useState('');

  useEffect(() => {
    setTpW(currentWeightConfig.tpWeight);
    setStsW(currentWeightConfig.stsWeight);
    setProyekW(currentWeightConfig.proyekWeight);
    setSasW(currentWeightConfig.sasWeight);
    setRoundingMode(currentWeightConfig.roundingMode);
  }, [currentWeightConfig]);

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

  const analyzedRows = useMemo(() => {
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
        weightConfig: currentWeightConfig,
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
    currentWeightConfig,
  ]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analyzedRows.filter((row) => {
      const matchQuery = q
        ? row.student.name.toLowerCase().includes(q) ||
          row.student.nisn.toLowerCase().includes(q)
        : true;
      if (!matchQuery) return false;
      if (filterMode === 'incomplete') return row.reportStatus === 'belum_lengkap';
      if (filterMode === 'complete') return row.reportStatus === 'lengkap';
      return true;
    });
  }, [analyzedRows, searchQuery, filterMode]);

  // Column keys for keyboard navigation and paste
  const columnKeys = useMemo(() => {
    return [...activeTps.map((t) => `tp:${t.id}`), 'add:sts', 'add:proyek', 'add:sas'];
  }, [activeTps]);

  const cellRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const setCellRef = (rowIdx: number, colIdx: number) => (el: HTMLInputElement | null) => {
    const key = `${rowIdx}_${colIdx}`;
    if (el) cellRefs.current.set(key, el);
    else cellRefs.current.delete(key);
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number
  ) => {
    let nextRow = rowIdx;
    let nextCol = colIdx;

    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      nextRow = Math.min(filteredRows.length - 1, rowIdx + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nextRow = Math.max(0, rowIdx - 1);
    } else if (e.key === 'ArrowRight') {
      const input = e.currentTarget;
      if (input.selectionStart === input.value.length) {
        nextCol = Math.min(columnKeys.length - 1, colIdx + 1);
      } else {
        return;
      }
    } else if (e.key === 'ArrowLeft') {
      const input = e.currentTarget;
      if (input.selectionStart === 0) {
        nextCol = Math.max(0, colIdx - 1);
      } else {
        return;
      }
    } else {
      return;
    }

    const target = cellRefs.current.get(`${nextRow}_${nextCol}`);
    if (target) {
      target.focus();
      target.select();
    }
  };

  const parseInputVal = (raw: string): { valid: boolean; value: number | null } => {
    const trimmed = raw.trim().replace(',', '.');
    if (trimmed === '') return { valid: true, value: null };
    const num = Number(trimmed);
    if (Number.isNaN(num) || num < 0 || num > 100) {
      return { valid: false, value: null };
    }
    return { valid: true, value: Math.round(num * 100) / 100 };
  };

  const handleSingleCellChange = async (
    studentId: string,
    colKey: string,
    rawValue: string
  ) => {
    if (!activeClass || !activeSubject) return;
    const parsed = parseInputVal(rawValue);
    if (!parsed.valid) {
      setValidationAlert('Nilai harus berupa angka 0 sampai 100.');
      setTimeout(() => setValidationAlert(''), 3000);
      return;
    }
    setValidationAlert('');

    if (colKey.startsWith('tp:')) {
      const tpId = colKey.slice(3);
      await upsertTpScore(studentId, tpId, parsed.value, activeSubject.id, activeClass.id);
    } else if (colKey === 'add:sts') {
      await upsertAdditionalScore(studentId, activeSubject.id, activeClass.id, {
        sts: parsed.value,
      });
    } else if (colKey === 'add:proyek') {
      await upsertAdditionalScore(studentId, activeSubject.id, activeClass.id, {
        proyek: parsed.value,
      });
    } else if (colKey === 'add:sas') {
      await upsertAdditionalScore(studentId, activeSubject.id, activeClass.id, {
        sas: parsed.value,
      });
    }
  };

  const handlePaste = async (
    e: React.ClipboardEvent<HTMLInputElement>,
    startRowIdx: number,
    startColIdx: number
  ) => {
    if (!activeClass || !activeSubject) return;
    const text = e.clipboardData.getData('text/plain');
    if (!text.includes('\t') && !text.includes('\n')) return; // single value normal paste

    e.preventDefault();
    const lines = text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n');
    // Remove trailing empty line common from Excel copy
    if (lines.length > 1 && lines[lines.length - 1] === '') {
      lines.pop();
    }

    const tpBulk: Array<{
      studentId: string;
      tpId: string;
      score: number | null;
      subjectId: string;
      classId: string;
    }> = [];
    const addMap = new Map<
      string,
      {
        studentId: string;
        subjectId: string;
        classId: string;
        sts: number | null;
        proyek: number | null;
        sas: number | null;
      }
    >();

    let invalidCount = 0;

    lines.forEach((line, rOffset) => {
      const targetRowIdx = startRowIdx + rOffset;
      if (targetRowIdx >= filteredRows.length) return;
      const rowData = filteredRows[targetRowIdx];
      const cells = line.split('\t');

      cells.forEach((cellText, cOffset) => {
        const targetColIdx = startColIdx + cOffset;
        if (targetColIdx >= columnKeys.length) return;
        const colKey = columnKeys[targetColIdx];
        const parsed = parseInputVal(cellText);
        if (!parsed.valid) {
          invalidCount++;
          return;
        }

        if (colKey.startsWith('tp:')) {
          tpBulk.push({
            studentId: rowData.student.id,
            tpId: colKey.slice(3),
            score: parsed.value,
            subjectId: activeSubject.id,
            classId: activeClass.id,
          });
        } else {
          const existingAdd =
            addMap.get(rowData.student.id) ?? {
              studentId: rowData.student.id,
              subjectId: activeSubject.id,
              classId: activeClass.id,
              sts: rowData.sts,
              proyek: rowData.proyek,
              sas: rowData.sas,
            };
          if (colKey === 'add:sts') existingAdd.sts = parsed.value;
          if (colKey === 'add:proyek') existingAdd.proyek = parsed.value;
          if (colKey === 'add:sas') existingAdd.sas = parsed.value;
          addMap.set(rowData.student.id, existingAdd);
        }
      });
    });

    if (tpBulk.length > 0) {
      await upsertTpScoresBulk(
        tpBulk,
        `Tempel (copy-paste) ${tpBulk.length} nilai TP pada ${activeSubject.name}`
      );
    }
    if (addMap.size > 0) {
      await upsertAdditionalScoresBulk(
        Array.from(addMap.values()),
        `Tempel nilai tambahan pada ${activeSubject.name}`
      );
    }
    if (invalidCount > 0) {
      setValidationAlert(
        `${invalidCount} sel yang ditempel dilewati karena di luar rentang 0–100.`
      );
      setTimeout(() => setValidationAlert(''), 4000);
    }
  };

  const handleSaveWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    const sum = tpW + stsW + proyekW + sasW;
    if (sum !== 100) {
      setWeightMsg(`Total bobot harus 100% (saat ini ${sum}%).`);
      return;
    }
    await saveWeightConfig(activeSubject.id, activeSemesterId, {
      tpWeight: tpW,
      stsWeight: stsW,
      proyekWeight: proyekW,
      sasWeight: sasW,
      roundingMode,
    });
    setWeightMsg('Pengaturan bobot & pembulatan berhasil disimpan.');
    setTimeout(() => setWeightMsg(''), 3000);
  };

  const handleGradeFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeClass || !activeSubject) return;

    const preview = await parseGradeImportFile({
      file,
      classroom: activeClass,
      subject: activeSubject,
      semesterId: activeSemesterId,
      students: classStudents,
      tps: activeTps,
      existingTpScores: tpScores,
      existingAddScores: additionalScores,
    });
    setImportPreview(preview);
    setImportFeedback('');
  };

  const handleConfirmGradeImport = async () => {
    if (!importPreview || !activeClass || !activeSubject) return;
    if (importPreview.tpChanges.length > 0) {
      await upsertTpScoresBulk(
        importPreview.tpChanges.map((c) => ({
          studentId: c.studentId,
          tpId: c.tpId,
          score: c.newScore,
          subjectId: activeSubject.id,
          classId: activeClass.id,
        })),
        `Impor ${importPreview.tpChanges.length} nilai TP dari Excel (${activeSubject.name})`
      );
    }
    if (importPreview.addChanges.length > 0) {
      await upsertAdditionalScoresBulk(
        importPreview.addChanges.map((c) => ({
          studentId: c.studentId,
          subjectId: activeSubject.id,
          classId: activeClass.id,
          sts: c.sts,
          proyek: c.proyek,
          sas: c.sas,
        })),
        `Impor ${importPreview.addChanges.length} baris nilai tambahan dari Excel`
      );
    }
    const totalApplied = importPreview.tpChanges.length + importPreview.addChanges.length;
    setImportPreview(null);
    setImportFeedback(`Berhasil menerapkan ${totalApplied} pembaruan nilai dari file Excel.`);
    setTimeout(() => setImportFeedback(''), 5000);
  };

  const totalWeightInput = tpW + stsW + proyekW + sasW;

  return (
    <div className="space-y-5">
      {/* Top Filter & Actions Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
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

          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari siswa..."
              className="pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:border-blue-500 focus:bg-white focus:outline-none w-44"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                filterMode === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Semua ({analyzedRows.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('incomplete')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                filterMode === 'incomplete'
                  ? 'bg-white text-amber-700 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Belum Lengkap
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('complete')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                filterMode === 'complete'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Lengkap
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!activeClass || !activeSubject}
            onClick={() => setWeightPanelOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-violet-600" />
            Bobot Nilai ({currentWeightConfig.tpWeight}/{currentWeightConfig.stsWeight}/
            {currentWeightConfig.proyekWeight}/{currentWeightConfig.sasWeight})
          </button>

          <button
            type="button"
            disabled={!activeClass || !activeSubject || classStudents.length === 0}
            onClick={() =>
              activeClass &&
              activeSubject &&
              downloadGradeTemplate({
                school: schoolProfile,
                academicYearLabel: activeAcademicYear?.label ?? '',
                semesterName: activeSemester?.name ?? '',
                semesterId: activeSemesterId,
                classroom: activeClass,
                subject: activeSubject,
                students: classStudents,
                tps: activeTps,
                tpScores,
                additionalScores,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-blue-600" />
            Unduh Template Nilai
          </button>

          <button
            type="button"
            disabled={!activeClass || !activeSubject || classStudents.length === 0}
            onClick={() => gradeFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Impor Nilai Excel
          </button>
          <input
            ref={gradeFileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleGradeFileUpload}
            className="hidden"
          />
        </div>
      </div>

      {/* Bobot & Pembulatan Drawer */}
      {weightPanelOpen && activeSubject && (
        <form
          onSubmit={handleSaveWeights}
          className="rounded-2xl bg-white border border-violet-200 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Pengaturan Bobot Nilai Rapor &amp; Pembulatan — {activeSubject.name}
              </h3>
              <p className="text-xs text-slate-500">
                Total bobot harus 100%. Nilai Rapor hanya dihitung jika komponen berbobot &gt; 0% telah diisi lengkap.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWeightPanelOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Rata-rata TP (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={tpW}
                onChange={(e) => setTpW(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">STS (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={stsW}
                onChange={(e) => setStsW(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Proyek (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={proyekW}
                onChange={(e) => setProyekW(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">SAS (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={sasW}
                onChange={(e) => setSasW(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pembulatan
              </label>
              <select
                value={roundingMode}
                onChange={(e) => setRoundingMode(e.target.value as RoundingMode)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
              >
                <option value="nearest">Bulatkan Terdekat</option>
                <option value="two_decimals">2 Desimal</option>
                <option value="ceil">Bulatkan ke Atas</option>
                <option value="floor">Bulatkan ke Bawah</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-medium">
              <span
                className={
                  totalWeightInput === 100 ? 'text-emerald-700' : 'text-rose-600 font-semibold'
                }
              >
                Total Bobot: {totalWeightInput}%
              </span>
              {weightMsg && <span className="ml-3 text-slate-700">{weightMsg}</span>}
            </div>
            <button
              type="submit"
              disabled={totalWeightInput !== 100}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
            >
              Simpan Pengaturan Bobot
            </button>
          </div>
        </form>
      )}

      {validationAlert && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-medium text-rose-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {validationAlert}
        </div>
      )}

      {importFeedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          {importFeedback}
        </div>
      )}

      {/* Excel Grade Import Preview */}
      {importPreview && (
        <div className="rounded-2xl bg-white border border-blue-300 p-5 space-y-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Pratinjau Impor Nilai Excel
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                Ditemukan {importPreview.tpChanges.length} pembaruan nilai TP dan{' '}
                {importPreview.addChanges.length} pembaruan nilai tambahan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setImportPreview(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {importPreview.warnings.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 space-y-1">
              {importPreview.warnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}

          {importPreview.errors.length > 0 && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 space-y-1">
              <p className="font-semibold">Kesalahan pada file Excel:</p>
              {importPreview.errors.slice(0, 8).map((err, i) => (
                <p key={i}>• {err}</p>
              ))}
            </div>
          )}

          {importPreview.overwriteCount > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs font-medium text-amber-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              Konfirmasi Diperlukan: Terdapat {importPreview.overwriteCount} nilai yang sudah tersimpan akan diganti dengan nilai dari file Excel.
            </div>
          )}

          {(importPreview.tpChanges.length > 0 || importPreview.addChanges.length > 0) && (
            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">NISN</th>
                    <th className="px-3 py-2">Nama Siswa</th>
                    <th className="px-3 py-2">Komponen</th>
                    <th className="px-3 py-2 text-right">Nilai Lama</th>
                    <th className="px-3 py-2 text-right">Nilai Baru</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importPreview.tpChanges.slice(0, 40).map((c, idx) => (
                    <tr key={`tp_${idx}`} className={c.isOverwrite ? 'bg-amber-50/40' : ''}>
                      <td className="px-3 py-1.5 font-mono">{c.nisn}</td>
                      <td className="px-3 py-1.5 font-medium">{c.studentName}</td>
                      <td className="px-3 py-1.5">{c.tpCode}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">
                        {c.oldScore ?? '-'}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums font-semibold text-slate-900">
                        {c.newScore ?? '(Kosong)'}
                      </td>
                    </tr>
                  ))}
                  {importPreview.addChanges.slice(0, 20).map((c, idx) => (
                    <tr key={`add_${idx}`} className={c.isOverwrite ? 'bg-amber-50/40' : ''}>
                      <td className="px-3 py-1.5 font-mono">{c.nisn}</td>
                      <td className="px-3 py-1.5 font-medium">{c.studentName}</td>
                      <td className="px-3 py-1.5">STS / Proyek / SAS</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">
                        {[c.oldSts ?? '-', c.oldProyek ?? '-', c.oldSas ?? '-'].join(' / ')}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums font-semibold text-slate-900">
                        {[c.sts ?? '-', c.proyek ?? '-', c.sas ?? '-'].join(' / ')}
                      </td>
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
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={
                importPreview.errors.length > 0 ||
                (importPreview.tpChanges.length === 0 && importPreview.addChanges.length === 0)
              }
              onClick={handleConfirmGradeImport}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {importPreview.overwriteCount > 0
                ? 'Konfirmasi & Timpa Nilai'
                : 'Simpan Nilai Impor'}
            </button>
          </div>
        </div>
      )}

      {/* Main Grade Table */}
      {!activeClass || !activeSubject ? (
        <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-10 text-center">
          <ClipboardEdit className="h-10 w-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-800">
            Pilih Kelas dan Mata Pelajaran terlebih dahulu
          </p>
          <button
            type="button"
            onClick={() => setActiveMenu('classes-students')}
            className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Kelola Kelas &amp; Mapel
          </button>
        </div>
      ) : classStudents.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">
            Belum ada siswa di {activeClass.name}
          </p>
          <button
            type="button"
            onClick={() => setActiveMenu('classes-students')}
            className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Tambah / Impor Siswa
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="text-xs text-slate-600">
              <strong>Tips Cepat:</strong> Gunakan tombol panah / Enter untuk berpindah sel, atau tempel (Ctrl+V) langsung kolom nilai dari Excel.
            </div>
            {activeTps.length === 0 && (
              <button
                type="button"
                onClick={() => setActiveMenu('master-tp')}
                className="text-xs font-semibold text-emerald-700 hover:underline whitespace-nowrap"
              >
                + Tambah Master TP untuk {activeSubject.name}
              </button>
            )}
          </div>

          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 w-10 sticky left-0 bg-slate-50 z-10">No</th>
                  <th className="px-3 py-3 w-48 sticky left-10 bg-slate-50 z-10 border-r border-slate-200">
                    Siswa
                  </th>
                  {activeTps.map((tp) => (
                    <th
                      key={tp.id}
                      title={tp.deskripsi}
                      className="px-2 py-3 min-w-[82px] text-center font-semibold text-emerald-800 bg-emerald-50/40"
                    >
                      <div>{tp.code}</div>
                      <div className="text-[10px] font-normal text-slate-500 truncate max-w-[78px] mx-auto">
                        {tp.bab || 'Sumatif'}
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-3 min-w-[84px] text-center bg-slate-100/70 font-semibold">
                    Rata TP
                  </th>
                  <th className="px-2 py-3 min-w-[76px] text-center bg-blue-50/40 font-semibold text-blue-800">
                    STS
                  </th>
                  <th className="px-2 py-3 min-w-[76px] text-center bg-blue-50/40 font-semibold text-blue-800">
                    Proyek
                  </th>
                  <th className="px-2 py-3 min-w-[76px] text-center bg-blue-50/40 font-semibold text-blue-800">
                    SAS
                  </th>
                  <th className="px-3 py-3 min-w-[100px] text-center bg-violet-50/60 font-semibold text-violet-900">
                    Nilai Rapor
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row, rIdx) => {
                  return (
                    <tr key={row.student.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2 text-slate-500 tabular-nums sticky left-0 bg-white">
                        {rIdx + 1}
                      </td>
                      <td className="px-3 py-2 sticky left-10 bg-white border-r border-slate-200">
                        <div className="font-medium text-slate-900 truncate max-w-[180px]">
                          {row.student.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {row.student.nisn}
                        </div>
                      </td>

                      {activeTps.map((tp, tpIdx) => {
                        const val = row.tpScoresMap[tp.id];
                        const isEmpty = val === null || val === undefined;
                        return (
                          <td key={tp.id} className="px-1.5 py-1.5 text-center">
                            <input
                              ref={setCellRef(rIdx, tpIdx)}
                              type="number"
                              min={0}
                              max={100}
                              step="any"
                              defaultValue={val ?? ''}
                              key={`${row.student.id}_${tp.id}_${val ?? 'empty'}`}
                              onBlur={(e) =>
                                handleSingleCellChange(
                                  row.student.id,
                                  `tp:${tp.id}`,
                                  e.target.value
                                )
                              }
                              onKeyDown={(e) => handleKeyDown(e, rIdx, tpIdx)}
                              onPaste={(e) => handlePaste(e, rIdx, tpIdx)}
                              placeholder="-"
                              aria-label={`${row.student.name} ${tp.code}`}
                              className={`w-16 text-center rounded-lg border px-1.5 py-1.5 text-xs tabular-nums focus:border-blue-500 focus:bg-white focus:outline-none ${
                                isEmpty
                                  ? 'border-amber-200 bg-amber-50/40 text-slate-700'
                                  : 'border-slate-200 bg-white text-slate-900 font-medium'
                              }`}
                            />
                          </td>
                        );
                      })}

                      <td className="px-3 py-2 text-center font-semibold tabular-nums bg-slate-50/60 text-slate-800">
                        {row.tpAverage !== null ? row.tpAverage : '-'}
                      </td>

                      {(['add:sts', 'add:proyek', 'add:sas'] as const).map((addKey, offset) => {
                        const colIdx = activeTps.length + offset;
                        const val =
                          addKey === 'add:sts'
                            ? row.sts
                            : addKey === 'add:proyek'
                            ? row.proyek
                            : row.sas;
                        const isRequired =
                          (addKey === 'add:sts' && currentWeightConfig.stsWeight > 0) ||
                          (addKey === 'add:proyek' && currentWeightConfig.proyekWeight > 0) ||
                          (addKey === 'add:sas' && currentWeightConfig.sasWeight > 0);
                        const isEmpty = val === null;
                        return (
                          <td key={addKey} className="px-1.5 py-1.5 text-center">
                            <input
                              ref={setCellRef(rIdx, colIdx)}
                              type="number"
                              min={0}
                              max={100}
                              step="any"
                              defaultValue={val ?? ''}
                              key={`${row.student.id}_${addKey}_${val ?? 'empty'}`}
                              onBlur={(e) =>
                                handleSingleCellChange(row.student.id, addKey, e.target.value)
                              }
                              onKeyDown={(e) => handleKeyDown(e, rIdx, colIdx)}
                              onPaste={(e) => handlePaste(e, rIdx, colIdx)}
                              placeholder="-"
                              aria-label={`${row.student.name} ${addKey}`}
                              className={`w-16 text-center rounded-lg border px-1.5 py-1.5 text-xs tabular-nums focus:border-blue-500 focus:bg-white focus:outline-none ${
                                isEmpty && isRequired
                                  ? 'border-amber-200 bg-amber-50/40 text-slate-700'
                                  : 'border-slate-200 bg-white text-slate-900 font-medium'
                              }`}
                            />
                          </td>
                        );
                      })}

                      <td
                        className="px-3 py-2 text-center bg-violet-50/30"
                        title={
                          row.missingComponents.length > 0
                            ? `Belum lengkap: ${row.missingComponents.join(', ')}`
                            : 'Semua komponen nilai lengkap'
                        }
                      >
                        {row.reportStatus === 'lengkap' && row.reportScore !== null ? (
                          <span className="font-bold text-sm tabular-nums text-violet-800">
                            {row.reportScore}
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-amber-700">
                            Belum Lengkap
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
