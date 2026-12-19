import type { QuranAyah } from '../types';
import { fetchMushafPage, fetchSurahList } from './quranApi';
import { SURAH_START_PAGES, toArabicDigits } from '../utils/arabic';

const META_API_URL = 'https://api.alquran.cloud/v1/meta';
const META_CACHE_KEY = 'waqf_quran_meta_surahs_v1';
const MEMORIZE_STORAGE_PREFIX = 'waqf_memorize_progress_v1_';
const DEFAULT_RECITER_ID = 'ar.husary';
export const TOTAL_MADINAH_PAGES = 604;

export type MemorizeReciterId =
  | 'ar.husary'
  | 'ar.minshawi'
  | 'ar.alafasy'
  | 'ar.abdulbasitmurattal'
  | 'ar.mahermuaiqly';

export interface MemorizeReciter {
  id: MemorizeReciterId;
  nameAr: string;
  shortNameAr: string;
}

export const MEMORIZE_RECITERS: readonly MemorizeReciter[] = [
  {
    id: 'ar.husary',
    nameAr: 'محمود خليل الحصري (مرتل)',
    shortNameAr: 'الحصري (مرتل)',
  },
  {
    id: 'ar.minshawi',
    nameAr: 'محمد صديق المنشاوي',
    shortNameAr: 'المنشاوي',
  },
  {
    id: 'ar.alafasy',
    nameAr: 'مشاري العفاسي',
    shortNameAr: 'العفاسي',
  },
  {
    id: 'ar.abdulbasitmurattal',
    nameAr: 'عبد الباسط عبد الصمد (مرتل)',
    shortNameAr: 'عبد الباسط (مرتل)',
  },
  {
    id: 'ar.mahermuaiqly',
    nameAr: 'ماهر المعيقلي',
    shortNameAr: 'المعيقلي',
  },
];

export const MEMORIZE_PROGRESS_UPDATED_EVENT = 'waqf-memorize-progress-updated';

export function buildAyahAudioUrl(reciterId: MemorizeReciterId, globalAyahNumber: number): string {
  const bitrate = reciterId === 'ar.abdulbasitmurattal' ? 192 : 128;
  return `https://cdn.islamic.network/quran/audio/${bitrate}/${reciterId}/${globalAyahNumber}.mp3`;
}

export function buildAyahAudioFallbackUrls(
  reciterId: MemorizeReciterId,
  globalAyahNumber: number
): string[] {
  const bitrates = reciterId === 'ar.abdulbasitmurattal' ? [192, 64, 128] : [128, 64, 192];
  return bitrates.map(
    (br) => `https://cdn.islamic.network/quran/audio/${br}/${reciterId}/${globalAyahNumber}.mp3`
  );
}

export interface SurahMetaInfo {
  number: number; // 1..114
  name: string; // e.g. سُورَةُ البَقَرَةِ
  cleanName: string; // e.g. سورة البقرة
  englishName: string;
  revelationType: string;
  numberOfAyahs: number;
  startPage: number; // 1..604
  endPage: number; // 1..604
  totalFaces: number; // endPage - startPage + 1
}

export type MemorizeStage = 'listen' | 'repeat' | 'recite';

export const STAGE_LABELS_AR: Record<MemorizeStage, string> = {
  listen: 'مرحلة الاستماع',
  repeat: 'مرحلة ردّد بعدي',
  recite: 'مرحلة التسميع',
};

export interface FinishedFaceRecord {
  key: string; // `${surahNumber}:${faceNumber}`
  surahNumber: number;
  surahName: string;
  faceNumber: number;
  pageNumber: number;
  completedAt: string; // ISO date
  mistakes: number;
}

export interface LastAyahRecited {
  surahNumber: number;
  surahName: string;
  numberInSurah: number;
  globalNumber: number;
}

export interface MemorizeProgressState {
  userName: string;
  reciterId: MemorizeReciterId;
  activeSessionOpen: boolean;
  lastSurahNumber: number | null;
  lastSurahName: string | null;
  lastFaceNumber: number | null;
  lastPageNumber: number | null;
  lastPartIndex: number; // 0-based
  lastTotalParts: number;
  lastStage: MemorizeStage;
  lastAyahRecited: LastAyahRecited | null;
  finishedFaces: Record<string, FinishedFaceRecord>;
  mistakesByFace: Record<string, number>;
  updatedAt: string;
}

