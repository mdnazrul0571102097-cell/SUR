import surDefaultNotificationUrl from "../assets/audio/sur_default_notification.mp3";
import surDefaultRingtoneUrl from "../assets/audio/sur_default_ringtone.mp3";
import { getCustomToneUrl, getCustomToneUrlSync } from "./customToneStore";
import type { CallRingtoneId, MessageToneId } from "../types/chat";

export const CALL_RING_TIMEOUT_SEC = 30;

export const RINGTONE_IDS: Array<Exclude<CallRingtoneId, "custom">> = [
  "sur_chime",
  "classic_ring",
  "soft_marimba",
  "crystal_bell",
  "gentle_pulse",
];

export const MESSAGE_TONE_IDS: Array<Exclude<MessageToneId, "custom">> = [
  "sur_note",
  "crystal_drop",
  "soft_bubble",
  "feather_chime",
];

interface ToneStep {
  freq: number;
  startSec: number;
  durationSec: number;
  type?: OscillatorType;
  gain?: number;
  slideToFreq?: number;
}

const RINGTONE_PATTERNS: Record<Exclude<CallRingtoneId, "custom">, ToneStep[]> = {
  // Default SUR Chime uses sur_default_ringtone.mp3; synth pattern is fallback only
  sur_chime: [
    { freq: 698.46, startSec: 0.0, durationSec: 0.24, type: "sine", gain: 0.24 },
    { freq: 880.0, startSec: 0.2, durationSec: 0.28, type: "sine", gain: 0.26 },
    { freq: 1046.5, startSec: 0.44, durationSec: 0.36, type: "sine", gain: 0.24 },
    { freq: 1396.91, startSec: 0.78, durationSec: 0.5, type: "sine", gain: 0.2 },
  ],
  // 2. Classic Ring (soft dual-tone gentle ring)
  classic_ring: [
    { freq: 440, startSec: 0.0, durationSec: 0.18, type: "sine", gain: 0.24 },
    { freq: 493.88, startSec: 0.0, durationSec: 0.18, type: "sine", gain: 0.18 },
    { freq: 440, startSec: 0.24, durationSec: 0.18, type: "sine", gain: 0.24 },
    { freq: 493.88, startSec: 0.24, durationSec: 0.18, type: "sine", gain: 0.18 },
    { freq: 587.33, startSec: 0.58, durationSec: 0.36, type: "sine", gain: 0.22 },
  ],
  // 3. Soft Marimba (warm wood-marimba ascending chord)
  soft_marimba: [
    { freq: 392.0, startSec: 0.0, durationSec: 0.16, type: "triangle", gain: 0.28 },
    { freq: 493.88, startSec: 0.14, durationSec: 0.16, type: "triangle", gain: 0.28 },
    { freq: 587.33, startSec: 0.28, durationSec: 0.2, type: "triangle", gain: 0.3 },
    { freq: 783.99, startSec: 0.46, durationSec: 0.38, type: "sine", gain: 0.26 },
  ],
  // 4. Crystal Bell (silky high bell arpeggio)
  crystal_bell: [
    { freq: 783.99, startSec: 0.0, durationSec: 0.3, type: "sine", gain: 0.22 },
    { freq: 987.77, startSec: 0.22, durationSec: 0.34, type: "sine", gain: 0.22 },
    { freq: 1174.66, startSec: 0.46, durationSec: 0.46, type: "sine", gain: 0.2 },
    { freq: 1567.98, startSec: 0.72, durationSec: 0.5, type: "sine", gain: 0.14 },
  ],
  // 5. Gentle Pulse (calm rhythmic soft wave)
  gentle_pulse: [
    { freq: 523.25, startSec: 0.0, durationSec: 0.26, type: "sine", gain: 0.26 },
    { freq: 659.25, startSec: 0.32, durationSec: 0.26, type: "sine", gain: 0.26 },
    { freq: 587.33, startSec: 0.64, durationSec: 0.36, type: "sine", gain: 0.24 },
  ],
};

