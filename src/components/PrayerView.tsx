import { isNativeApp } from '../native/adhanNative';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellOff,
  BellRing,
  Check,
  Clock,
  LocateFixed,
  MapPin,
  Monitor,
  Play,
  Search,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ActiveAdhanAlert,
  AlertablePrayerKey,
  CityLocation,
  ComputedPrayerTimes,
  MuezzinId,
  PrayerAlertMode,
  PrayerKey,
  PrayerSettings,
  PreReminderMinutes,
} from '../types';
import {
  ALERTABLE_PRAYERS,
  CITIES,
  getGregorianDateArabic,
  getHijriDateArabic,
  getPrayerAdhanInfo,
  MUEZZIN_OPTIONS,
  PRAYER_LABELS,
  prayerLabel,
} from '../services/prayerService';
import { formatCountdown, formatPrayerTimeArabic } from '../utils/arabic';
import { LineDotDivider } from './Ornaments';

interface PrayerViewProps {
  city: CityLocation;
  now: Date;
  computed: ComputedPrayerTimes;
  locationLoading: boolean;
  locationError: string | null;
  onRequestGPS: () => void;
  onSelectCity: (city: CityLocation) => void;
  settings: PrayerSettings;
  onUpdateSettings: (next: PrayerSettings) => void;
  onTestAdhan: (alert: ActiveAdhanAlert) => void;
  autoAdhanEnabled: boolean;
  audioUnlocked: boolean;
  onEnableAutoAdhan: () => Promise<void>;
  onDisableAutoAdhan: () => void;
  onOpenStandbyMode: () => void;
}

const MODE_LABELS: Record<PrayerAlertMode, string> = {
  adhan: 'أذان كامل',
  alert: 'تنبيه فقط',
  silent: 'صامت',
};

type PreviewTarget =
  | { type: 'prayer'; key: AlertablePrayerKey }
  | { type: 'muezzin'; id: MuezzinId };

