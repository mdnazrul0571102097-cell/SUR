import surDefaultNotificationUrl from "../assets/audio/sur_default_notification.mp3";
import surNotifCrispSnapUrl from "../assets/audio/sur_notif_crisp_snap.mp3";
import surDefaultRingtoneUrl from "../assets/audio/sur_default_ringtone.mp3";
import surSoftMarimbaUrl from "../assets/audio/sur_soft_marimba.mp3";
import surCrystalBellUrl from "../assets/audio/sur_crystal_bell.mp3";
import surClassicRingUrl from "../assets/audio/sur_classic_ring.mp3";
import surGentlePulseUrl from "../assets/audio/sur_gentle_pulse.mp3";
import { getCustomToneUrl, getCustomToneUrlSync } from "./customToneStore";
import type { CallRingtoneId, MessageToneId } from "../types/chat";

export const CALL_RING_TIMEOUT_SEC = 30;

export const RINGTONE_IDS: Array<Exclude<CallRingtoneId, "custom">> = [
  "sur_chime",
  "soft_marimba",
  "crystal_bell",
  "classic_ring",
  "gentle_pulse",
];

const BUILTIN_RINGTONE_URLS: Record<Exclude<CallRingtoneId, "custom">, string> = {
  sur_chime: surDefaultRingtoneUrl,
  soft_marimba: surSoftMarimbaUrl,
  crystal_bell: surCrystalBellUrl,
  classic_ring: surClassicRingUrl,
  gentle_pulse: surGentlePulseUrl,
};

export const MESSAGE_TONE_IDS: Array<Exclude<MessageToneId, "custom">> = [
  "sur_note",
  "crystal_drop",
  "feather_chime",
  "crisp_snap",
];

interface ToneStep {
  freq: number;
  startSec: number;
  durationSec: number;
  type?: OscillatorType;
  gain?: number;
  slideToFreq?: number;
}

function buildSoftMarimba12SecSteps(): ToneStep[] {
  const loopDuration = 4.0;
  const loopCount = 3;
  const steps: ToneStep[] = [];

  for (let loop = 0; loop < loopCount; loop++) {
    const b = loop * loopDuration;
    // Measure 1: Ascending C-major motif
    steps.push(
      { freq: 261.63, startSec: b + 0.00, durationSec: 0.22, type: "triangle", gain: 0.55 },
      { freq: 523.25, startSec: b + 0.00, durationSec: 0.18, type: "sine", gain: 0.25 },
      { freq: 329.63, startSec: b + 0.24, durationSec: 0.20, type: "triangle", gain: 0.52 },
      { freq: 392.00, startSec: b + 0.48, durationSec: 0.22, type: "triangle", gain: 0.54 },
      { freq: 523.25, startSec: b + 0.72, durationSec: 0.25, type: "triangle", gain: 0.56 }
    );
    // Measure 2: Playful descent
    steps.push(
      { freq: 440.00, startSec: b + 1.00, durationSec: 0.22, type: "triangle", gain: 0.54 },
      { freq: 392.00, startSec: b + 1.24, durationSec: 0.20, type: "triangle", gain: 0.52 },
      { freq: 329.63, startSec: b + 1.48, durationSec: 0.20, type: "triangle", gain: 0.50 },
      { freq: 293.66, startSec: b + 1.72, durationSec: 0.25, type: "triangle", gain: 0.52 }
    );
    // Measure 3: Rhythmic bounce
    steps.push(
      { freq: 329.63, startSec: b + 2.00, durationSec: 0.22, type: "triangle", gain: 0.52 },
      { freq: 392.00, startSec: b + 2.24, durationSec: 0.22, type: "triangle", gain: 0.54 },
      { freq: 440.00, startSec: b + 2.48, durationSec: 0.24, type: "triangle", gain: 0.56 },
      { freq: 523.25, startSec: b + 2.72, durationSec: 0.26, type: "triangle", gain: 0.58 }
    );
    // Measure 4: Harmonious resolution
    steps.push(
      { freq: 587.33, startSec: b + 3.00, durationSec: 0.22, type: "triangle", gain: 0.56 },
      { freq: 659.25, startSec: b + 3.24, durationSec: 0.24, type: "triangle", gain: 0.58 },
      { freq: 523.25, startSec: b + 3.48, durationSec: 0.46, type: "triangle", gain: 0.60 },
      { freq: 392.00, startSec: b + 3.48, durationSec: 0.46, type: "sine", gain: 0.42 }
    );
  }

  return steps;
}

