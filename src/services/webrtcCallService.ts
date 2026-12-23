import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import {
  firebaseAuth,
  firebaseDb,
  isBrowserOffline,
} from "./firebaseClient";
import { isUltraWeakNetwork, isWeakNetworkConnection } from "../utils/audioClarity";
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
