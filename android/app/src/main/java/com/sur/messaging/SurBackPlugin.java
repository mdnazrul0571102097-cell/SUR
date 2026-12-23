package com.sur.messaging;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaScannerConnection;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import org.json.JSONObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.messaging.FirebaseMessaging;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.List;

@CapacitorPlugin(
    name = "SurBack",
    permissions = {
        @Permission(alias = "audio", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
        @Permission(alias = "bluetooth", strings = { "android.permission.BLUETOOTH_CONNECT" }),
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }),
        @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
    }
)
public class SurBackPlugin extends Plugin {
    private static final String MSG_CHANNEL_HIGH_LEGACY = "sur_messages_high_v1";
    private static final String MSG_CHANNEL_HIGH_LEGACY_V2 = "sur_messages_high_v2";
    private static final String MSG_CHANNEL_QUIET_LEGACY = "sur_messages_quiet_v1";
    private static final String MSG_CHANNEL_SILENT_LEGACY_V2 = "sur_messages_silent_v2";
    private static final String MSG_CHANNEL_VIBRATE_LEGACY_V2 = "sur_messages_vibrate_v2";
    private static final String MSG_CHANNEL_SILENT = "sur_messages_silent_v3";
    private static final String MSG_CHANNEL_VIBRATE_ONLY = "sur_messages_vibrate_v3";
    private static final long[] MSG_VIBRATION_PATTERN = new long[] { 0L, 160L, 80L, 160L };
    private static final String[] BUILTIN_MSG_TONES = new String[] {
        "sur_note",
        "crystal_drop",
        "feather_chime",
        "crisp_snap"
    };
    private static volatile boolean callActive = false;
    private static volatile boolean videoCallActive = false;
    private static volatile boolean appForeground = false;
    private static volatile boolean permissionRequestInFlight = false;
    private static volatile String desiredAudioRoute = "earpiece";
    private static volatile String lastConfirmedRoute = "earpiece";
    private static volatile long lastRouteSwitchAtMs = 0L;
    private static final long ROUTE_DEBOUNCE_MS = 280L;
    private static final Object AUDIO_ROUTE_HANDLER_LOCK = new Object();
    private static android.os.HandlerThread audioRouteThread = null;
    private static Handler audioRouteHandler = null;
    private static final Object AUDIO_ROUTE_TOKEN = new Object();
    private static volatile JSObject pendingCallAction = null;
    private static volatile SurBackPlugin activePluginInstance = null;

    private static final class RouteResult {
        final boolean ok;
        final String appliedMode;
        final boolean rolledBack;
        final String error;

        RouteResult(boolean ok, String appliedMode, boolean rolledBack, String error) {
            this.ok = ok;
            this.appliedMode = appliedMode;
            this.rolledBack = rolledBack;
            this.error = error != null ? error : "";
        }
    }

    private static Handler getAudioRouteHandler() {
        synchronized (AUDIO_ROUTE_HANDLER_LOCK) {
            if (audioRouteThread == null || !audioRouteThread.isAlive()) {
                audioRouteThread = new android.os.HandlerThread("SurAudioRoute");
                audioRouteThread.start();
                audioRouteHandler = new Handler(audioRouteThread.getLooper());
            } else if (audioRouteHandler == null) {
                audioRouteHandler = new Handler(audioRouteThread.getLooper());
            }
            return audioRouteHandler;
        }
    }
    private AudioFocusRequest callAudioFocusRequest = null;
    private final AudioManager.OnAudioFocusChangeListener legacyFocusListener = focusChange -> {};

    @Override
    public void load() {
        super.load();
        activePluginInstance = this;
        final Context ctx = getContext();
        ensureMessageNotificationChannels(ctx);
        SurCallNotificationHelper.ensureCallNotificationChannels(ctx);
        try {
            SurFirebaseBootstrap.InitResult boot = SurFirebaseBootstrap.ensureInitialized(ctx);
            if (!boot.ok) {
                android.util.Log.w("SUR_FCM", "Initial Firebase init failed: " + boot.error);
            } else {
                FirebaseMessaging.getInstance().getToken()
                    .addOnCompleteListener(task -> {
                        if (task.isSuccessful() && task.getResult() != null) {
                            String token = task.getResult().trim();
                            if (!token.isEmpty()) {
                                if (ctx != null) {
                                    SurCallPrefs.saveFcmToken(ctx, token);
                                }
                                dispatchFcmTokenToWebView(token);
                            }
                        } else if (task.getException() != null) {
                            android.util.Log.w("SUR_FCM", "Initial FCM token fetch failed", task.getException());
                        }
                    });
            }
        } catch (Throwable t) {
            android.util.Log.w("SUR_FCM", "Initial FCM token lookup threw", t);
        }
    }

    static void setAppForegroundState(boolean foreground) {
        appForeground = foreground;
    }

    static boolean isAppCurrentlyForeground() {
        return appForeground;
    }

    static boolean isPermissionRequestInFlight() {
        return permissionRequestInFlight;
    }

    static void ensureCallServiceOnResume(Context ctx) {
        // Active calls use FLAG_KEEP_SCREEN_ON + AudioManager MODE_IN_COMMUNICATION directly
        // without starting a remoteMessaging Foreground Service, avoiding Android 14-16 FGS crashes.
        if (ctx != null && !callActive) {
            SurCallWatchService.stopWatching(ctx);
        }
    }

    static void storePendingCallAction(JSObject actionObj) {
        pendingCallAction = actionObj;
    }

    static boolean hasPendingAcceptCallAction() {
        JSObject pending = pendingCallAction;
        return pending != null && "accept".equals(pending.getString("action", ""));
    }