const RINGTONE_PATTERNS: Record<Exclude<CallRingtoneId, "custom">, ToneStep[]> = {
  // 1. SUR Chime (Default - soothing #1): plays sur_default_ringtone.mp3; synth pattern is acoustic fallback
  sur_chime: [
    { freq: 698.46, startSec: 0.0, durationSec: 0.24, type: "sine", gain: 0.24 },
    { freq: 880.0, startSec: 0.2, durationSec: 0.28, type: "sine", gain: 0.26 },
    { freq: 1046.5, startSec: 0.44, durationSec: 0.36, type: "sine", gain: 0.24 },
    { freq: 1396.91, startSec: 0.78, durationSec: 0.5, type: "sine", gain: 0.2 },
  ],
  // 2. Soft Marimba: 4-second loud melodic marimba phrase, looped 3 times = 12 seconds total
  soft_marimba: buildSoftMarimba12SecSteps(),
  // 3. Crystal Bell (Soothing #3): Cascading shimmering crystalline celesta chime phrase (~3.25s)
  crystal_bell: [
    // Phrase 1: Ascending crystalline chime
    { freq: 659.25, startSec: 0.0, durationSec: 0.35, type: "sine", gain: 0.22 },
    { freq: 830.61, startSec: 0.18, durationSec: 0.35, type: "sine", gain: 0.20 },
    { freq: 987.77, startSec: 0.36, durationSec: 0.38, type: "sine", gain: 0.22 },
    { freq: 1318.51, startSec: 0.56, durationSec: 0.45, type: "sine", gain: 0.24 },
    // Phrase 2: Gentle descending shimmer
    { freq: 1244.51, startSec: 0.92, durationSec: 0.32, type: "sine", gain: 0.20 },
    { freq: 987.77, startSec: 1.12, durationSec: 0.32, type: "sine", gain: 0.20 },
    { freq: 830.61, startSec: 1.32, durationSec: 0.35, type: "sine", gain: 0.22 },
    { freq: 739.99, startSec: 1.52, durationSec: 0.35, type: "sine", gain: 0.20 },
    // Phrase 3: Flowering chime resolution
    { freq: 880.0, startSec: 1.82, durationSec: 0.32, type: "sine", gain: 0.22 },
    { freq: 1108.73, startSec: 2.02, durationSec: 0.35, type: "sine", gain: 0.24 },
    { freq: 987.77, startSec: 2.24, durationSec: 0.38, type: "sine", gain: 0.22 },
    { freq: 830.61, startSec: 2.48, durationSec: 0.42, type: "sine", gain: 0.20 },
    { freq: 659.25, startSec: 2.72, durationSec: 0.55, type: "sine", gain: 0.26 },
    { freq: 329.63, startSec: 2.72, durationSec: 0.55, type: "sine", gain: 0.18 },
  ],
  // 4. SUR Classic (Crisp / Rhythm #1): Clean, unmistakable telephone bell cadence with dual-burst trill (~2.85s)
  classic_ring: [
    // Burst 1: Dual-frequency telephone trill
    { freq: 440.0, startSec: 0.0, durationSec: 0.16, type: "sine", gain: 0.28 },
    { freq: 480.0, startSec: 0.0, durationSec: 0.16, type: "sine", gain: 0.24 },
    { freq: 440.0, startSec: 0.20, durationSec: 0.16, type: "sine", gain: 0.28 },
    { freq: 480.0, startSec: 0.20, durationSec: 0.16, type: "sine", gain: 0.24 },
    { freq: 440.0, startSec: 0.40, durationSec: 0.28, type: "sine", gain: 0.30 },
    { freq: 480.0, startSec: 0.40, durationSec: 0.28, type: "sine", gain: 0.26 },
    { freq: 659.25, startSec: 0.40, durationSec: 0.28, type: "sine", gain: 0.15 },
    // Burst 2: Harmonic answering cadence
    { freq: 440.0, startSec: 1.08, durationSec: 0.16, type: "sine", gain: 0.28 },
    { freq: 480.0, startSec: 1.08, durationSec: 0.16, type: "sine", gain: 0.24 },
    { freq: 440.0, startSec: 1.28, durationSec: 0.16, type: "sine", gain: 0.28 },
    { freq: 480.0, startSec: 1.28, durationSec: 0.16, type: "sine", gain: 0.24 },
    { freq: 440.0, startSec: 1.48, durationSec: 0.32, type: "sine", gain: 0.30 },
    { freq: 523.25, startSec: 1.48, durationSec: 0.32, type: "sine", gain: 0.26 },
    // Flourish finale
    { freq: 587.33, startSec: 1.95, durationSec: 0.18, type: "sine", gain: 0.26 },
    { freq: 440.0, startSec: 1.95, durationSec: 0.18, type: "sine", gain: 0.22 },
    { freq: 659.25, startSec: 2.18, durationSec: 0.18, type: "sine", gain: 0.28 },
    { freq: 523.25, startSec: 2.18, durationSec: 0.18, type: "sine", gain: 0.24 },
    { freq: 880.0, startSec: 2.40, durationSec: 0.45, type: "sine", gain: 0.26 },
    { freq: 440.0, startSec: 2.40, durationSec: 0.45, type: "sine", gain: 0.20 },
  ],
  // 5. SUR Pulse (Crisp / Rhythm #2): Upbeat syncopated electro-acoustic pulse ringtone (~3.0s)
  gentle_pulse: [
    // Beat 1: Rhythmic opening
    { freq: 587.33, startSec: 0.0, durationSec: 0.15, type: "triangle", gain: 0.28 },
    { freq: 293.66, startSec: 0.0, durationSec: 0.15, type: "sine", gain: 0.22 },
    { freq: 880.0, startSec: 0.16, durationSec: 0.14, type: "triangle", gain: 0.26 },
    { freq: 739.99, startSec: 0.32, durationSec: 0.16, type: "triangle", gain: 0.28 },
    { freq: 587.33, startSec: 0.50, durationSec: 0.15, type: "triangle", gain: 0.26 },
    // Beat 2: Syncopated lift
    { freq: 783.99, startSec: 0.70, durationSec: 0.15, type: "triangle", gain: 0.28 },
    { freq: 880.0, startSec: 0.86, durationSec: 0.18, type: "triangle", gain: 0.30 },
    { freq: 987.77, startSec: 1.08, durationSec: 0.22, type: "triangle", gain: 0.28 },
    // Beat 3: Answering groove
    { freq: 587.33, startSec: 1.40, durationSec: 0.15, type: "triangle", gain: 0.28 },
    { freq: 293.66, startSec: 1.40, durationSec: 0.15, type: "sine", gain: 0.22 },
    { freq: 880.0, startSec: 1.56, durationSec: 0.14, type: "triangle", gain: 0.26 },
    { freq: 987.77, startSec: 1.72, durationSec: 0.16, type: "triangle", gain: 0.28 },
    { freq: 880.0, startSec: 1.90, durationSec: 0.15, type: "triangle", gain: 0.26 },
    // Climax & ring-out
    { freq: 739.99, startSec: 2.12, durationSec: 0.18, type: "triangle", gain: 0.28 },
    { freq: 659.25, startSec: 2.32, durationSec: 0.20, type: "triangle", gain: 0.26 },
    { freq: 587.33, startSec: 2.54, durationSec: 0.45, type: "triangle", gain: 0.30 },
    { freq: 440.0, startSec: 2.54, durationSec: 0.45, type: "sine", gain: 0.22 },
  ],
};

