package com.sur.messaging;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class SurCallActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        if (SurCallNotificationHelper.ACTION_DECLINE_CALL.equals(intent.getAction())) {
            String callId = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALL_ID);
            if (callId != null && !callId.trim().isEmpty()) {
                SurCallNotificationHelper.declineCallEverywhere(context, callId.trim());
            } else {
                SurCallNotificationHelper.dismissIncomingCall(context, "", false);
            }
        }
    }
}
