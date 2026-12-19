import React from 'react';
import { BellRing, X } from 'lucide-react';
import { formatPrayerTimeArabic } from '../utils/arabic';

interface PreAdhanBannerProps {
  prayerNameAr: string;
  prayerTime: Date;
  remainingSeconds: number;
  onDismiss: () => void;
}

export function formatMinutesSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PreAdhanBanner: React.FC<PreAdhanBannerProps> = ({
  prayerNameAr,
  prayerTime,
  remainingSeconds,
  onDismiss,
}) => {
  const countdown = formatMinutesSeconds(remainingSeconds);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[60px] left-3 right-3 z-[38] pointer-events-none flex justify-center"
    >
      <div className="pointer-events-auto animate-pre-adhan-slide w-full max-w-md rounded-2xl border border-[#C9A96E]/55 bg-[#143A2E]/96 text-[#FAF6EE] shadow-[0_10px_28px_rgba(11,30,23,0.28)] backdrop-blur-md px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          {/* Right side (RTL): Prayer title + Adhan time */}
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C9A96E]/40 bg-[#C9A96E]/15 text-[#E8CE97]"
              aria-hidden="true"
            >
              <BellRing className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold text-[#FAF6EE] leading-snug truncate">
                بقي على أذان {prayerNameAr}
              </div>
              <div className="text-[11px] sm:text-xs text-[#D5E1DA] leading-tight mt-0.5">
                وقت الأذان: {formatPrayerTimeArabic(prayerTime)}
              </div>
            </div>
          </div>

          {/* Left side (RTL): Large clear MM:SS countdown + small dismiss button */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              dir="ltr"
              className="text-2xl sm:text-3xl font-bold tracking-wider text-[#E8CE97] tabular-nums leading-none"
            >
              {countdown}
            </div>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="إخفاء التذكير لهذه الصلاة"
              title="إخفاء لهذه الصلاة فقط"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-[#D7E3DC] hover:bg-white/18 hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
