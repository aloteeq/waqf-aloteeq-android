import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookCheck, BookOpen, Clock, Compass, Info, Moon, Sun, Volume2 } from 'lucide-react';
import type {
  ActiveAdhanAlert,
  AppTab,
  CityLocation,
  HifzAlarmAlert,
  HifzState,
  MushafFocusRequest,
  PrayerSettings,
} from './types';
import {
  ALERTABLE_PRAYERS,
  calculatePrayerTimes,
  DEFAULT_CITY,
  DEFAULT_PRAYER_SETTINGS,
  getPrayerAdhanInfo,
  PRAYER_LABELS,
  prayerLabel,
  reverseGeocodeCityArabic,
  triggerBrowserNotification,
} from './services/prayerService';
import {
  formatLocalDateKey,
  HIFZ_STATE_UPDATED_EVENT,
  loadHifzState,
} from './services/hifzService';
import { formatPrayerTimeArabic } from './utils/arabic';
import { unlockAdhanAudio } from './utils/audioUnlock';
import { formatHHMM, resolveDailyHifzSchedule } from './utils/hifzCalendar';
import { MushafView } from './components/MushafView';
import { PrayerView } from './components/PrayerView';
import { QiblaView } from './components/QiblaView';
import { HifzView } from './components/HifzView';
import { HifzAlarmOverlay } from './components/hifz/HifzAlarmOverlay';
import { DedicationView } from './components/DedicationView';
import { AdhanOverlay } from './components/AdhanOverlay';
import { AdhanStandbyMode } from './components/AdhanStandbyMode';
import { PreAdhanBanner } from './components/PreAdhanBanner';
import {
  loadMemorizeProgress,
  MEMORIZE_PROGRESS_UPDATED_EVENT,
  type MemorizeProgressState,
} from './services/memorizationService';
import { MyMemorizePositionCard } from './components/hifz/MyMemorizePositionCard';
import { OfflineBanner } from './components/OfflineBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { isNativeApp, syncNativeAdhan, AdhanNative, getExtra, setExtra, WITR_KEY, FADE_KEY, ADHKAR_KEY } from './native/adhanNative';
import AdhkarView from './components/AdhkarView';
import ExtrasCard from './components/ExtrasCard';
import { NativeAdhanSetup } from './native/NativeAdhanSetup';

const DEDICATION_SEEN_KEY = 'waqf_dedication_seen_v1';
const THEME_KEY = 'waqf_theme_v1';
const CITY_KEY = 'waqf_city_v1';
const SETTINGS_KEY = 'waqf_prayer_settings_v1';
const AUTO_ADHAN_KEY = 'waqf_auto_adhan_enabled_v1';

function loadSavedCity(): CityLocation {
  try {
    const raw = localStorage.getItem(CITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CityLocation;
      if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        return parsed;
      }
    }
  } catch {
    // Ignore storage issues
  }
  return DEFAULT_CITY;
}

function loadSavedSettings(): PrayerSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Omit<Partial<PrayerSettings>, 'preReminderMinutes'> & {
        preReminderMinutes?: number;
      };
      if (parsed && parsed.modes) {
        const validMuezzin =
          parsed.muezzin === 'ali_mulla' ||
          parsed.muezzin === 'maliki' ||
          parsed.muezzin === 'daghriri'
            ? parsed.muezzin
            : DEFAULT_PRAYER_SETTINGS.muezzin;

        const validMinutes =
          parsed.preReminderMinutes === 5 ||
          parsed.preReminderMinutes === 10 ||
          parsed.preReminderMinutes === 15 ||
          parsed.preReminderMinutes === 20
            ? parsed.preReminderMinutes
            : DEFAULT_PRAYER_SETTINGS.preReminderMinutes;

        const preReminderEnabled =
          typeof parsed.preReminderEnabled === 'boolean'
            ? parsed.preReminderEnabled
            : parsed.preReminderMinutes === 0
            ? false
            : DEFAULT_PRAYER_SETTINGS.preReminderEnabled;

        return {
          modes: { ...DEFAULT_PRAYER_SETTINGS.modes, ...parsed.modes },
          preReminderEnabled,
          preReminderMinutes: validMinutes,
          muezzin: validMuezzin,
        };
      }
    }
  } catch {
    // Ignore storage issues
  }
  return DEFAULT_PRAYER_SETTINGS;
}

