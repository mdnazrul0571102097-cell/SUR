package com.sur.messaging;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

final class SurCallPrefs {
    private static final String PREFS_NAME = "sur_call_watch_prefs_v1";

    private static final String KEY_UID = "uid";
    private static final String KEY_ID_TOKEN = "id_token";
    private static final String KEY_REFRESH_TOKEN = "refresh_token";
    private static final String KEY_API_KEY = "api_key";
    private static final String KEY_PROJECT_ID = "project_id";
    private static final String KEY_CALL_SOUND = "call_sound";
    private static final String KEY_VIBRATE = "vibrate";
    private static final String KEY_WHO_CAN_CALL = "who_can_call";
    private static final String KEY_HIDDEN_IDS = "hidden_ids";
    private static final String KEY_CONTACT_IDS = "contact_ids";
    private static final String KEY_TOKEN_UPDATED_AT = "token_updated_at";
    private static final String KEY_ACTIVE_INCOMING_CALL_ID = "active_incoming_call_id";
    private static final String KEY_HANDLED_CALL_IDS = "handled_call_ids";
    private static final String KEY_MSG_SOUND = "msg_sound";
    private static final String KEY_MSG_VIBRATE = "msg_vibrate";
    private static final String KEY_MSG_TONE = "msg_tone";
    private static final String KEY_MUTED_IDS = "muted_ids";
    private static final String KEY_BLOCKED_IDS = "blocked_ids";
    private static final String KEY_LAST_MSG_CHECKED_AT = "last_msg_checked_at";
    private static final String KEY_NOTIFIED_MSG_IDS = "notified_msg_ids";
    private static final String KEY_FCM_TOKEN = "fcm_token";

    private SurCallPrefs() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    static void saveCredentials(
        Context ctx,
        String uid,
        String idToken,
        String refreshToken,
        String apiKey,
        String projectId,
        boolean callSoundEnabled,
        boolean vibrationEnabled,
        String whoCanCallMe,
        String hiddenIdsCsv,
        String contactIdsCsv
    ) {
        if (ctx == null) return;
        SharedPreferences.Editor ed = prefs(ctx).edit();
        ed.putString(KEY_UID, uid != null ? uid : "");
        if (idToken != null && !idToken.isEmpty()) {
            ed.putString(KEY_ID_TOKEN, idToken);
            ed.putLong(KEY_TOKEN_UPDATED_AT, System.currentTimeMillis());
        }
        if (refreshToken != null && !refreshToken.isEmpty()) {
            ed.putString(KEY_REFRESH_TOKEN, refreshToken);
        }
        if (apiKey != null && !apiKey.isEmpty()) {
            ed.putString(KEY_API_KEY, apiKey);
        }
        if (projectId != null && !projectId.isEmpty()) {
            ed.putString(KEY_PROJECT_ID, projectId);
        }
        ed.putBoolean(KEY_CALL_SOUND, callSoundEnabled);
        ed.putBoolean(KEY_VIBRATE, vibrationEnabled);
        ed.putString(KEY_WHO_CAN_CALL, whoCanCallMe != null ? whoCanCallMe : "everyone");
        ed.putString(KEY_HIDDEN_IDS, hiddenIdsCsv != null ? hiddenIdsCsv : "");
        ed.putString(KEY_CONTACT_IDS, contactIdsCsv != null ? contactIdsCsv : "");
        ed.commit();
    }

    static void updateTokens(Context ctx, String idToken, String refreshToken) {
        if (ctx == null) return;
        SharedPreferences.Editor ed = prefs(ctx).edit();
        if (idToken != null && !idToken.isEmpty()) {
            ed.putString(KEY_ID_TOKEN, idToken);
            ed.putLong(KEY_TOKEN_UPDATED_AT, System.currentTimeMillis());
        }
        if (refreshToken != null && !refreshToken.isEmpty()) {
            ed.putString(KEY_REFRESH_TOKEN, refreshToken);
        }
        ed.apply();
    }

