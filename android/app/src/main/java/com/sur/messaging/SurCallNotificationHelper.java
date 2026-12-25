package com.sur.messaging;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Base64;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.drawable.IconCompat;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

final class SurCallNotificationHelper {
    static final String CALL_CHANNEL_ID = "sur_incoming_calls_v4";
    private static final String[] LEGACY_CALL_CHANNEL_IDS = new String[] {
        "sur_incoming_calls_v3",
        "sur_incoming_calls_v2",
        "sur_call_watch_service_v1"
    };
    static final String ACTIVE_CALL_CHANNEL_ID = "sur_active_call_v1";
    static final String ACTION_DECLINE_CALL = "com.sur.messaging.ACTION_DECLINE_CALL";
    static final String ACTION_DISMISS_INCOMING_UI = "com.sur.messaging.ACTION_DISMISS_INCOMING_UI";
    static final String ACTION_AVATAR_LOADED = "com.sur.messaging.ACTION_AVATAR_LOADED";
    static final String ACTION_MAIN_CALL_HANDOFF_READY = "com.sur.messaging.ACTION_MAIN_CALL_HANDOFF_READY";

    static final String EXTRA_CALL_ID = "surCallId";
    static final String EXTRA_CALL_ACTION = "surCallAction";
    static final String EXTRA_CALLER_ID = "surCallerId";
    static final String EXTRA_CALLER_NAME = "surCallerName";
    static final String EXTRA_CALLER_PHONE = "surCallerPhone";
    static final String EXTRA_CALL_TYPE = "surCallType";
    static final String EXTRA_ANSWER_TAPPED_AT = "surAnswerTappedAt";

    private static final int FALLBACK_CALL_NOTIF_ID = 77001;
    private static final ExecutorService NETWORK_EXEC = Executors.newSingleThreadExecutor();
    private static final ExecutorService AVATAR_EXEC = Executors.newSingleThreadExecutor();
    private static final ExecutorService RING_WATCH_EXEC = Executors.newSingleThreadExecutor();
    private static final ExecutorService ACTIVE_WATCH_EXEC = Executors.newSingleThreadExecutor();
    private static volatile String activeWatchCallId = "";
    private static final Object AUDIO_LOCK = new Object();
    private static final Object AVATAR_LOCK = new Object();
    private static Ringtone activeRingtone = null;
    private static AudioTrack activeDialToneTrack = null;
    private static Thread activeDialToneThread = null;
    private static volatile boolean dialToneRunning = false;
    private static Vibrator activeVibrator = null;
    private static String activeRingingCallId = "";
    private static boolean activeRingingPlaySound = false;
    private static boolean activeRingingVibrate = false;

    private static volatile String resumedActivityCallId = "";
    private static volatile String cachedAvatarCallId = "";
    private static volatile String cachedAvatarCallerId = "";
    private static volatile Bitmap cachedAvatarBitmap = null;

    interface AvatarCallback {
        void onAvatarReady(Bitmap bitmap);
    }

    private SurCallNotificationHelper() {}

    static int notifIdForCall(String callId) {
        if (callId == null || callId.trim().isEmpty()) return FALLBACK_CALL_NOTIF_ID;
        return 70000 + (Math.abs(callId.hashCode()) % 9000);
    }

    static void setIncomingActivityResumed(String callId, boolean resumed) {
        if (resumed) {
            resumedActivityCallId = callId != null ? callId.trim() : "";
        } else {
            String clean = callId != null ? callId.trim() : "";
            if (clean.isEmpty() || clean.equals(resumedActivityCallId)) {
                resumedActivityCallId = "";
            }
        }
    }

    static boolean isIncomingActivityResumedFor(String callId) {
        String clean = callId != null ? callId.trim() : "";
        return !clean.isEmpty() && clean.equals(resumedActivityCallId);
    }

    static Bitmap getCachedCallerAvatar(String callId, String callerId) {
        synchronized (AVATAR_LOCK) {
            if (cachedAvatarBitmap == null || cachedAvatarBitmap.isRecycled()) return null;
            if (callId != null && !callId.isEmpty() && callId.equals(cachedAvatarCallId)) {
                return cachedAvatarBitmap;
            }
            if (callerId != null && !callerId.isEmpty() && callerId.equals(cachedAvatarCallerId)) {
                return cachedAvatarBitmap;
            }
            return null;
        }
    }

    private static void cacheCallerAvatar(String callId, String callerId, Bitmap bmp) {
        if (bmp == null || bmp.isRecycled()) return;
        synchronized (AVATAR_LOCK) {
            cachedAvatarCallId = callId != null ? callId.trim() : "";
            cachedAvatarCallerId = callerId != null ? callerId.trim() : "";
            cachedAvatarBitmap = bmp;
        }
    }

    private static void clearCachedAvatarForCall(String callId) {
        synchronized (AVATAR_LOCK) {
            if (callId == null || callId.isEmpty() || callId.equals(cachedAvatarCallId)) {
                cachedAvatarCallId = "";
                cachedAvatarCallerId = "";
                cachedAvatarBitmap = null;
            }
        }
    }

    static Uri getCallRingtoneUri(Context ctx) {
        if (ctx != null) {
            try {
                int rawId = ctx.getResources().getIdentifier(
                    "sur_default_ringtone",
                    "raw",
                    ctx.getPackageName()
                );
                if (rawId != 0) {
                    return Uri.parse(
                        ContentResolver.SCHEME_ANDROID_RESOURCE
                            + "://"
                            + ctx.getPackageName()
                            + "/"
                            + rawId
                    );
                }
            } catch (Throwable ignored) {
            }
        }
        Uri def = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        return def != null ? def : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
    }

