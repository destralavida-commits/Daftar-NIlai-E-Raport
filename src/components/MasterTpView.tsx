import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpenCheck,
  CheckCircle2,
  Download,
  Edit2,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { MasterTP } from '../types';
import { downloadMasterTpExcel } from '../utils/excel';
import { ConfirmDialog } from './ConfirmDialog';
import { VoiceInputButton } from './VoiceInputButton';

interface AiSuggestionItem {
  key: string;
  selected: boolean;
  bab: string;
  materi: string;
  deskripsi: string;
  isDuplicate: boolean;
}

interface ChapterDraft {
  id: string;
  bab: string;
  materials: Array<{ id: string; text: string }>;
}

function makeDraftId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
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

  // AI Form State: Dynamic BAB list where each BAB has multiple Materi
  const [chapterDrafts, setChapterDrafts] = useState<ChapterDraft[]>([
    {
      id: 'bab_init_1',
      bab: '',
      materials: [{ id: 'mat_init_1', text: '' }],
    },
  ]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [aiSuggestions, setAiSuggestions] = useState<AiSuggestionItem[]>([]);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');

  // Manual TP modal
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [editingTp, setEditingTp] = useState<MasterTP | null>(null);
  const [tpCodeInput, setTpCodeInput] = useState('');
  const [tpBabInput, setTpBabInput] = useState('');
  const [tpMateriInput, setTpMateriInput] = useState('');
  const [tpDescInput, setTpDescInput] = useState('');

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

  const addChapterDraft = () => {
    setChapterDrafts((prev) => [
      ...prev,
      {
        id: makeDraftId('bab'),
        bab: '',
        materials: [{ id: makeDraftId('mat'), text: '' }],
      },
    ]);
  };

  const removeChapterDraft = (chapterId: string) => {
    setChapterDrafts((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== chapterId) : prev));
  };

  const updateChapterName = (chapterId: string, bab: string) => {
    setChapterDrafts((prev) =>
      prev.map((c) => (c.id === chapterId ? { ...c, bab } : c))
    );
  };

  const addMaterialToChapter = (chapterId: string) => {
    setChapterDrafts((prev) =>
      prev.map((c) =>
        c.id === chapterId
          ? { ...c, materials: [...c.materials, { id: makeDraftId('mat'), text: '' }] }
          : c
      )
    );
  };

  const updateMaterialInChapter = (chapterId: string, materialId: string, text: string) => {
    setChapterDrafts((prev) =>
      prev.map((c) =>
        c.id === chapterId
          ? {
              ...c,
              materials: c.materials.map((m) => (m.id === materialId ? { ...m, text } : m)),
            }
          : c
      )
    );
  };

  const removeMaterialFromChapter = (chapterId: string, materialId: string) => {
    setChapterDrafts((prev) =>
      prev.map((c) =>
        c.id === chapterId && c.materials.length > 1
          ? { ...c, materials: c.materials.filter((m) => m.id !== materialId) }
          : c
      )
    );
  };

  const filledStats = useMemo(() => {
    let validBabs = 0;
    let validMaterials = 0;
    for (const ch of chapterDrafts) {
      const hasBab = ch.bab.trim().length > 0;
      const nonEmptyMats = ch.materials.filter((m) => m.text.trim().length > 0);
      if (hasBab && nonEmptyMats.length > 0) {
        validBabs++;
        validMaterials += nonEmptyMats.length;
      }
    }
    return { validBabs, validMaterials };
  }, [chapterDrafts]);

  const handleGenerateTp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeClass || !activeSubject) return;

    const preparedChapters = chapterDrafts
      .map((ch) => ({
        bab: ch.bab.trim(),
        materials: ch.materials.map((m) => m.text.trim()).filter(Boolean),
      }))
      .filter((ch) => ch.bab.length > 0 && ch.materials.length > 0);

    if (preparedChapters.length === 0) {
      setAiError('Mohon isi minimal satu BAB beserta Materinya terlebih dahulu.');
      return;
    }

    setAiLoading(true);
    setAiError('');
    setSaveSuccessMsg('');

    try {
      const response = await fetch('/api/generate-tp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: activeSubject.name,
          gradeLevel: `Kelas ${activeClass.gradeLevel} SD`,
          chapters: preparedChapters,
          existingTps: activeTps.map((t) => t.deskripsi),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Gagal menghasilkan rekomendasi TP.');
      }

      const rawList: Array<{ bab?: string; materi?: string; deskripsi: string }> = Array.isArray(
        data.suggestions
      )
        ? data.suggestions
        : [];

      if (rawList.length === 0) {
        throw new Error(
          'AI tidak mengembalikan rekomendasi TP. Silakan perjelas materi dan coba lagi.'
        );
      }

      const items: AiSuggestionItem[] = rawList.map((item, idx) => {
        const isDup = existingNormalizedSet.has(normalizeDesc(item.deskripsi));
        return {
          key: `ai_${Date.now()}_${idx}`,
          selected: !isDup,
          bab: item.bab || preparedChapters[0].bab,
          materi: item.materi || preparedChapters[0].materials[0],
          deskripsi: item.deskripsi,
          isDuplicate: isDup,
        };
      });

      setAiSuggestions(items);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const toggleSuggestion = (key: string) => {
    setAiSuggestions((prev) =>
      prev.map((item) => (item.key === key ? { ...item, selected: !item.selected } : item))
    );
  };

  const updateSuggestionText = (key: string, newText: string) => {
    const isDup = existingNormalizedSet.has(normalizeDesc(newText));
    setAiSuggestions((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, deskripsi: newText, isDuplicate: isDup } : item
      )
    );
  };

  const handleSaveSelectedAiTps = async () => {
    if (!activeClass || !activeSubject) return;
    const selected = aiSuggestions.filter((item) => item.selected && item.deskripsi.trim());
    if (selected.length === 0) return;

    await addMasterTps(
      selected.map((s) => ({
        bab: s.bab,
        materi: s.materi,
        deskripsi: s.deskripsi.trim(),
      })),
      activeSubject.id,
      activeClass.id
    );

    setAiSuggestions([]);
    setSaveSuccessMsg(
      `${selected.length} TP terpilih berhasil disimpan ke Master TP ${activeSubject.name} dan otomatis tersedia di Input Nilai serta ekspor e-Rapor.`
    );
    setTimeout(() => setSaveSuccessMsg(''), 5000);
  };

  const openAddManual = () => {
    setEditingTp(null);
    setTpCodeInput('');
    setTpBabInput(chapterDrafts[0]?.bab ?? '');
    setTpMateriInput(chapterDrafts[0]?.materials[0]?.text ?? '');
    setTpDescInput('');
    setManualModalOpen(true);
  };

  const openEditTp = (tp: MasterTP) => {
    setEditingTp(tp);
    setTpCodeInput(tp.code);
    setTpBabInput(tp.bab);
    setTpMateriInput(tp.materi);
    setTpDescInput(tp.deskripsi);
    setManualModalOpen(true);
  };

  const handleSaveManualTp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !activeSubject || !tpDescInput.trim()) return;

    if (editingTp) {
      await updateMasterTp(editingTp.id, {
        code: tpCodeInput.trim() || editingTp.code,
        bab: tpBabInput.trim(),
        materi: tpMateriInput.trim(),
        deskripsi: tpDescInput.trim(),
      });
    } else {
      await addMasterTps(
        [
          {
            bab: tpBabInput.trim() || '-',
            materi: tpMateriInput.trim() || '-',
            deskripsi: tpDescInput.trim(),
          },
        ],
        activeSubject.id,
        activeClass.id
      );
    }
    setManualModalOpen(false);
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

  const selectedCount = aiSuggestions.filter((s) => s.selected).length;
  const hasDuplicateSelected = aiSuggestions.some((s) => s.selected && s.isDuplicate);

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
          {/* AI PEMBUAT TP OTOMATIS */}
          <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  AI Pembuat TP Otomatis
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tambahkan BAB beserta materi-materinya untuk {activeSubject.name} (Kelas{' '}
                  {activeClass.gradeLevel} SD). Jika mengisi lebih dari 1 materi, AI menghasilkan 1 TP untuk setiap materi secara gabungan.
                </p>
              </div>
              <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
                {filledStats.validMaterials > 1
                  ? `${filledStats.validBabs} BAB · ${filledStats.validMaterials} Materi = ${filledStats.validMaterials} TP`
                  : 'Maksimal 8 TP per proses'}
              </span>
            </div>

            <form onSubmit={handleGenerateTp} className="space-y-4">
              <div className="space-y-3">
                {chapterDrafts.map((chapter, chIdx) => (
                  <div
                    key={chapter.id}
                    className="rounded-xl bg-slate-50/80 border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <span className="text-xs font-bold text-emerald-700 w-16 shrink-0 tabular-nums">
                        BAB {chIdx + 1}
                      </span>
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          required={chIdx === 0}
                          value={chapter.bab}
                          onChange={(e) => updateChapterName(chapter.id, e.target.value)}
                          placeholder={`Nama BAB ${chIdx + 1} (contoh: Keberagaman Budaya Indonesia)`}
                          className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                        />
                        <VoiceInputButton
                          currentValue={chapter.bab}
                          onTranscriptChange={(text) => updateChapterName(chapter.id, text)}
                          onError={setVoiceError}
                          label={`Voice typing BAB ${chIdx + 1}`}
                        />
                      </div>
                      {chapterDrafts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeChapterDraft(chapter.id)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition-colors self-end sm:self-center"
                          aria-label={`Hapus BAB ${chIdx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus BAB
                        </button>
                      )}
                    </div>

                    <div className="sm:pl-18 space-y-2">
                      {chapter.materials.map((mat, matIdx) => (
                        <div key={mat.id} className="flex items-center gap-2">
                          <span className="text-[11px] font-medium text-slate-500 w-16 shrink-0 tabular-nums">
                            Materi {matIdx + 1}
                          </span>
                          <input
                            type="text"
                            required={chIdx === 0 && matIdx === 0}
                            value={mat.text}
                            onChange={(e) =>
                              updateMaterialInChapter(chapter.id, mat.id, e.target.value)
                            }
                            placeholder={`Materi ${matIdx + 1} pada BAB ${chIdx + 1}`}
                            className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                          />
                          <VoiceInputButton
                            currentValue={mat.text}
                            onTranscriptChange={(text) =>
                              updateMaterialInChapter(chapter.id, mat.id, text)
                            }
                            onError={setVoiceError}
                            label={`Voice typing Materi ${matIdx + 1} BAB ${chIdx + 1}`}
                          />
                          {chapter.materials.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeMaterialFromChapter(chapter.id, mat.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                              aria-label={`Hapus Materi ${matIdx + 1}`}
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addMaterialToChapter(chapter.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Tambah Materi di BAB {chIdx + 1}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={addChapterDraft}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <Plus className="h-4 w-4 text-emerald-600" />
                  Tambah BAB
                </button>

                <button
                  type="submit"
                  disabled={aiLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menyusun TP...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      {filledStats.validMaterials > 1
                        ? `Generate ${filledStats.validMaterials} TP Gabungan`
                        : 'Generate TP'}
                    </>
                  )}
                </button>
              </div>
            </form>

            {voiceError && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>{voiceError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setVoiceError('')}
                  className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
                  aria-label="Tutup pesan suara"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {aiError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{aiError}</span>
              </div>
            )}

            {saveSuccessMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{saveSuccessMsg}</span>
              </div>
            )}

            {/* Hasil Rekomendasi AI (Checklist Kartu) */}
            {aiSuggestions.length > 0 && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Hasil Rekomendasi Tujuan Pembelajaran ({aiSuggestions.length} TP)
                    </h3>
                    <p className="text-xs text-slate-600">
                      Centang TP yang ingin digunakan, ubah kalimat jika perlu, lalu klik Simpan TP Terpilih.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setAiSuggestions((prev) => prev.map((i) => ({ ...i, selected: true })))
                      }
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAiSuggestions((prev) => prev.map((i) => ({ ...i, selected: false })))
                      }
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Batalkan Pilihan
                    </button>
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => handleGenerateTp()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Generate Ulang
                    </button>
                  </div>
                </div>

                {hasDuplicateSelected && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>
                      Sebagian TP yang dicentang terdeteksi mirip atau sama dengan TP yang sudah ada di Master TP. Periksa kembali untuk menghindari duplikasi.
                    </span>
                  </div>
                )}

                <div className="space-y-2.5">
                  {aiSuggestions.map((item, idx) => (
                    <div
                      key={item.key}
                      className={`rounded-xl border p-3 flex items-start gap-3 transition-colors ${
                        item.selected
                          ? 'border-emerald-300 bg-white'
                          : 'border-slate-200 bg-slate-50/70 opacity-75'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={() => toggleSuggestion(item.key)}
                        className="mt-1.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        aria-label={`Pilih rekomendasi TP ${idx + 1}`}
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5 text-slate-500">
                            <span className="font-semibold text-emerald-700">TP {idx + 1}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-700">{item.bab}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-md">{item.materi}</span>
                          </div>
                          {item.isDuplicate && (
                            <span className="text-[11px] font-semibold text-amber-700">
                              Sudah ada di Master TP
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={item.deskripsi}
                            onChange={(e) => updateSuggestionText(item.key, e.target.value)}
                            className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                          />
                          <VoiceInputButton
                            currentValue={item.deskripsi}
                            onTranscriptChange={(text) => updateSuggestionText(item.key, text)}
                            onError={setVoiceError}
                            label={`Voice typing rekomendasi TP ${idx + 1}`}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-slate-600 tabular-nums">
                    {selectedCount} dari {aiSuggestions.length} TP dipilih
                  </span>
                  <button
                    type="button"
                    disabled={selectedCount === 0}
                    onClick={handleSaveSelectedAiTps}
                    className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                  >
                    SIMPAN TP TERPILIH ({selectedCount})
                  </button>
                </div>
              </div>
            )}
          </section>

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
                  Gunakan form AI Pembuat TP Otomatis di atas atau klik Tambah TP Manual.
                </p>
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
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl p-6 space-y-4"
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
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">
                  Deskripsi Tujuan Pembelajaran
                </label>
                <VoiceInputButton
                  currentValue={tpDescInput}
                  onTranscriptChange={setTpDescInput}
                  onError={setVoiceError}
                  label="Voice typing Deskripsi TP"
                />
              </div>
              <textarea
                rows={3}
                required
                value={tpDescInput}
                onChange={(e) => setTpDescInput(e.target.value)}
                placeholder="Contoh: mengidentifikasi keberagaman suku bangsa di Indonesia."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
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
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Simpan TP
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
