import { CalculationMethod, Coordinates, PrayerTimes } from 'adhan';
import type {
  AlertablePrayerKey,
  CityLocation,
  ComputedPrayerTimes,
  MuezzinId,
  MuezzinOption,
  PrayerKey,
  PrayerSettings,
} from '../types';

export const KAABA_LAT = 21.4225;
export const KAABA_LNG = 39.8262;

export const FAJR_ADHAN_FILE = 'adhan_fajr.mp3';
export const FAJR_ADHAN_PATH = `/${FAJR_ADHAN_FILE}`;
export const FAJR_MUEZZIN_NAME = 'الشيخ علي ملا (أذان الفجر)';

export const MUEZZIN_OPTIONS: MuezzinOption[] = [
  {
    id: 'ali_mulla',
    nameAr: 'الشيخ علي ملا',
    fileName: 'adhan_ali_mulla.mp3',
    audioPath: '/adhan_ali_mulla.mp3',
  },
  {
    id: 'maliki',
    nameAr: 'الشيخ المالكي',
    fileName: 'adhan_maliki.mp3',
    audioPath: '/adhan_maliki.mp3',
  },
  {
    id: 'daghriri',
    nameAr: 'الشيخ الدغريري',
    fileName: 'adhan_daghriri.mp3',
    audioPath: '/adhan_daghriri.mp3',
  },
];

export function getPrayerAdhanInfo(
  prayerKey: AlertablePrayerKey,
  muezzinId: MuezzinId
): { audioPath: string; fileName: string; muezzinNameAr: string } {
  if (prayerKey === 'fajr') {
    return {
      audioPath: FAJR_ADHAN_PATH,
      fileName: FAJR_ADHAN_FILE,
      muezzinNameAr: FAJR_MUEZZIN_NAME,
    };
  }
  const found =
    MUEZZIN_OPTIONS.find((m) => m.id === muezzinId) ?? MUEZZIN_OPTIONS[0];
  return {
    audioPath: found.audioPath,
    fileName: found.fileName,
    muezzinNameAr: found.nameAr,
  };
}

export const PRAYER_LABELS: Record<PrayerKey, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

/** «الجمعة» instead of «الظهر» on Fridays. */
export function prayerLabel(key: PrayerKey, date: Date = new Date()): string {
  if (key === 'dhuhr' && date.getDay() === 5) return 'الجمعة';
  return PRAYER_LABELS[key];
}

export const ALERTABLE_PRAYERS: AlertablePrayerKey[] = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
];

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  modes: {
    fajr: 'adhan',
    dhuhr: 'adhan',
    asr: 'adhan',
    maghrib: 'adhan',
    isha: 'adhan',
  },
  preReminderEnabled: true,
  preReminderMinutes: 15,
  muezzin: 'ali_mulla',
};

