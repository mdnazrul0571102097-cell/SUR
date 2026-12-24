package com.sur.messaging;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;
import java.io.InputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Persists uncaught Java crashes synchronously, records the last risky call/audio
 * breadcrumb synchronously before native calls, and reads Android 11+ historical
 * process exit reasons + readable native tombstone clues from getTraceInputStream().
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
    private static final String KEY_BREADCRUMB = "last_breadcrumb";
    private static final String KEY_BREADCRUMB_TS = "last_breadcrumb_ts";
    private static final String KEY_AUDIO_ROUTE_DIAG = "last_audio_route_diag";
    private static final String KEY_PUSH_TIMING_DIAG = "last_push_timing_diag";
    private static final String KEY_CAMERA_DIAG = "last_camera_diag";
    private static final String KEY_CALL_TIMING_DIAG = "last_call_timing_diag";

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

    static void setBreadcrumb(Context ctx, String step) {
        if (ctx == null || step == null) return;
        String clean = step.trim();
        if (clean.isEmpty()) return;
        if (clean.length() > 96) clean = clean.substring(0, 96);
        try {
            prefs(ctx).edit()
                .putString(KEY_BREADCRUMB, clean)
                .putLong(KEY_BREADCRUMB_TS, System.currentTimeMillis())
                .commit();
        } catch (Throwable ignored) {
        }
    }

    private static String readBreadcrumbLabel(SharedPreferences sp) {
        String step = sp.getString(KEY_BREADCRUMB, "");
        if (step == null || step.trim().isEmpty()) return "none";
        long ts = sp.getLong(KEY_BREADCRUMB_TS, 0L);
        return ts > 0L ? (step + " @" + ts) : step;
    }

    static void setAudioRouteDiagnostics(Context ctx, String diagLine) {
        if (ctx == null || diagLine == null) return;
        String clean = diagLine.trim();
        if (clean.isEmpty()) return;
        if (clean.length() > 360) clean = clean.substring(0, 360);
        try {
            prefs(ctx).edit()
                .putString(KEY_AUDIO_ROUTE_DIAG, clean)
                .apply();
        } catch (Throwable ignored) {
        }
    }

    static String readAudioRouteDiagnostics(Context ctx) {
        if (ctx == null) return "";
        try {
            String val = prefs(ctx).getString(KEY_AUDIO_ROUTE_DIAG, "");
            return val != null ? val.trim() : "";
        } catch (Throwable ignored) {
            return "";
        }
    }

    static void setPushTimingDiagnostics(Context ctx, String diagLine) {
        if (ctx == null || diagLine == null) return;
        String clean = diagLine.trim();
        if (clean.isEmpty()) return;
        if (clean.length() > 360) clean = clean.substring(0, 360);
        try {
            prefs(ctx).edit()
                .putString(KEY_PUSH_TIMING_DIAG, clean)
                .apply();
        } catch (Throwable ignored) {
        }
    }

    static String readPushTimingDiagnostics(Context ctx) {
        if (ctx == null) return "";
        try {
            String val = prefs(ctx).getString(KEY_PUSH_TIMING_DIAG, "");
            return val != null ? val.trim() : "";
        } catch (Throwable ignored) {
            return "";
        }
    }

    static void setCameraDiagnostics(Context ctx, String diagLine) {
        if (ctx == null || diagLine == null) return;
        String clean = diagLine.trim();
        if (clean.isEmpty()) return;
        if (clean.length() > 360) clean = clean.substring(0, 360);
        try {
            prefs(ctx).edit()
                .putString(KEY_CAMERA_DIAG, clean)
                .apply();
        } catch (Throwable ignored) {
        }
    }

    static String readCameraDiagnostics(Context ctx) {
        if (ctx == null) return "";
        try {
            String val = prefs(ctx).getString(KEY_CAMERA_DIAG, "");
            return val != null ? val.trim() : "";
        } catch (Throwable ignored) {
            return "";
        }
    }

    static void setCallTimingDiagnostics(Context ctx, String diagLine) {
        if (ctx == null || diagLine == null) return;
        String clean = diagLine.trim();
        if (clean.isEmpty()) return;
        if (clean.length() > 420) clean = clean.substring(0, 420);
        try {
            prefs(ctx).edit()
                .putString(KEY_CALL_TIMING_DIAG, clean)
                .apply();
        } catch (Throwable ignored) {
        }
    }

    static String readCallTimingDiagnostics(Context ctx) {
        if (ctx == null) return "";
        try {
            String val = prefs(ctx).getString(KEY_CALL_TIMING_DIAG, "");
            return val != null ? val.trim() : "";
        } catch (Throwable ignored) {
            return "";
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
        SharedPreferences sp = prefs(appCtx);
        String routeDiag = sp.getString(KEY_AUDIO_ROUTE_DIAG, "");
        String details = "Thread: " + threadName + "\n"
            + "Last step: " + readBreadcrumbLabel(sp) + "\n"
            + (routeDiag != null && !routeDiag.isEmpty() ? "Audio route: " + routeDiag + "\n" : "")
            + "Model: " + Build.MANUFACTURER + " " + Build.MODEL + " (Android " + Build.VERSION.RELEASE + ")\n"
            + stack;

        sp.edit()
            .putBoolean(KEY_HAS_REPORT, true)
            .putString(KEY_SOURCE, "android_java")
            .putString(KEY_SUMMARY, summary)
            .putString(KEY_DETAILS, details)
            .putLong(KEY_TIMESTAMP, System.currentTimeMillis())
            .commit();
    }

    private static String extractNativeTraceClues(ApplicationExitInfo info) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || info == null) return "";
        InputStream in = null;
        try {
            in = info.getTraceInputStream();
            if (in == null) return "";
            byte[] buf = new byte[65536];
            int total = 0;
            while (total < buf.length) {
                int n = in.read(buf, total, buf.length - total);
                if (n <= 0) break;
                total += n;
            }
            if (total <= 0) return "";

            // Extract readable ASCII runs from protobuf tombstone or text ANR trace
            StringBuilder token = new StringBuilder();
            Set<String> interesting = new LinkedHashSet<>();
            for (int i = 0; i < total; i++) {
                int b = buf[i] & 0xff;
                if (b >= 32 && b <= 126) {
                    token.append((char) b);
                } else {
                    if (token.length() >= 5) {
                        addIfInteresting(interesting, token.toString().trim());
                    }
                    token.setLength(0);
                    if (interesting.size() >= 14) break;
                }
            }
            if (token.length() >= 5 && interesting.size() < 14) {
                addIfInteresting(interesting, token.toString().trim());
            }
            if (interesting.isEmpty()) return "";
            StringBuilder out = new StringBuilder();
            for (String line : interesting) {
                if (out.length() > 0) out.append("\n");
                out.append("• ").append(line);
                if (out.length() > 900) break;
            }
            return out.toString();
        } catch (Throwable ignored) {
            return "";
        } finally {
            if (in != null) {
                try {
                    in.close();
                } catch (Throwable ignored) {
                }
            }
        }
    }

    private static void addIfInteresting(Set<String> out, String raw) {
        if (raw == null || raw.isEmpty()) return;
        String clean = raw.length() > 140 ? raw.substring(0, 140) : raw;
        String low = clean.toLowerCase(Locale.US);
        if (low.contains("sigabrt")
            || low.contains("sigsegv")
            || low.contains("abort")
            || low.contains("fortify")
            || low.contains("fatal")
            || low.contains("check failed")
            || low.contains("jni detected")
            || low.contains("webview")
            || low.contains("chromium")
            || low.contains("webrtc")
            || low.contains("audioflinger")
            || low.contains("audioclient")
            || low.contains("audiotrack")
            || low.contains("audiorecord")
            || low.contains("aaudio")
            || low.contains("opensl")
            || low.contains("camera")
            || low.contains("surback")
            || low.contains("suroutgoing")
            || low.contains("libmedia")
            || low.contains("libaudio")
            || low.contains("libmali")
            || low.contains("libart.so")
            || low.contains(".so")) {
            out.add(clean);
        }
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
                String signalHint = (reason == ApplicationExitInfo.REASON_CRASH_NATIVE && info.getStatus() == 6)
                    ? " (SIGABRT)"
                    : (reason == ApplicationExitInfo.REASON_CRASH_NATIVE && info.getStatus() == 11)
                        ? " (SIGSEGV)"
                        : "";
                String summary = label + signalHint + (desc.isEmpty() ? "" : ": " + desc);
                if (summary.length() > 220) summary = summary.substring(0, 220);

                String traceClues = extractNativeTraceClues(info);
                String routeDiag = sp.getString(KEY_AUDIO_ROUTE_DIAG, "");
                String details = "Process: " + info.getProcessName()
                    + "\nReason code: " + reason + " (" + label + ")"
                    + "\nStatus: " + info.getStatus() + signalHint
                    + "\nLast step: " + readBreadcrumbLabel(sp)
                    + (routeDiag != null && !routeDiag.isEmpty() ? "\nAudio route: " + routeDiag : "")
                    + "\nPSS KB: " + info.getPss()
                    + "\nRSS KB: " + info.getRss()
                    + "\nModel: " + Build.MANUFACTURER + " " + Build.MODEL + " (Android " + Build.VERSION.RELEASE + ")"
                    + (desc.isEmpty() ? "" : "\nDescription: " + desc)
                    + (traceClues.isEmpty() ? "" : "\nNative trace clues:\n" + traceClues);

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
