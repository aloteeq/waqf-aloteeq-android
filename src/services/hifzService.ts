import type {
  AlertablePrayerKey,
  HifzDailyAmount,
  HifzDayLog,
  HifzDirection,
  HifzLevelTier,
  HifzPageRecitationStat,
  HifzProfile,
  HifzReciteGrade,
  HifzReviewPages,
  HifzSavedSessionState,
  HifzSegmentsPerPage,
  HifzSessionStep,
  HifzStartMode,
  HifzState,
  HifzTargetPlan,
  HifzWeakAyah,
  HifzWirdKind,
  KhatmahState,
  QuranAyah,
  RamadanTaraweehState,
} from '../types';
import { JUZ_LIST, SURAH_START_PAGES, toArabicDigits } from '../utils/arabic';
import { fetchMushafPage } from './quranApi';

export const HIFZ_STORAGE_KEY = 'waqf_hifz_state_v1';
export const HIFZ_SESSION_STORAGE_KEY = 'waqf_hifz_active_session_v1';
export const HIFZ_STATE_UPDATED_EVENT = 'waqf-hifz-state-updated';
export const TOTAL_QURAN_PAGES = 604;
export const LEVEL_REPORT_INTERVAL_DAYS = 14;
export const FIVE_MINUTES_MS = 5 * 60 * 1000;

export const DEFAULT_PRE_RAMADAN_DEADLINE = '2027-02-07';
export const DEFAULT_TARGET_JUZS = 20;
export const DEFAULT_TARGET_START_PAGE = 2; // Beginning of Surah Al-Baqarah in 604-page Madinah Mushaf
export const DEFAULT_TARGET_END_PAGE = 401; // End of Juz 20 (Juz 21 starts on page 402)
export const DEFAULT_REVIEW_ONLY_DAYS = 7;

export const ARABIC_WEEKDAYS: readonly { dayIndex: number; short: string; full: string }[] = [
  { dayIndex: 6, short: 'سبت', full: 'السبت' },
  { dayIndex: 0, short: 'أحد', full: 'الأحد' },
  { dayIndex: 1, short: 'إثنين', full: 'الإثنين' },
  { dayIndex: 2, short: 'ثلاثاء', full: 'الثلاثاء' },
  { dayIndex: 3, short: 'أربعاء', full: 'الأربعاء' },
  { dayIndex: 4, short: 'خميس', full: 'الخميس' },
  { dayIndex: 5, short: 'جمعة', full: 'الجمعة' },
];

export const DAILY_AMOUNT_OPTIONS: readonly {
  value: HifzDailyAmount;
  label: string;
  sublabel: string;
}[] = [
  { value: 0.5, label: 'نصف وجه', sublabel: 'مناسب للمبتدئ والانشغال' },
  { value: 1, label: 'وجه واحد', sublabel: 'صفحة يوميًا — متوازن ومثمر' },
  { value: 2, label: 'وجهان', sublabel: 'صفحتان يوميًا — همة عالية' },
  { value: 3, label: 'ثلاثة أوجه', sublabel: '٣ صفحات يوميًا — برنامج مكثّف' },
];

export const REVIEW_AMOUNT_OPTIONS: readonly {
  value: HifzReviewPages;
  label: string;
  sublabel: string;
}[] = [
  { value: 5, label: 'ربع جزء', sublabel: '٥ صفحات يوميًا' },
  { value: 10, label: 'نصف جزء', sublabel: '١٠ صفحات يوميًا' },
  { value: 20, label: 'جزء كامل', sublabel: '٢٠ صفحة يوميًا' },
];

export function getDailyAmountAccusativeLabel(amount: HifzDailyAmount): string {
  switch (amount) {
    case 0.5:
      return 'نصف وجه';
    case 1:
      return 'وجه';
    case 2:
      return 'وجهين';
    case 3:
      return 'ثلاثة أوجه';
  }
}

export function formatLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getJuzPageRange(juzNumber: number): { startPage: number; endPage: number } {
  const idx = Math.min(29, Math.max(0, juzNumber - 1));
  const startPage = JUZ_LIST[idx]?.startPage ?? 1;
  const endPage = idx < 29 ? (JUZ_LIST[idx + 1]?.startPage ?? 605) - 1 : TOTAL_QURAN_PAGES;
  return { startPage, endPage };
}

export function getSurahPageRange(surahNumber: number): { startPage: number; endPage: number } {
  const idx = Math.min(113, Math.max(0, surahNumber - 1));
  const startPage = SURAH_START_PAGES[idx] ?? 1;
  if (idx >= 113) {
    return { startPage, endPage: TOTAL_QURAN_PAGES };
  }
  const nextStart = SURAH_START_PAGES[idx + 1] ?? TOTAL_QURAN_PAGES;
  const endPage = nextStart > startPage ? nextStart - 1 : startPage;
  return { startPage, endPage };
}

