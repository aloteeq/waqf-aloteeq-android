import QRCode from 'qrcode';
import type { BookmarkData, HifzDayLog, HifzPageRecitationStat, HifzState } from '../types';
import {
  formatLocalDateKey,
  getDefaultKhatmahState,
  getDefaultTaraweehState,
  getDefaultTargetPlan,
  getEmptyHifzState,
  loadHifzState,
  saveHifzState,
  TOTAL_QURAN_PAGES,
} from '../services/hifzService';

const MUSHAF_PAGE_KEY = 'waqf_mushaf_last_page_v1';
const MUSHAF_BOOKMARK_KEY = 'waqf_mushaf_bookmark_v1';

const PREFIX_DEFLATE = 'WQZ1:';
const PREFIX_PLAIN = 'WQJ1:';

export interface DecodedTransferData {
  hifzState: HifzState;
  mushafLastPage?: number;
  mushafBookmark?: BookmarkData | null;
  exportedAt?: string;
}

interface FullBackupFile {
  app: 'waqf-alateeq';
  version: 1;
  exportedAt: string;
  hifzState: HifzState;
  mushafLastPage?: number;
  mushafBookmark?: BookmarkData | null;
}

interface CompactTransferPayload {
  v: 1;
  ts: string;
  p: HifzState['profile'];
  mp: string; // compressed memorized pages ranges e.g. "2-45,50"
  ss?: number[]; // scatteredSurahs
  cp: number; // cursorPage
  rc?: HifzState['recentHistory'];
  fc?: number; // farReviewCursor
  wa?: HifzState['weakAyahs'];
  ps?: Array<[number, number, number, number, number, number]>; // [page, attempts, totalErrors, haraka, lastErr, cleanStreak]
  dl?: Record<string, HifzDayLog>;
  tp: HifzState['targetPlan'];
  kh: HifzState['khatmah'];
  tr: HifzState['taraweeh'];
  ml?: number; // mushafLastPage
  mb?: BookmarkData | null; // mushafBookmark
}

export function compressPageList(pages: number[]): string {
  const sorted = Array.from(
    new Set(pages.filter((p) => Number.isInteger(p) && p >= 1 && p <= TOTAL_QURAN_PAGES))
  ).sort((a, b) => a - b);
  if (sorted.length === 0) return '';

  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    if (cur === prev + 1) {
      prev = cur;
    } else {
      parts.push(start === prev ? String(start) : `${start}-${prev}`);
      start = cur;
      prev = cur;
    }
  }
  parts.push(start === prev ? String(start) : `${start}-${prev}`);
  return parts.join(',');
}

export function decompressPageList(encoded: string): number[] {
  if (!encoded || typeof encoded !== 'string') return [];
  const out = new Set<number>();
  for (const part of encoded.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.includes('-')) {
      const [aStr, bStr] = trimmed.split('-');
      const a = Number(aStr);
      const b = Number(bStr);
      if (Number.isInteger(a) && Number.isInteger(b) && a >= 1 && b <= TOTAL_QURAN_PAGES && a <= b) {
        for (let p = a; p <= b; p++) out.add(p);
      }
    } else {
      const p = Number(trimmed);
      if (Number.isInteger(p) && p >= 1 && p <= TOTAL_QURAN_PAGES) out.add(p);
    }
  }
  return Array.from(out).sort((a, b) => a - b);
}

function readMushafExtras(): { mushafLastPage?: number; mushafBookmark?: BookmarkData | null } {
  let mushafLastPage: number | undefined;
  let mushafBookmark: BookmarkData | null | undefined;
  try {
    const rawPage = localStorage.getItem(MUSHAF_PAGE_KEY);
    if (rawPage) {
      const parsed = Number(rawPage);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= TOTAL_QURAN_PAGES) {
        mushafLastPage = parsed;
      }
    }
    const rawBm = localStorage.getItem(MUSHAF_BOOKMARK_KEY);
    if (rawBm) {
      mushafBookmark = JSON.parse(rawBm) as BookmarkData;
    }
  } catch {
    // Ignore storage read errors
  }
  return { mushafLastPage, mushafBookmark };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deflateBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(input));
    await writer.close();
    const buffer = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

async function inflateBytes(input: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('المتصفح لا يدعم فك ضغط الرمز المضغوط — استخدم ملف النسخة الاحتياطية.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  await writer.write(new Uint8Array(input));
  await writer.close();
  const buffer = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buffer);
}