const MESSAGE_TONE_PATTERNS: Record<Exclude<MessageToneId, "custom">, ToneStep[]> = {
  // 1. SUR Soft Note (Default - soothing #1): uses sur_default_notification.mp3; synth is fallback (~0.34s)
  sur_note: [
    { freq: 698.46, startSec: 0.0, durationSec: 0.14, type: "sine", gain: 0.24 },
    { freq: 880.0, startSec: 0.1, durationSec: 0.24, type: "sine", gain: 0.24 },
  ],
  // 2. Crystal Drop (Soothing #2): Gentle water-glass droplet slide (~0.24s)
  crystal_drop: [
    {
      freq: 783.99,
      slideToFreq: 1046.5,
      startSec: 0.0,
      durationSec: 0.20,
      type: "sine",
      gain: 0.26,
    },
  ],
  // 3. Feather Chime (Soothing #3): Airy two-tone wind chime (~0.38s)
  feather_chime: [
    { freq: 587.33, startSec: 0.0, durationSec: 0.15, type: "sine", gain: 0.22 },
    { freq: 783.99, startSec: 0.12, durationSec: 0.26, type: "sine", gain: 0.24 },
  ],
  // 4. Crisp Snap (Crisp #1): Snappy high-frequency double tap chime (~0.24s)
  crisp_snap: [
    { freq: 987.77, startSec: 0.0, durationSec: 0.08, type: "triangle", gain: 0.30 },
    { freq: 1318.51, startSec: 0.09, durationSec: 0.15, type: "sine", gain: 0.32 },
  ],
  // Backward compatibility: Soft Bubble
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

const activeSoundStoppers = new Set<() => void>();
let sharedAudioCtx: AudioContext | null = null;
let audioUnlockInstalled = false;

function getSharedAudioContext(): AudioContext | null {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio on the first user touch/click anywhere in the app so incoming
 * call ringtones & message alerts play reliably without browser autoplay blocks.
 */
export function installAudioAutoplayUnlock(): void {
  if (audioUnlockInstalled || typeof window === "undefined") return;
  audioUnlockInstalled = true;

  const opts: AddEventListenerOptions = { capture: true, passive: true };
  const unlock = () => {
    const ctx = getSharedAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    if (ctx && ctx.state === "running") {
      window.removeEventListener("pointerdown", unlock, opts);
      window.removeEventListener("touchstart", unlock, opts);
      window.removeEventListener("keydown", unlock, true);
    }
  };

  window.addEventListener("pointerdown", unlock, opts);
  window.addEventListener("touchstart", unlock, opts);
  window.addEventListener("keydown", unlock, true);
}

function getNativeRingtonePlugin(): {
  startIncomingRingtone?: (opts?: { sound?: boolean; vibrate?: boolean; callId?: string }) => Promise<void> | void;
  stopIncomingRingtone?: () => Promise<void> | void;
  startOutgoingRingback?: () => Promise<void> | void;
  stopOutgoingRingback?: () => Promise<void> | void;
} | null {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            SurBack?: {
              startIncomingRingtone?: (opts?: { sound?: boolean; vibrate?: boolean; callId?: string }) => Promise<void> | void;
              stopIncomingRingtone?: () => Promise<void> | void;
              startOutgoingRingback?: () => Promise<void> | void;
              stopOutgoingRingback?: () => Promise<void> | void;
            };
          };
        };
      }
    ).Capacitor;
    return cap?.Plugins?.SurBack ?? null;
  } catch {
    return null;
  }
}

