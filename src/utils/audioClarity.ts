/**
 * SUR Voice Clarity & Low-Network Audio Engine
 * Shared by Voice Messages (ChatRoom) and Audio/Video Calls (VoiceCallModal).
 *
 * Provides:
 * 1. Hardware + Chromium DSP noise suppression constraints (echo cancellation,
 *    noise suppression, auto gain control, high-pass filter, typing-noise suppression).
 * 2. Real-time Web Audio voice-isolation pipeline (high-pass 115Hz to cut wind/fan/AC rumble,
 *    low-pass 6800Hz to remove hiss, vocal presence boost at 2.8kHz, gentle adaptive
 *    background noise gate, and DynamicsCompressor for steady, crystal-clear speech).
 * 3. Live network quality detection (2G / slow-2G / 3G / saveData) so voice notes use
 *    compact low-bitrate Opus and calls step down video resolution before voice ever drops.
 */

export interface CleanVoiceStreamResult {
  stream: MediaStream;
  cleanup: () => void;
}

interface NetworkInformationLike {
  effectiveType?: string;
  saveData?: boolean;
  downlink?: number;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

function getNetworkConnection(): NetworkInformationLike | null {
  if (typeof navigator === "undefined") return null;
  const nav = navigator as unknown as {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

/**
 * Detects whether the device is currently on a weak/constrained network
 * (lowDataMode enabled, browser Data Saver, 2G/slow-2G/3G, or < 1.5 Mbps downlink).
 */
export function isWeakNetworkConnection(lowDataMode: boolean): boolean {
  const conn = getNetworkConnection();
  if (conn) {
    if (conn.saveData) return true;
    if (
      conn.effectiveType === "slow-2g" ||
      conn.effectiveType === "2g" ||
      conn.effectiveType === "3g"
    ) {
      return true;
    }
    if (typeof conn.downlink === "number" && conn.downlink > 0 && conn.downlink < 1.5) {
      return true;
    }
  }
  return Boolean(lowDataMode);
}

/**
 * Detects very slow 2G / slow-2G connections specifically.
 */
export function isUltraWeakNetwork(): boolean {
  const conn = getNetworkConnection();
  if (!conn) return false;
  if (conn.effectiveType === "slow-2g" || conn.effectiveType === "2g") return true;
  if (typeof conn.downlink === "number" && conn.downlink > 0 && conn.downlink < 0.5) {
    return true;
  }
  return false;
}

export function subscribeNetworkQuality(onChange: () => void): () => void {
  const conn = getNetworkConnection();
  if (!conn?.addEventListener || !conn?.removeEventListener) {
    return () => {};
  }
  conn.addEventListener("change", onChange);
  return () => conn.removeEventListener?.("change", onChange);
}

/**
 * Builds noise-cancelled, mono, voice-optimized getUserMedia audio constraints.
 * Works across Android WebView, Chrome, Safari, and Firefox.
 */
export function buildCleanAudioConstraints(weakNet: boolean): MediaTrackConstraints {
  const base: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: { ideal: true },
    autoGainControl: { ideal: false },
    channelCount: { ideal: 1 },
    sampleRate: { ideal: weakNet ? 24000 : 48000 },
    sampleSize: { ideal: 16 },
  };
  return base;
}

/**
 * WebRTC-safe hardware voice-isolation constraints for live Audio/Video calls.
 * Avoids forcing custom sampleRate/sampleSize so Android's native 48kHz hardware
 * AEC, Noise Suppression, and AGC run smoothly without WebView AudioTrack crashes.
 */
export function buildCallAudioConstraints(): MediaTrackConstraints {
  const base: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: { ideal: 1 },
    // Chromium/WebView hardware AEC3 + Noise Suppression + Highpass Filter flags in `advanced`
    // so standards-only engines never reject top-level constraints while Android WebView engages full DSP.
    advanced: [
      {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        googEchoCancellation: true,
        googEchoCancellation2: true,
        googDAEchoCancellation: true,
        googNoiseSuppression: true,
        googNoiseSuppression2: true,
        googHighpassFilter: true,
        googTypingNoiseDetection: true,
        googAutoGainControl: true,
        googAutoGainControl2: true,
      } as unknown as MediaTrackConstraints,
    ],
  };
  return base;
}

/**
 * Ensures acquired WebRTC microphone tracks lock onto speech mode and hardware AEC/NS/AGC.
 */
export function enforceCallAudioTrackProcessing(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getAudioTracks()) {
    try {
      if ("contentHint" in track) {
        track.contentHint = "speech";
      }
    } catch {
      // Ignore read-only contentHint in older WebViews
    }
    try {
      const settings =
        typeof track.getSettings === "function" ? track.getSettings() : undefined;
      if (
        typeof track.applyConstraints === "function" &&
        (!settings ||
          settings.echoCancellation === false ||
          settings.noiseSuppression === false)
      ) {
        void track
          .applyConstraints({
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: { ideal: 1 },
          })
          .catch(() => {});
      }
    } catch {
      // Ignore track constraint re-apply failures
    }
  }
}

