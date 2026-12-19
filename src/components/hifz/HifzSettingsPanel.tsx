import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CalendarPlus,
  Check,
  Clock,
  Compass,
  Download,
  QrCode,
  RotateCcw,
  ScanLine,
  Search,
  Target,
} from 'lucide-react';
import type {
  CityLocation,
  HifzDailyAmount,
  HifzDirection,
  HifzProfile,
  HifzReviewPages,
  HifzReviewTimeMode,
  HifzSegmentsPerPage,
  HifzStartMode,
  HifzState,
  HifzTargetPlan,
  SurahInfo,
} from '../../types';
import {
  ARABIC_WEEKDAYS,
  DAILY_AMOUNT_OPTIONS,
  getSurahPageRange,
  REVIEW_AMOUNT_OPTIONS,
  TOTAL_QURAN_PAGES,
} from '../../services/hifzService';
import { calculatePrayerTimes } from '../../services/prayerService';
import { formatPrayerTimeArabic, toArabicDigits } from '../../utils/arabic';
import { daysSinceCalendarExport } from '../../utils/hifzCalendar';

interface HifzSettingsPanelProps {
  state: HifzState;
  profile: HifzProfile;
  city: CityLocation;
  surahs: SurahInfo[];
  onSaveProfile: (next: HifzProfile) => void;
  onUpdateTargetPlan: (patch: Partial<HifzTargetPlan>) => void;
  onChangeStartPoint: (
    startMode: HifzStartMode,
    direction: HifzDirection,
    lastReachedPage: number | null
  ) => void;
  onChangeScatteredSurahs: (surahs: number[]) => void;
  onExportCalendarICS: () => void;
  onOpenTransfer: (mode: 'send' | 'receive') => void;
  onDownloadBackup: () => void;
  onResetPlan: () => void;
}

