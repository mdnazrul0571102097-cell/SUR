import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import type {
  AutoDeleteDuration,
  ContactItem,
  GroupDetails,
  LanguageCode,
  MediaQuality,
  Message,
  MessageStatus,
  ReplyPreview,
  StatusBgStyle,
  StatusPost,
  StatusPrivacy,
  StatusType,
  TextTranslationResult,
  TranslationVoiceGender,
  User,
  UserFileItem,
  UserPreferences,
  VoiceTranslationResult,
} from "../types/chat";
import {
  getGroupPhoto,
  removeGroupPhoto,
  saveGroupPhoto,
} from "../utils/groupPhotoStore";
import { apiUrl, isStandaloneNative } from "../utils/apiUrl";
import {
  checkRecipientAllowsDelivery,
  sendHighPriorityPushBestEffort,
} from "../utils/pushSender";
import {
  firebaseAuth,
  firebaseDb,
  handleFirestoreError,
  isBrowserOffline,
  isTransientNetworkError,
  isUserEffectivelyOnline,
  OperationType,
  withNetworkTimeout,
} from "./firebaseClient";
import {
  deleteStorageObjectSafe,
  fetchUrlAsBase64,
  uploadBase64ToStorage,
} from "./firebaseMedia";
import {
  getDemoStarterMessage,
  getDemoStatuses,
  getDemoUserById,
  getDemoUsers,
} from "./demoContacts";
import { localStore } from "./localStore";
import {
  normalizeAudioForSpeech,
  synthesizeTranslatedAudioDirect,
  transcribeAudioOnNativeAndroid,
  translateTextDirect,
  translateVoiceFromTranscriptDirect,
} from "../utils/clientTranslator";

const MEDIA_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;
const STATUS_EXPIRY_MS = 24 * 60 * 60 * 1000;
const REPORTS_STORAGE_KEY = "sur_user_reports_v1";
export const BLOCKED_USERS_CHANGED_EVENT = "sur:blocked-changed";
const AUTO_DELETE_MS: Partial<Record<AutoDeleteDuration, number>> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

const DELETED_CONTACTS_CACHE_PREFIX = "sur_deleted_contacts_v1_";