function buildCompactObject(state: HifzState, maxLogs: number): CompactTransferPayload {
  const { mushafLastPage, mushafBookmark } = readMushafExtras();
  const sortedLogKeys = Object.keys(state.dayLogs || {}).sort().slice(-maxLogs);
  const dl: Record<string, HifzDayLog> = {};
  for (const k of sortedLogKeys) {
    dl[k] = state.dayLogs[k];
  }

  const psEntries = Object.values(state.pageStats || {})
    .filter((s) => s.attempts > 0 || s.totalErrors > 0)
    .map(
      (s): [number, number, number, number, number, number] => [
        s.page,
        s.attempts,
        s.totalErrors,
        s.totalHarakaAlerts,
        s.lastErrorCount,
        s.consecutiveCleanPasses,
      ]
    );

  return {
    v: 1,
    ts: new Date().toISOString(),
    p: state.profile,
    mp: compressPageList(state.memorizedPages),
    ss: state.scatteredSurahs.length > 0 ? state.scatteredSurahs : undefined,
    cp: state.cursorPage,
    rc: state.recentHistory.slice(0, 7).map((entry) => ({
      date: entry.date,
      pages: entry.pages,
      ayahNumbers: [],
      label: entry.label,
    })),
    fc: state.farReviewCursor || undefined,
    wa: state.weakAyahs.slice(0, 40),
    ps: psEntries.length > 0 ? psEntries : undefined,
    dl: sortedLogKeys.length > 0 ? dl : undefined,
    tp: state.targetPlan,
    kh: state.khatmah,
    tr: state.taraweeh,
    ml: mushafLastPage,
    mb: mushafBookmark,
  };
}

/**
 * Encodes all user progress into a compact string ready for QR code & copy-paste transfer.
 */
export async function encodeTransferCode(state: HifzState): Promise<string> {
  const encoder = new TextEncoder();

  // Try full logs (30 days), then trim logs if QR code size exceeds 2200 chars for fast mobile scanning
  for (const maxLogs of [30, 14, 7, 0]) {
    const compact = buildCompactObject(state, maxLogs);
    const jsonBytes = encoder.encode(JSON.stringify(compact));
    const deflated = await deflateBytes(jsonBytes);
    const candidate = deflated
      ? `${PREFIX_DEFLATE}${bytesToBase64Url(deflated)}`
      : `${PREFIX_PLAIN}${bytesToBase64Url(jsonBytes)}`;

    if (candidate.length <= 2200 || maxLogs === 0) {
      return candidate;
    }
  }

  const fallback = buildCompactObject(state, 0);
  return `${PREFIX_PLAIN}${bytesToBase64Url(encoder.encode(JSON.stringify(fallback)))}`;
}

export async function generateTransferQrDataUrl(transferCode: string): Promise<string> {
  return QRCode.toDataURL(transferCode, {
    errorCorrectionLevel: 'L',
    margin: 2,
    width: 320,
    color: {
      dark: '#143A2E',
      light: '#FFFFFF',
    },
  });
}

function hydrateCompactPayload(compact: CompactTransferPayload): DecodedTransferData {
  const todayKey = formatLocalDateKey();
  const base = getEmptyHifzState();
  const pageStats: Record<number, HifzPageRecitationStat> = {};

  if (Array.isArray(compact.ps)) {
    for (const row of compact.ps) {
      if (Array.isArray(row) && row.length >= 6) {
        const [page, attempts, totalErrors, totalHarakaAlerts, lastErrorCount, consecutiveCleanPasses] = row;
        if (Number.isInteger(page) && page >= 1 && page <= TOTAL_QURAN_PAGES) {
          pageStats[page] = {
            page,
            attempts: Number(attempts) || 0,
            totalErrors: Number(totalErrors) || 0,
            totalHarakaAlerts: Number(totalHarakaAlerts) || 0,
            lastErrorCount: Number(lastErrorCount) || 0,
            consecutiveCleanPasses: Number(consecutiveCleanPasses) || 0,
            lastRecitedAt: compact.ts || new Date().toISOString(),
          };
        }
      }
    }
  }

  const reconstructed: HifzState = {
    ...base,
    profile: compact.p ?? null,
    memorizedPages: decompressPageList(compact.mp || ''),
    scatteredSurahs: Array.isArray(compact.ss) ? compact.ss : [],
    scatteredPages: [],
    cursorPage:
      typeof compact.cp === 'number' && compact.cp >= 1 && compact.cp <= TOTAL_QURAN_PAGES
        ? compact.cp
        : 2,
    recentHistory: Array.isArray(compact.rc) ? compact.rc : [],
    farReviewCursor: typeof compact.fc === 'number' ? compact.fc : 0,
    weakAyahs: Array.isArray(compact.wa) ? compact.wa : [],
    pageStats,
    dayLogs: compact.dl && typeof compact.dl === 'object' ? compact.dl : {},
    targetPlan: compact.tp || getDefaultTargetPlan(todayKey),
    khatmah: compact.kh || getDefaultKhatmahState(todayKey),
    taraweeh: compact.tr || getDefaultTaraweehState(),
  };

  return {
    hifzState: reconstructed,
    mushafLastPage: compact.ml,
    mushafBookmark: compact.mb,
    exportedAt: compact.ts,
  };
}

