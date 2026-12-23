package com.sur.messaging;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.util.List;

/**
 * Persists uncaught Java crashes synchronously and reads Android 11+ historical
 * process exit reasons (native SIGABRT/SIGSEGV/OOM/ANR/WebView crashes) so the
 * next app launch can display the exact reason in an in-app diagnostic box.
 */
final class SurCrashStore {
    private static final String TAG = "SUR_CRASH";
    private static final String PREFS_NAME = "sur_crash_log_v1";
    private static final String KEY_HAS_REPORT = "has_report";
    private static final String KEY_SOURCE = "source";
    private static final String KEY_SUMMARY = "summary";
    private static final String KEY_DETAILS = "details";
    private static final String KEY_TIMESTAMP = "timestamp";
    private static final String KEY_LAST_EXIT_TS = "last_seen_exit_ts";

    private static volatile boolean handlerInstalled = false;

    private SurCrashStore() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    static synchronized void installCrashHandler(Context ctx) {
        if (handlerInstalled || ctx == null) return;
        handlerInstalled = true;
        final Context appCtx = ctx.getApplicationContext();
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();

        Thread.setDefaultUncaughtExceptionHandler((thread, throwable) -> {
            try {
                saveJavaCrashSync(appCtx, thread, throwable);
            } catch (Throwable ignored) {
                // Never mask original exception
            }
            if (previous != null) {
                previous.uncaughtException(thread, throwable);
            }
        });

        try {
            captureHistoricalExitIfNew(appCtx);
        } catch (Throwable ignored) {
        }
    }

    private static void saveJavaCrashSync(Context appCtx, Thread thread, Throwable throwable) {
        StringWriter sw = new StringWriter();
        PrintWriter pw = new PrintWriter(sw);
        if (throwable != null) {
            throwable.printStackTrace(pw);
        }
        pw.flush();
        String stack = sw.toString();
        if (stack.length() > 1400) {
            stack = stack.substring(0, 1400);
        }
        String errClass = throwable != null ? throwable.getClass().getSimpleName() : "UnknownError";
        String errMsg = throwable != null && throwable.getMessage() != null
            ? throwable.getMessage().trim()
            : "";
        String threadName = thread != null ? thread.getName() : "unknown";
        String summary = errClass + (errMsg.isEmpty() ? "" : ": " + errMsg);
        if (summary.length() > 220) {
            summary = summary.substring(0, 220);
        }
        String details = "Thread: " + threadName + "\n"
            + "Model: " + Build.MANUFACTURER + " " + Build.MODEL + " (Android " + Build.VERSION.RELEASE + ")\n"
            + stack;

        prefs(appCtx).edit()
            .putBoolean(KEY_HAS_REPORT, true)
            .putString(KEY_SOURCE, "android_java")
            .putString(KEY_SUMMARY, summary)
            .putString(KEY_DETAILS, details)
            .putLong(KEY_TIMESTAMP, System.currentTimeMillis())
            .commit();
    }

    static void captureHistoricalExitIfNew(Context ctx) {
        if (ctx == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        Context appCtx = ctx.getApplicationContext();
        SharedPreferences sp = prefs(appCtx);
        if (sp.getBoolean(KEY_HAS_REPORT, false)) {
            return;
        }
        try {
            ActivityManager am = (ActivityManager) appCtx.getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return;
            List<ApplicationExitInfo> reasons = am.getHistoricalProcessExitReasons(appCtx.getPackageName(), 0, 5);
            if (reasons == null || reasons.isEmpty()) return;

            long lastSeenTs = sp.getLong(KEY_LAST_EXIT_TS, 0L);
            for (ApplicationExitInfo info : reasons) {
                if (info == null) continue;
                long ts = info.getTimestamp();
                if (ts <= lastSeenTs) continue;
                int reason = info.getReason();
                boolean isCrash =
                    reason == ApplicationExitInfo.REASON_CRASH
                        || reason == ApplicationExitInfo.REASON_CRASH_NATIVE
                        || reason == ApplicationExitInfo.REASON_ANR
                        || reason == ApplicationExitInfo.REASON_LOW_MEMORY
                        || reason == ApplicationExitInfo.REASON_INITIALIZATION_FAILURE
                        || reason == ApplicationExitInfo.REASON_FREEZER;
                if (!isCrash) continue;

                String label = exitReasonLabel(reason);
                String desc = info.getDescription() != null ? info.getDescription().trim() : "";
                String summary = label + (desc.isEmpty() ? "" : ": " + desc);
                if (summary.length() > 220) summary = summary.substring(0, 220);

                String details = "Process: " + info.getProcessName()
                    + "\nReason code: " + reason + " (" + label + ")"
                    + "\nStatus: " + info.getStatus()
                    + "\nPSS KB: " + info.getPss()
                    + "\nRSS KB: " + info.getRss()
                    + "\nModel: " + Build.MANUFACTURER + " " + Build.MODEL + " (Android " + Build.VERSION.RELEASE + ")"
                    + (desc.isEmpty() ? "" : "\nDescription: " + desc);

                sp.edit()
                    .putBoolean(KEY_HAS_REPORT, true)
                    .putString(KEY_SOURCE, reason == ApplicationExitInfo.REASON_CRASH_NATIVE ? "android_native" : "android_exit")
                    .putString(KEY_SUMMARY, summary)
                    .putString(KEY_DETAILS, details)
                    .putLong(KEY_TIMESTAMP, ts)
                    .putLong(KEY_LAST_EXIT_TS, ts)
                    .commit();
                Log.w(TAG, "Captured historical exit: " + summary);
                return;
            }
        } catch (Throwable t) {
            Log.w(TAG, "Historical exit check failed", t);
        }
    }

    private static String exitReasonLabel(int reason) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return "UNKNOWN";
        switch (reason) {
            case ApplicationExitInfo.REASON_CRASH:
                return "APP_CRASH";
            case ApplicationExitInfo.REASON_CRASH_NATIVE:
                return "NATIVE_CRASH";
            case ApplicationExitInfo.REASON_ANR:
                return "ANR_FREEZE";
            case ApplicationExitInfo.REASON_LOW_MEMORY:
                return "LOW_MEMORY";
            case ApplicationExitInfo.REASON_INITIALIZATION_FAILURE:
                return "INIT_FAILURE";
            case ApplicationExitInfo.REASON_FREEZER:
                return "OS_FREEZER";
            default:
                return "EXIT_" + reason;
        }
    }

    static String[] readReport(Context ctx) {
        if (ctx == null) return null;
        try {
            captureHistoricalExitIfNew(ctx);
        } catch (Throwable ignored) {
        }
        SharedPreferences sp = prefs(ctx);
        if (!sp.getBoolean(KEY_HAS_REPORT, false)) return null;
        return new String[] {
            sp.getString(KEY_SOURCE, "android_java"),
            sp.getString(KEY_SUMMARY, "Unknown crash"),
            sp.getString(KEY_DETAILS, ""),
            String.valueOf(sp.getLong(KEY_TIMESTAMP, 0L)),
        };
    }

    static void clearReport(Context ctx) {
        if (ctx == null) return;
        SharedPreferences sp = prefs(ctx);
        long ts = Math.max(sp.getLong(KEY_LAST_EXIT_TS, 0L), sp.getLong(KEY_TIMESTAMP, 0L));
        sp.edit()
            .putBoolean(KEY_HAS_REPORT, false)
            .remove(KEY_SOURCE)
            .remove(KEY_SUMMARY)
            .remove(KEY_DETAILS)
            .remove(KEY_TIMESTAMP)
            .putLong(KEY_LAST_EXIT_TS, ts)
            .apply();
    }
}
