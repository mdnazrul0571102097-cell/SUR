package com.sur.messaging;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Outline;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;
import org.webrtc.AudioSource;
import org.webrtc.AudioTrack;
import org.webrtc.Camera1Enumerator;
import org.webrtc.Camera2Enumerator;
import org.webrtc.CameraEnumerator;
import org.webrtc.CameraVideoCapturer;
import org.webrtc.DataChannel;
import org.webrtc.DefaultVideoDecoderFactory;
import org.webrtc.DefaultVideoEncoderFactory;
import org.webrtc.EglBase;
import org.webrtc.IceCandidate;
import org.webrtc.MediaConstraints;
import org.webrtc.MediaStream;
import org.webrtc.MediaStreamTrack;
import org.webrtc.PeerConnection;
import org.webrtc.PeerConnectionFactory;
import org.webrtc.RendererCommon;
import org.webrtc.RtpParameters;
import org.webrtc.RtpReceiver;
import org.webrtc.RtpSender;
import org.webrtc.RtpTransceiver;
import org.webrtc.SdpObserver;
import org.webrtc.SessionDescription;
import org.webrtc.SurfaceTextureHelper;
import org.webrtc.SurfaceViewRenderer;
import org.webrtc.VideoCapturer;
import org.webrtc.VideoFrame;
import org.webrtc.VideoSink;
import org.webrtc.VideoSource;
import org.webrtc.VideoTrack;
import org.webrtc.audio.JavaAudioDeviceModule;

/**
 * Single native CallEngine owning:
 *  - One state machine: IDLE -> OUTGOING | INCOMING -> CONNECTING -> CONNECTED -> ENDED -> IDLE
 *  - One long-lived PeerConnectionFactory + EglBase + software-processed JavaAudioDeviceModule
 *  - One active PeerConnection per call with complete resource release on end/reject/fail
 *  - AudioManager routing separated cleanly onto SurAudioRoute worker thread
 */
final class SurCallEngine {
    private static final String TAG = "SUR_CALL_ENGINE";
    private static final String TIMING_TAG = "SUR_CALL_TIMING";
    private static final int SUR_BLUE = Color.parseColor("#167BE0");
    private static final long ROUTE_DEBOUNCE_MS = 180L;
    private static final long ICE_CONNECT_TIMEOUT_MS = 15_000L;
    private static final long ICE_DISCONNECT_GRACE_MS = 12_000L;
    private static final Object ICE_WATCHDOG_TOKEN = new Object();

    enum State {
        IDLE,
        OUTGOING,
        INCOMING,
        CONNECTING,
        CONNECTED,
        ENDED
    }

    interface EventListener {
        void onEngineEvent(JSObject event);
    }

    private static final Object HANDLER_LOCK = new Object();
    private static final Object ENGINE_LOCK = new Object();
    private static final Object RENDERER_LOCK = new Object();
    private static final Object AUDIO_ROUTE_LOCK = new Object();
    private static final Object AUDIO_ROUTE_TOKEN = new Object();
    private static final Object CAMERA_WATCHDOG_TOKEN = new Object();

    private static volatile Context appContext = null;
    private static volatile EventListener eventListener = null;

    // Singleton factory / ADM / EGL resources (created once and reused across calls)
    private static volatile boolean factoryInitialized = false;
    private static volatile EglBase rootEglBase = null;
    private static volatile JavaAudioDeviceModule audioDeviceModule = null;
    private static volatile PeerConnectionFactory peerConnectionFactory = null;

