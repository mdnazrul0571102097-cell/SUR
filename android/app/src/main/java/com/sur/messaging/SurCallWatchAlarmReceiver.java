package com.sur.messaging;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class SurCallWatchAlarmReceiver extends BroadcastReceiver {
    static final String ACTION_ALARM_WAKEUP = "com.sur.messaging.ACTION_CALL_WATCH_ALARM";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (ACTION_ALARM_WAKEUP.equals(action)
            || Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            if (!SurCallPrefs.getUid(context).isEmpty()) {
                SurCallWatchService.ensureRunningWithPollNow(context);
            }
        }
    }
}