export const CITIES: CityLocation[] = [
  { id: 'riyadh', nameAr: 'الرياض', countryAr: 'السعودية', lat: 24.7136, lng: 46.6753 },
  { id: 'makkah', nameAr: 'مكة المكرمة', countryAr: 'السعودية', lat: 21.4225, lng: 39.8262 },
  { id: 'madinah', nameAr: 'المدينة المنورة', countryAr: 'السعودية', lat: 24.4672, lng: 39.6111 },
  { id: 'jeddah', nameAr: 'جدة', countryAr: 'السعودية', lat: 21.4858, lng: 39.1925 },
  { id: 'dammam', nameAr: 'الدمام', countryAr: 'السعودية', lat: 26.4207, lng: 50.0888 },
  { id: 'khobar', nameAr: 'الخبر', countryAr: 'السعودية', lat: 26.2172, lng: 50.1971 },
  { id: 'buraidah', nameAr: 'بريدة', countryAr: 'السعودية', lat: 26.326, lng: 43.975 },
  { id: 'taif', nameAr: 'الطائف', countryAr: 'السعودية', lat: 21.2703, lng: 40.4158 },
  { id: 'abha', nameAr: 'أبها', countryAr: 'السعودية', lat: 18.2164, lng: 42.5053 },
  { id: 'tabuk', nameAr: 'تبوك', countryAr: 'السعودية', lat: 28.3838, lng: 36.555 },
  { id: 'hail', nameAr: 'حائل', countryAr: 'السعودية', lat: 27.5114, lng: 41.7208 },
  { id: 'jazan', nameAr: 'جازان', countryAr: 'السعودية', lat: 16.8892, lng: 42.5511 },
  { id: 'najran', nameAr: 'نجران', countryAr: 'السعودية', lat: 17.4924, lng: 44.1277 },
  { id: 'alhofuf', nameAr: 'الأحساء', countryAr: 'السعودية', lat: 25.38, lng: 49.5888 },
  { id: 'kuwait', nameAr: 'الكويت', countryAr: 'الكويت', lat: 29.3759, lng: 47.9774 },
  { id: 'doha', nameAr: 'الدوحة', countryAr: 'قطر', lat: 25.2854, lng: 51.531 },
  { id: 'manama', nameAr: 'المنامة', countryAr: 'البحرين', lat: 26.2285, lng: 50.586 },
  { id: 'abudhabi', nameAr: 'أبوظبي', countryAr: 'الإمارات', lat: 24.4539, lng: 54.3773 },
  { id: 'dubai', nameAr: 'دبي', countryAr: 'الإمارات', lat: 25.2048, lng: 55.2708 },
  { id: 'muscat', nameAr: 'مسقط', countryAr: 'عُمان', lat: 23.588, lng: 58.3829 },
  { id: 'amman', nameAr: 'عمّان', countryAr: 'الأردن', lat: 31.9454, lng: 35.9284 },
  { id: 'cairo', nameAr: 'القاهرة', countryAr: 'مصر', lat: 30.0444, lng: 31.2357 },
  { id: 'alexandria', nameAr: 'الإسكندرية', countryAr: 'مصر', lat: 31.2001, lng: 29.9187 },
  { id: 'baghdad', nameAr: 'بغداد', countryAr: 'العراق', lat: 33.3152, lng: 44.3661 },
  { id: 'beirut', nameAr: 'بيروت', countryAr: 'لبنان', lat: 33.8938, lng: 35.5018 },
  { id: 'damascus', nameAr: 'دمشق', countryAr: 'سوريا', lat: 33.5138, lng: 36.2765 },
  { id: 'jerusalem', nameAr: 'القدس', countryAr: 'فلسطين', lat: 31.7683, lng: 35.2137 },
  { id: 'sanaa', nameAr: 'صنعاء', countryAr: 'اليمن', lat: 15.3694, lng: 44.191 },
  { id: 'khartoum', nameAr: 'الخرطوم', countryAr: 'السودان', lat: 15.5007, lng: 32.5599 },
  { id: 'tunis', nameAr: 'تونس', countryAr: 'تونس', lat: 36.8065, lng: 10.1815 },
  { id: 'algiers', nameAr: 'الجزائر', countryAr: 'الجزائر', lat: 36.7538, lng: 3.0588 },
  { id: 'rabat', nameAr: 'الرباط', countryAr: 'المغرب', lat: 34.0209, lng: -6.8416 },
  { id: 'istanbul', nameAr: 'إسطنبول', countryAr: 'تركيا', lat: 41.0082, lng: 28.9784 },
  { id: 'london', nameAr: 'لندن', countryAr: 'المملكة المتحدة', lat: 51.5072, lng: -0.1276 },
  { id: 'paris', nameAr: 'باريس', countryAr: 'فرنسا', lat: 48.8566, lng: 2.3522 },
  { id: 'newyork', nameAr: 'نيويورك', countryAr: 'الولايات المتحدة', lat: 40.7128, lng: -74.006 },
  { id: 'kualalumpur', nameAr: 'كوالالمبور', countryAr: 'ماليزيا', lat: 3.139, lng: 101.6869 },
];

export const DEFAULT_CITY: CityLocation = CITIES[0]; // الرياض

export function isRamadanHijri(date: Date): boolean {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      month: 'numeric',
    }).formatToParts(date);
    const monthPart = parts.find((p) => p.type === 'month')?.value;
    if (monthPart) {
      return Number(monthPart) === 9;
    }
  } catch {
    // Fallback to standard islamic calendar
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-islamic', {
        month: 'numeric',
      }).formatToParts(date);
      const monthPart = parts.find((p) => p.type === 'month')?.value;
      return Number(monthPart) === 9;
    } catch {
      return false;
    }
  }
  return false;
}

export function getHijriDateArabic(date: Date): string {
  try {
    return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    try {
      return new Intl.DateTimeFormat('ar-u-ca-islamic', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date);
    } catch {
      return '';
    }
  }
}

export function getGregorianDateArabic(date: Date): string {
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      calendar: 'gregory',
    }).format(date);
  } catch {
    return date.toLocaleDateString('ar');
  }
}

