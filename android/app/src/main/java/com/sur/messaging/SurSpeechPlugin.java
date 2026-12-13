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
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.concurrent.atomic.AtomicBoolean;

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
