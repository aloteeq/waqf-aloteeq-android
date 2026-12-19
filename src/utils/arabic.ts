const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

export function formatAyahCountArabic(count: number): string {
  if (count === 1) return `${toArabicDigits(1)} آية`;
  if (count === 2) return `${toArabicDigits(2)} آيتان`;
  if (count >= 3 && count <= 10) return `${toArabicDigits(count)} آيات`;
  return `${toArabicDigits(count)} آية`;
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return `${hours}:${mm}:${ss}`;
}

export function formatPrayerTimeArabic(date: Date): string {
  const hours24 = date.getHours();
  const minutes = date.getMinutes();
  const period = hours24 >= 12 ? 'م' : 'ص';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const hh = String(hours12);
  const mm = String(minutes).padStart(2, '0');
  return `${toArabicDigits(hh)}:${toArabicDigits(mm)} ${period}`;
}

/**
 * Display-only Unicode codepoint mapping for KFGQPC Hafs V3.0 (public/hafs.ttf).
 * Preserves every Quranic letter and mark verbatim; maps only the codepoints
 * whose KFGQPC Hafs V3.0 glyphs live at different Unicode slots:
 *  - U+0652 (API Sukun)          -> U+06E1 (KFGQPC Hafs Madinah Khah-head Sukun)
 *  - U+06DF (API Rounded Zero)   -> U+0652 (KFGQPC Hafs Small Rounded Zero)
 *  - U+06EA (API Low Stop/Imalah)-> U+065C (KFGQPC Hafs 'down' Imalah mark)
 *  - U+06EB (API High Stop/Ishmam)-> U+06EC (KFGQPC Hafs 'up' Ishmam mark)
 */
export function formatUthmaniForHafs(text: string): string {
  return text
    .replace(/\u0652/g, '\u06E1')
    .replace(/\u06DF/g, '\u0652')
    .replace(/\u06EA/g, '\u065C')
    .replace(/\u06EB/g, '\u06EC');
}

// Exact Madinah Mushaf (604-page Hafs) starting page numbers for Surahs 1..114 (integers only)
export const SURAH_START_PAGES: readonly number[] = [
  1, 2, 50, 77, 106, 128, 151, 177, 187, 208,
  221, 235, 249, 255, 262, 267, 282, 293, 305, 312,
  322, 332, 342, 350, 359, 367, 377, 385, 396, 404,
  411, 415, 418, 428, 434, 440, 446, 453, 458, 467,
  477, 483, 489, 496, 499, 502, 507, 511, 515, 518,
  520, 523, 526, 528, 531, 534, 537, 542, 545, 549,
  551, 553, 554, 556, 558, 560, 562, 564, 566, 568,
  570, 572, 574, 575, 577, 578, 580, 582, 583, 585,
  586, 587, 587, 589, 590, 591, 591, 592, 593, 594,
  595, 595, 596, 596, 597, 597, 598, 598, 599, 599,
  600, 600, 601, 601, 601, 602, 602, 602, 603, 603,
  603, 604, 604, 604,
];

export interface JuzEntry {
  number: number;
  label: string;
  startPage: number;
}

const JUZ_ORDINALS = [
  'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس',
  'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر',
  'الحادي عشر', 'الثاني عشر', 'الثالث عشر', 'الرابع عشر', 'الخامس عشر',
  'السادس عشر', 'السابع عشر', 'الثامن عشر', 'التاسع عشر', 'العشرون',
  'الحادي والعشرون', 'الثاني والعشرون', 'الثالث والعشرون', 'الرابع والعشرون', 'الخامس والعشرون',
  'السادس والعشرون', 'السابع والعشرون', 'الثامن والعشرون', 'التاسع والعشرون', 'الثلاثون',
];

const JUZ_PAGES = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
  201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

export const JUZ_LIST: JuzEntry[] = JUZ_PAGES.map((startPage, idx) => ({
  number: idx + 1,
  label: `الجزء ${JUZ_ORDINALS[idx]}`,
  startPage,
}));

export function getJuzLabel(juzNumber: number): string {
  const entry = JUZ_LIST[juzNumber - 1];
  return entry ? entry.label : `الجزء ${toArabicDigits(juzNumber)}`;
}
