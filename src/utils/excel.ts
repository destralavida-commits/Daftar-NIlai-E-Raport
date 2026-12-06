import * as XLSX from 'xlsx';
import type {
  AdditionalScore,
  Classroom,
  ClassTpSummary,
  MasterTP,
  SchoolProfile,
  Student,
  StudentAnalysisResult,
  Subject,
  TpScore,
} from '../types';

function setCellText(ws: XLSX.WorkSheet, cellAddr: string, value: string) {
  ws[cellAddr] = { t: 's', v: value, z: '@' };
}

function normalizeNisn(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return String(raw).trim().replace(/^'+/, '');
}

function parseScoreCell(raw: unknown): { value: number | null; error?: string } {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return { value: null };
  }
  const num = Number(String(raw).trim().replace(',', '.'));
  if (Number.isNaN(num)) {
    return { value: null, error: `Bukan angka valid ("${String(raw)}")` };
  }
  if (num < 0 || num > 100) {
    return { value: null, error: `Nilai di luar rentang 0–100 (${num})` };
  }
  return { value: Math.round(num * 100) / 100 };
}

export function downloadStudentTemplate(classroom?: Classroom) {
  const wb = XLSX.utils.book_new();
  const headers = ['NO', 'NISN', 'NIS', 'NAMA SISWA'];
  const rows: Array<Array<string | number>> = [headers];

  // Add 10 numbered empty rows with text formatting for NISN
  for (let i = 1; i <= 10; i++) {
    rows.push([i, '', '', '']);
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 6 }, { wch: 16 }, { wch: 14 }, { wch: 36 }];

  // Force NISN & NIS columns to text format (@) so leading zeros are preserved
  for (let r = 1; r <= 100; r++) {
    const nisnCell = XLSX.utils.encode_cell({ r, c: 1 });
    const nisCell = XLSX.utils.encode_cell({ r, c: 2 });
    if (!ws[nisnCell]) ws[nisnCell] = { t: 's', v: '', z: '@' };
    else ws[nisnCell].z = '@';
    if (!ws[nisCell]) ws[nisCell] = { t: 's', v: '', z: '@' };
    else ws[nisCell].z = '@';
  }

  XLSX.utils.book_append_sheet(wb, ws, 'DATA SISWA');

  const petunjukRows = [
    ['PETUNJUK PENGISIAN TEMPLATE DATA SISWA E-NILAI TP'],
    [''],
    ['1. Jangan mengubah nama kolom pada baris pertama (NO, NISN, NIS, NAMA SISWA).'],
    ['2. Kolom NISN wajib diisi dan akan disimpan sebagai teks agar angka 0 di depan tidak hilang.'],
    ['3. Kolom NIS bersifat opsional namun disarankan diisi sesuai buku induk siswa.'],
    ['4. Kolom NAMA SISWA wajib diisi dengan nama lengkap siswa.'],
    ['5. Anda dapat menambahkan baris siswa sebanyak yang dibutuhkan mulai baris ke-2.'],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(petunjukRows);
  wsGuide['!cols'] = [{ wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'PETUNJUK');

  const classSlug = classroom ? classroom.name.replace(/\s+/g, '_') : 'Kelas';
  XLSX.writeFile(wb, `Template_Data_Siswa_${classSlug}.xlsx`);
}

export interface ParsedStudentImportRow {
  rowNumber: number;
  nisn: string;
  nis: string;
  name: string;
}

export interface StudentImportPreview {
  validRows: ParsedStudentImportRow[];
  errors: string[];
}

export async function parseStudentImportFile(file: File): Promise<StudentImportPreview> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', raw: false });
  const sheetName = wb.SheetNames.includes('DATA SISWA') ? 'DATA SISWA' : wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) {
    return { validRows: [], errors: ['Sheet data siswa tidak ditemukan dalam file.'] };
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: '',
    raw: false,
  });

  const validRows: ParsedStudentImportRow[] = [];
  const errors: string[] = [];
  const seenNisn = new Set<string>();

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const normalizedKeys: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      normalizedKeys[k.trim().toUpperCase()] = v;
    }

    const nisn = normalizeNisn(normalizedKeys['NISN']);
    const nis = normalizeNisn(normalizedKeys['NIS'] ?? normalizedKeys['NO INDUK'] ?? '');
    const name = String(
      normalizedKeys['NAMA SISWA'] ?? normalizedKeys['NAMA'] ?? ''
    ).trim();

    if (!nisn && !name && !nis) {
      return; // skip blank row
    }

    if (!nisn) {
      errors.push(`Baris ${rowNumber}: NISN kosong untuk siswa "${name || '(tanpa nama)'}".`);
      return;
    }
    if (!name) {
      errors.push(`Baris ${rowNumber}: Nama siswa kosong untuk NISN ${nisn}.`);
      return;
    }
    if (seenNisn.has(nisn)) {
      errors.push(`Baris ${rowNumber}: Duplikasi NISN ${nisn} di dalam file Excel.`);
      return;
    }
    seenNisn.add(nisn);
    validRows.push({ rowNumber, nisn, nis, name });
  });

  if (validRows.length === 0 && errors.length === 0) {
    errors.push('Tidak ada data siswa yang ditemukan pada file Excel.');
  }

  return { validRows, errors };
}