    static void dispatchDeclineToWebView(String callId) {
        SurBackPlugin instance = activePluginInstance;
        if (instance == null || callId == null || callId.isEmpty()) return;
        try {
            if (instance.getBridge() != null && instance.getBridge().getWebView() != null) {
                final String safeCallId = JSONObject.quote(callId);
                instance.getBridge().getWebView().post(() ->
                    instance.getBridge().getWebView().evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('surIncomingCallAction',{detail:{action:'decline',callId:" + safeCallId + "}}));",
                        null
                    )
                );
            }
        } catch (Throwable ignored) {
        }
    }

    static void dispatchFcmTokenToWebView(String token) {
        SurBackPlugin instance = activePluginInstance;
        if (instance == null || token == null || token.trim().isEmpty()) return;
        try {
            if (instance.getBridge() != null && instance.getBridge().getWebView() != null) {
                final String safeToken = JSONObject.quote(token.trim());
                instance.getBridge().getWebView().post(() ->
                    instance.getBridge().getWebView().evaluateJavascript(
                        "window.__surPendingFcmToken=" + safeToken + ";" +
                        "window.dispatchEvent(new CustomEvent('surFcmTokenRefresh',{detail:{token:" + safeToken + "}}));",
                        null
                    )
                );
            }
        } catch (Throwable ignored) {
        }
    }

    static String normalizeMessageTone(String rawTone) {
        if (rawTone == null) return "sur_note";
        String cleaned = rawTone.trim().toLowerCase(java.util.Locale.US);
        switch (cleaned) {
            case "crystal_drop":
                return "crystal_drop";
            case "feather_chime":
                return "feather_chime";
            case "crisp_snap":
                return "crisp_snap";
            case "sur_note":
            default:
                return "sur_note";
        }
    }

    private static String rawResourceNameForMessageTone(String toneId) {
        switch (normalizeMessageTone(toneId)) {
            case "crystal_drop":
                return "sur_notif_crystal_drop";
            case "feather_chime":
                return "sur_notif_feather_chime";
            case "crisp_snap":
                return "sur_notif_crisp_snap";
            case "sur_note":
            default:
                return "sur_default_notification";
        }
    }

    static Uri getSurNotificationSoundUri(Context ctx, String toneId) {
        if (ctx != null) {
            String[] candidates = new String[] {
                rawResourceNameForMessageTone(toneId),
                "sur_default_notification"
            };
            for (String resName : candidates) {
                try {
                    int rawId = ctx.getResources().getIdentifier(
                        resName,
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
        }
        return RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
    }

    static String buildMessageChannelId(String toneId, boolean sound, boolean vibrate) {
        if (!sound) {
            return vibrate ? MSG_CHANNEL_VIBRATE_ONLY : MSG_CHANNEL_SILENT;
        }
        String safeTone = normalizeMessageTone(toneId);
        return "sur_msg_" + safeTone + (vibrate ? "_v3" : "_nv3");
    }

    static String ensureMessageChannel(Context ctx, String toneId, boolean sound, boolean vibrate) {
        String safeTone = normalizeMessageTone(toneId);
        String channelId = buildMessageChannelId(safeTone, sound, vibrate);
        if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return channelId;
        try {
            NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return channelId;
            if (nm.getNotificationChannel(channelId) != null) return channelId;

            String label;
            String desc;
            if (!sound && !vibrate) {
                label = "SUR Messages (Silent)";
                desc = "Visual heads-up banners without sound or vibration";
            } else if (!sound) {
                label = "SUR Messages (Vibrate)";
                desc = "Heads-up banners with vibration only";
            } else {
                String prettyTone = prettyToneLabel(safeTone);
                label = "SUR Messages · " + prettyTone + (vibrate ? "" : " (No Vibrate)");
                desc = "High-priority alerts for incoming SUR messages";
            }

            NotificationChannel ch = new NotificationChannel(
                channelId,
                label,
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription(desc);
            ch.enableLights(true);
            ch.enableVibration(vibrate);
            if (vibrate) {
                ch.setVibrationPattern(MSG_VIBRATION_PATTERN);
            }
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            ch.setShowBadge(true);

            if (sound) {
                Uri soundUri = getSurNotificationSoundUri(ctx, safeTone);
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
                if (soundUri != null) {
                    ch.setSound(soundUri, attrs);
                }
            } else {
                ch.setSound(null, null);
            }
            nm.createNotificationChannel(ch);
        } catch (Throwable ignored) {
        }
        return channelId;
    }

    private static String prettyToneLabel(String toneId) {
        switch (toneId) {
            case "crystal_drop":
                return "Crystal Drop";
            case "feather_chime":
                return "Feather Chime";
            case "crisp_snap":
                return "Crisp Snap";
            case "sur_note":
            default:
                return "SUR Note";
        }
    }

    static void ensureMessageNotificationChannels(Context ctx) {
        if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            // Remove old cached channels so both phones recreate fresh identical HIGH-importance channels
            for (String legacy : new String[] {
                MSG_CHANNEL_HIGH_LEGACY,
                MSG_CHANNEL_HIGH_LEGACY_V2,
                MSG_CHANNEL_QUIET_LEGACY,
                MSG_CHANNEL_SILENT_LEGACY_V2,
                MSG_CHANNEL_VIBRATE_LEGACY_V2
            }) {
                try {
                    nm.deleteNotificationChannel(legacy);
                } catch (Throwable ignored) {
                }
            }
            for (String tone : BUILTIN_MSG_TONES) {
                for (String suffix : new String[] { "_v1", "_nv1", "_v2", "_nv2" }) {
                    try {
                        nm.deleteNotificationChannel("sur_msg_" + tone + suffix);
                    } catch (Throwable ignored) {
                    }
                }
            }

            ensureMessageChannel(ctx, "sur_note", false, false);
            ensureMessageChannel(ctx, "sur_note", false, true);
            for (String tone : BUILTIN_MSG_TONES) {
                ensureMessageChannel(ctx, tone, true, true);
                ensureMessageChannel(ctx, tone, true, false);
            }
        } catch (Throwable ignored) {
        }
    }

    public static boolean isCallActive() {
        return callActive;
    }

    public static boolean isVideoCallActive() {
        return callActive && videoCallActive;
    }

    private boolean hasBluetoothConnectPermission(Context ctx) {
        if (ctx == null) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        try {
            return ContextCompat.checkSelfPermission(ctx, Manifest.permission.BLUETOOTH_CONNECT)
                == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static String routeNameForDeviceType(int type) {
        if (type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
            return "speaker";
        }
        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
            || type == AudioDeviceInfo.TYPE_BLE_HEADSET
            || type == AudioDeviceInfo.TYPE_HEARING_AID) {
            return "bluetooth";
        }
        return "earpiece";
    }

    private static boolean isBluetoothDeviceType(int type) {
        return type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
            || type == AudioDeviceInfo.TYPE_BLE_HEADSET
            || type == AudioDeviceInfo.TYPE_HEARING_AID;
    }

    @SuppressWarnings("deprecation")
    private boolean isBluetoothAudioAvailableOrActive(Context ctx, AudioManager am) {
        if (ctx == null || am == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (!hasBluetoothConnectPermission(ctx)) return false;
                // Avoid calling getCommunicationDevice() / getAvailableCommunicationDevices()
                // while still in MODE_NORMAL on Android 13 OEM HALs (e.g. TECNO/MediaTek).
                if (am.getMode() != AudioManager.MODE_IN_COMMUNICATION) {
                    AudioDeviceInfo[] outputs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
                    if (outputs != null) {
                        for (AudioDeviceInfo dev : outputs) {
                            int t = dev.getType();
                            if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                                || t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                                || t == AudioDeviceInfo.TYPE_BLE_HEADSET
                                || t == AudioDeviceInfo.TYPE_HEARING_AID) {
                                return true;
                            }
                        }
                    }
                    return false;
                }
                AudioDeviceInfo current = am.getCommunicationDevice();
                if (current != null && isBluetoothDeviceType(current.getType())) {
                    return true;
                }
                List<AudioDeviceInfo> devices = am.getAvailableCommunicationDevices();
                if (devices != null) {
                    for (AudioDeviceInfo dev : devices) {
                        if (isBluetoothDeviceType(dev.getType())) {
                            return true;
                        }
                    }
                }
                return false;
            }
            return am.isBluetoothScoOn() || am.isBluetoothA2dpOn();
        } catch (Throwable ignored) {
            return false;
        }
    }

    private final Object audioRouteLock = new Object();

    private static String normalizeAudioRoute(String rawMode) {
        if (rawMode == null) return "earpiece";
        String cleaned = rawMode.trim().toLowerCase(java.util.Locale.US);
        if ("speaker".equals(cleaned) || "bluetooth".equals(cleaned)) {
            return cleaned;
        }
        return "earpiece";
    }

    private String restorePreviousApi31Route(AudioManager am, AudioDeviceInfo previousDevice, String fallbackRoute) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am == null) {
            return fallbackRoute;
        }
        try {
            AudioDeviceInfo now = am.getCommunicationDevice();
            int prevId = previousDevice != null ? previousDevice.getId() : -1;
            int nowId = now != null ? now.getId() : -1;
            if (prevId != nowId) {
                if (previousDevice != null) {
                    am.setCommunicationDevice(previousDevice);
                } else {
                    am.clearCommunicationDevice();
                }
            }
            AudioDeviceInfo verified = am.getCommunicationDevice();
            return verified != null ? routeNameForDeviceType(verified.getType()) : fallbackRoute;
        } catch (Throwable t) {
            android.util.Log.w("SUR_AUDIO", "restorePreviousApi31Route failed", t);
            return fallbackRoute;
        }
    }

    @SuppressWarnings("deprecation")
    private RouteResult applyCommunicationRoute(Context ctx, AudioManager am, String mode) {
        final String targetMode = normalizeAudioRoute(mode);
        final String safePrevFallback = normalizeAudioRoute(lastConfirmedRoute);
        if (ctx == null || am == null) {
            return new RouteResult(false, safePrevFallback, true, "audio_manager_unavailable");
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                // On Android 12-16 (API 31+), exclusively use setCommunicationDevice/clearCommunicationDevice.
                // Never mix deprecated stopBluetoothSco()/setBluetoothScoOn(false) or setSpeakerphoneOn()
                // alongside setCommunicationDevice() during active VoIP calls.
                if (am.getMode() != AudioManager.MODE_IN_COMMUNICATION) {
                    return new RouteResult(false, safePrevFallback, true, "not_in_communication_mode");
                }
                AudioDeviceInfo current = am.getCommunicationDevice();
                int currentType = current != null ? current.getType() : AudioDeviceInfo.TYPE_UNKNOWN;
                String prevRoute = current != null ? routeNameForDeviceType(currentType) : safePrevFallback;

                List<AudioDeviceInfo> devices = null;
                try {
                    devices = am.getAvailableCommunicationDevices();
                } catch (Throwable t) {
                    android.util.Log.w("SUR_AUDIO", "getAvailableCommunicationDevices failed", t);
                    return new RouteResult(false, prevRoute, true, "list_devices_failed");
                }

                if ("speaker".equals(targetMode)) {
                    if (currentType == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                        lastConfirmedRoute = "speaker";
                        return new RouteResult(true, "speaker", false, "");
                    }
                    if (devices != null && !devices.isEmpty()) {
                        for (AudioDeviceInfo dev : devices) {
                            if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                                try {
                                    boolean switched = am.setCommunicationDevice(dev);
                                    if (switched) {
                                        lastConfirmedRoute = "speaker";
                                        return new RouteResult(true, "speaker", false, "");
                                    }
                                    String restored = restorePreviousApi31Route(am, current, prevRoute);
                                    lastConfirmedRoute = restored;
                                    return new RouteResult(false, restored, true, "speaker_set_failed");
                                } catch (Throwable t) {
                                    android.util.Log.w("SUR_AUDIO", "setCommunicationDevice(speaker) failed", t);
                                    String restored = restorePreviousApi31Route(am, current, prevRoute);
                                    lastConfirmedRoute = restored;
                                    return new RouteResult(false, restored, true, "speaker_exception");
                                }
                            }
                        }
                    }
                    android.util.Log.w("SUR_AUDIO", "No TYPE_BUILTIN_SPEAKER device exposed on API 31+");
                    lastConfirmedRoute = prevRoute;
                    return new RouteResult(false, prevRoute, true, "speaker_device_unavailable");
                }

                if ("bluetooth".equals(targetMode)) {
                    if (!hasBluetoothConnectPermission(ctx)) {
                        lastConfirmedRoute = prevRoute;
                        return new RouteResult(false, prevRoute, true, "bluetooth_permission_missing");
                    }
                    if (isBluetoothDeviceType(currentType)) {
                        lastConfirmedRoute = "bluetooth";
                        return new RouteResult(true, "bluetooth", false, "");
                    }
                    boolean foundBtDevice = false;
                    if (devices != null) {
                        for (AudioDeviceInfo dev : devices) {
                            if (isBluetoothDeviceType(dev.getType())) {
                                foundBtDevice = true;
                                try {
                                    if (am.setCommunicationDevice(dev)) {
                                        lastConfirmedRoute = "bluetooth";
                                        return new RouteResult(true, "bluetooth", false, "");
                                    }
                                } catch (Throwable t) {
                                    android.util.Log.w("SUR_AUDIO", "setCommunicationDevice(bt) failed", t);
                                }
                            }
                        }
                    }
                    String restored = restorePreviousApi31Route(am, current, prevRoute);
                    lastConfirmedRoute = restored;
                    return new RouteResult(
                        false,
                        restored,
                        true,
                        foundBtDevice ? "bluetooth_set_failed" : "bluetooth_device_unavailable"
                    );
                }

                // Target: earpiece (prefer wired/USB headset if attached)
                if (devices != null) {
                    for (AudioDeviceInfo dev : devices) {
                        int type = dev.getType();
                        if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                            || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                            || type == AudioDeviceInfo.TYPE_USB_HEADSET) {
                            if (currentType == type) {
                                lastConfirmedRoute = "earpiece";
                                return new RouteResult(true, "earpiece", false, "");
                            }
                            try {
                                if (am.setCommunicationDevice(dev)) {
                                    lastConfirmedRoute = "earpiece";
                                    return new RouteResult(true, "earpiece", false, "");
                                }
                            } catch (Throwable ignored) {
                            }
                            break;
                        }
                    }
                    for (AudioDeviceInfo dev : devices) {
                        if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                            if (currentType == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                                lastConfirmedRoute = "earpiece";
                                return new RouteResult(true, "earpiece", false, "");
                            }
                            try {
                                if (am.setCommunicationDevice(dev)) {
                                    lastConfirmedRoute = "earpiece";
                                    return new RouteResult(true, "earpiece", false, "");
                                }
                            } catch (Throwable ignored) {
                            }
                            break;
                        }
                    }
                }
                if (currentType == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER || isBluetoothDeviceType(currentType)) {
                    try {
                        am.clearCommunicationDevice();
                        AudioDeviceInfo after = am.getCommunicationDevice();
                        if (after == null || after.getType() != AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                            lastConfirmedRoute = "earpiece";
                            return new RouteResult(true, "earpiece", false, "");
                        }
                        String restored = restorePreviousApi31Route(am, current, prevRoute);
                        lastConfirmedRoute = restored;
                        return new RouteResult(false, restored, true, "earpiece_clear_failed");
                    } catch (Throwable t) {
                        String restored = restorePreviousApi31Route(am, current, prevRoute);
                        lastConfirmedRoute = restored;
                        return new RouteResult(false, restored, true, "earpiece_exception");
                    }
                }
                lastConfirmedRoute = "earpiece";
                return new RouteResult(true, "earpiece", false, "");
            }

            // Legacy Android 11 and below (API <= 30)
            boolean prevSpeaker = am.isSpeakerphoneOn();
            boolean prevBt = am.isBluetoothScoOn();
            String prevLegacyRoute = prevBt ? "bluetooth" : (prevSpeaker ? "speaker" : "earpiece");
            try {
                if ("speaker".equals(targetMode)) {
                    if (prevBt) {
                        am.stopBluetoothSco();
                        am.setBluetoothScoOn(false);
                    }
                    if (!prevSpeaker) {
                        am.setSpeakerphoneOn(true);
                    }
                    if (am.isSpeakerphoneOn()) {
                        lastConfirmedRoute = "speaker";
                        return new RouteResult(true, "speaker", false, "");
                    }
                    am.setSpeakerphoneOn(prevSpeaker);
                    lastConfirmedRoute = prevLegacyRoute;
                    return new RouteResult(false, prevLegacyRoute, true, "legacy_speaker_failed");
                } else if ("bluetooth".equals(targetMode)) {
                    if (prevSpeaker) {
                        am.setSpeakerphoneOn(false);
                    }
                    if (!prevBt) {
                        am.startBluetoothSco();
                        am.setBluetoothScoOn(true);
                    }
                    lastConfirmedRoute = "bluetooth";
                    return new RouteResult(true, "bluetooth", false, "");
                } else {
                    if (prevBt) {
                        am.stopBluetoothSco();
                        am.setBluetoothScoOn(false);
                    }
                    if (prevSpeaker) {
                        am.setSpeakerphoneOn(false);
                    }
                    lastConfirmedRoute = "earpiece";
                    return new RouteResult(true, "earpiece", false, "");
                }
            } catch (Throwable t) {
                try {
                    am.setSpeakerphoneOn(prevSpeaker);
                    if (prevBt) {
                        am.startBluetoothSco();
                        am.setBluetoothScoOn(true);
                    } else if (am.isBluetoothScoOn()) {
                        am.stopBluetoothSco();
                        am.setBluetoothScoOn(false);
                    }
                } catch (Throwable ignored) {
                }
                lastConfirmedRoute = prevLegacyRoute;
                return new RouteResult(false, prevLegacyRoute, true, "legacy_route_exception");
            }
        } catch (Throwable t) {
            android.util.Log.w("SUR_AUDIO", "applyCommunicationRoute failed", t);
            return new RouteResult(false, safePrevFallback, true, "route_exception");
        }
    }

    private void stopNativeRingtoneInternal() {
        SurCallNotificationHelper.stopNativeRingtoneAndVibration();
    }

    @PluginMethod
    public void startIncomingRingtone(PluginCall call) {
        try {
            Context ctx = getContext();
            if (ctx != null) {
                boolean playSound = Boolean.TRUE.equals(call.getBoolean("sound", true));
                boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", false));
                String callId = call.getString("callId", "");
                SurCallNotificationHelper.startNativeRingtoneAndVibration(ctx, playSound, vibrate, callId);
            }
        } catch (Throwable ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void stopIncomingRingtone(PluginCall call) {
        stopNativeRingtoneInternal();
        call.resolve();
    }

    private void stopOutgoingRingbackInternal() {
        // Outgoing ringback now plays through the WebView single audio mixer (PCM WAV <audio>),
        // eliminating competing native AudioTrack threads that trigger SIGABRT on MediaTek/TECNO Android 13.
    }

    @PluginMethod
    public void startOutgoingRingback(PluginCall call) {
        stopOutgoingRingbackInternal();
        call.resolve();
    }

    @PluginMethod
    public void stopOutgoingRingback(PluginCall call) {
        stopOutgoingRingbackInternal();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        permissionRequestInFlight = false;
        stopNativeRingtoneInternal();
        stopOutgoingRingbackInternal();
        callActive = false;
        videoCallActive = false;
        getAudioRouteHandler().removeCallbacksAndMessages(AUDIO_ROUTE_TOKEN);
        Context ctx = getContext();
        if (ctx != null) {
            SurCallWatchService.stopWatching(ctx);
        }
        super.handleOnDestroy();
    }

    private void requestCallAudioFocus(AudioManager am) {
        if (am == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (callAudioFocusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build();
                    callAudioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                        .setAudioAttributes(attrs)
                        .setAcceptsDelayedFocusGain(false)
                        .setWillPauseWhenDucked(false)
                        .setOnAudioFocusChangeListener(legacyFocusListener)
                        .build();
                }
                am.requestAudioFocus(callAudioFocusRequest);
            } else {
                am.requestAudioFocus(
                    legacyFocusListener,
                    AudioManager.STREAM_VOICE_CALL,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                );
            }
        } catch (Throwable ignored) {
        }
    }

    private void abandonCallAudioFocus(AudioManager am) {
        if (am == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (callAudioFocusRequest != null) {
                    am.abandonAudioFocusRequest(callAudioFocusRequest);
                    callAudioFocusRequest = null;
                }
            } else {
                am.abandonAudioFocus(legacyFocusListener);
            }
        } catch (Throwable ignored) {
        }
    }

    @PluginMethod
    public void setCallActive(PluginCall call) {
        final boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        final boolean isVideo = Boolean.TRUE.equals(call.getBoolean("isVideo", false));
        stopNativeRingtoneInternal();
        SurCallNotificationHelper.stopNativeRingtoneAndVibration();
        callActive = active;
        videoCallActive = active && isVideo;

        final android.app.Activity activity = getActivity();
        if (activity != null && !activity.isFinishing() && !activity.isDestroyed()) {
            activity.runOnUiThread(() -> {
                try {
                    if (activity.isFinishing() || activity.isDestroyed()) return;
                    if (active) {
                        if (activity instanceof MainActivity) {
                            ((MainActivity) activity).applyCallLockScreenMode(true);
                        } else {
                            activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        }
                        activity.setVolumeControlStream(AudioManager.STREAM_VOICE_CALL);
                    } else {
                        if (activity instanceof MainActivity) {
                            ((MainActivity) activity).applyCallLockScreenMode(false);
                        } else {
                            activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        }
                        activity.setVolumeControlStream(AudioManager.USE_DEFAULT_STREAM_TYPE);
                    }
                } catch (Throwable ignored) {
                }
            });
        }

        if (active) {
            desiredAudioRoute = isVideo ? "speaker" : "earpiece";
        }
        final Context ctx = getContext();
        if (ctx == null) {
            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("route", desiredAudioRoute);
            call.resolve(res);
            return;
        }

        final Context appCtx = ctx.getApplicationContext();
        if (active && !isVideo) {
            try {
                AudioManager amCheck = (AudioManager) appCtx.getSystemService(Context.AUDIO_SERVICE);
                if (amCheck != null && isBluetoothAudioAvailableOrActive(appCtx, amCheck)) {
                    desiredAudioRoute = "bluetooth";
                }
            } catch (Throwable ignored) {
            }
        }
        final String targetInitialRoute = desiredAudioRoute;
        SurCrashStore.setBreadcrumb(appCtx, active ? "audio_mode_start" : "call_end");

        getAudioRouteHandler().post(() -> {
            String resolvedRoute = lastConfirmedRoute;
            boolean ok = true;
            try {
                synchronized (audioRouteLock) {
                    AudioManager am = (AudioManager) appCtx.getSystemService(Context.AUDIO_SERVICE);
                    if (am == null) {
                        ok = false;
                        return;
                    }
                    if (active) {
                        try {
                            am.setMicrophoneMute(false);
                        } catch (Throwable ignored) {
                        }
                        requestCallAudioFocus(am);
                        boolean modeChanged = false;
                        if (am.getMode() != AudioManager.MODE_IN_COMMUNICATION) {
                            am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                            modeChanged = true;
                        }
                        // Allow Android 13 / MediaTek AudioFlinger to finish entering MODE_IN_COMMUNICATION
                        // before issuing any communication device switch.
                        if (modeChanged) {
                            try {
                                Thread.sleep(120L);
                            } catch (InterruptedException ignored) {
                                Thread.currentThread().interrupt();
                            }
                        }
                        boolean skipInitialEarpieceSwap = false;
                        if ("earpiece".equals(targetInitialRoute) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                            try {
                                AudioDeviceInfo cur = am.getCommunicationDevice();
                                int curType = cur != null ? cur.getType() : AudioDeviceInfo.TYPE_UNKNOWN;
                                if (curType != AudioDeviceInfo.TYPE_BUILTIN_SPEAKER && !isBluetoothDeviceType(curType)) {
                                    skipInitialEarpieceSwap = true;
                                }
                            } catch (Throwable ignored) {
                            }
                        }
                        if (skipInitialEarpieceSwap) {
                            lastConfirmedRoute = "earpiece";
                            resolvedRoute = "earpiece";
                        } else {
                            RouteResult rr = applyCommunicationRoute(appCtx, am, targetInitialRoute);
                            resolvedRoute = rr.appliedMode;
                            ok = rr.ok;
                        }
                        SurCrashStore.setBreadcrumb(appCtx, "audio_mode_ok_" + resolvedRoute);
                    } else {
                        SurCallWatchService.stopWatching(appCtx);
                        getAudioRouteHandler().removeCallbacksAndMessages(AUDIO_ROUTE_TOKEN);
                        stopOutgoingRingbackInternal();
                        boolean clearedDevice = false;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                            try {
                                if (am.getCommunicationDevice() != null) {
                                    am.clearCommunicationDevice();
                                    clearedDevice = true;
                                }
                            } catch (Throwable ignored) {
                            }
                        } else {
                            try {
                                if (am.isBluetoothScoOn()) {
                                    am.stopBluetoothSco();
                                    am.setBluetoothScoOn(false);
                                    clearedDevice = true;
                                }
                            } catch (Throwable ignored) {
                            }
                            try {
                                if (am.isSpeakerphoneOn()) {
                                    am.setSpeakerphoneOn(false);
                                    clearedDevice = true;
                                }
                            } catch (Throwable ignored) {
                            }
                        }
                        if (clearedDevice) {
                            try {
                                Thread.sleep(80L);
                            } catch (InterruptedException ignored) {
                                Thread.currentThread().interrupt();
                            }
                        }
                        if (am.getMode() != AudioManager.MODE_NORMAL) {
                            am.setMode(AudioManager.MODE_NORMAL);
                        }
                        abandonCallAudioFocus(am);
                        lastConfirmedRoute = "earpiece";
                        resolvedRoute = "earpiece";
                    }
                }
            } catch (Throwable t) {
                ok = false;
                android.util.Log.w("SUR_AUDIO", "setCallActive audio update failed", t);
            } finally {
                JSObject res = new JSObject();
                res.put("ok", ok);
                res.put("route", resolvedRoute);
                call.resolve(res);
            }
        });
    }

    @PluginMethod
    public void setAudioOutputMode(PluginCall call) {
        final String mode = call.getString("mode", "earpiece");
        final String normalized = normalizeAudioRoute(mode);
        final Context ctx = getContext();
        if (ctx == null || !callActive) {
            desiredAudioRoute = normalized;
            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("mode", normalized);
            res.put("rolledBack", false);
            res.put("deferred", true);
            call.resolve(res);
            return;
        }

        final long nowMs = android.os.SystemClock.elapsedRealtime();
        if (nowMs - lastRouteSwitchAtMs < ROUTE_DEBOUNCE_MS) {
            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("mode", lastConfirmedRoute);
            res.put("rolledBack", false);
            res.put("debounced", true);
            call.resolve(res);
            return;
        }
        lastRouteSwitchAtMs = nowMs;
        desiredAudioRoute = normalized;

        final Context appCtx = ctx.getApplicationContext();
        SurCrashStore.setBreadcrumb(appCtx, "route_" + normalized);
        getAudioRouteHandler().removeCallbacksAndMessages(AUDIO_ROUTE_TOKEN);
        getAudioRouteHandler().post(() -> {
            RouteResult rr = new RouteResult(false, lastConfirmedRoute, true, "route_failed");
            try {
                synchronized (audioRouteLock) {
                    if (!callActive) {
                        rr = new RouteResult(true, lastConfirmedRoute, false, "");
                        return;
                    }
                    AudioManager am = (AudioManager) appCtx.getSystemService(Context.AUDIO_SERVICE);
                    if (am == null) {
                        rr = new RouteResult(false, lastConfirmedRoute, true, "audio_manager_unavailable");
                        return;
                    }
                    // Never reset MODE_IN_COMMUNICATION mid-call; only swap the communication device on the worker thread.
                    rr = applyCommunicationRoute(appCtx, am, normalized);
                    if (rr.ok) {
                        desiredAudioRoute = rr.appliedMode;
                        SurCrashStore.setBreadcrumb(appCtx, "route_ok_" + rr.appliedMode);
                    } else {
                        desiredAudioRoute = rr.appliedMode;
                        SurCrashStore.setBreadcrumb(appCtx, "route_rollback_" + rr.error);
                    }
                }
            } catch (Throwable t) {
                android.util.Log.w("SUR_AUDIO", "setAudioOutputMode worker failed", t);
                rr = new RouteResult(false, lastConfirmedRoute, true, "route_exception");
            } finally {
                JSObject res = new JSObject();
                res.put("ok", rr.ok);
                res.put("mode", rr.appliedMode);
                res.put("rolledBack", rr.rolledBack);
                if (!rr.error.isEmpty()) {
                    res.put("error", rr.error);
                }
                call.resolve(res);
            }
        });
    }

    @PluginMethod
    public void requestBluetoothPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        if (getPermissionState("bluetooth") == PermissionState.GRANTED) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        permissionRequestInFlight = true;
        try {
            requestPermissionForAliases(
                new String[] { "bluetooth" },
                call,
                "bluetoothPermissionsCallback"
            );
        } catch (Throwable ignored) {
            permissionRequestInFlight = false;
            JSObject res = new JSObject();
            res.put("granted", getPermissionState("bluetooth") == PermissionState.GRANTED);
            call.resolve(res);
        }
    }

    @PermissionCallback
    private void bluetoothPermissionsCallback(PluginCall call) {
        permissionRequestInFlight = false;
        JSObject res = new JSObject();
        res.put("granted", getPermissionState("bluetooth") == PermissionState.GRANTED);
        call.resolve(res);
    }

    @PluginMethod
    public void requestCallPermissions(PluginCall call) {
        boolean needVideo = Boolean.TRUE.equals(call.getBoolean("video", false));
        boolean audioGranted = getPermissionState("audio") == PermissionState.GRANTED;
        boolean cameraGranted = !needVideo || getPermissionState("camera") == PermissionState.GRANTED;

        if (audioGranted && cameraGranted) {
            permissionRequestInFlight = false;
            JSObject res = new JSObject();
            res.put("granted", true);
            res.put("audioGranted", true);
            res.put("cameraGranted", true);
            call.resolve(res);
            return;
        }

        permissionRequestInFlight = true;
        String[] aliases = needVideo ? new String[] { "audio", "camera" } : new String[] { "audio" };
        try {
            requestPermissionForAliases(aliases, call, "callPermissionsCallback");
        } catch (Throwable ignored) {
            permissionRequestInFlight = false;
            boolean safeAudio = getPermissionState("audio") == PermissionState.GRANTED;
            boolean safeCamera = !needVideo || getPermissionState("camera") == PermissionState.GRANTED;
            JSObject res = new JSObject();
            res.put("granted", safeAudio && safeCamera);
            res.put("audioGranted", safeAudio);
            res.put("cameraGranted", safeCamera);
            call.resolve(res);
        }
    }

    @PermissionCallback
    private void callPermissionsCallback(PluginCall call) {
        permissionRequestInFlight = false;
        boolean needVideo = Boolean.TRUE.equals(call.getBoolean("video", false));
        boolean audioGranted = getPermissionState("audio") == PermissionState.GRANTED;
        boolean cameraGranted = !needVideo || getPermissionState("camera") == PermissionState.GRANTED;
        JSObject res = new JSObject();
        res.put("granted", audioGranted && cameraGranted);
        res.put("audioGranted", audioGranted);
        res.put("cameraGranted", cameraGranted);
        call.resolve(res);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        ensureMessageNotificationChannels(getContext());
        if (Build.VERSION.SDK_INT < 33) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        try {
            requestPermissionForAliases(
                new String[] { "notifications" },
                call,
                "notificationPermissionsCallback"
            );
        } catch (Throwable ignored) {
            JSObject res = new JSObject();
            res.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
            call.resolve(res);
        }
    }

    @PermissionCallback
    private void notificationPermissionsCallback(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(res);
    }

    static void postMessageNotification(
        Context ctx,
        String title,
        String body,
        String peerId,
        boolean sound,
        boolean vibrate,
        String messageTone
    ) {
        if (ctx == null) return;
        if (peerId != null && !peerId.isEmpty()) {
            if (!peerId.startsWith("grp_") && SurCallPrefs.isBlockedUser(ctx, peerId)) {
                return;
            }
            if (SurCallPrefs.isHiddenCaller(ctx, peerId)) {
                return;
            }
        }
        String safeTone = normalizeMessageTone(messageTone);
        String channelId = ensureMessageChannel(ctx, safeTone, sound, vibrate);

        if (Build.VERSION.SDK_INT >= 33) {
            try {
                if (ContextCompat.checkSelfPermission(ctx, "android.permission.POST_NOTIFICATIONS")
                    != PackageManager.PERMISSION_GRANTED) {
                    return;
                }
            } catch (Throwable ignored) {
            }
        }

        try {
            NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            int notifId = (peerId != null && !peerId.isEmpty())
                ? Math.max(100, (peerId.hashCode() & 0x7fffffff))
                : 1001;

            Intent launchIntent = new Intent(ctx, MainActivity.class);
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            if (peerId != null && !peerId.isEmpty()) {
                launchIntent.putExtra("surNotificationPeerId", peerId);
            }
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(ctx, notifId, launchIntent, piFlags);

            String safeTitle = (title != null && !title.isEmpty()) ? title : "SUR";
            String safeBody = (body != null && !body.isEmpty()) ? body : "New message";

            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channelId)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle(safeTitle)
                .setContentText(safeBody)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(safeBody))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setOnlyAlertOnce(false)
                .setContentIntent(pendingIntent);

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                int defaults = Notification.DEFAULT_LIGHTS;
                if (sound) {
                    Uri soundUri = getSurNotificationSoundUri(ctx, safeTone);
                    if (soundUri != null) {
                        builder.setSound(soundUri);
                    } else {
                        defaults |= Notification.DEFAULT_SOUND;
                    }
                } else {
                    builder.setSound(null);
                }
                if (vibrate) {
                    builder.setVibrate(MSG_VIBRATION_PATTERN);
                }
                builder.setDefaults(defaults);
            } else if (!sound && !vibrate) {
                builder.setSilent(true);
            }

            PowerManager.WakeLock alertWl = null;
            try {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                if (pm != null && !pm.isInteractive()) {
                    alertWl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sur:msgNotifAlert");
                    alertWl.setReferenceCounted(false);
                    alertWl.acquire(4_000L);
                }
            } catch (Throwable ignored) {
            }
            try {
                nm.notify(notifId, builder.build());
            } finally {
                if (alertWl != null && alertWl.isHeld()) {
                    try {
                        alertWl.release();
                    } catch (Throwable ignored) {
                    }
                }
            }
        } catch (Throwable ignored) {
        }
    }

    @PluginMethod
    public void showMessageNotification(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            final String title = call.getString("title", "SUR");
            final String body = call.getString("body", "New message");
            final String peerId = call.getString("peerId", "");
            final boolean sound = Boolean.TRUE.equals(call.getBoolean("sound", true));
            final boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", true));
            final String messageTone = call.getString("messageTone", "sur_note");
            postMessageNotification(ctx, title, body, peerId, sound, vibrate, messageTone);
        }
        call.resolve();
    }

    @PluginMethod
    public void clearMessageNotifications(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            try {
                NotificationManager nm =
                    (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    String peerId = call.getString("peerId", "");
                    if (peerId != null && !peerId.isEmpty()) {
                        int notifId = Math.max(100, (peerId.hashCode() & 0x7fffffff));
                        nm.cancel(notifId);
                    } else {
                        nm.cancelAll();
                    }
                }
            } catch (Throwable ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void showIncomingCallNotification(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }
        String callId = call.getString("callId", "");
        String callerId = call.getString("callerId", "");
        String callerName = call.getString("callerName", "SUR User");
        String callerPhone = call.getString("callerPhone", "");
        String callType = call.getString("callType", "audio");
        String callerAvatar = call.getString("callerAvatar", "");
        boolean sound = Boolean.TRUE.equals(call.getBoolean("sound", true));
        boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", true));

        SurCallNotificationHelper.showIncomingCallNotification(
            ctx,
            callId,
            callerId,
            callerName,
            callerPhone,
            callType,
            callerAvatar,
            sound,
            vibrate
        );
        call.resolve();
    }

    @PluginMethod
    public void dismissIncomingCallNotification(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            String callId = call.getString("callId", "");
            SurCallNotificationHelper.dismissIncomingCall(ctx, callId, false);
        }
        call.resolve();
    }

    @PluginMethod
    public void syncCallWatchCredentials(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            String uid = call.getString("uid", "");
            String idToken = call.getString("idToken", "");
            String refreshToken = call.getString("refreshToken", "");
            String apiKey = call.getString("apiKey", "");
            String projectId = call.getString("projectId", "sur-292c2");
            boolean callSoundEnabled = Boolean.TRUE.equals(call.getBoolean("callSoundEnabled", true));
            boolean vibrationEnabled = Boolean.TRUE.equals(call.getBoolean("vibrationEnabled", true));
            String whoCanCallMe = call.getString("whoCanCallMe", "everyone");
            String hiddenIdsCsv = call.getString("hiddenIdsCsv", "");
            String contactIdsCsv = call.getString("contactIdsCsv", "");
            boolean msgSoundEnabled = Boolean.TRUE.equals(call.getBoolean("msgSoundEnabled", true));
            boolean msgVibrationEnabled = Boolean.TRUE.equals(call.getBoolean("msgVibrationEnabled", true));
            String messageTone = call.getString("messageTone", "sur_note");
            String mutedIdsCsv = call.getString("mutedIdsCsv", "");
            String blockedIdsCsv = call.getString("blockedIdsCsv", "");

            SurCallPrefs.saveCredentials(
                ctx,
                uid,
                idToken,
                refreshToken,
                apiKey,
                projectId,
                callSoundEnabled,
                vibrationEnabled,
                whoCanCallMe,
                hiddenIdsCsv,
                contactIdsCsv
            );
            SurCallPrefs.saveMessagePrefs(
                ctx,
                msgSoundEnabled,
                msgVibrationEnabled,
                messageTone,
                mutedIdsCsv
            );
            SurCallPrefs.saveBlockedIds(ctx, blockedIdsCsv);
            ensureMessageChannel(ctx, messageTone, msgSoundEnabled, msgVibrationEnabled);
            SurCallNotificationHelper.ensureCallNotificationChannels(ctx);
            SurCallWatchService.cancelDozeWakeup(ctx);
            if (!callActive) {
                SurCallWatchService.stopWatching(ctx);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void saveBlockedUsers(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            String blockedIdsCsv = call.getString("blockedIdsCsv", "");
            SurCallPrefs.saveBlockedIds(ctx, blockedIdsCsv);
        }
        call.resolve();
    }

    @PluginMethod
    public void getLastCrashReport(PluginCall call) {
        JSObject res = new JSObject();
        try {
            Context ctx = getContext();
            if (ctx != null) {
                SurCrashStore.captureHistoricalExitIfNew(ctx);
                String[] report = SurCrashStore.readReport(ctx);
                if (report != null && report.length >= 4 && report[1] != null && !report[1].isEmpty()) {
                    res.put("hasCrash", true);
                    res.put("source", report[0] != null ? report[0] : "native");
                    res.put("summary", report[1]);
                    res.put("details", report[2] != null ? report[2] : "");
                    long ts = 0L;
                    try {
                        ts = Long.parseLong(report[3]);
                    } catch (Throwable ignored) {
                    }
                    res.put("timestamp", ts);
                    call.resolve(res);
                    return;
                }
            }
        } catch (Throwable ignored) {
        }
        res.put("hasCrash", false);
        call.resolve(res);
    }

    @PluginMethod
    public void clearLastCrashReport(PluginCall call) {
        try {
            Context ctx = getContext();
            if (ctx != null) {
                SurCrashStore.clearReport(ctx);
            }
        } catch (Throwable ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void recordCrashBreadcrumb(PluginCall call) {
        try {
            Context ctx = getContext();
            if (ctx != null) {
                String step = call.getString("step", "");
                SurCrashStore.setBreadcrumb(ctx, step);
            }
        } catch (Throwable ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void getFcmToken(PluginCall call) {
        final Context ctx = getContext();
        final String cached = ctx != null ? SurCallPrefs.getFcmToken(ctx) : "";
        SurFirebaseBootstrap.InitResult boot = SurFirebaseBootstrap.ensureInitialized(ctx);
        if (!boot.ok) {
            JSObject res = new JSObject();
            res.put("token", cached);
            String initErr = boot.error.isEmpty() ? "firebase_init_failed" : boot.error;
            res.put("error", initErr);
            call.resolve(res);
            return;
        }
        try {
            FirebaseMessaging.getInstance().getToken()
                .addOnCompleteListener(task -> {
                    JSObject res = new JSObject();
                    if (task.isSuccessful() && task.getResult() != null && !task.getResult().trim().isEmpty()) {
                        String token = task.getResult().trim();
                        if (ctx != null) {
                            SurCallPrefs.saveFcmToken(ctx, token);
                        }
                        res.put("token", token);
                    } else {
                        if (task.getException() != null) {
                            Exception ex = task.getException();
                            android.util.Log.w("SUR_FCM", "getFcmToken failed", ex);
                            res.put("error", SurFirebaseBootstrap.sanitizeError(ex, "fcm_token_failed"));
                        } else if (cached.isEmpty()) {
                            res.put("error", "empty_token");
                        }
                        res.put("token", cached);
                    }
                    call.resolve(res);
                });
        } catch (Throwable t) {
            android.util.Log.w("SUR_FCM", "getFcmToken exception", t);
            JSObject res = new JSObject();
            res.put("token", cached);
            res.put("error", SurFirebaseBootstrap.sanitizeError(t, "fcm_token_exception"));
            call.resolve(res);
        }
    }

    @PluginMethod
    public void clearCallWatchCredentials(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            SurCallNotificationHelper.dismissIncomingCall(ctx, "", false);
            SurCallPrefs.clearCredentials(ctx);
            SurCallWatchService.stopWatching(ctx);
        }
        call.resolve();
    }

    @PluginMethod
    public void consumePendingCallAction(PluginCall call) {
        JSObject pending = pendingCallAction;
        pendingCallAction = null;
        if (pending == null) {
            JSObject empty = new JSObject();
            empty.put("hasAction", false);
            call.resolve(empty);
            return;
        }
        pending.put("hasAction", true);
        call.resolve(pending);
    }

    @PluginMethod
    public void setAppForeground(PluginCall call) {
        boolean foreground = Boolean.TRUE.equals(call.getBoolean("foreground", true));
        if (appForeground && !foreground) {
            Context ctx = getContext();
            if (ctx != null) {
                long now = System.currentTimeMillis();
                SurCallPrefs.setLastMsgCheckedAt(ctx, Math.max(0L, now - 3_000L));
            }
        }
        appForeground = foreground;
        call.resolve();
    }

    @PluginMethod
    public void exitApp(PluginCall call) {
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().finish());
        }
        call.resolve();
    }

    @PluginMethod
    public void setSecureScreen(PluginCall call) {
        final boolean secure = Boolean.TRUE.equals(call.getBoolean("secure", false));
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                if (secure) {
                    getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                } else {
                    getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                }
            });
        }
        call.resolve();
    }

    private static String readSystemProperty(String key) {
        try {
            Class<?> sp = Class.forName("android.os.SystemProperties");
            Method get = sp.getMethod("get", String.class, String.class);
            Object value = get.invoke(null, key, "");
            return value != null ? value.toString().trim() : "";
        } catch (Exception ignored) {
            return "";
        }
    }

    private static String resolveFriendlyModelName(Context ctx) {
        String[] propKeys = new String[] {
            "ro.config.marketing_name",
            "ro.product.marketname",
            "ro.vendor.oplus.market.name",
            "ro.oppo.market.name",
            "ro.product.vendor.marketname"
        };
        for (String key : propKeys) {
            String val = readSystemProperty(key);
            if (!val.isEmpty() && !val.equalsIgnoreCase("unknown")) {
                return val;
            }
        }
        try {
            if (ctx != null) {
                ContentResolver cr = ctx.getContentResolver();
                String globalName = Settings.Global.getString(cr, "device_name");
                if (globalName != null && !globalName.trim().isEmpty()) {
                    return globalName.trim();
                }
            }
        } catch (Exception ignored) {
        }

        String manufacturer = Build.MANUFACTURER != null ? Build.MANUFACTURER.trim() : "";
        String model = Build.MODEL != null ? Build.MODEL.trim() : "";
        if (model.isEmpty()) {
            return manufacturer.isEmpty() ? "Android Phone" : manufacturer;
        }
        if (!manufacturer.isEmpty() && model.toLowerCase().startsWith(manufacturer.toLowerCase())) {
            return model;
        }
        if (manufacturer.isEmpty()) return model;
        String prettyMfg = manufacturer.length() <= 4
            ? manufacturer.toUpperCase()
            : Character.toUpperCase(manufacturer.charAt(0)) + manufacturer.substring(1).toLowerCase();
        return prettyMfg + " " + model;
    }

    @PluginMethod
    public void getDeviceInfo(PluginCall call) {
        Context ctx = getContext();
        JSObject result = new JSObject();
        String androidId = "";
        String appVersion = "1.0.0";
        try {
            if (ctx != null) {
                String rawId = Settings.Secure.getString(ctx.getContentResolver(), Settings.Secure.ANDROID_ID);
                if (rawId != null) androidId = rawId.trim();
                PackageInfo pkg = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
                if (pkg != null && pkg.versionName != null && !pkg.versionName.trim().isEmpty()) {
                    appVersion = pkg.versionName.trim();
                }
            }
        } catch (Exception ignored) {
        }

        result.put("androidId", androidId);
        result.put("deviceModel", resolveFriendlyModelName(ctx));
        result.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
        result.put("osVersion", Build.VERSION.RELEASE != null ? Build.VERSION.RELEASE : "");
        result.put("appVersion", appVersion);
        result.put("platform", "Android");
        result.put("clientType", "app");
        call.resolve(result);
    }

    private static String sanitizeDownloadFileName(String rawName, String mimeType) {
        String ext = inferExtensionFromMime(mimeType);
        String name = rawName != null ? rawName.trim() : "";
        name = name.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]+", "_");
        while (name.startsWith(".")) {
            name = name.substring(1);
        }
        if (name.isEmpty()) {
            name = "SUR_" + System.currentTimeMillis() + "." + ext;
        } else if (!name.contains(".")) {
            name = name + "." + ext;
        }
        return name;
    }

    private static String inferExtensionFromMime(String mimeType) {
        if (mimeType == null) return "bin";
        String m = mimeType.toLowerCase(java.util.Locale.US).trim();
        if (m.contains("png")) return "png";
        if (m.contains("webp")) return "webp";
        if (m.contains("gif")) return "gif";
        if (m.contains("jpeg") || m.contains("jpg")) return "jpg";
        if (m.contains("webm")) return "webm";
        if (m.contains("mp4") || m.contains("video/")) return "mp4";
        if (m.contains("pdf")) return "pdf";
        if (m.contains("mpeg") || m.contains("mp3")) return "mp3";
        if (m.contains("ogg")) return "ogg";
        if (m.contains("wav")) return "wav";
        if (m.contains("zip")) return "zip";
        if (m.contains("text/plain")) return "txt";
        if (m.contains("image/")) return "jpg";
        return "bin";
    }

    private static String inferMimeFromFileName(String fileName, String fallbackMime) {
        if (fallbackMime != null && !fallbackMime.trim().isEmpty() && !fallbackMime.equalsIgnoreCase("application/octet-stream")) {
            return fallbackMime.trim();
        }
        if (fileName == null) return "application/octet-stream";
        String lower = fileName.toLowerCase(java.util.Locale.US);
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".mp4")) return "video/mp4";
        if (lower.endsWith(".webm")) return "video/webm";
        if (lower.endsWith(".pdf")) return "application/pdf";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".wav")) return "audio/wav";
        if (lower.endsWith(".txt")) return "text/plain";
        return (fallbackMime != null && !fallbackMime.trim().isEmpty()) ? fallbackMime.trim() : "application/octet-stream";
    }

    @PluginMethod
    public void saveMediaToDevice(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            if (getPermissionState("storage") != PermissionState.GRANTED) {
                requestPermissionForAlias("storage", call, "saveMediaStoragePermCallback");
                return;
            }
        }
        performSaveMediaToDevice(call);
    }

    @PermissionCallback
    private void saveMediaStoragePermCallback(PluginCall call) {
        // Even if denied on legacy devices, try saving to app-specific external dir fallback
        performSaveMediaToDevice(call);
    }

    private void performSaveMediaToDevice(PluginCall call) {
        final Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        final String rawBase64 = call.getString("base64", "");
        final String remoteUrl = call.getString("url", "");
        final String rawMime = call.getString("mimeType", "");
        final String rawFileName = call.getString("fileName", "");

        if ((rawBase64 == null || rawBase64.trim().isEmpty()) && (remoteUrl == null || remoteUrl.trim().isEmpty())) {
            call.reject("No media data provided");
            return;
        }

        new Thread(() -> {
            HttpURLConnection conn = null;
            InputStream remoteIn = null;
            OutputStream out = null;
            Uri insertedUri = null;
            try {
                byte[] decodedBytes = null;
                String effectiveMime = rawMime != null ? rawMime.trim() : "";

                if (rawBase64 != null && !rawBase64.trim().isEmpty()) {
                    String b64 = rawBase64.trim();
                    if (b64.startsWith("data:")) {
                        int commaIdx = b64.indexOf(',');
                        if (commaIdx > 0) {
                            String header = b64.substring(5, commaIdx);
                            int semiIdx = header.indexOf(';');
                            String headerMime = semiIdx > 0 ? header.substring(0, semiIdx).trim() : header.trim();
                            if (!headerMime.isEmpty()) {
                                effectiveMime = headerMime;
                            }
                            b64 = b64.substring(commaIdx + 1);
                        }
                    }
                    decodedBytes = Base64.decode(b64, Base64.DEFAULT);
                    if (decodedBytes == null || decodedBytes.length == 0) {
                        call.reject("Decoded media is empty");
                        return;
                    }
                } else {
                    String cleanUrl = remoteUrl.trim();
                    if (!cleanUrl.startsWith("https://") && !cleanUrl.startsWith("http://")) {
                        call.reject("Unsupported media URL");
                        return;
                    }
                    conn = (HttpURLConnection) new URL(cleanUrl).openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setInstanceFollowRedirects(true);
                    conn.connect();
                    int code = conn.getResponseCode();
                    if (code < 200 || code >= 300) {
                        call.reject("Download failed (HTTP " + code + ")");
                        return;
                    }
                    String ct = conn.getContentType();
                    if (ct != null && !ct.trim().isEmpty()) {
                        int semi = ct.indexOf(';');
                        String headerMime = semi > 0 ? ct.substring(0, semi).trim() : ct.trim();
                        if (!headerMime.isEmpty() && (effectiveMime.isEmpty() || effectiveMime.equalsIgnoreCase("application/octet-stream"))) {
                            effectiveMime = headerMime;
                        }
                    }
                    remoteIn = conn.getInputStream();
                }

                effectiveMime = inferMimeFromFileName(rawFileName, effectiveMime);
                final String finalFileName = sanitizeDownloadFileName(rawFileName, effectiveMime);
                final boolean isImage = effectiveMime.startsWith("image/");
                final boolean isVideo = effectiveMime.startsWith("video/");

                String savedLocation = "";
                String savedUriStr = "";

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = ctx.getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, finalFileName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, effectiveMime);
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                    Uri collection;
                    String relPath;
                    if (isImage) {
                        collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                        relPath = Environment.DIRECTORY_PICTURES + "/SUR";
                    } else if (isVideo) {
                        collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
                        relPath = Environment.DIRECTORY_MOVIES + "/SUR";
                    } else {
                        collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                        relPath = Environment.DIRECTORY_DOWNLOADS + "/SUR";
                    }
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, relPath);
                    savedLocation = relPath;

                    insertedUri = resolver.insert(collection, values);
                    if (insertedUri == null) {
                        call.reject("Could not create destination file");
                        return;
                    }

                    out = resolver.openOutputStream(insertedUri);
                    if (out == null) {
                        resolver.delete(insertedUri, null, null);
                        insertedUri = null;
                        call.reject("Could not open destination stream");
                        return;
                    }

                    if (decodedBytes != null) {
                        out.write(decodedBytes);
                    } else if (remoteIn != null) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = remoteIn.read(buf)) != -1) {
                            out.write(buf, 0, n);
                        }
                    }
                    out.flush();
                    out.close();
                    out = null;

                    ContentValues done = new ContentValues();
                    done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    resolver.update(insertedUri, done, null, null);
                    savedUriStr = insertedUri.toString();
                    insertedUri = null;
                } else {
                    String dirType = isImage
                        ? Environment.DIRECTORY_PICTURES
                        : (isVideo ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_DOWNLOADS);
                    File baseDir = null;
                    if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED) {
                        baseDir = new File(Environment.getExternalStoragePublicDirectory(dirType), "SUR");
                    } else {
                        File extDir = ctx.getExternalFilesDir(dirType);
                        baseDir = extDir != null ? new File(extDir, "SUR") : new File(ctx.getFilesDir(), "SUR");
                    }
                    if (!baseDir.exists() && !baseDir.mkdirs()) {
                        call.reject("Could not create storage directory");
                        return;
                    }
                    File target = new File(baseDir, finalFileName);
                    if (target.exists()) {
                        int dot = finalFileName.lastIndexOf('.');
                        String stem = dot > 0 ? finalFileName.substring(0, dot) : finalFileName;
                        String ext = dot > 0 ? finalFileName.substring(dot) : "";
                        target = new File(baseDir, stem + "_" + System.currentTimeMillis() + ext);
                    }

                    out = new FileOutputStream(target);
                    if (decodedBytes != null) {
                        out.write(decodedBytes);
                    } else if (remoteIn != null) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = remoteIn.read(buf)) != -1) {
                            out.write(buf, 0, n);
                        }
                    }
                    out.flush();
                    out.close();
                    out = null;

                    savedLocation = target.getAbsolutePath();
                    savedUriStr = Uri.fromFile(target).toString();
                    try {
                        MediaScannerConnection.scanFile(
                            ctx,
                            new String[] { target.getAbsolutePath() },
                            new String[] { effectiveMime },
                            null
                        );
                    } catch (Throwable ignored) {
                    }
                }

                JSObject res = new JSObject();
                res.put("saved", true);
                res.put("fileName", finalFileName);
                res.put("location", savedLocation);
                res.put("uri", savedUriStr);
                call.resolve(res);
            } catch (Throwable e) {
                if (insertedUri != null) {
                    try {
                        ctx.getContentResolver().delete(insertedUri, null, null);
                    } catch (Throwable ignored) {
                    }
                }
                String msg = e.getMessage();
                call.reject(msg != null && !msg.trim().isEmpty() ? msg : "Failed to save file");
            } finally {
                if (out != null) {
                    try { out.close(); } catch (Throwable ignored) {}
                }
                if (remoteIn != null) {
                    try { remoteIn.close(); } catch (Throwable ignored) {}
                }
                if (conn != null) {
                    try { conn.disconnect(); } catch (Throwable ignored) {}
                }
            }
        }).start();
    }
}
