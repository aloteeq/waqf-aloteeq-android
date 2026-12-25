import { Moon, Sun, Sunset } from 'lucide-react';

interface Props {
  adhkarOn: boolean;
  witrOn: boolean;
  fadeOn: boolean;
  onToggleFade: (v: boolean) => void;
  onToggleAdhkar: (v: boolean) => void;
  onToggleWitr: (v: boolean) => void;
  onOpenAdhkar: (k: 'morning' | 'evening') => void;
}

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className="w-full flex items-center justify-between gap-3 rounded-2xl border border-[#B08D57]/25 px-4 py-3 text-right">
      <div>
        <div className="text-base font-bold text-[#1B2621] dark:text-[#EFEAE0]">{label}</div>
        <div className="text-xs text-[#7A6238] dark:text-[#C9A96E] mt-0.5">{hint}</div>
      </div>
      <span className={`shrink-0 w-12 h-7 rounded-full p-1 transition-colors ${on ? 'bg-[#143A2E] dark:bg-[#C9A96E]' : 'bg-[#B08D57]/30'}`}>
        <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${on ? '-translate-x-5' : ''}`} />
      </span>
    </button>
  );
}

export default function ExtrasCard({ adhkarOn, witrOn, fadeOn, onToggleFade, onToggleAdhkar, onToggleWitr, onOpenAdhkar }: Props) {
  return (
    <section className="mx-4 mb-6 rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-4 sm:p-5 space-y-3" dir="rtl">
      <h3 className="text-lg font-bold text-[#143A2E] dark:text-[#F4E3BC]">الأذكار وقيام الليل</h3>
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" onClick={() => onOpenAdhkar('morning')} className="min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] font-bold">
          <Sun className="h-5 w-5" />أذكار الصباح
        </button>
        <button type="button" onClick={() => onOpenAdhkar('evening')} className="min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] font-bold">
          <Sunset className="h-5 w-5" />أذكار المساء
        </button>
      </div>
      <Toggle on={adhkarOn} onChange={onToggleAdhkar} label="تذكير بالأذكار" hint="أذكار الصباح بعد الفجر بنصف ساعة، والمساء بعد العصر بنصف ساعة" />
      <Toggle on={fadeOn} onChange={onToggleFade} label="الأذان يخفّ تدريجياً" hint="بصوت كامل في التكبير والشهادتين، ثم ينخفض شيئاً فشيئاً حتى آخره" />
      <Toggle on={witrOn} onChange={onToggleWitr} label="تنبيه صلاة الوتر" hint="عند دخول الثلث الأخير من الليل" />
      <p className="flex items-center gap-1.5 text-xs text-[#7A6238] dark:text-[#C9A96E]"><Moon className="h-4 w-4" />الثلث الأخير يُحسب بين المغرب والفجر لمدينتك.</p>
    </section>
  );
}
