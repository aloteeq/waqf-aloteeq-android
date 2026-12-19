/**
 * Shared HTMLAudioElement + Web Audio unlocker for automatic Adhan playback.
 * Reusing the exact HTMLAudioElement unlocked during a user tap allows mobile
 * Safari and Chrome to play the Adhan MP3 later when prayer time arrives.
 */

// Valid 44-byte silent 8kHz mono PCM WAV (1 silent sample)
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

let sharedAdhanAudio: HTMLAudioElement | null = null;
let sharedAudioContext: AudioContext | null = null;
let isAudioUnlocked = false;

export function getSharedAdhanAudio(): HTMLAudioElement {
  if (!sharedAdhanAudio) {
    sharedAdhanAudio = new Audio();
    sharedAdhanAudio.preload = 'auto';
  }
  return sharedAdhanAudio;
}

export function isAdhanAudioUnlocked(): boolean {
  return isAudioUnlocked;
}

/**
 * Must be invoked inside a user interaction handler (click/touch).
 * Plays a brief silent sound to unlock browser audio autoplay for this session.
 */
export async function unlockAdhanAudio(): Promise<boolean> {
  let unlocked = false;

  // 1. Unlock reusable HTMLAudioElement
  try {
    const audio = getSharedAdhanAudio();
    const prevMuted = audio.muted;
    const prevVolume = audio.volume;
    audio.muted = true;
    audio.volume = 0;
    audio.src = SILENT_WAV_DATA_URI;
    await audio.play();
    audio.pause();
    audio.currentTime = 0;
    audio.muted = prevMuted;
    audio.volume = prevVolume > 0 ? prevVolume : 1;
    unlocked = true;
  } catch {
    // Fallback to AudioContext unlock below
  }

  // 2. Also unlock Web Audio API AudioContext
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      if (!sharedAudioContext) {
        sharedAudioContext = new AudioCtx();
      }
      if (sharedAudioContext.state === 'suspended') {
        await sharedAudioContext.resume();
      }
      const buffer = sharedAudioContext.createBuffer(1, 1, 22050);
      const source = sharedAudioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(sharedAudioContext.destination);
      source.start(0);
      unlocked = true;
    }
  } catch {
    // Ignore AudioContext restrictions
  }

  if (unlocked) {
    isAudioUnlocked = true;
  }
  return unlocked;
}
