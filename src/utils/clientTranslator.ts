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

const URDU_SPECIFIC_CHAR_RE = /[ٹڈڑںےھپچژگکڈےہۓ]/;
const URDU_COMMON_WORD_RE =
  /(?:^|\s)(?:کیا|ہے|ہیں|نہیں|آپ|میں|تم|کیسے|کیسی|کہاں|کب|کیوں|ٹھیک|اچھا|شکریہ|بہت|بھی|تھا|تھی|کرو|کرنا|جاؤں|گا|گی)(?=$|\s|[؟?.,!])/;

const BANGLISH_WORD_RE =
  /\b(?:ami|tumi|apni|kemon|acho|achen|valo|bhalo|korcho|korchi|korbo|jabo|asbo|kothay|kothai|kokhon|keno|ki|khobor|taka|bari|kaj|ekhon|pore|kal|aj|ajke|bhai|vai|apu|dhonnobad|hobe|ache|nai|tomar|amar|amader|tader|khabo|khaiso|kheyecho|ghum|kotha|bolo|bolchi|dekho|suno|thik|lagche|parbo|parina|jao|aso|cholo|khub|onek|bujhchi|bujhi|jani|janina)\b/gi;

const HINGLISH_URDU_WORD_RE =
  /\b(?:kya|hai|hain|nahi|nahin|kaise|kaisa|kaisi|kahan|kab|kyun|kyunki|mera|meri|tera|tumhara|aapka|aapki|main|mein|tum|aap|hum|theek|thik|accha|achha|shukriya|dhanyawad|baat|karo|karna|jaana|jana|aana|dost|ghar|kaam|abhi|aaj|bohot|bahut|sab|kuch|chalo|batao|suno|dekho|samajh|hoon|hun|tha|thi|hoga|hogi)\b/gi;

const ARABIZI_WORD_RE =
  /\b(?:salam|marhaba|habibi|shukran|afwan|inshallah|mashallah|alhamdulillah|kifak|keefak|kayf|halak|tamam|yalla|wallah|mabrook|khalas|shlonak|shlonik|ahlan|tayyib|zain|mashaallah)\b/gi;

function detectSourceLanguageSmart(text: string): {
  code: string;
  confidentScript: boolean;
  romanized: boolean;
} {
  if (/[\u0980-\u09FF]/.test(text)) {
    return { code: "bn", confidentScript: true, romanized: false };
  }
  if (/[\u0900-\u097F]/.test(text)) {
    return { code: "hi", confidentScript: true, romanized: false };
  }
  if (/[\u0600-\u06FF]/.test(text)) {
    if (URDU_SPECIFIC_CHAR_RE.test(text) || URDU_COMMON_WORD_RE.test(text)) {
      return { code: "ur", confidentScript: true, romanized: false };
    }
    return { code: "ar", confidentScript: true, romanized: false };
  }
  if (/[ñáéíóúü¿¡]/i.test(text)) {
    return { code: "es", confidentScript: true, romanized: false };
  }

  // Check Romanized Bengali / Hindi-Urdu / Arabic chat phrases
  const banglishHits = (text.match(BANGLISH_WORD_RE) || []).length;
  const hinglishHits = (text.match(HINGLISH_URDU_WORD_RE) || []).length;
  const arabiziHits = (text.match(ARABIZI_WORD_RE) || []).length;
  const wordCount = text.split(/\s+/).filter(Boolean).length || 1;

  if (banglishHits >= 2 || (banglishHits === 1 && wordCount <= 3)) {
    if (banglishHits >= hinglishHits) {
      return { code: "bn", confidentScript: false, romanized: true };
    }
  }
  if (hinglishHits >= 2 || (hinglishHits === 1 && wordCount <= 3)) {
    return { code: "hi", confidentScript: false, romanized: true };
  }
  if (arabiziHits >= 1 && (arabiziHits >= 2 || wordCount <= 4)) {
    return { code: "ar", confidentScript: false, romanized: true };
  }

  return { code: "auto", confidentScript: false, romanized: false };
}

