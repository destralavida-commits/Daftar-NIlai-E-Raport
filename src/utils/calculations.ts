import type {
  AdditionalScore,
  ClassTpSummary,
  MasterTP,
  ReportDescription,
  RoundingMode,
  Student,
  StudentAnalysisResult,
  TpScore,
  WeightConfig,
} from '../types';

export const DEFAULT_WEIGHTS: Omit<WeightConfig, 'id' | 'subjectId' | 'semesterId' | 'updatedAt'> = {
  tpWeight: 40,
  stsWeight: 20,
  proyekWeight: 15,
  sasWeight: 25,
  roundingMode: 'nearest',
};

const PRESERVE_UPPERCASE_WORDS = [
  'Indonesia',
  'Pancasila',
  'NKRI',
  'UUD',
  'Bhinneka',
  'Tuhan',
  'Allah',
  'Bahasa',
  'IPA',
  'IPS',
  'PKn',
  'PPKn',
  'SBdP',
  'PJOK',
  'KPK',
  'FPB',
  'SD',
];

function formatTpPhrase(raw: string): string {
  const cleaned = raw.trim().replace(/\.+$/, '');
  if (!cleaned) return '';
  const firstWord = cleaned.split(/\s+/)[0] ?? '';
  const shouldKeepCase =
    PRESERVE_UPPERCASE_WORDS.some((w) => w.toLowerCase() === firstWord.toLowerCase()) ||
    /^[A-Z]{2,}$/.test(firstWord);
  if (shouldKeepCase) return cleaned;
  return cleaned.charAt(0).toLowerCase() + cleaned.slice(1);
}

