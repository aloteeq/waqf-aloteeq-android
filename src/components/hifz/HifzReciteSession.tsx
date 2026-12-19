import React, { useState } from 'react';
import { Check, Eye, RotateCcw, X } from 'lucide-react';
import type { HifzReciteGrade, HifzWirdKind, QuranAyah } from '../../types';
import {
  extractFirstTwoWordsHint,
  stripApiBasmalahForRecitation,
  type RecitationEvaluationOutcome,
  type WirdPortionData,
} from '../../services/hifzService';
import { formatUthmaniForHafs, toArabicDigits } from '../../utils/arabic';
import { AyahEndMedallion, LineDotDivider } from '../Ornaments';

interface HifzReciteSessionProps {
  studentName: string;
  kind: HifzWirdKind;
  portion: WirdPortionData;
  onFinish: (
    results: Array<{ ayah: QuranAyah; grade: HifzReciteGrade }>
  ) => RecitationEvaluationOutcome;
  onClose: () => void;
}

function renderHafsWithWaqf(text: string): React.ReactNode {
  const formatted = formatUthmaniForHafs(text);
  const parts = formatted.split(/([ \u00A0]?[\u06D6-\u06DC\u06E9])/g);
  if (parts.length === 1) return formatted;
  return parts.map((part, idx) => {
    if (!part) return null;
    if (idx % 2 === 1) {
      return (
        <span key={idx} className="waqf">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const HifzReciteSession: React.FC<HifzReciteSessionProps> = ({
  studentName,
  kind,
  portion,
  onFinish,
  onClose,
}) => {
  const ayahs = portion.ayahs;
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [revealed, setRevealed] = useState<boolean>(false);
  const [results, setResults] = useState<Array<{ ayah: QuranAyah; grade: HifzReciteGrade }>>([]);
  const [outcome, setOutcome] = useState<RecitationEvaluationOutcome | null>(null);

  const currentAyah = ayahs[currentIndex];
  const totalCount = ayahs.length;

  const handleGrade = (grade: HifzReciteGrade) => {
    if (!currentAyah) return;
    const nextResults = [...results, { ayah: currentAyah, grade }];
    setResults(nextResults);

    if (currentIndex + 1 < totalCount) {
      setCurrentIndex((i) => i + 1);
      setRevealed(false);
    } else {
      const evaluated = onFinish(nextResults);
      setOutcome(evaluated);
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setRevealed(false);
    setResults([]);
    setOutcome(null);
  };

  if (totalCount === 0) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-8 text-center space-y-4">
        <p className="text-base text-[#5E6D65] dark:text-[#A4B3AB]">
          لا توجد آيات متاحة للتسميع في هذا الورد حاليًا.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[46px] rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 text-sm font-bold cursor-pointer"
        >
          العودة إلى ورد اليوم
        </button>
      </div>
    );
  }

  // Final Session Summary Screen
  if (outcome) {
    const failedNew = kind === 'new' && !outcome.passedNewMemorization;
    const perfect = outcome.wrongCount === 0 && outcome.hesitatedCount === 0;

    let encouragement = '';
    if (failedNew) {
      encouragement = `نعيده غدًا بإذن الله يا ${studentName}، فالمراجعة والتكرار هما سرّ رسوخ القرآن في الصدر.`;
    } else if (perfect) {
      encouragement = `ما شاء الله تبارك الله يا ${studentName}! تسميع متقن بلا أخطاء، ثبّتك الله وزادك من فضله.`;
    } else if (outcome.wrongCount === 0) {
      encouragement = `أحسنت يا ${studentName}! أداء ممتاز، والآيات التي تردّدت فيها سنعيدها في مراجعة الأيام القادمة حتى ترسخ تمامًا.`;
    } else {
      encouragement = `بارك الله في جهدك يا ${studentName}! أنجزت الورد، وأضفنا مواضع الخطأ والتردد إلى مراجعتك القادمة لتثبيتها.`;
    }

    return (
      <div className="mx-auto w-full max-w-2xl px-4 sm:px-6 py-5 sm:py-8">
        <div className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-6 sm:p-8 space-y-6 text-center">
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
              ملخص التسميع · {portion.title}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              {failedNew ? 'نعيده غدًا بإذن الله' : 'أتممت التسميع بحمد الله'}
            </h2>
            <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB]">
              {portion.rangeSummary}
            </p>
          </div>

          {/* 3 Clean Summary Counters */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[#143A2E]/20 bg-[#143A2E]/8 dark:border-[#C9A96E]/25 dark:bg-[#192D25] p-3.5 space-y-1">
              <div className="text-2xl sm:text-3xl font-bold text-[#143A2E] dark:text-[#7ED0A7] tabular-nums">
                {toArabicDigits(outcome.correctCount)}
              </div>
              <div className="text-xs font-semibold text-[#4C5B53] dark:text-[#B8C4BD]">
                صحيح
              </div>
            </div>

            <div className="rounded-2xl border border-[#B08D57]/30 bg-[#F4EDE0]/75 dark:bg-[#231F14] p-3.5 space-y-1">
              <div className="text-2xl sm:text-3xl font-bold text-[#9A6B16] dark:text-[#E8CE97] tabular-nums">
                {toArabicDigits(outcome.hesitatedCount)}
              </div>
              <div className="text-xs font-semibold text-[#6E5A35] dark:text-[#D5C39C]">
                تردّدت
              </div>
            </div>

            <div className="rounded-2xl border border-[#9E1B32]/25 bg-[#9E1B32]/8 dark:bg-[#2B171B] p-3.5 space-y-1">
              <div className="text-2xl sm:text-3xl font-bold text-[#9E1B32] dark:text-[#F28B82] tabular-nums">
                {toArabicDigits(outcome.wrongCount)}
              </div>
              <div className="text-xs font-semibold text-[#7A2B36] dark:text-[#E5AEB3]">
                أخطأت
              </div>
            </div>
          </div>

          <LineDotDivider />

          <p className="text-base leading-relaxed text-[#2C3A33] dark:text-[#E2EAE5]">
            {encouragement}
          </p>

          {failedNew && (
            <p className="text-xs text-[#7A5B2A] dark:text-[#E8CE97]">
              لا يُعتمد الحفظ الجديد منجزًا إلا عند تسميعه بأقل من خطأين؛ لذا سيبقى هذا المقدار في ورد الغد حتى يتقن.
            </p>
          )}

          {outcome.masteredWeakCount > 0 && (
            <p className="text-xs font-semibold text-[#143A2E] dark:text-[#8CD6B1]">
              تم تثبيت {toArabicDigits(outcome.masteredWeakCount)} آية بعد قراءتها صحيحة مرتين متتاليتين.
            </p>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            {failedNew && (
              <button
                type="button"
                onClick={handleRestart}
                className="w-full sm:w-auto min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-[#143A2E]/35 bg-[#F4EDE0] text-[#143A2E] dark:border-[#C9A96E]/45 dark:bg-[#192B24] dark:text-[#EFEAE0] px-5 text-sm font-bold cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>أعد التسميع الآن</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-7 text-sm sm:text-base font-bold cursor-pointer"
            >
              <Check className="h-4 w-4" />
              <span>العودة إلى ورد اليوم</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Active Recitation Card
  const hintTwoWords = extractFirstTwoWordsHint(currentAyah);
  const fullVerseText = stripApiBasmalahForRecitation(currentAyah);
  const progressPercent = ((currentIndex + 1) / totalCount) * 100;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 sm:px-6 py-4 sm:py-7">
      <div className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-7 space-y-5">
        {/* Session Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0] truncate">
              تسميع · {portion.title}
            </div>
            <div className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
              {currentAyah.surah.name} · الآية {toArabicDigits(currentAyah.numberInSurah)} · صفحة{' '}
              {toArabicDigits(currentAyah.page)}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] flex items-center gap-1 rounded-xl border border-[#B08D57]/30 px-3 text-xs font-bold text-[#5E6D65] dark:text-[#A4B3AB] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
            <span>خروج</span>
          </button>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#64726A] dark:text-[#9AA8A0] tabular-nums">
            <span>
              الآية {toArabicDigits(currentIndex + 1)} من {toArabicDigits(totalCount)}
            </span>
            <span>
              صحيح: {toArabicDigits(results.filter((r) => r.grade === 'correct').length)}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#B08D57]/20">
            <div
              className="h-full rounded-full bg-[#143A2E] dark:bg-[#C9A96E] transition-all duration-200"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Verse Stage (Hidden with 2-word hint OR Fully Revealed) */}
        <div className="rounded-2xl border border-[#B08D57]/30 bg-[#FFFDF5] dark:bg-[#0F1B16] p-5 sm:p-7 min-h-[200px] flex flex-col items-center justify-center text-center space-y-4">
          {!revealed ? (
            <>
              <p className="text-xs font-semibold text-[#8A6D3B] dark:text-[#C9A96E]">
                بداية الآية للتذكير — سمّع الآية غيبًا ثم اكشفها للمقارنة
              </p>
              <p
                dir="rtl"
                className="font-quran text-2xl sm:text-3xl leading-[2.2] text-[#143A2E] dark:text-[#F2ECE1]"
              >
                {renderHafsWithWaqf(hintTwoWords)} <span className="text-[#B08D57]">…</span>
              </p>
            </>
          ) : (
            <div className="w-full space-y-3">
              <p className="text-xs font-semibold text-[#64726A] dark:text-[#9AA8A0]">
                قارن تلاوتك بالآية الكريمة ثم قيّم نفسك بصدق
              </p>
              <p
                dir="rtl"
                className="font-quran text-2xl sm:text-3xl leading-[2.25] text-[#1A241F] dark:text-[#F2ECE1] text-center"
              >
                {renderHafsWithWaqf(fullVerseText)}
                <AyahEndMedallion numberInSurah={currentAyah.numberInSurah} />
              </p>
            </div>
          )}
        </div>

        {/* Controls */}
        {!revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="w-full min-h-[54px] flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] text-base font-bold hover:opacity-95 transition-opacity cursor-pointer"
          >
            <Eye className="h-5 w-5" />
            <span>اكشف الآية</span>
          </button>
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => handleGrade('correct')}
              className="min-h-[54px] rounded-2xl bg-[#143A2E] text-[#FAF6EE] hover:bg-[#1B4D3E] dark:bg-[#1F5946] dark:hover:bg-[#276D56] text-sm sm:text-base font-bold transition-colors cursor-pointer"
            >
              صحيح
            </button>
            <button
              type="button"
              onClick={() => handleGrade('hesitated')}
              className="min-h-[54px] rounded-2xl border border-[#B08D57]/60 bg-[#F4E7CC] text-[#785314] hover:bg-[#ECD9B2] dark:bg-[#2E2514] dark:text-[#E8CE97] dark:hover:bg-[#3A2F19] text-sm sm:text-base font-bold transition-colors cursor-pointer"
            >
              تردّدت
            </button>
            <button
              type="button"
              onClick={() => handleGrade('wrong')}
              className="min-h-[54px] rounded-2xl border border-[#b3261e]/40 bg-[#FCEAE8] text-[#9E1B32] hover:bg-[#F8D8D4] dark:bg-[#31171B] dark:text-[#F28B82] dark:hover:bg-[#3E1D22] text-sm sm:text-base font-bold transition-colors cursor-pointer"
            >
              أخطأت
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
