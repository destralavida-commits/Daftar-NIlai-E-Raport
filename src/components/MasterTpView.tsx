import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpenCheck,
  CheckCircle2,
  Download,
  Edit2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { MasterTP } from '../types';
import { downloadMasterTpExcel } from '../utils/excel';
import { ConfirmDialog } from './ConfirmDialog';
import { VoiceInputButton } from './VoiceInputButton';

interface ModalAiItem {
  key: string;
  text: string;
  selected: boolean;
  isDuplicate: boolean;
}

function normalizeDesc(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/gi, '').replace(/\s+/g, ' ').trim();
}

export const MasterTpView: React.FC = () => {
  const {
    schoolProfile,
    academicYears,
    semesters,
    classes,
    subjects,
    masterTps,
    tpScores,
    activeAcademicYearId,
    activeSemesterId,
    activeClassId,
    activeSubjectId,
    setActiveClassId,
    setActiveSubjectId,
    setActiveMenu,
    addMasterTps,
    updateMasterTp,
    reorderMasterTp,
    deleteMasterTp,
  } = useAppData();

  const activeAcademicYear = useMemo(
    () => academicYears.find((y) => y.id === activeAcademicYearId),
    [academicYears, activeAcademicYearId]
  );
  const activeSemester = useMemo(
    () => semesters.find((s) => s.id === activeSemesterId),
    [semesters, activeSemesterId]
  );

  const [voiceError, setVoiceError] = useState('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');

  // Manual TP modal + inline AI helper
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [editingTp, setEditingTp] = useState<MasterTP | null>(null);
  const [tpCodeInput, setTpCodeInput] = useState('');
  const [tpBabInput, setTpBabInput] = useState('');
  const [tpMateriInput, setTpMateriInput] = useState('');
  const [tpDescInput, setTpDescInput] = useState('');
  const [modalAiLoading, setModalAiLoading] = useState(false);
  const [modalAiError, setModalAiError] = useState('');
  const [modalAiItems, setModalAiItems] = useState<ModalAiItem[]>([]);

  // Delete confirm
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

  const existingNormalizedSet = useMemo(
    () => new Set(activeTps.map((t) => normalizeDesc(t.deskripsi))),
    [activeTps]
  );

  const openAddManual = () => {
    setEditingTp(null);
    setTpCodeInput('');
    setTpBabInput('');
    setTpMateriInput('');
    setTpDescInput('');
    setModalAiError('');
    setModalAiItems([]);
    setManualModalOpen(true);
  };

  const openEditTp = (tp: MasterTP) => {
    setEditingTp(tp);
    setTpCodeInput(tp.code);
    setTpBabInput(tp.bab);
    setTpMateriInput(tp.materi);
    setTpDescInput(tp.deskripsi);
    setModalAiError('');
    setModalAiItems([]);
    setManualModalOpen(true);
  };

  const handleGenerateTpInModal = async () => {
    if (!activeClass || !activeSubject) return;
    const bab = tpBabInput.trim();
    const materi = tpMateriInput.trim();
    if (!bab || !materi) {
      setModalAiError('Isi BAB dan Materi terlebih dahulu agar AI dapat menyusun TP.');
      return;
    }

    setModalAiLoading(true);
    setModalAiError('');
    setModalAiItems([]);

    try {
      const payload = JSON.stringify({
        subjectName: activeSubject.name,
        gradeLevel: `Kelas ${activeClass.gradeLevel} SD`,
        chapter: bab,
        material: materi,
        existingTps: activeTps.slice(-10).map((t) => t.deskripsi.slice(0, 100)),
      });

      const extractErrorMessage = (body: unknown, status: number): string => {
        if (body && typeof body === 'object') {
          const obj = body as Record<string, unknown>;
          if (typeof obj.error === 'string' && obj.error.trim()) {
            return obj.error.trim();
          }
          if (obj.error && typeof obj.error === 'object') {
            const inner = obj.error as Record<string, unknown>;
            if (typeof inner.message === 'string' && inner.message.trim()) {
              return inner.code ? `(${String(inner.code)}) ${inner.message}` : inner.message;
            }
            try {
              return JSON.stringify(inner);
            } catch {
              return `Gagal menghasilkan TP dari AI (HTTP ${status}).`;
            }
          }
          if (typeof obj.message === 'string' && obj.message.trim()) {
            return obj.message.trim();
          }
        }
        return `Gagal menghasilkan TP dari AI (HTTP ${status}).`;
      };

      let data: { suggestions?: Array<{ deskripsi?: string }> } = {};

      for (let attempt = 0; attempt < 2; attempt += 1) {
        const response = await fetch('/api/generate-tp', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: payload,
        });

        const rawBody = await response.text();
        let parsedBody: unknown = null;
        if (rawBody.trim()) {
          try {
            parsedBody = JSON.parse(rawBody);
          } catch {
            parsedBody = null;
          }
        }

        if (parsedBody !== null && typeof parsedBody === 'object') {
          if (!response.ok) {
            if (
              (response.status === 502 || response.status === 503 || response.status === 504) &&
              attempt === 0
            ) {
              await new Promise((resolve) => setTimeout(resolve, 350));
              continue;
            }
            throw new Error(extractErrorMessage(parsedBody, response.status));
          }
          data = parsedBody as { suggestions?: Array<{ deskripsi?: string }> };
          break;
        }

        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 350));
          continue;
        }

        throw new Error(
          response.ok
            ? 'Respon server tidak sesuai format JSON. Silakan klik Buat dengan AI lagi.'
            : `Layanan AI sedang sibuk (HTTP ${response.status}). Silakan coba lagi.`
        );
      }

      const list: string[] = (Array.isArray(data.suggestions) ? data.suggestions : [])
        .map((item: { deskripsi?: string }) =>
          typeof item?.deskripsi === 'string' ? item.deskripsi.trim() : ''
        )
        .filter(Boolean);

      if (list.length === 0) {
        throw new Error('AI tidak mengembalikan saran TP. Coba perjelas materi.');
      }

      const items: ModalAiItem[] = list.map((text, idx) => ({
        key: `modal_ai_${Date.now()}_${idx}`,
        text,
        selected: editingTp ? false : idx === 0,
        isDuplicate: existingNormalizedSet.has(normalizeDesc(text)),
      }));

      setModalAiItems(items);
      if (editingTp) {
        setTpDescInput(list[0]);
      }
    } catch (err) {
      setModalAiError(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menghubungi AI.'
      );
    } finally {
      setModalAiLoading(false);
    }
  };

  const toggleModalAiItem = (key: string) => {
    setModalAiItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, selected: !item.selected } : item))
    );
  };

  const updateModalAiItemText = (key: string, text: string) => {
    setModalAiItems((prev) =>
      prev.map((item) =>
        item.key === key
          ? { ...item, text, isDuplicate: existingNormalizedSet.has(normalizeDesc(text)) }
          : item
      )
    );
  };

  const selectedModalAiItems = useMemo(
    () => modalAiItems.filter((item) => item.selected && item.text.trim()),
    [modalAiItems]
  );

  const modalBatchAddCount = useMemo(() => {
    if (editingTp) return 1;
    const selectedNorms = new Set(selectedModalAiItems.map((i) => i.text.trim().toLowerCase()));
    const manualExtra =
      tpDescInput.trim() && !selectedNorms.has(tpDescInput.trim().toLowerCase()) ? 1 : 0;
    return selectedModalAiItems.length + manualExtra;
  }, [editingTp, selectedModalAiItems, tpDescInput]);

  const handleSaveManualTp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !activeSubject) return;

    if (editingTp) {
      if (!tpDescInput.trim()) return;
      await updateMasterTp(editingTp.id, {
        code: tpCodeInput.trim() || editingTp.code,
        bab: tpBabInput.trim(),
        materi: tpMateriInput.trim(),
        deskripsi: tpDescInput.trim(),
      });
      setManualModalOpen(false);
      return;
    }

    const babValue = tpBabInput.trim() || '-';
    const materiValue = tpMateriInput.trim() || '-';
    const toAdd: Array<{ bab: string; materi: string; deskripsi: string }> =
      selectedModalAiItems.map((item) => ({
        bab: babValue,
        materi: materiValue,
        deskripsi: item.text.trim(),
      }));

    const manualText = tpDescInput.trim();
    if (
      manualText &&
      !toAdd.some((item) => item.deskripsi.toLowerCase() === manualText.toLowerCase())
    ) {
      toAdd.push({
        bab: babValue,
        materi: materiValue,
        deskripsi: manualText,
      });
    }

    if (toAdd.length === 0) {
      setModalAiError('Pilih minimal 1 TP dari hasil AI atau isi deskripsi TP secara manual.');
      return;
    }

    await addMasterTps(toAdd, activeSubject.id, activeClass.id);
    setManualModalOpen(false);
    setSaveSuccessMsg(
      `${toAdd.length} TP berhasil ditambahkan ke Master TP ${activeSubject.name}.`
    );
    setTimeout(() => setSaveSuccessMsg(''), 5000);
  };

  const handleRequestDeleteTp = (tp: MasterTP) => {
    const scoredCount = tpScores.filter((s) => s.tpId === tp.id && s.score !== null).length;
    setConfirmState({
      open: true,
      title: `Hapus ${tp.code}?`,
      message:
        scoredCount > 0
          ? `PERINGATAN: ${tp.code} sudah memiliki ${scoredCount} data nilai siswa. Menghapus TP ini akan menghapus seluruh nilai sumatif untuk TP ini. Data TP lain tetap aman.`
          : `Yakin ingin menghapus "${tp.deskripsi}" dari Master TP?`,
      onConfirm: async () => {
        await deleteMasterTp(tp.id);
        setConfirmState((s) => ({ ...s, open: false }));
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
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
                  {c.name} (Kelas {c.gradeLevel})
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

        <div className="flex flex-wrap items-center gap-2 self-start md:self-end">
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-blue-600" />
            Unduh TP Mapel Ini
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
            title="Mengunduh 1 file Excel dengan sheet berbeda untuk setiap mata pelajaran"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600" />
            Unduh TP Semua Mapel
          </button>

          <button
            type="button"
            disabled={!activeClass || !activeSubject}
            onClick={openAddManual}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Tambah TP Manual
          </button>
        </div>
      </div>

      {!activeClass || !activeSubject ? (
        <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-10 text-center">
          <BookOpenCheck className="h-10 w-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-800">
            Pilih atau tambahkan Kelas dan Mata Pelajaran terlebih dahulu
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Master TP disusun per mata pelajaran dan kelas aktif.
          </p>
          <button
            type="button"
            onClick={() => setActiveMenu('classes-students')}
            className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Buka Data Kelas &amp; Siswa
          </button>
        </div>
      ) : (
        <>
          {saveSuccessMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{saveSuccessMsg}</span>
            </div>
          )}

          {/* DAFTAR MASTER TP */}
          <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Daftar Master TP — {activeSubject.name} ({activeClass.name})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Total {activeTps.length} Tujuan Pembelajaran aktif. Perubahan kode atau kalimat TP menjaga nilai lama tetap terhubung.
                </p>
              </div>
            </div>

            {activeTps.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                <p className="text-sm font-medium text-slate-700">
                  Belum ada Tujuan Pembelajaran untuk {activeSubject.name}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Klik Tambah TP Manual di atas untuk menulis TP atau menyusun beberapa TP sekaligus dengan AI.
                </p>
                <button
                  type="button"
                  onClick={openAddManual}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  Tambah TP Manual
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 w-24">Urutan</th>
                      <th className="px-4 py-3 w-28">Kode TP</th>
                      <th className="px-4 py-3 w-48">BAB / Materi</th>
                      <th className="px-4 py-3">Deskripsi Tujuan Pembelajaran</th>
                      <th className="px-4 py-3 w-24 text-center">Nilai</th>
                      <th className="px-4 py-3 w-28 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeTps.map((tp, idx) => {
                      const scoredCount = tpScores.filter(
                        (s) => s.tpId === tp.id && s.score !== null
                      ).length;
                      return (
                        <tr key={tp.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => reorderMasterTp(tp.id, 'up')}
                                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                                aria-label={`Naikkan ${tp.code}`}
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === activeTps.length - 1}
                                onClick={() => reorderMasterTp(tp.id, 'down')}
                                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                                aria-label={`Turunkan ${tp.code}`}
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-emerald-700">
                            {tp.code}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            <div className="font-semibold text-slate-800">{tp.bab || '-'}</div>
                            <div className="text-slate-500 line-clamp-1">{tp.materi || ''}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-900 leading-relaxed">
                            {tp.deskripsi}
                          </td>
                          <td className="px-4 py-3 text-center text-xs tabular-nums text-slate-600">
                            {scoredCount} siswa
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditTp(tp)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                                aria-label={`Edit ${tp.code}`}
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRequestDeleteTp(tp)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                aria-label={`Hapus ${tp.code}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Modal Add / Edit TP */}
      {manualModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveManualTp}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4 custom-scrollbar"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingTp ? `Edit ${editingTp.code}` : 'Tambah TP Manual'}
              </h3>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editingTp && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kode TP
                </label>
                <input
                  type="text"
                  required
                  value={tpCodeInput}
                  onChange={(e) => setTpCodeInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            {voiceError && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800 flex items-center justify-between gap-2">
                <span>{voiceError}</span>
                <button
                  type="button"
                  onClick={() => setVoiceError('')}
                  className="rounded p-0.5 text-amber-700 hover:bg-amber-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">BAB</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={tpBabInput}
                    onChange={(e) => setTpBabInput(e.target.value)}
                    placeholder="Contoh: Bab 1"
                    className="flex-1 min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                  <VoiceInputButton
                    currentValue={tpBabInput}
                    onTranscriptChange={setTpBabInput}
                    onError={setVoiceError}
                    label="Voice typing BAB manual"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Materi</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={tpMateriInput}
                    onChange={(e) => setTpMateriInput(e.target.value)}
                    placeholder="Materi pokok"
                    className="flex-1 min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                  <VoiceInputButton
                    currentValue={tpMateriInput}
                    onTranscriptChange={setTpMateriInput}
                    onError={setVoiceError}
                    label="Voice typing Materi manual"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Deskripsi Tujuan Pembelajaran
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={modalAiLoading}
                    onClick={handleGenerateTpInModal}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {modalAiLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Membuat...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        Buat dengan AI
                      </>
                    )}
                  </button>
                  <VoiceInputButton
                    currentValue={tpDescInput}
                    onTranscriptChange={setTpDescInput}
                    onError={setVoiceError}
                    label="Voice typing Deskripsi TP"
                  />
                </div>
              </div>

              {modalAiError && (
                <div className="mb-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {modalAiError}
                </div>
              )}

              {modalAiItems.length > 0 && !editingTp && (
                <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 tabular-nums">
                      Pilih hasil TP dari AI ({selectedModalAiItems.length}/{modalAiItems.length}{' '}
                      dipilih)
                    </span>
                    <div className="flex items-center gap-2 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() =>
                          setModalAiItems((prev) => prev.map((i) => ({ ...i, selected: true })))
                        }
                        className="text-emerald-700 hover:text-emerald-800"
                      >
                        Pilih Semua
                      </button>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setModalAiItems((prev) => prev.map((i) => ({ ...i, selected: false })))
                        }
                        className="text-slate-600 hover:text-slate-800"
                      >
                        Batal Pilih
                      </button>
                    </div>
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                    {modalAiItems.map((item, idx) => (
                      <div
                        key={item.key}
                        className={`rounded-lg border p-2 flex items-center gap-2 transition-colors ${
                          item.selected
                            ? 'border-emerald-300 bg-white'
                            : 'border-slate-200 bg-slate-50/70 opacity-80'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={() => toggleModalAiItem(item.key)}
                          aria-label={`Pilih TP AI ${idx + 1}`}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          value={item.text}
                          onChange={(e) => updateModalAiItemText(item.key, e.target.value)}
                          className="flex-1 min-w-0 bg-transparent text-xs text-slate-800 focus:outline-none"
                        />
                        {item.isDuplicate && (
                          <span className="text-[10px] font-semibold text-amber-700 whitespace-nowrap">
                            Sudah ada
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <textarea
                rows={modalAiItems.length > 0 && !editingTp ? 2 : 3}
                required={Boolean(editingTp) || selectedModalAiItems.length === 0}
                value={tpDescInput}
                onChange={(e) => setTpDescInput(e.target.value)}
                placeholder={
                  modalAiItems.length > 0 && !editingTp
                    ? 'Opsional: tambah 1 deskripsi TP manual lainnya...'
                    : 'Contoh: mengidentifikasi keberagaman suku bangsa di Indonesia.'
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />

              {editingTp && modalAiItems.length > 1 && (
                <div className="mt-2 space-y-1">
                  <p className="text-[11px] font-medium text-slate-500">
                    Alternatif lain dari AI (klik untuk memilih):
                  </p>
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                    {modalAiItems.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setTpDescInput(item.text)}
                        className={`w-full text-left rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                          tpDescInput === item.text
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-900 font-medium'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {item.text}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 tabular-nums"
              >
                {editingTp
                  ? 'Simpan TP'
                  : modalBatchAddCount > 1
                    ? `Simpan ${modalBatchAddCount} TP`
                    : 'Simpan TP'}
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
