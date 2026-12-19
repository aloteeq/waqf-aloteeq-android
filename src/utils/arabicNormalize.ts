// Arabic Quranic normalization, LCS word comparison, and Web Speech API helpers

export interface ComparedWord {
  display: string;
  normalizedRef: string;
  status: 'correct' | 'wrong' | 'missing';
  heard?: string;
}

export interface RecitationComparisonResult {
  words: ComparedWord[];
  correctCount: number;
  mistakeCount: number;
  totalCount: number;
  accuracy: number; // 0..100
  passed: boolean;
}

/**
 * Removes Arabic diacritics (tashkeel), Quranic pause/tajweed annotations,
 * tatweel, punctuation, and normalizes hamza/alef/taa marbuta/alef maqsura.
 */
export function normalizeArabicWord(raw: string): string {
  return raw
    // Remove Quranic annotation signs, tashkeel, small letters, and tatweel
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u06DE\u06E9]/g, '')
    // Remove Arabic/Latin punctuation, verse brackets, digits
    .replace(/[^\u0621-\u063A\u0641-\u064A]/g, '')
    // Normalize alef & hamza forms
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ء/g, '')
    // Normalize taa marbuta & alef maqsura
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

/**
 * Normalizes a full Arabic text into a clean array of normalized words.
 */
export function normalizeArabicWords(text: string): string[] {
  return text
    .split(/\s+/)
    .map((w) => normalizeArabicWord(w))
    .filter((w) => w.length > 0);
}

/**
 * Splits Quranic display text into visible tokens paired with their normalized form.
 * Filters out standalone pause marks (like ۖ ۗ ۘ ۚ ۩) that carry no spoken letters.
 */
export function tokenizeReferenceText(text: string): Array<{ display: string; norm: string }> {
  const rawTokens = text.trim().split(/\s+/).filter(Boolean);
  const result: Array<{ display: string; norm: string }> = [];

  for (const token of rawTokens) {
    const norm = normalizeArabicWord(token);
    if (norm.length === 0) {
      // Attach trailing standalone pause mark to the previous displayed word if any
      if (result.length > 0) {
        result[result.length - 1].display = `${result[result.length - 1].display} ${token}`;
      }
      continue;
    }
    result.push({ display: token, norm });
  }

  return result;
}

/**
 * Canonicalizes common Uthmani-script differences vs modern Imlai output from
 * Web Speech API (ar-SA), such as omitted dagger-alif (الكتب/الكتاب, الصلوة/الصلاة,
 * السموت/السماوات, الحيوة/الحياة, الزكوة/الزكاة, الرحمن/الرحمان, ذلك/ذالك, هذا/هاذا).
 */
function stripLongAlif(word: string): string {
  // Keep initial alif if present, strip internal alifs for Uthmani/Imlai tolerance
  if (word.length <= 2) return word;
  return word[0] + word.slice(1).replace(/ا/g, '');
}

