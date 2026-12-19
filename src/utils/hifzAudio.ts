import type { QuranAyah } from '../types';
import { fetchPageAudioMap } from '../services/quranApi';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Plays a gentle, unmistakable harmonic bell chime inside the app (works 100% offline).
 */
export function playGentleBellChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      { freq: 587.33, start: 0, dur: 0.7, gain: 0.16 }, // D5
      { freq: 880.0, start: 0.14, dur: 0.9, gain: 0.14 }, // A5
      { freq: 1174.66, start: 0.28, dur: 1.1, gain: 0.1 }, // D6
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gainNode.gain.setValueAtTime(0.0001, now + note.start);
      gainNode.gain.exponentialRampToValueAtTime(note.gain, now + note.start + 0.025);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.04);
    }
  } catch {
    // Ignore audio restrictions if browser has not received a gesture yet
  }
}

/**
 * Plays a repeating bell chime every 4.5 seconds until stopped (for in-app review alarms).
 */
export function startRepeatingBellChime(): () => void {
  playGentleBellChime();
  const intervalId = window.setInterval(() => {
    playGentleBellChime();
  }, 4500);

  return () => {
    window.clearInterval(intervalId);
  };
}

export interface SequentialAudioController {
  stop: () => void;
}

/**
 * Plays Sheikh Mishary Al-Afasy recitation sequentially for the provided ayahs
 * using the app's cached IndexedDB / alquran.cloud audio map.
 */
export function playAyahsAlAfasy(
  ayahs: QuranAyah[],
  callbacks: {
    onActiveAyah?: (ayahNumber: number | null) => void;
    onEnded?: () => void;
    onError?: (message: string) => void;
  }
): SequentialAudioController {
  let stopped = false;
  let currentAudio: HTMLAudioElement | null = null;

  const stop = () => {
    stopped = true;
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.src = '';
      currentAudio = null;
    }
    callbacks.onActiveAyah?.(null);
  };

  const run = async () => {
    if (ayahs.length === 0) {
      callbacks.onEnded?.();
      return;
    }

    try {
      const pages = Array.from(new Set(ayahs.map((a) => a.page)));
      const maps = await Promise.all(pages.map((p) => fetchPageAudioMap(p)));
      if (stopped) return;

      const combined: Record<number, string> = {};
      for (const m of maps) {
        Object.assign(combined, m);
      }

      for (const ayah of ayahs) {
        if (stopped) return;
        const url = combined[ayah.number];
        if (!url) continue;

        callbacks.onActiveAyah?.(ayah.number);

        await new Promise<void>((resolve, reject) => {
          if (stopped) {
            resolve();
            return;
          }
          const audio = new Audio(url);
          currentAudio = audio;
          audio.onended = () => resolve();
          audio.onerror = () =>
            reject(new Error('تعذّر تشغيل تلاوة العفاسي، يرجى التحقق من الاتصال بالإنترنت.'));
          audio.play().catch((err) => {
            reject(
              err instanceof Error
                ? new Error('تعذّر تشغيل الصوت تلقائيًا، يرجى الضغط مرة أخرى.')
                : new Error('تعذّر تشغيل التلاوة.')
            );
          });
        });
      }

      if (!stopped) {
        callbacks.onActiveAyah?.(null);
        callbacks.onEnded?.();
      }
    } catch (err) {
      if (!stopped) {
        callbacks.onActiveAyah?.(null);
        callbacks.onError?.(
          err instanceof Error
            ? err.message
            : 'الاستماع للتلاوة يحتاج اتصالًا بالإنترنت.'
        );
      }
    }
  };

  void run();

  return { stop };
}
