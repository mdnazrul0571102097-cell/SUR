import {
  addDoc,
  collection,
  deleteDoc,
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
  waitForFirebaseAuthReady,
  withNetworkTimeout,
} from "./firebaseClient";
import { isUltraWeakNetwork, isWeakNetworkConnection } from "../utils/audioClarity";
import {
  checkRecipientAllowsDelivery,
  sendHighPriorityPushBestEffort,
} from "../utils/pushSender";
import type { User } from "../types/chat";

export type CallKind = "audio" | "video";

export type CallSignalStatus =
  | "ringing"
  | "accepted"
  | "rejected"
  | "ended"
  | "missed"
  | "busy";

export type WebRtcConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "failed"
  | "closed";

export interface SerializedSdp {
  type: "offer" | "answer";
  sdp: string;
}

export interface CallSignalDoc {
  id: string;
  callerId: string;
  calleeId: string;
  participantIds: string[];
  callerName: string;
  callerPhone?: string;
  callerAvatar?: string;
  callType: CallKind;
  status: CallSignalStatus;
  offer?: SerializedSdp;
  answer?: SerializedSdp;
  endedBy?: string;
  createdAt: number;
  updatedAt: number;
}

export interface IncomingCallEvent {
  callId: string;
  callType: CallKind;
  caller: User;
  createdAt: number;
}

export interface IceCandidatePayload {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
  senderId: string;
  createdAt: number;
}

/**
 * On initial snapshot (app open), ignore calls older than 3 minutes so crashed old calls
 * don't ghost-ring, while tolerating normal clock skew between two Android phones.
 * Live real-time call additions after initial snapshot are NEVER rejected by local clock skew.
 */
const MAX_INITIAL_INCOMING_CALL_AGE_MS = 180_000;
const STALE_CLEANUP_AGE_MS = 5 * 60_000;

/**
 * Free public STUN servers for Peer-to-Peer WebRTC NAT traversal (zero paid minutes).
 * Optional custom TURN env vars can be supplied later without code changes.
 */
export function buildRtcConfiguration(): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    {
      urls: [
        "stun:stun.l.google.com:19302",
        "stun:stun1.l.google.com:19302",
        "stun:stun.cloudflare.com:3478",
      ],
    },
  ];

  // Optional free/self-hosted TURN server support via Vite env vars (never paid SDK)
  const env = (
    import.meta as unknown as { env?: Record<string, string | undefined> }
  )?.env;
  const turnUrl = env?.VITE_SUR_TURN_URL?.trim();
  if (turnUrl) {
    iceServers.push({
      urls: turnUrl.split(",").map((u) => u.trim()).filter(Boolean),
      username: env?.VITE_SUR_TURN_USERNAME || undefined,
      credential: env?.VITE_SUR_TURN_CREDENTIAL || undefined,
    });
  }

  return {
    iceServers,
    iceCandidatePoolSize: 2,
    bundlePolicy: "max-bundle",
    rtcpMuxPolicy: "require",
  };
}

function generateCallId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `call_${Date.now()}_${rand}`;
}

function sanitizeAvatarForSignal(avatar?: string): string {
  if (!avatar) return "";
  // Keep signaling document lightweight (< 4 KB): only embed compact HTTPS URLs
  if (avatar.length <= 2048 && /^https?:\/\//i.test(avatar)) {
    return avatar;
  }
  return "";
}

function isCallDocActiveStatus(status: CallSignalStatus): boolean {
  return status === "ringing" || status === "accepted";
}

function toCallMillis(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (
    value &&
    typeof value === "object" &&
    "toMillis" in value &&
    typeof (value as { toMillis?: unknown }).toMillis === "function"
  ) {
    const ms = (value as { toMillis: () => number }).toMillis();
    if (Number.isFinite(ms)) return ms;
  }
  return fallback;
}

/**
 * Tunes Opus SDP fmtp for mono speech clarity and Discontinuous Transmission (usedtx=1)
 * so silent rooms don't recirculate comfort noise or acoustic feedback between nearby phones.
 */
function optimizeCallSdpForSpeech(sdp: string): string {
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
    if (!foundFmtp) return sdp;
    return nextLines.join("\r\n");
  } catch {
    return sdp;
  }
}

/**
 * Apply low-network adaptive bitrate limits to WebRTC senders so voice stays crystal-clear
 * even on slow 2G/3G/4G connections.
 */
