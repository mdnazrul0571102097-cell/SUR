package com.sur.messaging;

import android.content.Context;
import android.content.Intent;
import android.media.AudioFormat;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

@CapacitorPlugin(name = "SurSpeech")
public class SurSpeechPlugin extends Plugin {

    private static final String[] MALE_VOICE_TOKENS = {
        "bn-in-x-bnd", "bn-in-x-bnm", "bn-in-x-bnb", "bn-bd-x-bap", "bn-bd-x-bnm", "bn-bd-x-bdb",
        "en-us-x-iom", "en-us-x-tpd", "en-us-x-iol",
        "en-gb-x-gbb", "en-gb-x-gbd", "en-gb-x-rjs",
        "en-in-x-end", "en-in-x-ene", "en-au-x-aub", "en-au-x-aud",
        "hi-in-x-hid", "hi-in-x-hie", "hi-in-x-him", "hi-in-x-hib",
        "ar-xa-x-arb", "ar-xa-x-arc", "ar-xa-x-ard", "ar-xa-x-arm",
        "ar-sa-x-sbm", "ar-sa-x-ard", "ar-eg-x-egm", "ar-ae-x-aem",
        "ur-pk-x-urm", "ur-pk-x-urd", "ur-pk-x-urb", "ur-pk-x-urc", "ur-in-x-urm",
        "es-es-x-eed", "es-es-x-eeb", "es-us-x-esd", "es-us-x-esb", "es-us-x-esm",
        "male", "_m_", "-m-", "david", "mark", "daniel", "rishi", "prabhat",
        "hemant", "madhur", "asad", "salman", "tarik", "maged", "majed",
        "hamed", "shakir", "hamdan", "fahed", "jamal", "bassel", "omar", "naayf",
        "jorge", "pablo", "diego", "alvaro"
    };

    private static final String[] FEMALE_VOICE_TOKENS = {
        "bn-in-x-bnf", "bn-in-x-bnc", "bn-in-x-bne", "bn-in-x-bna", "bn-bd-x-ban", "bn-bd-x-bda",
        "en-us-x-sfg", "en-us-x-tpf", "en-us-x-iob", "en-us-x-iog",
        "en-gb-x-gba", "en-gb-x-gbc", "en-in-x-ena", "en-in-x-enc",
        "hi-in-x-hia", "hi-in-x-hic", "hi-in-x-hif",
        "ar-xa-x-ara", "ar-xa-x-are", "ar-xa-x-arf", "ar-xa-x-arz", "ar-xa-x-arx",
        "ar-sa-x-sbf", "ar-eg-x-egf", "ar-ae-x-aef",
        "ur-pk-x-urf", "ur-pk-x-ura", "ur-in-x-urf",
        "es-es-x-eea", "es-es-x-eec", "es-us-x-esf", "es-us-x-esa",
        "female", "_f_", "-f-", "zira", "samantha", "kalpana", "swara", "neerja", "tanishaa",
        "heera", "uzma", "laila", "salma", "zariyah", "mariam", "zeina", "fatima", "amira", "rana", "hoda", "amina",
        "monica", "helena", "elvira"
    };

