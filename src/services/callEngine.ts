import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import {
  firebaseAuth,
  firebaseDb,
  isBrowserOffline,
  recoverColdFirebaseAuth,
  waitForFirebaseAuthReady,
  withNetworkTimeout,
} from "./firebaseClient";
import {
  applyAdaptiveRtcBitrates,
  buildRtcConfiguration,
  cleanupCallDocument,
  endCallSignal,
  type CallKind,
  type CallSignalDoc,
  type CallSignalStatus,
  type IceCandidatePayload,
  type WebRtcConnectionState,
} from "./webrtcCallService";
import {
  buildAdaptiveVideoConstraints,
  buildCallAudioConstraints,
  enforceCallAudioTrackProcessing,
} from "../utils/audioClarity";
import { dismissIncomingCallOverlayNotification } from "../utils/notifications";
import {
  checkRecipientAllowsDelivery,
  sendHighPriorityPushBestEffort,
} from "../utils/pushSender";
import { stopAllAppSounds } from "../utils/sound";
import {
  sanitizeUserFacingCallEndReason,
  saveAudioRouteDiagnostic,
  saveCallTimingDiagnostic,
  saveCameraDiagnostic,
  savePushTimingDiagnostic,
} from "../utils/diagnostics";
import type { User } from "../types/chat";

export type CallEngineState =
  | "idle"
  | "outgoing"
  | "incoming"
  | "connecting"
  | "connected"
  | "ended";

export type AudioOutputMode = "earpiece" | "speaker" | "bluetooth";

export interface CallEngineSnapshot {
  state: CallEngineState;
  callId: string;
  peerId: string;
  callType: CallKind;
  direction: "outgoing" | "incoming";
  isNative: boolean;
  isDemoOrGroup: boolean;
  remoteAccepted: boolean;
  muted: boolean;
  cameraOff: boolean;
  facingMode: "user" | "environment";
  hasLiveVideo: boolean;
  hasRemoteVideo: boolean;
  audioOutput: AudioOutputMode;
  requestedRoute: AudioOutputMode;
  actualDevice: string;
  routeDiag: string;
  rtcState: WebRtcConnectionState;
  remoteEndStatus: CallSignalStatus | null;
  errorNotice: string;
  endReason: string;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
}

export interface VideoOverlayLayoutParams {
  visible: boolean;
  minimized: boolean;
  swapped: boolean;
  pipLeftPx: number;
  pipTopPx: number;
  pipWidthPx: number;
  pipHeightPx: number;
}

interface NativeSurBackPlugin {
  prepareIncomingCallEngine?: (opts: {
    callId: string;
    isVideo: boolean;
    lowDataMode: boolean;
  }) => Promise<{ ok?: boolean; state?: string } | void>;
  startOutgoingCallEngine?: (opts: {
    callId: string;
    isVideo: boolean;
    lowDataMode: boolean;
    iceServers?: RTCIceServer[];
  }) => Promise<{ ok?: boolean; state?: string } | void>;
  acceptCallEngine?: (opts: {
    callId: string;
    offerSdp: string;
    isVideo: boolean;
    lowDataMode: boolean;
    iceServers?: RTCIceServer[];
  }) => Promise<{ ok?: boolean; state?: string } | void>;
  applyRemoteAnswerEngine?: (opts: {
    callId: string;
    sdp: string;
  }) => Promise<void>;
  applyRemoteOfferEngine?: (opts: {
    callId: string;
    sdp: string;
  }) => Promise<void>;
  iceRestartEngine?: (opts: {
    callId: string;
  }) => Promise<void>;
  notifyCallUiMounted?: (opts: {
    callId: string;
  }) => Promise<void>;
  signalCallEndedEngine?: (opts: {
    callId: string;
    status: string;
  }) => Promise<void>;
  addRemoteIceCandidateEngine?: (opts: {
    callId: string;
    candidate: string;
    sdpMid?: string;
    sdpMLineIndex?: number;
  }) => Promise<void>;
  endCallEngine?: (opts: {
    callId: string;
    reason?: string;
  }) => Promise<void>;
  setCallMicMuted?: (opts: { muted: boolean }) => Promise<void>;
  setCallCameraEnabled?: (opts: { enabled: boolean }) => Promise<void>;
  switchCallCamera?: () => Promise<void>;
  setCallLowDataMode?: (opts: { lowDataMode: boolean }) => Promise<void>;
  setVideoOverlayLayout?: (opts: VideoOverlayLayoutParams) => Promise<void>;
  setCallActive?: (opts: {
    active: boolean;
    isVideo?: boolean;
    callId?: string;
    phase?: "outgoing" | "incoming" | "connecting" | "connected" | "ended";
  }) => Promise<{ ok?: boolean; route?: AudioOutputMode; state?: string } | void>;
  setAudioOutputMode?: (opts: {
    mode: AudioOutputMode;
  }) => Promise<{
    ok?: boolean;
    mode?: AudioOutputMode | "none";
    rolledBack?: boolean;
    error?: string;
    requestedRoute?: AudioOutputMode;
    actualDevice?: string;
    audioMode?: string;
    speakerphoneOn?: boolean;
    setCommOk?: boolean;
    usedFallback?: boolean;
    hasBuiltinEarpiece?: boolean;
    availDevices?: string;
    routeDiag?: string;
  } | void>;
  getCallEngineState?: () => Promise<{
    state?: string;
    callId?: string;
    hasLocalVideo?: boolean;
    hasRemoteVideo?: boolean;
    route?: AudioOutputMode | "none";
    requestedRoute?: AudioOutputMode;
    actualDevice?: string;
    routeDiag?: string;
    pushTimingDiag?: string;
    cameraDiag?: string;
    callTimingDiag?: string;
  } | void>;
  requestCallPermissions?: (opts: { video: boolean }) => Promise<{
    granted?: boolean;
    audioGranted?: boolean;
    cameraGranted?: boolean;
  }>;
  requestBluetoothPermission?: () => Promise<{ granted?: boolean }>;
}

interface NativeEngineEventDetail {
  type?: string;
  callId?: string;
  state?: CallEngineState;
  reason?: string;
  code?: string;
  message?: string;
  sdpType?: "offer" | "answer";
  sdp?: string;
  isRestart?: boolean;
  candidate?: string;
  sdpMid?: string;
  sdpMLineIndex?: number;
  rtcState?: WebRtcConnectionState;
  hasLocalVideo?: boolean;
  hasRemoteVideo?: boolean;
  ok?: boolean;
  mode?: AudioOutputMode | "none";
  rolledBack?: boolean;
  requestedRoute?: AudioOutputMode;
  actualDevice?: string;
  audioMode?: string;
  speakerphoneOn?: boolean;
  setCommOk?: boolean;
  usedFallback?: boolean;
  hasBuiltinEarpiece?: boolean;
  availDevices?: string;
  routeDiag?: string;
  error?: string;
  isFront?: boolean;
  role?: string;
  answerTappedAt?: number;
  engineStartedAt?: number;
  remoteDescriptionAt?: number;
  iceConnectedAt?: number;
  endedReceivedAt?: number;
}

const DEMO_AUTO_ANSWER_IDS = new Set([
  "user_tariq_bd",
  "user_khalid_sa",
  "user_priya_in",
  "user_omar_ae",
  "user_fatima_pk",
]);

const STALE_CLEANUP_AGE_MS = 5 * 60_000;

function getNativePlugin(): NativeSurBackPlugin | null {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            SurBack?: NativeSurBackPlugin;
          };
        };
      }
    ).Capacitor;
    return cap?.Plugins?.SurBack ?? null;
  } catch {
    return null;
  }
}

export function isNativeCallEngineAvailable(): boolean {
  const plugin = getNativePlugin();
  return Boolean(
    plugin &&
      typeof plugin.startOutgoingCallEngine === "function" &&
      typeof plugin.acceptCallEngine === "function"
  );
}

function generateCallId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `call_${Date.now()}_${rand}`;
}

function sanitizeAvatarForSignal(avatar?: string): string {
  if (!avatar) return "";
  if (avatar.length <= 2048 && /^https?:\/\//i.test(avatar)) {
    return avatar;
  }
  return "";
}

function isCallDocActiveStatus(status: CallSignalStatus): boolean {
  return status === "ringing" || status === "accepted";
}

function optimizeWebSdpForSpeech(sdp: string): string {
  if (!sdp) return sdp;
  try {
    const lines = sdp.split("\r\n");
    let opusPayload: string | null = null;
    for (const line of lines) {
      const m = /^a=rtpmap:(\d+)\s+opus\/48000/i.exec(line);
      if (m) {
        opusPayload = m[1];
        break;
      }
    }
    if (!opusPayload) return sdp;

    const fmtpPrefix = `a=fmtp:${opusPayload} `;
    let foundFmtp = false;
    const nextLines = lines.map((line) => {
      if (!line.startsWith(fmtpPrefix)) return line;
      foundFmtp = true;
      let params = line.slice(fmtpPrefix.length).trim();
      const ensureParam = (key: string, val: string) => {
        const re = new RegExp(`(^|;)\\s*${key}=[^;]*`, "i");
        if (re.test(params)) {
          params = params.replace(re, `$1${key}=${val}`);
        } else {
          params = params ? `${params};${key}=${val}` : `${key}=${val}`;
        }
      };
      ensureParam("useinbandfec", "1");
      ensureParam("usedtx", "1");
      ensureParam("stereo", "0");
      ensureParam("sprop-stereo", "0");
      return `${fmtpPrefix}${params}`;
    });
    return foundFmtp ? nextLines.join("\r\n") : sdp;
  } catch {
    return sdp;
  }
}

function setWebViewVideoTransparencyClass(active: boolean): void {
  if (typeof document === "undefined") return;
  try {
    document.documentElement.classList.toggle("sur-native-video-active", active);
  } catch {
    // Ignore restricted DOM environments
  }
}

class SurCallEngineController {
  private listeners = new Set<(snap: CallEngineSnapshot) => void>();
  private snapshot: CallEngineSnapshot = this.createIdleSnapshot();

