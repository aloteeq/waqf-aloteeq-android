import React from 'react';
import { Award, Calendar, Check, TrendingUp } from 'lucide-react';
import type { HifzDailyAmount } from '../../types';
import {
  LEVEL_REPORT_INTERVAL_DAYS,
  type HifzLevelAssessment,
} from '../../services/hifzService';
import { toArabicDigits } from '../../utils/arabic';

interface HifzLevelReportCardProps {
  studentName: string;
  assessment: HifzLevelAssessment;
  currentDailyAmount: HifzDailyAmount;
  remainingPages: number;
  onAcceptSuggestion: (newAmount: HifzDailyAmount, periodIndex: number) => void;
  onKeepCurrentPlan: (periodIndex: number) => void;
  compactBanner?: boolean;
}

export function formatExpectedDateArabic(date: Date): string {
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      calendar: 'gregory',
    }).format(date);
  } catch {
    return date.toLocaleDateString('ar');
  }
}

function formatArabicDecimal(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const intPart = Math.floor(rounded);
  const decPart = Math.round((rounded - intPart) * 10);
  if (decPart === 0) return toArabicDigits(intPart);
  return `${toArabicDigits(intPart)}٫${toArabicDigits(decPart)}`;
}

export const HifzLevelReportCard: React.FC<HifzLevelReportCardProps> = ({
  studentName,
  assessment,
  currentDailyAmount,
  remainingPages,
  onAcceptSuggestion,
  onKeepCurrentPlan,
  compactBanner = false,
}) => {
  const {
    memorizationDaysCount,
    currentPeriodIndex,
    daysUntilNextReport,
    isReportReady,
    actualDailyPagesRate,
    masteryPercent,
    totalWrongCount,
    totalHarakaAlertsCount,
    totalRetriesCount,
    levelLabelAr,
    suggestionKind,
    suggestedAmount,
    suggestionMessage,
    expectedCompletionDate,
  } = assessment;

  if (!isReportReady) {
    const progressPct = Math.min(
      100,
      Math.round((memorizationDaysCount / LEVEL_REPORT_INTERVAL_DAYS) * 100)
    );
    return (
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
              <TrendingUp className="h-4 w-4" />
              <span>قياس المستوى التلقائي</span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              تقرير المستوى الأول بعد {toArabicDigits(LEVEL_REPORT_INTERVAL_DAYS)} يوم حفظ
            </h3>
          </div>
          <span className="text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
            {toArabicDigits(memorizationDaysCount)} / {toArabicDigits(LEVEL_REPORT_INTERVAL_DAYS)} يوم
          </span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE8DA] dark:bg-[#0D1613]">
          <div
            className="h-full rounded-full bg-[#143A2E] dark:bg-[#C9A96E] transition-all duration-300"
            style={{ width: `${Math.max(memorizationDaysCount > 0 ? 5 : 0, progressPct)}%` }}
          />
        </div>

        <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB] leading-relaxed">
          نسجّل يوميًا مقدارك المُنجز والأخطاء وتنبيهات التشكيل ومرات الإعادة. بعد إتمام{' '}
          {toArabicDigits(daysUntilNextReport)}{' '}
          {daysUntilNextReport === 1
            ? 'يوم'
            : daysUntilNextReport === 2
            ? 'يومين'
            : daysUntilNextReport <= 10
            ? 'أيام'
            : 'يومًا'}{' '}
          من الحفظ، سنعرض لك تقرير مستواك ومعدلك الفعلي ونقترح تعديل الورد إن لزم.
        </p>

        <div className="pt-2 border-t border-[#B08D57]/15 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <span className="flex items-center gap-1.5 font-semibold text-[#64726A] dark:text-[#9AA8A0]">
            <Calendar className="h-4 w-4 text-[#B08D57]" />
            <span>الختم المتوقع:</span>
            <strong className="text-[#143A2E] dark:text-[#EFEAE0]">
              {remainingPages === 0
                ? 'تم ختم القرآن بحمد الله'
                : expectedCompletionDate
                ? formatExpectedDateArabic(expectedCompletionDate)
                : '—'}
            </strong>
          </span>
          <span className="text-xs font-semibold text-[#8A6D3B] dark:text-[#C9A96E]">
            تقدير مبدئي يتحدد بدقة بعد أسبوعين
          </span>
        </div>
      </section>
    );
  }

  const hasActionableChange =
    suggestionKind !== 'maintain' && suggestedAmount !== currentDailyAmount;

  return (
    <section
      className={`rounded-3xl border p-5 sm:p-6 space-y-5 ${
        compactBanner
          ? 'border-[#C9A96E]/60 bg-[#F9F3E4] dark:border-[#C9A96E]/45 dark:bg-[#162720]'
          : 'border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
            <Award className="h-4 w-4" />
            <span>
              تقرير المستوى · التقييم رقم {toArabicDigits(currentPeriodIndex)} (كل أسبوعين)
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            مستواك الحالي يا {studentName}: {levelLabelAr}
          </h3>
        </div>

        <span className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
          التقرير القادم بعد {toArabicDigits(daysUntilNextReport)} يوم حفظ
        </span>
      </div>

      {/* 3 Primary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 space-y-1">
          <div className="text-xs font-semibold text-[#64726A] dark:text-[#9AA8A0]">
            معدل حفظك الفعلي يوميًا
          </div>
          <div className="text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0] tabular-nums">
            {formatArabicDecimal(actualDailyPagesRate)}{' '}
            <span className="text-sm font-semibold text-[#64726A] dark:text-[#9AA8A0]">
              وجه / يوم
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 space-y-1">
          <div className="text-xs font-semibold text-[#64726A] dark:text-[#9AA8A0]">
            نسبة الإتقان في التسميع
          </div>
          <div className="text-2xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
            {toArabicDigits(masteryPercent)}٪
          </div>
        </div>

        <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 space-y-1">
          <div className="text-xs font-semibold text-[#64726A] dark:text-[#9AA8A0]">
            تقدير مستواك
          </div>
          <div className="text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            {levelLabelAr}
          </div>
        </div>
      </div>

      {/* Detailed Recitation Breakdown (Errors, Haraka Alerts, Retries) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
        <span>الأخطاء: {toArabicDigits(totalWrongCount)}</span>
        <span aria-hidden="true">·</span>
        <span>تنبيهات التشكيل: {toArabicDigits(totalHarakaAlertsCount)}</span>
        <span aria-hidden="true">·</span>
        <span>مرات الإعادة: {toArabicDigits(totalRetriesCount)}</span>
      </div>

      {/* Expected Completion Date based on ACTUAL rate */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm pt-1 border-t border-[#B08D57]/15">
        <span className="flex items-center gap-1.5 text-[#5E6D65] dark:text-[#A4B3AB]">
          <Calendar className="h-4 w-4 text-[#B08D57]" />
          <span>التاريخ المتوقع لختم القرآن بمعدلك الفعلي:</span>
        </span>
        <strong className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#C9A96E]">
          {remainingPages === 0
            ? 'تم ختم القرآن بحمد الله'
            : expectedCompletionDate
            ? formatExpectedDateArabic(expectedCompletionDate)
            : '—'}
        </strong>
      </div>

      {/* Suggestion + User Decision */}
      <div className="rounded-2xl border border-[#143A2E]/20 bg-[#FAF6EE] dark:border-[#C9A96E]/25 dark:bg-[#0F1B16] p-4 space-y-3">
        <p className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0] leading-relaxed">
          {suggestionMessage}
        </p>

        {hasActionableChange ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onAcceptSuggestion(suggestedAmount, currentPeriodIndex)}
              className="min-h-[44px] flex items-center gap-1.5 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm font-bold hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Check className="h-4 w-4" />
              <span>
                {suggestionKind === 'increase' ? 'موافق، زِد الورد' : 'موافق، خفّف الورد'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onKeepCurrentPlan(currentPeriodIndex)}
              className="min-h-[44px] rounded-xl border border-[#B08D57]/35 px-4 text-xs sm:text-sm font-bold text-[#5E6D65] dark:text-[#A4B3AB] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap"
            >
              أبقِ المقدار كما هو
            </button>
          </div>
        ) : compactBanner ? (
          <button
            type="button"
            onClick={() => onKeepCurrentPlan(currentPeriodIndex)}
            className="min-h-[42px] rounded-xl border border-[#B08D57]/35 px-4 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            حسنًا، اطلعت على التقرير
          </button>
        ) : null}
      </div>
    </section>
  );
};
