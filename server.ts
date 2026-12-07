import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(apiKey: string): GoogleGenAI {
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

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

function parseModelJson(rawText: string): { tps?: unknown[] } | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const tryParse = (candidate: string): { tps?: unknown[] } | null => {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (Array.isArray(parsed)) {
        return { tps: parsed };
      }
      if (parsed && typeof parsed === 'object') {
        return parsed as { tps?: unknown[] };
      }
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(withoutFence);
  if (direct) return direct;

  const firstBrace = withoutFence.indexOf('{');
  const lastBrace = withoutFence.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const objSlice = tryParse(withoutFence.slice(firstBrace, lastBrace + 1));
    if (objSlice) return objSlice;
  }

  const firstBracket = withoutFence.indexOf('[');
  const lastBracket = withoutFence.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    const arrSlice = tryParse(withoutFence.slice(firstBracket, lastBracket + 1));
    if (arrSlice) return arrSlice;
  }

  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/generate-tp', async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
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
            .map((item) => item.trim().slice(0, 100))
            .filter(Boolean)
            .slice(-10)
        : [];

      const ai = getAiClient(apiKey);
      const isMultiMaterial = materialPairs.length > 1;

      const systemInstruction = isMultiMaterial
        ? `Buat tepat ${materialPairs.length} kalimat TP SD Kurikulum Merdeka berurutan (1 materi = 1 TP). Bahasa baku, awali huruf kecil + kata kerja operasional, 1 kompetensi terukur, akhiri titik (.), tanpa nomor/kode.`
        : `Buat 4-5 alternatif kalimat TP SD Kurikulum Merdeka yang berbeda dan terukur. Bahasa baku, awali huruf kecil + kata kerja operasional, 1 kompetensi, akhiri titik (.), tanpa nomor/kode.`;

      const existingContext =
        existingTps.length > 0 ? `\nHindari duplikasi: ${existingTps.join('; ')}` : '';

      const userPrompt = isMultiMaterial
        ? `Mapel: ${subjectName} (${gradeLevel || 'Kelas 4 SD'})\n${materialPairs.map((pair, idx) => `${idx + 1}. ${pair.bab} - ${pair.materi}`).join('\n')}${existingContext}`
        : `Mapel: ${subjectName} (${gradeLevel || 'Kelas 4 SD'})\nBAB: ${materialPairs[0].bab}\nMateri: ${materialPairs[0].materi}${existingContext}`;

      let parsed: { tps?: unknown[] } | null = null;
      let lastErr: unknown = null;

      const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
      ];

      for (let attempt = 0; attempt < attempts.length; attempt += 1) {
        const { model, thinkingLevel } = attempts[attempt];
        try {
          const response = await ai.models.generateContent({
            model,
            contents: userPrompt,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  tps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.STRING,
                    },
                  },
                },
                required: ['tps'],
              },
            },
          });

          const rawText = response.text ?? '';
          parsed = parseModelJson(rawText);
          if (parsed && Array.isArray(parsed.tps) && parsed.tps.length > 0) {
            break;
          }
          lastErr = new Error('Format respon AI belum lengkap.');
        } catch (err) {
          lastErr = err;
          console.error(`Attempt ${attempt + 1} (${model}) error:`, err instanceof Error ? err.message : err);
        }

        if (attempt === 0) {
          await sleep(200);
        }
      }

      if (!parsed) {
        const reason =
          lastErr instanceof Error ? lastErr.message : 'Respon AI tidak dapat diproses.';
        const isSyntax = /unexpected token|not valid json|json\.parse|syntaxerror/i.test(reason);
        res.status(502).json({
          error: isSyntax
            ? 'Respon AI terpotong sementara. Silakan klik Buat dengan AI lagi.'
            : `Gagal menghasilkan TP: ${reason}`,
        });
        return;
      }

      const maxItems = isMultiMaterial ? materialPairs.length : 8;
      const suggestions = (Array.isArray(parsed.tps) ? parsed.tps : [])
        .map((rawItem, idx) => {
          const fallbackPair = materialPairs[idx] ?? materialPairs[0];
          const textVal =
            typeof rawItem === 'string'
              ? rawItem
              : rawItem && typeof rawItem === 'object' && 'deskripsi' in rawItem
                ? String((rawItem as { deskripsi?: unknown }).deskripsi ?? '')
                : '';
          const cleanedDesc = textVal
            .trim()
            .replace(/^(TP\s*\d+[\.\:\-\s]*|\d+[\.\)]\s*)/i, '')
            .trim();
          const deskripsi =
            cleanedDesc.length > 0
              ? cleanedDesc.charAt(0).toLowerCase() + cleanedDesc.slice(1)
              : '';
          return {
            bab: fallbackPair.bab,
            materi: fallbackPair.materi,
            deskripsi,
          };
        })
        .filter((item) => item.deskripsi.length > 5)
        .slice(0, maxItems);

      res.json({ suggestions });
    } catch (error) {
      const rawMessage =
        error instanceof Error ? error.message : 'Terjadi kesalahan saat menghubungi layanan AI.';
      console.error('Error in /api/generate-tp:', rawMessage);
      const isJsonOrTokenSyntaxError =
        /unexpected token|not valid json|json\.parse|syntaxerror/i.test(rawMessage);
      res.status(500).json({
        error: isJsonOrTokenSyntaxError
          ? 'Koneksi ke layanan AI terganggu sementara. Silakan coba lagi.'
          : `Gagal menghasilkan TP: ${rawMessage}`,
      });
    }
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const message = err instanceof Error ? err.message : 'Permintaan tidak valid.';
      console.error('API middleware error:', message);
      res.status(400).json({ error: 'Format data permintaan ke server tidak valid.' });
      return;
    }
    next(err);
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