export function computePagesForSurahs(surahNumbers: number[]): number[] {
  const set = new Set<number>();
  for (const s of surahNumbers) {
    const { startPage, endPage } = getSurahPageRange(s);
    for (let p = startPage; p <= endPage; p++) {
      set.add(p);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function getDefaultTargetPlan(todayKey: string = formatLocalDateKey()): HifzTargetPlan {
  return {
    enabled: true,
    targetJuzs: DEFAULT_TARGET_JUZS,
    startPage: DEFAULT_TARGET_START_PAGE,
    endPage: DEFAULT_TARGET_END_PAGE,
    deadlineDate: DEFAULT_PRE_RAMADAN_DEADLINE,
    reviewOnlyDays: DEFAULT_REVIEW_ONLY_DAYS,
    startDate: todayKey,
  };
}

export function getDefaultKhatmahState(todayKey: string = formatLocalDateKey()): KhatmahState {
  return {
    durationDays: 30,
    currentPage: 1,
    startDate: todayKey,
    reminderEnabled: true,
    reminderPrayer: 'fajr',
    reminderAfterMinutes: 15,
    completedDates: [],
    completedKhatmahs: 0,
  };
}

export function getDefaultTaraweehState(): RamadanTaraweehState {
  return {
    enabled: false,
    configured: false,
    pagesPerNight: 20,
    currentPage: 2,
    currentNight: 1,
    reminderEnabled: true,
    reminderBeforeIshaMinutes: 30,
    completedDates: [],
  };
}

export function getEmptyHifzState(): HifzState {
  const todayKey = formatLocalDateKey();
  return {
    profile: null,
    memorizedPages: [],
    scatteredSurahs: [],
    scatteredPages: [],
    partialHalfPage: null,
    cursorPage: 2,
    recentHistory: [],
    farReviewCursor: 0,
    weakAyahs: [],
    pageStats: {},
    dayLogs: {},
    lastAcknowledgedReportPeriod: 0,
    targetPlan: getDefaultTargetPlan(todayKey),
    khatmah: getDefaultKhatmahState(todayKey),
    taraweeh: getDefaultTaraweehState(),
  };
}

function normalizeDayLog(
  date: string,
  raw: Partial<HifzDayLog> | undefined,
  fallbackReq: number
): HifzDayLog {
  const newCompleted = Boolean(raw?.newCompleted);
  const newCarryover = Boolean(raw?.newCarryover);
  const requiredPages =
    typeof raw?.requiredPages === 'number' && raw.requiredPages > 0
      ? raw.requiredPages
      : fallbackReq;
  const completedPages =
    typeof raw?.completedPages === 'number' && raw.completedPages >= 0
      ? raw.completedPages
      : newCompleted
      ? requiredPages
      : 0;
  const reciteCorrectCount =
    typeof raw?.reciteCorrectCount === 'number' ? raw.reciteCorrectCount : 0;
  const reciteHesitatedCount =
    typeof raw?.reciteHesitatedCount === 'number' ? raw.reciteHesitatedCount : 0;
  const reciteWrongCount =
    typeof raw?.reciteWrongCount === 'number' ? raw.reciteWrongCount : 0;
  const reciteTotalAyahs =
    typeof raw?.reciteTotalAyahs === 'number'
      ? raw.reciteTotalAyahs
      : reciteCorrectCount + reciteHesitatedCount + reciteWrongCount;

  return {
    date,
    requiredPages,
    completedPages,
    newCompleted,
    nearCompleted: Boolean(raw?.nearCompleted),
    farCompleted: Boolean(raw?.farCompleted),
    dhuhrReviewDone: Boolean(raw?.dhuhrReviewDone),
    maghribReviewDone: Boolean(raw?.maghribReviewDone),
    newCarryover,
    neededRetry: Boolean(raw?.neededRetry || newCarryover),
    retryAttemptsCount:
      typeof raw?.retryAttemptsCount === 'number' ? raw.retryAttemptsCount : 0,
    harakaAlertsCount:
      typeof raw?.harakaAlertsCount === 'number' ? raw.harakaAlertsCount : 0,
    reciteCorrectCount,
    reciteHesitatedCount,
    reciteWrongCount,
    reciteTotalAyahs,
    isMemorizationDay: Boolean(
      raw?.isMemorizationDay || newCompleted || newCarryover || reciteTotalAyahs > 0
    ),
  };
}

export function loadHifzState(): HifzState {
  try {
    const raw = localStorage.getItem(HIFZ_STORAGE_KEY);
    if (!raw) return getEmptyHifzState();
    const parsed = JSON.parse(raw) as Partial<HifzState>;
    if (!parsed || typeof parsed !== 'object') return getEmptyHifzState();

    let profile: HifzProfile | null = null;
    if (parsed.profile) {
      const p = parsed.profile;
      const direction: HifzDirection =
        p.direction === 'down_from_fatiha' ? 'down_from_fatiha' : 'up_from_nas';
      const startMode: HifzStartMode =
        p.startMode === 'baqarah' || p.startMode === 'juz_amma' || p.startMode === 'continue'
          ? p.startMode
          : direction === 'down_from_fatiha'
          ? 'baqarah'
          : 'juz_amma';
      const segmentsPerPage: HifzSegmentsPerPage =
        p.segmentsPerPage === 2 || p.segmentsPerPage === 3 || p.segmentsPerPage === 4
          ? p.segmentsPerPage
          : 3;

      profile = {
        name: p.name || 'حافظ القرآن',
        startMode,
        direction,
        dailyAmount:
          p.dailyAmount === 0.5 || p.dailyAmount === 1 || p.dailyAmount === 2 || p.dailyAmount === 3
            ? p.dailyAmount
            : 1,
        autoSelectedAmount: Boolean(p.autoSelectedAmount),
        restDays: Array.isArray(p.restDays)
          ? p.restDays.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6)
          : [5],
        reminderTime: p.reminderTime || '05:30',
        dhuhrReviewMode: p.dhuhrReviewMode === 'custom' ? 'custom' : 'adhan',
        dhuhrReviewTime: typeof p.dhuhrReviewTime === 'string' ? p.dhuhrReviewTime : undefined,
        maghribReviewMode: p.maghribReviewMode === 'custom' ? 'custom' : 'adhan',
        maghribReviewTime: typeof p.maghribReviewTime === 'string' ? p.maghribReviewTime : undefined,
        segmentsPerPage,
        dailyReviewPages:
          p.dailyReviewPages === 5 || p.dailyReviewPages === 10 || p.dailyReviewPages === 20
            ? p.dailyReviewPages
            : 5,
        createdAt: p.createdAt || new Date().toISOString(),
      };
    }

    const fallbackReq = profile?.dailyAmount ?? 1;
    const rawLogs = parsed.dayLogs && typeof parsed.dayLogs === 'object' ? parsed.dayLogs : {};
    const normalizedLogs: Record<string, HifzDayLog> = {};
    for (const [k, v] of Object.entries(rawLogs)) {
      normalizedLogs[k] = normalizeDayLog(k, v, fallbackReq);
    }

    const memorizedPages = Array.isArray(parsed.memorizedPages)
      ? Array.from(
          new Set(
            parsed.memorizedPages.filter(
              (p): p is number => typeof p === 'number' && p >= 1 && p <= TOTAL_QURAN_PAGES
            )
          )
        ).sort((a, b) => a - b)
      : [];

    const scatteredSurahs = Array.isArray(parsed.scatteredSurahs)
      ? Array.from(
          new Set(
            parsed.scatteredSurahs.filter(
              (s): s is number => typeof s === 'number' && s >= 1 && s <= 114
            )
          )
        ).sort((a, b) => a - b)
      : [];

    const memorizedSet = new Set(memorizedPages);
    const scatteredPages = Array.isArray(parsed.scatteredPages)
      ? Array.from(
          new Set(
            parsed.scatteredPages.filter(
              (p): p is number =>
                typeof p === 'number' &&
                p >= 1 &&
                p <= TOTAL_QURAN_PAGES &&
                !memorizedSet.has(p)
            )
          )
        ).sort((a, b) => a - b)
      : computePagesForSurahs(scatteredSurahs).filter((p) => !memorizedSet.has(p));

    const todayKey = formatLocalDateKey();

    // Normalize per-page recitation stats
    const rawPageStats =
      parsed.pageStats && typeof parsed.pageStats === 'object' ? parsed.pageStats : {};
    const pageStats: Record<number, HifzPageRecitationStat> = {};
    for (const [k, v] of Object.entries(rawPageStats)) {
      const pNum = Number(k);
      if (Number.isInteger(pNum) && pNum >= 1 && pNum <= TOTAL_QURAN_PAGES && v && typeof v === 'object') {
        const stat = v as Partial<HifzPageRecitationStat>;
        pageStats[pNum] = {
          page: pNum,
          attempts: typeof stat.attempts === 'number' ? Math.max(0, stat.attempts) : 0,
          totalErrors: typeof stat.totalErrors === 'number' ? Math.max(0, stat.totalErrors) : 0,
          totalHarakaAlerts:
            typeof stat.totalHarakaAlerts === 'number' ? Math.max(0, stat.totalHarakaAlerts) : 0,
          lastErrorCount:
            typeof stat.lastErrorCount === 'number' ? Math.max(0, stat.lastErrorCount) : 0,
          consecutiveCleanPasses:
            typeof stat.consecutiveCleanPasses === 'number'
              ? Math.max(0, stat.consecutiveCleanPasses)
              : 0,
          lastRecitedAt:
            typeof stat.lastRecitedAt === 'string' ? stat.lastRecitedAt : new Date().toISOString(),
        };
      }
    }

    // Normalize 20-Juz pre-Ramadan target plan
    const defPlan = getDefaultTargetPlan(todayKey);
    const rawPlan = parsed.targetPlan as Partial<HifzTargetPlan> | undefined;
    const targetJuzs =
      typeof rawPlan?.targetJuzs === 'number' && rawPlan.targetJuzs >= 1 && rawPlan.targetJuzs <= 30
        ? Math.round(rawPlan.targetJuzs)
        : defPlan.targetJuzs;
    const targetPlan: HifzTargetPlan = {
      enabled: typeof rawPlan?.enabled === 'boolean' ? rawPlan.enabled : defPlan.enabled,
      targetJuzs,
      startPage:
        typeof rawPlan?.startPage === 'number' &&
        rawPlan.startPage >= 1 &&
        rawPlan.startPage <= TOTAL_QURAN_PAGES
          ? Math.floor(rawPlan.startPage)
          : defPlan.startPage,
      endPage:
        typeof rawPlan?.endPage === 'number' &&
        rawPlan.endPage >= 1 &&
        rawPlan.endPage <= TOTAL_QURAN_PAGES
          ? Math.floor(rawPlan.endPage)
          : getJuzPageRange(targetJuzs).endPage,
      deadlineDate:
        typeof rawPlan?.deadlineDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawPlan.deadlineDate)
          ? rawPlan.deadlineDate
          : defPlan.deadlineDate,
      reviewOnlyDays:
        typeof rawPlan?.reviewOnlyDays === 'number' && rawPlan.reviewOnlyDays >= 0 && rawPlan.reviewOnlyDays <= 30
          ? Math.floor(rawPlan.reviewOnlyDays)
          : defPlan.reviewOnlyDays,
      startDate:
        typeof rawPlan?.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawPlan.startDate)
          ? rawPlan.startDate
          : defPlan.startDate,
    };

    // Normalize Khatmah daily reading Wird
    const defKhatmah = getDefaultKhatmahState(todayKey);
    const rawKhatmah = parsed.khatmah as Partial<KhatmahState> | undefined;
    const validPrayers: AlertablePrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    const khatmah: KhatmahState = {
      durationDays:
        typeof rawKhatmah?.durationDays === 'number' &&
        rawKhatmah.durationDays >= 1 &&
        rawKhatmah.durationDays <= 365
          ? Math.round(rawKhatmah.durationDays)
          : defKhatmah.durationDays,
      currentPage:
        typeof rawKhatmah?.currentPage === 'number' &&
        rawKhatmah.currentPage >= 1 &&
        rawKhatmah.currentPage <= TOTAL_QURAN_PAGES
          ? Math.floor(rawKhatmah.currentPage)
          : defKhatmah.currentPage,
      startDate:
        typeof rawKhatmah?.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawKhatmah.startDate)
          ? rawKhatmah.startDate
          : defKhatmah.startDate,
      reminderEnabled:
        typeof rawKhatmah?.reminderEnabled === 'boolean'
          ? rawKhatmah.reminderEnabled
          : defKhatmah.reminderEnabled,
      reminderPrayer:
        rawKhatmah?.reminderPrayer && validPrayers.includes(rawKhatmah.reminderPrayer)
          ? rawKhatmah.reminderPrayer
          : defKhatmah.reminderPrayer,
      reminderAfterMinutes:
        typeof rawKhatmah?.reminderAfterMinutes === 'number' &&
        rawKhatmah.reminderAfterMinutes >= 0 &&
        rawKhatmah.reminderAfterMinutes <= 120
          ? Math.round(rawKhatmah.reminderAfterMinutes)
          : defKhatmah.reminderAfterMinutes,
      completedDates: Array.isArray(rawKhatmah?.completedDates)
        ? rawKhatmah.completedDates.filter((d): d is string => typeof d === 'string')
        : [],
      lastCompletedDate:
        typeof rawKhatmah?.lastCompletedDate === 'string'
          ? rawKhatmah.lastCompletedDate
          : undefined,
      lastCompletedRange:
        rawKhatmah?.lastCompletedRange &&
        typeof rawKhatmah.lastCompletedRange.fromPage === 'number' &&
        typeof rawKhatmah.lastCompletedRange.toPage === 'number'
          ? rawKhatmah.lastCompletedRange
          : undefined,
      completedKhatmahs:
        typeof rawKhatmah?.completedKhatmahs === 'number' && rawKhatmah.completedKhatmahs >= 0
          ? Math.floor(rawKhatmah.completedKhatmahs)
          : 0,
    };

    // Normalize Ramadan Taraweeh state
    const defTaraweeh = getDefaultTaraweehState();
    const rawTaraweeh = parsed.taraweeh as Partial<RamadanTaraweehState> | undefined;
    const taraweeh: RamadanTaraweehState = {
      enabled:
        typeof rawTaraweeh?.enabled === 'boolean' ? rawTaraweeh.enabled : defTaraweeh.enabled,
      configured:
        typeof rawTaraweeh?.configured === 'boolean'
          ? rawTaraweeh.configured
          : defTaraweeh.configured,
      pagesPerNight:
        typeof rawTaraweeh?.pagesPerNight === 'number' &&
        rawTaraweeh.pagesPerNight >= 1 &&
        rawTaraweeh.pagesPerNight <= 60
          ? Math.round(rawTaraweeh.pagesPerNight)
          : defTaraweeh.pagesPerNight,
      currentPage:
        typeof rawTaraweeh?.currentPage === 'number' &&
        rawTaraweeh.currentPage >= 1 &&
        rawTaraweeh.currentPage <= TOTAL_QURAN_PAGES
          ? Math.floor(rawTaraweeh.currentPage)
          : defTaraweeh.currentPage,
      currentNight:
        typeof rawTaraweeh?.currentNight === 'number' &&
        rawTaraweeh.currentNight >= 1 &&
        rawTaraweeh.currentNight <= 30
          ? Math.floor(rawTaraweeh.currentNight)
          : defTaraweeh.currentNight,
      reminderEnabled:
        typeof rawTaraweeh?.reminderEnabled === 'boolean'
          ? rawTaraweeh.reminderEnabled
          : defTaraweeh.reminderEnabled,
      reminderBeforeIshaMinutes:
        typeof rawTaraweeh?.reminderBeforeIshaMinutes === 'number' &&
        rawTaraweeh.reminderBeforeIshaMinutes >= 5 &&
        rawTaraweeh.reminderBeforeIshaMinutes <= 180
          ? Math.round(rawTaraweeh.reminderBeforeIshaMinutes)
          : defTaraweeh.reminderBeforeIshaMinutes,
      completedDates: Array.isArray(rawTaraweeh?.completedDates)
        ? rawTaraweeh.completedDates.filter((d): d is string => typeof d === 'string')
        : [],
      lastCompletedDate:
        typeof rawTaraweeh?.lastCompletedDate === 'string'
          ? rawTaraweeh.lastCompletedDate
          : undefined,
    };

    return {
      profile,
      memorizedPages,
      scatteredSurahs,
      scatteredPages,
      partialHalfPage: parsed.partialHalfPage ?? null,
      cursorPage:
        typeof parsed.cursorPage === 'number' &&
        parsed.cursorPage >= 1 &&
        parsed.cursorPage <= TOTAL_QURAN_PAGES
          ? parsed.cursorPage
          : 2,
      recentHistory: Array.isArray(parsed.recentHistory) ? parsed.recentHistory : [],
      farReviewCursor:
        typeof parsed.farReviewCursor === 'number' && parsed.farReviewCursor >= 0
          ? parsed.farReviewCursor
          : 0,
      weakAyahs: Array.isArray(parsed.weakAyahs) ? parsed.weakAyahs : [],
      pageStats,
      dayLogs: normalizedLogs,
      lastAcknowledgedReportPeriod:
        typeof parsed.lastAcknowledgedReportPeriod === 'number'
          ? parsed.lastAcknowledgedReportPeriod
          : 0,
      calendarExportedAt:
        typeof parsed.calendarExportedAt === 'string' ? parsed.calendarExportedAt : undefined,
      targetPlan,
      khatmah,
      taraweeh,
    };
  } catch {
    return getEmptyHifzState();
  }
}

