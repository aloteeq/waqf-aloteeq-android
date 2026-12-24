import React, { useEffect, useRef, useState } from 'react';
import { apiUrl } from '../../native/adhanNative';
import {
  AlertCircle,
  Check,
  Eye,
  Mic,
  RotateCcw,
  Square,
  Volume2,
  WifiOff,
} from 'lucide-react';
import type {
  HifzReciteGrade,
  HifzVoiceEvaluationResult,
  HifzVoiceWordResult,
  HifzVoiceWordStatus,
  QuranAyah,
} from '../../types';
import {
  extractFirstTwoWordsHint,
  stripApiBasmalahForRecitation,
} from '../../services/hifzService';
import { formatUthmaniForHafs, toArabicDigits } from '../../utils/arabic';
import { playAyahsRecitation, type SequentialAudioController } from '../../utils/hifzAudio';
import { AyahEndMedallion } from '../Ornaments';

const MIC_EXPLAINED_KEY = 'waqf_hifz_mic_explained_v1';
const SILENCE_THRESHOLD = 0.018;
const SPEECH_THRESHOLD = 0.032;
const SILENCE_STOP_MS = 3000;
const INITIAL_NO_SPEECH_TIMEOUT_MS = 10000;

export interface VoiceAttemptSummary {
  passed: boolean;
  errorAyahNumbersInSurah: number[];
  wrongWordCount: number;
  harakaCount: number;
}

interface HifzVoiceReciterProps {
  studentName: string;
  ayahs: QuranAyah[];
  stepId: string;
  previousErrorsOnStep: number;
  passButtonLabel?: string;
  allowSoftManualPass?: boolean; // true for full page/wird (allows <2 errors in manual), false for strict segment
  onAttemptRecorded: (summary: VoiceAttemptSummary) => void;
  onPass: () => void;
}