export async function applyAdaptiveRtcBitrates(
  pc: RTCPeerConnection,
  lowDataMode: boolean
): Promise<void> {
  const ultraWeak = isUltraWeakNetwork();
  const weak = isWeakNetworkConnection(lowDataMode);
  const senders = pc.getSenders();

  for (const sender of senders) {
    const track = sender.track;
    if (!track || typeof sender.getParameters !== "function") continue;
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      if (track.kind === "audio") {
        // Clear mono Opus speech: 16 kbps ultra-weak, 22 kbps weak, 32 kbps normal
        params.encodings[0].maxBitrate = ultraWeak
          ? 16_000
          : weak
            ? 22_000
            : 32_000;
      } else if (track.kind === "video") {
        // Step down video bitrate aggressively on weak networks so audio never drops
        params.encodings[0].maxBitrate = ultraWeak
          ? 160_000
          : weak
            ? 380_000
            : 950_000;
        params.encodings[0].maxFramerate = ultraWeak ? 12 : weak ? 18 : 24;
      }
      await sender.setParameters(params);
    } catch {
      // Some WebViews do not allow modifying all RTCRtpEncodingParameters fields
    }
  }
}

/**
 * Deletes a call document and its ICE candidate subcollections to keep Firestore clean & low-quota.
 */
export async function cleanupCallDocument(callId: string): Promise<void> {
  if (!callId || !firebaseAuth.currentUser) return;
  try {
    const callRef = doc(firebaseDb, "calls", callId);
    const [callerCands, calleeCands] = await Promise.all([
      getDocs(collection(callRef, "callerCandidates")).catch(() => null),
      getDocs(collection(callRef, "calleeCandidates")).catch(() => null),
    ]);

    const deletions: Promise<void>[] = [];
    callerCands?.forEach((snap) => {
      deletions.push(deleteDoc(snap.ref).catch(() => {}));
    });
    calleeCands?.forEach((snap) => {
      deletions.push(deleteDoc(snap.ref).catch(() => {}));
    });
    await Promise.all(deletions);
    await deleteDoc(callRef).catch(() => {});
  } catch {
    // Ignore cleanup errors (other peer may have already deleted it)
  }
}

/**
 * Updates a call document status to a terminal state (ended, rejected, missed, busy)
 * so the remote device immediately stops ringing or closes the call.
 */
export async function endCallSignal(
  callId: string,
  status: Extract<CallSignalStatus, "ended" | "rejected" | "missed" | "busy"> = "ended",
  scheduleDelete = false
): Promise<void> {
  if (!callId) return;
  const uid = firebaseAuth.currentUser?.uid;
  if (!uid) return;
  try {
    const callRef = doc(firebaseDb, "calls", callId);
    await updateDoc(callRef, {
      status,
      endedBy: uid,
      updatedAt: Date.now(),
    });
    if (scheduleDelete) {
      window.setTimeout(() => {
        void cleanupCallDocument(callId);
      }, 6000);
    }
  } catch {
    // Call doc may already be ended or deleted
  }
}

/**
 * Subscribes to live incoming calls addressed to `currentUserId` via Firestore.
 * Uses a single-field `calleeId` query (zero composite index needed) and sorts newest-first
 * so lingering old call docs can NEVER starve new incoming calls, and live incoming calls
 * are never dropped due to clock differences between two phones.
 */