export interface RecitationPart {
  index: number; // 0-based
  ayahs: QuranAyah[];
  fromAyah: number;
  toAyah: number;
}

export interface AyahHalfSplit {
  isSplit: boolean;
  firstText: string;
  secondText: string;
  splitRatio: number; // 0.35..0.65 proportion of audio duration for first half
}

export function getFaceKey(surahNumber: number, faceNumber: number): string {
  return `${surahNumber}:${faceNumber}`;
}

/**
 * Computes Madinah Mushaf page from surah start page and 1-based face number.
 * Formula: mushaf page = (surah start page) + (face number - 1)
 */
export function faceToMushafPage(surahStartPage: number, faceNumber: number): number {
  return Math.min(TOTAL_MADINAH_PAGES, Math.max(1, surahStartPage + (faceNumber - 1)));
}

/**
 * Strips Quranic diacritics from surah names for crisp UI display (e.g. "سورة البقرة").
 */
export function formatCleanSurahName(rawName: string): string {
  const stripped = rawName
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/ٱ/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped || rawName;
}

/**
 * Strips leading "سورة " for compact labels like "آخر آية سمّعتها: البقرة ٢٥".
 */
export function stripSurahPrefix(name: string): string {
  return formatCleanSurahName(name).replace(/^سورة\s+/, '').trim();
}

const ORDINAL_ONES = [
  '',
  'الأول',
  'الثاني',
  'الثالث',
  'الرابع',
  'الخامس',
  'السادس',
  'السابع',
  'الثامن',
  'التاسع',
];

const ORDINAL_TEENS = [
  'العاشر',
  'الحادي عشر',
  'الثاني عشر',
  'الثالث عشر',
  'الرابع عشر',
  'الخامس عشر',
  'السادس عشر',
  'السابع عشر',
  'الثامن عشر',
  'التاسع عشر',
];

const ORDINAL_TENS = ['', '', 'العشرون', 'الثلاثون', 'الأربعون', 'الخمسون'];

export function formatFaceOrdinalArabic(faceNumber: number): string {
  const n = Math.max(1, Math.floor(faceNumber));
  if (n <= 9) return `الوجه ${ORDINAL_ONES[n]}`;
  if (n <= 19) return `الوجه ${ORDINAL_TEENS[n - 10]}`;
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  if (tens <= 5) {
    if (ones === 0) return `الوجه ${ORDINAL_TENS[tens]}`;
    const onesLabel = ones === 1 ? 'الحادي' : ORDINAL_ONES[ones];
    return `الوجه ${onesLabel} و${ORDINAL_TENS[tens]}`;
  }
  return `الوجه ${toArabicDigits(n)}`;
}

let memoryMetaCache: SurahMetaInfo[] | null = null;

interface RawMetaResponse {
  code: number;
  data?: {
    surahs?: {
      references?: Array<{
        number: number;
        name: string;
        englishName: string;
        numberOfAyahs: number;
        revelationType: string;
      }>;
    };
    pages?: {
      references?: Array<{
        surah: number;
        ayah: number;
      }>;
    };
  };
}

function cmpPos(a: { surah: number; ayah: number }, b: { surah: number; ayah: number }): number {
  if (a.surah !== b.surah) return a.surah - b.surah;
  return a.ayah - b.ayah;
}

/**
 * Fetches exact Madinah Mushaf surah metadata (including startPage, endPage, totalFaces)
 * from https://api.alquran.cloud/v1/meta with localStorage caching and offline fallback.
 */