function registerSoundStopper(stop: () => void): () => void {
  let released = false;
  const wrapped = () => {
    if (released) return;
    released = true;
    activeSoundStoppers.delete(wrapped);
    try {
      stop();
    } catch {
      // Ignore audio cleanup errors
    }
  };
  activeSoundStoppers.add(wrapped);
  return wrapped;
}

export function stopAllAppSounds(): void {
  for (const stop of Array.from(activeSoundStoppers)) {
    stop();
  }
  activeSoundStoppers.clear();
  try {
    const native = getNativeRingtonePlugin();
    void native?.stopIncomingRingtone?.();
    void native?.stopOutgoingRingback?.();
  } catch {
    // Ignore native ringtone stop errors
  }
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(0);
    }
  } catch {
    // Ignore vibration cancel errors
  }
  try {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore speechSynthesis errors
  }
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
  const ctx = getSharedAudioContext();
  if (!ctx) {
    onEnded?.();
    return () => {};
  }

  let stopped = false;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;
  let unregister: () => void = () => {};
  const activeOscs: OscillatorNode[] = [];

  try {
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
      activeOscs.push(osc);
    }

    closeTimer = setTimeout(() => {
      unregister();
      if (!stopped) onEnded?.();
    }, Math.ceil((maxEnd + 0.18) * 1000));
  } catch {
    if (!stopped) onEnded?.();
  }

  const stop = () => {
    stopped = true;
    if (closeTimer) clearTimeout(closeTimer);
    for (const osc of activeOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore already-stopped oscillators
      }
    }
    activeOscs.length = 0;
  };
  unregister = registerSoundStopper(stop);
  return unregister;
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

  let unregister: () => void = () => {};

  const finish = () => {
    if (stopped) return;
    stopped = true;
    if (capTimer) clearTimeout(capTimer);
    unregister();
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

  const stop = () => {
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
  unregister = registerSoundStopper(stop);
  return unregister;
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
      0.9,
      onEnded,
      () => playSynthSteps(MESSAGE_TONE_PATTERNS.sur_note, onEnded)
    );
  }

  if (messageTone === "crisp_snap") {
    return playAudioUrl(
      surNotifCrispSnapUrl,
      0.95,
      onEnded,
      () => playSynthSteps(MESSAGE_TONE_PATTERNS.crisp_snap, onEnded)
    );
  }

  const steps = MESSAGE_TONE_PATTERNS[messageTone];
  if (!steps) {
    return playAudioUrl(
      surDefaultNotificationUrl,
      0.9,
      onEnded,
      () => playSynthSteps(MESSAGE_TONE_PATTERNS.sur_note, onEnded)
    );
  }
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

  const audioUrl = BUILTIN_RINGTONE_URLS[ringtoneId] || surDefaultRingtoneUrl;
  const fallbackSteps = RINGTONE_PATTERNS[ringtoneId] || RINGTONE_PATTERNS.sur_chime;
  return playAudioUrl(audioUrl, 0.85, onEnded, () =>
    playSynthSteps(fallbackSteps, onEnded)
  );
}