export function subscribeToIncomingCalls(
  currentUserId: string,
  onIncomingCall: (event: IncomingCallEvent) => void,
  resolvePeerFromLocalContacts?: (userId: string) => User | undefined
): Unsubscribe {
  if (!currentUserId) return () => {};

  const handledCallIds = new Set<string>();
  const q = query(
    collection(firebaseDb, "calls"),
    where("calleeId", "==", currentUserId),
    limit(50)
  );

  let disposed = false;
  let activeUnsub: Unsubscribe | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryDelayMs = 2000;
  let initialSnapshotHandled = false;

  const processRingingCandidates = (
    docs: Array<{ id: string; data: Partial<CallSignalDoc>; isLiveAddition: boolean }>
  ) => {
    const now = Date.now();
    // Process newest calls first so the latest ring always wins
    const sorted = [...docs].sort((a, b) => {
      const ta = toCallMillis(a.data?.createdAt, 0);
      const tb = toCallMillis(b.data?.createdAt, 0);
      return tb - ta;
    });

    let dispatchedOne = false;
    for (const item of sorted) {
      const data = item.data || {};
      const callId = (typeof data.id === "string" && data.id.trim()) ? data.id.trim() : item.id;
      if (!callId) continue;

      const createdAt = toCallMillis(data.createdAt, now);
      const updatedAt = toCallMillis(data.updatedAt, createdAt);

      // Background-clean ancient completed/stale call docs (> 5 min old) so limit(50) stays clean forever
      if (data.status !== "ringing") {
        if (now - updatedAt > STALE_CLEANUP_AGE_MS) {
          void cleanupCallDocument(callId);
        }
        continue;
      }

      if (handledCallIds.has(callId)) continue;
      if (!data.callerId || data.callerId === currentUserId) continue;

      // Only apply age cutoff on initial snapshot (and with a generous 3-min window for clock skew).
      // Any live doc added in real time AFTER initial snapshot is accepted immediately!
      if (!item.isLiveAddition && now - createdAt > MAX_INITIAL_INCOMING_CALL_AGE_MS) {
        handledCallIds.add(callId);
        void endCallSignal(callId, "missed", true);
        continue;
      }

      if (dispatchedOne) {
        // Older duplicate ringing doc from an earlier retry: mark missed and clean up
        handledCallIds.add(callId);
        void endCallSignal(callId, "missed", true);
        continue;
      }

      handledCallIds.add(callId);
      dispatchedOne = true;

      const knownPeer = resolvePeerFromLocalContacts?.(data.callerId);
      const caller: User = knownPeer
        ? {
            ...knownPeer,
            name: knownPeer.name || data.callerName || "SUR User",
            avatar: knownPeer.avatar || data.callerAvatar || "",
            phone: knownPeer.phone || data.callerPhone || "",
          }
        : {
            id: data.callerId,
            name: data.callerName || "SUR User",
            phone: data.callerPhone || "",
            countryCode: "",
            avatar: data.callerAvatar || "",
            status: "Available on SUR",
            preferredLanguage: "en",
            online: true,
            createdAt,
            lastSeenAt: now,
          };

      onIncomingCall({
        callId,
        callType: data.callType === "video" ? "video" : "audio",
        caller,
        createdAt,
      });
    }
  };

  const attach = () => {
    if (disposed || !firebaseAuth.currentUser) return;
    if (activeUnsub) {
      try {
        activeUnsub();
      } catch {
        // ignore
      }
      activeUnsub = null;
    }
    initialSnapshotHandled = false;

    activeUnsub = onSnapshot(
      q,
      (snapshot) => {
        if (disposed || !firebaseAuth.currentUser) return;
        retryDelayMs = 2000;

        const isInitial = !initialSnapshotHandled;
        initialSnapshotHandled = true;

        const candidates: Array<{
          id: string;
          data: Partial<CallSignalDoc>;
          isLiveAddition: boolean;
        }> = [];

        if (isInitial) {
          for (const d of snapshot.docs) {
            candidates.push({
              id: d.id,
              data: d.data() as Partial<CallSignalDoc>,
              isLiveAddition: false,
            });
          }
        } else {
          for (const change of snapshot.docChanges()) {
            if (change.type !== "added" && change.type !== "modified") continue;
            candidates.push({
              id: change.doc.id,
              data: change.doc.data() as Partial<CallSignalDoc>,
              isLiveAddition: change.type === "added",
            });
          }
        }

        if (candidates.length > 0) {
          processRingingCandidates(candidates);
        }
      },
      (err) => {
        console.warn("Incoming call listener error:", err?.message || err);
        if (disposed || !firebaseAuth.currentUser) return;
        if (retryTimer) clearTimeout(retryTimer);
        const delay = retryDelayMs;
        retryDelayMs = Math.min(12_000, retryDelayMs * 2);
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (!disposed) attach();
        }, delay);
      }
    );
  };

  attach();

  const checkPendingCallsOnResume = () => {
    if (disposed || !firebaseAuth.currentUser || isBrowserOffline()) return;
    void getDocs(q)
      .then((snap) => {
        if (disposed) return;
        const candidates = snap.docs.map((d) => ({
          id: d.id,
          data: d.data() as Partial<CallSignalDoc>,
          isLiveAddition: false,
        }));
        if (candidates.length > 0) {
          processRingingCandidates(candidates);
        }
      })
      .catch(() => {
        // Re-attach listener if fetch errored on fresh network transition
        if (!disposed) attach();
      });
  };

  const handleOnline = () => {
    if (!disposed) {
      retryDelayMs = 2000;
      attach();
    }
  };

  const handleVisibility = () => {
    if (!disposed && document.visibilityState === "visible") {
      checkPendingCallsOnResume();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("online", handleOnline);
  }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibility);
  }

  return () => {
    disposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (typeof window !== "undefined") {
      window.removeEventListener("online", handleOnline);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibility);
    }
    activeUnsub?.();
    activeUnsub = null;
  };
}

