import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type { LanguageCode } from "./store.ts";

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: "English",
  bn: "Bengali (Bangla)",
  ar: "Arabic",
  ur: "Urdu",
  hi: "Hindi",
  es: "Spanish",
};

const TRANSLATION_CACHE = new Map<
  string,
  { detectedLanguage: string; translatedText: string }
>();
const MAX_CACHE_ENTRIES = 500;

function getCachedTranslation(
  key: string
): { detectedLanguage: string; translatedText: string } | undefined {
  return TRANSLATION_CACHE.get(key);
}

function setCachedTranslation(
  key: string,
  value: { detectedLanguage: string; translatedText: string }
): void {
  if (TRANSLATION_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = TRANSLATION_CACHE.keys().next().value;
    if (oldestKey) TRANSLATION_CACHE.delete(oldestKey);
  }
  TRANSLATION_CACHE.set(key, value);
}

const TTS_CACHE = new Map<
  string,
  { audioBase64: string; mimeType: string }
>();

function setCachedTts(
  key: string,
  value: { audioBase64: string; mimeType: string }
): void {
  if (TTS_CACHE.size >= 100) {
    const oldestKey = TTS_CACHE.keys().next().value;
    if (oldestKey) TTS_CACHE.delete(oldestKey);
  }
  TTS_CACHE.set(key, value);
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedTtsClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedAiClient;
}

function getTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  if (!cachedTtsClient) {
    cachedTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedTtsClient;
}

function formatReadableGeminiError(err: unknown): Error {
  const rawMsg = err instanceof Error ? err.message : String(err || "Translation failed.");
  const lower = rawMsg.toLowerCase();
  const isAbort =
    (err instanceof Error && err.name === "AbortError") ||
    lower.includes("aborted") ||
    lower.includes("timed out") ||
    lower.includes("timeout");
  if (isAbort) {
    return new Error("Translation service is temporarily busy. Please tap again.");
  }
  const jsonMatch = rawMsg.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { error?: { message?: string } };
      if (parsed?.error?.message) {
        if (
          parsed.error.message.includes("high demand") ||
          parsed.error.message.includes("UNAVAILABLE")
        ) {
          return new Error("Translation service is temporarily busy. Please tap Translate again.");
        }
        return new Error(parsed.error.message);
      }
    } catch {
      // Fall through to string checks
    }
  }
  if (
    rawMsg.includes("503") ||
    rawMsg.includes("504") ||
    rawMsg.includes("UNAVAILABLE") ||
    rawMsg.includes("high demand")
  ) {
    return new Error("Translation service is temporarily busy. Please tap Translate again.");
  }
  return new Error(rawMsg);
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function parseJsonObjectSafe(rawText: string): {
  detectedLanguage?: string;
  translatedText?: string;
} {
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const parsed = JSON.parse(stripped || "{}") as {
    detectedLanguage?: string;
    translatedText?: string;
  };
  return parsed;
}

async function generateTextTranslation(
  ai: GoogleGenAI,
  model: string,
  text: string,
  targetName: string
): Promise<{ detectedLanguage: string; translatedText: string }> {
  const isGemini4 = model.startsWith("gemini-4-");
  const response = await withTimeout(
    ai.models.generateContent({
      model,
      contents: `Detect the language (including regional dialects, mixed languages, or Romanized scripts like Banglish, Hinglish, Arabizi, or Roman Urdu) of the following chat message and translate it into natural, idiomatic, grammatically accurate ${targetName} using the proper native script for ${targetName}.\nPreserve emojis, numbers, names, punctuation, and URLs.\n\nMessage:\n${text}`,
      config: {
        abortSignal: AbortSignal.timeout(20000),
        ...(isGemini4
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }),
        systemInstruction:
          "You are an expert multilingual chat translator fluent in Bengali, Arabic, Urdu, Hindi, English, Spanish, and colloquial dialects or Romanized transliterations. Return ONLY valid JSON with detectedLanguage (short language name in English) and translatedText (fluent, accurate translation strictly in the requested target language's native script).",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedLanguage: {
              type: Type.STRING,
              description: "Detected source language name in English, e.g. Arabic, Bengali, Hindi, Urdu, Spanish, English",
            },
            translatedText: {
              type: Type.STRING,
              description: "The natural, accurate translated text in the requested target language",
            },
          },
          required: ["detectedLanguage", "translatedText"],
        },
      },
    }),
    21000,
    "Translation request"
  );

  const raw = (response.text ?? "{}").trim();
  const parsed = parseJsonObjectSafe(raw);
  return {
    detectedLanguage: parsed.detectedLanguage || "Auto",
    translatedText: parsed.translatedText || text,
  };
}