export function saveHifzState(state: HifzState): void {
  try {
    localStorage.setItem(HIFZ_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(HIFZ_STATE_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetHifzState(): HifzState {
  const empty = getEmptyHifzState();
  try {
    localStorage.removeItem(HIFZ_STORAGE_KEY);
    localStorage.removeItem(HIFZ_SESSION_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(HIFZ_STATE_UPDATED_EVENT));
  } catch {
    // Ignore storage errors
  }
  return empty;
}

export function loadActiveHifzSession(): HifzSavedSessionState | null {
  try {
    const raw = localStorage.getItem(HIFZ_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HifzSavedSessionState>;
    if (!parsed || typeof parsed.dateKey !== 'string' || typeof parsed.currentStepIndex !== 'number') {
      return null;
    }
    return {
      dateKey: parsed.dateKey,
      pagesKey: typeof parsed.pagesKey === 'string' ? parsed.pagesKey : '',
      currentStepIndex: Math.max(0, parsed.currentStepIndex),
      timerEndsAt: typeof parsed.timerEndsAt === 'number' ? parsed.timerEndsAt : null,
      stepErrorCounts:
        parsed.stepErrorCounts && typeof parsed.stepErrorCounts === 'object'
          ? parsed.stepErrorCounts
          : {},
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveActiveHifzSession(session: HifzSavedSessionState): void {
  try {
    localStorage.setItem(HIFZ_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function clearActiveHifzSession(): void {
  try {
    localStorage.removeItem(HIFZ_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface OnboardingInput {
  name: string;
  startMode: HifzStartMode;
  direction: HifzDirection;
  lastReachedPage: number | null;
  scatteredSurahs: number[];
  dailyAmount: HifzDailyAmount;
  autoSelectedAmount: boolean;
  restDays: number[];
  reminderTime: string;
  dailyReviewPages?: HifzReviewPages;
}

export function computeStartAnchor(
  startMode: HifzStartMode,
  direction: HifzDirection,
  lastReachedPage: number | null
): {
  resolvedDirection: HifzDirection;
  cursorPage: number;
  initialSequentialPages: number[];
} {
  if (startMode === 'baqarah') {
    return {
      resolvedDirection: 'down_from_fatiha',
      cursorPage: 2,
      initialSequentialPages: [],
    };
  }

  if (startMode === 'juz_amma') {
    return {
      resolvedDirection: 'up_from_nas',
      cursorPage: TOTAL_QURAN_PAGES,
      initialSequentialPages: [],
    };
  }

  const clamped =
    lastReachedPage !== null
      ? Math.min(TOTAL_QURAN_PAGES, Math.max(1, Math.floor(lastReachedPage)))
      : direction === 'up_from_nas'
      ? TOTAL_QURAN_PAGES
      : 2;

  const initialPages: number[] = [];
  if (direction === 'up_from_nas') {
    for (let p = clamped; p <= TOTAL_QURAN_PAGES; p++) initialPages.push(p);
  } else {
    for (let p = 1; p <= clamped; p++) initialPages.push(p);
  }

  return {
    resolvedDirection: direction,
    cursorPage: clamped,
    initialSequentialPages: initialPages,
  };
}

export function buildInitialHifzState(input: OnboardingInput): HifzState {
  const { resolvedDirection, cursorPage, initialSequentialPages } = computeStartAnchor(
    input.startMode,
    input.direction,
    input.lastReachedPage
  );

  const sequentialSet = new Set<number>(initialSequentialPages);
  const scatteredSurahs = Array.from(new Set(input.scatteredSurahs))
    .filter((s) => s >= 1 && s <= 114)
    .sort((a, b) => a - b);

  const scatteredPages = computePagesForSurahs(scatteredSurahs).filter(
    (p) => !sequentialSet.has(p)
  );

  const profile: HifzProfile = {
    name: input.name.trim() || 'حافظ القرآن',
    startMode: input.startMode,
    direction: resolvedDirection,
    dailyAmount: input.dailyAmount,
    autoSelectedAmount: input.autoSelectedAmount,
    restDays: Array.from(new Set(input.restDays)).filter((d) => d >= 0 && d <= 6),
    reminderTime: input.reminderTime || '05:30',
    dhuhrReviewMode: 'adhan',
    maghribReviewMode: 'adhan',
    segmentsPerPage: 3,
    dailyReviewPages: input.dailyReviewPages ?? 5,
    createdAt: new Date().toISOString(),
  };

  const todayKey = formatLocalDateKey();
  return {
    profile,
    memorizedPages: Array.from(sequentialSet).sort((a, b) => a - b),
    scatteredSurahs,
    scatteredPages,
    partialHalfPage: null,
    cursorPage,
    recentHistory: [],
    farReviewCursor: 0,
    weakAyahs: [],
    pageStats: {},
    dayLogs: {},
    lastAcknowledgedReportPeriod: 0,
    targetPlan: getDefaultTargetPlan(todayKey),
    khatmah: getDefaultKhatmahState(todayKey),
    taraweeh: getDefaultTaraweehState(),
  };
}

/**
 * Simple 1-step first-open initialization: asks ONLY for the user's name.
 * Sets up the 20-Juz pre-Ramadan memorization plan (from start of Al-Baqarah p.2 to end of Juz 20 p.401,
 * deadline 7 Feb 2027, last 7 days review-only), plus Khatmah daily Wird and Ramadan Taraweeh defaults.
 */
export function createSimpleProfileState(name: string): HifzState {
  const todayKey = formatLocalDateKey();
  const profile: HifzProfile = {
    name: name.trim() || 'حافظ القرآن',
    startMode: 'baqarah',
    direction: 'down_from_fatiha',
    dailyAmount: 1,
    autoSelectedAmount: false,
    restDays: [],
    reminderTime: '05:30',
    dhuhrReviewMode: 'adhan',
    maghribReviewMode: 'adhan',
    segmentsPerPage: 3,
    dailyReviewPages: 10,
    createdAt: new Date().toISOString(),
  };

  return {
    profile,
    memorizedPages: [],
    scatteredSurahs: [],
    scatteredPages: [],
    partialHalfPage: null,
    cursorPage: DEFAULT_TARGET_START_PAGE,
    recentHistory: [],
    farReviewCursor: 0,
    weakAyahs: [],
    pageStats: {},
    dayLogs: {},
    lastAcknowledgedReportPeriod: 0,
    targetPlan: getDefaultTargetPlan(todayKey),
    khatmah: getDefaultKhatmahState(todayKey),
    taraweeh: getDefaultTaraweehState(),
  };
}

export function updateHifzStartingPoint(
  state: HifzState,
  startMode: HifzStartMode,
  direction: HifzDirection,
  lastReachedPage: number | null
): HifzState {
  if (!state.profile) return state;
  const { resolvedDirection, cursorPage, initialSequentialPages } = computeStartAnchor(
    startMode,
    direction,
    lastReachedPage
  );

  const nextMemorizedSet = new Set<number>(state.memorizedPages);
  if (startMode === 'continue') {
    for (const p of initialSequentialPages) nextMemorizedSet.add(p);
  }

  const nextScatteredPages = computePagesForSurahs(state.scatteredSurahs).filter(
    (p) => !nextMemorizedSet.has(p)
  );

  clearActiveHifzSession();

  return {
    ...state,
    profile: {
      ...state.profile,
      startMode,
      direction: resolvedDirection,
    },
    memorizedPages: Array.from(nextMemorizedSet).sort((a, b) => a - b),
    scatteredPages: nextScatteredPages,
    partialHalfPage: null,
    cursorPage,
  };
}

export function updateScatteredSurahs(state: HifzState, surahs: number[]): HifzState {
  const uniqueSurahs = Array.from(new Set(surahs))
    .filter((s) => s >= 1 && s <= 114)
    .sort((a, b) => a - b);
  const memorizedSet = new Set(state.memorizedPages);
  const nextScatteredPages = computePagesForSurahs(uniqueSurahs).filter(
    (p) => !memorizedSet.has(p)
  );
  return {
    ...state,
    scatteredSurahs: uniqueSurahs,
    scatteredPages: nextScatteredPages,
  };
}

export function markCalendarExported(state: HifzState): HifzState {
  return {
    ...state,
    calendarExportedAt: new Date().toISOString(),
  };
}

export function getNextPathPages(state: HifzState, count: number): number[] {
  if (!state.profile || count <= 0) return [];
  const sequentialMemorizedSet = new Set(state.memorizedPages);
  const direction = state.profile.direction;
  const result: number[] = [];

  const orderedCandidates: number[] = [];
  if (direction === 'up_from_nas') {
    const start = sequentialMemorizedSet.has(state.cursorPage)
      ? state.cursorPage - 1
      : state.cursorPage;
    for (let p = start; p >= 2; p--) orderedCandidates.push(p);
    orderedCandidates.push(1);
    for (let p = TOTAL_QURAN_PAGES; p > start; p--) orderedCandidates.push(p);
  } else {
    const start = sequentialMemorizedSet.has(state.cursorPage)
      ? state.cursorPage + 1
      : state.cursorPage;
    for (let p = start; p <= TOTAL_QURAN_PAGES; p++) orderedCandidates.push(p);
    for (let p = 2; p < start; p++) orderedCandidates.push(p);
    orderedCandidates.push(1);
  }

  for (const page of orderedCandidates) {
    if (!sequentialMemorizedSet.has(page)) {
      result.push(page);
      if (result.length >= count) break;
    }
  }

  return result;
}

export interface WirdPortionData {
  kind: HifzWirdKind;
  title: string;
  subtitle: string;
  rangeSummary: string;
  pagesSummary: string;
  pages: number[];
  halfSpec?: 'full' | 'first' | 'second';
  ayahs: QuranAyah[];
  completed: boolean;
  isQuickReviewOfScattered?: boolean;
  carryoverMessage?: string;
  boostedErrorPages?: number[];
}

export interface TargetPlanStatus {
  enabled: boolean;
  targetJuzs: number;
  startPage: number;
  endPage: number;
  deadlineDate: string;
  reviewOnlyDays: number;
  totalTargetPages: number;
  memorizedTargetPagesCount: number;
  remainingTargetPages: number[];
  percent: number;
  totalDaysRemaining: number; // Inclusive days through deadlineDate (e.g. Feb 7, 2027)
  memorizationDaysRemaining: number; // Days left for new memorization (excluding last 7 review-only days)
  isReviewOnlyWeek: boolean; // True during last 7 days or when all target pages are memorized
  isDeadlinePassed: boolean;
  isCompleted: boolean;
  dynamicDailyNewPages: number; // Auto-redistributed daily pages count
  baseDailyPages: number;
  missedDaysCount: number;
  wasAutoRedistributed: boolean;
  highErrorPages: HifzPageRecitationStat[];
}

export interface TodayWirdPlan {
  todayKey: string;
  isRestDay: boolean;
  targetPlanStatus: TargetPlanStatus;
  newPortion: WirdPortionData | null;
  nearPortion: WirdPortionData | null;
  farPortion: WirdPortionData | null;
  weakAyahsData: QuranAyah[];
  dhuhrReviewDone: boolean;
  maghribReviewDone: boolean;
  allCompletedToday: boolean;
}

function parseDateKeyUTC(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Date.UTC(y || 2027, (m || 1) - 1, d || 1);
}

function diffDaysInclusive(fromDateKey: string, toDateKey: string): number {
  const diff = Math.round((parseDateKeyUTC(toDateKey) - parseDateKeyUTC(fromDateKey)) / 86400000);
  return diff >= 0 ? diff + 1 : 0;
}

export function getHighErrorPages(state: HifzState): HifzPageRecitationStat[] {
  return Object.values(state.pageStats || {})
    .filter((s) => (s.totalErrors >= 2 || s.lastErrorCount >= 1) && s.consecutiveCleanPasses < 2)
    .sort((a, b) => b.totalErrors - a.totalErrors || b.lastErrorCount - a.lastErrorCount);
}

/**
 * Computes exact progress and auto-redistributed daily page pace for the
 * 20-Juz pre-Ramadan memorization plan (Madinah Mushaf 604-page boundaries).
 * Last 7 days before deadlineDate (Feb 1 – Feb 7, 2027) are review-only.
 */
export function computeTargetPlanStatus(
  state: HifzState,
  now: Date = new Date()
): TargetPlanStatus {
  const plan = state.targetPlan || getDefaultTargetPlan();
  const todayKey = formatLocalDateKey(now);
  const startPage = Math.max(1, Math.min(TOTAL_QURAN_PAGES, plan.startPage));
  const endPage = Math.max(startPage, Math.min(TOTAL_QURAN_PAGES, plan.endPage));
  const totalTargetPages = endPage - startPage + 1;

  const memorizedSet = new Set(state.memorizedPages);
  const remainingTargetPages: number[] = [];
  let memorizedTargetPagesCount = 0;

  for (let p = startPage; p <= endPage; p++) {
    if (memorizedSet.has(p)) {
      memorizedTargetPagesCount += 1;
    } else {
      remainingTargetPages.push(p);
    }
  }

  const totalDaysRemaining = diffDaysInclusive(todayKey, plan.deadlineDate);
  const memorizationDaysRemaining = Math.max(0, totalDaysRemaining - plan.reviewOnlyDays);
  const isDeadlinePassed = totalDaysRemaining === 0;
  const isCompleted = remainingTargetPages.length === 0;
  const isReviewOnlyWeek =
    isCompleted || (totalDaysRemaining > 0 && totalDaysRemaining <= plan.reviewOnlyDays);

  // Initial daily pace when plan started
  const initialTotalDays = diffDaysInclusive(plan.startDate, plan.deadlineDate);
  const initialMemDays = Math.max(1, initialTotalDays - plan.reviewOnlyDays);
  const baseDailyPages = Math.max(1, Math.ceil(totalTargetPages / initialMemDays));

  // Auto-redistribute remaining unmemorized pages across remaining memorization days
  const todayLog = state.dayLogs[todayKey];
  const dynamicDailyNewPages =
    isCompleted || memorizationDaysRemaining <= 0
      ? 0
      : Math.min(
          remainingTargetPages.length,
          Math.max(1, Math.ceil(remainingTargetPages.length / memorizationDaysRemaining))
        );

  // Count missed days since plan start (strictly before today)
  let missedDaysCount = 0;
  const elapsedDaysBeforeToday = Math.max(
    0,
    Math.round((parseDateKeyUTC(todayKey) - parseDateKeyUTC(plan.startDate)) / 86400000)
  );
  if (elapsedDaysBeforeToday > 0 && !isCompleted) {
    const startUtc = parseDateKeyUTC(plan.startDate);
    for (let i = 0; i < Math.min(elapsedDaysBeforeToday, 400); i++) {
      const d = new Date(startUtc + i * 86400000);
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
        d.getUTCDate()
      ).padStart(2, '0')}`;
      if (!state.dayLogs[key]?.newCompleted) {
        missedDaysCount += 1;
      }
    }
  }

  const wasAutoRedistributed =
    !isCompleted &&
    !isReviewOnlyWeek &&
    !todayLog?.newCompleted &&
    (missedDaysCount > 0 || dynamicDailyNewPages > baseDailyPages);

  const percent =
    totalTargetPages > 0
      ? Math.min(100, Math.round((memorizedTargetPagesCount / totalTargetPages) * 1000) / 10)
      : 0;

  return {
    enabled: plan.enabled,
    targetJuzs: plan.targetJuzs,
    startPage,
    endPage,
    deadlineDate: plan.deadlineDate,
    reviewOnlyDays: plan.reviewOnlyDays,
    totalTargetPages,
    memorizedTargetPagesCount,
    remainingTargetPages,
    percent,
    totalDaysRemaining,
    memorizationDaysRemaining,
    isReviewOnlyWeek,
    isDeadlinePassed,
    isCompleted,
    dynamicDailyNewPages,
    baseDailyPages,
    missedDaysCount,
    wasAutoRedistributed,
    highErrorPages: getHighErrorPages(state),
  };
}

export function stripApiBasmalahForRecitation(ayah: QuranAyah): string {
  if (ayah.numberInSurah !== 1 || ayah.surah.number === 1 || ayah.surah.number === 9) {
    return ayah.text.trim();
  }
  const trimmed = ayah.text.trim();
  const words = trimmed.split(/\s+/);
  if (words.length >= 5) {
    return words.slice(4).join(' ');
  }
  return trimmed;
}

export function extractFirstTwoWordsHint(ayah: QuranAyah): string {
  const cleanVerse = stripApiBasmalahForRecitation(ayah);
  const words = cleanVerse.split(/\s+/).filter(Boolean);
  if (words.length <= 2) return cleanVerse;
  return `${words[0]} ${words[1]}`;
}

/**
 * Optimal DP partition of a contiguous list of ayahs into `k` balanced segments by character length,
 * never splitting a single ayah.
 */
function partitionContiguousBalanced(ayahs: QuranAyah[], k: number): QuranAyah[][] {
  const n = ayahs.length;
  if (n === 0) return [];
  const buckets = Math.max(1, Math.min(k, n));
  if (buckets === 1) return [ayahs];

  const lengths = ayahs.map((a) => Math.max(10, stripApiBasmalahForRecitation(a).length));
  const prefix = new Array<number>(n + 1).fill(0);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + lengths[i];
  const target = prefix[n] / buckets;

  // dp[b][i] = min squared deviation partitioning first i ayahs into b segments
  const dp: number[][] = Array.from({ length: buckets + 1 }, () =>
    new Array<number>(n + 1).fill(Infinity)
  );
  const prevCut: number[][] = Array.from({ length: buckets + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  dp[0][0] = 0;

  for (let b = 1; b <= buckets; b++) {
    for (let i = b; i <= n; i++) {
      for (let j = b - 1; j < i; j++) {
        const segLen = prefix[i] - prefix[j];
        const cost = dp[b - 1][j] + (segLen - target) * (segLen - target);
        if (cost < dp[b][i]) {
          dp[b][i] = cost;
          prevCut[b][i] = j;
        }
      }
    }
  }

  const cuts: number[] = [];
  let cur = n;
  for (let b = buckets; b >= 1; b--) {
    const start = prevCut[b][cur];
    cuts.push(start);
    cur = start;
  }
  cuts.reverse();

  const segments: QuranAyah[][] = [];
  for (let s = 0; s < cuts.length; s++) {
    const start = cuts[s];
    const end = s + 1 < cuts.length ? cuts[s + 1] : n;
    segments.push(ayahs.slice(start, end));
  }
  return segments;
}

/**
 * Automatically divides a Mushaf page's ayahs into 2 to 4 balanced segments (default 3)
 * based on character count, never splitting a single ayah.
 * Very long ayahs (>= 420 chars or >= 42% of page length) stand alone as their own segment.
 */
export function segmentPageAyahs(
  ayahs: QuranAyah[],
  preferredSegments: HifzSegmentsPerPage = 3
): QuranAyah[][] {
  if (ayahs.length <= 1) return ayahs.length === 1 ? [ayahs] : [];
  if (ayahs.length === 2) return [[ayahs[0]], [ayahs[1]]];

  const lengths = ayahs.map((a) => stripApiBasmalahForRecitation(a).length);
  const totalChars = lengths.reduce((sum, l) => sum + l, 0);
  const targetTotal = Math.min(4, Math.max(2, Math.min(preferredSegments, ayahs.length)));

  // Check if any ayah is "very long" (standalone segment)
  const isVeryLong = lengths.map(
    (len) => len >= 420 || (totalChars > 0 && len / totalChars >= 0.42)
  );

  if (!isVeryLong.some(Boolean)) {
    return partitionContiguousBalanced(ayahs, targetTotal);
  }

  // Separate very long ayahs as standalone segments and balance the runs between them
  const blocks: Array<{ kind: 'long' | 'run'; ayahs: QuranAyah[]; chars: number }> = [];
  let currentRun: QuranAyah[] = [];
  let currentChars = 0;

  for (let i = 0; i < ayahs.length; i++) {
    if (isVeryLong[i]) {
      if (currentRun.length > 0) {
        blocks.push({ kind: 'run', ayahs: currentRun, chars: currentChars });
        currentRun = [];
        currentChars = 0;
      }
      blocks.push({ kind: 'long', ayahs: [ayahs[i]], chars: lengths[i] });
    } else {
      currentRun.push(ayahs[i]);
      currentChars += lengths[i];
    }
  }
  if (currentRun.length > 0) {
    blocks.push({ kind: 'run', ayahs: currentRun, chars: currentChars });
  }

  const longCount = blocks.filter((b) => b.kind === 'long').length;
  const runBlocks = blocks.filter((b) => b.kind === 'run');
  const totalRunChars = runBlocks.reduce((s, b) => s + b.chars, 0);
  const remainingSlots = Math.max(runBlocks.length, Math.min(4, targetTotal) - longCount);

  const result: QuranAyah[][] = [];
  let allocatedRunSlots = 0;
  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];
    if (block.kind === 'long') {
      result.push(block.ayahs);
    } else {
      const remainingRuns = blocks.slice(idx + 1).filter((b) => b.kind === 'run').length;
      const maxForThisRun = Math.max(
        1,
        Math.min(block.ayahs.length, remainingSlots - allocatedRunSlots - remainingRuns)
      );
      const proportional =
        totalRunChars > 0
          ? Math.max(1, Math.round((block.chars / totalRunChars) * remainingSlots))
          : 1;
      const k = Math.min(maxForThisRun, proportional);
      allocatedRunSlots += k;
      result.push(...partitionContiguousBalanced(block.ayahs, k));
    }
  }

  return result;
}

/**
 * Builds the ordered memorization-circle step sequence for today's Wird:
 * For each page:
 *   For each segment:
 *     1) احفظ  2) التسميع الأول  3) مؤقت ٥ دقائق  4) التسميع الثاني
 *   After last segment of page:
 *     5) سمّع الوجه كاملًا  6) مؤقت ٥ دقائق  7) سمّع الوجه كاملًا مرة ثانية
 * After last page (if > 1 page):
 *   8) سمّع ورد اليوم كاملًا
 */
export function buildMemorizationSessionSteps(
  portion: WirdPortionData,
  preferredSegments: HifzSegmentsPerPage = 3
): HifzSessionStep[] {
  const steps: HifzSessionStep[] = [];
  const pageNumbers =
    portion.pages.length > 0
      ? [...portion.pages].sort((a, b) => a - b)
      : Array.from(new Set(portion.ayahs.map((a) => a.page))).sort((a, b) => a - b);

  const totalPages = pageNumbers.length;

  pageNumbers.forEach((pageNum, pageIdx) => {
    const pageAyahs = portion.ayahs.filter((a) => a.page === pageNum);
    if (pageAyahs.length === 0) return;

    const segments = segmentPageAyahs(pageAyahs, preferredSegments);
    const totalSegments = segments.length;
    const pageLabel = `الوجه ${toArabicDigits(pageIdx + 1)}`;

    segments.forEach((segAyahs, segIdx) => {
      const segLabel = `المقطع ${toArabicDigits(segIdx + 1)}`;
      const segBaseId = `p${pageNum}-s${segIdx + 1}`;

      steps.push({
        id: `${segBaseId}-mem`,
        type: 'memorize_segment',
        pageIndex: pageIdx,
        pageNumber: pageNum,
        totalPages,
        segmentIndex: segIdx,
        totalSegments,
        ayahs: segAyahs,
        breadcrumb: `${pageLabel} · ${segLabel} · احفظ`,
        title: `احفظ ${segLabel} من ${pageLabel}`,
        instruction: 'اقرأ المقطع بتركيز واستمع لتلاوة العفاسي عند الحاجة، ثم اضغط «حفظته، سمّع الآن».',
      });

      steps.push({
        id: `${segBaseId}-r1`,
        type: 'recite_segment_1',
        pageIndex: pageIdx,
        pageNumber: pageNum,
        totalPages,
        segmentIndex: segIdx,
        totalSegments,
        ayahs: segAyahs,
        breadcrumb: `${pageLabel} · ${segLabel} · التسميع الأول`,
        title: `التسميع الأول (${segLabel})`,
        instruction: 'الآيات مخفية الآن — سمّع المقطع غيبًا بالصوت أو بالتسميع الذاتي.',
      });

      steps.push({
        id: `${segBaseId}-w5`,
        type: 'wait_segment_5m',
        pageIndex: pageIdx,
        pageNumber: pageNum,
        totalPages,
        segmentIndex: segIdx,
        totalSegments,
        ayahs: segAyahs,
        breadcrumb: `${pageLabel} · ${segLabel} · مراجعة ذهنية (٥ دقائق)`,
        title: 'راجعه في ذهنك، بعد ٥ دقائق تسمّعه مرة ثانية',
        instruction: 'تثبيت الحفظ بالفاصل الزمني يساعد على رسوخ الآيات في الذاكرة طويلة المدى.',
      });

      steps.push({
        id: `${segBaseId}-r2`,
        type: 'recite_segment_2',
        pageIndex: pageIdx,
        pageNumber: pageNum,
        totalPages,
        segmentIndex: segIdx,
        totalSegments,
        ayahs: segAyahs,
        breadcrumb: `${pageLabel} · ${segLabel} · التسميع الثاني`,
        title: `التسميع الثاني (${segLabel})`,
        instruction: 'أعد تسميع المقطع نفسه بعد الفاصل الزمني لتثبيته تمامًا.',
      });
    });

    // After last segment of this page: full page recitation -> 5 min wait -> second full page recitation
    steps.push({
      id: `p${pageNum}-full-r1`,
      type: 'recite_page_1',
      pageIndex: pageIdx,
      pageNumber: pageNum,
      totalPages,
      ayahs: pageAyahs,
      breadcrumb: `${pageLabel} · سمّع الوجه كاملًا`,
      title: `سمّع ${pageLabel} كاملًا`,
      instruction: `أربط المقاطع معًا وسمّع صفحة ${toArabicDigits(pageNum)} كاملة غيبًا.`,
    });

    steps.push({
      id: `p${pageNum}-full-w5`,
      type: 'wait_page_5m',
      pageIndex: pageIdx,
      pageNumber: pageNum,
      totalPages,
      ayahs: pageAyahs,
      breadcrumb: `${pageLabel} · مراجعة الوجه (٥ دقائق)`,
      title: 'راجع الوجه كاملًا في ذهنك، بعد ٥ دقائق تسمّعه مرة ثانية',
      instruction: 'تخيّل ترتيب الآيات في الصفحة بهدوء حتى يرن الجرس للتسميع الثاني.',
    });

    steps.push({
      id: `p${pageNum}-full-r2`,
      type: 'recite_page_2',
      pageIndex: pageIdx,
      pageNumber: pageNum,
      totalPages,
      ayahs: pageAyahs,
      breadcrumb: `${pageLabel} · التسميع الثاني للوجه كاملًا`,
      title: `سمّع ${pageLabel} كاملًا مرة ثانية`,
      instruction: 'التسميع الثاني للوجه كاملًا يرسّخ الربط بين جميع الآيات.',
    });
  });

  // After last page (if today's Wird has more than 1 page): recite entire daily Wird together
  if (totalPages > 1) {
    steps.push({
      id: `wird-full-recite`,
      type: 'recite_wird_full',
      pageIndex: totalPages - 1,
      pageNumber: pageNumbers[0],
      totalPages,
      ayahs: portion.ayahs,
      breadcrumb: 'ورد اليوم كاملًا · التسميع الختامي',
      title: 'سمّع ورد اليوم كاملًا',
      instruction: `سمّع جميع أوجه ورد اليوم (${toArabicDigits(totalPages)} أوجه) متصلة معًا.`,
    });
  }

  return steps;
}

export function describeAyahRangeArabic(ayahs: QuranAyah[]): string {
  if (ayahs.length === 0) return '';
  const first = ayahs[0];
  const last = ayahs[ayahs.length - 1];
  if (first.surah.number === last.surah.number) {
    if (first.numberInSurah === last.numberInSurah) {
      return `${first.surah.name} · الآية ${toArabicDigits(first.numberInSurah)}`;
    }
    return `${first.surah.name} · من الآية ${toArabicDigits(first.numberInSurah)} إلى الآية ${toArabicDigits(last.numberInSurah)}`;
  }
  return `من ${first.surah.name} (${toArabicDigits(first.numberInSurah)}) إلى ${last.surah.name} (${toArabicDigits(last.numberInSurah)})`;
}

export function describePagesArabic(pages: number[], halfSpec?: 'full' | 'first' | 'second'): string {
  if (pages.length === 0) return '';
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
  if (sorted.length === 1) {
    const halfLabel =
      halfSpec === 'first'
        ? ' (النصف الأول)'
        : halfSpec === 'second'
        ? ' (النصف الثاني)'
        : '';
    return `صفحة ${toArabicDigits(sorted[0])}${halfLabel}`;
  }
  return `الصفحات ${toArabicDigits(sorted[0])} – ${toArabicDigits(sorted[sorted.length - 1])} (${toArabicDigits(sorted.length)} صفحات)`;
}

async function loadPagesAyahs(pages: number[], sortAscending = true): Promise<QuranAyah[]> {
  const uniquePages = Array.from(new Set(pages));
  if (sortAscending) {
    uniquePages.sort((a, b) => a - b);
  }
  const loaded = await Promise.all(uniquePages.map((p) => fetchMushafPage(p)));
  const all: QuranAyah[] = [];
  for (const page of loaded) {
    for (const ayah of page.ayahs) {
      all.push(ayah);
    }
  }
  return all;
}

export async function loadTodayWirdPlan(
  state: HifzState,
  now: Date = new Date()
): Promise<TodayWirdPlan> {
  const todayKey = formatLocalDateKey(now);
  const profile = state.profile;
  const targetPlanStatus = computeTargetPlanStatus(state, now);

  if (!profile) {
    return {
      todayKey,
      isRestDay: false,
      targetPlanStatus,
      newPortion: null,
      nearPortion: null,
      farPortion: null,
      weakAyahsData: [],
      dhuhrReviewDone: false,
      maghribReviewDone: false,
      allCompletedToday: false,
    };
  }

  const isRestDay = !targetPlanStatus.enabled && profile.restDays.includes(now.getDay());
  const todayLog = state.dayLogs[todayKey];
  const scatteredSet = new Set(state.scatteredPages);

  // 1) Load Weak Ayahs from IndexedDB
  let weakAyahsData: QuranAyah[] = [];
  if (state.weakAyahs.length > 0) {
    const weakPages = Array.from(new Set(state.weakAyahs.map((w) => w.page)));
    const pageAyahs = await loadPagesAyahs(weakPages);
    const ayahById = new Map<number, QuranAyah>();
    for (const a of pageAyahs) ayahById.set(a.number, a);
    weakAyahsData = state.weakAyahs
      .map((w) => ayahById.get(w.ayahNumber))
      .filter((a): a is QuranAyah => Boolean(a));
  }

  // 2) NEW MEMORIZATION PORTION
  let newPortion: WirdPortionData | null = null;
  const newCompleted = Boolean(todayLog?.newCompleted);

  if (newCompleted) {
    const todayEntry = state.recentHistory.find((e) => e.date === todayKey);
    const pages = todayEntry?.pages ?? [];
    const ayahs = pages.length > 0 ? await loadPagesAyahs(pages) : [];
    const filteredAyahs =
      todayEntry && todayEntry.ayahNumbers.length > 0
        ? ayahs.filter((a) => todayEntry.ayahNumbers.includes(a.number))
        : ayahs;
    newPortion = {
      kind: 'new',
      title: 'الحفظ الجديد',
      subtitle: 'أُنجز ورد الحفظ الجديد اليوم بحمد الله',
      rangeSummary: todayEntry?.label || describeAyahRangeArabic(filteredAyahs),
      pagesSummary: describePagesArabic(pages),
      pages,
      ayahs: filteredAyahs,
      completed: true,
    };
  } else if (targetPlanStatus.enabled) {
    // 20-Juz pre-Ramadan plan mode (with last 7 days review-only & auto-redistribution)
    if (!targetPlanStatus.isReviewOnlyWeek && targetPlanStatus.dynamicDailyNewPages > 0) {
      const targetPages = targetPlanStatus.remainingTargetPages.slice(
        0,
        targetPlanStatus.dynamicDailyNewPages
      );
      if (targetPages.length > 0) {
        const ayahs = await loadPagesAyahs(targetPages, true);
        const pagesCountLabel =
          targetPages.length === 1
            ? 'صفحة واحدة'
            : targetPages.length === 2
            ? 'صفحتان'
            : targetPages.length <= 10
            ? `${toArabicDigits(targetPages.length)} صفحات`
            : `${toArabicDigits(targetPages.length)} صفحة`;

        const subtitle = targetPlanStatus.wasAutoRedistributed
          ? `${pagesCountLabel} (موزّعة تلقائيًا على الأيام المتبقية)`
          : `${pagesCountLabel} من خطة الـ${toArabicDigits(targetPlanStatus.targetJuzs)} جزءًا`;

        newPortion = {
          kind: 'new',
          title: 'الحفظ الجديد',
          subtitle,
          rangeSummary: describeAyahRangeArabic(ayahs),
          pagesSummary:
            targetPages.length === 1
              ? `صفحة ${toArabicDigits(targetPages[0])}`
              : `من صفحة ${toArabicDigits(targetPages[0])} إلى صفحة ${toArabicDigits(
                  targetPages[targetPages.length - 1]
                )} (${pagesCountLabel})`,
          pages: targetPages,
          halfSpec: 'full',
          ayahs,
          completed: false,
          carryoverMessage: todayLog?.newCarryover
            ? 'نعيده غدًا بإذن الله — أو يمكنك إعادة جلسة التسميع الآن'
            : undefined,
        };
      }
    }
  } else {
    // Standard classic flexible daily-amount mode
    if (profile.dailyAmount === 0.5) {
      let targetPage: number | null = null;
      let halfSpec: 'first' | 'second' = 'first';

      if (state.partialHalfPage) {
        targetPage = state.partialHalfPage.page;
        halfSpec = 'second';
      } else {
        const nextPages = getNextPathPages(state, 1);
        targetPage = nextPages[0] ?? null;
        halfSpec = 'first';
      }

      if (targetPage !== null) {
        const isScatteredQuickReview = scatteredSet.has(targetPage);
        const pageData = await fetchMushafPage(targetPage);
        const totalOnPage = pageData.ayahs.length;
        const splitIdx = Math.max(1, Math.ceil(totalOnPage / 2));

        const finalAyahs = isScatteredQuickReview
          ? pageData.ayahs
          : halfSpec === 'first'
          ? pageData.ayahs.slice(0, splitIdx)
          : pageData.ayahs.slice(splitIdx).length > 0
          ? pageData.ayahs.slice(splitIdx)
          : pageData.ayahs;

        newPortion = {
          kind: 'new',
          title: isScatteredQuickReview ? 'مراجعة سريعة (محفوظ متفرّق)' : 'الحفظ الجديد',
          subtitle: isScatteredQuickReview
            ? 'وصلت إلى سورة تحفظها مسبقًا — تُعرض كمراجعة سريعة بدل حفظ جديد'
            : 'نصف وجه جديد مقسّم إلى مقاطع للحفظ والتسميع',
          rangeSummary: describeAyahRangeArabic(finalAyahs),
          pagesSummary: describePagesArabic(
            [targetPage],
            isScatteredQuickReview ? 'full' : halfSpec
          ),
          pages: [targetPage],
          halfSpec: isScatteredQuickReview ? 'full' : halfSpec,
          ayahs: finalAyahs,
          completed: false,
          isQuickReviewOfScattered: isScatteredQuickReview,
          carryoverMessage: todayLog?.newCarryover
            ? 'نعيده غدًا بإذن الله — أو يمكنك إعادة جلسة التسميع الآن'
            : undefined,
        };
      }
    } else {
      const targetPages = getNextPathPages(state, profile.dailyAmount);
      if (targetPages.length > 0) {
        const anyScattered = targetPages.some((p) => scatteredSet.has(p));
        const allScattered = targetPages.every((p) => scatteredSet.has(p));
        const ayahs = await loadPagesAyahs(targetPages, true);
        const amountLabel =
          DAILY_AMOUNT_OPTIONS.find((o) => o.value === profile.dailyAmount)?.label ?? 'وجه واحد';

        newPortion = {
          kind: 'new',
          title: allScattered
            ? 'مراجعة سريعة (محفوظ متفرّق)'
            : anyScattered
            ? 'الحفظ الجديد · يتضمن مراجعة سريعة'
            : 'الحفظ الجديد',
          subtitle: allScattered
            ? 'وصلت إلى سورة تحفظها مسبقًا — تُعرض كمراجعة سريعة بدل حفظ جديد'
            : anyScattered
            ? 'بعض هذه الصفحات من سورك المحفوظة المتفرقة وتُراجع سريعًا'
            : `${amountLabel} جديد مقسّم إلى مقاطع للحفظ والتسميع`,
          rangeSummary: describeAyahRangeArabic(ayahs),
          pagesSummary: describePagesArabic(targetPages),
          pages: targetPages,
          halfSpec: 'full',
          ayahs,
          completed: false,
          isQuickReviewOfScattered: allScattered,
          carryoverMessage: todayLog?.newCarryover
            ? 'نعيده غدًا بإذن الله — أو يمكنك إعادة جلسة التسميع الآن'
            : undefined,
        };
      }
    }
  }

  // High-error pages from microphone recitation to prioritize in review
  const highErrorPageNums = targetPlanStatus.highErrorPages.map((s) => s.page);
  const memorizedSet = new Set(state.memorizedPages);

  // 3) NEAR REVIEW PORTION (Last 5 memorized days + high-error recent pages + weak ayahs)
  let nearPortion: WirdPortionData | null = null;
  const nearEntries = state.recentHistory
    .filter((e) => e.date !== todayKey)
    .slice(0, 5);
  const nearPagesSet = new Set<number>();
  for (const entry of nearEntries) {
    for (const p of entry.pages) nearPagesSet.add(p);
  }

  if (nearPagesSet.size === 0 && state.memorizedPages.length > 0) {
    const orderedRecent = [...state.memorizedPages];
    orderedRecent.sort(
      (a, b) => Math.abs(a - state.cursorPage) - Math.abs(b - state.cursorPage)
    );
    for (const p of orderedRecent.slice(0, 5)) {
      nearPagesSet.add(p);
    }
  }

  // Boost top high-error pages into near review if user has memorized pages or errors
  const nearBoostedPages: number[] = [];
  for (const p of highErrorPageNums.slice(0, 2)) {
    if (!nearPagesSet.has(p) && (memorizedSet.has(p) || state.weakAyahs.some((w) => w.page === p))) {
      nearPagesSet.add(p);
      nearBoostedPages.push(p);
    } else if (nearPagesSet.has(p)) {
      nearBoostedPages.push(p);
    }
  }

  const nearPages = Array.from(nearPagesSet).sort((a, b) => a - b);
  if (nearPages.length > 0 || weakAyahsData.length > 0) {
    const baseAyahs = nearPages.length > 0 ? await loadPagesAyahs(nearPages, true) : [];
    const mergedMap = new Map<number, QuranAyah>();
    for (const a of baseAyahs) mergedMap.set(a.number, a);
    for (const w of weakAyahsData) mergedMap.set(w.number, w);
    const mergedAyahs = Array.from(mergedMap.values()).sort((a, b) => a.number - b.number);

    const extraNotes: string[] = [];
    if (nearBoostedPages.length > 0) {
      extraNotes.push(
        `يشمل ${toArabicDigits(nearBoostedPages.length)} ${
          nearBoostedPages.length === 1 ? 'صفحة كثيرة الخطأ' : 'صفحات كثيرة الخطأ'
        }`
      );
    } else if (weakAyahsData.length > 0) {
      extraNotes.push(`يشمل ${toArabicDigits(weakAyahsData.length)} آية تحتاج تثبيتًا`);
    }

    nearPortion = {
      kind: 'near',
      title: 'مراجعة آخر ٥ أيام',
      subtitle: `محفوظ آخر ٥ أيام${extraNotes.length > 0 ? ` · ${extraNotes.join(' · ')}` : ''}`,
      rangeSummary: describeAyahRangeArabic(mergedAyahs),
      pagesSummary:
        nearPages.length > 0
          ? describePagesArabic(nearPages)
          : `${toArabicDigits(weakAyahsData.length)} آية للمراجعة`,
      pages:
        nearPages.length > 0
          ? nearPages
          : Array.from(new Set(weakAyahsData.map((a) => a.page))).sort((a, b) => a - b),
      ayahs: mergedAyahs,
      completed: Boolean(todayLog?.nearCompleted),
      boostedErrorPages: nearBoostedPages,
    };
  }

  // 4) FAR REVIEW PORTION (Rotating older memorized pages + extra slots for high-error pages)
  let farPortion: WirdPortionData | null = null;
  const oldSequential = state.memorizedPages.filter((p) => !nearPagesSet.has(p));
  const combinedFarSet = new Set<number>([...oldSequential, ...state.scatteredPages]);
  const poolToRotate =
    combinedFarSet.size > 0
      ? Array.from(combinedFarSet)
      : state.memorizedPages.length > 5
      ? [...state.memorizedPages]
      : [];

  if (poolToRotate.length > 0) {
    const orderedPool =
      profile.direction === 'up_from_nas'
        ? [...poolToRotate].sort((a, b) => b - a)
        : [...poolToRotate].sort((a, b) => a - b);

    // During last 7 review-only days, scale daily old review to cover the full memorized pool in 7 days
    const baseSlice = targetPlanStatus.enabled && targetPlanStatus.isReviewOnlyWeek
      ? Math.max(
          profile.dailyReviewPages,
          Math.ceil(orderedPool.length / Math.max(1, targetPlanStatus.totalDaysRemaining))
        )
      : profile.dailyReviewPages;

    const sliceCount = Math.min(baseSlice, orderedPool.length);
    const startIdx = state.farReviewCursor % orderedPool.length;
    const farPagesSet = new Set<number>();
    for (let i = 0; i < sliceCount; i++) {
      farPagesSet.add(orderedPool[(startIdx + i) % orderedPool.length]);
    }

    // Add up to 3 extra high-error pages from mic recitation into rotating old review
    const farBoostedPages: number[] = [];
    for (const errPage of highErrorPageNums) {
      if (combinedFarSet.has(errPage) || memorizedSet.has(errPage)) {
        if (!farPagesSet.has(errPage) && farBoostedPages.length < 3) {
          farPagesSet.add(errPage);
          farBoostedPages.push(errPage);
        } else if (farPagesSet.has(errPage)) {
          farBoostedPages.push(errPage);
        }
      }
    }

    const farPagesSorted = Array.from(farPagesSet).sort((a, b) => a - b);
    const farAyahs = await loadPagesAyahs(farPagesSorted, true);

    const boostSubtitle =
      farBoostedPages.length > 0
        ? `تدوير المحفوظ القديم · زِيدت ${toArabicDigits(farBoostedPages.length)} ${
            farBoostedPages.length === 1 ? 'صفحة كثيرة الخطأ' : 'صفحات كثيرة الخطأ'
          }`
        : targetPlanStatus.isReviewOnlyWeek
        ? 'مراجعة مكثّفة بالتدوير خلال أسبوع المراجعة قبل رمضان'
        : state.scatteredPages.length > 0
        ? 'تدوير المحفوظ القديم والسور المتفرقة'
        : 'تدوير المحفوظ القديم بالتتابع';

    farPortion = {
      kind: 'far',
      title: 'مراجعة قديمة بالتدوير',
      subtitle: boostSubtitle,
      rangeSummary: describeAyahRangeArabic(farAyahs),
      pagesSummary: describePagesArabic(farPagesSorted),
      pages: farPagesSorted,
      ayahs: farAyahs,
      completed: Boolean(todayLog?.farCompleted),
      boostedErrorPages: farBoostedPages,
    };
  }

  const allCompletedToday = Boolean(
    (!newPortion || newPortion.completed) &&
      (!nearPortion || nearPortion.completed) &&
      (!farPortion || farPortion.completed)
  );

  return {
    todayKey,
    isRestDay,
    targetPlanStatus,
    newPortion,
    nearPortion,
    farPortion,
    weakAyahsData,
    dhuhrReviewDone: Boolean(todayLog?.dhuhrReviewDone),
    maghribReviewDone: Boolean(todayLog?.maghribReviewDone),
    allCompletedToday,
  };
}

/**
 * Records metrics from a voice recitation attempt (errors, haraka alerts, retries, weak ayahs).
 */
export function recordVoiceRecitationMetrics(
  state: HifzState,
  input: {
    ayahs: QuranAyah[];
    errorAyahNumbersInSurah: number[];
    wrongWordCount: number;
    harakaCount: number;
    passed: boolean;
    todayKey?: string;
  }
): HifzState {
  const todayKey = input.todayKey || formatLocalDateKey();
  const requiredToday = state.profile?.dailyAmount ?? 1;
  const prevLog = normalizeDayLog(todayKey, state.dayLogs[todayKey], requiredToday);

  const errorSet = new Set(input.errorAyahNumbersInSurah);
  const weakMap = new Map<number, HifzWeakAyah>();
  for (const w of state.weakAyahs) weakMap.set(w.ayahNumber, { ...w });

  let correctAyahs = 0;
  let wrongAyahs = 0;

  for (const ayah of input.ayahs) {
    if (errorSet.has(ayah.numberInSurah)) {
      wrongAyahs += 1;
      weakMap.set(ayah.number, {
        ayahNumber: ayah.number,
        page: ayah.page,
        surahNumber: ayah.surah.number,
        surahName: ayah.surah.name,
        numberInSurah: ayah.numberInSurah,
        consecutiveCorrect: 0,
        lastStatus: 'wrong',
        addedDate: todayKey,
      });
    } else {
      correctAyahs += 1;
      const existing = weakMap.get(ayah.number);
      if (existing) {
        const nextStreak = existing.consecutiveCorrect + 1;
        if (nextStreak >= 2) {
          weakMap.delete(ayah.number);
        } else {
          weakMap.set(ayah.number, {
            ...existing,
            consecutiveCorrect: nextStreak,
            lastStatus: 'correct',
          });
        }
      }
    }
  }

  // Also record per-page microphone recitation stats so high-error pages are boosted in review
  const nextPageStats: Record<number, HifzPageRecitationStat> = { ...(state.pageStats || {}) };
  const pageErrorCounts = new Map<number, number>();
  const touchedPages = new Set<number>();

  for (const ayah of input.ayahs) {
    touchedPages.add(ayah.page);
    if (errorSet.has(ayah.numberInSurah)) {
      pageErrorCounts.set(ayah.page, (pageErrorCounts.get(ayah.page) ?? 0) + 1);
    }
  }

  const nowIso = new Date().toISOString();
  for (const page of touchedPages) {
    const prev = nextPageStats[page];
    const pageErrors =
      pageErrorCounts.get(page) ??
      (!input.passed && touchedPages.size === 1 ? Math.max(1, input.wrongWordCount) : 0);
    const pageHaraka = touchedPages.size === 1 ? input.harakaCount : Math.ceil(input.harakaCount / touchedPages.size);
    const cleanPass = pageErrors === 0 && input.passed;

    nextPageStats[page] = {
      page,
      attempts: (prev?.attempts ?? 0) + 1,
      totalErrors: (prev?.totalErrors ?? 0) + pageErrors,
      totalHarakaAlerts: (prev?.totalHarakaAlerts ?? 0) + pageHaraka,
      lastErrorCount: pageErrors,
      consecutiveCleanPasses: cleanPass ? (prev?.consecutiveCleanPasses ?? 0) + 1 : 0,
      lastRecitedAt: nowIso,
    };
  }

  return {
    ...state,
    weakAyahs: Array.from(weakMap.values()).sort((a, b) => a.ayahNumber - b.ayahNumber),
    pageStats: nextPageStats,
    dayLogs: {
      ...state.dayLogs,
      [todayKey]: {
        ...prevLog,
        isMemorizationDay: true,
        neededRetry: prevLog.neededRetry || !input.passed,
        retryAttemptsCount: prevLog.retryAttemptsCount + (input.passed ? 0 : 1),
        harakaAlertsCount: prevLog.harakaAlertsCount + input.harakaCount,
        reciteCorrectCount: prevLog.reciteCorrectCount + correctAyahs,
        reciteWrongCount:
          prevLog.reciteWrongCount + Math.max(wrongAyahs, input.wrongWordCount > 0 ? 1 : 0),
        reciteTotalAyahs: prevLog.reciteTotalAyahs + input.ayahs.length,
      },
    },
  };
}

/**
 * Marks the full step-by-step daily memorization session as completed, advancing cursorPage & recentHistory.
 */
export function completeMemorizationCircleSession(
  state: HifzState,
  portion: WirdPortionData,
  todayKey: string = formatLocalDateKey()
): HifzState {
  const requiredToday = state.profile?.dailyAmount ?? 1;
  const prevLog = normalizeDayLog(todayKey, state.dayLogs[todayKey], requiredToday);

  let nextMemorizedPages = [...state.memorizedPages];
  let nextScatteredPages = [...state.scatteredPages];
  let nextPartialHalf = state.partialHalfPage;
  let nextCursorPage = state.cursorPage;

  const earnedPagesAmount =
    portion.halfSpec === 'first' || portion.halfSpec === 'second'
      ? 0.5
      : portion.pages.length;

  if (portion.halfSpec === 'first' && portion.pages.length === 1) {
    nextPartialHalf = { page: portion.pages[0], completedHalf: 'first' };
  } else {
    const set = new Set(nextMemorizedPages);
    for (const p of portion.pages) set.add(p);
    nextMemorizedPages = Array.from(set).sort((a, b) => a - b);
    nextScatteredPages = nextScatteredPages.filter((p) => !set.has(p));
    if (portion.halfSpec === 'second') {
      nextPartialHalf = null;
    }
    if (portion.pages.length > 0 && state.profile) {
      nextCursorPage =
        state.profile.direction === 'up_from_nas'
          ? Math.min(...portion.pages)
          : Math.max(...portion.pages);
    }
  }

  const newEntry = {
    date: todayKey,
    pages: [...portion.pages],
    ayahNumbers: portion.ayahs.map((a) => a.number),
    label: portion.rangeSummary,
  };

  clearActiveHifzSession();

  return {
    ...state,
    memorizedPages: nextMemorizedPages,
    scatteredPages: nextScatteredPages,
    partialHalfPage: nextPartialHalf,
    cursorPage: nextCursorPage,
    recentHistory: [
      newEntry,
      ...state.recentHistory.filter((e) => e.date !== todayKey),
    ].slice(0, 14),
    dayLogs: {
      ...state.dayLogs,
      [todayKey]: {
        ...prevLog,
        newCompleted: true,
        newCarryover: false,
        completedPages: Math.max(prevLog.completedPages, earnedPagesAmount),
        isMemorizationDay: true,
      },
    },
  };
}

export function markDailySlotReviewDone(
  state: HifzState,
  slot: 'dhuhr' | 'maghrib',
  todayKey: string = formatLocalDateKey()
): HifzState {
  const requiredToday = state.profile?.dailyAmount ?? 1;
  const prevLog = normalizeDayLog(todayKey, state.dayLogs[todayKey], requiredToday);
  return {
    ...state,
    dayLogs: {
      ...state.dayLogs,
      [todayKey]: {
        ...prevLog,
        dhuhrReviewDone: slot === 'dhuhr' ? true : prevLog.dhuhrReviewDone,
        maghribReviewDone: slot === 'maghrib' ? true : prevLog.maghribReviewDone,
      },
    },
  };
}

export interface RecitationEvaluationInput {
  kind: HifzWirdKind;
  portion: WirdPortionData;
  results: Array<{ ayah: QuranAyah; grade: HifzReciteGrade }>;
  todayKey: string;
}

export interface RecitationEvaluationOutcome {
  nextState: HifzState;
  passedNewMemorization: boolean;
  correctCount: number;
  hesitatedCount: number;
  wrongCount: number;
  masteredWeakCount: number;
  addedWeakCount: number;
}

export function applyRecitationResults(
  state: HifzState,
  input: RecitationEvaluationInput
): RecitationEvaluationOutcome {
  const { kind, portion, results, todayKey } = input;
  let correctCount = 0;
  let hesitatedCount = 0;
  let wrongCount = 0;
  let masteredWeakCount = 0;
  let addedWeakCount = 0;

  const weakMap = new Map<number, HifzWeakAyah>();
  for (const w of state.weakAyahs) {
    weakMap.set(w.ayahNumber, { ...w });
  }

  for (const item of results) {
    const { ayah, grade } = item;
    if (grade === 'correct') {
      correctCount += 1;
      const existing = weakMap.get(ayah.number);
      if (existing) {
        const nextStreak = existing.consecutiveCorrect + 1;
        if (nextStreak >= 2) {
          weakMap.delete(ayah.number);
          masteredWeakCount += 1;
        } else {
          weakMap.set(ayah.number, {
            ...existing,
            consecutiveCorrect: nextStreak,
            lastStatus: 'correct',
          });
        }
      }
    } else {
      if (grade === 'hesitated') hesitatedCount += 1;
      if (grade === 'wrong') wrongCount += 1;
      const existed = weakMap.has(ayah.number);
      if (!existed) addedWeakCount += 1;
      weakMap.set(ayah.number, {
        ayahNumber: ayah.number,
        page: ayah.page,
        surahNumber: ayah.surah.number,
        surahName: ayah.surah.name,
        numberInSurah: ayah.numberInSurah,
        consecutiveCorrect: 0,
        lastStatus: grade,
        addedDate: todayKey,
      });
    }
  }

  const nextWeakAyahs = Array.from(weakMap.values()).sort(
    (a, b) => a.ayahNumber - b.ayahNumber
  );

  const requiredToday = state.profile?.dailyAmount ?? 1;
  const prevLog = normalizeDayLog(todayKey, state.dayLogs[todayKey], requiredToday);

  let nextMemorizedPages = [...state.memorizedPages];
  let nextScatteredPages = [...state.scatteredPages];
  let nextPartialHalf = state.partialHalfPage;
  let nextCursorPage = state.cursorPage;
  let nextRecentHistory = [...state.recentHistory];
  let nextFarReviewCursor = state.farReviewCursor;

  const nextLog: HifzDayLog = {
    ...prevLog,
    requiredPages: prevLog.requiredPages || requiredToday,
    reciteCorrectCount: prevLog.reciteCorrectCount + correctCount,
    reciteHesitatedCount: prevLog.reciteHesitatedCount + hesitatedCount,
    reciteWrongCount: prevLog.reciteWrongCount + wrongCount,
    reciteTotalAyahs: prevLog.reciteTotalAyahs + results.length,
  };

  let passedNewMemorization = true;

  if (kind === 'new') {
    nextLog.isMemorizationDay = true;
    const earnedPagesAmount =
      portion.halfSpec === 'first' || portion.halfSpec === 'second'
        ? 0.5
        : portion.pages.length;

    if (wrongCount < 2) {
      passedNewMemorization = true;
      nextLog.newCompleted = true;
      nextLog.newCarryover = false;
      nextLog.completedPages = Math.max(nextLog.completedPages, earnedPagesAmount);

      if (portion.halfSpec === 'first' && portion.pages.length === 1) {
        nextPartialHalf = { page: portion.pages[0], completedHalf: 'first' };
      } else {
        const set = new Set(nextMemorizedPages);
        for (const p of portion.pages) set.add(p);
        nextMemorizedPages = Array.from(set).sort((a, b) => a - b);
        nextScatteredPages = nextScatteredPages.filter((p) => !set.has(p));
        if (portion.halfSpec === 'second') {
          nextPartialHalf = null;
        }
        if (portion.pages.length > 0 && state.profile) {
          nextCursorPage =
            state.profile.direction === 'up_from_nas'
              ? Math.min(...portion.pages)
              : Math.max(...portion.pages);
        }
      }

      const newEntry = {
        date: todayKey,
        pages: [...portion.pages],
        ayahNumbers: portion.ayahs.map((a) => a.number),
        label: portion.rangeSummary,
      };
      nextRecentHistory = [
        newEntry,
        ...nextRecentHistory.filter((e) => e.date !== todayKey),
      ].slice(0, 14);
    } else {
      passedNewMemorization = false;
      nextLog.newCompleted = false;
      nextLog.newCarryover = true;
      nextLog.neededRetry = true;
      nextLog.retryAttemptsCount += 1;
    }
  } else if (kind === 'near') {
    nextLog.nearCompleted = true;
  } else if (kind === 'far') {
    nextLog.farCompleted = true;
    if (portion.pages.length > 0) {
      nextFarReviewCursor = state.farReviewCursor + portion.pages.length;
    }
  } else if (kind === 'daily_dhuhr') {
    nextLog.dhuhrReviewDone = true;
  } else if (kind === 'daily_maghrib') {
    nextLog.maghribReviewDone = true;
  }

  const nextState: HifzState = {
    ...state,
    memorizedPages: nextMemorizedPages,
    scatteredPages: nextScatteredPages,
    partialHalfPage: nextPartialHalf,
    cursorPage: nextCursorPage,
    recentHistory: nextRecentHistory,
    farReviewCursor: nextFarReviewCursor,
    weakAyahs: nextWeakAyahs,
    dayLogs: {
      ...state.dayLogs,
      [todayKey]: nextLog,
    },
  };

  return {
    nextState,
    passedNewMemorization,
    correctCount,
    hesitatedCount,
    wrongCount,
    masteredWeakCount,
    addedWeakCount,
  };
}

export function completeQuickReviewOfScattered(
  state: HifzState,
  portion: WirdPortionData,
  todayKey: string = formatLocalDateKey()
): HifzState {
  const requiredToday = state.profile?.dailyAmount ?? 1;
  const prevLog = normalizeDayLog(todayKey, state.dayLogs[todayKey], requiredToday);

  const nextMemSet = new Set(state.memorizedPages);
  for (const p of portion.pages) nextMemSet.add(p);
  const nextMemorizedPages = Array.from(nextMemSet).sort((a, b) => a - b);
  const nextScatteredPages = state.scatteredPages.filter((p) => !nextMemSet.has(p));

  let nextCursorPage = state.cursorPage;
  if (portion.pages.length > 0 && state.profile) {
    nextCursorPage =
      state.profile.direction === 'up_from_nas'
        ? Math.min(...portion.pages)
        : Math.max(...portion.pages);
  }

  const newEntry = {
    date: todayKey,
    pages: [...portion.pages],
    ayahNumbers: portion.ayahs.map((a) => a.number),
    label: portion.rangeSummary,
  };

  return {
    ...state,
    memorizedPages: nextMemorizedPages,
    scatteredPages: nextScatteredPages,
    partialHalfPage: null,
    cursorPage: nextCursorPage,
    recentHistory: [
      newEntry,
      ...state.recentHistory.filter((e) => e.date !== todayKey),
    ].slice(0, 14),
    dayLogs: {
      ...state.dayLogs,
      [todayKey]: {
        ...prevLog,
        newCompleted: true,
        newCarryover: false,
        completedPages: Math.max(prevLog.completedPages, portion.pages.length),
        isMemorizationDay: true,
      },
    },
  };
}

export function markReviewCompletedWithoutRecitation(
  state: HifzState,
  kind: 'near' | 'far',
  farPagesCount: number,
  todayKey: string = formatLocalDateKey()
): HifzState {
  const requiredToday = state.profile?.dailyAmount ?? 1;
  const prevLog = normalizeDayLog(todayKey, state.dayLogs[todayKey], requiredToday);

  return {
    ...state,
    farReviewCursor:
      kind === 'far' ? state.farReviewCursor + farPagesCount : state.farReviewCursor,
    dayLogs: {
      ...state.dayLogs,
      [todayKey]: {
        ...prevLog,
        nearCompleted: kind === 'near' ? true : prevLog.nearCompleted,
        farCompleted: kind === 'far' ? true : prevLog.farCompleted,
      },
    },
  };
}

export interface HifzLevelAssessment {
  memorizationDaysCount: number;
  currentPeriodIndex: number;
  daysUntilNextReport: number;
  isReportReady: boolean;
  hasUnreadReport: boolean;
  actualDailyPagesRate: number;
  masteryPercent: number;
  completionRatePercent: number;
  retryDaysCount: number;
  totalRetriesCount: number;
  totalHarakaAlertsCount: number;
  totalWrongCount: number;
  totalHesitatedCount: number;
  levelTier: HifzLevelTier;
  levelLabelAr: string;
  suggestionKind: 'increase' | 'decrease' | 'maintain';
  suggestedAmount: HifzDailyAmount;
  suggestionMessage: string;
  expectedCompletionDate: Date | null;
  isPreliminaryEstimate: boolean;
}

export function computeHifzLevelAssessment(
  state: HifzState,
  remainingPages: number,
  now: Date = new Date()
): HifzLevelAssessment {
  const profile = state.profile;
  const currentAmount: HifzDailyAmount = profile?.dailyAmount ?? 1;
  const activeDaysPerWeek = Math.max(1, 7 - (profile?.restDays.length ?? 1));

  const memLogs = Object.values(state.dayLogs)
    .filter((log) => log.isMemorizationDay || log.newCompleted || log.newCarryover)
    .sort((a, b) => a.date.localeCompare(b.date));

  const memorizationDaysCount = memLogs.length;
  const currentPeriodIndex = Math.floor(memorizationDaysCount / LEVEL_REPORT_INTERVAL_DAYS);
  const isReportReady = currentPeriodIndex >= 1;
  const hasUnreadReport =
    isReportReady && currentPeriodIndex > state.lastAcknowledgedReportPeriod;
  const daysIntoNextCycle = memorizationDaysCount % LEVEL_REPORT_INTERVAL_DAYS;
  const daysUntilNextReport =
    daysIntoNextCycle === 0 && isReportReady
      ? LEVEL_REPORT_INTERVAL_DAYS
      : LEVEL_REPORT_INTERVAL_DAYS - daysIntoNextCycle;

  const windowLogs = isReportReady
    ? memLogs.slice(-LEVEL_REPORT_INTERVAL_DAYS)
    : memLogs;

  const totalCompletedPages = windowLogs.reduce((sum, l) => sum + (l.completedPages || 0), 0);
  const completedNewDays = windowLogs.filter((l) => l.newCompleted).length;
  const retryDaysCount = windowLogs.filter((l) => l.neededRetry).length;
  const totalRetriesCount = windowLogs.reduce((sum, l) => sum + (l.retryAttemptsCount || 0), 0);
  const totalHarakaAlertsCount = windowLogs.reduce(
    (sum, l) => sum + (l.harakaAlertsCount || 0),
    0
  );
  const totalCorrect = windowLogs.reduce((sum, l) => sum + (l.reciteCorrectCount || 0), 0);
  const totalHesitated = windowLogs.reduce((sum, l) => sum + (l.reciteHesitatedCount || 0), 0);
  const totalWrong = windowLogs.reduce((sum, l) => sum + (l.reciteWrongCount || 0), 0);
  const totalRecited = windowLogs.reduce((sum, l) => sum + (l.reciteTotalAyahs || 0), 0);

  const actualDailyPagesRate =
    windowLogs.length > 0
      ? Math.round((totalCompletedPages / windowLogs.length) * 100) / 100
      : currentAmount;

  const completionRatePercent =
    windowLogs.length > 0 ? Math.round((completedNewDays / windowLogs.length) * 100) : 100;

  const masteryPercent =
    totalRecited > 0 ? Math.round((totalCorrect / totalRecited) * 100) : completionRatePercent;

  const retryRate = windowLogs.length > 0 ? retryDaysCount / windowLogs.length : 0;

  let levelTier: HifzLevelTier = 'beginner';
  let levelLabelAr = 'مبتدئ';
  if (masteryPercent >= 88 && completionRatePercent >= 85 && retryRate <= 0.2) {
    levelTier = 'proficient';
    levelLabelAr = 'متقن';
  } else if (masteryPercent >= 70 && completionRatePercent >= 60) {
    levelTier = 'intermediate';
    levelLabelAr = 'متوسط';
  }

  const amountLadder: HifzDailyAmount[] = [0.5, 1, 2, 3];
  const currentIdx = amountLadder.indexOf(currentAmount);

  let suggestionKind: 'increase' | 'decrease' | 'maintain' = 'maintain';
  let suggestedAmount: HifzDailyAmount = currentAmount;
  let suggestionMessage = 'مستواك متوازن ومقدارك الحالي مناسب لك، استمر بارك الله فيك.';

  if (
    masteryPercent >= 90 &&
    completionRatePercent >= 85 &&
    retryRate <= 0.15 &&
    currentIdx >= 0 &&
    currentIdx < amountLadder.length - 1
  ) {
    suggestionKind = 'increase';
    suggestedAmount = amountLadder[currentIdx + 1];
    suggestionMessage = `حفظك ممتاز، نزيد الورد إلى ${getDailyAmountAccusativeLabel(suggestedAmount)}؟`;
  } else if (
    (masteryPercent < 72 || retryRate >= 0.35 || completionRatePercent < 60) &&
    currentIdx > 0
  ) {
    suggestionKind = 'decrease';
    suggestedAmount = amountLadder[currentIdx - 1];
    suggestionMessage = `نخفف إلى ${getDailyAmountAccusativeLabel(suggestedAmount)} حتى يثبت الحفظ؟`;
  }

  let expectedCompletionDate: Date | null = null;
  if (profile && remainingPages > 0) {
    const effectiveRatePerActiveDay =
      isReportReady && actualDailyPagesRate > 0 ? actualDailyPagesRate : currentAmount;
    const averagePagesPerCalendarDay =
      (effectiveRatePerActiveDay * activeDaysPerWeek) / 7;
    if (averagePagesPerCalendarDay > 0) {
      const calendarDaysNeeded = Math.ceil(remainingPages / averagePagesPerCalendarDay);
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      target.setDate(target.getDate() + calendarDaysNeeded);
      expectedCompletionDate = target;
    }
  }

  return {
    memorizationDaysCount,
    currentPeriodIndex,
    daysUntilNextReport,
    isReportReady,
    hasUnreadReport,
    actualDailyPagesRate,
    masteryPercent,
    completionRatePercent,
    retryDaysCount,
    totalRetriesCount,
    totalHarakaAlertsCount,
    totalWrongCount: totalWrong,
    totalHesitatedCount: totalHesitated,
    levelTier,
    levelLabelAr,
    suggestionKind,
    suggestedAmount,
    suggestionMessage,
    expectedCompletionDate,
    isPreliminaryEstimate: !isReportReady,
  };
}

export interface HifzProgressStats {
  memorizedPages: number;
  memorizedJuzs: number;
  percent: number;
  remainingPages: number;
  streakDays: number;
  completedDaysCount: number;
  expectedCompletionDate: Date | null;
  isPreliminaryEstimate: boolean;
  assessment: HifzLevelAssessment;
}

export function isDayLogActive(log: HifzDayLog | undefined): boolean {
  if (!log) return false;
  return Boolean(
    log.newCompleted ||
      log.nearCompleted ||
      log.farCompleted ||
      log.dhuhrReviewDone ||
      log.maghribReviewDone
  );
}

export function computeHifzStats(state: HifzState, now: Date = new Date()): HifzProgressStats {
  const allMemorizedSet = new Set<number>([...state.memorizedPages, ...state.scatteredPages]);
  const halfBonus =
    state.partialHalfPage && !allMemorizedSet.has(state.partialHalfPage.page) ? 0.5 : 0;
  const memorizedPages = Math.min(TOTAL_QURAN_PAGES, allMemorizedSet.size + halfBonus);
  const remainingPages = Math.max(0, TOTAL_QURAN_PAGES - memorizedPages);
  const memorizedJuzs = Math.round((memorizedPages / 20.1333) * 10) / 10;
  const percent = Math.min(100, Math.round((memorizedPages / TOTAL_QURAN_PAGES) * 1000) / 10);

  const completedDaysCount = Object.values(state.dayLogs).filter(isDayLogActive).length;

  const restSet = new Set(state.profile?.restDays ?? []);
  let streakDays = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = formatLocalDateKey(cursor);

  if (!isDayLogActive(state.dayLogs[todayKey])) {
    cursor.setDate(cursor.getDate() - 1);
  }

  for (let i = 0; i < 1000; i++) {
    const key = formatLocalDateKey(cursor);
    if (isDayLogActive(state.dayLogs[key])) {
      streakDays += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else if (restSet.has(cursor.getDay())) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  const assessment = computeHifzLevelAssessment(state, remainingPages, now);

  return {
    memorizedPages,
    memorizedJuzs,
    percent,
    remainingPages,
    streakDays,
    completedDaysCount,
    expectedCompletionDate: assessment.expectedCompletionDate,
    isPreliminaryEstimate: assessment.isPreliminaryEstimate,
    assessment,
  };
}

// ============================================================================
// 20-Juz Target Plan Update & Quick Checkoff
// ============================================================================

export function updateTargetPlan(state: HifzState, patch: Partial<HifzTargetPlan>): HifzState {
  const nextJuzs =
    typeof patch.targetJuzs === 'number'
      ? Math.max(1, Math.min(30, Math.round(patch.targetJuzs)))
      : state.targetPlan.targetJuzs;
  const computedEndPage =
    typeof patch.endPage === 'number'
      ? Math.max(1, Math.min(TOTAL_QURAN_PAGES, Math.floor(patch.endPage)))
      : typeof patch.targetJuzs === 'number'
      ? getJuzPageRange(nextJuzs).endPage
      : state.targetPlan.endPage;

  return {
    ...state,
    targetPlan: {
      ...state.targetPlan,
      ...patch,
      targetJuzs: nextJuzs,
      endPage: computedEndPage,
    },
  };
}

// ============================================================================
// Daily Khatmah Reading Wird («الورد اليومي»)
// ============================================================================

export interface TodayKhatmahWird {
  fromPage: number;
  toPage: number;
  pagesCount: number;
  dailyPace: number;
  completedToday: boolean;
  isKhatmahComplete: boolean;
  pagesReadCount: number;
  remainingPagesCount: number;
  percent: number;
  estimatedDaysRemaining: number;
  juzLabel: string;
}

export function getJuzForPage(page: number): number {
  let juz = 1;
  for (let i = 0; i < JUZ_LIST.length; i++) {
    if (page >= JUZ_LIST[i].startPage) {
      juz = JUZ_LIST[i].number;
    } else {
      break;
    }
  }
  return juz;
}

export function computeTodayKhatmahWird(
  khatmah: KhatmahState,
  todayKey: string = formatLocalDateKey()
): TodayKhatmahWird {
  const duration = Math.max(1, Math.min(365, khatmah.durationDays || 30));
  const dailyPace = Math.max(1, Math.ceil(TOTAL_QURAN_PAGES / duration));
  const completedToday = khatmah.lastCompletedDate === todayKey;

  const isKhatmahComplete =
    !completedToday && khatmah.currentPage > TOTAL_QURAN_PAGES;

  const displayFrom = completedToday && khatmah.lastCompletedRange
    ? khatmah.lastCompletedRange.fromPage
    : Math.min(TOTAL_QURAN_PAGES, Math.max(1, khatmah.currentPage));

  const displayTo = completedToday && khatmah.lastCompletedRange
    ? khatmah.lastCompletedRange.toPage
    : Math.min(TOTAL_QURAN_PAGES, displayFrom + dailyPace - 1);

  const pagesCount = Math.max(1, displayTo - displayFrom + 1);
  const pagesReadCount = Math.min(TOTAL_QURAN_PAGES, Math.max(0, khatmah.currentPage - 1));
  const remainingPagesCount = Math.max(0, TOTAL_QURAN_PAGES - pagesReadCount);
  const percent = Math.min(100, Math.round((pagesReadCount / TOTAL_QURAN_PAGES) * 1000) / 10);
  const estimatedDaysRemaining =
    remainingPagesCount === 0 ? 0 : Math.ceil(remainingPagesCount / dailyPace);

  const juzNum = getJuzForPage(displayFrom);
  const juzLabel = JUZ_LIST[juzNum - 1]?.label ?? `الجزء ${toArabicDigits(juzNum)}`;

  return {
    fromPage: displayFrom,
    toPage: displayTo,
    pagesCount,
    dailyPace,
    completedToday,
    isKhatmahComplete: isKhatmahComplete || remainingPagesCount === 0,
    pagesReadCount,
    remainingPagesCount,
    percent,
    estimatedDaysRemaining,
    juzLabel,
  };
}

export function updateKhatmahState(state: HifzState, patch: Partial<KhatmahState>): HifzState {
  return {
    ...state,
    khatmah: {
      ...state.khatmah,
      ...patch,
    },
  };
}

export function completeTodayKhatmahWird(
  state: HifzState,
  todayKey: string = formatLocalDateKey()
): HifzState {
  const plan = computeTodayKhatmahWird(state.khatmah, todayKey);
  if (plan.completedToday) return state;

  const finishedFullKhatmah = plan.toPage >= TOTAL_QURAN_PAGES;
  const nextPage = finishedFullKhatmah ? 1 : plan.toPage + 1;
  const nextDates = state.khatmah.completedDates.includes(todayKey)
    ? state.khatmah.completedDates
    : [...state.khatmah.completedDates, todayKey].slice(-365);

  return {
    ...state,
    khatmah: {
      ...state.khatmah,
      currentPage: nextPage,
      completedDates: nextDates,
      lastCompletedDate: todayKey,
      lastCompletedRange: { fromPage: plan.fromPage, toPage: plan.toPage },
      completedKhatmahs: state.khatmah.completedKhatmahs + (finishedFullKhatmah ? 1 : 0),
      startDate: finishedFullKhatmah ? todayKey : state.khatmah.startDate,
    },
  };
}

// ============================================================================
// Ramadan Taraweeh Nightly Review («مراجعة الليلة»)
// ============================================================================

export interface TonightTaraweehPlan {
  nightNumber: number;
  fromPage: number;
  toPage: number;
  pages: number[];
  pagesCount: number;
  completedTonight: boolean;
  juzLabel: string;
}

export function computeTonightTaraweehPlan(
  taraweeh: RamadanTaraweehState,
  todayKey: string = formatLocalDateKey()
): TonightTaraweehPlan {
  const fromPage = Math.max(1, Math.min(TOTAL_QURAN_PAGES, taraweeh.currentPage || 2));
  const pagesPerNight = Math.max(1, Math.min(60, taraweeh.pagesPerNight || 20));
  const toPage = Math.min(TOTAL_QURAN_PAGES, fromPage + pagesPerNight - 1);
  const pages: number[] = [];
  for (let p = fromPage; p <= toPage; p++) pages.push(p);

  const juzNum = getJuzForPage(fromPage);
  const juzLabel = JUZ_LIST[juzNum - 1]?.label ?? `الجزء ${toArabicDigits(juzNum)}`;

  return {
    nightNumber: Math.max(1, Math.min(30, taraweeh.currentNight || 1)),
    fromPage,
    toPage,
    pages,
    pagesCount: pages.length,
    completedTonight: taraweeh.lastCompletedDate === todayKey,
    juzLabel,
  };
}

export function updateTaraweehState(
  state: HifzState,
  patch: Partial<RamadanTaraweehState>
): HifzState {
  return {
    ...state,
    taraweeh: {
      ...state.taraweeh,
      ...patch,
    },
  };
}

export function completeTonightTaraweeh(
  state: HifzState,
  todayKey: string = formatLocalDateKey()
): HifzState {
  const tonight = computeTonightTaraweehPlan(state.taraweeh, todayKey);
  if (tonight.completedTonight) return state;

  const nextPage = tonight.toPage >= TOTAL_QURAN_PAGES ? 1 : tonight.toPage + 1;
  const nextNight = tonight.nightNumber >= 30 ? 1 : tonight.nightNumber + 1;
  const nextDates = state.taraweeh.completedDates.includes(todayKey)
    ? state.taraweeh.completedDates
    : [...state.taraweeh.completedDates, todayKey].slice(-60);

  return {
    ...state,
    taraweeh: {
      ...state.taraweeh,
      currentPage: nextPage,
      currentNight: nextNight,
      completedDates: nextDates,
      lastCompletedDate: todayKey,
    },
  };
}