let cachedDialToneWavUrl: string | null = null;

function getOutgoingDialToneWavUrl(): string | null {
  if (cachedDialToneWavUrl) return cachedDialToneWavUrl;
  if (typeof Blob === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return null;
  }
  try {
    const sampleRate = 16000;
    const toneSec = 1.4;
    const silenceSec = 2.4;
    const toneSamples = Math.floor(sampleRate * toneSec);
    const totalSamples = Math.floor(sampleRate * (toneSec + silenceSec));
    const fadeSamples = Math.max(1, Math.floor(sampleRate * 0.025));
    const dataByteLength = totalSamples * 2;
    const buffer = new ArrayBuffer(44 + dataByteLength);
    const view = new DataView(buffer);

    const writeAscii = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeAscii(0, "RIFF");
    view.setUint32(4, 36 + dataByteLength, true);
    writeAscii(8, "WAVE");
    writeAscii(12, "fmt ");
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // Byte rate
    view.setUint16(32, 2, true); // Block align
    view.setUint16(34, 16, true); // Bits per sample
    writeAscii(36, "data");
    view.setUint32(40, dataByteLength, true);

    const twoPiF1 = (2 * Math.PI * 440) / sampleRate;
    const twoPiF2 = (2 * Math.PI * 480) / sampleRate;
    for (let i = 0; i < toneSamples; i++) {
      let env = 1;
      if (i < fadeSamples) {
        env = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
      } else if (i >= toneSamples - fadeSamples) {
        const rem = toneSamples - 1 - i;
        env = 0.5 * (1 - Math.cos((Math.PI * rem) / fadeSamples));
      }
      const sample = (Math.sin(twoPiF1 * i) * 0.5 + Math.sin(twoPiF2 * i) * 0.5) * 0.32 * env;
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
    }

    const blob = new Blob([buffer], { type: "audio/wav" });
    cachedDialToneWavUrl = URL.createObjectURL(blob);
    return cachedDialToneWavUrl;
  } catch {
    return null;
  }
}

/**
 * Plays a soft, classic outgoing telephone dial/ringback tone ("tuuut... tuuut...")
 * ONLY on the caller's device while waiting for the receiver to answer (never plays the musical ringtone
 * and never vibrates the caller's phone).
 * Uses an in-memory looping PCM WAV <audio> element (with Web Audio fallback) so it routes
 * cleanly through Chromium's single audio mixer without spawning a competing native AudioTrack.
 */
