import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, LocateFixed, MapPin, ShieldAlert, CheckCircle2 } from 'lucide-react';
import type { CityLocation } from '../types';
import {
  calculateDistanceToMakkahKm,
  calculateQiblaBearing,
} from '../services/prayerService';
import { toArabicDigits } from '../utils/arabic';
import { LineDotDivider } from './Ornaments';

interface QiblaViewProps {
  city: CityLocation;
  locationLoading: boolean;
  onRequestGPS: () => void;
}

interface DeviceOrientationEventWithWebkit extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

interface DeviceOrientationEventConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function normalizeAngle(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

function shortestAngleDiff(target: number, current: number): number {
  let diff = normalizeAngle(target - current);
  if (diff > 180) diff -= 360;
  return diff;
}

function unwrapAngle(currentUnwrapped: number, targetMod360: number): number {
  const delta = shortestAngleDiff(targetMod360, normalizeAngle(currentUnwrapped));
  return currentUnwrapped + delta;
}

function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0;
  if (window.screen?.orientation && typeof window.screen.orientation.angle === 'number') {
    return window.screen.orientation.angle;
  }
  const legacyAngle = (window as unknown as { orientation?: number }).orientation;
  return typeof legacyAngle === 'number' && !Number.isNaN(legacyAngle) ? legacyAngle : 0;
}

function requiresExplicitPermission(): boolean {
  if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
    return false;
  }
  const DOE = DeviceOrientationEvent as unknown as DeviceOrientationEventConstructorWithPermission;
  return typeof DOE.requestPermission === 'function';
}

