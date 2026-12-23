import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import {
  buildAdaptiveVideoConstraints,
  buildCallAudioConstraints,
  enforceCallAudioTrackProcessing,
  isWeakNetworkConnection,
  subscribeNetworkQuality,
} from "../utils/audioClarity";
import { dismissIncomingCallOverlayNotification } from "../utils/notifications";
import { recordNativeBreadcrumb } from "../utils/diagnostics";
import { firebaseAuth } from "../services/firebaseClient";
import {
  SurWebRtcCallSession,
  type WebRtcConnectionState,
} from "../services/webrtcCallService";
import type { CallRingtoneId, LanguageCode, User } from "../types/chat";

export type CallDirection = "outgoing" | "incoming";
export type CallPhase = "incoming" | "outgoing" | "active";
export type BeautyFilterId = "natural" | "bright" | "smooth" | "warm_glow";
export type AudioOutputMode = "earpiece" | "speaker" | "bluetooth";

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
    endReason?: string
  ) => void;
  onDeclineWithMessage?: (text: string) => void | Promise<void>;
  onOpenPeerChat?: () => void;
}

const DEMO_AUTO_ANSWER_IDS = new Set([
  "user_tariq_bd",
  "user_khalid_sa",
  "user_priya_in",
  "user_omar_ae",
  "user_fatima_pk",
]);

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

interface NativeAudioRouteResponse {
  ok?: boolean;
  mode?: AudioOutputMode;
  rolledBack?: boolean;
  error?: string;
  debounced?: boolean;
  deferred?: boolean;
}

function getSurBackNativePlugin(): {
  setCallActive?: (opts: { active: boolean; isVideo?: boolean }) => Promise<{ ok?: boolean; route?: AudioOutputMode } | void> | void;
  setAudioOutputMode?: (opts: { mode: AudioOutputMode }) => Promise<NativeAudioRouteResponse | void> | void;
  requestCallPermissions?: (opts: { video: boolean }) => Promise<{
    granted?: boolean;
    audioGranted?: boolean;
    cameraGranted?: boolean;
  }>;
  requestBluetoothPermission?: () => Promise<{ granted?: boolean }>;
} | null {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            SurBack?: {
              setCallActive?: (opts: { active: boolean; isVideo?: boolean }) => Promise<{ ok?: boolean; route?: AudioOutputMode } | void> | void;
              setAudioOutputMode?: (opts: { mode: AudioOutputMode }) => Promise<NativeAudioRouteResponse | void> | void;
              requestCallPermissions?: (opts: { video: boolean }) => Promise<{
                granted?: boolean;
                audioGranted?: boolean;
                cameraGranted?: boolean;
              }>;
              requestBluetoothPermission?: () => Promise<{ granted?: boolean }>;
            };
          };
        };
      }
    ).Capacitor;
    return cap?.Plugins?.SurBack ?? null;
  } catch {
    return null;
  }
}

async function notifyNativeCallActive(
  active: boolean,
  isVideo = false
): Promise<AudioOutputMode | null> {
  try {
    const res = await getSurBackNativePlugin()?.setCallActive?.({ active, isVideo });
    if (res && typeof res === "object" && "route" in res && res.route) {
      return res.route;
    }
  } catch {
    // Ignore outside Android Capacitor
  }
  return null;
}

async function notifyNativeAudioOutput(
  mode: AudioOutputMode
): Promise<{ ok: boolean; mode: AudioOutputMode; rolledBack?: boolean; error?: string }> {
  try {
    const res = await getSurBackNativePlugin()?.setAudioOutputMode?.({ mode });
    if (res && typeof res === "object") {
      const appliedMode = (res.mode || mode) as AudioOutputMode;
      return {
        ok: res.ok !== false,
        mode: appliedMode,
        rolledBack: Boolean(res.rolledBack),
        error: res.error,
      };
    }
  } catch {
    return { ok: false, mode: "earpiece", rolledBack: true, error: "bridge_error" };
  }
  return { ok: true, mode };
}

async function ensureNativeCallPermissions(
  needVideo: boolean
): Promise<{ granted: boolean; audioGranted: boolean; cameraGranted: boolean }> {
  try {
    const plugin = getSurBackNativePlugin();
    if (plugin?.requestCallPermissions) {
      const res = await plugin.requestCallPermissions({ video: needVideo });
      const audioGranted = res?.audioGranted ?? res?.granted ?? true;
      const cameraGranted = !needVideo || (res?.cameraGranted ?? res?.granted ?? true);
      return {
        granted: Boolean(audioGranted && cameraGranted),
        audioGranted: Boolean(audioGranted),
        cameraGranted: Boolean(cameraGranted),
      };
    }
  } catch {
    // WebView getUserMedia fallback handles browser permissions directly
  }
  return { granted: true, audioGranted: true, cameraGranted: true };
}