/**
 * Adaptive Opus voice-note bitrate for natural, clear speech without artifacts.
 * - Ultra-weak (2G/slow-2G): 24 kbps (~3 KB/sec)
 * - Weak / Low-Data Mode:    32 kbps (~4 KB/sec)
 * - Fast Wi-Fi / 4G-5G:      48 kbps (~6 KB/sec)
 */
export function getAdaptiveVoiceBitrate(lowDataMode: boolean): number {
  if (isUltraWeakNetwork()) return 24000;
  if (isWeakNetworkConnection(lowDataMode)) return 32000;
  return 48000;
}

/**
 * Adaptive video call constraints that prioritize uninterrupted clear voice on weak networks.
 */
export function buildAdaptiveVideoConstraints(
  facing: "user" | "environment",
  lowDataMode: boolean
): MediaTrackConstraints {
  if (isUltraWeakNetwork()) {
    return {
      facingMode: { ideal: facing },
      width: { ideal: 320, max: 480 },
      height: { ideal: 240, max: 360 },
      frameRate: { ideal: 12, max: 15 },
    };
  }
  if (isWeakNetworkConnection(lowDataMode)) {
    return {
      facingMode: { ideal: facing },
      width: { ideal: 480, max: 640 },
      height: { ideal: 360, max: 480 },
      frameRate: { ideal: 18, max: 24 },
    };
  }
  return {
    facingMode: { ideal: facing },
    width: { ideal: 960, max: 1280 },
    height: { ideal: 720, max: 720 },
    frameRate: { ideal: 24, max: 30 },
  };
}

/**
 * Wraps a raw microphone MediaStream with a zero-latency Web Audio speech clarity &
 * background noise reduction pipeline. Preserves any video tracks untouched.
 * Falls back safely to the raw stream if Web Audio destination capture is unavailable.
 */
