import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Check } from 'lucide-react';
import { adhkarFor } from '../data/adhkar';
import { AdhanNative, isNativeApp } from '../native/adhanNative';

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);

export default function AdhkarView({ kind, onClose }: { kind: 'morning' | 'evening'; onClose: () => void }) {
  const items = useMemo(() => adhkarFor(kind), [kind]);
  const [left, setLeft] = useState<number[]>(() => items.map((d) => d.count));
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const doneCount = left.filter((x) => x === 0).length;
  const allDone = doneCount === items.length;

  // keep the screen on while reading
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    if (isNativeApp()) {
      void AdhanNative.keepAwake({ on: true }).catch(() => {});
    } else {
      const nav = navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } };
      nav.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    }
    return () => {
      if (isNativeApp()) void AdhanNative.keepAwake({ on: false }).catch(() => {});
      else void lock?.release().catch(() => {});
    };
  }, []);

  const tap = (i: number) => {
    setLeft((prev) => {
      if (prev[i] === 0) return prev;
      const next = [...prev];
      next[i] -= 1;
      if (next[i] === 0) {
        const j = next.findIndex((x, k) => k > i && x > 0);
        if (j >= 0) setTimeout(() => refs.current[j]?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
      }
      return next;
    });
    try { navigator.vibrate?.(15); } catch { /* ignore */ }
  };

  const title = kind === 'morning' ? 'أذكار الصباح' : 'أذكار المساء';

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#F7F6F2] dark:bg-[#0D1613]" dir="rtl">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#B08D57]/25 bg-[#FDFBF5] dark:bg-[#13201B]">
        <div>
          <div className="text-xl font-bold text-[#143A2E] dark:text-[#F4E3BC]">{title}</div>
          <div className="text-xs text-[#7A6238] dark:text-[#C9A96E]">
            {allDone ? 'أتممت الأذكار.. تقبّل الله منك' : `أتممت ${toAr(doneCount)} من ${toAr(items.length)} · المس الذكر بعد قراءته`}
          </div>
        </div>
        <button type="button" onClick={onClose} className="h-10 w-10 rounded-full flex items-center justify-center border border-[#B08D57]/40 text-[#143A2E] dark:text-[#EFEAE0]" aria-label="إغلاق">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="h-1.5 bg-[#B08D57]/15">
        <div className="h-full bg-[#143A2E] dark:bg-[#C9A96E] transition-all" style={{ width: `${(doneCount / items.length) * 100}%` }} />
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {items.map((d, i) => {
          const done = left[i] === 0;
          return (
            <div
              key={d.id}
              ref={(el) => { refs.current[i] = el; }}
              onClick={() => tap(i)}
              className={`rounded-3xl border p-4 cursor-pointer select-none transition-all ${done
                ? 'opacity-50 border-[#143A2E]/20 bg-[#143A2E]/5 dark:border-[#C9A96E]/20'
                : 'border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] active:scale-[0.99]'}`}
            >
              <p className="text-[19px] leading-[2.1] text-[#1B2621] dark:text-[#EFEAE0]">{d.text}</p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-xs text-[#7A6238] dark:text-[#C9A96E]">{d.source}</span>
                <span className={`min-w-[64px] h-9 px-3 rounded-full flex items-center justify-center gap-1 text-sm font-bold ${done
                  ? 'bg-[#143A2E] text-white dark:bg-[#C9A96E] dark:text-[#0D1613]'
                  : 'bg-[#143A2E]/10 text-[#143A2E] dark:bg-[#C9A96E]/15 dark:text-[#F4E3BC]'}`}>
                  {done ? <Check className="h-4 w-4" /> : d.count > 1 ? `${toAr(left[i])} / ${toAr(d.count)}` : 'مرة'}
                </span>
              </div>
            </div>
          );
        })}
        {allDone && (
          <button type="button" onClick={onClose} className="w-full rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] py-4 text-lg font-bold">
            تمّ بحمد الله
          </button>
        )}
      </div>
    </div>
  );
}