export async function fetchQuranSurahMeta(): Promise<SurahMetaInfo[]> {
  if (memoryMetaCache && memoryMetaCache.length === 114) {
    return memoryMetaCache;
  }

  try {
    const rawCached = localStorage.getItem(META_CACHE_KEY);
    if (rawCached) {
      const parsed = JSON.parse(rawCached) as SurahMetaInfo[];
      if (Array.isArray(parsed) && parsed.length === 114 && typeof parsed[0]?.startPage === 'number') {
        memoryMetaCache = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  // Try live /v1/meta endpoint first when online
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const response = await fetch(META_API_URL);
      if (response.ok) {
        const json = (await response.json()) as RawMetaResponse;
        const surahRefs = json.data?.surahs?.references;
        const pageRefs = json.data?.pages?.references;

        if (
          json.code === 200 &&
          Array.isArray(surahRefs) &&
          surahRefs.length === 114 &&
          Array.isArray(pageRefs) &&
          pageRefs.length >= 604
        ) {
          const computed: SurahMetaInfo[] = surahRefs.map((s) => {
            let startPage = 1;
            let endPage = 1;
            for (let i = 0; i < pageRefs.length; i++) {
              const pRef = pageRefs[i];
              if (cmpPos(pRef, { surah: s.number, ayah: 1 }) <= 0) {
                startPage = i + 1;
              }
              if (cmpPos(pRef, { surah: s.number, ayah: s.numberOfAyahs }) <= 0) {
                endPage = i + 1;
              }
            }
            const safeEnd = Math.max(startPage, Math.min(TOTAL_MADINAH_PAGES, endPage));
            return {
              number: s.number,
              name: s.name,
              cleanName: formatCleanSurahName(s.name),
              englishName: s.englishName,
              revelationType: s.revelationType,
              numberOfAyahs: s.numberOfAyahs,
              startPage,
              endPage: safeEnd,
              totalFaces: safeEnd - startPage + 1,
            };
          });

          memoryMetaCache = computed;
          try {
            localStorage.setItem(META_CACHE_KEY, JSON.stringify(computed));
          } catch {
            // Ignore quota errors
          }
          return computed;
        }
      }
    } catch {
      // Fall back to offline Surah list + SURAH_START_PAGES
    }
  }

  // Offline fallback using cached surah list + exact Madinah SURAH_START_PAGES
  const fallbackList = await fetchSurahList();
  const computed: SurahMetaInfo[] = fallbackList.map((s, idx) => {
    const startPage = SURAH_START_PAGES[idx] ?? 1;
    const nextStart = idx < 113 ? SURAH_START_PAGES[idx + 1] ?? TOTAL_MADINAH_PAGES : TOTAL_MADINAH_PAGES;
    // If next surah starts on a later page, estimate endPage as nextStart - 1 (at least startPage)
    const endPage =
      idx === 113
        ? TOTAL_MADINAH_PAGES
        : nextStart > startPage
        ? nextStart - 1
        : startPage;
    return {
      number: s.number,
      name: s.name,
      cleanName: formatCleanSurahName(s.name),
      englishName: s.englishName,
      revelationType: s.revelationType,
      numberOfAyahs: s.numberOfAyahs,
      startPage,
      endPage,
      totalFaces: Math.max(1, endPage - startPage + 1),
    };
  });

  memoryMetaCache = computed;
  return computed;
}

/**
 * Loads the ayahs for a specific surah on a specific Madinah Mushaf page.
 * Fetches from https://api.alquran.cloud/v1/page/{page}/quran-uthmani (with IndexedDB cache)
 * and filters strictly to the chosen surah's ayahs on that page.
 */
export async function fetchSurahFaceAyahs(
  surahNumber: number,
  mushafPage: number
): Promise<QuranAyah[]> {
  const pageData = await fetchMushafPage(mushafPage);
  const filtered = pageData.ayahs.filter((a) => a.surah.number === surahNumber);
  return filtered;
}

/**
 * Splits a face's ayahs into comfortable ~3-ayah parts for recitation testing.
 * Avoids leaving a tiny 1-ayah trailing chunk when total ayahs > 4 (e.g. 7 -> 3,2,2; 10 -> 3,3,2,2).
 */
export function splitFaceIntoRecitationParts(ayahs: QuranAyah[]): RecitationPart[] {
  if (ayahs.length === 0) return [];
  if (ayahs.length <= 3) {
    return [
      {
        index: 0,
        ayahs,
        fromAyah: ayahs[0].numberInSurah,
        toAyah: ayahs[ayahs.length - 1].numberInSurah,
      },
    ];
  }

  const chunks: QuranAyah[][] = [];
  let cursor = 0;
  const total = ayahs.length;

  while (cursor < total) {
    const remaining = total - cursor;
    if (remaining === 4) {
      chunks.push(ayahs.slice(cursor, cursor + 2));
      chunks.push(ayahs.slice(cursor + 2, cursor + 4));
      break;
    }
    chunks.push(ayahs.slice(cursor, cursor + 3));
    cursor += 3;
  }

  return chunks.map((group, idx) => ({
    index: idx,
    ayahs: group,
    fromAyah: group[0].numberInSurah,
    toAyah: group[group.length - 1].numberInSurah,
  }));
}

const WAQF_MARKS_RE = /[\u06D6-\u06DC\u06DE]/;

/**
 * Splits a long ayah (>= 16 words) cleanly into two halves for the "ردّد بعدي" stage,
 * preferring a natural Quranic waqf stop mark near the midpoint.
 */
export function splitLongAyahInHalf(text: string): AyahHalfSplit {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 16) {
    return {
      isSplit: false,
      firstText: text.trim(),
      secondText: '',
      splitRatio: 1,
    };
  }

  const mid = Math.floor(words.length / 2);
  const searchRadius = Math.max(2, Math.floor(words.length * 0.22));
  let splitIdx = mid;

  // Prefer a word containing a waqf mark closest to the midpoint
  let bestDist = Infinity;
  for (let i = Math.max(4, mid - searchRadius); i <= Math.min(words.length - 5, mid + searchRadius); i++) {
    if (WAQF_MARKS_RE.test(words[i])) {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        splitIdx = i + 1;
      }
    }
  }

  const firstWords = words.slice(0, splitIdx);
  const secondWords = words.slice(splitIdx);
  const firstChars = firstWords.join(' ').length;
  const totalChars = Math.max(1, text.trim().length);
  const splitRatio = Math.min(0.68, Math.max(0.32, firstChars / totalChars));

  return {
    isSplit: true,
    firstText: firstWords.join(' '),
    secondText: secondWords.join(' '),
    splitRatio,
  };
}