    static void invalidateIdToken(Context ctx) {
        if (ctx == null) return;
        prefs(ctx).edit().putLong(KEY_TOKEN_UPDATED_AT, 0L).apply();
    }

    static void clearCredentials(Context ctx) {
        if (ctx == null) return;
        SharedPreferences sp = prefs(ctx);
        String existingFcm = sp.getString(KEY_FCM_TOKEN, "");
        SharedPreferences.Editor ed = sp.edit().clear();
        if (existingFcm != null && !existingFcm.isEmpty()) {
            ed.putString(KEY_FCM_TOKEN, existingFcm);
        }
        ed.apply();
    }

    static void saveFcmToken(Context ctx, String token) {
        if (ctx == null || token == null || token.trim().isEmpty()) return;
        prefs(ctx).edit().putString(KEY_FCM_TOKEN, token.trim()).commit();
    }

    static String getFcmToken(Context ctx) {
        if (ctx == null) return "";
        return prefs(ctx).getString(KEY_FCM_TOKEN, "");
    }

    static String getUid(Context ctx) {
        return prefs(ctx).getString(KEY_UID, "");
    }

    static String getIdToken(Context ctx) {
        return prefs(ctx).getString(KEY_ID_TOKEN, "");
    }

    static String getRefreshToken(Context ctx) {
        return prefs(ctx).getString(KEY_REFRESH_TOKEN, "");
    }

    static String getApiKey(Context ctx) {
        return prefs(ctx).getString(KEY_API_KEY, "");
    }

    static String getProjectId(Context ctx) {
        return prefs(ctx).getString(KEY_PROJECT_ID, "sur-292c2");
    }

    static long getTokenUpdatedAt(Context ctx) {
        return prefs(ctx).getLong(KEY_TOKEN_UPDATED_AT, 0L);
    }

