import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

interface ReferenceAyahPayload {
  numberInSurah: number;
  surahName: string;
  text: string;
}

interface EvaluateRecitationRequest {
  audioBase64?: string;
  mimeType?: string;
  ayahs?: ReferenceAyahPayload[];
}

interface EvaluatedWordItem {
  ref: string;
  status: 'ok' | 'missing' | 'wrong' | 'extra' | 'haraka';
  heard?: string;
  ayah: number;
}

interface GeminiRecitationResponse {
  correct: boolean;
  words: EvaluatedWordItem[];
}

const RECITATION_SYSTEM_INSTRUCTION = `هذا تسجيل لقارئ يسمّع من حفظه. قارن ما قاله بالنص المرجعي كلمةً كلمة. لا تصحح من عندك ولا تفترض الصواب. أعد JSON فقط:
{"correct": true/false, "words": [{"ref": "الكلمة", "status": "ok|missing|wrong|extra|haraka", "heard": "ما سمعته إن اختلف", "ayah": رقم الآية}]}
status=haraka فقط إذا سمعت بوضوح حركة إعرابية مختلفة (مثل الفتح بدل الضم) في كلمة صحيحة الحروف. تجاهل اختلاف الرسم العثماني والإملائي.
مهم جدًا:
- إذا كان التسجيل صامتًا أو غير مفهوم أو لم يقرأ القارئ شيئًا، ضع كل الكلمات المرجعية بحالة "missing" و "correct": false.
- حافظ على ترتيب كلمات النص المرجعي بدقة، واستخدم نفس رقم الآية المرفق مع كل آية.
- اجعل "correct": true فقط إذا لم توجد أي كلمة بحالة "missing" أو "wrong" أو "extra". (حالة "haraka" وحدها هي تنبيه ولا تجعل "correct" خطأً).`;

function sanitizeAudioMimeType(rawMime: string | undefined): string {
  const base = (rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  const allowed = new Set([
    'audio/webm',
    'audio/mp4',
    'audio/mpeg',
    'audio/mp3',
    'audio/ogg',
    'audio/wav',
    'audio/x-wav',
    'audio/aac',
    'audio/flac',
    'audio/m4a',
  ]);
  if (allowed.has(base)) {
    return base === 'audio/m4a' ? 'audio/mp4' : base;
  }
  return 'audio/webm';
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '25mb' }));

  // Server-side Gemini audio recitation evaluation (ephemeral: audio is never stored)
  app.post('/api/hifz/evaluate-recitation', async (req, res) => {
    try {
      const body = req.body as EvaluateRecitationRequest;
      const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const ayahs = Array.isArray(body?.ayahs) ? body.ayahs : [];

      if (!audioBase64 || audioBase64.length < 32) {
        res.status(400).json({ error: 'لم يتم استلام تسجيل صوتي صالح، يرجى المحاولة مرة أخرى.' });
        return;
      }

      if (ayahs.length === 0 || ayahs.length > 80) {
        res.status(400).json({ error: 'النص المرجعي للتسميع غير صالح.' });
        return;
      }

      const validAyahs = ayahs.filter(
        (a) =>
          a &&
          typeof a.numberInSurah === 'number' &&
          typeof a.text === 'string' &&
          a.text.trim().length > 0
      );

      if (validAyahs.length === 0) {
        res.status(400).json({ error: 'النص المرجعي للتسميع فارغ.' });
        return;
      }

      const referenceLines = validAyahs
        .map((a) => `[آية ${a.numberInSurah} - ${a.surahName || ''}]: ${a.text.trim()}`)
        .join('\n');

      const promptText = `النص المرجعي المطلوب تسميعه:\n${referenceLines}\n\nاستمع للتسجيل الصوتي وقارنه بالنص المرجعي كلمةً كلمة بدقة، ثم أعد النتيجة بصيغة JSON فقط حسب المطلوب.`;

      const mimeType = sanitizeAudioMimeType(body.mimeType);
      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: RECITATION_SYSTEM_INSTRUCTION,
        input: [
          {
            type: 'audio',
            mime_type: mimeType,
            data: audioBase64,
          },
          {
            type: 'text',
            text: promptText,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              correct: { type: 'boolean' },
              words: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    ref: { type: 'string' },
                    status: {
                      type: 'string',
                      enum: ['ok', 'missing', 'wrong', 'extra', 'haraka'],
                    },
                    heard: { type: 'string' },
                    ayah: { type: 'integer' },
                  },
                  required: ['ref', 'status', 'ayah'],
                },
              },
            },
            required: ['correct', 'words'],
          },
        },
      });

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        res.status(502).json({
          error: 'تعذّر تحليل التلاوة من الخادم، يرجى إعادة المحاولة أو استخدام التسميع الذاتي.',
        });
        return;
      }

      let parsed: GeminiRecitationResponse;
      try {
        parsed = JSON.parse(rawOutput) as GeminiRecitationResponse;
      } catch {
        res.status(502).json({
          error: 'تعذّرت قراءة نتيجة التصحيح الآلي، يرجى إعادة المحاولة.',
        });
        return;
      }

      const validStatuses = new Set(['ok', 'missing', 'wrong', 'extra', 'haraka']);
      const sanitizedWords: EvaluatedWordItem[] = Array.isArray(parsed.words)
        ? parsed.words
            .filter((w) => w && typeof w.ref === 'string')
            .map((w) => ({
              ref: w.ref,
              status: validStatuses.has(w.status) ? w.status : 'ok',
              heard: typeof w.heard === 'string' && w.heard.trim() ? w.heard.trim() : undefined,
              ayah: typeof w.ayah === 'number' ? w.ayah : validAyahs[0].numberInSurah,
            }))
        : [];

      const hasBlockingError = sanitizedWords.some(
        (w) => w.status === 'missing' || w.status === 'wrong'
      );

      res.json({
        correct: sanitizedWords.length > 0 ? !hasBlockingError : Boolean(parsed.correct),
        words: sanitizedWords,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (message === 'MISSING_GEMINI_API_KEY') {
        res.status(503).json({
          error: 'خدمة التسميع الصوتي غير مهيأة حاليًا (مفتاح Gemini غير متوفر)، يمكنك التسميع الذاتي الآن.',
        });
        return;
      }
      console.error('Gemini recitation evaluation error:', message);
      res.status(500).json({
        error: 'حدث خطأ أثناء تحليل التلاوة بالصوت، يرجى إعادة المحاولة أو استخدام التسميع الذاتي.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        hmr: false,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Waqf server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
