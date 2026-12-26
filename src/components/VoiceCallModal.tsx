import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Bluetooth,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Radio,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Smartphone,
  Video,
  VideoOff,
  Volume2,
  X,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { TRANSLATIONS } from "../i18n/translations";
import { useBackHandler } from "../utils/backNavigation";
import {
  CALL_RING_TIMEOUT_SEC,
  playCallBusyTone,
  playCallDeclinedTone,
  startCallRingback,
  startOutgoingDialTone,
  stopAllAppSounds,
} from "../utils/sound";
import { subscribeNetworkQuality } from "../utils/audioClarity";
import { sanitizeUserFacingCallEndReason } from "../utils/diagnostics";
import { dismissIncomingCallOverlayNotification } from "../utils/notifications";
import {
  surCallEngine,
  type AudioOutputMode,
  type CallEngineSnapshot,
} from "../services/callEngine";
import type { CallRingtoneId, LanguageCode, User } from "../types/chat";

export type CallDirection = "outgoing" | "incoming";
export type CallPhase = "incoming" | "outgoing" | "active";
export type BeautyFilterId = "natural" | "bright" | "smooth" | "warm_glow";
export type { AudioOutputMode };

interface AudioDeviceOption {
  deviceId: string;
  label: string;
  isBluetooth: boolean;
}

interface VoiceCallModalProps {
  currentUser: User;
  peer: User | null;
  callId?: string;
  callType?: "audio" | "video";
  direction?: CallDirection;
  autoAccept?: boolean;
  appLocked?: boolean;
  language: LanguageCode;
  lowDataMode: boolean;
  callSoundEnabled?: boolean;
  callRingtone?: CallRingtoneId;
  vibrationEnabled?: boolean;
  suppressIncomingRingback?: boolean;
  onCallIdReady?: (callId: string) => void;
  onClose: (
    endedAsMissed?: boolean,
    endedAsDeclined?: boolean,
    endedAsBusy?: boolean,
    endReason?: string,
    talkDurationSec?: number
  ) => void;
  onDeclineWithMessage?: (text: string) => void | Promise<void>;
  onOpenPeerChat?: () => void;
}

const FILTER_STYLES: Record<
  BeautyFilterId,
  { cssFilter: string; overlayClass: string; swatchClass: string }
> = {
  natural: {
    cssFilter: "none",
    overlayClass: "",
    swatchClass: "bg-gradient-to-br from-slate-200 to-slate-400",
  },
  bright: {
    cssFilter: "brightness(1.16) contrast(1.03) saturate(1.05)",
    overlayClass: "bg-white/10 mix-blend-soft-light",
    swatchClass: "bg-gradient-to-br from-white via-sky-100 to-blue-200",
  },
  smooth: {
    cssFilter: "brightness(1.08) contrast(0.94) saturate(1.04) blur(0.45px)",
    overlayClass: "bg-rose-50/12 mix-blend-soft-light",
    swatchClass: "bg-gradient-to-br from-rose-100 via-pink-100 to-amber-100",
  },
  warm_glow: {
    cssFilter: "brightness(1.10) contrast(1.02) saturate(1.15) sepia(0.14)",
    overlayClass: "bg-amber-200/14 mix-blend-soft-light",
    swatchClass: "bg-gradient-to-br from-amber-200 via-orange-200 to-rose-200",
  },
};

function formatCallDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins < 10 ? "0" : ""}${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export function VoiceCallModal({
  currentUser,
  peer,
  callId,
  callType = "audio",
  direction = "outgoing",
  autoAccept = false,
  appLocked = false,
  language,
  lowDataMode,
  callSoundEnabled = true,
  callRingtone = "sur_chime",
  vibrationEnabled = true,
  suppressIncomingRingback = false,
  onCallIdReady,
  onClose,
  onDeclineWithMessage,
  onOpenPeerChat,
}: VoiceCallModalProps) {
  const t = TRANSLATIONS[language];
  const [engineSnap, setEngineSnap] = useState<CallEngineSnapshot>(() =>
    surCallEngine.getSnapshot()
  );

  const [beautyFilter, setBeautyFilter] = useState<BeautyFilterId>("natural");
  const [filterTrayOpen, setFilterTrayOpen] = useState(false);
  const [audioDevices, setAudioDevices] = useState<AudioDeviceOption[]>([]);
  const [selectedSinkId, setSelectedSinkId] = useState<string>("");
  const [audioSheetOpen, setAudioSheetOpen] = useState(false);
  const [quickReplyOpen, setQuickReplyOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [swappedVideo, setSwappedVideo] = useState(false);
  const [ringElapsed, setRingElapsed] = useState(0);
  const [callSeconds, setCallSeconds] = useState(0);
  const [localErrorNotice, setLocalErrorNotice] = useState<string>("");
  const [remoteEndNotice, setRemoteEndNotice] = useState<string>("");
  const [videoControlsVisible, setVideoControlsVisible] = useState(true);
  const [controlsActivityTick, setControlsActivityTick] = useState(0);
  const [selfCorner, setSelfCorner] = useState<"tr" | "tl" | "br" | "bl">("tr");

  const [pipPos, setPipPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === "undefined") return { x: 16, y: 88 };
    return {
      x: Math.max(12, window.innerWidth - 164),
      y: 84,
    };
  });
  const pipDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const mainSelfVideoRef = useRef<HTMLVideoElement | null>(null);
  const cornerSelfVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipSelfVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteMainVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteCornerVideoRef = useRef<HTMLVideoElement | null>(null);
  const remotePipVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioSinkElRef = useRef<HTMLAudioElement | null>(null);
  const cornerBoxRef = useRef<HTMLDivElement | null>(null);

  const mountedRef = useRef(true);
  const closedOnceRef = useRef(false);
  const autoAcceptedForCallRef = useRef<string | null>(null);
  const handledRemoteEndRef = useRef<string | null>(null);
  const connectedStartMsRef = useRef<number | null>(null);
  const callSecondsRef = useRef(0);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onCallIdReadyRef = useRef(onCallIdReady);
  onCallIdReadyRef.current = onCallIdReady;
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const autoAcceptRef = useRef(autoAccept);
  autoAcceptRef.current = autoAccept;
  const callSoundEnabledRef = useRef(callSoundEnabled);
  callSoundEnabledRef.current = callSoundEnabled;

  const isCallConnected = engineSnap.state === "connected";
  const isConnecting =
    engineSnap.state === "connecting" ||
    (direction === "incoming" &&
      engineSnap.state !== "ended" &&
      autoAccept &&
      !isCallConnected);

  // Derive stable CallPhase from single CallEngine state machine
  const phase: CallPhase = useMemo(() => {
    if (
      engineSnap.state === "connected" ||
      engineSnap.state === "connecting" ||
      engineSnap.remoteAccepted ||
      (direction === "incoming" && engineSnap.state !== "ended" && autoAccept)
    ) {
      return "active";
    }
    if (engineSnap.state === "incoming") return "incoming";
    if (engineSnap.state === "outgoing") {
      return "outgoing";
    }
    return direction === "incoming" ? "incoming" : "outgoing";
  }, [autoAccept, direction, engineSnap.remoteAccepted, engineSnap.state]);

  const phaseRef = useRef<CallPhase>(phase);
  phaseRef.current = phase;

  const isVideo = callType === "video";
  const isVideoRef = useRef<boolean>(isVideo);
  isVideoRef.current = isVideo;

  const muted = engineSnap.muted;
  const cameraOff = engineSnap.cameraOff;
  const facingMode = engineSnap.facingMode;
  const hasLiveVideo = engineSnap.hasLiveVideo;
  const hasRemoteVideo = engineSnap.hasRemoteVideo;
  const audioOutput = engineSnap.audioOutput;
  const audioOutputRef = useRef<AudioOutputMode>(audioOutput);
  audioOutputRef.current = audioOutput;
  const rtcState = engineSnap.rtcState;
  const isDemoOrGroupPeer = engineSnap.isDemoOrGroup;
  const effectiveCallId = engineSnap.callId || callId || "";
  const permissionNotice =
    localErrorNotice || sanitizeUserFacingCallEndReason(engineSnap.errorNotice);

  const bluetoothDevices = useMemo(
    () => audioDevices.filter((d) => d.isBluetooth),
    [audioDevices]
  );

  const filterOptions = useMemo(
    () => [
      { id: "natural" as BeautyFilterId, label: t.callModal.filterNatural },
      { id: "bright" as BeautyFilterId, label: t.callModal.filterBright },
      { id: "smooth" as BeautyFilterId, label: t.callModal.filterSmooth },
      { id: "warm_glow" as BeautyFilterId, label: t.callModal.filterWarmGlow },
    ],
    [t.callModal]
  );

  const quickReplies = useMemo(
    () => [
      t.callModal.quickReply1,
      t.callModal.quickReply2,
      t.callModal.quickReply3,
      t.callModal.quickReply4,
    ],
    [t.callModal]
  );

  const emitCloseOnce = useCallback(
    (
      endedAsMissed = false,
      endedAsDeclined = false,
      endedAsBusy = false,
      endReason?: string
    ) => {
      if (closedOnceRef.current) return;
      closedOnceRef.current = true;
      const cleanReason = sanitizeUserFacingCallEndReason(endReason) || undefined;
      const talkDurationSec =
        !endedAsMissed &&
        !endedAsDeclined &&
        !endedAsBusy &&
        connectedStartMsRef.current !== null
          ? Math.max(
              1,
              callSecondsRef.current,
              Math.round((Date.now() - connectedStartMsRef.current) / 1000)
            )
          : 0;
      onCloseRef.current(
        endedAsMissed,
        endedAsDeclined,
        endedAsBusy,
        cleanReason,
        talkDurationSec
      );
    },
    []
  );

  const attachLocalStreamToVideos = useCallback((stream: MediaStream | null) => {
    const targets = [
      mainSelfVideoRef.current,
      cornerSelfVideoRef.current,
      pipSelfVideoRef.current,
    ];
    for (const el of targets) {
      if (!el) continue;
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      if (stream) {
        el.play().catch(() => {});
      }
    }
  }, []);

  const attachRemoteStreamToElements = useCallback((stream: MediaStream | null) => {
    const audioEl = audioSinkElRef.current;
    if (audioEl) {
      if (audioEl.srcObject !== stream) {
        audioEl.srcObject = stream;
      }
      if (stream) {
        audioEl.muted = false;
        audioEl.volume = audioOutputRef.current === "earpiece" ? 0.94 : 0.98;
        audioEl.play().catch(() => {});
      }
    }

    const videoTargets = [
      remoteMainVideoRef.current,
      remoteCornerVideoRef.current,
      remotePipVideoRef.current,
    ];
    for (const el of videoTargets) {
      if (!el) continue;
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      if (stream) {
        el.play().catch(() => {});
      }
    }
  }, []);

  const handleRemoteAudioPause = useCallback(
    (e: React.SyntheticEvent<HTMLAudioElement>) => {
      const audioEl = e.currentTarget;
      if (
        mountedRef.current &&
        phaseRef.current !== "incoming" &&
        audioEl.srcObject
      ) {
        audioEl.muted = false;
        audioEl.volume = audioOutputRef.current === "earpiece" ? 0.94 : 0.98;
        window.setTimeout(() => {
          if (
            mountedRef.current &&
            phaseRef.current !== "incoming" &&
            audioEl.srcObject
          ) {
            audioEl.muted = false;
            audioEl.volume = audioOutputRef.current === "earpiece" ? 0.94 : 0.98;
            if (audioEl.paused) {
              audioEl.play().catch(() => {});
            }
          }
        }, 60);
      }
    },
    []
  );

  const refreshAudioOutputs = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return;
    }
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const outputs: AudioDeviceOption[] = list
        .filter((d) => d.kind === "audiooutput")
        .map((d, idx) => {
          const label = d.label || `Audio ${idx + 1}`;
          const isBluetooth = /bluetooth|airpods|buds|headset|earbuds|hands-free|bt/i.test(
            label
          );
          return {
            deviceId: d.deviceId,
            label,
            isBluetooth,
          };
        });
      if (!mountedRef.current) return;
      setAudioDevices(outputs);
    } catch {
      // Ignore enumerateDevices restrictions
    }
  }, []);

  const applySinkId = useCallback(async (sinkId: string) => {
    const el = audioSinkElRef.current as
      | (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> })
      | null;
    if (!el || typeof el.setSinkId !== "function") return;
    try {
      await el.setSinkId(sinkId || "default");
    } catch {
      // Ignore browser sink routing restrictions
    }
  }, []);

  // Subscribe to singleton CallEngine snapshots
  useEffect(() => {
    return surCallEngine.subscribe((snap) => {
      setEngineSnap(snap);
    });
  }, []);

  // Keep adaptive low-data bitrate synced to CallEngine
  useEffect(() => {
    if (!peer) return;
    surCallEngine.updateLowDataMode(lowDataMode);
    return subscribeNetworkQuality(() => {
      surCallEngine.updateLowDataMode(lowDataMode);
    });
  }, [peer, lowDataMode]);

  // Signal native IncomingCallActivity & MainActivity handoff ONLY after VoiceCallModal paints (0ms Home flash)
  useLayoutEffect(() => {
    if (!peer) return;
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (!cancelled) {
          surCallEngine.notifyUiMounted(effectiveCallId);
        }
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [peer?.id, effectiveCallId]);

  // Initialize outgoing or incoming call through unified CallEngine
  useEffect(() => {
    mountedRef.current = true;
    closedOnceRef.current = false;
    handledRemoteEndRef.current = null;
    autoAcceptedForCallRef.current = null;

    if (!peer) {
      void surCallEngine.endCall(undefined, "no_peer");
      return;
    }

    let cancelled = false;
    setBeautyFilter("natural");
    setFilterTrayOpen(false);
    setAudioSheetOpen(false);
    setQuickReplyOpen(false);
    setMinimized(false);
    setSwappedVideo(false);
    setRingElapsed(0);
    setCallSeconds(0);
    setLocalErrorNotice("");
    setRemoteEndNotice("");
    setVideoControlsVisible(true);
    setControlsActivityTick(0);

    const startCallFlow = async () => {
      if (direction === "incoming") {
        const shouldAutoAccept = Boolean(autoAcceptRef.current);
        const acceptKey = callId || peer.id;
        if (shouldAutoAccept) {
          autoAcceptedForCallRef.current = acceptKey;
        }
        await surCallEngine.prepareIncoming({
          callId,
          caller: peer,
          callType: isVideoRef.current ? "video" : "audio",
          lowDataMode,
          autoAccept: shouldAutoAccept,
          cameraUnavailableText: t.callModal.cameraUnavailable,
        });
        if (
          !cancelled &&
          mountedRef.current &&
          (shouldAutoAccept ||
            (autoAcceptRef.current && autoAcceptedForCallRef.current !== acceptKey))
        ) {
          autoAcceptedForCallRef.current = acceptKey;
          await surCallEngine.acceptIncoming({
            permissionDeniedText: t.callModal.permissionDenied,
            cameraUnavailableText: t.callModal.cameraUnavailable,
          });
        }
      } else {
        const createdId = await surCallEngine.startOutgoing({
          callId,
          caller: currentUserRef.current,
          callee: peer,
          callType: isVideoRef.current ? "video" : "audio",
          lowDataMode,
          permissionDeniedText: t.callModal.permissionDenied,
          cameraUnavailableText: t.callModal.cameraUnavailable,
        });
        if (!cancelled && mountedRef.current && createdId) {
          onCallIdReadyRef.current?.(createdId);
        }
        if (!cancelled && mountedRef.current && !createdId) {
          window.setTimeout(() => {
            if (!cancelled && mountedRef.current && !closedOnceRef.current) {
              void surCallEngine.endCall(undefined, "start_failed");
              emitCloseOnce(false, false, false);
            }
          }, 1600);
        }
      }
    };

    void startCallFlow().catch(() => {});

    const handleDeviceChange = () => {
      void refreshAudioOutputs();
    };
    navigator.mediaDevices?.addEventListener?.("devicechange", handleDeviceChange);

    return () => {
      cancelled = true;
      mountedRef.current = false;
      navigator.mediaDevices?.removeEventListener?.(
        "devicechange",
        handleDeviceChange
      );
      if (!closedOnceRef.current) {
        void surCallEngine.endCall("ended", "");
      }
    };
    // Keyed strictly by peer.id, direction, callId so audio->video updates never tear down the active call
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peer?.id, direction, callId]);

  // Handle remote hangup / decline / busy signaled via CallEngine
  useEffect(() => {
    const status = engineSnap.remoteEndStatus;
    if (!peer || !status) return;
    const key = `${effectiveCallId}_${status}`;
    if (handledRemoteEndRef.current === key) return;
    handledRemoteEndRef.current = key;

    dismissIncomingCallOverlayNotification(effectiveCallId);
    stopAllAppSounds();

    if (status === "busy") {
      setRemoteEndNotice(t.callModal.callBusy);
      playCallBusyTone(callSoundEnabledRef.current);
      const timer = window.setTimeout(() => {
        if (mountedRef.current) {
          setRemoteEndNotice("");
          emitCloseOnce(false, false, true);
        }
      }, 1250);
      return () => window.clearTimeout(timer);
    }

    if (status === "rejected") {
      setRemoteEndNotice(
        isVideoRef.current
          ? t.chatRoom.declinedVideoCall
          : t.chatRoom.declinedAudioCall
      );
      playCallDeclinedTone(callSoundEnabledRef.current);
      const timer = window.setTimeout(() => {
        if (mountedRef.current) {
          setRemoteEndNotice("");
          emitCloseOnce(false, false, false);
        }
      }, 950);
      return () => window.clearTimeout(timer);
    }

    emitCloseOnce(status === "missed", false, false);
  }, [
    effectiveCallId,
    emitCloseOnce,
    engineSnap.remoteEndStatus,
    peer,
    t.callModal.callBusy,
    t.chatRoom.declinedAudioCall,
    t.chatRoom.declinedVideoCall,
  ]);

  // Cleanly close on terminal connection failure instead of freezing
  useEffect(() => {
    if (!peer || rtcState !== "failed" || remoteEndNotice || engineSnap.remoteEndStatus) {
      return;
    }
    stopAllAppSounds();
    const timer = window.setTimeout(() => {
      if (!mountedRef.current || closedOnceRef.current) return;
      const rawReason =
        engineSnap.endReason ||
        engineSnap.errorNotice ||
        "Call connection failed";
      const reason =
        sanitizeUserFacingCallEndReason(rawReason) || "Call connection failed";
      const wasOutgoing = phaseRef.current === "outgoing";
      void surCallEngine.endCall("ended", reason);
      emitCloseOnce(wasOutgoing, false, false, reason);
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [
    emitCloseOnce,
    engineSnap.endReason,
    engineSnap.errorNotice,
    engineSnap.remoteEndStatus,
    peer,
    remoteEndNotice,
    rtcState,
  ]);

  // Ensure modal closes promptly when CallEngine transitions directly to ended
  useEffect(() => {
    if (!peer || engineSnap.state !== "ended" || remoteEndNotice || engineSnap.remoteEndStatus) {
      return;
    }
    const cleanReason =
      sanitizeUserFacingCallEndReason(engineSnap.endReason) || undefined;
    emitCloseOnce(false, false, false, cleanReason);
  }, [
    emitCloseOnce,
    engineSnap.endReason,
    engineSnap.remoteEndStatus,
    engineSnap.state,
    peer,
    remoteEndNotice,
  ]);

  // Web-browser fallback stream bindings (no-op when native SurfaceViewRenderer is used)
  useEffect(() => {
    if (engineSnap.isNative) {
      attachLocalStreamToVideos(null);
      attachRemoteStreamToElements(null);
      return;
    }
    attachLocalStreamToVideos(engineSnap.localStream);
    attachRemoteStreamToElements(engineSnap.remoteStream);
  }, [
    attachLocalStreamToVideos,
    attachRemoteStreamToElements,
    cameraOff,
    engineSnap.isNative,
    engineSnap.localStream,
    engineSnap.remoteStream,
    hasLiveVideo,
    hasRemoteVideo,
    minimized,
    phase,
    swappedVideo,
  ]);

  // Sync native Android behind-WebView video SurfaceViewRenderers
  const showSelfFullScreen =
    phase === "incoming" ||
    phase === "outgoing" ||
    (isConnecting && !hasRemoteVideo) ||
    swappedVideo;

  const nativeMainVideoVisible = Boolean(
    engineSnap.isNative &&
      isVideo &&
      !minimized &&
      engineSnap.state !== "idle" &&
      engineSnap.state !== "ended" &&
      rtcState !== "failed" &&
      (showSelfFullScreen
        ? hasLiveVideo && !cameraOff
        : isCallConnected && hasRemoteVideo)
  );

  const nativeCornerVideoVisible = Boolean(
    engineSnap.isNative &&
      isVideo &&
      !minimized &&
      engineSnap.state !== "idle" &&
      engineSnap.state !== "ended" &&
      rtcState !== "failed" &&
      (isCallConnected || hasRemoteVideo) &&
      nativeMainVideoVisible &&
      (swappedVideo ? hasRemoteVideo : hasLiveVideo && !cameraOff)
  );

  useLayoutEffect(() => {
    if (!engineSnap.isNative || !isVideo || !peer) {
      surCallEngine.syncVideoLayout({
        visible: false,
        minimized: false,
        swapped: false,
        pipLeftPx: 0,
        pipTopPx: 0,
        pipWidthPx: 0,
        pipHeightPx: 0,
      });
      return;
    }

    const syncNow = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = cornerBoxRef.current?.getBoundingClientRect();
      const hasCorner = Boolean(
        nativeCornerVideoVisible && rect && rect.width > 0 && rect.height > 0
      );
      surCallEngine.syncVideoLayout({
        visible: nativeMainVideoVisible,
        minimized: false,
        swapped: swappedVideo,
        pipLeftPx: hasCorner && rect ? Math.round(rect.left * dpr) : 0,
        pipTopPx: hasCorner && rect ? Math.round(rect.top * dpr) : 0,
        pipWidthPx: hasCorner && rect ? Math.round(rect.width * dpr) : 0,
        pipHeightPx: hasCorner && rect ? Math.round(rect.height * dpr) : 0,
      });
    };

    syncNow();
    window.addEventListener("resize", syncNow);
    return () => {
      window.removeEventListener("resize", syncNow);
    };
  }, [
    cameraOff,
    engineSnap.isNative,
    hasLiveVideo,
    hasRemoteVideo,
    isVideo,
    minimized,
    nativeCornerVideoVisible,
    nativeMainVideoVisible,
    peer,
    phase,
    selfCorner,
    swappedVideo,
  ]);

  // Keep <audio> element volume balanced for web fallback
  useEffect(() => {
    if (!peer || phase === "incoming") return;
    if (audioSinkElRef.current) {
      audioSinkElRef.current.volume = audioOutput === "earpiece" ? 0.94 : 0.98;
    }
  }, [peer, phase, audioOutput]);

  // Ringing timer & 30-second unanswered timeout
  useEffect(() => {
    if (!peer || phase === "active") return;
    const timer = window.setInterval(() => {
      setRingElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [peer, phase]);

  // Active call duration timer (MM:SS) — starts only once truly connected
  useEffect(() => {
    if (!peer || !isCallConnected) return;
    if (connectedStartMsRef.current === null) {
      connectedStartMsRef.current = Date.now();
    }
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => {
        const next = prev + 1;
        callSecondsRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [peer, isCallConnected]);

  // Single safe ringback/dialtone player synced to CallEngine state (never native ToneGenerator)
  const hasPeer = Boolean(peer);
  const peerIdKey = peer?.id || "";
  useEffect(() => {
    if (
      !hasPeer ||
      phase === "active" ||
      engineSnap.state === "ended" ||
      engineSnap.state === "idle" ||
      engineSnap.remoteAccepted ||
      (engineSnap.state === "connecting" && engineSnap.direction === "incoming") ||
      rtcState === "connected" ||
      rtcState === "failed" ||
      ringElapsed >= CALL_RING_TIMEOUT_SEC
    ) {
      return;
    }
    if (phase === "outgoing") {
      if (!callSoundEnabled) return;
      return startOutgoingDialTone(callSoundEnabled);
    }
    if (suppressIncomingRingback) return;
    if (!callSoundEnabled && !vibrationEnabled) return;
    return startCallRingback(
      callRingtone,
      callSoundEnabled,
      vibrationEnabled,
      effectiveCallId
    );
  }, [
    hasPeer,
    peerIdKey,
    effectiveCallId,
    phase,
    engineSnap.remoteAccepted,
    engineSnap.state,
    engineSnap.direction,
    rtcState,
    ringElapsed >= CALL_RING_TIMEOUT_SEC,
    callRingtone,
    callSoundEnabled,
    vibrationEnabled,
    suppressIncomingRingback,
  ]);

  // Auto-end unanswered call after 30 seconds
  useEffect(() => {
    if (!peer || phase === "active" || ringElapsed < CALL_RING_TIMEOUT_SEC) return;
    const callerTimedOut = phase === "outgoing";
    void surCallEngine.endCall(callerTimedOut ? "missed" : "ended", "ring_timeout");
    emitCloseOnce(callerTimedOut);
  }, [emitCloseOnce, peer, phase, ringElapsed]);

  const isVideoConnectingOrRinging =
    phase === "incoming" ||
    phase === "outgoing" ||
    rtcState === "connecting" ||
    rtcState === "reconnecting" ||
    rtcState === "failed" ||
    (!isDemoOrGroupPeer && rtcState === "idle");

  const canAutoHideVideoControls =
    isVideo &&
    Boolean(peer) &&
    !minimized &&
    phase === "active" &&
    !isVideoConnectingOrRinging &&
    !filterTrayOpen &&
    !audioSheetOpen &&
    !quickReplyOpen;

  // Auto-hide bottom video call control bar 3.5s after active call connects
  useEffect(() => {
    if (!canAutoHideVideoControls) {
      setVideoControlsVisible(true);
      return;
    }
    if (!videoControlsVisible) return;
    const hideTimer = window.setTimeout(() => {
      setVideoControlsVisible(false);
    }, 3500);
    return () => window.clearTimeout(hideTimer);
  }, [canAutoHideVideoControls, videoControlsVisible, controlsActivityTick]);

  // On web browsers only, auto-minimize into floating PiP when switching tabs while connected.
  // Never minimize during native Android lock-screen unlock or incoming/connecting transitions.
  useEffect(() => {
    if (!peer || !isCallConnected || appLocked || engineSnap.isNative) return;
    const handleVisibility = () => {
      if (document.hidden) {
        setMinimized(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [peer, isCallConnected, appLocked, engineSnap.isNative]);

  const handleAcceptCall = useCallback(async () => {
    setQuickReplyOpen(false);
    setLocalErrorNotice("");
    await surCallEngine.acceptIncoming({
      permissionDeniedText: t.callModal.permissionDenied,
      cameraUnavailableText: t.callModal.cameraUnavailable,
    });
  }, [t.callModal.cameraUnavailable, t.callModal.permissionDenied]);

  // Auto-accept when launched from native Android Lock-Screen / Heads-Up Answer button
  useEffect(() => {
    if (
      !peer ||
      !autoAccept ||
      (engineSnap.state !== "incoming" && engineSnap.state !== "connecting")
    ) {
      return;
    }
    const key = effectiveCallId || peer.id;
    if (autoAcceptedForCallRef.current === key) return;
    autoAcceptedForCallRef.current = key;
    if (mountedRef.current) {
      void handleAcceptCall();
    }
  }, [autoAccept, effectiveCallId, engineSnap.state, handleAcceptCall, peer]);

  const handleEndCall = useCallback(() => {
    const wasDeclined = engineSnap.state === "incoming";
    const wasMissed =
      direction === "outgoing" && !isCallConnected && !engineSnap.remoteAccepted;
    const terminalStatus = wasDeclined
      ? "rejected"
      : wasMissed
        ? "missed"
        : "ended";
    void surCallEngine.endCall(terminalStatus, "user_hangup");
    emitCloseOnce(wasMissed, wasDeclined);
  }, [
    direction,
    emitCloseOnce,
    engineSnap.remoteAccepted,
    engineSnap.state,
    isCallConnected,
  ]);

  const handleToggleMute = useCallback(() => {
    surCallEngine.setMuted(!muted);
  }, [muted]);

  const handleFlipCamera = useCallback(async () => {
    if (!isVideo) return;
    await surCallEngine.flipCamera();
  }, [isVideo]);

  const handleToggleCameraOff = useCallback(async () => {
    if (!isVideo) return;
    await surCallEngine.setCameraOff(!cameraOff);
  }, [cameraOff, isVideo]);

  const handleSelectAudioOutput = useCallback(
    async (mode: AudioOutputMode, deviceId?: string) => {
      if (deviceId) {
        setSelectedSinkId(deviceId);
        if (!engineSnap.isNative) {
          void applySinkId(deviceId);
        }
      } else if (mode !== "bluetooth") {
        setSelectedSinkId("");
        if (!engineSnap.isNative) {
          void applySinkId("");
        }
      }
      setAudioSheetOpen(false);
      if (
        engineSnap.state === "ended" ||
        engineSnap.state === "idle" ||
        rtcState === "failed"
      ) {
        return;
      }

      const res = await surCallEngine.setAudioOutput(mode);
      if (!mountedRef.current) return;

      if (!res.ok) {
        if (res.error === "bluetooth_permission_missing") {
          setLocalErrorNotice(
            "Bluetooth permission required — kept previous audio output"
          );
        } else if (res.error === "bluetooth_device_unavailable") {
          setLocalErrorNotice(
            "No Bluetooth audio device connected — kept previous audio output"
          );
        } else {
          // Route mismatch details remain recorded in Diagnostics only, never shown to regular callers
          setLocalErrorNotice("");
        }
      } else {
        setLocalErrorNotice("");
      }

      if (!engineSnap.isNative) {
        window.setTimeout(() => {
          const el = audioSinkElRef.current;
          if (
            mountedRef.current &&
            phaseRef.current !== "incoming" &&
            el &&
            el.srcObject &&
            el.paused
          ) {
            el.play().catch(() => {});
          }
        }, 120);
      }
    },
    [applySinkId, engineSnap.isNative, engineSnap.state, rtcState]
  );

  const handleQuickReplySelect = useCallback(
    async (text: string) => {
      setQuickReplyOpen(false);
      await surCallEngine.endCall("rejected", "quick_reply");
      if (onDeclineWithMessage) {
        await onDeclineWithMessage(text);
      }
      emitCloseOnce(false, true);
    },
    [emitCloseOnce, onDeclineWithMessage]
  );

  const handleOpenChatFromIncoming = useCallback(() => {
    setQuickReplyOpen(false);
    void surCallEngine.endCall("rejected", "open_chat");
    emitCloseOnce(false, true);
    onOpenPeerChat?.();
  }, [emitCloseOnce, onOpenPeerChat]);

  // Android Back button: minimize during active unlocked call, or close sheets / end call
  useBackHandler(
    Boolean(peer) && !minimized,
    () => {
      if (quickReplyOpen) {
        setQuickReplyOpen(false);
        return;
      }
      if (filterTrayOpen) {
        setFilterTrayOpen(false);
        return;
      }
      if (audioSheetOpen) {
        setAudioSheetOpen(false);
        return;
      }
      if (phase === "active" && !appLocked) {
        setMinimized(true);
        return;
      }
      handleEndCall();
    },
    70
  );

  // Floating PiP drag handlers
  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pipDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pipPos.x,
      originY: pipPos.y,
      moved: false,
    };
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = pipDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      drag.moved = true;
    }
    const width = isVideo ? 148 : 204;
    const height = isVideo ? 214 : 94;
    const maxX = Math.max(12, window.innerWidth - width - 12);
    const maxY = Math.max(12, window.innerHeight - height - 12);
    setPipPos({
      x: Math.min(maxX, Math.max(12, drag.originX + dx)),
      y: Math.min(maxY, Math.max(12, drag.originY + dy)),
    });
  };

  const handlePipPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = pipDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    pipDragRef.current = null;
    if (!drag.moved) {
      setMinimized(false);
    }
  };

  if (!peer) return null;

  const activeFilterStyle = FILTER_STYLES[beautyFilter];
  const mirrorClass = facingMode === "user" ? "-scale-x-100" : "";
  const formattedTimer = formatCallDuration(callSeconds);

  const cornerPositionClass =
    selfCorner === "tr"
      ? "top-24 end-4"
      : selfCorner === "tl"
        ? "top-24 start-4"
        : selfCorner === "br"
          ? "bottom-32 end-4"
          : "bottom-32 start-4";

  const cycleSelfCorner = () => {
    setSelfCorner((prev) =>
      prev === "tr" ? "br" : prev === "br" ? "bl" : prev === "bl" ? "tl" : "tr"
    );
  };

  // =========================================================================
  // 1. MINIMIZED FLOATING PICTURE-IN-PICTURE (PiP) WINDOW (Audio & Video)
  // =========================================================================
  if (minimized && !appLocked) {
    return (
      <>
        <audio
          ref={audioSinkElRef}
          autoPlay
          playsInline
          onPause={handleRemoteAudioPause}
          onStalled={handleRemoteAudioPause}
          className="hidden"
        />
        <div
          style={{
            transform: `translate3d(${pipPos.x}px, ${pipPos.y}px, 0)`,
          }}
          onPointerDown={handlePipPointerDown}
          onPointerMove={handlePipPointerMove}
          onPointerUp={handlePipPointerUp}
          className={`fixed top-0 left-0 z-50 touch-none select-none shadow-[0_14px_38px_rgba(15,23,42,0.42)] border border-white/25 overflow-hidden transition-shadow ${
            isVideo
              ? "w-[148px] h-[214px] rounded-2xl bg-slate-950 text-white"
              : "w-[208px] rounded-2xl bg-[linear-gradient(135deg,#1580EA_0%,#1166C2_100%)] text-white"
          }`}
        >
          {isVideo ? (
            <div className="relative w-full h-full flex flex-col justify-between">
              {!engineSnap.isNative && phase === "active" && hasRemoteVideo ? (
                <video
                  ref={remotePipVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : !engineSnap.isNative && hasLiveVideo && !cameraOff ? (
                <>
                  <video
                    ref={pipSelfVideoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{ filter: activeFilterStyle.cssFilter }}
                    className={`absolute inset-0 w-full h-full object-cover ${mirrorClass}`}
                  />
                  {activeFilterStyle.overlayClass && (
                    <div
                      className={`absolute inset-0 pointer-events-none ${activeFilterStyle.overlayClass}`}
                    />
                  )}
                </>
              ) : (
                <div className="absolute inset-0 bg-[linear-gradient(180deg,#1268C4_0%,#0F172A_100%)] flex flex-col items-center justify-center gap-2">
                  <Avatar name={peer.name} src={peer.avatar} size="md" />
                </div>
              )}

              {/* Top gradient bar with timer & Expand button */}
              <div className="relative z-10 flex items-center justify-between px-2 py-1.5 bg-gradient-to-b from-black/75 via-black/40 to-transparent">
                <span className="text-[11px] font-semibold truncate max-w-[92px] tabular-nums">
                  {isConnecting
                    ? t.callModal.connecting
                    : isCallConnected
                      ? formattedTimer
                      : peer.name}
                </span>
                <button
                  type="button"
                  onClick={() => setMinimized(false)}
                  aria-label={t.callModal.expand}
                  className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/35 flex items-center justify-center"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-white" />
                </button>
              </div>

              {/* Bottom quick PiP controls: Mute, Camera Off, End Call */}
              <div className="relative z-10 flex items-center justify-around px-1.5 py-2 bg-gradient-to-t from-black/85 via-black/50 to-transparent">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={t.callModal.mute}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    muted ? "bg-white text-slate-900" : "bg-white/20 text-white"
                  }`}
                >
                  {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleCameraOff()}
                  aria-label={t.callModal.cameraOff}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    cameraOff ? "bg-white text-slate-900" : "bg-white/20 text-white"
                  }`}
                >
                  {cameraOff ? (
                    <VideoOff className="w-3.5 h-3.5" />
                  ) : (
                    <Video className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleEndCall}
                  aria-label={t.callModal.endCall}
                  className="w-8 h-8 rounded-full bg-[#F42B4B] hover:bg-rose-600 text-white flex items-center justify-center"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="p-2.5 flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <div className="shrink-0 ring-2 ring-white/40 rounded-full">
                  <Avatar name={peer.name} src={peer.avatar} size="sm" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold truncate leading-tight">
                    {peer.name}
                  </p>
                  <p className="text-[11px] text-blue-100 tabular-nums leading-tight mt-0.5">
                    {isConnecting
                      ? t.callModal.connecting
                      : isCallConnected
                        ? formattedTimer
                        : phase === "incoming"
                          ? t.callModal.incomingCall
                          : t.callModal.ringing}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMinimized(false)}
                  aria-label={t.callModal.expand}
                  className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center shrink-0"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={t.callModal.mute}
                  className={`flex-1 h-8 rounded-full flex items-center justify-center transition-colors ${
                    muted ? "bg-white text-[#167BE0]" : "bg-white/20 text-white"
                  }`}
                >
                  {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleSelectAudioOutput(
                      audioOutput === "speaker" ? "earpiece" : "speaker"
                    )
                  }
                  aria-label={t.callModal.speaker}
                  className={`flex-1 h-8 rounded-full flex items-center justify-center transition-colors ${
                    audioOutput === "speaker"
                      ? "bg-white text-[#167BE0]"
                      : "bg-white/20 text-white"
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleEndCall}
                  aria-label={t.callModal.endCall}
                  className="flex-1 h-8 rounded-full bg-[#F42B4B] hover:bg-rose-600 text-white flex items-center justify-center"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </>
    );
  }

  // =========================================================================
  // 2. AUDIO CALL FULL-SCREEN UI (Matches User's Attached SUR Blue Design)
  // =========================================================================
  if (!isVideo) {
    return (
      <div
        className={`fixed inset-0 ${
          appLocked ? "z-[120]" : "z-50"
        } bg-[linear-gradient(180deg,#1580EA_0%,#167BE0_48%,#1166C2_100%)] text-white flex flex-col justify-between px-6 py-8 pt-safe pb-safe overflow-hidden select-none`}
      >
        <audio
          ref={audioSinkElRef}
          autoPlay
          playsInline
          onPause={handleRemoteAudioPause}
          onStalled={handleRemoteAudioPause}
          className="hidden"
        />

        {/* Top Bar: Minimize + Signal Status + Bluetooth Output */}
        <div className="relative z-10 w-full max-w-md mx-auto flex items-center justify-between pt-2">
          {!appLocked ? (
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label={t.callModal.minimize}
              className="w-11 h-11 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center transition-colors active:scale-95"
            >
              <Minimize2 className="w-5 h-5 text-white" />
            </button>
          ) : (
            <div className="w-11 h-11" />
          )}

          <div className="flex items-center gap-2 text-sm font-medium text-white/95">
            <Radio
              className={`w-4 h-4 shrink-0 ${
                rtcState === "reconnecting"
                  ? "text-amber-300 animate-pulse"
                  : "text-[#4ADE80]"
              } ${phase !== "active" ? "animate-pulse" : ""}`}
            />
            <span className="tabular-nums">
              {remoteEndNotice
                ? remoteEndNotice
                : isConnecting
                  ? t.callModal.connecting
                  : phase === "incoming"
                    ? t.callModal.incomingCall
                    : isCallConnected
                      ? formattedTimer
                      : t.callModal.calling}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              void refreshAudioOutputs();
              setAudioSheetOpen((v) => !v);
            }}
            aria-label={t.callModal.bluetooth}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors active:scale-95 ${
              audioOutput === "bluetooth"
                ? "bg-white text-[#167BE0]"
                : "bg-white/12 hover:bg-white/22 text-white"
            }`}
          >
            <Bluetooth className="w-5 h-5" />
          </button>
        </div>

        {/* Center Focal Anchor: 3 Concentric Translucent Rings + Large Portrait + Name + SUR Audio Call */}
        <div className="relative z-10 flex flex-col items-center text-center my-auto py-4">
          <div className="relative flex items-center justify-center">
            {/* Outer ring 3 */}
            <div
              className={`w-64 h-64 sm:w-72 sm:h-72 rounded-full border-2 border-white/15 bg-white/[0.06] flex items-center justify-center ${
                phase !== "active" ? "animate-pulse" : ""
              }`}
            >
              {/* Middle ring 2 */}
              <div className="w-52 h-52 sm:w-56 sm:h-56 rounded-full border-2 border-white/25 bg-white/[0.10] flex items-center justify-center">
                {/* Inner ring 1 + Caller Photo */}
                <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-full p-1.5 bg-white/85 shadow-[0_12px_36px_rgba(0,0,0,0.22)] flex items-center justify-center overflow-hidden">
                  {peer.avatar ? (
                    <img
                      src={peer.avatar}
                      alt={peer.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full rounded-full bg-[#1268C4] flex items-center justify-center text-5xl font-bold text-white">
                      {(peer.name || "S").charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <h2 className="mt-7 font-display font-bold text-3xl sm:text-4xl text-white tracking-tight text-balance">
            {peer.name}
          </h2>
          <p className="mt-2 text-base font-medium text-white/85">
            {t.callModal.surAudioCall}
          </p>
          {peer.phone && (
            <p className="mt-1 text-sm text-blue-100/80 tabular-nums" dir="ltr">
              {peer.phone}
            </p>
          )}
          {lowDataMode && isCallConnected && (
            <p className="mt-2 text-xs text-blue-100/80">
              {t.callModal.lowBandwidthAudio}
            </p>
          )}
          {permissionNotice && (
            <div className="mt-4 flex items-center gap-2 bg-black/25 px-3.5 py-2 rounded-xl text-xs text-white">
              <span>{permissionNotice}</span>
              <button
                type="button"
                onClick={() =>
                  void surCallEngine.retryMediaPermission({
                    wantVideo: false,
                    permissionDeniedText: t.callModal.permissionDenied,
                    cameraUnavailableText: t.callModal.cameraUnavailable,
                  })
                }
                className="underline font-semibold whitespace-nowrap"
              >
                {t.callModal.retry}
              </button>
            </div>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="relative z-10 w-full max-w-sm mx-auto pb-4">
          {phase === "incoming" ? (
            <div className="flex items-center justify-between px-2">
              {/* Red Decline */}
              <button
                type="button"
                onClick={handleEndCall}
                className="flex flex-col items-center gap-2.5 min-w-[72px] active:scale-95 transition-transform"
              >
                <span className="w-16 h-16 rounded-full bg-[#F42B4B] hover:bg-rose-600 text-white flex items-center justify-center shadow-[0_10px_24px_rgba(244,43,75,0.42)]">
                  <PhoneOff className="w-7 h-7" />
                </span>
                <span className="text-sm font-medium text-white">
                  {t.callModal.decline}
                </span>
              </button>

              {/* Center Translucent Message Button */}
              <button
                type="button"
                onClick={() => setQuickReplyOpen(true)}
                className="mb-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-white/40 bg-white/10 hover:bg-white/20 backdrop-blur-xs text-sm font-medium text-white active:scale-95 transition-all whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t.callModal.message}</span>
              </button>

              {/* Green Accept */}
              <button
                type="button"
                onClick={() => void handleAcceptCall()}
                className="flex flex-col items-center gap-2.5 min-w-[72px] active:scale-95 transition-transform"
              >
                <span className="w-16 h-16 rounded-full bg-[#22C55E] hover:bg-emerald-500 text-white flex items-center justify-center shadow-[0_10px_24px_rgba(34,197,94,0.42)]">
                  <Phone className="w-7 h-7" />
                </span>
                <span className="text-sm font-medium text-white">
                  {t.callModal.accept}
                </span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                className="flex flex-col items-center gap-1.5 min-w-[60px] active:scale-95 transition-transform"
              >
                <span
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors ${
                    muted
                      ? "bg-white text-[#167BE0]"
                      : "bg-white/15 hover:bg-white/25 text-white"
                  }`}
                >
                  {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </span>
                <span className="text-xs font-medium text-white/90 whitespace-nowrap">
                  {t.callModal.mute}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleSelectAudioOutput(
                    audioOutput === "speaker" ? "earpiece" : "speaker"
                  )
                }
                className="flex flex-col items-center gap-1.5 min-w-[60px] active:scale-95 transition-transform"
              >
                <span
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors ${
                    audioOutput === "speaker"
                      ? "bg-white text-[#167BE0]"
                      : "bg-white/15 hover:bg-white/25 text-white"
                  }`}
                >
                  <Volume2 className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-white/90 whitespace-nowrap">
                  {t.callModal.speaker}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void refreshAudioOutputs();
                  setAudioSheetOpen(true);
                }}
                className="flex flex-col items-center gap-1.5 min-w-[60px] active:scale-95 transition-transform"
              >
                <span
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors ${
                    audioOutput === "bluetooth"
                      ? "bg-white text-[#167BE0]"
                      : "bg-white/15 hover:bg-white/25 text-white"
                  }`}
                >
                  <Bluetooth className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-white/90 whitespace-nowrap">
                  {t.callModal.bluetooth}
                </span>
              </button>

              <button
                type="button"
                onClick={handleEndCall}
                className="flex flex-col items-center gap-1.5 min-w-[60px] active:scale-95 transition-transform"
              >
                <span className="w-15 h-15 rounded-full bg-[#F42B4B] hover:bg-rose-600 text-white flex items-center justify-center shadow-[0_10px_24px_rgba(244,43,75,0.42)]">
                  <PhoneOff className="w-6 h-6" />
                </span>
                <span className="text-xs font-medium text-white whitespace-nowrap">
                  {t.callModal.endCall}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Quick Reply Sheet (Incoming Call Message button) */}
        {quickReplyOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end justify-center p-4 pb-safe">
            <div className="w-full max-w-md rounded-3xl bg-white text-slate-900 shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                <h3 className="font-bold text-base text-slate-900">
                  {t.callModal.quickReplyTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setQuickReplyOpen(false)}
                  aria-label={t.callModal.cancel}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-3 space-y-1.5">
                {quickReplies.map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    onClick={() => void handleQuickReplySelect(reply)}
                    className="w-full text-start px-4 py-3 rounded-2xl hover:bg-blue-50 text-sm font-medium text-slate-800 transition-colors"
                  >
                    {reply}
                  </button>
                ))}
                {!appLocked && (
                  <button
                    type="button"
                    onClick={handleOpenChatFromIncoming}
                    className="w-full text-start px-4 py-3 rounded-2xl bg-blue-50 text-[#167BE0] text-sm font-semibold flex items-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{t.callModal.writeCustomMessage}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Audio Output / Bluetooth Sheet */}
        {audioSheetOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end justify-center p-4 pb-safe">
            <div className="w-full max-w-md rounded-3xl bg-white text-slate-900 shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                <h3 className="font-bold text-base text-slate-900">
                  {t.callModal.audioOutput}
                </h3>
                <button
                  type="button"
                  onClick={() => setAudioSheetOpen(false)}
                  aria-label={t.callModal.cancel}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-3 space-y-1.5">
                <button
                  type="button"
                  onClick={() => void handleSelectAudioOutput("earpiece")}
                  className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between text-sm font-semibold ${
                    audioOutput === "earpiece"
                      ? "bg-blue-50 text-[#167BE0]"
                      : "hover:bg-slate-50 text-slate-800"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Smartphone className="w-4 h-4" />
                    <span>{t.callModal.earpiece}</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSelectAudioOutput("speaker")}
                  className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between text-sm font-semibold ${
                    audioOutput === "speaker"
                      ? "bg-blue-50 text-[#167BE0]"
                      : "hover:bg-slate-50 text-slate-800"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Volume2 className="w-4 h-4" />
                    <span>{t.callModal.speaker}</span>
                  </span>
                </button>
                {bluetoothDevices.length > 0 ? (
                  bluetoothDevices.map((dev) => (
                    <button
                      key={dev.deviceId}
                      type="button"
                      onClick={() =>
                        void handleSelectAudioOutput("bluetooth", dev.deviceId)
                      }
                      className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between text-sm font-semibold ${
                        audioOutput === "bluetooth" && selectedSinkId === dev.deviceId
                          ? "bg-blue-50 text-[#167BE0]"
                          : "hover:bg-slate-50 text-slate-800"
                      }`}
                    >
                      <span className="flex items-center gap-3 truncate">
                        <Bluetooth className="w-4 h-4 shrink-0" />
                        <span className="truncate">{dev.label}</span>
                      </span>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSelectAudioOutput("bluetooth")}
                    className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between text-sm font-semibold ${
                      audioOutput === "bluetooth"
                        ? "bg-blue-50 text-[#167BE0]"
                        : "hover:bg-slate-50 text-slate-800"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Bluetooth className="w-4 h-4" />
                      <span>{t.callModal.bluetooth}</span>
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 3. VIDEO CALL FULL-SCREEN UI (Incoming Preview, Outgoing Preview, Active)
  // =========================================================================
  const isVideoBarHidden = canAutoHideVideoControls && !videoControlsVisible;

  const handleVideoControlsActivity = () => {
    if (!canAutoHideVideoControls) return;
    setVideoControlsVisible(true);
    setControlsActivityTick((n) => n + 1);
  };

  const handleVideoSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canAutoHideVideoControls) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, [data-keep-controls='true']")) return;
    if (videoControlsVisible) {
      setVideoControlsVisible(false);
    } else {
      setVideoControlsVisible(true);
      setControlsActivityTick((n) => n + 1);
    }
  };

  return (
    <div
      onClick={handleVideoSurfaceClick}
      className={`fixed inset-0 ${
        appLocked ? "z-[120]" : "z-50"
      } ${
        nativeMainVideoVisible ? "bg-transparent" : "bg-slate-950"
      } text-white flex flex-col justify-between overflow-hidden select-none`}
    >
      <audio
        ref={audioSinkElRef}
        autoPlay
        playsInline
        onPause={handleRemoteAudioPause}
        onStalled={handleRemoteAudioPause}
        className="hidden"
      />

      {/* MAIN FULL-SCREEN VIDEO CANVAS */}
      <div
        className={`absolute inset-0 ${
          nativeMainVideoVisible ? "bg-transparent" : "bg-slate-950"
        }`}
      >
        {showSelfFullScreen ? (
          hasLiveVideo && !cameraOff ? (
            engineSnap.isNative ? (
              activeFilterStyle.overlayClass ? (
                <div
                  className={`absolute inset-0 pointer-events-none ${activeFilterStyle.overlayClass}`}
                />
              ) : null
            ) : (
              <>
                <video
                  ref={mainSelfVideoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={(e) => {
                    void e.currentTarget.play().catch(() => {});
                  }}
                  style={{ filter: activeFilterStyle.cssFilter }}
                  className={`w-full h-full object-cover ${mirrorClass}`}
                />
                {activeFilterStyle.overlayClass && (
                  <div
                    className={`absolute inset-0 pointer-events-none ${activeFilterStyle.overlayClass}`}
                  />
                )}
              </>
            )
          ) : (
            <div className="w-full h-full bg-[linear-gradient(180deg,#1268C4_0%,#0F172A_100%)] flex flex-col items-center justify-center gap-4">
              <div className="p-2 rounded-full bg-white/15">
                <Avatar name={peer.name} src={peer.avatar} size="xl" />
              </div>
              {cameraOff && (
                <p className="text-sm text-white/80 font-medium">
                  {t.callModal.cameraOff}
                </p>
              )}
            </div>
          )
        ) : phase === "active" && hasRemoteVideo ? (
          engineSnap.isNative ? null : (
            <div className="relative w-full h-full overflow-hidden bg-[#0E1726]">
              <video
                ref={remoteMainVideoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={(e) => {
                  void e.currentTarget.play().catch(() => {});
                }}
                className="w-full h-full object-cover"
              />
            </div>
          )
        ) : (
          /* Active Call Peer Full-Screen Stage (Fallback when remote camera is off or connecting) */
          <div className="relative w-full h-full overflow-hidden bg-[#0E1726] flex items-center justify-center">
            {peer.avatar ? (
              <>
                <img
                  src={peer.avatar}
                  alt={peer.name}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover scale-105 blur-2xl opacity-45"
                />
                <div className="relative z-10 flex flex-col items-center text-center px-6">
                  <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-full p-1.5 bg-white/25 shadow-2xl overflow-hidden">
                    <img
                      src={peer.avatar}
                      alt={peer.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full rounded-full object-cover"
                    />
                  </div>
                  <p className="mt-5 font-display font-bold text-2xl text-white">
                    {peer.name}
                  </p>
                  <p className="mt-1 text-sm text-sky-200 tabular-nums">
                    {isConnecting
                      ? t.callModal.connecting
                      : `${t.callModal.connected} · ${formattedTimer}`}
                  </p>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center text-center px-6">
                <div className="p-2 rounded-full bg-white/15">
                  <Avatar name={peer.name} src={peer.avatar} size="xl" />
                </div>
                <p className="mt-5 font-display font-bold text-2xl text-white">
                  {peer.name}
                </p>
                <p className="mt-1 text-sm text-sky-200 tabular-nums">
                  {isConnecting
                    ? t.callModal.connecting
                    : `${t.callModal.connected} · ${formattedTimer}`}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Measured Top & Bottom Contrast Scrims for 4.5:1 text legibility over live video */}
      <div className="absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-black/75 via-black/35 to-transparent pointer-events-none z-10" />
      <div
        className={`absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/85 via-black/45 to-transparent pointer-events-none z-10 transition-opacity duration-500 ease-in-out ${
          isVideoBarHidden ? "opacity-0" : "opacity-100"
        }`}
      />

      {/* TOP BAR */}
      <div className="relative z-20 px-4 pt-4 pt-safe">
        {phase === "incoming" ? (
          <div className="w-full max-w-lg mx-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 shrink-0" />
              <div className="flex flex-col items-center text-center">
                <p className="text-xs font-bold tracking-wider text-sky-300">
                  {t.callModal.surVideoCall}
                </p>
                <p className="text-xs text-white/90 mt-0.5 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-[#4ADE80] animate-pulse" />
                  <span>{t.callModal.incomingVideoCall}</span>
                </p>
                <div className="mt-3 p-1 rounded-full bg-white/25 shadow-lg">
                  <Avatar name={peer.name} src={peer.avatar} size="lg" />
                </div>
                <h2 className="mt-2.5 font-display font-bold text-2xl text-white">
                  {peer.name}
                </h2>
                {peer.phone && (
                  <p className="text-xs text-white/80 tabular-nums mt-0.5" dir="ltr">
                    {peer.phone}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleFlipCamera()}
                  aria-label={t.callModal.flipCamera}
                  className="w-11 h-11 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-sm flex items-center justify-center text-white active:scale-95 transition-all"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFilterTrayOpen((v) => !v)}
                  aria-label={t.callModal.filter}
                  className={`w-11 h-11 rounded-full backdrop-blur-sm flex items-center justify-center active:scale-95 transition-all ${
                    filterTrayOpen || beautyFilter !== "natural"
                      ? "bg-[#167BE0] text-white"
                      : "bg-black/35 hover:bg-black/55 text-white"
                  }`}
                >
                  <Sparkles className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {!appLocked && (
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  aria-label={t.callModal.minimize}
                  className="w-11 h-11 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-sm flex items-center justify-center text-white shrink-0 active:scale-95 transition-all"
                >
                  <Minimize2 className="w-5 h-5" />
                </button>
              )}

              <div className="min-w-0">
                <h2 className="font-display font-bold text-lg text-white truncate leading-tight">
                  {peer.name}
                </h2>
                <p className="text-xs text-white/85 tabular-nums flex items-center gap-1.5 mt-0.5">
                  {isConnecting ? (
                    <span>{t.callModal.connecting}</span>
                  ) : isCallConnected ? (
                    <span>{formattedTimer}</span>
                  ) : (
                    <>
                      <span>{t.callModal.surVideoCall}</span>
                      <span>·</span>
                      <span>{t.callModal.ringing}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleFlipCamera()}
                aria-label={t.callModal.flipCamera}
                className="w-11 h-11 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-sm flex items-center justify-center text-white active:scale-95 transition-all"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  void refreshAudioOutputs();
                  setAudioSheetOpen(true);
                }}
                aria-label={t.callModal.bluetooth}
                className={`w-11 h-11 rounded-full backdrop-blur-sm flex items-center justify-center active:scale-95 transition-all ${
                  audioOutput === "bluetooth"
                    ? "bg-[#167BE0] text-white"
                    : "bg-black/35 hover:bg-black/55 text-white"
                }`}
              >
                <Bluetooth className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* Outgoing Video Call centered peer badge while ringing over full-screen self camera */}
        {phase === "outgoing" && (
          <div className="mt-6 flex flex-col items-center text-center pointer-events-none">
            <div className="p-1.5 rounded-full bg-white/20 backdrop-blur-xs shadow-xl">
              <Avatar name={peer.name} src={peer.avatar} size="lg" />
            </div>
            {peer.phone && (
              <p className="mt-2 text-xs text-white/85 tabular-nums" dir="ltr">
                {peer.phone}
              </p>
            )}
          </div>
        )}

        {/* Permission Notice Banner with Retry */}
        {permissionNotice && (
          <div className="mt-3 mx-auto max-w-xs flex items-center justify-center gap-2 bg-black/60 backdrop-blur-sm px-3.5 py-2 rounded-xl text-xs text-white">
            <span>{permissionNotice}</span>
            <button
              type="button"
              onClick={() =>
                void surCallEngine.retryMediaPermission({
                  wantVideo: true,
                  permissionDeniedText: t.callModal.permissionDenied,
                  cameraUnavailableText: t.callModal.cameraUnavailable,
                })
              }
              className="inline-flex items-center gap-1 text-sky-300 font-semibold whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.callModal.retry}</span>
            </button>
          </div>
        )}
      </div>

      {/* ACTIVE VIDEO CALL CORNER SELF-VIEW (PiP Box) */}
      {(isCallConnected || hasRemoteVideo) && (
        <div
          ref={cornerBoxRef}
          data-keep-controls="true"
          onClick={() => setSwappedVideo((v) => !v)}
          onDoubleClick={cycleSelfCorner}
          className={`absolute ${cornerPositionClass} z-20 w-28 h-40 sm:w-32 sm:h-44 rounded-2xl overflow-hidden border-2 border-white/40 shadow-[0_12px_32px_rgba(0,0,0,0.45)] ${
            nativeCornerVideoVisible ? "bg-transparent" : "bg-slate-900"
          } cursor-pointer active:scale-95 transition-transform`}
        >
          {swappedVideo ? (
            hasRemoteVideo ? (
              engineSnap.isNative ? null : (
                <video
                  ref={remoteCornerVideoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={(e) => {
                    void e.currentTarget.play().catch(() => {});
                  }}
                  className="w-full h-full object-cover"
                />
              )
            ) : (
              <div className="w-full h-full bg-[#1268C4] flex flex-col items-center justify-center p-2 text-center">
                <Avatar name={peer.name} src={peer.avatar} size="md" />
                <span className="mt-1.5 text-[11px] font-semibold text-white truncate max-w-full">
                  {peer.name}
                </span>
              </div>
            )
          ) : hasLiveVideo && !cameraOff ? (
            engineSnap.isNative ? (
              activeFilterStyle.overlayClass ? (
                <div
                  className={`absolute inset-0 pointer-events-none ${activeFilterStyle.overlayClass}`}
                />
              ) : null
            ) : (
              <>
                <video
                  ref={cornerSelfVideoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={(e) => {
                    void e.currentTarget.play().catch(() => {});
                  }}
                  style={{ filter: activeFilterStyle.cssFilter }}
                  className={`w-full h-full object-cover ${mirrorClass}`}
                />
                {activeFilterStyle.overlayClass && (
                  <div
                    className={`absolute inset-0 pointer-events-none ${activeFilterStyle.overlayClass}`}
                  />
                )}
              </>
            )
          ) : (
            <div className="w-full h-full bg-slate-800 flex flex-col items-center justify-center gap-1.5 text-slate-300">
              <VideoOff className="w-6 h-6" />
              <span className="text-[10px] font-medium px-1 text-center">
                {t.callModal.cameraOff}
              </span>
            </div>
          )}
        </div>
      )}

      {/* BOTTOM CONTROLS + BEAUTY FILTER TRAY */}
      <div className="relative z-20 px-4 pb-6 pb-safe">
        {filterTrayOpen && (
          <div className="w-full max-w-md mx-auto mb-4 rounded-2xl bg-black/65 backdrop-blur-md border border-white/15 p-2.5">
            <div className="grid grid-cols-4 gap-2">
              {filterOptions.map((opt) => {
                const selected = beautyFilter === opt.id;
                const styleMeta = FILTER_STYLES[opt.id];
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBeautyFilter(opt.id)}
                    className={`flex flex-col items-center gap-1.5 py-2 px-1 rounded-xl transition-all ${
                      selected
                        ? "bg-[#167BE0] text-white shadow-md"
                        : "bg-white/10 hover:bg-white/20 text-white/90"
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full border-2 ${
                        selected ? "border-white" : "border-white/40"
                      } ${styleMeta.swatchClass}`}
                    />
                    <span className="text-[11px] font-semibold leading-tight text-center line-clamp-1">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {phase === "incoming" ? (
          <div className="w-full max-w-sm mx-auto flex items-center justify-between px-2">
            <button
              type="button"
              onClick={handleEndCall}
              className="flex flex-col items-center gap-2 min-w-[72px] active:scale-95 transition-transform"
            >
              <span className="w-16 h-16 rounded-full bg-[#F42B4B] hover:bg-rose-600 text-white flex items-center justify-center shadow-[0_10px_24px_rgba(244,43,75,0.45)]">
                <PhoneOff className="w-7 h-7" />
              </span>
              <span className="text-sm font-medium text-white">
                {t.callModal.decline}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setQuickReplyOpen(true)}
              className="mb-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-white/40 bg-black/35 hover:bg-black/55 backdrop-blur-sm text-sm font-medium text-white active:scale-95 transition-all whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{t.callModal.message}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleAcceptCall()}
              className="flex flex-col items-center gap-2 min-w-[72px] active:scale-95 transition-transform"
            >
              <span className="w-16 h-16 rounded-full bg-[#22C55E] hover:bg-emerald-500 text-white flex items-center justify-center shadow-[0_10px_24px_rgba(34,197,94,0.45)]">
                <Video className="w-7 h-7" />
              </span>
              <span className="text-sm font-medium text-white">
                {t.callModal.accept}
              </span>
            </button>
          </div>
        ) : (
          <div
            data-keep-controls="true"
            onPointerDown={handleVideoControlsActivity}
            className={`w-full max-w-md mx-auto flex items-center justify-between gap-1.5 bg-black/45 backdrop-blur-md border border-white/15 rounded-3xl px-3 py-3 transition-all duration-500 ease-in-out ${
              isVideoBarHidden
                ? "opacity-0 translate-y-6 pointer-events-none"
                : "opacity-100 translate-y-0"
            }`}
          >
            <button
              type="button"
              onClick={handleToggleMute}
              className="flex flex-col items-center gap-1 min-w-[54px] active:scale-95 transition-transform"
            >
              <span
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                  muted
                    ? "bg-white text-slate-900"
                    : "bg-white/15 hover:bg-white/25 text-white"
                }`}
              >
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </span>
              <span className="text-[11px] font-medium text-white/90 whitespace-nowrap">
                {t.callModal.mute}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleCameraOff()}
              className="flex flex-col items-center gap-1 min-w-[54px] active:scale-95 transition-transform"
            >
              <span
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                  cameraOff
                    ? "bg-white text-slate-900"
                    : "bg-white/15 hover:bg-white/25 text-white"
                }`}
              >
                {cameraOff ? (
                  <VideoOff className="w-5 h-5" />
                ) : (
                  <Video className="w-5 h-5" />
                )}
              </span>
              <span className="text-[11px] font-medium text-white/90 whitespace-nowrap">
                {cameraOff ? t.callModal.cameraOff : t.callModal.camera}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFilterTrayOpen((v) => !v)}
              className="flex flex-col items-center gap-1 min-w-[50px] active:scale-95 transition-transform"
            >
              <span
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                  filterTrayOpen || beautyFilter !== "natural"
                    ? "bg-[#167BE0] text-white ring-2 ring-white/50"
                    : "bg-white/15 hover:bg-white/25 text-white"
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </span>
              <span className="text-[11px] font-medium text-white/90 whitespace-nowrap">
                {t.callModal.filter}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                void handleSelectAudioOutput(
                  audioOutput === "speaker" ? "earpiece" : "speaker"
                )
              }
              className="flex flex-col items-center gap-1 min-w-[54px] active:scale-95 transition-transform"
            >
              <span
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                  audioOutput === "speaker" || audioOutput === "bluetooth"
                    ? "bg-white text-slate-900"
                    : "bg-white/15 hover:bg-white/25 text-white"
                }`}
              >
                {audioOutput === "bluetooth" ? (
                  <Bluetooth className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </span>
              <span className="text-[11px] font-medium text-white/90 whitespace-nowrap">
                {audioOutput === "bluetooth"
                  ? t.callModal.bluetooth
                  : t.callModal.speaker}
              </span>
            </button>

            <button
              type="button"
              onClick={handleEndCall}
              className="flex flex-col items-center gap-1 min-w-[54px] active:scale-95 transition-transform"
            >
              <span className="w-13 h-13 rounded-full bg-[#F42B4B] hover:bg-rose-600 text-white flex items-center justify-center shadow-[0_8px_20px_rgba(244,43,75,0.45)]">
                <PhoneOff className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-medium text-white whitespace-nowrap">
                {t.callModal.endCall}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Quick Reply Sheet (Incoming Video Call Message button) */}
      {quickReplyOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end justify-center p-4 pb-safe">
          <div className="w-full max-w-md rounded-3xl bg-white text-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">
                {t.callModal.quickReplyTitle}
              </h3>
              <button
                type="button"
                onClick={() => setQuickReplyOpen(false)}
                aria-label={t.callModal.cancel}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 space-y-1.5">
              {quickReplies.map((reply) => (
                <button
                  key={reply}
                  type="button"
                  onClick={() => void handleQuickReplySelect(reply)}
                  className="w-full text-start px-4 py-3 rounded-2xl hover:bg-blue-50 text-sm font-medium text-slate-800 transition-colors"
                >
                  {reply}
                </button>
              ))}
              {!appLocked && (
                <button
                  type="button"
                  onClick={handleOpenChatFromIncoming}
                  className="w-full text-start px-4 py-3 rounded-2xl bg-blue-50 text-[#167BE0] text-sm font-semibold flex items-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{t.callModal.writeCustomMessage}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Audio Output / Bluetooth Sheet */}
      {audioSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end justify-center p-4 pb-safe">
          <div className="w-full max-w-md rounded-3xl bg-white text-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">
                {t.callModal.audioOutput}
              </h3>
              <button
                type="button"
                onClick={() => setAudioSheetOpen(false)}
                aria-label={t.callModal.cancel}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 space-y-1.5">
              <button
                type="button"
                onClick={() => void handleSelectAudioOutput("earpiece")}
                className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between text-sm font-semibold ${
                  audioOutput === "earpiece"
                    ? "bg-blue-50 text-[#167BE0]"
                    : "hover:bg-slate-50 text-slate-800"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Smartphone className="w-4 h-4" />
                  <span>{t.callModal.earpiece}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleSelectAudioOutput("speaker")}
                className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between text-sm font-semibold ${
                  audioOutput === "speaker"
                    ? "bg-blue-50 text-[#167BE0]"
                    : "hover:bg-slate-50 text-slate-800"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Volume2 className="w-4 h-4" />
                  <span>{t.callModal.speaker}</span>
                </span>
              </button>
              {bluetoothDevices.length > 0 ? (
                bluetoothDevices.map((dev) => (
                  <button
                    key={dev.deviceId}
                    type="button"
                    onClick={() =>
                      void handleSelectAudioOutput("bluetooth", dev.deviceId)
                    }
                    className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between text-sm font-semibold ${
                      audioOutput === "bluetooth" && selectedSinkId === dev.deviceId
                        ? "bg-blue-50 text-[#167BE0]"
                        : "hover:bg-slate-50 text-slate-800"
                    }`}
                  >
                    <span className="flex items-center gap-3 truncate">
                      <Bluetooth className="w-4 h-4 shrink-0" />
                      <span className="truncate">{dev.label}</span>
                    </span>
                  </button>
                ))
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSelectAudioOutput("bluetooth")}
                  className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between text-sm font-semibold ${
                    audioOutput === "bluetooth"
                      ? "bg-blue-50 text-[#167BE0]"
                      : "hover:bg-slate-50 text-slate-800"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Bluetooth className="w-4 h-4" />
                    <span>{t.callModal.bluetooth}</span>
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
