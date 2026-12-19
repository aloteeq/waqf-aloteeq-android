import React, { useMemo, useState } from 'react';
import { BellRing, BookOpen, Check, Clock, Settings2 } from 'lucide-react';
import type { AlertablePrayerKey, CityLocation, KhatmahState } from '../../types';
import {
  computeTodayKhatmahWird,
  formatLocalDateKey,
  TOTAL_QURAN_PAGES,
} from '../../services/hifzService';
import { calculatePrayerTimes, PRAYER_LABELS } from '../../services/prayerService';
import { formatPrayerTimeArabic, toArabicDigits } from '../../utils/arabic';

interface KhatmahWirdCardProps {
  khatmah: KhatmahState;
  city: CityLocation;
  onUpdate: (patch: Partial<KhatmahState>) => void;
  onCompleteToday: () => void;
  onReadNow: (page: number, label: string) => void;
}

const DURATION_PRESETS = [
  { days: 15, label: '١٥ يومًا' },
  { days: 30, label: '٣٠ يومًا (شهر)' },
  { days: 45, label: '٤٥ يومًا' },
  { days: 60, label: '٦٠ يومًا' },
  { days: 90, label: '٩٠ يومًا' },
];

const PRAYER_OPTIONS: AlertablePrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const AFTER_MINUTES_OPTIONS = [10, 15, 20, 30];

