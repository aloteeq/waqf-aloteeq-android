import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  BookOpen,
  Check,
  Clock,
  Pause,
  Volume2,
  X,
} from 'lucide-react';
import type {
  HifzSavedSessionState,
  HifzSegmentsPerPage,
  HifzSessionStep,
} from '../../types';
import {
  buildMemorizationSessionSteps,
  clearActiveHifzSession,
  FIVE_MINUTES_MS,
  loadActiveHifzSession,
  saveActiveHifzSession,
  stripApiBasmalahForRecitation,
  type WirdPortionData,
} from '../../services/hifzService';
import { formatUthmaniForHafs, toArabicDigits } from '../../utils/arabic';
import {
  playAyahsRecitation,
  playGentleBellChime,
  type SequentialAudioController,
} from '../../utils/hifzAudio';
import { getReciter, useListenReciter, type ReciterId } from '../../services/reciters';
import { AyahEndMedallion } from '../Ornaments';
import { ReciterSelect } from '../ReciterSelect';
import { HifzVoiceReciter, type VoiceAttemptSummary } from './HifzVoiceReciter';

interface HifzCircleSessionProps {
  studentName: string;
  todayKey: string;
  portion: WirdPortionData;
  segmentsPerPage: HifzSegmentsPerPage;
  onAttemptRecorded: (step: HifzSessionStep, summary: VoiceAttemptSummary) => void;
  onCompleteSession: () => void;
  onExit: () => void;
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

function formatMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${toArabicDigits(String(m).padStart(2, '0'))}:${toArabicDigits(String(s).padStart(2, '0'))}`;
}

export function getPortionPagesKey(portion: WirdPortionData): string {
  return `${portion.pages.join(',')}:${portion.halfSpec ?? 'full'}`;
}

export const HifzCircleSession: React.FC<HifzCircleSessionProps> = ({
  studentName,
  todayKey,
  portion,
  segmentsPerPage,
  onAttemptRecorded,
  onCompleteSession,
  onExit,
}) => {
  const pagesKey = useMemo(() => getPortionPagesKey(portion), [portion]);
  const steps = useMemo(
    () => buildMemorizationSessionSteps(portion, segmentsPerPage),
    [portion, segmentsPerPage]
  );

  // Restore saved session state if it matches today's Wird
  const initialSession = useMemo((): HifzSavedSessionState => {
    const saved = loadActiveHifzSession();
    if (
      saved &&
      saved.dateKey === todayKey &&
      saved.pagesKey === pagesKey &&
      saved.currentStepIndex < steps.length
    ) {
      return saved;
    }
    return {
      dateKey: todayKey,
      pagesKey,
      currentStepIndex: 0,
      timerEndsAt: null,
      stepErrorCounts: {},
      updatedAt: new Date().toISOString(),
    };
  }, [todayKey, pagesKey, steps.length]);

  const [stepIndex, setStepIndex] = useState<number>(initialSession.currentStepIndex);
  const [timerEndsAt, setTimerEndsAt] = useState<number | null>(initialSession.timerEndsAt);
  const [stepErrorCounts, setStepErrorCounts] = useState<Record<string, number>>(
    initialSession.stepErrorCounts
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [timerDoneBellFired, setTimerDoneBellFired] = useState<boolean>(false);
  const [completedAll, setCompletedAll] = useState<boolean>(false);

  // Al-Afasy playback during «احفظ» step
  const [reciterId, setReciterId] = useListenReciter();
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [activeAudioAyah, setActiveAudioAyah] = useState<number | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioCtrlRef = useRef<SequentialAudioController | null>(null);

  const currentStep = steps[stepIndex];
  const isWaitStep =
    currentStep?.type === 'wait_segment_5m' || currentStep?.type === 'wait_page_5m';

  // Persist session position & timer continuously so closing the app resumes cleanly
  useEffect(() => {
    if (completedAll) return;
    saveActiveHifzSession({
      dateKey: todayKey,
      pagesKey,
      currentStepIndex: stepIndex,
      timerEndsAt,
      stepErrorCounts,
      updatedAt: new Date().toISOString(),
    });
  }, [completedAll, todayKey, pagesKey, stepIndex, timerEndsAt, stepErrorCounts]);

  // Stop Al-Afasy audio whenever changing steps or unmounting
  useEffect(() => {
    audioCtrlRef.current?.stop();
    setIsPlayingAudio(false);
    setActiveAudioAyah(null);
    setAudioError(null);
  }, [stepIndex]);

  useEffect(() => {
    return () => {
      audioCtrlRef.current?.stop();
    };
  }, []);

  // Manage 5-minute countdown timer + in-app bell when timer reaches 00:00
  useEffect(() => {
    if (!isWaitStep) {
      setRemainingSeconds(0);
      setTimerDoneBellFired(false);
      return;
    }

    let endsAt = timerEndsAt;
    if (!endsAt) {
      endsAt = Date.now() + FIVE_MINUTES_MS;
      setTimerEndsAt(endsAt);
    }

    const updateTick = () => {
      const diffSec = Math.max(0, Math.ceil((endsAt! - Date.now()) / 1000));
      setRemainingSeconds(diffSec);
      if (diffSec === 0) {
        setTimerDoneBellFired((alreadyFired) => {
          if (!alreadyFired) {
            playGentleBellChime();
          }
          return true;
        });
      }
    };

    updateTick();
    const id = window.setInterval(updateTick, 500);
    return () => window.clearInterval(id);
  }, [isWaitStep, timerEndsAt]);

  const advanceStep = () => {
    audioCtrlRef.current?.stop();
    setIsPlayingAudio(false);
    setTimerEndsAt(null);
    setTimerDoneBellFired(false);

    if (stepIndex + 1 < steps.length) {
      const nextStep = steps[stepIndex + 1];
      setStepIndex(stepIndex + 1);
      if (nextStep.type === 'wait_segment_5m' || nextStep.type === 'wait_page_5m') {
        setTimerEndsAt(Date.now() + FIVE_MINUTES_MS);
      }
    } else {
      clearActiveHifzSession();
      setCompletedAll(true);
      onCompleteSession();
    }
  };

  const handleChangeReciter = (id: ReciterId) => {
    audioCtrlRef.current?.stop();
    setIsPlayingAudio(false);
    setActiveAudioAyah(null);
    setAudioError(null);
    setReciterId(id);
  };

  const handleToggleListen = () => {
    if (!currentStep) return;
    if (isPlayingAudio) {
      audioCtrlRef.current?.stop();
      setIsPlayingAudio(false);
      setActiveAudioAyah(null);
      return;
    }
    setAudioError(null);
    setIsPlayingAudio(true);
    audioCtrlRef.current = playAyahsRecitation(currentStep.ayahs, {
      onActiveAyah: (ayahNum) => setActiveAudioAyah(ayahNum),
      onEnded: () => {
        setIsPlayingAudio(false);
        setActiveAudioAyah(null);
      },
      onError: (msg) => {
        setIsPlayingAudio(false);
        setActiveAudioAyah(null);
        setAudioError(msg);
      },
    });
  };

  const handleVoiceAttempt = (summary: VoiceAttemptSummary) => {
    if (!currentStep) return;
    if (!summary.passed) {
      setStepErrorCounts((prev) => ({
        ...prev,
        [currentStep.id]: (prev[currentStep.id] ?? 0) + 1,
      }));
    }
    onAttemptRecorded(currentStep, summary);
  };

  if (completedAll) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 sm:px-6 py-6">
        <div className="rounded-3xl border border-[#143A2E]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-6 sm:p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]">
            <Check className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              أتممت جلسة الحفظ بحمد الله يا {studentName}
            </h2>
            <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB] leading-relaxed">
              تقبّل الله منك وثبّت القرآن في صدرك. لا تنسَ تسميع ورد اليوم مرتين إضافيتين اليوم: عند الظهر وعند المغرب ليرسخ الحفظ بإذن الله.
            </p>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[50px] rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-8 text-base font-bold cursor-pointer"
          >
            العودة إلى ورد اليوم
          </button>
        </div>
      </div>
    );
  }

  if (!currentStep) {
    return null;
  }

  const progressPct = Math.round(((stepIndex + 1) / steps.length) * 100);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Top Progress Bar showing exact step: e.g., الوجه ١ · المقطع ٢ · التسميع الثاني */}
      <div className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#C9A96E] truncate">
              {currentStep.breadcrumb}
            </div>
            <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
              الخطوة {toArabicDigits(stepIndex + 1)} من {toArabicDigits(steps.length)} · صفحة{' '}
              {toArabicDigits(currentStep.pageNumber)}
            </div>
          </div>

          <button
            type="button"
            onClick={onExit}
            className="min-h-[42px] flex items-center gap-1.5 rounded-xl border border-[#B08D57]/35 px-3 text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <X className="h-4 w-4" />
            <span>حفظ وخروج</span>
          </button>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE8DA] dark:bg-[#0D1613]">
          <div
            className="h-full rounded-full bg-[#143A2E] dark:bg-[#C9A96E] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Main Step Card */}
      <div className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-7 space-y-5">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            {currentStep.title}
          </h2>
          <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB] leading-relaxed">
            {currentStep.instruction}
          </p>
        </div>

        {/* STEP TYPE 1: «احفظ» — Display segment text in KFGQPC Hafs + Al-Afasy Listen */}
        {currentStep.type === 'memorize_segment' && (
          <div className="space-y-5">
            <div
              dir="rtl"
              className="rounded-2xl border border-[#B08D57]/35 bg-[#FFFDF5] dark:bg-[#0F1B16] p-5 sm:p-7 text-right"
            >
              <p className="font-quran text-2xl sm:text-[28px] leading-[2.3] text-[#1A241F] dark:text-[#F2ECE1]">
                {currentStep.ayahs.map((ayah) => (
                  <span
                    key={ayah.number}
                    className={`rounded-lg px-0.5 transition-colors ${
                      activeAudioAyah === ayah.number
                        ? 'bg-[#C9A96E]/25 dark:bg-[#C9A96E]/20'
                        : ''
                    }`}
                  >
                    {renderHafsWithWaqf(stripApiBasmalahForRecitation(ayah))}
                    <AyahEndMedallion numberInSurah={ayah.numberInSurah} />{' '}
                  </span>
                ))}
              </p>
            </div>

            {audioError && (
              <p className="text-xs font-semibold text-[#9E1B32] dark:text-[#F28B82] text-center">
                {audioError}
              </p>
            )}

            <ReciterSelect
              id="circle-reciter-select"
              value={reciterId}
              onChange={handleChangeReciter}
            />

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={handleToggleListen}
                className="min-h-[52px] sm:flex-1 flex items-center justify-center gap-2 rounded-2xl border border-[#143A2E]/35 bg-[#FAF6EE] text-[#143A2E] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] dark:text-[#EFEAE0] px-5 text-sm sm:text-base font-bold hover:bg-[#EFE8DA] dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                {isPlayingAudio ? (
                  <>
                    <Pause className="h-5 w-5" />
                    <span>إيقاف التلاوة</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-5 w-5" />
                    <span>استمع ({getReciter(reciterId).shortNameAr})</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={advanceStep}
                className="min-h-[52px] sm:flex-1 flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm sm:text-base font-bold hover:opacity-95 transition-opacity cursor-pointer"
              >
                <BookOpen className="h-5 w-5" />
                <span>حفظته، سمّع الآن</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP TYPE 3 & 6: 5-Minute Mental Review Countdown Timer */}
        {isWaitStep && (
          <div className="rounded-2xl border border-[#B08D57]/30 bg-[#FFFDF5] dark:bg-[#0F1B16] p-6 sm:p-8 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#143A2E]/10 text-[#143A2E] dark:bg-[#C9A96E]/15 dark:text-[#C9A96E]">
              {remainingSeconds === 0 ? (
                <BellRing className="h-7 w-7" />
              ) : (
                <Clock className="h-7 w-7" />
              )}
            </div>

            <div className="text-5xl sm:text-6xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums tracking-wider">
              {formatMMSS(remainingSeconds)}
            </div>

            <p className="text-sm sm:text-base font-bold text-[#2C3A33] dark:text-[#E2EAE5]">
              {remainingSeconds === 0
                ? 'انتهت ٥ دقائق! حان وقت التسميع الثاني الآن'
                : currentStep.type === 'wait_page_5m'
                ? 'راجع الوجه في ذهنك، بعد ٥ دقائق تسمّعه مرة ثانية'
                : 'راجعه في ذهنك، بعد ٥ دقائق تسمّعه مرة ثانية'}
            </p>

            {remainingSeconds === 0 || timerDoneBellFired ? (
              <button
                type="button"
                onClick={advanceStep}
                className="min-h-[52px] rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-8 text-base font-bold hover:opacity-95 cursor-pointer"
              >
                ابدأ التسميع الثاني
              </button>
            ) : (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={advanceStep}
                  className="min-h-[42px] rounded-xl border border-[#B08D57]/35 px-4 text-xs sm:text-sm font-semibold text-[#64726A] dark:text-[#9AA8A0] hover:text-[#143A2E] dark:hover:text-[#EFEAE0] cursor-pointer"
                >
                  تخطّي المؤقت والبدء بالتسميع الثاني الآن
                </button>
              </div>
            )}
          </div>
        )}

        {/* STEP TYPES 2, 4, 5, 7, 8: Recitation Steps (Voice or Manual Self-Recite) */}
        {currentStep.type !== 'memorize_segment' && !isWaitStep && (
          <HifzVoiceReciter
            studentName={studentName}
            ayahs={currentStep.ayahs}
            stepId={currentStep.id}
            previousErrorsOnStep={stepErrorCounts[currentStep.id] ?? 0}
            passButtonLabel={
              stepIndex + 1 < steps.length ? 'الخطوة التالية' : 'إنهاء جلسة الحفظ'
            }
            allowSoftManualPass={
              currentStep.type === 'recite_page_1' ||
              currentStep.type === 'recite_page_2' ||
              currentStep.type === 'recite_wird_full'
            }
            onAttemptRecorded={handleVoiceAttempt}
            onPass={advanceStep}
          />
        )}
      </div>
    </div>
  );
};
