import { fixUthmaniDisplay } from './uthmaniFix';
import type { QuranAyah, QuranPageData, SearchResultMatch, SurahInfo } from '../types';

const API_BASE = 'https://api.alquran.cloud/v1';
const DB_NAME = 'waqf_mushaf_db';
const DB_VERSION = 1;
const STORE_PAGES = 'pages';
const STORE_AUDIO = 'audio';
const SURAH_LIST_KEY = 'waqf_surah_list_v1';
const FULL_QURAN_SAVED_KEY = 'waqf_full_quran_saved_v1';
const TOTAL_MUSHAF_PAGES = 604;

const memoryPageCache = new Map<number, QuranPageData>();
const memoryAudioCache = new Map<number, Record<number, string>>();

let activeFullDownloadPromise: Promise<void> | null = null;
const progressListeners = new Set<(percent: number) => void>();
let lastDownloadPercent = 0;

function notifyProgress(percent: number): void {
  lastDownloadPercent = Math.min(100, Math.max(0, Math.round(percent)));
  for (const listener of progressListeners) {
    listener(lastDownloadPercent);
  }
}

function openCacheDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PAGES)) {
          db.createObjectStore(STORE_PAGES);
        }
        if (!db.objectStoreNames.contains(STORE_AUDIO)) {
          db.createObjectStore(STORE_AUDIO);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(storeName: string, key: number): Promise<T | null> {
  const db = await openCacheDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(storeName: string, key: number, value: T): Promise<void> {
  const db = await openCacheDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbSetPageBatch(db: IDBDatabase, pages: QuranPageData[]): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_PAGES, 'readwrite');
      const store = tx.objectStore(STORE_PAGES);
      for (const page of pages) {
        store.put(page, page.number);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('تعذّر حفظ الصفحات في الذاكرة المحلية.'));
    } catch (err) {
      reject(err);
    }
  });
}