export async function translateTextWithGemini(
  text: string,
  targetLanguage: LanguageCode
): Promise<{ detectedLanguage: string; translatedText: string }> {
  const cacheKey = `${targetLanguage}:${text}`;
  const cached = getCachedTranslation(cacheKey);
  if (cached) {
    return cached;
  }

  const ai = getAiClient();
  const targetName = LANGUAGE_NAMES[targetLanguage];
  const modelsToTry = ["gemini-4-hydrogen", "gemini-3.5-flash-lite"];

  let lastError: unknown;
  for (let i = 0; i < modelsToTry.length; i++) {
    try {
      const result = await generateTextTranslation(ai, modelsToTry[i], text, targetName);
      setCachedTranslation(cacheKey, result);
      return result;
    } catch (err) {
      lastError = err;
      if (i < modelsToTry.length - 1) {
        await sleep(250);
      }
    }
  }
  throw formatReadableGeminiError(lastError);
}

export type VoiceGender = "female" | "male";

export async function synthesizeSpeechWithGemini(
  text: string,
  targetLanguage: LanguageCode,
  voiceGender: VoiceGender = "female"
): Promise<{ audioBase64: string; mimeType: string }> {
  const cleanText = text.trim();
  const normalizedGender: VoiceGender = voiceGender === "male" ? "male" : "female";
  const cacheKey = `${targetLanguage}:${normalizedGender}:${cleanText}`;
  const cached = TTS_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }

  const ttsAi = getTtsClient();
  const targetName = LANGUAGE_NAMES[targetLanguage];
  const voiceName = normalizedGender === "male" ? "Charon" : "Kore";
  const modelsToTry = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"];

  let lastError: unknown;
  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    try {
      const response = await withTimeout(
        ttsAi.models.generateContent({
          model: modelsToTry[attempt],
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style: `Speak naturally, clearly, and warmly in a ${normalizedGender} voice in ${targetName} with accurate native pronunciation.`,
                  },
                },
              ],
            },
          ],
          config: {
            abortSignal: AbortSignal.timeout(28000),
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
        29000,
        "Speech synthesis"
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error("Voice synthesis did not return audio output.");
      }

      const result = {
        audioBase64: base64Audio,
        mimeType: "audio/wav",
      };
      setCachedTts(cacheKey, result);
      return result;
    } catch (err) {
      lastError = err;
      if (attempt < modelsToTry.length - 1) await sleep(300);
    }
  }
  throw formatReadableGeminiError(lastError);
}