    private boolean matchesAnyToken(String lowerName, String[] tokens) {
        for (String token : tokens) {
            if (lowerName.contains(token)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Picks the best Android TTS Voice matching target locale and requested gender.
     * Returns true ONLY if an explicitly gender-matched voice was found and applied.
     */
    private boolean selectBestGenderedVoice(TextToSpeech engine, Locale targetLocale, boolean wantMale) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) {
            return false;
        }
        try {
            Set<Voice> voices = engine.getVoices();
            if (voices == null || voices.isEmpty()) {
                return false;
            }
            String targetLang = targetLocale.getLanguage() != null
                ? targetLocale.getLanguage().toLowerCase(Locale.US)
                : "en";
            String targetCountry = targetLocale.getCountry() != null
                ? targetLocale.getCountry().toLowerCase(Locale.US)
                : "";

            Voice bestVoice = null;
            int bestScore = Integer.MIN_VALUE;
            boolean bestExplicitGenderMatch = false;

            for (Voice v : voices) {
                if (v == null || v.getLocale() == null) continue;
                String vLang = v.getLocale().getLanguage() != null
                    ? v.getLocale().getLanguage().toLowerCase(Locale.US)
                    : "";
                if (!vLang.equals(targetLang)) continue;
                if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) {
                    continue;
                }

                String nameLower = v.getName() != null ? v.getName().toLowerCase(Locale.US) : "";
                boolean looksFemale = matchesAnyToken(nameLower, FEMALE_VOICE_TOKENS);
                boolean looksMale = !looksFemale && matchesAnyToken(nameLower, MALE_VOICE_TOKENS);

                int score = 0;
                boolean explicitMatch = false;
                if (wantMale) {
                    if (looksMale) {
                        score += 100;
                        explicitMatch = true;
                    } else if (looksFemale) {
                        score -= 60;
                    }
                } else {
                    if (looksFemale) {
                        score += 100;
                        explicitMatch = true;
                    } else if (looksMale) {
                        score -= 60;
                    }
                }

                String vCountry = v.getLocale().getCountry() != null
                    ? v.getLocale().getCountry().toLowerCase(Locale.US)
                    : "";
                if (!targetCountry.isEmpty() && targetCountry.equals(vCountry)) {
                    score += 22;
                } else if ("bn".equals(targetLang) && ("bd".equals(vCountry) || "in".equals(vCountry))) {
                    score += 18;
                } else if ("en".equals(targetLang) && ("in".equals(vCountry) || "bd".equals(vCountry))) {
                    score += 14;
                }

                // Strongly prefer Neural / High-Quality voices so speech sounds genuinely human, not robotic
                int q = v.getQuality();
                if (q >= Voice.QUALITY_VERY_HIGH) {
                    score += 60;
                } else if (q >= Voice.QUALITY_HIGH) {
                    score += 42;
                } else if (q >= Voice.QUALITY_NORMAL) {
                    score += 16;
                }
                if (nameLower.contains("network") || nameLower.contains("neural") || nameLower.contains("natural") || nameLower.contains("wavenet")) {
                    score += 24;
                } else if (!v.isNetworkConnectionRequired()) {
                    // Mild tie-breaker for offline availability when quality is equal
                    score += 6;
                }

                if (score > bestScore) {
                    bestScore = score;
                    bestVoice = v;
                    bestExplicitGenderMatch = explicitMatch;
                }
            }

            if (bestVoice != null) {
                int setRes = engine.setVoice(bestVoice);
                return setRes == TextToSpeech.SUCCESS && bestExplicitGenderMatch;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        Context ctx = getContext();
        boolean available = ctx != null && SpeechRecognizer.isRecognitionAvailable(ctx);
        boolean supportsAudioSource = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU;
        boolean supportsAutoDetect = Build.VERSION.SDK_INT >= 34;
        JSObject result = new JSObject();
        result.put("available", available);
        result.put("supportsAudioSource", supportsAudioSource);
        result.put("supportsAutoDetect", supportsAutoDetect);
        call.resolve(result);
    }

    @PluginMethod
    public void synthesizeSpeech(PluginCall call) {
        final String text = call.getString("text", "").trim();
        final String localeTag = call.getString("locale", "en-US");
        final String gender = call.getString("gender", "female");
        final boolean wantMale = "male".equalsIgnoreCase(gender);
        final Context ctx = getContext();

        if (ctx == null || text.isEmpty()) {
            JSObject result = new JSObject();
            result.put("audioBase64", "");
            result.put("mimeType", "audio/wav");
            result.put("matchedGender", false);
            call.resolve(result);
            return;
        }

        final Handler mainHandler = new Handler(Looper.getMainLooper());
        final AtomicBoolean finished = new AtomicBoolean(false);
        final AtomicReference<TextToSpeech> ttsRef = new AtomicReference<>(null);
        final AtomicBoolean matchedGenderRef = new AtomicBoolean(false);
        final File outFile = new File(ctx.getCacheDir(), "sur_tts_" + UUID.randomUUID().toString().replace("-", "") + ".wav");

        final Runnable cleanupAndFinishEmpty = () -> {
            if (finished.compareAndSet(false, true)) {
                TextToSpeech engine = ttsRef.getAndSet(null);
                if (engine != null) {
                    try {
                        engine.stop();
                        engine.shutdown();
                    } catch (Exception ignored) {
                    }
                }
                try {
                    if (outFile.exists()) outFile.delete();
                } catch (Exception ignored) {
                }
                JSObject result = new JSObject();
                result.put("audioBase64", "");
                result.put("mimeType", "audio/wav");
                result.put("matchedGender", false);
                call.resolve(result);
            }
        };

        mainHandler.postDelayed(cleanupAndFinishEmpty, 15000);

        try {
            final TextToSpeech[] holder = new TextToSpeech[1];
            holder[0] = new TextToSpeech(ctx.getApplicationContext(), status -> {
                TextToSpeech engine = holder[0];
                ttsRef.set(engine);
                if (status != TextToSpeech.SUCCESS || engine == null) {
                    mainHandler.removeCallbacks(cleanupAndFinishEmpty);
                    cleanupAndFinishEmpty.run();
                    return;
                }

                try {
                    Locale targetLocale = Locale.forLanguageTag(localeTag.replace('_', '-'));
                    int langRes = engine.setLanguage(targetLocale);
                    if (langRes == TextToSpeech.LANG_MISSING_DATA || langRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                        String langOnly = localeTag.contains("-") ? localeTag.split("-")[0] : localeTag;
                        targetLocale = new Locale(langOnly);
                        engine.setLanguage(targetLocale);
                    }

                    boolean matchedGender = selectBestGenderedVoice(engine, targetLocale, wantMale);
                    matchedGenderRef.set(matchedGender);

                    // Keep speech speed and pitch natural. When Male is requested but no native male voice
                    // exists (e.g. Arabic pack with only female voice), keep pitch neutral (1.0f) so our clean
                    // JS WSOLA formant+pitch converter produces an authentic male voice without double distortion.
                    engine.setSpeechRate(wantMale ? 1.00f : 1.02f);
                    if (wantMale) {
                        engine.setPitch(1.00f);
                    } else {
                        engine.setPitch(matchedGender ? 1.00f : 1.03f);
                    }

                    final String utteranceId = "sur_utt_" + UUID.randomUUID().toString();
                    engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String id) {}

                        @Override
                        public void onDone(String id) {
                            if (!utteranceId.equals(id)) return;
                            new Thread(() -> {
                                String encoded = "";
                                try {
                                    if (outFile.exists() && outFile.length() > 44) {
                                        byte[] data = new byte[(int) outFile.length()];
                                        try (FileInputStream fis = new FileInputStream(outFile)) {
                                            int offset = 0;
                                            while (offset < data.length) {
                                                int read = fis.read(data, offset, data.length - offset);
                                                if (read < 0) break;
                                                offset += read;
                                            }
                                        }
                                        encoded = Base64.encodeToString(data, Base64.NO_WRAP);
                                    }
                                } catch (Exception ignored) {
                                } finally {
                                    try {
                                        if (outFile.exists()) outFile.delete();
                                    } catch (Exception ignored) {
                                    }
                                }
                                if (finished.compareAndSet(false, true)) {
                                    mainHandler.removeCallbacks(cleanupAndFinishEmpty);
                                    TextToSpeech active = ttsRef.getAndSet(null);
                                    if (active != null) {
                                        try {
                                            active.shutdown();
                                        } catch (Exception ignored) {
                                        }
                                    }
                                    JSObject result = new JSObject();
                                    result.put("audioBase64", encoded);
                                    result.put("mimeType", "audio/wav");
                                    result.put("matchedGender", matchedGenderRef.get());
                                    call.resolve(result);
                                }
                            }, "sur-tts-read").start();
                        }

                        @Override
                        public void onError(String id) {
                            if (utteranceId.equals(id)) {
                                mainHandler.removeCallbacks(cleanupAndFinishEmpty);
                                cleanupAndFinishEmpty.run();
                            }
                        }

                        @Override
                        public void onError(String id, int errorCode) {
                            if (utteranceId.equals(id)) {
                                mainHandler.removeCallbacks(cleanupAndFinishEmpty);
                                cleanupAndFinishEmpty.run();
                            }
                        }
                    });

                    Bundle params = new Bundle();
                    int synthRes = engine.synthesizeToFile(text, params, outFile, utteranceId);
                    if (synthRes != TextToSpeech.SUCCESS) {
                        mainHandler.removeCallbacks(cleanupAndFinishEmpty);
                        cleanupAndFinishEmpty.run();
                    }
                } catch (Exception e) {
                    mainHandler.removeCallbacks(cleanupAndFinishEmpty);
                    cleanupAndFinishEmpty.run();
                }
            });
        } catch (Exception e) {
            mainHandler.removeCallbacks(cleanupAndFinishEmpty);
            cleanupAndFinishEmpty.run();
        }
    }

    @PluginMethod
    public void transcribePcm(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject result = new JSObject();
            result.put("transcript", "");
            result.put("supported", false);
            result.put("errorCode", 0);
            call.resolve(result);
            return;
        }

        final String pcmBase64 = call.getString("pcmBase64", "");
        final String locale = call.getString("locale", "en-US");
        final boolean autoDetect = Boolean.TRUE.equals(call.getBoolean("autoDetect", false));
        if (pcmBase64 == null || pcmBase64.isEmpty()) {
            JSObject result = new JSObject();
            result.put("transcript", "");
            result.put("confidence", -1.0);
            result.put("detectedLanguage", "");
            result.put("supported", true);
            result.put("errorCode", 0);
            call.resolve(result);
            return;
        }

        final byte[] pcmBytes;
        try {
            pcmBytes = Base64.decode(pcmBase64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            JSObject result = new JSObject();
            result.put("transcript", "");
            result.put("supported", true);
            result.put("errorCode", 0);
            call.resolve(result);
            return;
        }

        final Context ctx = getContext();
        if (ctx == null || !SpeechRecognizer.isRecognitionAvailable(ctx)) {
            JSObject result = new JSObject();
            result.put("transcript", "");
            result.put("supported", false);
            result.put("errorCode", 0);
            call.resolve(result);
            return;
        }

        final Handler mainHandler = new Handler(Looper.getMainLooper());
        mainHandler.post(() -> {
            final AtomicBoolean finished = new AtomicBoolean(false);
            final CountDownLatch readyLatch = new CountDownLatch(1);
            final StringBuilder partialHolder = new StringBuilder();
            SpeechRecognizer recognizer = null;
            ParcelFileDescriptor readFd = null;
            ParcelFileDescriptor writeFd = null;

            try {
                ParcelFileDescriptor[] pipe = ParcelFileDescriptor.createPipe();
                readFd = pipe[0];
                writeFd = pipe[1];
                final ParcelFileDescriptor finalReadFd = readFd;
                final ParcelFileDescriptor finalWriteFd = writeFd;

                recognizer = SpeechRecognizer.createSpeechRecognizer(ctx);
                final SpeechRecognizer finalRecognizer = recognizer;

                final Runnable timeoutTask = () -> {
                    if (finished.compareAndSet(false, true)) {
                        readyLatch.countDown();
                        try {
                            finalRecognizer.cancel();
                            finalRecognizer.destroy();
                        } catch (Exception ignored) {
                        }
                        try {
                            finalReadFd.close();
                        } catch (Exception ignored) {
                        }
                        JSObject result = new JSObject();
                        result.put("transcript", partialHolder.toString().trim());
                        result.put("confidence", -1.0);
                        result.put("detectedLanguage", "");
                        result.put("supported", true);
                        result.put("errorCode", SpeechRecognizer.ERROR_SPEECH_TIMEOUT);
                        call.resolve(result);
                    }
                };
                mainHandler.postDelayed(timeoutTask, 22000);

                finalRecognizer.setRecognitionListener(new RecognitionListener() {
                    private void finishWith(String text, float confidence, String detectedLang, int errorCode) {
                        if (finished.compareAndSet(false, true)) {
                            readyLatch.countDown();
                            mainHandler.removeCallbacks(timeoutTask);
                            try {
                                finalRecognizer.destroy();
                            } catch (Exception ignored) {
                            }
                            try {
                                finalReadFd.close();
                            } catch (Exception ignored) {
                            }
                            JSObject result = new JSObject();
                            result.put("transcript", text != null ? text.trim() : "");
                            result.put("confidence", confidence);
                            result.put("detectedLanguage", detectedLang != null ? detectedLang : "");
                            result.put("supported", true);
                            result.put("errorCode", errorCode);
                            call.resolve(result);
                        }
                    }

                    @Override
                    public void onReadyForSpeech(Bundle params) {
                        readyLatch.countDown();
                    }

                    @Override
                    public void onBeginningOfSpeech() {}

                    @Override
                    public void onRmsChanged(float rmsdB) {}

                    @Override
                    public void onBufferReceived(byte[] buffer) {}

                    @Override
                    public void onEndOfSpeech() {}

                    @Override
                    public void onError(int error) {
                        finishWith(partialHolder.toString(), -1.0f, "", error);
                    }

                    @Override
                    public void onResults(Bundle results) {
                        String best = "";
                        float bestConf = -1.0f;
                        String detectedLang = "";
                        if (results != null) {
                            ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            float[] scores = results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
                            if (matches != null && !matches.isEmpty() && matches.get(0) != null) {
                                best = matches.get(0);
                                if (scores != null && scores.length > 0 && !Float.isNaN(scores[0])) {
                                    bestConf = scores[0];
                                }
                            }
                            if (Build.VERSION.SDK_INT >= 34) {
                                String dl = results.getString(SpeechRecognizer.DETECTED_LANGUAGE);
                                if (dl != null) detectedLang = dl;
                            }
                        }
                        if (best.trim().isEmpty()) {
                            best = partialHolder.toString();
                        }
                        finishWith(best, bestConf, detectedLang, 0);
                    }

                    @Override
                    public void onPartialResults(Bundle partialResults) {
                        if (partialResults != null) {
                            ArrayList<String> matches = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            if (matches != null && !matches.isEmpty() && matches.get(0) != null && !matches.get(0).trim().isEmpty()) {
                                partialHolder.setLength(0);
                                partialHolder.append(matches.get(0).trim());
                            }
                        }
                    }

                    @Override
                    public void onEvent(int eventType, Bundle params) {}
                });

                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                if (autoDetect && Build.VERSION.SDK_INT >= 34) {
                    intent.putExtra(RecognizerIntent.EXTRA_ENABLE_LANGUAGE_DETECTION, true);
                    ArrayList<String> allowed = new ArrayList<>();
                    allowed.add("bn-BD");
                    allowed.add("bn-IN");
                    allowed.add("en-US");
                    allowed.add("ar-SA");
                    allowed.add("ar-EG");
                    allowed.add("hi-IN");
                    allowed.add("ur-PK");
                    allowed.add("es-ES");
                    intent.putStringArrayListExtra(RecognizerIntent.EXTRA_LANGUAGE_DETECTION_ALLOWED_LANGUAGES, allowed);
                } else {
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, locale);
                    intent.putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, true);
                }
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 400L);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, finalReadFd);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, 16000);

                finalRecognizer.startListening(intent);

                // Stream 16kHz 16-bit mono PCM bytes to the pipe at a steady ~2x real-time pace
                // with leading & trailing silence so Android's VAD reliably captures short & long speech.
                new Thread(() -> {
                    try (OutputStream os = new ParcelFileDescriptor.AutoCloseOutputStream(finalWriteFd)) {
                        try {
                            readyLatch.await(180, TimeUnit.MILLISECONDS);
                        } catch (InterruptedException ignored) {
                        }

                        final int chunkSize = 1600; // 50ms of 16kHz 16-bit mono PCM
                        final byte[] silenceChunk = new byte[chunkSize];

                        // 250ms leading silence (5 chunks) so opening syllable is never clipped
                        for (int i = 0; i < 5 && !finished.get(); i++) {
                            os.write(silenceChunk);
                            os.flush();
                            try {
                                Thread.sleep(20);
                            } catch (InterruptedException ignored) {
                                break;
                            }
                        }

                        int offset = 0;
                        while (offset < pcmBytes.length && !finished.get()) {
                            int len = Math.min(chunkSize, pcmBytes.length - offset);
                            os.write(pcmBytes, offset, len);
                            os.flush();
                            offset += len;
                            try {
                                Thread.sleep(24);
                            } catch (InterruptedException ignored) {
                                break;
                            }
                        }

                        // 800ms paced trailing silence (16 chunks) so recognizer finishes end-of-speech cleanly
                        for (int i = 0; i < 16 && !finished.get(); i++) {
                            os.write(silenceChunk);
                            os.flush();
                            try {
                                Thread.sleep(24);
                            } catch (InterruptedException ignored) {
                                break;
                            }
                        }
                    } catch (Exception ignored) {
                    }
                }, "sur-speech-pipe").start();
            } catch (Exception e) {
                if (finished.compareAndSet(false, true)) {
                    readyLatch.countDown();
                    try {
                        if (recognizer != null) recognizer.destroy();
                    } catch (Exception ignored) {
                    }
                    try {
                        if (readFd != null) readFd.close();
                    } catch (Exception ignored) {
                    }
                    try {
                        if (writeFd != null) writeFd.close();
                    } catch (Exception ignored) {
                    }
                    JSObject result = new JSObject();
                    result.put("transcript", "");
                    result.put("supported", false);
                    result.put("errorCode", -1);
                    call.resolve(result);
                }
            }
        });
    }
}