export function downloadGradeTemplate(params: {
  school: SchoolProfile;
  academicYearLabel: string;
  semesterName: string;
  semesterId: string;
  classroom: Classroom;
  subject: Subject;
  students: Student[];
  tps: MasterTP[];
  tpScores: TpScore[];
  additionalScores: AdditionalScore[];
}) {
  const {
    school,
    academicYearLabel,
    semesterName,
    semesterId,
    classroom,
    subject,
    students,
    tps,
    tpScores,
    additionalScores,
  } = params;

  const sortedTps = [...tps].sort((a, b) => a.order - b.order);
  const wb = XLSX.utils.book_new();

  // Sheet 1: IDENTITAS (+ Metadata Pemetaan TP yang tidak tertukar)
  const identitasRows: Array<Array<string>> = [
    ['IDENTITAS TEMPLATE INPUT NILAI E-NILAI TP', ''],
    ['Sekolah', school.schoolName],
    ['Guru Pengampu', school.teacherName],
    ['Tahun Ajaran', academicYearLabel],
    ['Semester', semesterName],
    ['Kelas', classroom.name],
    ['Mata Pelajaran', subject.name],
    ['', ''],
    ['METADATA SISTEM (JANGAN DIUBAH)', ''],
    ['CLASS_ID', classroom.id],
    ['SUBJECT_ID', subject.id],
    ['SEMESTER_ID', semesterId],
    ['', ''],
    ['DAFTAR MASTER TP', 'ID_TP_SISTEM', 'BAB', 'DESKRIPSI TP'],
  ];

  for (const tp of sortedTps) {
    identitasRows.push([tp.code, tp.id, tp.bab, tp.deskripsi]);
  }

  const wsIdentitas = XLSX.utils.aoa_to_sheet(identitasRows);
  wsIdentitas['!cols'] = [{ wch: 28 }, { wch: 36 }, { wch: 24 }, { wch: 56 }];
  XLSX.utils.book_append_sheet(wb, wsIdentitas, 'IDENTITAS');

  // Sheet 2: NILAI SUMATIF TP
  const tpHeaders = ['NO', 'NISN', 'NAMA SISWA', ...sortedTps.map((tp) => tp.code)];
  const tpSheetRows: Array<Array<string | number>> = [tpHeaders];

  students.forEach((student, idx) => {
    const row: Array<string | number> = [idx + 1, student.nisn, student.name];
    for (const tp of sortedTps) {
      const found = tpScores.find((s) => s.studentId === student.id && s.tpId === tp.id);
      row.push(found && found.score !== null ? found.score : '');
    }
    tpSheetRows.push(row);
  });

  const wsTp = XLSX.utils.aoa_to_sheet(tpSheetRows);
  wsTp['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 34 },
    ...sortedTps.map(() => ({ wch: 12 })),
  ];
  students.forEach((student, idx) => {
    setCellText(wsTp, XLSX.utils.encode_cell({ r: idx + 1, c: 1 }), student.nisn);
  });
  XLSX.utils.book_append_sheet(wb, wsTp, 'NILAI SUMATIF TP');

  // Sheet 3: NILAI TAMBAHAN
  const addHeaders = ['NO', 'NISN', 'NAMA SISWA', 'STS', 'PROYEK', 'SAS'];
  const addRows: Array<Array<string | number>> = [addHeaders];

  students.forEach((student, idx) => {
    const add = additionalScores.find(
      (a) =>
        a.studentId === student.id &&
        a.subjectId === subject.id &&
        a.semesterId === semesterId
    );
    addRows.push([
      idx + 1,
      student.nisn,
      student.name,
      add && add.sts !== null ? add.sts : '',
      add && add.proyek !== null ? add.proyek : '',
      add && add.sas !== null ? add.sas : '',
    ]);
  });

  const wsAdd = XLSX.utils.aoa_to_sheet(addRows);
  wsAdd['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 34 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
  ];
  students.forEach((student, idx) => {
    setCellText(wsAdd, XLSX.utils.encode_cell({ r: idx + 1, c: 1 }), student.nisn);
  });
  XLSX.utils.book_append_sheet(wb, wsAdd, 'NILAI TAMBAHAN');

  // Sheet 4: PETUNJUK
  const guideRows = [
    ['PETUNJUK PENGISIAN TEMPLATE NILAI E-NILAI TP'],
    [''],
    ['1. Gunakan sheet "NILAI SUMATIF TP" untuk mengisi nilai setiap Tujuan Pembelajaran (TP).'],
    ['2. Gunakan sheet "NILAI TAMBAHAN" untuk mengisi nilai STS, Proyek, dan SAS.'],
    ['3. Rentang nilai yang valid adalah 0 sampai 100. Kosongkan sel jika siswa belum mengikuti penilaian (jangan diisi 0 jika belum dinilai).'],
    ['4. JANGAN mengubah kolom NISN, urutan header TP, maupun data pada sheet IDENTITAS agar sistem dapat mencocokkan nilai dengan tepat.'],
    ['5. Setelah selesai mengisi, simpan file dan unggah kembali pada menu Input Nilai di aplikasi E-NILAI TP.'],
  ];
  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 95 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'PETUNJUK');

  const safeClass = classroom.name.replace(/\s+/g, '_');
  const safeSubject = subject.name.replace(/\s+/g, '_');
  XLSX.writeFile(wb, `Template_Nilai_${safeClass}_${safeSubject}.xlsx`);
}