export async function translateVoiceWithGemini(params: {
  audioBase64: string;
  mimeType: string;
  targetLanguage: LanguageCode;
  includeAudio?: boolean;
  voiceGender?: VoiceGender;
}): Promise<{
  transcript: string;
  detectedLanguage: string;
  translatedText: string;
  translatedAudioBase64?: string;
  translatedAudioMimeType?: string;
}> {
  const ai = getAiClient();
  const betaAi = getTtsClient(); // v1beta client required by 3.5 audio models
  const cleanBase64 = params.audioBase64.includes(",")
    ? params.audioBase64.split(",")[1]
    : params.audioBase64;
  const cleanMimeType = (params.mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";

  const audioPart = {
    inlineData: {
      mimeType: cleanMimeType,
      data: cleanBase64,
    },
  };

  let transcript = "";
  let lastTranscribeErr: unknown;
  const transcribeAttempts: Array<{ client: GoogleGenAI; model: string }> = [
    { client: betaAi, model: "gemini-3.5-transcribe" },
    { client: ai, model: "gemini-4-hydrogen" },
  ];

  for (const attempt of transcribeAttempts) {
    try {
      const transcribeResponse = await withTimeout(
        attempt.client.models.generateContent({
          model: attempt.model,
          contents: {
            parts: [
              audioPart,
              {
                text: "Transcribe all spoken speech in this voice message verbatim in its exact original spoken language and native script (including regional dialects like Bengali, Arabic, Urdu, Hindi, English, or Spanish). Do NOT translate it, do NOT add commentary, and return an empty string if there is no speech.",
              },
            ],
          },
          config: {
            abortSignal: AbortSignal.timeout(25000),
            ...(attempt.model.startsWith("gemini-4-")
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        }),
        26000,
        "Audio transcription"
      );
      transcript = (transcribeResponse.text ?? "").trim();
      if (transcript) break;
    } catch (err) {
      lastTranscribeErr = err;
      await sleep(250);
    }
  }

  if (!transcript) {
    if (lastTranscribeErr) throw formatReadableGeminiError(lastTranscribeErr);
    throw new Error("Could not detect clear speech in this voice message.");
  }

  const translation = await translateTextWithGemini(transcript, params.targetLanguage);

  let translatedAudioBase64: string | undefined;
  let translatedAudioMimeType: string | undefined;

  if (params.includeAudio !== false) {
    try {
      const speech = await synthesizeSpeechWithGemini(
        translation.translatedText,
        params.targetLanguage,
        params.voiceGender === "male" ? "male" : "female"
      );
      translatedAudioBase64 = speech.audioBase64;
      translatedAudioMimeType = speech.mimeType;
    } catch (ttsErr) {
      console.warn("Voice translation TTS fallback (returning text translation):", ttsErr);
    }
  }

  return {
    transcript,
    detectedLanguage: translation.detectedLanguage,
    translatedText: translation.translatedText,
    translatedAudioBase64,
    translatedAudioMimeType,
  };
}

export async function askSurAiWithGemini(params: {
  prompt: string;
  targetLanguage: LanguageCode;
  recentMessages?: string[];
}): Promise<{ reply: string }> {
  const ai = getAiClient();
  const targetName = LANGUAGE_NAMES[params.targetLanguage] || "English";
  const contextBlock =
    params.recentMessages && params.recentMessages.length > 0
      ? `\n\nRecent chat context (most recent last):\n${params.recentMessages.slice(-6).join("\n")}`
      : "";

  const modelsToTry = ["gemini-4-hydrogen", "gemini-3.5-flash-lite"];
  let lastError: unknown;

  for (let i = 0; i < modelsToTry.length; i++) {
    try {
      const model = modelsToTry[i];
      const isGemini4 = model.startsWith("gemini-4-");
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: `${params.prompt.trim()}${contextBlock}`,
          config: {
            abortSignal: AbortSignal.timeout(12000),
            ...(isGemini4
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }),
            systemInstruction: `You are SUR AI, a helpful, concise messaging assistant inside the SUR chat app. Help the user write replies, translate, summarize chat messages, or answer questions clearly and naturally. Default reply language: ${targetName} (unless the user explicitly writes or asks for another language). Keep answers short, clean, and ready to send in a chat.`,
          },
        }),
        12500,
        "SUR AI request"
      );

      const reply = (response.text ?? "").trim();
      if (reply) return { reply };
    } catch (err) {
      lastError = err;
      if (i < modelsToTry.length - 1) await sleep(250);
    }
  }

  throw formatReadableGeminiError(lastError);
}
