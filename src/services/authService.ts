import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  RecaptchaVerifier,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signOut as firebaseSignOut,
  updateProfile as firebaseUpdateProfile,
  type ConfirmationResult,
  type User as FirebaseUser,
} from "firebase/auth";
import {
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
  writeBatch,
  type CollectionReference,
  type DocumentData,
} from "firebase/firestore";
import type {
  AuthSession,
  LanguageCode,
  PrivacyAudience,
  User,
  UserPreferences,
} from "../types/chat";
import { normalizePrivacyAudience } from "../utils/privacy";
import {
  COUNTRY_CODES,
  formatCountryPhoneError,
  isValidE164,
  validatePhoneForCountry,
} from "../utils/phone";
import {
  claimSingleActiveSession,
  generateLoginSessionNonce,
  getDeviceSessionId,
  getLocalSessionNonce,
  getSessionInvalidationReason,
  initDeviceSessionIdentity,
  isCurrentSessionRevoked,
  setLocalSessionNonce,
  upsertActiveSession,
  type SessionInvalidationReason,
} from "../utils/deviceSession";
import { cleanupSessionResourcesOnLogout } from "../utils/sessionCleanup";
import { clearLocalAppLock, clearLocalHiddenLock } from "../utils/appLock";
import { clearAllPeerCustomWallpapers } from "../utils/customWallpaperStore";
import { clearSurCache } from "../utils/storageCache";
import {
  firebaseAuth,
  firebaseDb,
  handleFirestoreError,
  isTransientNetworkError,
  OperationType,
  registerColdAuthRecovery,
  testFirestoreConnection,
  waitForFirebaseAuthReady as waitFirebaseAuthExtended,
} from "./firebaseClient";
import { deleteStorageObjectSafe, uploadBase64ToStorage } from "./firebaseMedia";
import { localStore } from "./localStore";

const TOKEN_STORAGE_KEY = "sur_auth_token";
const DEVICE_ACCOUNTS_KEY = "sur_firebase_device_accounts_v1";
const CACHED_USER_KEY = "sur_firebase_cached_user_v1";
const FORCED_LOGOUT_REASON_KEY = "sur_forced_logout_reason_v1";
const PENDING_TWO_STEP_KEY = "sur_pending_two_step_uid_v1";

/**
 * Future OTP toggle: keep false right now so current Name + Phone login works directly.
 * Setting VITE_SUR_REQUIRE_OTP=true activates Firebase Phone SMS OTP verification seamlessly.
 */
const REQUIRE_PHONE_OTP =
  typeof import.meta !== "undefined" &&
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_SUR_REQUIRE_OTP === "true";

function getPendingTwoStepUid(): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const v = localStorage.getItem(PENDING_TWO_STEP_KEY);
    return v && v.trim() ? v.trim() : null;
  } catch {
    return null;
  }
}

