import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  CheckCircle2,
  Edit2,
  RotateCcw,
  Search,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppData } from '../context/AppDataContext';
import type { StudentAnalysisResult } from '../types';
import { analyzeClassTpSummary, analyzeStudentGrades } from '../utils/calculations';

export const GradeAnalysisView: React.FC = () => {
  const {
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
    saveReportDescription,
  } = useAppData();

  const [searchQuery, setSearchQuery] = useState('');
  const [editingResult, setEditingResult] = useState<StudentAnalysisResult | null>(null);
  const [highestDraft, setHighestDraft] = useState('');
  const [lowestDraft, setLowestDraft] = useState('');
  const [saveNotice, setSaveNotice] = useState('');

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

  const studentResults = useMemo(() => {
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

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return studentResults;
    return studentResults.filter(
      (r) =>
        r.student.name.toLowerCase().includes(q) ||
        r.student.nisn.toLowerCase().includes(q)
    );
  }, [studentResults, searchQuery]);

  const classSummary = useMemo(
    () =>
      analyzeClassTpSummary({
        tps: activeTps,
        students: classStudents,
        tpScores,
      }),
    [activeTps, classStudents, tpScores]
  );

  const chartData = useMemo(
    () =>
      classSummary.map((item) => ({
        name: item.tp.code,
        Optimal: item.optimalCount,
        PerluPeningkatan: item.needsSupportCount,
        RataRata: item.average ?? 0,
      })),
    [classSummary]
  );

  const openEditDescription = (res: StudentAnalysisResult) => {
    setEditingResult(res);
    setHighestDraft(res.finalHighestDesc);
    setLowestDraft(res.finalLowestDesc);
  };

  const handleSaveEditedDescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingResult || !activeSubject) return;
    const hTrim = highestDraft.trim();
    const lTrim = lowestDraft.trim();
    await saveReportDescription(
      editingResult.student.id,
      activeSubject.id,
      activeSemesterId,
      hTrim === editingResult.autoHighestDesc ? null : hTrim,
      lTrim === editingResult.autoLowestDesc ? null : lTrim
    );
    setEditingResult(null);
    setSaveNotice(`Deskripsi rapor untuk ${editingResult.student.name} berhasil disimpan.`);
    setTimeout(() => setSaveNotice(''), 3500);
  };

  const handleResetToAuto = async (res: StudentAnalysisResult) => {
    if (!activeSubject) return;
    await saveReportDescription(
      res.student.id,
      activeSubject.id,
      activeSemesterId,
      null,
      null
    );
    setSaveNotice(`Deskripsi ${res.student.name} dikembalikan ke hasil otomatis.`);
    setTimeout(() => setSaveNotice(''), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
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

        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama siswa atau NISN..."
            className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:border-blue-500 focus:bg-white focus:outline-none w-56"
          />
        </div>
      </div>

      {saveNotice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          {saveNotice}
        </div>
      )}

      {!activeClass || !activeSubject || activeTps.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-10 text-center">
          <BarChart3 className="h-10 w-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-800">
            Data Kelas, Mata Pelajaran, atau Master TP belum tersedia
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Pastikan kelas, siswa, mapel, Master TP, dan nilai sumatif TP telah diisi untuk melihat analisis ketercapaian TP.
          </p>
        </div>
      ) : (
        <>
          {/* Analisis Tingkat Kelas */}
          <section className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
              <h2 className="text-base font-semibold text-slate-900 mb-1">
                Analisis Ketercapaian TP Tingkat Kelas
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Hanya menggunakan nilai Sumatif TP (STS, Proyek, dan SAS tidak memengaruhi TP tertinggi/terendah)
              </p>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 w-20">Kode</th>
                      <th className="px-3 py-2.5">Tujuan Pembelajaran</th>
                      <th className="px-3 py-2.5 text-center w-20">Rata-rata</th>
                      <th className="px-3 py-2.5 text-center w-24">Min / Max</th>
                      <th className="px-3 py-2.5 text-center w-28">Status Kelas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classSummary.map((item) => (
                      <tr key={item.tp.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-mono font-semibold text-emerald-700">
                          {item.tp.code}
                        </td>
                        <td className="px-3 py-2.5 text-slate-800">{item.tp.deskripsi}</td>
                        <td className="px-3 py-2.5 text-center font-semibold tabular-nums">
                          {item.average !== null ? item.average : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-center tabular-nums text-slate-600">
                          {item.min !== null && item.max !== null
                            ? `${item.min} / ${item.max}`
                            : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {item.average === null ? (
                            <span className="text-slate-400">Belum dinilai</span>
                          ) : item.average >= 75 ? (
                            <span className="font-semibold text-emerald-700">Dikuasai</span>
                          ) : (
                            <span className="font-semibold text-amber-700">
                              Perlu Penguatan
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 flex flex-col">
              <h3 className="text-base font-semibold text-slate-900 mb-1">
                Distribusi Siswa per TP
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Optimal (&ge;75) dibanding Perlu Peningkatan (&lt;75)
              </p>
              <div className="h-[240px] w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 5, right: 10, left: -16, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="Optimal" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="PerluPeningkatan"
                      name="Perlu Peningkatan"
                      fill="#F59E0B"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Analisis per Siswa & Deskripsi Rapor */}
          <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Analisis Ketercapaian TP &amp; Deskripsi Rapor per Siswa
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Jika terdapat nilai tertinggi atau terendah yang sama, seluruh TP terkait ditampilkan dan digabung ke deskripsi. Anda dapat mengedit deskripsi tiap siswa.
                </p>
              </div>
            </div>

            {filteredResults.length === 0 ? (
              <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                <p className="text-sm text-slate-600">Tidak ada siswa yang ditampilkan.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredResults.map((res, idx) => (
                  <div
                    key={res.student.id}
                    className="rounded-2xl border border-slate-200 p-4 sm:p-5 bg-white hover:border-slate-300 transition-colors space-y-3"
                  >
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-slate-700 tabular-nums">
                          {idx + 1}
                        </span>
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            {res.student.name}
                          </h3>
                          <p className="text-xs text-slate-500 font-mono">
                            NISN: {res.student.nisn} · Rata-rata TP:{' '}
                            <span className="font-semibold text-slate-700">
                              {res.tpAverage ?? '-'}
                            </span>{' '}
                            · Nilai Rapor:{' '}
                            <span className="font-semibold text-violet-700">
                              {res.reportScore !== null ? res.reportScore : 'Belum Lengkap'}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {activeTps.map((tp) => {
                          const score = res.tpScoresMap[tp.id];
                          const code = res.eraporCodes[tp.id];
                          return (
                            <span
                              key={tp.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-mono"
                              title={tp.deskripsi}
                            >
                              <span className="text-slate-600">{tp.code}:</span>
                              <span className="font-semibold text-slate-900">
                                {score !== null ? score : '-'}
                              </span>
                              {code && (
                                <span
                                  className={`font-bold ${
                                    code === 'T' ? 'text-emerald-600' : 'text-amber-600'
                                  }`}
                                >
                                  ({code})
                                </span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {res.analysisStatus === 'belum_lengkap' ? (
                      <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                        <span>
                          Data nilai sumatif TP belum lengkap (minimal 2 TP terisi untuk membandingkan capaian tertinggi &amp; terendah). TP kosong tidak dianggap bernilai nol.
                        </span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-xl bg-emerald-50/50 border border-emerald-200/70 p-3.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                              <Award className="h-3.5 w-3.5" />
                              TP Tertinggi ({res.highestTps.map((t) => t.tp.code).join(', ')} · Nilai{' '}
                              {res.highestScore})
                            </span>
                            {res.isHighestEdited && (
                              <span className="text-[11px] font-medium text-blue-700">
                                Diedit Guru
                              </span>
                            )}
                          </div>
                          <p className="text-xs leading-relaxed text-slate-800">
                            {res.finalHighestDesc}
                          </p>
                        </div>

                        <div className="rounded-xl bg-amber-50/50 border border-amber-200/70 p-3.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                              <TrendingDown className="h-3.5 w-3.5" />
                              TP Terendah ({res.lowestTps.map((t) => t.tp.code).join(', ')} · Nilai{' '}
                              {res.lowestScore})
                            </span>
                            {res.isLowestEdited && (
                              <span className="text-[11px] font-medium text-blue-700">
                                Diedit Guru
                              </span>
                            )}
                          </div>
                          <p className="text-xs leading-relaxed text-slate-800">
                            {res.finalLowestDesc}
                          </p>
                        </div>
                      </div>
                    )}

                    {res.analysisStatus === 'lengkap' && (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        {(res.isHighestEdited || res.isLowestEdited) && (
                          <button
                            type="button"
                            onClick={() => handleResetToAuto(res)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Kembalikan Otomatis
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditDescription(res)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit2 className="h-3.5 w-3.5 text-pink-600" />
                          Edit Deskripsi
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Edit Description Modal */}
      {editingResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEditedDescription}
            className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Edit Deskripsi Rapor — {editingResult.student.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Sesuaikan kalimat deskripsi jika diperlukan tanpa mengubah Master TP.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingResult(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-emerald-800">
                  Deskripsi 1: Ketercapaian Tertinggi
                </label>
                <button
                  type="button"
                  onClick={() => setHighestDraft(editingResult.autoHighestDesc)}
                  className="text-[11px] font-medium text-blue-600 hover:underline"
                >
                  Reset ke otomatis
                </button>
              </div>
              <textarea
                rows={3}
                required
                value={highestDraft}
                onChange={(e) => setHighestDraft(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-amber-800">
                  Deskripsi 2: Perlu Peningkatan
                </label>
                <button
                  type="button"
                  onClick={() => setLowestDraft(editingResult.autoLowestDesc)}
                  className="text-[11px] font-medium text-blue-600 hover:underline"
                >
                  Reset ke otomatis
                </button>
              </div>
              <textarea
                rows={3}
                required
                value={lowestDraft}
                onChange={(e) => setLowestDraft(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingResult(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-pink-600 px-4 py-2 text-xs font-semibold text-white hover:bg-pink-700"
              >
                Simpan Deskripsi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
