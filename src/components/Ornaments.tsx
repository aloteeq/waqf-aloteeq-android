import React, { useId } from 'react';
import { toArabicDigits } from '../utils/arabic';

/**
 * Pure line, dot, and botanical vine/leaf Islamic ornaments.
 * Strictly NO stars or star-shaped polygons anywhere.
 */
export const LineDotDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`flex items-center justify-center gap-2.5 text-[#B08D57] dark:text-[#C9A96E] ${className}`}
    aria-hidden="true"
  >
    <span className="h-px flex-1 max-w-20 bg-gradient-to-l from-[#B08D57]/60 to-transparent dark:from-[#C9A96E]/55" />
    <span className="h-1 w-1 rounded-full bg-current opacity-60" />
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    <span className="h-1 w-1 rounded-full bg-current opacity-60" />
    <span className="h-px flex-1 max-w-20 bg-gradient-to-r from-[#B08D57]/60 to-transparent dark:from-[#C9A96E]/55" />
  </div>
);

export const CornerAccent: React.FC<{ position: 'tr' | 'tl' | 'br' | 'bl' }> = ({
  position,
}) => {
  const rotationMap = {
    tr: 'top-2 right-2 rotate-0',
    tl: 'top-2 left-2 -scale-x-100',
    br: 'bottom-2 right-2 -scale-y-100',
    bl: 'bottom-2 left-2 -scale-x-100 -scale-y-100',
  };

  return (
    <svg
      viewBox="0 0 28 28"
      className={`pointer-events-none absolute h-6 w-6 text-[#B08D57]/70 dark:text-[#C9A96E]/55 ${rotationMap[position]}`}
      fill="none"
      aria-hidden="true"
    >
      <path d="M26 2 H6 V6 H2 V26" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="9.5" cy="9.5" r="1.6" fill="currentColor" />
    </svg>
  );
};

export const WaqfBrandEmblem: React.FC<{ size?: number; className?: string }> = ({
  size = 56,
  className = '',
}) => (
  <svg
    viewBox="0 0 96 96"
    width={size}
    height={size}
    className={className}
    fill="none"
    aria-hidden="true"
  >
    <circle cx="48" cy="48" r="44" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.45" />
    <circle cx="48" cy="48" r="39" stroke="currentColor" strokeWidth="1" strokeOpacity="0.25" />
    <path
      d="M27 64 V42 C27 29 37 22 48 19 C59 22 69 29 69 42 V64"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M31 63 C37 59 43 59 48 63 C53 59 59 59 65 63"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M31 69 C37 65 43 65 48 69 C53 65 59 65 65 69"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeOpacity="0.65"
      strokeLinecap="round"
    />
    <circle cx="48" cy="40" r="3.2" fill="currentColor" />
    <circle cx="48" cy="40" r="7.5" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.6" />
    <circle cx="37" cy="40" r="1.6" fill="currentColor" fillOpacity="0.7" />
    <circle cx="59" cy="40" r="1.6" fill="currentColor" fillOpacity="0.7" />
  </svg>
);

/**
 * Botanical arabesque corner tile (intertwined double stems, curved leaves, dots — ZERO stars).
 * Drawn for top-left (origin 0,0) and mirrored cleanly for the other three corners.
 */