export interface WebRtcSessionCallbacks {
  onRemoteStream: (stream: MediaStream) => void;
  onRemoteAccepted?: () => void;
  onRemoteEnded: (status: CallSignalStatus) => void;
  onConnectionStateChange?: (state: WebRtcConnectionState) => void;
  onError?: (message: string) => void;
}

/**
 * Manages a single 1-to-1 Peer-to-Peer WebRTC call backed by Firebase Firestore signaling.
 */
export class SurWebRtcCallSession {
  readonly callId: string;
  readonly role: "caller" | "callee";
  readonly callType: CallKind;

  private pc: RTCPeerConnection | null = null;
  private remoteStream: MediaStream | null = null;
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private remoteDescriptionApplied = false;
  private unsubCallDoc: Unsubscribe | null = null;
  private unsubRemoteCandidates: Unsubscribe | null = null;
  private closed = false;
  private remoteEndedNotified = false;
  private reconnectTimer: number | null = null;
  private iceRestartAttempted = false;
  private lowDataMode: boolean;
  private callbacks: WebRtcSessionCallbacks;

  constructor(opts: {
    callId?: string;
    role: "caller" | "callee";
    callType: CallKind;
    lowDataMode: boolean;
    callbacks: WebRtcSessionCallbacks;
  }) {
    this.callId = opts.callId || generateCallId();
    this.role = opts.role;
    this.callType = opts.callType;
    this.lowDataMode = opts.lowDataMode;
    this.callbacks = opts.callbacks;
  }

  private ensurePeerConnection(localStream: MediaStream): RTCPeerConnection {
    if (this.pc) return this.pc;

    const pc = new RTCPeerConnection(buildRtcConfiguration());
    this.pc = pc;
    this.remoteStream = new MediaStream();

    // Attach all local audio/video tracks to the peer connection
    localStream.getTracks().forEach((track) => {
      if (track.kind === "audio") {
        try {
          if ("contentHint" in track) {
            track.contentHint = "speech";
          }
        } catch {
          // Ignore unsupported contentHint
        }
      }
      pc.addTrack(track, localStream);
    });

    // Apply adaptive Opus & video bitrates for low-bandwidth mobile reliability
    void applyAdaptiveRtcBitrates(pc, this.lowDataMode);

    // Collect incoming remote audio/video tracks
    pc.ontrack = (event) => {
      if (this.closed) return;
      if (!this.remoteStream) {
        this.remoteStream = new MediaStream();
      }
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach((track) => {
          if (!this.remoteStream!.getTracks().some((t) => t.id === track.id)) {
            this.remoteStream!.addTrack(track);
          }
        });
      } else if (event.track) {
        if (!this.remoteStream.getTracks().some((t) => t.id === event.track.id)) {
          this.remoteStream.addTrack(event.track);
        }
      }
      // Emit a fresh MediaStream wrapper reference so React state updates reliably
      this.callbacks.onRemoteStream(new MediaStream(this.remoteStream.getTracks()));
    };

    // Publish local ICE candidates to Firestore subcollection
    const localCandidatesSub =
      this.role === "caller" ? "callerCandidates" : "calleeCandidates";
    pc.onicecandidate = (event) => {
      if (this.closed || !event.candidate) return;
      const uid = firebaseAuth.currentUser?.uid;
      if (!uid) return;
      const candJson = event.candidate.toJSON();
      if (!candJson.candidate) return;

      const payload: IceCandidatePayload = {
        candidate: candJson.candidate.slice(0, 2048),
        sdpMid: candJson.sdpMid ?? null,
        sdpMLineIndex:
          typeof candJson.sdpMLineIndex === "number" ? candJson.sdpMLineIndex : null,
        usernameFragment: candJson.usernameFragment ?? null,
        senderId: uid,
        createdAt: Date.now(),
      };

      const candCol = collection(
        firebaseDb,
        "calls",
        this.callId,
        localCandidatesSub
      );
      void addDoc(candCol, payload).catch(() => {
        // Ignore late ICE write if call already ended
      });
    };

