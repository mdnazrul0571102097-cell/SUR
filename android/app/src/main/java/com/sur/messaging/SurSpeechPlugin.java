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
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

@CapacitorPlugin(name = "SurSpeech")
public class SurSpeechPlugin extends Plugin {

    @PluginMethod
    public void isAvailable(PluginCall call) {
        Context ctx = getContext();
        boolean available = ctx != null && SpeechRecognizer.isRecognitionAvailable(ctx);
        boolean supportsAudioSource = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU;
        JSObject result = new JSObject();
        result.put("available", available);
        result.put("supportsAudioSource", supportsAudioSource);
        call.resolve(result);
    }

    @PluginMethod
    public void synthesizeSpeech(PluginCall call) {
        final String text = call.getString("text", "").trim();
        final String localeTag = call.getString("locale", "en-US");
        final String gender = call.getString("gender", "female");
        final Context ctx = getContext();

        if (ctx == null || text.isEmpty()) {
            JSObject result = new JSObject();
            result.put("audioBase64", "");
            result.put("mimeType", "audio/wav");
            call.resolve(result);
            return;
        }

        final Handler mainHandler = new Handler(Looper.getMainLooper());
        final AtomicBoolean finished = new AtomicBoolean(false);
        final AtomicReference<TextToSpeech> ttsRef = new AtomicReference<>(null);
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
                        engine.setLanguage(new Locale(langOnly));
                    }
                    engine.setSpeechRate(0.98f);
                    engine.setPitch("male".equalsIgnoreCase(gender) ? 0.85f : 1.06f);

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
            call.resolve(result);
            return;
        }

        final String pcmBase64 = call.getString("pcmBase64", "");
        final String locale = call.getString("locale", "en-US");
        if (pcmBase64 == null || pcmBase64.isEmpty()) {
            JSObject result = new JSObject();
            result.put("transcript", "");
            result.put("supported", true);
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
            call.resolve(result);
            return;
        }

        final Context ctx = getContext();
        if (ctx == null || !SpeechRecognizer.isRecognitionAvailable(ctx)) {
            JSObject result = new JSObject();
            result.put("transcript", "");
            result.put("supported", false);
            call.resolve(result);
            return;
        }

        final Handler mainHandler = new Handler(Looper.getMainLooper());
        mainHandler.post(() -> {
            final AtomicBoolean finished = new AtomicBoolean(false);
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
                        result.put("supported", true);
                        call.resolve(result);
                    }
                };
                mainHandler.postDelayed(timeoutTask, 18000);

                finalRecognizer.setRecognitionListener(new RecognitionListener() {
                    private void finishWith(String text) {
                        if (finished.compareAndSet(false, true)) {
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
                            result.put("supported", true);
                            call.resolve(result);
                        }
                    }

                    @Override
                    public void onReadyForSpeech(Bundle params) {}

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
                        finishWith(partialHolder.toString());
                    }

                    @Override
                    public void onResults(Bundle results) {
                        String best = "";
                        if (results != null) {
                            ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            if (matches != null && !matches.isEmpty() && matches.get(0) != null) {
                                best = matches.get(0);
                            }
                        }
                        if (best.trim().isEmpty()) {
                            best = partialHolder.toString();
                        }
                        finishWith(best);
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
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, finalReadFd);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
                intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, 16000);

                finalRecognizer.startListening(intent);

                // Stream 16kHz 16-bit mono PCM bytes to the pipe on a background thread
                new Thread(() -> {
                    try (OutputStream os = new ParcelFileDescriptor.AutoCloseOutputStream(finalWriteFd)) {
                        int offset = 0;
                        int chunkSize = 3200; // 100ms of 16kHz 16-bit mono PCM
                        while (offset < pcmBytes.length && !finished.get()) {
                            int len = Math.min(chunkSize, pcmBytes.length - offset);
                            os.write(pcmBytes, offset, len);
                            os.flush();
                            offset += len;
                            try {
                                Thread.sleep(20);
                            } catch (InterruptedException ignored) {
                                break;
                            }
                        }
                        // Write 400ms trailing silence so recognizer detects end-of-speech cleanly
                        byte[] trailingSilence = new byte[12800];
                        os.write(trailingSilence);
                        os.flush();
                    } catch (Exception ignored) {
                    }
                }, "sur-speech-pipe").start();
            } catch (Exception e) {
                if (finished.compareAndSet(false, true)) {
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
                    call.resolve(result);
                }
            }
        });
    }
}
