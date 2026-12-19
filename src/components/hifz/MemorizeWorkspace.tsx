import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Headphones,
  Mic,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import type { QuranAyah } from '../../types';
import {
  buildAyahAudioFallbackUrls,
  formatFaceOrdinalArabic,
  getFaceKey,
  MEMORIZE_RECITERS,
  splitFaceIntoRecitationParts,
  splitLongAyahInHalf,
  STAGE_LABELS_AR,
  type MemorizeProgressState,
  type MemorizeReciterId,
  type MemorizeStage,
  type SurahMetaInfo,
} from '../../services/memorizationService';
import {
  compareRecitationWords,
  createArabicSpeechRecognition,
  isWebSpeechSupported,
  type BrowserSpeechRecognition,
  type RecitationComparisonResult,
} from '../../utils/arabicNormalize';
import { formatUthmaniForHafs, toArabicDigits } from '../../utils/arabic';

interface MemorizeWorkspaceProps {
  surah: SurahMetaInfo;
  faceNumber: number;
  pageNumber: number;
  ayahs: QuranAyah[];
  loadingAyahs: boolean;
  ayahsError: string | null;
  progress: MemorizeProgressState;
  initialStage: MemorizeStage;
  initialPartIndex: number;
  hasNextFace: boolean;
  onRetryAyahs: () => void;
  onBackToPicker: () => void;
  onChangeReciter: (reciterId: MemorizeReciterId) => void;
  onPositionUpdate: (patch: {
    stage?: MemorizeStage;
    partIndex?: number;
    totalParts?: number;
  }) => void;
  onPartPassed: (partLastAyah: QuranAyah, nextPartIndex: number, totalParts: number) => void;
  onMistakeRecorded: (mistakeDelta: number) => void;
  onFaceCompleted: (lastAyah: QuranAyah | null, totalFaceMistakes: number) => void;
  onGoToNextFace: () => void;
}

interface RepeatUnit {
  id: string;
  ayah: QuranAyah;
  ayahIndex: number;
  partLabel: string | null; // e.g., 'النصف الأول' / 'النصف الثاني'
  text: string;
  half: 'full' | 'first' | 'second';
  splitRatio: number;
}

const LISTEN_REPEAT_OPTIONS = [1, 3, 5, 10] as const;
const TALQEEN_REPEAT_OPTIONS = [1, 3, 5] as const;