    // Dedicated worker threads so AudioManager / WebRTC never block main thread
    private static HandlerThread engineThread = null;
    private static Handler engineHandler = null;
    private static HandlerThread audioRouteThread = null;
    private static Handler audioRouteHandler = null;
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());

    // Active single-call state
    private static volatile State currentState = State.IDLE;
    private static volatile String activeCallId = "";
    private static volatile String activeRole = ""; // "caller" | "callee"
    private static volatile boolean activeIsVideo = false;
    private static volatile boolean activeLowDataMode = false;
    private static volatile boolean activeMuted = false;
    private static volatile boolean activeCameraEnabled = true;
    private static volatile boolean activeFrontCamera = true;
    private static volatile boolean audioMediaActive = false;
    private static volatile boolean audioInitialRoutePicked = false;

    private static PeerConnection peerConnection = null;
    private static AudioSource localAudioSource = null;
    private static AudioTrack localAudioTrack = null;
    private static VideoSource localVideoSource = null;
    private static volatile VideoTrack localVideoTrack = null;
    private static VideoCapturer videoCapturer = null;
    private static SurfaceTextureHelper surfaceTextureHelper = null;
    private static volatile VideoTrack remoteVideoTrack = null;
    private static volatile boolean hasRemoteVideoFrame = false;
    private static volatile boolean hasLocalVideoFrame = false;
    private static boolean camera1FallbackAttempted = false;
    private static int cameraRetryAttempt = 0;
    private static volatile boolean remoteDescriptionSet = false;
    private static final List<IceCandidate> queuedRemoteCandidates = new ArrayList<>();
    private static volatile String lastAppliedRemoteSdp = "";
    private static volatile boolean iceRestartAttempted = false;
    private static volatile long iceRestartTriggeredAtMs = 0L;
    private static volatile boolean lastNativeIceConnected = false;
    private static volatile boolean lastNativeIceDisconnected = false;
    private static boolean localMediaPausedForRingback = false;
    private static volatile boolean dialToneRequested = false;

    // SUR_CALL_TIMING proof metrics
    private static volatile String timingCallId = "";
    private static volatile String timingRole = "";
    private static volatile long answerTappedAtMs = 0L;
    private static volatile long engineStartedAtMs = 0L;
    private static volatile long remoteDescriptionAtMs = 0L;
    private static volatile long iceConnectedAtMs = 0L;
    private static volatile long endedReceivedAtMs = 0L;

    // Audio focus & route state
    private static AudioFocusRequest callAudioFocusRequest = null;
    private static final AudioManager.OnAudioFocusChangeListener legacyFocusListener = focusChange -> {};
    private static volatile String desiredAudioRoute = "earpiece";
    private static volatile String lastConfirmedRoute = "earpiece";
    private static volatile String lastRequestedRoute = "earpiece";
    private static volatile String lastActualDevice = "none";
    private static volatile String lastRouteDiagnosticSummary = "";
    private static volatile long lastRouteSwitchAtMs = 0L;

    // Native SurfaceViewRenderers placed behind transparent WebView during active video overlay
    private static WeakReference<Activity> attachedActivityRef = null;
    private static WebView attachedWebView = null;
    private static FrameLayout videoOverlayContainer = null;
    private static SurfaceViewRenderer mainRenderer = null;
    private static SurfaceViewRenderer pipRenderer = null;
    private static boolean overlayVisible = false;
    private static boolean overlayMinimized = false;
    private static boolean overlaySwapped = false;
    private static int overlayPipLeftPx = 0;
    private static int overlayPipTopPx = 0;
    private static int overlayPipWidthPx = 0;
    private static int overlayPipHeightPx = 0;
    private static VideoTrack boundMainTrack = null;
    private static VideoTrack boundPipTrack = null;
    private static VideoTrack boundProbeTrack = null;
    private static VideoTrack boundLocalProbeTrack = null;
    private static WeakReference<SurfaceViewRenderer> incomingPreviewRendererRef = null;
    private static SurfaceViewRenderer boundIncomingPreviewRenderer = null;
    private static VideoTrack boundIncomingPreviewTrack = null;

    private static final VideoSink localFrameProbeSink = new VideoSink() {
        @Override
        public void onFrame(VideoFrame frame) {
            if (frame == null) return;
            if (!hasLocalVideoFrame) {
                hasLocalVideoFrame = true;
                emitSimple("localVideoState", "hasLocalVideo", true);
                mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
                mainHandler.post(SurCallEngine::syncIncomingActivityPreviewOnUiThread);
            }
        }
    };

    private static final VideoSink remoteFrameProbeSink = new VideoSink() {
        @Override
        public void onFrame(VideoFrame frame) {
            if (frame == null) return;
            if (!hasRemoteVideoFrame) {
                hasRemoteVideoFrame = true;
                emitSimple("remoteVideoState", "hasRemoteVideo", true);
                mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
            }
        }
    };

    private SurCallEngine() {}

    static void initContext(Context ctx, EventListener listener) {
        if (ctx != null && appContext == null) {
            appContext = ctx.getApplicationContext();
        }
        if (listener != null) {
            eventListener = listener;
        }
    }

    private static Handler getEngineHandler() {
        synchronized (HANDLER_LOCK) {
            if (engineThread == null || !engineThread.isAlive()) {
                engineThread = new HandlerThread("SurCallEngine");
                engineThread.start();
                engineHandler = new Handler(engineThread.getLooper());
            } else if (engineHandler == null) {
                engineHandler = new Handler(engineThread.getLooper());
            }
            return engineHandler;
        }
    }

    private static Handler getAudioRouteHandler() {
        synchronized (AUDIO_ROUTE_LOCK) {
            if (audioRouteThread == null || !audioRouteThread.isAlive()) {
                audioRouteThread = new HandlerThread("SurAudioRoute");
                audioRouteThread.start();
                audioRouteHandler = new Handler(audioRouteThread.getLooper());
            } else if (audioRouteHandler == null) {
                audioRouteHandler = new Handler(audioRouteThread.getLooper());
            }
            return audioRouteHandler;
        }
    }

    static State getState() {
        return currentState;
    }

    static String getStateString() {
        return currentState.name().toLowerCase(Locale.US);
    }

    static boolean isCallActive() {
        State st = currentState;
        return st == State.OUTGOING || st == State.INCOMING || st == State.CONNECTING || st == State.CONNECTED;
    }

    static boolean isCallActiveOrPending() {
        return isCallActive() || SurBackPlugin.hasPendingAcceptCallAction();
    }

    static boolean isVideoCallActive() {
        return isCallActive() && activeIsVideo;
    }

    static boolean isConnectedVideoCall() {
        return currentState == State.CONNECTED && activeIsVideo;
    }

    static boolean hasLocalVideo() {
        return hasLocalVideoFrame && localVideoTrack != null && activeCameraEnabled;
    }

    static boolean hasRemoteVideo() {
        return hasRemoteVideoFrame && remoteVideoTrack != null;
    }

    static void syncMediaAndStateToJs() {
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                if (!isCallActive()) return;
                emitSimple("localVideoState", "hasLocalVideo", hasLocalVideo());
                if (hasRemoteVideo()) {
                    emitSimple("remoteVideoState", "hasRemoteVideo", true);
                }
            }
            mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
        });
    }

    static String getActiveCallId() {
        return activeCallId;
    }

    static String getCurrentRoute() {
        return lastConfirmedRoute;
    }

    static String getLastRequestedRoute() {
        return lastRequestedRoute;
    }

    static String getLastActualDevice() {
        return lastActualDevice;
    }

    static String getLastRouteDiagnosticSummary() {
        if (!lastRouteDiagnosticSummary.isEmpty()) {
            return lastRouteDiagnosticSummary;
        }
        Context ctx = appContext;
        return ctx != null ? SurCrashStore.readAudioRouteDiagnostics(ctx) : "";
    }

    private static void breadcrumb(String step) {
        Context ctx = appContext;
        if (ctx != null) {
            SurCrashStore.setBreadcrumb(ctx, step);
        }
    }

    private static void emitEvent(JSObject obj) {
        EventListener l = eventListener;
        if (l != null && obj != null) {
            l.onEngineEvent(obj);
        }
    }

    private static void emitStateChanged(String callId, State state, String reason) {
        JSObject obj = new JSObject();
        obj.put("type", "state");
        obj.put("callId", callId != null ? callId : "");
        obj.put("state", state.name().toLowerCase(Locale.US));
        if (reason != null && !reason.isEmpty()) {
            obj.put("reason", reason);
        }
        emitEvent(obj);
    }

    private static void emitError(String callId, String code, String message) {
        JSObject obj = new JSObject();
        obj.put("type", "error");
        obj.put("callId", callId != null ? callId : "");
        obj.put("code", code != null ? code : "call_error");
        obj.put("message", message != null ? message : "Call error");
        emitEvent(obj);
    }

    private static void emitSimple(String type, String key, boolean val) {
        JSObject obj = new JSObject();
        obj.put("type", type);
        obj.put("callId", activeCallId);
        obj.put(key, val);
        emitEvent(obj);
    }

    private static void emitCameraError(String code, String message) {
        String safeCode = (code != null && !code.isEmpty()) ? code : "camera_error";
        String safeMsg = (message != null && !message.isEmpty()) ? message : "Camera unavailable";
        Context ctx = appContext;
        if (ctx != null) {
            SurCrashStore.setCameraDiagnostics(ctx, safeCode + ": " + safeMsg);
        }
        JSObject obj = new JSObject();
        obj.put("type", "cameraError");
        obj.put("callId", activeCallId);
        obj.put("code", safeCode);
        obj.put("message", safeMsg);
        emitEvent(obj);
    }

    private static void transitionStateLocked(State next, String reason) {
        currentState = next;
        emitStateChanged(activeCallId, next, reason);
    }

    private static void resetTimingForCall(String callId, String role) {
        timingCallId = callId != null ? callId.trim() : "";
        timingRole = role != null ? role.trim() : "";
        answerTappedAtMs = 0L;
        engineStartedAtMs = 0L;
        remoteDescriptionAtMs = 0L;
        iceConnectedAtMs = 0L;
        endedReceivedAtMs = 0L;
    }

    static void recordEndedReceived(String callId, long ts) {
        final String clean = callId != null ? callId.trim() : "";
        if (clean.isEmpty()) return;
        final long safeTs = ts > 0L ? ts : System.currentTimeMillis();
        synchronized (ENGINE_LOCK) {
            if (!timingCallId.isEmpty() && !clean.equals(timingCallId) && !clean.equals(activeCallId)) {
                return;
            }
            if (timingCallId.isEmpty()) {
                timingCallId = clean;
            }
            if (endedReceivedAtMs == 0L) {
                endedReceivedAtMs = safeTs;
                saveAndLogCallTiming();
            }
        }
    }

    private static void saveAndLogCallTiming() {
        final String cid = timingCallId != null ? timingCallId : "";
        if (cid.isEmpty()) return;
        final String shortId = cid.length() > 8 ? cid.substring(cid.length() - 8) : cid;
        final String role = (timingRole != null && !timingRole.isEmpty())
            ? timingRole
            : (activeRole != null && !activeRole.isEmpty() ? activeRole : "?");
        StringBuilder sb = new StringBuilder();
        sb.append("id=").append(shortId).append(" | role=").append(role);
        if (answerTappedAtMs > 0L) sb.append(" | answerTappedAt=").append(answerTappedAtMs);
        if (engineStartedAtMs > 0L) sb.append(" | engineStartedAt=").append(engineStartedAtMs);
        if (remoteDescriptionAtMs > 0L) sb.append(" | remoteDescriptionAt=").append(remoteDescriptionAtMs);
        if (iceConnectedAtMs > 0L) sb.append(" | iceConnectedAt=").append(iceConnectedAtMs);
        if (endedReceivedAtMs > 0L) sb.append(" | endedReceivedAt=").append(endedReceivedAtMs);
        if (answerTappedAtMs > 0L && iceConnectedAtMs >= answerTappedAtMs) {
            sb.append(" | connectMs=").append(iceConnectedAtMs - answerTappedAtMs);
        } else if (engineStartedAtMs > 0L && iceConnectedAtMs >= engineStartedAtMs) {
            sb.append(" | connectMs=").append(iceConnectedAtMs - engineStartedAtMs);
        }
        final String summary = sb.toString();
        Log.i(TIMING_TAG, summary);
        Context ctx = appContext;
        if (ctx != null) {
            SurCrashStore.setCallTimingDiagnostics(ctx, summary);
        }
        JSObject ev = new JSObject();
        ev.put("type", "timing");
        ev.put("callId", cid);
        ev.put("role", role);
        if (answerTappedAtMs > 0L) ev.put("answerTappedAt", answerTappedAtMs);
        if (engineStartedAtMs > 0L) ev.put("engineStartedAt", engineStartedAtMs);
        if (remoteDescriptionAtMs > 0L) ev.put("remoteDescriptionAt", remoteDescriptionAtMs);
        if (iceConnectedAtMs > 0L) ev.put("iceConnectedAt", iceConnectedAtMs);
        if (endedReceivedAtMs > 0L) ev.put("endedReceivedAt", endedReceivedAtMs);
        ev.put("summary", summary);
        emitEvent(ev);
    }

    private static void cancelIceWatchdogLocked() {
        getEngineHandler().removeCallbacksAndMessages(ICE_WATCHDOG_TOKEN);
    }

    private static void scheduleIceConnectWatchdogLocked(final String expectedCallId) {
        if (expectedCallId == null || expectedCallId.isEmpty()) return;
        cancelIceWatchdogLocked();
        getEngineHandler().postAtTime(
            () -> {
                synchronized (ENGINE_LOCK) {
                    if (!expectedCallId.equals(activeCallId) || peerConnection == null) return;
                    if (currentState == State.IDLE || currentState == State.ENDED || currentState == State.CONNECTED) {
                        return;
                    }
                    if (lastNativeIceConnected) return;
                    if (!iceRestartAttempted) {
                        Log.i(TIMING_TAG, "15s native ICE connect timeout -> single ICE restart (" + expectedCallId + ")");
                        triggerIceRestartLocked(expectedCallId);
                        scheduleFinalIceFailureCheckLocked(expectedCallId);
                    } else {
                        failAndCleanupLocked("ice_connect_timeout", "Call connection failed");
                    }
                }
            },
            ICE_WATCHDOG_TOKEN,
            SystemClock.uptimeMillis() + ICE_CONNECT_TIMEOUT_MS
        );
    }

    private static void scheduleFinalIceFailureCheckLocked(final String expectedCallId) {
        if (expectedCallId == null || expectedCallId.isEmpty()) return;
        cancelIceWatchdogLocked();
        getEngineHandler().postAtTime(
            () -> {
                synchronized (ENGINE_LOCK) {
                    if (!expectedCallId.equals(activeCallId) || peerConnection == null) return;
                    if (currentState == State.IDLE || currentState == State.ENDED || currentState == State.CONNECTED) {
                        return;
                    }
                    if (lastNativeIceConnected) return;
                    failAndCleanupLocked("ice_connect_timeout", "Call connection failed");
                }
            },
            ICE_WATCHDOG_TOKEN,
            SystemClock.uptimeMillis() + ICE_CONNECT_TIMEOUT_MS
        );
    }

    /**
     * Creates Root EglBase, software-processed JavaAudioDeviceModule, and PeerConnectionFactory ONCE.
     * Never recreates a second factory or ADM while one is alive.
     */
    private static boolean ensureFactoryInitializedLocked(Context ctx) {
        if (factoryInitialized
            && rootEglBase != null
            && audioDeviceModule != null
            && peerConnectionFactory != null) {
            return true;
        }
        Context safeCtx = ctx != null ? ctx.getApplicationContext() : appContext;
        if (safeCtx == null) return false;
        appContext = safeCtx;

        try {
            breadcrumb("factory_init");
            PeerConnectionFactory.initialize(
                PeerConnectionFactory.InitializationOptions.builder(safeCtx)
                    .setEnableInternalTracer(false)
                    .createInitializationOptions()
            );

            if (rootEglBase == null) {
                rootEglBase = EglBase.create();
            }

            if (audioDeviceModule == null) {
                breadcrumb("adm_create");
                AudioAttributes callAudioAttrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();

                JavaAudioDeviceModule.AudioRecordErrorCallback recordErrorCallback =
                    new JavaAudioDeviceModule.AudioRecordErrorCallback() {
                        @Override
                        public void onWebRtcAudioRecordInitError(String errorMessage) {
                            Log.w(TAG, "AudioRecordInitError: " + errorMessage);
                        }

                        @Override
                        public void onWebRtcAudioRecordStartError(
                            JavaAudioDeviceModule.AudioRecordStartErrorCode errorCode,
                            String errorMessage
                        ) {
                            Log.w(TAG, "AudioRecordStartError(" + errorCode + "): " + errorMessage);
                        }

                        @Override
                        public void onWebRtcAudioRecordError(String errorMessage) {
                            Log.w(TAG, "AudioRecordError: " + errorMessage);
                        }
                    };

                JavaAudioDeviceModule.AudioTrackErrorCallback trackErrorCallback =
                    new JavaAudioDeviceModule.AudioTrackErrorCallback() {
                        @Override
                        public void onWebRtcAudioTrackInitError(String errorMessage) {
                            Log.w(TAG, "AudioTrackInitError: " + errorMessage);
                        }

                        @Override
                        public void onWebRtcAudioTrackStartError(
                            JavaAudioDeviceModule.AudioTrackStartErrorCode errorCode,
                            String errorMessage
                        ) {
                            Log.w(TAG, "AudioTrackStartError(" + errorCode + "): " + errorMessage);
                        }

                        @Override
                        public void onWebRtcAudioTrackError(String errorMessage) {
                            Log.w(TAG, "AudioTrackError: " + errorMessage);
                        }
                    };

                audioDeviceModule = JavaAudioDeviceModule.builder(safeCtx)
                    // Critical for TECNO CH6i / MediaTek Android 13: disable OEM hardware AEC/NS
                    // which triggers native SIGABRT during voice audio HAL setup, and use WebRTC software AEC/NS.
                    .setUseHardwareAcousticEchoCanceler(false)
                    .setUseHardwareNoiseSuppressor(false)
                    .setAudioAttributes(callAudioAttrs)
                    .setAudioRecordErrorCallback(recordErrorCallback)
                    .setAudioTrackErrorCallback(trackErrorCallback)
                    .createAudioDeviceModule();
            }

            if (peerConnectionFactory == null) {
                EglBase.Context eglCtx = rootEglBase != null ? rootEglBase.getEglBaseContext() : null;
                DefaultVideoEncoderFactory encoderFactory;
                DefaultVideoDecoderFactory decoderFactory;
                try {
                    encoderFactory = eglCtx != null
                        ? new DefaultVideoEncoderFactory(eglCtx, true, true)
                        : new DefaultVideoEncoderFactory(null, false, false);
                    decoderFactory = new DefaultVideoDecoderFactory(eglCtx);
                } catch (Throwable videoFactoryErr) {
                    Log.w(TAG, "Hardware video factory init failed, falling back to software", videoFactoryErr);
                    encoderFactory = new DefaultVideoEncoderFactory(null, false, false);
                    decoderFactory = new DefaultVideoDecoderFactory(null);
                }

                peerConnectionFactory = PeerConnectionFactory.builder()
                    .setAudioDeviceModule(audioDeviceModule)
                    .setVideoEncoderFactory(encoderFactory)
                    .setVideoDecoderFactory(decoderFactory)
                    .createPeerConnectionFactory();
            }

            factoryInitialized = (peerConnectionFactory != null && audioDeviceModule != null && rootEglBase != null);
            return factoryInitialized;
        } catch (Throwable t) {
            Log.e(TAG, "ensureFactoryInitialized failed", t);
            emitError(activeCallId, "factory_init_failed", t.getMessage());
            return false;
        }
    }

    static void attachWebViewOverlay(Activity activity, WebView webView) {
        if (activity == null || webView == null) return;
        final Context safeCtx = activity.getApplicationContext();
        if (appContext == null && safeCtx != null) {
            appContext = safeCtx;
        }
        final WeakReference<Activity> actRef = new WeakReference<>(activity);
        final WeakReference<WebView> webRef = new WeakReference<>(webView);
        if (factoryInitialized && rootEglBase != null) {
            mainHandler.post(() -> attachWebViewOverlayOnUiThread(actRef.get(), webRef.get()));
            return;
        }
        // Initialize WebRTC factory / ADM / EGL on background thread so Main UI thread NEVER blocks
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                ensureFactoryInitializedLocked(safeCtx);
            }
            mainHandler.post(() -> attachWebViewOverlayOnUiThread(actRef.get(), webRef.get()));
        });
    }

    private static void attachWebViewOverlayOnUiThread(Activity activity, WebView webView) {
        if (activity == null || webView == null) return;
        try {
            if (activity.isFinishing() || activity.isDestroyed()) return;
            final EglBase egl = rootEglBase;
            if (egl == null) return;
            final EglBase.Context eglCtx = egl.getEglBaseContext();
            if (eglCtx == null) return;

            attachedActivityRef = new WeakReference<>(activity);
            if (attachedWebView == webView && videoOverlayContainer != null && mainRenderer != null && pipRenderer != null) {
                return;
            }
            if (!(webView.getParent() instanceof ViewGroup)) return;
            ViewGroup parent = (ViewGroup) webView.getParent();

            synchronized (RENDERER_LOCK) {
                if (boundMainTrack != null && mainRenderer != null) {
                    try {
                        boundMainTrack.removeSink(mainRenderer);
                    } catch (Throwable ignored) {
                    }
                    boundMainTrack = null;
                }
                if (boundPipTrack != null && pipRenderer != null) {
                    try {
                        boundPipTrack.removeSink(pipRenderer);
                    } catch (Throwable ignored) {
                    }
                    boundPipTrack = null;
                }
                if (mainRenderer != null) {
                    try {
                        mainRenderer.clearImage();
                        mainRenderer.release();
                    } catch (Throwable ignored) {
                    }
                    mainRenderer = null;
                }
                if (pipRenderer != null) {
                    try {
                        pipRenderer.clearImage();
                        pipRenderer.release();
                    } catch (Throwable ignored) {
                    }
                    pipRenderer = null;
                }
            }
            if (videoOverlayContainer != null && videoOverlayContainer.getParent() instanceof ViewGroup) {
                ((ViewGroup) videoOverlayContainer.getParent()).removeView(videoOverlayContainer);
            }

            attachedWebView = webView;
            FrameLayout container = new FrameLayout(activity);
            container.setBackgroundColor(Color.parseColor("#0F172A"));
            container.setVisibility(View.GONE);
            ViewGroup.LayoutParams containerLp = new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            );

            SurfaceViewRenderer mainR = new SurfaceViewRenderer(activity);
            mainR.init(eglCtx, null);
            mainR.setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FILL);
            mainR.setEnableHardwareScaler(true);
            mainR.setZOrderMediaOverlay(false);
            mainR.setVisibility(View.GONE);
            container.addView(
                mainR,
                new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            );

            SurfaceViewRenderer pipR = new SurfaceViewRenderer(activity);
            pipR.init(eglCtx, null);
            pipR.setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FILL);
            pipR.setEnableHardwareScaler(true);
            pipR.setZOrderMediaOverlay(true);
            pipR.setVisibility(View.GONE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                final float radiusPx = 16f * activity.getResources().getDisplayMetrics().density;
                pipR.setOutlineProvider(new ViewOutlineProvider() {
                    @Override
                    public void getOutline(View view, Outline outline) {
                        outline.setRoundRect(0, 0, view.getWidth(), view.getHeight(), radiusPx);
                    }
                });
                pipR.setClipToOutline(true);
            }
            container.addView(pipR, new FrameLayout.LayoutParams(1, 1, Gravity.TOP | Gravity.LEFT));

            // Insert directly behind WebView so WebView stays on top of SurfaceViews
            int webIndex = parent.indexOfChild(webView);
            if (webIndex < 0) webIndex = 0;
            parent.addView(container, webIndex, containerLp);

            videoOverlayContainer = container;
            mainRenderer = mainR;
            pipRenderer = pipR;
            syncRenderersOnUiThread();
        } catch (Throwable t) {
            Log.w(TAG, "attachWebViewOverlay failed", t);
        }
    }

    static void updateVideoLayout(
        boolean visible,
        boolean minimized,
        boolean swapped,
        int pipLeftPx,
        int pipTopPx,
        int pipWidthPx,
        int pipHeightPx
    ) {
        overlayVisible = visible;
        overlayMinimized = minimized;
        overlaySwapped = swapped;
        overlayPipLeftPx = Math.max(0, pipLeftPx);
        overlayPipTopPx = Math.max(0, pipTopPx);
        overlayPipWidthPx = Math.max(0, pipWidthPx);
        overlayPipHeightPx = Math.max(0, pipHeightPx);
        mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
    }

    static void attachIncomingActivityPreview(Context ctx, String callId, SurfaceViewRenderer renderer) {
        if (ctx == null || callId == null || callId.trim().isEmpty() || renderer == null) return;
        final String cleanCallId = callId.trim();
        final Context safeCtx = ctx.getApplicationContext();
        final WeakReference<SurfaceViewRenderer> ref = new WeakReference<>(renderer);
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                if (!activeIsVideo || currentState != State.INCOMING || !cleanCallId.equals(activeCallId)) {
                    return;
                }
                if (!ensureFactoryInitializedLocked(safeCtx) || rootEglBase == null) {
                    return;
                }
                incomingPreviewRendererRef = ref;
                if (localVideoTrack == null) {
                    startLocalCameraPreviewOnlyLocked();
                }
            }
            mainHandler.post(SurCallEngine::syncIncomingActivityPreviewOnUiThread);
        });
    }

    static void detachIncomingActivityPreview(SurfaceViewRenderer renderer) {
        Runnable task = () -> {
            SurfaceViewRenderer target = renderer != null
                ? renderer
                : (incomingPreviewRendererRef != null ? incomingPreviewRendererRef.get() : null);
            if (boundIncomingPreviewTrack != null && target != null) {
                try {
                    boundIncomingPreviewTrack.removeSink(target);
                } catch (Throwable ignored) {
                }
            }
            if (boundIncomingPreviewTrack != null
                && boundIncomingPreviewRenderer != null
                && boundIncomingPreviewRenderer != target) {
                try {
                    boundIncomingPreviewTrack.removeSink(boundIncomingPreviewRenderer);
                } catch (Throwable ignored) {
                }
            }
            boundIncomingPreviewTrack = null;
            boundIncomingPreviewRenderer = null;
            if (renderer == null
                || (incomingPreviewRendererRef != null && incomingPreviewRendererRef.get() == renderer)) {
                incomingPreviewRendererRef = null;
            }
            if (target != null) {
                try {
                    target.clearImage();
                } catch (Throwable ignored) {
                }
            }
        };
        if (Looper.myLooper() == Looper.getMainLooper()) {
            task.run();
        } else {
            mainHandler.post(task);
        }
    }

    private static void syncIncomingActivityPreviewOnUiThread() {
        try {
            if (boundIncomingPreviewTrack != null && boundIncomingPreviewRenderer != null) {
                try {
                    boundIncomingPreviewTrack.removeSink(boundIncomingPreviewRenderer);
                } catch (Throwable ignored) {
                }
                boundIncomingPreviewTrack = null;
            }
            SurfaceViewRenderer target =
                incomingPreviewRendererRef != null ? incomingPreviewRendererRef.get() : null;
            if (target == null
                || !activeIsVideo
                || currentState != State.INCOMING
                || localVideoTrack == null
                || !activeCameraEnabled
                || rootEglBase == null) {
                if (boundIncomingPreviewRenderer != null) {
                    try {
                        boundIncomingPreviewRenderer.clearImage();
                        boundIncomingPreviewRenderer.setVisibility(View.GONE);
                    } catch (Throwable ignored) {
                    }
                    boundIncomingPreviewRenderer = null;
                }
                return;
            }
            if (!Boolean.TRUE.equals(target.getTag())) {
                target.init(rootEglBase.getEglBaseContext(), null);
                target.setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FILL);
                target.setEnableHardwareScaler(true);
                target.setTag(Boolean.TRUE);
            }
            target.setMirror(activeFrontCamera);
            target.setVisibility(View.VISIBLE);
            target.requestLayout();
            localVideoTrack.addSink(target);
            boundIncomingPreviewRenderer = target;
            boundIncomingPreviewTrack = localVideoTrack;
        } catch (Throwable t) {
            Log.w(TAG, "syncIncomingActivityPreviewOnUiThread error", t);
        }
    }

    private static void detachAllUiRenderersSync() {
        final Runnable detachTask = () -> {
            synchronized (RENDERER_LOCK) {
                if (boundMainTrack != null && mainRenderer != null) {
                    try {
                        boundMainTrack.removeSink(mainRenderer);
                    } catch (Throwable ignored) {
                    }
                    boundMainTrack = null;
                }
                if (boundPipTrack != null && pipRenderer != null) {
                    try {
                        boundPipTrack.removeSink(pipRenderer);
                    } catch (Throwable ignored) {
                    }
                    boundPipTrack = null;
                }
                if (mainRenderer != null) {
                    try {
                        mainRenderer.clearImage();
                        mainRenderer.setVisibility(View.GONE);
                    } catch (Throwable ignored) {
                    }
                }
                if (pipRenderer != null) {
                    try {
                        pipRenderer.clearImage();
                        pipRenderer.setVisibility(View.GONE);
                    } catch (Throwable ignored) {
                    }
                }
                if (videoOverlayContainer != null) {
                    try {
                        videoOverlayContainer.setVisibility(View.GONE);
                    } catch (Throwable ignored) {
                    }
                }
                Activity act = attachedActivityRef != null ? attachedActivityRef.get() : null;
                if (attachedWebView != null) {
                    try {
                        attachedWebView.setBackgroundColor(SUR_BLUE);
                    } catch (Throwable ignored) {
                    }
                }
                if (act != null && !act.isFinishing() && !act.isDestroyed()) {
                    try {
                        act.getWindow().getDecorView().setBackgroundColor(SUR_BLUE);
                    } catch (Throwable ignored) {
                    }
                }
            }
        };
        if (Looper.myLooper() == Looper.getMainLooper()) {
            detachTask.run();
            return;
        }
        final CountDownLatch latch = new CountDownLatch(1);
        mainHandler.post(() -> {
            try {
                detachTask.run();
            } finally {
                latch.countDown();
            }
        });
        try {
            latch.await(200L, TimeUnit.MILLISECONDS);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
    }

    private static void syncRenderersOnUiThread() {
        synchronized (RENDERER_LOCK) {
            if (videoOverlayContainer == null || mainRenderer == null || pipRenderer == null) {
                return;
            }
            try {
            // Detach previously bound sinks cleanly
            if (boundMainTrack != null) {
                try {
                    boundMainTrack.removeSink(mainRenderer);
                } catch (Throwable ignored) {
                }
                boundMainTrack = null;
            }
            if (boundPipTrack != null) {
                try {
                    boundPipTrack.removeSink(pipRenderer);
                } catch (Throwable ignored) {
                }
                boundPipTrack = null;
            }

            boolean showOverlay = overlayVisible && activeIsVideo && isCallActive();
            Activity act = attachedActivityRef != null ? attachedActivityRef.get() : null;
            if (!showOverlay) {
                mainRenderer.clearImage();
                pipRenderer.clearImage();
                mainRenderer.setVisibility(View.GONE);
                pipRenderer.setVisibility(View.GONE);
                videoOverlayContainer.setVisibility(View.GONE);
                if (attachedWebView != null) {
                    attachedWebView.setBackgroundColor(SUR_BLUE);
                }
                if (act != null && !act.isFinishing() && !act.isDestroyed()) {
                    act.getWindow().getDecorView().setBackgroundColor(SUR_BLUE);
                }
                return;
            }

            if (act != null && !act.isFinishing() && !act.isDestroyed()) {
                act.getWindow().getDecorView().setBackgroundColor(Color.TRANSPARENT);
            }
            if (attachedWebView != null) {
                attachedWebView.setBackgroundColor(Color.TRANSPARENT);
            }
            videoOverlayContainer.setVisibility(View.VISIBLE);
            videoOverlayContainer.requestLayout();

            VideoTrack mainTarget = null;
            boolean mainMirror = false;
            VideoTrack pipTarget = null;
            boolean pipMirror = false;

            boolean canShowLocal = localVideoTrack != null && activeCameraEnabled;
            boolean canShowRemote = remoteVideoTrack != null && hasRemoteVideoFrame && currentState == State.CONNECTED;

            if (overlayMinimized) {
                if (canShowRemote) {
                    pipTarget = remoteVideoTrack;
                    pipMirror = false;
                } else if (canShowLocal) {
                    pipTarget = localVideoTrack;
                    pipMirror = activeFrontCamera;
                }
            } else {
                boolean selfInMain =
                    currentState == State.INCOMING
                        || currentState == State.OUTGOING
                        || (currentState == State.CONNECTING && !canShowRemote)
                        || overlaySwapped;
                if (selfInMain) {
                    if (canShowLocal) {
                        mainTarget = localVideoTrack;
                        mainMirror = activeFrontCamera;
                    }
                    if (currentState == State.CONNECTED && canShowRemote) {
                        pipTarget = remoteVideoTrack;
                        pipMirror = false;
                    }
                } else {
                    if (canShowRemote) {
                        mainTarget = remoteVideoTrack;
                        mainMirror = false;
                    }
                    if (currentState == State.CONNECTED && canShowLocal) {
                        pipTarget = localVideoTrack;
                        pipMirror = activeFrontCamera;
                    }
                }
            }

            if (mainTarget != null) {
                mainRenderer.setMirror(mainMirror);
                mainRenderer.setVisibility(View.VISIBLE);
                mainRenderer.requestLayout();
                mainTarget.addSink(mainRenderer);
                boundMainTrack = mainTarget;
            } else {
                mainRenderer.clearImage();
                mainRenderer.setVisibility(View.GONE);
            }

            if (pipTarget != null && overlayPipWidthPx > 0 && overlayPipHeightPx > 0) {
                FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) pipRenderer.getLayoutParams();
                if (lp == null) {
                    lp = new FrameLayout.LayoutParams(overlayPipWidthPx, overlayPipHeightPx, Gravity.TOP | Gravity.LEFT);
                }
                lp.width = overlayPipWidthPx;
                lp.height = overlayPipHeightPx;
                lp.leftMargin = overlayPipLeftPx;
                lp.topMargin = overlayPipTopPx;
                lp.gravity = Gravity.TOP | Gravity.LEFT;
                pipRenderer.setLayoutParams(lp);
                pipRenderer.setMirror(pipMirror);
                pipRenderer.setVisibility(View.VISIBLE);
                pipRenderer.requestLayout();
                pipTarget.addSink(pipRenderer);
                boundPipTrack = pipTarget;
            } else {
                pipRenderer.clearImage();
                pipRenderer.setVisibility(View.GONE);
            }
        } catch (Throwable t) {
            Log.w(TAG, "syncRenderersOnUiThread error", t);
        }
        }
    }

    /**
     * Prepares an incoming call and optionally starts camera self-preview for video calls
     * WITHOUT starting microphone or PeerConnection until the user accepts.
     */
    static boolean prepareIncomingCall(Context ctx, String callId, boolean isVideo, boolean lowDataMode) {
        final String cleanCallId = callId != null ? callId.trim() : "";
        if (ctx == null || cleanCallId.isEmpty()) return false;

        synchronized (ENGINE_LOCK) {
            appContext = ctx.getApplicationContext();
            if (currentState == State.ENDED) {
                releaseActiveCallResourcesLocked("reset_before_incoming");
            }
            if (currentState != State.IDLE) {
                if (cleanCallId.equals(activeCallId)) {
                    boolean upgradedToVideo = false;
                    if (isVideo && !activeIsVideo) {
                        activeIsVideo = true;
                        desiredAudioRoute = "speaker";
                        upgradedToVideo = true;
                    }
                    if ((upgradedToVideo || isVideo) && currentState == State.INCOMING && localVideoTrack == null) {
                        getEngineHandler().post(() -> {
                            synchronized (ENGINE_LOCK) {
                                if (currentState != State.INCOMING || !cleanCallId.equals(activeCallId) || !activeIsVideo) {
                                    return;
                                }
                                if (!ensureFactoryInitializedLocked(appContext)) return;
                                startLocalCameraPreviewOnlyLocked();
                            }
                        });
                    } else if (hasLocalVideo()) {
                        emitSimple("localVideoState", "hasLocalVideo", true);
                    }
                    return true;
                }
                Log.w(TAG, "Rejected double-start prepareIncomingCall(" + cleanCallId + ") while state=" + currentState);
                return false;
            }

            activeCallId = cleanCallId;
            activeRole = "callee";
            activeIsVideo = isVideo;
            activeLowDataMode = lowDataMode;
            activeMuted = false;
            activeCameraEnabled = true;
            activeFrontCamera = true;
            hasLocalVideoFrame = false;
            hasRemoteVideoFrame = false;
            camera1FallbackAttempted = false;
            cameraRetryAttempt = 0;
            remoteDescriptionSet = false;
            queuedRemoteCandidates.clear();
            lastAppliedRemoteSdp = "";
            iceRestartAttempted = false;
            iceRestartTriggeredAtMs = 0L;
            lastNativeIceConnected = false;
            lastNativeIceDisconnected = false;
            resetTimingForCall(cleanCallId, "callee");
            desiredAudioRoute = isVideo ? "speaker" : "earpiece";
            if (!isVideo && appContext != null) {
                try {
                    AudioManager amCheck = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
                    if (amCheck != null && isBluetoothAudioAvailableOrActive(appContext, amCheck)) {
                        desiredAudioRoute = "bluetooth";
                    }
                } catch (Throwable ignored) {
                }
            }
            transitionStateLocked(State.INCOMING, "");
        }

        if (isVideo) {
            getEngineHandler().post(() -> {
                synchronized (ENGINE_LOCK) {
                    if (currentState != State.INCOMING || !cleanCallId.equals(activeCallId) || !activeIsVideo) return;
                    if (!ensureFactoryInitializedLocked(appContext)) return;
                    startLocalCameraPreviewOnlyLocked();
                }
            });
        }
        return true;
    }

    /**
     * Keeps SurCallEngine state machine & audio routing active for non-PeerConnection calls
     * (e.g. demo or group calls) across outgoing, incoming, connecting, and connected states,
     * so AudioManager routing and outgoing dialtone never fail with call_not_active.
     */
    static void syncExternalCallState(
        Context ctx,
        String callId,
        boolean active,
        boolean isVideo,
        String rawPhase
    ) {
        final Context safeCtx = ctx != null ? ctx.getApplicationContext() : appContext;
        final String cleanCallId = callId != null ? callId.trim() : "";
        final String phase = rawPhase != null ? rawPhase.trim().toLowerCase(Locale.US) : "";

        if (!active) {
            getEngineHandler().post(() -> {
                synchronized (ENGINE_LOCK) {
                    if (peerConnection != null && isCallActive()) {
                        return;
                    }
                    if (currentState != State.IDLE) {
                        releaseActiveCallResourcesLocked("external_ended");
                    } else if (audioMediaActive) {
                        disengageAudioFocusAndModeSync(safeCtx);
                    }
                }
            });
            return;
        }

        final State targetState;
        if ("incoming".equals(phase)) {
            targetState = State.INCOMING;
        } else if ("connected".equals(phase)) {
            targetState = State.CONNECTED;
        } else if ("connecting".equals(phase)) {
            targetState = State.CONNECTING;
        } else {
            targetState = State.OUTGOING;
        }

        final boolean shouldPlayDialTone;
        synchronized (ENGINE_LOCK) {
            if (safeCtx != null) {
                appContext = safeCtx;
            }
            // Never overwrite an active native PeerConnection call
            if (peerConnection != null && isCallActive()) {
                return;
            }
            if (currentState == State.ENDED) {
                releaseActiveCallResourcesLocked("reset_before_external");
            }
            if (currentState == State.IDLE) {
                activeCallId = !cleanCallId.isEmpty()
                    ? cleanCallId
                    : ("ext_" + SystemClock.elapsedRealtime());
                activeRole = (targetState == State.INCOMING) ? "callee" : "caller";
                activeIsVideo = isVideo;
                activeMuted = false;
                activeCameraEnabled = true;
                activeFrontCamera = true;
                localMediaPausedForRingback = (targetState == State.OUTGOING);
                desiredAudioRoute = isVideo ? "speaker" : "earpiece";
                if (!isVideo && safeCtx != null) {
                    try {
                        AudioManager amCheck = (AudioManager) safeCtx.getSystemService(Context.AUDIO_SERVICE);
                        if (amCheck != null && isBluetoothAudioAvailableOrActive(safeCtx, amCheck)) {
                            desiredAudioRoute = "bluetooth";
                        }
                    } catch (Throwable ignored) {
                    }
                }
                transitionStateLocked(targetState, "");
            } else {
                if (!cleanCallId.isEmpty() && activeCallId.isEmpty()) {
                    activeCallId = cleanCallId;
                }
                activeIsVideo = isVideo;
                if (targetState != State.OUTGOING) {
                    dialToneRequested = false;
                    localMediaPausedForRingback = false;
                    SurCallNotificationHelper.stopNativeRingtoneAndVibration();
                }
                if (currentState != targetState) {
                    transitionStateLocked(targetState, "");
                }
            }
            shouldPlayDialTone =
                dialToneRequested
                    && currentState == State.OUTGOING
                    && localMediaPausedForRingback;
        }

        if (safeCtx == null) return;
        getAudioRouteHandler().postAtTime(
            () -> {
                if (!isCallActive()) return;
                if (!audioMediaActive) {
                    engageAudioFocusAndModeSync(safeCtx, activeIsVideo);
                } else if (currentState == State.CONNECTED) {
                    schedulePostConnectRouteAssertion();
                }
                if (shouldPlayDialTone
                    && dialToneRequested
                    && currentState == State.OUTGOING
                    && localMediaPausedForRingback
                    && !SurCallNotificationHelper.isDialTonePlaying()) {
                    SurCallNotificationHelper.startNativeOutgoingDialTone(safeCtx);
                    schedulePostConnectRouteAssertion();
                }
            },
            AUDIO_ROUTE_TOKEN,
            SystemClock.uptimeMillis()
        );
    }

    /**
     * Starts an outgoing call cleanly:
     *  - Refuses double-start of the same call or overlapping calls
     *  - Attaches audio track (+ camera track BEFORE offer for video calls)
     *  - Pauses PeerConnection recording/playout until ringback stops on answer
     *  - Emits "offerCreated" back to JS for Firestore signaling
     */
    static boolean startOutgoingCall(
        Context ctx,
        String callId,
        boolean isVideo,
        boolean lowDataMode,
        JSONArray iceServersJson
    ) {
        final String cleanCallId = callId != null ? callId.trim() : "";
        if (ctx == null || cleanCallId.isEmpty()) return false;

        synchronized (ENGINE_LOCK) {
            appContext = ctx.getApplicationContext();
            if (currentState == State.ENDED) {
                releaseActiveCallResourcesLocked("reset_before_outgoing");
            }
            if (currentState != State.IDLE) {
                Log.w(TAG, "Rejected double-start startOutgoingCall(" + cleanCallId + ") while state=" + currentState);
                return false;
            }

            cancelIceWatchdogLocked();
            activeCallId = cleanCallId;
            activeRole = "caller";
            activeIsVideo = isVideo;
            activeLowDataMode = lowDataMode;
            activeMuted = false;
            activeCameraEnabled = true;
            activeFrontCamera = true;
            hasLocalVideoFrame = false;
            hasRemoteVideoFrame = false;
            camera1FallbackAttempted = false;
            cameraRetryAttempt = 0;
            remoteDescriptionSet = false;
            queuedRemoteCandidates.clear();
            lastAppliedRemoteSdp = "";
            iceRestartAttempted = false;
            iceRestartTriggeredAtMs = 0L;
            lastNativeIceConnected = false;
            lastNativeIceDisconnected = false;
            localMediaPausedForRingback = true;
            timingCallId = cleanCallId;
            timingRole = "caller";
            answerTappedAtMs = 0L;
            engineStartedAtMs = System.currentTimeMillis();
            remoteDescriptionAtMs = 0L;
            iceConnectedAtMs = 0L;
            endedReceivedAtMs = 0L;
            saveAndLogCallTiming();
            desiredAudioRoute = isVideo ? "speaker" : "earpiece";
            if (!isVideo && appContext != null) {
                try {
                    AudioManager amCheck = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
                    if (amCheck != null && isBluetoothAudioAvailableOrActive(appContext, amCheck)) {
                        desiredAudioRoute = "bluetooth";
                    }
                } catch (Throwable ignored) {
                }
            }
            transitionStateLocked(State.OUTGOING, "");
        }

        SurCallNotificationHelper.watchActiveCallWhenBackgrounded(appContext, cleanCallId);

        getAudioRouteHandler().postAtTime(
            () -> {
                if (!cleanCallId.equals(activeCallId) || currentState != State.OUTGOING) {
                    return;
                }
                engageAudioFocusAndModeSync(appContext, isVideo);
                if (dialToneRequested
                    && currentState == State.OUTGOING
                    && cleanCallId.equals(activeCallId)
                    && !SurCallNotificationHelper.isDialTonePlaying()) {
                    SurCallNotificationHelper.startNativeOutgoingDialTone(appContext);
                    schedulePostConnectRouteAssertion();
                }
            },
            AUDIO_ROUTE_TOKEN,
            SystemClock.uptimeMillis()
        );

        getEngineHandler().post(() -> {
            if (!cleanCallId.equals(activeCallId) || currentState != State.OUTGOING) {
                return;
            }

            // Ensure AudioFocus + MODE_IN_COMMUNICATION + initial route settle BEFORE WebRTC opens ADM AudioRecord/AudioTrack
            engageAudioFocusAndModeAwait(appContext, isVideo, 450L);

            final PeerConnection pcForOffer;
            synchronized (ENGINE_LOCK) {
                if (currentState != State.OUTGOING || !cleanCallId.equals(activeCallId)) {
                    return;
                }
                if (!ensureFactoryInitializedLocked(appContext)) {
                    failAndCleanupLocked("factory_init_failed", "Could not initialize call engine");
                    return;
                }

                if (!createPeerConnectionLocked(iceServersJson)) {
                    failAndCleanupLocked("pc_create_failed", "Could not create PeerConnection");
                    return;
                }

                // Mute outgoing mic capture via track/ADM without disabling AudioPlayout, preventing HAL audio stalls on answer
                if (audioDeviceModule != null) {
                    try {
                        audioDeviceModule.setSpeakerMute(false);
                        audioDeviceModule.setMicrophoneMute(true);
                    } catch (Throwable ignored) {
                    }
                }

                if (!attachLocalTracksLocked(isVideo, true)) {
                    failAndCleanupLocked("add_track_failed", "Microphone permission or audio capture unavailable");
                    return;
                }

                applyAdaptiveBitrateLimitsLocked();
                pcForOffer = peerConnection;
            }

            if (pcForOffer == null || !cleanCallId.equals(activeCallId)) {
                return;
            }

            MediaConstraints offerConstraints = new MediaConstraints();
            offerConstraints.mandatory.add(new MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"));
            offerConstraints.mandatory.add(
                new MediaConstraints.KeyValuePair("OfferToReceiveVideo", isVideo ? "true" : "false")
            );

            breadcrumb("create_offer");
            // Never hold ENGINE_LOCK across WebRTC JNI createOffer/setLocalDescription
            pcForOffer.createOffer(new SdpObserver() {
                @Override
                public void onCreateSuccess(SessionDescription sdp) {
                    getEngineHandler().post(() -> {
                        final PeerConnection pcForSetLocal;
                        synchronized (ENGINE_LOCK) {
                            if (!cleanCallId.equals(activeCallId) || peerConnection == null) {
                                return;
                            }
                            if (sdp == null || sdp.description == null || sdp.description.trim().isEmpty()) {
                                failAndCleanupLocked("create_offer_empty", "Empty offer SDP generated");
                                return;
                            }
                            pcForSetLocal = peerConnection;
                        }
                        final String rawCrlf = ensureSdpTrailingCrlf(sdp.description);
                        final String tuned = optimizeSdpForSpeech(rawCrlf);
                        final SessionDescription tunedOffer =
                            new SessionDescription(SessionDescription.Type.OFFER, tuned);
                        final SessionDescription rawOffer =
                            new SessionDescription(SessionDescription.Type.OFFER, rawCrlf);
                        setLocalDescriptionWithFallback(
                            pcForSetLocal,
                            cleanCallId,
                            tunedOffer,
                            rawOffer,
                            "offer",
                            "offerCreated",
                            false,
                            false
                        );
                    });
                }

                @Override
                public void onCreateFailure(String err) {
                    getEngineHandler().post(() -> {
                        synchronized (ENGINE_LOCK) {
                            if (cleanCallId.equals(activeCallId)) {
                                failAndCleanupLocked("create_offer_failed", err);
                            }
                        }
                    });
                }

                @Override public void onSetSuccess() {}
                @Override public void onSetFailure(String s) {}
            }, offerConstraints);
        });
        return true;
    }

    /**
     * Immediately warms audio/video engine when the user taps Answer on the native call UI
     * BEFORE MainActivity/WebView finishes handoff, so connection & camera start with zero wasted ms.
     */
    static void onAnswerTappedFromUi(
        Context ctx,
        String callId,
        boolean isVideo,
        boolean lowDataMode,
        long answerTappedAt
    ) {
        final String cleanCallId = callId != null ? callId.trim() : "";
        if (ctx == null || cleanCallId.isEmpty()) return;
        final long tapTs = answerTappedAt > 0L ? answerTappedAt : System.currentTimeMillis();

        dialToneRequested = false;
        SurCallNotificationHelper.stopNativeRingtoneAndVibration();

        synchronized (ENGINE_LOCK) {
            appContext = ctx.getApplicationContext();
            if (currentState == State.ENDED) {
                releaseActiveCallResourcesLocked("reset_before_answer_tap");
            }
            if ((currentState == State.CONNECTING || currentState == State.CONNECTED) && cleanCallId.equals(activeCallId)) {
                if (answerTappedAtMs == 0L) {
                    answerTappedAtMs = tapTs;
                    saveAndLogCallTiming();
                }
                return;
            }
            if (currentState == State.OUTGOING) {
                return;
            }
            if (currentState == State.INCOMING && !cleanCallId.equals(activeCallId)) {
                releaseActiveCallResourcesLocked("replaced_by_answer_tap");
            }
            if (!cleanCallId.equals(activeCallId)) {
                queuedRemoteCandidates.clear();
                lastAppliedRemoteSdp = "";
                iceRestartAttempted = false;
                iceRestartTriggeredAtMs = 0L;
                remoteDescriptionSet = false;
                hasRemoteVideoFrame = false;
                resetTimingForCall(cleanCallId, "callee");
            }
            activeCallId = cleanCallId;
            activeRole = "callee";
            activeIsVideo = isVideo;
            activeLowDataMode = lowDataMode;
            localMediaPausedForRingback = false;
            lastNativeIceConnected = false;
            lastNativeIceDisconnected = false;
            desiredAudioRoute = isVideo ? "speaker" : "earpiece";
            if (!isVideo && appContext != null) {
                try {
                    AudioManager amCheck = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
                    if (amCheck != null && isBluetoothAudioAvailableOrActive(appContext, amCheck)) {
                        desiredAudioRoute = "bluetooth";
                    }
                } catch (Throwable ignored) {
                }
            }
            timingCallId = cleanCallId;
            timingRole = "callee";
            if (answerTappedAtMs == 0L) {
                answerTappedAtMs = tapTs;
            }
            if (engineStartedAtMs == 0L) {
                engineStartedAtMs = System.currentTimeMillis();
            }
            transitionStateLocked(State.CONNECTING, "answer_tapped");
            saveAndLogCallTiming();
        }

        SurCallNotificationHelper.watchActiveCallWhenBackgrounded(appContext, cleanCallId);

        getAudioRouteHandler().postAtTime(
            () -> {
                if (!cleanCallId.equals(activeCallId)) return;
                if (currentState != State.CONNECTING && currentState != State.CONNECTED) return;
                engageAudioFocusAndModeSync(appContext, isVideo);
            },
            AUDIO_ROUTE_TOKEN,
            SystemClock.uptimeMillis()
        );

        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                if (!cleanCallId.equals(activeCallId)) return;
                if (currentState != State.CONNECTING && currentState != State.CONNECTED) return;
                if (!ensureFactoryInitializedLocked(appContext)) return;
                if (isVideo && localVideoTrack == null) {
                    startLocalCameraPreviewOnlyLocked();
                } else if (hasLocalVideo()) {
                    emitSimple("localVideoState", "hasLocalVideo", true);
                }
            }
        });
    }

    /**
     * Accepts an incoming call cleanly:
     *  - Stops ringtone player BEFORE microphone capture starts
     *  - Enters MODE_IN_COMMUNICATION & acquires audio focus
     *  - Attaches local audio (+ camera track BEFORE answer on video calls)
     *  - Applies remote offer SDP, flushes ICE, creates & sets answer SDP, emits "answerCreated"
     */
    static boolean acceptIncomingCall(
        Context ctx,
        String callId,
        String offerSdp,
        boolean isVideo,
        boolean lowDataMode,
        JSONArray iceServersJson
    ) {
        final String cleanCallId = callId != null ? callId.trim() : "";
        final String cleanOffer = offerSdp != null ? offerSdp : "";
        if (ctx == null || cleanCallId.isEmpty() || cleanOffer.trim().isEmpty()) {
            return false;
        }

        // Stop any incoming ringtone & vibration SYNCHRONOUSLY before microphone starts
        dialToneRequested = false;
        SurCallNotificationHelper.dismissIncomingCall(ctx, cleanCallId, true);

        synchronized (ENGINE_LOCK) {
            appContext = ctx.getApplicationContext();
            if (currentState == State.ENDED) {
                releaseActiveCallResourcesLocked("reset_before_accept");
            }
            // Allow entry when pre-warmed by onAnswerTappedFromUi (CONNECTING + peerConnection == null)
            final boolean isPrewarmedSameCall =
                currentState == State.CONNECTING && cleanCallId.equals(activeCallId) && peerConnection == null;
            if ((currentState == State.CONNECTING || currentState == State.CONNECTED) && !isPrewarmedSameCall) {
                if (cleanCallId.equals(activeCallId)) {
                    return true;
                }
                Log.w(TAG, "Rejected double acceptIncomingCall(" + cleanCallId + ") while state=" + currentState);
                return false;
            }
            if (currentState == State.OUTGOING) {
                Log.w(TAG, "Rejected acceptIncomingCall while outgoing call active");
                return false;
            }
            if (currentState == State.INCOMING && !cleanCallId.equals(activeCallId)) {
                releaseActiveCallResourcesLocked("replaced_by_accepted_call");
            }

            final boolean sameActiveCall = cleanCallId.equals(activeCallId);
            if (!sameActiveCall) {
                queuedRemoteCandidates.clear();
                resetTimingForCall(cleanCallId, "callee");
            }
            activeCallId = cleanCallId;
            activeRole = "callee";
            activeIsVideo = isVideo;
            activeLowDataMode = lowDataMode;
            localMediaPausedForRingback = false;
            hasRemoteVideoFrame = false;
            remoteDescriptionSet = false;
            lastAppliedRemoteSdp = "";
            iceRestartAttempted = false;
            iceRestartTriggeredAtMs = 0L;
            lastNativeIceConnected = false;
            lastNativeIceDisconnected = false;
            timingCallId = cleanCallId;
            timingRole = "callee";
            if (engineStartedAtMs == 0L) {
                engineStartedAtMs = System.currentTimeMillis();
            }
            desiredAudioRoute = isVideo ? "speaker" : "earpiece";
            if (!isVideo && appContext != null) {
                try {
                    AudioManager amCheck = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
                    if (amCheck != null && isBluetoothAudioAvailableOrActive(appContext, amCheck)) {
                        desiredAudioRoute = "bluetooth";
                    }
                } catch (Throwable ignored) {
                }
            }
            transitionStateLocked(State.CONNECTING, "");
            saveAndLogCallTiming();
        }

        SurCallNotificationHelper.watchActiveCallWhenBackgrounded(appContext, cleanCallId);

        getAudioRouteHandler().postAtTime(
            () -> {
                if (!cleanCallId.equals(activeCallId)) return;
                if (currentState != State.CONNECTING && currentState != State.CONNECTED) return;
                engageAudioFocusAndModeSync(appContext, isVideo);
            },
            AUDIO_ROUTE_TOKEN,
            SystemClock.uptimeMillis()
        );

        getEngineHandler().post(() -> {
            // Ensure AudioFocus + MODE_IN_COMMUNICATION + route finish BEFORE WebRTC opens AudioRecord/AudioTrack
            engageAudioFocusAndModeAwait(appContext, isVideo, 450L);

            final PeerConnection pcForRemote;
            synchronized (ENGINE_LOCK) {
                if (currentState != State.CONNECTING || !cleanCallId.equals(activeCallId)) {
                    return;
                }
                if (!ensureFactoryInitializedLocked(appContext)) {
                    failAndCleanupLocked("factory_init_failed", "Could not initialize call engine");
                    return;
                }
                if (!createPeerConnectionLocked(iceServersJson)) {
                    failAndCleanupLocked("pc_create_failed", "Could not create PeerConnection");
                    return;
                }

                // Attach audio (+ camera track for video calls) BEFORE setRemoteDescription / createAnswer
                if (!attachLocalTracksLocked(isVideo, true)) {
                    failAndCleanupLocked("add_track_failed", "Microphone permission or audio capture unavailable");
                    return;
                }
                if (audioDeviceModule != null) {
                    try {
                        audioDeviceModule.setSpeakerMute(false);
                        audioDeviceModule.setMicrophoneMute(activeMuted);
                    } catch (Throwable ignored) {
                    }
                }
                try {
                    peerConnection.setAudioRecording(true);
                    peerConnection.setAudioPlayout(true);
                } catch (Throwable ignored) {
                }
                if (hasLocalVideo()) {
                    emitSimple("localVideoState", "hasLocalVideo", true);
                }

                applyAdaptiveBitrateLimitsLocked();
                pcForRemote = peerConnection;
            }

            if (pcForRemote == null || !cleanCallId.equals(activeCallId)) {
                return;
            }

            SessionDescription remoteOffer = new SessionDescription(
                SessionDescription.Type.OFFER,
                ensureSdpTrailingCrlf(cleanOffer)
            );
            breadcrumb("set_remote");
            // Never hold ENGINE_LOCK across WebRTC JNI setRemoteDescription/createAnswer/setLocalDescription
            pcForRemote.setRemoteDescription(new SdpObserver() {
                @Override
                public void onSetSuccess() {
                    getEngineHandler().post(() -> {
                        final PeerConnection pcForAnswer;
                        synchronized (ENGINE_LOCK) {
                            if (!cleanCallId.equals(activeCallId) || peerConnection == null) return;
                            remoteDescriptionSet = true;
                            lastAppliedRemoteSdp = cleanOffer.trim();
                            if (remoteDescriptionAtMs == 0L) {
                                remoteDescriptionAtMs = System.currentTimeMillis();
                                saveAndLogCallTiming();
                            }
                            flushRemoteIceCandidatesLocked();
                            scheduleIceConnectWatchdogLocked(cleanCallId);
                            pcForAnswer = peerConnection;
                        }

                        MediaConstraints answerConstraints = new MediaConstraints();
                        answerConstraints.mandatory.add(
                            new MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true")
                        );
                        answerConstraints.mandatory.add(
                            new MediaConstraints.KeyValuePair("OfferToReceiveVideo", isVideo ? "true" : "false")
                        );

                        breadcrumb("create_answer");
                        pcForAnswer.createAnswer(new SdpObserver() {
                            @Override
                            public void onCreateSuccess(SessionDescription sdp) {
                                getEngineHandler().post(() -> {
                                    final PeerConnection pcForSetLocal;
                                    synchronized (ENGINE_LOCK) {
                                        if (!cleanCallId.equals(activeCallId) || peerConnection == null) {
                                            return;
                                        }
                                        if (sdp == null || sdp.description == null || sdp.description.trim().isEmpty()) {
                                            failAndCleanupLocked("create_answer_empty", "Empty answer SDP generated");
                                            return;
                                        }
                                        pcForSetLocal = peerConnection;
                                    }
                                    final String rawCrlf = ensureSdpTrailingCrlf(sdp.description);
                                    final String tuned = optimizeSdpForSpeech(rawCrlf);
                                    final SessionDescription tunedAnswer =
                                        new SessionDescription(SessionDescription.Type.ANSWER, tuned);
                                    final SessionDescription rawAnswer =
                                        new SessionDescription(SessionDescription.Type.ANSWER, rawCrlf);
                                    setLocalDescriptionWithFallback(
                                        pcForSetLocal,
                                        cleanCallId,
                                        tunedAnswer,
                                        rawAnswer,
                                        "answer",
                                        "answerCreated",
                                        true,
                                        false
                                    );
                                });
                            }

                            @Override
                            public void onCreateFailure(String err) {
                                getEngineHandler().post(() -> {
                                    synchronized (ENGINE_LOCK) {
                                        if (cleanCallId.equals(activeCallId)) {
                                            failAndCleanupLocked("create_answer_failed", err);
                                        }
                                    }
                                });
                            }

                            @Override public void onSetSuccess() {}
                            @Override public void onSetFailure(String s) {}
                        }, answerConstraints);
                    });
                }

                @Override
                public void onSetFailure(String err) {
                    getEngineHandler().post(() -> {
                        synchronized (ENGINE_LOCK) {
                            if (cleanCallId.equals(activeCallId)) {
                                failAndCleanupLocked("set_remote_failed", err);
                            }
                        }
                    });
                }

                @Override public void onCreateSuccess(SessionDescription d) {}
                @Override public void onCreateFailure(String s) {}
            }, remoteOffer);
        });
        return true;
    }

    /**
     * Applies caller's received SDP answer (idempotent for initial answer and ICE-restart answers).
     * Stops any dial tone / ringtone BEFORE enabling PeerConnection mic capture.
     */
    static void applyRemoteAnswer(String callId, String sdp) {
        final String cleanCallId = callId != null ? callId.trim() : "";
        final String cleanSdp = sdp != null ? sdp.trim() : "";
        if (cleanCallId.isEmpty() || cleanSdp.isEmpty()) return;

        // Ensure ringback/dialtone is stopped SYNCHRONOUSLY BEFORE microphone starts
        dialToneRequested = false;
        SurCallNotificationHelper.stopNativeRingtoneAndVibration();

        getAudioRouteHandler().postAtTime(
            () -> {
                if (!cleanCallId.equals(activeCallId)) return;
                if (currentState == State.ENDED || currentState == State.IDLE) return;
                engageAudioFocusAndModeSync(appContext, activeIsVideo);
            },
            AUDIO_ROUTE_TOKEN,
            SystemClock.uptimeMillis()
        );

        getEngineHandler().post(() -> {
            final PeerConnection pcForAnswer;
            synchronized (ENGINE_LOCK) {
                if (!cleanCallId.equals(activeCallId) || peerConnection == null) return;
                if (cleanSdp.equals(lastAppliedRemoteSdp) && remoteDescriptionSet) return;
                if (currentState == State.ENDED || currentState == State.IDLE) return;

                if (currentState == State.OUTGOING) {
                    transitionStateLocked(State.CONNECTING, "");
                }
                pcForAnswer = peerConnection;
            }

            SessionDescription answer = new SessionDescription(
                SessionDescription.Type.ANSWER,
                ensureSdpTrailingCrlf(cleanSdp)
            );
            breadcrumb("set_remote");
            pcForAnswer.setRemoteDescription(new SdpObserver() {
                @Override
                public void onSetSuccess() {
                    getEngineHandler().post(() -> {
                        engageAudioFocusAndModeAwait(appContext, activeIsVideo, 350L);
                        synchronized (ENGINE_LOCK) {
                            if (!cleanCallId.equals(activeCallId) || peerConnection == null) return;
                            remoteDescriptionSet = true;
                            lastAppliedRemoteSdp = cleanSdp;
                            if (remoteDescriptionAtMs == 0L) {
                                remoteDescriptionAtMs = System.currentTimeMillis();
                                saveAndLogCallTiming();
                            }
                            localMediaPausedForRingback = false;
                            try {
                                peerConnection.setAudioRecording(true);
                                peerConnection.setAudioPlayout(true);
                                if (localAudioTrack != null) {
                                    localAudioTrack.setEnabled(!activeMuted);
                                }
                                if (audioDeviceModule != null) {
                                    audioDeviceModule.setSpeakerMute(false);
                                    audioDeviceModule.setMicrophoneMute(activeMuted);
                                }
                            } catch (Throwable ignored) {
                            }
                            schedulePostConnectRouteAssertion();
                            flushRemoteIceCandidatesLocked();
                            if (currentState != State.CONNECTED && !lastNativeIceConnected) {
                                scheduleIceConnectWatchdogLocked(cleanCallId);
                            }
                        }
                    });
                }

                @Override
                public void onSetFailure(String err) {
                    getEngineHandler().post(() -> {
                        synchronized (ENGINE_LOCK) {
                            if (cleanCallId.equals(activeCallId)) {
                                failAndCleanupLocked("set_remote_failed", err);
                            }
                        }
                    });
                }

                @Override public void onCreateSuccess(SessionDescription d) {}
                @Override public void onCreateFailure(String s) {}
            }, answer);
        });
    }

    /**
     * Applies a renegotiated remote Offer (e.g. caller's ICE-restart offer) on an active call
     * and emits a fresh answer ("answerCreated", isRestart=true).
     */
    static void applyRemoteOfferForIceRestart(String callId, String offerSdp) {
        final String cleanCallId = callId != null ? callId.trim() : "";
        final String cleanSdp = offerSdp != null ? offerSdp.trim() : "";
        if (cleanCallId.isEmpty() || cleanSdp.isEmpty()) return;

        getEngineHandler().post(() -> {
            final PeerConnection pcForOffer;
            final boolean isVideo;
            synchronized (ENGINE_LOCK) {
                if (!cleanCallId.equals(activeCallId) || peerConnection == null) return;
                if (currentState == State.IDLE || currentState == State.ENDED) return;
                if (cleanSdp.equals(lastAppliedRemoteSdp)) return;
                pcForOffer = peerConnection;
                isVideo = activeIsVideo;
            }

            SessionDescription offer = new SessionDescription(
                SessionDescription.Type.OFFER,
                ensureSdpTrailingCrlf(cleanSdp)
            );
            breadcrumb("set_remote_restart");
            pcForOffer.setRemoteDescription(new SdpObserver() {
                @Override
                public void onSetSuccess() {
                    getEngineHandler().post(() -> {
                        final PeerConnection pcForAnswer;
                        synchronized (ENGINE_LOCK) {
                            if (!cleanCallId.equals(activeCallId) || peerConnection == null) return;
                            remoteDescriptionSet = true;
                            lastAppliedRemoteSdp = cleanSdp;
                            if (remoteDescriptionAtMs == 0L) {
                                remoteDescriptionAtMs = System.currentTimeMillis();
                                saveAndLogCallTiming();
                            }
                            flushRemoteIceCandidatesLocked();
                            pcForAnswer = peerConnection;
                        }

                        MediaConstraints answerConstraints = new MediaConstraints();
                        answerConstraints.mandatory.add(
                            new MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true")
                        );
                        answerConstraints.mandatory.add(
                            new MediaConstraints.KeyValuePair("OfferToReceiveVideo", isVideo ? "true" : "false")
                        );
                        pcForAnswer.createAnswer(new SdpObserver() {
                            @Override
                            public void onCreateSuccess(SessionDescription sdp) {
                                getEngineHandler().post(() -> {
                                    final PeerConnection pcForSetLocal;
                                    synchronized (ENGINE_LOCK) {
                                        if (!cleanCallId.equals(activeCallId) || peerConnection == null) return;
                                        if (sdp == null || sdp.description == null || sdp.description.trim().isEmpty()) {
                                            return;
                                        }
                                        pcForSetLocal = peerConnection;
                                    }
                                    final String rawCrlf = ensureSdpTrailingCrlf(sdp.description);
                                    final String tuned = optimizeSdpForSpeech(rawCrlf);
                                    final SessionDescription tunedAnswer =
                                        new SessionDescription(SessionDescription.Type.ANSWER, tuned);
                                    final SessionDescription rawAnswer =
                                        new SessionDescription(SessionDescription.Type.ANSWER, rawCrlf);
                                    setLocalDescriptionWithFallback(
                                        pcForSetLocal,
                                        cleanCallId,
                                        tunedAnswer,
                                        rawAnswer,
                                        "answer",
                                        "answerCreated",
                                        false,
                                        true
                                    );
                                });
                            }

                            @Override public void onCreateFailure(String s) {}
                            @Override public void onSetSuccess() {}
                            @Override public void onSetFailure(String s) {}
                        }, answerConstraints);
                    });
                }

                @Override public void onSetFailure(String s) {}
                @Override public void onCreateSuccess(SessionDescription d) {}
                @Override public void onCreateFailure(String s) {}
            }, offer);
        });
    }

    static void triggerIceRestart(String callId) {
        final String cleanCallId = callId != null ? callId.trim() : "";
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                String targetId = !cleanCallId.isEmpty() ? cleanCallId : activeCallId;
                if (targetId == null || targetId.isEmpty() || !targetId.equals(activeCallId)) {
                    return;
                }
                triggerIceRestartLocked(targetId);
            }
        });
    }

    private static void triggerIceRestartLocked(final String expectedCallId) {
        if (peerConnection == null || expectedCallId == null || !expectedCallId.equals(activeCallId)) {
            return;
        }
        if (currentState == State.IDLE || currentState == State.ENDED || iceRestartAttempted) {
            return;
        }
        iceRestartAttempted = true;
        iceRestartTriggeredAtMs = SystemClock.elapsedRealtime();
        breadcrumb("ice_restart");

        JSObject reconnectingEv = new JSObject();
        reconnectingEv.put("type", "connectionState");
        reconnectingEv.put("callId", expectedCallId);
        reconnectingEv.put("rtcState", "reconnecting");
        emitEvent(reconnectingEv);

        if (!"caller".equals(activeRole)) {
            return;
        }
        final PeerConnection pcForRestart = peerConnection;
        final boolean isVideo = activeIsVideo;
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                if (!expectedCallId.equals(activeCallId) || peerConnection != pcForRestart) return;
                if (currentState == State.IDLE || currentState == State.ENDED) return;
            }
            MediaConstraints restartConstraints = new MediaConstraints();
            restartConstraints.mandatory.add(new MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"));
            restartConstraints.mandatory.add(new MediaConstraints.KeyValuePair("OfferToReceiveVideo", isVideo ? "true" : "false"));
            restartConstraints.mandatory.add(new MediaConstraints.KeyValuePair("IceRestart", "true"));
            pcForRestart.createOffer(new SdpObserver() {
                @Override
                public void onCreateSuccess(SessionDescription sdp) {
                    getEngineHandler().post(() -> {
                        final PeerConnection pcForSetLocal;
                        synchronized (ENGINE_LOCK) {
                            if (!expectedCallId.equals(activeCallId) || peerConnection != pcForRestart) return;
                            if (sdp == null || sdp.description == null || sdp.description.trim().isEmpty()) return;
                            pcForSetLocal = peerConnection;
                        }
                        final String rawCrlf = ensureSdpTrailingCrlf(sdp.description);
                        final String tuned = optimizeSdpForSpeech(rawCrlf);
                        final SessionDescription tunedOffer =
                            new SessionDescription(SessionDescription.Type.OFFER, tuned);
                        final SessionDescription rawOffer =
                            new SessionDescription(SessionDescription.Type.OFFER, rawCrlf);
                        setLocalDescriptionWithFallback(
                            pcForSetLocal,
                            expectedCallId,
                            tunedOffer,
                            rawOffer,
                            "offer",
                            "offerCreated",
                            false,
                            true
                        );
                    });
                }

                @Override public void onCreateFailure(String s) {}
                @Override public void onSetSuccess() {}
                @Override public void onSetFailure(String s) {}
            }, restartConstraints);
        });
    }

    private static void setLocalDescriptionWithFallback(
        PeerConnection pc,
        String expectedCallId,
        SessionDescription primaryDesc,
        SessionDescription rawFallbackDesc,
        String roleLabel,
        String eventType,
        boolean assertRouteOnSuccess,
        boolean isRestart
    ) {
        if (pc == null || primaryDesc == null) return;
        final long setLocalStartMs = SystemClock.elapsedRealtime();
        breadcrumb("set_local_start");
        pc.setLocalDescription(new SdpObserver() {
            @Override
            public void onSetSuccess() {
                final long elapsedMs = Math.max(0L, SystemClock.elapsedRealtime() - setLocalStartMs);
                getEngineHandler().post(() -> {
                    if (!expectedCallId.equals(activeCallId)) return;
                    recordSetLocalDoneBreadcrumb(roleLabel, elapsedMs);
                    if (assertRouteOnSuccess) {
                        schedulePostConnectRouteAssertion();
                    }
                    JSObject ev = new JSObject();
                    ev.put("type", eventType);
                    ev.put("callId", expectedCallId);
                    ev.put("sdpType", roleLabel);
                    ev.put("sdp", primaryDesc.description);
                    ev.put("isRestart", isRestart);
                    emitEvent(ev);
                });
            }

            @Override
            public void onSetFailure(String err) {
                final boolean canRetryRaw =
                    rawFallbackDesc != null
                        && rawFallbackDesc.description != null
                        && !rawFallbackDesc.description.equals(primaryDesc.description);
                if (canRetryRaw) {
                    Log.w(TAG, "Primary tuned setLocalDescription failed (" + err + "), retrying unmodified SDP");
                    breadcrumb("set_local_retry_raw");
                    pc.setLocalDescription(new SdpObserver() {
                        @Override
                        public void onSetSuccess() {
                            final long elapsedMs = Math.max(0L, SystemClock.elapsedRealtime() - setLocalStartMs);
                            getEngineHandler().post(() -> {
                                if (!expectedCallId.equals(activeCallId)) return;
                                recordSetLocalDoneBreadcrumb(roleLabel + "_raw", elapsedMs);
                                if (assertRouteOnSuccess) {
                                    schedulePostConnectRouteAssertion();
                                }
                                JSObject ev = new JSObject();
                                ev.put("type", eventType);
                                ev.put("callId", expectedCallId);
                                ev.put("sdpType", roleLabel);
                                ev.put("sdp", rawFallbackDesc.description);
                                ev.put("isRestart", isRestart);
                                emitEvent(ev);
                            });
                        }

                        @Override
                        public void onSetFailure(String rawErr) {
                            final long elapsedMs = Math.max(0L, SystemClock.elapsedRealtime() - setLocalStartMs);
                            getEngineHandler().post(() -> {
                                synchronized (ENGINE_LOCK) {
                                    if (expectedCallId.equals(activeCallId)) {
                                        breadcrumb("set_local_fail_" + elapsedMs + "ms");
                                        failAndCleanupLocked("set_local_failed", rawErr);
                                    }
                                }
                            });
                        }

                        @Override public void onCreateSuccess(SessionDescription d) {}
                        @Override public void onCreateFailure(String s) {}
                    }, rawFallbackDesc);
                    return;
                }
                final long elapsedMs = Math.max(0L, SystemClock.elapsedRealtime() - setLocalStartMs);
                getEngineHandler().post(() -> {
                    synchronized (ENGINE_LOCK) {
                        if (expectedCallId.equals(activeCallId)) {
                            breadcrumb("set_local_fail_" + elapsedMs + "ms");
                            failAndCleanupLocked("set_local_failed", err);
                        }
                    }
                });
            }

            @Override public void onCreateSuccess(SessionDescription d) {}
            @Override public void onCreateFailure(String s) {}
        }, primaryDesc);
    }

    private static void recordSetLocalDoneBreadcrumb(String role, long elapsedMs) {
        if (elapsedMs > 1000L) {
            String cause = "v" + (activeIsVideo ? 1 : 0)
                + "_cam" + (hasLocalVideoFrame ? 1 : 0)
                + "_rem" + (remoteDescriptionSet ? 1 : 0);
            breadcrumb("set_local_done_" + elapsedMs + "ms_slow_" + cause);
            Log.w(TAG, "Slow setLocalDescription (" + role + "): " + elapsedMs + "ms (" + cause + ")");
        } else {
            breadcrumb("set_local_done_" + elapsedMs + "ms");
        }
    }

    static void addRemoteIceCandidate(
        String callId,
        String candidateStr,
        String sdpMid,
        int sdpMLineIndex
    ) {
        final String cleanCallId = callId != null ? callId.trim() : "";
        final String cleanCand = candidateStr != null ? candidateStr.trim() : "";
        if (cleanCallId.isEmpty() || cleanCand.isEmpty()) return;

        // Defensive defaults for old-version callers/receivers where sdpMid or sdpMLineIndex may be missing
        final String safeMid = (sdpMid != null && !sdpMid.trim().isEmpty()) ? sdpMid.trim() : "0";
        final int safeLineIndex = sdpMLineIndex >= 0 ? sdpMLineIndex : 0;

        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                if (!cleanCallId.equals(activeCallId)) return;
                if (currentState == State.IDLE || currentState == State.ENDED) return;
                try {
                    IceCandidate ice = new IceCandidate(safeMid, safeLineIndex, cleanCand);
                    if (!remoteDescriptionSet || peerConnection == null) {
                        if (queuedRemoteCandidates.size() < 120) {
                            queuedRemoteCandidates.add(ice);
                        }
                    } else {
                        peerConnection.addIceCandidate(ice);
                    }
                } catch (Throwable t) {
                    Log.w(TAG, "Ignoring malformed ICE candidate from peer", t);
                }
            }
        });
    }

    static void endCall(String callId, String reason) {
        final String targetId = callId != null ? callId.trim() : "";
        final String cleanReason = reason != null ? reason.trim() : "ended";

        SurCallNotificationHelper.stopNativeRingtoneAndVibration();
        getAudioRouteHandler().removeCallbacksAndMessages(AUDIO_ROUTE_TOKEN);

        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                if (!targetId.isEmpty() && !activeCallId.isEmpty() && !targetId.equals(activeCallId)) {
                    // Ignore stale endCall for a previous call
                    return;
                }
                if (targetId.isEmpty()
                    && !activeCallId.isEmpty()
                    && !("user_hangup".equals(cleanReason) || "destroy".equals(cleanReason) || "declined".equals(cleanReason))) {
                    // Ignore empty-callId stale cleanup from WebView so a newly answered lockscreen call isn't wiped
                    Log.w(TAG, "Ignoring empty-callId endCall(" + cleanReason + ") while active=" + activeCallId);
                    return;
                }
                if (currentState == State.IDLE) {
                    return;
                }
                releaseActiveCallResourcesLocked(cleanReason);
            }
        });
    }

    /**
     * Async cleanup helper callable from handleOnDestroy so Main Thread never waits on ENGINE_LOCK.
     */
    static void forceResetOnDestroy() {
        SurCallNotificationHelper.stopNativeRingtoneAndVibration();
        getAudioRouteHandler().removeCallbacksAndMessages(AUDIO_ROUTE_TOKEN);
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                releaseActiveCallResourcesLocked("destroy");
            }
        });
    }

    static void setMicMuted(boolean muted) {
        activeMuted = muted;
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                try {
                    if (localAudioTrack != null) {
                        localAudioTrack.setEnabled(!muted);
                    }
                    if (audioDeviceModule != null) {
                        audioDeviceModule.setMicrophoneMute(muted);
                    }
                } catch (Throwable t) {
                    Log.w(TAG, "setMicMuted failed", t);
                }
            }
        });
    }

    /**
     * Camera on/off ONLY enables/disables the existing VideoTrack (Requirement 7).
     * Never recreates PeerConnection, VideoCapturer, or Factory.
     */
    static void setCameraEnabled(boolean enabled) {
        activeCameraEnabled = enabled;
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                try {
                    if (localVideoTrack != null) {
                        localVideoTrack.setEnabled(enabled);
                    }
                } catch (Throwable t) {
                    Log.w(TAG, "setCameraEnabled failed", t);
                }
            }
            mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
        });
    }

    static void switchCamera() {
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                if (!(videoCapturer instanceof CameraVideoCapturer)) return;
                try {
                    ((CameraVideoCapturer) videoCapturer).switchCamera(
                        new CameraVideoCapturer.CameraSwitchHandler() {
                            @Override
                            public void onCameraSwitchDone(boolean isFrontCamera) {
                                activeFrontCamera = isFrontCamera;
                                emitSimple("cameraSwitched", "isFront", isFrontCamera);
                                mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
                                mainHandler.post(SurCallEngine::syncIncomingActivityPreviewOnUiThread);
                            }

                            @Override
                            public void onCameraSwitchError(String errorDescription) {
                                Log.w(TAG, "switchCamera error: " + errorDescription);
                            }
                        }
                    );
                } catch (Throwable t) {
                    Log.w(TAG, "switchCamera exception", t);
                }
            }
        });
    }

    static void setLowDataMode(boolean lowData) {
        activeLowDataMode = lowData;
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                applyAdaptiveBitrateLimitsLocked();
            }
        });
    }

    // =====================================================================
    // Internal PeerConnection / Media / Capturer Helpers (ENGINE_LOCK held)
    // =====================================================================

    private static boolean createPeerConnectionLocked(JSONArray iceServersJson) {
        if (peerConnection != null) {
            try {
                peerConnection.setAudioRecording(false);
                peerConnection.setAudioPlayout(false);
            } catch (Throwable ignored) {
            }
            try {
                peerConnection.close();
                peerConnection.dispose();
            } catch (Throwable ignored) {
            }
            peerConnection = null;
        }
        if (peerConnectionFactory == null) return false;

        breadcrumb("pc_create");
        List<PeerConnection.IceServer> iceServers = parseIceServers(iceServersJson);
        PeerConnection.RTCConfiguration rtcConfig = new PeerConnection.RTCConfiguration(iceServers);
        rtcConfig.bundlePolicy = PeerConnection.BundlePolicy.MAXBUNDLE;
        rtcConfig.rtcpMuxPolicy = PeerConnection.RtcpMuxPolicy.REQUIRE;
        rtcConfig.sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN;
        rtcConfig.iceCandidatePoolSize = 2;

        final String expectedCallId = activeCallId;
        peerConnection = peerConnectionFactory.createPeerConnection(rtcConfig, new PeerConnection.Observer() {
            @Override
            public void onSignalingChange(PeerConnection.SignalingState newState) {}

            @Override
            public void onIceConnectionChange(PeerConnection.IceConnectionState newState) {
                handleNativeConnectionChange(expectedCallId, newState, null);
            }

            @Override
            public void onConnectionChange(PeerConnection.PeerConnectionState newState) {
                handleNativeConnectionChange(expectedCallId, null, newState);
            }

            @Override
            public void onIceConnectionReceivingChange(boolean receiving) {}

            @Override
            public void onIceGatheringChange(PeerConnection.IceGatheringState newState) {}

            @Override
            public void onIceCandidate(IceCandidate candidate) {
                if (candidate == null || !expectedCallId.equals(activeCallId)) return;
                JSObject ev = new JSObject();
                ev.put("type", "iceCandidate");
                ev.put("callId", expectedCallId);
                ev.put("candidate", candidate.sdp != null ? candidate.sdp : "");
                ev.put("sdpMid", candidate.sdpMid != null ? candidate.sdpMid : "0");
                ev.put("sdpMLineIndex", candidate.sdpMLineIndex);
                emitEvent(ev);
            }

            @Override
            public void onIceCandidatesRemoved(IceCandidate[] candidates) {}

            @Override
            public void onAddStream(MediaStream stream) {
                if (!expectedCallId.equals(activeCallId) || stream == null) return;
                if (stream.videoTracks != null && !stream.videoTracks.isEmpty()) {
                    bindRemoteVideoTrack(expectedCallId, stream.videoTracks.get(0));
                }
            }

            @Override
            public void onRemoveStream(MediaStream stream) {}

            @Override
            public void onDataChannel(DataChannel dataChannel) {}

            @Override
            public void onRenegotiationNeeded() {}

            @Override
            public void onAddTrack(RtpReceiver receiver, MediaStream[] mediaStreams) {
                if (!expectedCallId.equals(activeCallId) || receiver == null) return;
                MediaStreamTrack track = receiver.track();
                if (track instanceof VideoTrack) {
                    bindRemoteVideoTrack(expectedCallId, (VideoTrack) track);
                }
            }

            @Override
            public void onTrack(RtpTransceiver transceiver) {
                if (!expectedCallId.equals(activeCallId) || transceiver == null) return;
                RtpReceiver receiver = transceiver.getReceiver();
                if (receiver != null && receiver.track() instanceof VideoTrack) {
                    bindRemoteVideoTrack(expectedCallId, (VideoTrack) receiver.track());
                }
            }
        });

        return peerConnection != null;
    }

    private static void bindRemoteVideoTrack(String expectedCallId, VideoTrack vt) {
        if (vt == null || !expectedCallId.equals(activeCallId)) return;
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                if (!expectedCallId.equals(activeCallId)) return;
                if (boundProbeTrack != null && boundProbeTrack != vt) {
                    try {
                        boundProbeTrack.removeSink(remoteFrameProbeSink);
                    } catch (Throwable ignored) {
                    }
                    boundProbeTrack = null;
                }
                remoteVideoTrack = vt;
                if (boundProbeTrack != vt) {
                    try {
                        vt.addSink(remoteFrameProbeSink);
                        boundProbeTrack = vt;
                    } catch (Throwable ignored) {
                    }
                }
            }
            mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
        });
    }

    private static void handleNativeConnectionChange(
        String expectedCallId,
        PeerConnection.IceConnectionState iceState,
        PeerConnection.PeerConnectionState pcState
    ) {
        getEngineHandler().post(() -> {
            synchronized (ENGINE_LOCK) {
                if (!expectedCallId.equals(activeCallId)) return;
                if (currentState == State.IDLE || currentState == State.ENDED) return;

                boolean isConnected =
                    iceState == PeerConnection.IceConnectionState.CONNECTED
                        || iceState == PeerConnection.IceConnectionState.COMPLETED
                        || pcState == PeerConnection.PeerConnectionState.CONNECTED;
                boolean isDisconnected =
                    iceState == PeerConnection.IceConnectionState.DISCONNECTED
                        || pcState == PeerConnection.PeerConnectionState.DISCONNECTED;
                boolean isFailed =
                    iceState == PeerConnection.IceConnectionState.FAILED
                        || pcState == PeerConnection.PeerConnectionState.FAILED;

                if (isConnected) {
                    breadcrumb("connected");
                    lastNativeIceConnected = true;
                    lastNativeIceDisconnected = false;
                    iceRestartAttempted = false;
                    iceRestartTriggeredAtMs = 0L;
                    cancelIceWatchdogLocked();
                    try {
                        if (audioDeviceModule != null) {
                            audioDeviceModule.setSpeakerMute(false);
                            if (!localMediaPausedForRingback) {
                                audioDeviceModule.setMicrophoneMute(activeMuted);
                            }
                        }
                        if (!localMediaPausedForRingback && localAudioTrack != null) {
                            localAudioTrack.setEnabled(!activeMuted);
                        }
                    } catch (Throwable ignored) {
                    }
                    if (iceConnectedAtMs == 0L) {
                        iceConnectedAtMs = System.currentTimeMillis();
                        saveAndLogCallTiming();
                    }
                    if (currentState != State.CONNECTED) {
                        transitionStateLocked(State.CONNECTED, "");
                    }
                    SurCallNotificationHelper.watchActiveCallWhenBackgrounded(appContext, expectedCallId);
                    schedulePostConnectRouteAssertion();
                    mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
                } else if (isDisconnected) {
                    lastNativeIceConnected = false;
                    lastNativeIceDisconnected = true;
                    JSObject ev = new JSObject();
                    ev.put("type", "connectionState");
                    ev.put("callId", expectedCallId);
                    ev.put("rtcState", "reconnecting");
                    emitEvent(ev);

                    cancelIceWatchdogLocked();
                    getEngineHandler().postAtTime(
                        () -> {
                            synchronized (ENGINE_LOCK) {
                                if (!expectedCallId.equals(activeCallId) || peerConnection == null) return;
                                if (currentState == State.IDLE || currentState == State.ENDED) return;
                                if (!lastNativeIceDisconnected || lastNativeIceConnected) return;
                                if (!iceRestartAttempted) {
                                    Log.i(TIMING_TAG, "12s disconnected -> single ICE restart (" + expectedCallId + ")");
                                    triggerIceRestartLocked(expectedCallId);
                                    scheduleFinalIceFailureCheckLocked(expectedCallId);
                                } else {
                                    failAndCleanupLocked("ice_disconnect_timeout", "Call connection failed");
                                }
                            }
                        },
                        ICE_WATCHDOG_TOKEN,
                        SystemClock.uptimeMillis() + ICE_DISCONNECT_GRACE_MS
                    );
                } else if (isFailed) {
                    lastNativeIceConnected = false;
                    lastNativeIceDisconnected = true;
                    long sinceRestartMs = iceRestartTriggeredAtMs > 0L
                        ? Math.max(0L, SystemClock.elapsedRealtime() - iceRestartTriggeredAtMs)
                        : 0L;
                    if (!iceRestartAttempted) {
                        Log.i(TIMING_TAG, "ICE failed -> single ICE restart (" + expectedCallId + ")");
                        triggerIceRestartLocked(expectedCallId);
                        scheduleFinalIceFailureCheckLocked(expectedCallId);
                    } else if (sinceRestartMs < 8_000L) {
                        Log.i(TIMING_TAG, "Ignoring paired FAILED during ICE restart grace (" + expectedCallId + ")");
                    } else {
                        JSObject ev = new JSObject();
                        ev.put("type", "connectionState");
                        ev.put("callId", expectedCallId);
                        ev.put("rtcState", "failed");
                        emitEvent(ev);
                        failAndCleanupLocked("ice_failed", "Call connection failed");
                    }
                }
            }
        });
    }

    private static boolean attachLocalTracksLocked(boolean wantVideo, boolean wantAudio) {
        if (peerConnectionFactory == null || peerConnection == null || appContext == null) {
            return false;
        }
        breadcrumb("add_track");
        List<String> streamIds = Collections.singletonList("ARDAMS");

        if (wantAudio) {
            boolean hasMicPerm = ContextCompat.checkSelfPermission(appContext, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
            if (!hasMicPerm) {
                return false;
            }
            if (localAudioSource == null) {
                MediaConstraints audioConstraints = new MediaConstraints();
                // Software audio processing constraints (HW AEC/NS already disabled on JavaAudioDeviceModule)
                audioConstraints.mandatory.add(new MediaConstraints.KeyValuePair("googEchoCancellation", "true"));
                audioConstraints.mandatory.add(new MediaConstraints.KeyValuePair("googAutoGainControl", "true"));
                audioConstraints.mandatory.add(new MediaConstraints.KeyValuePair("googNoiseSuppression", "true"));
                audioConstraints.mandatory.add(new MediaConstraints.KeyValuePair("googHighpassFilter", "true"));
                audioConstraints.mandatory.add(new MediaConstraints.KeyValuePair("googTypingNoiseDetection", "true"));
                localAudioSource = peerConnectionFactory.createAudioSource(audioConstraints);
            }
            if (localAudioTrack == null && localAudioSource != null) {
                localAudioTrack = peerConnectionFactory.createAudioTrack("ARDAMSa0", localAudioSource);
                localAudioTrack.setEnabled(!activeMuted && !localMediaPausedForRingback);
            }
            if (localAudioTrack != null) {
                peerConnection.addTrack(localAudioTrack, streamIds);
            } else {
                return false;
            }
        }

        if (wantVideo) {
            boolean hasCamPerm = ContextCompat.checkSelfPermission(appContext, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED;
            if (!hasCamPerm) {
                emitCameraError("camera_permission_denied", "Camera permission denied");
            } else {
                if (localVideoTrack == null) {
                    startLocalCameraPreviewOnlyLocked();
                }
                if (localVideoTrack != null) {
                    localVideoTrack.setEnabled(activeCameraEnabled);
                    peerConnection.addTrack(localVideoTrack, streamIds);
                } else {
                    // Preserve m=video negotiation in SDP while camera retry brings up video frames
                    try {
                        peerConnection.addTransceiver(MediaStreamTrack.MediaType.MEDIA_TYPE_VIDEO);
                    } catch (Throwable ignored) {
                    }
                }
            }
        }
        mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
        return true;
    }

    private static void startLocalCameraPreviewOnlyLocked() {
        if (!activeIsVideo) return;
        startLocalCameraPreviewInternalLocked(false);
    }

    private static void bindRetriedVideoTrackToPeerConnectionLocked() {
        if (localVideoTrack == null || peerConnection == null) return;
        boolean boundExistingSender = false;
        try {
            for (RtpSender sender : peerConnection.getSenders()) {
                MediaStreamTrack tr = sender.track();
                if (tr != null && "video".equals(tr.kind())) {
                    sender.setTrack(localVideoTrack, false);
                    boundExistingSender = true;
                    break;
                }
            }
            if (!boundExistingSender) {
                for (RtpTransceiver tr : peerConnection.getTransceivers()) {
                    if (tr.getMediaType() == MediaStreamTrack.MediaType.MEDIA_TYPE_VIDEO) {
                        RtpSender sender = tr.getSender();
                        if (sender != null) {
                            sender.setTrack(localVideoTrack, false);
                            boundExistingSender = true;
                            break;
                        }
                    }
                }
            }
            if (!boundExistingSender) {
                peerConnection.addTrack(localVideoTrack, Collections.singletonList("ARDAMS"));
            }
            applyAdaptiveBitrateLimitsLocked();
        } catch (Throwable t) {
            Log.w(TAG, "bindRetriedVideoTrackToPeerConnectionLocked failed", t);
        }
    }

    private static void scheduleCameraRetryLocked(String expectedCallId, String reason) {
        if (!isCallActive() || !activeIsVideo || !activeCameraEnabled || hasLocalVideoFrame) return;
        if (expectedCallId == null || !expectedCallId.equals(activeCallId)) return;
        if (cameraRetryAttempt >= 3) {
            emitCameraError("camera_retry_exhausted", reason);
            return;
        }
        cameraRetryAttempt += 1;
        final int attemptNum = cameraRetryAttempt;
        long delayMs = attemptNum == 1 ? 350L : (attemptNum == 2 ? 700L : 1100L);
        if (appContext != null) {
            SurCrashStore.setCameraDiagnostics(appContext, "retry_" + attemptNum + ": " + reason);
        }
        getEngineHandler().postDelayed(() -> {
            synchronized (ENGINE_LOCK) {
                if (!isCallActive() || !activeIsVideo || !activeCameraEnabled || hasLocalVideoFrame) {
                    return;
                }
                if (!expectedCallId.equals(activeCallId)) return;
                stopLocalCaptureOnlyLocked();
                startLocalCameraPreviewInternalLocked(true);
                if (localVideoTrack != null) {
                    bindRetriedVideoTrackToPeerConnectionLocked();
                }
            }
        }, delayMs);
    }

    private static void startLocalCameraPreviewInternalLocked(boolean forceCamera1) {
        if (!activeIsVideo) return;
        if (peerConnectionFactory == null || rootEglBase == null || appContext == null) return;
        if (localVideoTrack != null) return;
        boolean hasCamPerm = ContextCompat.checkSelfPermission(appContext, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED;
        if (!hasCamPerm) {
            emitCameraError("camera_permission_denied", "Camera permission denied");
            return;
        }

        final boolean tryingCamera2 = !forceCamera1 && Camera2Enumerator.isSupported(appContext);
        final String captureCallId = activeCallId;
        final CameraVideoCapturer.CameraEventsHandler eventsHandler =
            new CameraVideoCapturer.CameraEventsHandler() {
                @Override
                public void onCameraError(String errorDescription) {
                    String msg = (errorDescription != null && !errorDescription.isEmpty())
                        ? errorDescription
                        : "camera_device_error";
                    Log.w(TAG, "Camera error (" + (tryingCamera2 ? "Camera2" : "Camera1") + "): " + msg);
                    emitCameraError(tryingCamera2 ? "camera2_error" : "camera1_error", msg);
                    getEngineHandler().post(() -> {
                        synchronized (ENGINE_LOCK) {
                            if (!isCallActive() || !activeIsVideo || !captureCallId.equals(activeCallId)) {
                                return;
                            }
                            if (hasLocalVideoFrame) return;
                            if (tryingCamera2 && !camera1FallbackAttempted) {
                                camera1FallbackAttempted = true;
                                stopLocalCaptureOnlyLocked();
                                startLocalCameraPreviewInternalLocked(true);
                                if (localVideoTrack != null) {
                                    bindRetriedVideoTrackToPeerConnectionLocked();
                                }
                            } else {
                                scheduleCameraRetryLocked(captureCallId, msg);
                            }
                        }
                    });
                }

                @Override
                public void onCameraDisconnected() {
                    emitCameraError("camera_disconnected", "Camera disconnected");
                }

                @Override
                public void onCameraFreezed(String errorDescription) {
                    Log.w(TAG, "Camera freezed: " + errorDescription);
                    emitCameraError("camera_freezed", errorDescription);
                }

                @Override
                public void onCameraOpening(String cameraName) {}

                @Override
                public void onFirstFrameAvailable() {
                    cameraRetryAttempt = 0;
                    if (appContext != null) {
                        SurCrashStore.setCameraDiagnostics(
                            appContext,
                            "ok_" + (tryingCamera2 ? "cam2" : "cam1") + "_" + (activeFrontCamera ? "front" : "back")
                        );
                    }
                    if (!hasLocalVideoFrame) {
                        hasLocalVideoFrame = true;
                        emitSimple("localVideoState", "hasLocalVideo", true);
                        mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
                        mainHandler.post(SurCallEngine::syncIncomingActivityPreviewOnUiThread);
                    }
                }

                @Override
                public void onCameraClosed() {}
            };

        try {
            CameraCapturerResult cam = createBestCameraCapturer(appContext, activeFrontCamera, forceCamera1, eventsHandler);
            if (cam == null || cam.capturer == null) {
                emitCameraError("no_camera_capturer", "No available camera device");
                scheduleCameraRetryLocked(captureCallId, "no_camera_capturer");
                return;
            }
            videoCapturer = cam.capturer;
            activeFrontCamera = cam.isFront;

            surfaceTextureHelper =
                SurfaceTextureHelper.create("SurCaptureThread", rootEglBase.getEglBaseContext());
            localVideoSource = peerConnectionFactory.createVideoSource(videoCapturer.isScreencast());
            videoCapturer.initialize(surfaceTextureHelper, appContext, localVideoSource.getCapturerObserver());

            int w = activeLowDataMode ? 480 : 640;
            int h = activeLowDataMode ? 360 : 480;
            int fps = activeLowDataMode ? 18 : 24;
            videoCapturer.startCapture(w, h, fps);

            localVideoTrack = peerConnectionFactory.createVideoTrack("ARDAMSv0", localVideoSource);
            localVideoTrack.setEnabled(activeCameraEnabled);
            try {
                localVideoTrack.addSink(localFrameProbeSink);
                boundLocalProbeTrack = localVideoTrack;
            } catch (Throwable ignored) {
            }
            mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
            mainHandler.post(SurCallEngine::syncIncomingActivityPreviewOnUiThread);
            if (tryingCamera2 && !camera1FallbackAttempted) {
                getEngineHandler().removeCallbacksAndMessages(CAMERA_WATCHDOG_TOKEN);
                getEngineHandler().postAtTime(
                    () -> {
                        synchronized (ENGINE_LOCK) {
                            if (!isCallActive() || !activeIsVideo || !activeCameraEnabled || hasLocalVideoFrame) {
                                return;
                            }
                            if (!captureCallId.equals(activeCallId) || camera1FallbackAttempted) return;
                            camera1FallbackAttempted = true;
                            Log.w(TAG, "Camera2 first-frame timeout -> switching to Camera1 (" + captureCallId + ")");
                            if (appContext != null) {
                                SurCrashStore.setCameraDiagnostics(appContext, "cam2_timeout_fallback_cam1");
                            }
                            stopLocalCaptureOnlyLocked();
                            startLocalCameraPreviewInternalLocked(true);
                            if (localVideoTrack != null) {
                                bindRetriedVideoTrackToPeerConnectionLocked();
                            }
                        }
                    },
                    CAMERA_WATCHDOG_TOKEN,
                    SystemClock.uptimeMillis() + 1400L
                );
            }
        } catch (Throwable t) {
            String errMsg = t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName();
            Log.w(TAG, "startLocalCameraPreviewInternalLocked failed (forceCamera1=" + forceCamera1 + ")", t);
            stopLocalCaptureOnlyLocked();
            if (!forceCamera1 && !camera1FallbackAttempted) {
                camera1FallbackAttempted = true;
                startLocalCameraPreviewInternalLocked(true);
            } else {
                emitCameraError(forceCamera1 ? "camera1_start_failed" : "camera2_start_failed", errMsg);
                scheduleCameraRetryLocked(captureCallId, errMsg);
            }
        }
    }

    private static void detachTrackFromSendersLocked(String kind) {
        if (peerConnection == null || kind == null) return;
        try {
            for (RtpSender sender : peerConnection.getSenders()) {
                MediaStreamTrack tr = sender.track();
                if (tr != null && kind.equals(tr.kind())) {
                    sender.setTrack(null, false);
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private static void stopLocalCaptureOnlyLocked() {
        getEngineHandler().removeCallbacksAndMessages(CAMERA_WATCHDOG_TOKEN);
        final VideoTrack prevLocalTrack = localVideoTrack;
        localVideoTrack = null;
        hasLocalVideoFrame = false;

        // Always detach UI renderers from the video track BEFORE disposing native C++ VideoTrack (prevents SIGABRT)
        detachIncomingActivityPreview(null);
        detachAllUiRenderersSync();

        if (boundLocalProbeTrack != null) {
            try {
                boundLocalProbeTrack.removeSink(localFrameProbeSink);
            } catch (Throwable ignored) {
            }
            boundLocalProbeTrack = null;
        }
        detachTrackFromSendersLocked("video");

        if (videoCapturer != null) {
            try {
                videoCapturer.stopCapture();
            } catch (Throwable ignored) {
            }
            try {
                videoCapturer.dispose();
            } catch (Throwable ignored) {
            }
            videoCapturer = null;
        }
        if (prevLocalTrack != null) {
            try {
                prevLocalTrack.setEnabled(false);
                prevLocalTrack.dispose();
            } catch (Throwable ignored) {
            }
        }
        if (localVideoSource != null) {
            try {
                localVideoSource.dispose();
            } catch (Throwable ignored) {
            }
            localVideoSource = null;
        }
        if (surfaceTextureHelper != null) {
            try {
                surfaceTextureHelper.dispose();
            } catch (Throwable ignored) {
            }
            surfaceTextureHelper = null;
        }
    }

    private static void stopAndReleaseVideoCaptureLocked() {
        boolean hadLocal = hasLocalVideoFrame;
        boolean hadRemote = hasRemoteVideoFrame;
        final VideoTrack prevProbe = boundProbeTrack;
        boundProbeTrack = null;
        remoteVideoTrack = null;
        hasRemoteVideoFrame = false;

        // Detach UI sinks cleanly BEFORE disposing probe/local/remote tracks
        detachIncomingActivityPreview(null);
        detachAllUiRenderersSync();

        if (prevProbe != null) {
            try {
                prevProbe.removeSink(remoteFrameProbeSink);
            } catch (Throwable ignored) {
            }
        }

        stopLocalCaptureOnlyLocked();
        if (hadLocal) {
            emitSimple("localVideoState", "hasLocalVideo", false);
        }
        if (hadRemote) {
            emitSimple("remoteVideoState", "hasRemoteVideo", false);
        }
    }

    private static void releaseActiveCallResourcesLocked(String reason) {
        String endedCallId = activeCallId;
        State prevState = currentState;

        if (prevState != State.IDLE) {
            breadcrumb("call_cleanup");
        }
        cancelIceWatchdogLocked();
        getEngineHandler().removeCallbacksAndMessages(CAMERA_WATCHDOG_TOKEN);
        dialToneRequested = false;
        SurCallNotificationHelper.stopNativeRingtoneAndVibration();
        getAudioRouteHandler().removeCallbacksAndMessages(AUDIO_ROUTE_TOKEN);

        if (prevState != State.IDLE && endedReceivedAtMs == 0L && !endedCallId.isEmpty()) {
            endedReceivedAtMs = System.currentTimeMillis();
            saveAndLogCallTiming();
        }

        if (prevState != State.IDLE && prevState != State.ENDED) {
            currentState = State.ENDED;
            emitStateChanged(endedCallId, State.ENDED, reason);
        }

        // Prevent queued UI sink attachments before synchronously detaching all SurfaceViewRenderers
        overlayVisible = false;
        overlayMinimized = false;
        overlaySwapped = false;
        cameraRetryAttempt = 0;

        // Stop AudioRecord / AudioTrack recording & playout cleanly BEFORE disposing PeerConnection & audio tracks
        if (peerConnection != null) {
            try {
                peerConnection.setAudioRecording(false);
                peerConnection.setAudioPlayout(false);
            } catch (Throwable ignored) {
            }
        }

        // Release UI renderers + video capturer + video track/source (sinks already removed synchronously)
        stopAndReleaseVideoCaptureLocked();

        detachTrackFromSendersLocked("audio");
        if (localAudioTrack != null) {
            try {
                localAudioTrack.setEnabled(false);
                localAudioTrack.dispose();
            } catch (Throwable ignored) {
            }
            localAudioTrack = null;
        }
        if (localAudioSource != null) {
            try {
                localAudioSource.dispose();
            } catch (Throwable ignored) {
            }
            localAudioSource = null;
        }
        if (peerConnection != null) {
            try {
                peerConnection.close();
            } catch (Throwable ignored) {
            }
            try {
                peerConnection.dispose();
            } catch (Throwable ignored) {
            }
            peerConnection = null;
        }

        queuedRemoteCandidates.clear();
        remoteDescriptionSet = false;
        lastAppliedRemoteSdp = "";
        iceRestartAttempted = false;
        iceRestartTriggeredAtMs = 0L;
        lastNativeIceConnected = false;
        lastNativeIceDisconnected = false;
        localMediaPausedForRingback = false;
        activeIsVideo = false;
        activeMuted = false;
        activeCameraEnabled = true;

        // Release AudioFocus & restore MODE_NORMAL synchronously before returning to IDLE
        disengageAudioFocusAndModeSync(appContext);

        // Keep PeerConnectionFactory, EglBase, and JavaAudioDeviceModule alive for reuse!
        if (audioDeviceModule != null) {
            try {
                audioDeviceModule.setMicrophoneMute(false);
                audioDeviceModule.setSpeakerMute(false);
            } catch (Throwable ignored) {
            }
        }

        activeCallId = "";
        activeRole = "";
        currentState = State.IDLE;
        emitStateChanged("", State.IDLE, reason);
    }

    private static void failAndCleanupLocked(String code, String message) {
        String cid = activeCallId;
        emitError(cid, code, message);
        String endReason = "Call connection failed".equals(message) ? message : code;
        releaseActiveCallResourcesLocked(endReason);
    }

    private static void flushRemoteIceCandidatesLocked() {
        if (peerConnection == null || !remoteDescriptionSet || queuedRemoteCandidates.isEmpty()) return;
        for (IceCandidate cand : queuedRemoteCandidates) {
            try {
                peerConnection.addIceCandidate(cand);
            } catch (Throwable t) {
                Log.w(TAG, "Deferred ICE candidate failed", t);
            }
        }
        queuedRemoteCandidates.clear();
    }

    private static void applyAdaptiveBitrateLimitsLocked() {
        if (peerConnection == null) return;
        try {
            int maxAudioBitrate = activeLowDataMode ? 20_000 : 32_000;
            int maxVideoBitrate = activeLowDataMode ? 350_000 : 900_000;
            int maxVideoFps = activeLowDataMode ? 18 : 24;
            for (RtpSender sender : peerConnection.getSenders()) {
                MediaStreamTrack tr = sender.track();
                if (tr == null) continue;
                RtpParameters params = sender.getParameters();
                if (params == null || params.encodings == null || params.encodings.isEmpty()) continue;
                boolean changed = false;
                for (RtpParameters.Encoding enc : params.encodings) {
                    if ("audio".equals(tr.kind())) {
                        enc.maxBitrateBps = maxAudioBitrate;
                        changed = true;
                    } else if ("video".equals(tr.kind())) {
                        enc.maxBitrateBps = maxVideoBitrate;
                        enc.maxFramerate = maxVideoFps;
                        changed = true;
                    }
                }
                if (changed) {
                    sender.setParameters(params);
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private static List<PeerConnection.IceServer> parseIceServers(JSONArray iceServersJson) {
        List<PeerConnection.IceServer> out = new ArrayList<>();
        if (iceServersJson != null) {
            for (int i = 0; i < iceServersJson.length(); i++) {
                try {
                    JSONObject item = iceServersJson.optJSONObject(i);
                    if (item == null) continue;
                    List<String> urls = new ArrayList<>();
                    JSONArray urlArr = item.optJSONArray("urls");
                    if (urlArr != null) {
                        for (int j = 0; j < urlArr.length(); j++) {
                            String u = urlArr.optString(j, "").trim();
                            if (!u.isEmpty()) urls.add(u);
                        }
                    } else {
                        String single = item.optString("urls", "").trim();
                        if (!single.isEmpty()) urls.add(single);
                    }
                    if (urls.isEmpty()) continue;
                    PeerConnection.IceServer.Builder b = PeerConnection.IceServer.builder(urls);
                    String user = item.optString("username", "").trim();
                    String cred = item.optString("credential", "").trim();
                    if (!user.isEmpty()) b.setUsername(user);
                    if (!cred.isEmpty()) b.setPassword(cred);
                    out.add(b.createIceServer());
                } catch (Throwable ignored) {
                }
            }
        }
        if (out.isEmpty()) {
            out.add(PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer());
            out.add(PeerConnection.IceServer.builder("stun:stun1.l.google.com:19302").createIceServer());
            out.add(PeerConnection.IceServer.builder("stun:stun.cloudflare.com:3478").createIceServer());
        }
        return out;
    }

    private static final class CameraCapturerResult {
        final VideoCapturer capturer;
        final boolean isFront;

        CameraCapturerResult(VideoCapturer capturer, boolean isFront) {
            this.capturer = capturer;
            this.isFront = isFront;
        }
    }

    private static CameraCapturerResult createBestCameraCapturer(
        Context ctx,
        boolean preferFront,
        boolean forceCamera1,
        CameraVideoCapturer.CameraEventsHandler eventsHandler
    ) {
        CameraEnumerator enumerator = (!forceCamera1 && Camera2Enumerator.isSupported(ctx))
            ? new Camera2Enumerator(ctx)
            : new Camera1Enumerator(true);

        String[] names = enumerator.getDeviceNames();
        if (names == null || names.length == 0) {
            if (enumerator instanceof Camera2Enumerator) {
                enumerator = new Camera1Enumerator(true);
                names = enumerator.getDeviceNames();
            }
            if (names == null || names.length == 0) return null;
        }

        for (String name : names) {
            boolean front = enumerator.isFrontFacing(name);
            if (preferFront ? front : !front) {
                VideoCapturer c = enumerator.createCapturer(name, eventsHandler);
                if (c != null) return new CameraCapturerResult(c, front);
            }
        }
        for (String name : names) {
            VideoCapturer c = enumerator.createCapturer(name, eventsHandler);
            if (c != null) return new CameraCapturerResult(c, enumerator.isFrontFacing(name));
        }
        return null;
    }

    private static String ensureSdpTrailingCrlf(String sdp) {
        if (sdp == null) return "";
        String norm = sdp.replace("\r\n", "\n").replace("\r", "\n");
        while (norm.endsWith("\n")) {
            norm = norm.substring(0, norm.length() - 1);
        }
        if (norm.isEmpty()) return "";
        return norm.replace("\n", "\r\n") + "\r\n";
    }

    private static String optimizeSdpForSpeech(String sdp) {
        String safe = ensureSdpTrailingCrlf(sdp);
        if (safe.isEmpty()) return "";
        try {
            String[] lines = safe.split("\r\n", -1);
            String opusPayload = null;
            for (String line : lines) {
                if (line.startsWith("a=rtpmap:") && line.toLowerCase(Locale.US).contains("opus/48000")) {
                    String rest = line.substring("a=rtpmap:".length()).trim();
                    int spIdx = rest.indexOf(' ');
                    if (spIdx > 0) {
                        opusPayload = rest.substring(0, spIdx);
                        break;
                    }
                }
            }
            if (opusPayload == null) return safe;
            String prefix = "a=fmtp:" + opusPayload + " ";
            StringBuilder out = new StringBuilder();
            for (String rawLine : lines) {
                if (rawLine == null || rawLine.isEmpty()) continue;
                String line = rawLine;
                if (line.startsWith(prefix)) {
                    String params = line.substring(prefix.length()).trim();
                    if (!params.contains("useinbandfec=")) params = params.isEmpty() ? "useinbandfec=1" : params + ";useinbandfec=1";
                    if (!params.contains("usedtx=")) params = params + ";usedtx=1";
                    line = prefix + params;
                }
                out.append(line).append("\r\n");
            }
            return out.length() > 0 ? out.toString() : safe;
        } catch (Throwable ignored) {
            return safe;
        }
    }

    // =====================================================================
    // Audio Focus & AudioManager Routing ONLY (Never recreates PC/Factory/ADM)
    // =====================================================================

    private static void requestCallAudioFocus(AudioManager am) {
        if (am == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (callAudioFocusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build();
                    callAudioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                        .setAudioAttributes(attrs)
                        .setAcceptsDelayedFocusGain(false)
                        .setWillPauseWhenDucked(false)
                        .setOnAudioFocusChangeListener(legacyFocusListener)
                        .build();
                }
                am.requestAudioFocus(callAudioFocusRequest);
            } else {
                am.requestAudioFocus(
                    legacyFocusListener,
                    AudioManager.STREAM_VOICE_CALL,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                );
            }
        } catch (Throwable ignored) {
        }
    }

    private static void abandonCallAudioFocus(AudioManager am) {
        if (am == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (callAudioFocusRequest != null) {
                    am.abandonAudioFocusRequest(callAudioFocusRequest);
                    callAudioFocusRequest = null;
                }
            } else {
                am.abandonAudioFocus(legacyFocusListener);
            }
        } catch (Throwable ignored) {
        }
    }

    private static boolean ensureInCommunicationModeSync(AudioManager am) {
        if (am == null) return false;
        try {
            if (am.getMode() == AudioManager.MODE_IN_COMMUNICATION) {
                return true;
            }
            am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            for (int i = 0; i < 4; i++) {
                try {
                    Thread.sleep(45L);
                } catch (InterruptedException ignored) {
                    Thread.currentThread().interrupt();
                    break;
                }
                if (am.getMode() == AudioManager.MODE_IN_COMMUNICATION) {
                    return true;
                }
                am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            }
            return am.getMode() == AudioManager.MODE_IN_COMMUNICATION;
        } catch (Throwable t) {
            Log.w(TAG, "ensureInCommunicationModeSync failed", t);
            return false;
        }
    }

    private static String audioModeLabel(int mode) {
        switch (mode) {
            case AudioManager.MODE_IN_COMMUNICATION:
                return "IN_COMM";
            case AudioManager.MODE_IN_CALL:
                return "IN_CALL";
            case AudioManager.MODE_RINGTONE:
                return "RINGTONE";
            case AudioManager.MODE_NORMAL:
                return "NORMAL";
            default:
                return "MODE_" + mode;
        }
    }

    private static String deviceTypeLabel(int type) {
        switch (type) {
            case AudioDeviceInfo.TYPE_BUILTIN_EARPIECE:
                return "BUILTIN_EARPIECE";
            case AudioDeviceInfo.TYPE_BUILTIN_SPEAKER:
                return "BUILTIN_SPEAKER";
            case AudioDeviceInfo.TYPE_WIRED_HEADSET:
                return "WIRED_HEADSET";
            case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:
                return "WIRED_HEADPHONES";
            case AudioDeviceInfo.TYPE_USB_HEADSET:
                return "USB_HEADSET";
            case AudioDeviceInfo.TYPE_BLUETOOTH_SCO:
                return "BLUETOOTH_SCO";
            case AudioDeviceInfo.TYPE_BLE_HEADSET:
                return "BLE_HEADSET";
            case AudioDeviceInfo.TYPE_HEARING_AID:
                return "HEARING_AID";
            default:
                return "DEV_" + type;
        }
    }

    private static boolean hasDeviceType(List<AudioDeviceInfo> devices, int targetType) {
        if (devices == null) return false;
        for (AudioDeviceInfo dev : devices) {
            if (dev != null && dev.getType() == targetType) return true;
        }
        return false;
    }

    private static String describeAvailableDevices(List<AudioDeviceInfo> devices) {
        if (devices == null || devices.isEmpty()) return "none";
        StringBuilder sb = new StringBuilder();
        for (AudioDeviceInfo dev : devices) {
            if (dev == null) continue;
            if (sb.length() > 0) sb.append(",");
            sb.append(deviceTypeLabel(dev.getType())).append("(").append(dev.getId()).append(")");
        }
        return sb.length() > 0 ? sb.toString() : "none";
    }

    @SuppressWarnings("deprecation")
    private static String detectActualRoute(AudioManager am) {
        if (am == null) return "none";
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AudioDeviceInfo current = am.getCommunicationDevice();
                if (current == null) {
                    // Never mask actual=none as earpiece on Android 12/13+
                    return "none";
                }
                int t = current.getType();
                if (t == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                    return "speaker";
                }
                if (isBluetoothDeviceType(t)) {
                    return "bluetooth";
                }
                if (t == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
                    || t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                    || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                    || t == AudioDeviceInfo.TYPE_USB_HEADSET) {
                    // On MediaTek/TECNO Android 13, AudioFlinger can report earpiece while speakerphone flag stays true
                    if (am.isSpeakerphoneOn()) {
                        return "speaker";
                    }
                    return "earpiece";
                }
                return "none";
            }
            if (am.isSpeakerphoneOn()) return "speaker";
            if (am.isBluetoothScoOn()) return "bluetooth";
            return "earpiece";
        } catch (Throwable ignored) {
            return "none";
        }
    }

    @SuppressWarnings("deprecation")
    private static String describeActualDevice(AudioManager am) {
        if (am == null) return "none";
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AudioDeviceInfo dev = am.getCommunicationDevice();
                if (dev != null) {
                    return deviceTypeLabel(dev.getType()) + "(" + dev.getId() + ")";
                }
                return "none";
            }
            return am.isSpeakerphoneOn()
                ? "LEGACY_SPEAKER"
                : (am.isBluetoothScoOn() ? "LEGACY_BT_SCO" : "LEGACY_EARPIECE");
        } catch (Throwable ignored) {
            return "unknown";
        }
    }

    private static void emitAudioRouteEvent(RouteResult rr) {
        if (rr == null) return;
        JSObject ev = new JSObject();
        ev.put("type", "audioRouteChanged");
        ev.put("callId", activeCallId);
        ev.put("ok", rr.ok);
        ev.put("mode", rr.appliedMode);
        ev.put("rolledBack", rr.rolledBack);
        ev.put("requestedRoute", rr.requestedRoute);
        ev.put("actualDevice", rr.actualDevice);
        ev.put("audioMode", rr.audioMode);
        ev.put("speakerphoneOn", rr.speakerphoneOn);
        ev.put("setCommOk", rr.setCommOk);
        ev.put("usedFallback", rr.usedFallback);
        ev.put("hasBuiltinEarpiece", rr.hasBuiltinEarpiece);
        ev.put("availDevices", rr.availDevices);
        ev.put("routeDiag", rr.routeDiag);
        if (!rr.error.isEmpty()) {
            ev.put("error", rr.error);
        }
        emitEvent(ev);
    }

    private static boolean routeNeedsReassertion(AudioManager am, String target) {
        if (am == null) return false;
        if (am.getMode() != AudioManager.MODE_IN_COMMUNICATION) return true;
        String actual = detectActualRoute(am);
        if ("speaker".equals(target) && am.isSpeakerphoneOn() && !"bluetooth".equals(actual)) {
            // Avoid clearing communication device mid-call when speakerphone is already on (MediaTek/Android 13 HAL quirk)
            return false;
        }
        if ("none".equals(actual) || !target.equals(actual)) return true;
        if ("earpiece".equals(target) && am.isSpeakerphoneOn()) return true;
        if ("speaker".equals(target) && !am.isSpeakerphoneOn()) return true;
        return false;
    }

    private static void schedulePostConnectRouteAssertion() {
        final Context ctx = appContext;
        final String expectedCallId = activeCallId;
        if (ctx == null || expectedCallId == null || expectedCallId.isEmpty()) return;

        getAudioRouteHandler().removeCallbacksAndMessages(AUDIO_ROUTE_TOKEN);
        final long[] delaysMs = new long[] { 250L, 800L };
        for (final long delay : delaysMs) {
            getAudioRouteHandler().postAtTime(
                () -> {
                    synchronized (AUDIO_ROUTE_LOCK) {
                        if (!isCallActive() || !audioMediaActive) return;
                        if (!expectedCallId.equals(activeCallId)) return;
                        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                        if (am == null) return;
                        String target = normalizeAudioRoute(desiredAudioRoute);
                        if (routeNeedsReassertion(am, target)) {
                            breadcrumb("route_reassert_" + target);
                            RouteResult rr = applyCommunicationRoute(ctx, am, target);
                            lastConfirmedRoute = rr.appliedMode;
                            emitAudioRouteEvent(rr);
                        }
                    }
                },
                AUDIO_ROUTE_TOKEN,
                SystemClock.uptimeMillis() + delay
            );
        }
    }

    private static void engageAudioFocusAndModeAwait(final Context ctx, final boolean isVideo, long timeoutMs) {
        if (ctx == null) return;
        final CountDownLatch latch = new CountDownLatch(1);
        getAudioRouteHandler().postAtTime(
            () -> {
                try {
                    engageAudioFocusAndModeSync(ctx, isVideo);
                } finally {
                    latch.countDown();
                }
            },
            AUDIO_ROUTE_TOKEN,
            SystemClock.uptimeMillis()
        );
        try {
            latch.await(Math.max(50L, timeoutMs), TimeUnit.MILLISECONDS);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
    }

    private static void engageAudioFocusAndModeSync(Context ctx, boolean isVideo) {
        if (ctx == null) return;
        synchronized (AUDIO_ROUTE_LOCK) {
            try {
                AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                if (am == null) return;
                boolean wasAlreadyActive = audioMediaActive;
                audioMediaActive = true;
                try {
                    am.setMicrophoneMute(false);
                } catch (Throwable ignored) {
                }

                // Strict ordering: Focus + MODE_IN_COMMUNICATION first, THEN enumerate & bind device
                requestCallAudioFocus(am);
                ensureInCommunicationModeSync(am);

                String target = normalizeAudioRoute(desiredAudioRoute);
                if (!audioInitialRoutePicked) {
                    audioInitialRoutePicked = true;
                    if ("earpiece".equals(target) && !isVideo && isBluetoothAudioAvailableOrActive(ctx, am)) {
                        target = "bluetooth";
                        desiredAudioRoute = "bluetooth";
                    }
                }

                if (wasAlreadyActive && !routeNeedsReassertion(am, target)) {
                    return;
                }

                RouteResult rr = applyCommunicationRoute(ctx, am, target);
                lastConfirmedRoute = rr.appliedMode;
                emitAudioRouteEvent(rr);
            } catch (Throwable t) {
                Log.w(TAG, "engageAudioFocusAndModeSync failed", t);
            }
        }
    }

    static void startOutgoingDialToneWhenReady(Context ctx) {
        final Context safeCtx = ctx != null ? ctx.getApplicationContext() : appContext;
        if (safeCtx == null) return;
        dialToneRequested = true;
        getAudioRouteHandler().postAtTime(
            () -> {
                boolean validRingState =
                    isCallActive()
                        && (currentState == State.OUTGOING
                            || (currentState == State.CONNECTING
                                && "caller".equals(activeRole)
                                && localMediaPausedForRingback));
                if (!dialToneRequested || !validRingState) {
                    return;
                }
                if (!audioMediaActive) {
                    engageAudioFocusAndModeSync(safeCtx, activeIsVideo);
                }
                if (dialToneRequested
                    && isCallActive()
                    && (currentState == State.OUTGOING || localMediaPausedForRingback)
                    && !SurCallNotificationHelper.isDialTonePlaying()) {
                    SurCallNotificationHelper.startNativeOutgoingDialTone(safeCtx);
                    schedulePostConnectRouteAssertion();
                }
            },
            AUDIO_ROUTE_TOKEN,
            SystemClock.uptimeMillis()
        );
    }

    static void stopOutgoingDialTone() {
        dialToneRequested = false;
        getAudioRouteHandler().removeCallbacksAndMessages(AUDIO_ROUTE_TOKEN);
        SurCallNotificationHelper.stopNativeRingtoneAndVibration();
    }

    @SuppressWarnings("deprecation")
    private static void disengageAudioFocusAndModeSync(Context ctx) {
        synchronized (AUDIO_ROUTE_LOCK) {
            audioMediaActive = false;
            audioInitialRoutePicked = false;
            lastConfirmedRoute = "earpiece";
            desiredAudioRoute = "earpiece";
            lastRequestedRoute = "earpiece";
            lastActualDevice = "none";
            if (ctx == null) return;
            try {
                AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                if (am == null) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    try {
                        if (am.getCommunicationDevice() != null) {
                            am.clearCommunicationDevice();
                        }
                    } catch (Throwable ignored) {
                    }
                }
                try {
                    if (am.isBluetoothScoOn()) {
                        am.stopBluetoothSco();
                        am.setBluetoothScoOn(false);
                    }
                } catch (Throwable ignored) {
                }
                try {
                    if (am.isSpeakerphoneOn()) {
                        am.setSpeakerphoneOn(false);
                    }
                } catch (Throwable ignored) {
                }
                if (am.getMode() != AudioManager.MODE_NORMAL) {
                    am.setMode(AudioManager.MODE_NORMAL);
                }
                abandonCallAudioFocus(am);
            } catch (Throwable t) {
                Log.w(TAG, "disengageAudioFocusAndModeSync failed", t);
            }
        }
    }

    static final class RouteResult {
        final boolean ok;
        final String appliedMode;
        final boolean rolledBack;
        final String error;
        final String requestedRoute;
        final String actualDevice;
        final String audioMode;
        final boolean speakerphoneOn;
        final boolean setCommOk;
        final boolean usedFallback;
        final boolean hasBuiltinEarpiece;
        final String availDevices;
        final String routeDiag;

        RouteResult(
            boolean ok,
            String appliedMode,
            boolean rolledBack,
            String error,
            String requestedRoute,
            String actualDevice,
            String audioMode,
            boolean speakerphoneOn,
            boolean setCommOk,
            boolean usedFallback,
            boolean hasBuiltinEarpiece,
            String availDevices,
            String routeDiag
        ) {
            this.ok = ok;
            this.appliedMode = appliedMode;
            this.rolledBack = rolledBack;
            this.error = error != null ? error : "";
            this.requestedRoute = requestedRoute != null ? requestedRoute : "";
            this.actualDevice = actualDevice != null ? actualDevice : "";
            this.audioMode = audioMode != null ? audioMode : "";
            this.speakerphoneOn = speakerphoneOn;
            this.setCommOk = setCommOk;
            this.usedFallback = usedFallback;
            this.hasBuiltinEarpiece = hasBuiltinEarpiece;
            this.availDevices = availDevices != null ? availDevices : "";
            this.routeDiag = routeDiag != null ? routeDiag : "";
        }
    }

    interface RouteCallback {
        void onComplete(RouteResult result);
    }

    static void setAudioOutputModeAsync(Context ctx, String rawMode, RouteCallback callback) {
        final String normalized = normalizeAudioRoute(rawMode);
        if (ctx == null) {
            if (callback != null) {
                callback.onComplete(
                    new RouteResult(false, lastConfirmedRoute, true, "context_null", normalized, lastActualDevice, "", false, false, false, false, "", lastRouteDiagnosticSummary)
                );
            }
            return;
        }
        final Context safeCtx = ctx.getApplicationContext();

        if (!isCallActive()) {
            desiredAudioRoute = normalized;
            lastRequestedRoute = normalized;
            if (callback != null) {
                callback.onComplete(
                    new RouteResult(false, "none", true, "call_not_active", normalized, lastActualDevice, "", false, false, false, false, "", lastRouteDiagnosticSummary)
                );
            }
            return;
        }

        final long nowMs = SystemClock.elapsedRealtime();
        if (nowMs - lastRouteSwitchAtMs < ROUTE_DEBOUNCE_MS) {
            if (callback != null) {
                callback.onComplete(
                    new RouteResult(true, lastConfirmedRoute, false, "", normalized, lastActualDevice, "", false, false, false, false, "", lastRouteDiagnosticSummary)
                );
            }
            return;
        }
        lastRouteSwitchAtMs = nowMs;
        desiredAudioRoute = normalized;

        // Record speaker_toggle + directional on/off breadcrumbs around AudioManager routing ONLY
        breadcrumb("speaker_toggle");
        final boolean turningSpeakerOn = "speaker".equals(normalized);
        getAudioRouteHandler().removeCallbacksAndMessages(AUDIO_ROUTE_TOKEN);
        getAudioRouteHandler().post(() -> {
            RouteResult rr;
            try {
                synchronized (AUDIO_ROUTE_LOCK) {
                    AudioManager am = (AudioManager) safeCtx.getSystemService(Context.AUDIO_SERVICE);
                    if (am == null || !isCallActive()) {
                        rr = new RouteResult(false, lastConfirmedRoute, true, "call_not_active", normalized, lastActualDevice, "", false, false, false, false, "", lastRouteDiagnosticSummary);
                    } else {
                        audioMediaActive = true;
                        breadcrumb(turningSpeakerOn ? "speaker_on_start" : "speaker_off_start");
                        rr = applyCommunicationRoute(safeCtx, am, normalized);
                        lastConfirmedRoute = rr.appliedMode;
                        // Keep desiredAudioRoute = normalized when route fails (e.g. actual=none) so post-connect assertion keeps trying
                        if (rr.ok) {
                            desiredAudioRoute = rr.appliedMode;
                            breadcrumb(turningSpeakerOn ? "speaker_on_done" : "speaker_off_done");
                        }
                        emitAudioRouteEvent(rr);
                    }
                }
            } catch (Throwable t) {
                Log.w(TAG, "setAudioOutputModeAsync failed", t);
                rr = new RouteResult(false, "none", true, "route_exception", normalized, lastActualDevice, "", false, false, false, false, "", lastRouteDiagnosticSummary);
            }
            if (callback != null) {
                callback.onComplete(rr);
            }
        });
    }

    static String normalizeAudioRoute(String rawMode) {
        if (rawMode == null) return "earpiece";
        String cleaned = rawMode.trim().toLowerCase(Locale.US);
        if ("speaker".equals(cleaned) || "bluetooth".equals(cleaned)) {
            return cleaned;
        }
        return "earpiece";
    }

    private static boolean hasBluetoothConnectPermission(Context ctx) {
        if (ctx == null) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        try {
            return ContextCompat.checkSelfPermission(ctx, Manifest.permission.BLUETOOTH_CONNECT)
                == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static boolean isBluetoothDeviceType(int type) {
        return type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
            || type == AudioDeviceInfo.TYPE_BLE_HEADSET
            || type == AudioDeviceInfo.TYPE_HEARING_AID;
    }

    @SuppressWarnings("deprecation")
    private static boolean isBluetoothAudioAvailableOrActive(Context ctx, AudioManager am) {
        if (ctx == null || am == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (!hasBluetoothConnectPermission(ctx)) return false;
                AudioDeviceInfo current = am.getCommunicationDevice();
                if (current != null && isBluetoothDeviceType(current.getType())) return true;
                List<AudioDeviceInfo> devices = am.getAvailableCommunicationDevices();
                if (devices != null) {
                    for (AudioDeviceInfo dev : devices) {
                        if (isBluetoothDeviceType(dev.getType())) return true;
                    }
                }
                return false;
            }
            return am.isBluetoothScoOn();
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static void settleSleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
    }

    @SuppressWarnings("deprecation")
    private static RouteResult recordAndBuildRouteResult(
        Context ctx,
        AudioManager am,
        boolean ok,
        String targetMode,
        String appliedMode,
        boolean rolledBack,
        String error,
        boolean setCommOk,
        boolean usedFallback,
        boolean hasBuiltinEarpiece,
        String availDevices
    ) {
        String actualDevice = describeActualDevice(am);
        String audioMode = am != null ? audioModeLabel(am.getMode()) : "NONE";
        boolean spkOn = am != null && am.isSpeakerphoneOn();
        String safeApplied = (appliedMode != null && !appliedMode.isEmpty()) ? appliedMode : "none";
        lastRequestedRoute = targetMode;
        lastActualDevice = actualDevice;

        String diag =
            "req=" + targetMode
                + " -> actual=" + safeApplied
                + " | dev=" + actualDevice
                + " | spk=" + spkOn
                + " | mode=" + audioMode
                + " | setComm=" + setCommOk
                + " | fallback=" + usedFallback
                + " | hasEarpiece=" + hasBuiltinEarpiece
                + " | avail=[" + (availDevices != null && !availDevices.isEmpty() ? availDevices : "none") + "]"
                + (error != null && !error.isEmpty() ? " | err=" + error : "");

        lastRouteDiagnosticSummary = diag;
        if (ctx != null) {
            SurCrashStore.setAudioRouteDiagnostics(ctx, diag);
        }
        Log.i(TAG, "AudioRoute: " + diag);
        return new RouteResult(
            ok,
            safeApplied,
            rolledBack,
            error,
            targetMode,
            actualDevice,
            audioMode,
            spkOn,
            setCommOk,
            usedFallback,
            hasBuiltinEarpiece,
            availDevices,
            diag
        );
    }

    @SuppressWarnings("deprecation")
    private static RouteResult applyCommunicationRoute(Context ctx, AudioManager am, String mode) {
        final String targetMode = normalizeAudioRoute(mode);
        if (ctx == null || am == null) {
            return new RouteResult(false, "none", true, "audio_manager_unavailable", targetMode, "none", "NONE", false, false, false, false, "none", "");
        }
        try {
            // 1. Acquire AudioFocus and verify MODE_IN_COMMUNICATION BEFORE touching communication device
            requestCallAudioFocus(am);
            boolean inComm = ensureInCommunicationModeSync(am);
            if (!inComm) {
                Log.w(TAG, "AudioManager mode remained " + audioModeLabel(am.getMode()) + " before routing " + targetMode);
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                // 2. Inspect getAvailableCommunicationDevices() FIRST
                List<AudioDeviceInfo> devices = null;
                try {
                    devices = am.getAvailableCommunicationDevices();
                } catch (Throwable ignored) {
                }
                final String availDevices = describeAvailableDevices(devices);
                final boolean hasBuiltinEarpiece = hasDeviceType(devices, AudioDeviceInfo.TYPE_BUILTIN_EARPIECE);

                if ("speaker".equals(targetMode)) {
                    try {
                        if (am.isBluetoothScoOn()) {
                            am.stopBluetoothSco();
                            am.setBluetoothScoOn(false);
                        }
                    } catch (Throwable ignored) {
                    }

                    AudioDeviceInfo speakerDev = null;
                    if (devices != null) {
                        for (AudioDeviceInfo dev : devices) {
                            if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                                speakerDev = dev;
                                break;
                            }
                        }
                    }
                    boolean setCommOk = false;
                    boolean usedFallback = false;
                    try {
                        am.setSpeakerphoneOn(true);
                    } catch (Throwable ignored) {
                    }
                    if (speakerDev != null) {
                        try {
                            setCommOk = am.setCommunicationDevice(speakerDev);
                        } catch (Throwable ignored) {
                            setCommOk = false;
                        }
                        settleSleep(50L);
                    }

                    AudioDeviceInfo actualDev = am.getCommunicationDevice();
                    String verifiedRoute = detectActualRoute(am);
                    boolean spkOn = am.isSpeakerphoneOn();

                    if (!setCommOk || actualDev == null || !"speaker".equals(verifiedRoute) || !spkOn) {
                        usedFallback = true;
                        try {
                            am.setSpeakerphoneOn(true);
                        } catch (Throwable ignored) {
                        }
                        settleSleep(55L);
                        actualDev = am.getCommunicationDevice();
                        spkOn = am.isSpeakerphoneOn();
                        // Only clearCommunicationDevice() when speakerphone is NOT active yet or no active device exists,
                        // preventing WebRTC AudioRecord/AudioTrack teardown during active video calls on MediaTek HALs.
                        if ((actualDev == null || (!spkOn && actualDev.getType() != AudioDeviceInfo.TYPE_BUILTIN_SPEAKER))
                            && speakerDev != null) {
                            if (!spkOn) {
                                try {
                                    am.clearCommunicationDevice();
                                } catch (Throwable ignored) {
                                }
                                ensureInCommunicationModeSync(am);
                            }
                            try {
                                am.setSpeakerphoneOn(true);
                            } catch (Throwable ignored) {
                            }
                            try {
                                boolean retryComm = am.setCommunicationDevice(speakerDev);
                                if (retryComm) setCommOk = true;
                            } catch (Throwable ignored) {
                            }
                            settleSleep(60L);
                            actualDev = am.getCommunicationDevice();
                        }
                        spkOn = am.isSpeakerphoneOn();
                        if (!spkOn) {
                            try {
                                am.setSpeakerphoneOn(true);
                                settleSleep(45L);
                            } catch (Throwable ignored) {
                            }
                            spkOn = am.isSpeakerphoneOn();
                        }
                        actualDev = am.getCommunicationDevice();
                        verifiedRoute = detectActualRoute(am);
                    }

                    boolean ok = (actualDev != null) && "speaker".equals(verifiedRoute) && spkOn;
                    String err = ok
                        ? ""
                        : (actualDev == null
                            ? "actual_device_none"
                            : (speakerDev == null ? "speaker_device_unavailable" : "speaker_route_mismatch"));
                    lastConfirmedRoute = verifiedRoute;
                    return recordAndBuildRouteResult(
                        ctx,
                        am,
                        ok,
                        targetMode,
                        verifiedRoute,
                        !ok,
                        err,
                        setCommOk,
                        usedFallback,
                        hasBuiltinEarpiece,
                        availDevices
                    );
                }

                if ("bluetooth".equals(targetMode)) {
                    if (!hasBluetoothConnectPermission(ctx)) {
                        String curRoute = detectActualRoute(am);
                        lastConfirmedRoute = curRoute;
                        return recordAndBuildRouteResult(
                            ctx, am, false, targetMode, curRoute, true, "bluetooth_permission_missing", false, false, hasBuiltinEarpiece, availDevices
                        );
                    }
                    boolean setCommOk = false;
                    boolean usedFallback = false;
                    AudioDeviceInfo btDev = null;
                    if (devices != null) {
                        for (AudioDeviceInfo dev : devices) {
                            if (isBluetoothDeviceType(dev.getType())) {
                                btDev = dev;
                                try {
                                    if (am.setCommunicationDevice(dev)) {
                                        setCommOk = true;
                                        break;
                                    }
                                } catch (Throwable ignored) {
                                }
                            }
                        }
                    }
                    settleSleep(50L);
                    AudioDeviceInfo actualDev = am.getCommunicationDevice();
                    String verifiedRoute = detectActualRoute(am);
                    if (!"bluetooth".equals(verifiedRoute) && btDev != null) {
                        usedFallback = true;
                        try {
                            if (am.isSpeakerphoneOn()) {
                                am.setSpeakerphoneOn(false);
                            }
                            am.startBluetoothSco();
                            am.setBluetoothScoOn(true);
                            settleSleep(55L);
                            if (am.getCommunicationDevice() == null) {
                                boolean retryComm = am.setCommunicationDevice(btDev);
                                if (retryComm) setCommOk = true;
                            }
                        } catch (Throwable ignored) {
                        }
                        settleSleep(55L);
                        actualDev = am.getCommunicationDevice();
                        verifiedRoute = detectActualRoute(am);
                    }
                    boolean ok = (actualDev != null) && "bluetooth".equals(verifiedRoute);
                    String err = ok
                        ? ""
                        : (actualDev == null
                            ? "actual_device_none"
                            : (btDev != null ? "bluetooth_set_failed" : "bluetooth_device_unavailable"));
                    lastConfirmedRoute = verifiedRoute;
                    return recordAndBuildRouteResult(
                        ctx,
                        am,
                        ok,
                        targetMode,
                        verifiedRoute,
                        !ok,
                        err,
                        setCommOk,
                        usedFallback,
                        hasBuiltinEarpiece,
                        availDevices
                    );
                }

                // Target: earpiece (wired/USB headset takes priority, otherwise REAL TYPE_BUILTIN_EARPIECE from list)
                AudioDeviceInfo earpieceDev = null;
                if (devices != null) {
                    for (AudioDeviceInfo dev : devices) {
                        int type = dev.getType();
                        if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                            || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                            || type == AudioDeviceInfo.TYPE_USB_HEADSET) {
                            earpieceDev = dev;
                            break;
                        }
                    }
                    if (earpieceDev == null) {
                        for (AudioDeviceInfo dev : devices) {
                            if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                                earpieceDev = dev;
                                break;
                            }
                        }
                    }
                }

                boolean setCommOk = false;
                boolean usedFallback = false;
                try {
                    if (am.isBluetoothScoOn()) {
                        am.stopBluetoothSco();
                        am.setBluetoothScoOn(false);
                    }
                } catch (Throwable ignored) {
                }
                // Clear legacy FORCE_SPEAKER pin proactively before binding earpiece on Android 12/13
                try {
                    if (am.isSpeakerphoneOn()) {
                        am.setSpeakerphoneOn(false);
                    }
                } catch (Throwable ignored) {
                }

                if (earpieceDev != null) {
                    try {
                        setCommOk = am.setCommunicationDevice(earpieceDev);
                    } catch (Throwable ignored) {
                        setCommOk = false;
                    }
                    settleSleep(50L);
                }

                AudioDeviceInfo actualDev = am.getCommunicationDevice();
                String verifiedRoute = detectActualRoute(am);
                boolean spkOn = am.isSpeakerphoneOn();
                boolean needsFallback =
                    !setCommOk
                        || actualDev == null
                        || !"earpiece".equals(verifiedRoute)
                        || spkOn
                        || actualDev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                        || isBluetoothDeviceType(actualDev.getType());

                if (needsFallback) {
                    usedFallback = true;
                    try {
                        am.clearCommunicationDevice();
                    } catch (Throwable ignored) {
                    }
                    ensureInCommunicationModeSync(am);
                    try {
                        am.setSpeakerphoneOn(false);
                    } catch (Throwable ignored) {
                    }
                    settleSleep(55L);
                    actualDev = am.getCommunicationDevice();
                    if ((actualDev == null
                            || actualDev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                            || isBluetoothDeviceType(actualDev.getType()))
                        && earpieceDev != null) {
                        try {
                            boolean retryComm = am.setCommunicationDevice(earpieceDev);
                            if (retryComm) setCommOk = true;
                        } catch (Throwable ignored) {
                        }
                        settleSleep(60L);
                        actualDev = am.getCommunicationDevice();
                    }
                    spkOn = am.isSpeakerphoneOn();
                    if (spkOn) {
                        try {
                            am.setSpeakerphoneOn(false);
                            settleSleep(45L);
                        } catch (Throwable ignored) {
                        }
                        spkOn = am.isSpeakerphoneOn();
                    }
                    actualDev = am.getCommunicationDevice();
                    verifiedRoute = detectActualRoute(am);
                }

                // Requirement 6: actual=none is ALWAYS treated as failure in code too
                boolean ok = (actualDev != null) && "earpiece".equals(verifiedRoute) && !spkOn;
                String err = ok
                    ? ""
                    : (actualDev == null
                        ? "actual_device_none"
                        : (earpieceDev == null ? "earpiece_device_unavailable" : "earpiece_route_mismatch"));
                lastConfirmedRoute = verifiedRoute;
                return recordAndBuildRouteResult(
                    ctx,
                    am,
                    ok,
                    targetMode,
                    verifiedRoute,
                    !ok,
                    err,
                    setCommOk,
                    usedFallback,
                    hasBuiltinEarpiece,
                    availDevices
                );
            }

            // Legacy Android 11 and below
            boolean prevSpeaker = am.isSpeakerphoneOn();
            boolean prevBt = am.isBluetoothScoOn();
            String prevLegacy = prevBt ? "bluetooth" : (prevSpeaker ? "speaker" : "earpiece");
            try {
                if ("speaker".equals(targetMode)) {
                    if (prevBt) {
                        am.stopBluetoothSco();
                        am.setBluetoothScoOn(false);
                    }
                    am.setSpeakerphoneOn(true);
                    settleSleep(45L);
                    String actual = detectActualRoute(am);
                    boolean ok = "speaker".equals(actual) && am.isSpeakerphoneOn();
                    lastConfirmedRoute = actual;
                    return recordAndBuildRouteResult(
                        ctx, am, ok, targetMode, actual, !ok, ok ? "" : "legacy_speaker_failed", true, true, true, "legacy"
                    );
                } else if ("bluetooth".equals(targetMode)) {
                    if (prevSpeaker) am.setSpeakerphoneOn(false);
                    am.startBluetoothSco();
                    am.setBluetoothScoOn(true);
                    settleSleep(50L);
                    String actual = detectActualRoute(am);
                    boolean ok = "bluetooth".equals(actual);
                    lastConfirmedRoute = actual;
                    return recordAndBuildRouteResult(
                        ctx, am, ok, targetMode, actual, !ok, ok ? "" : "legacy_bt_failed", true, true, true, "legacy"
                    );
                } else {
                    if (prevBt) {
                        am.stopBluetoothSco();
                        am.setBluetoothScoOn(false);
                    }
                    am.setSpeakerphoneOn(false);
                    settleSleep(45L);
                    String actual = detectActualRoute(am);
                    boolean ok = "earpiece".equals(actual) && !am.isSpeakerphoneOn();
                    lastConfirmedRoute = actual;
                    return recordAndBuildRouteResult(
                        ctx, am, ok, targetMode, actual, !ok, ok ? "" : "legacy_earpiece_failed", true, true, true, "legacy"
                    );
                }
            } catch (Throwable t) {
                lastConfirmedRoute = prevLegacy;
                return recordAndBuildRouteResult(
                    ctx, am, false, targetMode, prevLegacy, true, "legacy_route_exception", false, true, true, "legacy"
                );
            }
        } catch (Throwable t) {
            return recordAndBuildRouteResult(
                ctx, am, false, targetMode, "none", true, "route_exception", false, false, false, "none"
            );
        }
    }
}