function setPendingTwoStepUid(uid: string | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (uid && uid.trim()) {
      localStorage.setItem(PENDING_TWO_STEP_KEY, uid.trim());
    } else {
      localStorage.removeItem(PENDING_TWO_STEP_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function setForcedLogoutReason(reason: SessionInvalidationReason): void {
  try {
    if (typeof sessionStorage === "undefined") return;
    if (reason) {
      sessionStorage.setItem(FORCED_LOGOUT_REASON_KEY, reason);
    } else {
      sessionStorage.removeItem(FORCED_LOGOUT_REASON_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

function consumeForcedLogoutReason(): SessionInvalidationReason {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const val = sessionStorage.getItem(FORCED_LOGOUT_REASON_KEY);
    sessionStorage.removeItem(FORCED_LOGOUT_REASON_KEY);
    if (val === "signed_in_elsewhere" || val === "revoked") return val;
  } catch {
    // Ignore storage restriction
  }
  return null;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  soundEnabled: true,
  vibrationEnabled: true,
  callSoundEnabled: true,
  callRingtone: "sur_chime",
  messageTone: "sur_note",
  quietHoursEnabled: false,
  quietHoursStart: "22:00",
  quietHoursEnd: "07:00",
  chatBackground: "default",
  chatFontSize: "medium",
  weakNetworkMode: true,
  autoDownloadMedia: "wifi",
  autoClearCache: false,
  lastSeenVisibility: "everyone",
  profilePhotoVisibility: "everyone",
  whoCanCallMe: "everyone",
  readReceiptsEnabled: true,
  appLockEnabled: false,
  appLockMethod: "pin",
  appLockDigest: "",
  hiddenLockEnabled: false,
  hiddenLockMethod: "pin",
  hiddenLockDigest: "",
  activeSessions: [],
  revokedSessionIds: [],
  twoStepEnabled: false,
  translationVoiceGender: "female",
  autoTranslateIncoming: false,
  mutedConversationIds: [],
  privacyConversationIds: [],
  pinnedConversationIds: [],
  hiddenConversationIds: [],
  autoDeleteTimers: {},
  deletedContactIds: [],
};

const ALLOWED_MESSAGE_TONES = new Set([
  "sur_note",
  "crystal_drop",
  "feather_chime",
  "crisp_snap",
  "custom",
]);
const ALLOWED_CALL_RINGTONES = new Set([
  "sur_chime",
  "soft_marimba",
  "crystal_bell",
  "classic_ring",
  "gentle_pulse",
  "custom",
]);
const ALLOWED_CHAT_FONT_SIZES = new Set(["small", "medium", "large"]);
const ALLOWED_AUTO_DOWNLOAD = new Set(["always", "wifi", "never"]);

function ensureStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function normalizePreferences(
  raw?: Partial<UserPreferences> | Record<string, unknown> | null
): UserPreferences {
  const src = (raw && typeof raw === "object" ? raw : {}) as Partial<UserPreferences>;
  const rawAutoTimers =
    src.autoDeleteTimers && typeof src.autoDeleteTimers === "object" && !Array.isArray(src.autoDeleteTimers)
      ? src.autoDeleteTimers
      : {};
  return {
    ...DEFAULT_PREFERENCES,
    ...src,
    soundEnabled: typeof src.soundEnabled === "boolean" ? src.soundEnabled : DEFAULT_PREFERENCES.soundEnabled,
    vibrationEnabled:
      typeof src.vibrationEnabled === "boolean" ? src.vibrationEnabled : DEFAULT_PREFERENCES.vibrationEnabled,
    callSoundEnabled:
      typeof src.callSoundEnabled === "boolean" ? src.callSoundEnabled : DEFAULT_PREFERENCES.callSoundEnabled,
    callVibrationEnabled:
      typeof src.callVibrationEnabled === "boolean" ? src.callVibrationEnabled : undefined,
    callRingtone:
      typeof src.callRingtone === "string" && ALLOWED_CALL_RINGTONES.has(src.callRingtone)
        ? src.callRingtone
        : DEFAULT_PREFERENCES.callRingtone,
    messageTone:
      typeof src.messageTone === "string" && ALLOWED_MESSAGE_TONES.has(src.messageTone)
        ? src.messageTone
        : DEFAULT_PREFERENCES.messageTone,
    quietHoursEnabled:
      typeof src.quietHoursEnabled === "boolean" ? src.quietHoursEnabled : DEFAULT_PREFERENCES.quietHoursEnabled,
    quietHoursStart:
      typeof src.quietHoursStart === "string" && src.quietHoursStart.trim()
        ? src.quietHoursStart
        : DEFAULT_PREFERENCES.quietHoursStart,
    quietHoursEnd:
      typeof src.quietHoursEnd === "string" && src.quietHoursEnd.trim()
        ? src.quietHoursEnd
        : DEFAULT_PREFERENCES.quietHoursEnd,
    chatBackground:
      typeof src.chatBackground === "string" && src.chatBackground.trim()
        ? src.chatBackground
        : DEFAULT_PREFERENCES.chatBackground,
    chatFontSize:
      typeof src.chatFontSize === "string" && ALLOWED_CHAT_FONT_SIZES.has(src.chatFontSize)
        ? src.chatFontSize
        : DEFAULT_PREFERENCES.chatFontSize,
    weakNetworkMode:
      typeof src.weakNetworkMode === "boolean" ? src.weakNetworkMode : DEFAULT_PREFERENCES.weakNetworkMode,
    autoDownloadMedia:
      typeof src.autoDownloadMedia === "string" && ALLOWED_AUTO_DOWNLOAD.has(src.autoDownloadMedia)
        ? src.autoDownloadMedia
        : DEFAULT_PREFERENCES.autoDownloadMedia,
    autoClearCache:
      typeof src.autoClearCache === "boolean" ? src.autoClearCache : DEFAULT_PREFERENCES.autoClearCache,
    lastSeenVisibility: normalizePrivacyAudience(src.lastSeenVisibility),
    profilePhotoVisibility: normalizePrivacyAudience(src.profilePhotoVisibility),
    whoCanCallMe: normalizePrivacyAudience(src.whoCanCallMe),
    readReceiptsEnabled:
      typeof src.readReceiptsEnabled === "boolean"
        ? src.readReceiptsEnabled
        : DEFAULT_PREFERENCES.readReceiptsEnabled,
    appLockEnabled:
      typeof src.appLockEnabled === "boolean" ? src.appLockEnabled : DEFAULT_PREFERENCES.appLockEnabled,
    hiddenLockEnabled:
      typeof src.hiddenLockEnabled === "boolean" ? src.hiddenLockEnabled : DEFAULT_PREFERENCES.hiddenLockEnabled,
    twoStepEnabled:
      typeof src.twoStepEnabled === "boolean" ? src.twoStepEnabled : DEFAULT_PREFERENCES.twoStepEnabled,
    translationVoiceGender:
      src.translationVoiceGender === "male" || src.translationVoiceGender === "female"
        ? src.translationVoiceGender
        : DEFAULT_PREFERENCES.translationVoiceGender,
    autoTranslateIncoming:
      typeof src.autoTranslateIncoming === "boolean"
        ? src.autoTranslateIncoming
        : DEFAULT_PREFERENCES.autoTranslateIncoming,
    activeSessions: Array.isArray(src.activeSessions)
      ? src.activeSessions.filter((s) => s && typeof s === "object" && typeof s.id === "string")
      : [],
    revokedSessionIds: ensureStringArray(src.revokedSessionIds),
    mutedConversationIds: ensureStringArray(src.mutedConversationIds),
    privacyConversationIds: ensureStringArray(src.privacyConversationIds),
    pinnedConversationIds: ensureStringArray(src.pinnedConversationIds),
    hiddenConversationIds: ensureStringArray(src.hiddenConversationIds),
    deletedContactIds: ensureStringArray(src.deletedContactIds),
    autoDeleteTimers: { ...rawAutoTimers },
    ...(typeof src.fcmToken === "string" && src.fcmToken.trim()
      ? { fcmToken: src.fcmToken.trim() }
      : {}),
    ...(typeof src.fcmTokenUpdatedAt === "number" &&
    Number.isFinite(src.fcmTokenUpdatedAt)
      ? { fcmTokenUpdatedAt: src.fcmTokenUpdatedAt }
      : {}),
  };
}

function inferCountryCode(e164: string): string {
  const sorted = [...COUNTRY_CODES].sort(
    (a, b) => b.dialCode.length - a.dialCode.length
  );
  const match = sorted.find((c) => e164.startsWith(c.dialCode));
  return match?.dialCode || e164.slice(0, 4);
}

const ALLOWED_PROFILE_LANGUAGES = new Set<LanguageCode>([
  "en",
  "bn",
  "ar",
  "ur",
  "hi",
  "es",
]);

function normalizeProfileLanguage(lang?: string): LanguageCode {
  if (lang && ALLOWED_PROFILE_LANGUAGES.has(lang as LanguageCode)) {
    return lang as LanguageCode;
  }
  return "en";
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

function isGenericDisplayName(name?: unknown): boolean {
  if (typeof name !== "string") return true;
  const trimmed = name.trim();
  return !trimmed || /^sur\s*user$/i.test(trimmed);
}

function pickBestDisplayName(...candidates: unknown[]): string {
  for (const cand of candidates) {
    if (typeof cand === "string" && cand.trim() && !isGenericDisplayName(cand)) {
      return cand.trim().slice(0, 60);
    }
  }
  for (const cand of candidates) {
    if (typeof cand === "string" && cand.trim()) {
      return cand.trim().slice(0, 60);
    }
  }
  return "SUR User";
}

function formatUserFriendlyWriteError(err: unknown, fallback: string): string {
  const rawMsg = err instanceof Error ? err.message : String(err || "");
  if (rawMsg.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(rawMsg) as { error?: string };
      if (parsed?.error) return formatUserFriendlyWriteError(new Error(parsed.error), fallback);
    } catch {
      // Ignore JSON parse error
    }
  }
  const lower = rawMsg.toLowerCase();
  if (
    lower.includes("missing or insufficient permissions") ||
    lower.includes("permission-denied")
  ) {
    return "Unable to save changes due to Firestore permission rules. Please check your login session or try again.";
  }
  if (isTransientNetworkError(err)) {
    return "Network connection is weak or offline. Please check your internet and try again.";
  }
  return rawMsg.trim() || fallback;
}

async function compactInlineAvatarDataUrl(
  dataUrl: string,
  maxLength = 150000
): Promise<string> {
  if (!dataUrl.startsWith("data:") || dataUrl.length <= maxLength) {
    return dataUrl;
  }
  if (typeof document === "undefined" || typeof Image === "undefined") {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const attempts: Array<{ size: number; quality: number }> = [
          { size: 280, quality: 0.72 },
          { size: 220, quality: 0.65 },
          { size: 160, quality: 0.58 },
        ];
        for (const { size, quality } of attempts) {
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          if (!ctx) break;
          const minSide = Math.min(img.width, img.height);
          const sx = Math.max(0, (img.width - minSide) / 2);
          const sy =
            img.height > img.width
              ? Math.max(0, (img.height - minSide) * 0.3)
              : Math.max(0, (img.height - minSide) / 2);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const out = canvas.toDataURL("image/jpeg", quality);
          if (out.length <= maxLength) {
            resolve(out);
            return;
          }
        }
      } catch {
        // Fallback to input dataUrl
      }
      resolve(dataUrl);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function buildSanitizedProfileDoc(
  uid: string,
  base: Partial<User> | Record<string, unknown> | null | undefined,
  overrides: {
    name?: string;
    phone?: string;
    countryCode?: string;
    avatar?: string;
    status?: string;
    preferredLanguage?: LanguageCode;
    online?: boolean;
    lastSeenAt: number;
  },
  fallbackNow: number
) {
  const b = (base || {}) as Record<string, unknown>;
  const rawName = pickBestDisplayName(overrides.name, b.name);
  const rawPhone = (
    (typeof overrides.phone === "string" && overrides.phone.trim()) ||
    (typeof b.phone === "string" && b.phone.trim()) ||
    ""
  ).trim();
  const rawCode = (
    (typeof overrides.countryCode === "string" && overrides.countryCode.trim()) ||
    (typeof b.countryCode === "string" && b.countryCode.trim()) ||
    (rawPhone ? inferCountryCode(rawPhone) : "+1")
  ).trim();
  const rawAvatar =
    overrides.avatar !== undefined
      ? overrides.avatar
      : typeof b.avatar === "string"
        ? b.avatar
        : "";
  const rawStatus = (
    overrides.status ??
    (typeof b.status === "string" ? b.status : undefined) ??
    "Available on SUR"
  ).trim();
  const rawLang =
    overrides.preferredLanguage ??
    (typeof b.preferredLanguage === "string"
      ? (b.preferredLanguage as LanguageCode)
      : "en");

  const privacyPatch: Record<string, unknown> = {};
  if (
    b.lastSeenVisibility === "everyone" ||
    b.lastSeenVisibility === "contacts" ||
    b.lastSeenVisibility === "nobody"
  ) {
    privacyPatch.lastSeenVisibility = b.lastSeenVisibility;
  }
  if (
    b.profilePhotoVisibility === "everyone" ||
    b.profilePhotoVisibility === "contacts" ||
    b.profilePhotoVisibility === "nobody"
  ) {
    privacyPatch.profilePhotoVisibility = b.profilePhotoVisibility;
  }
  if (
    b.whoCanCallMe === "everyone" ||
    b.whoCanCallMe === "contacts" ||
    b.whoCanCallMe === "nobody"
  ) {
    privacyPatch.whoCanCallMe = b.whoCanCallMe;
  }
  if (Array.isArray(b.privacyContactIds)) {
    privacyPatch.privacyContactIds = b.privacyContactIds
      .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      .slice(0, 500);
  }

  return {
    id: uid,
    name: (rawName || "SUR User").slice(0, 60),
    phone: (rawPhone.length >= 4 ? rawPhone : "+0000").slice(0, 20),
    countryCode: (rawCode.length >= 2 ? rawCode : "+1").slice(0, 6),
    avatar:
      typeof rawAvatar === "string" && rawAvatar.length <= 780000
        ? rawAvatar
        : "",
    status: (rawStatus || "Available on SUR").slice(0, 120),
    preferredLanguage: normalizeProfileLanguage(rawLang),
    online:
      typeof overrides.online === "boolean"
        ? overrides.online
        : typeof b.online === "boolean"
          ? b.online
          : true,
    createdAt:
      typeof b.createdAt === "number" && Number.isFinite(b.createdAt)
        ? b.createdAt
        : fallbackNow,
    lastSeenAt: overrides.lastSeenAt,
    ...privacyPatch,
  };
}

async function writePrivateSettingsSafe(
  uid: string,
  preferences: UserPreferences,
  updatedAt: number,
  options?: { merge?: boolean; twoStepPin?: string }
): Promise<void> {
  const settingsRef = doc(firebaseDb, "users", uid, "private", "settings");
  const cleanPayload: Record<string, unknown> = {
    preferences: stripUndefinedDeep(preferences),
    updatedAt,
  };
  if (typeof options?.twoStepPin === "string") {
    cleanPayload.twoStepPin = options.twoStepPin.slice(0, 12);
  }

  if (options?.merge) {
    try {
      await setDoc(settingsRef, cleanPayload, { merge: true });
      return;
    } catch {
      // Fallback: legacy private/settings doc may contain disallowed top-level keys -> sanitized overwrite
      if (typeof options?.twoStepPin !== "string") {
        try {
          const existingSnap = await getDoc(settingsRef);
          const existingPin = existingSnap.exists()
            ? (existingSnap.data() as { twoStepPin?: unknown })?.twoStepPin
            : undefined;
          if (typeof existingPin === "string" && existingPin.length <= 12) {
            cleanPayload.twoStepPin = existingPin;
          }
        } catch {
          // Ignore read error during fallback
        }
      }
      await setDoc(settingsRef, cleanPayload);
      return;
    }
  }
  await setDoc(settingsRef, cleanPayload);
}

interface SavedAccountMeta {
  id: string;
  name: string;
  phone: string;
  countryCode: string;
  avatar: string;
  status: string;
  preferredLanguage: LanguageCode;
  createdAt: number;
  lastSeenAt: number;
}

function getStoredToken(): string | null {
  try {
    return typeof localStorage !== "undefined"
      ? localStorage.getItem(TOKEN_STORAGE_KEY)
      : null;
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

function getCachedUser(): User | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(CACHED_USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function setCachedUser(user: User | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (user) {
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CACHED_USER_KEY);
    }
  } catch {
    // Ignore
  }
}

function loadDeviceAccounts(): SavedAccountMeta[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(DEVICE_ACCOUNTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as SavedAccountMeta[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveDeviceAccount(user: User): void {
  try {
    if (typeof localStorage === "undefined") return;
    // Single active SUR account per phone: keep only the active account to prevent multi-session conflicts
    const singleAccount: SavedAccountMeta[] = [
      {
        id: user.id,
        name: user.name,
        phone: user.phone,
        countryCode: user.countryCode,
        avatar: user.avatar,
        status: user.status,
        preferredLanguage: user.preferredLanguage,
        createdAt: user.createdAt,
        lastSeenAt: user.lastSeenAt,
      },
    ];
    localStorage.setItem(DEVICE_ACCOUNTS_KEY, JSON.stringify(singleAccount));
  } catch {
    // Ignore
  }
}

function phoneToInternalEmail(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  return `u${digits}@phone.sur-app.internal`;
}

function phoneToInternalSecret(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  return `SurAuth#${digits}!292c2`;
}

function isNetworkFailure(err: unknown): boolean {
  const code = (err as { code?: string })?.code || "";
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === "auth/network-request-failed" ||
    msg.includes("network-request-failed") ||
    msg.includes("the client is offline") ||
    (typeof navigator !== "undefined" && navigator.onLine === false)
  );
}

function waitForFirebaseAuthReady(): Promise<FirebaseUser | null> {
  return waitFirebaseAuthExtended(10000);
}

registerColdAuthRecovery(async () => {
  if (firebaseAuth.currentUser) return firebaseAuth.currentUser;
  const waited = await waitFirebaseAuthExtended(3000);
  if (waited) return waited;
  const savedToken = getStoredToken();
  const cached = getCachedUser();
  if (
    !savedToken ||
    savedToken.startsWith("local_tok_") ||
    !cached?.phone ||
    getPendingTwoStepUid() === cached.id
  ) {
    return firebaseAuth.currentUser;
  }
  try {
    const email = phoneToInternalEmail(cached.phone);
    const secret = phoneToInternalSecret(cached.phone);
    const cred = await signInWithEmailAndPassword(firebaseAuth, email, secret);
    return cred.user;
  } catch {
    return firebaseAuth.currentUser;
  }
});

function recoverPhoneFromInternalEmail(email?: string | null): string {
  if (!email || typeof email !== "string") return "";
  const match = /^u(\d{6,16})@phone\.sur-app\.internal$/i.exec(email.trim());
  return match ? `+${match[1]}` : "";
}

function sanitizeAuthUser(
  uid: string,
  raw: Partial<User> | undefined | null,
  prefs: UserPreferences,
  cachedFallback?: User | null
): User {
  const data = raw || {};
  const fbUser =
    firebaseAuth.currentUser?.uid === uid ? firebaseAuth.currentUser : null;
  const cached = cachedFallback?.id === uid ? cachedFallback : null;
  const savedAcct = loadDeviceAccounts().find((a) => a.id === uid) || null;
  const resolvedPhone =
    (typeof data.phone === "string" && data.phone.trim()) ||
    (typeof fbUser?.phoneNumber === "string" && fbUser.phoneNumber.trim()) ||
    recoverPhoneFromInternalEmail(fbUser?.email) ||
    (typeof cached?.phone === "string" && cached.phone.trim()) ||
    (typeof savedAcct?.phone === "string" && savedAcct.phone.trim()) ||
    "";
  const resolvedCountryCode =
    (typeof data.countryCode === "string" && data.countryCode.trim()) ||
    (resolvedPhone ? inferCountryCode(resolvedPhone) : "") ||
    (typeof cached?.countryCode === "string" && cached.countryCode.trim()) ||
    (typeof savedAcct?.countryCode === "string" && savedAcct.countryCode.trim()) ||
    "";
  const resolvedName = pickBestDisplayName(
    data.name,
    cached?.name,
    savedAcct?.name,
    fbUser?.displayName,
    resolvedPhone,
    "SUR User"
  );
  const now = Date.now();
  return {
    id: uid,
    name: resolvedName,
    phone: resolvedPhone,
    countryCode: resolvedCountryCode,
    avatar:
      (typeof data.avatar === "string" && data.avatar) ||
      (typeof cached?.avatar === "string" && cached.avatar) ||
      (typeof savedAcct?.avatar === "string" && savedAcct.avatar) ||
      "",
    status:
      (typeof data.status === "string" && data.status.trim()) ||
      (typeof cached?.status === "string" && cached.status.trim()) ||
      (typeof savedAcct?.status === "string" && savedAcct.status.trim()) ||
      "Available on SUR",
    preferredLanguage: normalizeProfileLanguage(
      data.preferredLanguage ||
        cached?.preferredLanguage ||
        savedAcct?.preferredLanguage
    ),
    online: typeof data.online === "boolean" ? data.online : true,
    createdAt:
      typeof data.createdAt === "number" && Number.isFinite(data.createdAt)
        ? data.createdAt
        : typeof cached?.createdAt === "number" &&
            Number.isFinite(cached.createdAt)
          ? cached.createdAt
          : typeof savedAcct?.createdAt === "number" &&
              Number.isFinite(savedAcct.createdAt)
            ? savedAcct.createdAt
            : now,
    lastSeenAt:
      typeof data.lastSeenAt === "number" && Number.isFinite(data.lastSeenAt)
        ? data.lastSeenAt
        : now,
    lastSeenVisibility: normalizePrivacyAudience(
      data.lastSeenVisibility ?? prefs.lastSeenVisibility
    ),
    profilePhotoVisibility: normalizePrivacyAudience(
      data.profilePhotoVisibility ?? prefs.profilePhotoVisibility
    ),
    whoCanCallMe: normalizePrivacyAudience(
      data.whoCanCallMe ?? prefs.whoCanCallMe
    ),
    ...(Array.isArray(data.privacyContactIds)
      ? {
          privacyContactIds: data.privacyContactIds
            .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
            .slice(0, 500),
        }
      : {}),
    preferences: prefs,
  };
}

async function fetchUserProfileResult(
  uid: string
): Promise<{ user: User | null; notFoundConfirmed: boolean }> {
  const userPath = `users/${uid}`;
  const [userRes, settingsRes] = await Promise.allSettled([
    getDoc(doc(firebaseDb, "users", uid)),
    getDoc(doc(firebaseDb, "users", uid, "private", "settings")),
  ]);

  if (userRes.status === "rejected") {
    if (isNetworkFailure(userRes.reason) || isTransientNetworkError(userRes.reason)) {
      const cached = getCachedUser();
      if (cached && cached.id === uid) {
        return {
          user: sanitizeAuthUser(uid, cached, normalizePreferences(cached.preferences), cached),
          notFoundConfirmed: false,
        };
      }
      const saved = loadDeviceAccounts().find((a) => a.id === uid);
      if (saved) {
        return {
          user: sanitizeAuthUser(uid, saved, normalizePreferences(null), null),
          notFoundConfirmed: false,
        };
      }
      return { user: null, notFoundConfirmed: false };
    }
    handleFirestoreError(userRes.reason, OperationType.GET, userPath);
  }

  const userSnap = userRes.status === "fulfilled" ? userRes.value : null;
  if (!userSnap || !userSnap.exists()) {
    return { user: null, notFoundConfirmed: Boolean(userSnap && !userSnap.exists()) };
  }

  const base = userSnap.data() as Partial<User>;
  let prefs: UserPreferences = normalizePreferences(null);
  if (settingsRes.status === "fulfilled" && settingsRes.value.exists()) {
    const settingsData = settingsRes.value.data() as {
      preferences?: Partial<UserPreferences>;
    };
    prefs = normalizePreferences(settingsData?.preferences);
  }

  return {
    user: sanitizeAuthUser(uid, base, prefs, getCachedUser()),
    notFoundConfirmed: false,
  };
}

async function fetchUserProfileWithSettings(uid: string): Promise<User | null> {
  const res = await fetchUserProfileResult(uid);
  return res.user;
}

async function findExistingProfileByPhone(
  e164: string,
  excludeUid?: string
): Promise<User | null> {
  if (!e164) return null;
  try {
    const q = query(
      collection(firebaseDb, "users"),
      where("phone", "==", e164),
      limit(5)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      if (excludeUid && d.id === excludeUid) continue;
      const sanitized = sanitizeAuthUser(
        d.id,
        d.data() as Partial<User>,
        { ...DEFAULT_PREFERENCES },
        getCachedUser()
      );
      if (sanitized.phone === e164) {
        return sanitized;
      }
    }
  } catch {
    // Ignore permission/offline error on secondary phone lookup
  }
  const cached = getCachedUser();
  if (cached && cached.phone === e164) return cached;
  const saved = loadDeviceAccounts().find((a) => a.phone === e164);
  if (saved) {
    return sanitizeAuthUser(saved.id, saved, { ...DEFAULT_PREFERENCES }, null);
  }
  return null;
}

export interface SignInParams {
  name: string;
  countryCode: string;
  countryIso?: string;
  rawPhone: string;
  preferredLanguage: LanguageCode;
}

export interface OtpChallengeHandle {
  verificationId: string;
  e164Phone: string;
  confirmationResult?: ConfirmationResult;
}

export interface AuthProvider {
  restoreSession(): Promise<AuthSession | null>;
  signInWithPhone(params: SignInParams): Promise<AuthSession>;
  signOut(token?: string): Promise<void>;
  requestPhoneOtp?(
    e164Phone: string,
    recaptchaContainerId?: string
  ): Promise<OtpChallengeHandle>;
  verifyPhoneOtp?(
    handle: OtpChallengeHandle,
    code: string,
    name: string
  ): Promise<AuthSession>;
  updateProfile(
    token: string,
    updates: Partial<
      Pick<User, "name" | "status" | "avatar" | "preferredLanguage">
    >
  ): Promise<User>;
  updatePhone(
    token: string,
    countryCode: string,
    rawPhone: string,
    countryIso?: string
  ): Promise<User>;
}

class SurAuthService implements AuthProvider {
  isOtpVerificationEnabled(): boolean {
    return REQUIRE_PHONE_OTP;
  }

  consumeLastForcedLogoutReason(): SessionInvalidationReason {
    return consumeForcedLogoutReason();
  }

  getPendingTwoStepUserId(): string | null {
    return getPendingTwoStepUid();
  }

  setPendingTwoStepUserId(uid: string | null): void {
    setPendingTwoStepUid(uid);
  }

  getInstantCachedSession(): AuthSession | null {
    const savedToken = getStoredToken();
    if (!savedToken) return null;
    const pendingUid = getPendingTwoStepUid();
    if (savedToken.startsWith("local_tok_")) {
      const restored = localStore.restoreSession(savedToken);
      if (restored && pendingUid === restored.user.id) return null;
      return restored;
    }
    const cachedUser = getCachedUser();
    if (!cachedUser || typeof cachedUser.id !== "string" || !cachedUser.id.trim()) {
      return null;
    }
    if (pendingUid && pendingUid === cachedUser.id.trim()) {
      return null;
    }
    const mergedPrefs = normalizePreferences(cachedUser.preferences);
    return {
      user: sanitizeAuthUser(cachedUser.id.trim(), cachedUser, mergedPrefs, cachedUser),
      token: savedToken,
      isNew: false,
    };
  }

  async restoreSession(): Promise<AuthSession | null> {
    testFirestoreConnection().catch(() => {});
    await initDeviceSessionIdentity().catch(() => {});
    const savedToken = getStoredToken();

    try {
      let firebaseUser = await waitForFirebaseAuthReady();
      if (!firebaseUser && savedToken && !savedToken.startsWith("local_tok_")) {
        const cached = getCachedUser();
        if (cached?.phone && getPendingTwoStepUid() !== cached.id) {
          try {
            const cred = await signInWithEmailAndPassword(
              firebaseAuth,
              phoneToInternalEmail(cached.phone),
              phoneToInternalSecret(cached.phone)
            );
            firebaseUser = cred.user;
          } catch {
            firebaseUser = firebaseAuth.currentUser;
          }
        }
      }
      if (firebaseUser) {
        if (getPendingTwoStepUid() === firebaseUser.uid) {
          setPendingTwoStepUid(null);
          setStoredToken(null);
          setCachedUser(null);
          try {
            await firebaseSignOut(firebaseAuth);
          } catch {
            // Ignore sign-out errors
          }
          return null;
        }
        const profileResult = await fetchUserProfileResult(firebaseUser.uid);
        let profile = profileResult.user;

        // If Firebase Auth is still signed in after an app update/cache reset and Firestore profile wasn't returned yet,
        // recover from cached user / device account / phone lookup rather than silently logging out or creating a duplicate user.
        if (!profile) {
          const cached = getCachedUser();
          const savedAcct = loadDeviceAccounts().find(
            (a) => a.id === firebaseUser.uid
          );
          const recoveredPhone =
            (typeof firebaseUser.phoneNumber === "string" &&
              firebaseUser.phoneNumber.trim()) ||
            recoverPhoneFromInternalEmail(firebaseUser.email) ||
            cached?.phone ||
            savedAcct?.phone ||
            "";
          const phoneMatch = recoveredPhone
            ? await findExistingProfileByPhone(recoveredPhone, firebaseUser.uid)
            : null;
          const matchingCached =
            cached?.id === firebaseUser.uid ? cached : null;
          const fallbackName = pickBestDisplayName(
            firebaseUser.displayName,
            matchingCached?.name,
            savedAcct?.name,
            recoveredPhone
          );
          const fallbackLang =
            matchingCached?.preferredLanguage ||
            savedAcct?.preferredLanguage ||
            "en";
          const fallbackBase: Partial<User> | null =
            matchingCached ||
            savedAcct ||
            phoneMatch ||
            (recoveredPhone
              ? {
                  id: firebaseUser.uid,
                  name: fallbackName,
                  phone: recoveredPhone,
                  countryCode: inferCountryCode(recoveredPhone),
                  preferredLanguage: fallbackLang,
                }
              : null);

          if (fallbackBase) {
            const mergedFallbackPrefs = normalizePreferences(
              cached?.id === firebaseUser.uid ? cached.preferences : null
            );
            profile = sanitizeAuthUser(
              firebaseUser.uid,
              fallbackBase,
              mergedFallbackPrefs,
              cached
            );
            // Only seed the Firestore document when Firestore confirmed it does not exist yet
            // (never overwrite an existing user profile on a transient offline/network blip).
            if (profileResult.notFoundConfirmed) {
              const sanitizedSeed = buildSanitizedProfileDoc(
                firebaseUser.uid,
                profile,
                {
                  name: profile.name,
                  phone: profile.phone,
                  countryCode: profile.countryCode,
                  avatar: profile.avatar,
                  status: profile.status,
                  preferredLanguage: profile.preferredLanguage,
                  online: true,
                  lastSeenAt: Date.now(),
                },
                profile.createdAt || Date.now()
              );
              setDoc(doc(firebaseDb, "users", firebaseUser.uid), sanitizedSeed, {
                merge: true,
              }).catch(() => {});
            }
          }
        }

        if (profile) {
          const now = Date.now();
          const invalidReason = getSessionInvalidationReason(profile.preferences);
          if (invalidReason) {
            // Another phone logged into this number while this phone was closed/offline
            setForcedLogoutReason(invalidReason);
            setStoredToken(null);
            setCachedUser(null);
            cleanupSessionResourcesOnLogout({ broadcastCallEnd: false, clearLocalNonce: true });
            await firebaseSignOut(firebaseAuth).catch(() => {});
            return null;
          }

          // Seamlessly preserve or migrate single-device session lock for the active owner
          const existingRemoteNonce = profile.preferences?.activeSessionNonce;
          const localNonce = getLocalSessionNonce();
          const resolvedNonce =
            localNonce || existingRemoteNonce || generateLoginSessionNonce();
          if (!localNonce) {
            setLocalSessionNonce(resolvedNonce);
          }

          const deviceId = getDeviceSessionId();
          const claimed =
            !existingRemoteNonce || !profile.preferences?.activeSessionDeviceId
              ? claimSingleActiveSession(
                  profile.preferences?.activeSessions,
                  profile.preferences?.revokedSessionIds,
                  resolvedNonce,
                  now
                )
              : {
                  activeSessions: upsertActiveSession(
                    profile.preferences?.activeSessions,
                    profile.preferences?.revokedSessionIds,
                    now,
                    resolvedNonce
                  ),
                  revokedSessionIds: profile.preferences?.revokedSessionIds || [],
                  activeSessionDeviceId:
                    profile.preferences?.activeSessionDeviceId || deviceId,
                  activeSessionNonce: existingRemoteNonce,
                  activeSessionStartedAt:
                    profile.preferences?.activeSessionStartedAt || now,
                };

          const nextPrefs: UserPreferences = {
            ...DEFAULT_PREFERENCES,
            ...(profile.preferences || {}),
            activeSessions: claimed.activeSessions,
            revokedSessionIds: claimed.revokedSessionIds,
            activeSessionDeviceId: claimed.activeSessionDeviceId,
            activeSessionNonce: claimed.activeSessionNonce,
            activeSessionStartedAt: claimed.activeSessionStartedAt,
          };

          updateDoc(doc(firebaseDb, "users", firebaseUser.uid), {
            online: true,
            lastSeenAt: now,
          }).catch(() => {});
          writePrivateSettingsSafe(firebaseUser.uid, nextPrefs, now, {
            merge: true,
          }).catch(() => {});

          const refreshed: User = {
            ...profile,
            online: true,
            lastSeenAt: now,
            preferences: nextPrefs,
          };
          const token = await firebaseUser
            .getIdToken()
            .catch(() => firebaseUser.uid);
          setStoredToken(token);
          setCachedUser(refreshed);
          saveDeviceAccount(refreshed);
          return { user: refreshed, token, isNew: false };
        }
      }
    } catch {
      const fbUser = firebaseAuth.currentUser;
      const cached = getCachedUser();
      if (fbUser && cached && cached.id === fbUser.uid) {
        const fallbackToken = savedToken || (await fbUser.getIdToken().catch(() => fbUser.uid));
        const normalizedUser = sanitizeAuthUser(
          fbUser.uid,
          cached,
          normalizePreferences(cached.preferences),
          cached
        );
        return { user: normalizedUser, token: fallbackToken, isNew: false };
      }
    }

    if (savedToken?.startsWith("local_tok_")) {
      const restored = localStore.restoreSession(savedToken);
      if (restored && getPendingTwoStepUid() === restored.user.id) {
        setPendingTwoStepUid(null);
        setStoredToken(null);
        localStore.signOut(savedToken);
        return null;
      }
      if (restored) return restored;
    }
    setStoredToken(null);
    return null;
  }

  /**
   * Connects the user to Firebase Auth + Firestore without sending SIM SMS OTP yet
   * (Phone SMS OTP will be enabled in the user's final step).
   */
  async signInWithPhone(params: SignInParams): Promise<AuthSession> {
    const cleanName = params.name.trim();
    if (!cleanName || cleanName.length > 60) {
      throw new Error("Please enter a valid display name.");
    }
    const cleanCode = params.countryCode.trim();
    if (!/^\+\d{1,4}$/.test(cleanCode)) {
      throw new Error("Please select a valid country code.");
    }
    const phoneCheck = validatePhoneForCountry(
      cleanCode,
      params.rawPhone,
      params.countryIso
    );
    if (!phoneCheck.valid) {
      throw new Error(
        formatCountryPhoneError(phoneCheck, params.preferredLanguage || "en")
      );
    }
    const { e164 } = phoneCheck;

    const email = phoneToInternalEmail(e164);
    const secret = phoneToInternalSecret(e164);

    // Cleanly close any prior different-phone session on this phone (1 phone = 1 active SUR account)
    const previousUser = firebaseAuth.currentUser;
    const previousUid = previousUser?.uid;
    const previousEmail = previousUser?.email;
    const alreadySignedInSamePhone = Boolean(
      previousUser &&
        previousEmail &&
        previousEmail.toLowerCase() === email.toLowerCase()
    );
    if (previousUid && previousEmail && !alreadySignedInSamePhone) {
      updateDoc(doc(firebaseDb, "users", previousUid), {
        online: false,
        lastSeenAt: Date.now(),
      }).catch(() => {});
      await firebaseSignOut(firebaseAuth).catch(() => {});
      setStoredToken(null);
      setCachedUser(null);
      setLocalSessionNonce(null);
    }

    let firebaseUser: FirebaseUser;
    try {
      if (alreadySignedInSamePhone && previousUser) {
        firebaseUser = previousUser;
      } else {
        try {
          const cred = await signInWithEmailAndPassword(
            firebaseAuth,
            email,
            secret
          );
          firebaseUser = cred.user;
        } catch (signInErr: unknown) {
          const code = (signInErr as { code?: string })?.code || "";
          if (
            code === "auth/user-not-found" ||
            code === "auth/invalid-credential" ||
            code === "auth/wrong-password"
          ) {
            try {
              const created = await createUserWithEmailAndPassword(
                firebaseAuth,
                email,
                secret
              );
              firebaseUser = created.user;
            } catch (createErr: unknown) {
              const createCode = (createErr as { code?: string })?.code || "";
              if (
                createCode === "auth/operation-not-allowed" ||
                createCode === "auth/admin-restricted-operation"
              ) {
                const cachedSame = getCachedUser();
                if (
                  previousUser &&
                  previousUser.isAnonymous &&
                  cachedSame?.id === previousUser.uid &&
                  cachedSame.phone === e164
                ) {
                  firebaseUser = previousUser;
                } else {
                  const anon = await signInAnonymously(firebaseAuth);
                  firebaseUser = anon.user;
                }
              } else {
                throw createErr;
              }
            }
          } else if (
            code === "auth/operation-not-allowed" ||
            code === "auth/admin-restricted-operation"
          ) {
            const cachedSame = getCachedUser();
            if (
              previousUser &&
              previousUser.isAnonymous &&
              cachedSame?.id === previousUser.uid &&
              cachedSame.phone === e164
            ) {
              firebaseUser = previousUser;
            } else {
              const anon = await signInAnonymously(firebaseAuth);
              firebaseUser = anon.user;
            }
          } else {
            throw signInErr;
          }
        }
      }
    } catch (err: unknown) {
      if (isNetworkFailure(err) || isTransientNetworkError(err)) {
        const cached = getCachedUser();
        if (
          firebaseAuth.currentUser &&
          cached &&
          cached.id === firebaseAuth.currentUser.uid &&
          cached.phone === e164
        ) {
          const token = await firebaseAuth.currentUser
            .getIdToken()
            .catch(() => firebaseAuth.currentUser!.uid);
          return { user: cached, token, isNew: false };
        }
        throw new Error(
          "No internet connection. Please connect to the internet to sign in to your SUR account."
        );
      }
      const code = (err as { code?: string })?.code || "";
      if (code === "auth/configuration-not-found") {
        throw new Error(
          "Firebase Authentication is not enabled yet. Open Firebase Console (sur-292c2) → Authentication → click 'Get started' and enable Email/Password."
        );
      }
      if (
        code === "auth/operation-not-allowed" ||
        code === "auth/admin-restricted-operation"
      ) {
        throw new Error(
          "Please enable Email/Password or Anonymous sign-in in Firebase Console (sur-292c2 → Authentication → Sign-in method)."
        );
      }
      throw err instanceof Error ? err : new Error("Sign-in failed.");
    }

    const uid = firebaseUser.uid;
    const now = Date.now();
    const userRef = doc(firebaseDb, "users", uid);

    let existingUser: User | null = null;
    try {
      existingUser = await fetchUserProfileWithSettings(uid);
    } catch (fetchErr: unknown) {
      if (isNetworkFailure(fetchErr) || isTransientNetworkError(fetchErr)) {
        const cached = getCachedUser();
        const savedAcct = loadDeviceAccounts().find(
          (a) => a.id === uid || a.phone === e164
        );
        if (cached && (cached.id === uid || cached.phone === e164)) {
          existingUser = {
            ...cached,
            id: uid,
          };
        } else if (savedAcct) {
          existingUser = sanitizeAuthUser(
            uid,
            savedAcct,
            { ...DEFAULT_PREFERENCES },
            null
          );
        } else {
          throw new Error(
            "Unable to load your profile due to a weak or offline network. Please try again."
          );
        }
      } else {
        existingUser = null;
      }
    }

    let recoveredPriorPhoneProfile: User | null = null;
    if (!existingUser) {
      recoveredPriorPhoneProfile = await findExistingProfileByPhone(e164, uid);
    }

    let isNew = false;
    let finalUser: User;

    await initDeviceSessionIdentity().catch(() => {});
    const deviceId = getDeviceSessionId();
    const sessionNonce = generateLoginSessionNonce();
    setLocalSessionNonce(sessionNonce);
    setForcedLogoutReason(null);

    const existingSource = existingUser || recoveredPriorPhoneProfile;
    const resolvedLoginName = !isGenericDisplayName(cleanName)
      ? cleanName.slice(0, 60)
      : pickBestDisplayName(
          existingSource?.name,
          firebaseUser.displayName,
          cleanName
        );

    if (existingUser) {
      const nextLang = normalizeProfileLanguage(
        params.preferredLanguage || existingUser.preferredLanguage
      );
      const singleClaim = claimSingleActiveSession(
        existingUser.preferences?.activeSessions,
        existingUser.preferences?.revokedSessionIds,
        sessionNonce,
        now
      );
      const existingVerifiedAt =
        existingUser.preferences?.authVerification?.phoneVerifiedAt;
      const mergedPrefs: UserPreferences = {
        ...DEFAULT_PREFERENCES,
        ...(existingUser.preferences || {}),
        activeSessions: singleClaim.activeSessions,
        revokedSessionIds: singleClaim.revokedSessionIds,
        activeSessionDeviceId: singleClaim.activeSessionDeviceId,
        activeSessionNonce: singleClaim.activeSessionNonce,
        activeSessionStartedAt: singleClaim.activeSessionStartedAt,
        authVerification: {
          mode: "direct_phone",
          otpVerified:
            existingUser.preferences?.authVerification?.otpVerified ?? false,
          verifiedPhone: e164,
          ...(typeof existingVerifiedAt === "number"
            ? { phoneVerifiedAt: existingVerifiedAt }
            : {}),
          verifiedDeviceId: deviceId,
          provider: "phone_direct",
        },
      };
      const updatePayload = {
        name: resolvedLoginName,
        phone: e164,
        countryCode: cleanCode,
        preferredLanguage: nextLang,
        online: true,
        lastSeenAt: now,
      };
      try {
        await updateDoc(userRef, updatePayload);
      } catch {
        const rawSnap = await getDoc(userRef).catch(() => null);
        const rawDocData = rawSnap?.exists()
          ? (rawSnap.data() as Record<string, unknown>)
          : existingUser;
        const sanitizedDoc = buildSanitizedProfileDoc(
          uid,
          rawDocData,
          updatePayload,
          existingUser.createdAt || now
        );
        try {
          await setDoc(userRef, sanitizedDoc);
        } catch (fallbackErr) {
          console.warn(
            "[SUR Auth] Legacy profile doc update skipped:",
            fallbackErr instanceof Error
              ? fallbackErr.message
              : String(fallbackErr)
          );
        }
      }
      try {
        await writePrivateSettingsSafe(uid, mergedPrefs, now, { merge: true });
      } catch (settingsErr) {
        console.warn(
          "[SUR Auth] Private settings sync warning:",
          settingsErr instanceof Error
            ? settingsErr.message
            : String(settingsErr)
        );
      }
      finalUser = {
        ...existingUser,
        ...updatePayload,
        id: uid,
        avatar:
          typeof existingUser.avatar === "string" &&
          existingUser.avatar.length <= 780000
            ? existingUser.avatar
            : "",
        status:
          (typeof existingUser.status === "string"
            ? existingUser.status.trim().slice(0, 120)
            : "") || "Available on SUR",
        preferences: mergedPrefs,
      };
    } else {
      isNew = !recoveredPriorPhoneProfile;
      const singleClaim = claimSingleActiveSession([], [], sessionNonce, now);
      const initialPrefs: UserPreferences = {
        ...DEFAULT_PREFERENCES,
        ...(recoveredPriorPhoneProfile?.preferences || {}),
        activeSessions: singleClaim.activeSessions,
        revokedSessionIds: singleClaim.revokedSessionIds,
        activeSessionDeviceId: singleClaim.activeSessionDeviceId,
        activeSessionNonce: singleClaim.activeSessionNonce,
        activeSessionStartedAt: singleClaim.activeSessionStartedAt,
        authVerification: {
          mode: "direct_phone",
          otpVerified: false,
          verifiedPhone: e164,
          verifiedDeviceId: deviceId,
          provider: "phone_direct",
        },
      };
      const profileDoc = {
        id: uid,
        name: resolvedLoginName,
        phone: e164,
        countryCode: cleanCode,
        avatar:
          typeof recoveredPriorPhoneProfile?.avatar === "string" &&
          recoveredPriorPhoneProfile.avatar.length <= 780000
            ? recoveredPriorPhoneProfile.avatar
            : "",
        status:
          (typeof recoveredPriorPhoneProfile?.status === "string"
            ? recoveredPriorPhoneProfile.status.trim().slice(0, 120)
            : "") || "Available on SUR",
        preferredLanguage: normalizeProfileLanguage(
          params.preferredLanguage || recoveredPriorPhoneProfile?.preferredLanguage
        ),
        online: true,
        createdAt:
          typeof recoveredPriorPhoneProfile?.createdAt === "number" &&
          recoveredPriorPhoneProfile.createdAt > 0
            ? recoveredPriorPhoneProfile.createdAt
            : now,
        lastSeenAt: now,
      };
      try {
        await setDoc(userRef, profileDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      }
      try {
        await writePrivateSettingsSafe(uid, initialPrefs, now);
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `users/${uid}/private/settings`
        );
      }
      finalUser = {
        ...profileDoc,
        preferences: initialPrefs,
      };
    }

    if (
      finalUser.name &&
      !isGenericDisplayName(finalUser.name) &&
      firebaseUser.displayName !== finalUser.name
    ) {
      firebaseUpdateProfile(firebaseUser, { displayName: finalUser.name }).catch(
        () => {}
      );
    }

    const token = await firebaseUser.getIdToken().catch(() => uid);
    setStoredToken(token);
    setCachedUser(finalUser);
    saveDeviceAccount(finalUser);

    return {
      user: finalUser,
      token,
      isNew,
    };
  }

  /**
   * Prepared hook for future SIM SMS OTP verification via Firebase Phone Auth.
   * Activated automatically whenever VITE_SUR_REQUIRE_OTP=true.
   */
  async requestPhoneOtp(
    e164Phone: string,
    recaptchaContainerId = "sur-recaptcha-container"
  ): Promise<OtpChallengeHandle> {
    if (!isValidE164(e164Phone)) {
      throw new Error("Please enter a valid phone number.");
    }
    const verifier = new RecaptchaVerifier(firebaseAuth, recaptchaContainerId, {
      size: "invisible",
    });
    const confirmationResult = await signInWithPhoneNumber(
      firebaseAuth,
      e164Phone,
      verifier
    );
    return {
      verificationId: confirmationResult.verificationId,
      e164Phone,
      confirmationResult,
    };
  }

  /**
   * Verifies SMS OTP code and strictly binds account ownership & single-device session access
   * exclusively to the verified phone number (regardless of device hardware).
   */
  async verifyPhoneOtp(
    handle: OtpChallengeHandle,
    code: string,
    name: string,
    preferredLanguage: LanguageCode = "en"
  ): Promise<AuthSession> {
    if (!handle.confirmationResult) {
      throw new Error("OTP verification session is missing.");
    }
    const cleanCode = code.trim();
    if (!/^\d{4,8}$/.test(cleanCode)) {
      throw new Error("Please enter a valid OTP verification code.");
    }
    await initDeviceSessionIdentity().catch(() => {});
    const cred = await handle.confirmationResult.confirm(cleanCode);
    const verifiedPhone = (cred.user.phoneNumber || "").trim();
    if (!verifiedPhone || verifiedPhone !== handle.e164Phone) {
      await firebaseSignOut(firebaseAuth).catch(() => {});
      throw new Error("OTP phone verification mismatch. Access denied.");
    }

    const uid = cred.user.uid;
    const now = Date.now();
    const existing = await fetchUserProfileWithSettings(uid);
    const deviceId = getDeviceSessionId();
    const sessionNonce = generateLoginSessionNonce();
    setLocalSessionNonce(sessionNonce);
    setForcedLogoutReason(null);

    // Strictly claim single active session so only this OTP-verified device has access
    const singleClaim = claimSingleActiveSession(
      existing?.preferences?.activeSessions,
      existing?.preferences?.revokedSessionIds,
      sessionNonce,
      now
    );

    const authVerification = {
      mode: "otp_sms" as const,
      otpVerified: true,
      verifiedPhone,
      phoneVerifiedAt: now,
      verifiedDeviceId: deviceId,
      provider: "firebase_phone_otp" as const,
    };

    const user: User = existing
      ? {
          ...existing,
          name: name.trim().slice(0, 60) || existing.name,
          phone: verifiedPhone,
          countryCode: inferCountryCode(verifiedPhone),
          preferredLanguage: preferredLanguage || existing.preferredLanguage,
          online: true,
          lastSeenAt: now,
          preferences: {
            ...DEFAULT_PREFERENCES,
            ...(existing.preferences || {}),
            activeSessions: singleClaim.activeSessions,
            revokedSessionIds: singleClaim.revokedSessionIds,
            activeSessionDeviceId: singleClaim.activeSessionDeviceId,
            activeSessionNonce: singleClaim.activeSessionNonce,
            activeSessionStartedAt: singleClaim.activeSessionStartedAt,
            authVerification,
          },
        }
      : {
          id: uid,
          name: name.trim().slice(0, 60) || "SUR User",
          phone: verifiedPhone,
          countryCode: inferCountryCode(verifiedPhone),
          avatar: "",
          status: "Available on SUR",
          preferredLanguage,
          online: true,
          createdAt: now,
          lastSeenAt: now,
          preferences: {
            ...DEFAULT_PREFERENCES,
            activeSessions: singleClaim.activeSessions,
            revokedSessionIds: singleClaim.revokedSessionIds,
            activeSessionDeviceId: singleClaim.activeSessionDeviceId,
            activeSessionNonce: singleClaim.activeSessionNonce,
            activeSessionStartedAt: singleClaim.activeSessionStartedAt,
            authVerification,
          },
        };

    if (!existing) {
      await setDoc(doc(firebaseDb, "users", uid), {
        id: user.id,
        name: user.name,
        phone: user.phone,
        countryCode: user.countryCode,
        avatar: user.avatar,
        status: user.status,
        preferredLanguage: user.preferredLanguage,
        online: true,
        createdAt: user.createdAt,
        lastSeenAt: user.lastSeenAt,
      });
      await writePrivateSettingsSafe(uid, user.preferences || DEFAULT_PREFERENCES, now);
    } else {
      await updateDoc(doc(firebaseDb, "users", uid), {
        name: user.name,
        phone: verifiedPhone,
        countryCode: user.countryCode,
        preferredLanguage: normalizeProfileLanguage(user.preferredLanguage),
        online: true,
        lastSeenAt: now,
      }).catch(async () => {
        await setDoc(
          doc(firebaseDb, "users", uid),
          buildSanitizedProfileDoc(
            uid,
            existing,
            {
              name: user.name,
              phone: verifiedPhone,
              countryCode: user.countryCode,
              preferredLanguage: normalizeProfileLanguage(user.preferredLanguage),
              online: true,
              lastSeenAt: now,
            },
            now
          )
        ).catch(() => {});
      });
      await writePrivateSettingsSafe(
        uid,
        user.preferences || DEFAULT_PREFERENCES,
        now,
        { merge: true }
      ).catch(() => {});
    }

    const token = await cred.user.getIdToken().catch(() => uid);
    setStoredToken(token);
    setCachedUser(user);
    saveDeviceAccount(user);
    return { user, token, isNew: !existing };
  }

  async signOut(token?: string): Promise<void> {
    const localNonceBeforeSignOut = getLocalSessionNonce();
    setPendingTwoStepUid(null);
    setStoredToken(null);
    setCachedUser(null);
    cleanupSessionResourcesOnLogout({ broadcastCallEnd: true, clearLocalNonce: true });

    if (token?.startsWith("local_tok_")) {
      localStore.signOut(token);
      return;
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (uid) {
      try {
        const current = await fetchUserProfileWithSettings(uid);
        if (current?.preferences) {
          const deviceId = getDeviceSessionId();
          const ownsActiveLock =
            (!current.preferences.activeSessionDeviceId ||
              current.preferences.activeSessionDeviceId === deviceId) &&
            (!current.preferences.activeSessionNonce ||
              !localNonceBeforeSignOut ||
              current.preferences.activeSessionNonce === localNonceBeforeSignOut);

          // Only clear session lock & online flag if this device is still the active owner
          // (never clobber a newer phone that already displaced this device!)
          if (ownsActiveLock) {
            const filtered = (current.preferences.activeSessions || []).filter(
              (s) => s.id !== deviceId
            );
            await writePrivateSettingsSafe(
              uid,
              {
                ...current.preferences,
                activeSessions: filtered,
                activeSessionDeviceId: "",
                activeSessionNonce: "",
                fcmToken: "",
              },
              Date.now(),
              { merge: true }
            ).catch(() => {});
            await updateDoc(doc(firebaseDb, "users", uid), {
              online: false,
              lastSeenAt: Date.now(),
            }).catch(() => {});
          }
        }
      } catch {
        // Best-effort session cleanup
      }
    }
    await firebaseSignOut(firebaseAuth).catch(() => {});
  }

  private async deleteCollectionDocsInBatches(
    colRef: CollectionReference<DocumentData>,
    filterFn?: (data: DocumentData) => boolean
  ): Promise<void> {
    while (true) {
      const snap = await getDocs(query(colRef, limit(350)));
      if (snap.empty) break;
      const targets = filterFn
        ? snap.docs.filter((d) => filterFn(d.data()))
        : snap.docs;
      if (targets.length === 0) break;

      const batch = writeBatch(firebaseDb);
      for (const d of targets) {
        const data = d.data() as { mediaStoragePath?: string };
        if (typeof data.mediaStoragePath === "string" && data.mediaStoragePath) {
          void deleteStorageObjectSafe(data.mediaStoragePath);
        }
        batch.delete(d.ref);
      }
      await batch.commit();
      if (targets.length < 350 || snap.size < 350) break;
    }
  }

  private async wipeLocalAccountData(
    uid: string,
    phone?: string,
    token?: string
  ): Promise<void> {
    setPendingTwoStepUid(null);
    setStoredToken(null);
    setCachedUser(null);
    setForcedLogoutReason(null);
    cleanupSessionResourcesOnLogout({ broadcastCallEnd: true, clearLocalNonce: true });

    if (uid) {
      clearLocalAppLock(uid);
      clearLocalHiddenLock(uid);
    }

    try {
      const filteredAccounts = loadDeviceAccounts().filter(
        (a) => a.id !== uid && (!phone || a.phone !== phone)
      );
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(DEVICE_ACCOUNTS_KEY, JSON.stringify(filteredAccounts));
        if (uid) {
          localStorage.removeItem(`sur_contacts_cache_v1_${uid}`);
        }
        const removableKeys = [
          "sur_user_reports_v1",
          "sur_status_views_v1",
          "sur_voice_transcripts_v1",
          "sur_custom_wallpaper_meta_v1",
          "sur_custom_wallpaper_data_v1",
          "sur_group_photos_v1",
        ];
        for (const k of removableKeys) {
          localStorage.removeItem(k);
        }
        const prefixKeys: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          if (
            k.startsWith("sur_custom_wallpaper_") ||
            k.startsWith("sur_reaction_")
          ) {
            prefixKeys.push(k);
          }
        }
        for (const k of prefixKeys) {
          localStorage.removeItem(k);
        }
      }
    } catch {
      // Ignore storage cleanup restrictions
    }

    localStore.deleteAccount(token || uid, phone);
    await clearAllPeerCustomWallpapers().catch(() => {});
    await clearSurCache().catch(() => {});
  }

  async deleteAccount(
    token: string,
    fallbackUser?: Pick<User, "id" | "phone">
  ): Promise<void> {
    if (token?.startsWith("local_tok_")) {
      await this.wipeLocalAccountData(
        fallbackUser?.id || "",
        fallbackUser?.phone || "",
        token
      );
      return;
    }

    const firebaseUser =
      firebaseAuth.currentUser || (await waitForFirebaseAuthReady());
    const uid = firebaseUser?.uid || fallbackUser?.id || "";
    if (!uid) {
      throw new Error("Authentication required.");
    }

    const resolvedPhone =
      (typeof firebaseUser?.phoneNumber === "string" &&
        firebaseUser.phoneNumber.trim()) ||
      recoverPhoneFromInternalEmail(firebaseUser?.email) ||
      fallbackUser?.phone ||
      getCachedUser()?.phone ||
      "";

    // 1. Delete user's conversations & messages (or leave & scrub messages in multi-user groups)
    try {
      const convSnap = await getDocs(
        query(
          collection(firebaseDb, "conversations"),
          where("participantIds", "array-contains", uid)
        )
      );
      for (const convDoc of convSnap.docs) {
        const convData = convDoc.data() as {
          isGroup?: boolean;
          participantIds?: string[];
        };
        const participants = Array.isArray(convData.participantIds)
          ? convData.participantIds
          : [];
        const remaining = participants.filter((id) => id !== uid);
        const msgsRef = collection(
          firebaseDb,
          "conversations",
          convDoc.id,
          "messages"
        );

        if (!convData.isGroup || remaining.length === 0) {
          await this.deleteCollectionDocsInBatches(msgsRef).catch(() => {});
          await deleteDoc(convDoc.ref).catch(() => {});
        } else {
          await this.deleteCollectionDocsInBatches(
            msgsRef,
            (d) => d.senderId === uid
          ).catch(() => {});
          await updateDoc(convDoc.ref, {
            participantIds: remaining,
            updatedAt: Date.now(),
          }).catch(() => {});
          await updateDoc(doc(firebaseDb, "groups", convDoc.id), {
            memberIds: remaining,
          }).catch(() => {});
        }
      }
    } catch {
      // Continue deleting remaining user resources even if one query fails
    }

    // Remove membership from any remaining groups
    try {
      const grpSnap = await getDocs(
        query(
          collection(firebaseDb, "groups"),
          where("memberIds", "array-contains", uid)
        )
      );
      for (const grpDoc of grpSnap.docs) {
        const grpData = grpDoc.data() as { memberIds?: string[] };
        const remaining = (grpData.memberIds || []).filter((id) => id !== uid);
        if (remaining.length >= 1) {
          await updateDoc(grpDoc.ref, { memberIds: remaining }).catch(() => {});
        }
      }
    } catch {
      // Ignore group cleanup failure
    }

    // 2. Delete user's statuses
    try {
      const statusSnap = await getDocs(
        query(collection(firebaseDb, "statuses"), where("userId", "==", uid))
      );
      if (!statusSnap.empty) {
        const batch = writeBatch(firebaseDb);
        for (const d of statusSnap.docs) {
          const data = d.data() as { mediaStoragePath?: string };
          if (typeof data.mediaStoragePath === "string" && data.mediaStoragePath) {
            void deleteStorageObjectSafe(data.mediaStoragePath);
          }
          batch.delete(d.ref);
        }
        await batch.commit().catch(() => {});
      }
    } catch {
      // Ignore status query failure
    }

    // 3. Delete user's WebRTC call logs & ICE candidates
    try {
      const [callerSnap, calleeSnap] = await Promise.allSettled([
        getDocs(query(collection(firebaseDb, "calls"), where("callerId", "==", uid))),
        getDocs(query(collection(firebaseDb, "calls"), where("calleeId", "==", uid))),
      ]);
      const callRefs = new Map<string, ReturnType<typeof doc>>();
      if (callerSnap.status === "fulfilled") {
        for (const d of callerSnap.value.docs) callRefs.set(d.id, d.ref);
      }
      if (calleeSnap.status === "fulfilled") {
        for (const d of calleeSnap.value.docs) callRefs.set(d.id, d.ref);
      }
      for (const [callId, callRef] of callRefs.entries()) {
        await this.deleteCollectionDocsInBatches(
          collection(firebaseDb, "calls", callId, "callerCandidates")
        ).catch(() => {});
        await this.deleteCollectionDocsInBatches(
          collection(firebaseDb, "calls", callId, "calleeCandidates")
        ).catch(() => {});
        await deleteDoc(callRef).catch(() => {});
      }
    } catch {
      // Ignore call logs cleanup failure
    }

    // 4. Delete user subcollections (contacts, blocked, private settings)
    await Promise.allSettled([
      this.deleteCollectionDocsInBatches(collection(firebaseDb, "users", uid, "contacts")),
      this.deleteCollectionDocsInBatches(collection(firebaseDb, "users", uid, "blocked")),
      this.deleteCollectionDocsInBatches(collection(firebaseDb, "users", uid, "private")),
    ]);

    // 5. Delete public user profile document (or scrub PII & phone if live rules still forbid delete)
    const userRef = doc(firebaseDb, "users", uid);
    try {
      await deleteDoc(userRef);
    } catch {
      await updateDoc(userRef, {
        name: "Deleted User",
        phone: "+0000",
        countryCode: "+1",
        avatar: "",
        status: "Account deleted",
        online: false,
        lastSeenAt: Date.now(),
      }).catch(() => {});
    }

    // 6. Delete Firebase Authentication user so the same phone can re-register fresh
    if (firebaseUser) {
      try {
        await deleteUser(firebaseUser);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || "";
        if (
          code === "auth/requires-recent-login" &&
          firebaseUser.email &&
          resolvedPhone
        ) {
          const cred = EmailAuthProvider.credential(
            firebaseUser.email,
            phoneToInternalSecret(resolvedPhone)
          );
          await reauthenticateWithCredential(firebaseUser, cred);
          await deleteUser(firebaseUser);
        } else if (code !== "auth/user-not-found") {
          throw new Error(
            formatUserFriendlyWriteError(err, "Failed to delete account.")
          );
        }
      }
    }

    // 7. Wipe local device state, caches, and sign out cleanly
    await this.wipeLocalAccountData(uid, resolvedPhone, token);
    await firebaseSignOut(firebaseAuth).catch(() => {});
  }

  async updateProfile(
    token: string,
    updates: Partial<
      Pick<User, "name" | "status" | "avatar" | "preferredLanguage">
    >
  ): Promise<User> {
    if (token.startsWith("local_tok_")) {
      return localStore.updateProfile(token, updates);
    }
    const readyUser =
      firebaseAuth.currentUser || (await waitForFirebaseAuthReady());
    const uid = readyUser?.uid;
    if (!uid) throw new Error("Authentication required.");

    const now = Date.now();
    const cleanUpdates: Record<string, unknown> = {
      lastSeenAt: now,
    };
    if (typeof updates.name === "string" && updates.name.trim()) {
      cleanUpdates.name = updates.name.trim().slice(0, 60);
    }
    if (typeof updates.status === "string") {
      cleanUpdates.status =
        updates.status.trim().slice(0, 120) || "Available on SUR";
    }
    if (updates.preferredLanguage) {
      cleanUpdates.preferredLanguage = normalizeProfileLanguage(
        updates.preferredLanguage
      );
    }
    if (typeof updates.avatar === "string") {
      if (updates.avatar.startsWith("data:")) {
        const mimeMatch = /^data:([^;,]+);/i.exec(updates.avatar);
        const detectedMime = mimeMatch?.[1] || "image/jpeg";
        const ext = detectedMime.includes("png")
          ? "png"
          : detectedMime.includes("webp")
            ? "webp"
            : "jpg";
        const storagePath = `avatars/${uid}/avatar_${now}.${ext}`;
        let resolvedAvatar = await uploadBase64ToStorage(
          storagePath,
          updates.avatar,
          detectedMime
        );
        if (resolvedAvatar.startsWith("data:") && resolvedAvatar.length > 150000) {
          resolvedAvatar = await compactInlineAvatarDataUrl(
            resolvedAvatar,
            150000
          );
        }
        cleanUpdates.avatar = resolvedAvatar;
      } else {
        cleanUpdates.avatar = updates.avatar.slice(0, 780000);
      }
    }

    const userRef = doc(firebaseDb, "users", uid);
    try {
      await updateDoc(userRef, cleanUpdates);
    } catch (err) {
      const rawSnap = await getDoc(userRef).catch(() => null);
      const rawData = rawSnap?.exists()
        ? (rawSnap.data() as Record<string, unknown>)
        : null;
      const cached = getCachedUser();
      const savedAcct = loadDeviceAccounts().find((a) => a.id === uid) || null;
      const fbUser = readyUser;

      const recoveredPhone =
        (typeof rawData?.phone === "string" && rawData.phone.trim()) ||
        (cached?.id === uid && cached.phone) ||
        savedAcct?.phone ||
        fbUser?.phoneNumber ||
        recoverPhoneFromInternalEmail(fbUser?.email) ||
        "";
      const recoveredCountryCode =
        (typeof rawData?.countryCode === "string" &&
          rawData.countryCode.trim().length >= 2 &&
          rawData.countryCode.trim()) ||
        (cached?.id === uid && cached.countryCode) ||
        savedAcct?.countryCode ||
        (recoveredPhone ? inferCountryCode(recoveredPhone) : "+1");

      const baseForHeal: Record<string, unknown> = {
        ...(rawData || {}),
        name: pickBestDisplayName(
          rawData?.name,
          cached?.id === uid ? cached.name : undefined,
          savedAcct?.name,
          fbUser?.displayName,
          recoveredPhone
        ),
        phone: recoveredPhone,
        countryCode: recoveredCountryCode,
        avatar:
          typeof rawData?.avatar === "string"
            ? rawData.avatar
            : cached?.id === uid
              ? cached.avatar
              : savedAcct?.avatar || "",
        status:
          (typeof rawData?.status === "string" && rawData.status.trim()) ||
          (cached?.id === uid ? cached.status : undefined) ||
          savedAcct?.status ||
          "Available on SUR",
        preferredLanguage:
          (typeof rawData?.preferredLanguage === "string" &&
            rawData.preferredLanguage) ||
          (cached?.id === uid ? cached.preferredLanguage : undefined) ||
          savedAcct?.preferredLanguage ||
          "en",
        createdAt:
          typeof rawData?.createdAt === "number" &&
          Number.isFinite(rawData.createdAt)
            ? rawData.createdAt
            : cached?.id === uid &&
                typeof cached.createdAt === "number" &&
                Number.isFinite(cached.createdAt)
              ? cached.createdAt
              : savedAcct?.createdAt || now,
      };

      const sanitizedDoc = buildSanitizedProfileDoc(
        uid,
        baseForHeal,
        {
          name:
            typeof cleanUpdates.name === "string"
              ? cleanUpdates.name
              : undefined,
          status:
            typeof cleanUpdates.status === "string"
              ? cleanUpdates.status
              : undefined,
          avatar:
            typeof cleanUpdates.avatar === "string"
              ? cleanUpdates.avatar
              : undefined,
          preferredLanguage: cleanUpdates.preferredLanguage as
            | LanguageCode
            | undefined,
          lastSeenAt: now,
        },
        now
      );

      try {
        await setDoc(userRef, sanitizedDoc);
      } catch (fallbackErr) {
        console.error(
          "Firestore profile update error:",
          err,
          "fallback:",
          fallbackErr
        );
        throw new Error(
          formatUserFriendlyWriteError(
            fallbackErr,
            formatUserFriendlyWriteError(err, "Failed to update profile.")
          )
        );
      }
    }

    if (
      typeof cleanUpdates.name === "string" &&
      !isGenericDisplayName(cleanUpdates.name) &&
      readyUser &&
      readyUser.displayName !== cleanUpdates.name
    ) {
      firebaseUpdateProfile(readyUser, { displayName: cleanUpdates.name }).catch(
        () => {}
      );
    }

    let updated: User | null = null;
    try {
      updated = await fetchUserProfileWithSettings(uid);
    } catch {
      updated = null;
    }
    if (!updated) {
      const prev = getCachedUser();
      if (prev && prev.id === uid) {
        updated = {
          ...prev,
          ...(typeof cleanUpdates.name === "string"
            ? { name: cleanUpdates.name }
            : {}),
          ...(typeof cleanUpdates.status === "string"
            ? { status: cleanUpdates.status }
            : {}),
          ...(typeof cleanUpdates.avatar === "string"
            ? { avatar: cleanUpdates.avatar }
            : {}),
          ...(cleanUpdates.preferredLanguage
            ? {
                preferredLanguage:
                  cleanUpdates.preferredLanguage as LanguageCode,
              }
            : {}),
          lastSeenAt: now,
        };
      }
    }
    if (!updated) throw new Error("Failed to reload updated profile.");
    setCachedUser(updated);
    saveDeviceAccount(updated);
    return updated;
  }

  async updatePhone(
    token: string,
    countryCode: string,
    rawPhone: string,
    countryIso?: string
  ): Promise<User> {
    if (token.startsWith("local_tok_")) {
      return localStore.updatePhone(token, countryCode, rawPhone, countryIso);
    }
    const readyUser =
      firebaseAuth.currentUser || (await waitForFirebaseAuthReady());
    const uid = readyUser?.uid;
    if (!uid) throw new Error("Authentication required.");

    const cachedPrev = getCachedUser();
    const phoneCheck = validatePhoneForCountry(
      countryCode.trim(),
      rawPhone,
      countryIso
    );
    if (!phoneCheck.valid) {
      throw new Error(
        formatCountryPhoneError(
          phoneCheck,
          cachedPrev?.preferredLanguage || "en"
        )
      );
    }
    const { e164 } = phoneCheck;

    try {
      const existingQ = query(
        collection(firebaseDb, "users"),
        where("phone", "==", e164),
        limit(2)
      );
      const snap = await getDocs(existingQ);
      const clash = snap.docs.find((d) => d.id !== uid);
      if (clash) {
        throw new Error(
          "This phone number is already registered with another SUR account."
        );
      }
      try {
        await updateDoc(doc(firebaseDb, "users", uid), {
          countryCode: countryCode.trim(),
          phone: e164,
          lastSeenAt: Date.now(),
        });
      } catch {
        const current = await fetchUserProfileWithSettings(uid);
        const now = Date.now();
        await setDoc(
          doc(firebaseDb, "users", uid),
          buildSanitizedProfileDoc(
            uid,
            current || cachedPrev,
            {
              countryCode: countryCode.trim(),
              phone: e164,
              lastSeenAt: now,
            },
            now
          )
        );
      }
    } catch (err) {
      if (
        err instanceof Error &&
        err.message.includes("already registered")
      ) {
        throw err;
      }
      console.error("Firestore phone update error:", err);
      throw new Error(
        formatUserFriendlyWriteError(err, "Failed to update phone number.")
      );
    }

    const updated = await fetchUserProfileWithSettings(uid);
    if (!updated) throw new Error("Failed to update phone number.");
    setCachedUser(updated);
    saveDeviceAccount(updated);
    return updated;
  }

  async updatePreferences(
    token: string,
    updates: Partial<NonNullable<User["preferences"]>>
  ): Promise<User> {
    if (token.startsWith("local_tok_")) {
      return localStore.updatePreferences(token, updates);
    }
    const readyUser =
      firebaseAuth.currentUser || (await waitForFirebaseAuthReady());
    const uid = readyUser?.uid;
    if (!uid) throw new Error("Authentication required.");

    const current = await fetchUserProfileWithSettings(uid);
    const mergedPrefs: UserPreferences = normalizePreferences({
      ...(current?.preferences || {}),
      ...updates,
    });

    try {
      await writePrivateSettingsSafe(uid, mergedPrefs, Date.now(), {
        merge: true,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${uid}/private/settings`
      );
    }

    // Mirror public privacy settings & saved contact allowlist onto users/{uid}
    // so other users can enforce Last Seen, Profile Photo, and Who Can Call Me.
    const privacyChanged =
      updates.lastSeenVisibility !== undefined ||
      updates.profilePhotoVisibility !== undefined ||
      updates.whoCanCallMe !== undefined;
    if (privacyChanged) {
      try {
        const publicPatch: {
          lastSeenVisibility: PrivacyAudience;
          profilePhotoVisibility: PrivacyAudience;
          whoCanCallMe: PrivacyAudience;
          privacyContactIds?: string[];
        } = {
          lastSeenVisibility: normalizePrivacyAudience(mergedPrefs.lastSeenVisibility),
          profilePhotoVisibility: normalizePrivacyAudience(
            mergedPrefs.profilePhotoVisibility
          ),
          whoCanCallMe: normalizePrivacyAudience(mergedPrefs.whoCanCallMe),
        };
        try {
          const contactsSnap = await getDocs(
            collection(firebaseDb, "users", uid, "contacts")
          );
          publicPatch.privacyContactIds = contactsSnap.docs
            .map((d) => d.id)
            .filter((id) => id && !id.startsWith("grp_"))
            .slice(0, 500);
        } catch {
          // Keep existing privacyContactIds if contact subcollection fetch fails
        }
        await updateDoc(doc(firebaseDb, "users", uid), publicPatch);
      } catch (mirrorErr) {
        console.warn("Could not mirror privacy settings to public profile:", mirrorErr);
      }
    }

    const updated = await fetchUserProfileWithSettings(uid);
    if (!updated) throw new Error("Failed to save preferences.");
    setCachedUser(updated);
    return updated;
  }

  async hasTwoStepPin(token: string): Promise<boolean> {
    if (token.startsWith("local_tok_")) {
      return localStore.hasTwoStepPin(token);
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return false;
    try {
      const settingsRef = doc(firebaseDb, "users", uid, "private", "settings");
      const snap = await getDoc(settingsRef);
      if (!snap.exists()) return false;
      const data = snap.data() as {
        twoStepPin?: string;
        preferences?: { twoStepEnabled?: boolean };
      };
      return Boolean(
        data.preferences?.twoStepEnabled &&
          typeof data.twoStepPin === "string" &&
          data.twoStepPin.trim().length >= 4
      );
    } catch {
      return false;
    }
  }

  async verifyTwoStepPin(token: string, pin: string): Promise<boolean> {
    if (token.startsWith("local_tok_")) {
      return localStore.verifyTwoStepPin(token, pin);
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) throw new Error("Authentication required.");
    const settingsRef = doc(firebaseDb, "users", uid, "private", "settings");
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) return true;
    const data = snap.data() as { twoStepPin?: string };
    if (!data.twoStepPin) return true;
    const trimmed = pin.trim();
    if (!trimmed) return false;
    return data.twoStepPin === trimmed;
  }

  async updateSecurityPin(
    token: string,
    twoStepEnabled: boolean,
    pin?: string,
    currentPin?: string
  ): Promise<User> {
    if (token.startsWith("local_tok_")) {
      return localStore.updateSecurityPin(token, twoStepEnabled, pin, currentPin);
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) throw new Error("Authentication required.");

    const settingsRef = doc(firebaseDb, "users", uid, "private", "settings");
    let existingPin = "";
    let currentPrefs = { ...DEFAULT_PREFERENCES };
    try {
      const snap = await getDoc(settingsRef);
      if (snap.exists()) {
        const data = snap.data() as {
          twoStepPin?: string;
          preferences?: Partial<UserPreferences>;
        };
        existingPin = data.twoStepPin || "";
        currentPrefs = normalizePreferences(data.preferences);
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.GET,
        `users/${uid}/private/settings`
      );
    }

    if (currentPrefs.twoStepEnabled && existingPin && typeof currentPin === "string") {
      if (currentPin.trim() !== existingPin) {
        throw new Error("Current PIN does not match.");
      }
    }

    if (twoStepEnabled) {
      if (pin && !/^\d{4,6}$/.test(pin.trim())) {
        throw new Error("PIN must be 4 to 6 digits.");
      }
      if (!pin && !existingPin) {
        throw new Error("Please enter a 4 to 6 digit PIN.");
      }
    }

    const nextPrefs: UserPreferences = {
      ...currentPrefs,
      twoStepEnabled,
    };

    let nextPin: string | undefined;
    if (pin) {
      nextPin = pin.trim();
    } else if (twoStepEnabled && existingPin) {
      nextPin = existingPin;
    } else if (!twoStepEnabled) {
      nextPin = "";
    }

    try {
      await writePrivateSettingsSafe(uid, nextPrefs, Date.now(), {
        merge: true,
        twoStepPin: nextPin,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${uid}/private/settings`
      );
    }

    const updated = await fetchUserProfileWithSettings(uid);
    if (!updated) throw new Error("Failed to update Two-Step Verification.");
    setCachedUser(updated);
    return updated;
  }

  private lastSessionTouchAt = 0;

  async touchActiveSession(token: string, force = false): Promise<User | null> {
    const now = Date.now();
    if (!force && now - this.lastSessionTouchAt < 90_000) {
      return null;
    }
    this.lastSessionTouchAt = now;
    await initDeviceSessionIdentity().catch(() => {});

    if (token.startsWith("local_tok_")) {
      return localStore.touchActiveSession(token);
    }

    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return null;
    try {
      const current = await fetchUserProfileWithSettings(uid);
      if (!current) return null;
      if (isCurrentSessionRevoked(current.preferences)) {
        return null;
      }
      const revoked = current.preferences?.revokedSessionIds || [];
      const nextSessions = upsertActiveSession(
        current.preferences?.activeSessions,
        revoked,
        now
      );
      return await this.updatePreferences(token, {
        activeSessions: nextSessions,
      });
    } catch {
      return null;
    }
  }

  subscribeToSessionUpdates(
    userId: string,
    token: string,
    callbacks: {
      onPreferencesUpdated: (prefs: UserPreferences) => void;
      onSessionRevoked: (reason: Exclude<SessionInvalidationReason, null>) => void;
    }
  ): () => void {
    let revokedTriggered = false;
    const triggerRevokedOnce = (reason: Exclude<SessionInvalidationReason, null>) => {
      if (revokedTriggered) return;
      revokedTriggered = true;
      setStoredToken(null);
      setCachedUser(null);
      cleanupSessionResourcesOnLogout({ broadcastCallEnd: true, clearLocalNonce: true });
      if (!token.startsWith("local_tok_")) {
        firebaseSignOut(firebaseAuth).catch(() => {});
      }
      callbacks.onSessionRevoked(reason);
    };

    if (token.startsWith("local_tok_")) {
      const checkLocal = () => {
        const currentUser = localStore.getSessionUser(token);
        if (!currentUser) {
          triggerRevokedOnce("signed_in_elsewhere");
          return;
        }
        const invalidReason = getSessionInvalidationReason(currentUser.preferences);
        if (invalidReason) {
          triggerRevokedOnce(invalidReason);
          return;
        }
        if (currentUser.preferences) {
          callbacks.onPreferencesUpdated({
            ...DEFAULT_PREFERENCES,
            ...currentUser.preferences,
          });
        }
      };

      const onStorage = (e: StorageEvent) => {
        if (!e.key || e.key.includes("sur_local_store") || e.key.includes("sur_active_session_nonce")) {
          checkLocal();
        }
      };
      window.addEventListener("storage", onStorage);

      let bc: BroadcastChannel | null = null;
      try {
        if (typeof BroadcastChannel !== "undefined") {
          bc = new BroadcastChannel("sur_session_sync_v1");
          bc.onmessage = () => checkLocal();
        }
      } catch {
        bc = null;
      }

      return () => {
        window.removeEventListener("storage", onStorage);
        try {
          bc?.close();
        } catch {
          // Ignore close errors
        }
      };
    }

    if (!firebaseAuth.currentUser || firebaseAuth.currentUser.uid !== userId) {
      return () => {};
    }

    const settingsRef = doc(firebaseDb, "users", userId, "private", "settings");
    const unsubscribeSnap = onSnapshot(
      settingsRef,
      (snap) => {
        if (revokedTriggered || !snap.exists()) return;
        const data = snap.data() as { preferences?: Partial<UserPreferences> };
        const mergedPrefs: UserPreferences = normalizePreferences(data?.preferences);
        const invalidReason = getSessionInvalidationReason(mergedPrefs);
        if (invalidReason) {
          // Never falsely kick out a freshly logged-in user from stale local cache;
          // genuine displacement from another phone always arrives from the server.
          if (snap.metadata.fromCache) return;
          triggerRevokedOnce(invalidReason);
          return;
        }
        callbacks.onPreferencesUpdated(mergedPrefs);
      },
      (err) => {
        // Ignore transient offline, pre-auth, or post-signout permission errors cleanly without uncaught throws
        if (revokedTriggered || !firebaseAuth.currentUser) return;
        console.warn(
          "[SUR Session] Private settings listener error:",
          err instanceof Error ? err.message : String(err)
        );
      }
    );

    return () => {
      revokedTriggered = true;
      unsubscribeSnap();
    };
  }

  async terminateSession(token: string, targetSessionId: string): Promise<User> {
    const currentDeviceId = getDeviceSessionId();
    if (targetSessionId === currentDeviceId) {
      if (token.startsWith("local_tok_")) {
        const localUser = localStore.getSessionUser(token);
        if (localUser) return localUser;
      } else if (firebaseAuth.currentUser?.uid) {
        const existing = await fetchUserProfileWithSettings(firebaseAuth.currentUser.uid);
        if (existing) return existing;
      }
      throw new Error("Cannot log out the current device from here.");
    }
    if (token.startsWith("local_tok_")) {
      return localStore.terminateSession(token, targetSessionId);
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) throw new Error("Authentication required.");
    const current = await fetchUserProfileWithSettings(uid);
    const prefs = current?.preferences || DEFAULT_PREFERENCES;
    const nextSessions = (prefs.activeSessions || []).filter(
      (s) => s.id !== targetSessionId
    );
    const nextRevoked = Array.from(
      new Set([...(prefs.revokedSessionIds || []), targetSessionId])
    ).slice(-30);
    return this.updatePreferences(token, {
      activeSessions: nextSessions,
      revokedSessionIds: nextRevoked,
    });
  }

  async terminateOtherSessions(token: string): Promise<User> {
    if (token.startsWith("local_tok_")) {
      return localStore.terminateOtherSessions(token);
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) throw new Error("Authentication required.");
    const currentDeviceId = getDeviceSessionId();
    const current = await fetchUserProfileWithSettings(uid);
    const prefs = current?.preferences || DEFAULT_PREFERENCES;
    const allSessions = prefs.activeSessions || [];
    const removedIds = allSessions
      .filter((s) => s.id !== currentDeviceId)
      .map((s) => s.id);
    const nextRevoked = Array.from(
      new Set([...(prefs.revokedSessionIds || []), ...removedIds])
    ).slice(-30);
    const remaining = upsertActiveSession(
      allSessions.filter((s) => s.id === currentDeviceId),
      nextRevoked,
      Date.now()
    );
    return this.updatePreferences(token, {
      activeSessions: remaining,
      revokedSessionIds: nextRevoked,
    });
  }

  async getLinkedAccounts(token: string): Promise<User[]> {
    if (token.startsWith("local_tok_")) {
      return localStore.getLinkedAccounts(token);
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) throw new Error("Authentication required.");
    const current = await fetchUserProfileWithSettings(uid);
    const saved = loadDeviceAccounts();
    const byId = new Map<string, User>();
    if (current) byId.set(current.id, current);
    for (const item of saved) {
      if (!byId.has(item.id)) {
        byId.set(item.id, {
          ...item,
          preferences: { ...DEFAULT_PREFERENCES },
        });
      }
    }
    return Array.from(byId.values());
  }

  async addLinkedAccount(
    token: string,
    params: SignInParams
  ): Promise<AuthSession & { accounts: User[] }> {
    if (token.startsWith("local_tok_")) {
      return localStore.addLinkedAccount(token, params);
    }
    const session = await this.signInWithPhone(params);
    const accounts = await this.getLinkedAccounts(session.token);
    return { ...session, accounts };
  }

  async switchLinkedAccount(
    token: string,
    targetUserId: string
  ): Promise<{ user: User; token: string }> {
    if (token.startsWith("local_tok_")) {
      return localStore.switchLinkedAccount(token, targetUserId);
    }
    const saved = loadDeviceAccounts().find((a) => a.id === targetUserId);
    if (!saved) {
      throw new Error("Account not found on this device.");
    }
    const rawDigits = saved.phone.replace(saved.countryCode, "");
    const switched = await this.signInWithPhone({
      name: saved.name,
      countryCode: saved.countryCode,
      rawPhone: rawDigits || saved.phone,
      preferredLanguage: saved.preferredLanguage,
    });
    return { user: switched.user, token: switched.token };
  }

  async removeLinkedAccount(
    token: string,
    targetUserId: string
  ): Promise<User[]> {
    if (token.startsWith("local_tok_")) {
      return localStore.removeLinkedAccount(token, targetUserId);
    }
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) throw new Error("Authentication required.");
    if (uid === targetUserId) {
      throw new Error("Cannot remove the currently active account.");
    }
    try {
      const next = loadDeviceAccounts().filter((a) => a.id !== targetUserId);
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(DEVICE_ACCOUNTS_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage restriction
    }
    return this.getLinkedAccounts(token);
  }
}

export const authService = new SurAuthService();