const MESSAGE_TONE_PATTERNS: Record<Exclude<MessageToneId, "custom">, ToneStep[]> = {
  // Default SUR Soft Note uses sur_default_notification.mp3; synth is fallback
  sur_note: [
    { freq: 698.46, startSec: 0.0, durationSec: 0.14, type: "sine", gain: 0.24 },
    { freq: 880.0, startSec: 0.1, durationSec: 0.24, type: "sine", gain: 0.24 },
  ],
  // 2. Crystal Drop (single silky water-glass droplet)
  crystal_drop: [
    {
      freq: 783.99,
      slideToFreq: 1046.5,
      startSec: 0.0,
      durationSec: 0.18,
      type: "sine",
      gain: 0.25,
    },
  ],
  // 3. Soft Bubble (warm gentle rounded pop)
  soft_bubble: [
    {
      freq: 523.25,
      slideToFreq: 698.46,
      startSec: 0.0,
      durationSec: 0.15,
      type: "sine",
      gain: 0.26,
    },
  ],
  // 4. Feather Chime (calm airy 2-note chime)
  feather_chime: [
    { freq: 587.33, startSec: 0.0, durationSec: 0.14, type: "sine", gain: 0.22 },
    { freq: 783.99, startSec: 0.12, durationSec: 0.24, type: "sine", gain: 0.22 },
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

function createWarmOutputBus(ctx: AudioContext): AudioNode {
  const lp = typeof ctx.createBiquadFilter === "function" ? ctx.createBiquadFilter() : null;
  if (lp) {
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(2600, ctx.currentTime);
    lp.Q.setValueAtTime(0.6, ctx.currentTime);
  }

  if (typeof ctx.createDynamicsCompressor === "function") {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-16, ctx.currentTime);
    comp.ratio.setValueAtTime(3.5, ctx.currentTime);
    comp.connect(ctx.destination);
    if (lp) {
      lp.connect(comp);
      return lp;
    }
    return comp;
  }

  if (lp) {
    lp.connect(ctx.destination);
    return lp;
  }
  return ctx.destination;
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

function playSynthSteps(
  steps: ToneStep[],
  onEnded?: () => void
): () => void {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    onEnded?.();
    return () => {};
  }

  let stopped = false;
  let ctx: AudioContext | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;

  try {
    ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const output = createWarmOutputBus(ctx);
    const baseTime = ctx.currentTime + 0.025;
    let maxEnd = 0;

    for (const step of steps) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = step.type || "sine";
      const t0 = baseTime + step.startSec;
      const t1 = t0 + step.durationSec;
      maxEnd = Math.max(maxEnd, step.startSec + step.durationSec);

      osc.frequency.setValueAtTime(step.freq, t0);
      if (step.slideToFreq) {
        osc.frequency.exponentialRampToValueAtTime(step.slideToFreq, t0 + step.durationSec * 0.75);
      }
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(step.gain ?? 0.24, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t1);

      osc.connect(gain);
      gain.connect(output);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    }

    closeTimer = setTimeout(() => {
      if (!stopped && ctx && ctx.state !== "closed") {
        ctx.close().catch(() => {});
        ctx = null;
      }
      if (!stopped) onEnded?.();
    }, Math.ceil((maxEnd + 0.18) * 1000));
  } catch {
    if (!stopped) onEnded?.();
  }

  return () => {
    stopped = true;
    if (closeTimer) clearTimeout(closeTimer);
    if (ctx) {
      if (ctx.state !== "closed") {
        ctx.close().catch(() => {});
      }
      ctx = null;
    }
  };
}

function playAudioUrl(
  src: string,
  volume: number,
  onEnded?: () => void,
  onFallback?: () => (() => void),
  maxDurationMs?: number
): () => void {
  if (typeof Audio === "undefined") {
    return onFallback ? onFallback() : () => {};
  }

  let stopped = false;
  let fallbackStop: (() => void) | null = null;
  let capTimer: ReturnType<typeof setTimeout> | null = null;
  const audio = new Audio(src);
  audio.volume = volume;
  audio.preload = "auto";

  const finish = () => {
    if (stopped) return;
    stopped = true;
    if (capTimer) clearTimeout(capTimer);
    onEnded?.();
  };

  const triggerFallback = () => {
    if (stopped) return;
    if (onFallback) {
      fallbackStop = onFallback();
    } else {
      finish();
    }
  };

  audio.onended = finish;
  audio.onerror = triggerFallback;
  audio.play().catch(triggerFallback);

  if (maxDurationMs && maxDurationMs > 0) {
    capTimer = setTimeout(() => {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore
      }
      finish();
    }, maxDurationMs);
  }

  return () => {
    stopped = true;
    if (capTimer) clearTimeout(capTimer);
    audio.onended = null;
    audio.onerror = null;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    if (fallbackStop) {
      fallbackStop();
      fallbackStop = null;
    }
  };
}

