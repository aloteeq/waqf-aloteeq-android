import React, { useMemo } from 'react';
import { BookCheck, Play } from 'lucide-react';
import {
  computeMemorizeSummary,
  formatFaceOrdinalArabic,
  STAGE_LABELS_AR,
  stripSurahPrefix,
  TOTAL_MADINAH_PAGES,
  type MemorizeProgressState,
} from '../../services/memorizationService';
import { toArabicDigits } from '../../utils/arabic';

interface MyMemorizePositionCardProps {
  progress: MemorizeProgressState;
  onContinueFromHere: () => void;
  onOpenMemorizePicker: () => void;
}

export const MyMemorizePositionCard: React.FC<MyMemorizePositionCardProps> = ({
  progress,
  onContinueFromHere,
  onOpenMemorizePicker,
}) => {
  const summary = useMemo(() => computeMemorizeSummary(progress), [progress]);

  const hasSavedPosition =
    progress.lastSurahNumber !== null &&
    progress.lastFaceNumber !== null &&
    progress.lastPageNumber !== null;

  const lastAyahLabel = useMemo(() => {
    if (!progress.lastAyahRecited) return null;
    const shortSurah = stripSurahPrefix(progress.lastAyahRecited.surahName);
    return `آخر آية سمّعتها: ${shortSurah} ${toArabicDigits(progress.lastAyahRecited.numberInSurah)}`;
  }, [progress.lastAyahRecited]);

  return (
    <section className="mx-auto w-full max-w-2xl px-3 sm:px-5 pt-2 pb-4">
      <div className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookCheck className="h-5 w-5 text-[#143A2E] dark:text-[#C9A96E] shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              موقعي في الحفظ
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenMemorizePicker}
            className="min-h-[38px] rounded-xl px-2.5 text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E] hover:underline cursor-pointer whitespace-nowrap"
          >
            اختر سورة ووجهًا
          </button>
        </div>

        <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-3.5 space-y-1">
          {hasSavedPosition ? (
            <>
              <div className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                {progress.lastSurahName || 'سورة'} —{' '}
                {formatFaceOrdinalArabic(progress.lastFaceNumber || 1)} (صفحة{' '}
                {toArabicDigits(progress.lastPageNumber || 1)})
              </div>
              <div className="text-xs text-[#5E6D65] dark:text-[#A4B3AB] tabular-nums">
                {STAGE_LABELS_AR[progress.lastStage]} · الجزء{' '}
                {toArabicDigits(progress.lastPartIndex + 1)} من{' '}
                {toArabicDigits(Math.max(1, progress.lastTotalParts))}
              </div>
              <div className="text-xs font-semibold text-[#8A6D3B] dark:text-[#C9A96E] tabular-nums">
                {lastAyahLabel || 'لم تُسمّع آية كاملة بعد'}
              </div>
            </>
          ) : (
            <div className="text-sm font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              ابدأ الآن حفظ وتسميع القرآن بالاستماع والتلقين والتسميع الصوتي.
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] py-2.5 px-2 text-center">
            <div className="text-lg font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
              {toArabicDigits(summary.finishedFacesCount)}
            </div>
            <div className="text-[11px] font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              وجه منجز
            </div>
          </div>

          <div className="rounded-xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] py-2.5 px-2 text-center">
            <div className="text-lg font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
              {toArabicDigits(summary.uniquePagesCount)} / {toArabicDigits(TOTAL_MADINAH_PAGES)}
            </div>
            <div className="text-[11px] font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              صفحة
            </div>
          </div>

          <div className="rounded-xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] py-2.5 px-2 text-center">
            <div className="text-lg font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
              {summary.juzFormattedAr}
            </div>
            <div className="text-[11px] font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              جزء تقريبًا
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={hasSavedPosition ? onContinueFromHere : onOpenMemorizePicker}
          className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm sm:text-base font-bold hover:opacity-95 transition-opacity cursor-pointer"
        >
          <Play className="h-4 w-4 fill-current shrink-0" />
          <span>{hasSavedPosition ? 'أكمل من هنا' : 'ابدأ الحفظ والتسميع'}</span>
        </button>
      </div>
    </section>
  );
};