function matchesExpectedTargetScript(
  translated: string,
  targetLanguage: LanguageCode
): boolean {
  const clean = translated.trim();
  if (!clean) return false;
  // Pure numbers/punctuation/emojis don't need script check
  if (!/\p{L}/u.test(clean)) return true;
  if (targetLanguage === "bn") return /[\u0980-\u09FF]/.test(clean);
  if (targetLanguage === "hi") return /[\u0900-\u097F]/.test(clean);
  if (targetLanguage === "ar") {
    return /[\u0600-\u06FF]/.test(clean) && !URDU_SPECIFIC_CHAR_RE.test(clean);
  }
  if (targetLanguage === "ur") return /[\u0600-\u06FF]/.test(clean);
  if (targetLanguage === "en" || targetLanguage === "es") {
    return /[A-Za-z]/.test(clean);
  }
  return true;
}

function setCachedDirectTranslation(key: string, value: TextTranslationResult): void {
  if (DIRECT_TEXT_CACHE.size >= 400) {
    const oldest = DIRECT_TEXT_CACHE.keys().next().value;
    if (oldest) DIRECT_TEXT_CACHE.delete(oldest);
  }
  DIRECT_TEXT_CACHE.set(key, value);
}

async function fetchGtxTranslate(
  text: string,
  sl: string,
  tl: string
): Promise<{ translated: string; detected?: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      sl
    )}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as [Array<[string, string]>, unknown, string?];
    if (Array.isArray(data) && Array.isArray(data[0])) {
      const translated = data[0]
        .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
        .join("")
        .trim();
      if (translated) {
        return {
          translated,
          detected: typeof data[2] === "string" ? data[2] : undefined,
        };
      }
    }
  } catch {
    // Fall through
  } finally {
    clearTimeout(timer);
  }
  return null;
}

async function fetchClients5Translate(
  text: string,
  sl: string,
  tl: string
): Promise<{ translated: string; detected?: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(
      sl
    )}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    // clients5 returns either [["translated", "detectedLang"]] or ["translated"]
    if (Array.isArray(data) && data.length > 0) {
      const first = data[0];
      if (Array.isArray(first) && typeof first[0] === "string" && first[0].trim()) {
        return {
          translated: first[0].trim(),
          detected: typeof first[1] === "string" ? first[1] : undefined,
        };
      }
      if (typeof first === "string" && first.trim()) {
        return { translated: first.trim() };
      }
    }
  } catch {
    // Fall through
  } finally {
    clearTimeout(timer);
  }
  return null;
}

async function fetchMyMemorySingle(
  text: string,
  sourceCode: string,
  targetCode: string
): Promise<string | null> {
  if (sourceCode === targetCode) return text;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 500)
    )}&langpair=${encodeURIComponent(`${sourceCode}|${targetCode}`)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string; match?: number };
    };
    const translated = data?.responseData?.translatedText?.trim();
    if (
      translated &&
      !translated.toUpperCase().includes("INVALID LANGUAGE PAIR") &&
      !translated.toUpperCase().includes("MYMEMORY WARNING") &&
      !translated.toUpperCase().includes("PLEASE SELECT TWO DISTINCT")
    ) {
      return translated;
    }
  } catch {
    // Fall through
  } finally {
    clearTimeout(timer);
  }
  return null;
}

