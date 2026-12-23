package com.sur.messaging;

import android.app.Application;

/**
 * Custom Application entry point so FirebaseApp is initialized at process launch,
 * before any Activity, Capacitor plugin, or background FCM service executes.
 */
public class SurApplication extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        try {
            SurCrashStore.installCrashHandler(this);
        } catch (Throwable ignored) {
        }
        try {
            SurFirebaseBootstrap.ensureInitialized(this);
        } catch (Throwable ignored) {
            // Never crash process startup; SurBackPlugin will retry and report init error.
        }
    }
}
