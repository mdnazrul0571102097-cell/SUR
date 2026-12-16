import type {
  LanguageCode,
  TextTranslationResult,
  TranslationVoiceGender,
  VoiceTranslationResult,
} from "../types/chat";

const LANG_DISPLAY_NAMES: Record<string, string> = {
  en: "English",
  bn: "Bengali",
  ar: "Arabic",
  ur: "Urdu",
  hi: "Hindi",
  es: "Spanish",
  fr: "French",
  de: "German",
  pt: "Portuguese",
  tr: "Turkish",
  id: "Indonesian",
  ms: "Malay",
  zh: "Chinese",
  ja: "Japanese",
  ko: "Korean",
  ru: "Russian",
  it: "Italian",
  auto: "Auto",
};

const SPEECH_LOCALE_MAP: Record<LanguageCode, string> = {
  en: "en-US",
  bn: "bn-BD",
  ar: "ar-SA",
  ur: "ur-PK",
  hi: "hi-IN",
  es: "es-ES",
};

const DIRECT_TEXT_CACHE = new Map<string, TextTranslationResult>();
const VOICE_TRANSCRIPT_CACHE_KEY = "sur_voice_transcripts_v1";
const VOICE_TRANSCRIPT_MEM = new Map<string, string>();

function normalizeLanguageLabel(code: string | undefined): string {
  if (!code) return "Auto";
  const base = code.toLowerCase().split("-")[0];
  return LANG_DISPLAY_NAMES[base] || code.toUpperCase();
}

function guessScriptLanguage(text: string): string {
  if (/[\u0980-\u09FF]/.test(text)) return "bn";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  if (/[\u0600-\u06FF]/.test(text)) {
    // Urdu-specific characters vs general Arabic
    if (/[ٹڈڑںےھپچژگک]/.test(text)) return "ur";
    return "ar";
  }
  if (/[ñáéíóúü¿¡]/i.test(text)) return "es";
  return "en";
}

function setCachedDirectTranslation(key: string, value: TextTranslationResult): void {
  if (DIRECT_TEXT_CACHE.size >= 400) {
    const oldest = DIRECT_TEXT_CACHE.keys().next().value;
    if (oldest) DIRECT_TEXT_CACHE.delete(oldest);
  }
  DIRECT_TEXT_CACHE.set(key, value);
}

/**
 * Direct client-side HTTPS text translation (works on standalone Android APK
 * and when a custom backend URL is not configured). Zero API key required.
 */
