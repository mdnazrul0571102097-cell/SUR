package com.sur.messaging;

import android.Manifest;
import android.content.ContentResolver;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.media.AudioManager;
import android.os.Build;
import android.provider.Settings;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.lang.reflect.Method;

@CapacitorPlugin(
    name = "SurBack",
    permissions = {
        @Permission(alias = "audio", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA })
    }
)
public class SurBackPlugin extends Plugin {
    private static volatile boolean callActive = false;

    public static boolean isCallActive() {
        return callActive;
    }

    @PluginMethod
    public void setCallActive(PluginCall call) {
        final boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        callActive = active;

        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                try {
                    if (active) {
                        getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    } else {
                        getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    }
                } catch (Exception ignored) {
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
                        try {
                            am.stopBluetoothSco();
                            am.setBluetoothScoOn(false);
                        } catch (Exception ignored) {
                        }
                        am.setSpeakerphoneOn(false);
                        am.setMode(AudioManager.MODE_NORMAL);
                    }
                }
            }
        } catch (Exception ignored) {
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
                    if ("speaker".equals(mode)) {
                        try {
                            am.stopBluetoothSco();
                            am.setBluetoothScoOn(false);
                        } catch (Exception ignored) {
                        }
                        am.setSpeakerphoneOn(true);
                    } else if ("bluetooth".equals(mode)) {
                        am.setSpeakerphoneOn(false);
                        try {
                            am.startBluetoothSco();
                            am.setBluetoothScoOn(true);
                        } catch (Exception ignored) {
                        }
                    } else {
                        try {
                            am.stopBluetoothSco();
                            am.setBluetoothScoOn(false);
                        } catch (Exception ignored) {
                        }
                        am.setSpeakerphoneOn(false);
                    }
                }
            }
        } catch (Exception ignored) {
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