    const handleStateTransition = () => {
      if (this.closed || !this.pc) return;
      const iceState = this.pc.iceConnectionState;
      const connState = this.pc.connectionState;

      if (
        iceState === "connected" ||
        iceState === "completed" ||
        connState === "connected"
      ) {
        if (this.reconnectTimer !== null) {
          window.clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.iceRestartAttempted = false;
        this.callbacks.onConnectionStateChange?.("connected");
      } else if (iceState === "disconnected" || connState === "disconnected") {
        this.callbacks.onConnectionStateChange?.("reconnecting");
        if (this.reconnectTimer === null) {
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            if (this.closed || !this.pc) return;
            if (
              this.pc.iceConnectionState === "disconnected" &&
              !this.iceRestartAttempted &&
              typeof this.pc.restartIce === "function"
            ) {
              this.iceRestartAttempted = true;
              try {
                this.pc.restartIce();
              } catch {
                // Ignore if not supported
              }
            }
          }, 4500);
        }
      } else if (iceState === "failed" || connState === "failed") {
        if (
          !this.iceRestartAttempted &&
          typeof this.pc.restartIce === "function"
        ) {
          this.iceRestartAttempted = true;
          this.callbacks.onConnectionStateChange?.("reconnecting");
          try {
            this.pc.restartIce();
          } catch {
            // Ignore if not supported
          }
          if (this.reconnectTimer !== null) {
            window.clearTimeout(this.reconnectTimer);
          }
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            if (this.closed || !this.pc) return;
            const curIce = this.pc.iceConnectionState;
            const curConn = this.pc.connectionState;
            if (curIce === "failed" || curConn === "failed") {
              this.callbacks.onConnectionStateChange?.("failed");
            }
          }, 3500);
          return;
        }
        this.callbacks.onConnectionStateChange?.("failed");
      } else if (iceState === "checking" || connState === "connecting") {
        this.callbacks.onConnectionStateChange?.("connecting");
      }
    };

    pc.oniceconnectionstatechange = handleStateTransition;
    pc.onconnectionstatechange = handleStateTransition;

    return pc;
  }

  private async enqueueOrAddRemoteCandidate(
    candidateInit: RTCIceCandidateInit
  ): Promise<void> {
    if (this.closed || !this.pc) return;
    if (!this.remoteDescriptionApplied || !this.pc.remoteDescription) {
      this.pendingRemoteCandidates.push(candidateInit);
      return;
    }
    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidateInit));
    } catch {
      // Ignore duplicate or malformed ICE candidates
    }
  }

  private async flushPendingRemoteCandidates(): Promise<void> {
    if (this.closed || !this.pc || !this.pc.remoteDescription) return;
    const queued = this.pendingRemoteCandidates.splice(0);
    for (const cand of queued) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore individual candidate failures
      }
    }
  }

  private subscribeRemoteCandidates(): void {
    const remoteCandidatesSub =
      this.role === "caller" ? "calleeCandidates" : "callerCandidates";
    const remoteCol = collection(
      firebaseDb,
      "calls",
      this.callId,
      remoteCandidatesSub
    );

    this.unsubRemoteCandidates = onSnapshot(
      remoteCol,
      (snapshot) => {
        if (this.closed) return;
        for (const change of snapshot.docChanges()) {
          if (change.type !== "added") continue;
          const data = change.doc.data() as Partial<IceCandidatePayload>;
          if (!data.candidate) continue;
          void this.enqueueOrAddRemoteCandidate({
            candidate: data.candidate,
            sdpMid: data.sdpMid ?? undefined,
            sdpMLineIndex:
              typeof data.sdpMLineIndex === "number"
                ? data.sdpMLineIndex
                : undefined,
            usernameFragment: data.usernameFragment ?? undefined,
          });
        }
      },
      () => {
        // Ignore listener error after cleanup
      }
    );
  }

  private notifyRemoteEndedOnce(status: CallSignalStatus): void {
    if (this.remoteEndedNotified) return;
    this.remoteEndedNotified = true;
    this.callbacks.onRemoteEnded(status);
  }

  /**
   * Caller flow: creates SDP offer, writes `/calls/{callId}` to Firestore,
   * and listens for callee's SDP answer + ICE candidates + hangup/reject.
   */
  async startOutgoingCall(params: {
    caller: User;
    calleeId: string;
    localStream: MediaStream;
  }): Promise<string> {
    if (isBrowserOffline()) {
      this.callbacks.onConnectionStateChange?.("failed");
      throw new Error("[check_online] No internet connection.");
    }
    const activeUser = firebaseAuth.currentUser || (await waitForFirebaseAuthReady(4000));
    const uid = activeUser?.uid || params.caller.id;
    if (!activeUser) {
      this.callbacks.onConnectionStateChange?.("failed");
      throw new Error("[wait_auth] Sign-in session not ready.");
    }
    const pc = this.ensurePeerConnection(params.localStream);
    this.callbacks.onConnectionStateChange?.("connecting");

    let rawOffer: RTCSessionDescriptionInit;
    try {
      rawOffer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: this.callType === "video",
      });
    } catch (err) {
      const msg = `[create_offer] ${err instanceof Error ? err.message : String(err)}`;
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }
    const tunedOfferSdp = optimizeCallSdpForSpeech(rawOffer.sdp || "");
    let appliedOffer: RTCSessionDescriptionInit = {
      type: "offer",
      sdp: tunedOfferSdp,
    };
    try {
      await pc.setLocalDescription(appliedOffer);
    } catch {
      try {
        appliedOffer = rawOffer;
        await pc.setLocalDescription(rawOffer);
      } catch (err) {
        const msg = `[set_local_desc] ${err instanceof Error ? err.message : String(err)}`;
        this.callbacks.onError?.(msg);
        throw new Error(msg);
      }
    }
    const offer = appliedOffer;

    const now = Date.now();
    const callDoc: CallSignalDoc = {
      id: this.callId,
      callerId: uid,
      calleeId: params.calleeId,
      participantIds: [uid, params.calleeId],
      callerName: (params.caller.name || "SUR User").slice(0, 60),
      callerPhone: (params.caller.phone || "").slice(0, 24),
      callerAvatar: sanitizeAvatarForSignal(params.caller.avatar),
      callType: this.callType,
      status: "ringing",
      offer: {
        type: "offer",
        sdp: offer.sdp || "",
      },
      createdAt: now,
      updatedAt: now,
    };

    const callGate = await checkRecipientAllowsDelivery(params.calleeId);
    if (!callGate.allowed) {
      const msg = "[recipient_check] Call could not be completed.";
      this.callbacks.onConnectionStateChange?.("failed");
      throw new Error(msg);
    }

    // Best-effort cleanup of any lingering old outgoing calls from this caller so callee's queue stays fresh
    void getDocs(
      query(collection(firebaseDb, "calls"), where("callerId", "==", uid), limit(20))
    )
      .then((snap) => {
        for (const d of snap.docs) {
          if (d.id === this.callId) continue;
          const prev = d.data() as Partial<CallSignalDoc>;
          if (prev.status === "ringing" || now - (prev.updatedAt || 0) > STALE_CLEANUP_AGE_MS) {
            void cleanupCallDocument(d.id);
          }
        }
      })
      .catch(() => {});

    const callRef = doc(firebaseDb, "calls", this.callId);
    await withNetworkTimeout(setDoc(callRef, callDoc), 15_000, "Call setup");

    sendHighPriorityPushBestEffort({
      type: "call",
      targetUserId: params.calleeId,
      data: {
        callId: this.callId,
        callerId: uid,
        callerName: callDoc.callerName,
        callerPhone: callDoc.callerPhone || "",
        callType: this.callType,
        callerAvatar:
          callDoc.callerAvatar && callDoc.callerAvatar.startsWith("http")
            ? callDoc.callerAvatar.slice(0, 480)
            : "",
      },
    });

    // Subscribe to callee's ICE candidates
    this.subscribeRemoteCandidates();

    // Watch call document for answer or remote reject/busy/end
    let answerHandled = false;
    this.unsubCallDoc = onSnapshot(
      callRef,
      async (snap) => {
        if (this.closed) return;
        if (!snap.exists()) {
          this.notifyRemoteEndedOnce("ended");
          return;
        }
        const data = snap.data() as Partial<CallSignalDoc>;
        const status = data.status;

        if (status && !isCallDocActiveStatus(status)) {
          this.notifyRemoteEndedOnce(status);
          return;
        }

        if (
          !answerHandled &&
          data.answer?.sdp &&
          this.pc &&
          !this.pc.currentRemoteDescription
        ) {
          answerHandled = true;
          try {
            await this.pc.setRemoteDescription(
              new RTCSessionDescription({
                type: "answer",
                sdp: data.answer.sdp,
              })
            );
            this.remoteDescriptionApplied = true;
            await this.flushPendingRemoteCandidates();
            this.callbacks.onRemoteAccepted?.();
          } catch (err) {
            this.callbacks.onError?.(
              err instanceof Error ? err.message : "Failed to apply call answer"
            );
          }
        }
      },
      (err) => {
        this.callbacks.onError?.(err?.message || "Call signaling error");
      }
    );

    return this.callId;
  }

  /**
   * Callee pre-accept watch: monitors the incoming call doc while ringing so if
   * the caller cancels before the callee answers, the incoming screen closes immediately.
   */
  watchIncomingWhileRinging(): void {
    const callRef = doc(firebaseDb, "calls", this.callId);
    this.unsubCallDoc = onSnapshot(
      callRef,
      (snap) => {
        if (this.closed) return;
        if (!snap.exists()) {
          this.notifyRemoteEndedOnce("ended");
          return;
        }
        const data = snap.data() as Partial<CallSignalDoc>;
        if (data.status && !isCallDocActiveStatus(data.status)) {
          this.notifyRemoteEndedOnce(data.status);
        }
      },
      () => {
        // Ignore transient read error
      }
    );
  }

  /**
   * Callee accept flow: reads caller's SDP offer, sets remote description,
   * creates SDP answer, updates `/calls/{callId}`, and exchanges ICE candidates.
   */
  async acceptIncomingCall(localStream: MediaStream): Promise<void> {
    if (isBrowserOffline()) {
      const msg = "[check_online] No internet connection.";
      this.callbacks.onError?.(msg);
      this.callbacks.onConnectionStateChange?.("failed");
      throw new Error(msg);
    }
    const activeUser = firebaseAuth.currentUser || (await waitForFirebaseAuthReady(4000));
    if (!activeUser) {
      const msg = "[wait_auth] Sign-in session not ready on cold start.";
      this.callbacks.onError?.(msg);
      this.callbacks.onConnectionStateChange?.("failed");
      throw new Error(msg);
    }

    const callRef = doc(firebaseDb, "calls", this.callId);
    let snap;
    try {
      snap = await withNetworkTimeout(getDoc(callRef), 12_000, "Call answer");
    } catch (err) {
      const msg = `[get_call_doc] ${err instanceof Error ? err.message : String(err)}`;
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }
    if (!snap.exists()) {
      const msg = "[call_missing] Call document was removed or expired.";
      this.callbacks.onError?.(msg);
      this.notifyRemoteEndedOnce("ended");
      return;
    }

    const data = snap.data() as Partial<CallSignalDoc>;
    if (data.status && !isCallDocActiveStatus(data.status)) {
      const msg = `[check_status] Call already ${data.status}.`;
      this.callbacks.onError?.(msg);
      this.notifyRemoteEndedOnce(data.status);
      return;
    }
    if (!data.offer?.sdp) {
      const msg = "[check_offer] Missing caller SDP offer.";
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    const pc = this.ensurePeerConnection(localStream);
    this.callbacks.onConnectionStateChange?.("connecting");

    if (!this.remoteDescriptionApplied || !pc.remoteDescription) {
      try {
        await pc.setRemoteDescription(
          new RTCSessionDescription({
            type: "offer",
            sdp: data.offer.sdp,
          })
        );
        this.remoteDescriptionApplied = true;
      } catch (err) {
        const msg = `[set_remote_desc] ${err instanceof Error ? err.message : String(err)}`;
        this.callbacks.onError?.(msg);
        throw new Error(msg);
      }
    }

    let rawAnswer: RTCSessionDescriptionInit;
    try {
      rawAnswer = await pc.createAnswer();
    } catch (err) {
      const msg = `[create_answer] ${err instanceof Error ? err.message : String(err)}`;
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }
    const tunedAnswerSdp = optimizeCallSdpForSpeech(rawAnswer.sdp || "");
    let appliedAnswer: RTCSessionDescriptionInit = {
      type: "answer",
      sdp: tunedAnswerSdp,
    };
    try {
      await pc.setLocalDescription(appliedAnswer);
    } catch {
      try {
        appliedAnswer = rawAnswer;
        await pc.setLocalDescription(rawAnswer);
      } catch (err) {
        const msg = `[set_local_desc] ${err instanceof Error ? err.message : String(err)}`;
        this.callbacks.onError?.(msg);
        throw new Error(msg);
      }
    }
    const answer = appliedAnswer;

    try {
      await withNetworkTimeout(
        updateDoc(callRef, {
          status: "accepted",
          answer: {
            type: "answer",
            sdp: answer.sdp || "",
          },
          updatedAt: Date.now(),
        }),
        12_000,
        "Accept call"
      );
    } catch (err) {
      const msg = `[update_accepted] ${err instanceof Error ? err.message : String(err)}`;
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    // Subscribe to caller's ICE candidates & flush any queued ones
    try {
      this.subscribeRemoteCandidates();
      await this.flushPendingRemoteCandidates();
    } catch (err) {
      const msg = `[ice_subscribe] ${err instanceof Error ? err.message : String(err)}`;
      this.callbacks.onError?.(msg);
      throw new Error(msg);
    }

    // Ensure doc watch is active for remote hangup
    if (!this.unsubCallDoc) {
      this.watchIncomingWhileRinging();
    }
  }

  /**
   * Seamlessly replaces the outgoing audio or video track (e.g., camera flip or mic re-acquire)
   * on an active RTCPeerConnection without dropping the call.
   */
  async replaceLocalStreamTracks(newStream: MediaStream): Promise<void> {
    if (this.closed || !this.pc) return;

    const senders = this.pc.getSenders();
    const newAudio = newStream.getAudioTracks()[0] || null;
    const newVideo = newStream.getVideoTracks()[0] || null;

    const audioSender = senders.find((s) => s.track?.kind === "audio");
    if (audioSender && newAudio) {
      try {
        await audioSender.replaceTrack(newAudio);
      } catch {
        // Ignore replaceTrack error
      }
    } else if (!audioSender && newAudio) {
      try {
        this.pc.addTrack(newAudio, newStream);
      } catch {
        // Ignore
      }
    }

    if (this.callType === "video") {
      const videoSender = senders.find((s) => s.track?.kind === "video");
      if (videoSender && newVideo) {
        try {
          await videoSender.replaceTrack(newVideo);
        } catch {
          // Ignore replaceTrack error
        }
      } else if (!videoSender && newVideo) {
        try {
          this.pc.addTrack(newVideo, newStream);
        } catch {
          // Ignore
        }
      }
    }

    await applyAdaptiveRtcBitrates(this.pc, this.lowDataMode);
  }

  /**
   * Re-applies bitrate targets when network quality changes mid-call.
   */
  async updateNetworkQuality(lowDataMode: boolean): Promise<void> {
    this.lowDataMode = lowDataMode;
    if (this.closed || !this.pc) return;
    await applyAdaptiveRtcBitrates(this.pc, lowDataMode);
  }

  /**
   * Cleanly closes RTCPeerConnection and Firestore listeners, optionally updating
   * Firestore call status so the other phone hangs up immediately.
   */
  async close(
    signalTerminalStatus?: Extract<
      CallSignalStatus,
      "ended" | "rejected" | "missed" | "busy"
    >
  ): Promise<void> {
    if (this.closed) return;
    this.closed = true;

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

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

    if (this.pc) {
      try {
        this.pc.ontrack = null;
        this.pc.onicecandidate = null;
        this.pc.oniceconnectionstatechange = null;
        this.pc.onconnectionstatechange = null;
        this.pc.close();
      } catch {
        // Ignore
      }
      this.pc = null;
    }

    if (this.remoteStream) {
      this.remoteStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      this.remoteStream = null;
    }

    this.pendingRemoteCandidates = [];
    this.callbacks.onConnectionStateChange?.("closed");

    if (signalTerminalStatus) {
      await endCallSignal(
        this.callId,
        signalTerminalStatus,
        this.role === "caller"
      );
    }
  }
}