function readLocalDeletedContacts(uid: string): string[] {
  if (!uid || typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${DELETED_CONTACTS_CACHE_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

function addLocalDeletedContact(uid: string, targetUserId: string): void {
  if (!uid || !targetUserId || typeof localStorage === "undefined") return;
  try {
    const next = Array.from(new Set([...readLocalDeletedContacts(uid), targetUserId]));
    localStorage.setItem(`${DELETED_CONTACTS_CACHE_PREFIX}${uid}`, JSON.stringify(next));
  } catch {
    // Ignore storage quota restrictions
  }
}

function removeLocalDeletedContact(uid: string, targetUserId: string): void {
  if (!uid || !targetUserId || typeof localStorage === "undefined") return;
  try {
    const next = readLocalDeletedContacts(uid).filter((id) => id !== targetUserId);
    localStorage.setItem(`${DELETED_CONTACTS_CACHE_PREFIX}${uid}`, JSON.stringify(next));
  } catch {
    // Ignore storage quota restrictions
  }
}

const BLOCKED_USERS_CACHE_PREFIX = "sur_blocked_users_v1_";

export interface BlockedUsersEventDetail {
  action?: "block" | "unblock" | "sync";
  targetUserId?: string;
  blockedAt?: number;
}

function readLocalBlockedMap(uid: string): Record<string, number> {
  if (!uid || typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(`${BLOCKED_USERS_CACHE_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (k && typeof v === "number" && Number.isFinite(v)) {
        clean[k] = v;
      } else if (k) {
        clean[k] = 0;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeLocalBlockedMap(uid: string, map: Record<string, number>): void {
  if (!uid || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(`${BLOCKED_USERS_CACHE_PREFIX}${uid}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota restrictions
  }
}

function notifyBlockedUsersChanged(detail?: BlockedUsersEventDetail): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<BlockedUsersEventDetail>(BLOCKED_USERS_CHANGED_EVENT, { detail })
    );
  }
}

interface FirestoreMessageRecord extends Omit<Message, "audioBase64" | "mediaBase64"> {
  audioUrl?: string;
  mediaUrl?: string;
  mediaStoragePath?: string;
}

interface FirestoreStatusRecord
  extends Omit<StatusPost, "mediaBase64" | "audioBase64"> {
  mediaUrl?: string;
  mediaStoragePath?: string;
  audioUrl?: string;
}

interface ConversationDoc {
  id: string;
  participantIds: string[];
  isGroup: boolean;
  groupName?: string;
  lastMessage?: Pick<
    Message,
    | "id"
    | "senderId"
    | "receiverId"
    | "senderName"
    | "isGroup"
    | "type"
    | "text"
    | "durationSec"
    | "callType"
    | "fileName"
    | "isPrivate"
    | "status"
    | "createdAt"
  > | null;
  updatedAt: number;
}

const messageConvIndex = new Map<string, string>();
const messageMediaUrlCache = new Map<
  string,
  {
    mediaUrl: string;
    mediaMimeType?: string;
    fileName?: string;
    fileSize?: number;
    mediaQuality?: MediaQuality;
    expiresAt?: number;
  }
>();

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

function getConversationId(userA: string, userB: string): string {
  const a = typeof userA === "string" ? userA : "";
  const b = typeof userB === "string" ? userB : "";
  if (b.startsWith("grp_")) return b;
  if (a.startsWith("grp_")) return a;
  return [a, b].sort().join("__");
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function toMillisSafe(value: unknown, fallback = 0): number {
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

function sanitizeFirestoreUser(
  docId: string,
  raw: Partial<User> | undefined | null
): User {
  const data = raw || {};
  const resolvedId =
    typeof data.id === "string" && data.id.trim() ? data.id.trim() : docId;
  const resolvedPhone = typeof data.phone === "string" ? data.phone.trim() : "";
  const resolvedName =
    typeof data.name === "string" && data.name.trim()
      ? data.name.trim()
      : resolvedPhone || "SUR User";
  const resolvedCountry =
    typeof data.countryCode === "string" ? data.countryCode.trim() : "";
  const rawLang = data.preferredLanguage;
  const resolvedLang: LanguageCode =
    rawLang && ["en", "bn", "ar", "ur", "hi", "es"].includes(rawLang)
      ? rawLang
      : "en";
  const resolvedCreatedAt = toMillisSafe(data.createdAt, 0);
  const resolvedLastSeenAt = toMillisSafe(data.lastSeenAt, 0);
  return {
    id: resolvedId,
    name: resolvedName,
    phone: resolvedPhone,
    countryCode: resolvedCountry,
    avatar: typeof data.avatar === "string" ? data.avatar : "",
    status:
      typeof data.status === "string" && data.status.trim()
        ? data.status.trim()
        : "Available on SUR",
    preferredLanguage: resolvedLang,
    online: isUserEffectivelyOnline({
      id: resolvedId,
      online: Boolean(data.online),
      lastSeenAt: resolvedLastSeenAt,
    }),
    createdAt: resolvedCreatedAt,
    lastSeenAt: resolvedLastSeenAt,
    ...(data.lastSeenVisibility === "everyone" ||
    data.lastSeenVisibility === "contacts" ||
    data.lastSeenVisibility === "nobody"
      ? { lastSeenVisibility: data.lastSeenVisibility }
      : {}),
    ...(data.profilePhotoVisibility === "everyone" ||
    data.profilePhotoVisibility === "contacts" ||
    data.profilePhotoVisibility === "nobody"
      ? { profilePhotoVisibility: data.profilePhotoVisibility }
      : {}),
    ...(data.whoCanCallMe === "everyone" ||
    data.whoCanCallMe === "contacts" ||
    data.whoCanCallMe === "nobody"
      ? { whoCanCallMe: data.whoCanCallMe }
      : {}),
    ...(Array.isArray(data.privacyContactIds)
      ? {
          privacyContactIds: data.privacyContactIds
            .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
            .slice(0, 500),
        }
      : {}),
  };
}

async function syncPrivacyContactIds(uid: string): Promise<void> {
  if (!uid || isBrowserOffline()) return;
  try {
    const snap = await getDocs(collection(firebaseDb, "users", uid, "contacts"));
    const ids = snap.docs
      .map((d) => d.id)
      .filter((id) => id && !id.startsWith("grp_"))
      .slice(0, 500);
    await updateDoc(doc(firebaseDb, "users", uid), {
      privacyContactIds: ids,
    });
  } catch {
    // Non-blocking: rules deployment or transient offline state may reject public allowlist sync
  }
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "file";
}

function requireFirebaseUid(): string {
  const uid = firebaseAuth.currentUser?.uid;
  if (!uid) {
    throw new Error("Authentication required.");
  }
  return uid;
}

function createRecipientBlockedError(): Error {
  const err = new Error("Message could not be delivered.");
  (err as Error & { code?: string }).code = "recipient-blocked";
  return err;
}

export function isRecipientBlockedError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  return code === "recipient-blocked" || code === "permission-denied";
}

async function hydrateMessage(
  rec: Partial<FirestoreMessageRecord> | null | undefined,
  fallbackId = "",
  fallbackConvId = ""
): Promise<Message> {
  const raw = (rec && typeof rec === "object" ? rec : {}) as Partial<FirestoreMessageRecord>;
  const safeId =
    (typeof raw.id === "string" && raw.id.trim()) || fallbackId || makeId("msg");
  const safeConvId =
    (typeof raw.conversationId === "string" && raw.conversationId.trim()) ||
    fallbackConvId ||
    "";
  const safeType = (
    typeof raw.type === "string" && raw.type.trim() ? raw.type : "text"
  ) as Message["type"];
  const safeStatus = (
    typeof raw.status === "string" && raw.status.trim() ? raw.status : "sent"
  ) as Message["status"];
  const safeCreatedAt = toMillisSafe(raw.createdAt, Date.now());
  if (safeConvId) {
    messageConvIndex.set(safeId, safeConvId);
  }
  const isExpirableChatMedia =
    safeType === "image" || safeType === "video" || safeType === "voice";
  const rawExp = raw.expiresAt !== undefined ? toMillisSafe(raw.expiresAt, 0) : 0;
  const computedExp = isExpirableChatMedia
    ? rawExp > 0
      ? rawExp
      : safeCreatedAt + MEDIA_EXPIRY_MS
    : rawExp > 0
      ? rawExp
      : undefined;
  const isExpired = Boolean(
    raw.mediaExpired ||
      (isExpirableChatMedia && computedExp && computedExp <= Date.now())
  );

  if (isExpired && isExpirableChatMedia && !raw.mediaExpired && safeConvId) {
    // Automatically scrub expired chat photo/video media after 30 days (offline-safe)
    if (raw.mediaStoragePath) {
      deleteStorageObjectSafe(raw.mediaStoragePath).catch(() => {});
    }
    updateDoc(
      doc(firebaseDb, "conversations", safeConvId, "messages", safeId),
      { mediaExpired: true, mediaUrl: "", audioUrl: "", hasMedia: false }
    ).catch(() => {});
  }

  if (raw.mediaUrl && !isExpired && !raw.viewOnceViewed) {
    messageMediaUrlCache.set(safeId, {
      mediaUrl: raw.mediaUrl,
      mediaMimeType: raw.mediaMimeType,
      fileName: raw.fileName,
      fileSize: raw.fileSize,
      mediaQuality: raw.mediaQuality,
      expiresAt: computedExp,
    });
  }

  const msg: Message = {
    id: safeId,
    conversationId: safeConvId,
    senderId: typeof raw.senderId === "string" ? raw.senderId : "",
    receiverId: typeof raw.receiverId === "string" ? raw.receiverId : "",
    senderName: typeof raw.senderName === "string" ? raw.senderName : undefined,
    isGroup: Boolean(raw.isGroup),
    type: safeType,
    text: typeof raw.text === "string" ? raw.text : "",
    audioMimeType: raw.audioMimeType,
    durationSec: typeof raw.durationSec === "number" ? raw.durationSec : undefined,
    mediaMimeType: raw.mediaMimeType,
    mediaUrl:
      raw.mediaUrl && !isExpired && !raw.viewOnce && !raw.viewOnceViewed
        ? raw.mediaUrl
        : undefined,
    mediaQuality: raw.mediaQuality,
    viewOnce: Boolean(raw.viewOnce),
    viewOnceViewed: Boolean(raw.viewOnceViewed),
    hasMedia: Boolean(raw.mediaUrl || raw.hasMedia) && !isExpired && !raw.viewOnceViewed,
    mediaExpired: isExpired,
    expiresAt: computedExp,
    fileName: raw.fileName,
    fileSize: typeof raw.fileSize === "number" ? raw.fileSize : undefined,
    location: raw.location,
    sharedContact: raw.sharedContact,
    callType: raw.callType,
    replyTo: raw.replyTo,
    forwarded: raw.forwarded,
    isPrivate: Boolean(raw.isPrivate),
    status: safeStatus,
    createdAt: safeCreatedAt,
  };

  if (safeType === "voice" && raw.audioUrl && !isExpired) {
    msg.audioUrl = raw.audioUrl;
    try {
      msg.audioBase64 = await fetchUrlAsBase64(raw.audioUrl);
    } catch {
      // Keep direct audioUrl playable on weak network
    }
  }
  if (safeType === "file" && raw.mediaUrl && (raw.fileSize || 0) <= 1_500_000) {
    try {
      msg.mediaBase64 = await fetchUrlAsBase64(raw.mediaUrl);
    } catch {
      // Download on demand if offline
    }
  }
  return msg;
}

async function hydrateStatus(rec: FirestoreStatusRecord): Promise<StatusPost> {
  const post: StatusPost = {
    id: rec.id,
    userId: rec.userId,
    userName:
      typeof rec.userName === "string" && rec.userName.trim()
        ? rec.userName
        : "SUR User",
    userAvatar: typeof rec.userAvatar === "string" ? rec.userAvatar : "",
    type: rec.type,
    text: typeof rec.text === "string" ? rec.text : "",
    mood: rec.mood,
    bgStyle: rec.bgStyle,
    mediaUrl: rec.mediaUrl,
    mediaMimeType: rec.mediaMimeType,
    audioUrl: rec.audioUrl,
    audioMimeType: rec.audioMimeType,
    durationSec: rec.durationSec,
    sizeBytes: rec.sizeBytes,
    privacy: rec.privacy,
    allowShare: rec.allowShare,
    createdAt: rec.createdAt,
    expiresAt: rec.expiresAt,
  };
  return post;
}

const knownConversationIds = new Set<string>();
const conversationReadyListeners = new Map<string, Set<() => void>>();

function markConversationKnown(convId: string): void {
  if (!convId) return;
  const already = knownConversationIds.has(convId);
  knownConversationIds.add(convId);
  if (!already) {
    const listeners = conversationReadyListeners.get(convId);
    if (listeners) {
      for (const cb of Array.from(listeners)) {
        try {
          cb();
        } catch {
          // ignore
        }
      }
    }
  }
}

function onConversationReady(convId: string, cb: () => void): () => void {
  let set = conversationReadyListeners.get(convId);
  if (!set) {
    set = new Set();
    conversationReadyListeners.set(convId, set);
  }
  set.add(cb);
  return () => {
    const cur = conversationReadyListeners.get(convId);
    if (!cur) return;
    cur.delete(cb);
    if (cur.size === 0) {
      conversationReadyListeners.delete(convId);
    }
  };
}

async function ensureConversationDoc(
  convId: string,
  uid: string,
  receiverId: string
): Promise<void> {
  if (!convId || !receiverId) return;
  if (knownConversationIds.has(convId)) return;

  const convRef = doc(firebaseDb, "conversations", convId);
  try {
    const existing = await getDoc(convRef);
    if (existing.exists()) {
      markConversationKnown(convId);
      return;
    }
  } catch (err) {
    // Firestore rules evaluate resource.data on get() and deny non-existent conversation docs
    // when resource == null; only rethrow genuine offline/network errors and fall through to create.
    if (isTransientNetworkError(err)) {
      throw err;
    }
  }

  if (typeof receiverId === "string" && receiverId.startsWith("grp_")) {
    const grpSnap = await getDoc(doc(firebaseDb, "groups", receiverId));
    if (!grpSnap.exists()) {
      throw new Error("Group not found.");
    }
    const grp = grpSnap.data() as { name: string; memberIds: string[] };
    await setDoc(convRef, {
      id: convId,
      participantIds: grp.memberIds,
      isGroup: true,
      groupName: grp.name,
      lastMessage: null,
      updatedAt: Date.now(),
    });
    markConversationKnown(convId);
    return;
  }

  const participants = Array.from(new Set([uid, receiverId])).sort();
  await setDoc(convRef, {
    id: convId,
    participantIds: participants,
    isGroup: false,
    lastMessage: null,
    updatedAt: Date.now(),
  });
  markConversationKnown(convId);
}

function toLastMessageSummary(msg: Message): ConversationDoc["lastMessage"] {
  const summary: NonNullable<ConversationDoc["lastMessage"]> = {
    id: msg.id,
    senderId: msg.senderId,
    receiverId: msg.receiverId,
    type: msg.type,
    text: msg.text,
    status: msg.status,
    createdAt: msg.createdAt,
  };
  if (msg.senderName) summary.senderName = msg.senderName;
  if (typeof msg.isGroup === "boolean") summary.isGroup = msg.isGroup;
  if (typeof msg.durationSec === "number") summary.durationSec = msg.durationSec;
  if (msg.callType) summary.callType = msg.callType;
  if (msg.fileName) summary.fileName = msg.fileName;
  if (msg.isPrivate) summary.isPrivate = true;
  return summary;
}

export interface RealtimeHandlers {
  onNewMessage?: (msg: Message) => void;
  onMessageDeleted?: (payload: {
    messageId: string;
    conversationId: string;
    senderId: string;
    receiverId: string;
    isGroup: boolean;
  }) => void;
  onStatusUpdate?: (payload: {
    messageIds: string[];
    status: MessageStatus;
    peerId: string;
  }) => void;
  onPresenceUpdate?: (payload: {
    userId: string;
    online: boolean;
    lastSeenAt: number;
    avatar?: string;
    lastSeenVisibility?: User["lastSeenVisibility"];
    profilePhotoVisibility?: User["profilePhotoVisibility"];
    whoCanCallMe?: User["whoCanCallMe"];
    privacyContactIds?: string[];
  }) => void;
  onConversationAdded?: (peerId: string) => void;
  onReconnect?: () => void;
}

async function parseJsonResponse<T>(
  res: Response,
  fallbackError: string
): Promise<T> {
  const raw = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    throw new Error(
      res.status >= 500
        ? "Server is temporarily busy. Please try again."
        : fallbackError
    );
  }
  if (!res.ok) {
    const errMsg =
      typeof parsed?.error === "string" ? parsed.error : fallbackError;
    throw new Error(errMsg);
  }
  return parsed as T;
}

class SurDatabaseService {
  makeClientMessageId(): string {
    return makeId("msg");
  }

  private authHeaders(token: string): Record<string, string> {
    return {
      "Content-Type": "application/json",
      "X-Requested-With": "SUR-App",
      Authorization: `Bearer ${token}`,
    };
  }

  private async getFreshAuthHeaders(token: string): Promise<Record<string, string>> {
    let resolvedToken = token;
    if (!token.startsWith("local_tok_") && firebaseAuth.currentUser) {
      try {
        resolvedToken = await firebaseAuth.currentUser.getIdToken();
      } catch {
        // Fallback to existing token if refresh fails offline
      }
    }
    return this.authHeaders(resolvedToken);
  }

  async fetchContacts(token: string): Promise<ContactItem[]> {
    if (token.startsWith("local_tok_")) {
      return localStore.fetchContacts(token);
    }
    const uid = requireFirebaseUid();

    const demoUsers = getDemoUsers();
    const demoIds = new Set(demoUsers.map((u) => u.id));

    const [contactsRes, convsRes, groupsRes, settingsRes] = await Promise.allSettled([
      getDocs(
        query(collection(firebaseDb, "users", uid, "contacts"), limit(100))
      ),
      getDocs(
        query(
          collection(firebaseDb, "conversations"),
          where("participantIds", "array-contains", uid),
          limit(100)
        )
      ),
      getDocs(
        query(
          collection(firebaseDb, "groups"),
          where("memberIds", "array-contains", uid),
          limit(50)
        )
      ),
      getDoc(doc(firebaseDb, "users", uid, "private", "settings")),
    ]);

    const contactsDocs =
      contactsRes.status === "fulfilled" ? contactsRes.value.docs : [];
    const convsDocs = convsRes.status === "fulfilled" ? convsRes.value.docs : [];
    const groupsDocs =
      groupsRes.status === "fulfilled" ? groupsRes.value.docs : [];
    const settingsPrefs: Partial<UserPreferences> =
      settingsRes.status === "fulfilled" && settingsRes.value.exists()
        ? ((settingsRes.value.data() as { preferences?: Partial<UserPreferences> })
            .preferences || {})
        : {};
    const deletedSet = new Set([
      ...(Array.isArray(settingsPrefs.deletedContactIds)
        ? settingsPrefs.deletedContactIds
        : []),
      ...readLocalDeletedContacts(uid),
    ]);
    const pinnedSet = new Set(
      Array.isArray(settingsPrefs.pinnedConversationIds)
        ? settingsPrefs.pinnedConversationIds
        : []
    );

    const peerLastMessage = new Map<string, ConversationDoc["lastMessage"]>();
    const directPeerIds = new Set<string>();

    for (const d of contactsDocs) {
      const data = d.data() as { contactUserId?: string };
      const contactUid =
        typeof data?.contactUserId === "string" && data.contactUserId.trim()
          ? data.contactUserId.trim()
          : d.id;
      if (contactUid && !contactUid.startsWith("grp_") && contactUid !== uid) {
        directPeerIds.add(contactUid);
      }
    }

    const convsById = new Map<string, ConversationDoc>();
    for (const d of convsDocs) {
      const conv = d.data() as ConversationDoc;
      const convId = conv.id || d.id;
      convsById.set(convId, { ...conv, id: convId });
      if (!conv.isGroup && Array.isArray(conv.participantIds)) {
        const peerId = conv.participantIds.find((p) => p !== uid);
        if (peerId) {
          directPeerIds.add(peerId);
          if (conv.lastMessage && typeof conv.lastMessage === "object") {
            peerLastMessage.set(peerId, conv.lastMessage);
          }
        }
      }
    }

    for (const demo of demoUsers) {
      if (demo.id !== uid) {
        directPeerIds.add(demo.id);
      }
    }

    for (const deletedId of deletedSet) {
      directPeerIds.delete(deletedId);
    }

    const list: ContactItem[] = [];

    const peerFetches = Array.from(directPeerIds).map(async (peerId) => {
      if (!peerId || typeof peerId !== "string") return;
      let peer: User | undefined;
      try {
        const snap = await getDoc(doc(firebaseDb, "users", peerId));
        if (snap.exists()) {
          peer = sanitizeFirestoreUser(peerId, snap.data() as Partial<User>);
        }
      } catch {
        // Offline/network error falls back to demo user below when applicable
      }
      if (!peer && demoIds.has(peerId)) {
        peer = getDemoUserById(peerId);
      }
      if (!peer) return;
      if (deletedSet.has(peer.id || peerId)) return;

      const convId = getConversationId(uid, peerId);
      const existingConv = convsById.get(convId);
      let lastMessage = peerLastMessage.get(peerId) || null;
      // Preserve Privacy Chat auto-delete rules only for private messages; never hide normal messages
      const isPrivacyPeer =
        Array.isArray(settingsPrefs.privacyConversationIds) &&
        settingsPrefs.privacyConversationIds.includes(peerId);
      if (isPrivacyPeer && lastMessage?.isPrivate) {
        const timerMode: AutoDeleteDuration =
          (settingsPrefs.autoDeleteTimers &&
          typeof settingsPrefs.autoDeleteTimers === "object"
            ? settingsPrefs.autoDeleteTimers[peerId]
            : undefined) || "on_exit";
        const ttlMs = AUTO_DELETE_MS[timerMode] || 0;
        if (timerMode === "on_exit" || (ttlMs > 0 && lastMessage.createdAt <= Date.now() - ttlMs)) {
          lastMessage = null;
        }
      }
      if (!existingConv && demoIds.has(peerId)) {
        const starter = getDemoStarterMessage(uid, peerId, convId);
        if (starter && !isPrivacyPeer) {
          lastMessage = {
            id: starter.id,
            senderId: starter.senderId,
            receiverId: starter.receiverId,
            senderName: starter.senderName,
            isGroup: false,
            type: starter.type,
            text: starter.text,
            status: starter.status,
            createdAt: starter.createdAt,
          };
        }
      }
      const blockedMap = readLocalBlockedMap(uid);
      const blockedAt = blockedMap[peer.id || peerId] || 0;
      if (blockedAt > 0 && lastMessage && lastMessage.senderId !== uid && lastMessage.createdAt >= blockedAt) {
        lastMessage = null;
      }
      const unreadCount =
        !blockedAt &&
        lastMessage &&
        lastMessage.senderId !== uid &&
        lastMessage.status !== "seen" &&
        Boolean(existingConv)
          ? 1
          : 0;
      list.push({
        user: {
          ...peer,
          id: peer.id || peerId,
          avatar: peer.avatar || "",
          online: isUserEffectivelyOnline(peer),
        },
        isGroup: false,
        lastMessage,
        unreadCount,
      });
    });
    await Promise.all(peerFetches);

    const seenGroupIds = new Set<string>();
    for (const d of groupsDocs) {
      const grp = d.data() as {
        id: string;
        name: string;
        memberIds: string[];
        createdAt: number;
      };
      const grpId = grp.id || d.id;
      if (!grpId || deletedSet.has(grpId)) continue;
      seenGroupIds.add(grpId);
      const conv = convsById.get(grpId);
      const lastMessage = conv?.lastMessage || null;
      const unreadCount =
        lastMessage &&
        lastMessage.senderId !== uid &&
        lastMessage.status !== "seen"
          ? 1
          : 0;
      const memberCount = Array.isArray(grp.memberIds) ? grp.memberIds.length : 1;
      list.push({
        user: {
          id: grpId,
          name: grp.name || conv?.groupName || "SUR Group",
          phone: `${memberCount} members`,
          countryCode: "",
          avatar: getGroupPhoto(grpId) || "",
          status: `${memberCount} members`,
          preferredLanguage: "en",
          createdAt: grp.createdAt || conv?.updatedAt || Date.now(),
          lastSeenAt: conv?.updatedAt || grp.createdAt || Date.now(),
        },
        isGroup: true,
        memberCount,
        lastMessage,
        unreadCount,
      });
    }

    // Fallback: include any group conversations not yet returned by the groups query
    for (const [convId, conv] of convsById.entries()) {
      if (!conv.isGroup || seenGroupIds.has(convId) || deletedSet.has(convId)) continue;
      const lastMessage = conv.lastMessage || null;
      const unreadCount =
        lastMessage &&
        lastMessage.senderId !== uid &&
        lastMessage.status !== "seen"
          ? 1
          : 0;
      const memberCount = Array.isArray(conv.participantIds)
        ? Math.max(1, conv.participantIds.length)
        : 1;
      const ts = conv.updatedAt || lastMessage?.createdAt || Date.now();
      list.push({
        user: {
          id: convId,
          name: conv.groupName || "SUR Group",
          phone: `${memberCount} members`,
          countryCode: "",
          avatar: getGroupPhoto(convId) || "",
          status: `${memberCount} members`,
          preferredLanguage: "en",
          createdAt: ts,
          lastSeenAt: ts,
        },
        isGroup: true,
        memberCount,
        lastMessage,
        unreadCount,
      });
    }

    list.sort((a, b) => {
      const aPinned = pinnedSet.has(a.user.id) ? 1 : 0;
      const bPinned = pinnedSet.has(b.user.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      const tA = a.lastMessage ? a.lastMessage.createdAt : a.user.createdAt;
      const tB = b.lastMessage ? b.lastMessage.createdAt : b.user.createdAt;
      return tB - tA;
    });
    return list;
  }

  async fetchDirectoryUsers(token: string): Promise<User[]> {
    if (token.startsWith("local_tok_")) {
      return localStore.fetchDirectoryUsers(token);
    }
    const uid = requireFirebaseUid();
    const byId = new Map<string, User>();
    try {
      const snap = await getDocs(query(collection(firebaseDb, "users"), limit(100)));
      for (const d of snap.docs) {
        const raw = d.data() as Partial<User> | undefined;
        if (!raw) continue;
        const resolvedId =
          typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : d.id;
        if (!resolvedId || resolvedId === uid) continue;
        const resolvedName =
          typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "";
        const resolvedPhone =
          typeof raw.phone === "string" && raw.phone.trim() ? raw.phone.trim() : "";
        // Skip incomplete/placeholder docs that lack both name and phone
        if (!resolvedName && !resolvedPhone) continue;
        byId.set(resolvedId, {
          id: resolvedId,
          name: resolvedName || resolvedPhone || "SUR User",
          phone: resolvedPhone,
          countryCode: typeof raw.countryCode === "string" ? raw.countryCode : "",
          avatar: typeof raw.avatar === "string" ? raw.avatar : "",
          status: typeof raw.status === "string" ? raw.status : "",
          preferredLanguage: raw.preferredLanguage || "en",
          online: isUserEffectivelyOnline(raw),
          createdAt: typeof raw.createdAt === "number" ? raw.createdAt : 0,
          lastSeenAt: typeof raw.lastSeenAt === "number" ? raw.lastSeenAt : 0,
        });
      }
    } catch {
      // Offline/network fallback still exposes seeded SUR directory users
    }
    for (const demo of getDemoUsers()) {
      if (demo.id !== uid && !byId.has(demo.id)) {
        byId.set(demo.id, demo);
      }
    }
    return Array.from(byId.values());
  }

  async getUserById(token: string, userId: string): Promise<User | null> {
    if (token.startsWith("local_tok_")) {
      return localStore.getUserById(token, userId);
    }
    const uid = requireFirebaseUid();
    const cleanId = userId.trim().replace(/^sur:/i, "").trim();
    if (!cleanId || cleanId === uid) return null;

    const demoTarget = getDemoUserById(cleanId);
    if (demoTarget) return demoTarget;

    try {
      const snap = await getDoc(doc(firebaseDb, "users", cleanId));
      if (snap.exists()) {
        const raw = snap.data() as Partial<User>;
        const resolvedId =
          typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : snap.id;
        return {
          id: resolvedId,
          name:
            typeof raw.name === "string" && raw.name.trim()
              ? raw.name.trim()
              : typeof raw.phone === "string" && raw.phone.trim()
                ? raw.phone.trim()
                : "SUR User",
          phone: typeof raw.phone === "string" ? raw.phone : "",
          countryCode: typeof raw.countryCode === "string" ? raw.countryCode : "",
          avatar: typeof raw.avatar === "string" ? raw.avatar : "",
          status: typeof raw.status === "string" ? raw.status : "",
          preferredLanguage: raw.preferredLanguage || "en",
          online: isUserEffectivelyOnline(raw),
          createdAt: typeof raw.createdAt === "number" ? raw.createdAt : 0,
          lastSeenAt: typeof raw.lastSeenAt === "number" ? raw.lastSeenAt : 0,
        };
      }
    } catch {
      // Fallback to directory scan below
    }

    const dir = await this.fetchDirectoryUsers(token);
    const lower = cleanId.toLowerCase();
    return dir.find((u) => (u.id || "").toLowerCase() === lower) || null;
  }

  async searchUsersByPhone(token: string, phoneQuery: string): Promise<User[]> {
    if (token.startsWith("local_tok_")) {
      return localStore.searchUsersByPhone(token, phoneQuery);
    }
    const all = await this.fetchDirectoryUsers(token);
    const cleanRaw = phoneQuery.trim().replace(/^sur:/i, "").trim();
    const q = cleanRaw.toLowerCase();
    const digits = cleanRaw.replace(/\D/g, "");
    if (!q) return all;

    const matched = all.filter(
      (u) =>
        u.id.toLowerCase() === q ||
        u.id.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        (digits.length >= 2 && u.phone.replace(/\D/g, "").includes(digits))
    );

    if (matched.length === 0 && !/\s/.test(cleanRaw) && cleanRaw.length >= 3) {
      const direct = await this.getUserById(token, cleanRaw);
      if (direct) return [direct];
    }

    return matched;
  }

  async addContact(token: string, contactUserId: string): Promise<User | null> {
    if (token.startsWith("local_tok_")) {
      return localStore.addContact(token, contactUserId);
    }
    const uid = requireFirebaseUid();
    if (contactUserId === uid) return null;

    try {
      removeLocalDeletedContact(uid, contactUserId);
      const targetSnap = await getDoc(doc(firebaseDb, "users", contactUserId));
      const demoTarget = getDemoUserById(contactUserId);
      if (!targetSnap.exists() && !demoTarget) return null;
      await setDoc(
        doc(firebaseDb, "users", uid, "contacts", contactUserId),
        {
          contactUserId,
          addedAt: Date.now(),
        },
        { merge: true }
      );
      try {
        const settingsRef = doc(firebaseDb, "users", uid, "private", "settings");
        const sSnap = await getDoc(settingsRef);
        if (sSnap.exists()) {
          const sData = sSnap.data() as { preferences?: Partial<UserPreferences> };
          const deleted = Array.isArray(sData.preferences?.deletedContactIds)
            ? sData.preferences!.deletedContactIds
            : [];
          if (deleted.includes(contactUserId)) {
            await setDoc(
              settingsRef,
              {
                preferences: stripUndefinedDeep({
                  ...sData.preferences,
                  deletedContactIds: deleted.filter((id) => id !== contactUserId),
                }),
                updatedAt: Date.now(),
              },
              { merge: true }
            );
          }
        }
      } catch {
        // Non-fatal preference cleanup
      }
      // Create shared 1-to-1 conversation doc in the background so the other phone discovers this connection
      // via its live conversations listener without blocking addContact on slow networks.
      if (targetSnap.exists() && !contactUserId.startsWith("grp_")) {
        void ensureConversationDoc(
          getConversationId(uid, contactUserId),
          uid,
          contactUserId
        ).catch(() => {});
      }
      void syncPrivacyContactIds(uid);
      const target = targetSnap.exists()
        ? sanitizeFirestoreUser(contactUserId, targetSnap.data() as Partial<User>)
        : demoTarget!;
      return { ...target, id: target.id || contactUserId, avatar: target.avatar || "" };
    } catch (err) {
      if (isTransientNetworkError(err)) {
        throw new Error("Network connection failed. Please check your internet and try again.");
      }
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${uid}/contacts/${contactUserId}`
      );
    }
  }

  isContactDeleted(uid: string, peerId: string): boolean {
    if (!uid || !peerId) return false;
    return readLocalDeletedContacts(uid).includes(peerId);
  }

  async deleteContact(token: string, targetUserId: string): Promise<void> {
    if (!targetUserId) return;
    if (token.startsWith("local_tok_")) {
      localStore.deleteContact(token, targetUserId);
      return;
    }
    const uid = requireFirebaseUid();
    // Synchronously mark deleted locally so concurrent realtime listeners or refreshes never resurrect it
    addLocalDeletedContact(uid, targetUserId);
    knownConversationIds.delete(getConversationId(uid, targetUserId));

    // Delete contact doc & clear 1-to-1 chat history in parallel so slow/failing history deletes never block contact deletion
    const contactCleanup = deleteDoc(
      doc(firebaseDb, "users", uid, "contacts", targetUserId)
    ).catch(() => {
      // Contact doc might not exist yet for demo/conversation-only peers
    });
    const historyCleanup = !targetUserId.startsWith("grp_")
      ? this.clearChatHistory(token, targetUserId).catch(() => {})
      : Promise.resolve();

    const settingsSync = (async () => {
      try {
        const settingsRef = doc(firebaseDb, "users", uid, "private", "settings");
        const sSnap = await withNetworkTimeout(
          getDoc(settingsRef),
          4_000,
          "Load settings"
        );
        const existingPrefs = sSnap.exists()
          ? ((sSnap.data() as { preferences?: Partial<UserPreferences> }).preferences || {})
          : {};
        const nextTimers =
          existingPrefs.autoDeleteTimers && typeof existingPrefs.autoDeleteTimers === "object"
            ? { ...existingPrefs.autoDeleteTimers }
            : {};
        delete nextTimers[targetUserId];
        const mergedDeleted = Array.from(
          new Set([
            ...(Array.isArray(existingPrefs.deletedContactIds)
              ? existingPrefs.deletedContactIds
              : []),
            ...readLocalDeletedContacts(uid),
            targetUserId,
          ])
        );
        await withNetworkTimeout(
          setDoc(
            settingsRef,
            {
              preferences: stripUndefinedDeep({
                ...existingPrefs,
                deletedContactIds: mergedDeleted,
                pinnedConversationIds: (
                  Array.isArray(existingPrefs.pinnedConversationIds)
                    ? existingPrefs.pinnedConversationIds
                    : []
                ).filter((id) => id !== targetUserId),
                mutedConversationIds: (
                  Array.isArray(existingPrefs.mutedConversationIds)
                    ? existingPrefs.mutedConversationIds
                    : []
                ).filter((id) => id !== targetUserId),
                privacyConversationIds: (
                  Array.isArray(existingPrefs.privacyConversationIds)
                    ? existingPrefs.privacyConversationIds
                    : []
                ).filter((id) => id !== targetUserId),
                hiddenConversationIds: (
                  Array.isArray(existingPrefs.hiddenConversationIds)
                    ? existingPrefs.hiddenConversationIds
                    : []
                ).filter((id) => id !== targetUserId),
                autoDeleteTimers: nextTimers,
              }),
              updatedAt: Date.now(),
            },
            { merge: true }
          ),
          4_000,
          "Save deleted contact"
        );
      } catch {
        // Local deleted-contact cache still prevents resurrection offline or during transient rules/network issues
      }
    })();

    await Promise.allSettled([contactCleanup, settingsSync]);
    void syncPrivacyContactIds(uid);
    void historyCleanup;
  }

  async getFreshUserProfile(token: string, peerId: string): Promise<User | null> {
    if (!peerId || peerId.startsWith("grp_")) return null;
    if (token.startsWith("local_tok_")) {
      return localStore.getUserById(token, peerId);
    }
    if (!firebaseAuth.currentUser || isBrowserOffline()) return null;
    try {
      const snap = await withNetworkTimeout(
        getDoc(doc(firebaseDb, "users", peerId)),
        3_000,
        "Load user profile"
      );
      if (!snap.exists()) return null;
      return sanitizeFirestoreUser(peerId, snap.data() as Partial<User>);
    } catch {
      return null;
    }
  }

  async reportUser(
    token: string,
    targetUserId: string,
    reason = "inappropriate"
  ): Promise<void> {
    if (token.startsWith("local_tok_")) {
      localStore.reportUser(token, targetUserId, reason);
      return;
    }
    const uid = requireFirebaseUid();
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(REPORTS_STORAGE_KEY);
        const list = raw ? (JSON.parse(raw) as unknown[]) : [];
        list.push({
          reporterId: uid,
          targetUserId,
          reason,
          createdAt: Date.now(),
        });
        localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(list.slice(-100)));
      }
    } catch {
      // Ignore storage quota error
    }
  }

  getCachedBlockedMap(uid: string): Record<string, number> {
    return readLocalBlockedMap(uid);
  }

  subscribeToBlockedUsers(
    uid: string,
    onChange: (blockedMap: Record<string, number>) => void
  ): () => void {
    if (!uid || !firebaseAuth.currentUser) return () => {};
    let disposed = false;
    const unsub = onSnapshot(
      query(collection(firebaseDb, "users", uid, "blocked"), limit(200)),
      (snap) => {
        if (disposed) return;
        const nextMap: Record<string, number> = {};
        for (const d of snap.docs) {
          const data = d.data() as { targetUserId?: string; blockedAt?: number };
          const targetId = String(data?.targetUserId || d.id || "").trim();
          if (!targetId) continue;
          const blockedAt =
            typeof data?.blockedAt === "number" && Number.isFinite(data.blockedAt)
              ? data.blockedAt
              : 0;
          nextMap[targetId] = blockedAt;
        }
        writeLocalBlockedMap(uid, nextMap);
        onChange(nextMap);
      },
      () => {
        // Keep cached blocked list on transient network error
      }
    );
    return () => {
      disposed = true;
      try {
        unsub();
      } catch {
        // Ignore unsubscribe error
      }
    };
  }

  async fetchBlockedUsers(token: string): Promise<User[]> {
    if (token.startsWith("local_tok_")) {
      return localStore.fetchBlockedUsers(token);
    }
    const uid = requireFirebaseUid();
    try {
      const snap = await getDocs(
        query(collection(firebaseDb, "users", uid, "blocked"), limit(200))
      );
      const nextMap: Record<string, number> = {};
      const entries = snap.docs
        .map((d) => {
          const data = d.data() as { targetUserId?: string; blockedAt?: number };
          const targetUserId = String(data?.targetUserId || d.id || "").trim();
          const blockedAt =
            typeof data?.blockedAt === "number" && Number.isFinite(data.blockedAt)
              ? data.blockedAt
              : 0;
          if (targetUserId) nextMap[targetUserId] = blockedAt;
          return { targetUserId, blockedAt };
        })
        .filter((e) => Boolean(e.targetUserId));
      writeLocalBlockedMap(uid, nextMap);

      const users = await Promise.all(
        entries.map(async ({ targetUserId }) => {
          try {
            const uSnap = await getDoc(doc(firebaseDb, "users", targetUserId));
            if (uSnap.exists()) {
              return sanitizeFirestoreUser(
                targetUserId,
                uSnap.data() as Partial<User>
              );
            }
          } catch {
            // Do not let a single failed user lookup clear the block list
          }
          return (
            getDemoUserById(targetUserId) || {
              id: targetUserId,
              name: "SUR User",
              phone: "",
              countryCode: "",
              avatar: "",
              status: "",
              preferredLanguage: "en" as const,
              online: false,
              createdAt: 0,
              lastSeenAt: 0,
            }
          );
        })
      );
      return users;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/blocked`);
    }
  }

  async blockUser(token: string, targetUserId: string): Promise<User[]> {
    const cleanTargetId = String(targetUserId || "").trim();
    if (!cleanTargetId) return this.fetchBlockedUsers(token);
    if (token.startsWith("local_tok_")) {
      const list = localStore.blockUser(token, cleanTargetId);
      notifyBlockedUsersChanged({
        action: "block",
        targetUserId: cleanTargetId,
        blockedAt: Date.now(),
      });
      return list;
    }
    const uid = requireFirebaseUid();
    const blockedAt = Date.now();
    try {
      await setDoc(
        doc(firebaseDb, "users", uid, "blocked", cleanTargetId),
        {
          targetUserId: cleanTargetId,
          blockedAt,
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${uid}/blocked/${cleanTargetId}`
      );
    }
    const localMap = readLocalBlockedMap(uid);
    localMap[cleanTargetId] = blockedAt;
    writeLocalBlockedMap(uid, localMap);
    notifyBlockedUsersChanged({
      action: "block",
      targetUserId: cleanTargetId,
      blockedAt,
    });
    try {
      return await this.fetchBlockedUsers(token);
    } catch {
      return [];
    }
  }

  async unblockUser(token: string, targetUserId: string): Promise<User[]> {
    const cleanTargetId = String(targetUserId || "").trim();
    if (!cleanTargetId) return this.fetchBlockedUsers(token);
    if (token.startsWith("local_tok_")) {
      const list = localStore.unblockUser(token, cleanTargetId);
      notifyBlockedUsersChanged({
        action: "unblock",
        targetUserId: cleanTargetId,
      });
      return list;
    }
    const uid = requireFirebaseUid();
    try {
      await deleteDoc(doc(firebaseDb, "users", uid, "blocked", cleanTargetId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${uid}/blocked/${cleanTargetId}`
      );
    }
    const localMap = readLocalBlockedMap(uid);
    delete localMap[cleanTargetId];
    writeLocalBlockedMap(uid, localMap);
    notifyBlockedUsersChanged({
      action: "unblock",
      targetUserId: cleanTargetId,
    });
    try {
      return await this.fetchBlockedUsers(token);
    } catch {
      return [];
    }
  }

  async fetchUserFiles(
    token: string
  ): Promise<{ files: UserFileItem[]; storageBytes: number }> {
    if (token.startsWith("local_tok_")) {
      return localStore.fetchUserFiles(token);
    }
    const uid = requireFirebaseUid();
    try {
      const convsSnap = await getDocs(
        query(
          collection(firebaseDb, "conversations"),
          where("participantIds", "array-contains", uid),
          limit(40)
        )
      );

      let storageBytes = 0;
      const files: UserFileItem[] = [];

      await Promise.all(
        convsSnap.docs.map(async (convDoc) => {
          const conv = convDoc.data() as ConversationDoc;
          const peerId = conv.isGroup
            ? conv.id
            : conv.participantIds.find((p) => p !== uid) || conv.id;
          let peerName = conv.groupName || "SUR Friend";
          if (!conv.isGroup && peerId !== conv.id) {
            const uSnap = await getDoc(doc(firebaseDb, "users", peerId));
            if (uSnap.exists()) {
              peerName = (uSnap.data() as User).name || peerName;
            } else {
              const demoPeer = getDemoUserById(peerId);
              if (demoPeer) peerName = demoPeer.name;
            }
          }

          const msgSnap = await getDocs(
            query(
              collection(firebaseDb, "conversations", conv.id, "messages"),
              orderBy("createdAt", "desc"),
              limit(50)
            )
          );

          for (const md of msgSnap.docs) {
            const msg = md.data() as FirestoreMessageRecord;
            messageConvIndex.set(msg.id, conv.id);
            const size = msg.fileSize || (msg.text || "").length;
            storageBytes += size;

            const voiceExp = msg.expiresAt ?? msg.createdAt + MEDIA_EXPIRY_MS;
            if (
              msg.type === "voice" &&
              msg.audioUrl &&
              !msg.mediaExpired &&
              voiceExp > Date.now()
            ) {
              let audioBase64: string | undefined;
              try {
                audioBase64 = await fetchUrlAsBase64(msg.audioUrl);
              } catch {
                audioBase64 = undefined;
              }
              files.push({
                id: msg.id,
                category: "voice",
                peerId,
                peerName,
                title: msg.text?.trim() || `Voice (${msg.durationSec || 1}s)`,
                mimeType: msg.audioMimeType || "audio/webm",
                sizeBytes: msg.fileSize || 0,
                durationSec: msg.durationSec || 1,
                audioBase64,
                createdAt: msg.createdAt,
              });
            } else if (msg.type === "image" && msg.mediaUrl && !msg.mediaExpired) {
              files.push({
                id: msg.id,
                category: "photos",
                peerId,
                peerName,
                title: msg.fileName || "Photo",
                mimeType: msg.mediaMimeType || "image/jpeg",
                sizeBytes: msg.fileSize || 0,
                createdAt: msg.createdAt,
              });
            } else if (msg.type === "video" && msg.mediaUrl && !msg.mediaExpired) {
              files.push({
                id: msg.id,
                category: "videos",
                peerId,
                peerName,
                title: msg.fileName || "Video",
                mimeType: msg.mediaMimeType || "video/mp4",
                sizeBytes: msg.fileSize || 0,
                createdAt: msg.createdAt,
              });
            } else if (msg.type === "file" && msg.mediaUrl) {
              files.push({
                id: msg.id,
                category: "documents",
                peerId,
                peerName,
                title: msg.fileName || "Document",
                mimeType: msg.mediaMimeType || "application/octet-stream",
                sizeBytes: msg.fileSize || 0,
                createdAt: msg.createdAt,
              });
            }
          }
        })
      );

      files.sort((a, b) => b.createdAt - a.createdAt);
      return { files, storageBytes };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "conversations");
    }
  }

  async deleteUserFile(
    token: string,
    messageId: string
  ): Promise<{ files: UserFileItem[]; storageBytes: number }> {
    if (token.startsWith("local_tok_")) {
      return localStore.deleteUserFile(token, messageId);
    }
    await this.deleteMessage(token, messageId);
    return this.fetchUserFiles(token);
  }

  async createGroup(
    token: string,
    name: string,
    memberIds: string[],
    avatar?: string
  ): Promise<{ id: string; name: string; avatar?: string }> {
    if (token.startsWith("local_tok_")) {
      return localStore.createGroup(token, name, memberIds, avatar);
    }
    const uid = requireFirebaseUid();
    let myName = firebaseAuth.currentUser?.displayName || "SUR User";
    if (!isBrowserOffline()) {
      try {
        const mySnap = await withNetworkTimeout(
          getDoc(doc(firebaseDb, "users", uid)),
          2_500,
          "Profile lookup"
        );
        if (mySnap.exists()) {
          const fetchedName = ((mySnap.data() as User).name || "").trim();
          if (fetchedName) myName = fetchedName;
        }
      } catch {
        // Keep displayName / default fallback if profile read is slow or blocked
      }
    }
    myName = Array.from(myName.trim()).slice(0, 60).join("") || "SUR User";
    const groupId = makeId("grp");
    const validIdPattern = /^[a-zA-Z0-9_-]{1,128}$/;
    const sanitizedMemberIds = (memberIds || [])
      .map((id) => (typeof id === "string" ? id.trim() : ""))
      .filter((id) => validIdPattern.test(id));
    const uniqueMembers = Array.from(new Set([uid, ...sanitizedMemberIds])).slice(0, 100);
    const cleanName = Array.from(name.trim()).slice(0, 60).join("") || "SUR Group";
    const cleanAvatar = (avatar || "").trim();
    const now = Date.now();

    const firstMsg: FirestoreMessageRecord = {
      id: makeId("msg"),
      conversationId: groupId,
      senderId: uid,
      senderName: myName,
      receiverId: groupId,
      isGroup: true,
      type: "text",
      text: `${myName} created "${cleanName}"`,
      status: "delivered",
      createdAt: now,
    };

    const groupPayload = {
      id: groupId,
      name: cleanName,
      memberIds: uniqueMembers,
      createdBy: uid,
      createdAt: now,
    };
    const convPayload = {
      id: groupId,
      participantIds: uniqueMembers,
      isGroup: true,
      groupName: cleanName,
      lastMessage: toLastMessageSummary(firstMsg),
      updatedAt: now,
    };

    // Start Firestore writes immediately (queued in persistentLocalCache even when offline/slow)
    const groupWritePromise = setDoc(doc(firebaseDb, "groups", groupId), groupPayload);
    const convWritePromise = setDoc(doc(firebaseDb, "conversations", groupId), convPayload);

    let groupWriteErr: unknown = null;
    let convWriteErr: unknown = null;
    let groupQueuedOffline = false;
    let convQueuedOffline = false;

    if (isBrowserOffline()) {
      groupQueuedOffline = true;
      convQueuedOffline = true;
      groupWritePromise.catch(() => {});
      convWritePromise.catch(() => {});
    } else {
      const [gRes, cRes] = await Promise.allSettled([
        withNetworkTimeout(groupWritePromise, 8_000, "Group creation"),
        withNetworkTimeout(convWritePromise, 8_000, "Group conversation sync"),
      ]);
      if (gRes.status === "rejected") {
        if (isTransientNetworkError(gRes.reason)) {
          groupQueuedOffline = true;
        } else {
          groupWriteErr = gRes.reason;
        }
      }
      if (cRes.status === "rejected") {
        if (isTransientNetworkError(cRes.reason)) {
          convQueuedOffline = true;
        } else {
          convWriteErr = cRes.reason;
        }
      }
    }

    // Only abort if both group and conversation writes failed permanently (non-network errors)
    if (groupWriteErr && convWriteErr) {
      handleFirestoreError(groupWriteErr, OperationType.CREATE, `groups/${groupId}`);
    }

    if (cleanAvatar) {
      try {
        // Save silently so GROUP_PHOTO_CHANGED_EVENT doesn't trigger a premature contacts overwrite
        saveGroupPhoto(groupId, cleanAvatar, true);
      } catch {
        // Ignore local photo storage errors so group creation never fails
      }
    }

    if (!convWriteErr) {
      markConversationKnown(groupId);
      // Write welcome message in the background so slow network never blocks opening the new group
      void withNetworkTimeout(
        setDoc(doc(firebaseDb, "conversations", groupId, "messages", firstMsg.id), firstMsg),
        8_000,
        "Group welcome message"
      ).catch(() => {
        // Non-fatal if initial welcome message hits a transient rules read race or timeout
      });
    } else if (groupQueuedOffline || convQueuedOffline) {
      markConversationKnown(groupId);
    }

    return { id: groupId, name: cleanName, avatar: cleanAvatar };
  }

  async getGroupDetails(token: string, groupId: string): Promise<GroupDetails | null> {
    if (token.startsWith("local_tok_")) {
      return localStore.getGroupDetails(token, groupId);
    }
    const uid = requireFirebaseUid();
    try {
      let grp: {
        id: string;
        name: string;
        memberIds: string[];
        createdBy: string;
        createdAt: number;
      } | null = null;

      try {
        const grpSnap = await withNetworkTimeout(
          getDoc(doc(firebaseDb, "groups", groupId)),
          5_000,
          "Group lookup"
        );
        if (grpSnap.exists()) {
          grp = grpSnap.data() as {
            id: string;
            name: string;
            memberIds: string[];
            createdBy: string;
            createdAt: number;
          };
        }
      } catch {
        // Fall through to conversation doc lookup
      }

      if (!grp) {
        const convSnap = await withNetworkTimeout(
          getDoc(doc(firebaseDb, "conversations", groupId)),
          5_000,
          "Group conversation lookup"
        );
        if (!convSnap.exists()) return null;
        const conv = convSnap.data() as ConversationDoc;
        if (!conv.isGroup) return null;
        grp = {
          id: conv.id || groupId,
          name: conv.groupName || "SUR Group",
          memberIds: Array.isArray(conv.participantIds) ? conv.participantIds : [uid],
          createdBy: uid,
          createdAt: conv.updatedAt || Date.now(),
        };
      }

      const members: User[] = [];
      for (const mId of grp.memberIds) {
        try {
          const uSnap = await getDoc(doc(firebaseDb, "users", mId));
          if (uSnap.exists()) {
            members.push(
              sanitizeFirestoreUser(mId, uSnap.data() as Partial<User>)
            );
            continue;
          }
        } catch {
          // Ignore individual user fetch errors
        }
        const demoPeer = getDemoUserById(mId);
        if (demoPeer) {
          members.push(demoPeer);
        } else if (mId === uid) {
          members.push({
            id: uid,
            name: firebaseAuth.currentUser?.displayName || "SUR User",
            phone: "",
            countryCode: "",
            avatar: "",
            status: "",
            preferredLanguage: "en",
            createdAt: grp.createdAt,
            lastSeenAt: Date.now(),
          });
        }
      }

      return {
        id: grp.id,
        name: grp.name,
        avatar: getGroupPhoto(grp.id) || "",
        createdBy: grp.createdBy,
        createdAt: grp.createdAt,
        memberIds: [...grp.memberIds],
        members,
      };
    } catch {
      return null;
    }
  }

  async updateGroupPhoto(
    token: string,
    groupId: string,
    avatar: string
  ): Promise<string> {
    if (token.startsWith("local_tok_")) {
      return localStore.updateGroupPhoto(token, groupId, avatar);
    }
    const cleanAvatar = avatar.trim();
    saveGroupPhoto(groupId, cleanAvatar);
    return cleanAvatar;
  }

  async addGroupMembers(
    token: string,
    groupId: string,
    memberIds: string[]
  ): Promise<{
    group: { id: string; name: string; memberIds: string[] };
    message: Message | null;
  }> {
    if (token.startsWith("local_tok_")) {
      return localStore.addGroupMembers(token, groupId, memberIds);
    }
    const uid = requireFirebaseUid();
    try {
      const grpRef = doc(firebaseDb, "groups", groupId);
      const grpSnap = await getDoc(grpRef);
      if (!grpSnap.exists()) throw new Error("Group not found.");
      const grp = grpSnap.data() as {
        id: string;
        name: string;
        memberIds: string[];
      };

      const addedNames: string[] = [];
      const nextMembers = [...grp.memberIds];
      for (const mId of memberIds) {
        if (!nextMembers.includes(mId) && nextMembers.length < 100) {
          const uSnap = await getDoc(doc(firebaseDb, "users", mId));
          if (uSnap.exists()) {
            nextMembers.push(mId);
            addedNames.push(
              sanitizeFirestoreUser(mId, uSnap.data() as Partial<User>).name
            );
          } else {
            const demoPeer = getDemoUserById(mId);
            if (demoPeer) {
              nextMembers.push(mId);
              addedNames.push(demoPeer.name);
            }
          }
        }
      }

      const mySnap = await getDoc(doc(firebaseDb, "users", uid));
      const myName = mySnap.exists()
        ? sanitizeFirestoreUser(uid, mySnap.data() as Partial<User>).name
        : "SUR User";
      const now = Date.now();
      let notice: Message | null = null;

      await updateDoc(grpRef, { memberIds: nextMembers });
      await updateDoc(doc(firebaseDb, "conversations", groupId), {
        participantIds: nextMembers,
        updatedAt: now,
      });

      if (addedNames.length > 0) {
        const noticeRec: FirestoreMessageRecord = {
          id: makeId("msg"),
          conversationId: groupId,
          senderId: uid,
          senderName: myName,
          receiverId: groupId,
          isGroup: true,
          type: "text",
          text: `${myName} added ${addedNames.join(", ")}`,
          status: "delivered",
          createdAt: now,
        };
        await setDoc(
          doc(firebaseDb, "conversations", groupId, "messages", noticeRec.id),
          noticeRec
        );
        await updateDoc(doc(firebaseDb, "conversations", groupId), {
          lastMessage: toLastMessageSummary(noticeRec),
          updatedAt: now,
        });
        notice = noticeRec;
      }

      return {
        group: { id: grp.id, name: grp.name, memberIds: nextMembers },
        message: notice,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
    }
  }

  async removeGroupMember(
    token: string,
    groupId: string,
    targetUserId: string
  ): Promise<{ group: GroupDetails | null; message: Message | null }> {
    if (token.startsWith("local_tok_")) {
      return localStore.removeGroupMember(token, groupId, targetUserId);
    }
    const uid = requireFirebaseUid();
    try {
      const grpRef = doc(firebaseDb, "groups", groupId);
      const grpSnap = await getDoc(grpRef);
      if (!grpSnap.exists()) throw new Error("Group not found.");
      const grp = grpSnap.data() as {
        id: string;
        name: string;
        memberIds: string[];
      };

      const nextMembers = grp.memberIds.filter((id) => id !== targetUserId);
      if (nextMembers.length === 0) {
        throw new Error("Group must have at least one member.");
      }

      let targetName = "Member";
      try {
        const tSnap = await getDoc(doc(firebaseDb, "users", targetUserId));
        if (tSnap.exists()) {
          targetName = (tSnap.data() as User).name;
        } else {
          const demo = getDemoUserById(targetUserId);
          if (demo) targetName = demo.name;
        }
      } catch {
        const demo = getDemoUserById(targetUserId);
        if (demo) targetName = demo.name;
      }

      const mySnap = await getDoc(doc(firebaseDb, "users", uid));
      const myName = mySnap.exists() ? (mySnap.data() as User).name : "SUR User";
      const now = Date.now();

      await updateDoc(grpRef, { memberIds: nextMembers });
      await updateDoc(doc(firebaseDb, "conversations", groupId), {
        participantIds: nextMembers,
        updatedAt: now,
      });

      const noticeRec: FirestoreMessageRecord = {
        id: makeId("msg"),
        conversationId: groupId,
        senderId: uid,
        senderName: myName,
        receiverId: groupId,
        isGroup: true,
        type: "text",
        text: `${myName} removed ${targetName}`,
        status: "delivered",
        createdAt: now,
      };
      await setDoc(
        doc(firebaseDb, "conversations", groupId, "messages", noticeRec.id),
        noticeRec
      );
      await updateDoc(doc(firebaseDb, "conversations", groupId), {
        lastMessage: toLastMessageSummary(noticeRec),
        updatedAt: now,
      });

      const updatedDetails = await this.getGroupDetails(token, groupId);
      return { group: updatedDetails, message: noticeRec };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
    }
  }

  async leaveGroup(token: string, groupId: string): Promise<void> {
    if (token.startsWith("local_tok_")) {
      localStore.leaveGroup(token, groupId);
      return;
    }
    const uid = requireFirebaseUid();
    try {
      const grpRef = doc(firebaseDb, "groups", groupId);
      const grpSnap = await getDoc(grpRef);
      if (grpSnap.exists()) {
        const grp = grpSnap.data() as { id: string; name: string; memberIds: string[] };
        const nextMembers = grp.memberIds.filter((id) => id !== uid);
        const mySnap = await getDoc(doc(firebaseDb, "users", uid));
        const myName = mySnap.exists() ? (mySnap.data() as User).name : "SUR User";
        const now = Date.now();

        if (nextMembers.length >= 1) {
          // Post leave notice while still a participant, then remove self from group & conversation
          try {
            const noticeRec: FirestoreMessageRecord = {
              id: makeId("msg"),
              conversationId: groupId,
              senderId: uid,
              senderName: myName,
              receiverId: groupId,
              isGroup: true,
              type: "text",
              text: `${myName} left the group`,
              status: "delivered",
              createdAt: now,
            };
            await setDoc(
              doc(firebaseDb, "conversations", groupId, "messages", noticeRec.id),
              noticeRec
            );
            await updateDoc(doc(firebaseDb, "conversations", groupId), {
              lastMessage: toLastMessageSummary(noticeRec),
              participantIds: nextMembers,
              updatedAt: now,
            });
          } catch {
            await updateDoc(doc(firebaseDb, "conversations", groupId), {
              participantIds: nextMembers,
              updatedAt: now,
            });
          }
          await updateDoc(grpRef, { memberIds: nextMembers });
        } else {
          // Last remaining member leaving -> clear conversation & hide group
          await this.clearChatHistory(token, groupId);
          try {
            await deleteDoc(doc(firebaseDb, "conversations", groupId));
            knownConversationIds.delete(groupId);
          } catch {
            // Ignore if already deleted
          }
          removeGroupPhoto(groupId);
        }
      }
    } catch {
      // Fall through to ensure group is cleaned up from user's contact list
    }
    await this.deleteContact(token, groupId);
  }

  async deleteGroup(token: string, groupId: string): Promise<void> {
    if (token.startsWith("local_tok_")) {
      localStore.deleteGroup(token, groupId);
      return;
    }
    const uid = requireFirebaseUid();
    try {
      await this.clearChatHistory(token, groupId);
    } catch {
      // Ignore if messages already empty
    }
    try {
      await deleteDoc(doc(firebaseDb, "conversations", groupId));
      knownConversationIds.delete(groupId);
    } catch {
      // Ignore if conversation doc already removed
    }
    try {
      const grpRef = doc(firebaseDb, "groups", groupId);
      const grpSnap = await getDoc(grpRef);
      if (grpSnap.exists()) {
        // Remove all other members from the group (Firestore rules require >= 1 memberId and block hard delete)
        await updateDoc(grpRef, { memberIds: [uid] });
      }
    } catch {
      // Ignore if group doc inaccessible
    }
    removeGroupPhoto(groupId);
    await this.deleteContact(token, groupId);
  }

  async fetchStatuses(token: string): Promise<StatusPost[]> {
    if (token.startsWith("local_tok_")) {
      return localStore.fetchStatuses(token);
    }
    const uid = requireFirebaseUid();
    try {
      const now = Date.now();
      const [statusSnap, myStatusSnap, contactsSnap, convsSnap, blockedSnap] =
        await Promise.all([
          getDocs(
            query(
              collection(firebaseDb, "statuses"),
              where("expiresAt", ">", now),
              orderBy("expiresAt", "desc"),
              limit(80)
            )
          ),
          getDocs(
            query(
              collection(firebaseDb, "statuses"),
              where("userId", "==", uid),
              limit(30)
            )
          ),
          getDocs(
            query(collection(firebaseDb, "users", uid, "contacts"), limit(150))
          ),
          getDocs(
            query(
              collection(firebaseDb, "conversations"),
              where("participantIds", "array-contains", uid),
              limit(150)
            )
          ),
          getDocs(
            query(collection(firebaseDb, "users", uid, "blocked"), limit(100))
          ),
        ]);

      // Best-effort 24h auto-delete cleanup on backend for expired statuses owned by current user
      for (const d of myStatusSnap.docs) {
        const rec = d.data() as FirestoreStatusRecord;
        if ((rec.expiresAt || rec.createdAt + STATUS_EXPIRY_MS) <= now) {
          deleteDoc(d.ref).catch(() => {});
          if (rec.mediaStoragePath) {
            deleteStorageObjectSafe(rec.mediaStoragePath).catch(() => {});
          }
        }
      }

      const friendIds = new Set(
        contactsSnap.docs.map(
          (d) => (d.data() as { contactUserId: string }).contactUserId
        )
      );
      for (const d of convsSnap.docs) {
        const conv = d.data() as ConversationDoc;
        if (!conv.isGroup && Array.isArray(conv.participantIds)) {
          const peerId = conv.participantIds.find((p) => p !== uid);
          if (peerId) friendIds.add(peerId);
        }
      }

      const blockedIds = new Set(
        blockedSnap.docs.map(
          (d) => (d.data() as { targetUserId: string }).targetUserId
        )
      );

      // Strict SUR contacts-only visibility (never expose strangers' statuses)
      const visibleDocs = statusSnap.docs
        .map((d) => d.data() as FirestoreStatusRecord)
        .filter((st) => {
          const exp = st.expiresAt ?? st.createdAt + STATUS_EXPIRY_MS;
          if (exp <= now) return false;
          if (st.userId === uid) return true;
          if (blockedIds.has(st.userId)) return false;
          return friendIds.has(st.userId);
        });

      const hydrated = await Promise.all(visibleDocs.map(hydrateStatus));
      const demoStatuses = getDemoStatuses().filter(
        (st) => st.userId !== uid && !blockedIds.has(st.userId)
      );
      const mergedStatuses = [...hydrated, ...demoStatuses].sort(
        (a, b) => b.createdAt - a.createdAt
      );
      return mergedStatuses;
    } catch {
      return getDemoStatuses().filter((st) => st.userId !== uid);
    }
  }

  async postStatus(
    token: string,
    payload:
      | string
      | {
          type: StatusType;
          text: string;
          mood?: string;
          bgStyle?: StatusBgStyle;
          mediaUrl?: string;
          mediaBase64?: string;
          mediaMimeType?: string;
          audioUrl?: string;
          audioBase64?: string;
          audioMimeType?: string;
          durationSec?: number;
          sizeBytes?: number;
          privacy: StatusPrivacy;
          allowShare: boolean;
        }
  ): Promise<StatusPost> {
    if (token.startsWith("local_tok_")) {
      return localStore.postStatus(token, payload);
    }
    if (isBrowserOffline()) {
      throw new Error("No internet connection. Please connect and try again.");
    }
    const uid = requireFirebaseUid();
    let me: User | null = null;
    try {
      const mySnap = await withNetworkTimeout(
        getDoc(doc(firebaseDb, "users", uid)),
        8_000,
        "Profile check"
      );
      me = mySnap.exists()
        ? sanitizeFirestoreUser(uid, mySnap.data() as Partial<User>)
        : null;
    } catch {
      // Fallback to Firebase Auth displayName on slow network
    }
    const body =
      typeof payload === "string"
        ? {
            type: "text" as StatusType,
            text: payload,
            privacy: "friends" as StatusPrivacy,
            allowShare: true,
          }
        : payload;

    const statusId = makeId("st");
    const now = Date.now();
    let mediaUrl: string | undefined = body.mediaUrl;
    let mediaStoragePath: string | undefined;
    let audioUrl: string | undefined = body.audioUrl;

    if (body.mediaBase64) {
      const ext = body.type === "video" ? "webm" : "jpg";
      mediaStoragePath = `status_media/${uid}/${statusId}.${ext}`;
      mediaUrl = await uploadBase64ToStorage(
        mediaStoragePath,
        body.mediaBase64,
        body.mediaMimeType
      );
    }
    if (body.audioBase64) {
      const audioPath = `status_media/${uid}/${statusId}_sound.webm`;
      if (!mediaStoragePath) mediaStoragePath = audioPath;
      audioUrl = await uploadBase64ToStorage(
        audioPath,
        body.audioBase64,
        body.audioMimeType || "audio/webm"
      );
    }

    const allowedBgSet = new Set(["ocean", "sunset", "emerald", "midnight", "violet"]);
    const safeBgStyle =
      body.bgStyle && allowedBgSet.has(body.bgStyle)
        ? body.bgStyle
        : body.bgStyle === "black"
        ? "midnight"
        : body.bgStyle === "coral" || body.bgStyle === "soft_peach"
        ? "sunset"
        : body.bgStyle === "soft_mint"
        ? "emerald"
        : body.bgStyle === "soft_lavender"
        ? "violet"
        : body.bgStyle
        ? "ocean"
        : undefined;

    const record: Record<string, unknown> = {
      id: statusId,
      userId: uid,
      userName: me?.name || "SUR User",
      userAvatar: me?.avatar || "",
      type: body.type,
      text: body.text.trim().slice(0, 300),
      privacy: "friends" as StatusPrivacy,
      allowShare: true,
      createdAt: now,
      expiresAt: now + STATUS_EXPIRY_MS,
    };
    if (body.mood) record.mood = body.mood.slice(0, 40);
    if (safeBgStyle) record.bgStyle = safeBgStyle;
    if (mediaUrl) record.mediaUrl = mediaUrl;
    if (mediaStoragePath) record.mediaStoragePath = mediaStoragePath;
    if (body.mediaMimeType) record.mediaMimeType = body.mediaMimeType;
    if (audioUrl) record.audioUrl = audioUrl;
    if (body.audioMimeType) record.audioMimeType = body.audioMimeType;
    if (typeof body.durationSec === "number") {
      record.durationSec = body.durationSec;
    }
    if (typeof body.sizeBytes === "number") record.sizeBytes = body.sizeBytes;

    try {
      await withNetworkTimeout(
        setDoc(doc(firebaseDb, "statuses", statusId), record),
        15_000,
        "Status publish"
      );
    } catch (err) {
      if (isTransientNetworkError(err)) {
        throw new Error("Network is slow or offline. Please check your internet and try again.");
      }
      handleFirestoreError(err, OperationType.CREATE, `statuses/${statusId}`);
    }

    return {
      ...(record as unknown as StatusPost),
      bgStyle: body.bgStyle || (safeBgStyle as StatusBgStyle | undefined),
      mediaUrl,
      audioUrl,
      mediaBase64: body.mediaBase64,
      audioBase64: body.audioBase64,
    };
  }

  async deleteStatus(token: string, statusId: string): Promise<void> {
    if (token.startsWith("local_tok_")) {
      localStore.deleteStatus(token, statusId);
      return;
    }
    const uid = requireFirebaseUid();
    try {
      const refDoc = doc(firebaseDb, "statuses", statusId);
      const snap = await getDoc(refDoc);
      if (snap.exists()) {
        const data = snap.data() as FirestoreStatusRecord;
        if (data.userId === uid) {
          await deleteDoc(refDoc);
          await deleteStorageObjectSafe(data.mediaStoragePath);
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `statuses/${statusId}`);
    }
  }

  async fetchMessages(token: string, peerId: string): Promise<Message[]> {
    if (!peerId || typeof peerId !== "string") return [];
    if (typeof token === "string" && token.startsWith("local_tok_")) {
      return localStore.fetchMessages(token, peerId);
    }
    const uid = requireFirebaseUid();
    const convId = getConversationId(uid, peerId);
    const path = `conversations/${convId}/messages`;

    let autoDeleteDuration: AutoDeleteDuration = "off";
    try {
      const sSnap = await getDoc(doc(firebaseDb, "users", uid, "private", "settings"));
      if (sSnap.exists()) {
        const sPrefs = (sSnap.data() as { preferences?: Partial<UserPreferences> }).preferences;
        const isPrivacy =
          Array.isArray(sPrefs?.privacyConversationIds) &&
          sPrefs!.privacyConversationIds.includes(peerId);
        autoDeleteDuration = isPrivacy
          ? (sPrefs?.autoDeleteTimers && typeof sPrefs.autoDeleteTimers === "object"
              ? sPrefs.autoDeleteTimers[peerId]
              : undefined) || "on_exit"
          : "off";
      }
    } catch {
      // Ignore settings read error (offline-safe)
    }
    const autoDeleteMs = AUTO_DELETE_MS[autoDeleteDuration] || 0;
    const cutoff = autoDeleteMs > 0 ? Date.now() - autoDeleteMs : 0;

    const starter = getDemoStarterMessage(uid, peerId, convId);
    try {
      let convSnap;
      try {
        convSnap = await getDoc(doc(firebaseDb, "conversations", convId));
      } catch (convErr) {
        if (isTransientNetworkError(convErr)) {
          throw convErr;
        }
        // Conversation doc does not exist yet (Firestore denies get when resource == null)
        return starter && (!cutoff || starter.createdAt > cutoff) ? [starter] : [];
      }
      if (!convSnap.exists()) {
        return starter && (!cutoff || starter.createdAt > cutoff) ? [starter] : [];
      }
      markConversationKnown(convId);

      const convData = convSnap.data() as ConversationDoc;
      const msgSnap = await getDocs(
        query(
          collection(firebaseDb, "conversations", convId, "messages"),
          orderBy("createdAt", "asc"),
          limit(150)
        )
      );
      const rawRealMsgs = await Promise.all(
        msgSnap.docs.map((d) =>
          hydrateMessage(d.data() as FirestoreMessageRecord, d.id, convId)
        )
      );
      const localBlocked = readLocalBlockedMap(uid);
      const blockedAt = !peerId.startsWith("grp_") ? localBlocked[peerId] || 0 : 0;
      const realMsgs =
        blockedAt > 0
          ? rawRealMsgs.filter(
              (m) => m.senderId === uid || m.createdAt < blockedAt
            )
          : rawRealMsgs;
      if (cutoff > 0) {
        const expiredMsgs = realMsgs.filter((m) => Boolean(m.isPrivate) && m.createdAt <= cutoff);
        if (expiredMsgs.length > 0) {
          void this.purgeAutoDeletedMessages(token, peerId, autoDeleteDuration);
        }
        const activeReal = realMsgs.filter((m) => !m.isPrivate || m.createdAt > cutoff);
        if (starter && convData.lastMessage !== null) {
          return [starter, ...activeReal];
        }
        return activeReal;
      }
      if (starter && convData.lastMessage !== null) {
        return [starter, ...realMsgs];
      }
      return realMsgs;
    } catch (err) {
      if (starter) {
        return [starter];
      }
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async purgeAutoDeletedMessages(
    token: string,
    peerId: string,
    duration: AutoDeleteDuration
  ): Promise<void> {
    const durationMs = AUTO_DELETE_MS[duration] || 0;
    if (!durationMs) return;
    if (token.startsWith("local_tok_")) {
      localStore.purgeAutoDeletedMessages(token, peerId, duration);
      return;
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return;
    const convId = getConversationId(uid, peerId);
    const cutoff = Date.now() - durationMs;
    try {
      const convSnap = await getDoc(doc(firebaseDb, "conversations", convId));
      if (!convSnap.exists()) return;
      const msgsSnap = await getDocs(
        query(
          collection(firebaseDb, "conversations", convId, "messages"),
          limit(200)
        )
      );
      const batch = writeBatch(firebaseDb);
      let deletedCount = 0;
      const remaining: FirestoreMessageRecord[] = [];
      for (const d of msgsSnap.docs) {
        const rec = d.data() as FirestoreMessageRecord;
        if (Boolean(rec.isPrivate) && rec.createdAt <= cutoff) {
          batch.delete(d.ref);
          deletedCount++;
          if (rec.mediaStoragePath) {
            deleteStorageObjectSafe(rec.mediaStoragePath).catch(() => {});
          }
        } else {
          remaining.push(rec);
        }
      }
      if (deletedCount > 0) {
        remaining.sort((a, b) => b.createdAt - a.createdAt);
        const nextLast =
          remaining.length > 0
            ? toLastMessageSummary(remaining[0] as unknown as Message)
            : null;
        batch.update(doc(firebaseDb, "conversations", convId), {
          lastMessage: nextLast,
          updatedAt: Date.now(),
        });
        await batch.commit();
      }
    } catch {
      // Non-fatal auto-delete cleanup
    }
  }

  /**
   * Enforces Privacy Chat auto-delete rules across logout, forced logout, and phone re-login:
   * - "on_exit" (default): erases ONLY private (isPrivate) messages & media
   * - "24h" / "7d": purges ONLY expired private messages while keeping active ones
   * Regular (non-private) messages are NEVER deleted or hidden.
   */
  async enforcePrivacyChatRetention(
    token: string,
    prefs?: Partial<UserPreferences> | null
  ): Promise<void> {
    const privacyIds = Array.isArray(prefs?.privacyConversationIds)
      ? prefs!.privacyConversationIds
      : [];
    if (privacyIds.length === 0) return;

    await Promise.allSettled(
      privacyIds.map(async (peerId) => {
        const mode: AutoDeleteDuration =
          prefs?.autoDeleteTimers?.[peerId] || "on_exit";
        if (mode === "on_exit") {
          await this.clearPrivateMessages(token, peerId);
        } else if (AUTO_DELETE_MS[mode]) {
          await this.purgeAutoDeletedMessages(token, peerId, mode);
        }
      })
    );
  }

  async fetchMessageMedia(
    token: string,
    messageId: string
  ): Promise<{
    mediaBase64: string;
    mediaMimeType?: string;
    fileName?: string;
    fileSize?: number;
    mediaQuality?: MediaQuality;
    expiresAt?: number;
  }> {
    if (token.startsWith("local_tok_")) {
      return localStore.fetchMessageMedia(token, messageId);
    }
    const uid = requireFirebaseUid();

    let meta = messageMediaUrlCache.get(messageId);
    if (!meta) {
      const convId = messageConvIndex.get(messageId);
      if (convId) {
        const snap = await getDoc(
          doc(firebaseDb, "conversations", convId, "messages", messageId)
        );
        if (snap.exists()) {
          const rec = snap.data() as FirestoreMessageRecord;
          if (rec.mediaUrl) {
            meta = {
              mediaUrl: rec.mediaUrl,
              mediaMimeType: rec.mediaMimeType,
              fileName: rec.fileName,
              fileSize: rec.fileSize,
              mediaQuality: rec.mediaQuality,
              expiresAt: rec.expiresAt,
            };
          }
        }
      } else {
        const convsSnap = await getDocs(
          query(
            collection(firebaseDb, "conversations"),
            where("participantIds", "array-contains", uid),
            limit(30)
          )
        );
        for (const c of convsSnap.docs) {
          const snap = await getDoc(
            doc(firebaseDb, "conversations", c.id, "messages", messageId)
          );
          if (snap.exists()) {
            const rec = snap.data() as FirestoreMessageRecord;
            messageConvIndex.set(messageId, c.id);
            if (rec.mediaUrl && !rec.viewOnceViewed) {
              meta = {
                mediaUrl: rec.mediaUrl,
                mediaMimeType: rec.mediaMimeType,
                fileName: rec.fileName,
                fileSize: rec.fileSize,
                mediaQuality: rec.mediaQuality,
                expiresAt: rec.expiresAt,
              };
            }
            break;
          }
        }
      }
    }

    if (!meta?.mediaUrl || (meta.expiresAt && meta.expiresAt <= Date.now())) {
      const convId = messageConvIndex.get(messageId);
      if (convId) {
        updateDoc(
          doc(firebaseDb, "conversations", convId, "messages", messageId),
          { mediaExpired: true, mediaUrl: "" }
        ).catch(() => {});
      }
      throw new Error(
        "This photo or video expired after 30 days or is no longer stored."
      );
    }

    const mediaBase64 = await fetchUrlAsBase64(meta.mediaUrl);
    return {
      mediaBase64,
      mediaMimeType: meta.mediaMimeType,
      fileName: meta.fileName,
      fileSize: meta.fileSize,
      mediaQuality: meta.mediaQuality,
      expiresAt: meta.expiresAt,
    };
  }

  async consumeViewOnceMedia(token: string, messageId: string): Promise<void> {
    if (token.startsWith("local_tok_")) {
      localStore.consumeViewOnceMedia(token, messageId);
      return;
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return;

    messageMediaUrlCache.delete(messageId);
    let convId = messageConvIndex.get(messageId);
    if (!convId) {
      try {
        const convsSnap = await getDocs(
          query(
            collection(firebaseDb, "conversations"),
            where("participantIds", "array-contains", uid),
            limit(30)
          )
        );
        for (const c of convsSnap.docs) {
          const mSnap = await getDoc(
            doc(firebaseDb, "conversations", c.id, "messages", messageId)
          );
          if (mSnap.exists()) {
            convId = c.id;
            messageConvIndex.set(messageId, convId);
            break;
          }
        }
      } catch {
        // Best-effort lookup
      }
    }
    if (!convId) return;

    try {
      const msgRef = doc(firebaseDb, "conversations", convId, "messages", messageId);
      const snap = await getDoc(msgRef);
      if (snap.exists()) {
        const rec = snap.data() as FirestoreMessageRecord;
        await updateDoc(msgRef, {
          viewOnceViewed: true,
          mediaExpired: true,
          hasMedia: false,
          mediaUrl: "",
        });
        if (rec.mediaStoragePath) {
          deleteStorageObjectSafe(rec.mediaStoragePath).catch(() => {});
        }
      }
    } catch {
      // Non-fatal if offline; local state still prevents re-opening
    }
  }

  async markVoicePlayed(
    token: string,
    peerId: string,
    messageId: string
  ): Promise<void> {
    if (token.startsWith("local_tok_")) {
      localStore.markVoicePlayed(token, peerId, messageId);
      return;
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid || !peerId || !messageId) return;
    const convId = messageConvIndex.get(messageId) || getConversationId(uid, peerId);
    try {
      const msgRef = doc(firebaseDb, "conversations", convId, "messages", messageId);
      await updateDoc(msgRef, { viewOnceViewed: true });
    } catch {
      // Best-effort offline-safe receipt update
    }
  }

  async deleteMessage(token: string, messageId: string): Promise<void> {
    if (token.startsWith("local_tok_")) {
      localStore.deleteMessage(token, messageId);
      return;
    }
    const uid = requireFirebaseUid();
    let convId = messageConvIndex.get(messageId);
    if (!convId) {
      const convsSnap = await getDocs(
        query(
          collection(firebaseDb, "conversations"),
          where("participantIds", "array-contains", uid),
          limit(30)
        )
      );
      for (const c of convsSnap.docs) {
        const mSnap = await getDoc(
          doc(firebaseDb, "conversations", c.id, "messages", messageId)
        );
        if (mSnap.exists()) {
          convId = c.id;
          break;
        }
      }
    }
    if (!convId) return;

    try {
      const msgRef = doc(firebaseDb, "conversations", convId, "messages", messageId);
      const snap = await getDoc(msgRef);
      if (snap.exists()) {
        const rec = snap.data() as FirestoreMessageRecord;
        await deleteDoc(msgRef);
        await deleteStorageObjectSafe(rec.mediaStoragePath);

        const latestSnap = await getDocs(
          query(
            collection(firebaseDb, "conversations", convId, "messages"),
            orderBy("createdAt", "desc"),
            limit(1)
          )
        );
        const nextLast = latestSnap.empty
          ? null
          : toLastMessageSummary(latestSnap.docs[0].data() as Message);
        await updateDoc(doc(firebaseDb, "conversations", convId), {
          lastMessage: nextLast,
          updatedAt: Date.now(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `conversations/${convId}/messages/${messageId}`
      );
    }
  }

  async deleteMessagesBatch(
    token: string,
    peerId: string,
    messageIds: string[]
  ): Promise<void> {
    const uniqueIds = Array.from(
      new Set(messageIds.filter((id) => typeof id === "string" && id.trim().length > 0))
    );
    if (uniqueIds.length === 0) return;

    if (token.startsWith("local_tok_")) {
      for (const id of uniqueIds) {
        localStore.deleteMessage(token, id);
      }
      return;
    }

    const uid = requireFirebaseUid();
    const convId = getConversationId(uid, peerId);
    const storagePaths: (string | undefined)[] = [];

    try {
      const results = await Promise.allSettled(
        uniqueIds.map(async (messageId) => {
          const targetConvId = messageConvIndex.get(messageId) || convId;
          const msgRef = doc(firebaseDb, "conversations", targetConvId, "messages", messageId);
          const snap = await getDoc(msgRef);
          if (snap.exists()) {
            const rec = snap.data() as FirestoreMessageRecord;
            storagePaths.push(rec.mediaStoragePath);
            await deleteDoc(msgRef);
          }
        })
      );

      for (const sp of storagePaths) {
        if (sp) {
          void deleteStorageObjectSafe(sp);
        }
      }

      const firstErr = results.find((r) => r.status === "rejected") as
        | PromiseRejectedResult
        | undefined;

      try {
        const latestSnap = await getDocs(
          query(
            collection(firebaseDb, "conversations", convId, "messages"),
            orderBy("createdAt", "desc"),
            limit(1)
          )
        );
        const nextLast = latestSnap.empty
          ? null
          : toLastMessageSummary(latestSnap.docs[0].data() as Message);
        await updateDoc(doc(firebaseDb, "conversations", convId), {
          lastMessage: nextLast,
          updatedAt: Date.now(),
        });
      } catch {
        // Ignore if conversation doc was already removed or empty
      }

      if (firstErr && results.every((r) => r.status === "rejected")) {
        handleFirestoreError(
          firstErr.reason,
          OperationType.DELETE,
          `conversations/${convId}/messages`
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `conversations/${convId}/messages`);
    }
  }

  private async findExistingServerMessage(
    msgRef: ReturnType<typeof doc>,
    uid: string,
    msgId: string,
    convId: string
  ): Promise<Message | null> {
    try {
      const snap = await withNetworkTimeout(
        getDocFromServer(msgRef),
        6_000,
        "Duplicate check"
      );
      if (snap.exists()) {
        const data = snap.data() as FirestoreMessageRecord;
        if (data?.senderId === uid) {
          messageConvIndex.set(msgId, convId);
          return await hydrateMessage(data, msgId, convId);
        }
      }
    } catch {
      // Ignore if offline or doc does not exist yet
    }
    return null;
  }

  private async persistMessage(
    receiverId: string,
    builder: (params: {
      uid: string;
      myName: string;
      convId: string;
      msgId: string;
      createdAt: number;
      isGroup: boolean;
    }) => Promise<{
      firestoreFields: Record<string, unknown>;
      returnExtras?: Partial<Message>;
    }>,
    customMsgId?: string,
    customCreatedAt?: number,
    isRetry = false
  ): Promise<Message> {
    const uid = requireFirebaseUid();
    if (!receiverId || typeof receiverId !== "string") {
      throw new Error("Recipient is missing. Please reopen this chat.");
    }
    const convId = getConversationId(uid, receiverId);
    const isGroup = receiverId.startsWith("grp_");
    const safeCustomId =
      customMsgId && /^[a-zA-Z0-9_-]{1,200}$/.test(customMsgId)
        ? customMsgId
        : "";
    const msgId = safeCustomId || makeId("msg");
    const createdAt =
      typeof customCreatedAt === "number" &&
      Number.isFinite(customCreatedAt) &&
      customCreatedAt > 0
        ? customCreatedAt
        : Date.now();

    if (isBrowserOffline()) {
      throw new Error("Network connection failed. Please check your internet and try again.");
    }

    const shouldCheckRecipientGate = !isGroup && receiverId !== uid && !getDemoUserById(receiverId);
    if (shouldCheckRecipientGate) {
      const localBlocked = readLocalBlockedMap(uid);
      if (localBlocked[receiverId]) {
        throw createRecipientBlockedError();
      }
    }

    const msgRef = doc(firebaseDb, "conversations", convId, "messages", msgId);
    if (safeCustomId && isRetry) {
      const alreadyCommitted = await this.findExistingServerMessage(
        msgRef,
        uid,
        msgId,
        convId
      );
      if (alreadyCommitted) {
        return alreadyCommitted;
      }
    }

    let myName = firebaseAuth.currentUser?.displayName || "SUR User";
    const deliveryGatePromise = shouldCheckRecipientGate
      ? checkRecipientAllowsDelivery(receiverId)
      : Promise.resolve({ allowed: true });
    const senderLookupPromise = withNetworkTimeout(
      getDoc(doc(firebaseDb, "users", uid)),
      1_200,
      "Sender lookup"
    )
      .then((mySnap) => {
        if (mySnap.exists()) {
          return (mySnap.data() as User).name || myName;
        }
        return myName;
      })
      .catch(() => myName);
    const ensureConvPromise = withNetworkTimeout(
      ensureConversationDoc(convId, uid, receiverId),
      12_000,
      "Conversation sync"
    );

    const [deliveryGate, resolvedName] = await Promise.all([
      deliveryGatePromise,
      senderLookupPromise,
    ]);
    myName = resolvedName || myName;
    if (!deliveryGate.allowed) {
      throw createRecipientBlockedError();
    }

    let firestoreFields: Record<string, unknown>;
    let returnExtras: Partial<Message> | undefined;
    try {
      const [built] = await Promise.all([
        builder({
          uid,
          myName,
          convId,
          msgId,
          createdAt,
          isGroup,
        }),
        ensureConvPromise,
      ]);
      firestoreFields = built.firestoreFields;
      returnExtras = built.returnExtras;
    } catch (uploadErr) {
      throw uploadErr instanceof Error
        ? uploadErr
        : new Error("Failed to prepare message attachment.");
    }

    try {
      const docData: Record<string, unknown> = stripUndefinedDeep({
        id: msgId,
        conversationId: convId,
        senderId: uid,
        senderName: (myName || "SUR User").slice(0, 60),
        receiverId,
        isGroup,
        status: "delivered",
        createdAt,
        ...firestoreFields,
      });

      try {
        await withNetworkTimeout(setDoc(msgRef, docData), 15_000, "Message delivery");
      } catch (writeErr) {
        // First check if a previous slow write with this same msgId already landed on the server
        if (safeCustomId) {
          const alreadyCommitted = await this.findExistingServerMessage(
            msgRef,
            uid,
            msgId,
            convId
          );
          if (alreadyCommitted) {
            return { ...alreadyCommitted, ...(returnExtras || {}) };
          }
        }
        // If the conversation doc was deleted by the peer while cached locally in knownConversationIds,
        // recreate the conversation doc once and retry sending the message.
        const errCode =
          typeof writeErr === "object" && writeErr !== null && "code" in writeErr
            ? String((writeErr as { code?: unknown }).code || "")
            : "";
        if (errCode === "permission-denied") {
          knownConversationIds.delete(convId);
          await withNetworkTimeout(
            ensureConversationDoc(convId, uid, receiverId),
            12_000,
            "Conversation sync"
          );
          await withNetworkTimeout(setDoc(msgRef, docData), 15_000, "Message delivery");
        } else {
          throw writeErr;
        }
      }
      messageConvIndex.set(msgId, convId);

      const messageObj: Message = {
        ...(docData as unknown as Message),
        ...(returnExtras || {}),
      };

      // Dispatch high-priority push immediately as soon as the message exists in Firestore,
      // running in parallel with lastMessage summary & contacts update.
      if (!isGroup && receiverId !== uid) {
        setDoc(
          doc(firebaseDb, "users", uid, "contacts", receiverId),
          { contactUserId: receiverId, addedAt: createdAt },
          { merge: true }
        ).catch(() => {});

        if (messageObj.type !== "missed_call") {
          const previewBody = messageObj.isPrivate
            ? "New message"
            : messageObj.type === "voice"
              ? "Voice message"
              : messageObj.type === "image"
                ? "Photo"
                : messageObj.type === "video"
                  ? "Video"
                  : messageObj.type === "file"
                    ? messageObj.fileName || "Document"
                    : messageObj.type === "location"
                      ? "Shared location"
                      : messageObj.type === "contact"
                        ? messageObj.text?.slice(0, 120) || "Contact"
                        : messageObj.text?.slice(0, 180) || "New message";
          sendHighPriorityPushBestEffort({
            type: "message",
            targetUserId: receiverId,
            data: {
              msgId,
              peerId: uid,
              senderName: (myName || "SUR User").slice(0, 60),
              body: previewBody,
            },
          });
        }
      }

      await withNetworkTimeout(
        updateDoc(doc(firebaseDb, "conversations", convId), {
          lastMessage: toLastMessageSummary(messageObj),
          updatedAt: createdAt,
        }),
        12_000,
        "Conversation update"
      );

      return messageObj;
    } catch (err) {
      if (isRecipientBlockedError(err)) {
        throw err;
      }
      if (isTransientNetworkError(err)) {
        throw new Error("Network connection failed. Please check your internet and try again.");
      }
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `conversations/${convId}/messages/${msgId}`
      );
    }
  }

  async sendTextMessage(
    token: string,
    receiverId: string,
    text: string,
    options?: {
      replyTo?: ReplyPreview;
      forwarded?: boolean;
      isPrivate?: boolean;
      clientMsgId?: string;
      createdAt?: number;
      isRetry?: boolean;
    }
  ): Promise<Message> {
    if (token.startsWith("local_tok_")) {
      return localStore.sendTextMessage(token, receiverId, text, options);
    }
    return this.persistMessage(
      receiverId,
      async () => {
        const fields: Record<string, unknown> = {
          type: "text",
          text: text.trim().slice(0, 4000),
        };
        if (options?.replyTo) fields.replyTo = options.replyTo;
        if (options?.forwarded) fields.forwarded = true;
        if (options?.isPrivate) fields.isPrivate = true;
        return { firestoreFields: fields };
      },
      options?.clientMsgId,
      options?.createdAt,
      Boolean(options?.isRetry)
    );
  }

  async sendVoiceMessage(
    token: string,
    receiverId: string,
    audioBase64: string,
    audioMimeType: string,
    durationSec: number,
    text?: string,
    options?: {
      replyTo?: ReplyPreview;
      forwarded?: boolean;
      isPrivate?: boolean;
      clientMsgId?: string;
      createdAt?: number;
      isRetry?: boolean;
    }
  ): Promise<Message> {
    if (token.startsWith("local_tok_")) {
      return localStore.sendVoiceMessage(
        token,
        receiverId,
        audioBase64,
        audioMimeType,
        durationSec,
        text,
        options
      );
    }
    return this.persistMessage(
      receiverId,
      async ({ convId, msgId, createdAt }) => {
        const storagePath = `chat_media/${convId}/${msgId}_voice.webm`;
        const audioUrl = await uploadBase64ToStorage(
          storagePath,
          audioBase64,
          audioMimeType || "audio/webm"
        );
        const expiresAt = createdAt + MEDIA_EXPIRY_MS;
        const fields: Record<string, unknown> = {
          type: "voice",
          text: (text || "").slice(0, 4000),
          audioUrl,
          mediaStoragePath: storagePath,
          audioMimeType: audioMimeType || "audio/webm",
          durationSec: Number.isFinite(durationSec) ? durationSec : 0,
          mediaExpired: false,
          expiresAt,
          fileSize: Math.floor((audioBase64.length * 3) / 4),
        };
        if (options?.replyTo) fields.replyTo = options.replyTo;
        if (options?.forwarded) fields.forwarded = true;
        if (options?.isPrivate) fields.isPrivate = true;
        return {
          firestoreFields: fields,
          returnExtras: { audioBase64, expiresAt, mediaExpired: false },
        };
      },
      options?.clientMsgId,
      options?.createdAt,
      Boolean(options?.isRetry)
    );
  }

  async sendMediaMessage(
    token: string,
    receiverId: string,
    payload: {
      type: "image" | "video" | "file";
      mediaBase64: string;
      mediaMimeType: string;
      mediaQuality?: MediaQuality;
      viewOnce?: boolean;
      fileName: string;
      fileSize: number;
      text?: string;
      replyTo?: ReplyPreview;
      forwarded?: boolean;
      isPrivate?: boolean;
      clientMsgId?: string;
      createdAt?: number;
    }
  ): Promise<Message> {
    if (token.startsWith("local_tok_")) {
      return localStore.sendMediaMessage(token, receiverId, payload);
    }
    return this.persistMessage(
      receiverId,
      async ({ convId, msgId, createdAt }) => {
        const safeName = sanitizeFileName(payload.fileName);
        const storagePath = `chat_media/${convId}/${msgId}_${safeName}`;
        const mediaUrl = await uploadBase64ToStorage(
          storagePath,
          payload.mediaBase64,
          payload.mediaMimeType
        );
        const isPhotoOrVideo = payload.type === "image" || payload.type === "video";
        const isViewOnce = isPhotoOrVideo && Boolean(payload.viewOnce);
        const expiresAt = isPhotoOrVideo ? createdAt + MEDIA_EXPIRY_MS : undefined;

        if (!isViewOnce) {
          messageMediaUrlCache.set(msgId, {
            mediaUrl,
            mediaMimeType: payload.mediaMimeType,
            fileName: payload.fileName,
            fileSize: payload.fileSize,
            mediaQuality: payload.mediaQuality,
            expiresAt,
          });
        }

        const fields: Record<string, unknown> = {
          type: payload.type,
          text: (payload.text || "").slice(0, 4000),
          mediaUrl,
          mediaStoragePath: storagePath,
          mediaMimeType: payload.mediaMimeType,
          hasMedia: true,
          mediaExpired: false,
          fileName: payload.fileName.slice(0, 260),
          fileSize: payload.fileSize,
        };
        if (isPhotoOrVideo) {
          fields.mediaQuality = payload.mediaQuality === "hd" ? "hd" : "normal";
          fields.expiresAt = expiresAt;
          if (isViewOnce) {
            fields.viewOnce = true;
            fields.viewOnceViewed = false;
          }
        }
        if (payload.replyTo) fields.replyTo = payload.replyTo;
        if (payload.forwarded) fields.forwarded = true;
        if (payload.isPrivate) fields.isPrivate = true;

        return {
          firestoreFields: fields,
          returnExtras:
            payload.type === "file"
              ? { mediaBase64: payload.mediaBase64, mediaUrl }
              : !isViewOnce
                ? { mediaUrl }
                : {},
        };
      },
      payload.clientMsgId,
      payload.createdAt
    );
  }

  async sendLocationMessage(
    token: string,
    receiverId: string,
    location: { lat: number; lng: number; label?: string },
    options?: {
      replyTo?: ReplyPreview;
      forwarded?: boolean;
      isPrivate?: boolean;
      clientMsgId?: string;
      createdAt?: number;
    }
  ): Promise<Message> {
    if (token.startsWith("local_tok_")) {
      return localStore.sendLocationMessage(token, receiverId, location, options);
    }
    return this.persistMessage(
      receiverId,
      async () => {
        const fields: Record<string, unknown> = {
          type: "location",
          text: (location.label || "Shared Location").slice(0, 4000),
          location,
        };
        if (options?.replyTo) fields.replyTo = options.replyTo;
        if (options?.forwarded) fields.forwarded = true;
        if (options?.isPrivate) fields.isPrivate = true;
        return { firestoreFields: fields };
      },
      options?.clientMsgId,
      options?.createdAt
    );
  }

  async sendContactMessage(
    token: string,
    receiverId: string,
    sharedContact: { id: string; name: string; phone: string },
    options?: {
      replyTo?: ReplyPreview;
      forwarded?: boolean;
      isPrivate?: boolean;
      clientMsgId?: string;
      createdAt?: number;
    }
  ): Promise<Message> {
    if (token.startsWith("local_tok_")) {
      return localStore.sendContactMessage(
        token,
        receiverId,
        sharedContact,
        options
      );
    }
    return this.persistMessage(
      receiverId,
      async () => {
        const fields: Record<string, unknown> = {
          type: "contact",
          text: sharedContact.name.slice(0, 4000),
          sharedContact,
        };
        if (options?.replyTo) fields.replyTo = options.replyTo;
        if (options?.forwarded) fields.forwarded = true;
        if (options?.isPrivate) fields.isPrivate = true;
        return { firestoreFields: fields };
      },
      options?.clientMsgId,
      options?.createdAt
    );
  }

  async sendMissedCallMessage(
    token: string,
    receiverId: string,
    callType: "audio" | "video",
    callId?: string
  ): Promise<Message> {
    if (token.startsWith("local_tok_")) {
      return localStore.sendMissedCallMessage(token, receiverId, callType);
    }
    const cleanCallId = (callId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    const deterministicId = cleanCallId ? `msg_missed_${cleanCallId}` : undefined;
    return this.persistMessage(
      receiverId,
      async () => ({
        firestoreFields: {
          type: "missed_call",
          callType,
          text: callType === "video" ? "Missed Video Call" : "Missed Audio Call",
        },
      }),
      deterministicId
    );
  }

  async sendDeclinedCallMessage(
    token: string,
    receiverId: string,
    callType: "audio" | "video",
    callId?: string
  ): Promise<Message> {
    if (token.startsWith("local_tok_")) {
      return localStore.sendDeclinedCallMessage(token, receiverId, callType);
    }
    const cleanCallId = (callId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    const deterministicId = cleanCallId ? `msg_declined_${cleanCallId}` : undefined;
    return this.persistMessage(
      receiverId,
      async () => ({
        firestoreFields: {
          type: "missed_call",
          callType,
          text:
            callType === "video"
              ? "Declined Video Call"
              : "Declined Audio Call",
        },
      }),
      deterministicId
    );
  }

  async sendBusyCallMessage(
    token: string,
    receiverId: string,
    callType: "audio" | "video",
    callId?: string
  ): Promise<Message> {
    if (token.startsWith("local_tok_")) {
      return localStore.sendBusyCallMessage(token, receiverId, callType);
    }
    const cleanCallId = (callId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    const deterministicId = cleanCallId ? `msg_busy_${cleanCallId}` : undefined;
    return this.persistMessage(
      receiverId,
      async () => ({
        firestoreFields: {
          type: "missed_call",
          callType,
          text:
            callType === "video"
              ? "Outgoing Video Call (Busy)"
              : "Outgoing Audio Call (Busy)",
        },
      }),
      deterministicId
    );
  }

  async sendCompletedCallMessage(
    token: string,
    receiverId: string,
    callType: "audio" | "video",
    durationSec: number,
    callId?: string
  ): Promise<Message> {
    const safeSec = Math.max(1, Math.round(Number(durationSec) || 0));
    if (token.startsWith("local_tok_")) {
      return localStore.sendCompletedCallMessage(token, receiverId, callType, safeSec);
    }
    const cleanCallId = (callId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    const deterministicId = cleanCallId ? `msg_call_${cleanCallId}` : undefined;
    return this.persistMessage(
      receiverId,
      async () => ({
        firestoreFields: {
          type: "missed_call",
          callType,
          durationSec: safeSec,
          text: callType === "video" ? "Video Call" : "Audio Call",
        },
      }),
      deterministicId
    );
  }

  async clearPrivateMessages(
    token: string,
    peerId: string,
    extraPrivateIds: string[] = []
  ): Promise<void> {
    if (token.startsWith("local_tok_")) {
      localStore.clearPrivateMessages(token, peerId, extraPrivateIds);
      return;
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return;
    const convId = getConversationId(uid, peerId);
    const extraSet = new Set(extraPrivateIds);
    try {
      const convSnap = await getDoc(doc(firebaseDb, "conversations", convId));
      if (!convSnap.exists()) return;
      const msgsSnap = await getDocs(
        query(
          collection(firebaseDb, "conversations", convId, "messages"),
          limit(200)
        )
      );
      const batch = writeBatch(firebaseDb);
      let deletedCount = 0;
      const remaining: FirestoreMessageRecord[] = [];
      for (const d of msgsSnap.docs) {
        const rec = d.data() as FirestoreMessageRecord;
        if (Boolean(rec.isPrivate) || extraSet.has(rec.id)) {
          batch.delete(d.ref);
          deletedCount++;
          messageMediaUrlCache.delete(rec.id);
          if (rec.mediaStoragePath) {
            deleteStorageObjectSafe(rec.mediaStoragePath).catch(() => {});
          }
        } else {
          remaining.push(rec);
        }
      }
      if (deletedCount > 0) {
        remaining.sort((a, b) => b.createdAt - a.createdAt);
        const nextLast =
          remaining.length > 0
            ? toLastMessageSummary(remaining[0] as unknown as Message)
            : null;
        batch.update(doc(firebaseDb, "conversations", convId), {
          lastMessage: nextLast,
          updatedAt: Date.now(),
        });
        await batch.commit();
      }
    } catch {
      // Offline-safe: private message cleanup will re-run on next reconnect/login
    }
  }

  async clearChatHistory(token: string, peerId: string): Promise<void> {
    if (token.startsWith("local_tok_")) {
      localStore.clearChatHistory(token, peerId);
      return;
    }
    const uid = requireFirebaseUid();
    const convId = getConversationId(uid, peerId);
    try {
      let convSnap;
      try {
        convSnap = await getDoc(doc(firebaseDb, "conversations", convId));
      } catch (convErr) {
        if (isTransientNetworkError(convErr)) {
          throw convErr;
        }
        return;
      }
      if (!convSnap.exists()) return;
      const msgsSnap = await getDocs(
        query(
          collection(firebaseDb, "conversations", convId, "messages"),
          limit(200)
        )
      );
      const batch = writeBatch(firebaseDb);
      for (const d of msgsSnap.docs) {
        const rec = d.data() as FirestoreMessageRecord;
        batch.delete(d.ref);
        if (rec.mediaStoragePath) {
          deleteStorageObjectSafe(rec.mediaStoragePath).catch(() => {});
        }
      }
      batch.update(doc(firebaseDb, "conversations", convId), {
        lastMessage: null,
        updatedAt: Date.now(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `conversations/${convId}/messages`
      );
    }
  }

  async markSeen(token: string, peerId: string): Promise<void> {
    if (token.startsWith("local_tok_")) {
      localStore.markSeen(token, peerId);
      return;
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return;
    const convId = getConversationId(uid, peerId);

    try {
      const convRef = doc(firebaseDb, "conversations", convId);
      const convSnap = await getDoc(convRef);
      if (!convSnap.exists()) return;
      const conv = convSnap.data() as ConversationDoc;

      if (
        conv.lastMessage &&
        conv.lastMessage.senderId !== uid &&
        conv.lastMessage.status !== "seen"
      ) {
        await updateDoc(convRef, {
          lastMessage: { ...conv.lastMessage, status: "seen" },
          updatedAt: Date.now(),
        });
      }

      const msgsSnap = await getDocs(
        query(
          collection(firebaseDb, "conversations", convId, "messages"),
          orderBy("createdAt", "desc"),
          limit(30)
        )
      );
      const batch = writeBatch(firebaseDb);
      let updates = 0;
      for (const d of msgsSnap.docs) {
        const m = d.data() as FirestoreMessageRecord;
        if (m.senderId !== uid && m.status !== "seen") {
          batch.update(d.ref, { status: "seen" });
          updates++;
        }
      }
      if (updates > 0) {
        await batch.commit();
      }
    } catch {
      // Non-fatal on weak network
    }
  }

  async askSurAi(
    token: string,
    prompt: string,
    targetLanguage: LanguageCode,
    recentMessages?: string[]
  ): Promise<{ reply: string }> {
    if (isStandaloneNative() || token.startsWith("local_tok_")) {
      return localStore.askSurAi(prompt, targetLanguage);
    }
    const headers = await this.getFreshAuthHeaders(token);
    const res = await fetch(apiUrl("/api/chat-ai"), {
      method: "POST",
      credentials: "include",
      headers,
      body: JSON.stringify({ prompt, targetLanguage, recentMessages }),
    });
    return parseJsonResponse<{ reply: string }>(res, "SUR AI could not respond.");
  }

  async translateText(
    token: string,
    text: string,
    targetLanguage: LanguageCode
  ): Promise<TextTranslationResult> {
    if (!isStandaloneNative() && !token.startsWith("local_tok_")) {
      try {
        const headers = await this.getFreshAuthHeaders(token);
        const res = await fetch(apiUrl("/api/translate/text"), {
          method: "POST",
          credentials: "include",
          headers,
          body: JSON.stringify({ text, targetLanguage }),
        });
        if (res.ok) {
          return await parseJsonResponse<TextTranslationResult>(res, "Translation failed.");
        }
      } catch {
        // Fall through to direct HTTPS translation fallback
      }
    }
    try {
      return await translateTextDirect(text, targetLanguage);
    } catch {
      const localRes = localStore.translateText(text, targetLanguage);
      if (localRes.translatedText && localRes.translatedText !== text.trim()) {
        return localRes;
      }
      throw new Error("Unable to translate right now. Please check your internet connection.");
    }
  }

  async fetchVoiceAudioBase64(audioUrl: string): Promise<string> {
    try {
      return await fetchUrlAsBase64(audioUrl);
    } catch {
      await new Promise((r) => setTimeout(r, 300));
      return fetchUrlAsBase64(audioUrl);
    }
  }

  async translateVoice(
    token: string,
    audioBase64: string,
    mimeType: string,
    targetLanguage: LanguageCode,
    includeAudio = true,
    voiceGender: TranslationVoiceGender = "female",
    fallbackTranscript?: string,
    sourceLanguageHint?: LanguageCode
  ): Promise<VoiceTranslationResult> {
    const normalized = audioBase64
      ? await normalizeAudioForSpeech(audioBase64, mimeType)
      : { base64: "", mimeType: mimeType || "audio/webm", pcm16kBase64: undefined };

    const attachTranslatedAudioIfNeeded = async (
      res: VoiceTranslationResult
    ): Promise<VoiceTranslationResult> => {
      if (!includeAudio || res.translatedAudioBase64 || !res.translatedText.trim()) {
        return res;
      }
      // Try server /api/tts first if backend is reachable
      if (!isStandaloneNative() && !token.startsWith("local_tok_")) {
        try {
          const speech = await this.speakText(
            token,
            res.translatedText,
            targetLanguage,
            voiceGender
          );
          if (speech?.audioBase64) {
            return {
              ...res,
              translatedAudioBase64: speech.audioBase64,
              translatedAudioMimeType: speech.mimeType || "audio/wav",
            };
          }
        } catch {
          // Fall through to native Android / direct HTTPS TTS
        }
      }
      // Native Android TextToSpeech WAV -> Direct HTTPS TTS (honors Male/Female voice)
      const directSpeech = await synthesizeTranslatedAudioDirect(
        res.translatedText,
        targetLanguage,
        voiceGender
      );
      if (directSpeech?.audioBase64) {
        return {
          ...res,
          translatedAudioBase64: directSpeech.audioBase64,
          translatedAudioMimeType: directSpeech.mimeType,
        };
      }
      return res;
    };

    let serverErrorMessage = "";

    if (!isStandaloneNative() && !token.startsWith("local_tok_") && normalized.base64) {
      const sendToServer = async (forceRefreshToken: boolean): Promise<Response> => {
        let resolvedToken = token;
        if (firebaseAuth.currentUser) {
          try {
            resolvedToken = await firebaseAuth.currentUser.getIdToken(forceRefreshToken);
          } catch {
            // Keep existing token if refresh fails
          }
        }
        return fetch(apiUrl("/api/translate/voice"), {
          method: "POST",
          credentials: "include",
          headers: this.authHeaders(resolvedToken),
          body: JSON.stringify({
            audioBase64: normalized.base64,
            mimeType: normalized.mimeType,
            targetLanguage,
            includeAudio,
            voiceGender,
          }),
        });
      };

      try {
        let res = await sendToServer(false);
        if (res.status === 401 && firebaseAuth.currentUser) {
          res = await sendToServer(true);
        }
        if (res.ok) {
          const parsed = await parseJsonResponse<VoiceTranslationResult>(
            res,
            "Voice translation failed."
          );
          return attachTranslatedAudioIfNeeded(parsed);
        }
        try {
          const errPayload = (await res.json()) as { error?: string };
          if (typeof errPayload?.error === "string" && errPayload.error.trim()) {
            serverErrorMessage = errPayload.error.trim();
          }
        } catch {
          // Ignore non-JSON error body
        }
      } catch {
        // Fall through to transcript / native Android fallback
      }
    }

    if (fallbackTranscript && fallbackTranscript.trim()) {
      const directResult = await translateVoiceFromTranscriptDirect(
        fallbackTranscript,
        targetLanguage
      );
      return attachTranslatedAudioIfNeeded(directResult);
    }

    if (normalized.pcm16kBase64) {
      const spokenLang = sourceLanguageHint || targetLanguage;
      const nativeTranscript = await transcribeAudioOnNativeAndroid(
        normalized.pcm16kBase64,
        spokenLang,
        targetLanguage
      );
      if (nativeTranscript) {
        const directResult = await translateVoiceFromTranscriptDirect(
          nativeTranscript,
          targetLanguage
        );
        return attachTranslatedAudioIfNeeded(directResult);
      }
    }

    if (serverErrorMessage) {
      throw new Error(serverErrorMessage);
    }

    throw new Error("Could not detect clear speech in this voice message.");
  }

  async speakText(
    token: string,
    text: string,
    targetLanguage: LanguageCode,
    voiceGender: TranslationVoiceGender = "female"
  ): Promise<{ audioBase64: string; mimeType: string }> {
    const headers = await this.getFreshAuthHeaders(token);
    const res = await fetch(apiUrl("/api/tts"), {
      method: "POST",
      credentials: "include",
      headers,
      body: JSON.stringify({ text, targetLanguage, voiceGender }),
    });
    return parseJsonResponse<{ audioBase64: string; mimeType: string }>(
      res,
      "Speech generation failed."
    );
  }

  private lastPresenceWrite: { uid: string; online: boolean; at: number } | null = null;

  async updateMyPresence(token: string, online: boolean): Promise<void> {
    if (token.startsWith("local_tok_") || isBrowserOffline()) return;
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return;

    const now = Date.now();
    if (
      this.lastPresenceWrite &&
      this.lastPresenceWrite.uid === uid &&
      this.lastPresenceWrite.online === online &&
      now - this.lastPresenceWrite.at < 20_000
    ) {
      return;
    }

    this.lastPresenceWrite = { uid, online, at: now };
    try {
      await withNetworkTimeout(
        updateDoc(doc(firebaseDb, "users", uid), {
          online,
          lastSeenAt: now,
        }),
        8_000,
        "Presence update"
      );
    } catch {
      // Allow immediate retry once connectivity returns
      this.lastPresenceWrite = null;
    }
  }

  watchUserPresence(
    peerId: string,
    onUpdate: (payload: {
      userId: string;
      online: boolean;
      lastSeenAt: number;
      avatar?: string;
      lastSeenVisibility?: User["lastSeenVisibility"];
      profilePhotoVisibility?: User["profilePhotoVisibility"];
      whoCanCallMe?: User["whoCanCallMe"];
      privacyContactIds?: string[];
    }) => void
  ): () => void {
    if (
      !peerId ||
      peerId.startsWith("grp_") ||
      peerId.startsWith("usr_") ||
      !firebaseAuth.currentUser
    ) {
      return () => {};
    }

    let disconnected = false;
    let activeUnsub: (() => void) | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelayMs = 3_000;

    const clearRetry = () => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const attach = () => {
      if (disconnected || !firebaseAuth.currentUser) return;
      clearRetry();
      if (activeUnsub) {
        try {
          activeUnsub();
        } catch {
          // ignore
        }
        activeUnsub = null;
      }

      activeUnsub = onSnapshot(
        doc(firebaseDb, "users", peerId),
        (snap) => {
          if (disconnected || !snap.exists()) return;
          retryDelayMs = 3_000;
          const u = sanitizeFirestoreUser(peerId, snap.data() as Partial<User>);
          onUpdate({
            userId: peerId,
            online: isUserEffectivelyOnline(u),
            lastSeenAt: typeof u.lastSeenAt === "number" ? u.lastSeenAt : 0,
            avatar: u.avatar,
            lastSeenVisibility: u.lastSeenVisibility,
            profilePhotoVisibility: u.profilePhotoVisibility,
            whoCanCallMe: u.whoCanCallMe,
            privacyContactIds: u.privacyContactIds,
          });
        },
        (error) => {
          if (disconnected || !firebaseAuth.currentUser) return;
          if (isTransientNetworkError(error)) {
            const delay = retryDelayMs;
            retryDelayMs = Math.min(retryDelayMs * 2, 15_000);
            retryTimer = setTimeout(() => {
              if (!disconnected && !isBrowserOffline()) attach();
            }, delay);
          }
        }
      );
    };

    const handleOnline = () => {
      if (!disconnected && retryTimer) {
        retryDelayMs = 3_000;
        attach();
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
    }
    attach();

    return () => {
      disconnected = true;
      clearRetry();
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleOnline);
      }
      if (activeUnsub) {
        try {
          activeUnsub();
        } catch {
          // ignore
        }
      }
    };
  }

  /**
   * Real-time message listener for the currently open chat room so back-to-back messages
   * arrive instantaneously without waiting for conversation summary coalescing.
   */
  subscribeToPeerMessages(
    token: string,
    peerId: string,
    onMessages: (messages: Message[]) => void
  ): () => void {
    if ((typeof token === "string" && token.startsWith("local_tok_")) || !peerId) {
      return () => {};
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return () => {};
    if (getDemoUserById(peerId)) return () => {};

    const convId = getConversationId(uid, peerId);
    let disposed = false;
    let unsub: (() => void) | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let waitingForConv = false;

    const attach = () => {
      if (disposed || !firebaseAuth.currentUser) return;
      waitingForConv = false;
      if (unsub) {
        try {
          unsub();
        } catch {
          // ignore
        }
        unsub = null;
      }

      const q = query(
        collection(firebaseDb, "conversations", convId, "messages"),
        orderBy("createdAt", "desc"),
        limit(100)
      );

      unsub = onSnapshot(
        q,
        async (snapshot) => {
          if (disposed || !firebaseAuth.currentUser) return;
          markConversationKnown(convId);
          const hydrated = await Promise.all(
            snapshot.docs
              .map((d) => ({
                id: d.id,
                data: d.data() as FirestoreMessageRecord,
              }))
              .reverse()
              .map((item) => hydrateMessage(item.data, item.id, convId))
          );
          if (!disposed) {
            onMessages(hydrated);
          }
        },
        () => {
          // Conversation doc may not exist yet; wait for conversation creation or retry gently
          if (disposed || !firebaseAuth.currentUser) return;
          waitingForConv = true;
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            retryTimer = null;
            if (!disposed && knownConversationIds.has(convId)) {
              attach();
            }
          }, 3000);
        }
      );
    };

    const unsubReady = onConversationReady(convId, () => {
      if (!disposed && waitingForConv) {
        attach();
      }
    });

    attach();

    return () => {
      disposed = true;
      unsubReady();
      if (retryTimer) clearTimeout(retryTimer);
      if (unsub) {
        try {
          unsub();
        } catch {
          // ignore
        }
      }
    };
  }

  connectRealtime(token: string, handlers: RealtimeHandlers): () => void {
    if (token.startsWith("local_tok_")) {
      return () => {};
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return () => {};

    const knownLastMessageByConv = new Map<string, string>();
    const knownConvIds = new Set<string>();
    let initialLoad = true;
    let disconnected = false;
    let wasFromCache = false;
    let activeUnsub: (() => void) | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelayMs = 2_000;

    const convQuery = query(
      collection(firebaseDb, "conversations"),
      where("participantIds", "array-contains", uid),
      limit(100)
    );

    const clearRetry = () => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const buildFallbackMessageFromSummary = (
      conv: ConversationDoc,
      lm: NonNullable<ConversationDoc["lastMessage"]>
    ): Message => ({
      id: lm.id || makeId("msg"),
      conversationId: conv.id,
      senderId: typeof lm.senderId === "string" ? lm.senderId : "",
      receiverId: typeof lm.receiverId === "string" ? lm.receiverId : "",
      senderName: lm.senderName,
      isGroup: lm.isGroup ?? Boolean(conv.isGroup),
      type: (lm.type || "text") as Message["type"],
      text: typeof lm.text === "string" ? lm.text : "",
      durationSec: lm.durationSec,
      callType: lm.callType,
      fileName: lm.fileName,
      isPrivate: Boolean(lm.isPrivate),
      status: (lm.status || "sent") as Message["status"],
      createdAt: toMillisSafe(lm.createdAt, Date.now()),
    });

    const attach = () => {
      if (disconnected || !firebaseAuth.currentUser) return;
      clearRetry();
      if (activeUnsub) {
        try {
          activeUnsub();
        } catch {
          // ignore
        }
        activeUnsub = null;
      }

      activeUnsub = onSnapshot(
        convQuery,
        async (snapshot) => {
          if (disconnected || !firebaseAuth.currentUser) return;
          retryDelayMs = 2_000;

          const fromCache = snapshot.metadata.fromCache;
          if (wasFromCache && !fromCache) {
            handlers.onReconnect?.();
          }
          wasFromCache = fromCache;

          if (initialLoad) {
            for (const d of snapshot.docs) {
              const conv = d.data() as ConversationDoc;
              const convId = conv.id || d.id;
              knownConvIds.add(convId);
              markConversationKnown(convId);
              if (conv.lastMessage?.id) {
                knownLastMessageByConv.set(
                  convId,
                  `${conv.lastMessage.id}:${conv.lastMessage.status}`
                );
              }
            }
            initialLoad = false;
            return;
          }

          for (const change of snapshot.docChanges()) {
            if (disconnected || !firebaseAuth.currentUser) return;
            const conv = change.doc.data() as ConversationDoc;
            const convId: string = conv.id || change.doc.id;
            markConversationKnown(convId);
            const peerId: string = conv.isGroup
              ? convId
              : (Array.isArray(conv.participantIds)
                  ? conv.participantIds.find((p: string) => p !== uid)
                  : undefined) || convId;

            const isNewlyDiscoveredConv = !knownConvIds.has(convId);
            if (isNewlyDiscoveredConv) {
              knownConvIds.add(convId);
              if (peerId && peerId !== uid) {
                handlers.onConversationAdded?.(peerId);
              }
            }

            const lm = conv.lastMessage;
            if (!lm) continue;

            const prevKey = knownLastMessageByConv.get(convId);
            const nextKey = `${lm.id}:${lm.status}`;
            if (prevKey === nextKey) continue;
            knownLastMessageByConv.set(convId, nextKey);

            const prevId = prevKey?.split(":")[0];
            if (prevId !== lm.id) {
              let delivered = false;
              try {
                const msgSnap = await withNetworkTimeout(
                  getDoc(
                    doc(firebaseDb, "conversations", convId, "messages", lm.id)
                  ),
                  10_000,
                  "Message fetch"
                );
                if (!disconnected && msgSnap.exists()) {
                  const hydrated = await hydrateMessage(
                    msgSnap.data() as FirestoreMessageRecord,
                    msgSnap.id,
                    convId
                  );
                  handlers.onNewMessage?.(hydrated);
                  delivered = true;
                }
              } catch {
                // Fall back to conversation lastMessage summary below so incoming messages are never dropped
              }
              if (!delivered && !disconnected) {
                handlers.onNewMessage?.(
                  buildFallbackMessageFromSummary({ ...conv, id: convId }, lm)
                );
              }
            } else {
              handlers.onStatusUpdate?.({
                messageIds: [lm.id],
                status: lm.status,
                peerId,
              });
            }
          }
        },
        (error) => {
          // Ignore post-logout or torn-down listener errors silently so forced logout never crashes
          if (disconnected || !firebaseAuth.currentUser) return;
          if (isTransientNetworkError(error)) {
            const delay = retryDelayMs;
            retryDelayMs = Math.min(retryDelayMs * 2, 10_000);
            retryTimer = setTimeout(() => {
              if (!disconnected && !isBrowserOffline()) {
                attach();
                handlers.onReconnect?.();
              }
            }, delay);
            return;
          }
          console.warn(
            "[SUR Realtime] Conversation listener error:",
            error instanceof Error ? error.message : String(error)
          );
        }
      );
    };

    const handleOnline = () => {
      if (!disconnected && retryTimer) {
        retryDelayMs = 2_000;
        attach();
        handlers.onReconnect?.();
      }
    };

    const handleVisibility = () => {
      if (!disconnected && document.visibilityState === "visible") {
        handlers.onReconnect?.();
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibility);
    }
    attach();

    return () => {
      disconnected = true;
      clearRetry();
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleOnline);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibility);
      }
      if (activeUnsub) {
        try {
          activeUnsub();
        } catch {
          // ignore
        }
      }
    };
  }
}

export const dbService = new SurDatabaseService();
