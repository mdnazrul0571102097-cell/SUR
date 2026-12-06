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

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function formatReadableGeminiError(err: unknown): Error {
  const rawMsg = err instanceof Error ? err.message : String(err || "Translation failed.");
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
    rawMsg.includes("high demand") ||
    rawMsg.includes("timed out")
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
      contents: `Detect the language of the following chat message and translate it naturally into ${targetName}. Keep the tone conversational and preserve meaning.\n\nMessage:\n${text}`,
      config: {
        abortSignal: AbortSignal.timeout(9000),
        ...(isGemini4
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }),
        systemInstruction:
          "You are an accurate multilingual chat translator. Return only JSON with detectedLanguage (short language name in English) and translatedText (natural translation in the requested target language).",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedLanguage: {
              type: Type.STRING,
              description: "Detected source language name in English, e.g. Arabic, Bengali, Hindi, English",
            },
            translatedText: {
              type: Type.STRING,
              description: "The translated text in the requested target language",
            },
          },
          required: ["detectedLanguage", "translatedText"],
        },
      },
    }),
    9500,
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
  // Prioritize gemini-3.1-flash-lite (ThinkingLevel.MINIMAL) for instant low-latency chat translation,
  // with gemini-4-hydrogen as fallback so gateway timeouts never occur.
  const modelsToTry = ["gemini-3.1-flash-lite", "gemini-4-hydrogen"];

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

export async function synthesizeSpeechWithGemini(
  text: string,
  targetLanguage: LanguageCode
): Promise<{ audioBase64: string; mimeType: string }> {
  const ttsAi = getTtsClient();
  const targetName = LANGUAGE_NAMES[targetLanguage];

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await withTimeout(
        ttsAi.models.generateContent({
          model: "gemini-3.8-flash-lite-tts",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text,
                  speechMetadata: {
                    style: `Clear, natural, warm ${targetName} conversational voice`,
                  },
                },
              ],
            },
          ],
          config: {
            abortSignal: AbortSignal.timeout(12000),
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Kore" },
              },
            },
          },
        }),
        12500,
        "Speech synthesis"
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error("Voice synthesis did not return audio output.");
      }

      return {
        audioBase64: base64Audio,
        mimeType: "audio/wav",
      };
    } catch (err) {
      lastError = err;
      if (attempt === 0) await sleep(300);
    }
  }
  throw formatReadableGeminiError(lastError);
}

export async function translateVoiceWithGemini(params: {
  audioBase64: string;
  mimeType: string;
  targetLanguage: LanguageCode;
  includeAudio?: boolean;
}): Promise<{
  transcript: string;
  detectedLanguage: string;
  translatedText: string;
  translatedAudioBase64?: string;
  translatedAudioMimeType?: string;
}> {
  const ai = getAiClient();
  const betaAi = getTtsClient(); // v1beta client required by 3.x/3.5 audio models
  const cleanBase64 = params.audioBase64.includes(",")
    ? params.audioBase64.split(",")[1]
    : params.audioBase64;

  const audioPart = {
    inlineData: {
      mimeType: params.mimeType || "audio/webm",
      data: cleanBase64,
    },
  };

  let transcript = "";
  let lastTranscribeErr: unknown;
  const transcribeAttempts: Array<{ client: GoogleGenAI; model: string }> = [
    { client: betaAi, model: "gemini-3.5-transcribe" },
    { client: ai, model: "gemini-3.1-flash-lite" },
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
                text: "Transcribe this voice message accurately in its original spoken language. Return only the transcription text.",
              },
            ],
          },
          config: {
            abortSignal: AbortSignal.timeout(15000),
          },
        }),
        15500,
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
    throw new Error("Could not transcribe speech from this voice message.");
  }

  const translation = await translateTextWithGemini(transcript, params.targetLanguage);

  let translatedAudioBase64: string | undefined;
  let translatedAudioMimeType: string | undefined;

  if (params.includeAudio !== false) {
    const speech = await synthesizeSpeechWithGemini(
      translation.translatedText,
      params.targetLanguage
    );
    translatedAudioBase64 = speech.audioBase64;
    translatedAudioMimeType = speech.mimeType;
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

  const modelsToTry = ["gemini-3.1-flash-lite", "gemini-4-hydrogen"];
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
