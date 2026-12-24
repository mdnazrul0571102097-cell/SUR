package com.sur.messaging;

import android.app.KeyguardManager;
import android.app.PictureInPictureParams;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.view.WindowManager;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int SUR_BLUE = Color.parseColor("#167BE0");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        try {
            SurFirebaseBootstrap.ensureInitialized(this);
        } catch (Throwable ignored) {
            // Safe guard; plugin retries and reports exact error
        }
        try {
            Intent startIntent = getIntent();
            String startAction = startIntent != null
                ? startIntent.getStringExtra(SurCallNotificationHelper.EXTRA_CALL_ACTION)
                : null;
            if ("accept".equals(startAction) || SurBackPlugin.isCallActive()) {
                applyCallLockScreenMode(true);
            }
        } catch (Throwable ignored) {
        }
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
            SurCallEngine.attachWebViewOverlay(this, getBridge().getWebView());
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

        SurCallNotificationHelper.ensureCallNotificationChannels(this);
        SurCallWatchService.cancelDozeWakeup(this);
        if (!SurBackPlugin.isCallActive()) {
            SurCallWatchService.stopWatching(this);
        }
        handleNotificationIntent(getIntent());
    }

    @Override
    public void onResume() {
        super.onResume();
        SurBackPlugin.setAppForegroundState(true);
        if (SurBackPlugin.isCallActive() || SurBackPlugin.hasPendingAcceptCallAction()) {
            applyCallLockScreenMode(true);
        }
        SurBackPlugin.ensureCallServiceOnResume(this);
        if (getBridge() != null && getBridge().getWebView() != null) {
            SurCallEngine.attachWebViewOverlay(this, getBridge().getWebView());
        }
    }

    @Override
    public void onPause() {
        SurBackPlugin.setAppForegroundState(false);
        super.onPause();
    }

    @Override
    public void onDestroy() {
        SurBackPlugin.setAppForegroundState(false);
        super.onDestroy();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleNotificationIntent(intent);
    }

    private void handleNotificationIntent(Intent intent) {
        if (intent == null) return;

        final String callAction = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALL_ACTION);
        final String callId = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALL_ID);
        if (callAction != null && !callAction.trim().isEmpty() && callId != null && !callId.trim().isEmpty()) {
            final String cleanAction = callAction.trim();
            final String cleanCallId = callId.trim();
            final String callerId = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALLER_ID);
            final String callerName = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALLER_NAME);
            final String callerPhone = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALLER_PHONE);
            final String callType = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALL_TYPE);
            final long rawAnswerTappedAt = intent.getLongExtra(SurCallNotificationHelper.EXTRA_ANSWER_TAPPED_AT, 0L);

            intent.removeExtra(SurCallNotificationHelper.EXTRA_CALL_ACTION);
            intent.removeExtra(SurCallNotificationHelper.EXTRA_CALL_ID);
            intent.removeExtra(SurCallNotificationHelper.EXTRA_CALLER_ID);
            intent.removeExtra(SurCallNotificationHelper.EXTRA_CALLER_NAME);
            intent.removeExtra(SurCallNotificationHelper.EXTRA_CALLER_PHONE);
            intent.removeExtra(SurCallNotificationHelper.EXTRA_CALL_TYPE);
            intent.removeExtra(SurCallNotificationHelper.EXTRA_ANSWER_TAPPED_AT);

            final String cleanCallType = "video".equalsIgnoreCase(callType) ? "video" : "audio";
            final long answerTappedAt = "accept".equals(cleanAction)
                ? (rawAnswerTappedAt > 0L ? rawAnswerTappedAt : System.currentTimeMillis())
                : rawAnswerTappedAt;
            SurCallNotificationHelper.dismissIncomingCall(this, cleanCallId, true);

            if ("accept".equals(cleanAction)) {
                applyCallLockScreenMode(true);
                SurCallEngine.initContext(this, SurBackPlugin::dispatchCallEngineEventToWebView);
                SurCallEngine.onAnswerTappedFromUi(
                    this,
                    cleanCallId,
                    "video".equals(cleanCallType),
                    true,
                    answerTappedAt
                );
            }

            try {
                com.getcapacitor.JSObject pending = new com.getcapacitor.JSObject();
                pending.put("action", cleanAction);
                pending.put("callId", cleanCallId);
                pending.put("callerId", callerId != null ? callerId : "");
                pending.put("callerName", callerName != null ? callerName : "SUR User");
                pending.put("callerPhone", callerPhone != null ? callerPhone : "");
                pending.put("callType", cleanCallType);
                if (answerTappedAt > 0L) {
                    pending.put("answerTappedAt", answerTappedAt);
                }
                SurBackPlugin.storePendingCallAction(pending);
            } catch (Throwable ignored) {
            }

            if (getBridge() != null && getBridge().getWebView() != null) {
                final String detailJson =
                    "{"
                        + "action:" + JSONObject.quote(cleanAction)
                        + ",callId:" + JSONObject.quote(cleanCallId)
                        + ",callerId:" + JSONObject.quote(callerId != null ? callerId : "")
                        + ",callerName:" + JSONObject.quote(callerName != null ? callerName : "SUR User")
                        + ",callerPhone:" + JSONObject.quote(callerPhone != null ? callerPhone : "")
                        + ",callType:" + JSONObject.quote(cleanCallType)
                        + (answerTappedAt > 0L ? (",answerTappedAt:" + answerTappedAt) : "")
                        + "}";
                getBridge().getWebView().post(() ->
                    getBridge().getWebView().evaluateJavascript(
                        "window.__surPendingCallAction=" + detailJson + ";" +
                        "window.dispatchEvent(new CustomEvent('surIncomingCallAction',{detail:" + detailJson + "}));",
                        null
                    )
                );
            }
        }

        final String peerId = intent.getStringExtra("surNotificationPeerId");
        if (peerId == null || peerId.trim().isEmpty()) return;
        intent.removeExtra("surNotificationPeerId");
        if (getBridge() != null && getBridge().getWebView() != null) {
            final String safePeerIdJson = JSONObject.quote(peerId.trim());
            getBridge().getWebView().post(() ->
                getBridge().getWebView().evaluateJavascript(
                    "window.__surPendingNotificationPeerId=" + safePeerIdJson + ";" +
                    "window.dispatchEvent(new CustomEvent('surOpenPeerFromNotification',{detail:{peerId:" + safePeerIdJson + "}}));",
                    null
                )
            );
        }
    }

    @SuppressWarnings("deprecation")
    void applyCallLockScreenMode(boolean enabled) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(enabled);
                setTurnScreenOn(enabled);
            }
            if (enabled) {
                getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                        | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                        | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                );
            } else {
                getWindow().clearFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                        | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                        | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                );
            }
        } catch (Throwable ignored) {
        }
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        boolean keyguardLocked = false;
        try {
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            keyguardLocked = km != null && km.isKeyguardLocked();
        } catch (Throwable ignored) {
        }
        if (
            !keyguardLocked
            && !isFinishing()
            && !isDestroyed()
            && !SurBackPlugin.isPermissionRequestInFlight()
            && SurCallEngine.isConnectedVideoCall()
            && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
        ) {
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
