import { Capacitor, registerPlugin } from '@capacitor/core';
import type { CityLocation, PrayerSettings } from '../types';
import {
  ALERTABLE_PRAYERS,
  PRAYER_LABELS,
  calculatePrayerTimes,
  getPrayerAdhanInfo,
} from '../services/prayerService';

export interface NativeAlarm {
  at: number;
  kind: 'adhan' | 'alert' | 'pre';
  prayer: string;
  title: string;
  body: string;
  sound: string;
}

interface AdhanNativePlugin {
  setSchedule(options: { enabled: boolean; alarms: NativeAlarm[] }): Promise<{ scheduled: number; exactAllowed: boolean }>;
  stopAdhan(): Promise<void>;
  testAdhan(options: { sound: string; title: string }): Promise<void>;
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
      const nameAr = PRAYER_LABELS[key];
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
        });
      }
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
