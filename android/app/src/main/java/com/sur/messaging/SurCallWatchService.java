package com.sur.messaging;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

public class SurCallWatchService extends Service {
    private static final int FOREGROUND_ID = 77099;
    private static final long POLL_INTERVAL_SEC = 4L;

    private ScheduledExecutorService scheduler;
    private String currentRingingCallId = "";

    static void ensureRunning(Context ctx) {
        if (ctx == null) return;
        Context appCtx = ctx.getApplicationContext();
        String uid = SurCallPrefs.getUid(appCtx);
        if (uid.isEmpty()) return;
        try {
            Intent intent = new Intent(appCtx, SurCallWatchService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                appCtx.startForegroundService(intent);
            } else {
                appCtx.startService(intent);
            }
        } catch (Throwable ignored) {
        }
    }

    static void stopWatching(Context ctx) {
        if (ctx == null) return;
        try {
            ctx.getApplicationContext().stopService(new Intent(ctx.getApplicationContext(), SurCallWatchService.class));
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        SurCallNotificationHelper.ensureCallNotificationChannels(this);
        promoteForeground();
        startPolling();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String uid = SurCallPrefs.getUid(this);
        if (uid.isEmpty()) {
            stopSelf();
            return START_NOT_STICKY;
        }
        promoteForeground();
        startPolling();
        return START_STICKY;
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        if (scheduler != null) {
            scheduler.shutdownNow();
            scheduler = null;
        }
        super.onDestroy();
    }

    private void promoteForeground() {
        try {
            Notification notif = new NotificationCompat.Builder(
                this,
                SurCallNotificationHelper.WATCH_SERVICE_CHANNEL_ID
            )
                .setSmallIcon(getApplicationInfo().icon)
                .setContentTitle("SUR")
                .setContentText("Ready for incoming calls")
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setSilent(true)
                .setOngoing(true)
                .setVisibility(NotificationCompat.VISIBILITY_SECRET)
                .build();

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    FOREGROUND_ID,
                    notif,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING
                );
            } else {
                startForeground(FOREGROUND_ID, notif);
            }
        } catch (Throwable ignored) {
        }
    }

    private synchronized void startPolling() {
        if (scheduler != null && !scheduler.isShutdown()) return;
        scheduler = Executors.newSingleThreadScheduledExecutor();
        scheduler.scheduleWithFixedDelay(
            this::pollFirestoreForRingingCall,
            3L,
            POLL_INTERVAL_SEC,
            TimeUnit.SECONDS
        );
    }

    private void pollFirestoreForRingingCall() {
        try {
            String uid = SurCallPrefs.getUid(this);
            String projectId = SurCallPrefs.getProjectId(this);
            if (uid.isEmpty() || projectId.isEmpty()) return;

            // Avoid redundant work when WebView activity is actively visible in foreground
            if (SurBackPlugin.isAppCurrentlyForeground()) {
                currentRingingCallId = "";
                return;
            }

            String idToken = SurCallNotificationHelper.ensureValidFirebaseIdToken(this);
            if (idToken.isEmpty()) return;

            String endpoint =
                "https://firestore.googleapis.com/v1/projects/"
                    + projectId
                    + "/databases/(default)/documents:runQuery";
            URL url = new URL(endpoint);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            try {
                conn.setRequestMethod("POST");
                conn.setRequestProperty("Authorization", "Bearer " + idToken);
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setDoOutput(true);

                // Single-field query on calleeId == uid (zero composite index required)
                JSONObject structuredQuery = new JSONObject();
                structuredQuery.put(
                    "from",
                    new JSONArray().put(new JSONObject().put("collectionId", "calls"))
                );
                structuredQuery.put(
                    "where",
                    new JSONObject().put(
                        "fieldFilter",
                        new JSONObject()
                            .put("field", new JSONObject().put("fieldPath", "calleeId"))
                            .put("op", "EQUAL")
                            .put("value", new JSONObject().put("stringValue", uid))
                    )
                );
                structuredQuery.put("limit", 15);

                JSONObject body = new JSONObject().put("structuredQuery", structuredQuery);
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                }

                int code = conn.getResponseCode();
                if (code == 401) {
                    // Force token refresh next cycle
                    SurCallPrefs.updateTokens(this, "", "");
                    return;
                }
                if (code != 200) return;

                String resp = SurCallNotificationHelper.readStream(conn.getInputStream());
                if (resp.isEmpty()) return;

                JSONArray results = new JSONArray(resp);
                long now = System.currentTimeMillis();
                String newestCallId = "";
                String newestCallerId = "";
                String newestCallerName = "SUR User";
                String newestCallerPhone = "";
                String newestCallType = "audio";
                long newestCreatedAt = -1L;

                for (int i = 0; i < results.length(); i++) {
                    JSONObject row = results.optJSONObject(i);
                    if (row == null || !row.has("document")) continue;
                    JSONObject docObj = row.optJSONObject("document");
                    if (docObj == null) continue;
                    JSONObject fields = docObj.optJSONObject("fields");
                    if (fields == null) continue;

                    String status = readStr(fields, "status");
                    if (!"ringing".equals(status)) continue;

                    String callId = readStr(fields, "id");
                    String callerId = readStr(fields, "callerId");
                    long createdAt = readNum(fields, "createdAt");
                    if (callId.isEmpty() || callerId.isEmpty() || callerId.equals(uid)) continue;
                    if (createdAt > 0 && now - createdAt > 180_000L) continue;

                    if (createdAt >= newestCreatedAt) {
                        newestCreatedAt = createdAt;
                        newestCallId = callId;
                        newestCallerId = callerId;
                        String cname = readStr(fields, "callerName");
                        newestCallerName = cname.isEmpty() ? "SUR User" : cname;
                        newestCallerPhone = readStr(fields, "callerPhone");
                        newestCallType = "video".equals(readStr(fields, "callType")) ? "video" : "audio";
                    }
                }

                if (newestCallId.isEmpty()) {
                    if (!currentRingingCallId.isEmpty()) {
                        SurCallNotificationHelper.dismissIncomingCall(this, currentRingingCallId, false);
                        currentRingingCallId = "";
                    }
                    return;
                }

                if (SurCallPrefs.isCallHandled(this, newestCallId)) {
                    return;
                }

                // Enforce hidden chat & privacy call filters
                if (SurCallPrefs.isHiddenCaller(this, newestCallerId)) {
                    SurCallNotificationHelper.declineCallEverywhere(this, newestCallId);
                    return;
                }
                String whoCanCall = SurCallPrefs.getWhoCanCallMe(this);
                if ("nobody".equals(whoCanCall)) {
                    SurCallNotificationHelper.declineCallEverywhere(this, newestCallId);
                    return;
                }
                if ("contacts".equals(whoCanCall) && !SurCallPrefs.isKnownContact(this, newestCallerId)) {
                    SurCallNotificationHelper.declineCallEverywhere(this, newestCallId);
                    return;
                }

                if (!newestCallId.equals(currentRingingCallId)) {
                    currentRingingCallId = newestCallId;
                    SurCallNotificationHelper.showIncomingCallNotification(
                        this,
                        newestCallId,
                        newestCallerId,
                        newestCallerName,
                        newestCallerPhone,
                        newestCallType,
                        SurCallPrefs.isCallSoundEnabled(this),
                        SurCallPrefs.isVibrationEnabled(this)
                    );
                }
            } finally {
                conn.disconnect();
            }
        } catch (Throwable ignored) {
        }
    }

    private static String readStr(JSONObject fields, String key) {
        JSONObject f = fields.optJSONObject(key);
        return f != null ? f.optString("stringValue", "") : "";
    }

    private static long readNum(JSONObject fields, String key) {
        JSONObject f = fields.optJSONObject(key);
        if (f == null) return 0L;
        if (f.has("integerValue")) {
            try {
                return Long.parseLong(f.optString("integerValue", "0"));
            } catch (NumberFormatException ignored) {
                return 0L;
            }
        }
        if (f.has("doubleValue")) {
            return (long) f.optDouble("doubleValue", 0.0);
        }
        return 0L;
    }
}
