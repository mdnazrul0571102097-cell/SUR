package com.sur.messaging;

import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SurBack")
public class SurBackPlugin extends Plugin {
    private static volatile boolean callActive = false;

    public static boolean isCallActive() {
        return callActive;
    }

    @PluginMethod
    public void setCallActive(PluginCall call) {
        callActive = Boolean.TRUE.equals(call.getBoolean("active", false));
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
}
