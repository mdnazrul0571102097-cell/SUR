import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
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

const TTS_LOCALE_MAP: Record<LanguageCode, string> = {
  bn: "bn-BD",
  en: "en-IN",
  ar: "ar-EG",
  ur: "ur-PK",
  hi: "hi-IN",
  es: "es-ES",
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
  const ttsLocale = TTS_LOCALE_MAP[targetLanguage] || "en-IN";
  const voiceCandidates =
    normalizedGender === "male" ? ["Puck", "Charon"] : ["Zephyr", "Kore"];
  const modelsToTry = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"];
  const humanStyle =
    normalizedGender === "male"
      ? `Speak like a real, warm, friendly South Asian / Bangladeshi man having a natural everyday conversation in ${targetName}. Use lively, authentic human intonation, natural normal conversational pace and pitch, gentle phrasing, and clear native pronunciation — never robotic, flat, or monotone.`
      : `Speak like a real, warm, friendly South Asian / Bangladeshi woman having a natural everyday conversation in ${targetName}. Use lively, authentic human intonation, natural normal conversational pace and pitch, gentle phrasing, and clear native pronunciation — never robotic, flat, or monotone.`;

  let lastError: unknown;
  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const model = modelsToTry[attempt];
    const voiceName = voiceCandidates[attempt % voiceCandidates.length];
    try {
      let base64Audio: string | undefined;

      // Preferred v1beta Interactions API for gemini-3.8 TTS (returns complete natural 24kHz WAV)
      const interactionsApi = (
        ttsAi as unknown as {
          interactions?: {
            create?: (req: Record<string, unknown>) => Promise<{
              output_audio?: { data?: string };
              outputs?: Array<{ type?: string; data?: string }>;
            }>;
          };
        }
      ).interactions;

      if (interactionsApi && typeof interactionsApi.create === "function") {
        try {
          const interaction = await withTimeout(
            interactionsApi.create({
              model,
              input: [
                {
                  type: "text",
                  text: cleanText,
                  annotations: [
                    {
                      type: "speech_metadata",
                      style: humanStyle,
                    },
                  ],
                },
              ],
              response_format: { type: "audio" },
              generation_config: {
                speech_config: [{ language: ttsLocale, voice: voiceName }],
              },
              store: false,
            }),
            29000,
            "Speech synthesis"
          );
          base64Audio =
            interaction.output_audio?.data ||
            interaction.outputs?.find((o) => o?.type === "audio" && typeof o.data === "string")
              ?.data;
        } catch (interErr) {
          lastError = interErr;
        }
      }

      // Secondary fallback to generateContent if Interactions API returned no audio
      if (!base64Audio) {
        const response = await withTimeout(
          ttsAi.models.generateContent({
            model,
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: cleanText,
                    speechMetadata: {
                      style: humanStyle,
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
        base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      }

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

  // Fallback to Google Translate TTS HTTPS MP3 so translated voice notes never degrade into plain text
  try {
    const chunks = splitSpeechChunks(cleanText, 180);
    const buffers: Buffer[] = [];
    for (const chunk of chunks) {
      const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(
        targetLanguage
      )}&q=${encodeURIComponent(chunk)}`;
      const res = await fetch(ttsUrl, {
        signal: AbortSignal.timeout(10000),
        headers: {
          "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36",
        },
      });
      if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 100) buffers.push(buf);
    }
    if (buffers.length > 0) {
      const mergedMp3 = Buffer.concat(buffers);
      if (normalizedGender === "male") {
        const maleWavBase64 = await convertMp3ToMaleWav(mergedMp3);
        if (maleWavBase64) {
          const fallbackResult = {
            audioBase64: maleWavBase64,
            mimeType: "audio/wav",
          };
          setCachedTts(cacheKey, fallbackResult);
          return fallbackResult;
        }
      }
      const fallbackResult = {
        audioBase64: mergedMp3.toString("base64"),
        mimeType: "audio/mpeg",
      };
      setCachedTts(cacheKey, fallbackResult);
      return fallbackResult;
    }
  } catch {
    // Throw original Gemini error below
  }

  throw formatReadableGeminiError(lastError);
}

async function convertMp3ToMaleWav(mp3Buf: Buffer): Promise<string | null> {
  const tmpDir = os.tmpdir();
  const id = `sur_male_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inputPath = path.join(tmpDir, `${id}.mp3`);
  const outputPath = path.join(tmpDir, `${id}.wav`);
  try {
    await fs.writeFile(inputPath, mp3Buf);
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        inputPath,
        "-vn",
        "-ac",
        "1",
        "-af",
        "aresample=24000,asetrate=24000*0.86,aresample=24000,atempo=1.163,equalizer=f=180:t=q:w=1.2:g=3,lowpass=f=7600",
        "-c:a",
        "pcm_s16le",
        outputPath,
      ],
      { timeout: 10000 }
    );
    const wavBuf = await fs.readFile(outputPath);
    if (wavBuf.length <= 44) return null;
    return wavBuf.toString("base64");
  } catch {
    return null;
  } finally {
    await fs.rm(inputPath, { force: true }).catch(() => {});
    await fs.rm(outputPath, { force: true }).catch(() => {});
  }
}

function splitSpeechChunks(text: string, maxLen: number): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return [clean];
  const chunks: string[] = [];
  let remaining = clean;
  while (remaining.length > maxLen) {
    let splitIdx = remaining.lastIndexOf(" ", maxLen);
    if (splitIdx < Math.floor(maxLen * 0.4)) splitIdx = maxLen;
    chunks.push(remaining.slice(0, splitIdx).trim());
    remaining = remaining.slice(splitIdx).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks.slice(0, 6);
}

const execFileAsync = promisify(execFile);

function normalizeAudioMimeType(rawMime: string | undefined): string {
  const base = (rawMime || "audio/webm").split(";")[0].trim().toLowerCase();
  if (!base) return "audio/webm";
  if (base === "audio/x-m4a" || base === "audio/m4a" || base === "audio/mp4a-latm") {
    return "audio/mp4";
  }
  if (base === "audio/x-wav" || base === "audio/wave" || base === "audio/vnd.wave") {
    return "audio/wav";
  }
  if (base === "audio/mp3") {
    return "audio/mpeg";
  }
  if (base === "audio/opus") {
    return "audio/ogg";
  }
  if (base.startsWith("video/webm")) {
    return "audio/webm";
  }
  if (base.startsWith("video/mp4")) {
    return "audio/mp4";
  }
  return base;
}

function extensionForMime(mimeType: string): string {
  if (mimeType.includes("wav")) return ".wav";
  if (mimeType.includes("mp4") || mimeType.includes("aac")) return ".m4a";
  if (mimeType.includes("ogg") || mimeType.includes("opus")) return ".ogg";
  if (mimeType.includes("mpeg") || mimeType.includes("mp3")) return ".mp3";
  if (mimeType.includes("3gp")) return ".3gp";
  return ".webm";
}

function cleanTranscriptText(raw: string): string {
  const trimmed = raw
    .trim()
    .replace(/^```(?:\w+)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/^["'`]+|["'`]+$/g, "")
    .trim();
  if (!trimmed) return "";
  // Ignore pure non-speech markers like "[silence]" or "(no speech)"
  if (/^[\[\(]\s*(?:no speech|silence|inaudible|background noise|music|blank_audio|empty)\s*[\]\)]$/i.test(trimmed)) {
    return "";
  }
  if (/^(?:no speech detected\.?|silence\.?|none\.?|empty\.?)$/i.test(trimmed)) {
    return "";
  }
  return trimmed;
}

function extractTranscriptFromResponse(response: unknown): string {
  const resp = response as {
    text?: string;
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          audioTranscription?: { text?: string } | string;
        }>;
      };
    }>;
  };
  const parts = resp?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts) && parts.length > 0) {
    const collected: string[] = [];
    for (const part of parts) {
      if (typeof part?.text === "string" && part.text.trim()) {
        collected.push(part.text.trim());
      } else if (typeof part?.audioTranscription === "string" && part.audioTranscription.trim()) {
        collected.push(part.audioTranscription.trim());
      } else if (
        part?.audioTranscription &&
        typeof part.audioTranscription === "object" &&
        typeof part.audioTranscription.text === "string" &&
        part.audioTranscription.text.trim()
      ) {
        collected.push(part.audioTranscription.text.trim());
      }
    }
    const joined = cleanTranscriptText(collected.join(" "));
    if (joined) return joined;
  }
  return cleanTranscriptText(typeof resp?.text === "string" ? resp.text : "");
}

