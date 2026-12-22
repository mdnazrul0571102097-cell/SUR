package com.sur.messaging;

import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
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
    private static final int ALARM_REQUEST_CODE = 77100;
    private static final long POLL_INTERVAL_SEC = 4L;
    private static final long DOZE_HEARTBEAT_MS = 15_000L;
    private static final long MESSAGE_CLOCK_SKEW_MS = 5_000L;
    static final String ACTION_POLL_NOW = "com.sur.messaging.ACTION_POLL_NOW";

    private ScheduledExecutorService scheduler;
    private String currentRingingCallId = "";
    private BroadcastReceiver screenStateReceiver;

    static void ensureRunning(Context ctx) {
        startInternal(ctx, false);
    }

    static void ensureRunningWithPollNow(Context ctx) {
        startInternal(ctx, true);
    }

    private static void startInternal(Context ctx, boolean pollNow) {
        if (ctx == null) return;
        Context appCtx = ctx.getApplicationContext();
        String uid = SurCallPrefs.getUid(appCtx);
        if (uid.isEmpty()) return;
        try {
            Intent intent = new Intent(appCtx, SurCallWatchService.class);
            if (pollNow) {
                intent.setAction(ACTION_POLL_NOW);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                appCtx.startForegroundService(intent);
            } else {
                appCtx.startService(intent);
            }
            scheduleNextDozeWakeup(appCtx, DOZE_HEARTBEAT_MS);
        } catch (Throwable ignored) {
            scheduleNextDozeWakeup(appCtx, DOZE_HEARTBEAT_MS);
        }
    }

    static void stopWatching(Context ctx) {
        if (ctx == null) return;
        Context appCtx = ctx.getApplicationContext();
        cancelDozeWakeup(appCtx);
        try {
            appCtx.stopService(new Intent(appCtx, SurCallWatchService.class));
        } catch (Throwable ignored) {
        }
    }

    static void scheduleNextDozeWakeup(Context ctx, long delayMs) {
        if (ctx == null) return;
        Context appCtx = ctx.getApplicationContext();
        if (SurCallPrefs.getUid(appCtx).isEmpty()) return;
        try {
            AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(appCtx, SurCallWatchAlarmReceiver.class);
            intent.setAction(SurCallWatchAlarmReceiver.ACTION_ALARM_WAKEUP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(appCtx, ALARM_REQUEST_CODE, intent, piFlags);
            long triggerAt = SystemClock.elapsedRealtime() + Math.max(5_000L, delayMs);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            }
        } catch (Throwable ignored) {
        }
    }

    static void cancelDozeWakeup(Context ctx) {
        if (ctx == null) return;
        try {
            Context appCtx = ctx.getApplicationContext();
            AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(appCtx, SurCallWatchAlarmReceiver.class);
            intent.setAction(SurCallWatchAlarmReceiver.ACTION_ALARM_WAKEUP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(appCtx, ALARM_REQUEST_CODE, intent, piFlags);
            am.cancel(pi);
        } catch (Throwable ignored) {
        }
    }

    private static boolean isDeviceInActiveForeground(Context ctx) {
        if (!SurBackPlugin.isAppCurrentlyForeground()) return false;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) {
                return false;
            }
            KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && km.isKeyguardLocked()) {
                return false;
            }
        } catch (Throwable ignored) {
        }
        return true;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        SurCallNotificationHelper.ensureCallNotificationChannels(this);
        promoteForeground();
        registerScreenStateReceiver();
        startPolling();
        scheduleNextDozeWakeup(this, DOZE_HEARTBEAT_MS);
    }

    private void registerScreenStateReceiver() {
        if (screenStateReceiver != null) return;
        screenStateReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null || SurCallPrefs.getUid(context).isEmpty()) return;
                String action = intent.getAction();
                if (Intent.ACTION_SCREEN_OFF.equals(action) || Intent.ACTION_USER_PRESENT.equals(action)) {
                    scheduleNextDozeWakeup(context, DOZE_HEARTBEAT_MS);
                    ScheduledExecutorService exec = scheduler;
                    if (exec != null && !exec.isShutdown()) {
                        exec.execute(() -> runBackgroundPollTick(true));
                    }
                }
            }
        };
        try {
            IntentFilter filter = new IntentFilter();
            filter.addAction(Intent.ACTION_SCREEN_OFF);
            filter.addAction(Intent.ACTION_USER_PRESENT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(screenStateReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(screenStateReceiver, filter);
            }
        } catch (Throwable ignored) {
            screenStateReceiver = null;
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String uid = SurCallPrefs.getUid(this);
        if (uid.isEmpty()) {
            cancelDozeWakeup(this);
            stopSelf();
            return START_NOT_STICKY;
        }
        promoteForeground();
        startPolling();
        scheduleNextDozeWakeup(this, DOZE_HEARTBEAT_MS);
        if (intent != null && ACTION_POLL_NOW.equals(intent.getAction())) {
            ScheduledExecutorService exec = scheduler;
            if (exec != null && !exec.isShutdown()) {
                exec.execute(() -> runBackgroundPollTick(true));
            }
        }
        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (!SurCallPrefs.getUid(this).isEmpty()) {
            scheduleNextDozeWakeup(this, 3_000L);
            ensureRunning(this);
        }
        super.onTaskRemoved(rootIntent);
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        if (screenStateReceiver != null) {
            try {
                unregisterReceiver(screenStateReceiver);
            } catch (Throwable ignored) {
            }
            screenStateReceiver = null;
        }
        if (scheduler != null) {
            scheduler.shutdownNow();
            scheduler = null;
        }
        if (!SurCallPrefs.getUid(this).isEmpty()) {
            scheduleNextDozeWakeup(this, 5_000L);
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
            () -> runBackgroundPollTick(false),
            2L,
            POLL_INTERVAL_SEC,
            TimeUnit.SECONDS
        );
    }

    private void runBackgroundPollTick(boolean forceMessages) {
        if (SurCallPrefs.getUid(this).isEmpty()) return;
        if (isDeviceInActiveForeground(this)) {
            currentRingingCallId = "";
            return;
        }

        PowerManager.WakeLock wl = null;
        WifiManager.WifiLock wifiLock = null;
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sur:callWatchPoll");
                wl.setReferenceCounted(false);
                wl.acquire(10_000L);
            }
        } catch (Throwable ignored) {
        }
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                @SuppressWarnings("deprecation")
                int wifiMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                    : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifiLock = wm.createWifiLock(wifiMode, "sur:callWatchWifi");
                wifiLock.setReferenceCounted(false);
                wifiLock.acquire();
            }
        } catch (Throwable ignored) {
        }

        try {
            refreshBlockedIdsFromFirestore();
            pollFirestoreForRingingCall();
            pollFirestoreForNewMessages();
        } finally {
            if (wifiLock != null) {
                try {
                    if (wifiLock.isHeld()) wifiLock.release();
                } catch (Throwable ignored) {
                }
            }
            if (wl != null) {
                try {
                    if (wl.isHeld()) wl.release();
                } catch (Throwable ignored) {
                }
            }
        }
    }

    private void refreshBlockedIdsFromFirestore() {
        try {
            String uid = SurCallPrefs.getUid(this);
            String projectId = SurCallPrefs.getProjectId(this);
            if (uid.isEmpty() || projectId.isEmpty()) return;

            for (int attempt = 0; attempt < 2; attempt++) {
                String idToken = SurCallNotificationHelper.ensureValidFirebaseIdToken(this, attempt > 0);
                if (idToken.isEmpty()) return;

                String endpoint =
                    "https://firestore.googleapis.com/v1/projects/"
                        + projectId
                        + "/databases/(default)/documents/users/"
                        + android.net.Uri.encode(uid)
                        + "/blocked?pageSize=200";
                URL url = new URL(endpoint);
                HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                try {
                    conn.setRequestMethod("GET");
                    conn.setRequestProperty("Authorization", "Bearer " + idToken);
                    conn.setConnectTimeout(5000);
                    conn.setReadTimeout(5000);

                    int code = conn.getResponseCode();
                    if (code == 401) {
                        SurCallPrefs.invalidateIdToken(this);
                        if (attempt == 0) continue;
                        return;
                    }
                    if (code != 200) return;

                    String resp = SurCallNotificationHelper.readStream(conn.getInputStream());
                    if (resp.isEmpty()) {
                        SurCallPrefs.saveBlockedIds(this, "");
                        return;
                    }
                    JSONObject json = new JSONObject(resp);
                    JSONArray docs = json.optJSONArray("documents");
                    StringBuilder csv = new StringBuilder();
                    if (docs != null) {
                        for (int i = 0; i < docs.length(); i++) {
                            JSONObject docObj = docs.optJSONObject(i);
                            if (docObj == null) continue;
                            String targetId = "";
                            JSONObject fields = docObj.optJSONObject("fields");
                            if (fields != null) {
                                targetId = readStr(fields, "targetUserId").trim();
                            }
                            if (targetId.isEmpty()) {
                                String name = docObj.optString("name", "");
                                int slash = name.lastIndexOf('/');
                                if (slash >= 0 && slash + 1 < name.length()) {
                                    targetId = name.substring(slash + 1).trim();
                                }
                            }
                            if (!targetId.isEmpty()) {
                                if (csv.length() > 0) csv.append(',');
                                csv.append(targetId);
                            }
                        }
                    }
                    SurCallPrefs.saveBlockedIds(this, csv.toString());
                    return;
                } finally {
                    conn.disconnect();
                }
            }
        } catch (Throwable ignored) {
            // Keep previously cached blocked IDs on transient network error
        }
    }

    private void pollFirestoreForRingingCall() {
        try {
            String uid = SurCallPrefs.getUid(this);
            String projectId = SurCallPrefs.getProjectId(this);
            if (uid.isEmpty() || projectId.isEmpty()) return;
            if (isDeviceInActiveForeground(this)) {
                currentRingingCallId = "";
                return;
            }

            for (int attempt = 0; attempt < 2; attempt++) {
                String idToken = SurCallNotificationHelper.ensureValidFirebaseIdToken(this, attempt > 0);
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
                    structuredQuery.put("limit", 100);

                    JSONObject body = new JSONObject().put("structuredQuery", structuredQuery);
                    byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(bytes);
                    }

                    int code = conn.getResponseCode();
                    if (code == 401) {
                        SurCallPrefs.invalidateIdToken(this);
                        if (attempt == 0) continue;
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
                    String newestCallerAvatar = "";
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
                            newestCallerAvatar = readStr(fields, "callerAvatar");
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

                    // Enforce blocked users, hidden chat & privacy call filters
                    if (SurCallPrefs.isBlockedUser(this, newestCallerId)
                        || SurCallPrefs.isHiddenCaller(this, newestCallerId)) {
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

                    // Never interrupt an already active call with full-screen UI:
                    // - When SUR is open in foreground, let App.tsx show the Call Waiting banner & beep
                    // - When SUR is backgrounded during a call, mark busy and show a subtle waiting alert
                    if (SurBackPlugin.isCallActive()) {
                        if (SurBackPlugin.isAppCurrentlyForeground()) {
                            return;
                        }
                        if (!newestCallId.equals(currentRingingCallId)) {
                            currentRingingCallId = newestCallId;
                            SurCallNotificationHelper.busyCallEverywhere(this, newestCallId);
                            if (!SurCallPrefs.isHiddenCaller(this, newestCallerId) && !newestCallerId.isEmpty()) {
                                SurBackPlugin.ensureMessageNotificationChannels(this);
                                SurBackPlugin.postMessageNotification(
                                    this,
                                    newestCallerName,
                                    "Call waiting · Busy on another call",
                                    newestCallerId,
                                    false,
                                    SurCallPrefs.isVibrationEnabled(this),
                                    SurCallPrefs.getMessageTone(this)
                                );
                            }
                        }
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
                            newestCallerAvatar,
                            SurCallPrefs.isCallSoundEnabled(this),
                            SurCallPrefs.isVibrationEnabled(this)
                        );
                    }
                    return;
                } finally {
                    conn.disconnect();
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private void pollFirestoreForNewMessages() {
        try {
            String uid = SurCallPrefs.getUid(this);
            String projectId = SurCallPrefs.getProjectId(this);
            if (uid.isEmpty() || projectId.isEmpty()) return;
            if (isDeviceInActiveForeground(this)) return;

            for (int attempt = 0; attempt < 2; attempt++) {
                String idToken = SurCallNotificationHelper.ensureValidFirebaseIdToken(this, attempt > 0);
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

                    // Single-field query on participantIds array-contains uid (zero composite index required)
                    JSONObject structuredQuery = new JSONObject();
                    structuredQuery.put(
                        "from",
                        new JSONArray().put(new JSONObject().put("collectionId", "conversations"))
                    );
                    structuredQuery.put(
                        "where",
                        new JSONObject().put(
                            "fieldFilter",
                            new JSONObject()
                                .put("field", new JSONObject().put("fieldPath", "participantIds"))
                                .put("op", "ARRAY_CONTAINS")
                                .put("value", new JSONObject().put("stringValue", uid))
                        )
                    );
                    structuredQuery.put("limit", 100);

                    JSONObject body = new JSONObject().put("structuredQuery", structuredQuery);
                    byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(bytes);
                    }

                    int code = conn.getResponseCode();
                    if (code == 401) {
                        SurCallPrefs.invalidateIdToken(this);
                        if (attempt == 0) continue;
                        return;
                    }
                    if (code != 200) return;

                    String resp = SurCallNotificationHelper.readStream(conn.getInputStream());
                    if (resp.isEmpty()) return;

                    JSONArray results = new JSONArray(resp);
                    long lastChecked = SurCallPrefs.getLastMsgCheckedAt(this);
                    long cutoff = Math.max(0L, lastChecked - MESSAGE_CLOCK_SKEW_MS);
                    long maxSeenAt = lastChecked;
                    boolean isFirstBaseline = (lastChecked <= 0L);

                    boolean msgSound = SurCallPrefs.isMessageSoundEnabled(this);
                    boolean msgVibrate = SurCallPrefs.isMessageVibrationEnabled(this);
                    String msgTone = SurCallPrefs.getMessageTone(this);

                    for (int i = 0; i < results.length(); i++) {
                        JSONObject row = results.optJSONObject(i);
                        if (row == null || !row.has("document")) continue;
                        JSONObject docObj = row.optJSONObject("document");
                        if (docObj == null) continue;
                        JSONObject fields = docObj.optJSONObject("fields");
                        if (fields == null) continue;

                        JSONObject lastMsgField = fields.optJSONObject("lastMessage");
                        if (lastMsgField == null) continue;
                        JSONObject mapValue = lastMsgField.optJSONObject("mapValue");
                        if (mapValue == null) continue;
                        JSONObject msgFields = mapValue.optJSONObject("fields");
                        if (msgFields == null) continue;

                        long createdAt = readNum(msgFields, "createdAt");
                        if (createdAt > maxSeenAt) {
                            maxSeenAt = createdAt;
                        }
                        if (isFirstBaseline) continue;

                        String msgId = readStr(msgFields, "id");
                        String senderId = readStr(msgFields, "senderId");
                        if (msgId.isEmpty() || senderId.isEmpty() || senderId.equals(uid)) continue;
                        if (createdAt <= cutoff) continue;
                        if (SurCallPrefs.isMessageNotified(this, msgId)) continue;

                        boolean isGroup = readBool(fields, "isGroup");
                        String convId = readStr(fields, "id");
                        String peerId = isGroup ? convId : findOtherParticipant(fields, uid);
                        if (peerId.isEmpty()) peerId = senderId;

                        if ((!isGroup && (SurCallPrefs.isBlockedUser(this, peerId) || SurCallPrefs.isBlockedUser(this, senderId)))
                            || SurCallPrefs.isMutedConversation(this, peerId)
                            || SurCallPrefs.isHiddenCaller(this, peerId)) {
                            SurCallPrefs.markMessageNotified(this, msgId);
                            continue;
                        }

                        String senderName = readStr(msgFields, "senderName");
                        String groupName = readStr(fields, "groupName");
                        String title = isGroup && !groupName.isEmpty()
                            ? groupName
                            : (!senderName.isEmpty() ? senderName : "SUR");
                        String preview = formatMessagePreview(msgFields, isGroup, senderName);

                        SurCallPrefs.markMessageNotified(this, msgId);
                        SurBackPlugin.postMessageNotification(
                            this,
                            title,
                            preview,
                            peerId,
                            msgSound,
                            msgVibrate,
                            msgTone
                        );
                    }

                    if (isFirstBaseline) {
                        long baseline = Math.max(maxSeenAt, System.currentTimeMillis());
                        SurCallPrefs.setLastMsgCheckedAt(this, baseline);
                    } else if (maxSeenAt > lastChecked) {
                        SurCallPrefs.setLastMsgCheckedAt(this, maxSeenAt);
                    }
                    return;
                } finally {
                    conn.disconnect();
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private static String findOtherParticipant(JSONObject fields, String uid) {
        JSONObject pField = fields.optJSONObject("participantIds");
        if (pField == null) return "";
        JSONObject arrVal = pField.optJSONObject("arrayValue");
        if (arrVal == null) return "";
        JSONArray values = arrVal.optJSONArray("values");
        if (values == null) return "";
        for (int i = 0; i < values.length(); i++) {
            JSONObject v = values.optJSONObject(i);
            if (v == null) continue;
            String p = v.optString("stringValue", "");
            if (!p.isEmpty() && !p.equals(uid)) return p;
        }
        return "";
    }

    private static String formatMessagePreview(JSONObject msgFields, boolean isGroup, String senderName) {
        String base;
        if (readBool(msgFields, "isPrivate")) {
            base = "New message";
        } else {
            String type = readStr(msgFields, "type");
            String text = readStr(msgFields, "text").trim();
            if ("voice".equals(type)) {
                long dur = readNum(msgFields, "durationSec");
                base = dur > 0 ? ("Voice message · " + dur + "s") : "Voice message";
            } else if ("image".equals(type)) {
                base = text.isEmpty() ? "Photo" : ("Photo: " + text);
            } else if ("video".equals(type)) {
                base = text.isEmpty() ? "Video" : ("Video: " + text);
            } else if ("file".equals(type)) {
                String fn = readStr(msgFields, "fileName");
                base = fn.isEmpty() ? "Document" : fn;
            } else if ("location".equals(type)) {
                base = "Shared location";
            } else if ("contact".equals(type)) {
                base = text.isEmpty() ? "Contact" : text;
            } else if ("missed_call".equals(type)) {
                String ct = readStr(msgFields, "callType");
                boolean isDeclined = "Declined Audio Call".equals(text) || "Declined Video Call".equals(text);
                boolean isBusy = "Outgoing Audio Call (Busy)".equals(text) || "Outgoing Video Call (Busy)".equals(text);
                if (isBusy) {
                    base = "video".equals(ct) ? "Outgoing video call (Busy)" : "Outgoing audio call (Busy)";
                } else if (isDeclined) {
                    base = "video".equals(ct) ? "Declined video call" : "Declined audio call";
                } else {
                    base = "video".equals(ct) ? "Missed video call" : "Missed audio call";
                }
            } else {
                base = text.isEmpty() ? "New message" : text;
            }
        }
        if (isGroup && senderName != null && !senderName.trim().isEmpty()) {
            return senderName.trim() + ": " + base;
        }
        return base;
    }

    private static String readStr(JSONObject fields, String key) {
        JSONObject f = fields.optJSONObject(key);
        return f != null ? f.optString("stringValue", "") : "";
    }

    private static boolean readBool(JSONObject fields, String key) {
        JSONObject f = fields.optJSONObject(key);
        return f != null && f.optBoolean("booleanValue", false);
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