function formatSecondsShort(sec: number): string {
  const safe = Math.max(0, Math.ceil(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${toArabicDigits(m)}:${toArabicDigits(String(s).padStart(2, '0'))}`;
}

export const MemorizeWorkspace: React.FC<MemorizeWorkspaceProps> = ({
  surah,
  faceNumber,
  pageNumber,
  ayahs,
  loadingAyahs,
  ayahsError,
  progress,
  initialStage,
  initialPartIndex,
  hasNextFace,
  onRetryAyahs,
  onBackToPicker,
  onChangeReciter,
  onPositionUpdate,
  onPartPassed,
  onMistakeRecorded,
  onFaceCompleted,
  onGoToNextFace,
}) => {
  const parts = useMemo(() => splitFaceIntoRecitationParts(ayahs), [ayahs]);
  const totalParts = Math.max(1, parts.length);

  const [stage, setStage] = useState<MemorizeStage>(initialStage);
  const [partIndex, setPartIndex] = useState<number>(() =>
    Math.min(Math.max(0, initialPartIndex), Math.max(0, totalParts - 1))
  );

  // Sync stage/part when switching to a new face or resuming
  useEffect(() => {
    setStage(initialStage);
  }, [surah.number, faceNumber, initialStage]);

  useEffect(() => {
    const safeIdx = Math.min(Math.max(0, initialPartIndex), Math.max(0, parts.length - 1));
    setPartIndex(safeIdx);
  }, [surah.number, faceNumber, initialPartIndex, parts.length]);

  // Persistent <audio> element for iPhone Safari & Android Chrome compatibility
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const runIdRef = useRef<number>(0);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  // Shared audio error banner
  const [audioError, setAudioError] = useState<string | null>(null);

  // --- Stage 1 (استماع) state ---
  const [listenRepeatCount, setListenRepeatCount] = useState<number>(1);
  const [listenPlaying, setListenPlaying] = useState<boolean>(false);
  const [listenCurrentLoop, setListenCurrentLoop] = useState<number>(1);
  const [listenActiveAyahNumber, setListenActiveAyahNumber] = useState<number | null>(null);

  // --- Stage 2 (ردّد بعدي - تلقين) state ---
  const [talqeenRepeatsPerAyah, setTalqeenRepeatsPerAyah] = useState<number>(1);
  const [splitLongAyahs, setSplitLongAyahs] = useState<boolean>(false);
  const [checkMyRecitation, setCheckMyRecitation] = useState<boolean>(false);
  const [talqeenRunning, setTalqeenRunning] = useState<boolean>(false);
  const [talqeenPausedWait, setTalqeenPausedWait] = useState<boolean>(false);
  const [talqeenUnitIndex, setTalqeenUnitIndex] = useState<number>(0);
  const [talqeenCurrentRep, setTalqeenCurrentRep] = useState<number>(1);
  const [talqeenPhase, setTalqeenPhase] = useState<
    'idle' | 'reciter' | 'user_turn' | 'replaying_mistake' | 'completed'
  >('idle');
  const [talqeenCountdown, setTalqeenCountdown] = useState<number>(0);
  const [talqeenTotalTurnSec, setTalqeenTotalTurnSec] = useState<number>(1);
  const [talqeenHeardText, setTalqeenHeardText] = useState<string>('');
  const [talqeenCheckResult, setTalqeenCheckResult] = useState<RecitationComparisonResult | null>(
    null
  );
  const [talqeenStatusNote, setTalqeenStatusNote] = useState<string | null>(null);

  const talqeenPausedRef = useRef<boolean>(false);
  const talqeenNextResolverRef = useRef<(() => void) | null>(null);
  const talqeenSkipTurnRef = useRef<(() => void) | null>(null);
  const talqeenForceAdvanceRef = useRef<boolean>(false);

  // --- Stage 3 (تسميع) state ---
  const speechSupported = useMemo(() => isWebSpeechSupported(), []);
  const [completedPartIndices, setCompletedPartIndices] = useState<number[]>([]);
  const [reciteListening, setReciteListening] = useState<boolean>(false);
  const [reciteTextHidden, setReciteTextHidden] = useState<boolean>(false);
  const [reciteTranscript, setReciteTranscript] = useState<string>('');
  const [reciteInterim, setReciteInterim] = useState<string>('');
  const [reciteResult, setReciteResult] = useState<RecitationComparisonResult | null>(null);
  const [reciteErrorMsg, setReciteErrorMsg] = useState<string | null>(null);
  const [recitePartPassedBanner, setRecitePartPassedBanner] = useState<boolean>(false);
  const [faceCompletedBanner, setFaceCompletedBanner] = useState<boolean>(false);
  const [sessionFaceMistakes, setSessionFaceMistakes] = useState<number>(0);

  const reciteListeningRef = useRef<boolean>(false);
  const reciteFinalTranscriptRef = useRef<string>('');

  // Reset transient per-face UI state whenever face changes
  useEffect(() => {
    setCompletedPartIndices([]);
    setReciteResult(null);
    setReciteTranscript('');
    setReciteInterim('');
    setReciteTextHidden(false);
    setRecitePartPassedBanner(false);
    setFaceCompletedBanner(false);
    setSessionFaceMistakes(progress.mistakesByFace[getFaceKey(surah.number, faceNumber)] || 0);
    setTalqeenPhase('idle');
    setTalqeenUnitIndex(0);
    setTalqeenCheckResult(null);
    setTalqeenStatusNote(null);
    setAudioError(null);
  }, [surah.number, faceNumber]);

  // Build Repeat-after-me units (with optional long-ayah splitting)
  const repeatUnits: RepeatUnit[] = useMemo(() => {
    const units: RepeatUnit[] = [];
    ayahs.forEach((ayah, ayahIndex) => {
      if (splitLongAyahs) {
        const split = splitLongAyahInHalf(ayah.text);
        if (split.isSplit) {
          units.push({
            id: `${ayah.number}-first`,
            ayah,
            ayahIndex,
            partLabel: 'النصف الأول',
            text: split.firstText,
            half: 'first',
            splitRatio: split.splitRatio,
          });
          units.push({
            id: `${ayah.number}-second`,
            ayah,
            ayahIndex,
            partLabel: 'النصف الثاني',
            text: split.secondText,
            half: 'second',
            splitRatio: split.splitRatio,
          });
          return;
        }
      }
      units.push({
        id: `${ayah.number}-full`,
        ayah,
        ayahIndex,
        partLabel: null,
        text: ayah.text,
        half: 'full',
        splitRatio: 1,
      });
    });
    return units;
  }, [ayahs, splitLongAyahs]);

  // Map an active ayah number (during Listen or Talqeen) to its 0-based part index for the live status bar
  const findPartIndexForAyah = useCallback(
    (globalAyahNumber: number): number => {
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].ayahs.some((a) => a.number === globalAyahNumber)) {
          return i;
        }
      }
      return 0;
    },
    [parts]
  );

  // Stop all running audio, timers, and speech recognition cleanly
  const stopAllMedia = useCallback(() => {
    runIdRef.current += 1;
    reciteListeningRef.current = false;

    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }

    if (talqeenNextResolverRef.current) {
      talqeenNextResolverRef.current();
      talqeenNextResolverRef.current = null;
    }
    if (talqeenSkipTurnRef.current) {
      talqeenSkipTurnRef.current();
      talqeenSkipTurnRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      recognitionRef.current = null;
    }

    const audio = audioRef.current;
    if (audio) {
      try {
        audio.onended = null;
        audio.onerror = null;
        audio.ontimeupdate = null;
        audio.onloadedmetadata = null;
        audio.pause();
      } catch {
        // Ignore pause errors
      }
    }

    setListenPlaying(false);
    setListenActiveAyahNumber(null);
    setTalqeenRunning(false);
    setTalqeenPausedWait(false);
    talqeenPausedRef.current = false;
    setReciteListening(false);
  }, []);

  useEffect(() => {
    return () => {
      stopAllMedia();
    };
  }, [stopAllMedia]);

  // Helper: play a single ayah (or half of it) using the persistent <audio> element
  const playAudioSegment = useCallback(
    (
      globalAyahNumber: number,
      reciterId: MemorizeReciterId,
      runId: number,
      half: 'full' | 'first' | 'second' = 'full',
      splitRatio = 1,
      wordCountFallback = 8
    ): Promise<number> => {
      return new Promise<number>((resolve, reject) => {
        if (runId !== runIdRef.current) {
          resolve(0);
          return;
        }
        const audio = audioRef.current;
        if (!audio) {
          reject(new Error('تعذّر تهيئة مشغّل الصوت.'));
          return;
        }

        const urls = buildAyahAudioFallbackUrls(reciterId, globalAyahNumber);
        let urlIndex = 0;
        let settled = false;
        let segmentStart = 0;
        let segmentEnd = Infinity;
        let measuredDuration = Math.max(3, wordCountFallback * 0.65);

        const cleanup = () => {
          audio.onended = null;
          audio.onerror = null;
          audio.ontimeupdate = null;
          audio.onloadedmetadata = null;
        };

        const finishOk = () => {
          if (settled) return;
          settled = true;
          cleanup();
          try {
            audio.pause();
          } catch {
            // Ignore
          }
          resolve(measuredDuration);
        };

        const finishErr = (msg: string) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error(msg));
        };

        const tryCurrentUrl = () => {
          if (settled || runId !== runIdRef.current) return;
          const nextUrl = urls[urlIndex];
          if (!nextUrl) {
            finishErr('تعذّر تشغيل صوت التلاوة، يرجى التحقق من الاتصال بالإنترنت.');
            return;
          }
          audio.src = nextUrl;
          audio.load();
          const playPromise = audio.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
              if (urlIndex + 1 < urls.length) {
                urlIndex += 1;
                tryCurrentUrl();
              } else {
                finishErr('تعذّر تشغيل الصوت تلقائيًا، اضغط زر التشغيل مرة أخرى.');
              }
            });
          }
        };

        audio.onloadedmetadata = () => {
          if (runId !== runIdRef.current) {
            finishOk();
            return;
          }
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            const fullDur = audio.duration;
            if (half === 'first') {
              segmentStart = 0;
              segmentEnd = fullDur * splitRatio;
              measuredDuration = Math.max(2, segmentEnd);
            } else if (half === 'second') {
              segmentStart = fullDur * splitRatio;
              segmentEnd = fullDur;
              measuredDuration = Math.max(2, fullDur - segmentStart);
              try {
                audio.currentTime = segmentStart;
              } catch {
                // Ignore seek error before buffer ready
              }
            } else {
              measuredDuration = fullDur;
            }
          }
        };

        audio.ontimeupdate = () => {
          if (runId !== runIdRef.current) {
            finishOk();
            return;
          }
          if (half === 'first' && Number.isFinite(segmentEnd) && audio.currentTime >= segmentEnd) {
            finishOk();
          }
        };

        audio.onended = () => {
          finishOk();
        };

        audio.onerror = () => {
          if (urlIndex + 1 < urls.length) {
            urlIndex += 1;
            tryCurrentUrl();
          } else {
            finishErr('تعذّر تشغيل صوت التلاوة، يرجى التحقق من الاتصال بالإنترنت.');
          }
        };

        tryCurrentUrl();
      });
    },
    []
  );

  // Switch stage cleanly and save position immediately
  const handleSwitchStage = (nextStage: MemorizeStage, targetPartIdx?: number) => {
    stopAllMedia();
    setAudioError(null);
    setReciteErrorMsg(null);
    setReciteResult(null);
    setReciteTranscript('');
    setReciteInterim('');
    setReciteTextHidden(false);
    setRecitePartPassedBanner(false);
    setFaceCompletedBanner(false);
    setTalqeenPhase('idle');
    setTalqeenCheckResult(null);
    setTalqeenStatusNote(null);

    const nextPart =
      typeof targetPartIdx === 'number'
        ? Math.min(Math.max(0, targetPartIdx), totalParts - 1)
        : partIndex;

    setStage(nextStage);
    setPartIndex(nextPart);
    onPositionUpdate({ stage: nextStage, partIndex: nextPart, totalParts });
  };

  // --- STAGE 1: Listening («استماع») handlers ---

  const handleToggleListenAll = async () => {
    if (listenPlaying) {
      stopAllMedia();
      return;
    }
    if (ayahs.length === 0) return;

    stopAllMedia();
    setAudioError(null);
    const myRunId = ++runIdRef.current;
    setListenPlaying(true);

    try {
      for (let loop = 1; loop <= listenRepeatCount; loop++) {
        if (myRunId !== runIdRef.current) return;
        setListenCurrentLoop(loop);

        for (const ayah of ayahs) {
          if (myRunId !== runIdRef.current) return;
          setListenActiveAyahNumber(ayah.number);
          const pIdx = findPartIndexForAyah(ayah.number);
          setPartIndex(pIdx);
          onPositionUpdate({ stage: 'listen', partIndex: pIdx, totalParts });

          // Smooth scroll highlighted ayah into view
          const el = document.getElementById(`listen-ayah-${ayah.number}`);
          el?.scrollIntoView({ behavior: 'smooth', block: 'center' });

          await playAudioSegment(ayah.number, progress.reciterId, myRunId, 'full', 1);
        }
      }
      if (myRunId === runIdRef.current) {
        setListenPlaying(false);
        setListenActiveAyahNumber(null);
      }
    } catch (err) {
      if (myRunId === runIdRef.current) {
        setListenPlaying(false);
        setListenActiveAyahNumber(null);
        setAudioError(err instanceof Error ? err.message : 'تعذّر تشغيل التلاوة.');
      }
    }
  };

  const handleTapSingleAyahListen = async (ayah: QuranAyah) => {
    // Tapping the currently playing single ayah stops it; otherwise plays that ayah
    const wasThisPlaying = listenPlaying && listenActiveAyahNumber === ayah.number;
    stopAllMedia();
    if (wasThisPlaying) return;

    setAudioError(null);
    const myRunId = ++runIdRef.current;
    setListenPlaying(true);
    setListenCurrentLoop(1);
    setListenActiveAyahNumber(ayah.number);

    const pIdx = findPartIndexForAyah(ayah.number);
    setPartIndex(pIdx);
    onPositionUpdate({ stage: 'listen', partIndex: pIdx, totalParts });

    try {
      await playAudioSegment(ayah.number, progress.reciterId, myRunId, 'full', 1);
      if (myRunId === runIdRef.current) {
        setListenPlaying(false);
        setListenActiveAyahNumber(null);
      }
    } catch (err) {
      if (myRunId === runIdRef.current) {
        setListenPlaying(false);
        setListenActiveAyahNumber(null);
        setAudioError(err instanceof Error ? err.message : 'تعذّر تشغيل الآية.');
      }
    }
  };

  // --- STAGE 2: Repeat after reciter «ردّد بعدي» (تلقين) handlers ---

  const waitUserTurnWithOptionalMic = useCallback(
    (
      durationSeconds: number,
      referenceText: string,
      useMicCheck: boolean,
      myRunId: number
    ): Promise<{ heardText: string; result: RecitationComparisonResult | null }> => {
      return new Promise((resolve) => {
        const waitMs = Math.max(2500, Math.round(durationSeconds * 1300)); // duration * 1.3
        const totalSec = waitMs / 1000;
        setTalqeenTotalTurnSec(totalSec);
        setTalqeenCountdown(totalSec);
        setTalqeenHeardText('');
        setTalqeenCheckResult(null);

        let accumulatedFinal = '';
        let latestInterim = '';
        let finished = false;
        let recognition: BrowserSpeechRecognition | null = null;
        let elapsedMs = 0;
        let lastTick = performance.now();

        const stopRec = () => {
          if (recognition) {
            try {
              recognition.onend = null;
              recognition.onerror = null;
              recognition.onresult = null;
              recognition.stop();
            } catch {
              // Ignore
            }
            recognition = null;
            recognitionRef.current = null;
          }
        };

        const finishTurn = () => {
          if (finished) return;
          finished = true;
          window.clearInterval(timerId);
          talqeenSkipTurnRef.current = null;
          stopRec();
          const combined = `${accumulatedFinal} ${latestInterim}`.trim();
          if (useMicCheck && speechSupported) {
            const cmp = compareRecitationWords(referenceText, combined);
            setTalqeenCheckResult(cmp);
            resolve({ heardText: combined, result: cmp });
          } else {
            resolve({ heardText: combined, result: null });
          }
        };

        talqeenSkipTurnRef.current = finishTurn;

        if (useMicCheck && speechSupported) {
          recognition = createArabicSpeechRecognition({ continuous: true, interimResults: true });
          recognitionRef.current = recognition;
          if (recognition) {
            recognition.onresult = (event) => {
              if (myRunId !== runIdRef.current || finished) return;
              let interim = '';
              for (let i = event.resultIndex; i < event.results.length; i++) {
                const res = event.results[i];
                const transcript = res[0]?.transcript || '';
                if (res.isFinal) {
                  accumulatedFinal = `${accumulatedFinal} ${transcript}`.trim();
                } else {
                  interim = `${interim} ${transcript}`.trim();
                }
              }
              latestInterim = interim;
              const liveText = `${accumulatedFinal} ${interim}`.trim();
              setTalqeenHeardText(liveText);
              const liveCmp = compareRecitationWords(referenceText, liveText);
              setTalqeenCheckResult(liveCmp);
              // If user already recited 100% accurately, finish turn gracefully after 600ms
              if (liveCmp.passed && liveCmp.totalCount > 0 && elapsedMs > 1200) {
                window.setTimeout(() => {
                  if (!finished && myRunId === runIdRef.current) finishTurn();
                }, 600);
              }
            };
            recognition.onerror = () => {
              // Keep countdown running even if mic permission denied or no-speech
            };
            recognition.onend = () => {
              if (!finished && myRunId === runIdRef.current && recognition) {
                try {
                  recognition.start();
                } catch {
                  // Ignore restart error
                }
              }
            };
            try {
              recognition.start();
            } catch {
              // Ignore start error
            }
          }
        }

        const timerId = window.setInterval(() => {
          if (myRunId !== runIdRef.current) {
            finishTurn();
            return;
          }
          const nowTs = performance.now();
          const dt = nowTs - lastTick;
          lastTick = nowTs;

          // If user tapped «تمهّل», pause the countdown clock until they press «التالي»
          if (!talqeenPausedRef.current) {
            elapsedMs += dt;
            const remainingSec = Math.max(0, (waitMs - elapsedMs) / 1000);
            setTalqeenCountdown(remainingSec);
            if (elapsedMs >= waitMs) {
              finishTurn();
            }
          }
        }, 100);
      });
    },
    [speechSupported]
  );

  const waitWhilePaused = useCallback((myRunId: number): Promise<void> => {
    if (!talqeenPausedRef.current) return Promise.resolve();
    return new Promise<void>((resolve) => {
      if (myRunId !== runIdRef.current) {
        resolve();
        return;
      }
      talqeenNextResolverRef.current = () => {
        talqeenNextResolverRef.current = null;
        resolve();
      };
    });
  }, []);

  const startTalqeenFromUnit = async (startIdx: number) => {
    if (repeatUnits.length === 0) return;

    stopAllMedia();
    setAudioError(null);
    setTalqeenStatusNote(null);
    setTalqeenCheckResult(null);
    setTalqeenHeardText('');
    setTalqeenPausedWait(false);
    talqeenPausedRef.current = false;

    const myRunId = ++runIdRef.current;
    setTalqeenRunning(true);

    try {
      for (let uIdx = startIdx; uIdx < repeatUnits.length; uIdx++) {
        if (myRunId !== runIdRef.current) return;
        const unit = repeatUnits[uIdx];
        setTalqeenUnitIndex(uIdx);

        const pIdx = findPartIndexForAyah(unit.ayah.number);
        setPartIndex(pIdx);
        onPositionUpdate({ stage: 'repeat', partIndex: pIdx, totalParts });

        const el = document.getElementById(`talqeen-unit-${unit.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });

        let rep = 1;
        while (rep <= talqeenRepeatsPerAyah) {
          if (myRunId !== runIdRef.current) return;
          talqeenForceAdvanceRef.current = false;
          setTalqeenCurrentRep(rep);
          setTalqeenPhase('reciter');
          setTalqeenStatusNote(null);
          setTalqeenCheckResult(null);

          const wordCount = unit.text.split(/\s+/).filter(Boolean).length;
          const dur = await playAudioSegment(
            unit.ayah.number,
            progress.reciterId,
            myRunId,
            unit.half,
            unit.splitRatio,
            wordCount
          );

          if (myRunId !== runIdRef.current) return;
          if (talqeenForceAdvanceRef.current) break;

          // User's silent turn (duration * 1.3) + optional mic check
          setTalqeenPhase('user_turn');
          const { result } = await waitUserTurnWithOptionalMic(
            dur,
            unit.text,
            checkMyRecitation,
            myRunId
          );

          if (myRunId !== runIdRef.current) return;
          if (talqeenForceAdvanceRef.current) break;

          // If user tapped «تمهّل» during their turn, hold right here until they tap «التالي»
          if (talqeenPausedRef.current) {
            await waitWhilePaused(myRunId);
            if (myRunId !== runIdRef.current) return;
            if (talqeenForceAdvanceRef.current) break;
          }

          // If «صحّح تلاوتي» is ON and there was a mistake, reciter reads the SAME ayah again before moving on!
          if (checkMyRecitation && speechSupported && result && !result.passed) {
            setTalqeenPhase('replaying_mistake');
            setTalqeenStatusNote('يوجد خطأ في التلاوة — سيُعيد القارئ الآية الآن لتردّدها مجددًا');
            await new Promise((r) => window.setTimeout(r, 1400));
            if (myRunId !== runIdRef.current) return;
            if (talqeenForceAdvanceRef.current) break;
            // Do NOT increment rep — loop replays this same ayah/half
            continue;
          }

          rep += 1;
        }
      }

      if (myRunId === runIdRef.current) {
        setTalqeenRunning(false);
        setTalqeenPhase('completed');
        setTalqeenStatusNote(null);
      }
    } catch (err) {
      if (myRunId === runIdRef.current) {
        setTalqeenRunning(false);
        setTalqeenPhase('idle');
        setAudioError(err instanceof Error ? err.message : 'تعذّر تشغيل التلقين.');
      }
    }
  };

  const handleToggleSlowDown = () => {
    if (!talqeenRunning) return;
    if (!talqeenPausedWait) {
      talqeenPausedRef.current = true;
      setTalqeenPausedWait(true);
    } else {
      handleTalqeenNextAfterPause();
    }
  };

  const handleTalqeenNextAfterPause = () => {
    talqeenForceAdvanceRef.current = true;
    talqeenPausedRef.current = false;
    setTalqeenPausedWait(false);
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      try {
        audio.pause();
        audio.onended?.(new Event('ended'));
      } catch {
        // Ignore
      }
    }
    if (talqeenSkipTurnRef.current) {
      talqeenSkipTurnRef.current();
    }
    if (talqeenNextResolverRef.current) {
      talqeenNextResolverRef.current();
    }
  };

  // --- STAGE 3: Recitation Test («تسميع») handlers ---

  const activePart = parts[partIndex] ?? parts[0] ?? null;
  const activePartReferenceText = useMemo(() => {
    if (!activePart) return '';
    return activePart.ayahs.map((a) => a.text).join(' ');
  }, [activePart]);

  const stopRecitationMicOnly = useCallback(() => {
    reciteListeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    setReciteListening(false);
  }, []);

  const advanceAfterPartSuccess = useCallback(
    (passedPartIdx: number) => {
      const partObj = parts[passedPartIdx];
      if (!partObj) return;

      setCompletedPartIndices((prev) =>
        prev.includes(passedPartIdx) ? prev : [...prev, passedPartIdx]
      );

      const lastAyahInPart = partObj.ayahs[partObj.ayahs.length - 1];
      const isLastPart = passedPartIdx >= parts.length - 1;

      if (isLastPart) {
        onPartPassed(lastAyahInPart, passedPartIdx, parts.length);
        onFaceCompleted(lastAyahInPart, sessionFaceMistakes);
        setFaceCompletedBanner(true);
        setReciteTextHidden(false);
        setRecitePartPassedBanner(false);
      } else {
        const nextIdx = passedPartIdx + 1;
        onPartPassed(lastAyahInPart, nextIdx, parts.length);
        setPartIndex(nextIdx);
        setReciteResult(null);
        setReciteTranscript('');
        setReciteInterim('');
        setReciteTextHidden(false);
        setRecitePartPassedBanner(false);
        setReciteErrorMsg(null);
      }
    },
    [parts, onPartPassed, onFaceCompleted, sessionFaceMistakes]
  );

  const evaluateRecitationTranscript = useCallback(
    (spoken: string) => {
      if (!activePart) return;
      const cmp = compareRecitationWords(activePartReferenceText, spoken);
      setReciteResult(cmp);
      setReciteTextHidden(false);

      if (cmp.passed) {
        setRecitePartPassedBanner(true);
        if (autoAdvanceTimerRef.current !== null) {
          window.clearTimeout(autoAdvanceTimerRef.current);
        }
        // Automatically show next part ready to recite after brief green confirmation
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          autoAdvanceTimerRef.current = null;
          advanceAfterPartSuccess(partIndex);
        }, 1400);
      } else {
        const delta = Math.max(1, cmp.mistakeCount);
        setSessionFaceMistakes((prev) => prev + delta);
        onMistakeRecorded(delta);
      }
    },
    [activePart, activePartReferenceText, advanceAfterPartSuccess, partIndex, onMistakeRecorded]
  );

  const handleStartRecitationMic = () => {
    if (!activePart) return;
    if (!speechSupported) {
      setReciteErrorMsg(
        'المتصفح على هذا الجهاز لا يدعم التعرّف الصوتي التلقائي؛ يمكنك التسميع غيبًا ثم الضغط على «سمّعتُ صحيحًا».'
      );
      return;
    }

    stopAllMedia();
    setReciteErrorMsg(null);
    setReciteResult(null);
    setRecitePartPassedBanner(false);
    setReciteTranscript('');
    setReciteInterim('');
    reciteFinalTranscriptRef.current = '';
    setReciteTextHidden(true);

    const recognition = createArabicSpeechRecognition({
      continuous: true,
      interimResults: true,
    });
    if (!recognition) {
      setReciteErrorMsg('تعذّر تشغيل التعرّف الصوتي على هذا المتصفح.');
      setReciteTextHidden(false);
      return;
    }

    recognitionRef.current = recognition;
    reciteListeningRef.current = true;
    setReciteListening(true);

    recognition.onresult = (event) => {
      if (!reciteListeningRef.current) return;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || '';
        if (res.isFinal) {
          reciteFinalTranscriptRef.current =
            `${reciteFinalTranscriptRef.current} ${transcript}`.trim();
        } else {
          interim = `${interim} ${transcript}`.trim();
        }
      }
      setReciteTranscript(reciteFinalTranscriptRef.current);
      setReciteInterim(interim);
    };

    recognition.onerror = (ev) => {
      if (!reciteListeningRef.current) return;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        stopRecitationMicOnly();
        setReciteTextHidden(false);
        setReciteErrorMsg(
          'لم يُمنح إذن الميكروفون. فعّل إذن الميكروفون من إعدادات المتصفح أو استخدم زر «سمّعتُ صحيحًا».'
        );
      } else if (ev.error === 'network') {
        stopRecitationMicOnly();
        setReciteTextHidden(false);
        setReciteErrorMsg(
          'التعرّف الصوتي يحتاج اتصالًا بالإنترنت — يمكنك التسميع يدويًا بالضغط على «سمّعتُ صحيحًا».'
        );
      }
      // For 'no-speech' or 'aborted', let onend handle smooth restart while still listening
    };

    recognition.onend = () => {
      // Safari iOS often stops continuous recognition after brief silence; auto-restart seamlessly while user is still reciting
      if (reciteListeningRef.current && recognitionRef.current === recognition) {
        try {
          recognition.start();
        } catch {
          stopRecitationMicOnly();
        }
      }
    };

    try {
      recognition.start();
    } catch {
      stopRecitationMicOnly();
      setReciteTextHidden(false);
      setReciteErrorMsg('تعذّر بدء الميكروفون، يرجى المحاولة مرة أخرى.');
    }
  };

  const handleFinishRecitationMic = () => {
    const combined = `${reciteFinalTranscriptRef.current} ${reciteInterim}`.trim();
    stopRecitationMicOnly();
    evaluateRecitationTranscript(combined);
  };

  const handleManualPartPass = () => {
    stopAllMedia();
    advanceAfterPartSuccess(partIndex);
  };

  const handleRestartFaceRecitation = () => {
    stopAllMedia();
    setFaceCompletedBanner(false);
    setCompletedPartIndices([]);
    setPartIndex(0);
    setReciteResult(null);
    setReciteTranscript('');
    setReciteInterim('');
    setReciteTextHidden(false);
    setRecitePartPassedBanner(false);
    setReciteErrorMsg(null);
    onPositionUpdate({ stage: 'recite', partIndex: 0, totalParts });
  };

  const handleSelectRecitePart = (idx: number) => {
    stopAllMedia();
    setFaceCompletedBanner(false);
    setPartIndex(idx);
    setReciteResult(null);
    setReciteTranscript('');
    setReciteInterim('');
    setReciteTextHidden(false);
    setRecitePartPassedBanner(false);
    setReciteErrorMsg(null);
    onPositionUpdate({ stage: 'recite', partIndex: idx, totalParts });
  };

  const activeRepeatUnit = repeatUnits[talqeenUnitIndex] ?? repeatUnits[0] ?? null;

  return (
    <div className="space-y-4">
      {/* Persistent single <audio> element for seamless iOS Safari & Android Chrome playback */}
      <audio ref={audioRef} playsInline preload="auto" className="hidden" />

      {/* FIXED TOP STATUS BAR («أين أنا الآن») — sticky below the 54px app header */}
      <div
        role="status"
        aria-live="polite"
        className="sticky top-[54px] z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2.5 bg-[#143A2E] text-[#FAF6EE] dark:bg-[#13251E] border-b border-[#C9A96E]/40 shadow-sm"
      >
        <div className="mx-auto max-w-5xl flex items-center justify-between gap-2">
          <div className="text-xs sm:text-sm font-bold leading-snug tabular-nums">
            أنت الآن في: {surah.cleanName} — الوجه {toArabicDigits(faceNumber)} (صفحة{' '}
            {toArabicDigits(pageNumber)}) — الجزء {toArabicDigits(partIndex + 1)} من{' '}
            {toArabicDigits(totalParts)} — {STAGE_LABELS_AR[stage]}
          </div>

          <button
            type="button"
            onClick={() => {
              stopAllMedia();
              onBackToPicker();
            }}
            className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-white/12 hover:bg-white/20 px-2.5 text-xs font-bold text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ChevronRight className="h-3.5 w-3.5" />
            <span>السور</span>
          </button>
        </div>
      </div>

      {/* Stage Switcher + Compact Reciter Bar */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#EFE8DA] dark:bg-[#0D1613] p-1">
          {(
            [
              { id: 'listen', label: 'استماع', Icon: Headphones },
              { id: 'repeat', label: 'ردّد بعدي', Icon: Repeat },
              { id: 'recite', label: 'تسميع', Icon: Mic },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = stage === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSwitchStage(id)}
                className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl px-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'text-[#5E6D65] hover:text-[#143A2E] dark:text-[#A4B3AB] dark:hover:text-[#EFEAE0]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Reciter Picker Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <label
            htmlFor="memorize-reciter-select"
            className="flex items-center gap-1.5 text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB]"
          >
            <Volume2 className="h-4 w-4 text-[#8A6D3B] dark:text-[#C9A96E]" />
            <span>القارئ:</span>
          </label>
          <select
            id="memorize-reciter-select"
            value={progress.reciterId}
            onChange={(e) => {
              stopAllMedia();
              onChangeReciter(e.target.value as MemorizeReciterId);
            }}
            className="min-h-[40px] flex-1 sm:flex-initial sm:min-w-[240px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0] focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E]"
          >
            {MEMORIZE_RECITERS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nameAr}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Loading / Error State for Page Ayahs */}
      {loadingAyahs ? (
        <div className="rounded-3xl border border-[#B08D57]/25 bg-[#FDFBF5] dark:bg-[#13201B] py-16 flex flex-col items-center justify-center gap-3 text-center">
          <div className="h-9 w-9 rounded-full border-2 border-[#B08D57]/30 border-t-[#143A2E] dark:border-t-[#C9A96E] animate-spin" />
          <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
            جارٍ تحميل آيات {formatFaceOrdinalArabic(faceNumber)} من {surah.cleanName}…
          </p>
        </div>
      ) : ayahsError ? (
        <div className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-6 text-center space-y-4">
          <p className="text-sm sm:text-base text-[#2C3A33] dark:text-[#D5DDD8]">{ayahsError}</p>
          <button
            type="button"
            onClick={onRetryAyahs}
            className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm font-bold cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      ) : ayahs.length === 0 ? (
        <div className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-6 text-center space-y-3">
          <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
            لا توجد آيات لهذه السورة في هذه الصفحة.
          </p>
          <button
            type="button"
            onClick={onBackToPicker}
            className="min-h-[44px] rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm font-bold cursor-pointer"
          >
            اختر وجهًا آخر
          </button>
        </div>
      ) : (
        <>
          {audioError && (
            <div className="rounded-2xl border border-[#9E1B32]/35 bg-[#FDF2F4] dark:bg-[#2B1519] px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#9E1B32] dark:text-[#F28B82]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{audioError}</span>
            </div>
          )}

          {/* ==================== STAGE 1: LISTENING («استماع») ==================== */}
          {stage === 'listen' && (
            <section className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5">
              {/* Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#B08D57]/20">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleListenAll()}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 text-sm sm:text-base font-bold hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    {listenPlaying ? (
                      <>
                        <Square className="h-4 w-4 fill-current" />
                        <span>إيقاف</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current" />
                        <span>استمع</span>
                      </>
                    )}
                  </button>

                  {listenPlaying && listenRepeatCount > 1 && (
                    <span className="text-xs sm:text-sm font-bold text-[#8A6D3B] dark:text-[#C9A96E] tabular-nums">
                      التكرار {toArabicDigits(listenCurrentLoop)} من{' '}
                      {toArabicDigits(listenRepeatCount)}
                    </span>
                  )}
                </div>

                {/* Face Repeat Count Selector (1, 3, 5, 10) */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB] whitespace-nowrap">
                    تكرار الوجه:
                  </span>
                  <div className="flex items-center gap-1 rounded-xl bg-[#EFE8DA] dark:bg-[#0D1613] p-1">
                    {LISTEN_REPEAT_OPTIONS.map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setListenRepeatCount(count)}
                        className={`min-h-[36px] min-w-[36px] rounded-lg px-2 text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                          listenRepeatCount === count
                            ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                            : 'text-[#5E6D65] dark:text-[#A4B3AB]'
                        }`}
                      >
                        {toArabicDigits(count)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                اضغط على أي آية للاستماع إليها وتكرارها وحدها · آيات {surah.cleanName} في صفحة{' '}
                {toArabicDigits(pageNumber)} ({toArabicDigits(ayahs.length)} آية)
              </p>

              {/* Large Uthmani Ayahs List */}
              <div className="space-y-2.5">
                {ayahs.map((ayah) => {
                  const isActive = listenActiveAyahNumber === ayah.number;
                  return (
                    <button
                      key={ayah.number}
                      id={`listen-ayah-${ayah.number}`}
                      type="button"
                      onClick={() => void handleTapSingleAyahListen(ayah)}
                      className={`w-full rounded-2xl border p-4 sm:p-5 text-right transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#143A2E] bg-[#ECF4EF] dark:border-[#C9A96E] dark:bg-[#192D25]'
                          : 'border-[#B08D57]/20 bg-[#FAF6EE] hover:border-[#B08D57]/55 dark:bg-[#0D1613] dark:hover:border-[#C9A96E]/45'
                      }`}
                    >
                      <div
                        dir="rtl"
                        className="font-quran text-[24px] sm:text-[28px] leading-[2.15] text-[#1B2621] dark:text-[#F4EFE6]"
                      >
                        {formatUthmaniForHafs(ayah.text)}{' '}
                        <span className="text-[#8A6D3B] dark:text-[#C9A96E] text-[0.85em]">
                          ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                        </span>
                      </div>
                      {isActive && (
                        <div className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[#143A2E] dark:text-[#C9A96E]">
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>جارٍ التلاوة… (اضغط للإيقاف)</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Next Stage Action */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSwitchStage('repeat', 0)}
                  className="min-h-[48px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 text-sm font-bold hover:opacity-95 cursor-pointer whitespace-nowrap"
                >
                  <Repeat className="h-4 w-4" />
                  <span>الانتقال إلى «ردّد بعدي»</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSwitchStage('recite', 0)}
                  className="min-h-[48px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-2xl border border-[#143A2E]/35 bg-[#FAF6EE] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] px-5 text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
                >
                  <Mic className="h-4 w-4" />
                  <span>سمّعني الآن</span>
                </button>
              </div>
            </section>
          )}

          {/* ==================== STAGE 2: REPEAT AFTER RECITER («ردّد بعدي») ==================== */}
          {stage === 'repeat' && (
            <section className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5">
              {/* Talqeen Options */}
              <div className="space-y-3 pb-3 border-b border-[#B08D57]/20">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Repeat each ayah 1, 3, 5 */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-[#5E6D65] dark:text-[#A4B3AB]">
                      تكرار كل آية:
                    </span>
                    <div className="flex items-center gap-1 rounded-xl bg-[#EFE8DA] dark:bg-[#0D1613] p-1">
                      {TALQEEN_REPEAT_OPTIONS.map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setTalqeenRepeatsPerAyah(count)}
                          className={`min-h-[38px] min-w-[38px] rounded-lg px-2.5 text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                            talqeenRepeatsPerAyah === count
                              ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                              : 'text-[#5E6D65] dark:text-[#A4B3AB]'
                          }`}
                        >
                          {toArabicDigits(count)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Switches: Split long ayahs & Correct my recitation */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={splitLongAyahs}
                      onClick={() => {
                        stopAllMedia();
                        setTalqeenUnitIndex(0);
                        setSplitLongAyahs((v) => !v);
                      }}
                      className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        splitLongAyahs
                          ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                          : 'border-[#B08D57]/35 bg-[#FAF6EE] text-[#143A2E] dark:bg-[#0D1613] dark:text-[#EFEAE0]'
                      }`}
                    >
                      <span>{splitLongAyahs ? '✓' : '○'}</span>
                      <span>تقسيم الآيات الطويلة</span>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={checkMyRecitation}
                      onClick={() => setCheckMyRecitation((v) => !v)}
                      className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        checkMyRecitation
                          ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                          : 'border-[#B08D57]/35 bg-[#FAF6EE] text-[#143A2E] dark:bg-[#0D1613] dark:text-[#EFEAE0]'
                      }`}
                    >
                      <Mic className="h-3.5 w-3.5" />
                      <span>صحّح تلاوتي</span>
                    </button>
                  </div>
                </div>

                {checkMyRecitation && !speechSupported && (
                  <p className="text-xs font-semibold text-[#9E1B32] dark:text-[#F28B82]">
                    المتصفح على هذا الجهاز لا يدعم التعرّف الصوتي التلقائي؛ سيعمل التلقين مع مهلة
                    الترديد الصامتة فقط.
                  </p>
                )}

                {/* Primary Controls: Start/Stop + «تمهّل» + «التالي» */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (talqeenRunning) {
                        stopAllMedia();
                        setTalqeenPhase('idle');
                      } else {
                        void startTalqeenFromUnit(
                          talqeenPhase === 'completed' ? 0 : talqeenUnitIndex
                        );
                      }
                    }}
                    className="min-h-[48px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 text-sm sm:text-base font-bold hover:opacity-95 cursor-pointer whitespace-nowrap"
                  >
                    {talqeenRunning ? (
                      <>
                        <Square className="h-4 w-4 fill-current" />
                        <span>إيقاف التلقين</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current" />
                        <span>
                          {talqeenUnitIndex > 0 && talqeenPhase !== 'completed'
                            ? 'متابعة التلقين'
                            : 'ابدأ التلقين'}
                        </span>
                      </>
                    )}
                  </button>

                  {talqeenRunning && (
                    <>
                      <button
                        type="button"
                        onClick={handleToggleSlowDown}
                        className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          talqeenPausedWait
                            ? 'border-[#C9A96E] bg-[#F4E9D2] text-[#143A2E] dark:bg-[#2A2616] dark:text-[#E8CE97]'
                            : 'border-[#143A2E]/35 bg-[#FAF6EE] text-[#143A2E] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] dark:text-[#C9A96E]'
                        }`}
                      >
                        <Pause className="h-4 w-4" />
                        <span>تمهّل</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleTalqeenNextAfterPause}
                        className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#143A2E]/35 bg-[#FAF6EE] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] px-4 text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
                      >
                        <span>التالي</span>
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Active Turn Banner («دورك الآن.. ردّد الآية» + Countdown) */}
              {talqeenRunning && activeRepeatUnit && (
                <div
                  className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                    talqeenPhase === 'user_turn'
                      ? 'border-[#143A2E] bg-[#EAF4EE] dark:border-[#C9A96E] dark:bg-[#162C23]'
                      : talqeenPhase === 'replaying_mistake'
                      ? 'border-[#9E1B32]/50 bg-[#FDF2F4] dark:bg-[#2B1519]'
                      : 'border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                      {talqeenPhase === 'reciter' && 'استمع للقارئ الآن…'}
                      {talqeenPhase === 'user_turn' &&
                        (talqeenPausedWait
                          ? 'مؤقّت متوقّف (تمهّل) — ردّد الآية ثم اضغط «التالي»'
                          : 'دورك الآن.. ردّد الآية')}
                      {talqeenPhase === 'replaying_mistake' &&
                        (talqeenStatusNote || 'سيُعيد القارئ الآية الآن…')}
                    </div>

                    <div className="text-xs sm:text-sm font-bold text-[#8A6D3B] dark:text-[#C9A96E] tabular-nums">
                      {talqeenPhase === 'user_turn' && !talqeenPausedWait && (
                        <span>الوقت المتبقي: {formatSecondsShort(talqeenCountdown)} · </span>
                      )}
                      التكرار {toArabicDigits(talqeenCurrentRep)} من{' '}
                      {toArabicDigits(talqeenRepeatsPerAyah)}
                    </div>
                  </div>

                  {talqeenPhase === 'user_turn' && (
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#D7E3DC] dark:bg-[#1D2E27]">
                      <div
                        className="h-full rounded-full bg-[#143A2E] dark:bg-[#C9A96E] transition-all duration-100"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              (talqeenCountdown / Math.max(0.1, talqeenTotalTurnSec)) * 100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  )}

                  {/* Word-by-word mic check feedback during Talqeen */}
                  {checkMyRecitation && talqeenCheckResult && (
                    <div className="space-y-2 pt-1">
                      <div
                        dir="rtl"
                        className="flex flex-wrap gap-x-2 gap-y-1.5 font-quran text-[22px] sm:text-[25px] leading-[1.9]"
                      >
                        {talqeenCheckResult.words.map((w, idx) => (
                          <span
                            key={`${w.display}-${idx}`}
                            className={`rounded-lg px-1.5 ${
                              w.status === 'correct'
                                ? 'bg-[#DFF2E6] text-[#0F5132] dark:bg-[#133827] dark:text-[#8CD6B1]'
                                : 'bg-[#FCE8EB] text-[#9E1B32] dark:bg-[#3A171D] dark:text-[#F28B82]'
                            }`}
                          >
                            {formatUthmaniForHafs(w.display)}
                          </span>
                        ))}
                      </div>
                      {talqeenHeardText && (
                        <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                          ما سُمع: «{talqeenHeardText}»
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Finished Talqeen Completion Card */}
              {talqeenPhase === 'completed' && (
                <div className="rounded-2xl border border-[#143A2E]/40 bg-[#EAF4EE] dark:border-[#C9A96E]/45 dark:bg-[#152921] p-5 text-center space-y-4">
                  <div className="flex items-center justify-center gap-2 text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                    <CheckCircle2 className="h-6 w-6 text-[#143A2E] dark:text-[#8CD6B1]" />
                    <span>أتممت التلقين لهذا الوجه بحمد الله</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
                    حان الوقت الآن لاختبار حفظك للوجه كاملًا عبر التسميع.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSwitchStage('recite', 0)}
                      className="min-h-[48px] inline-flex items-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 text-sm sm:text-base font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Mic className="h-4 w-4" />
                      <span>سمّعني الوجه كاملاً</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void startTalqeenFromUnit(0)}
                      className="min-h-[48px] inline-flex items-center gap-2 rounded-2xl border border-[#143A2E]/35 px-4 text-sm font-bold text-[#143A2E] dark:border-[#C9A96E]/45 dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>إعادة التلقين</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Ayahs / Half-Ayahs list for Talqeen */}
              <div className="space-y-2.5">
                {repeatUnits.map((unit, idx) => {
                  const isCurrent = talqeenRunning && talqeenUnitIndex === idx;
                  const isDone = talqeenUnitIndex > idx || talqeenPhase === 'completed';

                  return (
                    <button
                      key={unit.id}
                      id={`talqeen-unit-${unit.id}`}
                      type="button"
                      onClick={() => void startTalqeenFromUnit(idx)}
                      className={`w-full rounded-2xl border p-4 sm:p-5 text-right transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-[#143A2E] bg-[#ECF4EF] dark:border-[#C9A96E] dark:bg-[#192D25]'
                          : isDone
                          ? 'border-[#143A2E]/25 bg-[#F3F5F0] dark:border-[#C9A96E]/25 dark:bg-[#111E19]'
                          : 'border-[#B08D57]/20 bg-[#FAF6EE] hover:border-[#B08D57]/55 dark:bg-[#0D1613]'
                      }`}
                    >
                      {unit.partLabel && (
                        <div className="text-[11px] font-bold text-[#8A6D3B] dark:text-[#C9A96E] mb-1">
                          آية {toArabicDigits(unit.ayah.numberInSurah)} · {unit.partLabel}
                        </div>
                      )}
                      <div
                        dir="rtl"
                        className="font-quran text-[24px] sm:text-[27px] leading-[2.1] text-[#1B2621] dark:text-[#F4EFE6]"
                      >
                        {formatUthmaniForHafs(unit.text)}{' '}
                        {(unit.half === 'full' || unit.half === 'second') && (
                          <span className="text-[#8A6D3B] dark:text-[#C9A96E] text-[0.85em]">
                            ﴿{toArabicDigits(unit.ayah.numberInSurah)}﴾
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* ==================== STAGE 3: RECITATION TEST («تسميع») ==================== */}
          {stage === 'recite' && (
            <section className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5">
              {/* Face Completed Screen («أحسنت! انتهيت من الوجه») */}
              {faceCompletedBanner ? (
                <div className="rounded-2xl border border-[#143A2E]/40 bg-[#EAF4EE] dark:border-[#C9A96E]/45 dark:bg-[#152921] p-6 sm:p-8 text-center space-y-5">
                  <div className="flex flex-col items-center gap-2">
                    <CheckCircle2 className="h-12 w-12 text-[#143A2E] dark:text-[#8CD6B1]" />
                    <h3 className="text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                      أحسنت! انتهيت من الوجه
                    </h3>
                    <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB] tabular-nums">
                      {surah.cleanName} — {formatFaceOrdinalArabic(faceNumber)} (صفحة{' '}
                      {toArabicDigits(pageNumber)}) ·{' '}
                      {sessionFaceMistakes === 0
                        ? 'بلا أخطاء'
                        : `الأخطاء المسجلة: ${toArabicDigits(sessionFaceMistakes)}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {hasNextFace && (
                      <button
                        type="button"
                        onClick={onGoToNextFace}
                        className="min-h-[50px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-7 text-base font-bold hover:opacity-95 cursor-pointer whitespace-nowrap"
                      >
                        <span>الوجه التالي</span>
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleRestartFaceRecitation}
                      className="min-h-[50px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-2xl border border-[#143A2E]/35 bg-[#FDFBF5] dark:border-[#C9A96E]/45 dark:bg-[#13201B] px-6 text-base font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>أعد التسميع</span>
                    </button>
                  </div>
                </div>
              ) : activePart ? (
                <>
                  {/* Parts Strip (each ~3 ayahs) */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0] tabular-nums">
                        الجزء {toArabicDigits(partIndex + 1)} من {toArabicDigits(totalParts)} (من
                        آية {toArabicDigits(activePart.fromAyah)} إلى آية{' '}
                        {toArabicDigits(activePart.toAyah)})
                      </h3>
                      <span className="text-xs font-semibold text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
                        {toArabicDigits(activePart.ayahs.length)}{' '}
                        {activePart.ayahs.length === 1
                          ? 'آية'
                          : activePart.ayahs.length === 2
                          ? 'آيتان'
                          : 'آيات'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {parts.map((p) => {
                        const isCurrent = p.index === partIndex;
                        const isDone = completedPartIndices.includes(p.index);
                        return (
                          <button
                            key={p.index}
                            type="button"
                            onClick={() => handleSelectRecitePart(p.index)}
                            className={`min-h-[40px] inline-flex items-center gap-1 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                              isCurrent
                                ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                                : isDone
                                ? 'border-[#143A2E]/35 bg-[#EAF4EE] text-[#143A2E] dark:border-[#C9A96E]/40 dark:bg-[#162B22] dark:text-[#8CD6B1]'
                                : 'border-[#B08D57]/25 bg-[#FAF6EE] text-[#5E6D65] dark:bg-[#0D1613] dark:text-[#A4B3AB]'
                            }`}
                          >
                            {isDone && <Check className="h-3.5 w-3.5" />}
                            <span>الجزء {toArabicDigits(p.index + 1)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Unsupported Web Speech API Notice */}
                  {!speechSupported && (
                    <div className="rounded-2xl border border-[#B08D57]/40 bg-[#F7F1E3] dark:bg-[#1E2419] p-4 text-xs sm:text-sm font-semibold text-[#7A5B2A] dark:text-[#E8CE97]">
                      المتصفح على هذا الجهاز لا يدعم التعرّف الصوتي التلقائي؛ يمكنك إخفاء النص
                      والتسميع غيبًا ثم الضغط على «سمّعتُ صحيحًا» للانتقال تلقائيًا للجزء التالي.
                    </div>
                  )}

                  {reciteErrorMsg && (
                    <div className="rounded-2xl border border-[#9E1B32]/35 bg-[#FDF2F4] dark:bg-[#2B1519] px-4 py-3 flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#9E1B32] dark:text-[#F28B82]">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{reciteErrorMsg}</span>
                    </div>
                  )}

                  {/* Text Area: Hidden during recitation, or Reference / Color-coded Comparison */}
                  <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-5 space-y-4">
                    {reciteTextHidden ? (
                      <div className="py-6 text-center space-y-3">
                        <div className="mx-auto h-14 w-14 rounded-full bg-[#143A2E]/10 dark:bg-[#C9A96E]/15 flex items-center justify-center">
                          <Mic className="h-7 w-7 text-[#143A2E] dark:text-[#C9A96E]" />
                        </div>
                        <div className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                          {reciteListening
                            ? 'الميكروفون يستمع… سمّع الآيات الآن'
                            : 'النص مخفي للتسميع غيبًا'}
                        </div>
                        <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                          من آية {toArabicDigits(activePart.fromAyah)} إلى آية{' '}
                          {toArabicDigits(activePart.toAyah)}
                        </p>

                        {(reciteTranscript || reciteInterim) && (
                          <div className="mt-3 rounded-xl border border-[#B08D57]/25 bg-[#FDFBF5] dark:bg-[#13201B] p-3.5 text-sm leading-relaxed text-[#1B2621] dark:text-[#EFEAE0]">
                            <span>{reciteTranscript}</span>
                            {reciteInterim && (
                              <span className="text-[#64726A] dark:text-[#9AA8A0]">
                                {' '}
                                {reciteInterim}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ) : reciteResult ? (
                      /* Word-by-word green/red comparison result */
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#B08D57]/20">
                          <div
                            className={`text-sm sm:text-base font-bold flex items-center gap-1.5 ${
                              reciteResult.passed
                                ? 'text-[#0F5132] dark:text-[#8CD6B1]'
                                : 'text-[#9E1B32] dark:text-[#F28B82]'
                            }`}
                          >
                            {reciteResult.passed ? (
                              <>
                                <CheckCircle2 className="h-5 w-5" />
                                <span>
                                  {recitePartPassedBanner
                                    ? 'أحسنت! التسميع صحيح — جارٍ الانتقال للجزء التالي…'
                                    : 'أحسنت! التسميع صحيح بالكامل'}
                                </span>
                              </>
                            ) : (
                              <>
                                <AlertCircle className="h-5 w-5" />
                                <span>
                                  يوجد {toArabicDigits(reciteResult.mistakeCount)}{' '}
                                  {reciteResult.mistakeCount === 1
                                    ? 'كلمة ناقصة أو خاطئة'
                                    : 'كلمات ناقصة أو خاطئة'}{' '}
                                  (الأخضر صحيح والأحمر يحتاج إعادة)
                                </span>
                              </>
                            )}
                          </div>
                          <span className="text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB] tabular-nums">
                            {toArabicDigits(reciteResult.correctCount)} /{' '}
                            {toArabicDigits(reciteResult.totalCount)} كلمة صحيحة
                          </span>
                        </div>

                        <div
                          dir="rtl"
                          className="flex flex-wrap gap-x-2 gap-y-2 font-quran text-[24px] sm:text-[27px] leading-[2]"
                        >
                          {reciteResult.words.map((w, idx) => (
                            <span
                              key={`${w.display}-${idx}`}
                              className={`inline-flex items-baseline gap-1 rounded-xl px-2 py-0.5 ${
                                w.status === 'correct'
                                  ? 'bg-[#DFF2E6] text-[#0F5132] dark:bg-[#133827] dark:text-[#8CD6B1]'
                                  : 'bg-[#FCE8EB] text-[#9E1B32] underline decoration-dotted dark:bg-[#3A171D] dark:text-[#F28B82]'
                              }`}
                            >
                              <span>{formatUthmaniForHafs(w.display)}</span>
                              <span
                                className="font-ui text-[11px] font-bold opacity-80"
                                aria-hidden="true"
                              >
                                {w.status === 'correct' ? '✓' : '✗'}
                              </span>
                            </span>
                          ))}
                        </div>

                        {reciteTranscript && (
                          <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] pt-1 border-t border-[#B08D57]/15">
                            ما التقطه الميكروفون: «{reciteTranscript}»
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Preview before hiding & reciting */
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                            راجع هذا الجزء سريعًا ثم اضغط «سمّعني» لإخفاء النص والبدء
                          </span>
                          <button
                            type="button"
                            onClick={() => setReciteTextHidden(true)}
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-lg px-2.5 text-xs font-bold text-[#5E6D65] hover:text-[#143A2E] dark:text-[#A4B3AB] cursor-pointer whitespace-nowrap"
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>إخفاء النص</span>
                          </button>
                        </div>

                        <div
                          dir="rtl"
                          className="font-quran text-[24px] sm:text-[28px] leading-[2.15] text-[#1B2621] dark:text-[#F4EFE6]"
                        >
                          {activePart.ayahs.map((a) => (
                            <span key={a.number}>
                              {formatUthmaniForHafs(a.text)}{' '}
                              <span className="text-[#8A6D3B] dark:text-[#C9A96E] text-[0.85em]">
                                ﴿{toArabicDigits(a.numberInSurah)}﴾
                              </span>{' '}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Primary Recitation Controls */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {reciteListening ? (
                      <>
                        <button
                          type="button"
                          onClick={handleFinishRecitationMic}
                          className="min-h-[50px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm sm:text-base font-bold hover:opacity-95 cursor-pointer whitespace-nowrap"
                        >
                          <Check className="h-5 w-5" />
                          <span>انتهيت — تحقّق من تسميعي</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            stopRecitationMicOnly();
                            setReciteTextHidden(false);
                          }}
                          className="min-h-[50px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#B08D57]/40 px-4 text-sm font-bold text-[#5E6D65] dark:text-[#A4B3AB] cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="h-4 w-4" />
                          <span>إلغاء</span>
                        </button>
                      </>
                    ) : (
                      <>
                        {speechSupported && (
                          <button
                            type="button"
                            onClick={handleStartRecitationMic}
                            className="min-h-[50px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm sm:text-base font-bold hover:opacity-95 cursor-pointer whitespace-nowrap"
                          >
                            <Mic className="h-5 w-5" />
                            <span>{reciteResult ? 'أعد التسميع بالصوت' : 'سمّعني'}</span>
                          </button>
                        )}

                        {/* Always-available manual confirmation button */}
                        <button
                          type="button"
                          onClick={handleManualPartPass}
                          className={`min-h-[50px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl px-5 text-sm sm:text-base font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            !speechSupported
                              ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                              : 'border border-[#143A2E]/35 bg-[#FAF6EE] text-[#143A2E] hover:bg-[#EFE8DA] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] dark:text-[#C9A96E]'
                          }`}
                        >
                          <CheckCircle2 className="h-5 w-5" />
                          <span>سمّعتُ صحيحًا</span>
                        </button>

                        {/* Explicit «التالي» button to immediately move to next part */}
                        <button
                          type="button"
                          onClick={handleManualPartPass}
                          className="min-h-[50px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-4 text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0] cursor-pointer whitespace-nowrap"
                        >
                          <span>التالي</span>
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>

                  {reciteTextHidden && !reciteListening && (
                    <button
                      type="button"
                      onClick={() => setReciteTextHidden(false)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E] hover:underline cursor-pointer"
                    >
                      <Eye className="h-4 w-4" />
                      <span>إظهار النص للمراجعة</span>
                    </button>
                  )}
                </>
              ) : null}
            </section>
          )}
        </>
      )}
    </div>
  );
};