/**
 * Resolves the next surah & face after completing (surahNumber, faceNumber).
 */
export function getNextSurahFace(
  metaList: SurahMetaInfo[],
  surahNumber: number,
  faceNumber: number
): { surah: SurahMetaInfo; faceNumber: number; pageNumber: number } | null {
  const current = metaList.find((s) => s.number === surahNumber);
  if (!current) return null;

  if (faceNumber < current.totalFaces) {
    const nextFace = faceNumber + 1;
    return {
      surah: current,
      faceNumber: nextFace,
      pageNumber: faceToMushafPage(current.startPage, nextFace),
    };
  }

  // Advance to the next surah, face 1
  const nextSurah = metaList.find((s) => s.number === surahNumber + 1);
  if (!nextSurah) return null;

  return {
    surah: nextSurah,
    faceNumber: 1,
    pageNumber: nextSurah.startPage,
  };
}

// --- LocalStorage persistence scoped under the registered user's name ---

function getStorageKeyForUser(userName: string): string {
  const clean = userName.trim().toLowerCase().replace(/\s+/g, '_') || 'default';
  return `${MEMORIZE_STORAGE_PREFIX}${encodeURIComponent(clean)}`;
}

export function createEmptyMemorizeProgress(userName: string): MemorizeProgressState {
  return {
    userName: userName.trim(),
    reciterId: DEFAULT_RECITER_ID,
    activeSessionOpen: false,
    lastSurahNumber: null,
    lastSurahName: null,
    lastFaceNumber: null,
    lastPageNumber: null,
    lastPartIndex: 0,
    lastTotalParts: 1,
    lastStage: 'listen',
    lastAyahRecited: null,
    finishedFaces: {},
    mistakesByFace: {},
    updatedAt: new Date().toISOString(),
  };
}

function isValidReciterId(value: unknown): value is MemorizeReciterId {
  return MEMORIZE_RECITERS.some((r) => r.id === value);
}

