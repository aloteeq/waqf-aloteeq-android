import { Capacitor, registerPlugin } from '@capacitor/core';
import type { CityLocation, PrayerSettings } from '../types';
import {
  ALERTABLE_PRAYERS,
  prayerLabel,
  calculatePrayerTimes,
  getPrayerAdhanInfo,
} from '../services/prayerService';

export interface NativeAlarm {
  at: number;
  kind: 'adhan' | 'alert' | 'pre' | 'note';
  open?: string;
  prayer: string;
  title: string;
  body: string;
  sound: string;
  fade?: boolean;
  fadeAt?: number;
}

interface AdhanNativePlugin {
  setSchedule(options: { enabled: boolean; alarms: NativeAlarm[] }): Promise<{ scheduled: number; exactAllowed: boolean }>;
  stopAdhan(): Promise<void>;
  testAdhan(options: { sound: string; title: string; fade?: boolean }): Promise<void>;
  status(): Promise<{
    notificationsAllowed: boolean;
    exactAllowed: boolean;
    batteryOptimized: boolean;
    manufacturer: string;
  }>;
  requestNotifications(): Promise<{ granted: boolean }>;
  openExactAlarmSettings(): Promise<void>;
  openBatterySettings(): Promise<void>;
  openManufacturerSettings(): Promise<void>;
  keepAwake(options: { on: boolean }): Promise<void>;
  getLaunchAction(): Promise<{ action: string }>;
}

export const AdhanNative = registerPlugin<AdhanNativePlugin>('AdhanNative');

export const NATIVE_API_ORIGIN = 'https://waqf-aloteeq.ai.studio';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/** Absolute URL for server endpoints when running inside the Android app. */
export function apiUrl(path: string): string {
  return isNativeApp() ? `${NATIVE_API_ORIGIN}${path}` : path;
}

const DAYS_AHEAD = 30;

export const WITR_KEY = 'waqf_witr_reminder_v1';
export const ADHKAR_KEY = 'waqf_adhkar_reminder_v1';
export const FADE_KEY = 'waqf_adhan_fade_v1';
/** Second at which each adhan finishes «أشهد أن لا إله إلا الله» twice — the fade starts here. */
export const ADHAN_FADE_AT: Record<string, number> = { adhan_ali_mulla: 71.1, adhan_maliki: 83.8, adhan_daghriri: 52.9, adhan_fajr: 62.0 };
export function fadeAtFor(path: string): number { const k = (path.split('/').pop() || '').replace(/\.mp3$/, ''); return ADHAN_FADE_AT[k] || 0; }
export function getExtra(key: string, def: boolean): boolean {
  try { const v = localStorage.getItem(key); return v === null ? def : v === '1'; } catch { return def; }
}
export function setExtra(key: string, on: boolean): void {
  try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* ignore */ }
}
const WITR_HADITH = '«ينزل ربنا تبارك وتعالى كل ليلة إلى السماء الدنيا حين يبقى ثلث الليل الآخر» متفق عليه';


function fileOf(audioPath: string): string {
  return audioPath.replace(/^\//, '');
}

export function buildNativeAlarms(city: CityLocation, settings: PrayerSettings): NativeAlarm[] {
  const alarms: NativeAlarm[] = [];
  const nowMs = Date.now();
  for (let d = 0; d < DAYS_AHEAD; d++) {
    const day = new Date();
    day.setHours(12, 0, 0, 0);
    day.setDate(day.getDate() + d);
    const computed = calculatePrayerTimes(city.lat, city.lng, day);
    for (const key of ALERTABLE_PRAYERS) {
      const mode = settings.modes[key];
      if (mode === 'silent') continue;
      const at = computed.times[key].getTime();
      const nameAr = prayerLabel(key, computed.times[key]);
      const info = getPrayerAdhanInfo(key, settings.muezzin);
      if (settings.preReminderEnabled) {
        const preAt = at - settings.preReminderMinutes * 60000;
        const mins = settings.preReminderMinutes;
        const minsLabel = mins <= 10 ? `${mins} دقائق` : `${mins} دقيقة`;
        if (preAt > nowMs) {
          alarms.push({
            at: preAt,
            kind: 'pre',
            prayer: key,
            title: `بقي ${minsLabel} على أذان ${nameAr}`,
            body: `وقف العتيق · ${city.nameAr}`,
            sound: '',
          });
        }
      }
      if (at > nowMs) {
        alarms.push({
          at,
          kind: mode === 'adhan' ? 'adhan' : 'alert',
          prayer: key,
          title: `حان الآن موعد صلاة ${nameAr}`,
          body: `${info.muezzinNameAr} · ${city.nameAr}`,
          sound: `public/${fileOf(info.audioPath)}`,
          fade: getExtra(FADE_KEY, true),
          fadeAt: fadeAtFor(info.audioPath),
        });
      }
    }
  }
  const witr = getExtra(WITR_KEY, false);
  const adhkar = getExtra(ADHKAR_KEY, true);
  for (let d = 0; d < DAYS_AHEAD; d++) {
    const day = new Date(); day.setHours(12, 0, 0, 0); day.setDate(day.getDate() + d);
    const t = calculatePrayerTimes(city.lat, city.lng, day).times;
    if (adhkar) {
      const m = t.fajr.getTime() + 30 * 60000, e = t.asr.getTime() + 30 * 60000;
      if (m > nowMs) alarms.push({ at: m, kind: 'note', open: 'adhkar_morning', prayer: 'adhkar', title: 'أذكار الصباح ☀️', body: 'المس هنا لقراءة أذكار الصباح', sound: '' });
      if (e > nowMs) alarms.push({ at: e, kind: 'note', open: 'adhkar_evening', prayer: 'adhkar', title: 'أذكار المساء 🌙', body: 'المس هنا لقراءة أذكار المساء', sound: '' });
    }
    if (witr) {
      const next = new Date(day); next.setDate(next.getDate() + 1);
      const fajrNext = calculatePrayerTimes(city.lat, city.lng, next).times.fajr.getTime();
      const maghrib = t.maghrib.getTime();
      const w = fajrNext - (fajrNext - maghrib) / 3;
      if (w > nowMs) alarms.push({ at: Math.round(w), kind: 'note', open: 'witr', prayer: 'witr', title: 'صلاة الوتر — دخل الثلث الأخير من الليل', body: WITR_HADITH, sound: '' });
    }
  }
  alarms.sort((a, b) => a.at - b.at);
  return alarms;
}

export async function syncNativeAdhan(
  city: CityLocation,
  settings: PrayerSettings,
  enabled: boolean
): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await AdhanNative.setSchedule({ enabled, alarms: enabled ? buildNativeAlarms(city, settings) : [] });
  } catch (err) {
    console.warn('Native adhan scheduling failed', err);
  }
}