function loadInitialDarkMode(): boolean {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage issues
  }
  return false;
}

function loadShowSplash(): boolean {
  try {
    return localStorage.getItem(DEDICATION_SEEN_KEY) !== '1';
  } catch {
    return true;
  }
}

function loadAutoAdhanEnabled(): boolean {
  try {
    const saved = localStorage.getItem(AUTO_ADHAN_KEY);
    if (saved === null && isNativeApp()) return true;
    return saved === '1';
  } catch {
    return false;
  }
}

function loadInitialActiveTab(): AppTab {
  try {
    const hifz = loadHifzState();
    const userName = hifz.profile?.name;
    if (userName) {
      const mem = loadMemorizeProgress(userName);
      if (mem.activeSessionOpen && mem.lastSurahNumber !== null && mem.lastFaceNumber !== null) {
        return 'hifz';
      }
    }
  } catch {
    // Ignore storage errors
  }
  return 'mushaf';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(loadInitialActiveTab);
  const [darkMode, setDarkMode] = useState<boolean>(loadInitialDarkMode);
  const [showSplash, setShowSplash] = useState<boolean>(loadShowSplash);
  const [aboutOpen, setAboutOpen] = useState<boolean>(false);

  const [city, setCity] = useState<CityLocation>(loadSavedCity);
  const [locationLoading, setLocationLoading] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const hasAutoPromptedGpsRef = useRef<boolean>(false);

  const [prayerSettings, setPrayerSettings] = useState<PrayerSettings>(loadSavedSettings);
  const [autoAdhanEnabled, setAutoAdhanEnabled] = useState<boolean>(loadAutoAdhanEnabled);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(isNativeApp());
  const [adhkarKind, setAdhkarKind] = useState<'morning' | 'evening' | null>(null);
  const [adhkarOn, setAdhkarOn] = useState<boolean>(() => getExtra(ADHKAR_KEY, true));
  const [witrOn, setWitrOn] = useState<boolean>(() => getExtra(WITR_KEY, false));
  const [fadeOn, setFadeOn] = useState<boolean>(() => getExtra(FADE_KEY, true));
  const [adhanStandbyOpen, setAdhanStandbyOpen] = useState<boolean>(false);

  const [now, setNow] = useState<Date>(() => new Date());
  const [activeAlert, setActiveAlert] = useState<ActiveAdhanAlert | null>(null);
  const [dismissedPreReminderId, setDismissedPreReminderId] = useState<string | null>(null);
  const [mushafFocusRequest, setMushafFocusRequest] = useState<MushafFocusRequest | null>(null);
  const [hifzStateSnapshot, setHifzStateSnapshot] = useState<HifzState>(loadHifzState);
  const [memorizeProgressSnapshot, setMemorizeProgressSnapshot] = useState<MemorizeProgressState>(
    () => loadMemorizeProgress(loadHifzState().profile?.name || '')
  );
  const [hifzResumeNonce, setHifzResumeNonce] = useState<number>(0);
  const [activeHifzAlarm, setActiveHifzAlarm] = useState<HifzAlarmAlert | null>(null);
  const firedAlertsRef = useRef<Set<string>>(new Set());
  const firedPreRemindersRef = useRef<Set<string>>(new Set());
  const firedHifzRemindersRef = useRef<Set<string>>(new Set());

  // Keep Hifz profile & Memorize progress snapshots synced
  useEffect(() => {
    const syncHifz = () => {
      const latest = loadHifzState();
      setHifzStateSnapshot(latest);
      setMemorizeProgressSnapshot(loadMemorizeProgress(latest.profile?.name || ''));
    };
    window.addEventListener(HIFZ_STATE_UPDATED_EVENT, syncHifz);
    window.addEventListener(MEMORIZE_PROGRESS_UPDATED_EVENT, syncHifz);
    return () => {
      window.removeEventListener(HIFZ_STATE_UPDATED_EVENT, syncHifz);
      window.removeEventListener(MEMORIZE_PROGRESS_UPDATED_EVENT, syncHifz);
    };
  }, []);

  // Sync dark mode class on <html> and theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', darkMode ? '#0D1613' : '#FAF6EE');
    }
  }, [darkMode]);

  // Persist city selection
  const handleSelectCity = useCallback((nextCity: CityLocation) => {
    setCity(nextCity);
    setLocationError(null);
    try {
      localStorage.setItem(CITY_KEY, JSON.stringify(nextCity));
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Persist prayer settings
  const handleUpdateSettings = useCallback((next: PrayerSettings) => {
    setPrayerSettings(next);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Request user geolocation
  const requestGPS = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('المتصفح لا يدعم تحديد الموقع تلقائيًا، يمكنك اختيار مدينتك يدويًا.');
      return;
    }

    setLocationLoading(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const resolved = await reverseGeocodeCityArabic(latitude, longitude);
        handleSelectCity(resolved);
        setLocationLoading(false);
      },
      (err) => {
        setLocationLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('لم يتم منح إذن الموقع، يمكنك اختيار مدينتك يدويًا.');
        } else {
          setLocationError('تعذّر تحديد موقعك حاليًا، يمكنك اختيار المدينة يدويًا.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
    );
  }, [handleSelectCity]);

  // Prompt geolocation once when entering Prayer or Qibla tab if user hasn't chosen a city yet
  useEffect(() => {
    if ((activeTab === 'prayer' || activeTab === 'qibla') && !hasAutoPromptedGpsRef.current) {
      let hasSavedCity = false;
      try {
        hasSavedCity = Boolean(localStorage.getItem(CITY_KEY));
      } catch {
        hasSavedCity = false;
      }
      hasAutoPromptedGpsRef.current = true;
      if (!hasSavedCity) {
        requestGPS();
      }
    }
  }, [activeTab, requestGPS]);

  // Enable auto-Adhan: unlock audio via brief silent sound and persist in localStorage
  const handleEnableAutoAdhan = useCallback(async () => {
    const unlocked = await unlockAdhanAudio();
    if (unlocked) {
      setAudioUnlocked(true);
    }
    setAutoAdhanEnabled(true);
    try {
      localStorage.setItem(AUTO_ADHAN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleDisableAutoAdhan = useCallback(() => {
    setAutoAdhanEnabled(false);
    try {
      localStorage.setItem(AUTO_ADHAN_KEY, '0');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleOpenStandbyMode = useCallback(() => {
    void handleEnableAutoAdhan();
    setAdhanStandbyOpen(true);
  }, [handleEnableAutoAdhan]);

  // Direct comparison of current time against Umm Al-Qura prayer times (no long setTimeout)
  const checkPrayerTimesNow = useCallback(
    (currentTime: Date) => {
      // In the Android app the adhan is played by the native alarm service
      if (isNativeApp()) return;
      const freshComputed = calculatePrayerTimes(city.lat, city.lng, currentTime);
      const dateStamp = `${currentTime.getFullYear()}-${currentTime.getMonth() + 1}-${currentTime.getDate()}`;
      const nowMs = currentTime.getTime();

      for (const key of ALERTABLE_PRAYERS) {
        const mode = prayerSettings.modes[key];
        if (mode === 'silent') continue;

        const prayerTimeMs = freshComputed.times[key].getTime();
        const diffMs = nowMs - prayerTimeMs;

        // Trigger within 90 seconds of entering prayer time (catches brief background resume too)
        const exactId = `${dateStamp}-${key}-exact`;
        if (diffMs >= 0 && diffMs < 90000 && !firedAlertsRef.current.has(exactId)) {
          firedAlertsRef.current.add(exactId);
          const nameAr = prayerLabel(key, freshComputed.times[key]);
          const adhanInfo = getPrayerAdhanInfo(key, prayerSettings.muezzin);
          setActiveAlert({
            prayerKey: key,
            prayerNameAr: nameAr,
            mode,
            audioPath: adhanInfo.audioPath,
            muezzinNameAr: adhanInfo.muezzinNameAr,
            isPreReminder: false,
          });
          void triggerBrowserNotification(
            `حان الآن موعد صلاة ${nameAr}`,
            `تطبيق وقف العتيق · ${city.nameAr}`
          );
        }
      }
    },
    [city.lat, city.lng, city.nameAr, prayerSettings]
  );

  // Android app: (re)schedule native adhan alarms for the next 30 days
  useEffect(() => {
    void syncNativeAdhan(city, prayerSettings, autoAdhanEnabled);
  }, [city, prayerSettings, autoAdhanEnabled, adhkarOn, witrOn, fadeOn]);

  // open adhkar screen when the app is opened from a reminder notification
  useEffect(() => {
    if (!isNativeApp()) return;
    const check = () => {
      AdhanNative.getLaunchAction().then(({ action }) => {
        if (action === 'adhkar_morning') { setShowSplash(false); setAdhkarKind('morning'); }
        else if (action === 'adhkar_evening') { setShowSplash(false); setAdhkarKind('evening'); }
        else if (action === 'witr') { setShowSplash(false); setActiveTab('prayer'); }
      }).catch(() => {});
    };
    check();
    const onVis = () => { if (document.visibilityState === 'visible') setTimeout(check, 300); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onVis); };
  }, []);

  // Live 1-second clock + immediate re-check on visibilitychange & focus
  useEffect(() => {
    const tick = () => {
      const currentTime = new Date();
      setNow(currentTime);
      checkPrayerTimesNow(currentTime);
    };

    tick();
    const timer = window.setInterval(tick, 1000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [checkPrayerTimesNow]);

  // Compute local offline Umm Al-Qura prayer times for UI rendering
  const computedPrayers = useMemo(
    () => calculatePrayerTimes(city.lat, city.lng, now),
    [city.lat, city.lng, now.getFullYear(), now.getMonth(), now.getDate(), now.getMinutes()]
  );

  // Active pre-Adhan reminder window (only for the 5 obligatory prayers, never Sunrise)
  const activePreReminder = useMemo(() => {
    if (!prayerSettings.preReminderEnabled) return null;
    const next = computedPrayers.nextPrayer;
    if (next.key === 'sunrise') return null;

    const remainingSeconds = Math.floor((next.time.getTime() - now.getTime()) / 1000);
    const windowSeconds = prayerSettings.preReminderMinutes * 60;
    if (remainingSeconds <= 0 || remainingSeconds > windowSeconds) return null;

    const occurrenceId = `${next.time.getFullYear()}-${next.time.getMonth() + 1}-${next.time.getDate()}-${next.key}`;
    return {
      id: occurrenceId,
      prayerKey: next.key,
      prayerNameAr: next.nameAr,
      prayerTime: next.time,
      remainingSeconds,
    };
  }, [
    computedPrayers.nextPrayer,
    now,
    prayerSettings.preReminderEnabled,
    prayerSettings.preReminderMinutes,
  ]);

  // Single light vibration + browser notification (if permitted) when pre-Adhan reminder appears
  useEffect(() => {
    if (!activePreReminder) return;
    if (firedPreRemindersRef.current.has(activePreReminder.id)) return;
    firedPreRemindersRef.current.add(activePreReminder.id);

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(150);
      }
    } catch {
      // Ignore vibration restrictions
    }

    const mins = prayerSettings.preReminderMinutes;
    const minsLabel = mins <= 10 ? `${mins} دقائق` : `${mins} دقيقة`;
    void triggerBrowserNotification(
      `بقي ${minsLabel} على أذان ${activePreReminder.prayerNameAr}`,
      `وقت الأذان ${formatPrayerTimeArabic(activePreReminder.prayerTime)} · ${city.nameAr}`
    );
  }, [activePreReminder, prayerSettings.preReminderMinutes, city.nameAr]);

  // Daily Hifz, Khatmah post-prayer, and Ramadan Taraweeh pre-Isha reminders
  useEffect(() => {
    const profile = hifzStateSnapshot.profile;
    if (!profile) return;

    const todayKey = formatLocalDateKey(now);
    const todayLog = hifzStateSnapshot.dayLogs[todayKey];
    const isRestDay = !hifzStateSnapshot.targetPlan.enabled && profile.restDays.includes(now.getDay());
    const schedule = resolveDailyHifzSchedule(profile, city, now);

    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const currentHHMM = `${hh}:${mm}`;

    const khatmah = hifzStateSnapshot.khatmah;
    const khatmahBaseTime = computedPrayers.times[khatmah.reminderPrayer];
    const khatmahTime = new Date(
      khatmahBaseTime.getTime() + (khatmah.reminderAfterMinutes || 15) * 60 * 1000
    );

    const taraweeh = hifzStateSnapshot.taraweeh;
    const taraweehTime = new Date(
      computedPrayers.times.isha.getTime() - (taraweeh.reminderBeforeIshaMinutes || 30) * 60 * 1000
    );
    const taraweehActive =
      (computedPrayers.isRamadan || taraweeh.enabled) &&
      taraweeh.configured &&
      taraweeh.reminderEnabled &&
      taraweeh.lastCompletedDate !== todayKey;

    const slots: Array<{
      slot: 'morning' | 'dhuhr' | 'maghrib' | 'khatmah' | 'taraweeh';
      hhmm: string;
      timeDate: Date;
      labelAr: string;
      headline: string;
      skip: boolean;
    }> = [
      {
        slot: 'morning',
        hhmm: schedule.morningHHMM,
        timeDate: schedule.morning,
        labelAr: 'موعد الحفظ الصباحي',
        headline: `حان وقت تسميع وردك يا ${profile.name}`,
        skip: isRestDay || Boolean(todayLog?.newCompleted),
      },
      {
        slot: 'dhuhr',
        hhmm: schedule.dhuhrHHMM,
        timeDate: schedule.dhuhr,
        labelAr: 'تسميع الظهر',
        headline: `حان وقت تسميع وردك يا ${profile.name}`,
        skip: Boolean(todayLog?.dhuhrReviewDone),
      },
      {
        slot: 'maghrib',
        hhmm: schedule.maghribHHMM,
        timeDate: schedule.maghrib,
        labelAr: 'تسميع المغرب',
        headline: `حان وقت تسميع وردك يا ${profile.name}`,
        skip: Boolean(todayLog?.maghribReviewDone),
      },
      {
        slot: 'khatmah',
        hhmm: formatHHMM(khatmahTime),
        timeDate: khatmahTime,
        labelAr: `الورد اليومي · بعد صلاة ${PRAYER_LABELS[khatmah.reminderPrayer]}`,
        headline: `حان وقت وردك اليومي من القرآن يا ${profile.name}`,
        skip: !khatmah.reminderEnabled || khatmah.lastCompletedDate === todayKey,
      },
      {
        slot: 'taraweeh',
        hhmm: formatHHMM(taraweehTime),
        timeDate: taraweehTime,
        labelAr: 'مراجعة الليلة للتراويح · قبل العشاء',
        headline: `حان وقت مراجعة التراويح يا ${profile.name}`,
        skip: !taraweehActive,
      },
    ];

    for (const item of slots) {
      if (item.skip) continue;
      if (currentHHMM !== item.hhmm) continue;

      const fireId = `${todayKey}-${item.slot}-${item.hhmm}`;
      if (firedHifzRemindersRef.current.has(fireId)) continue;
      firedHifzRemindersRef.current.add(fireId);

      const timeLabelAr = formatPrayerTimeArabic(item.timeDate);
      setActiveHifzAlarm({
        id: fireId,
        studentName: profile.name,
        slot: item.slot,
        slotLabelAr: item.labelAr,
        timeLabelAr,
        customHeadline: item.headline,
      });

      void triggerBrowserNotification(
        item.headline,
        `${item.labelAr} (${timeLabelAr}) · تطبيق وقف العتيق`
      );
      break;
    }
  }, [hifzStateSnapshot, city, computedPrayers, now]);

  const handleOpenMushafFromHifz = useCallback((request: MushafFocusRequest) => {
    setMushafFocusRequest(request);
    setActiveTab('mushaf');
  }, []);

  const handleCloseSplash = () => {
    setShowSplash(false);
    if (autoAdhanEnabled && !audioUnlocked) {
      void unlockAdhanAudio().then((ok) => {
        if (ok) setAudioUnlocked(true);
      });
    }
    try {
      localStorage.setItem(DEDICATION_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#FAF6EE] text-[#1B2621] dark:bg-[#0D1613] dark:text-[#EFEAE0] transition-colors duration-200">
      {/* First-Launch Verbatim Dedication Screen */}
      {showSplash && <DedicationView mode="splash" onClose={handleCloseSplash} />}

      {/* Compact Sticky Top App Bar (52px height) */}
      <header className="sticky top-0 z-30 h-[54px] border-b border-[#B08D57]/25 bg-[#FAF6EE]/92 dark:bg-[#0D1613]/92 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-3 sm:px-6">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('mushaf')}
            className="flex items-center gap-2.5 min-h-[44px] text-[#143A2E] dark:text-[#EFEAE0] cursor-pointer whitespace-nowrap shrink-0"
          >
            <img
              src="/icon-512.png"
              alt="وقف العتيق"
              className="h-9 w-9 rounded-xl object-cover shrink-0"
            />
            <span className="text-xl font-bold tracking-tight">وقف العتيق</span>
          </button>

          {/* Desktop Center Quick Tab Links */}
          <nav
            aria-label="الأقسام الرئيسية"
            className="hidden md:flex items-center gap-6 text-sm font-bold"
          >
            {(
              [
                { id: 'mushaf', label: 'المصحف الشريف' },
                { id: 'prayer', label: 'مواقيت الصلاة' },
                { id: 'qibla', label: 'اتجاه القبلة' },
                { id: 'hifz', label: 'الحفظ' },
              ] as { id: AppTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] px-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'border-[#143A2E] text-[#143A2E] dark:border-[#C9A96E] dark:text-[#C9A96E]'
                    : 'border-transparent text-[#5E6D65] hover:text-[#143A2E] dark:text-[#A4B3AB] dark:hover:text-[#EFEAE0]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Utility Controls: Install, Night Mode, About/Dedication */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden sm:block">
              {!isNativeApp() && <PWAInstallButton variant="compact" />}
            </div>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#143A2E] dark:text-[#C9A96E] hover:bg-[#143A2E]/8 dark:hover:bg-white/8 transition-colors cursor-pointer"
              aria-label={darkMode ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
              title={darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}
            >
              {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              className="min-h-[44px] flex items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-[#143A2E] dark:text-[#EFEAE0] hover:bg-[#143A2E]/8 dark:hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap"
              aria-label="عن التطبيق والإهداء"
            >
              <Info className="h-5 w-5 text-[#B08D57] dark:text-[#C9A96E]" />
              <span className="hidden xs:inline sm:inline">عن التطبيق</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-intrusive Offline Connectivity Notice */}
      <OfflineBanner />

      {/* Fixed Top Pre-Adhan Countdown Banner (floats above any open tab without covering the page) */}
      {activePreReminder &&
        dismissedPreReminderId !== activePreReminder.id &&
        !adhanStandbyOpen &&
        !activeAlert &&
        !showSplash && (
          <PreAdhanBanner
            prayerNameAr={activePreReminder.prayerNameAr}
            prayerTime={activePreReminder.prayerTime}
            remainingSeconds={activePreReminder.remainingSeconds}
            onDismiss={() => setDismissedPreReminderId(activePreReminder.id)}
          />
        )}

      {/* One-Tap Session Audio Unlock Reminder when Auto-Adhan is Enabled */}
      {autoAdhanEnabled && !audioUnlocked && !showSplash && !isNativeApp() && (
        <div className="border-b border-[#B08D57]/30 bg-[#F4EDE0] dark:bg-[#15261F] px-3 sm:px-6 py-2">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#143A2E] dark:text-[#EFEAE0]">
              <Volume2 className="h-4 w-4 shrink-0 text-[#8A6D3B] dark:text-[#C9A96E]" />
              <span>الأذان التلقائي مفعّل — المس مرة واحدة لتشغيل الصوت في هذه الجلسة</span>
            </div>
            <button
              type="button"
              onClick={() => void handleEnableAutoAdhan()}
              className="min-h-[38px] rounded-xl bg-[#143A2E] px-3.5 text-xs sm:text-sm font-bold text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              تفعيل الصوت
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area (padded for fixed bottom nav) */}
      <main className="flex-1 w-full min-w-0 overflow-x-clip pb-[82px]">
        {/* Keep Mushaf mounted for instant return & uninterrupted recitation */}
        <div className={activeTab === 'mushaf' ? 'block' : 'hidden'}>
          <MushafView
            focusRequest={mushafFocusRequest}
            onClearFocus={() => setMushafFocusRequest(null)}
            onReturnToHifz={() => {
              setMushafFocusRequest(null);
              setActiveTab('hifz');
            }}
          />
          <MyMemorizePositionCard
            progress={memorizeProgressSnapshot}
            onContinueFromHere={() => {
              setHifzResumeNonce((n) => n + 1);
              setActiveTab('hifz');
            }}
            onOpenMemorizePicker={() => setActiveTab('hifz')}
          />
        </div>

        {activeTab === 'prayer' && (
          <PrayerView
            city={city}
            now={now}
            computed={computedPrayers}
            locationLoading={locationLoading}
            locationError={locationError}
            onRequestGPS={requestGPS}
            onSelectCity={handleSelectCity}
            settings={prayerSettings}
            onUpdateSettings={handleUpdateSettings}
            onTestAdhan={setActiveAlert}
            autoAdhanEnabled={autoAdhanEnabled}
            audioUnlocked={audioUnlocked}
            onEnableAutoAdhan={handleEnableAutoAdhan}
            onDisableAutoAdhan={handleDisableAutoAdhan}
            onOpenStandbyMode={handleOpenStandbyMode}
          />
        )}
        {activeTab === 'prayer' && (
          <ExtrasCard
            adhkarOn={adhkarOn}
            witrOn={witrOn}
            fadeOn={fadeOn}
            onToggleFade={(v) => { setExtra(FADE_KEY, v); setFadeOn(v); }}
            onToggleAdhkar={(v) => { setExtra(ADHKAR_KEY, v); setAdhkarOn(v); }}
            onToggleWitr={(v) => { setExtra(WITR_KEY, v); setWitrOn(v); }}
            onOpenAdhkar={(k) => setAdhkarKind(k)}
          />
        )}
        {adhkarKind && <AdhkarView kind={adhkarKind} onClose={() => setAdhkarKind(null)} />}

        {activeTab === 'qibla' && (
          <QiblaView
            city={city}
            locationLoading={locationLoading}
            onRequestGPS={requestGPS}
          />
        )}

        {activeTab === 'hifz' && (
          <HifzView
            city={city}
            onOpenMushafFocus={handleOpenMushafFromHifz}
            externalResumeNonce={hifzResumeNonce}
          />
        )}
      </main>

      {/* Fixed Bottom Navigation Bar (4 Large Senior-Friendly Tabs) */}
      <nav
        aria-label="التنقل السفلي"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#B08D57]/30 bg-[#FAF6EE]/95 dark:bg-[#0D1613]/95 backdrop-blur-md pb-safe"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-4 h-[64px]">
          {(
            [
              { id: 'mushaf', label: 'المصحف', Icon: BookOpen },
              { id: 'prayer', label: 'الصلاة', Icon: Clock },
              { id: 'qibla', label: 'القبلة', Icon: Compass },
              { id: 'hifz', label: 'الحفظ', Icon: BookCheck },
            ] as const
          ).map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#143A2E] dark:text-[#C9A96E]'
                    : 'text-[#66756D] hover:text-[#143A2E] dark:text-[#8F9E96] dark:hover:text-[#EFEAE0]'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute top-0 h-[3px] w-12 rounded-b-full bg-[#143A2E] dark:bg-[#C9A96E]"
                    aria-hidden="true"
                  />
                )}
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} />
                <span className="text-xs sm:text-sm font-bold leading-none whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* About & Dedication Modal */}
      {aboutOpen && (
        <DedicationView mode="about" onClose={() => setAboutOpen(false)} />
      )}

      {/* Fullscreen Adhan Standby Mode (Screen Wake Lock + Live Clock + Countdown) */}
      <AdhanStandbyMode
        open={adhanStandbyOpen}
        now={now}
        city={city}
        computed={computedPrayers}
        preReminderEnabled={prayerSettings.preReminderEnabled}
        preReminderMinutes={prayerSettings.preReminderMinutes}
        onExit={() => setAdhanStandbyOpen(false)}
      />

      {!showSplash && <NativeAdhanSetup />}

      {/* Global Full-Screen Adhan Alert Overlay (rises above Adhan Standby Mode) */}
      <AdhanOverlay alert={activeAlert} onDismiss={() => setActiveAlert(null)} />

      {/* Persistent In-App Hifz Recitation Alarm (repeats bell until user taps «انتبهت») */}
      {!activeAlert && !showSplash && (
        <HifzAlarmOverlay
          alarm={activeHifzAlarm}
          onAcknowledge={() => setActiveHifzAlarm(null)}
          onAcknowledgeAndOpenHifz={() => {
            setActiveHifzAlarm(null);
            setActiveTab('hifz');
          }}
        />
      )}
    </div>
  );
}
