package com.sur.messaging;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import org.webrtc.SurfaceViewRenderer;

public class IncomingCallActivity extends AppCompatActivity {
    private String callId = "";
    private String callerId = "";
    private String callerName = "SUR User";
    private String callerPhone = "";
    private String callType = "audio";

    private SurfaceViewRenderer videoPreviewRenderer;
    private ImageView avatarImageView;
    private TextView initialTextView;
    private TextView subtitleTextView;
    private BroadcastReceiver dismissReceiver;
    private BroadcastReceiver avatarReceiver;
    private BroadcastReceiver handoffReadyReceiver;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable answerFinishFallbackRunnable = null;
    private boolean answerLaunched = false;
    private boolean declinedByUser = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        );
        SurCallNotificationHelper.wakeScreenBrieflyForCall(this);
        getWindow().setStatusBarColor(Color.parseColor("#1580EA"));
        getWindow().setNavigationBarColor(Color.parseColor("#1166C2"));

        extractExtras(getIntent());
        SurCallNotificationHelper.setIncomingActivityResumed(callId, true);
        SurCallNotificationHelper.cancelIncomingBannerOnly(this, callId);
        buildUi();
        loadCallerAvatar();
        registerReceivers();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        SurCallNotificationHelper.wakeScreenBrieflyForCall(this);
        extractExtras(intent);
        SurCallNotificationHelper.setIncomingActivityResumed(callId, true);
        SurCallNotificationHelper.cancelIncomingBannerOnly(this, callId);
        buildUi();
        loadCallerAvatar();
    }

    @Override
    protected void onResume() {
        super.onResume();
        SurCallNotificationHelper.setIncomingActivityResumed(callId, true);
        // Remove any overlapping system CallStyle heads-up banner so the call design stays 100% consistent
        SurCallNotificationHelper.cancelIncomingBannerOnly(this, callId);
        applyCachedAvatarIfAvailable();
    }

    @Override
    protected void onPause() {
        SurCallNotificationHelper.setIncomingActivityResumed(callId, false);
        // If user leaves this screen without answering/declining while still ringing, keep the silent CallStyle banner available
        if (!isFinishing()
            && !answerLaunched
            && !callId.isEmpty()
            && callId.equals(SurCallPrefs.getActiveIncomingCallId(this))
            && !SurCallPrefs.isCallHandled(this, callId)) {
            Bitmap bmp = SurCallNotificationHelper.getCachedCallerAvatar(callId, callerId);
            SurCallNotificationHelper.postIncomingCallBanner(
                this,
                callId,
                callerId,
                callerName,
                callerPhone,
                callType,
                bmp
            );
        }
        super.onPause();
    }

    private void extractExtras(Intent intent) {
        if (intent == null) return;
        String id = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALL_ID);
        String cid = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALLER_ID);
        String cname = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALLER_NAME);
        String cphone = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALLER_PHONE);
        String ctype = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALL_TYPE);

        if (id != null) callId = id.trim();
        if (cid != null) callerId = cid.trim();
        if (cname != null && !cname.trim().isEmpty()) callerName = cname.trim();
        if (cphone != null) callerPhone = cphone.trim();
        if (ctype != null) callType = "video".equalsIgnoreCase(ctype) ? "video" : "audio";
    }

    private int dp(int value) {
        return (int) TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        );
    }

    private void buildUi() {
        releasePreviewRendererIfAny();

        final boolean isVideo = "video".equals(callType);
        if (isVideo) {
            getWindow().setStatusBarColor(Color.parseColor("#0F172A"));
            getWindow().setNavigationBarColor(Color.parseColor("#0F172A"));
        } else {
            getWindow().setStatusBarColor(Color.parseColor("#1580EA"));
            getWindow().setNavigationBarColor(Color.parseColor("#1166C2"));
        }

        FrameLayout outerHost = new FrameLayout(this);

        if (isVideo) {
            outerHost.setBackgroundColor(Color.parseColor("#0F172A"));

            SurfaceViewRenderer previewView = new SurfaceViewRenderer(this);
            previewView.setVisibility(View.GONE);
            outerHost.addView(
                previewView,
                new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            );
            videoPreviewRenderer = previewView;

            View scrim = new View(this);
            GradientDrawable scrimBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] {
                    Color.argb(185, 15, 23, 42),
                    Color.argb(72, 15, 23, 42),
                    Color.argb(210, 15, 23, 42),
                }
            );
            scrim.setBackground(scrimBg);
            outerHost.addView(
                scrim,
                new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            );

            // Start local camera self-preview ONLY if Camera permission is already granted
            boolean hasCamPerm = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED;
            if (hasCamPerm && !callId.isEmpty()) {
                SurCallEngine.initContext(this, SurBackPlugin::dispatchCallEngineEventToWebView);
                SurCallEngine.prepareIncomingCall(this, callId, true, false);
                SurCallEngine.attachIncomingActivityPreview(this, callId, previewView);
            }
        } else {
            GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] {
                    Color.parseColor("#1580EA"),
                    Color.parseColor("#167BE0"),
                    Color.parseColor("#1166C2"),
                }
            );
            outerHost.setBackground(bg);
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setPadding(dp(24), dp(52), dp(24), dp(44));
        outerHost.addView(
            root,
            new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        );

        // Top call type label
        TextView typeBadge = new TextView(this);
        typeBadge.setText(isVideo ? "SUR VIDEO CALL" : "SUR AUDIO CALL");
        typeBadge.setTextColor(Color.parseColor("#E0F2FE"));
        typeBadge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        typeBadge.setTypeface(Typeface.DEFAULT_BOLD);
        typeBadge.setGravity(Gravity.CENTER);
        root.addView(typeBadge);

        TextView subtitle = new TextView(this);
        subtitle.setText("Incoming call...");
        subtitle.setTextColor(Color.parseColor("#DBEAFE"));
        subtitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        subtitle.setGravity(Gravity.CENTER);
        subtitleTextView = subtitle;
        LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        subLp.topMargin = dp(6);
        root.addView(subtitle, subLp);

        // Center Spacer + Caller Ring + Name
        LinearLayout center = new LinearLayout(this);
        center.setOrientation(LinearLayout.VERTICAL);
        center.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams centerLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            0,
            1f
        );
        root.addView(center, centerLp);

        FrameLayout outerRing = new FrameLayout(this);
        GradientDrawable outerCircle = new GradientDrawable();
        outerCircle.setShape(GradientDrawable.OVAL);
        outerCircle.setColor(Color.argb(26, 255, 255, 255));
        outerCircle.setStroke(dp(2), Color.argb(55, 255, 255, 255));
        outerRing.setBackground(outerCircle);
        LinearLayout.LayoutParams outerLp = new LinearLayout.LayoutParams(dp(188), dp(188));
        outerLp.gravity = Gravity.CENTER_HORIZONTAL;
        center.addView(outerRing, outerLp);

        FrameLayout innerCircle = new FrameLayout(this);
        GradientDrawable innerBg = new GradientDrawable();
        innerBg.setShape(GradientDrawable.OVAL);
        innerBg.setColor(Color.parseColor("#1268C4"));
        innerBg.setStroke(dp(4), Color.argb(220, 255, 255, 255));
        innerCircle.setBackground(innerBg);
        FrameLayout.LayoutParams innerLp = new FrameLayout.LayoutParams(dp(142), dp(142));
        innerLp.gravity = Gravity.CENTER;
        outerRing.addView(innerCircle, innerLp);

        initialTextView = new TextView(this);
        String initial = callerName.isEmpty()
            ? "S"
            : String.valueOf(callerName.charAt(0)).toUpperCase();
        initialTextView.setText(initial);
        initialTextView.setTextColor(Color.WHITE);
        initialTextView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 48);
        initialTextView.setTypeface(Typeface.DEFAULT_BOLD);
        initialTextView.setGravity(Gravity.CENTER);
        innerCircle.addView(
            initialTextView,
            new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        );

        avatarImageView = new ImageView(this);
        avatarImageView.setScaleType(ImageView.ScaleType.CENTER_CROP);
        avatarImageView.setVisibility(View.GONE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            avatarImageView.setOutlineProvider(new ViewOutlineProvider() {
                @Override
                public void getOutline(View view, Outline outline) {
                    outline.setOval(0, 0, view.getWidth(), view.getHeight());
                }
            });
            avatarImageView.setClipToOutline(true);
        }
        int inset = dp(4);
        FrameLayout.LayoutParams avatarLp = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        );
        avatarLp.setMargins(inset, inset, inset, inset);
        innerCircle.addView(avatarImageView, avatarLp);

        TextView nameTv = new TextView(this);
        nameTv.setText(callerName);
        nameTv.setTextColor(Color.WHITE);
        nameTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        nameTv.setTypeface(Typeface.DEFAULT_BOLD);
        nameTv.setGravity(Gravity.CENTER);
        nameTv.setMaxLines(2);
        nameTv.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams nameLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        nameLp.topMargin = dp(24);
        center.addView(nameTv, nameLp);

        if (!callerPhone.isEmpty()) {
            TextView phoneTv = new TextView(this);
            phoneTv.setText(callerPhone);
            phoneTv.setTextColor(Color.parseColor("#DBEAFE"));
            phoneTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
            phoneTv.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams phoneLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            phoneLp.topMargin = dp(6);
            center.addView(phoneTv, phoneLp);
        }

        // Bottom Controls: Red Decline & Green Answer
        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams actionsLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        actionsLp.bottomMargin = dp(18);
        root.addView(actions, actionsLp);

        actions.addView(buildActionColumn(
            "✕",
            "Decline",
            "#F42B4B",
            this::onDeclineTapped
        ));

        FrameLayout spacer = new FrameLayout(this);
        actions.addView(spacer, new LinearLayout.LayoutParams(dp(72), dp(1)));

        actions.addView(buildActionColumn(
            "✓",
            "Answer",
            "#22C55E",
            this::onAnswerTapped
        ));

        setContentView(outerHost);
        applyCachedAvatarIfAvailable();
    }

    private void applyCachedAvatarIfAvailable() {
        Bitmap bmp = SurCallNotificationHelper.getCachedCallerAvatar(callId, callerId);
        if (bmp != null && !bmp.isRecycled() && avatarImageView != null && initialTextView != null) {
            avatarImageView.setImageBitmap(bmp);
            avatarImageView.setVisibility(View.VISIBLE);
            initialTextView.setVisibility(View.GONE);
        }
    }

    private void loadCallerAvatar() {
        Bitmap cached = SurCallNotificationHelper.getCachedCallerAvatar(callId, callerId);
        if (cached != null) {
            applyCachedAvatarIfAvailable();
            return;
        }
        if (callerId.isEmpty()) return;
        SurCallNotificationHelper.resolveCallerAvatarAsync(this, callId, callerId, "", bmp -> {
            if (bmp == null || bmp.isRecycled()) return;
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                if (avatarImageView != null && initialTextView != null) {
                    avatarImageView.setImageBitmap(bmp);
                    avatarImageView.setVisibility(View.VISIBLE);
                    initialTextView.setVisibility(View.GONE);
                }
            });
        });
    }

    private LinearLayout buildActionColumn(
        String symbol,
        String label,
        String circleHex,
        Runnable onClick
    ) {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setOnClickListener(v -> onClick.run());

        TextView btn = new TextView(this);
        btn.setText(symbol);
        btn.setTextColor(Color.WHITE);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setGravity(Gravity.CENTER);
        GradientDrawable circle = new GradientDrawable();
        circle.setShape(GradientDrawable.OVAL);
        circle.setColor(Color.parseColor(circleHex));
        btn.setBackground(circle);
        col.addView(btn, new LinearLayout.LayoutParams(dp(72), dp(72)));

        TextView lbl = new TextView(this);
        lbl.setText(label);
        lbl.setTextColor(Color.WHITE);
        lbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        lbl.setTypeface(Typeface.DEFAULT_BOLD);
        lbl.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams lblLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        lblLp.topMargin = dp(10);
        col.addView(lbl, lblLp);

        return col;
    }

    private void releasePreviewRendererIfAny() {
        SurfaceViewRenderer renderer = videoPreviewRenderer;
        videoPreviewRenderer = null;
        if (renderer != null) {
            SurCallEngine.detachIncomingActivityPreview(renderer);
            if (Boolean.TRUE.equals(renderer.getTag())) {
                try {
                    renderer.release();
                } catch (Throwable ignored) {
                }
                renderer.setTag(Boolean.FALSE);
            }
        }
    }

    private void onAnswerTapped() {
        if (answerLaunched) return;
        answerLaunched = true;
        final long answerTappedAt = System.currentTimeMillis();
        if (subtitleTextView != null) {
            subtitleTextView.setText("Connecting...");
        }
        SurCallNotificationHelper.setIncomingActivityResumed(callId, false);
        SurCallNotificationHelper.stopNativeRingtoneAndVibration();
        SurCrashStore.setBreadcrumb(this, "incoming_answer_tap");

        // Start audio/video engine immediately BEFORE MainActivity opens so no time is wasted waiting for UI mount
        SurCallEngine.initContext(this, SurBackPlugin::dispatchCallEngineEventToWebView);
        SurCallEngine.onAnswerTappedFromUi(this, callId, "video".equals(callType), true, answerTappedAt);

        // Detach ONLY the incoming preview VideoSink while keeping camera/localVideoTrack alive for instant Answer
        releasePreviewRendererIfAny();

        Intent launch = new Intent(this, MainActivity.class);
        launch.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_NO_USER_ACTION
        );
        launch.putExtra(SurCallNotificationHelper.EXTRA_CALL_ACTION, "accept");
        launch.putExtra(SurCallNotificationHelper.EXTRA_CALL_ID, callId);
        launch.putExtra(SurCallNotificationHelper.EXTRA_CALLER_ID, callerId);
        launch.putExtra(SurCallNotificationHelper.EXTRA_CALLER_NAME, callerName);
        launch.putExtra(SurCallNotificationHelper.EXTRA_CALLER_PHONE, callerPhone);
        launch.putExtra(SurCallNotificationHelper.EXTRA_CALL_TYPE, callType);
        launch.putExtra(SurCallNotificationHelper.EXTRA_ANSWER_TAPPED_AT, answerTappedAt);

        // WhatsApp/imo behavior: launch MainActivity directly OVER the lock screen WITHOUT
        // calling requestDismissKeyguard() so answering never forces PIN/pattern unlock first.
        try {
            startActivity(launch);
            SurCallNotificationHelper.dismissIncomingCall(this, callId, true);
            if (answerFinishFallbackRunnable != null) {
                mainHandler.removeCallbacks(answerFinishFallbackRunnable);
            }
            answerFinishFallbackRunnable = () -> {
                if (!isFinishing() && !isDestroyed()) {
                    finish();
                }
            };
            mainHandler.postDelayed(answerFinishFallbackRunnable, 4500L);
        } catch (Throwable t) {
            answerLaunched = false;
            SurCallNotificationHelper.dismissIncomingCall(this, callId, true);
            android.util.Log.w("SUR_CALL", "Failed to launch MainActivity on Answer", t);
        }
    }

    private void onDeclineTapped() {
        declinedByUser = true;
        releasePreviewRendererIfAny();
        SurCallNotificationHelper.setIncomingActivityResumed(callId, false);
        SurCallNotificationHelper.declineCallEverywhere(this, callId);
        SurCallEngine.endCall(callId, "declined");
        finish();
    }

    private void registerReceivers() {
        unregisterReceivers();
        dismissReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null || answerLaunched) return;
                String targetCallId = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALL_ID);
                if (targetCallId == null || targetCallId.isEmpty() || targetCallId.equals(callId)) {
                    releasePreviewRendererIfAny();
                    finish();
                }
            }
        };
        IntentFilter dismissFilter = new IntentFilter(SurCallNotificationHelper.ACTION_DISMISS_INCOMING_UI);
        ContextCompat.registerReceiver(this, dismissReceiver, dismissFilter, ContextCompat.RECEIVER_NOT_EXPORTED);

        handoffReadyReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null || !answerLaunched) return;
                String targetCallId = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALL_ID);
                if (targetCallId == null || targetCallId.isEmpty() || targetCallId.equals(callId)) {
                    if (answerFinishFallbackRunnable != null) {
                        mainHandler.removeCallbacks(answerFinishFallbackRunnable);
                        answerFinishFallbackRunnable = null;
                    }
                    if (!isFinishing() && !isDestroyed()) {
                        finish();
                    }
                }
            }
        };
        IntentFilter handoffFilter = new IntentFilter(SurCallNotificationHelper.ACTION_MAIN_CALL_HANDOFF_READY);
        ContextCompat.registerReceiver(this, handoffReadyReceiver, handoffFilter, ContextCompat.RECEIVER_NOT_EXPORTED);

        avatarReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                String targetCallId = intent.getStringExtra(SurCallNotificationHelper.EXTRA_CALL_ID);
                if (targetCallId == null || targetCallId.isEmpty() || targetCallId.equals(callId)) {
                    applyCachedAvatarIfAvailable();
                }
            }
        };
        IntentFilter avatarFilter = new IntentFilter(SurCallNotificationHelper.ACTION_AVATAR_LOADED);
        ContextCompat.registerReceiver(this, avatarReceiver, avatarFilter, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    private void unregisterReceivers() {
        if (dismissReceiver != null) {
            try {
                unregisterReceiver(dismissReceiver);
            } catch (Throwable ignored) {
            }
            dismissReceiver = null;
        }
        if (handoffReadyReceiver != null) {
            try {
                unregisterReceiver(handoffReadyReceiver);
            } catch (Throwable ignored) {
            }
            handoffReadyReceiver = null;
        }
        if (avatarReceiver != null) {
            try {
                unregisterReceiver(avatarReceiver);
            } catch (Throwable ignored) {
            }
            avatarReceiver = null;
        }
    }

    @Override
    protected void onDestroy() {
        if (answerFinishFallbackRunnable != null) {
            mainHandler.removeCallbacks(answerFinishFallbackRunnable);
            answerFinishFallbackRunnable = null;
        }
        releasePreviewRendererIfAny();
        if (declinedByUser && !answerLaunched && !callId.isEmpty()) {
            SurCallEngine.endCall(callId, "incoming_destroyed");
        }
        SurCallNotificationHelper.setIncomingActivityResumed(callId, false);
        unregisterReceivers();
        super.onDestroy();
    }
}