function canonicalUthmani(norm: string): string {
  return norm
    .replace(/صلوه/g, 'صلاه')
    .replace(/زكوه/g, 'زكاه')
    .replace(/حيوه/g, 'حياة')
    .replace(/حياه/g, 'حياة')
    .replace(/ربوا/g, 'ربا')
    .replace(/مشكوه/g, 'مشكاه')
    .replace(/نجوه/g, 'نجاه')
    .replace(/غدوه/g, 'غداه')
    .replace(/كمثله/g, 'كمثله')
    .replace(/يايها/g, 'ياايها')
    .replace(/هولاء/g, 'هؤلاء')
    .replace(/هولا/g, 'هولا')
    .replace(/اوليك/g, 'اولائك')
    .replace(/اولئك/g, 'اولائك')
    .replace(/اليل/g, 'الليل')
    .replace(/الذي/g, 'الذي');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

/**
 * Checks whether a spoken normalized Arabic word matches a Quranic Uthmani reference word.
 */
export function wordsMatchQuran(refNorm: string, spokenNorm: string): boolean {
  if (!refNorm || !spokenNorm) return false;
  if (refNorm === spokenNorm) return true;

  const refCanon = canonicalUthmani(refNorm);
  const spokenCanon = canonicalUthmani(spokenNorm);
  if (refCanon === spokenCanon) return true;

  // Handle dagger alif omissions in Uthmani script (e.g., الكتب == الكتاب, السموت == السماوات, ذلك == ذالك)
  if (refCanon.length >= 3 && spokenCanon.length >= 3) {
    if (stripLongAlif(refCanon) === stripLongAlif(spokenCanon)) {
      return true;
    }
  }

  // Handle trailing silent waw/alif in Uthmani plural verbs (e.g. امنوا / امنو)
  if (
    (refCanon.endsWith('وا') && refCanon.slice(0, -1) === spokenCanon) ||
    (spokenCanon.endsWith('وا') && spokenCanon.slice(0, -1) === refCanon)
  ) {
    return true;
  }

  // Allow 1-character edit distance only on longer words (>= 5 letters) for minor ASR glitches
  const minLen = Math.min(refCanon.length, spokenCanon.length);
  if (minLen >= 5 && levenshtein(refCanon, spokenCanon) <= 1) {
    return true;
  }

  return false;
}

/**
 * Compares spoken Arabic text against the Quranic reference text using LCS alignment
 * so skipping or inserting a word does not cascade errors across the rest of the verse.
 */
export function compareRecitationWords(
  referenceText: string,
  spokenText: string
): RecitationComparisonResult {
  const refTokens = tokenizeReferenceText(referenceText);
  const spokenTokens = normalizeArabicWords(spokenText);

  const m = refTokens.length;
  const n = spokenTokens.length;

  if (m === 0) {
    return {
      words: [],
      correctCount: 0,
      mistakeCount: 0,
      totalCount: 0,
      accuracy: 100,
      passed: true,
    };
  }

  if (n === 0) {
    return {
      words: refTokens.map((t) => ({
        display: t.display,
        normalizedRef: t.norm,
        status: 'missing',
      })),
      correctCount: 0,
      mistakeCount: m,
      totalCount: m,
      accuracy: 0,
      passed: false,
    };
  }

  // Also support merging adjacent spoken tokens when Web Speech splits "يا أيها" vs Uthmani "يأيها"
  // Build LCS table on refTokens[0..m-1] vs spokenTokens[0..n-1]
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (wordsMatchQuran(refTokens[i].norm, spokenTokens[j])) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const matchedRefIndices = new Set<number>();
  const matchedSpokenIndices = new Set<number>();
  const refToSpokenIdx = new Map<number, number>();

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (wordsMatchQuran(refTokens[i].norm, spokenTokens[j])) {
      matchedRefIndices.add(i);
      matchedSpokenIndices.add(j);
      refToSpokenIdx.set(i, j);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }

  // Second pass: catch 2-word spoken splits matching 1 Uthmani word (e.g., "يا" + "ايها" -> "يايها", "ما" + "ل" -> "مال")
  for (let r = 0; r < m; r++) {
    if (matchedRefIndices.has(r)) continue;
    for (let s = 0; s < n - 1; s++) {
      if (matchedSpokenIndices.has(s) || matchedSpokenIndices.has(s + 1)) continue;
      const merged = spokenTokens[s] + spokenTokens[s + 1];
      if (wordsMatchQuran(refTokens[r].norm, merged)) {
        matchedRefIndices.add(r);
        matchedSpokenIndices.add(s);
        matchedSpokenIndices.add(s + 1);
        refToSpokenIdx.set(r, s);
        break;
      }
    }
  }

  // Assign nearby unmatched spoken words as "wrong" (substitution) vs "missing"
  const unmatchedSpokenQueue = spokenTokens
    .map((word, idx) => ({ word, idx }))
    .filter(({ idx }) => !matchedSpokenIndices.has(idx));

  let queueCursor = 0;
  const comparedWords: ComparedWord[] = refTokens.map((token, idx) => {
    if (matchedRefIndices.has(idx)) {
      return {
        display: token.display,
        normalizedRef: token.norm,
        status: 'correct',
      };
    }

    // Check if there's an unmatched spoken word near this position
    const nextUnmatched = unmatchedSpokenQueue[queueCursor];
    if (nextUnmatched) {
      queueCursor++;
      return {
        display: token.display,
        normalizedRef: token.norm,
        status: 'wrong',
        heard: nextUnmatched.word,
      };
    }

    return {
      display: token.display,
      normalizedRef: token.norm,
      status: 'missing',
    };
  });

  const correctCount = comparedWords.filter((w) => w.status === 'correct').length;
  const mistakeCount = m - correctCount;
  const accuracy = Math.round((correctCount / m) * 100);

  return {
    words: comparedWords,
    correctCount,
    mistakeCount,
    totalCount: m,
    accuracy,
    passed: mistakeCount === 0,
  };
}

// Web Speech API TypeScript definitions & feature detection for iPhone Safari & Android Chrome
export interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

export interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

export interface BrowserSpeechRecognitionResultList {
  length: number;
  [index: number]: BrowserSpeechRecognitionResult;
}

export interface BrowserSpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: BrowserSpeechRecognitionResultList;
}

export interface BrowserSpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

export interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((this: BrowserSpeechRecognition, ev: Event) => unknown) | null;
  onresult: ((this: BrowserSpeechRecognition, ev: BrowserSpeechRecognitionEvent) => unknown) | null;
  onerror: ((this: BrowserSpeechRecognition, ev: BrowserSpeechRecognitionErrorEvent) => unknown) | null;
  onend: ((this: BrowserSpeechRecognition, ev: Event) => unknown) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isWebSpeechSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function createArabicSpeechRecognition(options?: {
  continuous?: boolean;
  interimResults?: boolean;
}): BrowserSpeechRecognition | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = 'ar-SA';
  recognition.continuous = options?.continuous ?? true;
  recognition.interimResults = options?.interimResults ?? true;
  recognition.maxAlternatives = 1;
  return recognition;
}
