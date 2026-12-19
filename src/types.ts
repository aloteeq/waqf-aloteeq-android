export type AppTab = 'mushaf' | 'prayer' | 'qibla' | 'hifz';

export interface SurahInfo {
  number: number;
  name: string;
  englishName: string;
  revelationType: 'Meccan' | 'Medinan' | string;
  numberOfAyahs: number;
}

export interface QuranAyah {
  number: number; // Global ayah number (1..6236)
  text: string;
  surah: SurahInfo;
  numberInSurah: number;
  juz: number;
  manzil: number;
  page: number;
  ruku: number;
  hizbQuarter: number;
  sajda: boolean | { id: number; recommended: boolean; obligatory: boolean };
  audio?: string;
}

export interface QuranPageData {
  number: number;
  ayahs: QuranAyah[];
  surahs: Record<string, SurahInfo>;
}

export interface SearchResultMatch {
  number: number; // Global ayah number
  text: string;
  surah: SurahInfo;
  numberInSurah: number;
  page?: number;
}

export interface BookmarkData {
  page: number;
  surahName: string;
  savedAt: string;
}

export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type AlertablePrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type PrayerAlertMode = 'adhan' | 'alert' | 'silent';
export type PreReminderMinutes = 5 | 10 | 15 | 20;
export type MuezzinId = 'ali_mulla' | 'maliki' | 'daghriri';

export interface MuezzinOption {
  id: MuezzinId;
  nameAr: string;
  fileName: string;
  audioPath: string;
}

export interface CityLocation {
  id: string;
  nameAr: string;
  countryAr: string;
  lat: number;
  lng: number;
  source?: 'gps' | 'manual';
}

export interface PrayerSettings {
  modes: Record<AlertablePrayerKey, PrayerAlertMode>;
  preReminderEnabled: boolean;
  preReminderMinutes: PreReminderMinutes;
  muezzin: MuezzinId;
}

export interface ComputedPrayerTimes {
  times: Record<PrayerKey, Date>;
  isRamadan: boolean;
  nextPrayer: {
    key: PrayerKey;
    nameAr: string;
    time: Date;
    isTomorrow: boolean;
  };
  currentPrayer: PrayerKey | null;
}

export interface ActiveAdhanAlert {
  prayerKey: AlertablePrayerKey;
  prayerNameAr: string;
  mode: 'adhan' | 'alert';
  audioPath?: string;
  muezzinNameAr?: string;
  isPreReminder?: boolean;
  preMinutes?: number;
}

export type HifzStartMode = 'baqarah' | 'juz_amma' | 'continue';
export type HifzDirection = 'up_from_nas' | 'down_from_fatiha';
export type HifzDailyAmount = 0.5 | 1 | 2 | 3;
export type HifzReviewPages = 5 | 10 | 20;
export type HifzWirdKind =
  | 'new'
  | 'near'
  | 'far'
  | 'weak'
  | 'daily_dhuhr'
  | 'daily_maghrib'
  | 'taraweeh';
export type HifzReciteGrade = 'correct' | 'hesitated' | 'wrong';
export type HifzLevelTier = 'beginner' | 'intermediate' | 'proficient';
export type HifzReviewTimeMode = 'adhan' | 'custom';
export type HifzSegmentsPerPage = 2 | 3 | 4;

export interface HifzProfile {
  name: string;
  startMode: HifzStartMode;
  direction: HifzDirection;
  dailyAmount: HifzDailyAmount;
  autoSelectedAmount?: boolean;
  restDays: number[]; // 0 = Sunday .. 6 = Saturday
  reminderTime: string; // HH:MM (morning / primary memorization session)
  dhuhrReviewMode: HifzReviewTimeMode;
  dhuhrReviewTime?: string; // HH:MM when custom
  maghribReviewMode: HifzReviewTimeMode;
  maghribReviewTime?: string; // HH:MM when custom
  segmentsPerPage: HifzSegmentsPerPage;
  dailyReviewPages: HifzReviewPages;
  createdAt: string;
}

export interface HifzTargetPlan {
  enabled: boolean;
  targetJuzs: number; // Default 20 (Al-Baqarah p.2 .. end of Juz 20 p.401)
  startPage: number; // Default 2 (start of Surah Al-Baqarah)
  endPage: number; // Default 401 (end of Juz 20 in 604-page Madinah Mushaf)
  deadlineDate: string; // YYYY-MM-DD, default '2027-02-07'
  reviewOnlyDays: number; // Default 7 (last 7 days review only)
  startDate: string; // YYYY-MM-DD when plan was initialized
}

export interface HifzPageRecitationStat {
  page: number;
  attempts: number;
  totalErrors: number;
  totalHarakaAlerts: number;
  lastErrorCount: number;
  consecutiveCleanPasses: number;
  lastRecitedAt: string; // ISO date
}

