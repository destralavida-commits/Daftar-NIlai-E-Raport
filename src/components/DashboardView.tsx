import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CheckSquare,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Layers,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppData } from '../context/AppDataContext';
import { analyzeClassTpSummary } from '../utils/calculations';

export const DashboardView: React.FC = () => {
  const {
    schoolProfile,
    classes,
    students,
    subjects,
    masterTps,
    tpScores,
    additionalScores,
    activityLogs,
    activeAcademicYearId,
    activeSemesterId,
    activeClassId,
    activeSubjectId,
    setActiveMenu,
    setActiveClassId,
    setActiveSubjectId,
  } = useAppData();

  const classesInYear = useMemo(
    () => classes.filter((c) => c.academicYearId === activeAcademicYearId),
    [classes, activeAcademicYearId]
  );

  const classIdsInYear = useMemo(
    () => new Set(classesInYear.map((c) => c.id)),
    [classesInYear]
  );

  const studentsInYear = useMemo(
    () => students.filter((s) => classIdsInYear.has(s.classId)),
    [students, classIdsInYear]
  );

  const subjectsInYear = useMemo(
    () => subjects.filter((s) => classIdsInYear.has(s.classId)),
    [subjects, classIdsInYear]
  );

  const tpsInSemester = useMemo(
    () =>
      masterTps.filter(
        (t) =>
          t.semesterId === activeSemesterId &&
          t.academicYearId === activeAcademicYearId
      ),
    [masterTps, activeSemesterId, activeAcademicYearId]
  );

  const filledTpScoreCount = useMemo(
    () =>
      tpScores.filter(
        (s) =>
          s.semesterId === activeSemesterId &&
          s.academicYearId === activeAcademicYearId &&
          s.score !== null
      ).length,
    [tpScores, activeSemesterId, activeAcademicYearId]
  );

  const filledAddScoreCount = useMemo(() => {
    let count = 0;
    for (const a of additionalScores) {
      if (
        a.semesterId === activeSemesterId &&
        a.academicYearId === activeAcademicYearId
      ) {
        if (a.sts !== null) count++;
        if (a.proyek !== null) count++;
        if (a.sas !== null) count++;
      }
    }
    return count;
  }, [additionalScores, activeSemesterId, activeAcademicYearId]);

  const totalScoresEntered = filledTpScoreCount + filledAddScoreCount;

  // Chart data: Average score per TP for active class & subject (or across subjects if no TP in active subject)
  const subjectsInActiveClass = useMemo(
    () => subjects.filter((s) => s.classId === activeClassId),
    [subjects, activeClassId]
  );

  const activeStudents = useMemo(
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

  const tpSummary = useMemo(
    () =>
      analyzeClassTpSummary({
        tps: activeTps,
        students: activeStudents,
        tpScores,
      }),
    [activeTps, activeStudents, tpScores]
  );

  const chartData = useMemo(
    () =>
      tpSummary
        .filter((item) => item.average !== null)
        .map((item) => ({
          name: item.tp.code,
          rataRata: item.average ?? 0,
          optimal: item.optimalCount,
          perluPeningkatan: item.needsSupportCount,
          deskripsi: item.tp.deskripsi,
        })),
    [tpSummary]
  );

  const kpiCards = [
    {
      label: 'Total Siswa',
      value: studentsInYear.length,
      sub: 'Terdaftar pada tahun ajaran aktif',
      icon: Users,
      bg: 'bg-blue-600',
      iconBg: 'bg-blue-500/40',
    },
    {
      label: 'Total Kelas',
      value: classesInYear.length,
      sub: 'Rombongan belajar aktif',
      icon: GraduationCap,
      bg: 'bg-violet-600',
      iconBg: 'bg-violet-500/40',
    },
    {
      label: 'Total Mata Pelajaran',
      value: subjectsInYear.length,
      sub: 'Terkoneksi ke Master TP',
      icon: Layers,
      bg: 'bg-emerald-600',
      iconBg: 'bg-emerald-500/40',
    },
    {
      label: 'Total Tujuan Pembelajaran',
      value: tpsInSemester.length,
      sub: 'Master TP semester aktif',
      icon: BookOpenCheck,
      bg: 'bg-amber-500',
      iconBg: 'bg-amber-400/40',
    },
    {
      label: 'Nilai Sudah Diinput',
      value: totalScoresEntered,
      sub: 'Sumatif TP, STS, Proyek & SAS',
      icon: ClipboardCheck,
      bg: 'bg-pink-600',
      iconBg: 'bg-pink-500/40',
    },
  ];

  const barColors = ['#2563EB', '#7C3AED', '#059669', '#D97706', '#DB2777', '#0891B2'];

  return (
    <div className="space-y-6">
      {/* Greeting Banner */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Selamat datang, {schoolProfile.teacherName}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {schoolProfile.schoolName} · {schoolProfile.teacherRole}. Seluruh data tersimpan otomatis di perangkat Anda.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveMenu('master-tp')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <BookOpenCheck className="h-4 w-4 text-emerald-600" />
            Buat TP dengan AI
          </button>
          <button
            type="button"
            onClick={() => setActiveMenu('grade-input')}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            Input Nilai Sumatif
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* 5 Colored KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`${card.bg} rounded-2xl p-5 text-white shadow-sm flex flex-col justify-between min-h-[132px]`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium text-white/90">{card.label}</span>
                <div className={`${card.iconBg} rounded-xl p-2 shrink-0`}>
                  <Icon className="h-4 w-4 text-white" />
                </div>
              </div>
              <div className="mt-3">
                <div className="text-3xl font-bold tracking-tight tabular-nums">
                  {card.value}
                </div>
                <p className="mt-1 text-xs text-white/80 truncate">{card.sub}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Quick Filter Context for Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Grafik Perkembangan Nilai */}
        <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-blue-600" />
                Grafik Perkembangan Nilai per TP
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Rata-rata capaian siswa pada setiap Tujuan Pembelajaran
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter Kelas Grafik"
                value={activeClassId}
                onChange={(e) => setActiveClassId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                {classesInYear.length === 0 && <option value="">Belum ada kelas</option>}
                {classesInYear.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter Mapel Grafik"
                value={activeSubjectId}
                onChange={(e) => setActiveSubjectId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                {subjectsInActiveClass.length === 0 && <option value="">Belum ada mapel</option>}
                {subjectsInActiveClass.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {chartData.length === 0 ? (
            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-xl p-6 bg-slate-50/50">
              <TrendingUp className="h-8 w-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">
                Belum ada data nilai TP untuk ditampilkan
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-md">
                Mulai dengan menambahkan kelas, siswa, mata pelajaran, Master TP, lalu input nilai sumatif TP.
              </p>
              <button
                type="button"
                onClick={() =>
                  setActiveMenu(classesInYear.length === 0 ? 'classes-students' : 'grade-input')
                }
                className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
              >
                {classesInYear.length === 0 ? 'Atur Kelas & Siswa' : 'Mulai Input Nilai'}
              </button>
            </div>
          ) : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [`${val}`, 'Rata-rata']}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="rataRata" radius={[8, 8, 0, 0]} maxBarSize={52}>
                    {chartData.map((_, idx) => (
                      <Cell key={`cell-${idx}`} fill={barColors[idx % barColors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Ringkasan Ketercapaian TP */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-emerald-600" />
              Ringkasan Ketercapaian TP
            </h3>
            {tpSummary.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveMenu('grade-analysis')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
              >
                Lihat Detail
              </button>
            )}
          </div>

          {tpSummary.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-xl p-6 bg-slate-50/50">
              <BookOpenCheck className="h-8 w-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">Master TP masih kosong</p>
              <p className="mt-1 text-xs text-slate-500">
                Tambahkan TP secara manual atau gunakan AI Pembuat TP Otomatis.
              </p>
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-[280px] pr-1 custom-scrollbar">
              {tpSummary.map((item) => {
                const avg = item.average;
                const progressWidth = avg !== null ? Math.min(100, Math.max(0, avg)) : 0;
                return (
                  <div
                    key={item.tp.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{item.tp.code}</span>
                      <span className="text-xs font-semibold tabular-nums text-slate-700">
                        {avg !== null ? `Rata-rata ${avg}` : 'Belum dinilai'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">{item.tp.deskripsi}</p>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          avg === null
                            ? 'bg-slate-300'
                            : avg >= 75
                            ? 'bg-emerald-500'
                            : 'bg-amber-500'
                        }`}
                        style={{ width: `${progressWidth}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>Optimal: {item.optimalCount} siswa</span>
                      <span>Perlu bimbingan: {item.needsSupportCount} siswa</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Aktivitas Terakhir & Panduan Alur Kerja */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2 mb-4">
            <Clock className="h-4 w-4 text-violet-600" />
            Aktivitas Pengolahan Nilai Terakhir
          </h3>
          {activityLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
              <p className="text-sm text-slate-600">
                Belum ada aktivitas pengolahan nilai yang tercatat.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[240px] overflow-y-auto custom-scrollbar">
              {activityLogs.slice(0, 8).map((log) => (
                <li key={log.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800">{log.action}</p>
                    <p className="text-xs text-slate-600 truncate">{log.detail}</p>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                    {new Date(log.timestamp).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900 mb-3">
            Alur Penggunaan E-NILAI TP
          </h3>
          <ol className="space-y-2.5 text-sm text-slate-600">
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">
                1
              </span>
              <span>
                Lengkapi <strong>Data Kelas, Siswa, dan Mata Pelajaran</strong> (bisa impor Excel).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
                2
              </span>
              <span>
                Susun <strong>Master TP</strong> dengan mengetik BAB &amp; Materi lalu pilih rekomendasi AI.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">
                3
              </span>
              <span>
                Isi <strong>Nilai Sumatif TP, STS, Proyek, dan SAS</strong> langsung di tabel atau unggah template Excel.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-pink-100 text-xs font-bold text-pink-700">
                4
              </span>
              <span>
                Periksa <strong>Analisis TP &amp; Deskripsi Otomatis</strong>, atur bobot, lalu unduh laporan &amp; file <strong>impor e-Rapor</strong>.
              </span>
            </li>
          </ol>
        </div>
      </section>
    </div>
  );
};