export function playMessageSound(
  enabled: boolean,
  messageTone: MessageToneId = "sur_note",
  onEnded?: () => void
): () => void {
  if (!enabled) {
    onEnded?.();
    return () => {};
  }

  if (messageTone === "custom") {
    let cancelled = false;
    let activeStop: (() => void) | null = null;
    const syncUrl = getCustomToneUrlSync("message");
    if (syncUrl) {
      return playAudioUrl(
        syncUrl,
        0.85,
        onEnded,
        () => playAudioUrl(surDefaultNotificationUrl, 0.85, onEnded, () => playSynthSteps(MESSAGE_TONE_PATTERNS.sur_note, onEnded)),
        5000
      );
    }
    void getCustomToneUrl("message").then((asyncUrl) => {
      if (cancelled) return;
      if (asyncUrl) {
        activeStop = playAudioUrl(
          asyncUrl,
          0.85,
          onEnded,
          () => playAudioUrl(surDefaultNotificationUrl, 0.85, onEnded, () => playSynthSteps(MESSAGE_TONE_PATTERNS.sur_note, onEnded)),
          5000
        );
      } else {
        activeStop = playAudioUrl(
          surDefaultNotificationUrl,
          0.85,
          onEnded,
          () => playSynthSteps(MESSAGE_TONE_PATTERNS.sur_note, onEnded)
        );
      }
    });
    return () => {
      cancelled = true;
      activeStop?.();
    };
  }

  if (messageTone === "sur_note") {
    return playAudioUrl(
      surDefaultNotificationUrl,
      0.85,
      onEnded,
      () => playSynthSteps(MESSAGE_TONE_PATTERNS.sur_note, onEnded)
    );
  }

  const steps = MESSAGE_TONE_PATTERNS[messageTone] || MESSAGE_TONE_PATTERNS.sur_note;
  return playSynthSteps(steps, onEnded);
}

export function playRingtonePreview(
  ringtoneId: CallRingtoneId,
  onEnded?: () => void
): () => void {
  if (ringtoneId === "custom") {
    let cancelled = false;
    let activeStop: (() => void) | null = null;
    const syncUrl = getCustomToneUrlSync("call");
    if (syncUrl) {
      return playAudioUrl(
        syncUrl,
        0.85,
        onEnded,
        () => playAudioUrl(surDefaultRingtoneUrl, 0.85, onEnded, () => playSynthSteps(RINGTONE_PATTERNS.sur_chime, onEnded)),
        8000
      );
    }
    void getCustomToneUrl("call").then((asyncUrl) => {
      if (cancelled) return;
      if (asyncUrl) {
        activeStop = playAudioUrl(
          asyncUrl,
          0.85,
          onEnded,
          () => playAudioUrl(surDefaultRingtoneUrl, 0.85, onEnded, () => playSynthSteps(RINGTONE_PATTERNS.sur_chime, onEnded)),
          8000
        );
      } else {
        activeStop = playAudioUrl(
          surDefaultRingtoneUrl,
          0.85,
          onEnded,
          () => playSynthSteps(RINGTONE_PATTERNS.sur_chime, onEnded)
        );
      }
    });
    return () => {
      cancelled = true;
      activeStop?.();
    };
  }

  if (ringtoneId === "sur_chime") {
    return playAudioUrl(
      surDefaultRingtoneUrl,
      0.85,
      onEnded,
      () => playSynthSteps(RINGTONE_PATTERNS.sur_chime, onEnded)
    );
  }

  const steps = RINGTONE_PATTERNS[ringtoneId] || RINGTONE_PATTERNS.sur_chime;
  return playSynthSteps(steps, onEnded);
}

/**
 * Plays international ringing cadence with gentle breathing pauses between rings:
 * - Default soft SUR tone (~4.3s melody + ~1.7s pause = 6s international cycle)
 * - Short chime ringtones (~1.0s melody + ~2.0s pause = 3s international cycle)
 * Caller stops cleanly at CALL_RING_TIMEOUT_SEC (30 seconds).
 */
export function startCallRingback(
  ringtoneId: CallRingtoneId,
  callSoundEnabled: boolean,
  vibrationEnabled: boolean
): () => void {
  let stopCurrent = () => {};
  let pauseTimer: ReturnType<typeof setTimeout> | null = null;
  let active = true;

  const pauseBetweenRingsMs =
    ringtoneId === "sur_chime" || ringtoneId === "custom" ? 1700 : 2000;

  const scheduleNextCycle = () => {
    if (!active) return;
    pauseTimer = setTimeout(() => {
      playCycle();
    }, pauseBetweenRingsMs);
  };

  const playCycle = () => {
    if (!active) return;
    if (vibrationEnabled) {
      triggerVibration(true, [110, 140, 110]);
    }
    if (callSoundEnabled) {
      stopCurrent();
      stopCurrent = playRingtonePreview(ringtoneId, () => {
        if (active) scheduleNextCycle();
      });
    } else {
      pauseTimer = setTimeout(() => {
        playCycle();
      }, 2500);
    }
  };

  playCycle();

  return () => {
    active = false;
    if (pauseTimer) clearTimeout(pauseTimer);
    stopCurrent();
  };
}
