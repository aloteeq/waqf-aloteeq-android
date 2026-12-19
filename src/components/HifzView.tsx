import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookCheck,
  BookOpen,
  CalendarPlus,
  Check,
  Clock,
  Download,
  Headphones,
  Mic,
  Moon,
  Play,
  QrCode,
  RotateCcw,
  ScanLine,
  Settings,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  CityLocation,
  HifzDailyAmount,
  HifzDirection,
  HifzProfile,
  HifzSessionStep,
  HifzStartMode,
  HifzState,
  HifzTargetPlan,
  HifzWirdKind,
  KhatmahState,
  MushafFocusRequest,
  QuranAyah,
  RamadanTaraweehState,
  SurahInfo,
} from '../types';
import {
  buildMemorizationSessionSteps,
  completeMemorizationCircleSession,
  completeQuickReviewOfScattered,
  completeTodayKhatmahWird,
  completeTonightTaraweeh,
  computeHifzStats,
  computeTodayKhatmahWird,
  createSimpleProfileState,
  describeAyahRangeArabic,
  describePagesArabic,
  formatLocalDateKey,
  loadActiveHifzSession,
  loadHifzState,
  loadTodayWirdPlan,
  markCalendarExported,
  markDailySlotReviewDone,
  markReviewCompletedWithoutRecitation,
  recordVoiceRecitationMetrics,
  resetHifzState,
  saveHifzState,
  TOTAL_QURAN_PAGES,
  updateHifzStartingPoint,
  updateKhatmahState,
  updateScatteredSurahs,
  updateTaraweehState,
  updateTargetPlan,
  type TodayWirdPlan,
  type WirdPortionData,
} from '../services/hifzService';
import { fetchMushafPage, fetchSurahList } from '../services/quranApi';
import { calculatePrayerTimes } from '../services/prayerService';
import { formatPrayerTimeArabic, toArabicDigits } from '../utils/arabic';
import {
  daysSinceCalendarExport,
  downloadHifzCalendarICS,
  resolveDailyHifzSchedule,
} from '../utils/hifzCalendar';
import { downloadProgressBackupFile } from '../utils/hifzTransfer';
import { LineDotDivider } from './Ornaments';
import { HifzOnboarding } from './hifz/HifzOnboarding';
import { HifzCircleSession, getPortionPagesKey } from './hifz/HifzCircleSession';
import { HifzVoiceReciter, type VoiceAttemptSummary } from './hifz/HifzVoiceReciter';
import { HifzProgressPanel } from './hifz/HifzProgressPanel';
import { HifzSettingsPanel } from './hifz/HifzSettingsPanel';
import { HifzLevelReportCard } from './hifz/HifzLevelReportCard';
import { HifzTransferModal, type TransferModalMode } from './hifz/HifzTransferModal';
import { KhatmahWirdCard } from './hifz/KhatmahWirdCard';
import { RamadanTaraweehCard } from './hifz/RamadanTaraweehCard';
import { MemorizeModeView } from './hifz/MemorizeModeView';

interface HifzViewProps {
  city: CityLocation;
  onOpenMushafFocus: (request: MushafFocusRequest) => void;
  externalResumeNonce?: number;
}

type HifzSubTab = 'memorize' | 'today' | 'khatmah' | 'ramadan' | 'progress' | 'settings';

