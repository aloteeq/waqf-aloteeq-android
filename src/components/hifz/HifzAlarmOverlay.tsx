import React, { useEffect } from 'react';
import { BellRing, BookCheck, Check } from 'lucide-react';
import type { HifzAlarmAlert } from '../../types';
import { startRepeatingBellChime } from '../../utils/hifzAudio';

interface HifzAlarmOverlayProps {
  alarm: HifzAlarmAlert | null;
  onAcknowledge: () => void;
  onAcknowledgeAndOpenHifz: () => void;
}

/**
 * Persistent in-app recitation alarm screen with repeating bell chime.
 * Does NOT auto-dismiss — remains visible until the user taps «انتبهت».
 */
export const HifzAlarmOverlay: React.FC<HifzAlarmOverlayProps> = ({
  alarm,
  onAcknowledge,
  onAcknowledgeAndOpenHifz,
}) => {
  useEffect(() => {
    if (!alarm) return;
    const stopBell = startRepeatingBellChime();
    return () => {
      stopBell();
    };
  }, [alarm]);

  if (!alarm) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="hifz-alarm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-3xl border border-[#C9A96E]/55 bg-[#143A2E] text-[#FAF6EE] p-6 sm:p-8 text-center space-y-6 shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#C9A96E]/20 text-[#E8CE97]">
          <BellRing className="h-9 w-9" />
        </div>

        <div className="space-y-2">
          <div className="text-xs sm:text-sm font-bold text-[#E8CE97]">
            {alarm.slotLabelAr} · {alarm.timeLabelAr}
          </div>
          <h2
            id="hifz-alarm-title"
            className="text-2xl sm:text-3xl font-bold leading-snug text-[#FAF6EE]"
          >
            {alarm.customHeadline || `حان وقت تسميع وردك يا ${alarm.studentName}`}
          </h2>
          <p className="text-xs sm:text-sm text-[#D5E1DA] leading-relaxed">
            تعاهد محفوظك اليومي بالثبات والمراجعة ليُيسّره الله في صدرك.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={onAcknowledgeAndOpenHifz}
            className="w-full min-h-[54px] flex items-center justify-center gap-2 rounded-2xl bg-[#C9A96E] text-[#0D1613] text-base font-bold hover:opacity-95 transition-opacity cursor-pointer"
          >
            <BookCheck className="h-5 w-5" />
            <span>انتبهت · ابدأ التسميع</span>
          </button>

          <button
            type="button"
            onClick={onAcknowledge}
            className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl border border-[#FAF6EE]/30 text-sm font-bold text-[#FAF6EE] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>انتبهت</span>
          </button>
        </div>
      </div>
    </div>
  );
};