export const HifzSettingsPanel: React.FC<HifzSettingsPanelProps> = ({
  state,
  profile,
  city,
  surahs,
  onSaveProfile,
  onUpdateTargetPlan,
  onChangeStartPoint,
  onChangeScatteredSurahs,
  onExportCalendarICS,
  onOpenTransfer,
  onDownloadBackup,
  onResetPlan,
}) => {
  const [name, setName] = useState<string>(profile.name);
  const [dailyAmount, setDailyAmount] = useState<HifzDailyAmount>(profile.dailyAmount);
  const [segmentsPerPage, setSegmentsPerPage] = useState<HifzSegmentsPerPage>(
    profile.segmentsPerPage || 3
  );
  const [restDays, setRestDays] = useState<number[]>(profile.restDays);
  const [reminderTime, setReminderTime] = useState<string>(profile.reminderTime);
  const [dhuhrMode, setDhuhrMode] = useState<HifzReviewTimeMode>(profile.dhuhrReviewMode);
  const [dhuhrTime, setDhuhrTime] = useState<string>(profile.dhuhrReviewTime || '12:30');
  const [maghribMode, setMaghribMode] = useState<HifzReviewTimeMode>(profile.maghribReviewMode);
  const [maghribTime, setMaghribTime] = useState<string>(profile.maghribReviewTime || '18:00');
  const [dailyReviewPages, setDailyReviewPages] = useState<HifzReviewPages>(
    profile.dailyReviewPages
  );
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  // Starting point editor
  const [startMode, setStartMode] = useState<HifzStartMode>(profile.startMode);
  const [startDirection, setStartDirection] = useState<HifzDirection>(profile.direction);
  const [reachMode, setReachMode] = useState<'surah' | 'page'>('page');
  const [reachSurahNumber, setReachSurahNumber] = useState<number | null>(null);
  const [reachPageInput, setReachPageInput] = useState<string>(String(state.cursorPage));
  const [reachSurahSearch, setReachSurahSearch] = useState<string>('');
  const [startSavedNotice, setStartSavedNotice] = useState<boolean>(false);

  // Scattered surahs editor
  const [showScatteredEditor, setShowScatteredEditor] = useState<boolean>(false);
  const [scatteredSearch, setScatteredSearch] = useState<string>('');

  // Reset confirmation
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [icsNotice, setIcsNotice] = useState<boolean>(false);

  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );

  const todayPrayers = useMemo(
    () => calculatePrayerTimes(city.lat, city.lng, new Date()),
    [city.lat, city.lng]
  );

  const daysSinceExport = daysSinceCalendarExport(state.calendarExportedAt);
  const needsCalendarRenewal = daysSinceExport !== null && daysSinceExport >= 30;

  const filteredReachSurahs = useMemo(() => {
    const q = reachSurahSearch.trim();
    if (!q) return surahs;
    return surahs.filter(
      (s) => s.name.includes(q) || String(s.number) === q || toArabicDigits(s.number).includes(q)
    );
  }, [surahs, reachSurahSearch]);

  const filteredScatteredSurahs = useMemo(() => {
    const q = scatteredSearch.trim();
    if (!q) return surahs;
    return surahs.filter(
      (s) => s.name.includes(q) || String(s.number) === q || toArabicDigits(s.number).includes(q)
    );
  }, [surahs, scatteredSearch]);

  const toggleRestDay = (dayIndex: number) => {
    setRestDays((prev) => {
      if (prev.includes(dayIndex)) return prev.filter((d) => d !== dayIndex);
      if (prev.length >= 6) return prev;
      return [...prev, dayIndex];
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      ...profile,
      name: name.trim() || profile.name,
      dailyAmount,
      segmentsPerPage,
      restDays,
      reminderTime: reminderTime || '05:30',
      dhuhrReviewMode: dhuhrMode,
      dhuhrReviewTime: dhuhrMode === 'custom' ? dhuhrTime : undefined,
      maghribReviewMode: maghribMode,
      maghribReviewTime: maghribMode === 'custom' ? maghribTime : undefined,
      dailyReviewPages,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleApplyStartPoint = () => {
    let page: number | null = null;
    if (startMode === 'continue') {
      if (reachMode === 'surah' && reachSurahNumber !== null) {
        const range = getSurahPageRange(reachSurahNumber);
        page = startDirection === 'up_from_nas' ? range.startPage : range.endPage;
      } else {
        const cleaned = reachPageInput.replace(/[٠-٩]/g, (d) =>
          String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))
        );
        const parsed = Number(cleaned);
        if (Number.isInteger(parsed) && parsed >= 1 && parsed <= TOTAL_QURAN_PAGES) {
          page = parsed;
        }
      }
      if (page === null) return;
    }

    const resolvedDir: HifzDirection =
      startMode === 'baqarah'
        ? 'down_from_fatiha'
        : startMode === 'juz_amma'
        ? 'up_from_nas'
        : startDirection;

    onChangeStartPoint(startMode, resolvedDir, page);
    setStartSavedNotice(true);
    window.setTimeout(() => setStartSavedNotice(false), 2500);
  };

  const toggleScatteredSurah = (num: number) => {
    const next = state.scatteredSurahs.includes(num)
      ? state.scatteredSurahs.filter((s) => s !== num)
      : [...state.scatteredSurahs, num].sort((a, b) => a - b);
    onChangeScatteredSurahs(next);
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const res = await Notification.requestPermission();
      setNotifPerm(res);
    } catch {
      // Ignore permission errors
    }
  };

  const handleExportClick = () => {
    onExportCalendarICS();
    setIcsNotice(true);
    window.setTimeout(() => setIcsNotice(false), 3500);
  };

  return (
    <div className="space-y-5">
      {/* Transfer & Offline Backup Section */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            نقل التقدّم والنسخ الاحتياطي
          </h2>
          <p className="text-xs text-[#64726A] dark:text-[#9AA8A0] mt-0.5">
            جميع بياناتك محفوظة محليًا على جهازك وتعمل بدون إنترنت؛ انقلها لأي جهاز آخر عبر QR أو ملف احتياطي
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenTransfer('send')}
            className="min-h-[46px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-4 text-sm font-bold cursor-pointer whitespace-nowrap"
          >
            <QrCode className="h-4 w-4" />
            <span>نقل تقدّمي (QR)</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenTransfer('receive')}
            className="min-h-[46px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl border border-[#143A2E]/35 bg-[#FAF6EE] text-[#143A2E] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] dark:text-[#EFEAE0] px-4 text-sm font-bold cursor-pointer whitespace-nowrap"
          >
            <ScanLine className="h-4 w-4" />
            <span>استلام تقدّمي</span>
          </button>

          <button
            type="button"
            onClick={onDownloadBackup}
            className="min-h-[46px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl border border-[#B08D57]/40 px-4 text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>حفظ نسخة احتياطية في ملف</span>
          </button>
        </div>
      </section>

      {/* 20-Juz Pre-Ramadan Deadline Plan Controls */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Target className="h-5 w-5 text-[#B08D57] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                خطة الحفظ قبل رمضان ({toArabicDigits(state.targetPlan.targetJuzs)} جزءًا)
              </h2>
              <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                من بداية سورة البقرة (ص {toArabicDigits(state.targetPlan.startPage)}) إلى ص{' '}
                {toArabicDigits(state.targetPlan.endPage)} · آخر يوم{' '}
                {state.targetPlan.deadlineDate} · آخر{' '}
                {toArabicDigits(state.targetPlan.reviewOnlyDays)} أيام للمراجعة فقط
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onUpdateTargetPlan({ enabled: !state.targetPlan.enabled })}
            className={`min-h-[40px] rounded-xl px-4 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
              state.targetPlan.enabled
                ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                : 'border border-[#B08D57]/40 text-[#5E6D65] dark:text-[#A4B3AB]'
            }`}
          >
            {state.targetPlan.enabled ? 'مفعّلة (التوزيع التلقائي)' : 'خطة مرنة عادية'}
          </button>
        </div>

        {state.targetPlan.enabled && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#B08D57]/20">
            <div className="space-y-1">
              <label
                htmlFor="target-plan-juzs"
                className="block text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB]"
              >
                عدد الأجزاء المستهدفة
              </label>
              <input
                id="target-plan-juzs"
                type="number"
                min={1}
                max={30}
                value={state.targetPlan.targetJuzs}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isInteger(val) && val >= 1 && val <= 30) {
                    onUpdateTargetPlan({ targetJuzs: val });
                  }
                }}
                className="w-full min-h-[44px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-center text-sm font-bold tabular-nums text-[#1B2621] dark:text-[#EFEAE0]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="target-plan-deadline"
                className="block text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB]"
              >
                آخر يوم في الخطة
              </label>
              <input
                id="target-plan-deadline"
                type="date"
                value={state.targetPlan.deadlineDate}
                onChange={(e) => {
                  if (e.target.value) {
                    onUpdateTargetPlan({ deadlineDate: e.target.value });
                  }
                }}
                className="w-full min-h-[44px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-sm font-bold text-[#1B2621] dark:text-[#EFEAE0]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="target-plan-review-days"
                className="block text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB]"
              >
                أيام المراجعة فقط في النهاية
              </label>
              <input
                id="target-plan-review-days"
                type="number"
                min={0}
                max={30}
                value={state.targetPlan.reviewOnlyDays}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isInteger(val) && val >= 0 && val <= 30) {
                    onUpdateTargetPlan({ reviewOnlyDays: val });
                  }
                }}
                className="w-full min-h-[44px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-center text-sm font-bold tabular-nums text-[#1B2621] dark:text-[#EFEAE0]"
              />
            </div>
          </div>
        )}
      </section>

      {/* Main Plan Settings */}
      <form
        onSubmit={handleSave}
        className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-6"
      >
        <div>
          <h2 className="text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            إعدادات خطة الحفظ
          </h2>
          <p className="text-xs text-[#64726A] dark:text-[#9AA8A0] mt-0.5">
            تعديل المقدار اليومي، تقسيم المقاطع، وأوقات التسميع الثلاثة في أي وقت
          </p>
        </div>

        {/* Name */}
        <div className="space-y-2">
          <label
            htmlFor="hifz-settings-name"
            className="block text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]"
          >
            الاسم
          </label>
          <input
            id="hifz-settings-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[48px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-4 text-base font-semibold text-[#1B2621] dark:text-[#EFEAE0] focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E]"
          />
        </div>

        {/* Daily Memorization Amount */}
        <div className="space-y-2.5">
          <div className="text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            مقدار الحفظ اليومي
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DAILY_AMOUNT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDailyAmount(opt.value)}
                className={`min-h-[46px] rounded-xl border px-3 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  dailyAmount === opt.value
                    ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0D1613] dark:text-[#D5DDD8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Segments per Page (2, 3 default, 4) */}
        <div className="space-y-2.5">
          <div className="text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            تقسيم الوجه إلى مقاطع
          </div>
          <div className="grid grid-cols-3 gap-2">
            {([2, 3, 4] as HifzSegmentsPerPage[]).map((seg) => (
              <button
                key={seg}
                type="button"
                onClick={() => setSegmentsPerPage(seg)}
                className={`min-h-[46px] rounded-xl border px-3 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  segmentsPerPage === seg
                    ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0D1613] dark:text-[#D5DDD8]'
                }`}
              >
                {seg === 2 ? 'مقطعان' : `${toArabicDigits(seg)} مقاطع`}{' '}
                {seg === 3 ? '(افتراضي)' : ''}
              </button>
            ))}
          </div>
        </div>

        {/* Daily Review Amount */}
        <div className="space-y-2.5">
          <div className="text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            مقدار المراجعة البعيدة اليومي
          </div>
          <div className="grid grid-cols-3 gap-2">
            {REVIEW_AMOUNT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDailyReviewPages(opt.value)}
                className={`min-h-[46px] rounded-xl border px-3 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  dailyReviewPages === opt.value
                    ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0D1613] dark:text-[#D5DDD8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Rest Days */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-sm">
            <span className="font-bold text-[#143A2E] dark:text-[#EFEAE0]">أيام الحفظ والراحة</span>
            <span className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
              {toArabicDigits(7 - restDays.length)} أيام حفظ أسبوعيًا
            </span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
            {ARABIC_WEEKDAYS.map((day) => {
              const isRest = restDays.includes(day.dayIndex);
              return (
                <button
                  key={day.dayIndex}
                  type="button"
                  onClick={() => toggleRestDay(day.dayIndex)}
                  className={`min-h-[50px] flex flex-col items-center justify-center rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    isRest
                      ? 'border-[#B08D57]/35 bg-[#EFE8DA] text-[#6E7C75] dark:bg-[#0D1613] dark:text-[#8A9891]'
                      : 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                  }`}
                >
                  <span>{day.short}</span>
                  <span className="text-[10px] opacity-85">{isRest ? 'راحة' : 'حفظ'}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3x Daily Recitation Times (Morning + Dhuhr + Maghrib) */}
        <div className="space-y-4 pt-2 border-t border-[#B08D57]/20">
          <div className="flex items-center gap-2 text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            <Clock className="h-4 w-4 text-[#B08D57]" />
            <span>أوقات الحفظ وتسميع اليوم (٣ مرات)</span>
          </div>

          {/* 1) Morning Memorization */}
          <div className="space-y-1.5">
            <label
              htmlFor="hifz-settings-time"
              className="block text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB]"
            >
              ١. وقت جلسة الحفظ الأساسية
            </label>
            <input
              id="hifz-settings-time"
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="w-full sm:w-56 min-h-[46px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-4 text-base font-bold text-[#1B2621] dark:text-[#EFEAE0]"
            />
          </div>

          {/* 2) Dhuhr Review Time */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB]">
              ٢. وقت تسميع الظهر (حسب {city.nameAr}: {formatPrayerTimeArabic(todayPrayers.times.dhuhr)})
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDhuhrMode('adhan')}
                className={`min-h-[42px] rounded-xl border px-3.5 text-xs font-bold cursor-pointer ${
                  dhuhrMode === 'adhan'
                    ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0D1613] dark:text-[#D5DDD8]'
                }`}
              >
                وقت أذان الظهر تلقائيًا
              </button>
              <button
                type="button"
                onClick={() => setDhuhrMode('custom')}
                className={`min-h-[42px] rounded-xl border px-3.5 text-xs font-bold cursor-pointer ${
                  dhuhrMode === 'custom'
                    ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0D1613] dark:text-[#D5DDD8]'
                }`}
              >
                وقت مخصص
              </button>
              {dhuhrMode === 'custom' && (
                <input
                  type="time"
                  value={dhuhrTime}
                  onChange={(e) => setDhuhrTime(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-sm font-bold text-[#1B2621] dark:text-[#EFEAE0]"
                />
              )}
            </div>
          </div>

          {/* 3) Maghrib Review Time */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB]">
              ٣. وقت تسميع المغرب (حسب {city.nameAr}: {formatPrayerTimeArabic(todayPrayers.times.maghrib)})
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMaghribMode('adhan')}
                className={`min-h-[42px] rounded-xl border px-3.5 text-xs font-bold cursor-pointer ${
                  maghribMode === 'adhan'
                    ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0D1613] dark:text-[#D5DDD8]'
                }`}
              >
                وقت أذان المغرب تلقائيًا
              </button>
              <button
                type="button"
                onClick={() => setMaghribMode('custom')}
                className={`min-h-[42px] rounded-xl border px-3.5 text-xs font-bold cursor-pointer ${
                  maghribMode === 'custom'
                    ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0D1613] dark:text-[#D5DDD8]'
                }`}
              >
                وقت مخصص
              </button>
              {maghribMode === 'custom' && (
                <input
                  type="time"
                  value={maghribTime}
                  onChange={(e) => setMaghribTime(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-sm font-bold text-[#1B2621] dark:text-[#EFEAE0]"
                />
              )}
            </div>
          </div>

          {notifPerm === 'default' && (
            <button
              type="button"
              onClick={() => void handleRequestNotifications()}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-[#B08D57]/40 px-3.5 text-xs font-bold text-[#143A2E] dark:text-[#C9A96E] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <BellRing className="h-4 w-4" />
              <span>السماح بإشعارات المتصفح للتذكير بالورد</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#B08D57]/20">
          <button
            type="submit"
            className="min-h-[48px] flex items-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 text-sm sm:text-base font-bold hover:opacity-95 transition-opacity cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>حفظ التعديلات</span>
          </button>

          {savedNotice && (
            <span className="text-sm font-bold text-[#143A2E] dark:text-[#C9A96E]">
              ✓ تم حفظ التعديلات
            </span>
          )}
        </div>
      </form>

      {/* Calendar .ics Export Card */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              تنبيهات تقويم الجوال (٣٠ يومًا)
            </h3>
            <p className="text-xs text-[#64726A] dark:text-[#9AA8A0] leading-relaxed">
              ينشئ ملف تقويم (.ics) بأوقات الحفظ والظهر والمغرب لكل يوم حسب {city.nameAr} لتصلك التنبيهات حتى والتطبيق مغلق.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportClick}
            className="min-h-[46px] flex items-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-4 text-xs sm:text-sm font-bold hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            <CalendarPlus className="h-4 w-4" />
            <span>
              {needsCalendarRenewal
                ? 'تجديد التنبيهات لـ٣٠ يومًا قادمة'
                : 'أضف التنبيهات لتقويم جوالي'}
            </span>
          </button>
        </div>

        {icsNotice && (
          <p className="text-xs font-bold text-[#143A2E] dark:text-[#8CD6B1]">
            ✓ تم إنشاء ملف التقويم — افتحه لإضافة تنبيهات ٣٠ يومًا إلى تقويم جوالك
          </p>
        )}
      </section>

      {/* Change Starting Point Section */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Compass className="h-5 w-5 text-[#B08D57]" />
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              تغيير نقطة البداية
            </h3>
            <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
              النقطة الحالية: صفحة {toArabicDigits(state.cursorPage)} ·{' '}
              {profile.direction === 'up_from_nas' ? 'صعودًا نحو البقرة' : 'نزولًا نحو الناس'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              { id: 'baqarah', label: 'من البداية: سورة البقرة' },
              { id: 'juz_amma', label: 'من جزء عمّ صعودًا' },
              { id: 'continue', label: 'تحديد سورة أو صفحة' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStartMode(opt.id)}
              className={`min-h-[46px] rounded-xl border px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                startMode === opt.id
                  ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                  : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0D1613] dark:text-[#D5DDD8]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {startMode === 'continue' && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStartDirection('down_from_fatiha')}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                  startDirection === 'down_from_fatiha'
                    ? 'border-[#143A2E] bg-[#143A2E]/12 text-[#143A2E] dark:border-[#C9A96E] dark:bg-[#C9A96E]/20 dark:text-[#EFEAE0]'
                    : 'border-[#B08D57]/25 text-[#5E6D65] dark:text-[#9AA8A0]'
                }`}
              >
                نزولًا نحو الناس
              </button>
              <button
                type="button"
                onClick={() => setStartDirection('up_from_nas')}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                  startDirection === 'up_from_nas'
                    ? 'border-[#143A2E] bg-[#143A2E]/12 text-[#143A2E] dark:border-[#C9A96E] dark:bg-[#C9A96E]/20 dark:text-[#EFEAE0]'
                    : 'border-[#B08D57]/25 text-[#5E6D65] dark:text-[#9AA8A0]'
                }`}
              >
                صعودًا نحو البقرة
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#EFE8DA] dark:bg-[#0D1613] p-1">
              <button
                type="button"
                onClick={() => setReachMode('page')}
                className={`min-h-[40px] rounded-lg text-xs font-bold cursor-pointer ${
                  reachMode === 'page'
                    ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'text-[#4C5B53] dark:text-[#A4B3AB]'
                }`}
              >
                برقم الصفحة
              </button>
              <button
                type="button"
                onClick={() => setReachMode('surah')}
                className={`min-h-[40px] rounded-lg text-xs font-bold cursor-pointer ${
                  reachMode === 'surah'
                    ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'text-[#4C5B53] dark:text-[#A4B3AB]'
                }`}
              >
                باسم السورة
              </button>
            </div>

            {reachMode === 'page' ? (
              <input
                type="number"
                min={1}
                max={TOTAL_QURAN_PAGES}
                inputMode="numeric"
                value={reachPageInput}
                onChange={(e) => setReachPageInput(e.target.value)}
                placeholder="آخر صفحة حفظتها (١ - ٦٠٤)"
                className="w-full min-h-[48px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-4 text-center text-base font-bold tabular-nums text-[#1B2621] dark:text-[#EFEAE0]"
              />
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#738079]" />
                  <input
                    type="text"
                    value={reachSurahSearch}
                    onChange={(e) => setReachSurahSearch(e.target.value)}
                    placeholder="ابحث باسم السورة..."
                    className="w-full min-h-[42px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] pr-9 pl-3 text-sm text-[#1B2621] dark:text-[#EFEAE0]"
                  />
                </div>
                <div className="max-h-[160px] overflow-y-auto divide-y divide-[#B08D57]/15 rounded-xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613]">
                  {filteredReachSurahs.map((s) => (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() => setReachSurahNumber(s.number)}
                      className={`flex w-full min-h-[42px] items-center justify-between px-3 py-1.5 text-right text-sm cursor-pointer ${
                        reachSurahNumber === s.number
                          ? 'bg-[#143A2E]/12 dark:bg-[#C9A96E]/20 font-bold'
                          : ''
                      }`}
                    >
                      <span className="text-[#1B2621] dark:text-[#EFEAE0]">
                        {toArabicDigits(s.number)}. {s.name}
                      </span>
                      <span className="text-xs text-[#8A6D3B] dark:text-[#C9A96E] tabular-nums">
                        ص {toArabicDigits(getSurahPageRange(s.number).startPage)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleApplyStartPoint}
            className="min-h-[44px] rounded-xl border border-[#143A2E]/40 bg-[#FAF6EE] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] px-5 text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] hover:bg-[#EFE8DA] dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            تحديث نقطة البداية
          </button>
          {startSavedNotice && (
            <span className="text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E]">
              ✓ تم تحديث نقطة البداية
            </span>
          )}
        </div>
      </section>

      {/* Scattered Surahs Manager */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              السور المحفوظة المتفرقة ({toArabicDigits(state.scatteredSurahs.length)})
            </h3>
            <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
              تُدرج في المراجعة البعيدة فقط، وتُعرض كمراجعة سريعة عند وصول الحفظ إليها
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowScatteredEditor((v) => !v)}
            className="min-h-[42px] rounded-xl border border-[#B08D57]/35 px-3.5 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer"
          >
            {showScatteredEditor ? 'إخفاء القائمة' : 'تعديل السور المتفرقة'}
          </button>
        </div>

        {showScatteredEditor && (
          <div className="space-y-2.5 pt-1">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#738079]" />
              <input
                type="text"
                value={scatteredSearch}
                onChange={(e) => setScatteredSearch(e.target.value)}
                placeholder="ابحث باسم السورة..."
                className="w-full min-h-[42px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] pr-9 pl-3 text-sm text-[#1B2621] dark:text-[#EFEAE0]"
              />
            </div>
            <div className="max-h-[190px] overflow-y-auto divide-y divide-[#B08D57]/15 rounded-xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613]">
              {filteredScatteredSurahs.map((s) => {
                const checked = state.scatteredSurahs.includes(s.number);
                return (
                  <button
                    key={s.number}
                    type="button"
                    onClick={() => toggleScatteredSurah(s.number)}
                    className={`flex w-full min-h-[44px] items-center justify-between px-3.5 py-2 text-right cursor-pointer ${
                      checked ? 'bg-[#143A2E]/10 dark:bg-[#C9A96E]/15' : ''
                    }`}
                  >
                    <span className="text-sm font-bold text-[#1B2621] dark:text-[#EFEAE0]">
                      {toArabicDigits(s.number)}. {s.name}
                    </span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                        checked
                          ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                          : 'border-[#B08D57]/45'
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Reset Plan */}
      <section className="rounded-3xl border border-[#9E1B32]/25 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#9E1B32] dark:text-[#F28B82]">
              إعادة ضبط الخطة من جديد
            </h3>
            <p className="text-xs text-[#64726A] dark:text-[#9AA8A0] mt-0.5">
              يمسح الخطة الحالية وسجل المتابعة لتبدأ التسجيل من البداية
            </p>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[44px] flex items-center gap-1.5 rounded-xl border border-[#9E1B32]/40 px-4 text-sm font-bold text-[#9E1B32] dark:text-[#F28B82] hover:bg-[#9E1B32]/8 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>إعادة ضبط الخطة</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onResetPlan}
                className="min-h-[44px] rounded-xl bg-[#9E1B32] text-white px-4 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                نعم، أعد الضبط
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] rounded-xl border border-[#B08D57]/35 px-4 text-xs sm:text-sm font-bold text-[#4C5B53] dark:text-[#C5D1CA] cursor-pointer whitespace-nowrap"
              >
                إلغاء
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