function isValidStage(value: unknown): value is MemorizeStage {
  return value === 'listen' || value === 'repeat' || value === 'recite';
}

export function loadMemorizeProgress(userName: string): MemorizeProgressState {
  const base = createEmptyMemorizeProgress(userName);
  try {
    const raw = localStorage.getItem(getStorageKeyForUser(userName));
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<MemorizeProgressState>;
    if (!parsed || typeof parsed !== 'object') return base;

    return {
      userName: userName.trim() || parsed.userName || '',
      reciterId: isValidReciterId(parsed.reciterId) ? parsed.reciterId : DEFAULT_RECITER_ID,
      activeSessionOpen: Boolean(parsed.activeSessionOpen),
      lastSurahNumber: typeof parsed.lastSurahNumber === 'number' ? parsed.lastSurahNumber : null,
      lastSurahName: typeof parsed.lastSurahName === 'string' ? parsed.lastSurahName : null,
      lastFaceNumber: typeof parsed.lastFaceNumber === 'number' ? parsed.lastFaceNumber : null,
      lastPageNumber: typeof parsed.lastPageNumber === 'number' ? parsed.lastPageNumber : null,
      lastPartIndex:
        typeof parsed.lastPartIndex === 'number' && parsed.lastPartIndex >= 0
          ? parsed.lastPartIndex
          : 0,
      lastTotalParts:
        typeof parsed.lastTotalParts === 'number' && parsed.lastTotalParts >= 1
          ? parsed.lastTotalParts
          : 1,
      lastStage: isValidStage(parsed.lastStage) ? parsed.lastStage : 'listen',
      lastAyahRecited:
        parsed.lastAyahRecited &&
        typeof parsed.lastAyahRecited.surahNumber === 'number' &&
        typeof parsed.lastAyahRecited.numberInSurah === 'number'
          ? parsed.lastAyahRecited
          : null,
      finishedFaces:
        parsed.finishedFaces && typeof parsed.finishedFaces === 'object'
          ? parsed.finishedFaces
          : {},
      mistakesByFace:
        parsed.mistakesByFace && typeof parsed.mistakesByFace === 'object'
          ? parsed.mistakesByFace
          : {},
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : base.updatedAt,
    };
  } catch {
    return base;
  }
}

export function saveMemorizeProgress(progress: MemorizeProgressState): void {
  try {
    const payload: MemorizeProgressState = {
      ...progress,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(getStorageKeyForUser(progress.userName), JSON.stringify(payload));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(MEMORIZE_PROGRESS_UPDATED_EVENT));
    }
  } catch {
    // Ignore storage quota issues
  }
}

export interface MemorizeSummaryStats {
  finishedFacesCount: number;
  uniquePagesCount: number;
  juzEquivalent: number; // uniquePages / 20
  juzFormattedAr: string;
  percentOfQuran: number;
  totalMistakes: number;
}

export function computeMemorizeSummary(progress: MemorizeProgressState): MemorizeSummaryStats {
  const records = Object.values(progress.finishedFaces);
  const finishedFacesCount = records.length;
  const uniquePages = new Set(records.map((r) => r.pageNumber));
  const uniquePagesCount = uniquePages.size;
  const juzEquivalent = uniquePagesCount / 20;
  const juzRounded = Math.round(juzEquivalent * 10) / 10;
  const juzFormattedAr = Number.isInteger(juzRounded)
    ? toArabicDigits(juzRounded)
    : toArabicDigits(juzRounded.toFixed(1)).replace('.', '٫');
  const percentOfQuran = Math.min(
    100,
    Math.round((uniquePagesCount / TOTAL_MADINAH_PAGES) * 100)
  );
  const totalMistakes = Object.values(progress.mistakesByFace).reduce(
    (sum, n) => sum + (Number.isFinite(n) ? n : 0),
    0
  );

  return {
    finishedFacesCount,
    uniquePagesCount,
    juzEquivalent,
    juzFormattedAr,
    percentOfQuran,
    totalMistakes,
  };
}

export function formatArabicDateShort(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('ar-SA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}