export async function translateTextDirect(
  text: string,
  targetLanguage: LanguageCode
): Promise<TextTranslationResult> {
  const clean = text.trim();
  if (!clean) {
    return { detectedLanguage: "Auto", translatedText: "" };
  }

  const cacheKey = `${targetLanguage}:${clean}`;
  const cached = DIRECT_TEXT_CACHE.get(cacheKey);
  if (cached) return cached;

  // Provider 1: Google Translate public GTX endpoint (fast, supports auto-detect & all 6 languages)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      targetLanguage
    )}&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as [Array<[string, string]>, unknown, string?];
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const translated = data[0]
          .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
          .join("")
          .trim();
        if (translated) {
          const result: TextTranslationResult = {
            detectedLanguage: normalizeLanguageLabel(
              typeof data[2] === "string" ? data[2] : guessScriptLanguage(clean)
            ),
            translatedText: translated,
          };
          setCachedDirectTranslation(cacheKey, result);
          return result;
        }
      }
    }
  } catch {
    // Fall through to secondary provider
  }

  // Provider 2: MyMemory public REST API (works reliably across mobile & cloud IPs)
  try {
    const guessedSource = guessScriptLanguage(clean);
    const sourcePair = guessedSource === targetLanguage ? "en" : guessedSource;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      clean.slice(0, 500)
    )}&langpair=${encodeURIComponent(`${sourcePair}|${targetLanguage}`)}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        responseStatus?: number;
        responseData?: { translatedText?: string; match?: number };
      };
      const translated = data?.responseData?.translatedText?.trim();
      if (
        translated &&
        !translated.toUpperCase().includes("INVALID LANGUAGE PAIR") &&
        !translated.toUpperCase().includes("MYMEMORY WARNING")
      ) {
        const result: TextTranslationResult = {
          detectedLanguage: normalizeLanguageLabel(sourcePair),
          translatedText: translated,
        };
        setCachedDirectTranslation(cacheKey, result);
        return result;
      }
    }
  } catch {
    // Fall through to tertiary provider
  }

  // Provider 3: Lingva Translate public mirror
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const url = `https://lingva.ml/api/v1/auto/${encodeURIComponent(
      targetLanguage
    )}/${encodeURIComponent(clean.slice(0, 500))}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        translation?: string;
        info?: { detectedSource?: string };
      };
      const translated = data?.translation?.trim();
      if (translated) {
        const result: TextTranslationResult = {
          detectedLanguage: normalizeLanguageLabel(
            data?.info?.detectedSource || guessScriptLanguage(clean)
          ),
          translatedText: translated,
        };
        setCachedDirectTranslation(cacheKey, result);
        return result;
      }
    }
  } catch {
    // All online direct providers unavailable
  }

  throw new Error("Unable to translate right now. Please check your internet connection.");
}

/**
 * Persist lightweight voice transcripts locally so voice messages recorded on-device
 * can be translated immediately even without a custom backend URL.
 */
export function rememberVoiceTranscript(key: string, transcript: string): void {
  const clean = transcript.trim();
  if (!key || !clean) return;
  VOICE_TRANSCRIPT_MEM.set(key, clean);
  try {
    if (typeof localStorage === "undefined") return;
    const raw = localStorage.getItem(VOICE_TRANSCRIPT_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[key] = clean;
    const keys = Object.keys(map);
    if (keys.length > 80) {
      for (const oldKey of keys.slice(0, keys.length - 80)) {
        delete map[oldKey];
      }
    }
    localStorage.setItem(VOICE_TRANSCRIPT_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getRememberedVoiceTranscript(key: string): string {
  if (!key) return "";
  const mem = VOICE_TRANSCRIPT_MEM.get(key);
  if (mem) return mem;
  try {
    if (typeof localStorage === "undefined") return "";
    const raw = localStorage.getItem(VOICE_TRANSCRIPT_CACHE_KEY);
    if (!raw) return "";
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map[key] === "string" ? map[key] : "";
  } catch {
    return "";
  }
}

export async function translateVoiceFromTranscriptDirect(
  transcript: string,
  targetLanguage: LanguageCode
): Promise<VoiceTranslationResult> {
  const clean = transcript.trim();
  if (!clean) {
    throw new Error("Could not detect clear speech in this voice message.");
  }
  const translated = await translateTextDirect(clean, targetLanguage);
  return {
    transcript: clean,
    detectedLanguage: translated.detectedLanguage,
    translatedText: translated.translatedText,
  };
}

/**
 * Native device speech synthesis fallback for playing translated voice notes on
 * Android WebView / browser when server WAV TTS audio is not attached.
 */
export function speakTranslatedVoiceLocally(
  text: string,
  targetLanguage: LanguageCode,
  voiceGender: TranslationVoiceGender = "female",
  callbacks?: { onStart?: () => void; onEnd?: () => void; onError?: () => void }
): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }
  const clean = text.trim();
  if (!clean) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    const locale = SPEECH_LOCALE_MAP[targetLanguage] || "en-IN";
    utterance.lang = locale;
    // Natural, lively human conversational pace
    utterance.rate = voiceGender === "male" ? 1.0 : 1.02;

    const voices = window.speechSynthesis.getVoices();
    const langPrefix = targetLanguage.toLowerCase();
    const matching = voices.filter((v) =>
      v.lang.toLowerCase().startsWith(langPrefix)
    );
    let matchedExplicitGender = false;
    if (matching.length > 0) {
      const maleRe =
        /male|david|mark|daniel|rishi|prabhat|hemant|tarik|maged|pablo|jorge|diego|bnd|bnm|bap|iom|tpd|gbb|gbd|end|ene|hid|hie|ard|arc|urm|eed|esd/i;
      const femaleRe =
        /female|zira|samantha|neerja|tanishaa|kalpana|heera|laila|salma|monica|helena|bnf|bnc|ban|sfg|tpf|iob|gba|ena|hia|ara|urf|eea/i;
      const naturalRe = /natural|neural|wavenet|online|google|network/i;
      const southAsiaRe = /bn-bd|bn_bd|en-in|en_in|hi-in|ur-pk/i;

      let bestVoice: SpeechSynthesisVoice = matching[0];
      let bestScore = -1000;
      let bestGenderMatch = false;

      for (const v of matching) {
        const nameLower = `${v.name} ${v.lang}`.toLowerCase();
        const isFemale = femaleRe.test(v.name);
        const isMale = !isFemale && maleRe.test(v.name);
        let score = 0;
        let genderMatch = false;

        if (voiceGender === "male") {
          if (isMale) {
            score += 100;
            genderMatch = true;
          } else if (isFemale) {
            score -= 60;
          }
        } else {
          if (isFemale) {
            score += 100;
            genderMatch = true;
          } else if (isMale) {
            score -= 60;
          }
        }

        if (naturalRe.test(v.name)) score += 45;
        if (southAsiaRe.test(nameLower)) score += 20;
        if (!v.localService) score += 15;

        if (score > bestScore) {
          bestScore = score;
          bestVoice = v;
          bestGenderMatch = genderMatch;
        }
      }

      utterance.voice = bestVoice;
      matchedExplicitGender = bestGenderMatch;
    }

    // Keep pitch completely natural when matched; gentle warm shift on fallback (never robotic 0.68)
    utterance.pitch =
      voiceGender === "male"
        ? matchedExplicitGender
          ? 1.0
          : 0.87
        : matchedExplicitGender
          ? 1.0
          : 1.03;

    utterance.onstart = () => callbacks?.onStart?.();
    utterance.onend = () => callbacks?.onEnd?.();
    utterance.onerror = () => callbacks?.onError?.();

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopLocalSpeechPlayback(): void {
  try {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore speech synthesis errors
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results?: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface LiveSpeechCapturer {
  stopAndGetTranscript: () => Promise<string>;
  abort: () => void;
}

/**
 * Starts non-blocking native speech recognition alongside MediaRecorder ONLY
 * when needed in standalone mode without mic conflict.
 */
export function startLiveSpeechCapture(language: LanguageCode): LiveSpeechCapturer {
  let finalText = "";
  let interimText = "";
  let rec: SpeechRecognitionInstanceLike | null = null;
  let ended = false;
  let endResolver: (() => void) | null = null;

  try {
    if (typeof window !== "undefined") {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstanceLike & { onend?: (() => void) | null };
        webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike & { onend?: (() => void) | null };
      };
      const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (Ctor) {
        const instance = new Ctor();
        rec = instance;
        instance.continuous = true;
        instance.interimResults = true;
        instance.lang = SPEECH_LOCALE_MAP[language] || "en-US";
        instance.onresult = (event) => {
          const results = event.results;
          if (!results) return;
          let builtFinal = "";
          let builtInterim = "";
          for (let i = 0; i < results.length; i++) {
            const item = results[i];
            const part = item?.[0]?.transcript || "";
            if (!part) continue;
            if (item.isFinal) {
              builtFinal += `${part} `;
            } else {
              builtInterim += `${part} `;
            }
          }
          if (builtFinal.trim()) finalText = builtFinal.trim();
          interimText = builtInterim.trim();
        };
        instance.onerror = () => {
          ended = true;
          endResolver?.();
        };
        instance.onend = () => {
          ended = true;
          endResolver?.();
        };
        instance.start();
      }
    }
  } catch {
    rec = null;
  }

  return {
    stopAndGetTranscript: async () => {
      if (!rec) return `${finalText} ${interimText}`.trim();
      try {
        rec.stop();
      } catch {
        // Ignore stop errors
      }
      if (!ended) {
        await new Promise<void>((resolve) => {
          endResolver = resolve;
          setTimeout(resolve, 350);
        });
      }
      return `${finalText} ${interimText}`.trim();
    },
    abort: () => {
      try {
        rec?.abort();
      } catch {
        // Ignore abort errors
      }
    },
  };
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunk = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, Math.min(i + chunk, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const clean = base64.includes(",") ? base64.split(",")[1] : base64;
  const bin = atob(clean.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

function buildWavFromPcm16(pcmBytes: Uint8Array, sampleRate: number): Uint8Array {
  const wav = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(wav.buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      wav[offset + i] = str.charCodeAt(i);
    }
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, pcmBytes.length, true);
  wav.set(pcmBytes, 44);
  return wav;
}

/**
 * Decodes recorded/received voice audio into clean, peak-normalized 16kHz mono
 * PCM WAV so speech detection handles quiet voices and Android/WebM headers cleanly.
 */
export async function normalizeAudioForSpeech(
  audioBase64: string,
  mimeType: string
): Promise<{
  base64: string;
  mimeType: string;
  pcm16kBase64?: string;
}> {
  const cleanOriginal = audioBase64.includes(",")
    ? audioBase64.split(",")[1].trim()
    : audioBase64.trim();
  const cleanMime = (mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";

  if (!cleanOriginal || typeof window === "undefined") {
    return { base64: cleanOriginal, mimeType: cleanMime };
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return { base64: cleanOriginal, mimeType: cleanMime };
  }

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const rawBuf = base64ToArrayBuffer(cleanOriginal);
    const decoded = await ctx.decodeAudioData(rawBuf.slice(0));
    const targetRate = 16000;
    const totalSamples = Math.max(1, Math.round(decoded.duration * targetRate));
    // Guard against ultra-long recordings exceeding ~90s WAV payload budget
    const cappedSamples = Math.min(totalSamples, targetRate * 90);

    // Downmix to mono Float32
    const numChannels = decoded.numberOfChannels;
    const srcLen = decoded.length;
    const monoSrc = new Float32Array(srcLen);
    for (let ch = 0; ch < numChannels; ch++) {
      const chData = decoded.getChannelData(ch);
      for (let i = 0; i < srcLen; i++) {
        monoSrc[i] += chData[i] / numChannels;
      }
    }

    // Linear resample to 16kHz + compute DC offset and peak
    const ratio = srcLen / totalSamples;
    const resampled = new Float32Array(cappedSamples);
    let mean = 0;
    for (let i = 0; i < cappedSamples; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = monoSrc[Math.min(idx, srcLen - 1)];
      const s1 = monoSrc[Math.min(idx + 1, srcLen - 1)];
      const val = s0 + (s1 - s0) * frac;
      resampled[i] = val;
      mean += val;
    }
    mean /= cappedSamples;

    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < cappedSamples; i++) {
      const centered = resampled[i] - mean;
      resampled[i] = centered;
      const abs = Math.abs(centered);
      if (abs > peak) peak = abs;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, cappedSamples));

    // RMS-guided boost with soft limiting so quiet voices aren't suppressed by a single mic pop
    let gain = 1;
    if (rms > 0.0012) {
      gain = Math.min(10, 0.16 / rms);
    } else if (peak > 0.002) {
      gain = Math.min(8, 0.85 / peak);
    }

    // Pad 150ms leading silence + 350ms trailing silence so short clips are never clipped
    const leadPad = Math.round(targetRate * 0.15);
    const trailPad = Math.round(targetRate * 0.35);
    const paddedSamples = leadPad + cappedSamples + trailPad;
    const pcmBytes = new Uint8Array(paddedSamples * 2);
    const pcmView = new DataView(pcmBytes.buffer);
    for (let i = 0; i < cappedSamples; i++) {
      const rawScaled = resampled[i] * gain;
      const sample = Math.abs(rawScaled) > 0.9 ? Math.tanh(rawScaled) : rawScaled;
      const clamped = Math.max(-1, Math.min(1, sample));
      pcmView.setInt16(
        (leadPad + i) * 2,
        clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
        true
      );
    }

    const wavBytes = buildWavFromPcm16(pcmBytes, targetRate);
    return {
      base64: uint8ToBase64(wavBytes),
      mimeType: "audio/wav",
      pcm16kBase64: uint8ToBase64(pcmBytes),
    };
  } catch {
    return { base64: cleanOriginal, mimeType: cleanMime };
  } finally {
    if (ctx) {
      ctx.close().catch(() => {});
    }
  }
}

interface SurSpeechPluginLike {
  isAvailable?: () => Promise<{ available?: boolean; supportsAudioSource?: boolean }>;
  transcribePcm: (opts: {
    pcmBase64: string;
    locale: string;
  }) => Promise<{ transcript?: string; supported?: boolean; errorCode?: number }>;
  synthesizeSpeech?: (opts: {
    text: string;
    locale: string;
    gender?: string;
  }) => Promise<{ audioBase64?: string; mimeType?: string; matchedGender?: boolean }>;
}

let cachedNativeAudioSourceSupport: boolean | null = null;

export async function supportsNativeAudioSourceTranscription(): Promise<boolean> {
  if (cachedNativeAudioSourceSupport !== null) return cachedNativeAudioSourceSupport;
  if (typeof window === "undefined") return false;
  try {
    const cap = (
      window as unknown as {
        Capacitor?: { Plugins?: { SurSpeech?: SurSpeechPluginLike } };
      }
    ).Capacitor;
    const plugin = cap?.Plugins?.SurSpeech;
    if (!plugin || typeof plugin.isAvailable !== "function") {
      cachedNativeAudioSourceSupport = false;
      return false;
    }
    const res = await plugin.isAvailable();
    cachedNativeAudioSourceSupport = Boolean(res?.available && res?.supportsAudioSource);
    return cachedNativeAudioSourceSupport;
  } catch {
    cachedNativeAudioSourceSupport = false;
    return false;
  }
}

/**
 * Lowers pitch & vocal-tract formants into a natural male vocal register while
 * preserving original speaking duration using Hanning-windowed WSOLA + resampling.
 * Used ONLY when male voice is requested but fallback TTS only provides a female voice.
 */
async function convertAudioToMaleVoice(
  audioBase64: string,
  mimeType: string,
  pitchFactor = 0.86
): Promise<{ audioBase64: string; mimeType: string } | null> {
  if (!audioBase64 || typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const rawBuf = base64ToArrayBuffer(audioBase64);
    const decoded = await ctx.decodeAudioData(rawBuf.slice(0));
    const sr = decoded.sampleRate || 24000;
    const srcLen = decoded.length;
    if (srcLen < Math.round(sr * 0.12)) return null;

    // Downmix to mono Float32
    const numCh = decoded.numberOfChannels;
    const mono = new Float32Array(srcLen);
    for (let c = 0; c < numCh; c++) {
      const chData = decoded.getChannelData(c);
      for (let i = 0; i < srcLen; i++) {
        mono[i] += chData[i] / numCh;
      }
    }

    // Step 1: WSOLA time-compress by pitchFactor (same pitch, shorter by pitchFactor)
    const winSize = Math.max(256, Math.round(sr * 0.028) & ~1);
    const hopOut = winSize >> 1;
    const hopIn = Math.max(hopOut + 1, Math.round(hopOut / pitchFactor));
    const searchRadius = Math.max(32, Math.round(sr * 0.006));
    const compLen = Math.max(winSize, Math.round(srcLen * pitchFactor));

    const hann = new Float32Array(winSize);
    for (let i = 0; i < winSize; i++) {
      hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
    }

    const compressed = new Float32Array(compLen + winSize);
    const norm = new Float32Array(compLen + winSize);

    // Seed first frame directly
    for (let i = 0; i < winSize && i < srcLen; i++) {
      compressed[i] += mono[i] * hann[i];
      norm[i] += hann[i];
    }

    let outPos = hopOut;
    let inPos = hopIn;
    while (outPos + winSize <= compressed.length && inPos + winSize < srcLen) {
      // Find best lag around inPos maximizing correlation with existing overlap tail
      let bestOffset = 0;
      let bestCorr = -Infinity;
      const minOff = Math.max(-searchRadius, -inPos);
      const maxOff = Math.min(searchRadius, srcLen - winSize - inPos);

      for (let off = minOff; off <= maxOff; off += 2) {
        let corr = 0;
        const candStart = inPos + off;
        for (let k = 0; k < hopOut; k += 2) {
          corr += compressed[outPos + k] * mono[candStart + k];
        }
        if (corr > bestCorr) {
          bestCorr = corr;
          bestOffset = off;
        }
      }

      const chosenStart = inPos + bestOffset;
      for (let i = 0; i < winSize; i++) {
        const w = hann[i];
        compressed[outPos + i] += mono[chosenStart + i] * w;
        norm[outPos + i] += w;
      }

      outPos += hopOut;
      inPos += hopIn;
    }

    const validCompLen = Math.min(compLen, outPos + hopOut);
    for (let i = 0; i < validCompLen; i++) {
      if (norm[i] > 1e-4) compressed[i] /= norm[i];
    }

    // Step 2: Resample validCompLen -> outRate (22050Hz) preserving original duration
    // Reading compressed signal slower by pitchFactor lowers pitch & vocal formants cleanly.
    const outRate = 22050;
    const origDuration = srcLen / sr;
    const outLen = Math.max(1, Math.round(origDuration * outRate));
    const pcmBytes = new Uint8Array(outLen * 2);
    const pcmView = new DataView(pcmBytes.buffer);
    const step = (validCompLen - 1) / Math.max(1, outLen - 1);

    let peak = 0;
    const shifted = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const pos = i * step;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = compressed[Math.min(idx, validCompLen - 1)];
      const s1 = compressed[Math.min(idx + 1, validCompLen - 1)];
      const v = s0 + (s1 - s0) * frac;
      shifted[i] = v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }

    // Gentle one-pole warmth smoothing to remove any metallic WSOLA harshness
    let smooth = 0;
    const lpAlpha = 0.72;
    const gain = peak > 0.01 ? Math.min(1.4, 0.88 / peak) : 1;
    for (let i = 0; i < outLen; i++) {
      smooth = smooth + lpAlpha * (shifted[i] - smooth);
      const s = Math.max(-1, Math.min(1, smooth * gain));
      pcmView.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }

    const wavBytes = buildWavFromPcm16(pcmBytes, outRate);
    return {
      audioBase64: uint8ToBase64(wavBytes),
      mimeType: "audio/wav",
    };
  } catch {
    return null;
  } finally {
    if (ctx) {
      ctx.close().catch(() => {});
    }
  }
}

function splitTextForTts(text: string, maxLen = 175): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const chunks: string[] = [];
  let rest = clean;
  while (rest.length > maxLen) {
    let idx = rest.lastIndexOf(" ", maxLen);
    if (idx < Math.floor(maxLen * 0.4)) idx = maxLen;
    chunks.push(rest.slice(0, idx).trim());
    rest = rest.slice(idx).trim();
  }
  if (rest) chunks.push(rest);
  return chunks.slice(0, 6);
}

export function estimateSpeechDurationSec(text: string, fallbackSec = 2): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words <= 0) return Math.max(1, Math.round(fallbackSec));
  return Math.max(1, Math.min(60, Math.round(words / 2.2)));
}

/**
 * Synthesizes real playable audio (WAV via Android native TTS or MP3 via Google Translate TTS)
 * so outbound translated voice notes ALWAYS send as translated voice messages even in standalone APK,
 * and ALWAYS honors Male vs Female voice selection.
 */
export async function synthesizeTranslatedAudioDirect(
  text: string,
  targetLanguage: LanguageCode,
  voiceGender: TranslationVoiceGender = "female"
): Promise<{ audioBase64: string; mimeType: string } | null> {
  const clean = text.trim();
  if (!clean || typeof window === "undefined") return null;

  // 1) Native Android TextToSpeech -> real WAV file (selects true Male/Female Android Voice)
  try {
    const cap = (
      window as unknown as {
        Capacitor?: { Plugins?: { SurSpeech?: SurSpeechPluginLike } };
      }
    ).Capacitor;
    const plugin = cap?.Plugins?.SurSpeech;
    if (plugin && typeof plugin.synthesizeSpeech === "function") {
      const locale = SPEECH_LOCALE_MAP[targetLanguage] || "en-US";
      const nativeRes = await plugin.synthesizeSpeech({
        text: clean,
        locale,
        gender: voiceGender,
      });
      if (nativeRes?.audioBase64 && nativeRes.audioBase64.length > 64) {
        const mime = nativeRes.mimeType || "audio/wav";
        // If user chose Male but Android device only has a female voice pack for this language,
        // apply a gentle warm shift into a natural male vocal register (never harsh robotic 0.74).
        if (voiceGender === "male" && nativeRes.matchedGender === false) {
          const maleShifted = await convertAudioToMaleVoice(
            nativeRes.audioBase64,
            mime,
            0.87
          );
          if (maleShifted) return maleShifted;
        }
        return {
          audioBase64: nativeRes.audioBase64,
          mimeType: mime,
        };
      }
    }
  } catch {
    // Fall through to HTTPS TTS
  }

  // 2) Direct HTTPS Google Translate TTS (always female natively -> warm natural male shift when Male selected)
  try {
    const chunks = splitTextForTts(clean, 175);
    const parts: Uint8Array[] = [];
    let totalBytes = 0;
    for (const chunk of chunks) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(
        targetLanguage
      )}&q=${encodeURIComponent(chunk)}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const arr = new Uint8Array(await res.arrayBuffer());
      if (arr.length > 100) {
        parts.push(arr);
        totalBytes += arr.length;
      }
    }
    if (parts.length > 0 && totalBytes > 100) {
      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const p of parts) {
        merged.set(p, offset);
        offset += p.length;
      }
      const rawBase64 = uint8ToBase64(merged);
      if (voiceGender === "male") {
        const maleShifted = await convertAudioToMaleVoice(
          rawBase64,
          "audio/mpeg",
          0.86
        );
        if (maleShifted) return maleShifted;
      }
      return {
        audioBase64: rawBase64,
        mimeType: "audio/mpeg",
      };
    }
  } catch {
    // Unable to fetch direct HTTPS TTS
  }

  return null;
}

/**
 * Uses the native Android 13+ SpeechRecognizer audio-source plugin (SurSpeech)
 * to transcribe recorded/received 16kHz PCM voice messages in standalone APK mode.
 * Includes cooldown between attempts and busy-retry to eliminate intermittent failures.
 */
export async function transcribeAudioOnNativeAndroid(
  pcm16kBase64: string,
  spokenLanguageHint: LanguageCode,
  targetLanguage?: LanguageCode
): Promise<string> {
  if (!pcm16kBase64 || typeof window === "undefined") return "";
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: { SurSpeech?: SurSpeechPluginLike } };
    }
  ).Capacitor;
  const plugin = cap?.Plugins?.SurSpeech;
  if (!plugin || typeof plugin.transcribePcm !== "function") return "";

  const preferredLocale = SPEECH_LOCALE_MAP[spokenLanguageHint] || "bn-BD";
  const targetLocale = targetLanguage ? SPEECH_LOCALE_MAP[targetLanguage] : "";
  const baseOrder = ["bn-BD", "bn-IN", "en-US", "ar-SA", "hi-IN", "ur-PK", "es-ES"];

  const candidateLocales: string[] = [];
  if (preferredLocale && preferredLocale !== targetLocale) {
    candidateLocales.push(preferredLocale);
    if (preferredLocale === "bn-BD") candidateLocales.push("bn-IN");
  }
  for (const loc of baseOrder) {
    if (loc !== targetLocale) {
      candidateLocales.push(loc);
    }
  }
  if (targetLocale) {
    candidateLocales.push(targetLocale);
  }
  const localesToTry = Array.from(new Set(candidateLocales)).slice(0, 6);

  const waitMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  for (let i = 0; i < localesToTry.length; i++) {
    const locale = localesToTry[i];
    if (i > 0) {
      // Allow Android SpeechRecognizer teardown to complete before next session
      await waitMs(260);
    }
    try {
      let res = await plugin.transcribePcm({ pcmBase64: pcm16kBase64, locale });
      if (res?.supported === false) return "";
      let text = (res?.transcript || "").trim();
      if (text) return text;

      // Retry same locale once if Android recognizer was briefly busy (ERROR_RECOGNIZER_BUSY = 8)
      if (res?.errorCode === 8) {
        await waitMs(520);
        res = await plugin.transcribePcm({ pcmBase64: pcm16kBase64, locale });
        if (res?.supported === false) return "";
        text = (res?.transcript || "").trim();
        if (text) return text;
      }
    } catch {
      // Continue trying remaining locales instead of giving up early
    }
  }
  return "";
}