function joinIndonesianList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} dan ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, dan ${items[items.length - 1]}`;
}

export function applyRounding(value: number, mode: RoundingMode): number {
  switch (mode) {
    case 'nearest':
      return Math.round(value);
    case 'ceil':
      return Math.ceil(value);
    case 'floor':
      return Math.floor(value);
    case 'two_decimals':
      return Math.round(value * 100) / 100;
  }
}

export function analyzeStudentGrades(params: {
  student: Student;
  tps: MasterTP[];
  tpScores: TpScore[];
  additionalScore?: AdditionalScore;
  weightConfig: WeightConfig;
  descriptionOverride?: ReportDescription;
}): StudentAnalysisResult {
  const { student, tps, tpScores, additionalScore, weightConfig, descriptionOverride } = params;
  const sortedTps = [...tps].sort((a, b) => a.order - b.order);

  const tpScoresMap: Record<string, number | null> = {};
  const scoredTps: Array<{ tp: MasterTP; score: number }> = [];

  for (const tp of sortedTps) {
    const found = tpScores.find((s) => s.studentId === student.id && s.tpId === tp.id);
    const val = found && typeof found.score === 'number' && !Number.isNaN(found.score) ? found.score : null;
    tpScoresMap[tp.id] = val;
    if (val !== null) {
      scoredTps.push({ tp, score: val });
    }
  }

  const tpAverage =
    scoredTps.length > 0
      ? scoredTps.reduce((sum, item) => sum + item.score, 0) / scoredTps.length
      : null;

  const sts =
    additionalScore && typeof additionalScore.sts === 'number' && !Number.isNaN(additionalScore.sts)
      ? additionalScore.sts
      : null;
  const proyek =
    additionalScore && typeof additionalScore.proyek === 'number' && !Number.isNaN(additionalScore.proyek)
      ? additionalScore.proyek
      : null;
  const sas =
    additionalScore && typeof additionalScore.sas === 'number' && !Number.isNaN(additionalScore.sas)
      ? additionalScore.sas
      : null;

  // Report Score completeness check: all components with weight > 0 must be filled
  const missingComponents: string[] = [];
  const totalWeight =
    weightConfig.tpWeight +
    weightConfig.stsWeight +
    weightConfig.proyekWeight +
    weightConfig.sasWeight;

  if (totalWeight !== 100) {
    missingComponents.push(`Total bobot harus 100% (saat ini ${totalWeight}%)`);
  }

  if (weightConfig.tpWeight > 0) {
    if (sortedTps.length === 0) {
      missingComponents.push('Belum ada Master TP');
    } else {
      const missingTps = sortedTps.filter((tp) => tpScoresMap[tp.id] === null);
      if (missingTps.length > 0) {
        missingComponents.push(
          `Nilai Sumatif ${missingTps.map((t) => t.code).join(', ')}`
        );
      }
    }
  }
  if (weightConfig.stsWeight > 0 && sts === null) {
    missingComponents.push('STS');
  }
  if (weightConfig.proyekWeight > 0 && proyek === null) {
    missingComponents.push('Proyek');
  }
  if (weightConfig.sasWeight > 0 && sas === null) {
    missingComponents.push('SAS');
  }

  let reportScore: number | null = null;
  let reportStatus: 'lengkap' | 'belum_lengkap' = 'belum_lengkap';

  if (missingComponents.length === 0 && totalWeight === 100) {
    const rawReport =
      ((tpAverage ?? 0) * weightConfig.tpWeight) / 100 +
      ((sts ?? 0) * weightConfig.stsWeight) / 100 +
      ((proyek ?? 0) * weightConfig.proyekWeight) / 100 +
      ((sas ?? 0) * weightConfig.sasWeight) / 100;
    reportScore = applyRounding(rawReport, weightConfig.roundingMode);
    reportStatus = 'lengkap';
  }

  // Analisis TP (hanya menggunakan nilai Sumatif TP, mengabaikan null)
  const hasEnoughForAnalysis =
    sortedTps.length === 1 ? scoredTps.length === 1 : scoredTps.length >= 2;

  let highestTps: Array<{ tp: MasterTP; score: number }> = [];
  let lowestTps: Array<{ tp: MasterTP; score: number }> = [];
  let highestScore: number | null = null;
  let lowestScore: number | null = null;
  let analysisStatus: 'lengkap' | 'belum_lengkap' = 'belum_lengkap';
  let autoHighestDesc = '';
  let autoLowestDesc = '';
  const eraporCodes: Record<string, 'T' | 'R' | ''> = {};

  for (const tp of sortedTps) {
    eraporCodes[tp.id] = '';
  }

  if (hasEnoughForAnalysis) {
    analysisStatus = 'lengkap';
    highestScore = Math.max(...scoredTps.map((item) => item.score));
    lowestScore = Math.min(...scoredTps.map((item) => item.score));

    highestTps = scoredTps.filter((item) => item.score === highestScore);
    lowestTps = scoredTps.filter((item) => item.score === lowestScore);

    const highestPhrases = highestTps.map((item) => formatTpPhrase(item.tp.deskripsi));
    const lowestPhrases = lowestTps.map((item) => formatTpPhrase(item.tp.deskripsi));

    autoHighestDesc = `Menunjukkan penguasaan sangat baik dalam ${joinIndonesianList(
      highestPhrases
    )}.`;

    if (highestScore === lowestScore && scoredTps.length > 1) {
      if (lowestScore >= 75) {
        autoLowestDesc = `Menunjukkan pencapaian merata pada seluruh TP yang dinilai; pertahankan konsistensi belajar.`;
      } else {
        autoLowestDesc = `Perlu meningkatkan kemampuan dalam ${joinIndonesianList(
          lowestPhrases
        )}.`;
      }
      // On e-Rapor, a single TP cannot be both T and R simultaneously
      for (const item of scoredTps) {
        eraporCodes[item.tp.id] = highestScore >= 75 ? 'T' : 'R';
      }
    } else if (sortedTps.length === 1) {
      autoLowestDesc =
        lowestScore < 75
          ? `Perlu meningkatkan kemampuan dalam ${joinIndonesianList(lowestPhrases)}.`
          : `Pertahankan penguasaan dalam ${joinIndonesianList(lowestPhrases)}.`;
      eraporCodes[scoredTps[0].tp.id] = highestScore >= 75 ? 'T' : 'R';
    } else {
      autoLowestDesc = `Perlu meningkatkan kemampuan dalam ${joinIndonesianList(
        lowestPhrases
      )}.`;
      for (const item of highestTps) {
        eraporCodes[item.tp.id] = 'T';
      }
      for (const item of lowestTps) {
        eraporCodes[item.tp.id] = 'R';
      }
    }
  }

  const isHighestEdited = Boolean(
    descriptionOverride?.highestCustom !== null &&
      descriptionOverride?.highestCustom !== undefined &&
      descriptionOverride.highestCustom.trim() !== ''
  );
  const isLowestEdited = Boolean(
    descriptionOverride?.lowestCustom !== null &&
      descriptionOverride?.lowestCustom !== undefined &&
      descriptionOverride.lowestCustom.trim() !== ''
  );

  const finalHighestDesc = isHighestEdited
    ? descriptionOverride!.highestCustom!
    : autoHighestDesc;
  const finalLowestDesc = isLowestEdited
    ? descriptionOverride!.lowestCustom!
    : autoLowestDesc;

  return {
    student,
    tpScoresMap,
    scoredTps,
    tpAverage: tpAverage !== null ? Math.round(tpAverage * 100) / 100 : null,
    sts,
    proyek,
    sas,
    reportScore,
    reportStatus,
    missingComponents,
    analysisStatus,
    highestTps,
    highestScore,
    lowestTps,
    lowestScore,
    autoHighestDesc,
    autoLowestDesc,
    finalHighestDesc,
    finalLowestDesc,
    isHighestEdited,
    isLowestEdited,
    eraporCodes,
  };
}

export function analyzeClassTpSummary(params: {
  tps: MasterTP[];
  students: Student[];
  tpScores: TpScore[];
}): ClassTpSummary[] {
  const { tps, students, tpScores } = params;
  const sortedTps = [...tps].sort((a, b) => a.order - b.order);

  return sortedTps.map((tp) => {
    const scoresForTp: number[] = [];
    for (const student of students) {
      const entry = tpScores.find((s) => s.studentId === student.id && s.tpId === tp.id);
      if (entry && typeof entry.score === 'number' && !Number.isNaN(entry.score)) {
        scoresForTp.push(entry.score);
      }
    }

    const scoredCount = scoresForTp.length;
    const average =
      scoredCount > 0
        ? Math.round((scoresForTp.reduce((a, b) => a + b, 0) / scoredCount) * 10) / 10
        : null;
    const min = scoredCount > 0 ? Math.min(...scoresForTp) : null;
    const max = scoredCount > 0 ? Math.max(...scoresForTp) : null;
    const optimalCount = scoresForTp.filter((s) => s >= 75).length;
    const needsSupportCount = scoresForTp.filter((s) => s < 75).length;

    return {
      tp,
      scoredCount,
      totalStudents: students.length,
      average,
      min,
      max,
      optimalCount,
      needsSupportCount,
    };
  });
}