    static boolean isCallSoundEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_CALL_SOUND, true);
    }

    static boolean isVibrationEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_VIBRATE, true);
    }

    static String getWhoCanCallMe(Context ctx) {
        return prefs(ctx).getString(KEY_WHO_CAN_CALL, "everyone");
    }

    static boolean isHiddenCaller(Context ctx, String callerId) {
        if (callerId == null || callerId.isEmpty()) return false;
        return parseCsvSet(prefs(ctx).getString(KEY_HIDDEN_IDS, "")).contains(callerId);
    }

    static boolean isKnownContact(Context ctx, String callerId) {
        if (callerId == null || callerId.isEmpty()) return false;
        return parseCsvSet(prefs(ctx).getString(KEY_CONTACT_IDS, "")).contains(callerId);
    }

    static void setActiveIncomingCallId(Context ctx, String callId) {
        if (ctx == null) return;
        prefs(ctx).edit().putString(KEY_ACTIVE_INCOMING_CALL_ID, callId != null ? callId : "").apply();
    }

    static String getActiveIncomingCallId(Context ctx) {
        return prefs(ctx).getString(KEY_ACTIVE_INCOMING_CALL_ID, "");
    }

    static synchronized boolean isCallHandled(Context ctx, String callId) {
        if (ctx == null || callId == null || callId.isEmpty()) return false;
        return parseCsvSet(prefs(ctx).getString(KEY_HANDLED_CALL_IDS, "")).contains(callId);
    }

    static synchronized void markCallHandled(Context ctx, String callId) {
        if (ctx == null || callId == null || callId.isEmpty()) return;
        String current = prefs(ctx).getString(KEY_HANDLED_CALL_IDS, "");
        String[] parts = current.isEmpty() ? new String[0] : current.split(",");
        StringBuilder sb = new StringBuilder();
        int start = Math.max(0, parts.length - 30);
        for (int i = start; i < parts.length; i++) {
            String p = parts[i].trim();
            if (!p.isEmpty() && !p.equals(callId)) {
                if (sb.length() > 0) sb.append(',');
                sb.append(p);
            }
        }
        if (sb.length() > 0) sb.append(',');
        sb.append(callId);
        prefs(ctx).edit().putString(KEY_HANDLED_CALL_IDS, sb.toString()).apply();
    }

    static void saveMessagePrefs(
        Context ctx,
        boolean msgSoundEnabled,
        boolean msgVibrationEnabled,
        String messageTone,
        String mutedIdsCsv
    ) {
        if (ctx == null) return;
        SharedPreferences.Editor ed = prefs(ctx).edit();
        ed.putBoolean(KEY_MSG_SOUND, msgSoundEnabled);
        ed.putBoolean(KEY_MSG_VIBRATE, msgVibrationEnabled);
        ed.putString(
            KEY_MSG_TONE,
            messageTone != null && !messageTone.trim().isEmpty() ? messageTone.trim() : "sur_note"
        );
        ed.putString(KEY_MUTED_IDS, mutedIdsCsv != null ? mutedIdsCsv : "");
        ed.apply();
    }

    static boolean isMessageSoundEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_MSG_SOUND, true);
    }

    static boolean isMessageVibrationEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_MSG_VIBRATE, true);
    }

    static String getMessageTone(Context ctx) {
        return prefs(ctx).getString(KEY_MSG_TONE, "sur_note");
    }

    static boolean isMutedConversation(Context ctx, String peerId) {
        if (peerId == null || peerId.isEmpty()) return false;
        return parseCsvSet(prefs(ctx).getString(KEY_MUTED_IDS, "")).contains(peerId);
    }

    static void saveBlockedIds(Context ctx, String blockedIdsCsv) {
        if (ctx == null) return;
        prefs(ctx).edit().putString(KEY_BLOCKED_IDS, blockedIdsCsv != null ? blockedIdsCsv : "").apply();
    }

    static boolean isBlockedUser(Context ctx, String userId) {
        if (ctx == null || userId == null || userId.isEmpty()) return false;
        return parseCsvSet(prefs(ctx).getString(KEY_BLOCKED_IDS, "")).contains(userId);
    }

    static long getLastMsgCheckedAt(Context ctx) {
        return prefs(ctx).getLong(KEY_LAST_MSG_CHECKED_AT, 0L);
    }

    static void setLastMsgCheckedAt(Context ctx, long timestampMs) {
        if (ctx == null) return;
        prefs(ctx).edit().putLong(KEY_LAST_MSG_CHECKED_AT, timestampMs).apply();
    }

    static synchronized boolean isMessageNotified(Context ctx, String msgId) {
        if (ctx == null || msgId == null || msgId.isEmpty()) return false;
        return parseCsvSet(prefs(ctx).getString(KEY_NOTIFIED_MSG_IDS, "")).contains(msgId);
    }

    static synchronized void markMessageNotified(Context ctx, String msgId) {
        if (ctx == null || msgId == null || msgId.isEmpty()) return;
        String current = prefs(ctx).getString(KEY_NOTIFIED_MSG_IDS, "");
        String[] parts = current.isEmpty() ? new String[0] : current.split(",");
        StringBuilder sb = new StringBuilder();
        int start = Math.max(0, parts.length - 150);
        for (int i = start; i < parts.length; i++) {
            String p = parts[i].trim();
            if (!p.isEmpty() && !p.equals(msgId)) {
                if (sb.length() > 0) sb.append(',');
                sb.append(p);
            }
        }
        if (sb.length() > 0) sb.append(',');
        sb.append(msgId);
        prefs(ctx).edit().putString(KEY_NOTIFIED_MSG_IDS, sb.toString()).apply();
    }

    private static Set<String> parseCsvSet(String csv) {
        Set<String> set = new HashSet<>();
        if (csv == null || csv.trim().isEmpty()) return set;
        for (String item : Arrays.asList(csv.split(","))) {
            String trimmed = item.trim();
            if (!trimmed.isEmpty()) set.add(trimmed);
        }
        return set;
    }
}
