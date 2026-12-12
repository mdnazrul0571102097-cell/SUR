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
    const locale = SPEECH_LOCALE_MAP[targetLanguage] || "en-US";
    utterance.lang = locale;
    utterance.rate = 0.98;
    utterance.pitch = voiceGender === "male" ? 0.88 : 1.08;

    const voices = window.speechSynthesis.getVoices();
    const langPrefix = targetLanguage.toLowerCase();
    const matching = voices.filter((v) =>
      v.lang.toLowerCase().startsWith(langPrefix)
    );
    if (matching.length > 0) {
      const gendered = matching.find((v) =>
        voiceGender === "male"
          ? /male|david|mark|daniel|rishi|hemant|tarik|maged|pablo|jorge/i.test(v.name)
          : /female|zira|samantha|google|kalpana|heera|laila|salma|monica|helena/i.test(v.name)
      );
      utterance.voice = gendered || matching[0];
    }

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
  stopAndGetTranscript: () => string;
  abort: () => void;
}

/**
 * Starts non-blocking native speech recognition alongside MediaRecorder so
 * recorded voice messages carry an accurate transcript for standalone translation.
 */
export function startLiveSpeechCapture(language: LanguageCode): LiveSpeechCapturer {
  let finalText = "";
  let interimText = "";
  let rec: SpeechRecognitionInstanceLike | null = null;

  try {
    if (typeof window !== "undefined") {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      };
      const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (Ctor) {
        rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = SPEECH_LOCALE_MAP[language] || "en-US";
        rec.onresult = (event) => {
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
        rec.onerror = () => {
          // Silently ignore unsupported / permission / offline speech capture errors
        };
        rec.start();
      }
    }
  } catch {
    rec = null;
  }

  return {
    stopAndGetTranscript: () => {
      try {
        rec?.stop();
      } catch {
        // Ignore stop errors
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
