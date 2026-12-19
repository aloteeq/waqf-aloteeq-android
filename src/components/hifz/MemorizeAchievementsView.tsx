import React, { useMemo, useState } from 'react';
import { Award, Check, ChevronRight, Play, Search } from 'lucide-react';
import {
  computeMemorizeSummary,
  formatArabicDateShort,
  formatFaceOrdinalArabic,
  TOTAL_MADINAH_PAGES,
  type MemorizeProgressState,
  type SurahMetaInfo,
} from '../../services/memorizationService';
import { normalizeArabicWord } from '../../utils/arabicNormalize';
import { toArabicDigits } from '../../utils/arabic';

interface MemorizeAchievementsViewProps {
  surahMeta: SurahMetaInfo[];
  progress: MemorizeProgressState;
  onBack: () => void;
  onOpenFace: (surah: SurahMetaInfo, faceNumber: number) => void;
}

export const MemorizeAchievementsView: React.FC<MemorizeAchievementsViewProps> = ({
  surahMeta,
  progress,
  onBack,
  onOpenFace,
}) => {
  const [surahFilter, setSurahFilter] = useState<'started' | 'all'>('started');
  const [searchQuery, setSearchQuery] = useState('');

  const summary = useMemo(() => computeMemorizeSummary(progress), [progress]);

  const finishedList = useMemo(() => {
    return Object.values(progress.finishedFaces).sort((a, b) =>
      b.completedAt.localeCompare(a.completedAt)
    );
  }, [progress.finishedFaces]);

  const surahProgressRows = useMemo(() => {
    const doneBySurah: Record<number, number> = {};
    for (const rec of finishedList) {
      doneBySurah[rec.surahNumber] = (doneBySurah[rec.surahNumber] || 0) + 1;
    }

    const q = searchQuery.trim();
    const normQ = normalizeArabicWord(q);

    return surahMeta
      .map((surah) => {
        const done = Math.min(surah.totalFaces, doneBySurah[surah.number] || 0);
        const percent = Math.round((done / Math.max(1, surah.totalFaces)) * 100);
        return { surah, done, percent };
      })
      .filter((row) => {
        if (surahFilter === 'started' && row.done === 0 && !q) return false;
        if (q && normQ) {
          return normalizeArabicWord(row.surah.cleanName).includes(normQ);
        }
        return true;
      })
      .sort((a, b) => {
        if (surahFilter === 'started') {
          if (b.percent !== a.percent) return b.percent - a.percent;
        }
        return a.surah.number - b.surah.number;
      });
  }, [surahMeta, finishedList, surahFilter, searchQuery]);

  const handleOpenFinishedRecord = (surahNumber: number, faceNumber: number) => {
    const found = surahMeta.find((s) => s.number === surahNumber);
    if (found) {
      onOpenFace(found, faceNumber);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Back */}
      <section className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Award className="h-6 w-6 text-[#8A6D3B] dark:text-[#C9A96E] shrink-0" />
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                إنجازي
              </h2>
              <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                سجل الأوجه المنجزة وتقدّمك في كل سورة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-4 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
          >
            <ChevronRight className="h-4 w-4" />
            <span>العودة للحفظ</span>
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] p-3.5 text-center">
            <div className="text-2xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
              {toArabicDigits(summary.finishedFacesCount)}
            </div>
            <div className="text-xs font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              الأوجه المنجزة
            </div>
          </div>

          <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] p-3.5 text-center">
            <div className="text-2xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
              {toArabicDigits(summary.uniquePagesCount)} / {toArabicDigits(TOTAL_MADINAH_PAGES)}
            </div>
            <div className="text-xs font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              صفحات المصحف ({toArabicDigits(summary.percentOfQuran)}٪)
            </div>
          </div>

          <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] p-3.5 text-center">
            <div className="text-2xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
              {summary.juzFormattedAr}
            </div>
            <div className="text-xs font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              ما يعادلها بالأجزاء
            </div>
          </div>

          <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] p-3.5 text-center">
            <div className="text-2xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
              {toArabicDigits(summary.totalMistakes)}
            </div>
            <div className="text-xs font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              مجموع الأخطاء المسجلة
            </div>
          </div>
        </div>
      </section>

      {/* Finished Faces History */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            الأوجه التي أتممتها
          </h3>
          <span className="text-xs font-semibold text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
            {toArabicDigits(finishedList.length)} وجه
          </span>
        </div>

        {finishedList.length === 0 ? (
          <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] p-6 text-center space-y-1.5">
            <p className="text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              لم تُنهِ أي وجه بعد
            </p>
            <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
              عند إتمام التسميع لأي وجه سيُحفظ هنا تلقائيًا مع تاريخ الإنجاز وعدد الأخطاء.
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[340px] overflow-y-auto pl-1">
            {finishedList.map((rec) => (
              <div
                key={rec.key}
                className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                    <Check className="h-4 w-4 text-[#143A2E] dark:text-[#8CD6B1] shrink-0" />
                    <span className="truncate">
                      {rec.surahName} — {formatFaceOrdinalArabic(rec.faceNumber)}
                    </span>
                  </div>
                  <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
                    صفحة {toArabicDigits(rec.pageNumber)} · {formatArabicDateShort(rec.completedAt)} ·{' '}
                    {rec.mistakes === 0
                      ? 'بلا أخطاء'
                      : `${toArabicDigits(rec.mistakes)} ${rec.mistakes === 1 ? 'خطأ' : rec.mistakes <= 10 ? 'أخطاء' : 'خطأ'}`}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenFinishedRecord(rec.surahNumber, rec.faceNumber)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#143A2E]/30 bg-[#FDFBF5] dark:border-[#C9A96E]/40 dark:bg-[#13201B] px-3.5 text-xs font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>مراجعة</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Per-Surah Progress Bars */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            التقدّم في كل سورة
          </h3>

          <div className="flex items-center gap-1 rounded-xl bg-[#EFE8DA] dark:bg-[#0D1613] p-1">
            <button
              type="button"
              onClick={() => setSurahFilter('started')}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                surahFilter === 'started'
                  ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                  : 'text-[#5E6D65] dark:text-[#A4B3AB]'
              }`}
            >
              السور التي بدأتها
            </button>
            <button
              type="button"
              onClick={() => setSurahFilter('all')}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                surahFilter === 'all'
                  ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                  : 'text-[#5E6D65] dark:text-[#A4B3AB]'
              }`}
            >
              كل السور (١١٤)
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A6D3B] dark:text-[#C9A96E]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن سورة…"
            className="w-full min-h-[44px] rounded-2xl border border-[#B08D57]/30 bg-[#FAF6EE] dark:bg-[#0D1613] pr-10 pl-4 text-sm text-[#1B2621] dark:text-[#EFEAE0] placeholder:text-[#7A8780] focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E]"
          />
        </div>

        {surahProgressRows.length === 0 ? (
          <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] p-6 text-center space-y-3">
            <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
              {surahFilter === 'started' && !searchQuery
                ? 'لم تبدأ سورة بعد — يمكنك استعراض جميع السور أو العودة لاختيار أول وجه.'
                : 'لا توجد سورة مطابقة للبحث.'}
            </p>
            {surahFilter === 'started' && !searchQuery && (
              <button
                type="button"
                onClick={() => setSurahFilter('all')}
                className="min-h-[42px] rounded-xl border border-[#143A2E]/35 px-4 text-xs font-bold text-[#143A2E] dark:border-[#C9A96E]/45 dark:text-[#C9A96E] cursor-pointer"
              >
                عرض جميع السور (١١٤)
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pl-1">
            {surahProgressRows.map(({ surah, done, percent }) => (
              <button
                key={surah.number}
                type="button"
                onClick={() => onOpenFace(surah, Math.min(surah.totalFaces, done + 1))}
                className="w-full rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-3.5 text-right space-y-2 hover:border-[#143A2E]/45 dark:hover:border-[#C9A96E]/45 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                    {toArabicDigits(surah.number)}. {surah.cleanName}
                  </span>
                  <span className="font-semibold text-[#5E6D65] dark:text-[#A4B3AB] tabular-nums">
                    {toArabicDigits(done)} من {toArabicDigits(surah.totalFaces)} وجه ({toArabicDigits(percent)}٪)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E5DEC9] dark:bg-[#1D2E27]">
                  <div
                    className="h-full rounded-full bg-[#143A2E] dark:bg-[#C9A96E] transition-all duration-300"
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