/**
 * Decodes either a QR/text transfer code (WQZ1:... / WQJ1:...) or a JSON backup file string.
 */
export async function decodeTransferData(rawInput: string): Promise<DecodedTransferData> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('الرمز فارغ — يرجى مسح رمز QR أو لصق الرمز النصي.');
  }

  const decoder = new TextDecoder();

  if (trimmed.startsWith(PREFIX_DEFLATE)) {
    const b64 = trimmed.slice(PREFIX_DEFLATE.length).replace(/\s+/g, '');
    const compressed = base64UrlToBytes(b64);
    const inflated = await inflateBytes(compressed);
    const parsed = JSON.parse(decoder.decode(inflated)) as CompactTransferPayload;
    if (!parsed || parsed.v !== 1 || !parsed.p) {
      throw new Error('صيغة الرمز غير صالحة.');
    }
    return hydrateCompactPayload(parsed);
  }

  if (trimmed.startsWith(PREFIX_PLAIN)) {
    const b64 = trimmed.slice(PREFIX_PLAIN.length).replace(/\s+/g, '');
    const bytes = base64UrlToBytes(b64);
    const parsed = JSON.parse(decoder.decode(bytes)) as CompactTransferPayload;
    if (!parsed || parsed.v !== 1 || !parsed.p) {
      throw new Error('صيغة الرمز غير صالحة.');
    }
    return hydrateCompactPayload(parsed);
  }

  // Raw JSON backup file
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(trimmed);
  } catch {
    throw new Error('الرمز غير معروف — تأكد من نسخه كاملًا أو اختيار ملف نسخة احتياطية صحيح.');
  }

  const obj = parsedJson as Partial<FullBackupFile> & Partial<HifzState>;
  if (obj && obj.app === 'waqf-alateeq' && obj.hifzState && obj.hifzState.profile) {
    return {
      hifzState: obj.hifzState,
      mushafLastPage: obj.mushafLastPage,
      mushafBookmark: obj.mushafBookmark,
      exportedAt: obj.exportedAt,
    };
  }

  if (obj && obj.profile && typeof obj.profile.name === 'string') {
    return {
      hifzState: obj as HifzState,
    };
  }

  throw new Error('الملف لا يحتوي على بيانات صالحة لتطبيق وقف العتيق.');
}

/**
 * Persists imported progress into localStorage and returns the freshly normalized HifzState.
 */
export function applyImportedTransferData(decoded: DecodedTransferData): HifzState {
  saveHifzState(decoded.hifzState);

  try {
    if (
      typeof decoded.mushafLastPage === 'number' &&
      decoded.mushafLastPage >= 1 &&
      decoded.mushafLastPage <= TOTAL_QURAN_PAGES
    ) {
      localStorage.setItem(MUSHAF_PAGE_KEY, String(decoded.mushafLastPage));
    }
    if (decoded.mushafBookmark) {
      localStorage.setItem(MUSHAF_BOOKMARK_KEY, JSON.stringify(decoded.mushafBookmark));
    }
  } catch {
    // Ignore storage errors
  }

  // Re-load through normalizer so all fields and computed arrays (e.g. scatteredPages) are clean
  const normalized = loadHifzState();
  saveHifzState(normalized);
  return normalized;
}

/**
 * Downloads a full offline JSON backup file of all progress.
 */
export function downloadProgressBackupFile(state: HifzState): void {
  const { mushafLastPage, mushafBookmark } = readMushafExtras();
  const backup: FullBackupFile = {
    app: 'waqf-alateeq',
    version: 1,
    exportedAt: new Date().toISOString(),
    hifzState: state,
    mushafLastPage,
    mushafBookmark,
  };

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `waqf-alateeq-backup-${formatLocalDateKey()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
