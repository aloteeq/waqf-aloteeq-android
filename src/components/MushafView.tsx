import { fixUthmaniDisplay } from '../services/uthmaniFix';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  List,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from 'lucide-react';
import type {
  BookmarkData,
  MushafFocusRequest,
  QuranAyah,
  QuranPageData,
  SearchResultMatch,
  SurahInfo,
} from '../types';
import {
  downloadAndCacheFullQuran,
  fetchAyahPageNumber,
  fetchMushafPage,
  fetchSurahList,
  getCachedPageCount,
  isFullQuranCached,
  prefetchAdjacentPages,
  searchQuranByWord,
} from '../services/quranApi';
import {
  buildReciterAyahUrls,
  getReciter,
  playFirstWorkingUrl,
  useListenReciter,
  type ReciterId,
} from '../services/reciters';
import { ReciterSelect } from './ReciterSelect';
import {
  formatAyahCountArabic,
  formatUthmaniForHafs,
  getJuzLabel,
  JUZ_LIST,
  SURAH_START_PAGES,
  toArabicDigits,
} from '../utils/arabic';
import { AyahEndMedallion, LineDotDivider, MushafPageFrame } from './Ornaments';

const LAST_PAGE_KEY = 'waqf_last_page';
const BOOKMARK_KEY = 'waqf_bookmark_v1';
const FONT_PREF_KEY = 'waqf_quran_font_pref_v2';
const OFFLINE_SAVED_NOTICE_KEY = 'quranSavedNoticeShown';
const MIN_AUTO_FONT_SIZE = 14;
const MAX_AUTO_FONT_SIZE = 34;

type DrawerTab = 'surahs' | 'juz' | 'search' | 'goto';

interface FontPreference {
  mode: 'auto' | 'manual';
  size: number;
}

function loadInitialPage(): number {
  try {
    const saved = Number(localStorage.getItem(LAST_PAGE_KEY));
    if (Number.isInteger(saved) && saved >= 1 && saved <= 604) {
      return saved;
    }
  } catch {
    // Ignore storage issues
  }
  return 1;
}