async function idbGetAllPages(): Promise<QuranPageData[]> {
  const db = await openCacheDB();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const req = tx.objectStore(STORE_PAGES).getAll();
      req.onsuccess = () => resolve((req.result as QuranPageData[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function getCachedPageCount(): Promise<number> {
  const db = await openCacheDB();
  if (!db) return memoryPageCache.size;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const req = tx.objectStore(STORE_PAGES).count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => resolve(memoryPageCache.size);
    } catch {
      resolve(memoryPageCache.size);
    }
  });
}

export async function isFullQuranCached(): Promise<boolean> {
  const count = await getCachedPageCount();
  if (count >= TOTAL_MUSHAF_PAGES) {
    try {
      localStorage.setItem(FULL_QURAN_SAVED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    return true;
  }
  try {
    if (localStorage.getItem(FULL_QURAN_SAVED_KEY) === '1' && count < TOTAL_MUSHAF_PAGES) {
      localStorage.removeItem(FULL_QURAN_SAVED_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return false;
}

interface RawFullQuranAyah {
  number: number;
  text: string;
  numberInSurah: number;
  juz: number;
  manzil: number;
  page: number;
  ruku: number;
  hizbQuarter: number;
  sajda: boolean | { id: number; recommended: boolean; obligatory: boolean };
}

interface RawFullQuranSurah {
  number: number;
  name: string;
  englishName: string;
  revelationType: string;
  ayahs: RawFullQuranAyah[];
}

/**
 * Downloads the complete Mushaf (604 pages, quran-uthmani) in the background
 * from api.alquran.cloud and stores every page intact in IndexedDB for 100% offline reading.
 */
export function downloadAndCacheFullQuran(
  onProgress?: (percent: number) => void
): Promise<void> {
  if (onProgress) {
    progressListeners.add(onProgress);
    if (activeFullDownloadPromise) {
      onProgress(lastDownloadPercent);
    }
  }

  const cleanupListener = () => {
    if (onProgress) {
      progressListeners.delete(onProgress);
    }
  };

  if (activeFullDownloadPromise) {
    return activeFullDownloadPromise.finally(cleanupListener);
  }

  activeFullDownloadPromise = (async () => {
    if (await isFullQuranCached()) {
      notifyProgress(100);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('لا يوجد اتصال بالإنترنت لحفظ المصحف حاليًا.');
    }

    notifyProgress(2);

    const response = await fetch(`${API_BASE}/quran/quran-uthmani`);
    if (!response.ok) {
      throw new Error('تعذّر تحميل المصحف كاملًا، يرجى المحاولة لاحقًا.');
    }

    let rawText = '';
    if (response.body && typeof response.body.getReader === 'function') {
      const contentLengthHeader = response.headers.get('content-length');
      const totalBytes =
        contentLengthHeader && Number(contentLengthHeader) > 0
          ? Number(contentLengthHeader)
          : 1_850_000;
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let receivedBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          receivedBytes += value.byteLength;
          rawText += decoder.decode(value, { stream: true });
          const downloadRatio = Math.min(0.98, receivedBytes / totalBytes);
          notifyProgress(2 + downloadRatio * 66);
        }
      }
      rawText += decoder.decode();
    } else {
      rawText = await response.text();
    }

    notifyProgress(70);

    const json = JSON.parse(rawText) as {
      code: number;
      data?: { surahs?: RawFullQuranSurah[] };
    };

    if (json.code !== 200 || !json.data || !Array.isArray(json.data.surahs)) {
      throw new Error('تعذّر قراءة بيانات المصحف الكامل.');
    }

    const pagesMap = new Map<number, QuranPageData>();
    const surahList: SurahInfo[] = [];

    for (const rawSurah of json.data.surahs) {
      const surahInfo: SurahInfo = {
        number: rawSurah.number,
        name: rawSurah.name,
        englishName: rawSurah.englishName,
        revelationType: rawSurah.revelationType,
        numberOfAyahs: rawSurah.ayahs.length,
      };
      surahList.push(surahInfo);

      for (const rawAyah of rawSurah.ayahs) {
        const pageNum = rawAyah.page;
        let pageEntry = pagesMap.get(pageNum);
        if (!pageEntry) {
          pageEntry = {
            number: pageNum,
            ayahs: [],
            surahs: {},
          };
          pagesMap.set(pageNum, pageEntry);
        }

        const fullAyah: QuranAyah = {
          number: rawAyah.number,
          text: fixUthmaniDisplay(rawAyah.text),
          surah: surahInfo,
          numberInSurah: rawAyah.numberInSurah,
          juz: rawAyah.juz,
          manzil: rawAyah.manzil,
          page: rawAyah.page,
          ruku: rawAyah.ruku,
          hizbQuarter: rawAyah.hizbQuarter,
          sajda: rawAyah.sajda,
        };

        pageEntry.ayahs.push(fullAyah);
        pageEntry.surahs[String(surahInfo.number)] = surahInfo;
      }
    }

    // Save 114-surah index for instant offline navigation
    if (surahList.length === 114) {
      try {
        localStorage.setItem(SURAH_LIST_KEY, JSON.stringify(surahList));
      } catch {
        // Ignore storage quota errors
      }
    }

    const db = await openCacheDB();
    if (!db) {
      throw new Error('المتصفح لا يدعم التخزين المحلي لحفظ المصحف.');
    }

    const orderedPages = Array.from(pagesMap.values()).sort((a, b) => a.number - b.number);
    const BATCH_SIZE = 40;

    for (let i = 0; i < orderedPages.length; i += BATCH_SIZE) {
      const batch = orderedPages.slice(i, i + BATCH_SIZE);
      await idbSetPageBatch(db, batch);
      const written = Math.min(orderedPages.length, i + batch.length);
      notifyProgress(70 + (written / orderedPages.length) * 30);
      // Yield to main thread between batches so scrolling & swiping remain smooth
      await new Promise((r) => setTimeout(r, 0));
    }

    try {
      localStorage.setItem(FULL_QURAN_SAVED_KEY, '1');
    } catch {
      // Ignore storage errors
    }

    notifyProgress(100);
  })();

  const current = activeFullDownloadPromise;
  return current
    .finally(() => {
      if (activeFullDownloadPromise === current) {
        activeFullDownloadPromise = null;
      }
      cleanupListener();
    });
}

export async function fetchMushafPage(pageNumber: number): Promise<QuranPageData> {
  const page = Math.min(604, Math.max(1, Math.floor(pageNumber)));

  const mem = memoryPageCache.get(page);
  if (mem) return mem;

  // Always check IndexedDB FIRST before touching the network
  const cached = await idbGet<QuranPageData>(STORE_PAGES, page);
  if (cached && cached.ayahs && cached.ayahs.length > 0) {
    memoryPageCache.set(page, cached);
    return cached;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('هذه الصفحة غير محفوظة بعد، يرجى الاتصال بالإنترنت لحفظ المصحف كاملًا.');
  }

  const response = await fetch(`${API_BASE}/page/${page}/quran-uthmani`);
  if (!response.ok) {
    throw new Error('تعذّر تحميل صفحة المصحف، يرجى التحقق من الاتصال بالإنترنت.');
  }
  const json = await response.json();
  if (json.code !== 200 || !json.data || !Array.isArray(json.data.ayahs)) {
    throw new Error('حدث خطأ غير متوقع أثناء جلب الصفحة.');
  }

  const data: QuranPageData = {
    number: json.data.number,
    ayahs: json.data.ayahs,
    surahs: json.data.surahs || {},
  };

  memoryPageCache.set(page, data);
  void idbSet(STORE_PAGES, page, data);
  return data;
}

export async function fetchPageAudioMap(pageNumber: number): Promise<Record<number, string>> {
  const page = Math.min(604, Math.max(1, Math.floor(pageNumber)));

  const mem = memoryAudioCache.get(page);
  if (mem) return mem;

  const cached = await idbGet<Record<number, string>>(STORE_AUDIO, page);
  if (cached && Object.keys(cached).length > 0) {
    memoryAudioCache.set(page, cached);
    return cached;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('الاستماع للتلاوة يحتاج اتصالًا بالإنترنت');
  }

  const response = await fetch(`${API_BASE}/page/${page}/ar.alafasy`);
  if (!response.ok) {
    throw new Error('الاستماع للتلاوة يحتاج اتصالًا بالإنترنت');
  }
  const json = await response.json();
  if (json.code !== 200 || !json.data || !Array.isArray(json.data.ayahs)) {
    throw new Error('لم يتم العثور على روابط التلاوة لهذه الصفحة.');
  }

  const audioMap: Record<number, string> = {};
  for (const ayah of json.data.ayahs) {
    if (ayah.number && typeof ayah.audio === 'string' && ayah.audio.length > 0) {
      audioMap[ayah.number] = ayah.audio;
    }
  }

  memoryAudioCache.set(page, audioMap);
  void idbSet(STORE_AUDIO, page, audioMap);
  return audioMap;
}

export async function fetchSurahList(): Promise<SurahInfo[]> {
  try {
    const raw = localStorage.getItem(SURAH_LIST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SurahInfo[];
      if (Array.isArray(parsed) && parsed.length === 114) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  const response = await fetch(`${API_BASE}/surah`);
  if (!response.ok) {
    throw new Error('تعذّر تحميل فهرس السور، يرجى التحقق من الاتصال بالإنترنت.');
  }
  const json = await response.json();
  if (json.code !== 200 || !Array.isArray(json.data)) {
    throw new Error('تعذّر قراءة فهرس السور.');
  }

  const surahs: SurahInfo[] = json.data.map((s: SurahInfo) => ({
    number: s.number,
    name: s.name,
    englishName: s.englishName,
    revelationType: s.revelationType,
    numberOfAyahs: s.numberOfAyahs,
  }));

  try {
    localStorage.setItem(SURAH_LIST_KEY, JSON.stringify(surahs));
  } catch {
    // Ignore storage quota errors
  }

  return surahs;
}

function normalizeArabicForSearch(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function searchQuranByWord(query: string): Promise<SearchResultMatch[]> {
  const cleaned = query.trim();
  if (cleaned.length < 2) return [];

  // Prefer fast local IndexedDB search when the complete Mushaf is saved (works 100% offline)
  const fullCached = await isFullQuranCached();
  if (fullCached || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    const normalizedQuery = normalizeArabicForSearch(cleaned);
    if (normalizedQuery.length < 2) return [];

    const allPages = await idbGetAllPages();
    if (allPages.length > 0) {
      allPages.sort((a, b) => a.number - b.number);
      const matches: SearchResultMatch[] = [];
      for (const page of allPages) {
        for (const ayah of page.ayahs) {
          if (normalizeArabicForSearch(ayah.text).includes(normalizedQuery)) {
            matches.push({
              number: ayah.number,
              text: ayah.text,
              surah: ayah.surah,
              numberInSurah: ayah.numberInSurah,
              page: page.number,
            });
            if (matches.length >= 60) {
              return matches;
            }
          }
        }
      }
      return matches;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('البحث يحتاج اتصالًا بالإنترنت حتى يكتمل حفظ المصحف.');
    }
  }

  const response = await fetch(
    `${API_BASE}/search/${encodeURIComponent(cleaned)}/all/quran-simple-clean`
  );
  if (response.status === 404) {
    return [];
  }
  if (!response.ok) {
    throw new Error('تعذّر إتمام البحث حاليًا، يرجى التحقق من الاتصال بالإنترنت.');
  }
  const json = await response.json();
  if (json.code !== 200 || !json.data || !Array.isArray(json.data.matches)) {
    return [];
  }

  return json.data.matches.slice(0, 60) as SearchResultMatch[];
}

export async function fetchAyahPageNumber(globalAyahNumber: number): Promise<number> {
  // Check local IndexedDB first if offline or full Quran is cached
  const allPages = await idbGetAllPages();
  for (const page of allPages) {
    if (page.ayahs.some((a) => a.number === globalAyahNumber)) {
      return page.number;
    }
  }

  const response = await fetch(`${API_BASE}/ayah/${globalAyahNumber}/quran-uthmani`);
  if (!response.ok) {
    throw new Error('تعذّر تحديد رقم الصفحة لهذه الآية.');
  }
  const json = await response.json();
  if (json.code !== 200 || !json.data || typeof json.data.page !== 'number') {
    throw new Error('لم يتم العثور على رقم الصفحة.');
  }
  return json.data.page;
}

export function prefetchAdjacentPages(currentPage: number): void {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  if (currentPage < 604) {
    void fetchMushafPage(currentPage + 1).catch(() => {});
  }
  if (currentPage > 1) {
    void fetchMushafPage(currentPage - 1).catch(() => {});
  }
}
