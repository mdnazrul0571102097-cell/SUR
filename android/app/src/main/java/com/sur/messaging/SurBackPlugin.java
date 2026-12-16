package com.sur.messaging;

import android.Manifest;
import android.content.ContentResolver;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.WindowManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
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
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA })
    }
)
public class SurBackPlugin extends Plugin {
    private static volatile boolean callActive = false;
    private static volatile boolean videoCallActive = false;
    private Ringtone activeRingtone = null;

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
                    // Earpiece or wired headset: clear speaker/BT override cleanly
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

    @PluginMethod
    public void setCallActive(PluginCall call) {
        final boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        final boolean isVideo = Boolean.TRUE.equals(call.getBoolean("isVideo", false));
        stopNativeRingtoneInternal();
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
                        am.setMode(AudioManager.MODE_IN_COMMUNICATION);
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