export const PrayerView: React.FC<PrayerViewProps> = ({
  city,
  now,
  computed,
  locationLoading,
  locationError,
  onRequestGPS,
  onSelectCity,
  settings,
  onUpdateSettings,
  onTestAdhan,
  autoAdhanEnabled,
  audioUnlocked,
  onEnableAutoAdhan,
  onDisableAutoAdhan,
  onOpenStandbyMode,
}) => {
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () =>
      typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );

  // Audio preview state (shared for prayer speaker buttons & 15s muezzin preview buttons)
  const [playingTarget, setPlayingTarget] = useState<PreviewTarget | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewTimerRef = useRef<number | null>(null);

  const stopPreview = useCallback(() => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setPlayingTarget(null);
  }, []);

  useEffect(() => {
    return () => {
      stopPreview();
    };
  }, [stopPreview]);

  const startPreview = useCallback(
    (target: PreviewTarget, audioPath: string, fileName: string, maxSeconds?: number) => {
      stopPreview();
      setPreviewError(null);

      const audio = new Audio(audioPath);
      previewAudioRef.current = audio;
      setPlayingTarget(target);

      const onTimeUpdate = () => {
        if (maxSeconds && audio.currentTime >= maxSeconds) {
          stopPreview();
        }
      };

      audio.addEventListener('timeupdate', onTimeUpdate);
      audio.onended = () => {
        stopPreview();
      };
      audio.onerror = () => {
        stopPreview();
        setPreviewError(
          `ملف الأذان (${fileName}) غير متوفر بعد في مجلد public — أضف الملف الصوتي لتشغيله.`
        );
      };

      if (maxSeconds) {
        previewTimerRef.current = window.setTimeout(() => {
          stopPreview();
        }, maxSeconds * 1000 + 250);
      }

      void audio.play().catch(() => {
        stopPreview();
        setPreviewError(
          `تعذّر تشغيل ملف الأذان (${fileName})، تأكد من وجوده في مجلد public.`
        );
      });
    },
    [stopPreview]
  );

  const handleTogglePrayerSpeaker = (prayerKey: AlertablePrayerKey) => {
    if (playingTarget?.type === 'prayer' && playingTarget.key === prayerKey) {
      stopPreview();
      return;
    }
    const info = getPrayerAdhanInfo(prayerKey, settings.muezzin);
    startPreview({ type: 'prayer', key: prayerKey }, info.audioPath, info.fileName);
  };

  const handleToggleMuezzinPreview = (muezzinId: MuezzinId) => {
    if (playingTarget?.type === 'muezzin' && playingTarget.id === muezzinId) {
      stopPreview();
      return;
    }
    const option = MUEZZIN_OPTIONS.find((m) => m.id === muezzinId) ?? MUEZZIN_OPTIONS[0];
    startPreview({ type: 'muezzin', id: muezzinId }, option.audioPath, option.fileName, 15);
  };

  const hijriDate = useMemo(() => getHijriDateArabic(now), [now.toDateString()]);
  const gregorianDate = useMemo(() => getGregorianDateArabic(now), [now.toDateString()]);

  const remainingSeconds = Math.max(
    0,
    Math.floor((computed.nextPrayer.time.getTime() - now.getTime()) / 1000)
  );
  const countdownText = formatCountdown(remainingSeconds);

  const nextPrayerPhrase =
    computed.nextPrayer.key === 'sunrise'
      ? `باقي على الشروق:`
      : `باقي على صلاة ${computed.nextPrayer.nameAr}:`;

  const orderedPrayers: PrayerKey[] = [
    'fajr',
    'sunrise',
    'dhuhr',
    'asr',
    'maghrib',
    'isha',
  ];

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      setNotifPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore permission rejection
    }
  };

  const setPrayerMode = (key: AlertablePrayerKey, mode: PrayerAlertMode) => {
    onUpdateSettings({
      ...settings,
      modes: {
        ...settings.modes,
        [key]: mode,
      },
    });
  };

  const togglePreReminder = () => {
    onUpdateSettings({
      ...settings,
      preReminderEnabled: !settings.preReminderEnabled,
    });
  };

  const setPreReminder = (minutes: PreReminderMinutes) => {
    onUpdateSettings({
      ...settings,
      preReminderEnabled: true,
      preReminderMinutes: minutes,
    });
  };

  const setMuezzin = (muezzin: MuezzinId) => {
    onUpdateSettings({
      ...settings,
      muezzin,
    });
  };

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim();
    if (!q) return CITIES;
    return CITIES.filter((c) => c.nameAr.includes(q) || c.countryAr.includes(q));
  }, [cityQuery]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-4 sm:py-6 space-y-5">
      <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start space-y-5 lg:space-y-0">
        {/* Right Column (Primary in RTL): Location + Hero Next Prayer + 6 Times List */}
        <div className="lg:col-span-7 space-y-4">
          {/* Hero Next Prayer Card */}
          <section className="rounded-3xl bg-[#143A2E] text-[#FAF6EE] p-5 sm:p-7 border border-[#C9A96E]/30 space-y-5">
            {/* Location & Dates Row */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-lg sm:text-xl font-bold">
                  <MapPin className="h-5 w-5 text-[#C9A96E] shrink-0" />
                  <span>
                    {city.nameAr}
                    {city.countryAr ? `، ${city.countryAr}` : ''}
                  </span>
                </div>
                <div className="text-sm text-[#D7E3DC] space-y-0.5">
                  {hijriDate && <div>{hijriDate}</div>}
                  <div className="text-xs text-[#B4C8BE]">{gregorianDate}</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onRequestGPS}
                  disabled={locationLoading}
                  className="min-h-[44px] flex items-center gap-1.5 rounded-xl border border-[#C9A96E]/40 bg-white/8 px-3.5 text-sm font-semibold text-[#FAF6EE] hover:bg-white/15 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LocateFixed className="h-4 w-4 text-[#C9A96E]" />
                  <span>{locationLoading ? 'جارٍ التحديد...' : 'موقعي'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCityModalOpen(true)}
                  className="min-h-[44px] rounded-xl border border-[#C9A96E]/40 bg-white/8 px-3.5 text-sm font-semibold text-[#FAF6EE] hover:bg-white/15 transition-colors cursor-pointer whitespace-nowrap"
                >
                  تغيير المدينة
                </button>
              </div>
            </div>

            {locationError && (
              <div className="rounded-xl border border-[#C9A96E]/40 bg-black/20 px-3.5 py-2.5 text-sm text-[#F4E6C8] flex flex-wrap items-center justify-between gap-2">
                <span>{locationError}</span>
                <button
                  type="button"
                  onClick={() => setCityModalOpen(true)}
                  className="underline font-semibold cursor-pointer"
                >
                  اختر مدينة يدويًا
                </button>
              </div>
            )}

            <LineDotDivider className="opacity-75" />

            {/* Next Prayer Countdown */}
            <div className="text-center space-y-2 py-1">
              <p className="text-base sm:text-lg text-[#E6D7B7] font-semibold">
                {nextPrayerPhrase}
              </p>
              <div
                dir="ltr"
                className="text-4xl sm:text-5xl font-bold tracking-wider text-[#FAF6EE] tabular-nums"
              >
                {countdownText}
              </div>
              <p className="text-sm text-[#C7D7CF]">
                موعد {computed.nextPrayer.key === 'sunrise' ? 'الشروق' : `صلاة ${computed.nextPrayer.nameAr}`}{' '}
                {computed.nextPrayer.isTomorrow ? 'غدًا ' : ''}
                الساعة{' '}
                <strong className="text-[#FAF6EE]">
                  {formatPrayerTimeArabic(computed.nextPrayer.time)}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10 text-xs text-[#C7D7CF]">
              <span>طريقة الحساب: تقويم أم القرى</span>
              {computed.isRamadan ? (
                <span className="font-semibold text-[#E8CE97]">
                  توقيت رمضان: العشاء بعد المغرب بـ ١٢٠ دقيقة
                </span>
              ) : (
                <span>العشاء بعد المغرب بـ ٩٠ دقيقة (و١٢٠ في رمضان)</span>
              )}
            </div>
          </section>

          {/* Auto-Adhan Activation & Fullscreen Adhan Standby Mode Controls */}
          <section className="rounded-3xl border border-[#B08D57]/30 bg-[#FDFBF5] dark:bg-[#13201B] p-4 sm:p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {autoAdhanEnabled && audioUnlocked ? (
                <div className="min-h-[52px] flex items-center justify-between gap-2 rounded-2xl border border-[#143A2E]/30 bg-[#143A2E]/10 dark:border-[#C9A96E]/40 dark:bg-[#C9A96E]/14 px-4 py-2">
                  <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                    <Check className="h-5 w-5 shrink-0 text-[#143A2E] dark:text-[#C9A96E]" />
                    <span>الأذان التلقائي مفعّل</span>
                  </div>
                  <button
                    type="button"
                    onClick={onDisableAutoAdhan}
                    className="text-xs font-semibold text-[#7A6238] dark:text-[#C9A96E] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    إلغاء
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void onEnableAutoAdhan()}
                  className="min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-4 text-base font-bold hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  <BellRing className="h-5 w-5 shrink-0" />
                  <span>
                    {autoAdhanEnabled && !audioUnlocked
                      ? 'تفعيل صوت الأذان لهذه الجلسة'
                      : 'تفعيل الأذان التلقائي'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  stopPreview();
                  onOpenStandbyMode();
                }}
                className="min-h-[52px] flex items-center justify-center gap-2 rounded-2xl border border-[#143A2E]/35 bg-[#F4EDE0] text-[#143A2E] dark:border-[#C9A96E]/45 dark:bg-[#192B24] dark:text-[#EFEAE0] px-4 text-base font-bold hover:bg-[#EAE0CE] dark:hover:bg-[#21382F] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Monitor className="h-5 w-5 shrink-0 text-[#8A6D3B] dark:text-[#C9A96E]" />
                <span>وضع الأذان</span>
              </button>
            </div>

            <p className="text-xs text-center text-[#5E6D65] dark:text-[#9AA8A0]">
              {isNativeApp() ? 'يبقى الأذان مفعّلاً دائماً، ويؤذن حتى والتطبيق مغلق أو الجوال على الصامت.. إلى أن تضغط «إلغاء»' : 'يعمل الأذان التلقائي والتطبيق مفتوح أو في وضع الأذان'}
            </p>
          </section>

          {/* Daily Prayer Schedule List */}
          <section
            aria-label="مواقيت الصلوات اليوم"
            className="rounded-3xl border border-[#B08D57]/25 bg-[#FDFBF5] dark:bg-[#13201B] overflow-hidden"
          >
            <div className="divide-y divide-[#B08D57]/18">
              {orderedPrayers.map((key) => {
                const isNext =
                  computed.nextPrayer.key === key && !computed.nextPrayer.isTomorrow;
                const isAlertable = key !== 'sunrise';
                const alertableKey = key as AlertablePrayerKey;
                const mode = isAlertable ? settings.modes[alertableKey] : null;
                const isPlayingThisPrayer =
                  isAlertable &&
                  playingTarget?.type === 'prayer' &&
                  playingTarget.key === alertableKey;

                return (
                  <div
                    key={key}
                    className={`flex items-center justify-between gap-3 px-4 sm:px-6 min-h-[68px] py-3.5 transition-colors ${
                      isNext ? 'bg-[#143A2E]/10 dark:bg-[#C9A96E]/16' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                          isNext
                            ? 'bg-[#143A2E] dark:bg-[#C9A96E]'
                            : 'bg-[#B08D57]/35'
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-lg sm:text-xl font-bold ${
                              isNext
                                ? 'text-[#143A2E] dark:text-[#F4E3BC]'
                                : 'text-[#1B2621] dark:text-[#EFEAE0]'
                            }`}
                          >
                            {prayerLabel(key)}
                          </span>
                          {isNext && (
                            <span className="text-xs font-bold text-[#8A6D3B] dark:text-[#C9A96E]">
                              · الصلاة القادمة
                            </span>
                          )}
                        </div>
                        {isAlertable && mode && (
                          <div className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                            {MODE_LABELS[mode]}
                            {key === 'fajr' ? ' · أذان الشيخ علي ملا للفجر' : ''}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`text-lg sm:text-xl font-bold tabular-nums ${
                          isNext
                            ? 'text-[#143A2E] dark:text-[#F4E3BC]'
                            : 'text-[#1B2621] dark:text-[#EFEAE0]'
                        }`}
                      >
                        {formatPrayerTimeArabic(computed.times[key])}
                      </span>

                      {isAlertable && (
                        <button
                          type="button"
                          onClick={() => handleTogglePrayerSpeaker(alertableKey)}
                          title={
                            isPlayingThisPrayer
                              ? `إيقاف أذان ${PRAYER_LABELS[key]}`
                              : `تجربة أذان ${PRAYER_LABELS[key]}`
                          }
                          aria-label={
                            isPlayingThisPrayer
                              ? `إيقاف أذان صلاة ${PRAYER_LABELS[key]}`
                              : `تشغيل أذان صلاة ${PRAYER_LABELS[key]} للتجربة`
                          }
                          className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                            isPlayingThisPrayer
                              ? 'px-3 border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                              : 'min-w-[44px] border-[#143A2E]/25 bg-[#143A2E]/8 text-[#143A2E] hover:bg-[#143A2E]/15 dark:border-[#C9A96E]/35 dark:bg-[#C9A96E]/12 dark:text-[#C9A96E] dark:hover:bg-[#C9A96E]/20'
                          }`}
                        >
                          {isPlayingThisPrayer ? (
                            <>
                              <Square className="h-4 w-4 fill-current" />
                              <span className="text-xs font-bold">إيقاف</span>
                            </>
                          ) : (
                            <Volume2 className="h-5 w-5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {previewError && (
            <div className="rounded-2xl border border-amber-700/25 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-sm text-amber-950 dark:text-amber-200 flex items-center justify-between gap-3">
              <span>{previewError}</span>
              <button
                type="button"
                onClick={() => setPreviewError(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="إغلاق التنبيه"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Left Column (Secondary in RTL): Muezzin Selector + Adhan & Notification Settings */}
        <div className="lg:col-span-5 space-y-4">
          <section className="rounded-3xl border border-[#B08D57]/25 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                  إعدادات الأذان والتنبيهات
                </h2>
                <p className="text-xs text-[#64726A] dark:text-[#9AA8A0] mt-0.5">
                  تعمل التنبيهات الصوتية والتذكير أثناء فتح التطبيق
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopPreview();
                  const targetKey: AlertablePrayerKey =
                    computed.nextPrayer.key === 'sunrise'
                      ? 'dhuhr'
                      : (computed.nextPrayer.key as AlertablePrayerKey);
                  const info = getPrayerAdhanInfo(targetKey, settings.muezzin);
                  onTestAdhan({
                    prayerKey: targetKey,
                    prayerNameAr: prayerLabel(targetKey),
                    mode: 'adhan',
                    audioPath: info.audioPath,
                    muezzinNameAr: info.muezzinNameAr,
                  });
                }}
                className="min-h-[44px] flex items-center gap-1.5 rounded-xl border border-[#B08D57]/45 px-3.5 text-sm font-semibold text-[#143A2E] dark:text-[#C9A96E] hover:bg-[#143A2E]/6 dark:hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="h-4 w-4" />
                <span>تجربة الأذان</span>
              </button>
            </div>

            {/* Muezzin Selector (اختر المؤذن) */}
            <div className="space-y-3">
              <div>
                <h3 className="text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                  اختر المؤذن
                </h3>
                <p className="text-xs text-[#64726A] dark:text-[#9AA8A0] mt-0.5">
                  لصلوات الظهر والعصر والمغرب والعشاء · أذان الفجر دائمًا بصوت الشيخ علي ملا
                </p>
              </div>

              <div className="space-y-2">
                {MUEZZIN_OPTIONS.map((m) => {
                  const isSelected = settings.muezzin === m.id;
                  const isPreviewing =
                    playingTarget?.type === 'muezzin' && playingTarget.id === m.id;

                  return (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 transition-colors ${
                        isSelected
                          ? 'border-[#143A2E] bg-[#143A2E]/8 dark:border-[#C9A96E] dark:bg-[#C9A96E]/12'
                          : 'border-[#B08D57]/25 bg-[#F4EDE0]/55 dark:bg-[#0D1613]/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setMuezzin(m.id)}
                        className="flex flex-1 min-h-[44px] items-center gap-3 px-2 text-right cursor-pointer min-w-0"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                            isSelected
                              ? 'border-[#143A2E] bg-[#143A2E] dark:border-[#C9A96E] dark:bg-[#C9A96E]'
                              : 'border-[#8D9992] dark:border-[#6A7971]'
                          }`}
                        >
                          {isSelected && (
                            <span className="h-2 w-2 rounded-full bg-[#FAF6EE] dark:bg-[#0D1613]" />
                          )}
                        </span>
                        <span className="text-base font-bold text-[#1B2621] dark:text-[#EFEAE0] truncate">
                          {m.nameAr}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleMuezzinPreview(m.id)}
                        className={`min-h-[44px] px-3 flex items-center gap-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          isPreviewing
                            ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                            : 'border border-[#B08D57]/40 bg-[#FDFBF5] text-[#143A2E] hover:bg-[#ECE2D0] dark:bg-[#13201B] dark:text-[#C9A96E] dark:hover:bg-white/10'
                        }`}
                      >
                        {isPreviewing ? (
                          <>
                            <Square className="h-3.5 w-3.5 fill-current" />
                            <span>إيقاف</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" />
                            <span>تجربة ١٥ ث</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <LineDotDivider />

            {/* Browser Notifications Permission */}
            <div className="rounded-2xl border border-[#B08D57]/25 bg-[#F4EDE0]/70 dark:bg-[#0D1613]/70 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0] flex items-center gap-2">
                    {notifPermission === 'granted' ? (
                      <BellRing className="h-4 w-4 text-[#143A2E] dark:text-[#C9A96E]" />
                    ) : (
                      <BellOff className="h-4 w-4 text-[#8A6D3B]" />
                    )}
                    <span>إشعارات المتصفح</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#5E6D65] dark:text-[#9AA8A0]">
                    {notifPermission === 'granted'
                      ? 'الإشعارات مفعّلة، سيصلك إشعار عند دخول وقت الصلاة قدر ما يسمح به المتصفح.'
                      : notifPermission === 'denied'
                      ? 'تم رفض إذن الإشعارات من إعدادات المتصفح. يمكنك تفعيلها من إعدادات الموقع.'
                      : notifPermission === 'unsupported'
                      ? 'المتصفح الحالي لا يدعم إشعارات الويب، وسيعمل تنبيه الشاشة والصوت داخل التطبيق.'
                      : 'فعّل الإشعارات ليظهر لك تنبيه عند دخول وقت الصلاة.'}
                  </p>
                </div>
              </div>

              {notifPermission === 'default' && (
                <button
                  type="button"
                  onClick={() => void handleRequestNotifications()}
                  className="w-full min-h-[46px] rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] text-sm font-bold hover:opacity-95 transition-opacity cursor-pointer"
                >
                  السماح بالإشعارات
                </button>
              )}
            </div>

            {/* Pre-Adhan Reminder Toggle & Duration Selector */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                  <Clock className="h-4 w-4 text-[#B08D57]" />
                  <span>تذكير قبل الأذان</span>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.preReminderEnabled}
                  onClick={togglePreReminder}
                  className={`min-h-[38px] flex items-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.preReminderEnabled
                      ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                      : 'border-[#B08D57]/35 bg-[#F4EDE0] text-[#5E6D65] dark:bg-[#0D1613] dark:text-[#9AA8A0]'
                  }`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      settings.preReminderEnabled
                        ? 'bg-[#E8CE97] dark:bg-[#0D1613]'
                        : 'bg-[#9AA8A0]/60'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{settings.preReminderEnabled ? 'مفعّل' : 'متوقف'}</span>
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { value: 5, label: '٥ دقائق' },
                    { value: 10, label: '١٠ دقائق' },
                    { value: 15, label: '١٥ دقيقة' },
                    { value: 20, label: '٢٠ دقيقة' },
                  ] as { value: PreReminderMinutes; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!settings.preReminderEnabled}
                    onClick={() => setPreReminder(opt.value)}
                    className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                      settings.preReminderEnabled && settings.preReminderMinutes === opt.value
                        ? 'border-[#143A2E] bg-[#143A2E] text-[#FAF6EE] dark:border-[#C9A96E] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                        : 'border-[#B08D57]/30 bg-transparent text-[#2E3C35] dark:text-[#D5DDD8] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <LineDotDivider />

            {/* Per-Prayer Mode Selectors */}
            <div className="space-y-3">
              <div className="text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                تخصيص التنبيه لكل صلاة
              </div>
              <div className="space-y-3">
                {ALERTABLE_PRAYERS.map((prayerKey) => (
                  <div
                    key={prayerKey}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#B08D57]/15 last:border-b-0 last:pb-0"
                  >
                    <span className="text-base font-bold text-[#1B2621] dark:text-[#EFEAE0]">
                      {PRAYER_LABELS[prayerKey]}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['adhan', 'alert', 'silent'] as PrayerAlertMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setPrayerMode(prayerKey, mode)}
                          className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            settings.modes[prayerKey] === mode
                              ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                              : 'bg-[#F4EDE0] text-[#4C5B53] hover:bg-[#EAE0CE] dark:bg-[#0D1613] dark:text-[#A9B7AF] dark:hover:bg-white/10'
                          }`}
                        >
                          {MODE_LABELS[mode]}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Manual City Selection Modal */}
      {cityModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="city-modal-title"
        >
          <div className="flex h-[82dvh] sm:h-[600px] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#13201B] p-5 pb-safe shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#B08D57]/20">
              <h3
                id="city-modal-title"
                className="text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]"
              >
                اختيار المدينة
              </h3>
              <button
                type="button"
                onClick={() => setCityModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5A6760] hover:bg-black/5 dark:text-[#B8C4BD] dark:hover:bg-white/10 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <button
                type="button"
                onClick={() => {
                  setCityModalOpen(false);
                  onRequestGPS();
                }}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] text-base font-bold hover:opacity-95 transition-opacity cursor-pointer"
              >
                <LocateFixed className="h-5 w-5" />
                <span>تحديد موقعي الجغرافي تلقائيًا</span>
              </button>

              <div className="relative">
                <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#738079]" />
                <input
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="ابحث باسم المدينة أو الدولة..."
                  className="w-full min-h-[48px] rounded-xl border border-[#B08D57]/35 bg-[#FDFBF5] dark:bg-[#0D1613] pr-10 pl-3 text-base text-[#1B2621] dark:text-[#EFEAE0] placeholder:text-[#7D8A83] focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E]"
                />
              </div>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto divide-y divide-[#B08D57]/15">
              {filteredCities.map((item) => {
                const selected = item.id === city.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectCity({ ...item, source: 'manual' });
                      setCityModalOpen(false);
                    }}
                    className={`flex w-full min-h-[56px] items-center justify-between px-3 py-3 text-right rounded-xl transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#143A2E]/10 dark:bg-[#C9A96E]/15'
                        : 'hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <div>
                      <div className="text-base font-bold text-[#1B2621] dark:text-[#EFEAE0]">
                        {item.nameAr}
                      </div>
                      <div className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                        {item.countryAr}
                      </div>
                    </div>
                    {selected && (
                      <Check className="h-5 w-5 text-[#143A2E] dark:text-[#C9A96E]" />
                    )}
                  </button>
                );
              })}

              {filteredCities.length === 0 && (
                <p className="py-10 text-center text-sm text-[#64726A] dark:text-[#9AA8A0]">
                  لا توجد مدينة مطابقة لبحثك.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
