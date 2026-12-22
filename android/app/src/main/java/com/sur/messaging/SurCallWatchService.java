package com.sur.messaging;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

/**
 * Active-call-only Foreground Service.
 * Runs exclusively while an audio or video call is active to keep microphone/call audio alive,
 * and stops immediately when the call ends so NO persistent notification ever lingers in idle state.
 */
public class SurCallWatchService extends Service {
    private static final int FOREGROUND_ID = 77099;
    private static final int ALARM_REQUEST_CODE = 77100;

    static void startForActiveCall(Context ctx) {
        if (ctx == null || !SurBackPlugin.isCallActive()) return;
        Context appCtx = ctx.getApplicationContext();
        if (SurCallPrefs.getUid(appCtx).isEmpty()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !SurBackPlugin.isAppCurrentlyForeground()) {
            return;
        }
        try {
            Intent intent = new Intent(appCtx, SurCallWatchService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                appCtx.startForegroundService(intent);
            } else {
                appCtx.startService(intent);
            }
        } catch (Throwable ignored) {
        }
    }

    static void stopWatching(Context ctx) {
        if (ctx == null) return;
        Context appCtx = ctx.getApplicationContext();
        cancelDozeWakeup(appCtx);
        try {
            appCtx.stopService(new Intent(appCtx, SurCallWatchService.class));
        } catch (Throwable ignored) {
        }
    }

    static void cancelDozeWakeup(Context ctx) {
        if (ctx == null) return;
        try {
            Context appCtx = ctx.getApplicationContext();
            AlarmManager am = (AlarmManager) appCtx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(appCtx, SurCallWatchAlarmReceiver.class);
            intent.setAction(SurCallWatchAlarmReceiver.ACTION_ALARM_WAKEUP);
            int piFlags = PendingIntent.FLAG_NO_CREATE;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(appCtx, ALARM_REQUEST_CODE, intent, piFlags);
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        SurCallNotificationHelper.ensureCallNotificationChannels(this);
        cancelDozeWakeup(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Always call startForeground() immediately to honor the Android 8-16 startForegroundService()
        // contract before deciding whether to stop, preventing ForegroundServiceDidNotStartInTimeException.
        boolean promoted = promoteForeground();
        if (!promoted || !SurBackPlugin.isCallActive() || SurCallPrefs.getUid(this).isEmpty()) {
            stopForegroundCompat();
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopForegroundCompat();
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        stopForegroundCompat();
        super.onDestroy();
    }

    private boolean promoteForeground() {
        try {
            SurCallNotificationHelper.ensureCallNotificationChannels(this);
            Intent openApp = new Intent(this, MainActivity.class);
            openApp.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent contentPi = PendingIntent.getActivity(this, FOREGROUND_ID, openApp, piFlags);

            String callLabel = SurBackPlugin.isVideoCallActive()
                ? "Video call in progress"
                : "Audio call in progress";

            Notification notif = new NotificationCompat.Builder(
                this,
                SurCallNotificationHelper.ACTIVE_CALL_CHANNEL_ID
            )
                .setSmallIcon(getApplicationInfo().icon)
                .setContentTitle("SUR")
                .setContentText(callLabel)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setSilent(true)
                .setOngoing(true)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(contentPi)
                .build();

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    FOREGROUND_ID,
                    notif,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING
                );
            } else {
                startForeground(FOREGROUND_ID, notif);
            }
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private void stopForegroundCompat() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Throwable ignored) {
        }
    }
}
