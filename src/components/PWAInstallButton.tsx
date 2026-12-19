import React, { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'full'
            ? 'w-full min-h-[48px] flex items-center justify-center gap-2.5 rounded-xl bg-[#143A2E] text-[#FAF6EE] px-5 py-3 text-base font-semibold hover:bg-[#1B4D3E] dark:bg-[#C9A96E] dark:text-[#0D1613] dark:hover:bg-[#d6b981] transition-colors cursor-pointer whitespace-nowrap'
            : 'min-h-[40px] flex items-center gap-1.5 rounded-xl border border-[#B08D57]/45 bg-[#143A2E] text-[#FAF6EE] px-3 py-1.5 text-sm font-semibold hover:bg-[#1B4D3E] dark:bg-[#C9A96E] dark:text-[#0D1613] transition-colors cursor-pointer whitespace-nowrap shrink-0'
        }
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS || variant === 'full') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'full'
              ? 'w-full min-h-[48px] flex items-center justify-center gap-2.5 rounded-xl border border-[#143A2E]/25 bg-[#143A2E]/8 text-[#143A2E] px-5 py-3 text-base font-semibold hover:bg-[#143A2E]/15 dark:border-[#C9A96E]/35 dark:bg-[#C9A96E]/10 dark:text-[#EFEAE0] transition-colors cursor-pointer whitespace-nowrap'
              : 'min-h-[40px] flex items-center gap-1.5 rounded-xl border border-[#B08D57]/40 px-3 py-1.5 text-sm font-semibold text-[#143A2E] dark:text-[#EFEAE0] hover:bg-[#143A2E]/5 dark:hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap shrink-0'
          }
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>تثبيت على الشاشة الرئيسية</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
          >
            <div className="w-full max-w-md rounded-2xl border border-[#B08D57]/30 bg-[#FAF6EE] dark:bg-[#13201B] p-6 shadow-2xl text-right">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#B08D57]/20">
                <h3
                  id="install-guide-title"
                  className="text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]"
                >
                  تثبيت «وقف العتيق» على الشاشة الرئيسية
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5A6760] hover:bg-black/5 dark:text-[#B8C4BD] dark:hover:bg-white/10 cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-4 text-base leading-relaxed text-[#2C3A33] dark:text-[#D9E0DC]">
                {isIOS ? (
                  <>
                    <p className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#143A2E] text-sm font-bold text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]">
                        ١
                      </span>
                      <span>
                        اضغط على زر <strong>المشاركة</strong>{' '}
                        <Share className="inline h-4 w-4 mx-1 text-[#143A2E] dark:text-[#C9A96E]" />{' '}
                        في شريط متصفح Safari السفلي.
                      </span>
                    </p>
                    <p className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#143A2E] text-sm font-bold text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]">
                        ٢
                      </span>
                      <span>
                        مرّر للأسفل واختر <strong>إضافة إلى الصفحة الرئيسية</strong>{' '}
                        <PlusSquare className="inline h-4 w-4 mx-1 text-[#143A2E] dark:text-[#C9A96E]" />
                        ، ثم اضغط <strong>إضافة</strong>.
                      </span>
                    </p>
                  </>
                ) : (
                  <p>
                    يمكنك تثبيت «وقف العتيق» كتطبيق مستقل من قائمة المتصفح (النقاط الثلاث أعلى المتصفح) ثم
                    اختيار <strong>تثبيت التطبيق</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>
                    ليعمل معك بسلاسة حتى بدون إنترنت.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[48px] rounded-xl bg-[#143A2E] text-[#FAF6EE] text-base font-semibold hover:bg-[#1B4D3E] dark:bg-[#C9A96E] dark:text-[#0D1613] transition-colors cursor-pointer"
              >
                حسنًا، فهمت
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