    static void ensureCallNotificationChannels(Context ctx) {
        if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            for (String legacyId : LEGACY_CALL_CHANNEL_IDS) {
                if (nm.getNotificationChannel(legacyId) != null) {
                    try {
                        nm.deleteNotificationChannel(legacyId);
                    } catch (Throwable ignored) {
                    }
                }
            }

            if (nm.getNotificationChannel(CALL_CHANNEL_ID) == null) {
                NotificationChannel callCh = new NotificationChannel(
                    CALL_CHANNEL_ID,
                    "SUR Incoming Calls",
                    NotificationManager.IMPORTANCE_HIGH
                );
                callCh.setDescription("Full-screen and floating incoming audio & video call alerts");
                callCh.enableLights(true);
                // Sound & vibration are managed exclusively by startNativeRingtoneAndVibration()
                // so the ringtone never plays twice and Call Sound / Vibration OFF toggles are obeyed.
                callCh.enableVibration(false);
                callCh.setSound(null, null);
                callCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                callCh.setBypassDnd(true);
                nm.createNotificationChannel(callCh);
            }

            if (nm.getNotificationChannel(ACTIVE_CALL_CHANNEL_ID) == null) {
                NotificationChannel activeCh = new NotificationChannel(
                    ACTIVE_CALL_CHANNEL_ID,
                    "SUR Ongoing Calls",
                    NotificationManager.IMPORTANCE_LOW
                );
                activeCh.setDescription("Shown only while an audio or video call is active");
                activeCh.setShowBadge(false);
                activeCh.enableLights(false);
                activeCh.enableVibration(false);
                activeCh.setSound(null, null);
                activeCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                nm.createNotificationChannel(activeCh);
            }
        } catch (Throwable ignored) {
        }
    }

    static void startNativeRingtoneAndVibration(Context ctx, boolean playSound, boolean vibrate) {
        startNativeRingtoneAndVibration(ctx, playSound, vibrate, "");
    }

    static void startNativeRingtoneAndVibration(Context ctx, boolean playSound, boolean vibrate, String callId) {
        if (ctx == null) return;
        String cleanId = callId != null ? callId.trim() : "";
        synchronized (AUDIO_LOCK) {
            // Idempotent guard: if already smoothly ringing for the exact same call, do NOT restart!
            boolean alreadyPlayingSound = activeRingtone != null;
            try {
                alreadyPlayingSound = activeRingtone != null && activeRingtone.isPlaying();
            } catch (Throwable ignored) {
                alreadyPlayingSound = false;
            }
            if (!cleanId.isEmpty()
                && cleanId.equals(activeRingingCallId)
                && activeRingingPlaySound == playSound
                && activeRingingVibrate == vibrate
                && (!playSound || alreadyPlayingSound)) {
                return;
            }

            stopNativeRingtoneAndVibrationInternal();
            activeRingingCallId = cleanId;
            activeRingingPlaySound = playSound;
            activeRingingVibrate = vibrate;
            if (playSound) {
                try {
                    AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                    if (am != null && !SurBackPlugin.isCallActive()) {
                        am.setMode(AudioManager.MODE_NORMAL);
                    }
                    Uri ringUri = getCallRingtoneUri(ctx);
                    if (ringUri != null) {
                        Ringtone r = RingtoneManager.getRingtone(ctx.getApplicationContext(), ringUri);
                        if (r != null) {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                                r.setAudioAttributes(
                                    new AudioAttributes.Builder()
                                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                        .build()
                                );
                            }
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                                r.setLooping(true);
                            }
                            r.play();
                            activeRingtone = r;
                        }
                    }
                } catch (Throwable ignored) {
                }
            }
            if (vibrate) {
                try {
                    Vibrator v = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
                    if (v != null && v.hasVibrator()) {
                        long[] pattern = new long[] { 0L, 420L, 280L, 420L, 900L };
                        AudioAttributes vibAttrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build();
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            v.vibrate(VibrationEffect.createWaveform(pattern, 0), vibAttrs);
                        } else {
                            v.vibrate(pattern, 0, vibAttrs);
                        }
                        activeVibrator = v;
                    }
                } catch (Throwable ignored) {
                }
            }
        }
    }

    static boolean isDialTonePlaying() {
        return dialToneRunning && activeDialToneThread != null && activeDialToneThread.isAlive();
    }

    static void startNativeOutgoingDialTone(Context ctx) {
        if (ctx == null) return;
        synchronized (AUDIO_LOCK) {
            if (dialToneRunning && activeDialToneThread != null && activeDialToneThread.isAlive()) {
                return;
            }
            stopNativeRingtoneAndVibrationInternal();
            try {
                final int sampleRate = 16000;
                final int toneSamples = (int) (sampleRate * 1.4);
                final int totalSamples = (int) (sampleRate * 3.8);
                final int fadeSamples = Math.max(1, (int) (sampleRate * 0.025));
                final short[] cyclePcm = new short[totalSamples];
                double twoPiF1 = (2.0 * Math.PI * 440.0) / sampleRate;
                double twoPiF2 = (2.0 * Math.PI * 480.0) / sampleRate;
                for (int i = 0; i < toneSamples; i++) {
                    double env = 1.0;
                    if (i < fadeSamples) {
                        env = 0.5 * (1.0 - Math.cos((Math.PI * i) / fadeSamples));
                    } else if (i >= toneSamples - fadeSamples) {
                        int rem = toneSamples - 1 - i;
                        env = 0.5 * (1.0 - Math.cos((Math.PI * rem) / fadeSamples));
                    }
                    double sample = (Math.sin(twoPiF1 * i) * 0.5 + Math.sin(twoPiF2 * i) * 0.5) * 0.42 * env;
                    cyclePcm[i] = (short) Math.max(-32767, Math.min(32767, Math.round(sample * 32767.0)));
                }

                int minBufBytes = AudioTrack.getMinBufferSize(
                    sampleRate,
                    AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT
                );
                int minValid = minBufBytes > 0 ? minBufBytes : (sampleRate / 10) * 2;
                int bufBytes = Math.max(minValid * 2, (sampleRate / 5) * 2);

                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
                AudioFormat format = new AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(sampleRate)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build();
                final AudioTrack track = new AudioTrack(
                    attrs,
                    format,
                    bufBytes,
                    AudioTrack.MODE_STREAM,
                    AudioManager.AUDIO_SESSION_ID_GENERATE
                );
                if (track.getState() != AudioTrack.STATE_INITIALIZED) {
                    track.release();
                    return;
                }
                track.play();
                activeDialToneTrack = track;
                dialToneRunning = true;

                Thread t = new Thread(() -> {
                    final int chunkSamples = 320; // 20ms @ 16kHz
                    int offset = 0;
                    try {
                        while (dialToneRunning && !Thread.currentThread().isInterrupted()) {
                            int count = Math.min(chunkSamples, totalSamples - offset);
                            if (count <= 0) {
                                offset = 0;
                                continue;
                            }
                            int written = track.write(cyclePcm, offset, count);
                            if (written < 0) {
                                break;
                            }
                            offset += count;
                            if (offset >= totalSamples) {
                                offset = 0;
                            }
                        }
                    } catch (Throwable ignored) {
                    }
                }, "SurDialTone");
                t.setDaemon(true);
                activeDialToneThread = t;
                t.start();
            } catch (Throwable ignored) {
                dialToneRunning = false;
                if (activeDialToneTrack != null) {
                    try {
                        activeDialToneTrack.release();
                    } catch (Throwable ignored2) {
                    }
                    activeDialToneTrack = null;
                }
                activeDialToneThread = null;
            }
        }
    }

    static void stopNativeRingtoneAndVibration() {
        synchronized (AUDIO_LOCK) {
            stopNativeRingtoneAndVibrationInternal();
        }
    }

    private static void stopNativeRingtoneAndVibrationInternal() {
        activeRingingCallId = "";
        activeRingingPlaySound = false;
        activeRingingVibrate = false;
        dialToneRunning = false;
        if (activeRingtone != null) {
            try {
                if (activeRingtone.isPlaying()) {
                    activeRingtone.stop();
                }
            } catch (Throwable ignored) {
            }
            activeRingtone = null;
        }
        Thread dialThread = activeDialToneThread;
        activeDialToneThread = null;
        if (dialThread != null) {
            try {
                dialThread.interrupt();
            } catch (Throwable ignored) {
            }
        }
        if (activeDialToneTrack != null) {
            try {
                activeDialToneTrack.pause();
                activeDialToneTrack.flush();
                activeDialToneTrack.stop();
            } catch (Throwable ignored) {
            }
            try {
                activeDialToneTrack.release();
            } catch (Throwable ignored) {
            }
            activeDialToneTrack = null;
        }
        if (dialThread != null && dialThread != Thread.currentThread()) {
            try {
                dialThread.join(120L);
            } catch (Throwable ignored) {
            }
        }
        if (activeVibrator != null) {
            try {
                activeVibrator.cancel();
            } catch (Throwable ignored) {
            }
            activeVibrator = null;
        }
    }

    static void cancelIncomingBannerOnly(Context ctx, String callId) {
        if (ctx == null) return;
        try {
            NotificationManager nm =
                (NotificationManager) ctx.getApplicationContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                if (callId != null && !callId.trim().isEmpty()) {
                    nm.cancel(notifIdForCall(callId.trim()));
                } else {
                    nm.cancel(FALLBACK_CALL_NOTIF_ID);
                }
            }
        } catch (Throwable ignored) {
        }
    }

    static void wakeScreenBrieflyForCall(Context appCtx) {
        if (appCtx == null) return;
        Context safeAppCtx = appCtx.getApplicationContext();
        try {
            PowerManager pm = (PowerManager) safeAppCtx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                @SuppressWarnings("deprecation")
                PowerManager.WakeLock wl = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                        | PowerManager.ACQUIRE_CAUSES_WAKEUP
                        | PowerManager.ON_AFTER_RELEASE,
                    "sur:incomingCallWake"
                );
                wl.setReferenceCounted(false);
                wl.acquire(12_000L);
            }
        } catch (Throwable ignored) {
            try {
                PowerManager pm = (PowerManager) safeAppCtx.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    @SuppressWarnings("deprecation")
                    PowerManager.WakeLock fwl = pm.newWakeLock(
                        PowerManager.FULL_WAKE_LOCK
                            | PowerManager.ACQUIRE_CAUSES_WAKEUP
                            | PowerManager.ON_AFTER_RELEASE,
                        "sur:incomingCallFullWake"
                    );
                    fwl.setReferenceCounted(false);
                    fwl.acquire(12_000L);
                }
            } catch (Throwable ignored2) {
                try {
                    PowerManager pm = (PowerManager) safeAppCtx.getSystemService(Context.POWER_SERVICE);
                    if (pm != null) {
                        PowerManager.WakeLock pwl = pm.newWakeLock(
                            PowerManager.PARTIAL_WAKE_LOCK,
                            "sur:incomingCallPartialWake"
                        );
                        pwl.setReferenceCounted(false);
                        pwl.acquire(10_000L);
                    }
                } catch (Throwable ignored3) {
                }
            }
        }
    }

    static void postIncomingCallBanner(
        Context ctx,
        String callId,
        String callerId,
        String callerName,
        String callerPhone,
        String callType,
        Bitmap avatarBitmap
    ) {
        postIncomingCallBanner(ctx, callId, callerId, callerName, callerPhone, callType, avatarBitmap, true);
    }

    static void postIncomingCallBanner(
        Context ctx,
        String callId,
        String callerId,
        String callerName,
        String callerPhone,
        String callType,
        Bitmap avatarBitmap,
        boolean isFirstAlert
    ) {
        if (ctx == null || callId == null || callId.trim().isEmpty()) return;
        if (isIncomingActivityResumedFor(callId)) return;

        Context appCtx = ctx.getApplicationContext();
        String safeName = (callerName != null && !callerName.trim().isEmpty())
            ? callerName.trim()
            : "SUR User";
        String safeType = "video".equalsIgnoreCase(callType) ? "video" : "audio";
        String safePhone = callerPhone != null ? callerPhone.trim() : "";

        boolean canPostNotifs = Build.VERSION.SDK_INT < 33
            || ContextCompat.checkSelfPermission(appCtx, "android.permission.POST_NOTIFICATIONS")
                == PackageManager.PERMISSION_GRANTED;
        if (!canPostNotifs) return;

        int notifId = notifIdForCall(callId);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        Intent fullScreenIntent = buildFullScreenCallIntent(appCtx, callId, callerId, safeName, safePhone, safeType);
        PendingIntent fullScreenPi = PendingIntent.getActivity(appCtx, notifId + 1, fullScreenIntent, piFlags);

        Intent answerIntent = new Intent(appCtx, MainActivity.class);
        answerIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        answerIntent.putExtra(EXTRA_CALL_ACTION, "accept");
        answerIntent.putExtra(EXTRA_CALL_ID, callId);
        answerIntent.putExtra(EXTRA_CALLER_ID, callerId != null ? callerId : "");
        answerIntent.putExtra(EXTRA_CALLER_NAME, safeName);
        answerIntent.putExtra(EXTRA_CALLER_PHONE, safePhone);
        answerIntent.putExtra(EXTRA_CALL_TYPE, safeType);
        PendingIntent answerPi = PendingIntent.getActivity(appCtx, notifId + 2, answerIntent, piFlags);

        PendingIntent contentPi = PendingIntent.getActivity(appCtx, notifId + 3, fullScreenIntent, piFlags);

        Intent declineIntent = new Intent(appCtx, SurCallActionReceiver.class);
        declineIntent.setAction(ACTION_DECLINE_CALL);
        declineIntent.putExtra(EXTRA_CALL_ID, callId);
        declineIntent.putExtra(EXTRA_CALLER_ID, callerId != null ? callerId : "");
        declineIntent.putExtra(EXTRA_CALL_TYPE, safeType);
        PendingIntent declinePi = PendingIntent.getBroadcast(appCtx, notifId + 4, declineIntent, piFlags);

        try {
            NotificationManager nm =
                (NotificationManager) appCtx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            String subtitle = "video".equals(safeType)
                ? "Incoming SUR video call"
                : "Incoming SUR audio call";

            NotificationCompat.Builder builder = new NotificationCompat.Builder(appCtx, CALL_CHANNEL_ID)
                .setSmallIcon(appCtx.getApplicationInfo().icon)
                .setContentTitle(safeName)
                .setContentText(subtitle)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setOnlyAlertOnce(!isFirstAlert)
                .setDefaults(NotificationCompat.DEFAULT_LIGHTS)
                .setTimeoutAfter(32_000L)
                .setContentIntent(contentPi)
                .setFullScreenIntent(fullScreenPi, true);

            if (avatarBitmap != null && !avatarBitmap.isRecycled()) {
                builder.setLargeIcon(avatarBitmap);
            }

            try {
                Person.Builder personBuilder = new Person.Builder()
                    .setName(safeName)
                    .setImportant(true);
                if (avatarBitmap != null && !avatarBitmap.isRecycled()) {
                    personBuilder.setIcon(IconCompat.createWithBitmap(avatarBitmap));
                }
                builder.setStyle(
                    NotificationCompat.CallStyle.forIncomingCall(personBuilder.build(), declinePi, answerPi)
                        .setIsVideo("video".equals(safeType))
                );
                nm.notify(notifId, builder.build());
            } catch (Throwable callStyleErr) {
                NotificationCompat.Builder fallbackBuilder = new NotificationCompat.Builder(appCtx, CALL_CHANNEL_ID)
                    .setSmallIcon(appCtx.getApplicationInfo().icon)
                    .setContentTitle(safeName)
                    .setContentText(subtitle)
                    .setCategory(NotificationCompat.CATEGORY_CALL)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setOngoing(true)
                    .setAutoCancel(false)
                    .setOnlyAlertOnce(!isFirstAlert)
                    .setDefaults(NotificationCompat.DEFAULT_LIGHTS)
                    .setTimeoutAfter(32_000L)
                    .setContentIntent(contentPi)
                    .setFullScreenIntent(fullScreenPi, true)
                    .addAction(0, "Decline", declinePi)
                    .addAction(0, "Answer", answerPi);
                if (avatarBitmap != null && !avatarBitmap.isRecycled()) {
                    fallbackBuilder.setLargeIcon(avatarBitmap);
                }
                nm.notify(notifId, fallbackBuilder.build());
            }
        } catch (Throwable ignored) {
        }
    }

    private static Intent buildFullScreenCallIntent(
        Context appCtx,
        String callId,
        String callerId,
        String safeName,
        String safePhone,
        String safeType
    ) {
        Intent fullScreenIntent = new Intent(appCtx, IncomingCallActivity.class);
        fullScreenIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_NO_USER_ACTION
        );
        fullScreenIntent.putExtra(EXTRA_CALL_ID, callId);
        fullScreenIntent.putExtra(EXTRA_CALLER_ID, callerId != null ? callerId : "");
        fullScreenIntent.putExtra(EXTRA_CALLER_NAME, safeName);
        fullScreenIntent.putExtra(EXTRA_CALLER_PHONE, safePhone);
        fullScreenIntent.putExtra(EXTRA_CALL_TYPE, safeType);
        return fullScreenIntent;
    }

    static void showIncomingCallNotification(
        Context ctx,
        String callId,
        String callerId,
        String callerName,
        String callerPhone,
        String callType,
        boolean playSound,
        boolean vibrate
    ) {
        showIncomingCallNotification(ctx, callId, callerId, callerName, callerPhone, callType, "", playSound, vibrate);
    }

    static void showIncomingCallNotification(
        Context ctx,
        String callId,
        String callerId,
        String callerName,
        String callerPhone,
        String callType,
        String callerAvatarHint,
        boolean playSound,
        boolean vibrate
    ) {
        showIncomingCallNotification(
            ctx,
            callId,
            callerId,
            callerName,
            callerPhone,
            callType,
            callerAvatarHint,
            playSound,
            vibrate,
            0L,
            0L,
            0L
        );
    }

    static void showIncomingCallNotification(
        Context ctx,
        String callId,
        String callerId,
        String callerName,
        String callerPhone,
        String callType,
        String callerAvatarHint,
        boolean playSound,
        boolean vibrate,
        long callSentAt,
        long serverPushAt,
        long pushReceivedAt
    ) {
        if (ctx == null || callId == null || callId.trim().isEmpty()) return;
        Context appCtx = ctx.getApplicationContext();
        if (callerId != null && !callerId.trim().isEmpty()
            && SurCallPrefs.isBlockedUser(appCtx, callerId.trim())) {
            declineCallEverywhere(appCtx, callId);
            return;
        }
        ensureCallNotificationChannels(appCtx);

        String safeName = (callerName != null && !callerName.trim().isEmpty())
            ? callerName.trim()
            : "SUR User";
        String safeType = "video".equalsIgnoreCase(callType) ? "video" : "audio";
        String safePhone = callerPhone != null ? callerPhone.trim() : "";

        SurCallPrefs.setActiveIncomingCallId(appCtx, callId);
        wakeScreenBrieflyForCall(appCtx);
        startNativeRingtoneAndVibration(appCtx, playSound, vibrate, callId);
        long ringStartedAt = System.currentTimeMillis();
        if (pushReceivedAt > 0L || callSentAt > 0L || serverPushAt > 0L) {
            String shortId = callId.length() > 8 ? callId.substring(callId.length() - 8) : callId;
            StringBuilder diag = new StringBuilder();
            diag.append("id=").append(shortId);
            if (callSentAt > 0L) diag.append(" | callSentAt=").append(callSentAt);
            if (serverPushAt > 0L) {
                diag.append(" | serverPushAt=").append(serverPushAt);
                if (callSentAt > 0L) {
                    diag.append("(+").append(Math.max(0L, serverPushAt - callSentAt)).append("ms)");
                }
            }
            if (pushReceivedAt > 0L) {
                diag.append(" | pushReceivedAt=").append(pushReceivedAt);
                if (serverPushAt > 0L) {
                    diag.append("(+").append(Math.max(0L, pushReceivedAt - serverPushAt)).append("ms)");
                }
            }
            diag.append(" | ringStartedAt=").append(ringStartedAt);
            if (pushReceivedAt > 0L) {
                diag.append("(+").append(Math.max(0L, ringStartedAt - pushReceivedAt)).append("ms)");
            }
            if (callSentAt > 0L) {
                diag.append(" | total=").append(Math.max(0L, ringStartedAt - callSentAt)).append("ms");
            }
            SurCrashStore.setPushTimingDiagnostics(appCtx, diag.toString());
        }

        Bitmap existingAvatar = getCachedCallerAvatar(callId, callerId);

        // Try launching full-screen IncomingCallActivity immediately when screen is locked or permitted.
        // If IncomingCallActivity resumes, it cancels any overlapping heads-up CallStyle banner so
        // the incoming call design stays 100% consistent every single time.
        Intent fullScreenIntent = buildFullScreenCallIntent(appCtx, callId, callerId, safeName, safePhone, safeType);

        if (!isIncomingActivityResumedFor(callId)) {
            postIncomingCallBanner(appCtx, callId, callerId, safeName, safePhone, safeType, existingAvatar, true);
        }

        try {
            appCtx.startActivity(fullScreenIntent);
        } catch (Throwable ignored) {
            // Android 10+ background restrictions fall back cleanly to FullScreenIntent + CallStyle banner
        }

        // Load real caller photo (respecting Profile Photo privacy) asynchronously without blocking ringing
        resolveCallerAvatarAsync(appCtx, callId, callerId, callerAvatarHint, bmp -> {
            if (bmp == null || bmp.isRecycled()) return;
            if (!callId.equals(SurCallPrefs.getActiveIncomingCallId(appCtx))) return;
            // Notify IncomingCallActivity if open
            try {
                Intent loaded = new Intent(ACTION_AVATAR_LOADED);
                loaded.setPackage(appCtx.getPackageName());
                loaded.putExtra(EXTRA_CALL_ID, callId);
                appCtx.sendBroadcast(loaded);
            } catch (Throwable ignored) {
            }
            // Update heads-up banner only if IncomingCallActivity is NOT covering the screen
            if (!isIncomingActivityResumedFor(callId)) {
                postIncomingCallBanner(appCtx, callId, callerId, safeName, safePhone, safeType, bmp, false);
            }
        });
    }

    static void resolveCallerAvatarAsync(
        Context ctx,
        String callId,
        String callerId,
        String avatarHint,
        AvatarCallback callback
    ) {
        if (ctx == null || callback == null) return;
        Bitmap cached = getCachedCallerAvatar(callId, callerId);
        if (cached != null) {
            callback.onAvatarReady(cached);
            return;
        }
        final Context appCtx = ctx.getApplicationContext();
        final String cleanCallId = callId != null ? callId.trim() : "";
        final String cleanCallerId = callerId != null ? callerId.trim() : "";
        final String cleanHint = avatarHint != null ? avatarHint.trim() : "";

        AVATAR_EXEC.execute(() -> {
            try {
                Bitmap bmp = null;
                if (!cleanHint.isEmpty()) {
                    bmp = decodeAvatarString(cleanHint);
                }
                if (bmp == null && !cleanCallerId.isEmpty()) {
                    bmp = fetchAllowedCallerAvatarFromFirestore(appCtx, cleanCallerId);
                }
                if (bmp != null && !bmp.isRecycled()) {
                    cacheCallerAvatar(cleanCallId, cleanCallerId, bmp);
                    callback.onAvatarReady(bmp);
                }
            } catch (Throwable ignored) {
            }
        });
    }

    private static Bitmap fetchAllowedCallerAvatarFromFirestore(Context ctx, String callerId) {
        String myUid = SurCallPrefs.getUid(ctx);
        String projectId = SurCallPrefs.getProjectId(ctx);
        if (projectId.isEmpty() || callerId.isEmpty()) return null;

        for (int attempt = 0; attempt < 2; attempt++) {
            String idToken = ensureValidFirebaseIdToken(ctx, attempt > 0);
            if (idToken.isEmpty()) return null;
            HttpURLConnection conn = null;
            try {
                String endpoint =
                    "https://firestore.googleapis.com/v1/projects/"
                        + projectId
                        + "/databases/(default)/documents/users/"
                        + Uri.encode(callerId);
                URL url = new URL(endpoint);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setRequestProperty("Authorization", "Bearer " + idToken);
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                int code = conn.getResponseCode();
                if (code == 401 && attempt == 0) {
                    continue;
                }
                if (code != 200) return null;

                String resp = readStream(conn.getInputStream());
                if (resp.isEmpty()) return null;
                JSONObject doc = new JSONObject(resp);
                JSONObject fields = doc.optJSONObject("fields");
                if (fields == null) return null;

                // Enforce caller's Profile Photo privacy setting
                String vis = readJsonStr(fields, "profilePhotoVisibility");
                if ("nobody".equalsIgnoreCase(vis)) {
                    return null;
                }
                if ("contacts".equalsIgnoreCase(vis)) {
                    if (myUid.isEmpty() || !arrayContainsStr(fields, "privacyContactIds", myUid)) {
                        return null;
                    }
                }

                String avatarVal = readJsonStr(fields, "avatar");
                if (avatarVal.isEmpty()) return null;
                return decodeAvatarString(avatarVal);
            } catch (Throwable ignored) {
                return null;
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
        return null;
    }

    private static Bitmap decodeAvatarString(String raw) {
        if (raw == null || raw.trim().isEmpty()) return null;
        String clean = raw.trim();
        try {
            Bitmap decoded = null;
            if (clean.startsWith("data:image")) {
                int commaIdx = clean.indexOf(',');
                if (commaIdx > 0 && commaIdx + 1 < clean.length()) {
                    byte[] data = Base64.decode(clean.substring(commaIdx + 1), Base64.DEFAULT);
                    decoded = BitmapFactory.decodeByteArray(data, 0, data.length);
                }
            } else if (clean.startsWith("http://") || clean.startsWith("https://")) {
                HttpURLConnection conn = null;
                try {
                    URL url = new URL(clean);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(6000);
                    conn.setReadTimeout(6000);
                    conn.setInstanceFollowRedirects(true);
                    if (conn.getResponseCode() == 200) {
                        try (InputStream is = conn.getInputStream()) {
                            decoded = BitmapFactory.decodeStream(is);
                        }
                    }
                } finally {
                    if (conn != null) conn.disconnect();
                }
            }
            if (decoded == null) return null;
            return centerCropSquare(decoded, 288);
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static Bitmap centerCropSquare(Bitmap src, int targetSize) {
        int w = src.getWidth();
        int h = src.getHeight();
        if (w <= 0 || h <= 0) return src;
        int side = Math.min(w, h);
        int x = (w - side) / 2;
        int y = (h - side) / 2;
        Bitmap cropped = (x == 0 && y == 0 && w == h)
            ? src
            : Bitmap.createBitmap(src, x, y, side, side);
        if (cropped.getWidth() > targetSize) {
            Bitmap scaled = Bitmap.createScaledBitmap(cropped, targetSize, targetSize, true);
            if (cropped != src && cropped != scaled) {
                cropped.recycle();
            }
            return scaled;
        }
        return cropped;
    }

    private static String readJsonStr(JSONObject fields, String key) {
        JSONObject f = fields.optJSONObject(key);
        return f != null ? f.optString("stringValue", "").trim() : "";
    }

    private static boolean arrayContainsStr(JSONObject fields, String key, String target) {
        JSONObject f = fields.optJSONObject(key);
        if (f == null) return false;
        JSONObject arrVal = f.optJSONObject("arrayValue");
        if (arrVal == null) return false;
        JSONArray values = arrVal.optJSONArray("values");
        if (values == null) return false;
        for (int i = 0; i < values.length(); i++) {
            JSONObject item = values.optJSONObject(i);
            if (item != null && target.equals(item.optString("stringValue", ""))) {
                return true;
            }
        }
        return false;
    }

    static void dismissIncomingCall(Context ctx, String callId, boolean markHandled) {
        if (ctx == null) return;
        Context appCtx = ctx.getApplicationContext();
        stopNativeRingtoneAndVibration();

        String targetId = (callId != null && !callId.trim().isEmpty())
            ? callId.trim()
            : SurCallPrefs.getActiveIncomingCallId(appCtx);

        if (markHandled && targetId != null && !targetId.isEmpty()) {
            SurCallPrefs.markCallHandled(appCtx, targetId);
        }
        SurCallPrefs.setActiveIncomingCallId(appCtx, "");
        clearCachedAvatarForCall(targetId);

        cancelIncomingBannerOnly(appCtx, targetId);

        try {
            Intent dismissIntent = new Intent(ACTION_DISMISS_INCOMING_UI);
            dismissIntent.setPackage(appCtx.getPackageName());
            if (targetId != null && !targetId.isEmpty()) {
                dismissIntent.putExtra(EXTRA_CALL_ID, targetId);
            }
            appCtx.sendBroadcast(dismissIntent);
        } catch (Throwable ignored) {
        }
    }

    static void declineCallEverywhere(Context ctx, String callId) {
        if (ctx == null || callId == null || callId.trim().isEmpty()) return;
        final Context appCtx = ctx.getApplicationContext();
        final String cleanCallId = callId.trim();

        dismissIncomingCall(appCtx, cleanCallId, true);

        // 1. Notify live WebView immediately if MainActivity is active/paused
        SurBackPlugin.dispatchDeclineToWebView(cleanCallId);

        // 2. Also update Firestore directly over REST so caller stops ringing even if app process was killed
        NETWORK_EXEC.execute(() -> patchCallStatusInFirestore(appCtx, cleanCallId, "rejected"));
    }

    static void busyCallEverywhere(Context ctx, String callId) {
        if (ctx == null || callId == null || callId.trim().isEmpty()) return;
        final Context appCtx = ctx.getApplicationContext();
        final String cleanCallId = callId.trim();
        SurCallPrefs.markCallHandled(appCtx, cleanCallId);
        NETWORK_EXEC.execute(() -> patchCallStatusInFirestore(appCtx, cleanCallId, "busy"));
    }

    static void watchRingingCallUntilClosed(Context ctx, String callId) {
        if (ctx == null || callId == null || callId.trim().isEmpty()) return;
        final Context appCtx = ctx.getApplicationContext();
        final String cleanCallId = callId.trim();
        RING_WATCH_EXEC.execute(() -> {
            String projectId = SurCallPrefs.getProjectId(appCtx);
            if (projectId.isEmpty()) return;
            long deadline = System.currentTimeMillis() + 36_000L;
            boolean firstCheck = true;
            while (System.currentTimeMillis() < deadline) {
                try {
                    Thread.sleep(firstCheck ? 500L : 1_100L);
                } catch (InterruptedException ignored) {
                    return;
                }
                firstCheck = false;
                if (SurBackPlugin.isCallActive()) return;
                if (SurCallPrefs.isCallHandled(appCtx, cleanCallId)) return;
                String activeId = SurCallPrefs.getActiveIncomingCallId(appCtx);
                if (!cleanCallId.equals(activeId)) return;

                String idToken = ensureValidFirebaseIdToken(appCtx, false);
                if (idToken.isEmpty()) return;

                HttpURLConnection conn = null;
                try {
                    String endpoint =
                        "https://firestore.googleapis.com/v1/projects/"
                            + projectId
                            + "/databases/(default)/documents/calls/"
                            + Uri.encode(cleanCallId);
                    URL url = new URL(endpoint);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setRequestProperty("Authorization", "Bearer " + idToken);
                    conn.setConnectTimeout(4_000);
                    conn.setReadTimeout(4_000);
                    int code = conn.getResponseCode();
                    if (code == 401) {
                        idToken = ensureValidFirebaseIdToken(appCtx, true);
                        continue;
                    }
                    if (code == 404) {
                        SurCallEngine.recordEndedReceived(cleanCallId, System.currentTimeMillis());
                        dismissIncomingCall(appCtx, cleanCallId, true);
                        SurCallEngine.endCall(cleanCallId, "remote_missing");
                        SurBackPlugin.dispatchRemoteCallEndToWebView(cleanCallId, "missed");
                        return;
                    }
                    if (code == 200) {
                        String resp = readStream(conn.getInputStream());
                        if (!resp.isEmpty()) {
                            JSONObject doc = new JSONObject(resp);
                            JSONObject fields = doc.optJSONObject("fields");
                            String status = fields != null ? readJsonStr(fields, "status") : "";
                            if (!status.isEmpty() && !"ringing".equals(status)) {
                                SurCallEngine.recordEndedReceived(cleanCallId, System.currentTimeMillis());
                                dismissIncomingCall(appCtx, cleanCallId, true);
                                SurCallEngine.endCall(cleanCallId, "remote_" + status);
                                SurBackPlugin.dispatchRemoteCallEndToWebView(cleanCallId, status);
                                return;
                            }
                        }
                    }
                } catch (Throwable ignored) {
                } finally {
                    if (conn != null) conn.disconnect();
                }
            }
        });
    }

    /**
     * Watches active outgoing/connecting/connected call over REST ONLY while app is backgrounded or locked,
     * so remote hangup still closes the call within ~1-2s even if WebView/Firestore streams pause under Doze.
     */
    static void watchActiveCallWhenBackgrounded(Context ctx, String callId) {
        if (ctx == null || callId == null || callId.trim().isEmpty()) return;
        final Context appCtx = ctx.getApplicationContext();
        final String cleanCallId = callId.trim();
        if (cleanCallId.equals(activeWatchCallId)) return;
        activeWatchCallId = cleanCallId;

        ACTIVE_WATCH_EXEC.execute(() -> {
            String projectId = SurCallPrefs.getProjectId(appCtx);
            if (projectId.isEmpty()) {
                if (cleanCallId.equals(activeWatchCallId)) activeWatchCallId = "";
                return;
            }
            long deadline = System.currentTimeMillis() + 5_400_000L; // 90 min bound
            while (System.currentTimeMillis() < deadline) {
                try {
                    Thread.sleep(SurBackPlugin.isAppCurrentlyForeground() ? 1_400L : 1_050L);
                } catch (InterruptedException ignored) {
                    break;
                }
                if (!cleanCallId.equals(activeWatchCallId)) return;
                if (!cleanCallId.equals(SurCallEngine.getActiveCallId()) || !SurCallEngine.isCallActive()) {
                    if (cleanCallId.equals(activeWatchCallId)) activeWatchCallId = "";
                    return;
                }
                // Only hit REST while app is backgrounded/non-interactive; foreground JS onSnapshot handles immediate updates
                boolean needRestPoll = !SurBackPlugin.isAppCurrentlyForeground();
                if (!needRestPoll) {
                    try {
                        PowerManager pm = (PowerManager) appCtx.getSystemService(Context.POWER_SERVICE);
                        if (pm != null && !pm.isInteractive()) {
                            needRestPoll = true;
                        }
                    } catch (Throwable ignored) {
                    }
                }
                if (!needRestPoll) continue;

                String idToken = ensureValidFirebaseIdToken(appCtx, false);
                if (idToken.isEmpty()) continue;

                HttpURLConnection conn = null;
                try {
                    String endpoint =
                        "https://firestore.googleapis.com/v1/projects/"
                            + projectId
                            + "/databases/(default)/documents/calls/"
                            + Uri.encode(cleanCallId);
                    URL url = new URL(endpoint);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setRequestProperty("Authorization", "Bearer " + idToken);
                    conn.setConnectTimeout(4_000);
                    conn.setReadTimeout(4_000);
                    int code = conn.getResponseCode();
                    if (code == 401) {
                        ensureValidFirebaseIdToken(appCtx, true);
                        continue;
                    }
                    if (code == 404) {
                        SurCallEngine.recordEndedReceived(cleanCallId, System.currentTimeMillis());
                        dismissIncomingCall(appCtx, cleanCallId, true);
                        SurCallEngine.endCall(cleanCallId, "remote_missing");
                        SurBackPlugin.dispatchRemoteCallEndToWebView(cleanCallId, "ended");
                        if (cleanCallId.equals(activeWatchCallId)) activeWatchCallId = "";
                        return;
                    }
                    if (code == 200) {
                        String resp = readStream(conn.getInputStream());
                        if (!resp.isEmpty()) {
                            JSONObject doc = new JSONObject(resp);
                            JSONObject fields = doc.optJSONObject("fields");
                            String status = fields != null ? readJsonStr(fields, "status") : "";
                            if (!status.isEmpty() && !"ringing".equals(status) && !"accepted".equals(status)) {
                                SurCallEngine.recordEndedReceived(cleanCallId, System.currentTimeMillis());
                                dismissIncomingCall(appCtx, cleanCallId, true);
                                SurCallEngine.endCall(cleanCallId, "remote_" + status);
                                SurBackPlugin.dispatchRemoteCallEndToWebView(cleanCallId, status);
                                if (cleanCallId.equals(activeWatchCallId)) activeWatchCallId = "";
                                return;
                            }
                        }
                    }
                } catch (Throwable ignored) {
                } finally {
                    if (conn != null) conn.disconnect();
                }
            }
            if (cleanCallId.equals(activeWatchCallId)) activeWatchCallId = "";
        });
    }

    static String ensureValidFirebaseIdToken(Context ctx) {
        return ensureValidFirebaseIdToken(ctx, false);
    }

    static String ensureValidFirebaseIdToken(Context ctx, boolean forceRefresh) {
        String idToken = SurCallPrefs.getIdToken(ctx);
        String refreshToken = SurCallPrefs.getRefreshToken(ctx);
        String apiKey = SurCallPrefs.getApiKey(ctx);
        long ageMs = System.currentTimeMillis() - SurCallPrefs.getTokenUpdatedAt(ctx);

        boolean needsRefresh = forceRefresh || idToken.isEmpty() || ageMs > 45L * 60_000L;
        if (!needsRefresh) return idToken;
        if (refreshToken.isEmpty() || apiKey.isEmpty()) return idToken;

        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://securetoken.googleapis.com/v1/token?key=" + apiKey);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            JSONObject body = new JSONObject();
            body.put("grant_type", "refresh_token");
            body.put("refresh_token", refreshToken);
            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
            }
            if (conn.getResponseCode() == 200) {
                String resp = readStream(conn.getInputStream());
                JSONObject json = new JSONObject(resp);
                String nextIdToken = json.optString("id_token", "");
                String nextRefresh = json.optString("refresh_token", refreshToken);
                if (!nextIdToken.isEmpty()) {
                    SurCallPrefs.updateTokens(ctx, nextIdToken, nextRefresh);
                    return nextIdToken;
                }
            }
        } catch (Throwable ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
        return forceRefresh ? "" : idToken;
    }

    static void patchCallStatusInFirestoreAsync(Context ctx, String callId, String status) {
        if (ctx == null || callId == null || callId.trim().isEmpty()) return;
        final Context appCtx = ctx.getApplicationContext();
        final String cleanCallId = callId.trim();
        final String safeStatus = (status != null && !status.trim().isEmpty()) ? status.trim() : "ended";
        NETWORK_EXEC.execute(() -> patchCallStatusInFirestore(appCtx, cleanCallId, safeStatus));
    }

    static void patchCallStatusInFirestore(Context ctx, String callId, String status) {
        String uid = SurCallPrefs.getUid(ctx);
        String projectId = SurCallPrefs.getProjectId(ctx);
        if (uid.isEmpty() || projectId.isEmpty() || callId == null || callId.trim().isEmpty()) return;
        String safeStatus = (status != null && !status.trim().isEmpty()) ? status.trim() : "rejected";

        for (int attempt = 0; attempt < 2; attempt++) {
            String idToken = ensureValidFirebaseIdToken(ctx, attempt > 0);
            if (idToken.isEmpty()) return;
            HttpURLConnection conn = null;
            try {
                String endpoint =
                    "https://firestore.googleapis.com/v1/projects/"
                        + projectId
                        + "/databases/(default)/documents/calls/"
                        + Uri.encode(callId.trim())
                        + "?updateMask.fieldPaths=status&updateMask.fieldPaths=endedBy&updateMask.fieldPaths=updatedAt";
                URL url = new URL(endpoint);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setRequestProperty("X-HTTP-Method-Override", "PATCH");
                conn.setRequestProperty("Authorization", "Bearer " + idToken);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                conn.setDoOutput(true);

                long now = System.currentTimeMillis();
                JSONObject fields = new JSONObject();
                fields.put("status", new JSONObject().put("stringValue", safeStatus));
                fields.put("endedBy", new JSONObject().put("stringValue", uid));
                fields.put("updatedAt", new JSONObject().put("integerValue", String.valueOf(now)));

                JSONObject payload = new JSONObject().put("fields", fields);
                byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                }
                int code = conn.getResponseCode();
                if (code == 401 && attempt == 0) {
                    continue;
                }
                return;
            } catch (Throwable ignored) {
                return;
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
    }

    static String readStream(InputStream is) {
        if (is == null) return "";
        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line);
            }
            return sb.toString();
        } catch (Throwable ignored) {
            return "";
        }
    }
}
