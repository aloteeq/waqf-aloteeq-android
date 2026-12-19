import React, { useState } from 'react';
import { BookCheck, Check, ScanLine, ShieldCheck } from 'lucide-react';
import { LineDotDivider } from '../Ornaments';

interface HifzOnboardingProps {
  onCompleteName: (name: string) => void;
  onOpenReceiveTransfer: () => void;
}

/**
 * First-open welcome screen for the Hifz section:
 * Asks ONLY for the user's name. All progress is stored locally on-device and works offline.
 */
export const HifzOnboarding: React.FC<HifzOnboardingProps> = ({
  onCompleteName,
  onOpenReceiveTransfer,
}) => {
  const [name, setName] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    onCompleteName(cleaned);
  };

  return (
    <div className="mx-auto w-full max-w-xl px-4 sm:px-6 py-6 sm:py-10">
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#13201B] p-6 sm:p-8 space-y-6"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]">
            <BookCheck className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              قسم الحفظ والورد اليومي
            </h1>
            <p className="text-xs sm:text-sm text-[#64726A] dark:text-[#9AA8A0]">
              خطة ٢٠ جزءًا قبل رمضان · الورد اليومي · مراجعة التراويح
            </p>
          </div>
        </div>

        <LineDotDivider />

        <div className="space-y-3">
          <label
            htmlFor="hifz-first-name"
            className="block text-lg sm:text-xl font-bold text-[#143A2E] dark:text-[#EFEAE0]"
          >
            ما اسمك؟
          </label>
          <p className="text-sm text-[#5E6D65] dark:text-[#A4B3AB] leading-relaxed">
            اكتب اسمك فقط لنرحّب بك ونبدأ فورًا — جميع بياناتك وتقدّمك يُحفظ على جهازك ويعمل بدون إنترنت.
          </p>
          <input
            id="hifz-first-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="مثال: عبدالله"
            autoFocus
            className="w-full min-h-[54px] rounded-2xl border border-[#B08D57]/40 bg-[#FAF6EE] dark:bg-[#0D1613] px-4 text-lg font-bold text-[#1B2621] dark:text-[#EFEAE0] placeholder:text-[#8A968F] focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E]"
          />
        </div>

        <button
          type="submit"
          disabled={!name.trim()}
          className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] text-base font-bold hover:opacity-95 disabled:opacity-45 transition-opacity cursor-pointer"
        >
          <Check className="h-5 w-5" />
          <span>ابدأ الآن</span>
        </button>

        <div className="pt-3 border-t border-[#B08D57]/20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs text-[#64726A] dark:text-[#9AA8A0]">
            <ShieldCheck className="h-4 w-4 text-[#B08D57] shrink-0" />
            <span>حفظ محلي كامل بدون إنترنت</span>
          </div>

          <button
            type="button"
            onClick={onOpenReceiveTransfer}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#B08D57]/40 px-3.5 text-xs sm:text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap"
          >
            <ScanLine className="h-4 w-4" />
            <span>استلام تقدّمي من جهاز آخر</span>
          </button>
        </div>
      </form>
    </div>
  );
};
