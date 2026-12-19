package com.sur.messaging;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

final class SurCallNotificationHelper {
    static final String CALL_CHANNEL_ID = "sur_incoming_calls_v3";
    private static final String LEGACY_CALL_CHANNEL_ID = "sur_incoming_calls_v2";
    static final String WATCH_SERVICE_CHANNEL_ID = "sur_call_watch_service_v1";
    static final String ACTION_DECLINE_CALL = "com.sur.messaging.ACTION_DECLINE_CALL";
    static final String ACTION_DISMISS_INCOMING_UI = "com.sur.messaging.ACTION_DISMISS_INCOMING_UI";

    static final String EXTRA_CALL_ID = "surCallId";
    static final String EXTRA_CALL_ACTION = "surCallAction";
    static final String EXTRA_CALLER_ID = "surCallerId";
    static final String EXTRA_CALLER_NAME = "surCallerName";
    static final String EXTRA_CALLER_PHONE = "surCallerPhone";
    static final String EXTRA_CALL_TYPE = "surCallType";

    private static final int FALLBACK_CALL_NOTIF_ID = 77001;
    private static final ExecutorService NETWORK_EXEC = Executors.newSingleThreadExecutor();
    private static final Object AUDIO_LOCK = new Object();
    private static Ringtone activeRingtone = null;
    private static Vibrator activeVibrator = null;

    private SurCallNotificationHelper() {}