export const QiblaView: React.FC<QiblaViewProps> = ({
  city,
  locationLoading,
  onRequestGPS,
}) => {
  const qiblaBearing = useMemo(
    () => calculateQiblaBearing(city.lat, city.lng),
    [city.lat, city.lng]
  );
  const distanceKm = useMemo(
    () => Math.round(calculateDistanceToMakkahKm(city.lat, city.lng)),
    [city.lat, city.lng]
  );

  const [heading, setHeading] = useState<number | null>(null);
  const [dialRotation, setDialRotation] = useState<number>(0);
  const [arrowRotation, setArrowRotation] = useState<number>(qiblaBearing);
  const [sensorStatus, setSensorStatus] = useState<
    'idle' | 'listening' | 'active' | 'denied' | 'timeout'
  >('idle');

  const smoothedHeadingRef = useRef<number | null>(null);
  const unwrappedDialRef = useRef<number>(0);
  const unwrappedArrowRef = useRef<number>(qiblaBearing);
  const qiblaBearingRef = useRef<number>(qiblaBearing);
  const alignedRef = useRef<boolean>(false);
  const gotAbsoluteEventRef = useRef<boolean>(false);
  const listenersAttachedRef = useRef<boolean>(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    qiblaBearingRef.current = qiblaBearing;
    const targetArrow =
      smoothedHeadingRef.current !== null
        ? normalizeAngle(qiblaBearing - smoothedHeadingRef.current)
        : qiblaBearing;
    unwrappedArrowRef.current = unwrapAngle(unwrappedArrowRef.current, targetArrow);
    setArrowRotation(unwrappedArrowRef.current);
  }, [qiblaBearing]);

  const clearSensorTimeout = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const applyHeadingReading = useCallback(
    (rawHeading: number) => {
      clearSensorTimeout();

      // Low-pass circular filter to smooth out compass jitter across 359° ↔ 0°
      if (smoothedHeadingRef.current === null) {
        smoothedHeadingRef.current = rawHeading;
      } else {
        const diff = shortestAngleDiff(rawHeading, smoothedHeadingRef.current);
        // Ignore tiny micro-noise < 0.15° to keep arrow steady
        if (Math.abs(diff) < 0.15) {
          setSensorStatus('active');
          return;
        }
        smoothedHeadingRef.current = normalizeAngle(smoothedHeadingRef.current + diff * 0.18);
      }

      const smooth = smoothedHeadingRef.current;
      const targetDial = normalizeAngle(-smooth);
      const targetArrow = normalizeAngle(qiblaBearingRef.current - smooth);

      unwrappedDialRef.current = unwrapAngle(unwrappedDialRef.current, targetDial);
      unwrappedArrowRef.current = unwrapAngle(unwrappedArrowRef.current, targetArrow);

      setHeading(smooth);
      setDialRotation(unwrappedDialRef.current);
      setArrowRotation(unwrappedArrowRef.current);
      setSensorStatus('active');
    },
    [clearSensorTimeout]
  );

  // Android primary listener: deviceorientationabsolute
  const handleAbsoluteOrientation = useCallback(
    (event: DeviceOrientationEvent) => {
      if (typeof event.alpha !== 'number' || Number.isNaN(event.alpha)) return;
      gotAbsoluteEventRef.current = true;
      const screenAngle = getScreenOrientationAngle();
      const rawHeading = normalizeAngle(360 - event.alpha + screenAngle);
      applyHeadingReading(rawHeading);
    },
    [applyHeadingReading]
  );

  // iOS (webkitCompassHeading) & Android fallback (deviceorientation with event.absolute === true)
  const handleOrientation = useCallback(
    (event: DeviceOrientationEvent) => {
      const webkitEvent = event as DeviceOrientationEventWithWebkit;
      const screenAngle = getScreenOrientationAngle();

      // iOS Safari compass reading
      if (
        typeof webkitEvent.webkitCompassHeading === 'number' &&
        !Number.isNaN(webkitEvent.webkitCompassHeading)
      ) {
        const rawHeading = normalizeAngle(webkitEvent.webkitCompassHeading + screenAngle);
        applyHeadingReading(rawHeading);
        return;
      }

      // Skip fallback if deviceorientationabsolute is already delivering absolute headings
      if (gotAbsoluteEventRef.current) return;

      // Android fallback: only accept absolute compass readings
      if (
        event.absolute === true &&
        typeof event.alpha === 'number' &&
        !Number.isNaN(event.alpha)
      ) {
        const rawHeading = normalizeAngle(360 - event.alpha + screenAngle);
        applyHeadingReading(rawHeading);
      }
    },
    [applyHeadingReading]
  );

  const detachListeners = useCallback(() => {
    clearSensorTimeout();
    if (!listenersAttachedRef.current) return;
    window.removeEventListener(
      'deviceorientationabsolute',
      handleAbsoluteOrientation as EventListener,
      true
    );
    window.removeEventListener('deviceorientation', handleOrientation as EventListener, true);
    listenersAttachedRef.current = false;
  }, [clearSensorTimeout, handleAbsoluteOrientation, handleOrientation]);

  const startCompassListening = useCallback(() => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setSensorStatus('timeout');
      return;
    }

    detachListeners();
    gotAbsoluteEventRef.current = false;
    smoothedHeadingRef.current = null;
    setSensorStatus('listening');

    const supportsAbsolute = 'ondeviceorientationabsolute' in window;
    if (supportsAbsolute) {
      window.addEventListener(
        'deviceorientationabsolute',
        handleAbsoluteOrientation as EventListener,
        true
      );
    }
    window.addEventListener('deviceorientation', handleOrientation as EventListener, true);
    listenersAttachedRef.current = true;

    // If no valid compass reading arrives within 3 seconds, inform user gracefully
    timeoutRef.current = setTimeout(() => {
      if (smoothedHeadingRef.current === null) {
        setSensorStatus('timeout');
      }
    }, 3000);
  }, [detachListeners, handleAbsoluteOrientation, handleOrientation]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setSensorStatus('timeout');
      return;
    }

    if (requiresExplicitPermission()) {
      // iOS requires a user tap on "تفعيل البوصلة" to invoke requestPermission()
      setSensorStatus('idle');
      return;
    }

    // Android / non-permission browsers: start listening immediately
    startCompassListening();

    return () => {
      detachListeners();
    };
  }, [startCompassListening, detachListeners]);

  const handleActivateCompass = async () => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setSensorStatus('timeout');
      return;
    }

    const DOE = DeviceOrientationEvent as unknown as DeviceOrientationEventConstructorWithPermission;
    if (typeof DOE.requestPermission === 'function') {
      try {
        const response = await DOE.requestPermission();
        if (response === 'granted') {
          startCompassListening();
        } else {
          setSensorStatus('denied');
        }
      } catch {
        setSensorStatus('denied');
      }
      return;
    }

    startCompassListening();
  };

  const alignmentError =
    heading !== null ? Math.abs(shortestAngleDiff(qiblaBearing, heading)) : null;
  const isAligned = alignmentError !== null && alignmentError <= 5;

  // Gentle haptic vibration when entering Qibla alignment (with hysteresis to prevent buzz spam)
  useEffect(() => {
    if (alignmentError === null) return;
    if (alignmentError <= 5 && !alignedRef.current) {
      alignedRef.current = true;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(45);
      }
    } else if (alignmentError > 9 && alignedRef.current) {
      alignedRef.current = false;
    }
  }, [alignmentError]);

  const ticks = useMemo(() => Array.from({ length: 72 }, (_, i) => i * 5), []);
  const roundedBearingAr = toArabicDigits(Math.round(qiblaBearing));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-4 sm:py-6">
      <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-center space-y-5 lg:space-y-0">
        {/* Compass Dial Column */}
        <section className="lg:col-span-7 flex flex-col items-center justify-center rounded-3xl border border-[#B08D57]/25 bg-[#FDFBF5] dark:bg-[#13201B] p-6 sm:p-8 space-y-5">
          {/* Alignment Status Label (never hue-only!) */}
          <div className="min-h-[36px] flex items-center justify-center text-center">
            {isAligned ? (
              <div className="flex items-center gap-2 text-base sm:text-lg font-bold text-[#15803D] dark:text-[#4ADE80]">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>أنت باتجاه القبلة تمامًا</span>
              </div>
            ) : sensorStatus === 'active' && alignmentError !== null ? (
              <div className="text-sm sm:text-base font-semibold text-[#55645C] dark:text-[#B0BEB6]">
                {shortestAngleDiff(qiblaBearing, heading ?? 0) > 0
                  ? 'أدِر الجوال قليلًا نحو اليمين'
                  : 'أدِر الجوال قليلًا نحو اليسار'}
              </div>
            ) : (
              <div className="text-sm sm:text-base font-semibold text-[#55645C] dark:text-[#B0BEB6]">
                اتجاه القبلة نحو الكعبة المشرفة
              </div>
            )}
          </div>

          {/* Interactive Geometric Compass SVG (Lines, Ticks, Dots Only — ZERO Stars) */}
          <div className="relative flex items-center justify-center w-full max-w-[320px] aspect-square">
            {/* Fixed top reference dot for phone heading */}
            <div
              className={`absolute -top-2 left-1/2 -translate-x-1/2 h-3 w-3 rounded-full transition-colors duration-200 ${
                isAligned
                  ? 'bg-[#15803D] dark:bg-[#4ADE80]'
                  : 'bg-[#B08D57] dark:bg-[#C9A96E]'
              }`}
              aria-hidden="true"
            />

            <svg
              viewBox="0 0 320 320"
              className="w-full h-full select-none"
              role="img"
              aria-label={`بوصلة القبلة بزاوية ${Math.round(qiblaBearing)} درجة`}
            >
              {/* Outer Alignment Ring */}
              <circle
                cx="160"
                cy="160"
                r="148"
                fill="none"
                stroke={isAligned ? '#16A34A' : '#B08D57'}
                strokeOpacity={isAligned ? 0.9 : 0.35}
                strokeWidth={isAligned ? 4 : 2}
                className="transition-colors duration-200"
              />
              <circle
                cx="160"
                cy="160"
                r="136"
                fill="none"
                stroke="currentColor"
                className="text-[#B08D57]/25 dark:text-[#C9A96E]/20"
                strokeWidth="1"
              />

              {/* Rotating Degree Ring & Cardinal Letters */}
              <g
                style={{
                  transform: `rotate(${dialRotation}deg)`,
                  transformOrigin: '160px 160px',
                  transition: 'transform 100ms linear',
                }}
              >
                {ticks.map((deg) => {
                  const isMajor = deg % 90 === 0;
                  const isMedium = deg % 30 === 0 && !isMajor;
                  const innerR = isMajor ? 120 : isMedium ? 126 : 130;
                  const outerR = 135;
                  const rad = ((deg - 90) * Math.PI) / 180;
                  const x1 = 160 + innerR * Math.cos(rad);
                  const y1 = 160 + innerR * Math.sin(rad);
                  const x2 = 160 + outerR * Math.cos(rad);
                  const y2 = 160 + outerR * Math.sin(rad);
                  return (
                    <line
                      key={deg}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={deg === 0 ? '#B08D57' : 'currentColor'}
                      className={
                        deg === 0
                          ? ''
                          : 'text-[#6A7870]/50 dark:text-[#9AA8A0]/45'
                      }
                      strokeWidth={isMajor ? 2.5 : isMedium ? 1.5 : 1}
                      strokeLinecap="round"
                    />
                  );
                })}

                {/* Cardinal Labels: N(ش) E(ق) S(ج) W(غ) */}
                <text
                  x="160"
                  y="56"
                  textAnchor="middle"
                  className="fill-[#B08D57] dark:fill-[#C9A96E] text-[16px] font-bold"
                >
                  ش
                </text>
                <text
                  x="266"
                  y="165"
                  textAnchor="middle"
                  className="fill-[#64726A] dark:fill-[#9AA8A0] text-[14px] font-semibold"
                >
                  ق
                </text>
                <text
                  x="160"
                  y="274"
                  textAnchor="middle"
                  className="fill-[#64726A] dark:fill-[#9AA8A0] text-[14px] font-semibold"
                >
                  ج
                </text>
                <text
                  x="54"
                  y="165"
                  textAnchor="middle"
                  className="fill-[#64726A] dark:fill-[#9AA8A0] text-[14px] font-semibold"
                >
                  غ
                </text>
              </g>

              {/* Inner Subtle Crosshair Lines (pure lines & dots) */}
              <circle
                cx="160"
                cy="160"
                r="82"
                fill="none"
                stroke="currentColor"
                className="text-[#B08D57]/20 dark:text-[#C9A96E]/20"
                strokeWidth="1"
              />
              <line
                x1="160"
                y1="96"
                x2="160"
                y2="224"
                stroke="currentColor"
                className="text-[#B08D57]/15"
                strokeWidth="1"
              />
              <line
                x1="96"
                y1="160"
                x2="224"
                y2="160"
                stroke="currentColor"
                className="text-[#B08D57]/15"
                strokeWidth="1"
              />

              {/* Qibla Directional Arrow + Minimal Kaaba Cube Marker */}
              <g
                style={{
                  transform: `rotate(${arrowRotation}deg)`,
                  transformOrigin: '160px 160px',
                  transition: 'transform 100ms linear',
                }}
              >
                {/* Minimal Kaaba Square Marker at Qibla Rim */}
                <rect
                  x="151"
                  y="24"
                  width="18"
                  height="18"
                  rx="2"
                  fill={isAligned ? '#15803D' : '#143A2E'}
                  stroke="#C9A96E"
                  strokeWidth="1.5"
                />
                <line
                  x1="151"
                  y1="30"
                  x2="169"
                  y2="30"
                  stroke="#C9A96E"
                  strokeWidth="1.8"
                />

                {/* Clean Pointer Shaft & Arrowhead */}
                <line
                  x1="160"
                  y1="160"
                  x2="160"
                  y2="66"
                  stroke={isAligned ? '#16A34A' : '#143A2E'}
                  className={isAligned ? '' : 'dark:stroke-[#C9A96E]'}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <polygon
                  points="160,50 148,74 172,74"
                  fill={isAligned ? '#16A34A' : '#143A2E'}
                  className={isAligned ? '' : 'dark:fill-[#C9A96E]'}
                />
                {/* Tail Counterweight Line & Dot */}
                <line
                  x1="160"
                  y1="160"
                  x2="160"
                  y2="210"
                  stroke={isAligned ? '#16A34A' : '#B08D57'}
                  strokeOpacity="0.55"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle
                  cx="160"
                  cy="214"
                  r="4"
                  fill={isAligned ? '#16A34A' : '#B08D57'}
                />
              </g>

              {/* Center Pivot Dot */}
              <circle
                cx="160"
                cy="160"
                r="9"
                fill={isAligned ? '#16A34A' : '#143A2E'}
                className={isAligned ? '' : 'dark:fill-[#C9A96E]'}
              />
              <circle cx="160" cy="160" r="3.5" fill="#FAF6EE" />
            </svg>
          </div>

          {/* Unified Compass Activation Button for All Devices */}
          {sensorStatus !== 'active' && (
            <button
              type="button"
              onClick={() => void handleActivateCompass()}
              disabled={sensorStatus === 'listening'}
              className="w-full max-w-xs min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-[#143A2E] text-[#FAF6EE] dark:bg-[#C9A96E] dark:text-[#0D1613] px-5 text-base font-bold hover:opacity-95 disabled:opacity-65 transition-opacity cursor-pointer"
            >
              <Compass className="h-5 w-5" />
              <span>{sensorStatus === 'listening' ? 'جارٍ تفعيل البوصلة...' : 'تفعيل البوصلة'}</span>
            </button>
          )}

          {sensorStatus === 'denied' && (
            <p className="text-sm text-center text-amber-800 dark:text-amber-300 max-w-sm leading-relaxed">
              لم يتم منح إذن حساس البوصلة. يمكنك تفعيل «الحركة والاتجاه» من إعدادات المتصفح ثم الضغط
              على «تفعيل البوصلة».
            </p>
          )}

          {sensorStatus === 'timeout' && (
            <p className="text-xs sm:text-sm text-center text-[#5E6D65] dark:text-[#9AA8A0] max-w-sm leading-relaxed">
              لم نتمكن من قراءة البوصلة في جهازك. اتجاه القبلة من موقعك هو {roundedBearingAr} درجة
              من الشمال
            </p>
          )}
        </section>

        {/* Measurements & Calibration Notice Column */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl border border-[#B08D57]/25 bg-[#FDFBF5] dark:bg-[#13201B] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                <MapPin className="h-5 w-5 text-[#B08D57]" />
                <span>
                  {city.nameAr}
                  {city.countryAr ? `، ${city.countryAr}` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={onRequestGPS}
                disabled={locationLoading}
                className="min-h-[44px] flex items-center gap-1.5 rounded-xl border border-[#B08D57]/40 px-3 text-xs sm:text-sm font-semibold text-[#143A2E] dark:text-[#C9A96E] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer whitespace-nowrap"
              >
                <LocateFixed className="h-4 w-4" />
                <span>{locationLoading ? 'جارٍ التحديث...' : 'تحديث الموقع'}</span>
              </button>
            </div>

            <LineDotDivider />

            <div className="grid grid-cols-2 gap-4 text-center">
              <div className="rounded-2xl bg-[#F4EDE0]/80 dark:bg-[#0D1613] p-4 space-y-1">
                <div className="text-xs text-[#64726A] dark:text-[#9AA8A0]">زاوية القبلة</div>
                <div className="text-2xl sm:text-3xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
                  {roundedBearingAr}°
                </div>
                <div className="text-[11px] text-[#7A8780] dark:text-[#8E9C94]">
                  من الشمال الجغرافي
                </div>
              </div>

              <div className="rounded-2xl bg-[#F4EDE0]/80 dark:bg-[#0D1613] p-4 space-y-1">
                <div className="text-xs text-[#64726A] dark:text-[#9AA8A0]">المسافة إلى مكة</div>
                <div className="text-2xl sm:text-3xl font-bold text-[#143A2E] dark:text-[#C9A96E] tabular-nums">
                  {toArabicDigits(distanceKm.toLocaleString('en-US'))}
                </div>
                <div className="text-[11px] text-[#7A8780] dark:text-[#8E9C94]">كيلومتر</div>
              </div>
            </div>

            {heading !== null && (
              <div className="flex items-center justify-between text-sm px-1 text-[#55645C] dark:text-[#A9B7AF]">
                <span>اتجاه الجوال الحالي</span>
                <span className="font-bold text-[#143A2E] dark:text-[#EFEAE0] tabular-nums">
                  {toArabicDigits(Math.round(heading))}°
                </span>
              </div>
            )}

            {/* Required Calibration Warning */}
            <div className="rounded-2xl border border-[#B08D57]/35 bg-[#F4EDE0]/90 dark:bg-[#1A2B24] p-4 flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 shrink-0 text-[#8A6D3B] dark:text-[#C9A96E] mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm sm:text-base font-bold text-[#143A2E] dark:text-[#EFEAE0]">
                  أبعد الجوال عن المعادن والمغناطيس لدقة أفضل
                </p>
                <p className="text-xs leading-relaxed text-[#5E6D65] dark:text-[#A2B0A8]">
                  أمسك الجوال بشكل أفقي مستوٍ، وحرّكه على شكل رقم (٨) في الهواء لمعايرة البوصلة عند
                  الحاجة. تعمل البوصلة وحساب القبلة دون اتصال بالإنترنت.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