const MushafBotanicalCorner: React.FC<{
  position: 'tl' | 'tr' | 'bl' | 'br';
}> = ({ position }) => {
  const mirrorClass = {
    tl: 'top-0 left-0',
    tr: 'top-0 right-0 -scale-x-100',
    bl: 'bottom-0 left-0 -scale-y-100',
    br: 'bottom-0 right-0 -scale-x-100 -scale-y-100',
  }[position];

  return (
    <svg
      viewBox="0 0 44 44"
      className={`pointer-events-none absolute z-20 h-9 w-9 sm:h-11 sm:w-11 ${mirrorClass}`}
      fill="none"
      aria-hidden="true"
    >
      {/* Solid cream/dark corner backing so repeating border vines meet seamlessly */}
      <rect
        x="0"
        y="0"
        width="44"
        height="44"
        className="fill-[#FAF5E6] dark:fill-[#111D18]"
      />
      {/* Inner paper corner cutout */}
      <rect
        x="18"
        y="18"
        width="26"
        height="26"
        className="fill-[#FFFDF5] dark:fill-[#13201B]"
      />

      {/* Outer double border lines (calm emerald green & antique gold) */}
      <path
        d="M44 2 H2 V44"
        className="stroke-[#1E5643] dark:stroke-[#4F8A73]"
        strokeWidth="1.6"
      />
      <path
        d="M44 5 H5 V44"
        className="stroke-[#B08D57] dark:stroke-[#C9A96E]"
        strokeWidth="0.9"
        strokeOpacity="0.85"
      />

      {/* Inner double border lines */}
      <path
        d="M44 16 H16 V44"
        className="stroke-[#B08D57] dark:stroke-[#C9A96E]"
        strokeWidth="0.9"
        strokeOpacity="0.85"
      />
      <path
        d="M44 19 H19 V44"
        className="stroke-[#1E5643] dark:stroke-[#4F8A73]"
        strokeWidth="1.4"
      />

      {/* Curved botanical vine stems arching across the corner */}
      <path
        d="M44 10.5 C32 10.5 22 9 14 14 C9 22 10.5 32 10.5 44"
        className="stroke-[#1E5643] dark:stroke-[#5EA086]"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M44 10.5 C34 14 25 14 18 18 C14 25 14 34 10.5 44"
        className="stroke-[#B08D57] dark:stroke-[#C9A96E]"
        strokeWidth="1"
        strokeLinecap="round"
      />

      {/* Corner botanical teardrop leaves (smooth curves, zero star shapes) */}
      <path
        d="M8.5 8.5 C12.5 7 15.5 9.5 14.5 14.5 C9.5 15.5 7 12.5 8.5 8.5 Z"
        className="fill-[#B08D57]/40 stroke-[#1E5643] dark:fill-[#C9A96E]/35 dark:stroke-[#C9A96E]"
        strokeWidth="0.9"
      />
      {/* Top-edge paired leaf */}
      <path
        d="M27 10.5 C30 7.2 35 7.2 37.5 10.5 C35 13.8 30 13.8 27 10.5 Z"
        className="fill-[#25634D]/28 stroke-[#1E5643] dark:fill-[#5EA086]/30 dark:stroke-[#7BB89E]"
        strokeWidth="0.85"
      />
      {/* Left-edge paired leaf */}
      <path
        d="M10.5 27 C7.2 30 7.2 35 10.5 37.5 C13.8 35 13.8 30 10.5 27 Z"
        className="fill-[#25634D]/28 stroke-[#1E5643] dark:fill-[#5EA086]/30 dark:stroke-[#7BB89E]"
        strokeWidth="0.85"
      />

      {/* Subtle gold & green accent dots */}
      <circle cx="11.5" cy="11.5" r="1.4" className="fill-[#1E5643] dark:fill-[#C9A96E]" />
      <circle cx="22.5" cy="10.5" r="1.2" className="fill-[#B08D57] dark:fill-[#C9A96E]" />
      <circle cx="10.5" cy="22.5" r="1.2" className="fill-[#B08D57] dark:fill-[#C9A96E]" />
      <circle cx="32.2" cy="10.5" r="1" className="fill-[#B08D57] dark:fill-[#C9A96E]" />
      <circle cx="10.5" cy="32.2" r="1" className="fill-[#B08D57] dark:fill-[#C9A96E]" />
    </svg>
  );
};

interface MushafPageFrameProps {
  juzLabel: string;
  surahLabel: string;
  pageNumber: number;
  isBookmarked: boolean;
  onPageNumberClick: () => void;
  children: React.ReactNode;
}

/**
 * Authentic Madinah Mushaf page container:
 * - Above frame: Juz on the right, Surah on the left (dark red, Hafs font)
 * - Ornate double frame with repeating botanical vine, leaves & interwoven lines (calm green & gold, ZERO stars)
 * - Light cream paper background inside the frame
 * - Centered dark-red Arabic page number below the frame
 */
