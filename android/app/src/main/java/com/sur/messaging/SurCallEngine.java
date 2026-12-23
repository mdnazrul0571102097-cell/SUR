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
    private static final int SUR_BLUE = Color.parseColor("#167BE0");
    private static final long ROUTE_DEBOUNCE_MS = 280L;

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

    private static final Object ENGINE_LOCK = new Object();
    private static final Object AUDIO_ROUTE_LOCK = new Object();
    private static final Object AUDIO_ROUTE_TOKEN = new Object();

    private static Context appContext = null;
    private static EventListener eventListener = null;

    // Singleton factory / ADM / EGL resources (created once and reused across calls)
    private static volatile boolean factoryInitialized = false;
    private static EglBase rootEglBase = null;
    private static JavaAudioDeviceModule audioDeviceModule = null;
    private static PeerConnectionFactory peerConnectionFactory = null;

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

    private static PeerConnection peerConnection = null;
    private static AudioSource localAudioSource = null;
    private static AudioTrack localAudioTrack = null;
    private static VideoSource localVideoSource = null;
    private static VideoTrack localVideoTrack = null;
    private static VideoCapturer videoCapturer = null;
    private static SurfaceTextureHelper surfaceTextureHelper = null;
    private static VideoTrack remoteVideoTrack = null;
    private static boolean hasRemoteVideoFrame = false;
    private static boolean hasLocalVideoFrame = false;
    private static boolean camera1FallbackAttempted = false;
    private static boolean remoteDescriptionSet = false;
    private static final List<IceCandidate> queuedRemoteCandidates = new ArrayList<>();
    private static boolean localMediaPausedForRingback = false;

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

    private static final VideoSink localFrameProbeSink = new VideoSink() {
        @Override
        public void onFrame(VideoFrame frame) {
            if (frame == null) return;
            if (!hasLocalVideoFrame) {
                hasLocalVideoFrame = true;
                emitSimple("localVideoState", "hasLocalVideo", true);
                mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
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
        synchronized (ENGINE_LOCK) {
            if (ctx != null && appContext == null) {
                appContext = ctx.getApplicationContext();
            }
            if (listener != null) {
                eventListener = listener;
            }
        }
    }

    private static Handler getEngineHandler() {
        synchronized (ENGINE_LOCK) {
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

    private static void transitionStateLocked(State next, String reason) {
        currentState = next;
        emitStateChanged(activeCallId, next, reason);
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
                EglBase.Context eglCtx = rootEglBase.getEglBaseContext();
                DefaultVideoEncoderFactory encoderFactory =
                    new DefaultVideoEncoderFactory(eglCtx, true, true);
                DefaultVideoDecoderFactory decoderFactory =
                    new DefaultVideoDecoderFactory(eglCtx);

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
        mainHandler.post(() -> {
            try {
                if (activity.isFinishing() || activity.isDestroyed()) return;
                synchronized (ENGINE_LOCK) {
                    if (!ensureFactoryInitializedLocked(activity)) return;
                }
                attachedActivityRef = new WeakReference<>(activity);
                if (attachedWebView == webView && videoOverlayContainer != null && mainRenderer != null && pipRenderer != null) {
                    return;
                }
                if (!(webView.getParent() instanceof ViewGroup)) return;
                ViewGroup parent = (ViewGroup) webView.getParent();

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
                mainR.init(rootEglBase.getEglBaseContext(), null);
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
                pipR.init(rootEglBase.getEglBaseContext(), null);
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
        });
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

    private static void syncRenderersOnUiThread() {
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
                    // Idempotent guard: already preparing/active for the exact same callId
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
            remoteDescriptionSet = false;
            queuedRemoteCandidates.clear();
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
                    if (currentState != State.INCOMING || !cleanCallId.equals(activeCallId)) return;
                    if (!ensureFactoryInitializedLocked(appContext)) return;
                    startLocalCameraPreviewOnlyLocked();
                }
            });
        }
        return true;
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
            remoteDescriptionSet = false;
            queuedRemoteCandidates.clear();
            localMediaPausedForRingback = true;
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

        getEngineHandler().post(() -> {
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

                // Keep AudioRecord/AudioTrack silent during outgoing ringback so dial tone and mic never contend
                try {
                    peerConnection.setAudioRecording(false);
                    peerConnection.setAudioPlayout(false);
                } catch (Throwable ignored) {
                }

                if (!attachLocalTracksLocked(isVideo, true)) {
                    failAndCleanupLocked("add_track_failed", "Microphone permission or audio capture unavailable");
                    return;
                }

                applyAdaptiveBitrateLimitsLocked();

                MediaConstraints offerConstraints = new MediaConstraints();
                offerConstraints.mandatory.add(new MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"));
                offerConstraints.mandatory.add(
                    new MediaConstraints.KeyValuePair("OfferToReceiveVideo", isVideo ? "true" : "false")
                );

                breadcrumb("create_offer");
                peerConnection.createOffer(new SdpObserver() {
                    @Override
                    public void onCreateSuccess(SessionDescription sdp) {
                        getEngineHandler().post(() -> {
                            synchronized (ENGINE_LOCK) {
                                if (!cleanCallId.equals(activeCallId) || peerConnection == null || sdp == null) {
                                    return;
                                }
                                String tuned = optimizeSdpForSpeech(sdp.description);
                                final SessionDescription finalOffer = new SessionDescription(SessionDescription.Type.OFFER, tuned);
                                breadcrumb("set_local");
                                peerConnection.setLocalDescription(new SdpObserver() {
                                    @Override
                                    public void onSetSuccess() {
                                        JSObject ev = new JSObject();
                                        ev.put("type", "offerCreated");
                                        ev.put("callId", cleanCallId);
                                        ev.put("sdpType", "offer");
                                        ev.put("sdp", finalOffer.description);
                                        emitEvent(ev);
                                    }

                                    @Override
                                    public void onSetFailure(String err) {
                                        synchronized (ENGINE_LOCK) {
                                            if (cleanCallId.equals(activeCallId)) {
                                                failAndCleanupLocked("set_local_failed", err);
                                            }
                                        }
                                    }

                                    @Override public void onCreateSuccess(SessionDescription d) {}
                                    @Override public void onCreateFailure(String s) {}
                                }, finalOffer);
                            }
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
            }
        });
        return true;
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
        SurCallNotificationHelper.dismissIncomingCall(ctx, cleanCallId, true);

        synchronized (ENGINE_LOCK) {
            appContext = ctx.getApplicationContext();
            if (currentState == State.ENDED) {
                releaseActiveCallResourcesLocked("reset_before_accept");
            }
            if (currentState == State.CONNECTING || currentState == State.CONNECTED) {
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

            activeCallId = cleanCallId;
            activeRole = "callee";
            activeIsVideo = isVideo;
            activeLowDataMode = lowDataMode;
            localMediaPausedForRingback = false;
            hasRemoteVideoFrame = false;
            remoteDescriptionSet = false;
            queuedRemoteCandidates.clear();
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
        }

        getEngineHandler().post(() -> {
            // Engage MODE_IN_COMMUNICATION & focus cleanly BEFORE PeerConnection starts audio capture
            engageAudioFocusAndModeSync(appContext, isVideo);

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

                applyAdaptiveBitrateLimitsLocked();

                SessionDescription remoteOffer = new SessionDescription(SessionDescription.Type.OFFER, cleanOffer);
                breadcrumb("set_remote");
                peerConnection.setRemoteDescription(new SdpObserver() {
                    @Override
                    public void onSetSuccess() {
                        getEngineHandler().post(() -> {
                            synchronized (ENGINE_LOCK) {
                                if (!cleanCallId.equals(activeCallId) || peerConnection == null) return;
                                remoteDescriptionSet = true;
                                flushRemoteIceCandidatesLocked();

                                MediaConstraints answerConstraints = new MediaConstraints();
                                answerConstraints.mandatory.add(
                                    new MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true")
                                );
                                answerConstraints.mandatory.add(
                                    new MediaConstraints.KeyValuePair("OfferToReceiveVideo", isVideo ? "true" : "false")
                                );

                                breadcrumb("create_answer");
                                peerConnection.createAnswer(new SdpObserver() {
                                    @Override
                                    public void onCreateSuccess(SessionDescription sdp) {
                                        getEngineHandler().post(() -> {
                                            synchronized (ENGINE_LOCK) {
                                                if (!cleanCallId.equals(activeCallId) || peerConnection == null || sdp == null) {
                                                    return;
                                                }
                                                String tuned = optimizeSdpForSpeech(sdp.description);
                                                final SessionDescription finalAnswer =
                                                    new SessionDescription(SessionDescription.Type.ANSWER, tuned);
                                                breadcrumb("set_local");
                                                peerConnection.setLocalDescription(new SdpObserver() {
                                                    @Override
                                                    public void onSetSuccess() {
                                                        JSObject ev = new JSObject();
                                                        ev.put("type", "answerCreated");
                                                        ev.put("callId", cleanCallId);
                                                        ev.put("sdpType", "answer");
                                                        ev.put("sdp", finalAnswer.description);
                                                        emitEvent(ev);
                                                    }

                                                    @Override
                                                    public void onSetFailure(String err) {
                                                        synchronized (ENGINE_LOCK) {
                                                            if (cleanCallId.equals(activeCallId)) {
                                                                failAndCleanupLocked("set_local_failed", err);
                                                            }
                                                        }
                                                    }

                                                    @Override public void onCreateSuccess(SessionDescription d) {}
                                                    @Override public void onCreateFailure(String s) {}
                                                }, finalAnswer);
                                            }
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
                }, remoteOffer);
            }
        });
        return true;
    }

    /**
     * Applies caller's received SDP answer.
     * Stops any dial tone / ringtone BEFORE enabling PeerConnection mic capture.
     */
    static void applyRemoteAnswer(String callId, String sdp) {
        final String cleanCallId = callId != null ? callId.trim() : "";
        final String cleanSdp = sdp != null ? sdp.trim() : "";
        if (cleanCallId.isEmpty() || cleanSdp.isEmpty()) return;

        // Ensure ringback/ringtone is stopped BEFORE microphone starts
        SurCallNotificationHelper.stopNativeRingtoneAndVibration();

        getEngineHandler().post(() -> {
            // Switch AudioManager to MODE_IN_COMMUNICATION & focus ONLY after ringback stopped
            engageAudioFocusAndModeSync(appContext, activeIsVideo);

            synchronized (ENGINE_LOCK) {
                if (!cleanCallId.equals(activeCallId) || peerConnection == null) return;
                if (remoteDescriptionSet) return;
                if (currentState == State.ENDED || currentState == State.IDLE) return;

                transitionStateLocked(State.CONNECTING, "");
                SessionDescription answer = new SessionDescription(SessionDescription.Type.ANSWER, cleanSdp);
                breadcrumb("set_remote");
                peerConnection.setRemoteDescription(new SdpObserver() {
                    @Override
                    public void onSetSuccess() {
                        getEngineHandler().post(() -> {
                            synchronized (ENGINE_LOCK) {
                                if (!cleanCallId.equals(activeCallId) || peerConnection == null) return;
                                remoteDescriptionSet = true;
                                localMediaPausedForRingback = false;
                                try {
                                    peerConnection.setAudioRecording(true);
                                    peerConnection.setAudioPlayout(true);
                                    if (localAudioTrack != null) {
                                        localAudioTrack.setEnabled(!activeMuted);
                                    }
                                    if (audioDeviceModule != null) {
                                        audioDeviceModule.setMicrophoneMute(activeMuted);
                                    }
                                } catch (Throwable ignored) {
                                }
                                schedulePostConnectRouteAssertion();
                                flushRemoteIceCandidatesLocked();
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
            }
        });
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
                if (!cleanCallId.equals(activeCallId) || peerConnection == null) return;
                if (currentState == State.IDLE || currentState == State.ENDED) return;
                try {
                    IceCandidate ice = new IceCandidate(safeMid, safeLineIndex, cleanCand);
                    if (!remoteDescriptionSet) {
                        queuedRemoteCandidates.add(ice);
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
                if (currentState == State.IDLE) {
                    return;
                }
                releaseActiveCallResourcesLocked(cleanReason);
            }
        });
    }

    /**
     * Synchronous cleanup helper callable from HandleOnDestroy or state resets.
     */
    static void forceResetOnDestroy() {
        SurCallNotificationHelper.stopNativeRingtoneAndVibration();
        getAudioRouteHandler().removeCallbacksAndMessages(AUDIO_ROUTE_TOKEN);
        synchronized (ENGINE_LOCK) {
            releaseActiveCallResourcesLocked("destroy");
        }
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
        mainHandler.post(() -> {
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
            syncRenderersOnUiThread();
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
                    if (currentState != State.CONNECTED) {
                        transitionStateLocked(State.CONNECTED, "");
                    }
                    schedulePostConnectRouteAssertion();
                    mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
                } else if (isDisconnected) {
                    JSObject ev = new JSObject();
                    ev.put("type", "connectionState");
                    ev.put("callId", expectedCallId);
                    ev.put("rtcState", "reconnecting");
                    emitEvent(ev);
                } else if (isFailed) {
                    JSObject ev = new JSObject();
                    ev.put("type", "connectionState");
                    ev.put("callId", expectedCallId);
                    ev.put("rtcState", "failed");
                    emitEvent(ev);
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
            if (hasCamPerm) {
                if (localVideoTrack == null) {
                    startLocalCameraPreviewOnlyLocked();
                }
                if (localVideoTrack != null) {
                    localVideoTrack.setEnabled(activeCameraEnabled);
                    peerConnection.addTrack(localVideoTrack, streamIds);
                }
            }
        }
        mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
        return true;
    }

    private static void startLocalCameraPreviewOnlyLocked() {
        startLocalCameraPreviewInternalLocked(false);
    }

    private static void startLocalCameraPreviewInternalLocked(boolean forceCamera1) {
        if (peerConnectionFactory == null || rootEglBase == null || appContext == null) return;
        if (localVideoTrack != null) return;
        boolean hasCamPerm = ContextCompat.checkSelfPermission(appContext, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED;
        if (!hasCamPerm) return;

        final boolean tryingCamera2 = !forceCamera1 && Camera2Enumerator.isSupported(appContext);
        final String captureCallId = activeCallId;
        final CameraVideoCapturer.CameraEventsHandler eventsHandler =
            new CameraVideoCapturer.CameraEventsHandler() {
                @Override
                public void onCameraError(String errorDescription) {
                    Log.w(TAG, "Camera error (" + (tryingCamera2 ? "Camera2" : "Camera1") + "): " + errorDescription);
                    if (tryingCamera2 && !camera1FallbackAttempted) {
                        camera1FallbackAttempted = true;
                        getEngineHandler().post(() -> {
                            synchronized (ENGINE_LOCK) {
                                if (!isCallActive() || !activeIsVideo) return;
                                if (!captureCallId.equals(activeCallId)) return;
                                if (hasLocalVideoFrame) return;
                                stopLocalCaptureOnlyLocked();
                                startLocalCameraPreviewInternalLocked(true);
                                if (localVideoTrack != null && peerConnection != null) {
                                    for (RtpSender sender : peerConnection.getSenders()) {
                                        MediaStreamTrack tr = sender.track();
                                        if (tr != null && "video".equals(tr.kind())) {
                                            sender.setTrack(localVideoTrack, false);
                                        }
                                    }
                                }
                            }
                        });
                    }
                }

                @Override
                public void onCameraDisconnected() {}

                @Override
                public void onCameraFreezed(String errorDescription) {
                    Log.w(TAG, "Camera freezed: " + errorDescription);
                }

                @Override
                public void onCameraOpening(String cameraName) {}

                @Override
                public void onFirstFrameAvailable() {
                    if (!hasLocalVideoFrame) {
                        hasLocalVideoFrame = true;
                        emitSimple("localVideoState", "hasLocalVideo", true);
                        mainHandler.post(SurCallEngine::syncRenderersOnUiThread);
                    }
                }

                @Override
                public void onCameraClosed() {}
            };

        try {
            CameraCapturerResult cam = createBestCameraCapturer(appContext, activeFrontCamera, forceCamera1, eventsHandler);
            if (cam == null || cam.capturer == null) return;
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
        } catch (Throwable t) {
            Log.w(TAG, "startLocalCameraPreviewInternalLocked failed (forceCamera1=" + forceCamera1 + ")", t);
            stopLocalCaptureOnlyLocked();
            if (!forceCamera1 && !camera1FallbackAttempted) {
                camera1FallbackAttempted = true;
                startLocalCameraPreviewInternalLocked(true);
            }
        }
    }

    private static void stopLocalCaptureOnlyLocked() {
        if (boundLocalProbeTrack != null) {
            try {
                boundLocalProbeTrack.removeSink(localFrameProbeSink);
            } catch (Throwable ignored) {
            }
            boundLocalProbeTrack = null;
        }
        hasLocalVideoFrame = false;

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
        if (localVideoTrack != null) {
            try {
                localVideoTrack.setEnabled(false);
                localVideoTrack.dispose();
            } catch (Throwable ignored) {
            }
            localVideoTrack = null;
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
        if (boundProbeTrack != null) {
            try {
                boundProbeTrack.removeSink(remoteFrameProbeSink);
            } catch (Throwable ignored) {
            }
            boundProbeTrack = null;
        }
        remoteVideoTrack = null;
        hasRemoteVideoFrame = false;

        stopLocalCaptureOnlyLocked();
    }

    private static void releaseActiveCallResourcesLocked(String reason) {
        String endedCallId = activeCallId;
        State prevState = currentState;

        if (prevState != State.IDLE && prevState != State.ENDED) {
            currentState = State.ENDED;
            emitStateChanged(endedCallId, State.ENDED, reason);
        }

        // Release renderers + video capturer + video track/source
        overlayVisible = false;
        overlayMinimized = false;
        overlaySwapped = false;
        mainHandler.post(SurCallEngine::syncRenderersOnUiThread);

        stopAndReleaseVideoCaptureLocked();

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
        releaseActiveCallResourcesLocked(code);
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

    private static String optimizeSdpForSpeech(String sdp) {
        if (sdp == null || sdp.isEmpty()) return sdp != null ? sdp : "";
        try {
            String[] lines = sdp.split("\r\n");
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
            if (opusPayload == null) return sdp;
            String prefix = "a=fmtp:" + opusPayload + " ";
            StringBuilder out = new StringBuilder();
            for (int i = 0; i < lines.length; i++) {
                String line = lines[i];
                if (line.startsWith(prefix)) {
                    String params = line.substring(prefix.length()).trim();
                    if (!params.contains("useinbandfec=")) params = params.isEmpty() ? "useinbandfec=1" : params + ";useinbandfec=1";
                    if (!params.contains("usedtx=")) params = params + ";usedtx=1";
                    line = prefix + params;
                }
                if (i > 0) out.append("\r\n");
                out.append(line);
            }
            return out.toString();
        } catch (Throwable ignored) {
            return sdp;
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

    @SuppressWarnings("deprecation")
    private static String detectActualRoute(AudioManager am, String fallbackRoute) {
        if (am == null) return fallbackRoute;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AudioDeviceInfo current = am.getCommunicationDevice();
                if (current != null) {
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
                }
            }
            if (am.isSpeakerphoneOn()) return "speaker";
            if (am.isBluetoothScoOn()) return "bluetooth";
            return "earpiece";
        } catch (Throwable ignored) {
            return fallbackRoute;
        }
    }

    @SuppressWarnings("deprecation")
    private static String describeActualDevice(AudioManager am) {
        if (am == null) return "none";
        try {
            String modeStr = audioModeLabel(am.getMode());
            boolean spkOn = am.isSpeakerphoneOn();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AudioDeviceInfo dev = am.getCommunicationDevice();
                if (dev != null) {
                    return deviceTypeLabel(dev.getType())
                        + "(id=" + dev.getId()
                        + ",spk=" + spkOn
                        + ",mode=" + modeStr + ")";
                }
                return "null(spk=" + spkOn + ",mode=" + modeStr + ")";
            }
            return "legacy(spk=" + spkOn
                + ",btSco=" + am.isBluetoothScoOn()
                + ",mode=" + modeStr + ")";
        } catch (Throwable ignored) {
            return "unknown";
        }
    }

    private static void emitAudioRouteEvent(RouteResult rr) {
        if (rr == null) return;
        JSObject ev = new JSObject();
        ev.put("type", "audioRouteChanged");
        ev.put("callId", activeCallId);
        ev.put("mode", rr.appliedMode);
        ev.put("rolledBack", rr.rolledBack);
        ev.put("requestedRoute", rr.requestedRoute);
        ev.put("actualDevice", rr.actualDevice);
        ev.put("audioMode", rr.audioMode);
        ev.put("speakerphoneOn", rr.speakerphoneOn);
        ev.put("setCommOk", rr.setCommOk);
        ev.put("usedFallback", rr.usedFallback);
        if (!rr.error.isEmpty()) {
            ev.put("error", rr.error);
        }
        emitEvent(ev);
    }

    private static void schedulePostConnectRouteAssertion() {
        final Context ctx = appContext;
        final String expectedCallId = activeCallId;
        if (ctx == null || expectedCallId == null || expectedCallId.isEmpty()) return;
        getAudioRouteHandler().postDelayed(() -> {
            synchronized (AUDIO_ROUTE_LOCK) {
                if (!isCallActive() || !audioMediaActive) return;
                if (!expectedCallId.equals(activeCallId)) return;
                AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                if (am == null) return;
                String target = normalizeAudioRoute(desiredAudioRoute);
                String actual = detectActualRoute(am, lastConfirmedRoute);
                if (!target.equals(actual) || am.getMode() != AudioManager.MODE_IN_COMMUNICATION) {
                    RouteResult rr = applyCommunicationRoute(ctx, am, target);
                    lastConfirmedRoute = rr.appliedMode;
                    emitAudioRouteEvent(rr);
                }
            }
        }, 180L);
    }

    private static void engageAudioFocusAndModeSync(Context ctx, boolean isVideo) {
        if (ctx == null) return;
        synchronized (AUDIO_ROUTE_LOCK) {
            try {
                AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                if (am == null) return;
                if (!audioMediaActive) {
                    audioMediaActive = true;
                    String initialTarget = normalizeAudioRoute(desiredAudioRoute);
                    if ("earpiece".equals(initialTarget) && !isVideo && isBluetoothAudioAvailableOrActive(ctx, am)) {
                        initialTarget = "bluetooth";
                        desiredAudioRoute = "bluetooth";
                    }
                    try {
                        am.setMicrophoneMute(false);
                    } catch (Throwable ignored) {
                    }
                    requestCallAudioFocus(am);
                    ensureInCommunicationModeSync(am);
                    RouteResult rr = applyCommunicationRoute(ctx, am, initialTarget);
                    lastConfirmedRoute = rr.appliedMode;
                    emitAudioRouteEvent(rr);
                }
            } catch (Throwable t) {
                Log.w(TAG, "engageAudioFocusAndModeSync failed", t);
            }
        }
    }

    @SuppressWarnings("deprecation")
    private static void disengageAudioFocusAndModeSync(Context ctx) {
        synchronized (AUDIO_ROUTE_LOCK) {
            audioMediaActive = false;
            lastConfirmedRoute = "earpiece";
            desiredAudioRoute = "earpiece";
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
            boolean usedFallback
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
        }
    }

    interface RouteCallback {
        void onComplete(RouteResult result);
    }

    static void setAudioOutputModeAsync(Context ctx, String rawMode, RouteCallback callback) {
        final String normalized = normalizeAudioRoute(rawMode);
        if (ctx == null) {
            if (callback != null) {
                callback.onComplete(new RouteResult(false, lastConfirmedRoute, true, "context_null", normalized, lastActualDevice, "", false, false, false));
            }
            return;
        }
        final Context safeCtx = ctx.getApplicationContext();

        if (!isCallActive() || !audioMediaActive) {
            desiredAudioRoute = normalized;
            lastRequestedRoute = normalized;
            if (callback != null) {
                callback.onComplete(new RouteResult(true, normalized, false, "", normalized, "pending_media_start", "", false, false, false));
            }
            return;
        }

        final long nowMs = SystemClock.elapsedRealtime();
        if (nowMs - lastRouteSwitchAtMs < ROUTE_DEBOUNCE_MS) {
            if (callback != null) {
                callback.onComplete(new RouteResult(true, lastConfirmedRoute, false, "", normalized, lastActualDevice, "", false, false, false));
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
                        rr = new RouteResult(false, lastConfirmedRoute, true, "call_not_active", normalized, lastActualDevice, "", false, false, false);
                    } else {
                        breadcrumb(turningSpeakerOn ? "speaker_on_start" : "speaker_off_start");
                        rr = applyCommunicationRoute(safeCtx, am, normalized);
                        lastConfirmedRoute = rr.appliedMode;
                        desiredAudioRoute = rr.appliedMode;
                        if (rr.ok) {
                            breadcrumb(turningSpeakerOn ? "speaker_on_done" : "speaker_off_done");
                        }
                        emitAudioRouteEvent(rr);
                    }
                }
            } catch (Throwable t) {
                Log.w(TAG, "setAudioOutputModeAsync failed", t);
                rr = new RouteResult(false, lastConfirmedRoute, true, "route_exception", normalized, lastActualDevice, "", false, false, false);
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
        boolean usedFallback
    ) {
        String actualDevice = describeActualDevice(am);
        String audioMode = am != null ? audioModeLabel(am.getMode()) : "NONE";
        boolean spkOn = am != null && am.isSpeakerphoneOn();
        lastRequestedRoute = targetMode;
        lastActualDevice = actualDevice;
        lastRouteDiagnosticSummary =
            "req=" + targetMode
                + " -> actual=" + appliedMode
                + " [" + actualDevice
                + ", setComm=" + setCommOk
                + ", fallback=" + usedFallback
                + (error != null && !error.isEmpty() ? ", err=" + error : "")
                + "]";
        if (ctx != null) {
            SurCrashStore.setAudioRouteDiagnostics(ctx, lastRouteDiagnosticSummary);
        }
        Log.i(TAG, "AudioRoute: " + lastRouteDiagnosticSummary);
        return new RouteResult(
            ok,
            appliedMode,
            rolledBack,
            error,
            targetMode,
            actualDevice,
            audioMode,
            spkOn,
            setCommOk,
            usedFallback
        );
    }

    @SuppressWarnings("deprecation")
    private static RouteResult applyCommunicationRoute(Context ctx, AudioManager am, String mode) {
        final String targetMode = normalizeAudioRoute(mode);
        final String safePrevFallback = normalizeAudioRoute(lastConfirmedRoute);
        if (ctx == null || am == null) {
            return new RouteResult(false, safePrevFallback, true, "audio_manager_unavailable", targetMode, "none", "", false, false, false);
        }
        try {
            boolean inComm = ensureInCommunicationModeSync(am);
            if (!inComm) {
                Log.w(TAG, "AudioManager mode remained " + audioModeLabel(am.getMode()) + " before routing " + targetMode);
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                List<AudioDeviceInfo> devices = null;
                try {
                    devices = am.getAvailableCommunicationDevices();
                } catch (Throwable ignored) {
                }

                if ("speaker".equals(targetMode)) {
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
                    if (speakerDev != null) {
                        try {
                            setCommOk = am.setCommunicationDevice(speakerDev);
                        } catch (Throwable ignored) {
                            setCommOk = false;
                        }
                        settleSleep(50L);
                    }
                    String verifiedRoute = detectActualRoute(am, "speaker");
                    if (!setCommOk || !"speaker".equals(verifiedRoute) || !am.isSpeakerphoneOn()) {
                        usedFallback = true;
                        try {
                            am.setSpeakerphoneOn(true);
                            if (speakerDev != null) {
                                am.setCommunicationDevice(speakerDev);
                            }
                        } catch (Throwable ignored) {
                        }
                        settleSleep(50L);
                        verifiedRoute = detectActualRoute(am, "speaker");
                    }
                    boolean ok = "speaker".equals(verifiedRoute);
                    lastConfirmedRoute = verifiedRoute;
                    return recordAndBuildRouteResult(
                        ctx,
                        am,
                        ok,
                        targetMode,
                        verifiedRoute,
                        !ok,
                        ok ? "" : (speakerDev == null ? "speaker_device_unavailable" : "speaker_route_mismatch"),
                        setCommOk,
                        usedFallback
                    );
                }

                if ("bluetooth".equals(targetMode)) {
                    if (!hasBluetoothConnectPermission(ctx)) {
                        String curRoute = detectActualRoute(am, safePrevFallback);
                        lastConfirmedRoute = curRoute;
                        return recordAndBuildRouteResult(
                            ctx, am, false, targetMode, curRoute, true, "bluetooth_permission_missing", false, false
                        );
                    }
                    boolean setCommOk = false;
                    boolean usedFallback = false;
                    boolean foundBt = false;
                    if (devices != null) {
                        for (AudioDeviceInfo dev : devices) {
                            if (isBluetoothDeviceType(dev.getType())) {
                                foundBt = true;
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
                    String verifiedRoute = detectActualRoute(am, safePrevFallback);
                    if (!"bluetooth".equals(verifiedRoute) && foundBt) {
                        usedFallback = true;
                        try {
                            if (am.isSpeakerphoneOn()) {
                                am.setSpeakerphoneOn(false);
                            }
                            am.startBluetoothSco();
                            am.setBluetoothScoOn(true);
                        } catch (Throwable ignored) {
                        }
                        settleSleep(60L);
                        verifiedRoute = detectActualRoute(am, safePrevFallback);
                    }
                    boolean ok = "bluetooth".equals(verifiedRoute);
                    lastConfirmedRoute = verifiedRoute;
                    return recordAndBuildRouteResult(
                        ctx,
                        am,
                        ok,
                        targetMode,
                        verifiedRoute,
                        !ok,
                        ok ? "" : (foundBt ? "bluetooth_set_failed" : "bluetooth_device_unavailable"),
                        setCommOk,
                        usedFallback
                    );
                }

                // Target: earpiece / wired headset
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

                if (earpieceDev != null) {
                    try {
                        setCommOk = am.setCommunicationDevice(earpieceDev);
                    } catch (Throwable ignored) {
                        setCommOk = false;
                    }
                    settleSleep(50L);
                } else {
                    try {
                        am.clearCommunicationDevice();
                    } catch (Throwable ignored) {
                    }
                    settleSleep(50L);
                }

                String verifiedRoute = detectActualRoute(am, "earpiece");
                AudioDeviceInfo actualDevAfter = am.getCommunicationDevice();
                boolean stillOnSpeakerOrBt =
                    am.isSpeakerphoneOn()
                        || !"earpiece".equals(verifiedRoute)
                        || (actualDevAfter != null
                            && (actualDevAfter.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                                || isBluetoothDeviceType(actualDevAfter.getType())));

                if (!setCommOk || stillOnSpeakerOrBt) {
                    usedFallback = true;
                    try {
                        am.setSpeakerphoneOn(false);
                        if (earpieceDev != null) {
                            am.setCommunicationDevice(earpieceDev);
                        } else {
                            am.clearCommunicationDevice();
                        }
                    } catch (Throwable ignored) {
                    }
                    settleSleep(55L);
                    verifiedRoute = detectActualRoute(am, "earpiece");
                }

                boolean ok = "earpiece".equals(verifiedRoute) && !am.isSpeakerphoneOn();
                lastConfirmedRoute = verifiedRoute;
                return recordAndBuildRouteResult(
                    ctx,
                    am,
                    ok,
                    targetMode,
                    verifiedRoute,
                    !ok,
                    ok ? "" : "earpiece_route_mismatch",
                    setCommOk,
                    usedFallback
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
                    String actual = detectActualRoute(am, prevLegacy);
                    boolean ok = "speaker".equals(actual);
                    lastConfirmedRoute = actual;
                    return recordAndBuildRouteResult(
                        ctx, am, ok, targetMode, actual, !ok, ok ? "" : "legacy_speaker_failed", true, true
                    );
                } else if ("bluetooth".equals(targetMode)) {
                    if (prevSpeaker) am.setSpeakerphoneOn(false);
                    am.startBluetoothSco();
                    am.setBluetoothScoOn(true);
                    settleSleep(50L);
                    String actual = detectActualRoute(am, prevLegacy);
                    boolean ok = "bluetooth".equals(actual);
                    lastConfirmedRoute = actual;
                    return recordAndBuildRouteResult(
                        ctx, am, ok, targetMode, actual, !ok, ok ? "" : "legacy_bt_failed", true, true
                    );
                } else {
                    if (prevBt) {
                        am.stopBluetoothSco();
                        am.setBluetoothScoOn(false);
                    }
                    am.setSpeakerphoneOn(false);
                    settleSleep(45L);
                    String actual = detectActualRoute(am, prevLegacy);
                    boolean ok = "earpiece".equals(actual);
                    lastConfirmedRoute = actual;
                    return recordAndBuildRouteResult(
                        ctx, am, ok, targetMode, actual, !ok, ok ? "" : "legacy_earpiece_failed", true, true
                    );
                }
            } catch (Throwable t) {
                lastConfirmedRoute = prevLegacy;
                return recordAndBuildRouteResult(
                    ctx, am, false, targetMode, prevLegacy, true, "legacy_route_exception", false, true
                );
            }
        } catch (Throwable t) {
            return recordAndBuildRouteResult(
                ctx, am, false, targetMode, safePrevFallback, true, "route_exception", false, false
            );
        }
    }
}