    static int notifIdForCall(String callId) {
        if (callId == null || callId.trim().isEmpty()) return FALLBACK_CALL_NOTIF_ID;
        return 70000 + (Math.abs(callId.hashCode()) % 9000);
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

            if (nm.getNotificationChannel(LEGACY_CALL_CHANNEL_ID) != null) {
                try {
                    nm.deleteNotificationChannel(LEGACY_CALL_CHANNEL_ID);
                } catch (Throwable ignored) {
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

            if (nm.getNotificationChannel(WATCH_SERVICE_CHANNEL_ID) == null) {
                NotificationChannel watchCh = new NotificationChannel(
                    WATCH_SERVICE_CHANNEL_ID,
                    "SUR Call Availability",
                    NotificationManager.IMPORTANCE_MIN
                );
                watchCh.setDescription("Keeps SUR ready to receive incoming calls when closed");
                watchCh.setShowBadge(false);
                watchCh.enableLights(false);
                watchCh.enableVibration(false);
                watchCh.setSound(null, null);
                watchCh.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
                nm.createNotificationChannel(watchCh);
            }
        } catch (Throwable ignored) {
        }
    }

    static void startNativeRingtoneAndVibration(Context ctx, boolean playSound, boolean vibrate) {
        if (ctx == null) return;
        synchronized (AUDIO_LOCK) {
            stopNativeRingtoneAndVibrationInternal();
            if (playSound) {
                try {
                    AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                    if (am != null) {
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

    static void stopNativeRingtoneAndVibration() {
        synchronized (AUDIO_LOCK) {
            stopNativeRingtoneAndVibrationInternal();
        }
    }

    private static void stopNativeRingtoneAndVibrationInternal() {
        if (activeRingtone != null) {
            try {
                if (activeRingtone.isPlaying()) {
                    activeRingtone.stop();
                }
            } catch (Throwable ignored) {
            }
            activeRingtone = null;
        }
        if (activeVibrator != null) {
            try {
                activeVibrator.cancel();
            } catch (Throwable ignored) {
            }
            activeVibrator = null;
        }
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
        if (ctx == null || callId == null || callId.trim().isEmpty()) return;
        Context appCtx = ctx.getApplicationContext();
        ensureCallNotificationChannels(appCtx);

        String safeName = (callerName != null && !callerName.trim().isEmpty())
            ? callerName.trim()
            : "SUR User";
        String safeType = "video".equalsIgnoreCase(callType) ? "video" : "audio";
        String safePhone = callerPhone != null ? callerPhone.trim() : "";

        SurCallPrefs.setActiveIncomingCallId(appCtx, callId);
        startNativeRingtoneAndVibration(appCtx, playSound, vibrate);

        int notifId = notifIdForCall(callId);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }

        // Full-Screen Intent -> Dedicated lock-screen / floating full-screen IncomingCallActivity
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
        PendingIntent fullScreenPi = PendingIntent.getActivity(appCtx, notifId + 1, fullScreenIntent, piFlags);

        // Answer Action -> Launch MainActivity directly into active call acceptance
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

        // Content Tap -> Launch IncomingCallActivity (full screen answer/decline)
        PendingIntent contentPi = PendingIntent.getActivity(appCtx, notifId + 3, fullScreenIntent, piFlags);

        // Decline Action -> BroadcastReceiver (declines cleanly even if app is closed)
        Intent declineIntent = new Intent(appCtx, SurCallActionReceiver.class);
        declineIntent.setAction(ACTION_DECLINE_CALL);
        declineIntent.putExtra(EXTRA_CALL_ID, callId);
        declineIntent.putExtra(EXTRA_CALLER_ID, callerId != null ? callerId : "");
        declineIntent.putExtra(EXTRA_CALL_TYPE, safeType);
        PendingIntent declinePi = PendingIntent.getBroadcast(appCtx, notifId + 4, declineIntent, piFlags);

        boolean canPostNotifs = Build.VERSION.SDK_INT < 33
            || ContextCompat.checkSelfPermission(appCtx, "android.permission.POST_NOTIFICATIONS")
                == PackageManager.PERMISSION_GRANTED;

        if (canPostNotifs) {
            try {
                NotificationManager nm =
                    (NotificationManager) appCtx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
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
                        .setOnlyAlertOnce(true)
                        .setSilent(true)
                        .setTimeoutAfter(32_000L)
                        .setContentIntent(contentPi)
                        .setFullScreenIntent(fullScreenPi, true);

                    try {
                        Person callerPerson = new Person.Builder()
                            .setName(safeName)
                            .setImportant(true)
                            .build();
                        builder.setStyle(
                            NotificationCompat.CallStyle.forIncomingCall(callerPerson, declinePi, answerPi)
                                .setIsVideo("video".equals(safeType))
                        );
                    } catch (Throwable ignored) {
                        builder.addAction(0, "Decline", declinePi);
                        builder.addAction(0, "Answer", answerPi);
                    }

                    nm.notify(notifId, builder.build());
                }
            } catch (Throwable ignored) {
            }
        }

        // Proactively pop IncomingCallActivity if screen is locked or background full-screen is permitted
        try {
            appCtx.startActivity(fullScreenIntent);
        } catch (Throwable ignored) {
            // Android 10+ background activity restrictions fall back cleanly to FullScreenIntent + Heads-Up CallStyle banner
        }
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

        try {
            NotificationManager nm =
                (NotificationManager) appCtx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                if (targetId != null && !targetId.isEmpty()) {
                    nm.cancel(notifIdForCall(targetId));
                } else {
                    nm.cancel(FALLBACK_CALL_NOTIF_ID);
                }
            }
        } catch (Throwable ignored) {
        }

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
        NETWORK_EXEC.execute(() -> patchCallRejectedInFirestore(appCtx, cleanCallId));
    }

    static String ensureValidFirebaseIdToken(Context ctx) {
        String idToken = SurCallPrefs.getIdToken(ctx);
        String refreshToken = SurCallPrefs.getRefreshToken(ctx);
        String apiKey = SurCallPrefs.getApiKey(ctx);
        long ageMs = System.currentTimeMillis() - SurCallPrefs.getTokenUpdatedAt(ctx);

        boolean needsRefresh = idToken.isEmpty() || ageMs > 45L * 60_000L;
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
        return idToken;
    }

    private static void patchCallRejectedInFirestore(Context ctx, String callId) {
        String uid = SurCallPrefs.getUid(ctx);
        String projectId = SurCallPrefs.getProjectId(ctx);
        String idToken = ensureValidFirebaseIdToken(ctx);
        if (uid.isEmpty() || projectId.isEmpty() || idToken.isEmpty()) return;

        HttpURLConnection conn = null;
        try {
            String endpoint =
                "https://firestore.googleapis.com/v1/projects/"
                    + projectId
                    + "/databases/(default)/documents/calls/"
                    + callId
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
            fields.put("status", new JSONObject().put("stringValue", "rejected"));
            fields.put("endedBy", new JSONObject().put("stringValue", uid));
            fields.put("updatedAt", new JSONObject().put("integerValue", String.valueOf(now)));

            JSONObject payload = new JSONObject().put("fields", fields);
            byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
            }
            conn.getResponseCode();
        } catch (Throwable ignored) {
        } finally {
            if (conn != null) conn.disconnect();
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
