package com.sur.messaging;

import android.content.Context;
import android.util.Log;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import java.util.List;

/**
 * Guarantees a default FirebaseApp exists in the Android process before any
 * FirebaseMessaging call runs, even if a build environment ever omits generated
 * google-services XML resources.
 */
final class SurFirebaseBootstrap {
    private static final String TAG = "SUR_FCM";
    private static final Object INIT_LOCK = new Object();

    // Public Android client identifiers matching android/app/google-services.json
    private static final String FALLBACK_PROJECT_ID = "sur-292c2";
    private static final String FALLBACK_APP_ID = "1:973279948379:android:bb16bcd972b9272c7b597e";
    private static final String FALLBACK_API_KEY = "AIzaSyCvi1W9zAUeLtV0_C1kaTbfAGc1_DjhagM";
    private static final String FALLBACK_GCM_SENDER_ID = "973279948379";
    private static final String FALLBACK_STORAGE_BUCKET = "sur-292c2.firebasestorage.app";

    private static volatile String lastInitSource = "";
    private static volatile String lastInitError = "";

    static final class InitResult {
        final boolean ok;
        final String source;
        final String error;

        InitResult(boolean ok, String source, String error) {
            this.ok = ok;
            this.source = source != null ? source : "";
            this.error = error != null ? error : "";
        }
    }

    private SurFirebaseBootstrap() {}

    static String getLastInitSource() {
        return lastInitSource;
    }

    static String getLastInitError() {
        return lastInitError;
    }

    static String sanitizeError(Throwable t, String fallback) {
        if (t == null) return fallback != null ? fallback : "unknown_error";
        String msg = t.getMessage();
        String raw = (msg != null && !msg.trim().isEmpty())
            ? msg.trim()
            : t.getClass().getSimpleName();
        return raw.length() > 80 ? raw.substring(0, 80) : raw;
    }

    static InitResult ensureInitialized(Context ctx) {
        if (ctx == null) {
            lastInitError = "null_context";
            return new InitResult(false, "", lastInitError);
        }
        Context appCtx = ctx.getApplicationContext();
        if (appCtx == null) {
            appCtx = ctx;
        }

        synchronized (INIT_LOCK) {
            try {
                List<FirebaseApp> apps = FirebaseApp.getApps(appCtx);
                if (apps != null && !apps.isEmpty()) {
                    if (lastInitSource.isEmpty()) {
                        lastInitSource = "existing";
                    }
                    lastInitError = "";
                    return new InitResult(true, lastInitSource, "");
                }
            } catch (Throwable t) {
                Log.w(TAG, "FirebaseApp.getApps check failed", t);
            }

            // 1) Preferred path: generated google-services XML resources
            try {
                FirebaseApp app = FirebaseApp.initializeApp(appCtx);
                if (app != null) {
                    lastInitSource = "resources";
                    lastInitError = "";
                    Log.i(TAG, "FirebaseApp initialized from resources");
                    return new InitResult(true, "resources", "");
                }
            } catch (IllegalStateException race) {
                if (hasDefaultApp(appCtx)) {
                    lastInitSource = "existing";
                    lastInitError = "";
                    return new InitResult(true, "existing", "");
                }
                Log.w(TAG, "Resource FirebaseApp init threw IllegalStateException", race);
            } catch (Throwable t) {
                Log.w(TAG, "Resource FirebaseApp init failed; trying explicit options", t);
            }

            // 2) Safe fallback: explicit FirebaseOptions matching google-services.json
            try {
                FirebaseOptions options = new FirebaseOptions.Builder()
                    .setProjectId(FALLBACK_PROJECT_ID)
                    .setApplicationId(FALLBACK_APP_ID)
                    .setApiKey(FALLBACK_API_KEY)
                    .setGcmSenderId(FALLBACK_GCM_SENDER_ID)
                    .setStorageBucket(FALLBACK_STORAGE_BUCKET)
                    .build();
                FirebaseApp app = FirebaseApp.initializeApp(appCtx, options);
                if (app != null || hasDefaultApp(appCtx)) {
                    lastInitSource = "options_fallback";
                    lastInitError = "";
                    Log.i(TAG, "FirebaseApp initialized from explicit options fallback");
                    return new InitResult(true, "options_fallback", "");
                }
                lastInitError = "firebase_init_returned_null";
                Log.w(TAG, "FirebaseApp fallback initialization returned null");
                return new InitResult(false, "", lastInitError);
            } catch (IllegalStateException race) {
                if (hasDefaultApp(appCtx)) {
                    lastInitSource = "existing";
                    lastInitError = "";
                    return new InitResult(true, "existing", "");
                }
                lastInitError = sanitizeError(race, "firebase_init_illegal_state");
                Log.w(TAG, "FirebaseApp fallback init failed: " + lastInitError, race);
                return new InitResult(false, "", lastInitError);
            } catch (Throwable t) {
                lastInitError = sanitizeError(t, "firebase_init_failed");
                Log.w(TAG, "FirebaseApp fallback init failed: " + lastInitError, t);
                return new InitResult(false, "", lastInitError);
            }
        }
    }

    private static boolean hasDefaultApp(Context appCtx) {
        try {
            List<FirebaseApp> apps = FirebaseApp.getApps(appCtx);
            return apps != null && !apps.isEmpty();
        } catch (Throwable ignored) {
            return false;
        }
    }
}
