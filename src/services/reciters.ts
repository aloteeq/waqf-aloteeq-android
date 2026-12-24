import { useEffect, useState } from 'react';

/**
 * Single source of truth for the Quran reciters offered in the app
 * (Mushaf player, hifz circle and memorization mode). All are Hafs, ayah by ayah.
 */
export type ReciterId =
  | 'ar.alafasy'
  | 'ar.husary'
  | 'ar.minshawi'
  | 'ar.abdulbasitmurattal'
  | 'ar.mahermuaiqly'
  | 'sudais'
  | 'shuraym'
  | 'dussary'
  | 'juhany'
  | 'budair'
  | 'hudhaify'
  | 'ayyoub'
  | 'jaber'
  | 'ghamadi'
  | 'qatami'
  | 'ajmy'
  | 'shatri'
  | 'abbad'
  | 'rifai'
  | 'husary_muallim';

export interface Reciter {
  id: ReciterId;
  nameAr: string;
  shortNameAr: string;
  /** cdn.islamic.network bitrates in order of preference (files named by global ayah number). */
  cdnBitrates?: readonly number[];
  /** everyayah.com folders in order of preference (files named SSSAAA.mp3). */
  folders: readonly string[];
}

export const RECITERS: readonly Reciter[] = [
  { id: 'ar.alafasy', nameAr: 'مشاري العفاسي', shortNameAr: 'العفاسي', cdnBitrates: [128, 64], folders: ['Alafasy_128kbps'] },
  { id: 'sudais', nameAr: 'عبد الرحمن السديس', shortNameAr: 'السديس', folders: ['Abdurrahmaan_As-Sudais_192kbps', 'Abdurrahmaan_As-Sudais_64kbps'] },
  { id: 'shuraym', nameAr: 'سعود الشريم', shortNameAr: 'الشريم', folders: ['Saood_ash-Shuraym_128kbps', 'Saood_ash-Shuraym_64kbps'] },
  { id: 'ar.mahermuaiqly', nameAr: 'ماهر المعيقلي', shortNameAr: 'المعيقلي', cdnBitrates: [128, 64], folders: ['MaherAlMuaiqly128kbps'] },
  { id: 'dussary', nameAr: 'ياسر الدوسري', shortNameAr: 'الدوسري', folders: ['Yasser_Ad-Dussary_128kbps'] },
  { id: 'juhany', nameAr: 'عبد الله عواد الجهني', shortNameAr: 'الجهني', folders: ['Abdullaah_3awwaad_Al-Juhaynee_128kbps'] },
  { id: 'budair', nameAr: 'صلاح البدير', shortNameAr: 'البدير', folders: ['Salah_Al_Budair_128kbps'] },
  { id: 'hudhaify', nameAr: 'علي الحذيفي', shortNameAr: 'الحذيفي', folders: ['Hudhaify_128kbps', 'Hudhaify_64kbps'] },
  { id: 'ayyoub', nameAr: 'محمد أيوب', shortNameAr: 'محمد أيوب', folders: ['Muhammad_Ayyoub_128kbps', 'Muhammad_Ayyoub_64kbps'] },
  { id: 'jaber', nameAr: 'علي جابر', shortNameAr: 'علي جابر', folders: ['Ali_Jaber_64kbps'] },
  { id: 'ghamadi', nameAr: 'سعد الغامدي', shortNameAr: 'الغامدي', folders: ['Ghamadi_40kbps'] },
  { id: 'qatami', nameAr: 'ناصر القطامي', shortNameAr: 'القطامي', folders: ['Nasser_Alqatami_128kbps'] },
  { id: 'ajmy', nameAr: 'أحمد العجمي', shortNameAr: 'العجمي', folders: ['ahmed_ibn_ali_al_ajamy_128kbps', 'Ahmed_ibn_Ali_al-Ajamy_64kbps_QuranExplorer.Com'] },
  { id: 'shatri', nameAr: 'أبو بكر الشاطري', shortNameAr: 'الشاطري', folders: ['Abu_Bakr_Ash-Shaatree_128kbps', 'Abu_Bakr_Ash-Shaatree_64kbps'] },
  { id: 'abbad', nameAr: 'فارس عباد', shortNameAr: 'فارس عباد', folders: ['Fares_Abbad_64kbps'] },
  { id: 'rifai', nameAr: 'هاني الرفاعي', shortNameAr: 'هاني الرفاعي', folders: ['Hani_Rifai_192kbps', 'Hani_Rifai_64kbps'] },
  { id: 'ar.husary', nameAr: 'محمود خليل الحصري (مرتل)', shortNameAr: 'الحصري (مرتل)', cdnBitrates: [128, 64], folders: ['Husary_128kbps'] },
  { id: 'husary_muallim', nameAr: 'محمود خليل الحصري (المصحف المعلم)', shortNameAr: 'الحصري (المعلم)', folders: ['Husary_Muallim_128kbps'] },
  { id: 'ar.minshawi', nameAr: 'محمد صديق المنشاوي', shortNameAr: 'المنشاوي', cdnBitrates: [128, 64], folders: ['Minshawy_Murattal_128kbps'] },
  { id: 'ar.abdulbasitmurattal', nameAr: 'عبد الباسط عبد الصمد (مرتل)', shortNameAr: 'عبد الباسط (مرتل)', cdnBitrates: [192, 64], folders: ['Abdul_Basit_Murattal_192kbps'] },
];

