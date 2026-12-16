package com.sur.messaging;

import android.app.PictureInPictureParams;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int SUR_BLUE = Color.parseColor("#167BE0");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SurBackPlugin.class);
        registerPlugin(SurSpeechPlugin.class);
        super.onCreate(savedInstanceState);

        // Paint native window, status bar, and WebView SUR blue immediately so no white flash ever appears
        getWindow().getDecorView().setBackgroundColor(SUR_BLUE);
        getWindow().setStatusBarColor(SUR_BLUE);
        getWindow().setNavigationBarColor(SUR_BLUE);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(SUR_BLUE);
            try {
                getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
            } catch (Throwable ignored) {
                // Keep default if WebView settings are restricted
            }
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().post(() ->
                        getBridge().getWebView().evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('surAndroidBack'));",
                            null
                        )
                    );
                } else {
                    finish();
                }
            }
        });
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (SurBackPlugin.isVideoCallActive() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                PictureInPictureParams params = new PictureInPictureParams.Builder()
                    .setAspectRatio(new Rational(9, 16))
                    .build();
                enterPictureInPictureMode(params);
            } catch (Throwable ignored) {
                // Device or OS policy disallowed PiP; in-app floating PiP still remains active
            }
        }
    }
}
