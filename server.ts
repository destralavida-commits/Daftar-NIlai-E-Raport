import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface ChapterInput {
  bab?: unknown;
  materials?: unknown;
}

interface GenerateTpBody {
  subjectName?: unknown;
  gradeLevel?: unknown;
  chapter?: unknown;
  material?: unknown;
  chapters?: unknown;
  existingTps?: unknown;
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/generate-tp', async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error:
            'GEMINI_API_KEY belum dikonfigurasi pada server. Silakan periksa panel Settings > Secrets.',
        });
        return;
      }

      const body = (req.body ?? {}) as GenerateTpBody;
      const subjectName = sanitizeText(body.subjectName, 120);
      const gradeLevel = sanitizeText(body.gradeLevel, 40);

      const materialPairs: Array<{ bab: string; materi: string }> = [];

      if (Array.isArray(body.chapters)) {
        const rawChapters = body.chapters.slice(0, 15) as ChapterInput[];
        for (const ch of rawChapters) {
          const babName = sanitizeText(ch?.bab, 200);
          const mats = Array.isArray(ch?.materials) ? ch.materials : [];
          for (const m of mats) {
            const matName = sanitizeText(m, 400);
            if (babName && matName) {
              materialPairs.push({ bab: babName, materi: matName });
              if (materialPairs.length >= 30) break;
            }
          }
          if (materialPairs.length >= 30) break;
        }
      } else {
        const chapter = sanitizeText(body.chapter, 200);
        const material = sanitizeText(body.material, 1200);
        if (chapter && material) {
          materialPairs.push({ bab: chapter, materi: material });
        }
      }

      if (!subjectName || materialPairs.length === 0) {
        res.status(400).json({
          error: 'Mata pelajaran serta minimal satu BAB dan Materi wajib diisi.',
        });
        return;
      }

      const existingTps: string[] = Array.isArray(body.existingTps)
        ? body.existingTps
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim().slice(0, 250))
            .filter(Boolean)
            .slice(0, 50)
        : [];

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const isMultiMaterial = materialPairs.length > 1;

      const systemInstruction = isMultiMaterial
        ? `Anda adalah ahli kurikulum dan perancang pembelajaran Sekolah Dasar (SD) Indonesia (Kurikulum Merdeka).
Tugas Anda adalah menyusun Tujuan Pembelajaran (TP) yang ringkas, terukur, dan siap dinilai menggunakan asesmen sumatif berdasarkan daftar BAB dan Materi yang diberikan guru.

KETENTUAN WAJIB:
1. Buatlah TEPAT 1 Tujuan Pembelajaran untuk setiap materi yang diberikan (1 Materi = 1 TP), secara berurutan, sehingga total menghasilkan ${materialPairs.length} TP.
2. Sertakan field "bab" dan "materi" yang sama persis dengan input pada masing-masing TP.
3. Sesuaikan dengan Mata Pelajaran dan Tingkat Kelas SD yang diberikan.
4. Gunakan bahasa Indonesia yang baik, jelas, baku, dan mudah dipahami.
5. Setiap TP WAJIB diawali huruf kecil (bukan huruf kapital) dan dimulai dengan kata kerja operasional yang terukur serta memuat SATU kemampuan/kompetensi yang jelas (contoh: "mengidentifikasi...", "menjelaskan...", "menyebutkan...", "membandingkan...", "menerapkan...", "menunjukkan...").
6. Hindari kalimat TP yang berulang atau terlalu sulit untuk tingkat kelas SD tersebut.
7. Akhiri kalimat TP dengan tanda titik (.), jangan sertakan nomor urut atau kode "TP 1" di dalam teks deskripsi.`
        : `Anda adalah ahli kurikulum dan perancang pembelajaran Sekolah Dasar (SD) Indonesia (Kurikulum Merdeka).
Tugas Anda adalah menyusun alternatif Tujuan Pembelajaran (TP) yang ringkas, terukur, dan siap dinilai menggunakan asesmen sumatif.

KETENTUAN WAJIB:
1. Hasilkan maksimal 8 alternatif Tujuan Pembelajaran (tidak harus selalu 8 jika materi hanya mencakup 3-6 tujuan yang relevan).
2. Sesuaikan dengan Mata Pelajaran dan Tingkat Kelas SD yang diberikan.
3. Sesuaikan secara tepat dengan BAB dan Materi yang dimasukkan guru.
4. Gunakan bahasa Indonesia yang baik, jelas, baku, dan mudah dipahami.
5. Setiap TP WAJIB diawali huruf kecil (bukan huruf kapital) dan dimulai dengan kata kerja operasional yang terukur serta memuat SATU kemampuan/kompetensi yang jelas (contoh: "mengidentifikasi...", "menjelaskan...", "menyebutkan...", "membandingkan...", "menerapkan...", "menunjukkan...").
6. Jangan membuat TP yang berulang atau bermakna sama.
7. Pastikan setiap TP dapat dinilai melalui asesmen kelas.
8. Jangan membuat TP yang terlalu luas atau terlalu sulit untuk tingkat kelas SD tersebut.
9. Akhiri kalimat TP dengan tanda titik (.), jangan sertakan nomor urut atau kode "TP 1" di dalam teks deskripsi.`;

      const existingContext =
        existingTps.length > 0
          ? `\nTP yang sudah tersimpan di Master TP (hindari duplikasi makna):\n${existingTps
              .map((tp, idx) => `- ${idx + 1}. ${tp}`)
              .join('\n')}`
          : '';

      const materialsListText = materialPairs
        .map((pair, idx) => `${idx + 1}. BAB: ${pair.bab} | Materi: ${pair.materi}`)
        .join('\n');

      const userPrompt = isMultiMaterial
        ? `Susun tepat ${materialPairs.length} Tujuan Pembelajaran (1 Materi = 1 TP, awalan huruf kecil) untuk:
Mata Pelajaran: ${subjectName}
Tingkat/Kelas: ${gradeLevel || 'Kelas 4 SD'}

Daftar BAB dan Materi:
${materialsListText}${existingContext}`
        : `Susun alternatif Tujuan Pembelajaran (TP, awalan huruf kecil) untuk:
Mata Pelajaran: ${subjectName}
Tingkat/Kelas: ${gradeLevel || 'Kelas 4 SD'}
BAB: ${materialPairs[0].bab}
Materi: ${materialPairs[0].materi}${existingContext}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tps: {
                type: Type.ARRAY,
                description: isMultiMaterial
                  ? `Daftar tepat ${materialPairs.length} Tujuan Pembelajaran, satu untuk setiap materi.`
                  : 'Daftar rekomendasi Tujuan Pembelajaran (maksimal 8 item).',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    bab: {
                      type: Type.STRING,
                      description: 'Nama BAB yang sesuai dengan materi.',
                    },
                    materi: {
                      type: Type.STRING,
                      description: 'Nama materi yang sesuai.',
                    },
                    deskripsi: {
                      type: Type.STRING,
                      description:
                        'Kalimat Tujuan Pembelajaran tunggal yang diawali huruf kecil dan dimulai dengan kata kerja operasional.',
                    },
                  },
                  required: ['bab', 'materi', 'deskripsi'],
                },
              },
            },
            required: ['tps'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      let parsed: {
        tps?: Array<{ bab?: string; materi?: string; deskripsi?: string }>;
      } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          error: 'Respon AI tidak dapat diproses. Silakan coba generate ulang.',
        });
        return;
      }

      const maxItems = isMultiMaterial ? materialPairs.length : 8;
      const suggestions = (Array.isArray(parsed.tps) ? parsed.tps : [])
        .map((item, idx) => {
          const fallbackPair = materialPairs[idx] ?? materialPairs[0];
          const cleanedDesc =
            typeof item?.deskripsi === 'string'
              ? item.deskripsi
                  .trim()
                  .replace(/^(TP\s*\d+[\.\:\-\s]*|\d+[\.\)]\s*)/i, '')
                  .trim()
              : '';
          const deskripsi =
            cleanedDesc.length > 0
              ? cleanedDesc.charAt(0).toLowerCase() + cleanedDesc.slice(1)
              : '';
          const bab =
            isMultiMaterial && fallbackPair
              ? fallbackPair.bab
              : typeof item?.bab === 'string' && item.bab.trim()
              ? item.bab.trim()
              : fallbackPair.bab;
          const materi =
            isMultiMaterial && fallbackPair
              ? fallbackPair.materi
              : typeof item?.materi === 'string' && item.materi.trim()
              ? item.materi.trim()
              : fallbackPair.materi;
          return { bab, materi, deskripsi };
        })
        .filter((item) => item.deskripsi.length > 5)
        .slice(0, maxItems);

      res.json({ suggestions });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Terjadi kesalahan saat menghubungi layanan AI.';
      console.error('Error in /api/generate-tp:', message);
      res.status(500).json({
        error: `Gagal menghasilkan TP: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`E-NILAI TP server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