export const KhatmahWirdCard: React.FC<KhatmahWirdCardProps> = ({
  khatmah,
  city,
  onUpdate,
  onCompleteToday,
  onReadNow,
}) => {
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [customDaysInput, setCustomDaysInput] = useState<string>(String(khatmah.durationDays));
  const [customPageInput, setCustomPageInput] = useState<string>(String(khatmah.currentPage));

  const todayKey = formatLocalDateKey();
  const plan = useMemo(() => computeTodayKhatmahWird(khatmah, todayKey), [khatmah, todayKey]);

  const reminderTimeDate = useMemo(() => {
    const computed = calculatePrayerTimes(city.lat, city.lng, new Date());
    const base = computed.times[khatmah.reminderPrayer];
    return new Date(base.getTime() + (khatmah.reminderAfterMinutes || 15) * 60 * 1000);
  }, [city.lat, city.lng, khatmah.reminderPrayer, khatmah.reminderAfterMinutes]);

  const handleApplyCustomDays = () => {
    const cleaned = customDaysInput.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    const parsed = Number(cleaned);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 365) {
      onUpdate({ durationDays: parsed });
    }
  };

  const handleApplyCustomPage = () => {
    const cleaned = customPageInput.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    const parsed = Number(cleaned);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= TOTAL_QURAN_PAGES) {
      onUpdate({ currentPage: parsed });
    }
  };

  const pagesWord =
    plan.pagesCount === 1
      ? 'صفحة واحدة'
      : plan.pagesCount === 2
      ? 'صفحتان'
      : plan.pagesCount <= 10
      ? `${toArabicDigits(plan.pagesCount)} صفحات`
      : `${toArabicDigits(plan.pagesCount)} صفحة`;

  return (
    <div className="space-y-4">
      {/* Main Today's Khatmah Wird Card */}
      <section className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
              الورد اليومي للختمة · مدة الختمة {toArabicDigits(khatmah.durationDays)} يومًا
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              ورد اليوم
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#B08D57]/35 px-3 text-xs font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
          >
            <Settings2 className="h-4 w-4" />
            <span>{showSettings ? 'إخفاء الإعدادات' : 'مدة الختمة والتذكير'}</span>
          </button>
        </div>

        {/* Today's Page Range */}
        <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 sm:p-5 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-lg sm:text-xl font-bold text-[#143A2E] dark:text-[#EFEAE0] tabular-nums">
              من صفحة {toArabicDigits(plan.fromPage)} إلى صفحة {toArabicDigits(plan.toPage)}
            </div>
            <div className="text-xs sm:text-sm font-bold text-[#8A6D3B] dark:text-[#C9A96E] tabular-nums">
              {pagesWord} · {plan.juzLabel}
            </div>
          </div>

          <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
            مكان التوقف الحالي: صفحة {toArabicDigits(khatmah.currentPage)} من{' '}
            {toArabicDigits(TOTAL_QURAN_PAGES)} ({toArabicDigits(plan.percent)}٪)
            {plan.estimatedDaysRemaining > 0
              ? ` · متبقي تقريبًا ${toArabicDigits(plan.estimatedDaysRemaining)} يوم للختم`
              : ''}
            {khatmah.completedKhatmahs > 0
              ? ` · الختمات المكتملة: ${toArabicDigits(khatmah.completedKhatmahs)}`
              : ''}
          </div>

          {/* Progress Bar */}
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFE8DA] dark:bg-[#192822] pt-0">
            <div
              className="h-full rounded-full bg-[#143A2E] dark:bg-[#C9A96E] transition-all duration-300"
              style={{ width: `${Math.max(plan.pagesReadCount > 0 ? 2 : 0, plan.percent)}%` }}
            />
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              onReadNow(
                plan.fromPage,
                `الورد اليومي: من صفحة ${toArabicDigits(plan.fromPage)} إلى صفحة ${toArabicDigits(
                  plan.toPage
                )}`
              )
            }
            className="min-h-[48px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 text-sm sm:text-base font-bold hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>اقرأ الآن</span>
          </button>

          {plan.completedToday ? (
            <div className="min-h-[48px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl border border-[#143A2E]/35 bg-[#143A2E]/10 dark:border-[#C9A96E]/40 dark:bg-[#C9A96E]/15 px-5 text-sm font-bold text-[#143A2E] dark:text-[#8CD6B1]">
              <Check className="h-4 w-4" />
              <span>أتممت ورد اليوم بحمد الله</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={onCompleteToday}
              className="min-h-[48px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl border border-[#143A2E]/35 bg-[#FAF6EE] text-[#143A2E] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] dark:text-[#EFEAE0] px-5 text-sm sm:text-base font-bold hover:bg-[#EFE8DA] dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>أتممت وردي</span>
            </button>
          )}
        </div>

        {/* Reminder Summary Line */}
        <div className="pt-3 border-t border-[#B08D57]/20 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E6D65] dark:text-[#A4B3AB]">
          <div className="flex items-center gap-1.5">
            <BellRing className="h-4 w-4 text-[#B08D57] shrink-0" />
            <span>
              {khatmah.reminderEnabled
                ? `التذكير بعد صلاة ${PRAYER_LABELS[khatmah.reminderPrayer]} بـ${toArabicDigits(
                    khatmah.reminderAfterMinutes
                  )} دقيقة (${formatPrayerTimeArabic(reminderTimeDate)} · ${city.nameAr})`
                : 'تذكير الورد اليومي متوقف حاليًا'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="font-bold text-[#8A6D3B] dark:text-[#C9A96E] hover:underline cursor-pointer"
          >
            تغيير
          </button>
        </div>
      </section>

      {/* Khatmah Duration & Post-Prayer Reminder Settings */}
      {showSettings && (
        <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5">
          {/* 1) Choose Khatmah Duration */}
          <div className="space-y-2.5">
            <div className="text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              اختر مدة الختمة (يحسب الصفحات اليومية تلقائيًا من ٦٠٤ صفحات)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {DURATION_PRESETS.map((preset) => (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => {
                    onUpdate({ durationDays: preset.days });
                    setCustomDaysInput(String(preset.days));
                  }}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    khatmah.durationDays === preset.days
                      ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                      : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0D1613] dark:text-[#D5DDD8]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <label
                htmlFor="khatmah-custom-days"
                className="text-xs font-semibold text-[#5E6D65] dark:text-[#A4B3AB]"
              >
                أو مدة مخصصة (بالأيام):
              </label>
              <input
                id="khatmah-custom-days"
                type="number"
                min={1}
                max={365}
                inputMode="numeric"
                value={customDaysInput}
                onChange={(e) => setCustomDaysInput(e.target.value)}
                className="w-24 min-h-[42px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-center text-sm font-bold tabular-nums text-[#1B2621] dark:text-[#EFEAE0]"
              />
              <button
                type="button"
                onClick={handleApplyCustomDays}
                className="min-h-[42px] rounded-xl border border-[#143A2E]/35 px-3.5 text-xs font-bold text-[#143A2E] dark:border-[#C9A96E]/45 dark:text-[#C9A96E] cursor-pointer"
              >
                تطبيق
              </button>
              <span className="text-xs text-[#8A6D3B] dark:text-[#C9A96E] tabular-nums">
                = {toArabicDigits(plan.dailyPace)} صفحة يوميًا
              </span>
            </div>
          </div>

          {/* 2) Adjust Current Stopped Page */}
          <div className="space-y-2 pt-3 border-t border-[#B08D57]/20">
            <div className="text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              تعديل صفحة التوقف الحالية (من ١ إلى ٦٠٤)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={1}
                max={TOTAL_QURAN_PAGES}
                inputMode="numeric"
                value={customPageInput}
                onChange={(e) => setCustomPageInput(e.target.value)}
                className="w-28 min-h-[42px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-center text-sm font-bold tabular-nums text-[#1B2621] dark:text-[#EFEAE0]"
              />
              <button
                type="button"
                onClick={handleApplyCustomPage}
                className="min-h-[42px] rounded-xl border border-[#143A2E]/35 px-4 text-xs font-bold text-[#143A2E] dark:border-[#C9A96E]/45 dark:text-[#C9A96E] cursor-pointer"
              >
                حفظ مكان التوقف
              </button>
            </div>
          </div>

          {/* 3) Reminder After Chosen Prayer */}
          <div className="space-y-3 pt-3 border-t border-[#B08D57]/20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                <Clock className="h-4 w-4 text-[#B08D57]" />
                <span>تذكير الورد بعد صلاة أختارها</span>
              </div>
              <button
                type="button"
                onClick={() => onUpdate({ reminderEnabled: !khatmah.reminderEnabled })}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-bold cursor-pointer transition-colors ${
                  khatmah.reminderEnabled
                    ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border border-[#B08D57]/35 text-[#5E6D65] dark:text-[#A4B3AB]'
                }`}
              >
                {khatmah.reminderEnabled ? 'مفعّل' : 'متوقف'}
              </button>
            </div>

            {khatmah.reminderEnabled && (
              <div className="space-y-3">
                <div className="grid grid-cols-5 gap-1.5">
                  {PRAYER_OPTIONS.map((pKey) => (
                    <button
                      key={pKey}
                      type="button"
                      onClick={() => onUpdate({ reminderPrayer: pKey })}
                      className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                        khatmah.reminderPrayer === pKey
                          ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                          : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#2C3A33] dark:bg-[#0D1613] dark:text-[#D5DDD8]'
                      }`}
                    >
                      {PRAYER_LABELS[pKey]}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
                    بعد الصلاة بـ:
                  </span>
                  {AFTER_MINUTES_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => onUpdate({ reminderAfterMinutes: mins })}
                      className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                        khatmah.reminderAfterMinutes === mins
                          ? 'border-[#143A2E] bg-[#143A2E]/12 text-[#143A2E] dark:border-[#C9A96E] dark:bg-[#C9A96E]/20 dark:text-[#EFEAE0]'
                          : 'border-[#B08D57]/25 text-[#5E6D65] dark:text-[#A4B3AB]'
                      }`}
                    >
                      {toArabicDigits(mins)} دقيقة
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