export function startOutgoingDialTone(callSoundEnabled: boolean): () => void {
  if (!callSoundEnabled) return () => {};
  let stopCurrent = () => {};
  let pauseTimer: ReturnType<typeof setTimeout> | null = null;
  let active = true;
  let webFallbackStarted = false;
  let usedNativeDialTone = false;
  let dialAudio: HTMLAudioElement | null = null;

  const dialPulse: ToneStep[] = [
    { freq: 440, startSec: 0.0, durationSec: 1.4, type: "sine", gain: 0.28 },
    { freq: 480, startSec: 0.0, durationSec: 1.4, type: "sine", gain: 0.24 },
  ];

  const playCycle = () => {
    if (!active) return;
    stopCurrent();
    stopCurrent = playSynthSteps(dialPulse, () => {
      if (!active) return;
      pauseTimer = setTimeout(() => {
        playCycle();
      }, 2400);
    });
  };

  const startWebFallback = () => {
    if (!active || webFallbackStarted) return;
    webFallbackStarted = true;
    const wavUrl = getOutgoingDialToneWavUrl();
    if (wavUrl && typeof Audio !== "undefined") {
      try {
        const audio = new Audio(wavUrl);
        audio.loop = true;
        audio.volume = 0.35;
        audio.preload = "auto";
        dialAudio = audio;
        audio.onerror = () => {
          if (!active) return;
          audio.onerror = null;
          playCycle();
        };
        audio.play().catch(() => {
          if (!active) return;
          playCycle();
        });
        return;
      } catch {
        // Fallback to Web Audio oscillator
      }
    }
    playCycle();
  };

  const nativePlugin = getNativeRingtonePlugin();
  if (nativePlugin?.startOutgoingRingback) {
    usedNativeDialTone = true;
    void Promise.resolve(nativePlugin.startOutgoingRingback()).catch(() => {
      if (!active) return;
      usedNativeDialTone = false;
      startWebFallback();
    });
  } else {
    startWebFallback();
  }

  return registerSoundStopper(() => {
    active = false;
    if (pauseTimer) clearTimeout(pauseTimer);
    if (dialAudio) {
      dialAudio.onerror = null;
      try {
        dialAudio.pause();
        dialAudio.currentTime = 0;
      } catch {
        // Ignore cleanup errors
      }
      dialAudio = null;
    }
    stopCurrent();
    if (usedNativeDialTone) {
      try {
        void nativePlugin?.stopOutgoingRingback?.();
      } catch {
        // Ignore
      }
    }
  });
}

function playLoopingAudioUrl(
  src: string,
  volume: number,
  onFallback: () => () => void
): () => void {
  if (typeof Audio === "undefined") {
    return onFallback();
  }

  let stopped = false;
  let fallbackStop: (() => void) | null = null;
  const audio = new Audio(src);
  audio.volume = volume;
  audio.loop = true;
  audio.preload = "auto";

  const triggerFallback = () => {
    if (stopped || fallbackStop) return;
    audio.onerror = null;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    fallbackStop = onFallback();
  };

  audio.onerror = triggerFallback;
  audio.play().catch(triggerFallback);

  return registerSoundStopper(() => {
    stopped = true;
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
  });
}

/**
 * Plays the receiver's chosen SUR incoming call ringtone + vibration on the
 * callee's device while an incoming call is ringing.
 * Loops the ringtone naturally with ZERO artificial pause until 30s timeout or accept/decline.
 */