  private runToken = 0;
  private acceptInFlight = false;
  private lastRouteSwitchAtMs = 0;
  private lowDataMode = true;
  private unsubCallDoc: Unsubscribe | null = null;
  private unsubRemoteCandidates: Unsubscribe | null = null;
  private seenRemoteCandidateIds = new Set<string>();
  private pendingLocalCandidates: IceCandidatePayload[] = [];
  private callDocSignaled = false;
  private acceptCommitted = false;
  private lastAppliedRemoteAnswerSdp = "";
  private lastAppliedRemoteOfferSdp = "";
  private connectWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private iceRestartSent = false;
  private pendingEndedResetTimer: ReturnType<typeof setTimeout> | null = null;
  private syncCheckInFlight = false;

  // Pending SDP resolvers when waiting for SurCallEngine native thread
  private pendingSdpPromise: {
    callId: string;
    expectedType: "offerCreated" | "answerCreated";
    resolve: (sdp: string) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;

  // Web browser single PeerConnection state (used ONLY when native SurCallEngine is unavailable)
  private webPc: RTCPeerConnection | null = null;
  private webLocalStream: MediaStream | null = null;
  private webRemoteStream: MediaStream | null = null;
  private webPendingRemoteCands: RTCIceCandidateInit[] = [];
  private webRemoteDescriptionApplied = false;
  private webIceRestartAttempted = false;
  private webReconnectTimer: number | null = null;
  private webDemoTimer: ReturnType<typeof setTimeout> | null = null;
  private recordedAnswerTapCallId = "";

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("surCallEngineEvent", (ev) => {
        const detail = (ev as CustomEvent<NativeEngineEventDetail>).detail;
        if (detail) {
          this.handleNativeEngineEvent(detail);
        }
      });
      const resyncOnWake = () => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        void this.syncActiveCallStateFromServer();
      };
      window.addEventListener("focus", resyncOnWake);
      document?.addEventListener?.("visibilitychange", resyncOnWake);
    }
  }

  private createIdleSnapshot(): CallEngineSnapshot {
    return {
      state: "idle",
      callId: "",
      peerId: "",
      callType: "audio",
      direction: "outgoing",
      isNative: isNativeCallEngineAvailable(),
      isDemoOrGroup: false,
      remoteAccepted: false,
      muted: false,
      cameraOff: false,
      facingMode: "user",
      hasLiveVideo: false,
      hasRemoteVideo: false,
      audioOutput: "earpiece",
      requestedRoute: "earpiece",
      actualDevice: "",
      routeDiag: "",
      rtcState: "idle",
      remoteEndStatus: null,
      errorNotice: "",
      endReason: "",
      localStream: null,
      remoteStream: null,
    };
  }

  private emit(): void {
    const snap = { ...this.snapshot };
    for (const cb of Array.from(this.listeners)) {
      try {
        cb(snap);
      } catch {
        // Ignore subscriber exceptions
      }
    }
  }

  private patchSnapshot(partial: Partial<CallEngineSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    this.emit();
  }

  getSnapshot(): CallEngineSnapshot {
    return { ...this.snapshot };
  }

  subscribe(listener: (snap: CallEngineSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener({ ...this.snapshot });
    return () => {
      this.listeners.delete(listener);
    };
  }

  private isDemoOrGroupPeerId(peerId: string): boolean {
    return Boolean(
      peerId && (DEMO_AUTO_ANSWER_IDS.has(peerId) || peerId.startsWith("grp_"))
    );
  }

  recordAnswerTapped(callId: string, answerTappedAt?: number): void {
    const cleanId = (callId || "").trim();
    if (!cleanId) return;
    const explicit = typeof answerTappedAt === "number" && answerTappedAt > 0;
    if (!explicit && this.recordedAnswerTapCallId === cleanId) return;
    this.recordedAnswerTapCallId = cleanId;
    const ts = explicit ? answerTappedAt : Date.now();
    saveCallTimingDiagnostic({
      role: "callee",
      callId: cleanId,
      answerTappedAt: ts,
    });
  }

  notifyUiMounted(callId?: string): void {
    const targetId = (callId || this.snapshot.callId || "").trim();
    void getNativePlugin()?.notifyCallUiMounted?.({ callId: targetId }).catch(() => {});
  }

  private clearConnectWatchdog(): void {
    if (this.connectWatchdogTimer !== null) {
      clearTimeout(this.connectWatchdogTimer);
      this.connectWatchdogTimer = null;
    }
  }

  private startConnectingWatchdog(callId: string, token: number): void {
    if (this.snapshot.isDemoOrGroup || !callId) return;
    this.clearConnectWatchdog();
    const firstWindowMs = 15_000;
    this.connectWatchdogTimer = setTimeout(() => {
      this.connectWatchdogTimer = null;
      if (this.runToken !== token || this.snapshot.callId !== callId) return;
      if (this.snapshot.state !== "connecting") return;

      if (!this.iceRestartSent) {
        this.iceRestartSent = true;
        console.info(`[SUR_CALL_TIMING] 15s connecting timeout -> single ICE restart (${callId})`);
        void this.performSingleIceRestart(callId, token);
        this.connectWatchdogTimer = setTimeout(() => {
          this.connectWatchdogTimer = null;
          if (this.runToken !== token || this.snapshot.callId !== callId) return;
          if (this.snapshot.state === "connecting") {
            console.warn(`[SUR_CALL_TIMING] Final connecting timeout after ICE restart (${callId})`);
            this.patchSnapshot({
              rtcState: "failed",
              errorNotice: "Call connection failed",
              endReason: "Call connection failed",
            });
            setTimeout(() => {
              if (
                this.runToken === token &&
                this.snapshot.callId === callId &&
                this.snapshot.state !== "ended" &&
                this.snapshot.state !== "idle"
              ) {
                void this.endCall("ended", "Call connection failed");
              }
            }, 2200);
          }
        }, firstWindowMs);
      } else {
        this.patchSnapshot({
          rtcState: "failed",
          errorNotice: "Call connection failed",
          endReason: "Call connection failed",
        });
        setTimeout(() => {
          if (
            this.runToken === token &&
            this.snapshot.callId === callId &&
            this.snapshot.state !== "ended" &&
            this.snapshot.state !== "idle"
          ) {
            void this.endCall("ended", "Call connection failed");
          }
        }, 2200);
      }
    }, firstWindowMs);
  }

  private async performSingleIceRestart(callId: string, token: number): Promise<void> {
    if (this.runToken !== token || this.snapshot.callId !== callId) return;
    const plugin = getNativePlugin();
    if (this.snapshot.isNative && plugin?.iceRestartEngine) {
      await plugin.iceRestartEngine({ callId }).catch(() => {});
      return;
    }
    if (!this.webPc) return;
    try {
      this.webIceRestartAttempted = true;
      this.webPc.restartIce?.();
      if (this.snapshot.direction === "outgoing") {
        const rawOffer = await this.webPc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: this.snapshot.callType === "video",
          iceRestart: true,
        });
        if (this.runToken !== token || this.snapshot.callId !== callId || !this.webPc) return;
        const sdp = optimizeWebSdpForSpeech(rawOffer.sdp || "") || rawOffer.sdp || "";
        await this.webPc.setLocalDescription({ type: "offer", sdp });
        if (sdp) {
          await updateDoc(doc(firebaseDb, "calls", callId), {
            offer: { type: "offer", sdp },
            updatedAt: Date.now(),
          }).catch(() => {});
        }
      }
    } catch {
      // Ignore transient ICE restart errors; watchdog final deadline handles unrecoverable failure
    }
  }

  private enqueueOrSendLocalCandidate(
    callId: string,
    role: "caller" | "callee",
    payload: IceCandidatePayload
  ): void {
    if (!callId || !payload.candidate) return;
    if (!this.callDocSignaled) {
      if (this.pendingLocalCandidates.length < 100) {
        this.pendingLocalCandidates.push(payload);
      }
      return;
    }
    const sub = role === "caller" ? "callerCandidates" : "calleeCandidates";
    void addDoc(collection(firebaseDb, "calls", callId, sub), payload).catch(() => {});
  }

  private flushPendingLocalCandidates(callId: string, role: "caller" | "callee"): void {
    this.callDocSignaled = true;
    if (this.pendingLocalCandidates.length === 0 || !callId) return;
    const sub = role === "caller" ? "callerCandidates" : "calleeCandidates";
    const batch = this.pendingLocalCandidates.splice(0);
    for (const payload of batch) {
      void addDoc(collection(firebaseDb, "calls", callId, sub), payload).catch(() => {});
    }
  }

  private async syncActiveCallStateFromServer(): Promise<void> {
    const activeId = this.snapshot.callId;
    const st = this.snapshot.state;
    if (
      this.syncCheckInFlight ||
      !activeId ||
      this.snapshot.isDemoOrGroup ||
      st === "idle" ||
      st === "ended"
    ) {
      return;
    }
    this.syncCheckInFlight = true;
    const token = this.runToken;
    try {
      const snap = await getDoc(doc(firebaseDb, "calls", activeId));
      if (this.runToken !== token || this.snapshot.callId !== activeId) return;
      if (!snap.exists()) {
        stopAllAppSounds();
        this.patchSnapshot({ remoteEndStatus: "ended" });
        await this.endCall(undefined, "remote_deleted_sync");
        return;
      }
      const data = (snap.data() || {}) as Partial<CallSignalDoc>;
      if (data.status && !isCallDocActiveStatus(data.status)) {
        stopAllAppSounds();
        this.patchSnapshot({ remoteEndStatus: data.status });
        await this.endCall(undefined, `remote_${data.status}_sync`);
      }
    } catch {
      // Ignore offline/transient sync check error
    } finally {
      this.syncCheckInFlight = false;
    }
  }

  private handleNativeEngineEvent(detail: NativeEngineEventDetail): void {
    const type = detail.type;
    if (!type) return;

    if (type === "timing") {
      saveCallTimingDiagnostic({
        ...(detail.role ? { role: detail.role } : {}),
        ...(detail.callId ? { callId: detail.callId } : {}),
        ...(typeof detail.answerTappedAt === "number" && detail.answerTappedAt > 0
          ? { answerTappedAt: detail.answerTappedAt }
          : {}),
        ...(typeof detail.engineStartedAt === "number" && detail.engineStartedAt > 0
          ? { engineStartedAt: detail.engineStartedAt }
          : {}),
        ...(typeof detail.remoteDescriptionAt === "number" && detail.remoteDescriptionAt > 0
          ? { remoteDescriptionAt: detail.remoteDescriptionAt }
          : {}),
        ...(typeof detail.iceConnectedAt === "number" && detail.iceConnectedAt > 0
          ? { iceConnectedAt: detail.iceConnectedAt }
          : {}),
        ...(typeof detail.endedReceivedAt === "number" && detail.endedReceivedAt > 0
          ? { endedReceivedAt: detail.endedReceivedAt }
          : {}),
      });
      return;
    }

    if (
      type === "offerCreated" ||
      type === "answerCreated"
    ) {
      if (
        this.pendingSdpPromise &&
        this.pendingSdpPromise.expectedType === type &&
        this.pendingSdpPromise.callId === (detail.callId || "")
      ) {
        const pending = this.pendingSdpPromise;
        this.pendingSdpPromise = null;
        clearTimeout(pending.timer);
        if (detail.sdp && detail.sdp.trim()) {
          pending.resolve(detail.sdp);
        } else {
          pending.reject(new Error(`Empty SDP from native ${type}`));
        }
        return;
      }

      // Renegotiated ICE-restart SDP emitted after initial signaling
      const activeId = this.snapshot.callId;
      if (
        detail.isRestart &&
        detail.sdp &&
        detail.sdp.trim() &&
        activeId &&
        (!detail.callId || detail.callId === activeId) &&
        !this.snapshot.isDemoOrGroup &&
        this.snapshot.state !== "idle" &&
        this.snapshot.state !== "ended"
      ) {
        const fieldKey = type === "offerCreated" ? "offer" : "answer";
        const sdpType = type === "offerCreated" ? "offer" : "answer";
        void updateDoc(doc(firebaseDb, "calls", activeId), {
          [fieldKey]: { type: sdpType, sdp: detail.sdp },
          updatedAt: Date.now(),
        }).catch(() => {});
      }
      return;
    }

    const activeId = this.snapshot.callId;
    if (detail.callId && activeId && detail.callId !== activeId) {
      return;
    }

    if (type === "iceCandidate") {
      if (!activeId || !detail.candidate) return;
      if (
        this.snapshot.state === "idle" ||
        this.snapshot.state === "ended"
      ) {
        return;
      }
      const uid = firebaseAuth.currentUser?.uid;
      if (!uid) return;
      const role = this.snapshot.direction === "outgoing" ? "caller" : "callee";
      const payload: IceCandidatePayload = {
        candidate: String(detail.candidate).slice(0, 2048),
        sdpMid: detail.sdpMid ?? "0",
        sdpMLineIndex:
          typeof detail.sdpMLineIndex === "number" ? detail.sdpMLineIndex : 0,
        usernameFragment: null,
        senderId: uid,
        createdAt: Date.now(),
      };
      this.enqueueOrSendLocalCandidate(activeId, role, payload);
      return;
    }

    if (type === "state") {
      const next = detail.state;
      if (!next) return;
      if (next === "connected") {
        this.clearConnectWatchdog();
        stopAllAppSounds();
        saveCallTimingDiagnostic({ callId: activeId, iceConnectedAt: Date.now() });
        this.patchSnapshot({
          state: "connected",
          rtcState: "connected",
          remoteAccepted: true,
        });
      } else if (next === "connecting") {
        saveCallTimingDiagnostic({ callId: activeId, engineStartedAt: Date.now() });
        if (this.snapshot.state === "outgoing" || this.snapshot.state === "incoming") {
          this.patchSnapshot({
            state: "connecting",
            rtcState: "connecting",
          });
        }
      } else if (next === "ended" && this.snapshot.state !== "ended" && this.snapshot.state !== "idle") {
        this.clearConnectWatchdog();
        saveCallTimingDiagnostic({ callId: activeId, endedReceivedAt: Date.now() });
        this.cleanupFirestoreSubscriptions();
        setWebViewVideoTransparencyClass(false);
        const endToken = this.runToken;
        this.patchSnapshot({
          state: "ended",
          rtcState: "closed",
          endReason: detail.reason || this.snapshot.endReason,
        });
        if (this.pendingEndedResetTimer) {
          clearTimeout(this.pendingEndedResetTimer);
        }
        this.pendingEndedResetTimer = setTimeout(() => {
          this.pendingEndedResetTimer = null;
          if (this.runToken === endToken && this.snapshot.state === "ended") {
            this.snapshot = this.createIdleSnapshot();
            this.emit();
          }
        }, 80);
      }
      return;
    }

    if (type === "connectionState" && detail.rtcState) {
      this.patchSnapshot({ rtcState: detail.rtcState });
      return;
    }

    if (type === "localVideoState") {
      this.patchSnapshot({ hasLiveVideo: Boolean(detail.hasLocalVideo) });
      return;
    }

    if (type === "remoteVideoState") {
      this.patchSnapshot({ hasRemoteVideo: Boolean(detail.hasRemoteVideo) });
      return;
    }

    if (type === "audioRouteChanged" && detail.mode) {
      const requested = detail.requestedRoute || (detail.mode === "none" ? this.snapshot.requestedRoute : detail.mode);
      const actualDev = detail.actualDevice || detail.mode;
      const summary =
        detail.routeDiag ||
        `req=${requested} -> actual=${detail.mode} | dev=${actualDev} | spk=${Boolean(
          detail.speakerphoneOn
        )} | mode=${detail.audioMode || "?"} | fallback=${Boolean(detail.usedFallback)}${
          detail.availDevices ? ` | avail=[${detail.availDevices}]` : ""
        }`;
      saveAudioRouteDiagnostic(summary);
      const safeUiOutput: AudioOutputMode =
        detail.mode === "none" || detail.ok === false
          ? detail.speakerphoneOn
            ? "speaker"
            : this.snapshot.audioOutput
          : detail.mode;
      this.patchSnapshot({
        audioOutput: safeUiOutput,
        requestedRoute: requested,
        actualDevice: actualDev,
        routeDiag: summary,
      });
      return;
    }

    if (type === "cameraSwitched") {
      this.patchSnapshot({
        facingMode: detail.isFront === false ? "environment" : "user",
      });
      return;
    }

    if (type === "cameraError") {
      const camMsg = detail.message || detail.code || "Camera unavailable";
      saveCameraDiagnostic(camMsg);
      this.patchSnapshot({
        hasLiveVideo: false,
        errorNotice: camMsg,
      });
      return;
    }

    if (type === "error") {
      const rawMsg = detail.message || detail.code || "Call error";
      const diagTag = detail.code ? `[${detail.code}] ${rawMsg}` : rawMsg;
      console.warn("SUR native call error:", diagTag);
      if (detail.code && detail.code.includes("camera")) {
        saveCameraDiagnostic(diagTag);
      }
      stopAllAppSounds();
      setWebViewVideoTransparencyClass(false);
      if (
        this.pendingSdpPromise &&
        this.pendingSdpPromise.callId === (detail.callId || activeId)
      ) {
        const pending = this.pendingSdpPromise;
        this.pendingSdpPromise = null;
        clearTimeout(pending.timer);
        pending.reject(new Error(rawMsg));
      }
      const cleanUiMsg =
        sanitizeUserFacingCallEndReason(rawMsg) || "Call connection failed";
      this.patchSnapshot({
        rtcState: "failed",
        errorNotice: cleanUiMsg,
        endReason: cleanUiMsg,
      });
    }
  }

  private waitForNativeSdp(
    callId: string,
    expectedType: "offerCreated" | "answerCreated"
  ): Promise<string> {
    if (this.pendingSdpPromise) {
      clearTimeout(this.pendingSdpPromise.timer);
      this.pendingSdpPromise.reject(new Error("Superseded by new call"));
      this.pendingSdpPromise = null;
    }
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pendingSdpPromise?.callId === callId) {
          this.pendingSdpPromise = null;
          reject(new Error(`Timed out waiting for ${expectedType}`));
        }
      }, 12_000);
      this.pendingSdpPromise = {
        callId,
        expectedType,
        resolve,
        reject,
        timer,
      };
    });
  }

  private cleanupFirestoreSubscriptions(): void {
    if (this.unsubCallDoc) {
      try {
        this.unsubCallDoc();
      } catch {
        // Ignore
      }
      this.unsubCallDoc = null;
    }
    if (this.unsubRemoteCandidates) {
      try {
        this.unsubRemoteCandidates();
      } catch {
        // Ignore
      }
      this.unsubRemoteCandidates = null;
    }
    this.seenRemoteCandidateIds.clear();
  }

  private async waitForAuthSessionQueued(
    token: number,
    maxWaitMs = 24_000
  ): Promise<typeof firebaseAuth.currentUser> {
    if (firebaseAuth.currentUser) return firebaseAuth.currentUser;
    const isCallStillLive = () =>
      this.runToken === token &&
      this.snapshot.state !== "ended" &&
      this.snapshot.state !== "idle";
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline && isCallStillLive()) {
      const remaining = Math.max(500, deadline - Date.now());
      const waited = await waitForFirebaseAuthReady(Math.min(3500, remaining));
      if (waited) return waited;
      if (!isCallStillLive()) {
        return null;
      }
      const recovered = await recoverColdFirebaseAuth();
      if (recovered) return recovered;
      if (Date.now() + 350 < deadline && isCallStillLive()) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
    return firebaseAuth.currentUser;
  }

  private subscribeIncomingCallDoc(cleanCallId: string, token: number): void {
    if (this.unsubCallDoc) {
      try {
        this.unsubCallDoc();
      } catch {
        // Ignore
      }
      this.unsubCallDoc = null;
    }
    const plugin = getNativePlugin();
    const callRef = doc(firebaseDb, "calls", cleanCallId);
    this.unsubCallDoc = onSnapshot(
      callRef,
      async (snap) => {
        if (this.runToken !== token || this.snapshot.callId !== cleanCallId) {
          return;
        }
        if (!snap.exists()) {
          stopAllAppSounds();
          saveCallTimingDiagnostic({ role: "callee", callId: cleanCallId, endedReceivedAt: Date.now() });
          this.patchSnapshot({ remoteEndStatus: "ended" });
          await this.endCall(undefined, "remote_deleted");
          return;
        }
        const data = (snap.data() || {}) as Partial<CallSignalDoc>;
        if (data.status && !isCallDocActiveStatus(data.status)) {
          stopAllAppSounds();
          saveCallTimingDiagnostic({ role: "callee", callId: cleanCallId, endedReceivedAt: Date.now() });
          this.patchSnapshot({ remoteEndStatus: data.status });
          await this.endCall(undefined, `remote_${data.status}`);
          return;
        }
        if (
          data.status === "accepted" &&
          this.acceptCommitted &&
          typeof data.offer?.sdp === "string"
        ) {
          const nextOfferSdp = data.offer.sdp.trim();
          if (nextOfferSdp && nextOfferSdp !== this.lastAppliedRemoteOfferSdp) {
            this.lastAppliedRemoteOfferSdp = nextOfferSdp;
            if (this.snapshot.isNative && plugin?.applyRemoteOfferEngine) {
              await plugin
                .applyRemoteOfferEngine({ callId: cleanCallId, sdp: nextOfferSdp })
                .catch(() => {});
            } else {
              await this.applyWebRemoteOfferForIceRestart(cleanCallId, nextOfferSdp);
            }
          }
        }
      },
      () => {
        // Ignore transient listener errors while waiting for auth/network
      }
    );
  }

  private subscribeRemoteCandidates(callId: string, role: "caller" | "callee"): void {
    if (this.unsubRemoteCandidates) {
      try {
        this.unsubRemoteCandidates();
      } catch {
        // Ignore
      }
      this.unsubRemoteCandidates = null;
    }
    const sub = role === "caller" ? "calleeCandidates" : "callerCandidates";
    const remoteCol = collection(firebaseDb, "calls", callId, sub);
    const activeToken = this.runToken;

    this.unsubRemoteCandidates = onSnapshot(
      remoteCol,
      (snapshot) => {
        if (activeToken !== this.runToken || this.snapshot.callId !== callId) {
          return;
        }
        for (const change of snapshot.docChanges()) {
          if (change.type !== "added") continue;
          if (this.seenRemoteCandidateIds.has(change.doc.id)) continue;
          this.seenRemoteCandidateIds.add(change.doc.id);

          const data = change.doc.data() as Partial<IceCandidatePayload> | undefined;
          if (!data || typeof data.candidate !== "string" || !data.candidate.trim()) {
            continue;
          }

          if (this.snapshot.isNative) {
            const plugin = getNativePlugin();
            void plugin?.addRemoteIceCandidateEngine?.({
              callId,
              candidate: data.candidate,
              sdpMid: typeof data.sdpMid === "string" ? data.sdpMid : "0",
              sdpMLineIndex:
                typeof data.sdpMLineIndex === "number" && data.sdpMLineIndex >= 0
                  ? data.sdpMLineIndex
                  : 0,
            });
          } else {
            void this.enqueueOrAddWebIceCandidate({
              candidate: data.candidate,
              sdpMid: data.sdpMid ?? "0",
              sdpMLineIndex:
                typeof data.sdpMLineIndex === "number" && data.sdpMLineIndex >= 0
                  ? data.sdpMLineIndex
                  : 0,
              usernameFragment: data.usernameFragment ?? undefined,
            });
          }
        }
      },
      () => {
        // Ignore listener error after cleanup
      }
    );
  }

  /**
   * Starts an outgoing call cleanly (Requirement 1: single state machine, double-start impossible).
   */
  async startOutgoing(params: {
    callId?: string;
    caller: User;
    callee: User;
    callType: CallKind;
    lowDataMode: boolean;
    permissionDeniedText: string;
    cameraUnavailableText: string;
  }): Promise<string | null> {
    const isVideo = params.callType === "video";
    const isDemoOrGroup = this.isDemoOrGroupPeerId(params.callee.id);

    // Double-start guard: refuse overlapping start for active/outgoing call
    if (
      this.snapshot.state !== "idle" &&
      this.snapshot.state !== "ended"
    ) {
      if (
        this.snapshot.direction === "outgoing" &&
        this.snapshot.peerId === params.callee.id &&
        this.snapshot.callId
      ) {
        return this.snapshot.callId;
      }
      await this.endCall("ended", "replaced_by_new_outgoing");
    }

    const callId = (params.callId || "").trim() || generateCallId();
    if (this.pendingEndedResetTimer) {
      clearTimeout(this.pendingEndedResetTimer);
      this.pendingEndedResetTimer = null;
    }
    this.clearConnectWatchdog();
    this.runToken += 1;
    const token = this.runToken;
    this.lowDataMode = params.lowDataMode;
    this.acceptCommitted = false;
    this.acceptInFlight = false;
    this.lastAppliedRemoteAnswerSdp = "";
    this.lastAppliedRemoteOfferSdp = "";
    this.pendingLocalCandidates = [];
    this.callDocSignaled = false;
    this.iceRestartSent = false;
    const native = isNativeCallEngineAvailable();
    saveCallTimingDiagnostic({
      role: "caller",
      callId,
      engineStartedAt: Date.now(),
    });

    this.snapshot = {
      state: "outgoing",
      callId,
      peerId: params.callee.id,
      callType: params.callType,
      direction: "outgoing",
      isNative: native,
      isDemoOrGroup,
      remoteAccepted: false,
      muted: false,
      cameraOff: false,
      facingMode: "user",
      hasLiveVideo: native ? false : isVideo,
      hasRemoteVideo: false,
      audioOutput: isVideo ? "speaker" : "earpiece",
      requestedRoute: isVideo ? "speaker" : "earpiece",
      actualDevice: "",
      routeDiag: "",
      rtcState: isDemoOrGroup ? "idle" : "connecting",
      remoteEndStatus: null,
      errorNotice: "",
      endReason: "",
      localStream: null,
      remoteStream: null,
    };
    this.emit();

    const plugin = getNativePlugin();
    if (isDemoOrGroup) {
      if (native) {
        await plugin?.setCallActive
          ?.({ active: true, isVideo, callId, phase: "outgoing" })
          .catch(() => {});
      } else {
        await this.acquireWebMedia(
          { wantVideo: isVideo, wantAudio: true, facing: "user" },
          params.permissionDeniedText,
          params.cameraUnavailableText
        );
      }
      if (DEMO_AUTO_ANSWER_IDS.has(params.callee.id)) {
        if (this.webDemoTimer) clearTimeout(this.webDemoTimer);
        this.webDemoTimer = setTimeout(() => {
          if (this.runToken !== token || this.snapshot.state !== "outgoing") return;
          stopAllAppSounds();
          if (native) {
            void plugin?.setCallActive
              ?.({ active: true, isVideo, callId, phase: "connected" })
              .catch(() => {});
          }
          this.patchSnapshot({
            state: "connected",
            rtcState: "connected",
            remoteAccepted: true,
          });
        }, 2600);
      }
      return callId;
    }

    if (isBrowserOffline()) {
      console.warn("[check_online] No internet connection.");
      this.patchSnapshot({
        rtcState: "failed",
        errorNotice: "No internet connection",
        endReason: "No internet connection",
      });
      return null;
    }

    const activeUser =
      firebaseAuth.currentUser || (await this.waitForAuthSessionQueued(token, 12_000));
    if (this.runToken !== token) return null;
    if (!activeUser) {
      console.warn("[wait_auth] Sign-in session not ready.");
      this.patchSnapshot({
        rtcState: "failed",
        errorNotice: "Unable to connect right now. Please try again.",
        endReason: "Unable to connect right now",
      });
      return null;
    }

    const uid = activeUser.uid || params.caller.id;
    const callSentAt = Date.now();
    savePushTimingDiagnostic({ role: "caller", callId, callSentAt });
    // Run block check in parallel with permissions & WebRTC offer creation (never sequentially after SDP)
    const deliveryGatePromise = checkRecipientAllowsDelivery(params.callee.id);

    if (plugin?.requestCallPermissions) {
      try {
        const perm = await plugin.requestCallPermissions({ video: isVideo });
        if (this.runToken !== token) return null;
        if (perm?.audioGranted === false || perm?.granted === false) {
          this.patchSnapshot({
            rtcState: "failed",
            errorNotice: params.permissionDeniedText,
            endReason: params.permissionDeniedText,
          });
          return null;
        }
        if (isVideo && perm?.cameraGranted === false) {
          saveCameraDiagnostic("outgoing_camera_permission_denied");
          this.patchSnapshot({
            hasLiveVideo: false,
            errorNotice: params.cameraUnavailableText,
          });
        }
      } catch {
        // Proceed cleanly
      }
    }

    let offerSdp = "";

    try {
      if (native && plugin?.startOutgoingCallEngine) {
        const rtcCfg = buildRtcConfiguration();
        const sdpPromise = this.waitForNativeSdp(callId, "offerCreated");
        const startedRes = await plugin.startOutgoingCallEngine({
          callId,
          isVideo,
          lowDataMode: params.lowDataMode,
          iceServers: rtcCfg.iceServers,
        });
        if (this.runToken !== token) {
          if (this.pendingSdpPromise?.callId === callId) {
            clearTimeout(this.pendingSdpPromise.timer);
            this.pendingSdpPromise = null;
          }
          return null;
        }
        if (startedRes && startedRes.ok === false) {
          if (this.pendingSdpPromise?.callId === callId) {
            clearTimeout(this.pendingSdpPromise.timer);
            this.pendingSdpPromise = null;
          }
          this.patchSnapshot({
            rtcState: "failed",
            errorNotice: "Could not start outgoing call",
            endReason: "Could not start outgoing call",
          });
          return null;
        }
        const [resolvedSdp, gate] = await Promise.all([sdpPromise, deliveryGatePromise]);
        offerSdp = resolvedSdp;
        if (this.runToken !== token) return null;
        if (!gate.allowed) {
          console.warn("[recipient_check] Call could not be completed.");
          this.patchSnapshot({
            rtcState: "failed",
            errorNotice: "Call could not be completed",
            endReason: "Call could not be completed",
          });
          await this.endCall("ended", "recipient_blocked");
          return null;
        }
      } else {
        const stream = await this.acquireWebMedia(
          { wantVideo: isVideo, wantAudio: true, facing: "user" },
          params.permissionDeniedText,
          params.cameraUnavailableText
        );
        if (this.runToken !== token || !stream) {
          this.patchSnapshot({
            rtcState: "failed",
            errorNotice: this.snapshot.errorNotice || params.permissionDeniedText,
            endReason: params.permissionDeniedText,
          });
          return null;
        }
        const [createdOffer, gate] = await Promise.all([
          this.createWebOffer(callId, isVideo, stream),
          deliveryGatePromise,
        ]);
        offerSdp = createdOffer;
        if (this.runToken !== token) return null;
        if (!gate.allowed) {
          console.warn("[recipient_check] Call could not be completed.");
          this.patchSnapshot({
            rtcState: "failed",
            errorNotice: "Call could not be completed",
            endReason: "Call could not be completed",
          });
          await this.endCall("ended", "recipient_blocked");
          return null;
        }
      }

      if (this.runToken !== token) return null;

      const now = Date.now();
      const callDoc: CallSignalDoc = {
        id: callId,
        callerId: uid,
        calleeId: params.callee.id,
        participantIds: [uid, params.callee.id],
        callerName: (params.caller.name || "SUR User").slice(0, 60),
        callerPhone: (params.caller.phone || "").slice(0, 24),
        callerAvatar: sanitizeAvatarForSignal(params.caller.avatar),
        callType: params.callType,
        status: "ringing",
        offer: {
          type: "offer",
          sdp: offerSdp,
        },
        createdAt: now,
        updatedAt: now,
      };

      // Background-clean stale ringing docs from this caller
      void getDocs(
        query(collection(firebaseDb, "calls"), where("callerId", "==", uid), limit(20))
      )
        .then((snap) => {
          for (const d of snap.docs) {
            if (d.id === callId) continue;
            const prev = d.data() as Partial<CallSignalDoc>;
            if (
              prev.status === "ringing" ||
              now - (prev.updatedAt || 0) > STALE_CLEANUP_AGE_MS
            ) {
              void cleanupCallDocument(d.id);
            }
          }
        })
        .catch(() => {});

      const callRef = doc(firebaseDb, "calls", callId);
      await withNetworkTimeout(setDoc(callRef, callDoc), 15_000, "Call setup");
      if (this.runToken !== token) return null;

      this.flushPendingLocalCandidates(callId, "caller");

      sendHighPriorityPushBestEffort({
        type: "call",
        targetUserId: params.callee.id,
        data: {
          callId,
          callerId: uid,
          callerName: callDoc.callerName,
          callerPhone: callDoc.callerPhone || "",
          callType: params.callType,
          callSentAt: String(callSentAt),
          callerAvatar:
            callDoc.callerAvatar && callDoc.callerAvatar.startsWith("http")
              ? callDoc.callerAvatar.slice(0, 480)
              : "",
        },
      });

      this.subscribeRemoteCandidates(callId, "caller");

      this.unsubCallDoc = onSnapshot(
        callRef,
        async (snap) => {
          if (this.runToken !== token || this.snapshot.callId !== callId) return;
          if (!snap.exists()) {
            stopAllAppSounds();
            saveCallTimingDiagnostic({ role: "caller", callId, endedReceivedAt: Date.now() });
            this.patchSnapshot({ remoteEndStatus: "ended" });
            await this.endCall(undefined, "remote_deleted");
            return;
          }
          const data = (snap.data() || {}) as Partial<CallSignalDoc>;
          const status = data.status;

          if (status && !isCallDocActiveStatus(status)) {
            stopAllAppSounds();
            saveCallTimingDiagnostic({ role: "caller", callId, endedReceivedAt: Date.now() });
            this.patchSnapshot({ remoteEndStatus: status });
            await this.endCall(undefined, `remote_${status}`);
            return;
          }

          const remoteAnswerSdp =
            typeof data.answer?.sdp === "string" ? data.answer.sdp.trim() : "";
          if (remoteAnswerSdp && remoteAnswerSdp !== this.lastAppliedRemoteAnswerSdp) {
            this.lastAppliedRemoteAnswerSdp = remoteAnswerSdp;
            saveCallTimingDiagnostic({
              role: "caller",
              callId,
              remoteDescriptionAt: Date.now(),
            });
            // Requirement 5: stop dialtone/ringtone SYNCHRONOUSLY BEFORE microphone capture starts
            stopAllAppSounds();
            this.patchSnapshot({
              remoteAccepted: true,
              state: this.snapshot.state === "connected" ? "connected" : "connecting",
            });
            if (this.snapshot.state !== "connected") {
              this.startConnectingWatchdog(callId, token);
            }
            if (this.snapshot.isNative) {
              await getNativePlugin()?.applyRemoteAnswerEngine?.({
                callId,
                sdp: remoteAnswerSdp,
              });
            } else {
              await this.applyWebRemoteAnswer(remoteAnswerSdp);
            }
          }
        },
        (err) => {
          if (this.runToken !== token) return;
          const msg = err?.message || "Call signaling error";
          this.patchSnapshot({
            rtcState: "failed",
            errorNotice: msg,
            endReason: msg,
          });
        }
      );

      return callId;
    } catch (err) {
      stopAllAppSounds();
      setWebViewVideoTransparencyClass(false);
      if (this.runToken === token) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : "Could not start outgoing call";
        this.patchSnapshot({
          rtcState: "failed",
          errorNotice: this.snapshot.errorNotice || msg,
          endReason: this.snapshot.endReason || msg,
        });
      }
      return null;
    }
  }

  /**
   * Prepares an incoming call without activating microphone capture yet.
   * For video calls, starts camera self-preview cleanly.
   */
  async prepareIncoming(params: {
    callId?: string;
    caller: User;
    callType: CallKind;
    lowDataMode: boolean;
    autoAccept?: boolean;
    cameraUnavailableText: string;
  }): Promise<void> {
    const cleanCallId = (params.callId || "").trim() || `inc_${params.caller.id}`;
    const isVideo = params.callType === "video";
    const isDemoOrGroup = this.isDemoOrGroupPeerId(params.caller.id);

    if (
      this.snapshot.state !== "idle" &&
      this.snapshot.state !== "ended"
    ) {
      if (this.snapshot.callId === cleanCallId) {
        if (isVideo && this.snapshot.callType !== "video") {
          this.patchSnapshot({
            callType: "video",
            audioOutput: "speaker",
            requestedRoute: "speaker",
          });
          const upgradePlugin = getNativePlugin();
          if (this.snapshot.isNative && !isDemoOrGroup && upgradePlugin?.prepareIncomingCallEngine) {
            await upgradePlugin
              .prepareIncomingCallEngine({
                callId: cleanCallId,
                isVideo: true,
                lowDataMode: params.lowDataMode,
              })
              .catch(() => {});
          }
        } else if (this.snapshot.isNative && !isDemoOrGroup) {
          const statePlugin = getNativePlugin();
          void statePlugin?.getCallEngineState?.().then((st) => {
            if (this.snapshot.callId === cleanCallId && st?.hasLocalVideo && !this.snapshot.hasLiveVideo) {
              this.patchSnapshot({
                hasLiveVideo: true,
                ...(st.hasRemoteVideo ? { hasRemoteVideo: true } : {}),
              });
            }
          }).catch(() => {});
        }
        return;
      }
      await this.endCall("ended", "replaced_by_new_incoming");
    }

    if (this.pendingEndedResetTimer) {
      clearTimeout(this.pendingEndedResetTimer);
      this.pendingEndedResetTimer = null;
    }
    this.clearConnectWatchdog();
    this.runToken += 1;
    const token = this.runToken;
    this.lowDataMode = params.lowDataMode;
    this.acceptCommitted = false;
    this.acceptInFlight = false;
    this.lastAppliedRemoteAnswerSdp = "";
    this.lastAppliedRemoteOfferSdp = "";
    this.pendingLocalCandidates = [];
    this.callDocSignaled = false;
    this.iceRestartSent = false;
    const native = isNativeCallEngineAvailable();

    this.snapshot = {
      state: "incoming",
      callId: cleanCallId,
      peerId: params.caller.id,
      callType: params.callType,
      direction: "incoming",
      isNative: native,
      isDemoOrGroup,
      remoteAccepted: false,
      muted: false,
      cameraOff: false,
      facingMode: "user",
      hasLiveVideo: native ? false : isVideo,
      hasRemoteVideo: false,
      audioOutput: isVideo ? "speaker" : "earpiece",
      requestedRoute: isVideo ? "speaker" : "earpiece",
      actualDevice: "",
      routeDiag: "",
      rtcState: "idle",
      remoteEndStatus: null,
      errorNotice: "",
      endReason: "",
      localStream: null,
      remoteStream: null,
    };
    this.emit();

    const plugin = getNativePlugin();
    if (!isDemoOrGroup && params.callId) {
      // Immediately watch Firestore doc so remote hangup/cancel & ICE-restart offers arrive cleanly
      this.subscribeIncomingCallDoc(cleanCallId, token);
    }

    if (native && isDemoOrGroup && plugin?.setCallActive) {
      await plugin
        .setCallActive({
          active: true,
          isVideo,
          callId: cleanCallId,
          phase: "incoming",
        })
        .catch(() => {});
    } else if (native && !isDemoOrGroup && plugin?.prepareIncomingCallEngine) {
      const prepPromise = plugin
        .prepareIncomingCallEngine({
          callId: cleanCallId,
          isVideo,
          lowDataMode: params.lowDataMode,
        })
        .then(() => plugin.getCallEngineState?.())
        .then((st) => {
          if (
            this.runToken === token &&
            this.snapshot.callId === cleanCallId &&
            st?.hasLocalVideo &&
            !this.snapshot.hasLiveVideo
          ) {
            this.patchSnapshot({
              hasLiveVideo: true,
              ...(st.hasRemoteVideo ? { hasRemoteVideo: true } : {}),
            });
          }
        })
        .catch(() => {});
      if (!params.autoAccept) {
        await prepPromise;
      }
    } else if (!native && isVideo && !params.autoAccept) {
      await this.acquireWebMedia(
        { wantVideo: true, wantAudio: false, facing: "user" },
        "",
        params.cameraUnavailableText
      );
    }
  }

  /**
   * Accepts an active incoming call cleanly (double-accept guarded).
   * Stops ringtone BEFORE microphone starts and ensures video track is attached BEFORE answer.
   */
  async acceptIncoming(params?: {
    permissionDeniedText?: string;
    cameraUnavailableText?: string;
  }): Promise<boolean> {
    if (this.acceptInFlight || this.acceptCommitted || this.snapshot.state === "connected") {
      return true;
    }
    if (
      !this.snapshot.callId ||
      (this.snapshot.state !== "incoming" &&
        !(this.snapshot.state === "connecting" && this.snapshot.direction === "incoming"))
    ) {
      return false;
    }

    this.acceptInFlight = true;
    const token = this.runToken;
    const callId = this.snapshot.callId;
    const isVideo = this.snapshot.callType === "video";
    const isDemoOrGroup = this.snapshot.isDemoOrGroup;
    const permDeniedMsg =
      params?.permissionDeniedText || "Microphone permission denied.";
    const camUnavailMsg =
      params?.cameraUnavailableText || "Camera unavailable.";

    try {
      this.recordAnswerTapped(callId);
      saveCallTimingDiagnostic({
        role: "callee",
        callId,
        engineStartedAt: Date.now(),
      });
      // Stop ringtone & notification synchronously BEFORE opening microphone
      stopAllAppSounds();
      dismissIncomingCallOverlayNotification(callId);
      this.patchSnapshot({
        state: "connecting",
        rtcState: isDemoOrGroup ? "connected" : "connecting",
        remoteAccepted: isDemoOrGroup,
      });

      const plugin = getNativePlugin();
      if (isDemoOrGroup) {
        this.acceptCommitted = true;
        if (this.snapshot.isNative) {
          await plugin?.setCallActive
            ?.({ active: true, isVideo, callId, phase: "connected" })
            .catch(() => {});
        } else {
          await this.acquireWebMedia(
            { wantVideo: isVideo, wantAudio: true, facing: "user" },
            permDeniedMsg,
            camUnavailMsg
          );
        }
        if (this.runToken === token) {
          this.patchSnapshot({ state: "connected", rtcState: "connected", remoteAccepted: true });
        }
        return true;
      }

      if (isBrowserOffline()) {
        console.warn("[check_online] No internet connection.");
        this.patchSnapshot({
          rtcState: "failed",
          errorNotice: "No internet connection",
          endReason: "No internet connection",
        });
        return false;
      }

      const callRef = doc(firebaseDb, "calls", callId);
      const fetchCallDocWithRetry = async () => {
        try {
          return await withNetworkTimeout(getDoc(callRef), 10_000, "Call answer");
        } catch {
          await new Promise((r) => setTimeout(r, 300));
          if (this.runToken !== token) return null;
          try {
            return await withNetworkTimeout(getDoc(callRef), 10_000, "Call answer");
          } catch {
            await new Promise((r) => setTimeout(r, 700));
            if (this.runToken !== token) return null;
            return await withNetworkTimeout(getDoc(callRef), 10_000, "Call answer");
          }
        }
      };

      const permPromise = plugin?.requestCallPermissions
        ? plugin.requestCallPermissions({ video: isVideo }).catch(() => null)
        : Promise.resolve(null);

      const neededAuthWait = !firebaseAuth.currentUser;
      if (!neededAuthWait) {
        // Warm auth: subscribe caller ICE candidates & fetch call doc concurrently with permission check
        this.subscribeRemoteCandidates(callId, "callee");
      }

      const docFetchEarlyPromise = neededAuthWait ? null : fetchCallDocWithRetry();
      const authPromise = neededAuthWait
        ? this.waitForAuthSessionQueued(token, 24_000)
        : Promise.resolve(firebaseAuth.currentUser);

      const [perms, activeUser] = await Promise.all([permPromise, authPromise]);
      if (this.runToken !== token) return false;

      if (perms?.audioGranted === false || perms?.granted === false) {
        this.patchSnapshot({
          rtcState: "failed",
          errorNotice: permDeniedMsg,
          endReason: permDeniedMsg,
        });
        return false;
      }
      if (isVideo && perms?.cameraGranted === false) {
        saveCameraDiagnostic("incoming_camera_permission_denied");
        this.patchSnapshot({
          hasLiveVideo: false,
          errorNotice: camUnavailMsg,
        });
      }

      if (!activeUser) {
        console.warn("[wait_auth] Sign-in session not ready on cold start.");
        this.patchSnapshot({
          rtcState: "failed",
          errorNotice: "Connection timed out. Please try again.",
          endReason: "Connection timed out",
        });
        return false;
      }
      if (neededAuthWait) {
        this.subscribeIncomingCallDoc(callId, token);
        this.subscribeRemoteCandidates(callId, "callee");
      }

      const snap = docFetchEarlyPromise
        ? await docFetchEarlyPromise
        : await fetchCallDocWithRetry();

      if (this.runToken !== token || !snap) return false;
      if (!snap.exists()) {
        this.patchSnapshot({
          remoteEndStatus: "ended",
          endReason: "Call was cancelled",
        });
        await this.endCall(undefined, "call_missing");
        return false;
      }

      const data = (snap.data() || {}) as Partial<CallSignalDoc>;
      if (data.status && !isCallDocActiveStatus(data.status)) {
        this.patchSnapshot({
          remoteEndStatus: data.status,
          endReason: `Call ${data.status}`,
        });
        await this.endCall(undefined, `already_${data.status}`);
        return false;
      }

      const offerSdp =
        typeof data.offer?.sdp === "string" ? data.offer.sdp.trim() : "";
      if (!offerSdp) {
        console.warn("[check_offer] Missing caller SDP offer.");
        this.patchSnapshot({
          rtcState: "failed",
          errorNotice: "Could not connect call",
          endReason: "Could not connect call",
        });
        return false;
      }

      this.lastAppliedRemoteOfferSdp = offerSdp;
      saveCallTimingDiagnostic({
        role: "callee",
        callId,
        remoteDescriptionAt: Date.now(),
      });

      let answerSdp = "";
      if (this.snapshot.isNative && plugin?.acceptCallEngine) {
        const rtcCfg = buildRtcConfiguration();
        const sdpPromise = this.waitForNativeSdp(callId, "answerCreated");
        const acceptedRes = await plugin.acceptCallEngine({
          callId,
          offerSdp,
          isVideo,
          lowDataMode: this.lowDataMode,
          iceServers: rtcCfg.iceServers,
        });
        if (this.runToken !== token) return false;
        if (acceptedRes && acceptedRes.ok === false) {
          const msg = "Could not initialize call engine";
          this.patchSnapshot({
            rtcState: "failed",
            errorNotice: msg,
            endReason: msg,
          });
          return false;
        }
        answerSdp = await sdpPromise;
      } else {
        const stream = await this.acquireWebMedia(
          { wantVideo: isVideo, wantAudio: true, facing: "user" },
          permDeniedMsg,
          camUnavailMsg
        );
        if (this.runToken !== token || !stream) {
          this.patchSnapshot({
            rtcState: "failed",
            errorNotice: this.snapshot.errorNotice || permDeniedMsg,
            endReason: permDeniedMsg,
          });
          return false;
        }
        answerSdp = await this.createWebAnswer(callId, offerSdp, isVideo, stream);
      }

      if (this.runToken !== token) return false;

      await withNetworkTimeout(
        updateDoc(callRef, {
          status: "accepted",
          answer: {
            type: "answer",
            sdp: answerSdp,
          },
          updatedAt: Date.now(),
        }),
        12_000,
        "Accept call"
      );

      this.acceptCommitted = true;
      this.flushPendingLocalCandidates(callId, "callee");
      this.startConnectingWatchdog(callId, token);
      return true;
    } catch (err) {
      if (this.runToken === token) {
        const msg =
          err instanceof Error ? err.message : "Could not accept incoming call";
        this.patchSnapshot({
          rtcState: "failed",
          errorNotice: msg,
          endReason: msg,
        });
      }
      return false;
    } finally {
      this.acceptInFlight = false;
    }
  }

  async retryMediaPermission(opts: {
    wantVideo: boolean;
    permissionDeniedText: string;
    cameraUnavailableText: string;
  }): Promise<void> {
    if (this.snapshot.isNative) {
      const plugin = getNativePlugin();
      const res = await plugin?.requestCallPermissions?.({
        video: opts.wantVideo,
      });
      if (res?.granted) {
        this.patchSnapshot({ errorNotice: "" });
      }
      return;
    }
    await this.acquireWebMedia(
      {
        wantVideo: opts.wantVideo,
        wantAudio: this.snapshot.state !== "incoming",
        facing: this.snapshot.facingMode,
      },
      opts.permissionDeniedText,
      opts.cameraUnavailableText
    );
  }

  setMuted(muted: boolean): void {
    this.patchSnapshot({ muted });
    if (this.snapshot.isNative) {
      void getNativePlugin()?.setCallMicMuted?.({ muted });
    } else if (this.webLocalStream) {
      this.webLocalStream.getAudioTracks().forEach((tr) => {
        tr.enabled = !muted;
      });
    }
  }

  async setCameraOff(off: boolean): Promise<void> {
    this.patchSnapshot({ cameraOff: off });
    if (this.snapshot.isNative) {
      void getNativePlugin()?.setCallCameraEnabled?.({ enabled: !off });
      return;
    }
    if (this.webLocalStream) {
      this.webLocalStream.getVideoTracks().forEach((tr) => {
        tr.enabled = !off;
      });
    }
  }

  async flipCamera(): Promise<void> {
    const nextFacing =
      this.snapshot.facingMode === "user" ? "environment" : "user";
    this.patchSnapshot({ facingMode: nextFacing, cameraOff: false });
    if (this.snapshot.isNative) {
      void getNativePlugin()?.switchCallCamera?.();
      return;
    }
    const stream = await this.acquireWebMedia(
      {
        wantVideo: true,
        wantAudio: this.snapshot.state !== "incoming",
        facing: nextFacing,
      },
      "",
      ""
    );
    if (stream && this.webPc) {
      const newVideo = stream.getVideoTracks()[0];
      if (newVideo) {
        const sender = this.webPc
          .getSenders()
          .find((s) => s.track?.kind === "video");
        if (sender) {
          await sender.replaceTrack(newVideo).catch(() => {});
        }
      }
    }
  }

  async setAudioOutput(mode: AudioOutputMode): Promise<{
    ok: boolean;
    mode: AudioOutputMode;
    error?: string;
    requestedRoute?: AudioOutputMode;
    actualDevice?: string;
    usedFallback?: boolean;
  }> {
    const now = Date.now();
    if (now - this.lastRouteSwitchAtMs < 280) {
      return {
        ok: true,
        mode: this.snapshot.audioOutput,
        requestedRoute: this.snapshot.requestedRoute,
        actualDevice: this.snapshot.actualDevice,
      };
    }
    this.lastRouteSwitchAtMs = now;
    const prevMode = this.snapshot.audioOutput;
    const plugin = getNativePlugin();

    if (this.snapshot.isNative && plugin?.setAudioOutputMode) {
      if (mode === "bluetooth" && plugin.requestBluetoothPermission) {
        const bt = await plugin.requestBluetoothPermission();
        if (!bt?.granted) {
          return {
            ok: false,
            mode: prevMode,
            error: "bluetooth_permission_missing",
            requestedRoute: mode,
            actualDevice: this.snapshot.actualDevice,
          };
        }
      }
      this.patchSnapshot({ requestedRoute: mode });
      const res = await plugin.setAudioOutputMode({ mode }).catch(() => null);
      if (res && typeof res === "object") {
        const rawApplied = (res.mode || prevMode) as AudioOutputMode | "none";
        const requested = (res.requestedRoute || mode) as AudioOutputMode;
        const actualDev = res.actualDevice || rawApplied;
        const summary =
          res.routeDiag ||
          `req=${requested} -> actual=${rawApplied} | dev=${actualDev} | spk=${Boolean(
            res.speakerphoneOn
          )} | mode=${res.audioMode || "?"} | fallback=${Boolean(res.usedFallback)}${
            res.availDevices ? ` | avail=[${res.availDevices}]` : ""
          }`;
        saveAudioRouteDiagnostic(summary);
        const failed = res.ok === false || res.rolledBack || rawApplied === "none";
        const safeUiOutput: AudioOutputMode =
          rawApplied === "none" || res.ok === false || res.rolledBack
            ? res.speakerphoneOn
              ? "speaker"
              : prevMode
            : rawApplied;
        this.patchSnapshot({
          audioOutput: safeUiOutput,
          requestedRoute: requested,
          actualDevice: actualDev,
          routeDiag: summary,
        });
        if (failed) {
          return {
            ok: false,
            mode: safeUiOutput,
            error: res.error || (rawApplied === "none" ? "actual_device_none" : "rollback"),
            requestedRoute: requested,
            actualDevice: actualDev,
            usedFallback: res.usedFallback,
          };
        }
        return {
          ok: true,
          mode: safeUiOutput,
          requestedRoute: requested,
          actualDevice: actualDev,
          usedFallback: res.usedFallback,
        };
      }
      return { ok: false, mode: prevMode, error: "route_no_response", requestedRoute: mode };
    }

    const webSummary = `req=${mode} -> actual=${mode} [web_sink]`;
    saveAudioRouteDiagnostic(webSummary);
    this.patchSnapshot({
      audioOutput: mode,
      requestedRoute: mode,
      actualDevice: "web_sink",
      routeDiag: webSummary,
    });
    return {
      ok: true,
      mode,
      requestedRoute: mode,
      actualDevice: "web_sink",
    };
  }

  syncVideoLayout(layout: VideoOverlayLayoutParams): void {
    if (!this.snapshot.isNative) {
      setWebViewVideoTransparencyClass(false);
      return;
    }
    const show =
      layout.visible &&
      this.snapshot.callType === "video" &&
      this.snapshot.state !== "idle" &&
      this.snapshot.state !== "ended";
    setWebViewVideoTransparencyClass(show);
    void getNativePlugin()?.setVideoOverlayLayout?.({
      ...layout,
      visible: show,
    });
  }

  updateLowDataMode(lowDataMode: boolean): void {
    this.lowDataMode = lowDataMode;
    if (this.snapshot.isNative) {
      void getNativePlugin()?.setCallLowDataMode?.({ lowDataMode });
    } else if (this.webPc) {
      void applyAdaptiveRtcBitrates(this.webPc, lowDataMode);
    }
  }

  /**
   * Ends the current call and releases EVERY resource (PeerConnection, tracks, capturer,
   * renderer, audio focus, Firestore watchers, and dial tones) before returning to idle.
   */
  async endCall(
    signalTerminalStatus?: Extract<
      CallSignalStatus,
      "ended" | "rejected" | "missed" | "busy"
    >,
    reason = "ended"
  ): Promise<void> {
    const activeCallId = this.snapshot.callId;
    const activePeerId = this.snapshot.peerId;
    const isCaller = this.snapshot.direction === "outgoing";
    const isDemoOrGroup = this.snapshot.isDemoOrGroup;
    const wasIdle = this.snapshot.state === "idle";

    if (this.pendingEndedResetTimer) {
      clearTimeout(this.pendingEndedResetTimer);
      this.pendingEndedResetTimer = null;
    }
    this.clearConnectWatchdog();
    this.runToken += 1;
    const endToken = this.runToken;
    this.acceptInFlight = false;
    this.acceptCommitted = false;
    this.callDocSignaled = false;
    this.pendingLocalCandidates = [];
    this.iceRestartSent = false;
    this.lastAppliedRemoteAnswerSdp = "";
    this.lastAppliedRemoteOfferSdp = "";

    if (this.webDemoTimer) {
      clearTimeout(this.webDemoTimer);
      this.webDemoTimer = null;
    }

    if (this.pendingSdpPromise) {
      clearTimeout(this.pendingSdpPromise.timer);
      this.pendingSdpPromise = null;
    }

    stopAllAppSounds();
    if (activeCallId) {
      dismissIncomingCallOverlayNotification(activeCallId);
      saveCallTimingDiagnostic({
        callId: activeCallId,
        endedReceivedAt: Date.now(),
      });
    }

    this.cleanupFirestoreSubscriptions();
    this.closeWebRtcResources();
    setWebViewVideoTransparencyClass(false);

    const plugin = getNativePlugin();
    if (plugin?.endCallEngine && (activeCallId || reason === "user_hangup")) {
      void plugin.endCallEngine({ callId: activeCallId, reason }).catch(() => {});
    } else if (plugin?.setCallActive && (activeCallId || reason === "user_hangup")) {
      void plugin
        .setCallActive({
          active: false,
          isVideo: false,
          callId: activeCallId,
          phase: "ended",
        })
        .catch(() => {});
    }

    if (!wasIdle) {
      this.snapshot = {
        ...this.createIdleSnapshot(),
        state: "ended",
        rtcState: "closed",
        endReason: reason,
        remoteEndStatus: this.snapshot.remoteEndStatus,
      };
      this.emit();
      this.pendingEndedResetTimer = setTimeout(() => {
        this.pendingEndedResetTimer = null;
        if (this.runToken === endToken && this.snapshot.state === "ended") {
          this.snapshot = this.createIdleSnapshot();
          this.emit();
        }
      }, 80);
    }

    if (signalTerminalStatus && activeCallId && !isDemoOrGroup) {
      if (
        activePeerId &&
        !activePeerId.startsWith("grp_") &&
        activePeerId !== firebaseAuth.currentUser?.uid
      ) {
        sendHighPriorityPushBestEffort({
          type: "call_cancel",
          targetUserId: activePeerId,
          data: {
            callId: activeCallId,
            callerId: firebaseAuth.currentUser?.uid || "",
            reason,
            status: signalTerminalStatus,
          },
        });
      }
      void plugin
        ?.signalCallEndedEngine?.({
          callId: activeCallId,
          status: signalTerminalStatus,
        })
        .catch(() => {});
      await endCallSignal(activeCallId, signalTerminalStatus, isCaller);
    }
  }

  // =========================================================================
  // Single Web-Browser Fallback PeerConnection (used ONLY outside Android APK)
  // =========================================================================

  private async acquireWebMedia(
    opts: { wantVideo: boolean; wantAudio: boolean; facing: "user" | "environment" },
    permDeniedText: string,
    camUnavailableText: string
  ): Promise<MediaStream | null> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      if (camUnavailableText) this.patchSnapshot({ errorNotice: camUnavailableText });
      return null;
    }

    if (this.webLocalStream) {
      this.webLocalStream.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch {
          // Ignore
        }
      });
      this.webLocalStream = null;
    }

    const audioC: boolean | MediaTrackConstraints = opts.wantAudio
      ? buildCallAudioConstraints()
      : false;
    const videoC: boolean | MediaTrackConstraints = opts.wantVideo
      ? buildAdaptiveVideoConstraints(opts.facing, this.lowDataMode)
      : false;

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: audioC,
        video: videoC,
      });
    } catch {
      if (opts.wantVideo) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: opts.wantAudio,
            video: true,
          });
        } catch {
          if (opts.wantAudio) {
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: false,
              });
              if (camUnavailableText) {
                this.patchSnapshot({ errorNotice: camUnavailableText });
              }
            } catch {
              if (permDeniedText) {
                this.patchSnapshot({ errorNotice: permDeniedText });
              }
              return null;
            }
          } else {
            if (camUnavailableText) {
              this.patchSnapshot({ errorNotice: camUnavailableText });
            }
            return null;
          }
        }
      } else {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
        } catch {
          if (permDeniedText) {
            this.patchSnapshot({ errorNotice: permDeniedText });
          }
          return null;
        }
      }
    }

    if (!stream) return null;
    enforceCallAudioTrackProcessing(stream);
    stream.getAudioTracks().forEach((tr) => {
      tr.enabled = !this.snapshot.muted;
    });
    stream.getVideoTracks().forEach((tr) => {
      tr.enabled = !this.snapshot.cameraOff;
    });
    this.webLocalStream = stream;
    const hasVideo = stream
      .getVideoTracks()
      .some((tr) => tr.readyState === "live");
    this.patchSnapshot({
      localStream: stream,
      hasLiveVideo: hasVideo,
    });
    return stream;
  }

  private ensureWebPeerConnection(
    callId: string,
    role: "caller" | "callee",
    localStream: MediaStream
  ): RTCPeerConnection {
    if (this.webPc) {
      this.closeWebPeerConnectionOnly();
    }
    const pc = new RTCPeerConnection(buildRtcConfiguration());
    this.webPc = pc;
    this.webRemoteStream = new MediaStream();
    this.webRemoteDescriptionApplied = false;
    this.webIceRestartAttempted = false;
    this.webPendingRemoteCands = [];

    // Attach ALL local audio & video tracks BEFORE offer/answer
    localStream.getTracks().forEach((track) => {
      if (track.kind === "audio" && "contentHint" in track) {
        try {
          track.contentHint = "speech";
        } catch {
          // Ignore
        }
      }
      pc.addTrack(track, localStream);
    });
    void applyAdaptiveRtcBitrates(pc, this.lowDataMode);

    pc.ontrack = (event) => {
      if (this.webPc !== pc || !this.webRemoteStream) return;
      const incoming = event.streams?.[0]?.getTracks() || (event.track ? [event.track] : []);
      for (const tr of incoming) {
        if (!this.webRemoteStream.getTracks().some((t) => t.id === tr.id)) {
          this.webRemoteStream.addTrack(tr);
        }
      }
      const nextStream = new MediaStream(this.webRemoteStream.getTracks());
      this.webRemoteStream = nextStream;
      const hasRemoteVid = nextStream
        .getVideoTracks()
        .some((tr) => tr.readyState === "live");
      this.patchSnapshot({
        remoteStream: nextStream,
        hasRemoteVideo: hasRemoteVid,
      });
    };

    pc.onicecandidate = (ev) => {
      if (this.webPc !== pc || !ev.candidate) return;
      const uid = firebaseAuth.currentUser?.uid;
      if (!uid) return;
      const j = ev.candidate.toJSON();
      if (!j.candidate) return;
      const payload: IceCandidatePayload = {
        candidate: j.candidate.slice(0, 2048),
        sdpMid: j.sdpMid ?? "0",
        sdpMLineIndex: typeof j.sdpMLineIndex === "number" ? j.sdpMLineIndex : 0,
        usernameFragment: j.usernameFragment ?? null,
        senderId: uid,
        createdAt: Date.now(),
      };
      this.enqueueOrSendLocalCandidate(callId, role, payload);
    };

    const handleChange = () => {
      if (this.webPc !== pc) return;
      const ice = pc.iceConnectionState;
      const conn = pc.connectionState;
      if (ice === "connected" || ice === "completed" || conn === "connected") {
        if (this.webReconnectTimer !== null) {
          clearTimeout(this.webReconnectTimer);
          this.webReconnectTimer = null;
        }
        this.clearConnectWatchdog();
        this.webIceRestartAttempted = false;
        stopAllAppSounds();
        saveCallTimingDiagnostic({ callId, iceConnectedAt: Date.now() });
        this.patchSnapshot({
          state: "connected",
          rtcState: "connected",
          remoteAccepted: true,
        });
      } else if (ice === "disconnected" || conn === "disconnected") {
        this.patchSnapshot({ rtcState: "reconnecting" });
        if (this.webReconnectTimer === null) {
          this.webReconnectTimer = window.setTimeout(() => {
            this.webReconnectTimer = null;
            if (this.webPc === pc && !this.webIceRestartAttempted) {
              this.webIceRestartAttempted = true;
              this.iceRestartSent = true;
              void this.performSingleIceRestart(callId, this.runToken);
            }
          }, 5000);
        }
      } else if (ice === "failed" || conn === "failed") {
        if (!this.webIceRestartAttempted) {
          this.webIceRestartAttempted = true;
          this.iceRestartSent = true;
          this.patchSnapshot({ rtcState: "reconnecting" });
          void this.performSingleIceRestart(callId, this.runToken);
        } else {
          this.patchSnapshot({
            rtcState: "failed",
            errorNotice: "Call connection failed",
            endReason: "Call connection failed",
          });
          void this.endCall("ended", "Call connection failed");
        }
      } else if (ice === "checking" || conn === "connecting") {
        this.patchSnapshot({ rtcState: "connecting" });
      }
    };

    pc.oniceconnectionstatechange = handleChange;
    pc.onconnectionstatechange = handleChange;
    return pc;
  }

  private async createWebOffer(
    callId: string,
    isVideo: boolean,
    localStream: MediaStream
  ): Promise<string> {
    const pc = this.ensureWebPeerConnection(callId, "caller", localStream);
    const rawOffer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: isVideo,
    });
    const tuned = optimizeWebSdpForSpeech(rawOffer.sdp || "");
    try {
      await pc.setLocalDescription({ type: "offer", sdp: tuned });
      return tuned;
    } catch {
      await pc.setLocalDescription(rawOffer);
      return rawOffer.sdp || "";
    }
  }

  private async applyWebRemoteAnswer(sdp: string): Promise<void> {
    if (!this.webPc) return;
    await this.webPc.setRemoteDescription(
      new RTCSessionDescription({ type: "answer", sdp })
    );
    this.webRemoteDescriptionApplied = true;
    await this.flushWebRemoteCandidates();
  }

  private async applyWebRemoteOfferForIceRestart(
    callId: string,
    offerSdp: string
  ): Promise<void> {
    if (!this.webPc) return;
    try {
      await this.webPc.setRemoteDescription(
        new RTCSessionDescription({ type: "offer", sdp: offerSdp })
      );
      this.webRemoteDescriptionApplied = true;
      await this.flushWebRemoteCandidates();
      const rawAnswer = await this.webPc.createAnswer();
      const tuned = optimizeWebSdpForSpeech(rawAnswer.sdp || "") || rawAnswer.sdp || "";
      await this.webPc.setLocalDescription({ type: "answer", sdp: tuned });
      if (tuned) {
        await updateDoc(doc(firebaseDb, "calls", callId), {
          answer: { type: "answer", sdp: tuned },
          updatedAt: Date.now(),
        }).catch(() => {});
      }
    } catch {
      // Ignore transient renegotiation failure
    }
  }

  private async createWebAnswer(
    callId: string,
    offerSdp: string,
    _isVideo: boolean,
    localStream: MediaStream
  ): Promise<string> {
    const pc = this.ensureWebPeerConnection(callId, "callee", localStream);
    await pc.setRemoteDescription(
      new RTCSessionDescription({ type: "offer", sdp: offerSdp })
    );
    this.webRemoteDescriptionApplied = true;
    await this.flushWebRemoteCandidates();

    const rawAnswer = await pc.createAnswer();
    const tuned = optimizeWebSdpForSpeech(rawAnswer.sdp || "");
    try {
      await pc.setLocalDescription({ type: "answer", sdp: tuned });
      return tuned;
    } catch {
      await pc.setLocalDescription(rawAnswer);
      return rawAnswer.sdp || "";
    }
  }

  private async enqueueOrAddWebIceCandidate(
    cand: RTCIceCandidateInit
  ): Promise<void> {
    if (!this.webPc) return;
    if (!this.webRemoteDescriptionApplied || !this.webPc.remoteDescription) {
      this.webPendingRemoteCands.push(cand);
      return;
    }
    try {
      await this.webPc.addIceCandidate(new RTCIceCandidate(cand));
    } catch {
      // Ignore invalid or duplicate ICE
    }
  }

  private async flushWebRemoteCandidates(): Promise<void> {
    if (!this.webPc || !this.webPc.remoteDescription) return;
    const list = this.webPendingRemoteCands.splice(0);
    for (const c of list) {
      try {
        await this.webPc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // Ignore
      }
    }
  }

  private closeWebPeerConnectionOnly(): void {
    if (this.webReconnectTimer !== null) {
      clearTimeout(this.webReconnectTimer);
      this.webReconnectTimer = null;
    }
    if (this.webPc) {
      try {
        this.webPc.ontrack = null;
        this.webPc.onicecandidate = null;
        this.webPc.oniceconnectionstatechange = null;
        this.webPc.onconnectionstatechange = null;
        this.webPc.close();
      } catch {
        // Ignore
      }
      this.webPc = null;
    }
    this.webPendingRemoteCands = [];
    this.webRemoteDescriptionApplied = false;
  }

  private closeWebRtcResources(): void {
    this.closeWebPeerConnectionOnly();
    if (this.webLocalStream) {
      this.webLocalStream.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch {
          // Ignore
        }
      });
      this.webLocalStream = null;
    }
    if (this.webRemoteStream) {
      this.webRemoteStream.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch {
          // Ignore
        }
      });
      this.webRemoteStream = null;
    }
  }
}

export const surCallEngine = new SurCallEngineController();
