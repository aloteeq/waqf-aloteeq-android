import React, { useMemo, useState } from 'react';
import { BellRing, BookOpen, Check, Mic, Moon, Settings2 } from 'lucide-react';
import type { CityLocation, RamadanTaraweehState } from '../../types';
import {
  computeTonightTaraweehPlan,
  formatLocalDateKey,
  TOTAL_QURAN_PAGES,
} from '../../services/hifzService';
import { calculatePrayerTimes } from '../../services/prayerService';
import { formatPrayerTimeArabic, toArabicDigits } from '../../utils/arabic';

interface RamadanTaraweehCardProps {
  taraweeh: RamadanTaraweehState;
  city: CityLocation;
  isHijriRamadan: boolean;
  onUpdate: (patch: Partial<RamadanTaraweehState>) => void;
  onCompleteTonight: () => void;
  onReadInMushaf: (page: number, label: string) => void;
  onReciteTonight: (pages: number[], label: string) => void;
}

const NIGHTLY_PRESETS = [
  { pages: 10, label: 'نصف جزء', sub: '١٠ صفحات' },
  { pages: 20, label: 'جزء كامل', sub: '٢٠ صفحة' },
  { pages: 30, label: 'جزء ونصف', sub: '٣٠ صفحة' },
  { pages: 40, label: 'جزآن', sub: '٤٠ صفحة' },
];

const BEFORE_ISHA_OPTIONS = [15, 30, 45, 60];