export const MushafPageFrame: React.FC<MushafPageFrameProps> = ({
  juzLabel,
  surahLabel,
  pageNumber,
  isBookmarked,
  onPageNumberClick,
  children,
}) => {
  const uid = useId().replace(/:/g, '');
  const hPatternId = `mushaf-vine-h-${uid}`;
  const vPatternId = `mushaf-vine-v-${uid}`;

  return (
    <div className="w-full max-w-full min-w-0">
      {/* Top Running Header ABOVE the Mushaf Frame (Right: Juz, Left: Surah — Dark Red, Hafs font) */}
      <header className="flex items-baseline justify-between gap-2 px-1.5 sm:px-3 pb-1 text-[#8B1E24] dark:text-[#E2858A]">
        <div className="font-quran text-base sm:text-xl leading-snug tracking-normal">
          {juzLabel}
        </div>
        <div className="font-quran text-base sm:text-xl leading-snug text-left">
          {surahLabel}
        </div>
      </header>

      {/* Ornate Double Botanical Mushaf Border Container */}
      <div className="relative w-full max-w-full min-w-0 overflow-x-clip rounded-lg bg-[#FAF5E6] dark:bg-[#111D18] p-[16px] sm:p-[20px] shadow-[0_2px_14px_rgba(20,58,46,0.08)] dark:shadow-[0_2px_18px_rgba(0,0,0,0.35)]">
        {/* Shared SVG Pattern Definitions (repeating non-stretched botanical vine & leaves — ZERO stars) */}
        <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
          <defs>
            {/* Horizontal botanical vine scroll (repeats crisply every 44px) */}
            <pattern
              id={hPatternId}
              width="44"
              height="18"
              patternUnits="userSpaceOnUse"
            >
              {/* Outer & inner frame hairlines */}
              <line
                x1="0"
                y1="1.5"
                x2="44"
                y2="1.5"
                className="stroke-[#1E5643] dark:stroke-[#4F8A73]"
                strokeWidth="1.5"
              />
              <line
                x1="0"
                y1="4.2"
                x2="44"
                y2="4.2"
                className="stroke-[#B08D57] dark:stroke-[#C9A96E]"
                strokeWidth="0.75"
                strokeOpacity="0.8"
              />
              <line
                x1="0"
                y1="14.2"
                x2="44"
                y2="14.2"
                className="stroke-[#B08D57] dark:stroke-[#C9A96E]"
                strokeWidth="0.75"
                strokeOpacity="0.8"
              />
              <line
                x1="0"
                y1="16.8"
                x2="44"
                y2="16.8"
                className="stroke-[#1E5643] dark:stroke-[#4F8A73]"
                strokeWidth="1.3"
              />
              {/* Intertwined double botanical sine vines */}
              <path
                d="M0 9.2 C7 4.8 15 4.8 22 9.2 C29 13.6 37 13.6 44 9.2"
                fill="none"
                className="stroke-[#1E5643] dark:stroke-[#5EA086]"
                strokeWidth="1.05"
              />
              <path
                d="M0 9.2 C7 13.6 15 13.6 22 9.2 C29 4.8 37 4.8 44 9.2"
                fill="none"
                className="stroke-[#B08D57] dark:stroke-[#C9A96E]"
                strokeWidth="0.95"
              />
              {/* Botanical almond leaves inside vine arches */}
              <path
                d="M6.5 9.2 C9 6.6 13 6.6 15.5 9.2 C13 11.8 9 11.8 6.5 9.2 Z"
                className="fill-[#25634D]/25 stroke-[#1E5643]/70 dark:fill-[#5EA086]/25 dark:stroke-[#7BB89E]/75"
                strokeWidth="0.65"
              />
              <path
                d="M28.5 9.2 C31 6.6 35 6.6 37.5 9.2 C35 11.8 31 11.8 28.5 9.2 Z"
                className="fill-[#B08D57]/32 stroke-[#9C7A42]/75 dark:fill-[#C9A96E]/30 dark:stroke-[#C9A96E]/75"
                strokeWidth="0.65"
              />
              {/* Vine node dots */}
              <circle cx="0" cy="9.2" r="1.2" className="fill-[#B08D57] dark:fill-[#C9A96E]" />
              <circle cx="22" cy="9.2" r="1.3" className="fill-[#1E5643] dark:fill-[#7BB89E]" />
              <circle cx="44" cy="9.2" r="1.2" className="fill-[#B08D57] dark:fill-[#C9A96E]" />
            </pattern>

            {/* Vertical botanical vine scroll (repeats crisply every 44px) */}
            <pattern
              id={vPatternId}
              width="18"
              height="44"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="1.5"
                y1="0"
                x2="1.5"
                y2="44"
                className="stroke-[#1E5643] dark:stroke-[#4F8A73]"
                strokeWidth="1.5"
              />
              <line
                x1="4.2"
                y1="0"
                x2="4.2"
                y2="44"
                className="stroke-[#B08D57] dark:stroke-[#C9A96E]"
                strokeWidth="0.75"
                strokeOpacity="0.8"
              />
              <line
                x1="14.2"
                y1="0"
                x2="14.2"
                y2="44"
                className="stroke-[#B08D57] dark:stroke-[#C9A96E]"
                strokeWidth="0.75"
                strokeOpacity="0.8"
              />
              <line
                x1="16.8"
                y1="0"
                x2="16.8"
                y2="44"
                className="stroke-[#1E5643] dark:stroke-[#4F8A73]"
                strokeWidth="1.3"
              />
              <path
                d="M9.2 0 C4.8 7 4.8 15 9.2 22 C13.6 29 13.6 37 9.2 44"
                fill="none"
                className="stroke-[#1E5643] dark:stroke-[#5EA086]"
                strokeWidth="1.05"
              />
              <path
                d="M9.2 0 C13.6 7 13.6 15 9.2 22 C4.8 29 4.8 37 9.2 44"
                fill="none"
                className="stroke-[#B08D57] dark:stroke-[#C9A96E]"
                strokeWidth="0.95"
              />
              <path
                d="M9.2 6.5 C6.6 9 6.6 13 9.2 15.5 C11.8 13 11.8 9 9.2 6.5 Z"
                className="fill-[#25634D]/25 stroke-[#1E5643]/70 dark:fill-[#5EA086]/25 dark:stroke-[#7BB89E]/75"
                strokeWidth="0.65"
              />
              <path
                d="M9.2 28.5 C6.6 31 6.6 35 9.2 37.5 C11.8 35 11.8 31 9.2 28.5 Z"
                className="fill-[#B08D57]/32 stroke-[#9C7A42]/75 dark:fill-[#C9A96E]/30 dark:stroke-[#C9A96E]/75"
                strokeWidth="0.65"
              />
              <circle cx="9.2" cy="0" r="1.2" className="fill-[#B08D57] dark:fill-[#C9A96E]" />
              <circle cx="9.2" cy="22" r="1.3" className="fill-[#1E5643] dark:fill-[#7BB89E]" />
              <circle cx="9.2" cy="44" r="1.2" className="fill-[#B08D57] dark:fill-[#C9A96E]" />
            </pattern>
          </defs>
        </svg>

        {/* Top Decorative Vine Band */}
        <svg
          className="pointer-events-none absolute top-0 left-0 right-0 z-10 h-[18px] w-full"
          aria-hidden="true"
        >
          <rect width="100%" height="18" fill={`url(#${hPatternId})`} />
        </svg>

        {/* Bottom Decorative Vine Band */}
        <svg
          className="pointer-events-none absolute bottom-0 left-0 right-0 z-10 h-[18px] w-full -scale-y-100"
          aria-hidden="true"
        >
          <rect width="100%" height="18" fill={`url(#${hPatternId})`} />
        </svg>

        {/* Left Decorative Vine Band */}
        <svg
          className="pointer-events-none absolute top-0 bottom-0 left-0 z-10 w-[18px] h-full"
          aria-hidden="true"
        >
          <rect width="18" height="100%" fill={`url(#${vPatternId})`} />
        </svg>

        {/* Right Decorative Vine Band */}
        <svg
          className="pointer-events-none absolute top-0 bottom-0 right-0 z-10 w-[18px] h-full -scale-x-100"
          aria-hidden="true"
        >
          <rect width="18" height="100%" fill={`url(#${vPatternId})`} />
        </svg>

        {/* Four Botanical Corner Ornaments */}
        <MushafBotanicalCorner position="tl" />
        <MushafBotanicalCorner position="tr" />
        <MushafBotanicalCorner position="bl" />
        <MushafBotanicalCorner position="br" />

        {/* Saved Bookmark Ribbon Indicator */}
        {isBookmarked && (
          <div
            className="pointer-events-none absolute top-[16px] left-7 z-30 h-7 w-3.5 bg-[#8B1E24] dark:bg-[#C9A96E] rounded-b-sm opacity-90 shadow-sm"
            aria-hidden="true"
          />
        )}

        {/* Inner Mushaf Cream Paper Sheet */}
        <div className="relative z-10 w-full max-w-full min-w-0 rounded-sm border border-[#B08D57]/30 bg-[#FFFDF5] dark:bg-[#13201B] dark:border-[#C9A96E]/20 px-3 sm:px-6 py-2.5 sm:py-5">
          {children}
        </div>
      </div>

      {/* Bottom Centered Page Number BELOW the Frame (Dark Red, Arabic Digits) */}
      <footer className="mt-1 flex flex-col items-center">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPageNumberClick();
          }}
          className="min-h-[30px] flex items-center justify-center gap-2 px-4 text-[#8B1E24] dark:text-[#E2858A] hover:opacity-80 transition-opacity cursor-pointer"
          title="الانتقال إلى صفحة أخرى"
        >
          <span className="h-px w-5 bg-[#B08D57]/55 dark:bg-[#C9A96E]/45" aria-hidden="true" />
          <span className="h-1 w-1 rounded-full bg-[#B08D57] dark:bg-[#C9A96E]" aria-hidden="true" />
          <span className="text-sm sm:text-base font-bold tabular-nums leading-none">
            {toArabicDigits(pageNumber)}
          </span>
          <span className="h-1 w-1 rounded-full bg-[#B08D57] dark:bg-[#C9A96E]" aria-hidden="true" />
          <span className="h-px w-5 bg-[#B08D57]/55 dark:bg-[#C9A96E]/45" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
};