export interface GradeImportTpChange {
  studentId: string;
  studentName: string;
  nisn: string;
  tpId: string;
  tpCode: string;
  oldScore: number | null;
  newScore: number | null;
  isOverwrite: boolean;
}

export interface GradeImportAddChange {
  studentId: string;
  studentName: string;
  nisn: string;
  sts: number | null;
  proyek: number | null;
  sas: number | null;
  oldSts: number | null;
  oldProyek: number | null;
  oldSas: number | null;
  isOverwrite: boolean;
}

export interface GradeImportPreview {
  tpChanges: GradeImportTpChange[];
  addChanges: GradeImportAddChange[];
  errors: string[];
  warnings: string[];
  overwriteCount: number;
  metadataMismatch: boolean;
}

export async function parseGradeImportFile(params: {
  file: File;
  classroom: Classroom;
  subject: Subject;
  semesterId: string;
  students: Student[];
  tps: MasterTP[];
  existingTpScores: TpScore[];
  existingAddScores: AdditionalScore[];
}): Promise<GradeImportPreview> {
  const {
    file,
    classroom,
    subject,
    semesterId,
    students,
    tps,
    existingTpScores,
    existingAddScores,
  } = params;

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', raw: false });

  const errors: string[] = [];
  const warnings: string[] = [];
  let metadataMismatch = false;

  // Read metadata from IDENTITAS sheet if present
  const tpCodeToIdMap = new Map<string, string>();
  const wsIdentitas = wb.Sheets['IDENTITAS'];
  if (wsIdentitas) {
    const idRows = XLSX.utils.sheet_to_json<string[]>(wsIdentitas, { header: 1, defval: '' });
    let inTpSection = false;
    for (const row of idRows) {
      const key = String(row[0] ?? '').trim();
      const val = String(row[1] ?? '').trim();
      if (key === 'CLASS_ID' && val && val !== classroom.id) {
        metadataMismatch = true;
        warnings.push('ID Kelas pada template berbeda dengan kelas yang sedang aktif.');
      }
      if (key === 'SUBJECT_ID' && val && val !== subject.id) {
        metadataMismatch = true;
        warnings.push('ID Mata Pelajaran pada template berbeda dengan mapel yang sedang aktif.');
      }
      if (key === 'SEMESTER_ID' && val && val !== semesterId) {
        metadataMismatch = true;
        warnings.push('ID Semester pada template berbeda dengan semester yang sedang aktif.');
      }
      if (key === 'DAFTAR MASTER TP') {
        inTpSection = true;
        continue;
      }
      if (inTpSection && key && val) {
        tpCodeToIdMap.set(key.toUpperCase(), val);
      }
    }
  } else {
    warnings.push('Sheet IDENTITAS tidak ditemukan; sistem mencocokkan TP berdasarkan kode TP aktif.');
  }

  const studentByNisn = new Map<string, Student>();
  for (const s of students) {
    studentByNisn.set(normalizeNisn(s.nisn), s);
  }

  const tpById = new Map<string, MasterTP>();
  const tpByCode = new Map<string, MasterTP>();
  for (const tp of tps) {
    tpById.set(tp.id, tp);
    tpByCode.set(tp.code.trim().toUpperCase(), tp);
  }

  const tpChanges: GradeImportTpChange[] = [];
  const addChanges: GradeImportAddChange[] = [];
  let overwriteCount = 0;

  // Parse Sheet: NILAI SUMATIF TP
  const wsTp = wb.Sheets['NILAI SUMATIF TP'];
  if (!wsTp) {
    errors.push('Sheet "NILAI SUMATIF TP" tidak ditemukan dalam file Excel.');
  } else {
    const tpRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsTp, {
      defval: '',
      raw: false,
    });

    if (tpRows.length > 0) {
      const headerKeys = Object.keys(tpRows[0]).filter(
        (k) => !['NO', 'NISN', 'NAMA SISWA', 'NAMA'].includes(k.trim().toUpperCase())
      );

      // Resolve columns to MasterTP
      const colTpMap: Array<{ colKey: string; tp: MasterTP }> = [];
      for (const colKey of headerKeys) {
        const upper = colKey.trim().toUpperCase();
        const mappedId = tpCodeToIdMap.get(upper);
        const resolvedTp = (mappedId ? tpById.get(mappedId) : undefined) ?? tpByCode.get(upper);
        if (!resolvedTp) {
          warnings.push(`Kolom "${colKey}" tidak cocok dengan Master TP aktif dan dilewati.`);
        } else {
          colTpMap.push({ colKey, tp: resolvedTp });
        }
      }

      tpRows.forEach((row, idx) => {
        const rowNum = idx + 2;
        const norm: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(row)) {
          norm[k.trim().toUpperCase()] = v;
        }
        const nisn = normalizeNisn(norm['NISN']);
        const namaRaw = String(norm['NAMA SISWA'] ?? norm['NAMA'] ?? '').trim();
        if (!nisn && !namaRaw) return;

        const student = studentByNisn.get(nisn);
        if (!student) {
          errors.push(
            `Sheet NILAI SUMATIF TP baris ${rowNum}: Siswa dengan NISN "${nisn || '-'}" (${namaRaw}) tidak ditemukan di kelas ${classroom.name}.`
          );
          return;
        }

        for (const { colKey, tp } of colTpMap) {
          const parsed = parseScoreCell(row[colKey]);
          if (parsed.error) {
            errors.push(
              `Sheet NILAI SUMATIF TP baris ${rowNum} (${student.name}, ${tp.code}): ${parsed.error}.`
            );
            continue;
          }
          const existing = existingTpScores.find(
            (s) => s.studentId === student.id && s.tpId === tp.id
          );
          const oldScore = existing?.score ?? null;
          const newScore = parsed.value;
          if (oldScore !== newScore) {
            const isOverwrite = oldScore !== null && newScore !== null && oldScore !== newScore;
            if (isOverwrite) overwriteCount++;
            // Only overwrite or clear if newScore is non-null OR oldScore was non-null and cell explicitly cleared
            if (newScore !== null || oldScore !== null) {
              tpChanges.push({
                studentId: student.id,
                studentName: student.name,
                nisn: student.nisn,
                tpId: tp.id,
                tpCode: tp.code,
                oldScore,
                newScore,
                isOverwrite,
              });
            }
          }
        }
      });
    }
  }

  // Parse Sheet: NILAI TAMBAHAN
  const wsAdd = wb.Sheets['NILAI TAMBAHAN'];
  if (wsAdd) {
    const addRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsAdd, {
      defval: '',
      raw: false,
    });
    addRows.forEach((row, idx) => {
      const rowNum = idx + 2;
      const norm: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        norm[k.trim().toUpperCase()] = v;
      }
      const nisn = normalizeNisn(norm['NISN']);
      const namaRaw = String(norm['NAMA SISWA'] ?? norm['NAMA'] ?? '').trim();
      if (!nisn && !namaRaw) return;

      const student = studentByNisn.get(nisn);
      if (!student) {
        errors.push(
          `Sheet NILAI TAMBAHAN baris ${rowNum}: Siswa dengan NISN "${nisn || '-'}" (${namaRaw}) tidak ditemukan.`
        );
        return;
      }

      const stsParsed = parseScoreCell(norm['STS']);
      const proyekParsed = parseScoreCell(norm['PROYEK']);
      const sasParsed = parseScoreCell(norm['SAS']);

      if (stsParsed.error) {
        errors.push(`Sheet NILAI TAMBAHAN baris ${rowNum} (${student.name}, STS): ${stsParsed.error}`);
      }
      if (proyekParsed.error) {
        errors.push(
          `Sheet NILAI TAMBAHAN baris ${rowNum} (${student.name}, PROYEK): ${proyekParsed.error}`
        );
      }
      if (sasParsed.error) {
        errors.push(`Sheet NILAI TAMBAHAN baris ${rowNum} (${student.name}, SAS): ${sasParsed.error}`);
      }
      if (stsParsed.error || proyekParsed.error || sasParsed.error) return;

      const existing = existingAddScores.find(
        (a) =>
          a.studentId === student.id &&
          a.subjectId === subject.id &&
          a.semesterId === semesterId
      );
      const oldSts = existing?.sts ?? null;
      const oldProyek = existing?.proyek ?? null;
      const oldSas = existing?.sas ?? null;

      const changed =
        oldSts !== stsParsed.value ||
        oldProyek !== proyekParsed.value ||
        oldSas !== sasParsed.value;

      if (changed) {
        const isOverwrite =
          (oldSts !== null && stsParsed.value !== null && oldSts !== stsParsed.value) ||
          (oldProyek !== null && proyekParsed.value !== null && oldProyek !== proyekParsed.value) ||
          (oldSas !== null && sasParsed.value !== null && oldSas !== sasParsed.value);

        if (isOverwrite) overwriteCount++;

        addChanges.push({
          studentId: student.id,
          studentName: student.name,
          nisn: student.nisn,
          sts: stsParsed.value,
          proyek: proyekParsed.value,
          sas: sasParsed.value,
          oldSts,
          oldProyek,
          oldSas,
          isOverwrite,
        });
      }
    });
  }

  return {
    tpChanges,
    addChanges,
    errors,
    warnings,
    overwriteCount,
    metadataMismatch,
  };
}