export const RamadanTaraweehCard: React.FC<RamadanTaraweehCardProps> = ({
  taraweeh,
  city,
  isHijriRamadan,
  onUpdate,
  onCompleteTonight,
  onReadInMushaf,
  onReciteTonight,
}) => {
  const [editing, setEditing] = useState<boolean>(!taraweeh.configured);
  const [customPagesInput, setCustomPagesInput] = useState<string>(String(taraweeh.pagesPerNight));
  const [customStartPageInput, setCustomStartPageInput] = useState<string>(
    String(taraweeh.currentPage)
  );

  const todayKey = formatLocalDateKey();
  const tonight = useMemo(
    () => computeTonightTaraweehPlan(taraweeh, todayKey),
    [taraweeh, todayKey]
  );

  const { ishaTime, reminderTime } = useMemo(() => {
    const computed = calculatePrayerTimes(city.lat, city.lng, new Date());
    const isha = computed.times.isha;
    const rem = new Date(
      isha.getTime() - (taraweeh.reminderBeforeIshaMinutes || 30) * 60 * 1000
    );
    return { ishaTime: isha, reminderTime: rem };
  }, [city.lat, city.lng, taraweeh.reminderBeforeIshaMinutes]);

  const handleSelectNightlyPages = (pages: number) => {
    setCustomPagesInput(String(pages));
    onUpdate({
      pagesPerNight: pages,
      configured: true,
      enabled: true,
    });
  };

  const handleSaveCustom = () => {
    const cleanPages = customPagesInput.replace(/[٠-٩]/g, (d) =>
      String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    );
    const cleanStart = customStartPageInput.replace(/[٠-٩]/g, (d) =>
      String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    );
    const pCount = Number(cleanPages);
    const sPage = Number(cleanStart);
    onUpdate({
      pagesPerNight:
        Number.isInteger(pCount) && pCount >= 1 && pCount <= 60
          ? pCount
          : taraweeh.pagesPerNight,
      currentPage:
        Number.isInteger(sPage) && sPage >= 1 && sPage <= TOTAL_QURAN_PAGES
          ? sPage
          : taraweeh.currentPage,
      configured: true,
      enabled: true,
    });
    setEditing(false);
  };

  return (
    <div className="space-y-4">
      {/* First-time or Edit Question: How much do you read each night in Taraweeh? */}
      {editing ? (
        <section className="rounded-3xl border border-[#C9A96E]/45 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                <Moon className="h-4 w-4" />
                <span>
                  {isHijriRamadan ? 'وضع شهر رمضان المبارك' : 'برنامج مراجعة التراويح في رمضان'}
                </span>
              </div>
              <h2 className="text-xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                كم تقرأ كل ليلة في التراويح؟
              </h2>
              <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
                نجهّز لك «مراجعة الليلة» بحدود صفحات مصحف المدينة مع تذكير قبل أذان العشاء.
              </p>
            </div>
            {taraweeh.configured && (
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[38px] rounded-xl border border-[#B08D57]/35 px-3 text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB] cursor-pointer"
              >
                إغلاق
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {NIGHTLY_PRESETS.map((opt) => (
              <button
                key={opt.pages}
                type="button"
                onClick={() => handleSelectNightlyPages(opt.pages)}
                className={`min-h-[64px] flex flex-col items-center justify-center gap-0.5 rounded-2xl border p-3 text-center transition-colors cursor-pointer ${
                  taraweeh.pagesPerNight === opt.pages
                    ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border-[#B08D57]/30 bg-[#FAF6EE] text-[#143A2E] dark:bg-[#0D1613] dark:text-[#EFEAE0]'
                }`}
              >
                <span className="text-sm font-bold">{opt.label}</span>
                <span className="text-xs opacity-85">{opt.sub}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#B08D57]/20">
            <div className="space-y-1.5">
              <label
                htmlFor="taraweeh-custom-pages"
                className="block text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB]"
              >
                أو عدد صفحات مخصص كل ليلة (١ – ٦٠)
              </label>
              <input
                id="taraweeh-custom-pages"
                type="number"
                min={1}
                max={60}
                inputMode="numeric"
                value={customPagesInput}
                onChange={(e) => setCustomPagesInput(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-center text-base font-bold tabular-nums text-[#1B2621] dark:text-[#EFEAE0]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="taraweeh-start-page"
                className="block text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB]"
              >
                صفحة البداية لليلة القادمة (١ – ٦٠٤)
              </label>
              <input
                id="taraweeh-start-page"
                type="number"
                min={1}
                max={TOTAL_QURAN_PAGES}
                inputMode="numeric"
                value={customStartPageInput}
                onChange={(e) => setCustomStartPageInput(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-center text-base font-bold tabular-nums text-[#1B2621] dark:text-[#EFEAE0]"
              />
            </div>
          </div>

          {/* Pre-Isha Reminder Setting */}
          <div className="space-y-2.5 pt-2 border-t border-[#B08D57]/20">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                تذكير قبل أذان العشاء ({formatPrayerTimeArabic(ishaTime)} · {city.nameAr})
              </span>
              <button
                type="button"
                onClick={() => onUpdate({ reminderEnabled: !taraweeh.reminderEnabled })}
                className={`min-h-[36px] rounded-xl px-3 text-xs font-bold cursor-pointer ${
                  taraweeh.reminderEnabled
                    ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border border-[#B08D57]/35 text-[#5E6D65] dark:text-[#A4B3AB]'
                }`}
              >
                {taraweeh.reminderEnabled ? 'مفعّل' : 'متوقف'}
              </button>
            </div>

            {taraweeh.reminderEnabled && (
              <div className="flex flex-wrap items-center gap-2">
                {BEFORE_ISHA_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => onUpdate({ reminderBeforeIshaMinutes: mins })}
                    className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                      taraweeh.reminderBeforeIshaMinutes === mins
                        ? 'border-[#143A2E] bg-[#143A2E]/12 text-[#143A2E] dark:border-[#C9A96E] dark:bg-[#C9A96E]/20 dark:text-[#EFEAE0]'
                        : 'border-[#B08D57]/25 text-[#5E6D65] dark:text-[#A4B3AB]'
                    }`}
                  >
                    قبل العشاء بـ{toArabicDigits(mins)} دقيقة
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveCustom}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] text-sm sm:text-base font-bold cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>حفظ وعرض مراجعة الليلة</span>
          </button>
        </section>
      ) : (
        /* Tonight's Taraweeh Review Card */
        <section className="rounded-3xl border border-[#C9A96E]/45 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                <Moon className="h-4 w-4" />
                <span>
                  التراويح في رمضان · الليلة {toArabicDigits(tonight.nightNumber)} ·{' '}
                  {toArabicDigits(taraweeh.pagesPerNight)} صفحة لكل ليلة
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                مراجعة الليلة
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#B08D57]/35 px-3 text-xs font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
            >
              <Settings2 className="h-4 w-4" />
              <span>تعديل مقدار الليلة</span>
            </button>
          </div>

          <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 sm:p-5 space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-lg sm:text-xl font-bold text-[#143A2E] dark:text-[#EFEAE0] tabular-nums">
                من صفحة {toArabicDigits(tonight.fromPage)} إلى صفحة {toArabicDigits(tonight.toPage)}
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#8A6D3B] dark:text-[#C9A96E] tabular-nums">
                {toArabicDigits(tonight.pagesCount)} صفحة · {tonight.juzLabel}
              </div>
            </div>
            <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
              راجع صفحات قيام هذه الليلة قبل صلاة العشاء لتثبيت القراءة في التراويح
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                onReadInMushaf(
                  tonight.fromPage,
                  `مراجعة التراويح (الليلة ${toArabicDigits(tonight.nightNumber)}): صفحات ${toArabicDigits(
                    tonight.fromPage
                  )} – ${toArabicDigits(tonight.toPage)}`
                )
              }
              className="min-h-[48px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm font-bold hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4 shrink-0" />
              <span>اقرأ في المصحف</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onReciteTonight(
                  tonight.pages,
                  `مراجعة التراويح — الليلة ${toArabicDigits(tonight.nightNumber)}`
                )
              }
              className="min-h-[48px] flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-xl border border-[#143A2E]/35 bg-[#FAF6EE] text-[#143A2E] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] dark:text-[#EFEAE0] px-4 text-sm font-bold hover:bg-[#EFE8DA] dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
            >
              <Mic className="h-4 w-4 shrink-0" />
              <span>سمّع الليلة</span>
            </button>

            {tonight.completedTonight ? (
              <div className="min-h-[48px] inline-flex items-center gap-1.5 px-3 text-sm font-bold text-[#143A2E] dark:text-[#8CD6B1]">
                <Check className="h-4 w-4" />
                <span>أتممت مراجعة الليلة</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={onCompleteTonight}
                className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#B08D57]/40 px-4 text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap"
              >
                <Check className="h-4 w-4" />
                <span>أتممت مراجعة الليلة</span>
              </button>
            )}
          </div>

          {/* Pre-Isha Reminder Footer */}
          <div className="pt-3 border-t border-[#B08D57]/20 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E6D65] dark:text-[#A4B3AB]">
            <div className="flex items-center gap-1.5">
              <BellRing className="h-4 w-4 text-[#B08D57] shrink-0" />
              <span>
                {taraweeh.reminderEnabled
                  ? `التذكير قبل أذان العشاء بـ${toArabicDigits(
                      taraweeh.reminderBeforeIshaMinutes
                    )} دقيقة (${formatPrayerTimeArabic(reminderTime)} · أذان العشاء ${formatPrayerTimeArabic(
                      ishaTime
                    )})`
                  : 'تذكير قبل العشاء متوقف'}
              </span>
            </div>

            {!isHijriRamadan && (
              <button
                type="button"
                onClick={() => onUpdate({ enabled: !taraweeh.enabled })}
                className="font-bold text-[#8A6D3B] dark:text-[#C9A96E] hover:underline cursor-pointer"
              >
                {taraweeh.enabled ? 'تفعيل التذكير اليومي: نعم' : 'تفعيل التذكير الآن'}
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