const DEFAULT_RECITER_ID: ReciterId = 'ar.alafasy';
const STORAGE_KEY = 'waqf_listen_reciter_v1';
const CHANGED_EVENT = 'waqf-listen-reciter-changed';

// Ayah count of each surah (total 6236)
const AYAH_COUNTS: readonly number[] = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
  112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89,
  59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30,
  52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15,
  21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

export function globalAyahToFileCode(globalAyahNumber: number): string {
  let rest = globalAyahNumber;
  let surah = 1;
  for (const count of AYAH_COUNTS) {
    if (rest <= count) break;
    rest -= count;
    surah += 1;
  }
  return `${String(surah).padStart(3, '0')}${String(rest).padStart(3, '0')}`;
}

export function isReciterId(value: unknown): value is ReciterId {
  return RECITERS.some((r) => r.id === value);
}

export function getReciter(id: ReciterId): Reciter {
  return RECITERS.find((r) => r.id === id) ?? RECITERS[0];
}

/** All addresses for one ayah by the SAME reciter, best first. Never mixes reciters. */
export function buildReciterAyahUrls(id: ReciterId, globalAyahNumber: number): string[] {
  const reciter = getReciter(id);
  const code = globalAyahToFileCode(globalAyahNumber);
  return [
    ...(reciter.cdnBitrates ?? []).map(
      (br) => `https://cdn.islamic.network/quran/audio/${br}/${reciter.id}/${globalAyahNumber}.mp3`
    ),
    ...reciter.folders.map((folder) => `https://everyayah.com/data/${folder}/${code}.mp3`),
  ];
}

/** Starts the first address that works. Rejects if none does, or if playback was interrupted. */
export async function playFirstWorkingUrl(
  player: HTMLAudioElement,
  urls: readonly string[]
): Promise<void> {
  let lastError: unknown = null;
  for (const url of urls) {
    player.src = url;
    try {
      await player.play();
      return;
    } catch (err) {
      lastError = err;
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'AbortError' || name === 'NotAllowedError') throw err;
    }
  }
  throw lastError ?? new Error('NO_AUDIO');
}

export function loadListenReciter(): ReciterId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (isReciterId(raw)) return raw;
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_RECITER_ID;
}

/** The reciter chosen for listening, remembered on the device and shared by all screens. */
export function useListenReciter(): [ReciterId, (id: ReciterId) => void] {
  const [reciterId, setReciterId] = useState<ReciterId>(loadListenReciter);

  useEffect(() => {
    const onChange = (e: Event) => setReciterId((e as CustomEvent<ReciterId>).detail);
    window.addEventListener(CHANGED_EVENT, onChange);
    return () => window.removeEventListener(CHANGED_EVENT, onChange);
  }, []);

  const change = (id: ReciterId) => {
    setReciterId(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Ignore storage quota errors
    }
    window.dispatchEvent(new CustomEvent<ReciterId>(CHANGED_EVENT, { detail: id }));
  };

  return [reciterId, change];
}