async function requestNativeBluetoothPermission(): Promise<boolean> {
  try {
    const plugin = getSurBackNativePlugin();
    if (plugin?.requestBluetoothPermission) {
      const res = await plugin.requestBluetoothPermission();
      return Boolean(res?.granted ?? true);
    }
  } catch {
    // Ignore outside Android 12+
  }
  return true;
}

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
  const [phase, setPhase] = useState<CallPhase>(
    direction === "incoming" ? "incoming" : "outgoing"
  );
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [beautyFilter, setBeautyFilter] = useState<BeautyFilterId>("natural");
  const [filterTrayOpen, setFilterTrayOpen] = useState(false);
  const [audioOutput, setAudioOutput] = useState<AudioOutputMode>(
    callType === "video" ? "speaker" : "earpiece"
  );
  const [audioDevices, setAudioDevices] = useState<AudioDeviceOption[]>([]);
  const [selectedSinkId, setSelectedSinkId] = useState<string>("");
  const [audioSheetOpen, setAudioSheetOpen] = useState(false);
  const [quickReplyOpen, setQuickReplyOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [swappedVideo, setSwappedVideo] = useState(false);
  const [ringElapsed, setRingElapsed] = useState(0);
  const [callSeconds, setCallSeconds] = useState(0);
  const [hasLiveVideo, setHasLiveVideo] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [rtcState, setRtcState] = useState<WebRtcConnectionState>("idle");
  const [permissionNotice, setPermissionNotice] = useState<string>("");
  const [videoControlsVisible, setVideoControlsVisible] = useState(true);
  const [controlsActivityTick, setControlsActivityTick] = useState(0);

  // Draggable floating PiP window position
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

  // Draggable in-call corner self-view offset
  const [selfCorner, setSelfCorner] = useState<"tr" | "tl" | "br" | "bl">("tr");

  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const rtcSessionRef = useRef<SurWebRtcCallSession | null>(null);
  const audioCleanupRef = useRef<(() => void) | null>(null);
  const mainSelfVideoRef = useRef<HTMLVideoElement | null>(null);
  const cornerSelfVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipSelfVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteMainVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteCornerVideoRef = useRef<HTMLVideoElement | null>(null);
  const remotePipVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioSinkElRef = useRef<HTMLAudioElement | null>(null);
  const mountedRef = useRef(true);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const cameraOffRef = useRef(cameraOff);
  cameraOffRef.current = cameraOff;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onCallIdReadyRef = useRef(onCallIdReady);
  onCallIdReadyRef.current = onCallIdReady;
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const audioOutputRef = useRef(audioOutput);
  audioOutputRef.current = audioOutput;
  const autoAcceptRef = useRef(autoAccept);
  autoAcceptRef.current = autoAccept;
  const callSoundEnabledRef = useRef(callSoundEnabled);
  callSoundEnabledRef.current = callSoundEnabled;
  const autoAcceptedForCallRef = useRef<string | null>(null);
  const acceptingRef = useRef(false);
  const isNativeAndroidRef = useRef<boolean>(Boolean(getSurBackNativePlugin()));
  const lastNativeRouteSyncRef = useRef<{ route: AudioOutputMode; callActive: boolean } | null>(
    null
  );
  const lastAudioOutputTapAtRef = useRef<number>(0);
  const nativeCallActiveSentRef = useRef<boolean>(false);
  const terminalCleanupTriggeredRef = useRef(false);
  const mediaAcquirePromiseRef = useRef<Promise<MediaStream | null> | null>(null);
  const callEndReasonRef = useRef<string>("");
  const [remoteEndNotice, setRemoteEndNotice] = useState("");
  const [callEndReason, setCallEndReason] = useState("");

  const isVideo = callType === "video";
  const isVideoRef = useRef<boolean>(isVideo);
  isVideoRef.current = isVideo;
  const videoUpgradeDoneRef = useRef<boolean>(false);
  const isDemoOrGroupPeer = Boolean(
    peer &&
      (DEMO_AUTO_ANSWER_IDS.has(peer.id) ||
        (typeof peer.id === "string" && peer.id.startsWith("grp_")))
  );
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

  const stopAllMediaResources = useCallback(() => {
    if (audioCleanupRef.current) {
      try {
        audioCleanupRef.current();
      } catch {
        // Ignore cleanup errors
      }
      audioCleanupRef.current = null;
    }
    const stream = localStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      localStreamRef.current = null;
    }
    const remote = remoteStreamRef.current;
    if (remote) {
      remote.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      });
      remoteStreamRef.current = null;
    }
    attachLocalStreamToVideos(null);
    attachRemoteStreamToElements(null);
    setHasLiveVideo(false);
    setHasRemoteVideo(false);
    if (typeof document !== "undefined" && document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    }
    if (nativeCallActiveSentRef.current) {
      nativeCallActiveSentRef.current = false;
      recordNativeBreadcrumb("call_end");
      void notifyNativeCallActive(false);
    }
  }, [attachLocalStreamToVideos, attachRemoteStreamToElements]);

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

  const acquireMedia = useCallback(
    async (opts: {
      wantVideo: boolean;
      facing: "user" | "environment";
      wantAudio: boolean;
    }): Promise<MediaStream | null> => {
      if (!opts.wantVideo && !opts.wantAudio) {
        return null;
      }
      if (mediaAcquirePromiseRef.current) {
        const inFlight = await mediaAcquirePromiseRef.current;
        if (inFlight) {
          const hasNeededAudio = !opts.wantAudio || inFlight.getAudioTracks().length > 0;
          const hasNeededVideo = !opts.wantVideo || inFlight.getVideoTracks().length > 0;
          if (hasNeededAudio && hasNeededVideo) {
            return inFlight;
          }
        }
      }
      const runAcquire = async (): Promise<MediaStream | null> => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setPermissionNotice(t.callModal.cameraUnavailable);
        return null;
      }

      setPermissionNotice("");

      // Request Android runtime mic/camera permissions cleanly before WebView getUserMedia
      const nativePerms = await ensureNativeCallPermissions(opts.wantVideo);
      if (!mountedRef.current) return null;
      if (opts.wantAudio && !nativePerms.audioGranted) {
        setPermissionNotice(t.callModal.permissionDenied);
        return null;
      }
      if (opts.wantVideo && !nativePerms.cameraGranted && !opts.wantAudio) {
        setPermissionNotice(t.callModal.cameraUnavailable);
        return null;
      }
      const effectiveWantVideo = opts.wantVideo && nativePerms.cameraGranted;
      if (opts.wantVideo && !nativePerms.cameraGranted && opts.wantAudio) {
        setPermissionNotice(t.callModal.cameraUnavailable);
      }

      if (audioCleanupRef.current) {
        try {
          audioCleanupRef.current();
        } catch {
          // Ignore
        }
        audioCleanupRef.current = null;
      }
      const existing = localStreamRef.current;
      if (existing) {
        existing.getTracks().forEach((tr) => tr.stop());
        localStreamRef.current = null;
      }

      const audioConstraint: boolean | MediaTrackConstraints = opts.wantAudio
        ? buildCallAudioConstraints()
        : false;

      const fallbackAudioConstraint: boolean | MediaTrackConstraints = opts.wantAudio
        ? {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          }
        : false;

      const videoConstraint: boolean | MediaTrackConstraints = effectiveWantVideo
        ? buildAdaptiveVideoConstraints(opts.facing, lowDataMode)
        : false;

      let rawStream: MediaStream | null = null;
      try {
        rawStream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: audioConstraint,
        });
      } catch (firstErr) {
        // Fallback 1: softer 640x480 facingMode, then generic video:true before ever falling back to audio-only
        if (effectiveWantVideo) {
          try {
            rawStream = await navigator.mediaDevices.getUserMedia({
              video: {
                facingMode: { ideal: opts.facing },
                width: { ideal: 640 },
                height: { ideal: 480 },
              },
              audio: fallbackAudioConstraint,
            });
          } catch {
          try {
            rawStream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: fallbackAudioConstraint,
            });
          } catch {
            // Fallback 2: clear noise-suppressed audio-only if camera denied or missing
            if (opts.wantAudio) {
              try {
                rawStream = await navigator.mediaDevices.getUserMedia({
                  video: false,
                  audio: fallbackAudioConstraint,
                });
                if (mountedRef.current) {
                  setPermissionNotice(t.callModal.cameraUnavailable);
                }
              } catch {
                try {
                  rawStream = await navigator.mediaDevices.getUserMedia({
                    video: false,
                    audio: true,
                  });
                  if (mountedRef.current) {
                    setPermissionNotice(t.callModal.cameraUnavailable);
                  }
                } catch {
                  if (mountedRef.current) {
                    const errName =
                      firstErr instanceof DOMException ? firstErr.name : "";
                    setPermissionNotice(
                      errName === "NotAllowedError"
                        ? t.callModal.permissionDenied
                        : t.callModal.cameraUnavailable
                    );
                  }
                  return null;
                }
              }
            } else {
              if (mountedRef.current) {
                const errName =
                  firstErr instanceof DOMException ? firstErr.name : "";
                setPermissionNotice(
                  errName === "NotAllowedError"
                    ? t.callModal.permissionDenied
                    : t.callModal.cameraUnavailable
                );
              }
              return null;
            }
          }
          }
        } else {
          // Audio-only call fallback: relax strict constraints before reporting permission error
          try {
            rawStream = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: fallbackAudioConstraint,
            });
          } catch {
            try {
              rawStream = await navigator.mediaDevices.getUserMedia({
                video: false,
                audio: true,
              });
            } catch {
              if (mountedRef.current) {
                setPermissionNotice(t.callModal.permissionDenied);
              }
              return null;
            }
          }
        }
      }

      if (!mountedRef.current) {
        rawStream?.getTracks().forEach((tr) => tr.stop());
        return null;
      }

      if (rawStream) {
        enforceCallAudioTrackProcessing(rawStream);
        // Use Android/Chromium native hardware-processed MediaStream directly for WebRTC calls.
        // Avoids extra Web Audio AudioContext + MediaStreamDestination DSP pipelines that crash
        // Android WebView audio renderers during MODE_IN_COMMUNICATION audio calls.
        audioCleanupRef.current = () => {
          rawStream?.getTracks().forEach((tr) => {
            try {
              tr.stop();
            } catch {
              // Ignore
            }
          });
        };
        const stream = rawStream;

        // Preserve current mute / cameraOff states on newly acquired stream
        stream.getAudioTracks().forEach((tr) => {
          tr.enabled = !mutedRef.current;
        });
        stream.getVideoTracks().forEach((tr) => {
          tr.enabled = !cameraOffRef.current;
        });
        localStreamRef.current = stream;
        const videoTracks = stream.getVideoTracks();
        setHasLiveVideo(videoTracks.length > 0 && videoTracks[0].readyState === "live");
        attachLocalStreamToVideos(stream);

        // Seamlessly swap tracks on active WebRTC peer connection (e.g. camera flip or retry)
        if (rtcSessionRef.current) {
          void rtcSessionRef.current.replaceLocalStreamTracks(stream);
        }

        void refreshAudioOutputs();
        return stream;
      }
      return null;
      };
      const promise = runAcquire();
      mediaAcquirePromiseRef.current = promise;
      try {
        return await promise;
      } finally {
        if (mediaAcquirePromiseRef.current === promise) {
          mediaAcquirePromiseRef.current = null;
        }
      }
    },
    [
      attachLocalStreamToVideos,
      lowDataMode,
      refreshAudioOutputs,
      t.callModal.cameraUnavailable,
      t.callModal.permissionDenied,
    ]
  );

  // Dynamically adapt video call bandwidth & WebRTC bitrates when mobile network weakens
  useEffect(() => {
    if (!peer) return;
    return subscribeNetworkQuality(() => {
      void rtcSessionRef.current?.updateNetworkQuality(lowDataMode);
      if (!isVideo) return;
      const stream = localStreamRef.current;
      const videoTrack = stream?.getVideoTracks()?.[0];
      if (!videoTrack || typeof videoTrack.applyConstraints !== "function") return;
      videoTrack
        .applyConstraints(buildAdaptiveVideoConstraints(facingMode, lowDataMode))
        .catch(() => {});
    });
  }, [peer, isVideo, facingMode, lowDataMode]);

  // Reset, acquire media, and start/watch Peer-to-Peer WebRTC + Firebase signaling when a call starts
  useEffect(() => {
    mountedRef.current = true;
    lastNativeRouteSyncRef.current = null;
    nativeCallActiveSentRef.current = false;
    terminalCleanupTriggeredRef.current = false;
    videoUpgradeDoneRef.current = false;
    if (!peer) {
      void rtcSessionRef.current?.close();
      rtcSessionRef.current = null;
      stopAllMediaResources();
      return;
    }

    let cancelled = false;
    const initialPhase: CallPhase =
      direction === "incoming" ? "incoming" : "outgoing";
    const initialCallType: "audio" | "video" = isVideoRef.current ? "video" : "audio";
    const initialAudioMode: AudioOutputMode =
      initialCallType === "video" ? "speaker" : "earpiece";
    recordNativeBreadcrumb("call_tap");

    setPhase(initialPhase);
    setMuted(false);
    setCameraOff(false);
    setFacingMode("user");
    setBeautyFilter("natural");
    setFilterTrayOpen(false);
    setAudioSheetOpen(false);
    setQuickReplyOpen(false);
    setMinimized(false);
    setSwappedVideo(false);
    setRingElapsed(0);
    setCallSeconds(0);
    setHasRemoteVideo(false);
    setRtcState("idle");
    setPermissionNotice("");
    setCallEndReason("");
    callEndReasonRef.current = "";
    setVideoControlsVisible(true);
    setControlsActivityTick(0);
    setAudioOutput(initialAudioMode);
    // Do NOT gate on synchronous firebaseAuth.currentUser here — on cold-start lock-screen
    // Answer, Auth restores asynchronously (waitForFirebaseAuthReady handles it inside WebRTC).
    const isRealFirebasePeer =
      !DEMO_AUTO_ANSWER_IDS.has(peer.id) &&
      !(typeof peer.id === "string" && peer.id.startsWith("grp_"));

    const handleIncomingRemoteStream = (remoteStream: MediaStream) => {
      if (cancelled || !mountedRef.current) return;
      remoteStreamRef.current = remoteStream;
      const syncRemoteVideoFlag = () => {
        if (!mountedRef.current) return;
        const live = remoteStream
          .getVideoTracks()
          .some((tr) => tr.readyState === "live" && !tr.muted);
        const anyLive = remoteStream
          .getVideoTracks()
          .some((tr) => tr.readyState === "live");
        setHasRemoteVideo(live || anyLive);
        attachRemoteStreamToElements(remoteStream);
      };
      syncRemoteVideoFlag();
      remoteStream.getVideoTracks().forEach((tr) => {
        tr.onunmute = syncRemoteVideoFlag;
        tr.onmute = () => {
          if (mountedRef.current) {
            const stillLive = remoteStream
              .getVideoTracks()
              .some((v) => v.readyState === "live");
            setHasRemoteVideo(stillLive);
          }
        };
        tr.onended = () => {
          if (mountedRef.current) {
            const stillLive = remoteStream
              .getVideoTracks()
              .some((v) => v.readyState === "live");
            setHasRemoteVideo(stillLive);
          }
        };
      });
    };

    // For incoming Firebase calls, attach the Firestore watcher IMMEDIATELY (before camera preview)
    // so rapid Accept or rapid caller hangup never races with getUserMedia
    if (isRealFirebasePeer && initialPhase === "incoming" && callId) {
      const incomingRtcSession = new SurWebRtcCallSession({
        callId,
        role: "callee",
        callType: initialCallType,
        lowDataMode,
        callbacks: {
          onRemoteStream: handleIncomingRemoteStream,
          onRemoteEnded: () => {
            if (cancelled || !mountedRef.current) return;
            dismissIncomingCallOverlayNotification(callId);
            void rtcSessionRef.current?.close();
            rtcSessionRef.current = null;
            stopAllMediaResources();
            onCloseRef.current(false);
          },
          onConnectionStateChange: (state) => {
            if (mountedRef.current) setRtcState(state);
          },
          onError: (msg) => {
            if (mountedRef.current) {
              const reason = msg || "Incoming call error";
              callEndReasonRef.current = reason;
              setCallEndReason(reason);
              setPermissionNotice(reason);
              setRtcState("failed");
            }
          },
        },
      });
      rtcSessionRef.current = incomingRtcSession;
      incomingRtcSession.watchIncomingWhileRinging();
    }

    const initializeCall = async () => {
      // Request runtime permissions once BEFORE acquiring media or touching Android audio mode
      if (initialPhase !== "incoming") {
        const prePerms = await ensureNativeCallPermissions(initialCallType === "video");
        if (cancelled || !mountedRef.current) return;
        if (!prePerms.audioGranted) {
          setPermissionNotice(t.callModal.permissionDenied);
          window.setTimeout(() => {
            if (!cancelled && mountedRef.current && !terminalCleanupTriggeredRef.current) {
              terminalCleanupTriggeredRef.current = true;
              stopAllAppSounds();
              stopAllMediaResources();
              onCloseRef.current(false, false, false);
            }
          }, 1600);
          return;
        }
      }

      // Camera ON immediately for Incoming Video Call (self-preview before Accept)
      // and Outgoing Video Call (self-preview while ringing).
      // Incoming Audio Call (or autoAccept launch from notification) acquires mic+cam directly inside handleAcceptCall.
      const shouldAcquireNow =
        !(initialPhase === "incoming" && autoAcceptRef.current) &&
        (initialCallType === "video" || initialPhase !== "incoming");
      let acquiredStream: MediaStream | null = null;
      if (shouldAcquireNow && (initialPhase !== "incoming" || phaseRef.current === "incoming")) {
        recordNativeBreadcrumb("gum_start");
        acquiredStream = await acquireMedia({
          wantVideo: initialCallType === "video",
          facing: "user",
          wantAudio: initialPhase !== "incoming",
        });
        if (acquiredStream) {
          recordNativeBreadcrumb("gum_ok");
        }
      }

      if (cancelled || !mountedRef.current) return;
      if (initialPhase !== "incoming" && acquiredStream) {
        // Engage MODE_IN_COMMUNICATION AFTER WebView has safely opened the mic/camera stream
        // to avoid OEM Android 12-16 AudioRecord/HAL native crashes when placing calls.
        recordNativeBreadcrumb("set_call_active_start");
        const nativeRoute = await notifyNativeCallActive(true, initialCallType === "video");
        nativeCallActiveSentRef.current = true;
        recordNativeBreadcrumb("set_call_active_ok");
        if (cancelled || !mountedRef.current) return;
        const effectiveRoute = nativeRoute || audioOutputRef.current;
        if (nativeRoute && nativeRoute !== audioOutputRef.current) {
          setAudioOutput(nativeRoute);
        }
        lastNativeRouteSyncRef.current = {
          route: effectiveRoute,
          callActive: true,
        };
      }

      if (cancelled || !mountedRef.current) return;
      if (initialPhase === "outgoing" && !acquiredStream) {
        setPermissionNotice((prev) => prev || t.callModal.permissionDenied);
        if (nativeCallActiveSentRef.current) {
          nativeCallActiveSentRef.current = false;
          await notifyNativeCallActive(false);
        }
        window.setTimeout(() => {
          if (!cancelled && mountedRef.current && !terminalCleanupTriggeredRef.current) {
            terminalCleanupTriggeredRef.current = true;
            stopAllAppSounds();
            stopAllMediaResources();
            onCloseRef.current(false, false, false);
          }
        }, 1600);
        return;
      }
      if (!isRealFirebasePeer) return;

      if (initialPhase === "outgoing") {
        const offerStream = acquiredStream || new MediaStream();
        const rtcSession = new SurWebRtcCallSession({
          role: "caller",
          callType: initialCallType,
          lowDataMode,
          callbacks: {
            onRemoteStream: handleIncomingRemoteStream,
            onRemoteAccepted: () => {
              if (cancelled || !mountedRef.current) return;
              stopAllAppSounds();
              setPhase("active");
            },
            onRemoteEnded: (status) => {
              if (cancelled || !mountedRef.current) return;
              dismissIncomingCallOverlayNotification(rtcSession.callId);
              void rtcSessionRef.current?.close();
              rtcSessionRef.current = null;
              stopAllMediaResources();
              if (status === "busy") {
                setRemoteEndNotice(t.callModal.callBusy);
                playCallBusyTone(callSoundEnabledRef.current);
                setTimeout(() => {
                  if (mountedRef.current) {
                    setRemoteEndNotice("");
                    onCloseRef.current(false, false, true);
                  }
                }, 1250);
                return;
              }
              if (status === "rejected") {
                setRemoteEndNotice(
                  isVideoRef.current
                    ? t.chatRoom.declinedVideoCall
                    : t.chatRoom.declinedAudioCall
                );
                playCallDeclinedTone(callSoundEnabledRef.current);
                setTimeout(() => {
                  if (mountedRef.current) {
                    setRemoteEndNotice("");
                    onCloseRef.current(false, false, false);
                  }
                }, 950);
                return;
              }
              onCloseRef.current(status === "missed", false, false);
            },
            onConnectionStateChange: (state) => {
              if (mountedRef.current) setRtcState(state);
            },
            onError: (msg) => {
              if (mountedRef.current) {
                const reason = msg || "Outgoing call error";
                callEndReasonRef.current = reason;
                setCallEndReason(reason);
                setPermissionNotice(reason);
                setRtcState("failed");
              }
            },
          },
        });
        rtcSessionRef.current = rtcSession;
        onCallIdReadyRef.current?.(rtcSession.callId);

        try {
          recordNativeBreadcrumb("webrtc_offer_start");
          await rtcSession.startOutgoingCall({
            caller: currentUserRef.current,
            calleeId: peer.id,
            localStream: offerStream,
          });
        } catch (err) {
          if (mountedRef.current) {
            const reason = err instanceof Error ? err.message : "Could not place call";
            callEndReasonRef.current = reason;
            setCallEndReason(reason);
            setPermissionNotice(reason);
            setRtcState("failed");
          }
        }
      }
    };

    void initializeCall().catch((err) => {
      if (!cancelled && mountedRef.current) {
        const reason = err instanceof Error ? err.message : "Call setup error";
        callEndReasonRef.current = reason;
        setCallEndReason(reason);
        setPermissionNotice(reason);
        setRtcState("failed");
      }
    });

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
      if (rtcSessionRef.current) {
        void rtcSessionRef.current.close("ended");
        rtcSessionRef.current = null;
      }
      stopAllMediaResources();
    };
    // Intentionally keyed on peer.id, direction, callId so callType updates (audio -> video)
    // NEVER unmount or hang up an active/incoming call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peer?.id, direction, callId]);

  // Smoothly acquire video tracks if an incoming/active call upgrades from audio -> video
  // without restarting or dropping the WebRTC session.
  useEffect(() => {
    if (!peer || !isVideo || videoUpgradeDoneRef.current) return;
    if (cameraOffRef.current) return;
    const stream = localStreamRef.current;
    const hasVideoTrack = Boolean(stream && stream.getVideoTracks().length > 0);
    if (hasVideoTrack) {
      videoUpgradeDoneRef.current = true;
      return;
    }
    if (phase === "incoming" && autoAcceptRef.current) return;
    if (acceptingRef.current) return;
    videoUpgradeDoneRef.current = true;
    void (async () => {
      recordNativeBreadcrumb("gum_start");
      const upgraded = await acquireMedia({
        wantVideo: true,
        facing: facingMode,
        wantAudio: phaseRef.current !== "incoming",
      });
      if (upgraded) {
        recordNativeBreadcrumb("gum_ok");
      }
      if (
        mountedRef.current &&
        phaseRef.current !== "incoming" &&
        nativeCallActiveSentRef.current &&
        audioOutputRef.current === "earpiece"
      ) {
        const routeRes = await notifyNativeAudioOutput("speaker");
        if (mountedRef.current && routeRes.ok && !routeRes.rolledBack) {
          lastNativeRouteSyncRef.current = {
            route: routeRes.mode,
            callActive: true,
          };
          setAudioOutput(routeRes.mode);
        }
      }
    })();
  }, [peer, isVideo, phase, facingMode, acquireMedia]);

  // Cleanly return to chat screen when a call reaches terminal failure instead of freezing or crashing
  useEffect(() => {
    if (!peer || rtcState !== "failed" || remoteEndNotice) return;
    const timer = window.setTimeout(() => {
      if (!mountedRef.current || terminalCleanupTriggeredRef.current) return;
      terminalCleanupTriggeredRef.current = true;
      dismissIncomingCallOverlayNotification(callId || rtcSessionRef.current?.callId);
      stopAllAppSounds();
      if (rtcSessionRef.current) {
        void rtcSessionRef.current.close("ended");
        rtcSessionRef.current = null;
      }
      stopAllMediaResources();
      onCloseRef.current(
        phaseRef.current === "outgoing",
        false,
        false,
        callEndReasonRef.current || callEndReason || "Call connection failed"
      );
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [peer, rtcState, remoteEndNotice, callId, callEndReason, stopAllMediaResources]);

  // Re-attach live Local & Remote MediaStreams whenever layout swaps between full-screen, corner PiP, or minimized PiP
  useEffect(() => {
    if (localStreamRef.current) {
      attachLocalStreamToVideos(localStreamRef.current);
    }
    if (remoteStreamRef.current) {
      attachRemoteStreamToElements(remoteStreamRef.current);
    }
  }, [
    phase,
    minimized,
    swappedVideo,
    cameraOff,
    hasLiveVideo,
    hasRemoteVideo,
    attachLocalStreamToVideos,
    attachRemoteStreamToElements,
  ]);

  // Sync Mute state directly to live microphone tracks
  useEffect(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    stream.getAudioTracks().forEach((tr) => {
      tr.enabled = !muted;
    });
  }, [muted]);

  // Sync Camera Off state directly to live video tracks
  useEffect(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    stream.getVideoTracks().forEach((tr) => {
      tr.enabled = !cameraOff;
    });
  }, [cameraOff]);

  // Keep <audio> element volume balanced whenever audioOutput changes.
  // Native Android routing is invoked directly (and awaited with rollback) in handleSelectAudioOutput.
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

  // Auto-connect ONLY seeded offline demo contacts so real 2-phone calls wait for actual Answer
  useEffect(() => {
    if (!peer || phase !== "outgoing") return;
    if (!DEMO_AUTO_ANSWER_IDS.has(peer.id)) return;
    const connectTimer = window.setTimeout(() => {
      setPhase("active");
    }, 2600);
    return () => window.clearTimeout(connectTimer);
  }, [peer, phase]);

  // Active call duration timer (MM:SS)
  useEffect(() => {
    if (!peer || phase !== "active") return;
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [peer, phase]);

  // Play loud SUR ringtone + vibration ONLY on receiver (incoming);
  // play soft classic telephone dial tone ("tuuut... tuuut...") ONLY on caller (outgoing) with NO vibration.
  useEffect(() => {
    if (
      !peer ||
      phase === "active" ||
      (phase === "outgoing" && rtcState === "connected") ||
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
    return startCallRingback(callRingtone, callSoundEnabled, vibrationEnabled, callId);
  }, [
    peer,
    callId,
    phase,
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
    dismissIncomingCallOverlayNotification(callId || rtcSessionRef.current?.callId);
    if (rtcSessionRef.current) {
      void rtcSessionRef.current.close(callerTimedOut ? "missed" : "ended");
      rtcSessionRef.current = null;
    }
    stopAllMediaResources();
    onCloseRef.current(callerTimedOut);
  }, [peer, phase, ringElapsed, callId, stopAllMediaResources]);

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

  // Auto-hide bottom video call control bar 3.5s after active call connects; keep visible while ringing/connecting/reconnecting/sheets open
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

  // Auto-minimize into floating PiP when user presses Home / switches away from app
  useEffect(() => {
    if (!peer || phase === "incoming" || appLocked) return;
    const handleVisibility = () => {
      if (document.hidden && !acceptingRef.current) {
        setMinimized(true);
        const videoEl =
          remoteMainVideoRef.current ||
          cornerSelfVideoRef.current ||
          mainSelfVideoRef.current ||
          pipSelfVideoRef.current;
        if (
          isVideo &&
          videoEl &&
          !cameraOff &&
          document.pictureInPictureEnabled &&
          !document.pictureInPictureElement &&
          typeof videoEl.requestPictureInPicture === "function"
        ) {
          videoEl.requestPictureInPicture().catch(() => {});
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [peer, phase, isVideo, cameraOff]);

  // Listen for cross-tab remote call accept/end signals (kept for same-device tab testing & logout cleanup)
  useEffect(() => {
    if (!peer || typeof BroadcastChannel === "undefined") return;
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("sur_call_signal_v1");
      channel.onmessage = (ev) => {
        const data = ev.data as { type?: string; peerId?: string; reason?: string } | null;
        if (!data) return;
        if (data.type === "call:accept" && phase === "outgoing" && isDemoOrGroupPeer) {
          setPhase("active");
        } else if (data.type === "call:end") {
          if (rtcSessionRef.current) {
            void rtcSessionRef.current.close("ended");
            rtcSessionRef.current = null;
          }
          stopAllMediaResources();
          onCloseRef.current(false);
        }
      };
    } catch {
      channel = null;
    }
    return () => {
      try {
        channel?.close();
      } catch {
        // Ignore
      }
    };
  }, [peer, phase, isDemoOrGroupPeer, stopAllMediaResources]);

  const broadcastSignal = useCallback((type: "call:accept" | "call:end") => {
    if (typeof BroadcastChannel === "undefined") return;
    try {
      const ch = new BroadcastChannel("sur_call_signal_v1");
      ch.postMessage({ type, peerId: peer?.id });
      ch.close();
    } catch {
      // Ignore
    }
  }, [peer?.id]);

  const handleEndCall = useCallback(() => {
    const wasMissed = phase === "outgoing";
    const wasDeclined = phase === "incoming";
    const terminalStatus =
      phase === "incoming"
        ? "rejected"
        : phase === "outgoing"
          ? "missed"
          : "ended";
    dismissIncomingCallOverlayNotification(callId || rtcSessionRef.current?.callId);
    stopAllAppSounds();
    if (rtcSessionRef.current) {
      void rtcSessionRef.current.close(terminalStatus);
      rtcSessionRef.current = null;
    }
    broadcastSignal("call:end");
    stopAllMediaResources();
    onClose(wasMissed, wasDeclined);
  }, [broadcastSignal, callId, onClose, phase, stopAllMediaResources]);

  const handleAcceptCall = useCallback(async () => {
    if (acceptingRef.current) return;
    acceptingRef.current = true;
    try {
      setQuickReplyOpen(false);
      setPhase("active");
      broadcastSignal("call:accept");
      dismissIncomingCallOverlayNotification(callId || rtcSessionRef.current?.callId);

      // Stop ringtone synchronously before opening mic/switching Android audio mode.
      stopAllAppSounds();
      if (!mountedRef.current) return;

      // Ensure microphone (+ camera for video calls) is live BEFORE switching Android audio mode.
      // When cold-starting from outside the app on Android 12+, wait briefly once if media fails during Activity transition.
      let stream = localStreamRef.current;
      const hasAudio = Boolean(stream && stream.getAudioTracks().length > 0);
      const needsVideoNow = isVideo && !cameraOffRef.current;
      const hasVideoNow = Boolean(stream && stream.getVideoTracks().length > 0);
      if (!hasAudio || (needsVideoNow && !hasVideoNow)) {
        recordNativeBreadcrumb("gum_start");
        stream = await acquireMedia({
          wantVideo: needsVideoNow,
          facing: facingMode,
          wantAudio: true,
        });
        if (!stream && mountedRef.current) {
          await new Promise((r) => window.setTimeout(r, 380));
          if (mountedRef.current) {
            stream = await acquireMedia({
              wantVideo: needsVideoNow,
              facing: facingMode,
              wantAudio: true,
            });
          }
        }
        if (stream) {
          recordNativeBreadcrumb("gum_ok");
        }
      } else if (stream) {
        enforceCallAudioTrackProcessing(stream);
      }

      if (!mountedRef.current) return;
      recordNativeBreadcrumb("set_call_active_start");
      const nativeRoute = await notifyNativeCallActive(true, isVideo);
      nativeCallActiveSentRef.current = true;
      recordNativeBreadcrumb("set_call_active_ok");
      if (!mountedRef.current) return;
      const effectiveRoute = nativeRoute || audioOutputRef.current;
      if (nativeRoute && nativeRoute !== audioOutputRef.current) {
        setAudioOutput(nativeRoute);
      }
      lastNativeRouteSyncRef.current = {
        route: effectiveRoute,
        callActive: true,
      };

      if (!mountedRef.current) return;
      if (!rtcSessionRef.current && callId && peer && !isDemoOrGroupPeer) {
        rtcSessionRef.current = new SurWebRtcCallSession({
          callId,
          role: "callee",
          callType,
          lowDataMode,
          callbacks: {
            onRemoteStream: (rs) => {
              if (!mountedRef.current) return;
              remoteStreamRef.current = rs;
              const live = rs.getVideoTracks().some((tr) => tr.readyState === "live");
              setHasRemoteVideo(live);
              attachRemoteStreamToElements(rs);
            },
            onRemoteEnded: () => {
              if (!mountedRef.current) return;
              dismissIncomingCallOverlayNotification(callId);
              void rtcSessionRef.current?.close();
              rtcSessionRef.current = null;
              stopAllMediaResources();
              onCloseRef.current(false);
            },
            onConnectionStateChange: (state) => {
              if (mountedRef.current) setRtcState(state);
            },
            onError: (msg) => {
              if (mountedRef.current) {
                const reason = msg || "Incoming call error";
                callEndReasonRef.current = reason;
                setCallEndReason(reason);
                setPermissionNotice(reason);
                setRtcState("failed");
              }
            },
          },
        });
      }
      if (rtcSessionRef.current) {
        try {
          recordNativeBreadcrumb("webrtc_accept_start");
          await rtcSessionRef.current.acceptIncomingCall(
            stream || new MediaStream()
          );
        } catch (firstErr) {
          // Retry once on transient cold-start Firestore/WebRTC race
          if (mountedRef.current && rtcSessionRef.current) {
            await new Promise((r) => window.setTimeout(r, 350));
            try {
              recordNativeBreadcrumb("webrtc_accept_start");
              await rtcSessionRef.current.acceptIncomingCall(
                stream || new MediaStream()
              );
            } catch (retryErr) {
              if (mountedRef.current) {
                const err = retryErr || firstErr;
                const reason =
                  err instanceof Error ? err.message : "Could not accept incoming call";
                callEndReasonRef.current = reason;
                setCallEndReason(reason);
                setPermissionNotice(reason);
                setRtcState("failed");
              }
            }
          }
        }
      } else if (!isDemoOrGroupPeer) {
        const reason = "[no_session] Missing callId for incoming call.";
        callEndReasonRef.current = reason;
        setCallEndReason(reason);
        setPermissionNotice(reason);
        setRtcState("failed");
      }
    } finally {
      acceptingRef.current = false;
    }
  }, [
    acquireMedia,
    attachRemoteStreamToElements,
    broadcastSignal,
    callId,
    callType,
    facingMode,
    isDemoOrGroupPeer,
    isVideo,
    lowDataMode,
    peer,
    stopAllMediaResources,
  ]);

  // Auto-accept immediately when launched from native Android Full-Screen / Heads-Up Answer button
  useEffect(() => {
    if (!peer || !autoAccept || phase !== "incoming") return;
    const key = callId || peer.id;
    if (autoAcceptedForCallRef.current === key) return;
    const delayMs = isNativeAndroidRef.current ? 180 : 0;
    const timer = window.setTimeout(() => {
      if (autoAcceptedForCallRef.current === key) return;
      if (mountedRef.current && phaseRef.current === "incoming") {
        autoAcceptedForCallRef.current = key;
        void handleAcceptCall();
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [peer, autoAccept, phase, callId, handleAcceptCall]);

  // Cleanly end active call when user accepts a Call Waiting call via "End & Answer"
  useEffect(() => {
    const onForceEndForWaiting = () => {
      dismissIncomingCallOverlayNotification(callId || rtcSessionRef.current?.callId);
      stopAllAppSounds();
      if (rtcSessionRef.current) {
        void rtcSessionRef.current.close("ended");
        rtcSessionRef.current = null;
      }
      broadcastSignal("call:end");
      stopAllMediaResources();
    };
    window.addEventListener("sur:force-end-call-for-waiting", onForceEndForWaiting);
    return () => {
      window.removeEventListener("sur:force-end-call-for-waiting", onForceEndForWaiting);
    };
  }, [broadcastSignal, callId, stopAllMediaResources]);

  useEffect(() => {
    const onAutoAccept = (ev: Event) => {
      const detail = (ev as CustomEvent<{ callId?: string }>).detail;
      if (detail?.callId && callId && detail.callId !== callId) return;
      if (phaseRef.current === "incoming" && !acceptingRef.current) {
        void handleAcceptCall();
      }
    };
    window.addEventListener("sur:auto-accept-call", onAutoAccept);
    return () => window.removeEventListener("sur:auto-accept-call", onAutoAccept);
  }, [callId, handleAcceptCall]);

  const handleFlipCamera = useCallback(async () => {
    if (!isVideo) return;
    const nextFacing = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextFacing);
    setCameraOff(false);
    await acquireMedia({
      wantVideo: true,
      facing: nextFacing,
      wantAudio: phase !== "incoming",
    });
  }, [acquireMedia, facingMode, isVideo, phase]);

  const handleToggleCameraOff = useCallback(async () => {
    if (!isVideo) return;
    if (cameraOff) {
      setCameraOff(false);
      if (!localStreamRef.current || localStreamRef.current.getVideoTracks().length === 0) {
        await acquireMedia({
          wantVideo: true,
          facing: facingMode,
          wantAudio: phase !== "incoming",
        });
      }
    } else {
      setCameraOff(true);
    }
  }, [acquireMedia, cameraOff, facingMode, isVideo, phase]);

  const handleSelectAudioOutput = useCallback(
    async (mode: AudioOutputMode, deviceId?: string) => {
      const now = Date.now();
      if (now - lastAudioOutputTapAtRef.current < 280) {
        return;
      }
      lastAudioOutputTapAtRef.current = now;
      const previousMode = audioOutputRef.current;

      if (isNativeAndroidRef.current) {
        if (mode === "bluetooth") {
          const btGranted = await requestNativeBluetoothPermission();
          if (!btGranted) {
            if (mountedRef.current) {
              setPermissionNotice("Bluetooth permission required — kept previous audio output");
            }
            setAudioSheetOpen(false);
            return;
          }
        }
        setAudioOutput(mode);
        if (deviceId) {
          setSelectedSinkId(deviceId);
        } else if (mode !== "bluetooth") {
          setSelectedSinkId("");
        }
        setAudioSheetOpen(false);

        if (nativeCallActiveSentRef.current) {
          const result = await notifyNativeAudioOutput(mode);
          if (!mountedRef.current) return;
          if (!result.ok || result.rolledBack) {
            const restoredMode = result.mode || previousMode;
            lastNativeRouteSyncRef.current = {
              route: restoredMode,
              callActive: true,
            };
            setAudioOutput(restoredMode);
            setPermissionNotice(
              result.error === "bluetooth_permission_missing"
                ? "Bluetooth permission required — kept previous audio output"
                : result.error === "bluetooth_device_unavailable"
                  ? "No Bluetooth audio device connected — kept previous audio output"
                  : `Audio switch failed (${result.error || "rollback"}) — kept ${restoredMode}`
            );
          } else {
            lastNativeRouteSyncRef.current = {
              route: result.mode,
              callActive: true,
            };
            if (result.mode !== mode) {
              setAudioOutput(result.mode);
            }
            setPermissionNotice("");
          }
        }
      } else {
        setAudioOutput(mode);
        if (deviceId) {
          setSelectedSinkId(deviceId);
          void applySinkId(deviceId);
        } else if (mode !== "bluetooth") {
          setSelectedSinkId("");
          void applySinkId("");
        }
        setAudioSheetOpen(false);
      }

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
      }, 140);
    },
    [applySinkId]
  );

  const handleQuickReplySelect = useCallback(
    async (text: string) => {
      setQuickReplyOpen(false);
      if (rtcSessionRef.current) {
        void rtcSessionRef.current.close("rejected");
        rtcSessionRef.current = null;
      }
      broadcastSignal("call:end");
      stopAllMediaResources();
      if (onDeclineWithMessage) {
        await onDeclineWithMessage(text);
      }
      onClose(false, true);
    },
    [broadcastSignal, onClose, onDeclineWithMessage, stopAllMediaResources]
  );

  const handleOpenChatFromIncoming = useCallback(() => {
    setQuickReplyOpen(false);
    if (rtcSessionRef.current) {
      void rtcSessionRef.current.close("rejected");
      rtcSessionRef.current = null;
    }
    broadcastSignal("call:end");
    stopAllMediaResources();
    onClose(false, true);
    onOpenPeerChat?.();
  }, [broadcastSignal, onClose, onOpenPeerChat, stopAllMediaResources]);

  // Android Back button: minimize during active call, or close sheets / decline while ringing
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
              {/* Live remote peer video (when active) or filtered self camera video inside floating PiP */}
              {phase === "active" && hasRemoteVideo ? (
                <video
                  ref={remotePipVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : hasLiveVideo && !cameraOff ? (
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
                  {phase === "active" ? formattedTimer : peer.name}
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
                  onClick={() => setMuted((v) => !v)}
                  aria-label={t.callModal.mute}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    muted ? "bg-white text-slate-900" : "bg-white/20 text-white"
                  }`}
                >
                  {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleToggleCameraOff}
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
                    {phase === "active"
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
                  onClick={() => setMuted((v) => !v)}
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
                    handleSelectAudioOutput(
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
                : phase === "incoming"
                  ? t.callModal.incomingCall
                  : phase === "active"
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
          {lowDataMode && phase === "active" && (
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
                  void acquireMedia({
                    wantVideo: false,
                    facing: "user",
                    wantAudio: true,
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

              {/* Center Translucent Message Button (exact screenshot match) */}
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
                onClick={handleAcceptCall}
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
                onClick={() => setMuted((v) => !v)}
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
                  handleSelectAudioOutput(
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
                  onClick={() => handleSelectAudioOutput("earpiece")}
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
                  onClick={() => handleSelectAudioOutput("speaker")}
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
                        handleSelectAudioOutput("bluetooth", dev.deviceId)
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
                    onClick={() => handleSelectAudioOutput("bluetooth")}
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
  const showSelfFullScreen =
    phase === "incoming" || phase === "outgoing" || swappedVideo;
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
      } bg-slate-950 text-white flex flex-col justify-between overflow-hidden select-none`}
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
      <div className="absolute inset-0 bg-slate-950">
        {showSelfFullScreen ? (
          hasLiveVideo && !cameraOff ? (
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
        ) : hasRemoteVideo ? (
          /* Active Call Live Peer Video Stream */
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
                    {t.callModal.connected} · {formattedTimer}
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
                  {t.callModal.connected} · {formattedTimer}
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
          /* Incoming Video Call Top Header: Caller Photo, Name, Number, SUR VIDEO CALL / Incoming video call... */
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
          /* Outgoing & Active Video Call Top Header: Minimize + Peer & MM:SS Timer + Flip Camera & Bluetooth */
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
                  {phase === "active" ? (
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
                void acquireMedia({
                  wantVideo: true,
                  facing: facingMode,
                  wantAudio: phase !== "incoming",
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
      {phase === "active" && (
        <div
          data-keep-controls="true"
          onClick={() => setSwappedVideo((v) => !v)}
          onDoubleClick={cycleSelfCorner}
          className={`absolute ${cornerPositionClass} z-20 w-28 h-40 sm:w-32 sm:h-44 rounded-2xl overflow-hidden border-2 border-white/40 shadow-[0_12px_32px_rgba(0,0,0,0.45)] bg-slate-900 cursor-pointer active:scale-95 transition-transform`}
        >
          {swappedVideo ? (
            hasRemoteVideo ? (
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
            ) : (
              <div className="w-full h-full bg-[#1268C4] flex flex-col items-center justify-center p-2 text-center">
                <Avatar name={peer.name} src={peer.avatar} size="md" />
                <span className="mt-1.5 text-[11px] font-semibold text-white truncate max-w-full">
                  {peer.name}
                </span>
              </div>
            )
          ) : hasLiveVideo && !cameraOff ? (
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
        {/* Beauty & Glow Filter Selector Tray */}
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
          /* Incoming Video Call Bottom Bar: Decline, Message, Accept */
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
              onClick={handleAcceptCall}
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
          /* Outgoing & Active Video Call Bottom Bar: Mute, Camera Off, Filter, Speaker, Red End Call */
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
              onClick={() => setMuted((v) => !v)}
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

            {/* Small Beauty & Glow Filter Button */}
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
                handleSelectAudioOutput(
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
                onClick={() => handleSelectAudioOutput("earpiece")}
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
                onClick={() => handleSelectAudioOutput("speaker")}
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
                      handleSelectAudioOutput("bluetooth", dev.deviceId)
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
                  onClick={() => handleSelectAudioOutput("bluetooth")}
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
