import React, { useCallback, useEffect, useState } from 'react';
import { AdhanNative, isNativeApp, getExtra, FADE_KEY } from './adhanNative';

const SEEN_KEY = 'waqf_native_setup_done_v1';

type Status = {
  notificationsAllowed: boolean;
  exactAllowed: boolean;
  batteryOptimized: boolean;
  manufacturer: string;
};

export function NativeAdhanSetup({ forceOpen, onClose }: { forceOpen?: boolean; onClose?: () => void }) {
  const [open, setOpen] = useState<boolean>(false);
  const [status, setStatus] = useState<Status | null>(null);

  const refresh = useCallback(async () => {
    try {
      setStatus(await AdhanNative.status());
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    if (!isNativeApp()) return;
    let seen = false;
    try {
      seen = localStorage.getItem(SEEN_KEY) === '1';
    } catch {
      seen = false;
    }
    if (!seen || forceOpen) {
      setOpen(true);
      void refresh();
    }
  }, [forceOpen, refresh]);

  useEffect(() => {
    if (!open) return;
    const onVis = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [open, refresh]);

  if (!isNativeApp() || !open) return null;

  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // ignore
    }
    setOpen(false);
    onClose?.();
  };

  const isHuawei = /huawei|honor/i.test(status?.manufacturer || '');
  const isXiaomi = /xiaomi|redmi|poco/i.test(status?.manufacturer || '');
  const isSamsung = /samsung/i.test(status?.manufacturer || '');

  const Row = ({ ok, title, desc, action, onClick }: { ok: boolean; title: string; desc: string; action: string; onClick: () => void }) => (
    <div className="flex items-start gap-3 rounded-2xl border border-emerald-900/10 bg-white/70 p-3 dark:bg-white/5">
      <div className={`mt-1 h-3 w-3 flex-none rounded-full ${ok ? 'bg-emerald-600' : 'bg-amber-500'}`} />
      <div className="flex-1">
        <div className="font-bold text-[15px]">{title}</div>
        <div className="text-[13px] opacity-75 leading-6">{desc}</div>
      </div>
      {!ok && (
        <button onClick={onClick} className="flex-none rounded-xl bg-emerald-800 px-3 py-2 text-[13px] font-bold text-white">
          {action}
        </button>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 p-3 sm:items-center" dir="rtl">
      <div className="w-full max-w-md rounded-3xl bg-[#FAF6EE] p-5 text-[#1f2a24] shadow-2xl dark:bg-[#0D1613] dark:text-[#EDE6D6]">
        <h2 className="mb-1 text-xl font-bold">ليؤذّن التطبيق وهو مغلق</h2>
        <p className="mb-4 text-[14px] leading-7 opacity-80">
          الأذان يعمل كمنبّه من داخل الجوال، حتى لو كان التطبيق مغلقًا أو الجوال على الصامت أو وضع الطيران. فعّل ما يلي مرة واحدة فقط:
        </p>
        <div className="space-y-2">
          <Row
            ok={!!status?.notificationsAllowed}
            title="الإشعارات"
            desc="لإظهار تنبيه الأذان وزر الإيقاف."
            action="السماح"
            onClick={async () => {
              await AdhanNative.requestNotifications();
              void refresh();
            }}
          />
          <Row
            ok={!!status?.exactAllowed}
            title="المنبّهات الدقيقة"
            desc="ليؤذّن في الدقيقة نفسها بلا تأخير."
            action="فتح"
            onClick={() => void AdhanNative.openExactAlarmSettings()}
          />
          <Row
            ok={!status?.batteryOptimized}
            title="البطارية"
            desc="اختر «عدم التحسين» أو «غير مقيّد» لتطبيق وقف العتيق."
            action="فتح"
            onClick={() => void AdhanNative.openBatterySettings()}
          />
          {(isHuawei || isXiaomi || isSamsung) && (
            <div className="rounded-2xl border border-amber-600/30 bg-amber-50 p-3 text-[13px] leading-7 text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">
              {isHuawei && (
                <>
                  <b>جوال هواوي:</b> من الإعدادات ← البطارية ← تشغيل التطبيقات، اختر «وقف العتيق» واجعله «إدارة يدوية»، وفعّل: التشغيل التلقائي، والتشغيل الثانوي، والتشغيل في الخلفية.
                </>
              )}
              {isXiaomi && (
                <>
                  <b>جوال شاومي:</b> فعّل «التشغيل التلقائي» لتطبيق وقف العتيق، واجعل توفير البطارية «بلا قيود».
                </>
              )}
              {isSamsung && (
                <>
                  <b>جوال سامسونج:</b> من إعدادات البطارية، أضف «وقف العتيق» إلى «التطبيقات التي لا تدخل في وضع السكون أبدًا».
                </>
              )}
              <button
                onClick={() => void AdhanNative.openManufacturerSettings()}
                className="mt-2 block rounded-xl bg-amber-700 px-3 py-2 font-bold text-white"
              >
                فتح الإعداد
              </button>
            </div>
          )}
        </div>
        <div className="mt-4 flex gap-2">
          <button
            onClick={() =>
              void AdhanNative.testAdhan({ sound: 'public/adhan_ali_mulla.mp3', title: 'تجربة الأذان', fade: getExtra(FADE_KEY, true) })
            }
            className="flex-1 rounded-2xl border border-emerald-800 px-4 py-3 font-bold text-emerald-900 dark:text-emerald-200"
          >
            تجربة الأذان
          </button>
          <button onClick={close} className="flex-1 rounded-2xl bg-emerald-800 px-4 py-3 font-bold text-white">
            تم
          </button>
        </div>
      </div>
    </div>
  );
}