function renderHafsWithWaqf(text: string): React.ReactNode {
  const formatted = formatUthmaniForHafs(text);
  const parts = formatted.split(/([ \u00A0]?[\u06D6-\u06DC\u06E9])/g);
  if (parts.length === 1) return formatted;
  return parts.map((part, idx) => {
    if (!part) return null;
    if (idx % 2 === 1) {
      return (
        <span key={idx} className="waqf">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function normalizeBareArabic(word: string): string {
  return word
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}

interface AlignedDisplayToken {
  key: string;
  displayText: string; // Always from IndexedDB for ref words; heard/ref for extra words
  status: HifzVoiceWordStatus;
  heard?: string;
  isExtra?: boolean;
}

interface AlignedAyahDisplay {
  ayah: QuranAyah;
  tokens: AlignedDisplayToken[];
  hasBlockingError: boolean;
}

/**
 * Aligns Gemini's word evaluation strictly onto the verbatim IndexedDB Uthmani text
 * so Quranic letters are ALWAYS rendered from IndexedDB in KFGQPC Hafs.
 */
function alignResultToIndexedDbAyahs(
  ayahs: QuranAyah[],
  geminiWords: HifzVoiceWordResult[]
): AlignedAyahDisplay[] {
  const wordsByAyah = new Map<number, HifzVoiceWordResult[]>();
  for (const w of geminiWords) {
    const arr = wordsByAyah.get(w.ayah) ?? [];
    arr.push(w);
    wordsByAyah.set(w.ayah, arr);
  }

  let globalCursor = 0;

  return ayahs.map((ayah) => {
    const cleanText = stripApiBasmalahForRecitation(ayah);
    const refTokens = cleanText.split(/\s+/).filter(Boolean);

    // Prefer words explicitly tagged with this ayah's numberInSurah; fallback to sequential stream
    const tagged = wordsByAyah.get(ayah.numberInSurah);
    const stream =
      tagged && tagged.length > 0
        ? tagged
        : geminiWords.slice(globalCursor, globalCursor + refTokens.length + 4);

    let sIdx = 0;
    const displayTokens: AlignedDisplayToken[] = [];
    let hasBlockingError = false;

    for (let rIdx = 0; rIdx < refTokens.length; rIdx++) {
      const refWord = refTokens[rIdx];
      const refNorm = normalizeBareArabic(refWord);

      // Flush any leading 'extra' words before this reference word
      while (sIdx < stream.length && stream[sIdx].status === 'extra') {
        const extraItem = stream[sIdx];
        displayTokens.push({
          key: `${ayah.number}-extra-${sIdx}`,
          displayText: extraItem.heard || extraItem.ref,
          status: 'extra',
          heard: extraItem.heard || extraItem.ref,
          isExtra: true,
        });
        sIdx += 1;
      }

      // Match current reference word against stream[sIdx] or small lookahead window
      let matched: HifzVoiceWordResult | null = null;
      if (sIdx < stream.length) {
        const direct = stream[sIdx];
        const directNorm = normalizeBareArabic(direct.ref);
        if (directNorm === refNorm || refNorm.length === 0) {
          matched = direct;
          sIdx += 1;
        } else {
          // Check small lookahead of 2 items in case Gemini split/merged a particle
          let foundAt = -1;
          for (let look = 1; look <= 2 && sIdx + look < stream.length; look++) {
            if (normalizeBareArabic(stream[sIdx + look].ref) === refNorm) {
              foundAt = sIdx + look;
              break;
            }
          }
          if (foundAt !== -1) {
            matched = stream[foundAt];
            sIdx = foundAt + 1;
          } else {
            matched = direct;
            sIdx += 1;
          }
        }
      }

      const status: HifzVoiceWordStatus = matched ? matched.status : 'ok';
      if (status === 'missing' || status === 'wrong') {
        hasBlockingError = true;
      }

      displayTokens.push({
        key: `${ayah.number}-w-${rIdx}`,
        displayText: refWord,
        status,
        heard: matched?.heard,
      });
    }

    // Any trailing 'extra' words at end of this ayah
    while (sIdx < stream.length && stream[sIdx].status === 'extra') {
      const extraItem = stream[sIdx];
      displayTokens.push({
        key: `${ayah.number}-extra-end-${sIdx}`,
        displayText: extraItem.heard || extraItem.ref,
        status: 'extra',
        heard: extraItem.heard || extraItem.ref,
        isExtra: true,
      });
      sIdx += 1;
    }

    globalCursor += refTokens.length;

    return {
      ayah,
      tokens: displayTokens,
      hasBlockingError,
    };
  });
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(c)) {
      return c;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const str = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = str.indexOf(',');
      resolve(commaIdx >= 0 ? str.slice(commaIdx + 1) : str);
    };
    reader.onerror = () => reject(new Error('تعذّرت قراءة التسجيل الصوتي.'));
    reader.readAsDataURL(blob);
  });
}

export const HifzVoiceReciter: React.FC<HifzVoiceReciterProps> = ({
  studentName,
  ayahs,
  stepId,
  previousErrorsOnStep,
  passButtonLabel = 'الخطوة التالية',
  allowSoftManualPass = false,
  onAttemptRecorded,
  onPass,
}) => {
  const [mode, setMode] = useState<'voice' | 'manual'>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'manual' : 'voice'
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  // Voice recording states
  const [micExplained, setMicExplained] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MIC_EXPLAINED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showMicPrompt, setShowMicPrompt] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [silenceCountdownSec, setSilenceCountdownSec] = useState<number | null>(null);
  const [evalResult, setEvalResult] = useState<HifzVoiceEvaluationResult | null>(null);
  const [localErrorCount, setLocalErrorCount] = useState<number>(previousErrorsOnStep);

  // Al-Afasy playback for helping after 2 errors
  const [playingHelpAudio, setPlayingHelpAudio] = useState<boolean>(false);
  const [activeHelpAyahNum, setActiveHelpAyahNum] = useState<number | null>(null);
  const [helpAudioError, setHelpAudioError] = useState<string | null>(null);
  const helpAudioCtrlRef = useRef<SequentialAudioController | null>(null);

  // Manual self-recitation fallback states
  const [manualIdx, setManualIdx] = useState<number>(0);
  const [manualRevealed, setManualRevealed] = useState<boolean>(false);
  const [manualGrades, setManualGrades] = useState<
    Array<{ ayah: QuranAyah; grade: HifzReciteGrade }>
  >([]);
  const [manualDone, setManualDone] = useState<{
    passed: boolean;
    correct: number;
    hesitated: number;
    wrong: number;
    errorAyahs: number[];
  } | null>(null);

  // MediaRecorder / WebAudio refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const isStoppingRef = useRef<boolean>(false);

  // Sync online/offline listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Reset component state whenever stepId changes
  useEffect(() => {
    stopRecordingHardware();
    helpAudioCtrlRef.current?.stop();
    setPlayingHelpAudio(false);
    setActiveHelpAyahNum(null);
    setHelpAudioError(null);
    setEvalResult(null);
    setVoiceError(null);
    setIsRecording(false);
    setIsAnalyzing(false);
    setLocalErrorCount(previousErrorsOnStep);
    setManualIdx(0);
    setManualRevealed(false);
    setManualGrades([]);
    setManualDone(null);
  }, [stepId, previousErrorsOnStep]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecordingHardware();
      helpAudioCtrlRef.current?.stop();
    };
  }, []);

  function stopRecordingHardware() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setAudioLevel(0);
    setSilenceCountdownSec(null);
  }

  const analyzeRecordedBlob = async (blob: Blob, mimeType: string) => {
    if (!navigator.onLine) {
      setVoiceError('التسميع بالصوت يحتاج اتصالًا بالإنترنت، يمكنك التسميع الذاتي الآن.');
      return;
    }
    if (blob.size < 400) {
      setVoiceError('التسجيل قصير جدًا أو لم يُلتقط صوت، يرجى المحاولة مرة أخرى.');
      return;
    }

    setIsAnalyzing(true);
    setVoiceError(null);

    try {
      const audioBase64 = await blobToBase64(blob);
      const payloadAyahs = ayahs.map((a) => ({
        numberInSurah: a.numberInSurah,
        surahName: a.surah.name,
        text: stripApiBasmalahForRecitation(a),
      }));

      const res = await fetch(apiUrl('/api/hifz/evaluate-recitation'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: mimeType || blob.type || 'audio/webm',
          ayahs: payloadAyahs,
        }),
      });

      const data = (await res.json()) as HifzVoiceEvaluationResult & { error?: string };
      if (!res.ok) {
        throw new Error(
          data?.error || 'تعذّر تحليل التلاوة بالصوت، يمكنك إعادة المحاولة أو التسميع الذاتي.'
        );
      }

      const words = Array.isArray(data.words) ? data.words : [];
      const blockingWords = words.filter(
        (w) => w.status === 'missing' || w.status === 'wrong'
      );
      const harakaWords = words.filter((w) => w.status === 'haraka');
      const passed = blockingWords.length === 0 && Boolean(data.correct);

      const errorAyahNumbers = Array.from(new Set(blockingWords.map((w) => w.ayah)));

      setEvalResult({
        correct: passed,
        words,
      });

      if (!passed) {
        setLocalErrorCount((c) => c + 1);
      }

      onAttemptRecorded({
        passed,
        errorAyahNumbersInSurah: errorAyahNumbers,
        wrongWordCount: blockingWords.length,
        harakaCount: harakaWords.length,
      });
    } catch (err) {
      setVoiceError(
        err instanceof Error
          ? err.message
          : 'تعذّر الاتصال بخدمة التصحيح الآلي، يمكنك التسميع الذاتي الآن.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const stopRecordingNow = () => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        stopRecordingHardware();
        setIsRecording(false);
      }
    } else {
      stopRecordingHardware();
      setIsRecording(false);
    }
  };

  const startRecordingFlow = async () => {
    if (!navigator.onLine) {
      setVoiceError('التسميع بالصوت يحتاج اتصالًا بالإنترنت، يمكنك التسميع الذاتي الآن.');
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceError('المتصفح لا يدعم التسجيل الصوتي بالمايكروفون، يمكنك استخدام التسميع الذاتي.');
      return;
    }

    helpAudioCtrlRef.current?.stop();
    setPlayingHelpAudio(false);
    setEvalResult(null);
    setVoiceError(null);
    setShowMicPrompt(false);
    isStoppingRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      try {
        localStorage.setItem(MIC_EXPLAINED_KEY, '1');
        setMicExplained(true);
      } catch {
        // Ignore storage errors
      }

      const preferredMime = pickSupportedRecorderMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || preferredMime || 'audio/webm';
        const recordedBlob = new Blob(chunksRef.current, { type: finalMime });
        stopRecordingHardware();
        setIsRecording(false);
        void analyzeRecordedBlob(recordedBlob, finalMime);
      };

      recorder.start(250);
      setIsRecording(true);

      // WebAudio RMS silence detection (auto-stops after 3 seconds of silence)
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.fftSize);
        const startTs = performance.now();
        let speechDetected = false;
        let lastVoiceTs = startTs;

        const monitor = () => {
          if (isStoppingRef.current || !audioCtxRef.current) return;
          analyser.getByteTimeDomainData(dataArray);

          let sumSq = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const normalized = (dataArray[i] - 128) / 128;
            sumSq += normalized * normalized;
          }
          const rms = Math.sqrt(sumSq / dataArray.length);
          const scaledLevel = Math.min(1, rms * 6.5);
          setAudioLevel(scaledLevel);

          const nowTs = performance.now();
          if (rms >= SPEECH_THRESHOLD) {
            speechDetected = true;
            lastVoiceTs = nowTs;
            setSilenceCountdownSec(null);
          } else if (rms >= SILENCE_THRESHOLD && speechDetected) {
            lastVoiceTs = nowTs;
            setSilenceCountdownSec(null);
          } else if (speechDetected) {
            const silentMs = nowTs - lastVoiceTs;
            const remaining = Math.max(0, Math.ceil((SILENCE_STOP_MS - silentMs) / 1000));
            if (silentMs >= 600) {
              setSilenceCountdownSec(remaining);
            }
            if (silentMs >= SILENCE_STOP_MS) {
              stopRecordingNow();
              return;
            }
          } else if (nowTs - startTs >= INITIAL_NO_SPEECH_TIMEOUT_MS) {
            stopRecordingNow();
            return;
          }

          rafRef.current = requestAnimationFrame(monitor);
        };

        rafRef.current = requestAnimationFrame(monitor);
      }
    } catch {
      stopRecordingHardware();
      setIsRecording(false);
      setVoiceError(
        'لم يتم السماح بالوصول إلى المايكروفون. يمكنك تفعيله من إعدادات المتصفح أو استخدام «تسميع ذاتي».'
      );
    }
  };

  const handleMicButtonClick = () => {
    if (!micExplained && !showMicPrompt) {
      setShowMicPrompt(true);
      return;
    }
    void startRecordingFlow();
  };

  const handlePlayHelpAyahs = () => {
    if (playingHelpAudio) {
      helpAudioCtrlRef.current?.stop();
      setPlayingHelpAudio(false);
      setActiveHelpAyahNum(null);
      return;
    }

    // Play the ayahs that had errors, or all ayahs of this segment if unknown
    const errorAyahNums = evalResult
      ? new Set(
          evalResult.words
            .filter((w) => w.status === 'missing' || w.status === 'wrong')
            .map((w) => w.ayah)
        )
      : new Set<number>();

    const targetAyahs =
      errorAyahNums.size > 0
        ? ayahs.filter((a) => errorAyahNums.has(a.numberInSurah))
        : ayahs;

    setHelpAudioError(null);
    setPlayingHelpAudio(true);
    helpAudioCtrlRef.current = playAyahsRecitation(
      targetAyahs.length > 0 ? targetAyahs : ayahs,
      {
        onActiveAyah: (num) => setActiveHelpAyahNum(num),
        onEnded: () => {
          setPlayingHelpAudio(false);
          setActiveHelpAyahNum(null);
        },
        onError: (msg) => {
          setPlayingHelpAudio(false);
          setActiveHelpAyahNum(null);
          setHelpAudioError(msg);
        },
      }
    );
  };

  // Manual self-recitation handlers
  const handleManualGrade = (grade: HifzReciteGrade) => {
    const current = ayahs[manualIdx];
    if (!current) return;
    const nextGrades = [...manualGrades, { ayah: current, grade }];
    setManualGrades(nextGrades);

    if (manualIdx + 1 < ayahs.length) {
      setManualIdx((i) => i + 1);
      setManualRevealed(false);
    } else {
      const correct = nextGrades.filter((g) => g.grade === 'correct').length;
      const hesitated = nextGrades.filter((g) => g.grade === 'hesitated').length;
      const wrong = nextGrades.filter((g) => g.grade === 'wrong').length;
      const errorAyahs = nextGrades
        .filter((g) => g.grade === 'wrong' || g.grade === 'hesitated')
        .map((g) => g.ayah.numberInSurah);
      const passed = allowSoftManualPass ? wrong < 2 : wrong === 0;

      if (!passed) {
        setLocalErrorCount((c) => c + 1);
      }

      setManualDone({ passed, correct, hesitated, wrong, errorAyahs });
      onAttemptRecorded({
        passed,
        errorAyahNumbersInSurah: errorAyahs,
        wrongWordCount: wrong,
        harakaCount: hesitated,
      });
    }
  };

  const resetManual = () => {
    setManualIdx(0);
    setManualRevealed(false);
    setManualGrades([]);
    setManualDone(null);
  };

  const alignedAyahs = evalResult
    ? alignResultToIndexedDbAyahs(ayahs, evalResult.words)
    : [];
  const harakaAlertCount = evalResult
    ? evalResult.words.filter((w) => w.status === 'haraka').length
    : 0;
  const showListenHelpAfterTwoErrors = localErrorCount >= 2;

  return (
    <div className="space-y-4">
      {/* Mode Switcher: Voice Recitation vs Manual Self-Recitation */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-1 rounded-xl bg-[#EFE8DA] dark:bg-[#0D1613] p-1">
          <button
            type="button"
            onClick={() => setMode('voice')}
            className={`min-h-[40px] flex items-center gap-1.5 rounded-lg px-3.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'voice'
                ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                : 'text-[#4C5B53] dark:text-[#A4B3AB]'
            }`}
          >
            <Mic className="h-4 w-4" />
            <span>تسميع بالصوت</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (isRecording) stopRecordingNow();
              setMode('manual');
            }}
            className={`min-h-[40px] flex items-center gap-1.5 rounded-lg px-3.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'manual'
                ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                : 'text-[#4C5B53] dark:text-[#A4B3AB]'
            }`}
          >
            <Eye className="h-4 w-4" />
            <span>تسميع ذاتي</span>
          </button>
        </div>

        <span className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
          {toArabicDigits(ayahs.length)}{' '}
          {ayahs.length === 1 ? 'آية' : ayahs.length === 2 ? 'آيتان' : ayahs.length <= 10 ? 'آيات' : 'آية'}
        </span>
      </div>

      {/* ================= VOICE MODE ================= */}
      {mode === 'voice' && (
        <div className="space-y-4">
          {!isOnline && (
            <div className="rounded-2xl border border-[#B08D57]/40 bg-[#F4EDE0] dark:bg-[#231F14] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-bold text-[#7A5B2A] dark:text-[#E8CE97]">
                <WifiOff className="h-5 w-5 shrink-0" />
                <span>التسميع بالصوت يحتاج اتصالًا بالإنترنت، يمكنك التسميع الذاتي الآن</span>
              </div>
              <button
                type="button"
                onClick={() => setMode('manual')}
                className="min-h-[42px] rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-4 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                انتقل للتسميع الذاتي
              </button>
            </div>
          )}

          {/* First-time Microphone Permission Explanation */}
          {showMicPrompt && !isRecording && (
            <div className="rounded-2xl border border-[#143A2E]/30 bg-[#F4EDE0]/90 dark:border-[#C9A96E]/35 dark:bg-[#162720] p-5 text-center space-y-3">
              <p className="text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                نحتاج المايكروفون لنسمع تلاوتك ونصححها
              </p>
              <p className="text-xs text-[#5E6D65] dark:text-[#A4B3AB]">
                سيُرسل التسجيل الصوتي للتحليل فقط ولا يُحفظ أبدًا.
              </p>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void startRecordingFlow()}
                  className="min-h-[46px] rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 text-sm font-bold cursor-pointer"
                >
                  السماح وبدء التسميع
                </button>
                <button
                  type="button"
                  onClick={() => setShowMicPrompt(false)}
                  className="min-h-[46px] rounded-xl border border-[#B08D57]/35 px-4 text-sm font-bold text-[#5E6D65] dark:text-[#A4B3AB] cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}

          {/* Recording / Idle / Analyzing Stage (when no result shown yet) */}
          {!evalResult && (
            <div className="rounded-2xl border border-[#B08D57]/30 bg-[#FFFDF5] dark:bg-[#0F1B16] p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-5 min-h-[220px]">
              {isAnalyzing ? (
                <>
                  <div className="h-11 w-11 rounded-full border-3 border-[#B08D57]/30 border-t-[#143A2E] dark:border-t-[#C9A96E] animate-spin" />
                  <div className="space-y-1">
                    <p className="text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                      جارٍ مراجعة تلاوتك كلمةً كلمة…
                    </p>
                    <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                      لحظات قليلة وتظهر نتيجة التسميع
                    </p>
                  </div>
                </>
              ) : isRecording ? (
                <>
                  {/* Live Animated Voice Level Equalizer */}
                  <div className="flex items-end justify-center gap-1.5 h-14" aria-hidden="true">
                    {[0.45, 0.75, 1, 0.85, 0.6, 0.95, 0.7, 0.5].map((mult, idx) => {
                      const barPct = Math.max(16, Math.min(100, Math.round(audioLevel * 100 * mult + 14)));
                      return (
                        <span
                          key={idx}
                          className="w-2 rounded-full bg-[#143A2E] dark:bg-[#C9A96E] transition-all duration-75"
                          style={{ height: `${barPct}%` }}
                        />
                      );
                    })}
                  </div>

                  <div className="space-y-1">
                    <p className="text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                      تفضّل بالتلاوة الآن…
                    </p>
                    <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                      {silenceCountdownSec !== null
                        ? `صمت — سيتوقف التسجيل تلقائيًا خلال ${toArabicDigits(silenceCountdownSec)} ثوانٍ`
                        : 'يتوقف التسجيل تلقائيًا بعد ٣ ثوانٍ من الصمت، أو اضغط «انتهيت»'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={stopRecordingNow}
                    className="min-h-[52px] flex items-center gap-2 rounded-2xl bg-[#9E1B32] text-white px-8 text-base font-bold hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    <Square className="h-4 w-4 fill-current" />
                    <span>انتهيت</span>
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs sm:text-sm text-[#64726A] dark:text-[#9AA8A0]">
                    الآيات مخفية — اضغط الزر وسمّع من حفظك بصوت واضح
                  </p>

                  {/* Subtle first-2-words start cue so the student knows where the segment begins */}
                  {ayahs[0] && (
                    <p
                      dir="rtl"
                      className="font-quran text-xl sm:text-2xl text-[#8A6D3B] dark:text-[#C9A96E]"
                    >
                      يبدأ بـ: {renderHafsWithWaqf(extractFirstTwoWordsHint(ayahs[0]))} …
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={handleMicButtonClick}
                    className="min-h-[60px] flex items-center justify-center gap-3 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-9 text-lg font-bold hover:opacity-95 disabled:opacity-45 transition-opacity cursor-pointer"
                  >
                    <Mic className="h-6 w-6" />
                    <span>سمّع 🎙</span>
                  </button>
                </>
              )}

              {voiceError && (
                <div className="w-full rounded-xl border border-[#9E1B32]/30 bg-[#FCEAE8] dark:bg-[#2B171B] px-4 py-3 text-xs sm:text-sm font-semibold text-[#9E1B32] dark:text-[#F28B82] flex items-center justify-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{voiceError}</span>
                </div>
              )}
            </div>
          )}

          {/* Word-by-Word Result Rendered STRICTLY on IndexedDB Hafs Text */}
          {evalResult && (
            <div className="space-y-4">
              {/* Pass / Fail Banner */}
              {evalResult.correct ? (
                <div className="rounded-2xl border border-[#143A2E]/35 bg-[#E7F3EC] dark:border-[#7ED0A7]/35 dark:bg-[#142D22] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#143A2E] text-[#FAF6EE] dark:bg-[#7ED0A7] dark:text-[#0D1613]">
                      <Check className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#8CD6B1]">
                        ✓ أحسنت يا {studentName}
                      </div>
                      {harakaAlertCount > 0 && (
                        <div className="text-xs font-semibold text-[#B55900] dark:text-[#FFB74D]">
                          يوجد {toArabicDigits(harakaAlertCount)} تنبيه تشكيل (للتنبيه فقط ولا يمنع التقدم)
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onPass}
                    className="min-h-[46px] rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 text-sm sm:text-base font-bold hover:opacity-95 cursor-pointer whitespace-nowrap"
                  >
                    {passButtonLabel}
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#9E1B32]/35 bg-[#FCEAE8] dark:border-[#F28B82]/35 dark:bg-[#2B171B] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-base sm:text-lg font-bold text-[#9E1B32] dark:text-[#F28B82]">
                        عندك خطأ، أعد
                      </div>
                      <div className="text-xs text-[#7A2B36] dark:text-[#E5AEB3]">
                        راجع المواضع المعلّمة أدناه ثم أعد التسميع حتى يصح المقطع
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {showListenHelpAfterTwoErrors && (
                        <button
                          type="button"
                          onClick={handlePlayHelpAyahs}
                          className="min-h-[44px] flex items-center gap-1.5 rounded-xl border border-[#143A2E]/35 bg-[#FDFBF5] dark:bg-[#13201B] px-4 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
                        >
                          <Volume2 className="h-4 w-4" />
                          <span>{playingHelpAudio ? 'إيقاف التلاوة' : 'استمع للآية'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          helpAudioCtrlRef.current?.stop();
                          setPlayingHelpAudio(false);
                          setEvalResult(null);
                          void startRecordingFlow();
                        }}
                        className="min-h-[44px] flex items-center gap-1.5 rounded-xl bg-[#9E1B32] text-white px-5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>أعد التسميع</span>
                      </button>
                    </div>
                  </div>
                  {helpAudioError && (
                    <p className="text-xs text-[#9E1B32] dark:text-[#F28B82]">{helpAudioError}</p>
                  )}
                </div>
              )}

              {/* IndexedDB Reference Text with Word-by-Word Status Annotations */}
              <div
                dir="rtl"
                className="rounded-2xl border border-[#B08D57]/30 bg-[#FFFDF5] dark:bg-[#0F1B16] p-5 sm:p-6 space-y-4"
              >
                {alignedAyahs.map(({ ayah, tokens }) => (
                  <div
                    key={ayah.number}
                    className={`rounded-xl px-2 py-1.5 transition-colors ${
                      activeHelpAyahNum === ayah.number
                        ? 'bg-[#C9A96E]/20 dark:bg-[#C9A96E]/15'
                        : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-3 leading-[2.4]">
                      {tokens.map((tok) => {
                        if (tok.status === 'ok') {
                          return (
                            <span
                              key={tok.key}
                              className="font-quran text-2xl sm:text-[26px] text-[#1A241F] dark:text-[#F2ECE1]"
                            >
                              {renderHafsWithWaqf(tok.displayText)}
                            </span>
                          );
                        }

                        if (tok.status === 'missing') {
                          return (
                            <span
                              key={tok.key}
                              className="inline-flex flex-col items-center"
                            >
                              <span className="font-quran text-2xl sm:text-[26px] text-[#7D8A82] dark:text-[#7E8C84] underline decoration-2 underline-offset-4">
                                {renderHafsWithWaqf(tok.displayText)}
                              </span>
                              <span className="text-[10px] font-bold text-[#7D8A82] dark:text-[#8E9B94] leading-tight mt-0.5">
                                ناقصة
                              </span>
                            </span>
                          );
                        }

                        if (tok.status === 'haraka') {
                          return (
                            <span
                              key={tok.key}
                              className="inline-flex flex-col items-center"
                            >
                              <span className="font-quran text-2xl sm:text-[26px] text-[#C86400] dark:text-[#FFB74D]">
                                {renderHafsWithWaqf(tok.displayText)}
                              </span>
                              <span className="text-[10px] font-bold text-[#B55900] dark:text-[#FFB74D] leading-tight mt-0.5">
                                تنبيه تشكيل — تأكد من الحركة
                              </span>
                            </span>
                          );
                        }

                        // 'wrong' or 'extra'
                        return (
                          <span
                            key={tok.key}
                            className="inline-flex flex-col items-center"
                          >
                            <span
                              className={`font-quran text-2xl sm:text-[26px] text-[#B3261E] dark:text-[#F28B82] ${
                                tok.isExtra ? 'line-through opacity-85' : ''
                              }`}
                            >
                              {tok.isExtra
                                ? tok.displayText
                                : renderHafsWithWaqf(tok.displayText)}
                            </span>
                            {tok.heard && (
                              <span className="text-[11px] font-bold text-[#B3261E] dark:text-[#F28B82] leading-tight mt-0.5">
                                قلت: {tok.heard}
                              </span>
                            )}
                          </span>
                        );
                      })}
                      <AyahEndMedallion numberInSurah={ayah.numberInSurah} />
                    </div>
                  </div>
                ))}

                {/* Compact Legend */}
                <div className="pt-3 border-t border-[#B08D57]/20 flex flex-wrap items-center gap-4 text-[11px] text-[#64726A] dark:text-[#9AA8A0]">
                  <span className="underline text-[#7D8A82]">رمادي تحته خط: كلمة ناقصة</span>
                  <span className="text-[#B3261E] dark:text-[#F28B82]">أحمر: مبدّلة أو زائدة</span>
                  <span className="text-[#C86400] dark:text-[#FFB74D]">برتقالي: تنبيه تشكيل</span>
                </div>
              </div>
            </div>
          )}

          {/* Mandatory Privacy & Accuracy Disclaimer Note */}
          <p className="text-center text-[11px] leading-relaxed text-[#6B7A72] dark:text-[#9AA8A0]">
            التصحيح الآلي يكتشف الكلمات الناقصة والمبدلة، وتنبيهات التشكيل تقريبية، ولا يصحح أحكام التجويد. يُرسل التسجيل للتحليل ولا يُحفظ
          </p>
        </div>
      )}

      {/* ================= MANUAL SELF-RECITATION FALLBACK ================= */}
      {mode === 'manual' && (
        <div className="space-y-4">
          {manualDone ? (
            <div className="rounded-2xl border border-[#B08D57]/30 bg-[#FFFDF5] dark:bg-[#0F1B16] p-5 text-center space-y-4">
              {manualDone.passed ? (
                <>
                  <div className="text-xl font-bold text-[#143A2E] dark:text-[#8CD6B1]">
                    ✓ أحسنت يا {studentName}
                  </div>
                  <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
                    صحيح: {toArabicDigits(manualDone.correct)} · تردّدت:{' '}
                    {toArabicDigits(manualDone.hesitated)} · أخطأت:{' '}
                    {toArabicDigits(manualDone.wrong)}
                  </p>
                  <button
                    type="button"
                    onClick={onPass}
                    className="min-h-[48px] rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-7 text-sm sm:text-base font-bold cursor-pointer"
                  >
                    {passButtonLabel}
                  </button>
                </>
              ) : (
                <>
                  <div className="text-xl font-bold text-[#9E1B32] dark:text-[#F28B82]">
                    عندك خطأ، أعد
                  </div>
                  <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
                    صحيح: {toArabicDigits(manualDone.correct)} · تردّدت:{' '}
                    {toArabicDigits(manualDone.hesitated)} · أخطأت:{' '}
                    {toArabicDigits(manualDone.wrong)}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {showListenHelpAfterTwoErrors && (
                      <button
                        type="button"
                        onClick={handlePlayHelpAyahs}
                        className="min-h-[46px] flex items-center gap-1.5 rounded-xl border border-[#143A2E]/35 px-4 text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" />
                        <span>{playingHelpAudio ? 'إيقاف التلاوة' : 'استمع للآية'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={resetManual}
                      className="min-h-[46px] flex items-center gap-1.5 rounded-xl bg-[#9E1B32] text-white px-5 text-sm font-bold cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>أعد التسميع</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : ayahs[manualIdx] ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#B08D57]/30 bg-[#FFFDF5] dark:bg-[#0F1B16] p-5 sm:p-7 min-h-[190px] flex flex-col items-center justify-center text-center space-y-4">
                <div className="text-xs font-semibold text-[#8A6D3B] dark:text-[#C9A96E] tabular-nums">
                  {ayahs[manualIdx].surah.name} · الآية {toArabicDigits(ayahs[manualIdx].numberInSurah)} (
                  {toArabicDigits(manualIdx + 1)} / {toArabicDigits(ayahs.length)})
                </div>

                {!manualRevealed ? (
                  <p
                    dir="rtl"
                    className="font-quran text-2xl sm:text-3xl leading-[2.2] text-[#143A2E] dark:text-[#F2ECE1]"
                  >
                    {renderHafsWithWaqf(extractFirstTwoWordsHint(ayahs[manualIdx]))}{' '}
                    <span className="text-[#B08D57]">…</span>
                  </p>
                ) : (
                  <p
                    dir="rtl"
                    className="font-quran text-2xl sm:text-3xl leading-[2.25] text-[#1A241F] dark:text-[#F2ECE1]"
                  >
                    {renderHafsWithWaqf(stripApiBasmalahForRecitation(ayahs[manualIdx]))}
                    <AyahEndMedallion numberInSurah={ayahs[manualIdx].numberInSurah} />
                  </p>
                )}
              </div>

              {!manualRevealed ? (
                <button
                  type="button"
                  onClick={() => setManualRevealed(true)}
                  className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] text-base font-bold cursor-pointer"
                >
                  <Eye className="h-5 w-5" />
                  <span>اكشف الآية</span>
                </button>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleManualGrade('correct')}
                    className="min-h-[52px] rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#1F5946] text-sm sm:text-base font-bold cursor-pointer"
                  >
                    صحيح
                  </button>
                  <button
                    type="button"
                    onClick={() => handleManualGrade('hesitated')}
                    className="min-h-[52px] rounded-2xl border border-[#B08D57]/60 bg-[#F4E7CC] text-[#785314] dark:bg-[#2E2514] dark:text-[#E8CE97] text-sm sm:text-base font-bold cursor-pointer"
                  >
                    تردّدت
                  </button>
                  <button
                    type="button"
                    onClick={() => handleManualGrade('wrong')}
                    className="min-h-[52px] rounded-2xl border border-[#b3261e]/40 bg-[#FCEAE8] text-[#9E1B32] dark:bg-[#31171B] dark:text-[#F28B82] text-sm sm:text-base font-bold cursor-pointer"
                  >
                    أخطأت
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
