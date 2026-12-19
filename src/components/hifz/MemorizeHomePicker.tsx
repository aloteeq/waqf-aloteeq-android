import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Play,
  Search,
  Volume2,
} from 'lucide-react';
import {
  computeMemorizeSummary,
  faceToMushafPage,
  formatFaceOrdinalArabic,
  getFaceKey,
  MEMORIZE_RECITERS,
  STAGE_LABELS_AR,
  stripSurahPrefix,
  TOTAL_MADINAH_PAGES,
  type MemorizeProgressState,
  type MemorizeReciterId,
  type SurahMetaInfo,
} from '../../services/memorizationService';
import { normalizeArabicWord } from '../../utils/arabicNormalize';
import { toArabicDigits } from '../../utils/arabic';

interface MemorizeHomePickerProps {
  surahMeta: SurahMetaInfo[];
  metaLoading: boolean;
  metaError: string | null;
  progress: MemorizeProgressState;
  onRetryMeta: () => void;
  onChangeReciter: (reciterId: MemorizeReciterId) => void;
  onSelectFace: (surah: SurahMetaInfo, faceNumber: number) => void;
  onResumeLastPosition: () => void;
  onOpenAchievements: () => void;
}

export const MemorizeHomePicker: React.FC<MemorizeHomePickerProps> = ({
  surahMeta,
  metaLoading,
  metaError,
  progress,
  onRetryMeta,
  onChangeReciter,
  onSelectFace,
  onResumeLastPosition,
  onOpenAchievements,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSurah, setSelectedSurah] = useState<SurahMetaInfo | null>(null);

  const summary = useMemo(() => computeMemorizeSummary(progress), [progress]);

  const hasSavedPosition =
    progress.lastSurahNumber !== null &&
    progress.lastFaceNumber !== null &&
    progress.lastPageNumber !== null;

  const finishedCountBySurah = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const rec of Object.values(progress.finishedFaces)) {
      counts[rec.surahNumber] = (counts[rec.surahNumber] || 0) + 1;
    }
    return counts;
  }, [progress.finishedFaces]);

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return surahMeta;
    const normQ = normalizeArabicWord(q);
    const numQ = Number(q.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
    return surahMeta.filter((s) => {
      if (Number.isInteger(numQ) && numQ > 0 && s.number === numQ) return true;
      if (normQ && normalizeArabicWord(s.cleanName).includes(normQ)) return true;
      if (s.englishName.toLowerCase().includes(q.toLowerCase())) return true;
      return false;
    });
  }, [surahMeta, searchQuery]);

  const lastSurahMeta = useMemo(() => {
    if (!progress.lastSurahNumber) return null;
    return surahMeta.find((s) => s.number === progress.lastSurahNumber) ?? null;
  }, [surahMeta, progress.lastSurahNumber]);

  const lastAyahLabel = useMemo(() => {
    if (!progress.lastAyahRecited) return null;
    const shortSurah = stripSurahPrefix(progress.lastAyahRecited.surahName);
    return `آخر آية سمّعتها: ${shortSurah} ${toArabicDigits(progress.lastAyahRecited.numberInSurah)}`;
  }, [progress.lastAyahRecited]);

  return (
    <div className="space-y-5">
      {/* Card: «موقعي في الحفظ» (Where am I in memorization) */}
      <section className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
              متابعة رحلتك في كتاب الله
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              موقعي في الحفظ
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenAchievements}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#143A2E]/30 bg-[#FAF6EE] dark:border-[#C9A96E]/40 dark:bg-[#0D1613] px-4 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] hover:bg-[#EFE8DA] dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Award className="h-4 w-4 shrink-0" />
            <span>إنجازي</span>
          </button>
        </div>

        {/* Last reached surah, face, and last ayah recited correctly */}
        <div className="rounded-2xl border border-[#B08D57]/25 bg-[#FAF6EE] dark:bg-[#0D1613] p-4 space-y-2">
          {hasSavedPosition ? (
            <>
              <div className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                {lastSurahMeta?.cleanName || progress.lastSurahName || 'سورة'} —{' '}
                {formatFaceOrdinalArabic(progress.lastFaceNumber || 1)} (صفحة{' '}
                {toArabicDigits(progress.lastPageNumber || 1)})
              </div>
              <div className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB] tabular-nums">
                {STAGE_LABELS_AR[progress.lastStage]} · الجزء{' '}
                {toArabicDigits(progress.lastPartIndex + 1)} من{' '}
                {toArabicDigits(Math.max(1, progress.lastTotalParts))}
              </div>
              <div className="text-xs sm:text-sm font-semibold text-[#8A6D3B] dark:text-[#C9A96E] tabular-nums">
                {lastAyahLabel || 'لم تُسمّع آية كاملة بعد — ابدأ الآن بالتسميع'}
              </div>
            </>
          ) : (
            <div className="space-y-1">
              <div className="text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                لم تبدأ حفظ وجه بعد
              </div>
              <p className="text-xs sm:text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
                اختر السورة والوجه من القائمة أدناه لتبدأ بالاستماع ثم التلقين ثم التسميع.
              </p>
            </div>
          )}
        </div>

        {/* Summary Metrics: Finished Faces, Pages out of 604, Juz Equivalent */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] p-3 sm:p-3.5 text-center space-y-0.5">
            <div className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
              {toArabicDigits(summary.finishedFacesCount)}
            </div>
            <div className="text-[11px] sm:text-xs font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              أوجه منجزة
            </div>
          </div>

          <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] p-3 sm:p-3.5 text-center space-y-0.5">
            <div className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
              {toArabicDigits(summary.uniquePagesCount)}
              <span className="text-xs font-normal text-[#64726A] dark:text-[#9AA8A0]">
                {' '}/ {toArabicDigits(TOTAL_MADINAH_PAGES)}
              </span>
            </div>
            <div className="text-[11px] sm:text-xs font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              صفحة من المصحف
            </div>
          </div>

          <div className="rounded-2xl border border-[#B08D57]/20 bg-[#FAF6EE] dark:bg-[#0D1613] p-3 sm:p-3.5 text-center space-y-0.5">
            <div className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
              {summary.juzFormattedAr}
            </div>
            <div className="text-[11px] sm:text-xs font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              جزء تقريبًا
            </div>
          </div>
        </div>

        {/* Big CTA: «أكمل من هنا» */}
        {hasSavedPosition && (
          <button
            type="button"
            onClick={onResumeLastPosition}
            className="w-full min-h-[52px] flex items-center justify-center gap-2.5 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-base font-bold hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
          >
            <Play className="h-5 w-5 fill-current shrink-0" />
            <span>أكمل من هنا</span>
          </button>
        )}
      </section>

      {/* Card: «اختر القارئ» */}
      <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-3.5">
        <div className="flex items-center gap-2">
          <Volume2 className="h-5 w-5 text-[#8A6D3B] dark:text-[#C9A96E] shrink-0" />
          <h3 className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
            اختر القارئ
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {MEMORIZE_RECITERS.map((reciter) => {
            const isSelected = progress.reciterId === reciter.id;
            return (
              <button
                key={reciter.id}
                type="button"
                onClick={() => onChangeReciter(reciter.id)}
                className={`min-h-[46px] flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-right text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                    : 'border-[#B08D57]/25 bg-[#FAF6EE] text-[#1B2621] hover:border-[#143A2E]/40 dark:bg-[#0D1613] dark:text-[#EFEAE0] dark:hover:border-[#C9A96E]/50'
                }`}
              >
                <span className="truncate">{reciter.nameAr}</span>
                {isSelected ? (
                  <Check className="h-4 w-4 shrink-0" />
                ) : (
                  <Headphones className="h-4 w-4 shrink-0 opacity-45" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Card: «ماذا تريد أن تحفظ؟» */}
      <section className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
              مصحف المدينة المنورة · ٦٠٤ صفحات
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              ماذا تريد أن تحفظ؟
            </h2>
          </div>

          {hasSavedPosition && (
            <button
              type="button"
              onClick={onResumeLastPosition}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#143A2E]/35 bg-[#FAF6EE] dark:border-[#C9A96E]/45 dark:bg-[#0D1613] px-4 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] hover:bg-[#EFE8DA] dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current shrink-0" />
              <span>أكمل من حيث توقفت</span>
            </button>
          )}
        </div>

        {metaLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
            <div className="h-8 w-8 rounded-full border-2 border-[#B08D57]/30 border-t-[#143A2E] dark:border-t-[#C9A96E] animate-spin" />
            <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
              جارٍ تحميل فهرس السور وصفحات مصحف المدينة…
            </p>
          </div>
        ) : metaError ? (
          <div className="rounded-2xl border border-[#B08D57]/30 bg-[#FAF6EE] dark:bg-[#0D1613] p-5 text-center space-y-3">
            <p className="text-sm text-[#2C3A33] dark:text-[#D5DDD8]">{metaError}</p>
            <button
              type="button"
              onClick={onRetryMeta}
              className="min-h-[44px] rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-sm font-bold cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : selectedSurah ? (
          /* Step 2: Pick a face inside the chosen surah */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#B08D57]/20">
              <button
                type="button"
                onClick={() => setSelectedSurah(null)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3.5 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] cursor-pointer whitespace-nowrap"
              >
                <ChevronRight className="h-4 w-4" />
                <span>تغيير السورة</span>
              </button>

              <div className="text-left sm:text-right">
                <div className="text-base sm:text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                  {selectedSurah.cleanName}
                </div>
                <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
                  {toArabicDigits(selectedSurah.totalFaces)}{' '}
                  {selectedSurah.totalFaces === 1 ? 'وجه' : selectedSurah.totalFaces === 2 ? 'وجهان' : selectedSurah.totalFaces <= 10 ? 'أوجه' : 'وجهًا'}{' '}
                  · تبدأ من صفحة {toArabicDigits(selectedSurah.startPage)}
                </div>
              </div>
            </div>

            <p className="text-xs sm:text-sm font-semibold text-[#5E6D65] dark:text-[#A4B3AB]">
              اختر الوجه الذي تريد حفظه من {selectedSurah.cleanName}:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[460px] overflow-y-auto pl-1">
              {Array.from({ length: selectedSurah.totalFaces }, (_, idx) => {
                const faceNumber = idx + 1;
                const pageNum = faceToMushafPage(selectedSurah.startPage, faceNumber);
                const key = getFaceKey(selectedSurah.number, faceNumber);
                const finishedRec = progress.finishedFaces[key];
                const isLastFace =
                  progress.lastSurahNumber === selectedSurah.number &&
                  progress.lastFaceNumber === faceNumber;

                return (
                  <button
                    key={faceNumber}
                    type="button"
                    onClick={() => onSelectFace(selectedSurah, faceNumber)}
                    className={`min-h-[58px] flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-right transition-colors cursor-pointer ${
                      finishedRec
                        ? 'border-[#143A2E]/40 bg-[#EFF5F1] dark:border-[#C9A96E]/45 dark:bg-[#152821]'
                        : isLastFace
                        ? 'border-[#C9A96E] bg-[#F7F1E3] dark:border-[#C9A96E] dark:bg-[#1C271F]'
                        : 'border-[#B08D57]/25 bg-[#FAF6EE] hover:border-[#143A2E]/45 dark:bg-[#0D1613] dark:hover:border-[#C9A96E]/45'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0] truncate">
                        {formatFaceOrdinalArabic(faceNumber)}
                      </div>
                      <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
                        صفحة {toArabicDigits(pageNum)}
                        {isLastFace ? ' · موضعك الأخير' : ''}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {finishedRec ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#143A2E] dark:text-[#8CD6B1]">
                          <Check className="h-4 w-4" />
                          <span>تم</span>
                        </span>
                      ) : (
                        <ChevronLeft className="h-4 w-4 text-[#8A6D3B] dark:text-[#C9A96E]" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* Step 1: Pick a Surah from the 114-surah list */
          <div className="space-y-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8A6D3B] dark:text-[#C9A96E]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم السورة أو رقمها (مثل: البقرة، الملك، ٢)…"
                className="w-full min-h-[46px] rounded-2xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] pr-10 pl-4 text-sm text-[#1B2621] dark:text-[#EFEAE0] placeholder:text-[#7A8780] focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[460px] overflow-y-auto pl-1">
              {filteredSurahs.map((surah) => {
                const doneCount = finishedCountBySurah[surah.number] || 0;
                const isCompleted = doneCount >= surah.totalFaces;

                return (
                  <button
                    key={surah.number}
                    type="button"
                    onClick={() => setSelectedSurah(surah)}
                    className={`min-h-[60px] flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-right transition-colors cursor-pointer ${
                      isCompleted
                        ? 'border-[#143A2E]/40 bg-[#EFF5F1] dark:border-[#C9A96E]/45 dark:bg-[#152821]'
                        : 'border-[#B08D57]/25 bg-[#FAF6EE] hover:border-[#143A2E]/45 dark:bg-[#0D1613] dark:hover:border-[#C9A96E]/45'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-9 w-9 shrink-0 rounded-xl bg-[#143A2E]/10 dark:bg-[#C9A96E]/15 flex items-center justify-center text-xs font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
                        {toArabicDigits(surah.number)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0] truncate">
                          {surah.cleanName}
                        </div>
                        <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
                          {toArabicDigits(surah.totalFaces)}{' '}
                          {surah.totalFaces === 1 ? 'وجه' : surah.totalFaces === 2 ? 'وجهان' : surah.totalFaces <= 10 ? 'أوجه' : 'وجهًا'}{' '}
                          · ص {toArabicDigits(surah.startPage)}
                          {doneCount > 0
                            ? ` · أتممت ${toArabicDigits(doneCount)}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isCompleted ? (
                        <Check className="h-4 w-4 text-[#143A2E] dark:text-[#8CD6B1]" />
                      ) : (
                        <BookOpen className="h-4 w-4 text-[#8A6D3B] dark:text-[#C9A96E] opacity-75" />
                      )}
                    </div>
                  </button>
                );
              })}

              {filteredSurahs.length === 0 && (
                <div className="col-span-full py-10 text-center text-sm text-[#64726A] dark:text-[#9AA8A0]">
                  لا توجد سورة مطابقة للبحث «{searchQuery}»
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