/**
 * Circular ornate Ayah-end medallion in dark blue with Arabic verse number inside.
 * Pure circular double rings and beads — strictly ZERO stars.
 */
export const AyahEndMedallion: React.FC<{ numberInSurah: number }> = ({ numberInSurah }) => {
  const digits = toArabicDigits(numberInSurah);
  const digitCount = String(numberInSurah).length;
  const textSize = digitCount >= 3 ? 11.5 : digitCount === 2 ? 13.5 : 15;

  return (
    <span
      className="inline-flex items-center justify-center align-middle ms-1 me-0.5 select-none text-[#1A3D6D] dark:text-[#7FB3E6]"
      style={{ width: '1.32em', height: '1.32em', verticalAlign: '-0.2em' }}
      aria-label={`آية ${digits}`}
    >
      <svg
        viewBox="0 0 38 38"
        className="w-full h-full overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        {/* Soft circular medallion tint */}
        <circle
          cx="19"
          cy="19"
          r="14.5"
          className="fill-[#1A3D6D]/[0.06] dark:fill-[#7FB3E6]/[0.12]"
        />
        {/* Outer ornate double circular ring */}
        <circle
          cx="19"
          cy="19"
          r="15.5"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <circle
          cx="19"
          cy="19"
          r="12.5"
          stroke="currentColor"
          strokeWidth="0.9"
          strokeOpacity="0.72"
        />
        {/* 8 subtle decorative circular beads around the outer rim (pure dots, zero stars) */}
        <circle cx="19" cy="1.8" r="1.45" fill="currentColor" />
        <circle cx="19" cy="36.2" r="1.45" fill="currentColor" />
        <circle cx="1.8" cy="19" r="1.45" fill="currentColor" />
        <circle cx="36.2" cy="19" r="1.45" fill="currentColor" />
        <circle cx="6.8" cy="6.8" r="1.05" fill="currentColor" fillOpacity="0.8" />
        <circle cx="31.2" cy="6.8" r="1.05" fill="currentColor" fillOpacity="0.8" />
        <circle cx="6.8" cy="31.2" r="1.05" fill="currentColor" fillOpacity="0.8" />
        <circle cx="31.2" cy="31.2" r="1.05" fill="currentColor" fillOpacity="0.8" />
        {/* Arabic verse number centered inside */}
        <text
          x="19"
          y="20"
          textAnchor="middle"
          dominantBaseline="central"
          fill="currentColor"
          fontSize={textSize}
          fontWeight="700"
          fontFamily="Cairo, system-ui, sans-serif"
        >
          {digits}
        </text>
      </svg>
    </span>
  );
};