function buildUmmAlQuraParams(date: Date) {
  const params = CalculationMethod.UmmAlQura();
  const ramadan = isRamadanHijri(date);
  // Umm Al-Qura standard: Isha is 90 mins after Maghrib; in Ramadan it becomes 120 mins (+30 min)
  params.ishaInterval = ramadan ? 120 : 90;
  return { params, ramadan };
}

export function calculatePrayerTimes(
  lat: number,
  lng: number,
  now: Date = new Date()
): ComputedPrayerTimes {
  const coords = new Coordinates(lat, lng);
  const { params, ramadan } = buildUmmAlQuraParams(now);
  const pt = new PrayerTimes(coords, now, params);

  const times: Record<PrayerKey, Date> = {
    fajr: pt.fajr,
    sunrise: pt.sunrise,
    dhuhr: pt.dhuhr,
    asr: pt.asr,
    maghrib: pt.maghrib,
    isha: pt.isha,
  };

  const ordered: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  let nextKey: PrayerKey | null = null;
  let currentKey: PrayerKey | null = null;

  for (const key of ordered) {
    if (times[key].getTime() > now.getTime()) {
      nextKey = key;
      break;
    }
    currentKey = key;
  }

  if (nextKey) {
    return {
      times,
      isRamadan: ramadan,
      nextPrayer: {
        key: nextKey,
        nameAr: prayerLabel(nextKey, times[nextKey]),
        time: times[nextKey],
        isTomorrow: false,
      },
      currentPrayer: currentKey,
    };
  }

  // After Isha: next prayer is tomorrow's Fajr
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const { params: tomorrowParams } = buildUmmAlQuraParams(tomorrow);
  const tomorrowPt = new PrayerTimes(coords, tomorrow, tomorrowParams);

  return {
    times,
    isRamadan: ramadan,
    nextPrayer: {
      key: 'fajr',
      nameAr: PRAYER_LABELS.fajr,
      time: tomorrowPt.fajr,
      isTomorrow: true,
    },
    currentPrayer: 'isha',
  };
}

export function calculateQiblaBearing(lat: number, lng: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const phi1 = toRad(lat);
  const phi2 = toRad(KAABA_LAT);
  const deltaLambda = toRad(KAABA_LNG - lng);

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

  const theta = Math.atan2(y, x);
  return (toDeg(theta) + 360) % 360;
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function calculateDistanceToMakkahKm(lat: number, lng: number): number {
  return calculateDistanceKm(lat, lng, KAABA_LAT, KAABA_LNG);
}

export function findNearestCity(lat: number, lng: number): CityLocation {
  let nearest = CITIES[0];
  let bestDist = Infinity;
  for (const city of CITIES) {
    const d = calculateDistanceKm(lat, lng, city.lat, city.lng);
    if (d < bestDist) {
      bestDist = d;
      nearest = city;
    }
  }
  return nearest;
}

export async function reverseGeocodeCityArabic(lat: number, lng: number): Promise<CityLocation> {
  const nearest = findNearestCity(lat, lng);
  const nearestDist = calculateDistanceKm(lat, lng, nearest.lat, nearest.lng);

  // If offline or very close to a known city, use clean offline match first if offline
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      id: 'gps',
      nameAr: nearestDist < 120 ? nearest.nameAr : 'موقعك الحالي',
      countryAr: nearestDist < 120 ? nearest.countryAr : '',
      lat,
      lng,
      source: 'gps',
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=ar`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (res.ok) {
      const data = await res.json();
      const cityName =
        data.city || data.locality || data.principalSubdivision || nearest.nameAr;
      const countryName = data.countryName || '';
      return {
        id: 'gps',
        nameAr: cityName,
        countryAr: countryName,
        lat,
        lng,
        source: 'gps',
      };
    }
  } catch {
    // Graceful fallback to nearest known city
  }

  return {
    id: 'gps',
    nameAr: nearestDist < 120 ? nearest.nameAr : 'موقعك الحالي',
    countryAr: nearestDist < 120 ? nearest.countryAr : '',
    lat,
    lng,
    source: 'gps',
  };
}

export async function triggerBrowserNotification(title: string, body: string): Promise<void> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return;
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          dir: 'rtl',
          lang: 'ar',
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: '/icon-192.png',
      dir: 'rtl',
      lang: 'ar',
    });
  } catch {
    // Ignore notification restrictions
  }
}
