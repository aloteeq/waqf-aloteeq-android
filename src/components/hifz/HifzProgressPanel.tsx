import React, { useMemo, useState } from 'react';
import { AlertCircle, Calendar, ChevronLeft, ChevronRight, Flame, Mic, RotateCcw } from 'lucide-react';
import type { HifzDailyAmount, HifzState } from '../../types';
import {
  ARABIC_WEEKDAYS,
  computeHifzStats,
  computeTargetPlanStatus,
  formatLocalDateKey,
  isDayLogActive,
  TOTAL_QURAN_PAGES,
} from '../../services/hifzService';
import { toArabicDigits } from '../../utils/arabic';
import { formatExpectedDateArabic, HifzLevelReportCard } from './HifzLevelReportCard';

interface HifzProgressPanelProps {
  state: HifzState;
  onPracticeWeakAyahs: () => void;
  onOpenPageInMushaf: (page: number, ayahNumbers: number[], label: string) => void;
  onAcceptSuggestion: (newAmount: HifzDailyAmount, periodIndex: number) => void;
  onKeepCurrentPlan: (periodIndex: number) => void;
}

function formatArabicMonthYear(year: number, monthIndex: number): string {
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      month: 'long',
      year: 'numeric',
      calendar: 'gregory',
    }).format(new Date(year, monthIndex, 1));
  } catch {
    return `${toArabicDigits(monthIndex + 1)} / ${toArabicDigits(year)}`;
  }
}