async function fetchLingvaTranslate(
  text: string,
  sl: string,
  tl: string
): Promise<{ translated: string; detected?: string } | null> {
  const hosts = ["https://lingva.ml", "https://lingva.lunar.icu"];
  for (const host of hosts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const url = `${host}/api/v1/${encodeURIComponent(sl)}/${encodeURIComponent(
        tl
      )}/${encodeURIComponent(text.slice(0, 500))}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        translation?: string;
        info?: { detectedSource?: string };
      };
      const translated = data?.translation?.trim();
      if (translated) {
        return {
          translated,
          detected: data?.info?.detectedSource,
        };
      }
    } catch {
      // Try next mirror
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/**
 * Direct client-side HTTPS text translation (works on standalone Android APK
 * and when a custom backend URL is not configured).
 * Supports accurate translation across all 6 languages (bn, en, ar, ur, hi, es),
 * including non-English pairs (bn <-> ar/ur/hi/es) and Romanized chat via smart
 * script detection, target-script validation, and English semantic pivot.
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

  const detectedGuess = detectSourceLanguageSmart(clean);
  const explicitSl = detectedGuess.confidentScript ? detectedGuess.code : "auto";
  const isDifferentSourceAndTarget =
    detectedGuess.code !== "auto" && detectedGuess.code !== targetLanguage;

  const acceptIfValid = (
    translated: string | undefined,
    detectedCode: string | undefined
  ): TextTranslationResult | null => {
    if (!translated) return null;
    const out = translated.trim();
    if (!out) return null;
    if (!matchesExpectedTargetScript(out, targetLanguage)) return null;
    // If source is clearly a different language than target, reject unchanged echo
    if (
      isDifferentSourceAndTarget &&
      out.toLowerCase() === clean.toLowerCase() &&
      /\p{L}/u.test(clean)
    ) {
      return null;
    }
    const result: TextTranslationResult = {
      detectedLanguage: normalizeLanguageLabel(
        detectedCode && detectedCode !== "auto" ? detectedCode : detectedGuess.code
      ),
      translatedText: out,
    };
    setCachedDirectTranslation(cacheKey, result);
    return result;
  };

  // Helper: 2-step English semantic pivot (great for Banglish/Hinglish -> ar/ur/hi/es
  // and whenever direct non-English -> non-English returns transliteration or fails).
  const tryPivotViaEnglish = async (
    translator: (t: string, sl: string, tl: string) => Promise<{ translated: string; detected?: string } | null>,
    sourceSl: string
  ): Promise<TextTranslationResult | null> => {
    if (targetLanguage === "en") return null;
    const toEn = await translator(clean, sourceSl, "en");
    if (!toEn?.translated) return null;
    const fromEn = await translator(toEn.translated, "en", targetLanguage);
    return acceptIfValid(fromEn?.translated, toEn.detected || sourceSl);
  };

  // Provider 1: Google Translate GTX
  // For Romanized non-English (e.g., Banglish -> Arabic/Urdu/Hindi/Spanish), pivot via English
  // first so GTX translates meaning accurately instead of phonetically spelling Banglish in Arabic/Hindi!
  if (detectedGuess.romanized && targetLanguage !== "en") {
    const pivoted = await tryPivotViaEnglish(fetchGtxTranslate, "auto");
    if (pivoted) return pivoted;
  }

  const gtxDirect = await fetchGtxTranslate(clean, explicitSl, targetLanguage);
  const gtxAccepted = acceptIfValid(gtxDirect?.translated, gtxDirect?.detected || explicitSl);
  if (gtxAccepted) return gtxAccepted;

  // If explicit source failed or returned wrong script, retry GTX with English pivot
  if (targetLanguage !== "en" && explicitSl !== "en") {
    const gtxPivot = await tryPivotViaEnglish(fetchGtxTranslate, explicitSl);
    if (gtxPivot) return gtxPivot;
  }

  // Provider 2: Google clients5 neural endpoint
  const c5Direct = await fetchClients5Translate(clean, explicitSl, targetLanguage);
  const c5Accepted = acceptIfValid(c5Direct?.translated, c5Direct?.detected || explicitSl);
  if (c5Accepted) return c5Accepted;

  if (targetLanguage !== "en" && explicitSl !== "en") {
    const c5Pivot = await tryPivotViaEnglish(fetchClients5Translate, explicitSl);
    if (c5Pivot) return c5Pivot;
  }

  // Provider 3: MyMemory REST API
  // MyMemory has strong English pairs but weak direct bn|ar, bn|ur, bn|hi, ar|bn, hi|bn pairs,
  // so ALWAYS pivot via English when neither source nor target is English!
  const mmSource =
    detectedGuess.code !== "auto"
      ? detectedGuess.code
      : targetLanguage === "en"
        ? "bn"
        : "en";
  if (mmSource !== "en" && targetLanguage !== "en") {
    const enMid = await fetchMyMemorySingle(clean, mmSource, "en");
    if (enMid) {
      const mmFinal = await fetchMyMemorySingle(enMid, "en", targetLanguage);
      const mmAccepted = acceptIfValid(mmFinal || undefined, mmSource);
      if (mmAccepted) return mmAccepted;
    }
  } else {
    const mmOut = await fetchMyMemorySingle(clean, mmSource, targetLanguage);
    const mmAccepted = acceptIfValid(mmOut || undefined, mmSource);
    if (mmAccepted) return mmAccepted;
  }

  // Provider 4: Lingva public mirrors (direct + English pivot)
  const lingvaDirect = await fetchLingvaTranslate(clean, explicitSl, targetLanguage);
  const lingvaAccepted = acceptIfValid(
    lingvaDirect?.translated,
    lingvaDirect?.detected || explicitSl
  );
  if (lingvaAccepted) return lingvaAccepted;

  if (targetLanguage !== "en" && explicitSl !== "en") {
    const lingvaPivot = await tryPivotViaEnglish(fetchLingvaTranslate, explicitSl);
    if (lingvaPivot) return lingvaPivot;
  }

  // If GTX returned a non-empty fallback (e.g. source and target were already same language), return it cleanly
  if (gtxDirect?.translated) {
    const sameLangFallback: TextTranslationResult = {
      detectedLanguage: normalizeLanguageLabel(gtxDirect.detected || explicitSl),
      translatedText: gtxDirect.translated,
    };
    setCachedDirectTranslation(cacheKey, sameLangFallback);
    return sameLangFallback;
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
        /male|david|mark|daniel|rishi|prabhat|hemant|madhur|asad|salman|tarik|maged|majed|hamed|shakir|hamdan|fahed|jamal|bassel|omar|naayf|pablo|jorge|diego|alvaro|bnd|bnm|bnb|bdb|bap|iom|tpd|gbb|gbd|end|ene|hid|hie|hib|ard|arc|arb|arm|sbm|egm|aem|urm|urd|urb|urc|eed|eeb|esd|esb/i;
      const femaleRe =
        /female|zira|samantha|neerja|tanishaa|kalpana|swara|heera|uzma|laila|salma|zariyah|mariam|zeina|fatima|amira|rana|hoda|amina|monica|helena|elvira|bnf|bnc|bne|bna|ban|bda|sfg|tpf|iob|gba|ena|hia|hic|hif|ara|are|arf|arz|arx|sbf|urf|ura|eea|eec|esf|esa/i;
      const naturalRe = /natural|neural|wavenet|online|google|network/i;
      const southAsiaRe = /bn-bd|bn_bd|en-in|en_in|hi-in|ur-pk|ar-sa|ar-xa/i;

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

    // Keep pitch completely natural when matched; use a gentle, non-robotic male pitch for female-only fallbacks
    utterance.pitch =
      voiceGender === "male"
        ? matchedExplicitGender
          ? 1.0
          : targetLanguage === "ar"
            ? 0.83
            : 0.86
        : matchedExplicitGender
          ? 1.0
          : 1.02;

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
  isAvailable?: () => Promise<{
    available?: boolean;
    supportsAudioSource?: boolean;
    supportsAutoDetect?: boolean;
  }>;
  transcribePcm: (opts: {
    pcmBase64: string;
    locale: string;
    autoDetect?: boolean;
  }) => Promise<{
    transcript?: string;
    confidence?: number;
    detectedLanguage?: string;
    supported?: boolean;
    errorCode?: number;
  }>;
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
        // apply a gentle, natural male shift (0.86 default, 0.82 for Arabic) so it sounds warm and human.
        if (voiceGender === "male" && nativeRes.matchedGender === false) {
          const maleShifted = await convertAudioToMaleVoice(
            nativeRes.audioBase64,
            mime,
            targetLanguage === "ar" ? 0.82 : 0.86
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

  // 2) Direct HTTPS Google Translate TTS (female natively -> clear natural male shift when Male selected)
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
          targetLanguage === "ar" ? 0.82 : 0.86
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

function scoreNativeTranscriptCandidate(
  text: string,
  locale: string,
  confidence: number,
  preferredLocale: string,
  targetLocale: string
): number {
  const clean = text.trim();
  if (!clean) return -1000;
  const baseLang = locale.toLowerCase().split("-")[0] as LanguageCode;
  let score = 0;

  // Native SpeechRecognizer confidence (0..1) is our strongest signal
  if (typeof confidence === "number" && confidence >= 0 && confidence <= 1) {
    score += confidence * 100;
  } else {
    score += 48;
  }

  // Reward authentic script match for non-Latin locales (bn, ar, hi, ur)
  if (baseLang === "bn") {
    score += /[\u0980-\u09FF]/.test(clean) ? 28 : -35;
  } else if (baseLang === "hi") {
    score += /[\u0900-\u097F]/.test(clean) ? 28 : -35;
  } else if (baseLang === "ar") {
    score += /[\u0600-\u06FF]/.test(clean) ? 28 : -35;
  } else if (baseLang === "ur") {
    score += /[\u0600-\u06FF]/.test(clean) ? 26 : -35;
  } else if (baseLang === "es") {
    score += /[A-Za-zñáéíóúü]/i.test(clean) ? 14 : -25;
  } else if (baseLang === "en") {
    // English SpeechRecognizer tends to phonetically hallucinate non-English speech with lower confidence;
    // avoid giving English an unfair head start unless confidence is genuinely high.
    score += /[A-Za-z]/.test(clean) ? 8 : -25;
  }

  // Mild tie-breaker for user's preferred spoken language
  if (locale === preferredLocale) {
    score += 10;
  }
  // Slight penalty if recognizer matched the target language (users usually speak a different source language)
  if (targetLocale && locale === targetLocale) {
    score -= 12;
  }

  // Reward fuller multi-word utterances slightly over single-syllable misfires
  const words = clean.split(/\s+/).filter(Boolean).length;
  score += Math.min(words, 6) * 2.5;
  return score;
}

/**
 * Uses the native Android 13+ SpeechRecognizer audio-source plugin (SurSpeech)
 * to transcribe recorded/received 16kHz PCM voice messages in standalone APK mode.
 * Supports Android 14+ multi-language auto-detection and confidence-ranked locale probing
 * so speaking Bengali, Arabic, Hindi, Urdu, Spanish, or English is accurately recognized
 * regardless of the App UI language.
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

  const waitMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

  let bestTranscript = "";
  let bestScore = -Infinity;

  // 1) Try Android 14+ built-in multi-language auto-detection first (single fast pass!)
  try {
    const avail = typeof plugin.isAvailable === "function" ? await plugin.isAvailable() : null;
    if (avail?.supportsAutoDetect) {
      const autoRes = await plugin.transcribePcm({
        pcmBase64: pcm16kBase64,
        locale: SPEECH_LOCALE_MAP[spokenLanguageHint] || "bn-BD",
        autoDetect: true,
      });
      if (autoRes?.supported === false) return "";
      const autoText = (autoRes?.transcript || "").trim();
      const autoConf = typeof autoRes?.confidence === "number" ? autoRes.confidence : -1;
      const autoHasNonLatin = /[\u0980-\u09FF\u0900-\u097F\u0600-\u06FF]/.test(autoText);
      if (autoText && (autoConf >= 0.72 || (autoHasNonLatin && autoConf !== 0))) {
        return autoText;
      }
      if (autoText) {
        bestTranscript = autoText;
        bestScore = scoreNativeTranscriptCandidate(
          autoText,
          autoRes?.detectedLanguage || SPEECH_LOCALE_MAP[spokenLanguageHint] || "en-US",
          autoConf,
          SPEECH_LOCALE_MAP[spokenLanguageHint] || "bn-BD",
          targetLanguage ? SPEECH_LOCALE_MAP[targetLanguage] : ""
        );
      }
      await waitMs(220);
    }
  } catch {
    // Fall through to confidence-ranked multi-locale probe
  }

  // 2) Confidence-ranked multi-locale probe across all 6 SUR languages
  const preferredLocale = SPEECH_LOCALE_MAP[spokenLanguageHint] || "bn-BD";
  const targetLocale = targetLanguage ? SPEECH_LOCALE_MAP[targetLanguage] : "";
  const baseOrder = ["bn-BD", "ar-SA", "hi-IN", "ur-PK", "en-US", "es-ES"];

  const candidateLocales: string[] = [];
  if (preferredLocale && preferredLocale !== targetLocale) {
    candidateLocales.push(preferredLocale);
  }
  for (const loc of baseOrder) {
    if (loc !== targetLocale && !candidateLocales.includes(loc)) {
      candidateLocales.push(loc);
    }
  }
  if (targetLocale && !candidateLocales.includes(targetLocale)) {
    candidateLocales.push(targetLocale);
  }

  for (let i = 0; i < candidateLocales.length; i++) {
    const locale = candidateLocales[i];
    if (i > 0) {
      // Allow Android SpeechRecognizer teardown to complete before next session
      await waitMs(240);
    }
    try {
      let res = await plugin.transcribePcm({ pcmBase64: pcm16kBase64, locale });
      if (res?.supported === false) return "";

      // Retry same locale once if Android recognizer was briefly busy (ERROR_RECOGNIZER_BUSY = 8)
      if (!res?.transcript?.trim() && res?.errorCode === 8) {
        await waitMs(480);
        res = await plugin.transcribePcm({ pcmBase64: pcm16kBase64, locale });
        if (res?.supported === false) return "";
      }

      const text = (res?.transcript || "").trim();
      if (!text) continue;

      const conf = typeof res?.confidence === "number" ? res.confidence : -1;
      const score = scoreNativeTranscriptCandidate(
        text,
        locale,
        conf,
        preferredLocale,
        targetLocale
      );

      if (score > bestScore) {
        bestScore = score;
        bestTranscript = text;
      }

      // Fast early-exit ONLY when recognizer is genuinely confident AND script matches the locale:
      // - Non-Latin locales (bn/ar/hi/ur): confidence >= 0.78 with matching native script
      // - Latin locales (en/es): confidence >= 0.88 (prevents phonetic English hallucinations from short-circuiting!)
      const isLatinLocale = locale.startsWith("en") || locale.startsWith("es");
      const matchesNativeScript =
        (locale.startsWith("bn") && /[\u0980-\u09FF]/.test(text)) ||
        (locale.startsWith("hi") && /[\u0900-\u097F]/.test(text)) ||
        ((locale.startsWith("ar") || locale.startsWith("ur")) && /[\u0600-\u06FF]/.test(text));

      if (!isLatinLocale && matchesNativeScript && conf >= 0.78) {
        return text;
      }
      if (isLatinLocale && conf >= 0.88) {
        return text;
      }
    } catch {
      // Continue trying remaining locales
    }
  }

  return bestTranscript;
}
