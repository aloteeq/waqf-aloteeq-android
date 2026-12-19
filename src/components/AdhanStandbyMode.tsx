import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, MapPin, Sun, X } from 'lucide-react';
import type { CityLocation, ComputedPrayerTimes, PreReminderMinutes } from '../types';
import { getHijriDateArabic } from '../services/prayerService';
import { formatCountdown, formatPrayerTimeArabic, toArabicDigits } from '../utils/arabic';
import { LineDotDivider } from './Ornaments';
import { formatMinutesSeconds } from './PreAdhanBanner';

interface AdhanStandbyModeProps {
  open: boolean;
  now: Date;
  city: CityLocation;
  computed: ComputedPrayerTimes;
  preReminderEnabled: boolean;
  preReminderMinutes: PreReminderMinutes;
  onExit: () => void;
}

function formatCurrentClockArabic(date: Date): { timeText: string; period: string } {
  const hours24 = date.getHours();
  const minutes = date.getMinutes();
  const seconds = date.getSeconds();
  const period = hours24 >= 12 ? 'م' : 'ص';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const hh = String(hours12).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return {
    timeText: `${toArabicDigits(hh)}:${toArabicDigits(mm)}:${toArabicDigits(ss)}`,
    period,
  };
}

export const AdhanStandbyMode: React.FC<AdhanStandbyModeProps> = ({
  open,
  now,
  city,
  computed,
  preReminderEnabled,
  preReminderMinutes,
  onExit,
}) => {
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const [wakeLockStatus, setWakeLockStatus] = useState<'active' | 'unsupported' | 'pending'>(
    'pending'
  );

  // Acquire & maintain Screen Wake Lock while in Adhan Standby Mode
  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    const acquireWakeLock = async () => {
      if (
        typeof navigator === 'undefined' ||
        !('wakeLock' in navigator) ||
        typeof navigator.wakeLock?.request !== 'function'
      ) {
        if (!cancelled) setWakeLockStatus('unsupported');
        return;
      }
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          void sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        setWakeLockStatus('active');
        sentinel.addEventListener('release', () => {
          if (!cancelled && document.visibilityState === 'visible') {
            void acquireWakeLock();
          }
        });
      } catch {
        if (!cancelled) setWakeLockStatus('unsupported');
      }
    };

    void acquireWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        void acquireWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        void wakeLockRef.current.release().catch(() => {});
      }
      wakeLockRef.current = null;
    };
  }, [open]);

  // Allow Escape key to exit standby mode cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onExit]);

  const hijriDate = useMemo(() => getHijriDateArabic(now), [now.toDateString()]);

  if (!open) return null;

  const { timeText, period } = formatCurrentClockArabic(now);
  const remainingSeconds = Math.max(
    0,
    Math.floor((computed.nextPrayer.time.getTime() - now.getTime()) / 1000)
  );
  const isInPreAdhanWindow =
    computed.nextPrayer.key !== 'sunrise' &&
    preReminderEnabled &&
    remainingSeconds > 0 &&
    remainingSeconds <= preReminderMinutes * 60;

  const countdownText = isInPreAdhanWindow
    ? formatMinutesSeconds(remainingSeconds)
    : formatCountdown(remainingSeconds);

  const nextPrayerHeading =
    computed.nextPrayer.key === 'sunrise'
      ? 'الشروق'
      : `صلاة ${computed.nextPrayer.nameAr}`;

  return (
    <div
      className="fixed inset-0 z-[45] flex flex-col justify-between bg-[#0B1E17] text-[#FAF6EE] px-5 sm:px-10 py-6 sm:py-8 pt-safe pb-safe overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="وضع الأذان"
    >
      {/* Top Bar: Location & Clear Exit Button */}
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm sm:text-base text-[#D7E3DC] min-w-0">
          <MapPin className="h-4 w-4 shrink-0 text-[#C9A96E]" />
          <span className="font-semibold truncate">
            {city.nameAr}
            {city.countryAr ? `، ${city.countryAr}` : ''}
          </span>
          {hijriDate && (
            <>
              <span aria-hidden="true" className="hidden sm:inline text-[#C9A96E]/60">
                ·
              </span>
              <span className="hidden sm:inline text-xs sm:text-sm text-[#A9BEB3] truncate">
                {hijriDate}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onExit}
          className="min-h-[48px] flex items-center gap-2 rounded-2xl border border-[#C9A96E]/50 bg-white/8 px-4 sm:px-5 text-sm sm:text-base font-bold text-[#FAF6EE] hover:bg-white/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <X className="h-5 w-5 text-[#C9A96E]" />
          <span>خروج من وضع الأذان</span>
        </button>
      </header>

      {/* Center Display: Large Live Clock + Next Prayer + Large Countdown */}
      <main className="mx-auto my-auto flex w-full max-w-3xl flex-col items-center justify-center text-center py-6 space-y-6 sm:space-y-8">
        <div className="space-y-2">
          <p className="text-sm sm:text-base text-[#C9A96E] font-semibold">الساعة الآن</p>
          <div className="flex items-baseline justify-center gap-3">
            <span
              dir="ltr"
              className="text-5xl sm:text-7xl md:text-8xl font-bold tracking-wider text-[#FAF6EE] tabular-nums leading-none"
            >
              {timeText}
            </span>
            <span className="text-2xl sm:text-3xl font-bold text-[#C9A96E]">{period}</span>
          </div>
          {hijriDate && (
            <p className="sm:hidden text-xs text-[#A9BEB3] pt-1">{hijriDate}</p>
          )}
        </div>

        <LineDotDivider className="w-full max-w-md opacity-75" />

        {/* Next Prayer & Large Countdown (prominent centered MM:SS countdown during pre-Adhan window) */}
        {isInPreAdhanWindow ? (
          <div className="w-full max-w-2xl rounded-3xl border-2 border-[#C9A96E]/75 bg-[#143A2E]/95 px-6 py-7 sm:px-10 sm:py-10 shadow-[0_14px_40px_rgba(0,0,0,0.45)] space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C9A96E]/45 bg-[#C9A96E]/15 px-4 py-1.5 text-sm sm:text-base font-bold text-[#E8CE97]">
              <BellRing className="h-4 w-4 shrink-0" />
              <span>بقي على أذان {computed.nextPrayer.nameAr}</span>
            </div>

            <div
              dir="ltr"
              className="text-7xl sm:text-8xl md:text-9xl font-bold tracking-widest text-[#E8CE97] tabular-nums leading-none py-1"
            >
              {countdownText}
            </div>

            <p className="text-base sm:text-lg text-[#D7E3DC] font-semibold">
              وقت الأذان: {formatPrayerTimeArabic(computed.nextPrayer.time)}
            </p>
          </div>
        ) : (
          <div className="w-full max-w-xl rounded-3xl border border-[#C9A96E]/30 bg-[#123026]/85 px-6 py-6 sm:px-10 sm:py-8 space-y-4">
            <div className="space-y-1">
              <p className="text-sm sm:text-base text-[#BBD0C5]">الصلاة القادمة</p>
              <div className="flex flex-wrap items-baseline justify-center gap-2 sm:gap-3">
                <h2 className="text-3xl sm:text-4xl font-bold text-[#FAF6EE]">
                  {nextPrayerHeading}
                </h2>
                <span className="text-xl sm:text-2xl font-bold text-[#C9A96E] tabular-nums">
                  · {formatPrayerTimeArabic(computed.nextPrayer.time)}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-[#C9A96E]/20 space-y-1.5">
              <p className="text-sm sm:text-base text-[#E6D7B7] font-semibold">
                {computed.nextPrayer.key === 'sunrise'
                  ? 'باقي على الشروق'
                  : `باقي على أذان ${computed.nextPrayer.nameAr}`}
              </p>
              <div
                dir="ltr"
                className="text-5xl sm:text-6xl md:text-7xl font-bold tracking-widest text-[#E8CE97] tabular-nums leading-none"
              >
                {countdownText}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Status Note */}
      <footer className="mx-auto flex w-full max-w-3xl flex-col items-center gap-2 text-center text-xs sm:text-sm text-[#A9BEB3]">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-[#D8E5DE]">
            <BellRing className="h-4 w-4 text-[#C9A96E]" />
            <span>يؤذّن التطبيق تلقائيًا عند دخول كل صلاة</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#C9A96E]">
            <Sun className="h-4 w-4" />
            <span>
              {wakeLockStatus === 'active'
                ? 'الشاشة مضاءة دائمًا'
                : 'أبقِ شاشة الجهاز مفتوحة لاستمرار الأذان'}
            </span>
          </span>
        </div>
      </footer>
    </div>
  );
};