export function startCallRingback(
  ringtoneId: CallRingtoneId,
  callSoundEnabled: boolean,
  vibrationEnabled: boolean,
  callId?: string
): () => void {
  let stopCurrent = () => {};
  let vibrationTimer: ReturnType<typeof setInterval> | null = null;
  let active = true;
  let usedNativeBackup = false;

  const stopVibrationLoop = () => {
    if (vibrationTimer) {
      clearInterval(vibrationTimer);
      vibrationTimer = null;
    }
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(0);
      }
    } catch {
      // Ignore
    }
  };

  const startWebVibrationLoop = () => {
    if (!vibrationEnabled || vibrationTimer) return;
    triggerVibration(true, [420, 280, 420]);
    vibrationTimer = setInterval(() => {
      if (!active) return;
      triggerVibration(true, [420, 280, 420]);
    }, 2020);
  };

  const startSynthLoop = (id: Exclude<CallRingtoneId, "custom">) => {
    if (!active) return;
    const steps = RINGTONE_PATTERNS[id] || RINGTONE_PATTERNS.sur_chime;
    const loopOnce = () => {
      if (!active) return;
      stopCurrent();
      stopCurrent = playSynthSteps(steps, () => {
        if (active) loopOnce();
      });
    };
    loopOnce();
    return () => {
      stopCurrent();
    };
  };

  const startContinuousRingtone = () => {
    if (!active || !callSoundEnabled) return;
    const builtinId: Exclude<CallRingtoneId, "custom"> =
      ringtoneId === "custom" ? "sur_chime" : ringtoneId;
    const builtinUrl = BUILTIN_RINGTONE_URLS[builtinId] || surDefaultRingtoneUrl;

    if (ringtoneId === "custom") {
      const syncUrl = getCustomToneUrlSync("call");
      if (syncUrl) {
        stopCurrent = playLoopingAudioUrl(syncUrl, 0.9, () =>
          playLoopingAudioUrl(surDefaultRingtoneUrl, 0.9, () =>
            startSynthLoop("sur_chime") ?? (() => {})
          )
        );
        return;
      }
      void getCustomToneUrl("call").then((asyncUrl) => {
        if (!active) return;
        const target = asyncUrl || surDefaultRingtoneUrl;
        stopCurrent = playLoopingAudioUrl(target, 0.9, () =>
          playLoopingAudioUrl(surDefaultRingtoneUrl, 0.9, () =>
            startSynthLoop("sur_chime") ?? (() => {})
          )
        );
      });
      return;
    }

    stopCurrent = playLoopingAudioUrl(builtinUrl, 0.9, () =>
      startSynthLoop(builtinId) ?? (() => {})
    );
  };

  // On Android native, ALWAYS delegate BOTH sound & vibration to the single idempotent
  // native Ringtone/Vibrator engine (keyed by callId) so Push + Firestore never double-play
  // or stutter the ringtone. Use WebView audio only in browsers or if native fails.
  const nativePlugin = getNativeRingtonePlugin();
  if (nativePlugin?.startIncomingRingtone) {
    usedNativeBackup = true;
    void Promise.resolve(
      nativePlugin.startIncomingRingtone({
        sound: callSoundEnabled,
        vibrate: vibrationEnabled,
        callId: callId || "",
      })
    ).catch(() => {
      if (!active) return;
      usedNativeBackup = false;
      startContinuousRingtone();
      startWebVibrationLoop();
    });
  } else {
    startContinuousRingtone();
    startWebVibrationLoop();
  }

  return registerSoundStopper(() => {
    active = false;
    stopVibrationLoop();
    stopCurrent();
    if (usedNativeBackup) {
      try {
        void nativePlugin?.stopIncomingRingtone?.();
      } catch {
        // Ignore
      }
    }
  });
}

/**
 * Plays a short, unmistakable two-beep descending tone on the caller's phone
 * when the callee declines/rejects an incoming call or is busy.
 */
export function playCallDeclinedTone(soundEnabled = true): void {
  if (!soundEnabled) return;
  try {
    playSynthSteps([
      { freq: 480, startSec: 0, durationSec: 0.18, type: "sine", gain: 0.16 },
      { freq: 360, startSec: 0.28, durationSec: 0.26, type: "sine", gain: 0.16 },
    ]);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

/**
 * Plays a classic 3-pip busy signal on the caller's device when the callee
 * is already on another active call.
 */
export function playCallBusyTone(soundEnabled = true): void {
  if (!soundEnabled) return;
  try {
    playSynthSteps([
      { freq: 480, startSec: 0.0, durationSec: 0.2, type: "sine", gain: 0.16 },
      { freq: 480, startSec: 0.34, durationSec: 0.2, type: "sine", gain: 0.16 },
      { freq: 480, startSec: 0.68, durationSec: 0.22, type: "sine", gain: 0.16 },
    ]);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

/**
 * Plays a quiet, non-intrusive double-pip call-waiting alert while the user
 * is already in an active call so the current conversation isn't disrupted.
 */
export function playCallWaitingBeep(soundEnabled = true): void {
  if (!soundEnabled) return;
  try {
    playSynthSteps([
      { freq: 440, startSec: 0.0, durationSec: 0.11, type: "sine", gain: 0.09 },
      { freq: 440, startSec: 0.2, durationSec: 0.11, type: "sine", gain: 0.09 },
    ]);
  } catch {
    // Ignore audio errors on restricted devices
  }
}