export function downloadAnalysisReportExcel(params: {
  school: SchoolProfile;
  academicYearLabel: string;
  semesterName: string;
  classroom: Classroom;
  subject: Subject;
  tps: MasterTP[];
  results: StudentAnalysisResult[];
  classSummary: ClassTpSummary[];
}) {
  const {
    school,
    academicYearLabel,
    semesterName,
    classroom,
    subject,
    tps,
    results,
    classSummary,
  } = params;

  const sortedTps = [...tps].sort((a, b) => a.order - b.order);
  const wb = XLSX.utils.book_new();

  const headerInfo = [
    ['LAPORAN ANALISIS NILAI & KETERCAPAIAN TUJUAN PEMBELAJARAN (E-NILAI TP)'],
    [`Sekolah: ${school.schoolName}`, '', `Kelas: ${classroom.name}`, `Mata Pelajaran: ${subject.name}`],
    [`Guru: ${school.teacherName}`, '', `Tahun Ajaran: ${academicYearLabel}`, `Semester: ${semesterName}`],
    [],
  ];

  const tableHeader = [
    'NO',
    'NISN',
    'NIS',
    'NAMA SISWA',
    ...sortedTps.map((tp) => tp.code),
    'RATA-RATA TP',
    'STS',
    'PROYEK',
    'SAS',
    'NILAI RAPOR',
    'TP TERTINGGI',
    'NILAI TERTINGGI',
    'DESKRIPSI TP TERTINGGI',
    'TP TERENDAH',
    'NILAI TERENDAH',
    'DESKRIPSI TP TERENDAH',
  ];

  const tableRows: Array<Array<string | number>> = [tableHeader];

  results.forEach((res, idx) => {
    const row: Array<string | number> = [
      idx + 1,
      res.student.nisn,
      res.student.nis,
      res.student.name,
      ...sortedTps.map((tp) => {
        const val = res.tpScoresMap[tp.id];
        return val !== null && val !== undefined ? val : '';
      }),
      res.tpAverage !== null ? res.tpAverage : '',
      res.sts !== null ? res.sts : '',
      res.proyek !== null ? res.proyek : '',
      res.sas !== null ? res.sas : '',
      res.reportScore !== null ? res.reportScore : 'Belum Lengkap',
      res.highestTps.map((t) => t.tp.code).join(', ') || '-',
      res.highestScore !== null ? res.highestScore : '',
      res.finalHighestDesc || '-',
      res.lowestTps.map((t) => t.tp.code).join(', ') || '-',
      res.lowestScore !== null ? res.lowestScore : '',
      res.finalLowestDesc || '-',
    ];
    tableRows.push(row);
  });

  const wsMain = XLSX.utils.aoa_to_sheet([...headerInfo, ...tableRows]);
  wsMain['!cols'] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 12 },
    { wch: 30 },
    ...sortedTps.map(() => ({ wch: 10 })),
    { wch: 14 },
    { wch: 8 },
    { wch: 8 },
    { wch: 8 },
    { wch: 13 },
    { wch: 16 },
    { wch: 15 },
    { wch: 45 },
    { wch: 16 },
    { wch: 15 },
    { wch: 45 },
  ];

  // Ensure NISN & NIS remain text
  results.forEach((res, idx) => {
    const r = headerInfo.length + 1 + idx;
    setCellText(wsMain, XLSX.utils.encode_cell({ r, c: 1 }), res.student.nisn);
    setCellText(wsMain, XLSX.utils.encode_cell({ r, c: 2 }), res.student.nis);
  });

  XLSX.utils.book_append_sheet(wb, wsMain, 'ANALISIS NILAI');

  // Sheet 2: Ringkasan TP Kelas
  const summaryRows: Array<Array<string | number>> = [
    [
      'KODE TP',
      'BAB',
      'DESKRIPSI TUJUAN PEMBELAJARAN',
      'SISWA DINILAI',
      'RATA-RATA',
      'TERENDAH',
      'TERTINGGI',
      'OPTIMAL (>=75)',
      'PERLU PENINGKATAN (<75)',
    ],
    ...classSummary.map((item) => [
      item.tp.code,
      item.tp.bab,
      item.tp.deskripsi,
      `${item.scoredCount}/${item.totalStudents}`,
      item.average !== null ? item.average : '-',
      item.min !== null ? item.min : '-',
      item.max !== null ? item.max : '-',
      item.optimalCount,
      item.needsSupportCount,
    ]),
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 12 },
    { wch: 24 },
    { wch: 54 },
    { wch: 15 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'RINGKASAN TP');

  const safeClass = classroom.name.replace(/\s+/g, '_');
  const safeSubject = subject.name.replace(/\s+/g, '_');
  XLSX.writeFile(wb, `Laporan_Analisis_Nilai_${safeClass}_${safeSubject}.xlsx`);
}