function loadBookmark(): BookmarkData | null {
  try {
    const raw = localStorage.getItem(BOOKMARK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BookmarkData;
    if (parsed && typeof parsed.page === 'number') return parsed;
  } catch {
    // Ignore storage issues
  }
  return null;
}

function loadFontPreference(): FontPreference {
  try {
    const raw = localStorage.getItem(FONT_PREF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FontPreference>;
      if (
        parsed.mode === 'manual' &&
        typeof parsed.size === 'number' &&
        parsed.size >= MIN_AUTO_FONT_SIZE &&
        parsed.size <= 40
      ) {
        return { mode: 'manual', size: parsed.size };
      }
      if (parsed.mode === 'auto') {
        return { mode: 'auto', size: 20 };
      }
    }
  } catch {
    // Ignore storage issues
  }
  return { mode: 'auto', size: 20 };
}

function hasShownOfflineSavedNotice(): boolean {
  try {
    return (
      localStorage.getItem(OFFLINE_SAVED_NOTICE_KEY) === 'true' ||
      localStorage.getItem('waqf_offline_saved_notice_shown_v1') === '1'
    );
  } catch {
    return false;
  }
}

function markOfflineSavedNoticeShown(): void {
  try {
    localStorage.setItem(OFFLINE_SAVED_NOTICE_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

function computeLineHeight(fontSizePx: number, isAuto: boolean): number {
  if (!isAuto) return 2.05;
  if (fontSizePx <= 15) return 1.72;
  if (fontSizePx <= 17.5) return 1.78;
  if (fontSizePx <= 20.5) return 1.86;
  return 1.94;
}

/**
 * Splits API-returned Basmalah prefix on Ayah 1 for Surahs 2..114 (excluding Surah 9)
 * strictly from the API response string itself (zero hardcoded Quran text).
 */
function splitApiBasmalah(ayah: QuranAyah): { basmalah: string | null; verseText: string } {
  if (ayah.numberInSurah !== 1 || ayah.surah.number === 1 || ayah.surah.number === 9) {
    return { basmalah: null, verseText: ayah.text };
  }
  const trimmed = ayah.text.trim();
  const words = trimmed.split(/\s+/);
  if (words.length >= 5) {
    return {
      basmalah: words.slice(0, 4).join(' '),
      verseText: words.slice(4).join(' '),
    };
  }
  return { basmalah: null, verseText: trimmed };
}

/**
 * Display-only highlighting for Quranic waqf marks (U+06D6..U+06DC) and sajdah mark (U+06E9).
 * Wraps every mark (along with its preceding base space when present so combining marks
 * inherit #b3261e in Chrome/Safari with KFGQPC Hafs) inside <span class="waqf"> without
 * deleting or altering a single character.
 */
function renderWithColoredWaqfMarks(text: string): React.ReactNode {
  text = fixUthmaniDisplay(text);
  const parts = text.split(/([ \u00A0]?[\u06D6-\u06DC\u06E9])/g);
  if (parts.length === 1) return text;

  return parts.map((part, idx) => {
    if (!part) return null;
    if (idx % 2 === 1) {
      return (
        <span key={idx} className="waqf">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface MushafViewProps {
  focusRequest?: MushafFocusRequest | null;
  onClearFocus?: () => void;
  onReturnToHifz?: () => void;
}

export const MushafView: React.FC<MushafViewProps> = ({
  focusRequest = null,
  onClearFocus,
  onReturnToHifz,
}) => {
  const [pageNumber, setPageNumber] = useState<number>(loadInitialPage);
  const [pageData, setPageData] = useState<QuranPageData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [cachedCount, setCachedCount] = useState<number>(0);
  const [offlineSaveState, setOfflineSaveState] = useState<
    'checking' | 'downloading' | 'saved' | 'error'
  >('checking');
  const [offlineSavePercent, setOfflineSavePercent] = useState<number>(0);
  const [showSavedToast, setShowSavedToast] = useState<boolean>(false);
  const savedToastTimerRef = useRef<number | null>(null);

  const [bookmark, setBookmark] = useState<BookmarkData | null>(loadBookmark);
  const [fontPref, setFontPref] = useState<FontPreference>(loadFontPreference);
  const [autoFontSize, setAutoFontSize] = useState<number>(19);
  const [articleWidth, setArticleWidth] = useState<number>(360);
  const [fitTick, setFitTick] = useState<number>(0);
  const [toolbarVisible, setToolbarVisible] = useState<boolean>(false);
  const [highlightedAyah, setHighlightedAyah] = useState<number | null>(null);
  const [focusAyahSet, setFocusAyahSet] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!focusRequest) {
      setFocusAyahSet(new Set());
      return;
    }
    const clamped = Math.min(604, Math.max(1, Math.floor(focusRequest.page)));
    setToolbarVisible(false);
    setPageNumber(clamped);
    setFocusAyahSet(new Set(focusRequest.highlightAyahNumbers));
    pageTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [focusRequest]);

  // Audio playback state (the reciter is chosen by the user and remembered)
  const [reciterId, setReciterId] = useListenReciter();
  const reciterIdRef = useRef<ReciterId>(reciterId);
  const audioRunRef = useRef<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [audioLoading, setAudioLoading] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [playingAyahIndex, setPlayingAyahIndex] = useState<number | null>(null);
  const [autoAdvancePage, setAutoAdvancePage] = useState<boolean>(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const shouldAutoPlayPageRef = useRef<boolean>(false);

  // Mobile Drawer & Shared Index/Search state
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('surahs');
  const [surahs, setSurahs] = useState<SurahInfo[]>([]);
  const [surahLoading, setSurahLoading] = useState<boolean>(false);
  const [surahFilter, setSurahFilter] = useState<string>('');
  const [jumpInput, setJumpInput] = useState<string>(String(pageNumber));

  // Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchResultMatch[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [resolvingMatchId, setResolvingMatchId] = useState<number | null>(null);

  // Swipe gesture & layout refs
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef<boolean>(false);
  const [swipeHint, setSwipeHint] = useState<'next' | 'prev' | null>(null);
  const pageTopRef = useRef<HTMLDivElement | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);

  const stopAudio = useCallback(() => {
    audioRunRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setPlayingAyahIndex(null);
    setAudioLoading(false);
    shouldAutoPlayPageRef.current = false;
  }, []);

  // Cleanup audio and toast timer on unmount
  useEffect(() => {
    return () => {
      audioRunRef.current += 1;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (savedToastTimerRef.current !== null) {
        window.clearTimeout(savedToastTimerRef.current);
      }
    };
  }, []);

  // Persist last read page
  useEffect(() => {
    try {
      localStorage.setItem(LAST_PAGE_KEY, String(pageNumber));
    } catch {
      // Ignore storage errors
    }
    setJumpInput(String(pageNumber));
  }, [pageNumber]);

  // Persist font preference (auto-fit vs manual size)
  useEffect(() => {
    try {
      localStorage.setItem(FONT_PREF_KEY, JSON.stringify(fontPref));
    } catch {
      // Ignore storage errors
    }
  }, [fontPref]);

  // Re-trigger viewport auto-fit on resize, orientation change, visibility, and KFGQPC Hafs font load
  useEffect(() => {
    const bump = () => setFitTick((t) => t + 1);
    window.addEventListener('resize', bump);
    window.addEventListener('orientationchange', bump);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', bump);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && articleRef.current) {
      let lastWidth = Math.round(articleRef.current.getBoundingClientRect().width);
      ro = new ResizeObserver((entries) => {
        const w = Math.round(entries[0]?.contentRect.width ?? 0);
        if (w > 0 && Math.abs(w - lastWidth) >= 2) {
          lastWidth = w;
          setArticleWidth(w);
          bump();
        }
      });
      ro.observe(articleRef.current);
    }

    const fontSet = typeof document !== 'undefined' && 'fonts' in document ? document.fonts : null;
    if (fontSet) {
      void fontSet.load('400 20px "KFGQPC Hafs"').then(bump).catch(() => {});
      void fontSet.ready.then(bump);
      fontSet.addEventListener('loadingdone', bump);
    }

    return () => {
      window.removeEventListener('resize', bump);
      window.removeEventListener('orientationchange', bump);
      vv?.removeEventListener('resize', bump);
      ro?.disconnect();
      fontSet?.removeEventListener('loadingdone', bump);
    };
  }, []);

  // Re-measure one frame after pageData finishes rendering so webfont metrics have fully settled
  useEffect(() => {
    if (fontPref.mode !== 'auto' || loading || !pageData) return;
    const rafId = window.requestAnimationFrame(() => {
      setFitTick((t) => t + 1);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [fontPref.mode, loading, pageData]);

  // Automatically compute Mushaf font size via binary search (start large -> shrink until
  // header + frame + all lines + page number fit between top app bar and bottom nav bar; min 14px)
  useLayoutEffect(() => {
    if (fontPref.mode !== 'auto' || loading || !pageData) return;
    const articleEl = articleRef.current;
    if (!articleEl) return;

    const rect = articleEl.getBoundingClientRect();
    if (rect.width < 120) return;
    setArticleWidth(rect.width);

    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const appHeaderEl =
      document.querySelector('header.sticky') ?? document.querySelector('header');
    const headerHeight = appHeaderEl ? appHeaderEl.getBoundingClientRect().height : 54;
    const bottomNavEl = document.querySelector('nav[aria-label="التنقل السفلي"]');
    const bottomNavHeight = bottomNavEl ? bottomNavEl.getBoundingClientRect().height : 64;
    const isDesktop = window.innerWidth >= 1024;

    const availableHeight = isDesktop
      ? Math.min(820, Math.max(440, viewportHeight - headerHeight - bottomNavHeight - 24))
      : Math.max(320, viewportHeight - headerHeight - bottomNavHeight - 12);

    const applyCandidateSize = (sizePx: number) => {
      const lh = computeLineHeight(sizePx, true);
      articleEl.style.setProperty('--quran-computed-font-size', `${sizePx.toFixed(2)}px`);
      articleEl.style.setProperty(
        '--quran-basmalah-size',
        `${Math.max(MIN_AUTO_FONT_SIZE, sizePx - 1.5).toFixed(2)}px`
      );
      articleEl.style.setProperty('--quran-line-height', String(lh));
    };

    // Start from large size; if even the minimum (14px) exceeds available height, clamp to 14px
    let lo = MIN_AUTO_FONT_SIZE;
    let hi = pageData.number <= 2 ? MAX_AUTO_FONT_SIZE : isDesktop ? 30 : 28;

    applyCandidateSize(hi);
    let best = MIN_AUTO_FONT_SIZE;

    if (articleEl.getBoundingClientRect().height <= availableHeight) {
      best = hi;
    } else {
      for (let step = 0; step < 10; step++) {
        const mid = (lo + hi) / 2;
        applyCandidateSize(mid);
        const measuredHeight = articleEl.getBoundingClientRect().height;
        if (measuredHeight <= availableHeight) {
          best = mid;
          lo = mid;
        } else {
          hi = mid;
        }
      }
    }

    const finalSize = Math.max(MIN_AUTO_FONT_SIZE, Math.floor(best * 10) / 10);
    applyCandidateSize(finalSize);
    setAutoFontSize(finalSize);
  }, [fontPref.mode, loading, pageData, fitTick]);

  // Fetch Surah index once
  useEffect(() => {
    let active = true;
    setSurahLoading(true);
    fetchSurahList()
      .then((list) => {
        if (active) setSurahs(list);
      })
      .catch(() => {
        // Surah list will retry if user opens index while online
      })
      .finally(() => {
        if (active) setSurahLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const triggerOneTimeSavedToast = useCallback(() => {
    if (hasShownOfflineSavedNotice()) return;
    markOfflineSavedNoticeShown();
    setShowSavedToast(true);
    if (savedToastTimerRef.current !== null) {
      window.clearTimeout(savedToastTimerRef.current);
    }
    savedToastTimerRef.current = window.setTimeout(() => {
      setShowSavedToast(false);
      savedToastTimerRef.current = null;
    }, 3000);
  }, []);

  // Background full Mushaf download into IndexedDB on first open with internet
  const startFullOfflineSave = useCallback(async () => {
    const alreadySaved = await isFullQuranCached();
    if (alreadySaved) {
      setOfflineSavePercent(100);
      setOfflineSaveState('saved');
      setCachedCount(604);
      // Already cached on an earlier visit: never show the notice again
      markOfflineSavedNoticeShown();
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOfflineSaveState('error');
      return;
    }

    setOfflineSaveState('downloading');
    try {
      await downloadAndCacheFullQuran((percent) => {
        setOfflineSavePercent(percent);
      });
      setOfflineSavePercent(100);
      setOfflineSaveState('saved');
      setCachedCount(604);
      triggerOneTimeSavedToast();
      // Populate Surah list from saved cache if not loaded yet
      fetchSurahList()
        .then(setSurahs)
        .catch(() => {});
    } catch {
      const savedNow = await isFullQuranCached();
      if (savedNow) {
        setOfflineSavePercent(100);
        setOfflineSaveState('saved');
        setCachedCount(604);
        triggerOneTimeSavedToast();
      } else {
        setOfflineSaveState('error');
      }
    }
  }, [triggerOneTimeSavedToast]);

  useEffect(() => {
    void startFullOfflineSave();

    const handleOnline = () => {
      void startFullOfflineSave();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [startFullOfflineSave]);

  // Fetch current Mushaf page
  const loadPage = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError(null);
    setAudioError(null);
    try {
      const data = await fetchMushafPage(targetPage);
      setPageData(data);
      prefetchAdjacentPages(targetPage);
      const count = await getCachedPageCount();
      setCachedCount(count);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'تعذّر تحميل هذه الصفحة، يرجى التحقق من الاتصال بالإنترنت.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPage(pageNumber);
  }, [pageNumber, loadPage]);

  // Play a specific ayah index on the current page
  const playAyahAtIndex = useCallback(
    async (index: number, currentData: QuranPageData | null) => {
      const data = currentData ?? pageData;
      if (!data || index < 0 || index >= data.ayahs.length) {
        stopAudio();
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsPlaying(false);
        setAudioLoading(false);
        setAudioError('الاستماع للتلاوة يحتاج اتصالًا بالإنترنت');
        return;
      }

      setAudioError(null);
      setAudioLoading(true);

      const run = ++audioRunRef.current;

      try {
        const ayah = data.ayahs[index];
        if (!audioRef.current) {
          audioRef.current = new Audio();
        }
        const player = audioRef.current;
        player.onended = null;
        player.onerror = null;
        player.pause();
        setPlayingAyahIndex(index);
        setHighlightedAyah(ayah.number);

        await playFirstWorkingUrl(
          player,
          buildReciterAyahUrls(reciterIdRef.current, ayah.number)
        );
        if (run !== audioRunRef.current) return;

        player.onended = () => {
          if (index + 1 < data.ayahs.length) {
            void playAyahAtIndex(index + 1, data);
          } else if (autoAdvancePage && data.number < 604) {
            shouldAutoPlayPageRef.current = true;
            setPlayingAyahIndex(null);
            setPageNumber(data.number + 1);
          } else {
            setIsPlaying(false);
            setPlayingAyahIndex(null);
          }
        };
        player.onerror = () => {
          setAudioLoading(false);
          setIsPlaying(false);
          setAudioError(
            typeof navigator !== 'undefined' && !navigator.onLine
              ? 'الاستماع للتلاوة يحتاج اتصالًا بالإنترنت'
              : 'تعذّر تشغيل التلاوة الصوتية، تأكد من الاتصال بالإنترنت.'
          );
        };

        setIsPlaying(true);
        setAudioLoading(false);

        // Scroll playing ayah gently into view
        const el = document.getElementById(`ayah-${ayah.number}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } catch (err) {
        if (run !== audioRunRef.current) return;
        setAudioLoading(false);
        setIsPlaying(false);
        // The user paused while the ayah was still loading: not an error
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setAudioError('الاستماع للتلاوة يحتاج اتصالًا بالإنترنت');
        } else {
          setAudioError(
            err instanceof DOMException && err.name === 'NotAllowedError'
              ? 'تعذّر تشغيل التلاوة تلقائيًا، اضغط «استماع» مرة أخرى.'
              : 'تعذّر تشغيل تلاوة هذا القارئ، حاول مرة أخرى أو اختر قارئًا آخر.'
          );
        }
      }
    },
    [pageData, autoAdvancePage, stopAudio]
  );

  // Auto-play next page if auto-advance triggered
  useEffect(() => {
    if (!loading && pageData && shouldAutoPlayPageRef.current) {
      shouldAutoPlayPageRef.current = false;
      void playAyahAtIndex(0, pageData);
    }
  }, [loading, pageData, playAyahAtIndex]);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setAudioError('الاستماع للتلاوة يحتاج اتصالًا بالإنترنت');
      return;
    }
    if (
      !isPlaying &&
      playingAyahIndex !== null &&
      audioRef.current &&
      audioRef.current.src
    ) {
      void audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => void playAyahAtIndex(playingAyahIndex, pageData));
      return;
    }
    void playAyahAtIndex(playingAyahIndex ?? 0, pageData);
  }, [isPlaying, playingAyahIndex, pageData, playAyahAtIndex]);

  // Switch reciter: carry on from the same ayah in the new voice
  const handleChangeReciter = (id: ReciterId) => {
    const wasActive = isPlaying || audioLoading;
    reciterIdRef.current = id;
    setReciterId(id);
    setAudioError(null);
    if (wasActive) {
      void playAyahAtIndex(playingAyahIndex ?? 0, pageData);
    } else if (audioRef.current) {
      audioRef.current.removeAttribute('src');
    }
  };

  const goToPage = useCallback(
    (nextPage: number, highlightAyahId: number | null = null) => {
      const clamped = Math.min(604, Math.max(1, Math.floor(nextPage)));
      stopAudio();
      setToolbarVisible(false);
      setHighlightedAyah(highlightAyahId);
      setPageNumber(clamped);
      pageTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [stopAudio]
  );

  // Keyboard navigation (RTL: ArrowLeft -> Next page, ArrowRight -> Previous page)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowLeft' && pageNumber < 604) {
        goToPage(pageNumber + 1);
      } else if (e.key === 'ArrowRight' && pageNumber > 1) {
        goToPage(pageNumber - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pageNumber, goToPage]);

  // Touch swipe turning (Arabic Mushaf: swipe right = next page, swipe left = previous page)
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    didSwipeRef.current = false;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      didSwipeRef.current = true;
      setSwipeHint(dx > 0 ? 'next' : 'prev');
    } else {
      setSwipeHint(null);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    setSwipeHint(null);

    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      didSwipeRef.current = true;
      if (dx > 0 && pageNumber < 604) {
        goToPage(pageNumber + 1);
      } else if (dx < 0 && pageNumber > 1) {
        goToPage(pageNumber - 1);
      }
    }
  };

  const pageSurahNames = useMemo(() => {
    if (!pageData || pageData.ayahs.length === 0) return '';
    const seen = new Set<string>();
    const list: string[] = [];
    for (const a of pageData.ayahs) {
      if (a.surah?.name && !seen.has(a.surah.name)) {
        seen.add(a.surah.name);
        list.push(a.surah.name);
      }
    }
    return list.join(' · ');
  }, [pageData]);

  const currentJuz = pageData?.ayahs?.[0]?.juz ?? 1;
  const isCurrentBookmarked = bookmark?.page === pageNumber;

  const handleToggleBookmark = () => {
    if (isCurrentBookmarked) {
      setBookmark(null);
      try {
        localStorage.removeItem(BOOKMARK_KEY);
      } catch {
        // Ignore storage errors
      }
    } else {
      const next: BookmarkData = {
        page: pageNumber,
        surahName: pageSurahNames || `صفحة ${toArabicDigits(pageNumber)}`,
        savedAt: new Date().toISOString(),
      };
      setBookmark(next);
      try {
        localStorage.setItem(BOOKMARK_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchError('يرجى كتابة كلمتين أو حرفين على الأقل للبحث.');
      return;
    }
    setSearchLoading(true);
    setSearchError(null);
    setHasSearched(true);
    try {
      const matches = await searchQuranByWord(q);
      setSearchResults(matches);
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'تعذّر إتمام البحث، تحقق من الاتصال بالإنترنت.'
      );
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleSelectSearchResult = async (match: SearchResultMatch) => {
    if (typeof match.page === 'number' && match.page >= 1 && match.page <= 604) {
      setDrawerOpen(false);
      goToPage(match.page, match.number);
      return;
    }
    setResolvingMatchId(match.number);
    try {
      const targetPage = await fetchAyahPageNumber(match.number);
      setDrawerOpen(false);
      goToPage(targetPage, match.number);
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'تعذّر فتح الصفحة المطلوبة.'
      );
    } finally {
      setResolvingMatchId(null);
    }
  };

  const filteredSurahs = useMemo(() => {
    const q = surahFilter.trim();
    if (!q) return surahs;
    return surahs.filter(
      (s) =>
        s.name.includes(q) ||
        String(s.number) === q ||
        toArabicDigits(s.number).includes(q)
    );
  }, [surahs, surahFilter]);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = jumpInput.replace(/[٠-٩]/g, (d) =>
      String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    );
    const parsed = Number(cleaned);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 604) {
      setDrawerOpen(false);
      goToPage(parsed);
    }
  };

  // Shared Navigation / Index Panel Content (used in desktop sidebar AND mobile drawer)
  const renderNavigationPanel = () => (
    <div className="flex h-full flex-col">
      {/* Segmented Tabs */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#EFE8DA] dark:bg-[#0D1613] p-1">
        {(
          [
            { id: 'surahs', label: 'السور' },
            { id: 'juz', label: 'الأجزاء' },
            { id: 'search', label: 'بحث' },
            { id: 'goto', label: 'صفحة' },
          ] as { id: DrawerTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setDrawerTab(tab.id)}
            className={`min-h-[42px] rounded-lg px-2 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              drawerTab === tab.id
                ? 'bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613]'
                : 'text-[#44524B] hover:text-[#143A2E] dark:text-[#A9B7AF] dark:hover:text-[#EFEAE0]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="mt-4 flex-1 overflow-y-auto pr-0.5">
        {drawerTab === 'surahs' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#738079]" />
              <input
                type="text"
                value={surahFilter}
                onChange={(e) => setSurahFilter(e.target.value)}
                placeholder="ابحث باسم السورة أو رقمها..."
                className="w-full min-h-[46px] rounded-xl border border-[#B08D57]/30 bg-[#FAF6EE] dark:bg-[#0D1613] pr-10 pl-3 text-base text-[#1B2621] dark:text-[#EFEAE0] placeholder:text-[#7D8A83] focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E]"
              />
            </div>

            {surahLoading && surahs.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#606F67] dark:text-[#9AA8A0]">
                جارٍ تحميل فهرس السور...
              </p>
            ) : surahs.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-sm text-[#606F67] dark:text-[#9AA8A0]">
                  يتطلب تحميل فهرس السور اتصالًا بالإنترنت في المرة الأولى.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSurahLoading(true);
                    fetchSurahList()
                      .then(setSurahs)
                      .catch(() => {})
                      .finally(() => setSurahLoading(false));
                  }}
                  className="min-h-[44px] rounded-xl bg-[#143A2E] px-4 py-2 text-sm font-semibold text-[#FAF6EE] cursor-pointer"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#B08D57]/15">
                {filteredSurahs.map((s) => {
                  const startPage = SURAH_START_PAGES[s.number - 1] ?? 1;
                  const revLabel = s.revelationType === 'Meccan' ? 'مكية' : 'مدنية';
                  return (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        goToPage(startPage);
                      }}
                      className="flex w-full min-h-[58px] items-center justify-between gap-3 px-2 py-2.5 text-right hover:bg-[#143A2E]/6 dark:hover:bg-white/5 rounded-xl transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#B08D57]/35 text-sm font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
                          {toArabicDigits(s.number)}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-base text-[#1B2621] dark:text-[#EFEAE0] truncate">
                            {s.name}
                          </div>
                          <div className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                            {revLabel} · {formatAyahCountArabic(s.numberOfAyahs)}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#8A6D3B] dark:text-[#C9A96E] whitespace-nowrap shrink-0">
                        ص {toArabicDigits(startPage)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {drawerTab === 'juz' && (
          <div className="divide-y divide-[#B08D57]/15">
            {JUZ_LIST.map((juz) => {
              const isActive = currentJuz === juz.number;
              return (
                <button
                  key={juz.number}
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    goToPage(juz.startPage);
                  }}
                  className={`flex w-full min-h-[54px] items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-right transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#143A2E]/10 dark:bg-[#C9A96E]/15 text-[#143A2E] dark:text-[#EFEAE0]'
                      : 'hover:bg-[#143A2E]/5 dark:hover:bg-white/5 text-[#1B2621] dark:text-[#EFEAE0]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#B08D57]/35 text-sm font-bold text-[#143A2E] dark:text-[#C9A96E]">
                      {toArabicDigits(juz.number)}
                    </span>
                    <span className="font-semibold text-base">{juz.label}</span>
                  </div>
                  <span className="text-sm text-[#8A6D3B] dark:text-[#C9A96E] whitespace-nowrap">
                    صفحة {toArabicDigits(juz.startPage)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {drawerTab === 'search' && (
          <div className="space-y-4">
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="اكتب كلمة للبحث في القرآن..."
                className="flex-1 min-h-[48px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-3.5 text-base text-[#1B2621] dark:text-[#EFEAE0] placeholder:text-[#7D8A83] focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E]"
              />
              <button
                type="submit"
                disabled={searchLoading}
                className="min-h-[48px] px-4 rounded-xl bg-[#143A2E] text-[#FAF6EE] text-base font-semibold hover:bg-[#1B4D3E] dark:bg-[#C9A96E] dark:text-[#0D1613] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {searchLoading ? 'يبحث...' : 'بحث'}
              </button>
            </form>

            {searchError && (
              <p className="rounded-xl border border-amber-700/25 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm text-amber-900 dark:text-amber-200">
                {searchError}
              </p>
            )}

            {hasSearched && !searchLoading && !searchError && searchResults.length === 0 && (
              <p className="py-8 text-center text-sm text-[#606F67] dark:text-[#9AA8A0]">
                لم يتم العثور على آيات مطابقة لهذه الكلمة. جرّب كتابتها بدون تشكيل.
              </p>
            )}

            {searchResults.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                  النتائج المعروضة: {formatAyahCountArabic(searchResults.length)}
                </p>
                <div className="divide-y divide-[#B08D57]/15">
                  {searchResults.map((m) => (
                    <button
                      key={m.number}
                      type="button"
                      disabled={resolvingMatchId === m.number}
                      onClick={() => void handleSelectSearchResult(m)}
                      className="w-full py-3 px-2 text-right hover:bg-[#143A2E]/6 dark:hover:bg-white/5 rounded-xl transition-colors cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[#8A6D3B] dark:text-[#C9A96E]">
                        <span>
                          {m.surah.name} · الآية {toArabicDigits(m.numberInSurah)}
                        </span>
                        {resolvingMatchId === m.number && <span>جارٍ الفتح...</span>}
                      </div>
                      <p className="font-quran text-lg leading-loose text-[#1B2621] dark:text-[#EFEAE0]">
                        {formatUthmaniForHafs(m.text)}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {drawerTab === 'goto' && (
          <div className="space-y-5 pt-1">
            <form onSubmit={handleJumpSubmit} className="space-y-3">
              <label
                htmlFor="page-jump-input"
                className="block text-sm font-semibold text-[#2E3C35] dark:text-[#D9E0DC]"
              >
                الانتقال المباشر إلى صفحة (١ إلى ٦٠٤)
              </label>
              <div className="flex gap-2">
                <input
                  id="page-jump-input"
                  type="number"
                  min={1}
                  max={604}
                  inputMode="numeric"
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  className="flex-1 min-h-[48px] rounded-xl border border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#0D1613] px-4 text-lg font-bold text-center text-[#1B2621] dark:text-[#EFEAE0] tabular-nums focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E]"
                />
                <button
                  type="submit"
                  className="min-h-[48px] px-5 rounded-xl bg-[#143A2E] text-[#FAF6EE] text-base font-semibold hover:bg-[#1B4D3E] dark:bg-[#C9A96E] dark:text-[#0D1613] transition-colors cursor-pointer whitespace-nowrap"
                >
                  انتقال
                </button>
              </div>
            </form>

            <LineDotDivider />

            <div className="space-y-2.5">
              <div className="text-sm font-semibold text-[#2E3C35] dark:text-[#D9E0DC]">
                علامة القراءة المحفوظة
              </div>
              {bookmark ? (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    goToPage(bookmark.page);
                  }}
                  className="w-full min-h-[56px] flex items-center justify-between rounded-xl border border-[#B08D57]/40 bg-[#FAF6EE] dark:bg-[#0D1613] px-4 py-3 text-right hover:bg-[#143A2E]/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-base text-[#143A2E] dark:text-[#EFEAE0]">
                      {bookmark.surahName}
                    </div>
                    <div className="text-xs text-[#64726A] dark:text-[#9AA8A0]">
                      صفحة {toArabicDigits(bookmark.page)}
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-[#8A6D3B] dark:text-[#C9A96E]">
                    فتح العلامة
                  </span>
                </button>
              ) : (
                <p className="text-sm text-[#64726A] dark:text-[#9AA8A0]">
                  لم تحفظ علامة بعد. اضغط زر «حفظ العلامة» أعلى الصفحة لحفظ موضع قراءتك.
                </p>
              )}
            </div>

            {cachedCount > 0 && (
              <p className="text-xs text-[#64726A] dark:text-[#9AA8A0] pt-2">
                الصفحات المحفوظة للقراءة بدون إنترنت: {toArabicDigits(cachedCount)} صفحة
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const activeAyah =
    playingAyahIndex !== null && pageData ? pageData.ayahs[playingAyahIndex] : null;

  const effectiveFontSize = fontPref.mode === 'manual' ? fontPref.size : autoFontSize;
  const effectiveLineHeight = computeLineHeight(effectiveFontSize, fontPref.mode === 'auto');
  const effectiveBasmalahSize = Math.max(MIN_AUTO_FONT_SIZE, effectiveFontSize - 1.5);
  // Avoid stretching spaces > ~2x when the user zooms into a very large manual font on a narrow screen
  const avoidWideJustify =
    fontPref.mode === 'manual' && articleWidth > 0 && articleWidth / effectiveFontSize < 14.5;

  const handleDecreaseFont = () => {
    const base = Math.round(effectiveFontSize);
    setFontPref({ mode: 'manual', size: Math.max(MIN_AUTO_FONT_SIZE, base - 2) });
  };

  const handleIncreaseFont = () => {
    const base = Math.round(effectiveFontSize);
    setFontPref({ mode: 'manual', size: Math.min(40, base + 2) });
  };

  const handleResetAutoFont = () => {
    setFontPref({ mode: 'auto', size: 20 });
  };

  const handlePageTap = () => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    setToolbarVisible((v) => !v);
  };

  return (
    <div ref={pageTopRef} className="mx-auto w-full max-w-6xl px-2 sm:px-6 pt-1.5 pb-4 sm:py-4">
      {/* Floating Tap-to-Toggle Reading Toolbar (hidden while reading, revealed on page tap) */}
      {toolbarVisible && (
        <div
          className="fixed top-[60px] left-2.5 right-2.5 z-30 mx-auto max-w-2xl rounded-2xl border border-[#B08D57]/40 bg-[#FAF6EE]/96 dark:bg-[#13201B]/96 px-2.5 py-2 shadow-xl backdrop-blur-md"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDrawerTab('surahs');
                  setDrawerOpen(true);
                  setToolbarVisible(false);
                }}
                className="lg:hidden min-h-[42px] flex items-center gap-1.5 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-3 text-sm font-semibold hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <List className="h-4 w-4" />
                <span>الفهرس</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDrawerTab('search');
                  setDrawerOpen(true);
                  setToolbarVisible(false);
                }}
                className="lg:hidden min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#B08D57]/35 text-[#143A2E] dark:text-[#EFEAE0] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                aria-label="بحث في القرآن"
                title="بحث في القرآن"
              >
                <Search className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleBookmark}
                className={`min-h-[42px] flex items-center gap-1.5 rounded-xl border px-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isCurrentBookmarked
                    ? 'border-[#B08D57] bg-[#B08D57]/20 text-[#7A5B2A] dark:text-[#E5C98E]'
                    : 'border-[#B08D57]/35 text-[#143A2E] dark:text-[#EFEAE0] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Bookmark
                  className="h-4 w-4 shrink-0"
                  fill={isCurrentBookmarked ? 'currentColor' : 'none'}
                />
                <span>{isCurrentBookmarked ? 'العلامة محفوظة' : 'حفظ العلامة'}</span>
              </button>

              {bookmark && bookmark.page !== pageNumber && (
                <button
                  type="button"
                  onClick={() => goToPage(bookmark.page)}
                  className="min-h-[42px] hidden sm:flex items-center gap-1 rounded-xl px-2 text-xs font-semibold text-[#8A6D3B] dark:text-[#C9A96E] hover:underline cursor-pointer whitespace-nowrap"
                >
                  <span>علامتك: ص {toArabicDigits(bookmark.page)}</span>
                </button>
              )}
            </div>

            {/* Font Size Controls (+ / - and tap badge to return to auto-fit) */}
            <div className="flex items-center gap-1" aria-label="تغيير حجم الخط">
              <button
                type="button"
                onClick={handleDecreaseFont}
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#B08D57]/35 text-[#143A2E] dark:text-[#EFEAE0] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                aria-label="تصغير الخط"
                title="تصغير الخط"
              >
                <Minus className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleResetAutoFont}
                title="إعادة الحجم التلقائي الملائم للشاشة"
                className="min-h-[42px] min-w-[46px] px-1.5 rounded-xl text-center text-xs font-bold text-[#5E6D65] dark:text-[#A9B7AF] hover:bg-black/5 dark:hover:bg-white/5 tabular-nums cursor-pointer"
              >
                {fontPref.mode === 'auto' ? 'تلقائي' : toArabicDigits(fontPref.size)}
              </button>

              <button
                type="button"
                onClick={handleIncreaseFont}
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#B08D57]/35 text-[#143A2E] dark:text-[#EFEAE0] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                aria-label="تكبير الخط"
                title="تكبير الخط"
              >
                <Plus className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setToolbarVisible(false)}
                className="min-h-[42px] min-w-[38px] flex items-center justify-center rounded-xl text-[#6A7870] dark:text-[#9AA8A0] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                aria-label="إخفاء الشريط"
                title="إخفاء الشريط"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* One-time 3-second floating toast when full offline save finishes */}
      {showSavedToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[82px] left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-xl border border-[#143A2E]/25 dark:border-[#C9A96E]/35 bg-[#143A2E] dark:bg-[#1A332A] px-4 py-2 text-xs sm:text-sm font-semibold text-[#FAF6EE] dark:text-[#E5C98E] shadow-lg"
        >
          ✓ المصحف محفوظ ويعمل بدون إنترنت
        </div>
      )}

      <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
        {/* Desktop Persistent Index & Search Sidebar */}
        <aside className="hidden lg:flex lg:col-span-4 min-w-0 lg:sticky lg:top-[76px] lg:h-[calc(100dvh-160px)] flex-col rounded-2xl border border-[#B08D57]/25 bg-[#F4EDE0]/80 dark:bg-[#13201B] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
              فهرس المصحف والبحث
            </h2>
            <span className="text-xs text-[#6E7C75] dark:text-[#9AA8A0]">
              مصحف المدينة · حفص
            </span>
          </div>
          {renderNavigationPanel()}
        </aside>

        {/* Main Mushaf Page Column */}
        <div className="lg:col-span-8 min-w-0 space-y-3 sm:space-y-4">
          {/* Active Download Progress Bar (only while downloading) */}
          {offlineSaveState === 'downloading' && (
            <div className="rounded-2xl border border-[#B08D57]/30 bg-[#F4EDE0]/90 dark:bg-[#13201B] px-3.5 py-2 space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-[#143A2E] dark:text-[#EFEAE0]">
                <span>جارٍ حفظ المصحف للقراءة بدون إنترنت…</span>
                <span className="tabular-nums text-[#8A6D3B] dark:text-[#C9A96E]">
                  {toArabicDigits(offlineSavePercent)}٪
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#B08D57]/20">
                <div
                  className="h-full rounded-full bg-[#143A2E] dark:bg-[#C9A96E] transition-all duration-300"
                  style={{ width: `${Math.max(4, offlineSavePercent)}%` }}
                />
              </div>
            </div>
          )}

          {/* Active Hifz Wird Focus Bar (shown only when opened from Hifz tab) */}
          {focusRequest && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#143A2E]/30 bg-[#F4EDE0]/95 dark:border-[#C9A96E]/35 dark:bg-[#14251F] px-3.5 py-2 text-xs sm:text-sm">
              <span className="font-bold text-[#143A2E] dark:text-[#E8CE97] truncate">
                {focusRequest.label}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {onReturnToHifz && (
                  <button
                    type="button"
                    onClick={onReturnToHifz}
                    className="min-h-[36px] rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-3 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    العودة إلى الحفظ
                  </button>
                )}
                {onClearFocus && (
                  <button
                    type="button"
                    onClick={onClearFocus}
                    aria-label="إغلاق تمييز الورد"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[#5E6D65] dark:text-[#A4B3AB] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Paper Mushaf Frame (Madinah Mushaf Style) — tap anywhere on page to show/hide toolbar */}
          <article
            ref={articleRef}
            onClick={handlePageTap}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            style={
              {
                '--quran-computed-font-size': `${effectiveFontSize}px`,
                '--quran-basmalah-size': `${effectiveBasmalahSize}px`,
                '--quran-line-height': String(effectiveLineHeight),
              } as React.CSSProperties
            }
            className={`w-full max-w-full min-w-0 select-text transition-transform duration-150 ${
              swipeHint === 'next'
                ? 'translate-x-1.5'
                : swipeHint === 'prev'
                ? '-translate-x-1.5'
                : ''
            }`}
          >
            <MushafPageFrame
              juzLabel={getJuzLabel(currentJuz)}
              surahLabel={formatUthmaniForHafs(pageSurahNames || 'المصحف الشريف')}
              pageNumber={pageNumber}
              isBookmarked={isCurrentBookmarked}
              onPageNumberClick={() => {
                setDrawerTab('goto');
                setDrawerOpen(true);
                setToolbarVisible(false);
              }}
            >
              {/* Page Content States */}
              {loading ? (
                <div className="py-24 flex flex-col items-center justify-center gap-4 text-center">
                  <div className="h-10 w-10 rounded-full border-2 border-[#B08D57]/30 border-t-[#143A2E] dark:border-t-[#C9A96E] animate-spin" />
                  <p className="text-base text-[#5C6C64] dark:text-[#A9B7AF]">
                    جارٍ فتح الصفحة {toArabicDigits(pageNumber)}...
                  </p>
                </div>
              ) : error ? (
                <div
                  className="py-16 flex flex-col items-center justify-center gap-4 text-center max-w-md mx-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  <BookOpen className="h-10 w-10 text-[#B08D57]" />
                  <p className="text-base leading-relaxed text-[#2C3A33] dark:text-[#D9E0DC]">
                    {error}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadPage(pageNumber)}
                    className="min-h-[48px] flex items-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-6 py-2.5 text-base font-semibold cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>إعادة المحاولة</span>
                  </button>
                </div>
              ) : pageData ? (
                <div className="relative z-10 w-full max-w-full min-w-0">
                  {/* Render flowing Mushaf text grouped cleanly when new Surahs start */}
                  {(() => {
                    const blocks: Array<{
                      surah: SurahInfo;
                      startsHere: boolean;
                      ayahs: { ayah: QuranAyah; globalIdx: number }[];
                    }> = [];

                    pageData.ayahs.forEach((ayah, idx) => {
                      const lastBlock = blocks[blocks.length - 1];
                      if (!lastBlock || lastBlock.surah.number !== ayah.surah.number) {
                        blocks.push({
                          surah: ayah.surah,
                          startsHere: ayah.numberInSurah === 1,
                          ayahs: [{ ayah, globalIdx: idx }],
                        });
                      } else {
                        lastBlock.ayahs.push({ ayah, globalIdx: idx });
                      }
                    });

                    return blocks.map((block, bIdx) => {
                      const firstAyahObj = block.ayahs[0]?.ayah;
                      const firstSplit =
                        block.startsHere && firstAyahObj
                          ? splitApiBasmalah(firstAyahObj)
                          : null;

                      return (
                        <section
                          key={`${block.surah.number}-${bIdx}`}
                          className={`w-full max-w-full min-w-0 ${bIdx > 0 ? 'mt-2.5 pt-1' : ''}`}
                        >
                          {block.startsHere && (
                            <div className="mb-2 text-center w-full max-w-full">
                              {/* Simple double-line & dot Surah banner (zero stars) */}
                              <div className="mx-auto max-w-md rounded-xl border border-[#B08D57]/45 bg-[#F5EFE2]/80 dark:bg-[#192B24] px-3 py-1.5">
                                <div className="flex items-center justify-center gap-2.5">
                                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#B08D57] dark:bg-[#C9A96E]" />
                                  <h2 className="font-quran text-xl sm:text-2xl leading-snug font-normal text-[#143A2E] dark:text-[#EFEAE0] break-words max-w-full">
                                    {block.surah.name}
                                  </h2>
                                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#B08D57] dark:bg-[#C9A96E]" />
                                </div>
                                <div className="text-[11px] text-[#6B7A72] dark:text-[#A2B0A8]">
                                  {block.surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} ·{' '}
                                  {formatAyahCountArabic(block.surah.numberOfAyahs)}
                                </div>
                              </div>

                              {firstSplit?.basmalah && (
                                <p
                                  dir="rtl"
                                  className="mt-1.5 px-1.5 sm:px-3 quran-basmalah text-center text-[#143A2E] dark:text-[#EFEAE0]"
                                >
                                  {formatUthmaniForHafs(firstSplit.basmalah)}
                                </p>
                              )}
                            </div>
                          )}

                          <p
                            dir="rtl"
                            className={`quran-page-text px-1 sm:px-3 text-[#1A241F] dark:text-[#F2ECE1] ${
                              avoidWideJustify
                                ? 'quran-page-text-right'
                                : 'quran-page-text-justify'
                            }`}
                          >
                            {block.ayahs.map(({ ayah, globalIdx }, i) => {
                              const displayText = formatUthmaniForHafs(
                                i === 0 && firstSplit ? firstSplit.verseText : ayah.text
                              );
                              const isActivePlaying = playingAyahIndex === globalIdx;
                              const isWirdFocus = focusAyahSet.has(ayah.number);
                              const isHighlighted =
                                isActivePlaying || highlightedAyah === ayah.number;

                              return (
                                <span
                                  key={ayah.number}
                                  id={`ayah-${ayah.number}`}
                                  onClick={(e) => {
                                    if (isPlaying) {
                                      e.stopPropagation();
                                      void playAyahAtIndex(globalIdx, pageData);
                                    }
                                  }}
                                  className={`inline rounded transition-colors duration-200 ${
                                    isActivePlaying
                                      ? 'bg-[#B08D57]/28 dark:bg-[#C9A96E]/28 text-[#0F2C23] dark:text-white'
                                      : isWirdFocus
                                      ? 'bg-[#C9A96E]/24 dark:bg-[#C9A96E]/22'
                                      : isHighlighted
                                      ? 'bg-[#143A2E]/12 dark:bg-[#C9A96E]/18'
                                      : ''
                                  }`}
                                >
                                  {renderWithColoredWaqfMarks(displayText)}
                                  <AyahEndMedallion numberInSurah={ayah.numberInSurah} />{' '}
                                </span>
                              );
                            })}
                          </p>
                        </section>
                      );
                    });
                  })()}
                </div>
              ) : null}
            </MushafPageFrame>
          </article>

          {/* Senior-Friendly Large Previous / Next Page Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={pageNumber <= 1}
              onClick={() => goToPage(pageNumber - 1)}
              className="min-h-[52px] flex items-center justify-center gap-2 rounded-2xl border border-[#B08D57]/35 bg-[#F4EDE0] dark:bg-[#13201B] px-4 text-base font-bold text-[#143A2E] dark:text-[#EFEAE0] hover:bg-[#ECE2D0] dark:hover:bg-[#1A2D26] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
              <span>الصفحة السابقة</span>
            </button>

            <button
              type="button"
              disabled={pageNumber >= 604}
              onClick={() => goToPage(pageNumber + 1)}
              className="min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-4 text-base font-bold hover:bg-[#1B4D3E] dark:hover:bg-[#d6b981] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <span>الصفحة التالية</span>
              <ChevronLeft className="h-5 w-5" />
            </button>
          </div>

          {/* Recitation Player Bar */}
          <div className="rounded-2xl border border-[#B08D57]/30 bg-[#F4EDE0]/95 dark:bg-[#13201B] p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#143A2E]/10 dark:bg-[#C9A96E]/15 text-[#143A2E] dark:text-[#C9A96E]">
                  <Volume2 className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0] truncate">
                    تلاوة الشيخ {getReciter(reciterId).nameAr}
                  </div>
                  <div className="text-xs text-[#64726A] dark:text-[#9AA8A0] truncate">
                    {audioLoading
                      ? 'جارٍ تحميل التلاوة...'
                      : activeAyah
                      ? `${activeAyah.surah.name} · الآية ${toArabicDigits(activeAyah.numberInSurah)}`
                      : 'تشغيل الصفحة آيةً بعد آية'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!pageData || playingAyahIndex === null || playingAyahIndex <= 0}
                  onClick={() =>
                    playingAyahIndex !== null &&
                    void playAyahAtIndex(playingAyahIndex - 1, pageData)
                  }
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#B08D57]/30 text-[#143A2E] dark:text-[#EFEAE0] disabled:opacity-35 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  aria-label="الآية السابقة"
                  title="الآية السابقة"
                >
                  <SkipForward className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  disabled={loading || !pageData}
                  onClick={handleTogglePlay}
                  className="min-h-[48px] min-w-[110px] flex items-center justify-center gap-2 rounded-xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-4 text-base font-bold hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-5 w-5" />
                      <span>إيقاف</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-5 w-5" />
                      <span>استماع</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={
                    !pageData ||
                    playingAyahIndex === null ||
                    playingAyahIndex >= pageData.ayahs.length - 1
                  }
                  onClick={() =>
                    playingAyahIndex !== null &&
                    void playAyahAtIndex(playingAyahIndex + 1, pageData)
                  }
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#B08D57]/30 text-[#143A2E] dark:text-[#EFEAE0] disabled:opacity-35 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  aria-label="الآية التالية"
                  title="الآية التالية"
                >
                  <SkipBack className="h-5 w-5" />
                </button>
              </div>
            </div>

            <ReciterSelect
              id="mushaf-reciter-select"
              value={reciterId}
              onChange={handleChangeReciter}
            />

            <div className="flex items-center justify-between pt-1 border-t border-[#B08D57]/15 text-xs text-[#64726A] dark:text-[#9AA8A0]">
              <label className="flex items-center gap-2 cursor-pointer select-none min-h-[36px]">
                <input
                  type="checkbox"
                  checked={autoAdvancePage}
                  onChange={(e) => setAutoAdvancePage(e.target.checked)}
                  className="h-4 w-4 accent-[#143A2E] dark:accent-[#C9A96E] rounded cursor-pointer"
                />
                <span>الانتقال التلقائي للصفحة التالية عند انتهاء التلاوة</span>
              </label>

              {isPlaying && (
                <button
                  type="button"
                  onClick={stopAudio}
                  className="text-xs font-semibold text-[#8A6D3B] dark:text-[#C9A96E] hover:underline cursor-pointer"
                >
                  إنهاء التلاوة
                </button>
              )}
            </div>

            {audioError && (
              <p className="rounded-xl border border-amber-700/25 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                {audioError}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Full-Height Bottom Sheet for Index & Search */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end lg:hidden bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="فهرس المصحف والبحث"
        >
          <div className="flex h-[85dvh] w-full flex-col rounded-t-3xl border-t border-[#B08D57]/35 bg-[#FAF6EE] dark:bg-[#13201B] p-4 pb-safe shadow-2xl">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#B08D57]/35" />
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                فهرس المصحف والبحث
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5A6760] hover:bg-black/5 dark:text-[#B8C4BD] dark:hover:bg-white/10 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{renderNavigationPanel()}</div>
          </div>
        </div>
      )}
    </div>
  );
};