export const HifzProgressPanel: React.FC<HifzProgressPanelProps> = ({
  state,
  onPracticeWeakAyahs,
  onOpenPageInMushaf,
  onAcceptSuggestion,
  onKeepCurrentPlan,
}) => {
  const today = useMemo(() => new Date(), []);
  const todayKey = formatLocalDateKey(today);
  const [calYear, setCalYear] = useState<number>(today.getFullYear());
  const [calMonth, setCalMonth] = useState<number>(today.getMonth());

  const stats = useMemo(() => computeHifzStats(state, today), [state, today]);
  const targetStatus = useMemo(() => computeTargetPlanStatus(state, today), [state, today]);
  const restSet = useMemo(() => new Set(state.profile?.restDays ?? []), [state.profile]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const startCol = (firstDay.getDay() + 1) % 7;

    const cells: Array<{
      dateKey: string;
      dayNum: number;
      completed: boolean;
      isRest: boolean;
      isToday: boolean;
    } | null> = [];

    for (let i = 0; i < startCol; i++) cells.push(null);

    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(calYear, calMonth, day);
      const key = formatLocalDateKey(d);
      const log = state.dayLogs[key];
      const completed = isDayLogActive(log);
      cells.push({
        dateKey: key,
        dayNum: day,
        completed,
        isRest: restSet.has(d.getDay()),
        isToday: key === todayKey,
      });
    }

    return cells;
  }, [calYear, calMonth, state.dayLogs, restSet, todayKey]);

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const pagesDisplay = Number.isInteger(stats.memorizedPages)
    ? toArabicDigits(stats.memorizedPages)
    : `${toArabicDigits(Math.floor(stats.memorizedPages))}٫٥`;

  return (
    <div className="space-y-5">
      {/* 20-Juz Pre-Ramadan Plan Progress Card (Memorized Pages & Remaining Days) */}
      {targetStatus.enabled && (
        <section className="rounded-3xl border border-[#C9A96E]/45 bg-[#143A2E] text-[#FAF6EE] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[#E8CE97]">
                خطة حفظ {toArabicDigits(targetStatus.targetJuzs)} جزءًا قبل رمضان (صفحات{' '}
                {toArabicDigits(targetStatus.startPage)} – {toArabicDigits(targetStatus.endPage)})
              </div>
              <h2 className="text-lg sm:text-xl font-bold mt-0.5">
                تقدّم خطة ما قبل رمضان
              </h2>
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-[#E8CE97] tabular-nums">
              {toArabicDigits(targetStatus.percent)}٪
            </div>
          </div>

          <div className="h-3 w-full overflow-hidden rounded-full bg-black/25">
            <div
              className="h-full rounded-full bg-[#C9A96E] transition-all duration-500"
              style={{
                width: `${Math.max(
                  targetStatus.memorizedTargetPagesCount > 0 ? 2 : 0,
                  targetStatus.percent
                )}%`,
              }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-white/10 p-3.5 space-y-0.5">
              <div className="text-xs text-[#D5E1DA]">الصفحات المحفوظة</div>
              <div className="text-lg sm:text-xl font-bold tabular-nums">
                {toArabicDigits(targetStatus.memorizedTargetPagesCount)} /{' '}
                {toArabicDigits(targetStatus.totalTargetPages)}
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 p-3.5 space-y-0.5">
              <div className="text-xs text-[#D5E1DA]">الصفحات المتبقية</div>
              <div className="text-lg sm:text-xl font-bold tabular-nums">
                {toArabicDigits(targetStatus.remainingTargetPages.length)} صفحة
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 p-3.5 space-y-0.5">
              <div className="text-xs text-[#D5E1DA]">الأيام المتبقية حتى ٧ فبراير</div>
              <div className="text-lg sm:text-xl font-bold text-[#E8CE97] tabular-nums">
                {toArabicDigits(targetStatus.totalDaysRemaining)} يوم
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 p-3.5 space-y-0.5">
              <div className="text-xs text-[#D5E1DA]">
                {targetStatus.isReviewOnlyWeek ? 'المرحلة الحالية' : 'المعدل اليومي المطلوب'}
              </div>
              <div className="text-base sm:text-lg font-bold tabular-nums">
                {targetStatus.isReviewOnlyWeek
                  ? 'مراجعة فقط'
                  : `${toArabicDigits(targetStatus.dynamicDailyNewPages)} صفحة / يوم`}
              </div>
            </div>
          </div>

          <p className="text-xs text-[#D5E1DA] leading-relaxed">
            {targetStatus.isCompleted
              ? 'أتممت حفظ الـ٢٠ جزءًا بحمد الله — ركّز على التثبيت والمراجعة الشاملة.'
              : targetStatus.isReviewOnlyWeek
              ? `أنت في آخر ${toArabicDigits(targetStatus.reviewOnlyDays)} أيام للمراجعة فقط قبل رمضان.`
              : `أيام الحفظ المتبقية: ${toArabicDigits(
                  targetStatus.memorizationDaysRemaining
                )} يومًا، يليها آخر ${toArabicDigits(
                  targetStatus.reviewOnlyDays
                )} أيام مخصصة للمراجعة فقط.`}
          </p>
        </section>
      )}

      {/* Main Progress Summary Card */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              تقدّمك في حفظ كتاب الله
            </h2>
            <p className="text-xs sm:text-sm text-[#64726A] dark:text-[#9AA8A0] mt-0.5 tabular-nums">
              {toArabicDigits(stats.memorizedJuzs)} جزء · {pagesDisplay} من{' '}
              {toArabicDigits(TOTAL_QURAN_PAGES)} صفحة
            </p>
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
            {toArabicDigits(stats.percent)}٪
          </div>
        </div>

        <div className="h-3 w-full overflow-hidden rounded-full bg-[#EFE8DA] dark:bg-[#0D1613]">
          <div
            className="h-full rounded-full bg-[#143A2E] dark:bg-[#C9A96E] transition-all duration-500"
            style={{ width: `${Math.max(stats.memorizedPages > 0 ? 2 : 0, stats.percent)}%` }}
          />
        </div>

        {/* Key Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#64726A] dark:text-[#9AA8A0]">
              <Flame className="h-4 w-4 text-[#B08D57]" />
              <span>أيام الالتزام المتتالية</span>
            </div>
            <div className="text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0] tabular-nums">
              {toArabicDigits(stats.streakDays)}{' '}
              <span className="text-sm font-semibold text-[#64726A] dark:text-[#9AA8A0]">
                {stats.streakDays === 1
                  ? 'يوم'
                  : stats.streakDays === 2
                  ? 'يومان'
                  : stats.streakDays <= 10
                  ? 'أيام'
                  : 'يومًا'}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 space-y-1">
            <div className="text-xs font-semibold text-[#64726A] dark:text-[#9AA8A0]">
              إجمالي أيام الإنجاز
            </div>
            <div className="text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0] tabular-nums">
              {toArabicDigits(stats.completedDaysCount)}{' '}
              <span className="text-sm font-semibold text-[#64726A] dark:text-[#9AA8A0]">
                يوم
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#64726A] dark:text-[#9AA8A0]">
              <Calendar className="h-4 w-4 text-[#B08D57]" />
              <span>التاريخ المتوقع لختم الحفظ</span>
            </div>
            <div className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#C9A96E] leading-snug">
              {stats.remainingPages === 0
                ? 'تم ختم القرآن بحمد الله'
                : stats.expectedCompletionDate
                ? formatExpectedDateArabic(stats.expectedCompletionDate)
                : '—'}
            </div>
            {stats.remainingPages > 0 && (
              <div className="text-[11px] text-[#7A6A4C] dark:text-[#B9AA8B]">
                {stats.isPreliminaryEstimate
                  ? 'تقدير مبدئي يتحدد بدقة بعد أسبوعين'
                  : 'محسوب بمعدلك الفعلي ويتحدّث كل أسبوعين'}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Level Assessment Report (Preliminary before 14 days / Full Report every 14 days) */}
      {state.profile && (
        <HifzLevelReportCard
          studentName={state.profile.name}
          assessment={stats.assessment}
          currentDailyAmount={state.profile.dailyAmount}
          remainingPages={stats.remainingPages}
          onAcceptSuggestion={onAcceptSuggestion}
          onKeepCurrentPlan={onKeepCurrentPlan}
        />
      )}

      {/* Monthly Completion Calendar */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            تقويم الإنجاز الشهري
          </h3>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="الشهر السابق"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#B08D57]/30 text-[#143A2E] dark:text-[#EFEAE0] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="min-w-[120px] text-center text-sm font-bold text-[#143A2E] dark:text-[#C9A96E]">
              {formatArabicMonthYear(calYear, calMonth)}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="الشهر التالي"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#B08D57]/30 text-[#143A2E] dark:text-[#EFEAE0] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-[#64726A] dark:text-[#9AA8A0]">
          {ARABIC_WEEKDAYS.map((w) => (
            <div key={w.dayIndex} className="py-1">
              {w.short}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="h-10 sm:h-11" />;
            }
            return (
              <div
                key={cell.dateKey}
                title={
                  cell.completed
                    ? 'يوم إنجاز'
                    : cell.isRest
                    ? 'يوم راحة'
                    : undefined
                }
                className={`h-10 sm:h-11 flex items-center justify-center rounded-xl text-sm font-bold tabular-nums transition-colors ${
                  cell.completed
                    ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : cell.isRest
                    ? 'bg-[#EFE8DA]/75 text-[#8A968F] dark:bg-[#0D1613]/60 dark:text-[#66756D]'
                    : 'bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0F1B16] dark:text-[#C5D1CA]'
                } ${
                  cell.isToday
                    ? 'ring-2 ring-[#B08D57] dark:ring-[#E8CE97] ring-offset-1 ring-offset-[#FDFBF5] dark:ring-offset-[#13201B]'
                    : ''
                }`}
              >
                {toArabicDigits(cell.dayNum)}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#B08D57]/15 text-xs text-[#64726A] dark:text-[#9AA8A0]">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#143A2E] dark:bg-[#C9A96E]" aria-hidden="true" />
            <span>يوم إنجاز</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="h-3 w-3 rounded bg-[#EFE8DA] dark:bg-[#0D1613] border border-[#B08D57]/30"
              aria-hidden="true"
            />
            <span>يوم راحة</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border-2 border-[#B08D57]" aria-hidden="true" />
            <span>اليوم</span>
          </span>
        </div>
      </section>

      {/* High-Error Pages from Microphone Recitation (Auto-Boosted in Review) */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <Mic className="h-5 w-5 text-[#B08D57] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              الصفحات كثيرة الخطأ في التسميع بالميكروفون
            </h3>
            <p className="text-xs text-[#64726A] dark:text-[#9AA8A0] mt-0.5">
              تُحفظ نتائج تسميعك تلقائيًا وتُزاد هذه الصفحات في المراجعة القريبة والقديمة حتى تُسمّع صحيحة مرتين متتاليتين
            </p>
          </div>
        </div>

        {targetStatus.highErrorPages.length === 0 ? (
          <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
            لا توجد صفحات كثيرة الخطأ حاليًا — استمر على هذا الإتقان بارك الله فيك.
          </p>
        ) : (
          <div className="divide-y divide-[#B08D57]/15">
            {targetStatus.highErrorPages.map((item) => (
              <div
                key={item.page}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-[#1B2621] dark:text-[#EFEAE0]">
                    <AlertCircle className="h-4 w-4 text-[#9E1B32] dark:text-[#F28B82] shrink-0" />
                    <span>صفحة {toArabicDigits(item.page)}</span>
                  </div>
                  <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
                    إجمالي الأخطاء: {toArabicDigits(item.totalErrors)} · المحاولات:{' '}
                    {toArabicDigits(item.attempts)} · مضافة لتكثيف المراجعة
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onOpenPageInMushaf(
                      item.page,
                      [],
                      `مراجعة مكثّفة · صفحة ${toArabicDigits(item.page)}`
                    )
                  }
                  className="min-h-[40px] rounded-xl border border-[#B08D57]/35 px-3 text-xs font-bold text-[#143A2E] dark:text-[#C9A96E] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  افتح في المصحف
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Weak Ayahs Queue */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              الآيات التي تحتاج تثبيتًا
            </h3>
            <p className="text-xs text-[#64726A] dark:text-[#9AA8A0] mt-0.5">
              تُعاد تلقائيًا في المراجعة حتى تُقرأ صحيحة مرتين متتاليتين
            </p>
          </div>

          {state.weakAyahs.length > 0 && (
            <button
              type="button"
              onClick={onPracticeWeakAyahs}
              className="min-h-[44px] flex items-center gap-1.5 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-4 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>سمّع هذه الآيات ({toArabicDigits(state.weakAyahs.length)})</span>
            </button>
          )}
        </div>

        {state.weakAyahs.length === 0 ? (
          <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
            لا توجد آيات متعثرة حاليًا — بارك الله في تثبيتك.
          </p>
        ) : (
          <div className="divide-y divide-[#B08D57]/15">
            {state.weakAyahs.map((item) => (
              <div
                key={item.ayahNumber}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#1B2621] dark:text-[#EFEAE0] truncate">
                    {item.surahName} · الآية {toArabicDigits(item.numberInSurah)}
                  </div>
                  <div className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                    صفحة {toArabicDigits(item.page)} · متبقي{' '}
                    {toArabicDigits(Math.max(1, 2 - item.consecutiveCorrect))} قراءة صحيحة للتثبيت
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onOpenPageInMushaf(
                      item.page,
                      [item.ayahNumber],
                      `تثبيت ${item.surahName} · الآية ${toArabicDigits(item.numberInSurah)}`
                    )
                  }
                  className="min-h-[40px] rounded-xl border border-[#B08D57]/35 px-3 text-xs font-bold text-[#143A2E] dark:text-[#C9A96E] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  افتح في المصحف
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