export function downloadERaporExcel(params: {
  classroom: Classroom;
  subject: Subject;
  tps: MasterTP[];
  results: StudentAnalysisResult[];
}) {
  const { classroom, subject, tps, results } = params;
  const sortedTps = [...tps].sort((a, b) => a.order - b.order);
  const wb = XLSX.utils.book_new();

  // Exact e-Rapor Impor Column Format: NO, NISN, NAMA SISWA, NILAI RAPOR, [Kode TP...]
  const headers = ['NO', 'NISN', 'NAMA SISWA', 'NILAI RAPOR', ...sortedTps.map((tp) => tp.code)];
  const rows: Array<Array<string | number>> = [headers];

  results.forEach((res, idx) => {
    rows.push([
      idx + 1,
      res.student.nisn,
      res.student.name,
      res.reportScore !== null ? res.reportScore : '',
      ...sortedTps.map((tp) => res.eraporCodes[tp.id] ?? ''),
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 36 },
    { wch: 14 },
    ...sortedTps.map(() => ({ wch: 10 })),
  ];

  // Enforce NISN as text and NILAI RAPOR as numeric format
  results.forEach((res, idx) => {
    const r = idx + 1;
    setCellText(ws, XLSX.utils.encode_cell({ r, c: 1 }), res.student.nisn);
    if (res.reportScore !== null) {
      ws[XLSX.utils.encode_cell({ r, c: 3 })] = {
        t: 'n',
        v: res.reportScore,
        z: Number.isInteger(res.reportScore) ? '0' : '0.00',
      };
    }
  });

  XLSX.utils.book_append_sheet(wb, ws, 'IMPOR_ERAPOR');

  // Referensi Kode TP untuk verifikasi guru
  const tpRefRows = [
    ['KODE TP', 'BAB', 'DESKRIPSI TUJUAN PEMBELAJARAN', 'KETERANGAN KODE'],
    ...sortedTps.map((tp) => [tp.code, tp.bab, tp.deskripsi, 'T = Optimal, R = Perlu Peningkatan']),
  ];
  const wsRef = XLSX.utils.aoa_to_sheet(tpRefRows);
  wsRef['!cols'] = [{ wch: 12 }, { wch: 24 }, { wch: 56 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, wsRef, 'REFERENSI_TP');

  const safeClass = classroom.name.replace(/\s+/g, '_');
  const safeSubject = subject.name.replace(/\s+/g, '_');
  XLSX.writeFile(wb, `Format_Impor_eRapor_${safeClass}_${safeSubject}.xlsx`);
}

function makeUniqueSheetName(rawName: string, usedNames: Set<string>): string {
  const cleaned =
    rawName.replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').trim() || 'Mapel';
  let candidate = cleaned.slice(0, 31).trim();
  if (!usedNames.has(candidate.toLowerCase())) {
    usedNames.add(candidate.toLowerCase());
    return candidate;
  }
  let counter = 2;
  while (true) {
    const suffix = ` (${counter})`;
    const baseLen = Math.max(1, 31 - suffix.length);
    candidate = `${cleaned.slice(0, baseLen).trim()}${suffix}`;
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase());
      return candidate;
    }
    counter++;
  }
}

export function downloadMasterTpExcel(params: {
  school: SchoolProfile;
  academicYearLabel: string;
  semesterName: string;
  semesterId: string;
  classroom: Classroom;
  subjectsToExport: Subject[];
  allTps: MasterTP[];
  mode: 'single' | 'all';
}) {
  const {
    school,
    academicYearLabel,
    semesterName,
    semesterId,
    classroom,
    subjectsToExport,
    allTps,
    mode,
  } = params;

  if (subjectsToExport.length === 0) return;

  const wb = XLSX.utils.book_new();
  const usedSheetNames = new Set<string>();

  for (const sub of subjectsToExport) {
    const tpsForSub = allTps
      .filter(
        (t) =>
          t.classId === classroom.id &&
          t.subjectId === sub.id &&
          t.semesterId === semesterId
      )
      .sort((a, b) => a.order - b.order);

    const rows: Array<Array<string | number>> = [
      ['DAFTAR MASTER TUJUAN PEMBELAJARAN (TP)'],
      [
        `Sekolah: ${school.schoolName}`,
        '',
        `Kelas: ${classroom.name}`,
        `Mata Pelajaran: ${sub.name}`,
      ],
      [
        `Guru: ${school.teacherName}`,
        '',
        `Tahun Ajaran: ${academicYearLabel}`,
        `Semester: ${semesterName}`,
      ],
      [],
      ['NO', 'KODE TP', 'BAB', 'MATERI', 'DESKRIPSI TUJUAN PEMBELAJARAN'],
    ];

    if (tpsForSub.length === 0) {
      rows.push(['', '', '', '', 'Belum ada Tujuan Pembelajaran untuk mata pelajaran ini.']);
    } else {
      tpsForSub.forEach((tp, idx) => {
        rows.push([idx + 1, tp.code, tp.bab || '-', tp.materi || '-', tp.deskripsi]);
      });
    }

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 28 },
      { wch: 32 },
      { wch: 64 },
    ];

    const sheetName = makeUniqueSheetName(sub.name, usedSheetNames);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  const safeClass = classroom.name.replace(/\s+/g, '_');
  if (mode === 'single' && subjectsToExport[0]) {
    const safeSubject = subjectsToExport[0].name.replace(/\s+/g, '_');
    XLSX.writeFile(wb, `Master_TP_${safeClass}_${safeSubject}.xlsx`);
  } else {
    XLSX.writeFile(wb, `Master_TP_Semua_Mapel_${safeClass}.xlsx`);
  }
}

