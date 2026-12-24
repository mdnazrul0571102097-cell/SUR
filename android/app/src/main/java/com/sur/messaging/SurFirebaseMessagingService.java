package com.sur.messaging;

import android.app.KeyguardManager;
import android.content.Context;
import android.os.PowerManager;
import androidx.annotation.NonNull;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public class SurFirebaseMessagingService extends FirebaseMessagingService {

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        try {
            SurFirebaseBootstrap.ensureInitialized(this);
        } catch (Throwable ignored) {
        }
        String clean = token != null ? token.trim() : "";
        if (clean.isEmpty()) return;
        SurCallPrefs.saveFcmToken(this, clean);
        SurBackPlugin.dispatchFcmTokenToWebView(clean);
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        final long pushReceivedAt = System.currentTimeMillis();
        super.onMessageReceived(remoteMessage);
        try {
            SurFirebaseBootstrap.ensureInitialized(this);
        } catch (Throwable ignored) {
        }
        Map<String, String> data = remoteMessage.getData();
        if (data == null || data.isEmpty()) return;

        String myUid = SurCallPrefs.getUid(this);
        if (myUid == null || myUid.trim().isEmpty()) {
            return;
        }

        String targetUid = safe(data.get("targetUid"));
        if (!targetUid.isEmpty() && !targetUid.equals(myUid)) {
            return;
        }

        String type = safe(data.get("type")).toLowerCase(java.util.Locale.US);
        PowerManager.WakeLock wakeLock = null;
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sur:fcmPushWake");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(10_000L);
            }
        } catch (Throwable ignored) {
        }

        try {
            if ("call".equals(type)) {
                handleIncomingCallPush(data, pushReceivedAt);
            } else if ("call_cancel".equals(type)) {
                handleCallCancelPush(data);
            } else if ("message".equals(type)) {
                handleIncomingMessagePush(data);
            }
        } catch (Throwable ignored) {
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                try {
                    wakeLock.release();
                } catch (Throwable ignored) {
                }
            }
        }
    }

    private void handleCallCancelPush(Map<String, String> data) {
        String callId = safe(data.get("callId"));
        if (callId.isEmpty()) return;
        String reason = safe(data.get("reason"));
        if (reason.isEmpty()) reason = "caller_cancelled";
        SurCallEngine.recordEndedReceived(callId, System.currentTimeMillis());
        SurCallNotificationHelper.dismissIncomingCall(this, callId, true);
        SurCallEngine.endCall(callId, reason);
        SurBackPlugin.dispatchRemoteCallEndToWebView(callId, reason);
    }

    private void handleIncomingCallPush(Map<String, String> data, long pushReceivedAt) {
        String callId = safe(data.get("callId"));
        if (callId.isEmpty()) return;
        long callSentAt = parseLongOrZero(data.get("callSentAt"));
        long serverPushAt = parseLongOrZero(data.get("serverPushAt"));

        String callerId = safe(data.get("callerId"));
        String callerName = safe(data.get("callerName"));
        if (callerName.isEmpty()) callerName = "SUR User";
        String callerPhone = safe(data.get("callerPhone"));
        String callType = "video".equalsIgnoreCase(safe(data.get("callType"))) ? "video" : "audio";
        String callerAvatar = safe(data.get("callerAvatar"));

        if (!callerId.isEmpty() && SurCallPrefs.isBlockedUser(this, callerId)) {
            SurCallNotificationHelper.declineCallEverywhere(this, callId);
            return;
        }
        if (SurCallPrefs.isCallHandled(this, callId)) {
            return;
        }

        String whoCanCall = SurCallPrefs.getWhoCanCallMe(this);
        if ("nobody".equalsIgnoreCase(whoCanCall)) {
            SurCallNotificationHelper.declineCallEverywhere(this, callId);
            return;
        }
        if ("contacts".equalsIgnoreCase(whoCanCall) && !callerId.isEmpty()
            && !SurCallPrefs.isKnownContact(this, callerId)) {
            SurCallNotificationHelper.declineCallEverywhere(this, callId);
            return;
        }

        if (!callerId.isEmpty() && SurCallPrefs.isHiddenCaller(this, callerId)) {
            SurCallNotificationHelper.declineCallEverywhere(this, callId);
            return;
        }
        boolean sound = SurCallPrefs.isCallSoundEnabled(this);
        boolean vibrate = SurCallPrefs.isVibrationEnabled(this);

        // If user is already on an active call:
        // - When SUR is foreground, let App.tsx show the live Call Waiting banner & beep cleanly
        // - When SUR is backgrounded/locked during an active call, signal busy to caller and post an alert notification
        if (SurBackPlugin.isCallActive()) {
            if (SurBackPlugin.isAppCurrentlyForeground()) {
                return;
            }
            SurCallNotificationHelper.busyCallEverywhere(this, callId);
            if (!callerId.isEmpty()) {
                SurBackPlugin.ensureMessageNotificationChannels(this);
                SurBackPlugin.postMessageNotification(
                    this,
                    callerName,
                    "Call waiting · Busy on another call",
                    callerId,
                    false,
                    vibrate,
                    SurCallPrefs.getMessageTone(this)
                );
            }
            return;
        }

        SurCallNotificationHelper.ensureCallNotificationChannels(this);
        SurCallNotificationHelper.showIncomingCallNotification(
            this,
            callId,
            callerId,
            callerName,
            callerPhone,
            callType,
            callerAvatar,
            sound,
            vibrate,
            callSentAt,
            serverPushAt,
            pushReceivedAt
        );

        // Watch incoming call status briefly without starting an idle foreground service
        SurCallNotificationHelper.watchRingingCallUntilClosed(this, callId);
    }

    private void handleIncomingMessagePush(Map<String, String> data) {
        String msgId = safe(data.get("msgId"));
        String peerId = safe(data.get("peerId"));
        String senderId = safe(data.get("senderId"));
        String senderName = safe(data.get("senderName"));
        if (senderName.isEmpty()) senderName = "SUR";
        String body = safe(data.get("body"));
        if (body.isEmpty()) body = "New message";

        if (!senderId.isEmpty() && !senderId.startsWith("grp_")
            && SurCallPrefs.isBlockedUser(this, senderId)) {
            return;
        }
        if (!peerId.isEmpty() && !peerId.startsWith("grp_")
            && SurCallPrefs.isBlockedUser(this, peerId)) {
            return;
        }
        if (!msgId.isEmpty() && SurCallPrefs.isMessageNotified(this, msgId)) {
            return;
        }

        // Skip duplicate OS notification only if user is actively looking at unlocked SUR app
        if (isActivelyViewingUnlockedApp()) {
            return;
        }

        if (!msgId.isEmpty()) {
            SurCallPrefs.markMessageNotified(this, msgId);
        }

        String effectivePeerId = !peerId.isEmpty() ? peerId : senderId;
        boolean hidden = (!effectivePeerId.isEmpty() && SurCallPrefs.isHiddenCaller(this, effectivePeerId))
            || (!senderId.isEmpty() && SurCallPrefs.isHiddenCaller(this, senderId));
        if (hidden) {
            return;
        }

        boolean muted = (!effectivePeerId.isEmpty() && SurCallPrefs.isMutedConversation(this, effectivePeerId))
            || (!senderId.isEmpty() && SurCallPrefs.isMutedConversation(this, senderId));
        boolean sound = !muted && SurCallPrefs.isMessageSoundEnabled(this);
        boolean vibrate = !muted && SurCallPrefs.isMessageVibrationEnabled(this);
        String tone = SurCallPrefs.getMessageTone(this);

        SurBackPlugin.ensureMessageNotificationChannels(this);
        SurBackPlugin.postMessageNotification(
            this,
            senderName,
            body,
            effectivePeerId,
            sound,
            vibrate,
            tone
        );
    }

    private boolean isActivelyViewingUnlockedApp() {
        if (!SurBackPlugin.isAppCurrentlyForeground()) return false;
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) return false;
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && km.isKeyguardLocked()) return false;
        } catch (Throwable ignored) {
        }
        return true;
    }

    private static String safe(String value) {
        return value != null ? value.trim() : "";
    }

    private static long parseLongOrZero(String value) {
        if (value == null) return 0L;
        String clean = value.trim();
        if (clean.isEmpty()) return 0L;
        try {
            long parsed = Long.parseLong(clean);
            return parsed > 0L ? parsed : 0L;
        } catch (Throwable ignored) {
            return 0L;
        }
    }
}
