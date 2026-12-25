import { fadeAtFor } from '../native/adhanNative';
import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { ActiveAdhanAlert } from '../types';
import { FAJR_ADHAN_PATH } from '../services/prayerService';
import { toArabicDigits } from '../utils/arabic';
import { getSharedAdhanAudio } from '../utils/audioUnlock';
import { LineDotDivider, WaqfBrandEmblem } from './Ornaments';

interface AdhanOverlayProps {
  alert: ActiveAdhanAlert | null;
  onDismiss: () => void;
}

export const AdhanOverlay: React.FC<AdhanOverlayProps> = ({ alert, onDismiss }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  useEffect(() => {
    if (!alert) return;

    setNeedsTapToPlay(false);
    setAudioError(null);

    // Only play Adhan audio file when mode is 'adhan' and not a pre-prayer reminder (no beep chime)
    if (alert.mode !== 'adhan' || alert.isPreReminder) {
      return;
    }

    const src =
      alert.audioPath ||
      (alert.prayerKey === 'fajr' ? FAJR_ADHAN_PATH : '/adhan_ali_mulla.mp3');

    const audio = getSharedAdhanAudio();
    audio.pause();
    audio.muted = false;
    audio.volume = 1;
    audio.src = src;
    audio.currentTime = 0;
    audioRef.current = audio;

    const handleError = () => {
      setNeedsTapToPlay(false);
      setAudioError(`تعذّر تشغيل ملف الأذان (${src.replace(/^\//, '')})، تأكد من وجوده في مجلد public.`);
    };

    audio.addEventListener('error', handleError);
    const fadeOn = (() => { try { const v = localStorage.getItem('waqf_adhan_fade_v1'); return v === null ? true : v === '1'; } catch { return true; } })();
    // Full volume through the takbeer and the two shahadas, then a gentle fade to a soft level.
    const handleTime = () => {
      if (!fadeOn || !audio.duration || !isFinite(audio.duration)) return;
      const at = fadeAtFor(src) || audio.duration * 0.3;
      const k = Math.min(1, Math.max(0, (audio.currentTime - at) / (audio.duration - at)));
      audio.volume = 1 - 0.88 * Math.pow(k, 0.6);
    };
    audio.addEventListener('timeupdate', handleTime);

    audio
      .play()
      .then(() => {
        setNeedsTapToPlay(false);
      })
      .catch(() => {
        if (!audio.error) {
          setNeedsTapToPlay(true);
        }
      });

    return () => {
      audio.removeEventListener('error', handleError);
      audio.removeEventListener('timeupdate', handleTime);
      audio.volume = 1;
      audio.pause();
      audio.currentTime = 0;
      audioRef.current = null;
    };
  }, [alert]);

  if (!alert) return null;

  const handleManualPlay = () => {
    if (!audioRef.current) return;
    setAudioError(null);
    void audioRef.current
      .play()
      .then(() => setNeedsTapToPlay(false))
      .catch(() => {
        setAudioError('تعذّر تشغيل ملف الأذان، يرجى التحقق من وجود الملف الصوتي.');
      });
  };

  const handleStop = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    onDismiss();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D261E]/95 backdrop-blur-md p-6 text-[#FAF6EE]"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="adhan-overlay-title"
    >
      <div className="w-full max-w-md rounded-3xl border border-[#C9A96E]/40 bg-[#143A2E] p-8 text-center shadow-2xl space-y-6">
        <div className="flex justify-center">
          <WaqfBrandEmblem size={72} className="text-[#C9A96E]" />
        </div>

        <LineDotDivider />

        <div className="space-y-2">
          {alert.isPreReminder ? (
            <>
              <p className="text-base text-[#D9C7A3]">تذكير قبل الصلاة</p>
              <h2
                id="adhan-overlay-title"
                className="text-2xl sm:text-3xl font-bold leading-snug text-[#FAF6EE]"
              >
                باقي {toArabicDigits(alert.preMinutes ?? 10)} دقائق على صلاة{' '}
                {alert.prayerNameAr}
              </h2>
            </>
          ) : (
            <>
              <p className="text-base text-[#D9C7A3]">
                {alert.muezzinNameAr ? alert.muezzinNameAr : 'تقويم أم القرى'}
              </p>
              <h2
                id="adhan-overlay-title"
                className="text-2xl sm:text-3xl font-bold leading-snug text-[#FAF6EE]"
              >
                حان الآن موعد صلاة {alert.prayerNameAr}
              </h2>
            </>
          )}
        </div>

        {audioError && (
          <p className="rounded-xl border border-[#C9A96E]/35 bg-black/25 px-3.5 py-2.5 text-sm text-[#F4E6C8]">
            {audioError}
          </p>
        )}

        {needsTapToPlay && !alert.isPreReminder && alert.mode === 'adhan' && !audioError && (
          <button
            type="button"
            onClick={handleManualPlay}
            className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-2xl border border-[#C9A96E]/60 bg-[#1B4D3E] px-5 text-base font-bold text-[#FAF6EE] hover:bg-[#225d4b] transition-colors cursor-pointer"
          >
            <Volume2 className="h-5 w-5 text-[#C9A96E]" />
            <span>تشغيل صوت الأذان</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleStop}
          className="w-full min-h-[56px] flex items-center justify-center gap-2.5 rounded-2xl bg-[#C9A96E] px-6 text-lg font-bold text-[#0D1613] hover:bg-[#d6b981] transition-colors cursor-pointer"
        >
          <VolumeX className="h-5 w-5" />
          <span>{alert.isPreReminder || alert.mode !== 'adhan' ? 'إغلاق التنبيه' : 'إيقاف الأذان'}</span>
        </button>
      </div>
    </div>
  );
};
