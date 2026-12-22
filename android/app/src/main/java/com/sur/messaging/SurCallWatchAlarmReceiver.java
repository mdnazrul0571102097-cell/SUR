package com.sur.messaging;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class SurCallWatchAlarmReceiver extends BroadcastReceiver {
    static final String ACTION_ALARM_WAKEUP = "com.sur.messaging.ACTION_CALL_WATCH_ALARM";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        SurCallWatchService.cancelDozeWakeup(context);
        if (!SurBackPlugin.isCallActive()) {
            SurCallWatchService.stopWatching(context);
        }
    }
}