export const HifzView: React.FC<HifzViewProps> = ({
  city,
  onOpenMushafFocus,
  externalResumeNonce = 0,
}) => {
  const [state, setState] = useState<HifzState>(loadHifzState);
  const [surahs, setSurahs] = useState<SurahInfo[]>([]);
  const [subTab, setSubTab] = useState<HifzSubTab>('memorize');

  useEffect(() => {
    if (externalResumeNonce > 0) {
      setSubTab('memorize');
    }
  }, [externalResumeNonce]);

  const [wirdPlan, setWirdPlan] = useState<TodayWirdPlan | null>(null);
  const [wirdLoading, setWirdLoading] = useState<boolean>(false);
  const [wirdError, setWirdError] = useState<string | null>(null);
  const [icsFeedback, setIcsFeedback] = useState<boolean>(false);
  const [backupToast, setBackupToast] = useState<boolean>(false);
  const [loadingTaraweehRecite, setLoadingTaraweehRecite] = useState<boolean>(false);

  // Offline QR / text / backup transfer modal
  const [transferModal, setTransferModal] = useState<{
    open: boolean;
    mode: TransferModalMode;
  }>({ open: false, mode: 'send' });

  // Active full step-by-step memorization circle session
  const [circleSessionOpen, setCircleSessionOpen] = useState<boolean>(false);

  // Active standalone recitation (Near, Far, Weak, Dhuhr, Maghrib, Taraweeh)
  const [standaloneRecite, setStandaloneRecite] = useState<{
    kind: HifzWirdKind;
    portion: WirdPortionData;
    errorCount: number;
  } | null>(null);

  const isHijriRamadan = useMemo(() => {
    return calculatePrayerTimes(city.lat, city.lng, new Date()).isRamadan;
  }, [city.lat, city.lng]);

  useEffect(() => {
    let active = true;
    fetchSurahList()
      .then((list) => {
        if (active) setSurahs(list);
      })
      .catch(() => {
        // Fallback silently if offline before initial Surah cache
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshWird = useCallback(async (targetState: HifzState) => {
    if (!targetState.profile) {
      setWirdPlan(null);
      return;
    }
    setWirdLoading(true);
    setWirdError(null);
    try {
      const plan = await loadTodayWirdPlan(targetState);
      setWirdPlan(plan);
    } catch (err) {
      setWirdError(
        err instanceof Error
          ? err.message
          : 'تعذّر تحميل صفحات ورد اليوم، يرجى التأكد من حفظ المصحف أو الاتصال بالإنترنت.'
      );
    } finally {
      setWirdLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshWird(state);
  }, [state, refreshWird]);

  const commitState = useCallback((next: HifzState) => {
    saveHifzState(next);
    setState(next);
  }, []);

  const handleCompleteSimpleName = (name: string) => {
    const initial = createSimpleProfileState(name);
    commitState(initial);
    setSubTab('memorize');
  };

  const handleSaveProfile = (nextProfile: HifzProfile) => {
    commitState({
      ...state,
      profile: nextProfile,
    });
  };

  const handleUpdateTargetPlan = (patch: Partial<HifzTargetPlan>) => {
    commitState(updateTargetPlan(state, patch));
  };

  const handleUpdateKhatmah = (patch: Partial<KhatmahState>) => {
    commitState(updateKhatmahState(state, patch));
  };

  const handleCompleteKhatmahToday = () => {
    commitState(completeTodayKhatmahWird(state));
  };

  const handleUpdateTaraweeh = (patch: Partial<RamadanTaraweehState>) => {
    commitState(updateTaraweehState(state, patch));
  };

  const handleCompleteTaraweehTonight = () => {
    commitState(completeTonightTaraweeh(state));
  };

  const handleReciteTaraweehTonight = async (pages: number[], label: string) => {
    if (pages.length === 0) return;
    setLoadingTaraweehRecite(true);
    try {
      const loaded = await Promise.all(pages.map((p) => fetchMushafPage(p)));
      const ayahs: QuranAyah[] = [];
      for (const pg of loaded) {
        for (const a of pg.ayahs) ayahs.push(a);
      }
      const portion: WirdPortionData = {
        kind: 'taraweeh',
        title: label,
        subtitle: 'مراجعة صفحات التراويح قبل العشاء',
        rangeSummary: describeAyahRangeArabic(ayahs),
        pagesSummary: describePagesArabic(pages),
        pages,
        ayahs,
        completed: false,
      };
      setStandaloneRecite({ kind: 'taraweeh', portion, errorCount: 0 });
    } catch {
      setWirdError('تعذّر تحميل صفحات مراجعة الليلة، تأكد من حفظ المصحف أو الاتصال بالإنترنت.');
    } finally {
      setLoadingTaraweehRecite(false);
    }
  };

  const handleChangeStartPoint = (
    startMode: HifzStartMode,
    direction: HifzDirection,
    lastReachedPage: number | null
  ) => {
    commitState(updateHifzStartingPoint(state, startMode, direction, lastReachedPage));
  };

  const handleChangeScatteredSurahs = (nextSurahs: number[]) => {
    commitState(updateScatteredSurahs(state, nextSurahs));
  };

  const handleAcceptSuggestion = (newAmount: HifzDailyAmount, periodIndex: number) => {
    if (!state.profile) return;
    commitState({
      ...state,
      profile: {
        ...state.profile,
        dailyAmount: newAmount,
        autoSelectedAmount: false,
      },
      lastAcknowledgedReportPeriod: Math.max(state.lastAcknowledgedReportPeriod, periodIndex),
    });
  };

  const handleKeepCurrentPlan = (periodIndex: number) => {
    commitState({
      ...state,
      lastAcknowledgedReportPeriod: Math.max(state.lastAcknowledgedReportPeriod, periodIndex),
    });
  };

  const handleExportCalendarICS = () => {
    if (!state.profile) return;
    downloadHifzCalendarICS(state.profile, city);
    commitState(markCalendarExported(state));
    setIcsFeedback(true);
    window.setTimeout(() => setIcsFeedback(false), 3500);
  };

  const handleDownloadBackup = () => {
    downloadProgressBackupFile(state);
    setBackupToast(true);
    window.setTimeout(() => setBackupToast(false), 3000);
  };

  const handleResetPlan = () => {
    const empty = resetHifzState();
    setState(empty);
    setCircleSessionOpen(false);
    setStandaloneRecite(null);
    setSubTab('today');
  };

  const handleOpenInMushaf = (page: number, ayahNumbers: number[], label: string) => {
    onOpenMushafFocus({
      page,
      highlightAyahNumbers: ayahNumbers,
      label,
      nonce: Date.now(),
    });
  };

  const handleCircleAttemptRecorded = (
    step: HifzSessionStep,
    summary: VoiceAttemptSummary
  ) => {
    commitState(
      recordVoiceRecitationMetrics(state, {
        ayahs: step.ayahs,
        errorAyahNumbersInSurah: summary.errorAyahNumbersInSurah,
        wrongWordCount: summary.wrongWordCount,
        harakaCount: summary.harakaCount,
        passed: summary.passed,
      })
    );
  };

  const handleCircleSessionComplete = () => {
    if (!wirdPlan?.newPortion) return;
    commitState(completeMemorizationCircleSession(state, wirdPlan.newPortion));
  };

  const handleStandaloneAttempt = (summary: VoiceAttemptSummary) => {
    if (!standaloneRecite) return;
    commitState(
      recordVoiceRecitationMetrics(state, {
        ayahs: standaloneRecite.portion.ayahs,
        errorAyahNumbersInSurah: summary.errorAyahNumbersInSurah,
        wrongWordCount: summary.wrongWordCount,
        harakaCount: summary.harakaCount,
        passed: summary.passed,
      })
    );
    if (!summary.passed) {
      setStandaloneRecite((prev) =>
        prev ? { ...prev, errorCount: prev.errorCount + 1 } : null
      );
    }
  };

  const handleStandalonePass = () => {
    if (!standaloneRecite) return;
    const { kind, portion } = standaloneRecite;
    if (kind === 'near' || kind === 'far') {
      commitState(
        markReviewCompletedWithoutRecitation(state, kind, portion.pages.length)
      );
    } else if (kind === 'daily_dhuhr') {
      commitState(markDailySlotReviewDone(state, 'dhuhr'));
    } else if (kind === 'daily_maghrib') {
      commitState(markDailySlotReviewDone(state, 'maghrib'));
    } else if (kind === 'taraweeh') {
      commitState(completeTonightTaraweeh(state));
    }
    setStandaloneRecite(null);
  };

  const handlePracticeWeakAyahs = () => {
    if (!wirdPlan || wirdPlan.weakAyahsData.length === 0) return;
    const pages = Array.from(new Set(wirdPlan.weakAyahsData.map((a) => a.page))).sort(
      (a, b) => a - b
    );
    const portion: WirdPortionData = {
      kind: 'weak',
      title: 'تثبيت الآيات المتعثرة',
      subtitle: 'تُثبَّت الآية بعد قراءتها صحيحة مرتين متتاليتين',
      rangeSummary: describeAyahRangeArabic(wirdPlan.weakAyahsData),
      pagesSummary: describePagesArabic(pages),
      pages,
      ayahs: wirdPlan.weakAyahsData,
      completed: false,
    };
    setStandaloneRecite({ kind: 'weak', portion, errorCount: 0 });
  };

  const handleStartSlotReview = (slot: 'dhuhr' | 'maghrib') => {
    if (!wirdPlan?.newPortion || wirdPlan.newPortion.ayahs.length === 0) return;
    const kind: HifzWirdKind = slot === 'dhuhr' ? 'daily_dhuhr' : 'daily_maghrib';
    setStandaloneRecite({
      kind,
      portion: {
        ...wirdPlan.newPortion,
        kind,
        title: slot === 'dhuhr' ? 'تسميع ورد اليوم (وقت الظهر)' : 'تسميع ورد اليوم (وقت المغرب)',
        subtitle: 'مراجعة تثبيت ورد اليوم في وقتها',
      },
      errorCount: 0,
    });
  };

  // Detect resumable in-progress circle session for today
  const savedResumeLabel = useMemo(() => {
    if (!state.profile || !wirdPlan?.newPortion || wirdPlan.newPortion.completed) return null;
    const saved = loadActiveHifzSession();
    if (!saved) return null;
    const expectedKey = getPortionPagesKey(wirdPlan.newPortion);
    if (saved.dateKey !== wirdPlan.todayKey || saved.pagesKey !== expectedKey) return null;
    if (saved.currentStepIndex <= 0) return null;
    const steps = buildMemorizationSessionSteps(
      wirdPlan.newPortion,
      state.profile.segmentsPerPage || 3
    );
    return steps[saved.currentStepIndex]?.breadcrumb ?? null;
  }, [state.profile, wirdPlan, circleSessionOpen]);

  const dailySchedule = useMemo(() => {
    if (!state.profile) return null;
    return resolveDailyHifzSchedule(state.profile, city, new Date());
  }, [state.profile, city]);

  const todayKhatmahSummary = useMemo(
    () => computeTodayKhatmahWird(state.khatmah),
    [state.khatmah]
  );

  // First-time Simple Name-Only Welcome Screen
  if (!state.profile) {
    return (
      <div>
        <HifzOnboarding
          onCompleteName={handleCompleteSimpleName}
          onOpenReceiveTransfer={() => setTransferModal({ open: true, mode: 'receive' })}
        />

        <HifzTransferModal
          open={transferModal.open}
          initialMode={transferModal.mode}
          state={state}
          onClose={() => setTransferModal((prev) => ({ ...prev, open: false }))}
          onImported={(nextState) => {
            setState(nextState);
            setSubTab('today');
          }}
        />

        <p className="mx-auto max-w-2xl px-4 pb-4 text-center text-xs text-[#6B7A72] dark:text-[#9AA8A0]">
          التطبيق مساعد على الحفظ والمراجعة، ولا يغني عن التلقي والتصحيح على شيخ متقن
        </p>
      </div>
    );
  }

  // Active Step-by-Step Daily Memorization Circle Session
  if (circleSessionOpen && wirdPlan?.newPortion) {
    return (
      <div>
        <HifzCircleSession
          studentName={state.profile.name}
          todayKey={wirdPlan.todayKey || formatLocalDateKey()}
          portion={wirdPlan.newPortion}
          segmentsPerPage={state.profile.segmentsPerPage || 3}
          onAttemptRecorded={handleCircleAttemptRecorded}
          onCompleteSession={handleCircleSessionComplete}
          onExit={() => setCircleSessionOpen(false)}
        />
        <p className="mx-auto max-w-2xl px-4 pb-4 text-center text-xs text-[#6B7A72] dark:text-[#9AA8A0]">
          التطبيق مساعد على الحفظ والمراجعة، ولا يغني عن التلقي والتصحيح على شيخ متقن
        </p>
      </div>
    );
  }

  // Active Standalone Voice/Manual Recitation (Near, Far, Weak, Dhuhr, Maghrib, Taraweeh)
  if (standaloneRecite) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 sm:px-6 py-4 sm:py-6 space-y-4">
        <div className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                {standaloneRecite.portion.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#64726A] dark:text-[#9AA8A0] mt-0.5">
                {standaloneRecite.portion.rangeSummary} · {standaloneRecite.portion.pagesSummary}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStandaloneRecite(null)}
              className="min-h-[42px] flex items-center gap-1 rounded-xl border border-[#B08D57]/35 px-3 text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
              <span>خروج</span>
            </button>
          </div>

          <HifzVoiceReciter
            studentName={state.profile.name}
            ayahs={standaloneRecite.portion.ayahs}
            stepId={`standalone-${standaloneRecite.kind}-${standaloneRecite.portion.pages.join('-')}`}
            previousErrorsOnStep={standaloneRecite.errorCount}
            passButtonLabel="اعتماد إتمام التسميع"
            allowSoftManualPass
            onAttemptRecorded={handleStandaloneAttempt}
            onPass={handleStandalonePass}
          />
        </div>

        <p className="text-center text-xs text-[#6B7A72] dark:text-[#9AA8A0]">
          التطبيق مساعد على الحفظ والمراجعة، ولا يغني عن التلقي والتصحيح على شيخ متقن
        </p>
      </div>
    );
  }

  const stats = computeHifzStats(state);
  const daysSinceExport = daysSinceCalendarExport(state.calendarExportedAt);
  const needsCalendarRenewal = daysSinceExport !== null && daysSinceExport >= 30;
  const targetStatus = wirdPlan?.targetPlanStatus;

  const renderReviewTaskRow = (portion: WirdPortionData, indexLabel: string) => {
    const firstPage = portion.pages[0] ?? 1;
    const ayahIds = portion.ayahs.map((a) => a.number);
    const boosted = portion.boostedErrorPages ?? [];

    return (
      <div
        key={portion.kind}
        className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 transition-colors ${
          portion.completed
            ? 'border-[#143A2E]/35 bg-[#F2EFE4] dark:border-[#C9A96E]/35 dark:bg-[#14251F]'
            : 'border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613]'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
              {indexLabel} · {portion.subtitle}
            </div>
            <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              {portion.title}
            </h3>
          </div>

          <button
            type="button"
            disabled={portion.completed}
            onClick={() => {
              if (portion.kind === 'near' || portion.kind === 'far') {
                commitState(
                  markReviewCompletedWithoutRecitation(
                    state,
                    portion.kind,
                    portion.pages.length
                  )
                );
              }
            }}
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors whitespace-nowrap ${
              portion.completed
                ? 'bg-[#143A2E]/15 text-[#143A2E] dark:bg-[#C9A96E]/20 dark:text-[#8CD6B1]'
                : 'border border-[#143A2E]/35 text-[#143A2E] dark:border-[#C9A96E]/45 dark:text-[#C9A96E] hover:bg-[#143A2E]/8 cursor-pointer'
            }`}
          >
            <Check className="h-4 w-4" />
            <span>{portion.completed ? 'تم الإنجاز' : 'علامة إتمام'}</span>
          </button>
        </div>

        <div className="space-y-0.5">
          <div className="text-sm sm:text-base font-bold text-[#1B2621] dark:text-[#F2ECE1]">
            {portion.pagesSummary}
          </div>
          <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
            {portion.rangeSummary} · {toArabicDigits(portion.ayahs.length)} آية
          </div>
          {boosted.length > 0 && (
            <div className="text-xs font-semibold text-[#9E1B32] dark:text-[#F28B82] pt-0.5">
              مُعزّز بصفحات كثيرة الخطأ من التسميع: ص{' '}
              {boosted.map((p) => toArabicDigits(p)).join('، ')}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() =>
              handleOpenInMushaf(firstPage, ayahIds, `${portion.title}: ${portion.rangeSummary}`)
            }
            className="min-h-[44px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl border border-[#143A2E]/30 bg-[#FDFBF5] text-[#143A2E] dark:border-[#C9A96E]/40 dark:bg-[#13201B] dark:text-[#EFEAE0] px-4 text-xs sm:text-sm font-bold hover:bg-[#EFE8DA] dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>افتح في المصحف</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setStandaloneRecite({ kind: portion.kind, portion, errorCount: 0 })
            }
            className="min-h-[44px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-4 text-xs sm:text-sm font-bold hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <Mic className="h-4 w-4 shrink-0" />
            <span>{portion.completed ? 'أعد التسميع' : 'سمّع بالميكروفون'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Greeting Hero Card */}
      <section className="rounded-3xl bg-[#143A2E] text-[#FAF6EE] border border-[#C9A96E]/35 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold leading-snug">
              السلام عليكم يا {state.profile.name}
            </h1>
            <p className="text-xs sm:text-sm text-[#D5E1DA] tabular-nums">
              {targetStatus && targetStatus.enabled ? (
                <>
                  خطة الـ{toArabicDigits(targetStatus.targetJuzs)} جزءًا:{' '}
                  {toArabicDigits(targetStatus.memorizedTargetPagesCount)} من{' '}
                  {toArabicDigits(targetStatus.totalTargetPages)} صفحة (
                  {toArabicDigits(targetStatus.percent)}٪) · متبقي{' '}
                  {toArabicDigits(targetStatus.totalDaysRemaining)} يوم حتى ٧ فبراير ٢٠٢٧
                </>
              ) : (
                <>
                  محفوظك: {toArabicDigits(stats.memorizedJuzs)} جزء ·{' '}
                  {Number.isInteger(stats.memorizedPages)
                    ? toArabicDigits(stats.memorizedPages)
                    : `${toArabicDigits(Math.floor(stats.memorizedPages))}٫٥`}{' '}
                  من {toArabicDigits(TOTAL_QURAN_PAGES)} صفحة ({toArabicDigits(stats.percent)}٪)
                </>
              )}
              {stats.streakDays > 0
                ? ` · التزام ${toArabicDigits(stats.streakDays)} يوم`
                : ''}
            </p>
          </div>

          {/* Transfer & Offline Backup Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTransferModal({ open: true, mode: 'send' })}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 px-3 text-xs font-bold text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap"
            >
              <QrCode className="h-4 w-4 text-[#E8CE97]" />
              <span>نقل تقدّمي</span>
            </button>

            <button
              type="button"
              onClick={() => setTransferModal({ open: true, mode: 'receive' })}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 px-3 text-xs font-bold text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ScanLine className="h-4 w-4 text-[#E8CE97]" />
              <span>استلام تقدّمي</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadBackup}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 px-3 text-xs font-bold text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="h-4 w-4 text-[#E8CE97]" />
              <span>نسخة احتياطية</span>
            </button>
          </div>
        </div>

        {backupToast && (
          <div className="text-xs font-bold text-[#E8CE97]">
            ✓ تم حفظ نسخة احتياطية كاملة من بياناتك في ملف على جهازك
          </div>
        )}

        {/* Sub-Navigation Bar */}
        <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-black/20 p-1">
          {(
            [
              { id: 'memorize', label: 'حفظ وتسميع', Icon: Headphones },
              { id: 'today', label: 'مهمة اليوم', Icon: BookCheck },
              { id: 'khatmah', label: 'الورد اليومي', Icon: BookOpen },
              { id: 'ramadan', label: 'رمضان', Icon: Moon },
              { id: 'progress', label: 'التقدم', Icon: TrendingUp },
              { id: 'settings', label: 'الإعدادات', Icon: Settings },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`min-h-[42px] flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === id
                  ? 'bg-[#C9A96E] text-[#0D1613]'
                  : 'text-[#D7E3DC] hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Bi-weekly Level Report Alert on Today tab when due */}
      {subTab === 'today' && stats.assessment.hasUnreadReport && (
        <HifzLevelReportCard
          studentName={state.profile.name}
          assessment={stats.assessment}
          currentDailyAmount={state.profile.dailyAmount}
          remainingPages={stats.remainingPages}
          onAcceptSuggestion={handleAcceptSuggestion}
          onKeepCurrentPlan={handleKeepCurrentPlan}
          compactBanner
        />
      )}

      {/* SUB-TAB 0: FULL MEMORIZATION & RECITATION MODE («حفظ وتسميع») */}
      {subTab === 'memorize' && (
        <MemorizeModeView
          userName={state.profile.name}
          externalResumeNonce={externalResumeNonce}
        />
      )}

      {/* SUB-TAB 1: TODAY'S MISSION («مهمة اليوم») */}
      {subTab === 'today' && (
        <div className="space-y-4">
          {/* Auto-show Ramadan Taraweeh Card on top during Hijri Ramadan */}
          {isHijriRamadan && (
            <RamadanTaraweehCard
              taraweeh={state.taraweeh}
              city={city}
              isHijriRamadan={isHijriRamadan}
              onUpdate={handleUpdateTaraweeh}
              onCompleteTonight={handleCompleteTaraweehTonight}
              onReadInMushaf={(page, label) => handleOpenInMushaf(page, [], label)}
              onReciteTonight={(pages, label) => void handleReciteTaraweehTonight(pages, label)}
            />
          )}

          {wirdLoading || loadingTaraweehRecite ? (
            <div className="rounded-3xl border border-[#B08D57]/25 bg-[#FDFBF5] dark:bg-[#13201B] py-16 flex flex-col items-center justify-center gap-3 text-center">
              <div className="h-9 w-9 rounded-full border-2 border-[#B08D57]/30 border-t-[#143A2E] dark:border-t-[#C9A96E] animate-spin" />
              <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
                جارٍ تجهيز مهمة اليوم من مصحف المدينة…
              </p>
            </div>
          ) : wirdError ? (
            <div className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-6 text-center space-y-4">
              <p className="text-sm sm:text-base text-[#2C3A33] dark:text-[#D5DDD8]">{wirdError}</p>
              <button
                type="button"
                onClick={() => void refreshWird(state)}
                className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm font-bold cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>إعادة المحاولة</span>
              </button>
            </div>
          ) : wirdPlan ? (
            <>
              {/* Unified «مهمة اليوم» Card */}
              <section className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                      {wirdPlan.targetPlanStatus.enabled
                        ? `خطة حفظ ${toArabicDigits(wirdPlan.targetPlanStatus.targetJuzs)} جزءًا من سورة البقرة · آخر يوم ٧ فبراير ٢٠٢٧`
                        : 'برنامج الحفظ والمراجعة اليومي'}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                      مهمة اليوم
                    </h2>
                  </div>

                  {wirdPlan.targetPlanStatus.enabled && (
                    <div className="text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
                      المحفوظ: {toArabicDigits(wirdPlan.targetPlanStatus.memorizedTargetPagesCount)} /{' '}
                      {toArabicDigits(wirdPlan.targetPlanStatus.totalTargetPages)} صفحة
                    </div>
                  )}
                </div>

                {/* Notices: Review-only week OR Auto-redistribution */}
                {wirdPlan.targetPlanStatus.enabled && wirdPlan.targetPlanStatus.isReviewOnlyWeek && (
                  <div className="rounded-2xl border border-[#C9A96E]/45 bg-[#F4EDE0] dark:bg-[#192822] px-4 py-3 text-xs sm:text-sm font-semibold text-[#143A2E] dark:text-[#E8CE97]">
                    {wirdPlan.targetPlanStatus.isCompleted
                      ? 'أتممت حفظ الـ٢٠ جزءًا بحمد الله — ركّز اليوم على المراجعة والتثبيت.'
                      : `أسبوع المراجعة فقط (آخر ${toArabicDigits(
                          wirdPlan.targetPlanStatus.reviewOnlyDays
                        )} أيام قبل رمضان) — لا يوجد حفظ جديد، راجع محفوظك كاملًا بالتدوير.`}
                  </div>
                )}

                {wirdPlan.targetPlanStatus.enabled &&
                  wirdPlan.targetPlanStatus.wasAutoRedistributed && (
                    <div className="rounded-2xl border border-[#B08D57]/35 bg-[#F4EDE0]/85 dark:bg-[#1E2419] px-4 py-2.5 text-xs sm:text-sm text-[#7A5B2A] dark:text-[#E8CE97]">
                      تم توزيع الصفحات المتبقية تلقائيًا على الأيام المتبقية (
                      {toArabicDigits(wirdPlan.targetPlanStatus.dynamicDailyNewPages)} صفحة يوميًا) لتصل إلى هدفك قبل أسبوع المراجعة.
                    </div>
                  )}

                {wirdPlan.isRestDay && (
                  <div className="rounded-2xl border border-[#B08D57]/35 bg-[#F4EDE0]/85 dark:bg-[#172620] px-4 py-3 text-sm text-[#143A2E] dark:text-[#E8CE97]">
                    اليوم من أيام الراحة في خطتك؛ يمكنك الاكتفاء بمراجعة هادئة أو إنجاز الورد إن رغبت.
                  </div>
                )}

                {/* SECTION 1: New Memorization (from page X to page Y) */}
                {wirdPlan.newPortion ? (
                  <div
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 transition-colors ${
                      wirdPlan.newPortion.completed
                        ? 'border-[#143A2E]/35 bg-[#F2EFE4] dark:border-[#C9A96E]/35 dark:bg-[#14251F]'
                        : 'border-[#B08D57]/30 bg-[#FAF6EE] dark:bg-[#0D1613]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                          ١. الحفظ الجديد · {wirdPlan.newPortion.subtitle}
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                          {wirdPlan.newPortion.pagesSummary}
                        </h3>
                      </div>

                      <button
                        type="button"
                        disabled={wirdPlan.newPortion.completed}
                        onClick={() =>
                          commitState(
                            completeMemorizationCircleSession(state, wirdPlan.newPortion!)
                          )
                        }
                        className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                          wirdPlan.newPortion.completed
                            ? 'bg-[#143A2E]/15 text-[#143A2E] dark:bg-[#C9A96E]/20 dark:text-[#8CD6B1]'
                            : 'border border-[#143A2E]/35 text-[#143A2E] dark:border-[#C9A96E]/45 dark:text-[#C9A96E] hover:bg-[#143A2E]/8 cursor-pointer'
                        }`}
                      >
                        <Check className="h-4 w-4" />
                        <span>{wirdPlan.newPortion.completed ? 'تم الإنجاز' : 'علامة إتمام'}</span>
                      </button>
                    </div>

                    <div className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB] tabular-nums">
                      {wirdPlan.newPortion.rangeSummary} ·{' '}
                      {toArabicDigits(wirdPlan.newPortion.ayahs.length)} آية · مقسّم إلى{' '}
                      {toArabicDigits(state.profile.segmentsPerPage || 3)} مقاطع لكل وجه
                    </div>

                    {savedResumeLabel && (
                      <div className="rounded-xl border border-[#143A2E]/25 bg-[#F4EDE0]/80 dark:border-[#C9A96E]/30 dark:bg-[#192822] px-3 py-2 text-xs font-semibold text-[#143A2E] dark:text-[#E8CE97]">
                        لديك جلسة محفوظة عند: {savedResumeLabel}
                      </div>
                    )}

                    {wirdPlan.newPortion.carryoverMessage && (
                      <p className="rounded-xl border border-[#B08D57]/35 bg-[#F4EDE0]/80 dark:bg-[#231F14] px-3 py-2 text-xs font-semibold text-[#7A5B2A] dark:text-[#E8CE97]">
                        {wirdPlan.newPortion.carryoverMessage}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setCircleSessionOpen(true)}
                        className="min-h-[46px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-xs sm:text-sm font-bold hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                      >
                        <Play className="h-4 w-4 fill-current shrink-0" />
                        <span>
                          {wirdPlan.newPortion.completed
                            ? 'إعادة جلسة التسميع'
                            : savedResumeLabel
                            ? 'متابعة جلسة الحفظ'
                            : 'ابدأ جلسة الحفظ والتسميع'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleOpenInMushaf(
                            wirdPlan.newPortion!.pages[0] ?? 2,
                            wirdPlan.newPortion!.ayahs.map((a) => a.number),
                            `${wirdPlan.newPortion!.title}: ${wirdPlan.newPortion!.pagesSummary}`
                          )
                        }
                        className="min-h-[46px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl border border-[#143A2E]/30 bg-[#FDFBF5] text-[#143A2E] dark:border-[#C9A96E]/40 dark:bg-[#13201B] dark:text-[#EFEAE0] px-4 text-xs sm:text-sm font-bold hover:bg-[#EFE8DA] dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <BookOpen className="h-4 w-4 shrink-0" />
                        <span>اقرأ في المصحف</span>
                      </button>

                      {wirdPlan.newPortion.isQuickReviewOfScattered &&
                        !wirdPlan.newPortion.completed && (
                          <button
                            type="button"
                            onClick={() =>
                              commitState(
                                completeQuickReviewOfScattered(state, wirdPlan.newPortion!)
                              )
                            }
                            className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#64726A] dark:text-[#A4B3AB] hover:text-[#143A2E] cursor-pointer whitespace-nowrap"
                          >
                            <Check className="h-4 w-4" />
                            <span>أتممت المراجعة السريعة</span>
                          </button>
                        )}
                    </div>
                  </div>
                ) : (
                  !wirdPlan.targetPlanStatus.isReviewOnlyWeek && (
                    <div className="rounded-2xl border border-[#143A2E]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 text-center space-y-1">
                      <div className="text-base font-bold text-[#143A2E] dark:text-[#C9A96E]">
                        أتممت حفظ الورد المستهدف بحمد الله
                      </div>
                      <p className="text-xs text-[#5E6D65] dark:text-[#A4B3AB]">
                        واظب على المراجعة القريبة والقديمة لتثبيت المحفوظ.
                      </p>
                    </div>
                  )
                )}

                {/* SECTION 2: Last 5 Days Review */}
                {wirdPlan.nearPortion ? (
                  renderReviewTaskRow(wirdPlan.nearPortion, '٢. المراجعة القريبة')
                ) : (
                  <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE]/70 dark:bg-[#0D1613]/70 p-4 space-y-0.5">
                    <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                      ٢. مراجعة آخر ٥ أيام
                    </div>
                    <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
                      تظهر هنا تلقائيًا صفحات آخر ٥ أيام فور إتمام أول يوم من الحفظ الجديد.
                    </p>
                  </div>
                )}

                {/* SECTION 3: Old Rotating Review */}
                {wirdPlan.farPortion ? (
                  renderReviewTaskRow(wirdPlan.farPortion, '٣. المراجعة القديمة')
                ) : (
                  <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE]/70 dark:bg-[#0D1613]/70 p-4 space-y-0.5">
                    <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                      ٣. مراجعة قديمة بالتدوير
                    </div>
                    <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
                      تبدأ تلقائيًا بتدوير صفحاتك الأقدم (مع زيادة الصفحات كثيرة الخطأ في التسميع).
                    </p>
                  </div>
                )}
              </section>

              {/* Quick Daily Khatmah Reading Strip */}
              <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                    الورد اليومي للختمة ({toArabicDigits(state.khatmah.durationDays)} يومًا)
                  </div>
                  <div className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0] tabular-nums">
                    من صفحة {toArabicDigits(todayKhatmahSummary.fromPage)} إلى صفحة{' '}
                    {toArabicDigits(todayKhatmahSummary.toPage)} ({toArabicDigits(todayKhatmahSummary.pagesCount)} صفحة)
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenInMushaf(
                        todayKhatmahSummary.fromPage,
                        [],
                        `الورد اليومي: من صفحة ${toArabicDigits(
                          todayKhatmahSummary.fromPage
                        )} إلى صفحة ${toArabicDigits(todayKhatmahSummary.toPage)}`
                      )
                    }
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-4 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>اقرأ الآن</span>
                  </button>

                  {todayKhatmahSummary.completedToday ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#143A2E] dark:text-[#8CD6B1] px-2">
                      <Check className="h-4 w-4" />
                      <span>تم اليوم</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCompleteKhatmahToday}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#143A2E]/35 px-3.5 text-xs sm:text-sm font-bold text-[#143A2E] dark:border-[#C9A96E]/45 dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
                    >
                      <Check className="h-4 w-4" />
                      <span>أتممت وردي</span>
                    </button>
                  )}
                </div>
              </section>

              {/* 3x Daily Review Schedule Card (Morning + Dhuhr + Maghrib + .ics Calendar Export) */}
              {dailySchedule && wirdPlan.newPortion && (
                <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                        تثبيت ورد الحفظ (٣ مرات يوميًا) · حسب مواقيت {city.nameAr}
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                        تسميع ورد اليوم عند الظهر والمغرب
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSubTab('settings')}
                      className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E] hover:underline cursor-pointer"
                    >
                      تعديل الوقتين
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                          ١. جلسة الحفظ
                        </div>
                        <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums flex items-center gap-1 mt-0.5">
                          <Clock className="h-3.5 w-3.5 text-[#B08D57]" />
                          <span>{formatPrayerTimeArabic(dailySchedule.morning)}</span>
                        </div>
                      </div>
                      {wirdPlan.newPortion.completed ? (
                        <span className="text-xs font-bold text-[#143A2E] dark:text-[#8CD6B1]">
                          ✓ تم
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setCircleSessionOpen(true)}
                          className="min-h-[36px] rounded-lg bg-[#143A2E]/10 dark:bg-[#C9A96E]/20 px-2.5 text-xs font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer"
                        >
                          ابدأ
                        </button>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                          ٢. تسميع الظهر
                        </div>
                        <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums flex items-center gap-1 mt-0.5">
                          <Clock className="h-3.5 w-3.5 text-[#B08D57]" />
                          <span>{formatPrayerTimeArabic(dailySchedule.dhuhr)}</span>
                        </div>
                      </div>
                      {wirdPlan.dhuhrReviewDone ? (
                        <span className="text-xs font-bold text-[#143A2E] dark:text-[#8CD6B1]">
                          ✓ تم
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartSlotReview('dhuhr')}
                          className="min-h-[36px] rounded-lg bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-3 text-xs font-bold cursor-pointer"
                        >
                          سمّع
                        </button>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                          ٣. تسميع المغرب
                        </div>
                        <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums flex items-center gap-1 mt-0.5">
                          <Clock className="h-3.5 w-3.5 text-[#B08D57]" />
                          <span>{formatPrayerTimeArabic(dailySchedule.maghrib)}</span>
                        </div>
                      </div>
                      {wirdPlan.maghribReviewDone ? (
                        <span className="text-xs font-bold text-[#143A2E] dark:text-[#8CD6B1]">
                          ✓ تم
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartSlotReview('maghrib')}
                          className="min-h-[36px] rounded-lg bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-3 text-xs font-bold cursor-pointer"
                        >
                          سمّع
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Calendar .ics Export & 30-day Renewal */}
                  <div className="pt-2 border-t border-[#B08D57]/20 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#5E6D65] dark:text-[#A4B3AB]">
                      {needsCalendarRenewal
                        ? 'مضى ٣٠ يومًا على آخر إضافة — جدّد تنبيهات تقويم جوالك للـ٣٠ يومًا القادمة'
                        : 'أضف تنبيهات ٣٠ يومًا القادمة لتقويم جوالك لتصلك حتى والتطبيق مغلق'}
                    </p>
                    <button
                      type="button"
                      onClick={handleExportCalendarICS}
                      className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#143A2E]/35 bg-[#FAF6EE] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] px-4 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] hover:bg-[#EFE8DA] dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
                    >
                      <CalendarPlus className="h-4 w-4" />
                      <span>
                        {needsCalendarRenewal
                          ? 'تجديد التنبيهات (٣٠ يومًا)'
                          : 'أضف التنبيهات لتقويم جوالي'}
                      </span>
                    </button>
                  </div>

                  {icsFeedback && (
                    <p className="text-xs font-bold text-[#143A2E] dark:text-[#8CD6B1]">
                      ✓ تم تحميل ملف التقويم (.ics) — افتحه لحفظ تنبيهات «تسميع ورد الحفظ — وقف العتيق»
                    </p>
                  )}
                </section>
              )}

              {/* Weak Ayahs Quick Practice */}
              {wirdPlan.weakAyahsData.length > 0 && (
                <section className="rounded-2xl border border-[#B08D57]/35 bg-[#F4EDE0]/75 dark:bg-[#19251E] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                      لديك {toArabicDigits(wirdPlan.weakAyahsData.length)} آية تحتاج تثبيتًا إضافيًا
                    </div>
                    <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                      تُزال تلقائيًا من القائمة بعد تسميعها صحيحة مرتين متتاليتين
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handlePracticeWeakAyahs}
                    className="min-h-[42px] rounded-xl border border-[#143A2E]/35 bg-[#FDFBF5] dark:bg-[#0D1613] px-4 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
                  >
                    سمّع الآيات المتعثرة
                  </button>
                </section>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* SUB-TAB 2: DAILY KHATMAH WIRD («الورد اليومي») */}
      {subTab === 'khatmah' && (
        <KhatmahWirdCard
          khatmah={state.khatmah}
          city={city}
          onUpdate={handleUpdateKhatmah}
          onCompleteToday={handleCompleteKhatmahToday}
          onReadNow={(page, label) => handleOpenInMushaf(page, [], label)}
        />
      )}

      {/* SUB-TAB 3: RAMADAN TARAWEEH REVIEW («في رمضان») */}
      {subTab === 'ramadan' && (
        <RamadanTaraweehCard
          taraweeh={state.taraweeh}
          city={city}
          isHijriRamadan={isHijriRamadan}
          onUpdate={handleUpdateTaraweeh}
          onCompleteTonight={handleCompleteTaraweehTonight}
          onReadInMushaf={(page, label) => handleOpenInMushaf(page, [], label)}
          onReciteTonight={(pages, label) => void handleReciteTaraweehTonight(pages, label)}
        />
      )}

      {/* SUB-TAB 4: PROGRESS & TRACKING («التقدم») */}
      {subTab === 'progress' && (
        <HifzProgressPanel
          state={state}
          onPracticeWeakAyahs={handlePracticeWeakAyahs}
          onOpenPageInMushaf={handleOpenInMushaf}
          onAcceptSuggestion={handleAcceptSuggestion}
          onKeepCurrentPlan={handleKeepCurrentPlan}
        />
      )}

      {/* SUB-TAB 5: SETTINGS («الإعدادات») */}
      {subTab === 'settings' && (
        <HifzSettingsPanel
          state={state}
          profile={state.profile}
          city={city}
          surahs={surahs}
          onSaveProfile={handleSaveProfile}
          onUpdateTargetPlan={handleUpdateTargetPlan}
          onChangeStartPoint={handleChangeStartPoint}
          onChangeScatteredSurahs={handleChangeScatteredSurahs}
          onExportCalendarICS={handleExportCalendarICS}
          onOpenTransfer={(mode) => setTransferModal({ open: true, mode })}
          onDownloadBackup={handleDownloadBackup}
          onResetPlan={handleResetPlan}
        />
      )}

      <HifzTransferModal
        open={transferModal.open}
        initialMode={transferModal.mode}
        state={state}
        onClose={() => setTransferModal((prev) => ({ ...prev, open: false }))}
        onImported={(nextState) => {
          setState(nextState);
          setSubTab('today');
        }}
      />

      <LineDotDivider className="pt-2 opacity-70" />

      <p className="text-center text-xs leading-relaxed text-[#6B7A72] dark:text-[#9AA8A0] pb-2">
        التطبيق مساعد على الحفظ والمراجعة، ولا يغني عن التلقي والتصحيح على شيخ متقن
      </p>
    </div>
  );
};
