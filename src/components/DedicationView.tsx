import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { LineDotDivider } from './Ornaments';
import { PWAInstallButton } from './PWAInstallButton';

interface DedicationViewProps {
  mode: 'splash' | 'about';
  onClose: () => void;
}

export const DedicationView: React.FC<DedicationViewProps> = ({ mode, onClose }) => {
  if (mode === 'splash') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#FAF6EE] dark:bg-[#0D1613] p-5 overflow-y-auto">
        <div className="relative w-full max-w-xl rounded-3xl border-2 border-[#B08D57]/40 bg-[#FDFBF5] dark:bg-[#13201B] px-6 sm:px-10 py-10 sm:py-12 text-center shadow-xl">
          <div
            className="pointer-events-none absolute inset-2 rounded-2xl border border-[#B08D57]/20 dark:border-[#C9A96E]/15"
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col items-center space-y-6">
            <img
              src="/icon-512.png"
              alt="وقف العتيق"
              className="h-20 w-20 rounded-2xl object-cover shadow-sm"
            />

            <div className="space-y-1">
              <h1 className="text-3xl sm:text-4xl font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                وقف العتيق
              </h1>
              <p className="text-sm text-[#7A6238] dark:text-[#C9A96E]">
                المصحف الشريف · مواقيت الصلاة · القبلة
              </p>
            </div>

            <LineDotDivider className="w-full" />

            {/* Verbatim Dedication Text */}
            <div className="space-y-4 text-lg sm:text-xl leading-loose font-semibold text-[#1B2621] dark:text-[#F2ECE1] max-w-lg">
              <p>
                هذا المصحف وقفٌ لله تعالى عن عبدالله بن حمد بن محمد العتيق، وعن والديه، وزوجاته،
                وذريته وأبنائهم.
              </p>
              <p>نسأل الله أن يتقبّله منهم، وأن يجعله في موازين حسناتهم.</p>
              <p className="text-[#143A2E] dark:text-[#C9A96E] font-bold">
                لا تنسونا من صالح دعائكم.
              </p>
            </div>

            <LineDotDivider className="w-full" />

            <p className="text-xs sm:text-sm text-[#64726A] dark:text-[#9AA8A0]">
              مجاني بالكامل · بدون إعلانات · بدون تسجيل دخول
            </p>

            <button
              type="button"
              onClick={onClose}
              className="w-full max-w-xs min-h-[56px] flex items-center justify-center gap-2.5 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 text-lg font-bold hover:bg-[#1B4D3E] dark:hover:bg-[#d6b981] transition-colors cursor-pointer"
            >
              <BookOpen className="h-5 w-5" />
              <span>الدخول إلى المصحف</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
    >
      <div className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#13201B] p-6 sm:p-8 pb-safe shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-[#B08D57]/20">
          <h2
            id="about-modal-title"
            className="text-xl font-bold text-[#143A2E] dark:text-[#EFEAE0]"
          >
            عن تطبيق «وقف العتيق»
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5A6760] hover:bg-black/5 dark:text-[#B8C4BD] dark:hover:bg-white/10 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center text-center space-y-5">
          <img
            src="/icon-512.png"
            alt="وقف العتيق"
            className="h-16 w-16 rounded-2xl object-cover shadow-sm"
          />

          <LineDotDivider className="w-full" />

          {/* Verbatim Dedication Text */}
          <div className="space-y-3.5 text-lg sm:text-xl leading-loose font-semibold text-[#1B2621] dark:text-[#F2ECE1]">
            <p>
              هذا المصحف وقفٌ لله تعالى عن عبدالله بن حمد بن محمد العتيق، وعن والديه، وزوجاته،
              وذريته وأبنائهم.
            </p>
            <p>نسأل الله أن يتقبّله منهم، وأن يجعله في موازين حسناتهم.</p>
            <p className="text-[#143A2E] dark:text-[#C9A96E] font-bold">
              لا تنسونا من صالح دعائكم.
            </p>
          </div>

          <LineDotDivider className="w-full" />

          <div className="w-full rounded-2xl border border-[#B08D57]/25 bg-[#F4EDE0]/75 dark:bg-[#0D1613] p-4 text-right space-y-2 text-sm text-[#3F4E46] dark:text-[#C5D1CA]">
            <p>· مجاني بالكامل، خالٍ تمامًا من الإعلانات، ولا يتطلب تسجيل دخول.</p>
            <p>· المصحف الشريف: مصحف المدينة النبوية برواية حفص مع تلاوة الشيخ مشاري العفاسي.</p>
            <p>· مواقيت الصلاة: محسوبة محليًا وفق تقويم أم القرى (مع ١٢٠ دقيقة للعشاء في رمضان).</p>
            <p>· يعمل دون اتصال بالإنترنت للمصحف كاملًا والمواقيت والقبلة بعد الحفظ الأول.</p>
          </div>

          <div className="w-full pt-1 space-y-2.5">
            <PWAInstallButton variant="full" />
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] rounded-xl border border-[#B08D57]/35 text-base font-semibold text-[#143A2E] dark:text-[#EFEAE0] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