export function enhanceVoiceStreamClarity(
  rawStream: MediaStream,
  weakNet: boolean
): CleanVoiceStreamResult {
  const audioTracks = rawStream.getAudioTracks();
  if (audioTracks.length === 0 || typeof window === "undefined") {
    return {
      stream: rawStream,
      cleanup: () => {
        rawStream.getTracks().forEach((tr) => {
          try {
            tr.stop();
          } catch {
            // Ignore
          }
        });
      },
    };
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    return {
      stream: rawStream,
      cleanup: () => {
        rawStream.getTracks().forEach((tr) => {
          try {
            tr.stop();
          } catch {
            // Ignore
          }
        });
      },
    };
  }

  let ctx: AudioContext | null = null;
  let gateInterval: number | null = null;

  try {
    ctx = new AudioCtx({
      latencyHint: "interactive",
      sampleRate: weakNet ? 16000 : 24000,
    });
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    if (typeof ctx.createMediaStreamDestination !== "function") {
      void ctx.close().catch(() => {});
      return {
        stream: rawStream,
        cleanup: () => {
          rawStream.getTracks().forEach((tr) => tr.stop());
        },
      };
    }

    const audioOnlyInput = new MediaStream(audioTracks);
    const source = ctx.createMediaStreamSource(audioOnlyInput);

    // 1. High-pass filter (115 Hz): removes wind, ceiling fan, AC hum, and traffic rumble
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 115;
    highpass.Q.value = 0.85;

    // 2. Low-pass filter (6800 Hz): removes sharp hiss & electronic static while keeping vocal consonants crisp
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 6800;
    lowpass.Q.value = 0.7;

    // 3. Vocal presence boost (~2.8 kHz): brings human speech clearly above room ambience
    const voiceBoost = ctx.createBiquadFilter();
    voiceBoost.type = "peaking";
    voiceBoost.frequency.value = 2800;
    voiceBoost.Q.value = 1.1;
    voiceBoost.gain.value = 2.4;

    // 4. Soft Adaptive Noise Gate: smoothly attenuates steady background noise during pauses
    // without chopping the start or tail of spoken syllables
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.6;
    const gateGain = ctx.createGain();
    gateGain.gain.value = 1.0;

    // 5. Dynamics Compressor: levels soft & loud speech so voice is consistently clear
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.14;

    // 6. Gentle makeup gain for loud, intelligible voice
    const outputGain = ctx.createGain();
    outputGain.gain.value = 1.15;

    const destination = ctx.createMediaStreamDestination();

    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(voiceBoost);
    voiceBoost.connect(analyser);
    analyser.connect(gateGain);
    gateGain.connect(compressor);
    compressor.connect(outputGain);
    outputGain.connect(destination);

    // Adaptive room-noise floor tracker (runs every 35ms)
    const timeData = new Float32Array(analyser.fftSize);
    let noiseFloor = 0.008;
    let holdCounter = 0;

    gateInterval = window.setInterval(() => {
      if (!ctx || ctx.state === "closed") return;
      analyser.getFloatTimeDomainData(timeData);
      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const v = timeData[i];
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / timeData.length);

      // Slowly adapt to steady ambient room noise (capped so speech isn't treated as noise)
      if (rms < noiseFloor * 1.35) {
        noiseFloor = Math.min(0.025, Math.max(0.004, noiseFloor * 0.94 + rms * 0.06));
      }

      const speechThreshold = Math.max(0.012, noiseFloor * 1.75);
      const now = ctx.currentTime;
      if (rms >= speechThreshold) {
        holdCounter = 7; // ~245ms smooth hold after speech pauses so word endings stay natural
        gateGain.gain.setTargetAtTime(1.0, now, 0.012);
      } else if (holdCounter > 0) {
        holdCounter -= 1;
        gateGain.gain.setTargetAtTime(1.0, now, 0.03);
      } else {
        // Attenuate background noise floor by ~14dB (gain 0.20) instead of hard-muting
        gateGain.gain.setTargetAtTime(0.2, now, 0.065);
      }
    }, 35);

    const processedAudioTracks = destination.stream.getAudioTracks();
    const combinedTracks: MediaStreamTrack[] = [
      ...rawStream.getVideoTracks(),
      ...(processedAudioTracks.length > 0 ? processedAudioTracks : audioTracks),
    ];
    const cleanStream = new MediaStream(combinedTracks);

    const cleanup = () => {
      if (gateInterval !== null) {
        window.clearInterval(gateInterval);
        gateInterval = null;
      }
      try {
        source.disconnect();
        highpass.disconnect();
        lowpass.disconnect();
        voiceBoost.disconnect();
        analyser.disconnect();
        gateGain.disconnect();
        compressor.disconnect();
        outputGain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
      rawStream.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch {
          // Ignore
        }
      });
      cleanStream.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch {
          // Ignore
        }
      });
    };

    return { stream: cleanStream, cleanup };
  } catch {
    if (gateInterval !== null) {
      window.clearInterval(gateInterval);
    }
    if (ctx) {
      ctx.close().catch(() => {});
    }
    return {
      stream: rawStream,
      cleanup: () => {
        rawStream.getTracks().forEach((tr) => {
          try {
            tr.stop();
          } catch {
            // Ignore
          }
        });
      },
    };
  }
}

/**
 * Acquires a natural, echo-cancelled microphone stream for voice messages
 * without aggressive noise gating or AGC gain pumping.
 */
export async function acquireCleanVoiceRecordingStream(
  lowDataMode: boolean
): Promise<CleanVoiceStreamResult> {
  const weakNet = isWeakNetworkConnection(lowDataMode);
  let rawStream: MediaStream;
  try {
    rawStream = await navigator.mediaDevices.getUserMedia({
      audio: buildCleanAudioConstraints(weakNet),
    });
  } catch {
    try {
      rawStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: { ideal: true },
          autoGainControl: { ideal: false },
          channelCount: { ideal: 1 },
        },
      });
    } catch {
      rawStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
  }
  for (const track of rawStream.getAudioTracks()) {
    try {
      if ("contentHint" in track) {
        track.contentHint = "speech";
      }
    } catch {
      // Ignore read-only contentHint on older WebViews
    }
  }
  return {
    stream: rawStream,
    cleanup: () => {
      rawStream.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch {
          // Ignore
        }
      });
    },
  };
}
