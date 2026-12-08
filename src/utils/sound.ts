import type { CallRingtoneId } from "../types/chat";

export const RINGTONE_IDS: CallRingtoneId[] = [
  "sur_chime",
  "classic_ring",
  "soft_marimba",
  "crystal_bell",
  "gentle_pulse",
];

interface ToneStep {
  freq: number;
  startSec: number;
  durationSec: number;
  type?: OscillatorType;
  gain?: number;
}

const RINGTONE_PATTERNS: Record<CallRingtoneId, ToneStep[]> = {
  sur_chime: [
    { freq: 523.25, startSec: 0.0, durationSec: 0.16, type: "sine", gain: 0.07 },
    { freq: 659.25, startSec: 0.14, durationSec: 0.16, type: "sine", gain: 0.07 },
    { freq: 783.99, startSec: 0.28, durationSec: 0.24, type: "sine", gain: 0.08 },
    { freq: 1046.5, startSec: 0.52, durationSec: 0.34, type: "triangle", gain: 0.06 },
  ],
  classic_ring: [
    { freq: 440, startSec: 0.0, durationSec: 0.12, type: "sine", gain: 0.06 },
    { freq: 480, startSec: 0.0, durationSec: 0.12, type: "sine", gain: 0.05 },
    { freq: 440, startSec: 0.16, durationSec: 0.12, type: "sine", gain: 0.06 },
    { freq: 480, startSec: 0.16, durationSec: 0.12, type: "sine", gain: 0.05 },
    { freq: 440, startSec: 0.44, durationSec: 0.28, type: "sine", gain: 0.06 },
  ],
  soft_marimba: [
    { freq: 392.0, startSec: 0.0, durationSec: 0.12, type: "triangle", gain: 0.08 },
    { freq: 493.88, startSec: 0.12, durationSec: 0.12, type: "triangle", gain: 0.08 },
    { freq: 587.33, startSec: 0.24, durationSec: 0.14, type: "triangle", gain: 0.08 },
    { freq: 783.99, startSec: 0.38, durationSec: 0.24, type: "triangle", gain: 0.07 },
  ],
  crystal_bell: [
    { freq: 880, startSec: 0.0, durationSec: 0.28, type: "sine", gain: 0.06 },
    { freq: 1174.66, startSec: 0.22, durationSec: 0.32, type: "sine", gain: 0.055 },
    { freq: 1318.51, startSec: 0.48, durationSec: 0.42, type: "sine", gain: 0.05 },
  ],
  gentle_pulse: [
    { freq: 587.33, startSec: 0.0, durationSec: 0.22, type: "sine", gain: 0.065 },
    { freq: 587.33, startSec: 0.34, durationSec: 0.22, type: "sine", gain: 0.065 },
    { freq: 659.25, startSec: 0.68, durationSec: 0.32, type: "sine", gain: 0.065 },
  ],
};

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

export function triggerVibration(
  enabled: boolean,
  pattern: number | number[] = 60
): void {
  if (!enabled || typeof navigator === "undefined") return;
  if (typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported or permission-blocked vibration
  }
}

export function playMessageSound(enabled: boolean): void {
  if (!enabled) return;
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.055, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.17);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // Ignore autoplay blocks
  }
}

export function playRingtonePreview(ringtoneId: CallRingtoneId): () => void {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return () => {};

  let stopped = false;
  let ctx: AudioContext | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;

  try {
    ctx = new AudioCtx();
    const steps = RINGTONE_PATTERNS[ringtoneId] || RINGTONE_PATTERNS.sur_chime;
    const baseTime = ctx.currentTime + 0.02;
    let maxEnd = 0;

    for (const step of steps) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = step.type || "sine";
      const t0 = baseTime + step.startSec;
      const t1 = t0 + step.durationSec;
      maxEnd = Math.max(maxEnd, step.startSec + step.durationSec);

      osc.frequency.setValueAtTime(step.freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(step.gain ?? 0.06, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    }

    closeTimer = setTimeout(() => {
      if (!stopped && ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    }, Math.ceil((maxEnd + 0.2) * 1000));
  } catch {
    // Ignore audio context restriction
  }

  return () => {
    stopped = true;
    if (closeTimer) clearTimeout(closeTimer);
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
  };
}

export function startCallRingback(
  ringtoneId: CallRingtoneId,
  callSoundEnabled: boolean,
  vibrationEnabled: boolean
): () => void {
  let stopCurrent = () => {};
  let active = true;

  const playCycle = () => {
    if (!active) return;
    if (callSoundEnabled) {
      stopCurrent();
      stopCurrent = playRingtonePreview(ringtoneId);
    }
    if (vibrationEnabled) {
      triggerVibration(true, [90, 80, 90]);
    }
  };

  playCycle();
  const intervalId = setInterval(playCycle, 2400);

  return () => {
    active = false;
    clearInterval(intervalId);
    stopCurrent();
  };
}