async function transcodeAudioToNormalizedWav(
  cleanBase64: string,
  cleanMimeType: string
): Promise<string | null> {
  const tmpDir = os.tmpdir();
  const id = `sur_tr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inputPath = path.join(tmpDir, `${id}${extensionForMime(cleanMimeType)}`);
  const outputPath = path.join(tmpDir, `${id}.wav`);
  try {
    await fs.writeFile(inputPath, Buffer.from(cleanBase64, "base64"));
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        inputPath,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-af",
        "highpass=f=70,dynaudnorm=f=150:g=15:m=12",
        "-c:a",
        "pcm_s16le",
        outputPath,
      ],
      { timeout: 12000 }
    );
    const wavBuf = await fs.readFile(outputPath);
    if (wavBuf.length <= 44) return null;
    return wavBuf.toString("base64");
  } catch {
    return null;
  } finally {
    await fs.rm(inputPath, { force: true }).catch(() => {});
    await fs.rm(outputPath, { force: true }).catch(() => {});
  }
}

async function runTranscriptionAttempts(
  ai: GoogleGenAI,
  betaAi: GoogleGenAI,
  audioPart: { inlineData: { mimeType: string; data: string } }
): Promise<{ transcript: string; lastErr: unknown }> {
  let transcript = "";
  let lastErr: unknown;
  const promptText =
    "Listen carefully to this voice message and transcribe every spoken word verbatim in its original spoken language and native script (including Bengali, English, Arabic, Urdu, Hindi, Spanish, or regional dialects). Even if the speaker is quiet, fast, accented, or there is mild background noise, accurately transcribe the spoken words. Output ONLY the spoken words with no extra commentary.";

  const attempts: Array<{ client: GoogleGenAI; model: string }> = [
    { client: ai, model: "gemini-3.5-transcribe" },
    { client: ai, model: "gemini-4-hydrogen" },
    { client: betaAi, model: "gemini-3.5-transcribe" },
    { client: ai, model: "gemini-3.5-flash-lite" },
  ];

  for (const attempt of attempts) {
    try {
      const transcribeResponse = await withTimeout(
        attempt.client.models.generateContent({
          model: attempt.model,
          contents: {
            parts: [
              audioPart,
              { text: promptText },
            ],
          },
          config: {
            abortSignal: AbortSignal.timeout(24000),
            ...(attempt.model.startsWith("gemini-4-")
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : attempt.model === "gemini-3.5-flash-lite"
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
                : {}),
          },
        }),
        25000,
        "Audio transcription"
      );
      transcript = extractTranscriptFromResponse(transcribeResponse);
      if (transcript) return { transcript, lastErr: undefined };
    } catch (err) {
      lastErr = err;
      await sleep(200);
    }
  }
  return { transcript, lastErr };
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
  const betaAi = getTtsClient();
  const cleanBase64 = params.audioBase64.includes(",")
    ? params.audioBase64.split(",")[1].trim()
    : params.audioBase64.trim();
  const cleanMimeType = normalizeAudioMimeType(params.mimeType);

  // Normalize non-WAV containers (WebM/M4A/OGG from Android/iOS MediaRecorder) up front
  // into clean 16kHz mono loudness-normalized WAV so transcription is fast and consistent.
  let activeAudioPart = {
    inlineData: {
      mimeType: cleanMimeType,
      data: cleanBase64,
    },
  };
  let alreadyNormalized = cleanMimeType === "audio/wav";
  if (!alreadyNormalized) {
    const preNormalizedWav = await transcodeAudioToNormalizedWav(
      cleanBase64,
      cleanMimeType
    );
    if (preNormalizedWav) {
      activeAudioPart = {
        inlineData: {
          mimeType: "audio/wav",
          data: preNormalizedWav,
        },
      };
      alreadyNormalized = true;
    }
  }

  let { transcript, lastErr: lastTranscribeErr } = await runTranscriptionAttempts(
    ai,
    betaAi,
    activeAudioPart
  );

  // If still empty and we haven't transcoded/normalized yet (e.g. quiet WAV), normalize and retry.
  if (!transcript && !alreadyNormalized) {
    const normalizedWavBase64 = await transcodeAudioToNormalizedWav(
      cleanBase64,
      cleanMimeType
    );
    if (normalizedWavBase64) {
      activeAudioPart = {
        inlineData: {
          mimeType: "audio/wav",
          data: normalizedWavBase64,
        },
      };
      const retry = await runTranscriptionAttempts(ai, betaAi, activeAudioPart);
      transcript = retry.transcript;
      if (retry.lastErr) lastTranscribeErr = retry.lastErr;
    }
  }

  let detectedLanguage = "Auto";
  let translatedText = "";

  if (!transcript) {
    // Final direct multimodal audio-to-translation attempt (transcribe + translate in one pass)
    try {
      const targetName = LANGUAGE_NAMES[params.targetLanguage];
      const directResp = await withTimeout(
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: {
            parts: [
              activeAudioPart,
              {
                text: `Listen carefully to this voice message. Transcribe the exact spoken words in their original language, detect the spoken language, and translate the message into natural ${targetName} in native script. Return JSON with transcript, detectedLanguage, and translatedText.`,
              },
            ],
          },
          config: {
            abortSignal: AbortSignal.timeout(24000),
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                transcript: { type: Type.STRING },
                detectedLanguage: { type: Type.STRING },
                translatedText: { type: Type.STRING },
              },
              required: ["transcript", "detectedLanguage", "translatedText"],
            },
          },
        }),
        25000,
        "Direct voice translation"
      );
      const rawJson = (directResp.text ?? "{}").trim();
      const parsed = JSON.parse(
        rawJson.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim() || "{}"
      ) as {
        transcript?: string;
        detectedLanguage?: string;
        translatedText?: string;
      };
      transcript = cleanTranscriptText(parsed.transcript || "");
      translatedText = cleanTranscriptText(parsed.translatedText || "");
      detectedLanguage = parsed.detectedLanguage || "Auto";
    } catch (directErr) {
      lastTranscribeErr = directErr;
    }
  }

  if (!transcript && !translatedText) {
    if (lastTranscribeErr) throw formatReadableGeminiError(lastTranscribeErr);
    throw new Error("Could not detect clear speech in this voice message.");
  }

  if (!translatedText) {
    const translation = await translateTextWithGemini(transcript, params.targetLanguage);
    detectedLanguage = translation.detectedLanguage;
    translatedText = translation.translatedText;
  } else if (!transcript) {
    transcript = translatedText;
  }

  let translatedAudioBase64: string | undefined;
  let translatedAudioMimeType: string | undefined;

  if (params.includeAudio !== false) {
    try {
      const speech = await synthesizeSpeechWithGemini(
        translatedText,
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
    detectedLanguage,
    translatedText,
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
