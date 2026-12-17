package com.sur.messaging;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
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
import java.lang.reflect.Method;
import java.util.List;

@CapacitorPlugin(
    name = "SurBack",
    permissions = {
        @Permission(alias = "audio", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class SurBackPlugin extends Plugin {
    private static final String MSG_CHANNEL_HIGH = "sur_messages_high_v2";
    private static final String MSG_CHANNEL_HIGH_LEGACY = "sur_messages_high_v1";
    private static final String MSG_CHANNEL_QUIET = "sur_messages_quiet_v1";
    private static volatile boolean callActive = false;
    private static volatile boolean videoCallActive = false;
    private static volatile boolean appForeground = true;
    private static volatile JSObject pendingCallAction = null;
    private static volatile SurBackPlugin activePluginInstance = null;
    private Ringtone activeRingtone = null;
    private AudioFocusRequest callAudioFocusRequest = null;
    private final AudioManager.OnAudioFocusChangeListener legacyFocusListener = focusChange -> {};

    @Override
    public void load() {
        super.load();
        activePluginInstance = this;
        ensureMessageNotificationChannels(getContext());
        SurCallNotificationHelper.ensureCallNotificationChannels(getContext());
    }

    static void setAppForegroundState(boolean foreground) {
        appForeground = foreground;
    }

    static boolean isAppCurrentlyForeground() {
        return appForeground;
    }

    static void storePendingCallAction(JSObject actionObj) {
        pendingCallAction = actionObj;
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

    private static Uri getSurNotificationSoundUri(Context ctx) {
        if (ctx != null) {
            try {
                int rawId = ctx.getResources().getIdentifier(
                    "sur_default_notification",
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
        return RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
    }

    private static void ensureMessageNotificationChannels(Context ctx) {
        if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            try {
                nm.deleteNotificationChannel(MSG_CHANNEL_HIGH_LEGACY);
            } catch (Throwable ignored) {
            }

            Uri soundUri = getSurNotificationSoundUri(ctx);
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

            if (nm.getNotificationChannel(MSG_CHANNEL_HIGH) == null) {
                NotificationChannel high = new NotificationChannel(
                    MSG_CHANNEL_HIGH,
                    "SUR Messages",
                    NotificationManager.IMPORTANCE_HIGH
                );
                high.setDescription("Floating heads-up banners and sound for incoming messages");
                high.enableLights(true);
                high.enableVibration(true);
                high.setVibrationPattern(new long[] { 0L, 160L, 80L, 160L });
                high.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                high.setShowBadge(true);
                if (soundUri != null) {
                    high.setSound(soundUri, attrs);
                }
                nm.createNotificationChannel(high);
            }

            if (nm.getNotificationChannel(MSG_CHANNEL_QUIET) == null) {
                NotificationChannel quiet = new NotificationChannel(
                    MSG_CHANNEL_QUIET,
                    "SUR Messages (Silent)",
                    NotificationManager.IMPORTANCE_HIGH
                );
                quiet.setDescription("Visual heads-up banners without notification sound");
                quiet.enableLights(true);
                quiet.enableVibration(false);
                quiet.setSound(null, null);
                quiet.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                quiet.setShowBadge(true);
                nm.createNotificationChannel(quiet);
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

    private void applyCommunicationRoute(Context ctx, AudioManager am, String mode) {
        if (ctx == null || am == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if ("speaker".equals(mode)) {
                    List<AudioDeviceInfo> devices = am.getAvailableCommunicationDevices();
                    for (AudioDeviceInfo dev : devices) {
                        if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                            am.setCommunicationDevice(dev);
                            return;
                        }
                    }
                    am.setSpeakerphoneOn(true);
                } else if ("bluetooth".equals(mode)) {
                    if (!hasBluetoothConnectPermission(ctx)) return;
                    List<AudioDeviceInfo> devices = am.getAvailableCommunicationDevices();
                    for (AudioDeviceInfo dev : devices) {
                        int type = dev.getType();
                        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                            || type == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                            am.setCommunicationDevice(dev);
                            return;
                        }
                    }
                } else {
                    // Earpiece or wired headset: explicitly route to wired/USB headset if plugged in,
                    // otherwise TYPE_BUILTIN_EARPIECE so Android 12+ hardware AEC & communication routing lock cleanly.
                    List<AudioDeviceInfo> devices = am.getAvailableCommunicationDevices();
                    for (AudioDeviceInfo dev : devices) {
                        int type = dev.getType();
                        if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                            || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                            || type == AudioDeviceInfo.TYPE_USB_HEADSET) {
                            am.setCommunicationDevice(dev);
                            am.setSpeakerphoneOn(false);
                            return;
                        }
                    }
                    for (AudioDeviceInfo dev : devices) {
                        if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                            am.setCommunicationDevice(dev);
                            am.setSpeakerphoneOn(false);
                            return;
                        }
                    }
                    am.clearCommunicationDevice();
                    am.setSpeakerphoneOn(false);
                }
                return;
            }

            // Legacy Android 11 and below
            if ("speaker".equals(mode)) {
                try {
                    am.stopBluetoothSco();
                    am.setBluetoothScoOn(false);
                } catch (Throwable ignored) {
                }
                am.setSpeakerphoneOn(true);
            } else if ("bluetooth".equals(mode)) {
                am.setSpeakerphoneOn(false);
                try {
                    am.startBluetoothSco();
                    am.setBluetoothScoOn(true);
                } catch (Throwable ignored) {
                }
            } else {
                try {
                    am.stopBluetoothSco();
                    am.setBluetoothScoOn(false);
                } catch (Throwable ignored) {
                }
                am.setSpeakerphoneOn(false);
            }
        } catch (Throwable ignored) {
        }
    }

    private synchronized void stopNativeRingtoneInternal() {
        if (activeRingtone != null) {
            try {
                if (activeRingtone.isPlaying()) {
                    activeRingtone.stop();
                }
            } catch (Throwable ignored) {
            }
            activeRingtone = null;
        }
    }

    @PluginMethod
    public void startIncomingRingtone(PluginCall call) {
        try {
            stopNativeRingtoneInternal();
            Context ctx = getContext();
            if (ctx != null) {
                AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    try {
                        am.setMode(AudioManager.MODE_NORMAL);
                    } catch (Throwable ignored) {
                    }
                }
                Uri ringUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                if (ringUri == null) {
                    ringUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                }
                if (ringUri != null) {
                    Ringtone ringtone = RingtoneManager.getRingtone(ctx, ringUri);
                    if (ringtone != null) {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                            ringtone.setAudioAttributes(
                                new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                    .build()
                            );
                        }
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                            ringtone.setLooping(true);
                        }
                        ringtone.play();
                        synchronized (this) {
                            activeRingtone = ringtone;
                        }
                    }
                }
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

    private void requestCallAudioFocus(AudioManager am) {
        if (am == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (callAudioFocusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build();
                    callAudioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE)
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
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE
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

        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                try {
                    if (active) {
                        getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    } else {
                        getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    }
                } catch (Throwable ignored) {
                }
            });
        }

        try {
            Context ctx = getContext();
            if (ctx != null) {
                AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    if (active) {
                        am.setMicrophoneMute(false);
                        requestCallAudioFocus(am);
                        am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                        applyCommunicationRoute(ctx, am, isVideo ? "speaker" : "earpiece");
                    } else {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                            try {
                                am.clearCommunicationDevice();
                            } catch (Throwable ignored) {
                            }
                        } else {
                            try {
                                am.stopBluetoothSco();
                                am.setBluetoothScoOn(false);
                            } catch (Throwable ignored) {
                            }
                        }
                        try {
                            am.setSpeakerphoneOn(false);
                        } catch (Throwable ignored) {
                        }
                        am.setMode(AudioManager.MODE_NORMAL);
                        abandonCallAudioFocus(am);
                    }
                }
            }
        } catch (Throwable ignored) {
        }

        call.resolve();
    }

    @PluginMethod
    public void setAudioOutputMode(PluginCall call) {
        final String mode = call.getString("mode", "earpiece");
        try {
            Context ctx = getContext();
            if (ctx != null) {
                AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                    applyCommunicationRoute(ctx, am, mode);
                }
            }
        } catch (Throwable ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void requestCallPermissions(PluginCall call) {
        boolean needVideo = Boolean.TRUE.equals(call.getBoolean("video", false));
        boolean audioGranted = getPermissionState("audio") == PermissionState.GRANTED;
        boolean cameraGranted = !needVideo || getPermissionState("camera") == PermissionState.GRANTED;

        if (audioGranted && cameraGranted) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }

        String[] aliases = needVideo ? new String[] { "audio", "camera" } : new String[] { "audio" };
        requestPermissionForAliases(aliases, call, "callPermissionsCallback");
    }

    @PermissionCallback
    private void callPermissionsCallback(PluginCall call) {
        boolean needVideo = Boolean.TRUE.equals(call.getBoolean("video", false));
        boolean audioGranted = getPermissionState("audio") == PermissionState.GRANTED;
        boolean cameraGranted = !needVideo || getPermissionState("camera") == PermissionState.GRANTED;
        JSObject res = new JSObject();
        res.put("granted", audioGranted && cameraGranted);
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
        requestPermissionForAliases(
            new String[] { "notifications" },
            call,
            "notificationPermissionsCallback"
        );
    }

    @PermissionCallback
    private void notificationPermissionsCallback(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(res);
    }

    @PluginMethod
    public void showMessageNotification(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }
        ensureMessageNotificationChannels(ctx);
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                if (ContextCompat.checkSelfPermission(ctx, "android.permission.POST_NOTIFICATIONS")
                    != PackageManager.PERMISSION_GRANTED) {
                    call.resolve();
                    return;
                }
            } catch (Throwable ignored) {
            }
        }

        final String title = call.getString("title", "SUR");
        final String body = call.getString("body", "New message");
        final String peerId = call.getString("peerId", "");
        final boolean sound = Boolean.TRUE.equals(call.getBoolean("sound", true));
        final boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", true));

        try {
            NotificationManager nm =
                (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {
                call.resolve();
                return;
            }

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

            String channelId = sound ? MSG_CHANNEL_HIGH : MSG_CHANNEL_QUIET;
            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channelId)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle(title != null && !title.isEmpty() ? title : "SUR")
                .setContentText(body != null && !body.isEmpty() ? body : "New message")
                .setStyle(new NotificationCompat.BigTextStyle().bigText(
                    body != null && !body.isEmpty() ? body : "New message"
                ))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setOnlyAlertOnce(false)
                .setContentIntent(pendingIntent);

            int defaults = Notification.DEFAULT_LIGHTS;
            if (sound) {
                Uri soundUri = getSurNotificationSoundUri(ctx);
                if (soundUri != null) {
                    builder.setSound(soundUri);
                } else {
                    defaults |= Notification.DEFAULT_SOUND;
                }
            } else {
                builder.setSilent(true);
            }
            if (vibrate && sound) {
                defaults |= Notification.DEFAULT_VIBRATE;
            }
            builder.setDefaults(defaults);

            nm.notify(notifId, builder.build());
        } catch (Throwable ignored) {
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
        boolean sound = Boolean.TRUE.equals(call.getBoolean("sound", true));
        boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", true));

        SurCallNotificationHelper.showIncomingCallNotification(
            ctx,
            callId,
            callerId,
            callerName,
            callerPhone,
            callType,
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
            if (uid != null && !uid.trim().isEmpty()) {
                SurCallWatchService.ensureRunning(ctx);
            }
        }
        call.resolve();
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
}