export interface KhatmahState {
  durationDays: number; // e.g., 15, 30, 45, 60, 90 or custom
  currentPage: number; // 1..604 (next unread page to start from)
  startDate: string; // YYYY-MM-DD
  reminderEnabled: boolean;
  reminderPrayer: AlertablePrayerKey; // After which prayer
  reminderAfterMinutes: number; // e.g. 15 minutes after prayer
  completedDates: string[]; // YYYY-MM-DD dates completed
  lastCompletedDate?: string; // YYYY-MM-DD
  lastCompletedRange?: { fromPage: number; toPage: number };
  completedKhatmahs: number;
}

export interface RamadanTaraweehState {
  enabled: boolean; // Manual toggle (also auto-shown when Hijri month is Ramadan)
  configured: boolean; // Whether user has answered "how much per night"
  pagesPerNight: number; // e.g., 10 (half juz), 20 (1 juz), 30, 40, or custom
  currentPage: number; // 1..604 (starting page for tonight's review)
  currentNight: number; // 1..30
  reminderEnabled: boolean;
  reminderBeforeIshaMinutes: number; // e.g., 15, 30, 45, 60 before Isha
  completedDates: string[]; // YYYY-MM-DD dates completed
  lastCompletedDate?: string;
}

export interface HifzWeakAyah {
  ayahNumber: number;
  page: number;
  surahNumber: number;
  surahName: string;
  numberInSurah: number;
  consecutiveCorrect: number;
  lastStatus: HifzReciteGrade;
  addedDate: string;
}

export interface HifzRecentEntry {
  date: string; // YYYY-MM-DD
  pages: number[];
  ayahNumbers: number[];
  label: string;
}

export interface HifzDayLog {
  date: string; // YYYY-MM-DD
  requiredPages: number;
  completedPages: number;
  newCompleted: boolean;
  nearCompleted: boolean;
  farCompleted: boolean;
  dhuhrReviewDone: boolean;
  maghribReviewDone: boolean;
  newCarryover?: boolean;
  neededRetry: boolean;
  retryAttemptsCount: number;
  harakaAlertsCount: number;
  reciteCorrectCount: number;
  reciteHesitatedCount: number;
  reciteWrongCount: number;
  reciteTotalAyahs: number;
  isMemorizationDay: boolean;
}

export interface HifzState {
  profile: HifzProfile | null;
  memorizedPages: number[]; // Sequentially memorized pages on the active path
  scatteredSurahs: number[]; // Optional scattered memorized surahs (far review only until reached)
  scatteredPages: number[]; // Pages belonging to scatteredSurahs not yet passed on sequential path
  partialHalfPage: { page: number; completedHalf: 'first' } | null;
  cursorPage: number;
  recentHistory: HifzRecentEntry[];
  farReviewCursor: number;
  weakAyahs: HifzWeakAyah[];
  pageStats: Record<number, HifzPageRecitationStat>; // Mic recitation history per page for boosting high-error pages
  dayLogs: Record<string, HifzDayLog>;
  lastAcknowledgedReportPeriod: number;
  calendarExportedAt?: string; // ISO date string for 30-day .ics renewal notice
  targetPlan: HifzTargetPlan; // 20-Juz before Ramadan (Feb 7, 2027) plan
  khatmah: KhatmahState; // Daily Reading Khatmah Wird
  taraweeh: RamadanTaraweehState; // Ramadan Taraweeh nightly review
}

export type HifzVoiceWordStatus = 'ok' | 'missing' | 'wrong' | 'extra' | 'haraka';

export interface HifzVoiceWordResult {
  ref: string;
  status: HifzVoiceWordStatus;
  heard?: string;
  ayah: number;
}

export interface HifzVoiceEvaluationResult {
  correct: boolean;
  words: HifzVoiceWordResult[];
}

export type HifzSessionStepType =
  | 'memorize_segment'
  | 'recite_segment_1'
  | 'wait_segment_5m'
  | 'recite_segment_2'
  | 'recite_page_1'
  | 'wait_page_5m'
  | 'recite_page_2'
  | 'recite_wird_full';

export interface HifzSessionStep {
  id: string;
  type: HifzSessionStepType;
  pageIndex: number; // 0-based within today's new portion (or -1 for full wird)
  pageNumber: number;
  totalPages: number;
  segmentIndex?: number; // 0-based within page
  totalSegments?: number;
  ayahs: QuranAyah[];
  breadcrumb: string; // e.g., "الوجه ١ · المقطع ٢ · التسميع الثاني"
  title: string;
  instruction: string;
}

export interface HifzSavedSessionState {
  dateKey: string;
  pagesKey: string; // e.g. "2,3" or "2:first"
  currentStepIndex: number;
  timerEndsAt: number | null; // epoch ms for active 5-minute countdown
  stepErrorCounts: Record<string, number>;
  updatedAt: string;
}

export interface HifzAlarmAlert {
  id: string;
  studentName: string;
  slot: 'morning' | 'dhuhr' | 'maghrib' | 'khatmah' | 'taraweeh';
  slotLabelAr: string;
  timeLabelAr: string;
  customHeadline?: string;
}

export interface MushafFocusRequest {
  page: number;
  highlightAyahNumbers: number[];
  label: string;
  nonce: number;
}
