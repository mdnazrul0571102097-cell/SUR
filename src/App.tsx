import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, PhoneIncoming, PhoneOff, X } from "lucide-react";
import { AuthScreen } from "./components/AuthScreen";
import { SurHeaderLogo } from "./components/SurHeaderLogo";
import { Avatar } from "./components/Avatar";
import { ChatsTab } from "./components/ChatsTab";
import { BottomNav } from "./components/BottomNav";
import { PlusActionSheet } from "./components/PlusActionSheet";
import { VoiceCallModal } from "./components/VoiceCallModal";
import { PermissionsSetupModal } from "./components/PermissionsSetupModal";
import { isRtlLanguage, TRANSLATIONS } from "./i18n/translations";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { authService, DEFAULT_PREFERENCES } from "./services/authService";
import {
  BLOCKED_USERS_CHANGED_EVENT,
  dbService,
  isRecipientBlockedError,
  type BlockedUsersEventDetail,
} from "./services/dbService";
import {
  firebaseAuth,
  firebaseConfig,
  firebaseDb,
  isBrowserOffline,
  isUserEffectivelyOnline,
} from "./services/firebaseClient";
import {
  endCallSignal,
  subscribeToIncomingCalls,
} from "./services/webrtcCallService";
import { surCallEngine } from "./services/callEngine";
import {
  ensureGlobalBackListener,
  subscribeRootBackToast,
  useBackHandler,
} from "./utils/backNavigation";
import {
  installAudioAutoplayUnlock,
  playCallWaitingBeep,
  playMessageSound,
  triggerVibration,
} from "./utils/sound";
import { preloadCustomTones } from "./utils/customToneStore";
import { preloadCustomWallpaper } from "./utils/customWallpaperStore";
import { GROUP_PHOTO_CHANGED_EVENT } from "./utils/groupPhotoStore";
import { initDeviceSessionIdentity } from "./utils/deviceSession";
import { cleanupSessionResourcesOnLogout } from "./utils/sessionCleanup";
import { APP_LANGUAGE_STORAGE_KEY, clearSurCache } from "./utils/storageCache";
import { isQuietHoursActive } from "./utils/quietHours";
import { canCallUser, getVisibleAvatar } from "./utils/privacy";
import {
  checkAllAppPermissions,
  clearNativeCallWatchCredentials,
  clearNativeMessageNotifications,
  consumePendingNativeCallAction,
  dismissIncomingCallOverlayNotification,
  dispatchBackgroundMessageNotification,
  formatIncomingMessagePreview,
  getNativeFcmTokenDetailed,
  hasNativeIncomingCallNotification,
  hasNativeMessageNotification,
  isAppBackgrounded,
  notifyNativeAppForeground,
  showIncomingCallOverlayNotification,
  syncNativeBlockedIds,
  syncNativeCallWatchCredentials,
  type AppPermissionStatus,
  type PendingNativeCallAction,
} from "./utils/notifications";
import {
  registerPushTokenOnServer,
  reportClientTokenErrorBestEffort,
} from "./utils/pushSender";
import {
  clearLocalAppLock,
  clearLocalHiddenLock,
  readLocalAppLock,
  saveLocalAppLock,
  saveLocalHiddenLock,
} from "./utils/appLock";
import {
  consumeLastCallEndReason,
  dismissCrashReport,
  getPendingCrashReport,
  recordLastCallEndReason,
  sanitizeUserFacingCallEndReason,
  type CrashReport,
} from "./utils/diagnostics";
import type {
  AuthSession,
  ContactItem,
  LanguageCode,
  Message,
  TabKey,
  User,
} from "./types/chat";

import surIconAsset from "./assets/images/sur_user_icon.png";
import surSplashLogoAsset from "./assets/images/sur_splash_logo.png";

const loadStatusTab = () =>
  import("./components/StatusTab").then((m) => ({ default: m.StatusTab }));
const loadSearchContactsTab = () =>
  import("./components/SearchContactsTab").then((m) => ({
    default: m.SearchContactsTab,
  }));
const loadChatRoom = () =>
  import("./components/ChatRoom").then((m) => ({ default: m.ChatRoom }));
const loadProfileModal = () =>
  import("./components/ProfileModal").then((m) => ({ default: m.ProfileModal }));
const loadAppLockScreen = () =>
  import("./components/AppLockScreen").then((m) => ({
    default: m.AppLockScreen,
  }));

const StatusTab = lazy(loadStatusTab);
const SearchContactsTab = lazy(loadSearchContactsTab);
const ChatRoom = lazy(loadChatRoom);
const ProfileModal = lazy(loadProfileModal);
const AppLockScreen = lazy(loadAppLockScreen);

const SUR_ICON_SRC = surIconAsset;
const CONTACTS_CACHE_PREFIX = "sur_contacts_cache_v1_";
const DISMISSED_CHATS_PREFIX = "sur_dismissed_chats_v1_";

function getCallNotAllowedMessage(lang: LanguageCode): string {
  switch (lang) {
    case "bn":
      return "এই ব্যবহারকারীর প্রাইভেসি সেটিংসের কারণে আপনি কল করতে পারবেন না।";
    case "ar":
      return "لا يمكنك الاتصال بهذا المستخدم بسبب إعدادات الخصوصية.";
    case "ur":
      return "اس صارف کی پرائیویسی سیٹنگز کی وجہ سے آپ کال نہیں کر سکتے۔";
    case "hi":
      return "इस उपयोगकर्ता की प्राइवेसी सेटिंग्स के कारण आप कॉल नहीं कर सकते।";
    case "es":
      return "No puedes llamar a este usuario por su configuración de privacidad.";
    default:
      return "You cannot call this user due to their privacy settings.";
  }
}

function readDismissedChats(userId: string): Record<string, number> {
  if (!userId || typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(`${DISMISSED_CHATS_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeDismissedChats(userId: string, map: Record<string, number>): void {
  if (!userId || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(`${DISMISSED_CHATS_PREFIX}${userId}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}
const MAX_SPLASH_WAIT_MS = 4500;

function isSameOptimisticMessage(pending: Message, saved: Message): boolean {
  if (!pending.pendingSync) return false;
  if (pending.id && saved.id && pending.id === saved.id) return true;
  if (pending.senderId !== saved.senderId || pending.type !== saved.type) return false;
  if (Math.abs((saved.createdAt || 0) - (pending.createdAt || 0)) > 45_000) {
    return false;
  }
  if (pending.type === "voice") {
    return (
      (pending.durationSec || 0) === (saved.durationSec || 0) &&
      (pending.text || "").trim() === (saved.text || "").trim()
    );
  }
  if (pending.type === "image" || pending.type === "video" || pending.type === "file") {
    return (
      (pending.fileName || "") === (saved.fileName || "") &&
      (pending.text || "").trim() === (saved.text || "").trim()
    );
  }
  return (pending.text || "").trim() === (saved.text || "").trim();
}

function mergeServerAndPendingMessages(
  serverMsgs: Message[],
  existingMsgs: Message[]
): Message[] {
  const seenIds = new Set<string>();
  const dedupedServer: Message[] = [];
  for (const m of serverMsgs) {
    if (!m || !m.id || seenIds.has(m.id)) continue;
    seenIds.add(m.id);
    dedupedServer.push(m);
  }
  const remainingPending = existingMsgs.filter((p) => {
    if (!p || !p.pendingSync || seenIds.has(p.id)) return false;
    return !dedupedServer.some((s) => isSameOptimisticMessage(p, s));
  });
  return [...dedupedServer, ...remainingPending];
}

function readCachedContacts(userId: string, deletedIds?: string[]): ContactItem[] {
  try {
    const raw = localStorage.getItem(`${CONTACTS_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ContactItem[];
    if (!Array.isArray(parsed)) return [];
    const deletedSet = new Set(deletedIds || []);
    return parsed
      .filter((c) => {
        if (!c || !c.user || typeof c.user.id !== "string" || !c.user.id.trim()) {
          return false;
        }
        const cid = c.user.id.trim();
        return !deletedSet.has(cid) && !dbService.isContactDeleted(userId, cid);
      })
      .map((c) => ({
        ...c,
        user: {
          ...c.user,
          id: c.user.id.trim(),
          name:
            typeof c.user.name === "string" && c.user.name.trim()
              ? c.user.name.trim()
              : typeof c.user.phone === "string" && c.user.phone.trim()
                ? c.user.phone.trim()
                : "SUR User",
          phone: typeof c.user.phone === "string" ? c.user.phone : "",
          countryCode: typeof c.user.countryCode === "string" ? c.user.countryCode : "",
          avatar: typeof c.user.avatar === "string" ? c.user.avatar : "",
          status:
            typeof c.user.status === "string" && c.user.status.trim()
              ? c.user.status
              : "Available on SUR",
        },
      }));
  } catch {
    return [];
  }
}

function writeCachedContacts(userId: string, list: ContactItem[]): void {
  try {
    localStorage.setItem(
      `${CONTACTS_CACHE_PREFIX}${userId}`,
      JSON.stringify(list.slice(0, 80))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const initialCachedSession = useMemo(() => authService.getInstantCachedSession(), []);

  const [language, setLanguage] = useState<LanguageCode>(() => {
    if (initialCachedSession?.user.preferredLanguage) {
      return initialCachedSession.user.preferredLanguage;
    }
    try {
      const saved = localStorage.getItem(APP_LANGUAGE_STORAGE_KEY) as LanguageCode | null;
      return saved && ["en", "bn", "ar", "ur", "hi", "es"].includes(saved) ? saved : "en";
    } catch {
      return "en";
    }
  });
  const [session, setSession] = useState<AuthSession | null>(initialCachedSession);
  const [pendingTwoStepSession, setPendingTwoStepSession] =
    useState<AuthSession | null>(null);
  const [firebaseAuthUid, setFirebaseAuthUid] = useState<string | null>(
    () => firebaseAuth.currentUser?.uid ?? null
  );
  const [restoringSession, setRestoringSession] = useState(!initialCachedSession);
  const [activeTab, setActiveTab] = useState<TabKey>("chats");
  const initialBlockedMap = useMemo(
    () =>
      initialCachedSession?.user.id
        ? dbService.getCachedBlockedMap(initialCachedSession.user.id)
        : {},
    [initialCachedSession]
  );
  const initialContacts = useMemo(
    () =>
      initialCachedSession
        ? readCachedContacts(
            initialCachedSession.user.id,
            initialCachedSession.user.preferences?.deletedContactIds
          )
        : [],
    [initialCachedSession]
  );
  const [contacts, setContacts] = useState<ContactItem[]>(initialContacts);
  const [activePeerId, setActivePeerId] = useState<string | null>(null);
  const [messagesByPeer, setMessagesByPeer] = useState<Record<string, Message[]>>({});
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [callState, setCallState] = useState<{
    peer: User;
    callType: "audio" | "video";
    direction?: "outgoing" | "incoming";
    callId?: string;
    autoAccept?: boolean;
  } | null>(() => {
    if (!initialCachedSession || typeof window === "undefined") return null;
    const pending = (
      window as unknown as { __surPendingCallAction?: PendingNativeCallAction }
    ).__surPendingCallAction;
    if (!pending || !pending.callId || pending.action === "decline") {
      return null;
    }
    const callerId = (pending.callerId || "").trim();
    if (callerId && !callerId.startsWith("grp_") && initialBlockedMap[callerId]) {
      return null;
    }
    const hiddenIds = initialCachedSession.user.preferences?.hiddenConversationIds || [];
    if (callerId && hiddenIds.includes(callerId)) {
      return null;
    }
    const matched = callerId
      ? initialContacts.find((c) => c.user.id === callerId)?.user
      : undefined;
    const callerUser: User = matched || {
      id: callerId || `caller_${pending.callId}`,
      name: pending.callerName || "SUR User",
      phone: pending.callerPhone || "",
      countryCode: "",
      avatar: "",
      status: "Available on SUR",
      preferredLanguage: "en",
      online: true,
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
    };
    return {
      peer: callerUser,
      callType: pending.callType === "video" ? "video" : "audio",
      direction: "incoming",
      callId: pending.callId,
      autoAccept: pending.action === "accept",
    };
  });
  const [showExitToast, setShowExitToast] = useState(false);
  const [nativeAlertCallId, setNativeAlertCallId] = useState<string | null>(null);
  const [showDeleteToast, setShowDeleteToast] = useState(false);
  const [callBlockedToast, setCallBlockedToast] = useState("");
  const [callEndReasonToast, setCallEndReasonToast] = useState("");
  const [crashReport, setCrashReport] = useState<CrashReport | null>(null);
  const [crashDetailsOpen, setCrashDetailsOpen] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState<AppPermissionStatus | null>(null);
  const [permissionsModalOpen, setPermissionsModalOpen] = useState(false);
  const permissionsDismissedThisSessionRef = useRef(false);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>(() =>
    Object.keys(initialBlockedMap)
  );
  const blockedUserMapRef = useRef<Record<string, number>>(initialBlockedMap);
  const blockedUserIdsRef = useRef<Set<string>>(
    new Set(Object.keys(initialBlockedMap))
  );
  const [isAppLocked, setIsAppLocked] = useState(() => {
    const u = initialCachedSession?.user;
    if (!u) return false;
    const prefs = u.preferences;
    if (!prefs?.appLockEnabled) return false;
    return Boolean(prefs.appLockDigest || readLocalAppLock(u.id)?.digest);
  });
  const [hiddenBarRevealed, setHiddenBarRevealed] = useState(false);
  const [hiddenFolderOpen, setHiddenFolderOpen] = useState(false);
  const [sessionNotice, setSessionNotice] = useState("");
  const [incomingBanner, setIncomingBanner] = useState<{
    id: string;
    peerId: string;
    senderName: string;
    avatar?: string;
    preview: string;
  } | null>(null);
  const lowDataMode = session?.user.preferences?.weakNetworkMode ?? true;

  const pendingQueueRef = useRef<Message[]>([]);
  const prefsRef = useRef(session?.user.preferences);
  prefsRef.current = session?.user.preferences;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;
  const activePeerIdRef = useRef(activePeerId);
  activePeerIdRef.current = activePeerId;
  const messagesByPeerRef = useRef(messagesByPeer);
  messagesByPeerRef.current = messagesByPeer;
  const languageRef = useRef(language);
  languageRef.current = language;
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deleteToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callBlockedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifiedMsgIdsRef = useRef<Set<string>>(new Set());
  const hiddenAtRef = useRef<number | null>(null);
  const viewingHiddenChatRef = useRef(false);
  const callStateRef = useRef(callState);
  callStateRef.current = callState;
  const [callWaiting, setCallWaiting] = useState<{
    callId: string;
    callType: "audio" | "video";
    caller: User;
    createdAt: number;
  } | null>(null);
  const callWaitingRef = useRef(callWaiting);
  callWaitingRef.current = callWaiting;
  const handleMessageSentRef = useRef<(msg: Message, tempId?: string) => void>(
    () => {}
  );
  const activeCallIdRef = useRef<string | null>(callState?.callId ?? null);
  const isAppLockedRef = useRef(isAppLocked);
  isAppLockedRef.current = isAppLocked;
  const recentCreatedGroupsRef = useRef<
    Map<string, { item: ContactItem; expiresAt: number }>
  >(new Map());
  const dismissedChatsRef = useRef<Record<string, number>>(
    initialCachedSession?.user.id
      ? {
          ...readDismissedChats(initialCachedSession.user.id),
          ...(initialCachedSession.user.preferences?.dismissedChatIds || {}),
        }
      : {}
  );
  const [dismissedChatsVersion, setDismissedChatsVersion] = useState(0);

  const showCallBlockedNotice = useCallback((message: string) => {
    if (callBlockedTimerRef.current) {
      clearTimeout(callBlockedTimerRef.current);
    }
    setCallBlockedToast(message);
    callBlockedTimerRef.current = setTimeout(() => {
      setCallBlockedToast("");
      callBlockedTimerRef.current = null;
    }, 3200);
  }, []);

  const startOutgoingCall = useCallback(
    async (peer: User, callType: "audio" | "video" = "audio") => {
      const currentSession = sessionRef.current;
      if (!currentSession?.user) return;

      let targetPeer = peer;
      if (peer.id && !peer.id.startsWith("grp_")) {
        let fresh: User | null = null;
        try {
          fresh = await Promise.race<User | null>([
            dbService.getFreshUserProfile(currentSession.token, peer.id),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 450)),
          ]);
        } catch {
          fresh = null;
        }
        if (fresh) {
          targetPeer = { ...peer, ...fresh };
          setContacts((prev) =>
            prev.map((c) =>
              c.user.id === fresh!.id ? { ...c, user: { ...c.user, ...fresh! } } : c
            )
          );
        }
        if (!canCallUser(targetPeer, currentSession.user.id)) {
          showCallBlockedNotice(getCallNotAllowedMessage(languageRef.current));
          return;
        }
      }

      activeCallIdRef.current = null;
      setCallState({ peer: targetPeer, callType, direction: "outgoing" });
    },
    [showCallBlockedNotice]
  );

  useEffect(() => {
    ensureGlobalBackListener();
    return subscribeRootBackToast(setShowExitToast);
  }, []);

  useEffect(() => {
    return onAuthStateChanged(firebaseAuth, (fbUser) => {
      setFirebaseAuthUid(fbUser?.uid ?? null);
    });
  }, []);

  useBackHandler(
    Boolean(session) &&
      !isAppLocked &&
      !activePeerId &&
      !plusMenuOpen &&
      !profileOpen &&
      !callState &&
      hiddenFolderOpen,
    () => {
      setHiddenFolderOpen(false);
      setHiddenBarRevealed(false);
    },
    15
  );

  useBackHandler(
    Boolean(session) &&
      !isAppLocked &&
      !activePeerId &&
      !plusMenuOpen &&
      !profileOpen &&
      !callState &&
      !hiddenFolderOpen &&
      activeTab !== "chats",
    () => setActiveTab("chats"),
    10
  );

  const triggerMessageAlert = useCallback((peerId?: string) => {
    const prefs = prefsRef.current;
    if (
      peerId &&
      (prefs?.mutedConversationIds?.includes(peerId) ||
        prefs?.hiddenConversationIds?.includes(peerId))
    ) {
      return;
    }
    if (isQuietHoursActive(prefs)) {
      return;
    }
    triggerVibration(prefs?.vibrationEnabled !== false, 60);
    playMessageSound(
      prefs?.soundEnabled !== false,
      prefs?.messageTone || "sur_note"
    );
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isRtlLanguage(language) ? "rtl" : "ltr";
    try {
      localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Ignore storage quota errors
    }
  }, [language]);

  useEffect(() => {
    let active = true;
    const hadCached = Boolean(initialCachedSession);

    // Defer non-critical background preloads & lazy chunk warmups until after first paint
    const idleTimer = setTimeout(() => {
      void preloadCustomTones();
      void preloadCustomWallpaper();
      void loadChatRoom();
      void loadStatusTab();
      void loadSearchContactsTab();
      void loadProfileModal();
    }, 300);

    // Never keep splash visible longer than MAX_SPLASH_WAIT_MS
    const splashCapTimer = !hadCached
      ? setTimeout(() => {
          if (active) setRestoringSession(false);
        }, MAX_SPLASH_WAIT_MS)
      : null;

    authService
      .restoreSession()
      .then((restored) => {
        if (!active) return;
        if (!restored) {
          const forcedReason = authService.consumeLastForcedLogoutReason();
          if (forcedReason) {
            const langCode =
              (initialCachedSession?.user.preferredLanguage as LanguageCode | undefined) ||
              "en";
            setSessionNotice(TRANSLATIONS[langCode].signedOutElsewhereNotice);
          }
          // If cached session existed and Firebase confirmed sign-out/displacement (never wipe active cold-start call), clean up & return to AuthScreen
          const hasActiveCallNow = Boolean(callStateRef.current || activeCallIdRef.current);
          if (
            hadCached &&
            (forcedReason ||
              (!hasActiveCallNow &&
                !isBrowserOffline() &&
                (!initialCachedSession ||
                  firebaseAuth.currentUser?.uid !== initialCachedSession.user.id)))
          ) {
            cleanupSessionResourcesOnLogout({ broadcastCallEnd: true, clearLocalNonce: true });
            pendingQueueRef.current = [];
            setCallState(null);
            setActivePeerId(null);
            setContacts([]);
            setMessagesByPeer({});
            setSession(null);
            setIsAppLocked(false);
          }
          return;
        }
        setSessionNotice("");
        setSession(restored);
        if (restored.user.preferredLanguage) {
          setLanguage(restored.user.preferredLanguage);
        }
        const prefs = restored.user.preferences;
        // Preserve Privacy Chat auto-delete rules across app restarts & re-logins
        void dbService.enforcePrivacyChatRetention(restored.token, prefs).catch(() => {});
        if (prefs?.autoClearCache) {
          void clearSurCache();
        }
        if (prefs?.appLockEnabled && prefs.appLockDigest) {
          saveLocalAppLock(restored.user.id, {
            enabled: true,
            method: prefs.appLockMethod || "pin",
            digest: prefs.appLockDigest,
          });
          setIsAppLocked(true);
        } else {
          const localLock = readLocalAppLock(restored.user.id);
          if (prefs?.appLockEnabled && localLock?.digest) {
            setIsAppLocked(true);
          } else if (prefs && prefs.appLockEnabled === false) {
            clearLocalAppLock(restored.user.id);
          }
        }
        if (prefs?.hiddenLockEnabled && prefs.hiddenLockDigest) {
          saveLocalHiddenLock(restored.user.id, {
            enabled: true,
            method: prefs.hiddenLockMethod || "pin",
            digest: prefs.hiddenLockDigest,
          });
        } else if (prefs && prefs.hiddenLockEnabled === false) {
          clearLocalHiddenLock(restored.user.id);
        }
      })
      .finally(() => {
        if (splashCapTimer) clearTimeout(splashCapTimer);
        if (active) setRestoringSession(false);
      });

    return () => {
      active = false;
      clearTimeout(idleTimer);
      if (splashCapTimer) clearTimeout(splashCapTimer);
    };
  }, [initialCachedSession]);

  // Re-lock SUR when returning from background (app resume)
  useEffect(() => {
    const checkShouldLock = () => {
      const current = sessionRef.current?.user;
      if (!current) return false;
      const prefs = current.preferences;
      if (!prefs?.appLockEnabled) return false;
      return Boolean(prefs.appLockDigest || readLocalAppLock(current.id)?.digest);
    };

    const handleVisibility = () => {
      const visible = document.visibilityState === "visible";
      notifyNativeAppForeground(visible);
      if (!visible) {
        hiddenAtRef.current = Date.now();
        setHiddenFolderOpen(false);
        setHiddenBarRevealed(false);
      } else {
        const hiddenAt = hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (hiddenAt !== null && Date.now() - hiddenAt >= 1000 && checkShouldLock()) {
          setIsAppLocked(true);
        }
      }
    };

    notifyNativeAppForeground(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", handleVisibility);

    let capHandle: { remove?: () => void } | null = null;
    try {
      const capApp = (
        window as unknown as {
          Capacitor?: {
            Plugins?: {
              App?: {
                addListener?: (
                  event: string,
                  cb: (state: { isActive: boolean }) => void
                ) => { remove?: () => void };
              };
            };
          };
        }
      )?.Capacitor?.Plugins?.App;
      if (capApp?.addListener) {
        capHandle = capApp.addListener("appStateChange", ({ isActive }) => {
          notifyNativeAppForeground(isActive);
          if (!isActive) {
            hiddenAtRef.current = Date.now();
            setHiddenFolderOpen(false);
            setHiddenBarRevealed(false);
          } else {
            const hiddenAt = hiddenAtRef.current;
            hiddenAtRef.current = null;
            if (hiddenAt !== null && Date.now() - hiddenAt >= 1000 && checkShouldLock()) {
              setIsAppLocked(true);
            }
          }
        });
      }
    } catch {
      // Capacitor runtime unavailable on pure web
    }

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      try {
        capHandle?.remove?.();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  // Automatically re-hide and lock Hidden Folder when exiting a hidden chat or switching away
  useEffect(() => {
    const hiddenIds = session?.user.preferences?.hiddenConversationIds || [];
    if (activePeerId && hiddenIds.includes(activePeerId)) {
      viewingHiddenChatRef.current = true;
    } else if (viewingHiddenChatRef.current) {
      viewingHiddenChatRef.current = false;
      setHiddenFolderOpen(false);
      setHiddenBarRevealed(false);
    }
  }, [activePeerId, session?.user.preferences?.hiddenConversationIds]);

  useEffect(() => {
    if (activeTab !== "chats" || profileOpen || isAppLocked) {
      setHiddenFolderOpen(false);
      setHiddenBarRevealed(false);
    }
  }, [activeTab, profileOpen, isAppLocked]);

  const loadContacts = useCallback(async (token: string) => {
    try {
      const list = await dbService.fetchContacts(token);
      const uid = sessionRef.current?.user.id;
      const deletedSet = new Set(prefsRef.current?.deletedContactIds || []);
      const filtered = uid
        ? list.filter(
            (c) => !deletedSet.has(c.user.id) && !dbService.isContactDeleted(uid, c.user.id)
          )
        : list;

      const now = Date.now();
      const presentIds = new Set(filtered.map((c) => c.user.id));
      const pendingGroups: ContactItem[] = [];
      for (const [gid, entry] of recentCreatedGroupsRef.current.entries()) {
        if (
          presentIds.has(gid) ||
          entry.expiresAt <= now ||
          deletedSet.has(gid) ||
          (uid && dbService.isContactDeleted(uid, gid))
        ) {
          recentCreatedGroupsRef.current.delete(gid);
        } else {
          pendingGroups.push(entry.item);
        }
      }
      const mergedRaw = pendingGroups.length > 0 ? [...pendingGroups, ...filtered] : filtered;
      const merged = mergedRaw.map((c) => {
        if (!c.isGroup && blockedUserIdsRef.current.has(c.user.id)) {
          const blockedAt = blockedUserMapRef.current[c.user.id] || 0;
          const lm = c.lastMessage;
          const hideNewLastMsg =
            lm &&
            lm.senderId !== uid &&
            blockedAt > 0 &&
            lm.createdAt >= blockedAt;
          return {
            ...c,
            unreadCount: 0,
            ...(hideNewLastMsg ? { lastMessage: null } : {}),
          };
        }
        return c;
      });
      setContacts(merged);
      if (uid) writeCachedContacts(uid, merged);
    } catch {
      // Retain cached list on weak network
    }
  }, []);

  useEffect(() => {
    const handleGroupPhotoChanged = () => {
      const tok = sessionRef.current?.token;
      if (tok) {
        void loadContacts(tok);
      }
    };
    window.addEventListener(GROUP_PHOTO_CHANGED_EVENT, handleGroupPhotoChanged);
    return () =>
      window.removeEventListener(GROUP_PHOTO_CHANGED_EVENT, handleGroupPhotoChanged);
  }, [loadContacts]);

  const loadMessagesForPeer = useCallback(
    async (token: string, peerId: string) => {
      try {
        const rawMsgs = await dbService.fetchMessages(token, peerId);
        const myUid = sessionRef.current?.user.id;
        const isBlocked =
          !peerId.startsWith("grp_") && blockedUserIdsRef.current.has(peerId);
        const blockedAt = isBlocked ? blockedUserMapRef.current[peerId] || 0 : 0;
        const msgs = isBlocked
          ? rawMsgs.filter(
              (m) => m.senderId === myUid || (blockedAt > 0 && m.createdAt < blockedAt)
            )
          : rawMsgs;
        setMessagesByPeer((prev) => ({
          ...prev,
          [peerId]: mergeServerAndPendingMessages(msgs, prev[peerId] || []),
        }));
        if (!isBlocked && prefsRef.current?.readReceiptsEnabled !== false) {
          dbService.markSeen(token, peerId).catch(() => {});
        }
      } catch {
        // Retain cached messages when offline/2G
      }
    },
    []
  );

  const flushingPendingIdsRef = useRef<Set<string>>(new Set());

  const flushPendingMessages = useCallback(async (token: string) => {
    if (pendingQueueRef.current.length === 0) return;
    const queue = [...pendingQueueRef.current];
    for (const pending of queue) {
      if (!pending.id || flushingPendingIdsRef.current.has(pending.id)) continue;
      if (!pendingQueueRef.current.some((p) => p.id === pending.id)) continue;
      flushingPendingIdsRef.current.add(pending.id);
      try {
        const saved =
          pending.type === "voice" && pending.audioBase64
            ? await dbService.sendVoiceMessage(
                token,
                pending.receiverId,
                pending.audioBase64,
                pending.audioMimeType || "audio/webm",
                pending.durationSec || 1,
                pending.text,
                {
                  replyTo: pending.replyTo,
                  isPrivate: pending.isPrivate,
                  clientMsgId: pending.id,
                  createdAt: pending.createdAt,
                  isRetry: true,
                }
              )
            : await dbService.sendTextMessage(token, pending.receiverId, pending.text, {
                replyTo: pending.replyTo,
                isPrivate: pending.isPrivate,
                clientMsgId: pending.id,
                createdAt: pending.createdAt,
                isRetry: true,
              });

        pendingQueueRef.current = pendingQueueRef.current.filter(
          (p) => p.id !== pending.id && p.id !== saved.id
        );
        setMessagesByPeer((prev) => {
          const existing = prev[pending.receiverId] || [];
          const withoutTemp = existing.filter((m) => m.id !== pending.id);
          const merged = mergeServerAndPendingMessages(
            withoutTemp.some((m) => m.id === saved.id)
              ? withoutTemp.map((m) => (m.id === saved.id ? saved : m))
              : [...withoutTemp, saved],
            []
          );
          return { ...prev, [pending.receiverId]: merged };
        });
      } catch (err) {
        if (isRecipientBlockedError(err)) {
          pendingQueueRef.current = pendingQueueRef.current.filter(
            (p) => p.id !== pending.id
          );
          setMessagesByPeer((prev) => ({
            ...prev,
            [pending.receiverId]: (prev[pending.receiverId] || []).filter(
              (m) => m.id !== pending.id
            ),
          }));
        }
        // Retry transient errors on next reconnect or online event
      } finally {
        flushingPendingIdsRef.current.delete(pending.id);
      }
    }
  }, []);

  const sessionUserId = session?.user.id || null;
  const sessionToken = session?.token || null;
  const firebaseReady = Boolean(
    sessionUserId &&
      sessionToken &&
      (sessionToken.startsWith("local_tok_") || firebaseAuthUid === sessionUserId)
  );

  useEffect(() => {
    if (!sessionUserId || !sessionToken || !firebaseReady) return;
    const token = sessionToken;
    const uid = sessionUserId;

    loadContacts(token);
    void dbService.updateMyPresence(token, true);
    if (activePeerIdRef.current) {
      void loadMessagesForPeer(token, activePeerIdRef.current);
    }

    const syncOnReconnect = () => {
      void dbService.updateMyPresence(token, true);
      void flushPendingMessages(token);
      void loadContacts(token);
      const openPeer = activePeerIdRef.current;
      if (openPeer) {
        void loadMessagesForPeer(token, openPeer);
      }
    };

    const handleOnline = () => {
      syncOnReconnect();
    };

    const handleOffline = () => {
      void dbService.updateMyPresence(token, false);
    };

    const handleVisibilityPresence = () => {
      if (document.visibilityState === "visible") {
        void dbService.updateMyPresence(token, true);
        clearNativeMessageNotifications(activePeerIdRef.current || undefined);
      } else {
        void dbService.updateMyPresence(token, false);
      }
    };

    const handlePageHide = () => {
      void dbService.updateMyPresence(token, false);
    };

    const presenceHeartbeat = setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        (typeof navigator === "undefined" || navigator.onLine !== false)
      ) {
        void dbService.updateMyPresence(token, true);
      }
    }, 45_000);

    const stalePresenceSweep = setInterval(() => {
      const now = Date.now();
      setContacts((prev) => {
        let changed = false;
        const next = prev.map((c) => {
          if (c.isGroup || !c.user.online) return c;
          const stillOnline = isUserEffectivelyOnline(c.user, now);
          if (stillOnline) return c;
          changed = true;
          return { ...c, user: { ...c.user, online: false } };
        });
        return changed ? next : prev;
      });
    }, 30_000);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityPresence);

    installAudioAutoplayUnlock();

    const disconnect = dbService.connectRealtime(token, {
      onReconnect: () => {
        syncOnReconnect();
      },
      onConversationAdded: (peerId) => {
        if (!peerId || peerId === uid) return;
        if (!peerId.startsWith("grp_") && blockedUserIdsRef.current.has(peerId)) {
          return;
        }
        const isDeleted =
          (prefsRef.current?.deletedContactIds || []).includes(peerId) ||
          dbService.isContactDeleted(uid, peerId);
        if (isDeleted) return;
        const alreadyKnown = contactsRef.current.some((c) => c.user.id === peerId);
        if (!alreadyKnown && !peerId.startsWith("grp_")) {
          void dbService
            .addContact(token, peerId)
            .catch(() => {})
            .finally(() => {
              void loadContacts(token);
            });
        } else {
          void loadContacts(token);
        }
      },
      onNewMessage: (msg) => {
        const peerId = msg.isGroup
          ? msg.receiverId
          : msg.senderId === uid
            ? msg.receiverId
            : msg.senderId;

        if (
          msg.senderId !== uid &&
          !msg.isGroup &&
          (blockedUserIdsRef.current.has(peerId) ||
            blockedUserIdsRef.current.has(msg.senderId))
        ) {
          return;
        }

        setMessagesByPeer((prev) => {
          const existing = prev[peerId] || [];
          const filtered = existing.filter(
            (m) => m.id !== msg.id && !isSameOptimisticMessage(m, msg)
          );
          pendingQueueRef.current = pendingQueueRef.current.filter(
            (p) => p.receiverId !== peerId || !isSameOptimisticMessage(p, msg)
          );
          if (filtered.length === existing.length && existing.some((m) => m.id === msg.id)) {
            return prev;
          }
          return { ...prev, [peerId]: [...filtered, msg] };
        });

        const currentOpenPeer = activePeerIdRef.current;

        const dismissedAt = dismissedChatsRef.current[peerId] || 0;
        if (dismissedAt > 0 && msg.createdAt > dismissedAt) {
          const nextDismissed = { ...dismissedChatsRef.current };
          delete nextDismissed[peerId];
          dismissedChatsRef.current = nextDismissed;
          writeDismissedChats(uid, nextDismissed);
          setDismissedChatsVersion((v) => v + 1);
          void authService
            .updatePreferences(token, { dismissedChatIds: nextDismissed })
            .catch(() => {});
        }

        setContacts((prev) => {
          const found = prev.some((c) => c.user.id === peerId);
          if (!found) {
            const isDeleted =
              (prefsRef.current?.deletedContactIds || []).includes(peerId) ||
              dbService.isContactDeleted(uid, peerId);
            if (!isDeleted && !msg.isGroup && peerId !== uid) {
              void dbService
                .addContact(token, peerId)
                .catch(() => {})
                .finally(() => {
                  void loadContacts(token);
                });
            } else if (!isDeleted) {
              void loadContacts(token);
            }
            return prev;
          }
          const updated = prev.map((c) => {
            if (c.user.id !== peerId) return c;
            const shouldIncrementUnread =
              msg.senderId !== uid && currentOpenPeer !== peerId;
            return {
              ...c,
              lastMessage: {
                id: msg.id,
                senderId: msg.senderId,
                receiverId: msg.receiverId,
                senderName: msg.senderName,
                isGroup: msg.isGroup,
                type: msg.type,
                text: msg.text,
                durationSec: msg.durationSec,
                callType: msg.callType,
                fileName: msg.fileName,
                status: msg.status,
                createdAt: msg.createdAt,
                isPrivate: msg.isPrivate,
              },
              unreadCount: shouldIncrementUnread ? c.unreadCount + 1 : 0,
            };
          });
          const pinnedList = prefsRef.current?.pinnedConversationIds || [];
          const sorted = [...updated].sort((a, b) => {
            const pa = pinnedList.includes(a.user.id) ? 0 : 1;
            const pb = pinnedList.includes(b.user.id) ? 0 : 1;
            if (pa !== pb) return pa - pb;
            const ta = a.lastMessage ? a.lastMessage.createdAt : a.user.createdAt;
            const tb = b.lastMessage ? b.lastMessage.createdAt : b.user.createdAt;
            return tb - ta;
          });
          writeCachedContacts(uid, sorted);
          return sorted;
        });

        if (msg.senderId !== uid) {
          const appBackgrounded = isAppBackgrounded();
          const isViewingThisChat =
            currentOpenPeer === peerId &&
            !appBackgrounded &&
            !isAppLockedRef.current;

          if (!isViewingThisChat) {
            const handledByNativeNotification =
              appBackgrounded && hasNativeMessageNotification();
            if (!handledByNativeNotification) {
              triggerMessageAlert(peerId);
            }
          }

          if (
            isViewingThisChat &&
            prefsRef.current?.readReceiptsEnabled !== false
          ) {
            dbService.markSeen(token, peerId).catch(() => {});
          }

          const prefs = prefsRef.current;
          const isMutedOrHidden = Boolean(
            prefs?.mutedConversationIds?.includes(peerId) ||
              prefs?.hiddenConversationIds?.includes(peerId)
          );
          if (
            !isViewingThisChat &&
            !isMutedOrHidden &&
            !isQuietHoursActive(prefs) &&
            !notifiedMsgIdsRef.current.has(msg.id)
          ) {
            notifiedMsgIdsRef.current.add(msg.id);
            if (notifiedMsgIdsRef.current.size > 250) {
              const firstKey = notifiedMsgIdsRef.current.values().next().value;
              if (firstKey) notifiedMsgIdsRef.current.delete(firstKey);
            }

            const matchedContact = contactsRef.current.find((c) => c.user.id === peerId);
            const tNotif = TRANSLATIONS[languageRef.current];
            const senderName =
              matchedContact?.user.name ||
              (!msg.isGroup ? msg.senderName : "") ||
              "SUR";
            const basePreview = isAppLockedRef.current
              ? tNotif.chatRoom.newMessageNotification
              : formatIncomingMessagePreview(msg, tNotif);
            const preview =
              !isAppLockedRef.current && msg.isGroup && msg.senderName
                ? `${msg.senderName}: ${basePreview}`
                : basePreview;
            const senderAvatar = matchedContact
              ? getVisibleAvatar(
                  matchedContact.user,
                  sessionUserId,
                  matchedContact.isGroup
                )
              : "";

            if (appBackgrounded) {
              dispatchBackgroundMessageNotification({
                senderName,
                body: preview,
                peerId,
                iconUrl: senderAvatar || SUR_ICON_SRC,
                soundEnabled: prefs?.soundEnabled !== false,
                vibrationEnabled: prefs?.vibrationEnabled !== false,
                messageTone: prefs?.messageTone || "sur_note",
                onSelectPeer: (targetPeerId) => {
                  setProfileOpen(false);
                  setPlusMenuOpen(false);
                  setHiddenFolderOpen(false);
                  setActivePeerId(targetPeerId);
                  setActiveTab("chats");
                },
              });
            } else if (!isAppLockedRef.current && currentOpenPeer !== peerId) {
              if (bannerTimerRef.current) {
                clearTimeout(bannerTimerRef.current);
              }
              setIncomingBanner({
                id: msg.id,
                peerId,
                senderName,
                avatar: senderAvatar,
                preview,
              });
              bannerTimerRef.current = setTimeout(() => {
                setIncomingBanner(null);
                bannerTimerRef.current = null;
              }, 4200);
            }
          }
        }
      },
      onMessageDeleted: ({ messageId, senderId, receiverId, isGroup }) => {
        const peerId = isGroup
          ? receiverId
          : senderId === uid
            ? receiverId
            : senderId;
        setMessagesByPeer((prev) => {
          const existing = prev[peerId];
          if (!existing) return prev;
          return {
            ...prev,
            [peerId]: existing.filter((m) => m.id !== messageId),
          };
        });
        loadContacts(token);
      },
      onStatusUpdate: ({ messageIds, status, peerId }) => {
        const idSet = new Set(messageIds);
        setMessagesByPeer((prev) => {
          const existing = prev[peerId];
          if (!existing) return prev;
          return {
            ...prev,
            [peerId]: existing.map((m) =>
              idSet.has(m.id) ? { ...m, status } : m
            ),
          };
        });
        setContacts((prev) =>
          prev.map((c) => {
            if (c.user.id !== peerId || !c.lastMessage) return c;
            if (!idSet.has(c.lastMessage.id)) return c;
            return {
              ...c,
              lastMessage: { ...c.lastMessage, status },
            };
          })
        );
      },
      onPresenceUpdate: ({
        userId,
        online,
        lastSeenAt,
        avatar,
        lastSeenVisibility,
        profilePhotoVisibility,
        whoCanCallMe,
        privacyContactIds,
      }) => {
        setContacts((prev) =>
          prev.map((c) =>
            c.user.id === userId
              ? {
                  ...c,
                  user: {
                    ...c.user,
                    online,
                    lastSeenAt,
                    ...(avatar !== undefined ? { avatar } : {}),
                    ...(lastSeenVisibility !== undefined ? { lastSeenVisibility } : {}),
                    ...(profilePhotoVisibility !== undefined
                      ? { profilePhotoVisibility }
                      : {}),
                    ...(whoCanCallMe !== undefined ? { whoCanCallMe } : {}),
                    ...(privacyContactIds !== undefined ? { privacyContactIds } : {}),
                  },
                }
              : c
          )
        );
      },
    });

    return () => {
      clearInterval(presenceHeartbeat);
      clearInterval(stalePresenceSweep);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityPresence);
      void dbService.updateMyPresence(token, false);
      disconnect();
    };
  }, [
    sessionUserId,
    sessionToken,
    loadContacts,
    loadMessagesForPeer,
    flushPendingMessages,
    triggerMessageAlert,
    firebaseReady,
  ]);

  // Live Online / Last seen listener for the currently open 1-to-1 chat peer
  useEffect(() => {
    if (
      !sessionUserId ||
      !sessionToken ||
      !firebaseReady ||
      sessionToken.startsWith("local_tok_") ||
      !activePeerId ||
      activePeerId.startsWith("grp_") ||
      activePeerId.startsWith("usr_")
    ) {
      return;
    }

    return dbService.watchUserPresence(
      activePeerId,
      ({
        userId,
        online,
        lastSeenAt,
        avatar,
        lastSeenVisibility,
        profilePhotoVisibility,
        whoCanCallMe,
        privacyContactIds,
      }) => {
        setContacts((prev) =>
          prev.map((c) =>
            c.user.id === userId
              ? {
                  ...c,
                  user: {
                    ...c.user,
                    online,
                    lastSeenAt,
                    ...(avatar !== undefined ? { avatar } : {}),
                    ...(lastSeenVisibility !== undefined ? { lastSeenVisibility } : {}),
                    ...(profilePhotoVisibility !== undefined
                      ? { profilePhotoVisibility }
                      : {}),
                    ...(whoCanCallMe !== undefined ? { whoCanCallMe } : {}),
                    ...(privacyContactIds !== undefined ? { privacyContactIds } : {}),
                  },
                }
              : c
          )
        );
      }
    );
  }, [sessionUserId, sessionToken, firebaseReady, activePeerId]);

  // Real-time subcollection listener for the currently open chat so every message arrives instantly
  useEffect(() => {
    if (
      !sessionUserId ||
      !sessionToken ||
      !firebaseReady ||
      sessionToken.startsWith("local_tok_") ||
      !activePeerId
    ) {
      return;
    }
    const token = sessionToken;
    const peerId = activePeerId;

    return dbService.subscribeToPeerMessages(token, peerId, (rawLiveMsgs) => {
      const myUid = sessionRef.current?.user.id;
      const isBlocked =
        !peerId.startsWith("grp_") && blockedUserIdsRef.current.has(peerId);
      const blockedAt = isBlocked ? blockedUserMapRef.current[peerId] || 0 : 0;
      const liveMsgs = isBlocked
        ? rawLiveMsgs.filter(
            (m) => m.senderId === myUid || (blockedAt > 0 && m.createdAt < blockedAt)
          )
        : rawLiveMsgs;

      setMessagesByPeer((prev) => ({
        ...prev,
        [peerId]: mergeServerAndPendingMessages(liveMsgs, prev[peerId] || []),
      }));
      const latest = liveMsgs[liveMsgs.length - 1];
      if (latest && !isBlocked) {
        setContacts((prev) =>
          prev.map((c) =>
            c.user.id === peerId
              ? {
                  ...c,
                  lastMessage: {
                    id: latest.id,
                    senderId: latest.senderId,
                    receiverId: latest.receiverId,
                    senderName: latest.senderName,
                    isGroup: latest.isGroup,
                    type: latest.type,
                    text: latest.text,
                    durationSec: latest.durationSec,
                    callType: latest.callType,
                    fileName: latest.fileName,
                    status: latest.status,
                    createdAt: latest.createdAt,
                    isPrivate: latest.isPrivate,
                  },
                  unreadCount: 0,
                }
              : c
          )
        );
        if (
          latest.senderId !== sessionUserId &&
          latest.status !== "seen" &&
          prefsRef.current?.readReceiptsEnabled !== false
        ) {
          dbService.markSeen(token, peerId).catch(() => {});
        }
      }
    });
  }, [sessionUserId, sessionToken, firebaseReady, activePeerId]);

  // Real-time Firestore listener for cross-device 1-to-1 incoming Audio/Video calls
  useEffect(() => {
    if (
      !sessionUserId ||
      !sessionToken ||
      !firebaseReady ||
      sessionToken.startsWith("local_tok_")
    ) {
      return;
    }

    const unsubscribeCalls = subscribeToIncomingCalls(
      sessionUserId,
      (incoming) => {
        const currentSession = sessionRef.current;
        if (!currentSession || currentSession.user.id !== sessionUserId) return;

        // If already in a call on this device, show non-intrusive Call Waiting popup (or signal busy for 3rd call)
        if (callStateRef.current) {
          if (
            callStateRef.current.callId === incoming.callId ||
            callStateRef.current.peer.id === incoming.caller.id
          ) {
            return;
          }
          if (blockedUserIdsRef.current.has(incoming.caller.id)) {
            void endCallSignal(incoming.callId, "rejected");
            return;
          }
          const activePrefs = prefsRef.current;
          const activeHidden = new Set(activePrefs?.hiddenConversationIds || []);
          if (activeHidden.has(incoming.caller.id)) {
            void endCallSignal(incoming.callId, "rejected");
            return;
          }
          const activeWhoCanCall = activePrefs?.whoCanCallMe || "everyone";
          if (
            activeWhoCanCall === "nobody" ||
            (activeWhoCanCall === "contacts" &&
              !contactsRef.current.some((c) => c.user.id === incoming.caller.id))
          ) {
            void endCallSignal(incoming.callId, "rejected");
            return;
          }
          if (callWaitingRef.current) {
            if (callWaitingRef.current.callId !== incoming.callId) {
              void endCallSignal(incoming.callId, "busy");
            }
            return;
          }
          const waitingEntry = {
            callId: incoming.callId,
            callType: incoming.callType,
            caller: incoming.caller,
            createdAt: Date.now(),
          };
          callWaitingRef.current = waitingEntry;
          setCallWaiting(waitingEntry);
          const quiet = isQuietHoursActive(activePrefs);
          playCallWaitingBeep((activePrefs?.callSoundEnabled ?? true) && !quiet);
          return;
        }

        // Respect blocked users, hidden chats and Who Can Call Me privacy settings (allow incoming calls over App Lock)
        if (blockedUserIdsRef.current.has(incoming.caller.id)) {
          void endCallSignal(incoming.callId, "rejected");
          return;
        }
        const prefs = prefsRef.current;
        const hiddenIds = new Set(prefs?.hiddenConversationIds || []);
        if (hiddenIds.has(incoming.caller.id)) {
          void endCallSignal(incoming.callId, "rejected");
          return;
        }
        const whoCanCall = prefs?.whoCanCallMe || "everyone";
        if (whoCanCall === "nobody") {
          void endCallSignal(incoming.callId, "rejected");
          return;
        }
        if (
          whoCanCall === "contacts" &&
          !contactsRef.current.some((c) => c.user.id === incoming.caller.id)
        ) {
          void endCallSignal(incoming.callId, "rejected");
          return;
        }

        // Automatically add caller to this phone's contact list so both phones stay connected
        if (
          incoming.caller.id &&
          incoming.caller.id !== sessionUserId &&
          !contactsRef.current.some((c) => c.user.id === incoming.caller.id)
        ) {
          setContacts((prev) => {
            if (prev.some((c) => c.user.id === incoming.caller.id)) return prev;
            const added: ContactItem = {
              user: incoming.caller,
              isGroup: false,
              lastMessage: null,
              unreadCount: 0,
            };
            const next = [added, ...prev];
            writeCachedContacts(sessionUserId, next);
            return next;
          });
          void dbService
            .addContact(sessionToken, incoming.caller.id)
            .catch(() => {})
            .finally(() => {
              void loadContacts(sessionToken);
            });
        }

        activeCallIdRef.current = incoming.callId;
        const nextCallState = {
          peer: incoming.caller,
          callType: incoming.callType,
          direction: "incoming" as const,
          callId: incoming.callId,
        };
        callStateRef.current = nextCallState;
        setCallState(nextCallState);

        // If app is in background or phone screen is locked, raise a floating / full-screen incoming call alert
        if (isAppBackgrounded() || isAppLockedRef.current) {
          const quiet = isQuietHoursActive(prefs);
          const soundEnabled = (prefs?.callSoundEnabled ?? true) && !quiet;
          const vibrationEnabled =
            (prefs?.callVibrationEnabled ?? prefs?.vibrationEnabled ?? true) && !quiet;
          const tCall = TRANSLATIONS[languageRef.current].callModal;
          if (hasNativeIncomingCallNotification()) {
            setNativeAlertCallId(incoming.callId);
          }
          showIncomingCallOverlayNotification({
            callId: incoming.callId,
            callerId: incoming.caller.id,
            callerName: incoming.caller.name || "SUR User",
            callerPhone: incoming.caller.phone || "",
            callType: incoming.callType,
            title: incoming.caller.name || "SUR",
            body:
              incoming.callType === "video"
                ? tCall.incomingVideoCall
                : tCall.incomingCall,
            iconUrl: getVisibleAvatar(incoming.caller, sessionUserId, false) || SUR_ICON_SRC,
            soundEnabled,
            vibrationEnabled,
          });
        }
      },
      (callerId) => contactsRef.current.find((c) => c.user.id === callerId)?.user
    );

    return () => {
      unsubscribeCalls();
    };
  }, [sessionUserId, sessionToken, firebaseReady, loadContacts]);

  // Watch active Call Waiting call document so caller hang-up clears the top banner and timeout logs a single Missed call
  useEffect(() => {
    if (!callWaiting || !sessionToken || !firebaseReady || sessionToken.startsWith("local_tok_")) {
      return;
    }
    const watched = callWaiting;
    let disposed = false;

    const unsub = onSnapshot(
      doc(firebaseDb, "calls", watched.callId),
      (snap) => {
        if (disposed) return;
        const status = snap.exists() ? String(snap.data()?.status || "") : "";
        if (!snap.exists() || (status && status !== "ringing")) {
          if (callWaitingRef.current?.callId === watched.callId) {
            callWaitingRef.current = null;
            setCallWaiting(null);
          }
        }
      },
      () => {
        // Ignore transient network errors
      }
    );

    const timer = setTimeout(() => {
      if (disposed) return;
      if (callWaitingRef.current?.callId !== watched.callId) return;
      callWaitingRef.current = null;
      setCallWaiting(null);
      void endCallSignal(watched.callId, "missed");
      void dbService
        .sendMissedCallMessage(
          sessionToken,
          watched.caller.id,
          watched.callType,
          watched.callId
        )
        .then((saved) => handleMessageSentRef.current(saved))
        .catch(() => {});
    }, 25_000);

    return () => {
      disposed = true;
      unsub();
      clearTimeout(timer);
    };
  }, [callWaiting, sessionToken, firebaseReady]);

  // Sync Firebase credentials & privacy filters to native Android call watcher so incoming calls appear even when app is closed
  useEffect(() => {
    if (
      !sessionUserId ||
      !sessionToken ||
      !firebaseReady ||
      sessionToken.startsWith("local_tok_")
    ) {
      return;
    }
    const fbUser = firebaseAuth.currentUser;
    if (!fbUser) return;

    let cancelled = false;
    const syncCreds = async () => {
      try {
        const idToken = await fbUser.getIdToken();
        if (cancelled) return;
        const prefs = session?.user.preferences;
        await syncNativeCallWatchCredentials({
          uid: fbUser.uid,
          idToken,
          refreshToken: fbUser.refreshToken || "",
          apiKey: firebaseConfig.apiKey,
          projectId: firebaseConfig.projectId,
          callSoundEnabled: prefs?.callSoundEnabled ?? true,
          vibrationEnabled:
            prefs?.callVibrationEnabled ?? prefs?.vibrationEnabled ?? true,
          whoCanCallMe: prefs?.whoCanCallMe || "everyone",
          hiddenIdsCsv: (prefs?.hiddenConversationIds || []).join(","),
          contactIdsCsv: contacts
            .filter((c) => !c.isGroup && c.user.id)
            .map((c) => c.user.id)
            .join(","),
          msgSoundEnabled: prefs?.soundEnabled !== false,
          msgVibrationEnabled: prefs?.vibrationEnabled !== false,
          messageTone: prefs?.messageTone || "sur_note",
          mutedIdsCsv: (prefs?.mutedConversationIds || []).join(","),
          blockedIdsCsv: blockedUserIds.join(","),
        });
      } catch {
        // Ignore credential sync errors offline
      }
    };

    void syncCreds();
    const timer = setInterval(() => {
      void syncCreds();
    }, 30 * 60_000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [
    sessionUserId,
    sessionToken,
    firebaseReady,
    session?.user.preferences,
    contacts,
    blockedUserIds,
  ]);

  // Register and persist Android native FCM token on user's Firebase account for high-priority background push
  useEffect(() => {
    if (
      !sessionUserId ||
      !sessionToken ||
      !firebaseReady ||
      sessionToken.startsWith("local_tok_")
    ) {
      return;
    }
    let cancelled = false;
    let verifiedServerToken = "";
    let verifiedClientToken = "";
    let lastReportedError = "";
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelayMs = 6000;
    let syncInFlight = false;

    const scheduleRetry = () => {
      if (cancelled || retryTimer) return;
      const delay = retryDelayMs;
      retryDelayMs = Math.min(30_000, retryDelayMs * 2);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        void refreshAndPersist();
      }, delay);
    };

    const persistFcmToken = async (rawToken: string) => {
      const clean = (rawToken || "").trim();
      if (!clean || cancelled || syncInFlight) return;
      if (verifiedServerToken === clean && verifiedClientToken === clean) return;
      syncInFlight = true;
      try {
        const [serverOk, clientOk] = await Promise.all([
          verifiedServerToken === clean
            ? Promise.resolve(true)
            : registerPushTokenOnServer(clean).catch(() => false),
          verifiedClientToken === clean
            ? Promise.resolve(true)
            : authService
                .updatePreferences(sessionToken, {
                  fcmToken: clean,
                  fcmTokenUpdatedAt: Date.now(),
                })
                .then((updatedUser) => {
                  if (!cancelled && updatedUser) {
                    setSession((prev) =>
                      prev && prev.user.id === updatedUser.id
                        ? { ...prev, user: updatedUser }
                        : prev
                    );
                  }
                  return Boolean(updatedUser);
                })
                .catch(() => false),
        ]);
        if (serverOk) {
          verifiedServerToken = clean;
          lastReportedError = "";
        }
        if (clientOk) verifiedClientToken = clean;
        if (serverOk && clientOk) {
          retryDelayMs = 6000;
        } else {
          if (!serverOk && lastReportedError !== "server_register_failed") {
            lastReportedError = "server_register_failed";
            reportClientTokenErrorBestEffort("server_register_failed");
          }
          scheduleRetry();
        }
      } finally {
        syncInFlight = false;
      }
    };

    const refreshAndPersist = async () => {
      if (cancelled) return;
      const win = window as unknown as { __surPendingFcmToken?: string };
      if (win.__surPendingFcmToken) {
        const pending = win.__surPendingFcmToken;
        win.__surPendingFcmToken = undefined;
        await persistFcmToken(pending);
      }
      const { token: tok, error } = await getNativeFcmTokenDetailed();
      if (tok) {
        await persistFcmToken(tok);
      } else {
        if (error && error !== "no_native_plugin" && error !== lastReportedError) {
          lastReportedError = error;
          reportClientTokenErrorBestEffort(error);
        }
        if (!cancelled && !verifiedServerToken && !verifiedClientToken) {
          scheduleRetry();
        }
      }
    };

    void refreshAndPersist();

    const onFcmRefresh = (ev: Event) => {
      const token = (ev as CustomEvent<{ token?: string }>).detail?.token;
      if (token) void persistFcmToken(token);
    };
    const onForegroundOrOnline = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      retryDelayMs = 6000;
      void refreshAndPersist();
    };

    window.addEventListener("surFcmTokenRefresh", onFcmRefresh);
    window.addEventListener("online", onForegroundOrOnline);
    document.addEventListener("visibilitychange", onForegroundOrOnline);
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("surFcmTokenRefresh", onFcmRefresh);
      window.removeEventListener("online", onForegroundOrOnline);
      document.removeEventListener("visibilitychange", onForegroundOrOnline);
    };
  }, [sessionUserId, sessionToken, firebaseReady]);

  // Keep blockedUserIds synced in real-time with Firestore, local cache, instant block/unblock events, and Android native prefs
  useEffect(() => {
    if (!sessionUserId || !sessionToken) {
      blockedUserMapRef.current = {};
      blockedUserIdsRef.current = new Set();
      setBlockedUserIds([]);
      syncNativeBlockedIds([]);
      return;
    }

    const applyBlockedMap = (nextMap: Record<string, number>) => {
      blockedUserMapRef.current = nextMap;
      const ids = Object.keys(nextMap).filter(Boolean);
      blockedUserIdsRef.current = new Set(ids);
      setBlockedUserIds(ids);
      syncNativeBlockedIds(ids);
    };

    // Hydrate synchronously from local cache on mount so zero race window exists
    applyBlockedMap(dbService.getCachedBlockedMap(sessionUserId));

    let cancelled = false;
    let unsubRealtime: (() => void) | null = null;
    if (firebaseReady && !sessionToken.startsWith("local_tok_")) {
      unsubRealtime = dbService.subscribeToBlockedUsers(sessionUserId, (liveMap) => {
        if (!cancelled) applyBlockedMap(liveMap);
      });
    } else {
      dbService
        .fetchBlockedUsers(sessionToken)
        .then((list) => {
          if (cancelled) return;
          const map: Record<string, number> = {};
          for (const u of list) {
            if (u.id) map[u.id] = blockedUserMapRef.current[u.id] || Date.now();
          }
          applyBlockedMap(map);
        })
        .catch(() => {});
    }

    const handleBlockedEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<BlockedUsersEventDetail>).detail;
      if (detail?.targetUserId) {
        if (detail.action === "block") {
          const nextBlockedAt = detail.blockedAt || Date.now();
          const nextMap = {
            ...blockedUserMapRef.current,
            [detail.targetUserId]: nextBlockedAt,
          };
          applyBlockedMap(nextMap);
          const targetId = detail.targetUserId;
          setMessagesByPeer((prev) => {
            const existing = prev[targetId];
            if (!existing) return prev;
            const filtered = existing.filter(
              (m) => m.senderId === sessionUserId || m.createdAt < nextBlockedAt
            );
            return filtered.length === existing.length
              ? prev
              : { ...prev, [targetId]: filtered };
          });
          setContacts((prev) =>
            prev.map((c) =>
              c.user.id === targetId ? { ...c, unreadCount: 0 } : c
            )
          );
          return;
        }
        if (detail.action === "unblock") {
          const nextMap = { ...blockedUserMapRef.current };
          delete nextMap[detail.targetUserId];
          applyBlockedMap(nextMap);
          return;
        }
      }
      dbService
        .fetchBlockedUsers(sessionToken)
        .then((list) => {
          if (cancelled) return;
          const map: Record<string, number> = {};
          for (const u of list) {
            if (u.id) map[u.id] = blockedUserMapRef.current[u.id] || 0;
          }
          applyBlockedMap(map);
        })
        .catch(() => {});
    };

    window.addEventListener(BLOCKED_USERS_CHANGED_EVENT, handleBlockedEvent);
    return () => {
      cancelled = true;
      window.removeEventListener(BLOCKED_USERS_CHANGED_EVENT, handleBlockedEvent);
      unsubRealtime?.();
    };
  }, [sessionUserId, sessionToken, firebaseReady]);

  // Handle Answer / Decline actions triggered from Android Full-Screen IncomingCallActivity or floating heads-up banner
  useEffect(() => {
    if (!sessionUserId) return;

    const applyNativeCallAction = (payload: PendingNativeCallAction | null | undefined) => {
      if (!payload || !payload.callId) return;
      dismissIncomingCallOverlayNotification(payload.callId);

      if (payload.action === "decline") {
        void endCallSignal(payload.callId, "rejected");
        const callerId = (payload.callerId || "").trim();
        if (
          callerId &&
          !callerId.startsWith("grp_") &&
          sessionToken &&
          !blockedUserIdsRef.current.has(callerId)
        ) {
          const callKind = payload.callType === "video" ? "video" : "audio";
          void dbService
            .sendDeclinedCallMessage(sessionToken, callerId, callKind, payload.callId)
            .then((saved) => handleMessageSent(saved))
            .catch(() => {});
        }
        if (
          callStateRef.current?.callId === payload.callId ||
          activeCallIdRef.current === payload.callId
        ) {
          activeCallIdRef.current = null;
          callStateRef.current = null;
          setCallState(null);
        }
        return;
      }

      const callerIdFromPayload = (payload.callerId || "").trim();
      if (
        callerIdFromPayload &&
        !callerIdFromPayload.startsWith("grp_") &&
        blockedUserIdsRef.current.has(callerIdFromPayload)
      ) {
        void endCallSignal(payload.callId, "rejected");
        return;
      }

      const shouldAutoAccept = payload.action === "accept";
      if (shouldAutoAccept) {
        surCallEngine.recordAnswerTapped(payload.callId, payload.answerTappedAt);
      }
      if (callStateRef.current?.callId === payload.callId) {
        const nextType =
          payload.callType === "video" ? ("video" as const) : callStateRef.current.callType;
        const needsTypeUpdate = nextType !== callStateRef.current.callType;
        if (shouldAutoAccept) {
          if (!callStateRef.current.autoAccept || needsTypeUpdate) {
            const updated = {
              ...callStateRef.current,
              callType: nextType,
              autoAccept: true,
            };
            callStateRef.current = updated;
            setCallState(updated);
          } else {
            void surCallEngine.acceptIncoming();
          }
        } else if (needsTypeUpdate) {
          const updated = { ...callStateRef.current, callType: nextType };
          callStateRef.current = updated;
          setCallState(updated);
        }
        return;
      }

      const matchedContact = payload.callerId
        ? contactsRef.current.find((c) => c.user.id === payload.callerId)?.user
        : undefined;
      const callerUser: User = matchedContact || {
        id: payload.callerId || `caller_${payload.callId}`,
        name: payload.callerName || "SUR User",
        phone: payload.callerPhone || "",
        countryCode: "",
        avatar: "",
        status: "Available on SUR",
        preferredLanguage: "en",
        online: true,
        createdAt: Date.now(),
        lastSeenAt: Date.now(),
      };

      activeCallIdRef.current = payload.callId;
      const nextState = {
        peer: callerUser,
        callType: payload.callType === "video" ? ("video" as const) : ("audio" as const),
        direction: "incoming" as const,
        callId: payload.callId,
        autoAccept: shouldAutoAccept,
      };
      callStateRef.current = nextState;
      setCallState(nextState);
    };

    const win = window as unknown as { __surPendingCallAction?: PendingNativeCallAction };
    if (win.__surPendingCallAction) {
      const cached = win.__surPendingCallAction;
      win.__surPendingCallAction = undefined;
      applyNativeCallAction(cached);
    }

    void consumePendingNativeCallAction().then((pending) => {
      if (pending) applyNativeCallAction(pending);
    });

    const handleCallActionEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<PendingNativeCallAction>).detail;
      if (win.__surPendingCallAction) {
        win.__surPendingCallAction = undefined;
      }
      applyNativeCallAction(detail);
    };
    const handleRemoteCallEnd = (ev: Event) => {
      const detail = (ev as CustomEvent<{ callId?: string; reason?: string }>).detail;
      const endedCallId = (detail?.callId || "").trim();
      if (!endedCallId) return;
      if (
        callStateRef.current?.callId === endedCallId ||
        activeCallIdRef.current === endedCallId
      ) {
        void surCallEngine.endCall(undefined, detail?.reason || "remote_cancelled");
        dismissIncomingCallOverlayNotification(endedCallId);
        activeCallIdRef.current = null;
        callStateRef.current = null;
        setCallState(null);
      }
    };
    window.addEventListener("surIncomingCallAction", handleCallActionEvent);
    window.addEventListener("surRemoteCallEnd", handleRemoteCallEnd);
    return () => {
      window.removeEventListener("surIncomingCallAction", handleCallActionEvent);
      window.removeEventListener("surRemoteCallEnd", handleRemoteCallEnd);
    };
  }, [sessionUserId]);

  // Surface any crash report captured by JS ErrorBoundary or Android ActivityManager exit reasons
  useEffect(() => {
    let active = true;
    void getPendingCrashReport().then((report) => {
      if (active && report) {
        setCrashReport(report);
      }
    });
    const prevEndReason = sanitizeUserFacingCallEndReason(consumeLastCallEndReason());
    if (prevEndReason) {
      setCallEndReasonToast(prevEndReason);
    }
    return () => {
      active = false;
    };
  }, []);

  // Real-time Active Devices & Remote Logout enforcement (immediately drops revoked devices to Login screen)
  useEffect(() => {
    void initDeviceSessionIdentity();
    if (!sessionUserId || !sessionToken || !firebaseReady) return;

    const unsubscribe = authService.subscribeToSessionUpdates(
      sessionUserId,
      sessionToken,
      {
        onPreferencesUpdated: (nextPrefs) => {
          setSession((prev) => {
            if (!prev || prev.user.id !== sessionUserId) return prev;
            const prevJson = JSON.stringify(prev.user.preferences?.activeSessions || []);
            const nextJson = JSON.stringify(nextPrefs.activeSessions || []);
            const prevRevoked = JSON.stringify(prev.user.preferences?.revokedSessionIds || []);
            const nextRevoked = JSON.stringify(nextPrefs.revokedSessionIds || []);
            if (prevJson === nextJson && prevRevoked === nextRevoked) return prev;
            return {
              ...prev,
              user: {
                ...prev.user,
                preferences: {
                  ...DEFAULT_PREFERENCES,
                  ...(prev.user.preferences || {}),
                  activeSessions: nextPrefs.activeSessions,
                  revokedSessionIds: nextPrefs.revokedSessionIds,
                },
              },
            };
          });
        },
        onSessionRevoked: (_reason) => {
          // Immediately shut down ongoing calls, ringtones, notifications, chat state, and real-time listeners
          const activeId = activeCallIdRef.current || callStateRef.current?.callId;
          if (activeId) {
            void endCallSignal(activeId, "ended", true);
            activeCallIdRef.current = null;
          }
          clearNativeCallWatchCredentials();
          dismissIncomingCallOverlayNotification();
          cleanupSessionResourcesOnLogout({
            broadcastCallEnd: Boolean(callStateRef.current),
            clearLocalNonce: true,
          });
          pendingQueueRef.current = [];
          setCallState(null);
          setActivePeerId(null);
          setContacts([]);
          setMessagesByPeer({});
          setProfileOpen(false);
          setPlusMenuOpen(false);
          setIsAppLocked(false);
          setHiddenFolderOpen(false);
          setHiddenBarRevealed(false);
          const currentLang = sessionRef.current?.user.preferredLanguage || language;
          setSessionNotice(TRANSLATIONS[currentLang].signedOutElsewhereNotice);
          setSession(null);
        },
      }
    );

    const handleActiveHeartbeat = () => {
      if (document.visibilityState === "hidden") return;
      const tok = sessionRef.current?.token;
      if (tok) {
        void authService.touchActiveSession(tok);
      }
    };

    document.addEventListener("visibilitychange", handleActiveHeartbeat);
    window.addEventListener("focus", handleActiveHeartbeat);

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", handleActiveHeartbeat);
      window.removeEventListener("focus", handleActiveHeartbeat);
    };
  }, [sessionUserId, sessionToken, firebaseReady, language]);

  const handleAuthenticated = (authSession: AuthSession) => {
    setPendingTwoStepSession(null);
    setSessionNotice("");
    pendingQueueRef.current = [];
    setMessagesByPeer({});
    setCallState(null);
    setSession(authSession);
    setContacts(
      readCachedContacts(
        authSession.user.id,
        authSession.user.preferences?.deletedContactIds
      )
    );
    setLanguage(authSession.user.preferredLanguage || language);
    setActiveTab("chats");
    setActivePeerId(null);
    const prefs = authSession.user.preferences;
    // Enforce Privacy Chat auto-delete rules on re-login while restoring normal chats, contacts & profile
    void dbService
      .enforcePrivacyChatRetention(authSession.token, prefs)
      .then(() => loadContacts(authSession.token))
      .catch(() => {});
    if (prefs?.appLockEnabled && prefs.appLockDigest) {
      saveLocalAppLock(authSession.user.id, {
        enabled: true,
        method: prefs.appLockMethod || "pin",
        digest: prefs.appLockDigest,
      });
    }
    if (prefs?.hiddenLockEnabled && prefs.hiddenLockDigest) {
      saveLocalHiddenLock(authSession.user.id, {
        enabled: true,
        method: prefs.hiddenLockMethod || "pin",
        digest: prefs.hiddenLockDigest,
      });
    }
    setIsAppLocked(false);
  };

  const showDeleteSuccessToast = useCallback(() => {
    if (deleteToastTimerRef.current) {
      clearTimeout(deleteToastTimerRef.current);
    }
    setShowDeleteToast(true);
    deleteToastTimerRef.current = setTimeout(() => {
      setShowDeleteToast(false);
      deleteToastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (deleteToastTimerRef.current) {
        clearTimeout(deleteToastTimerRef.current);
      }
    };
  }, []);

  const handleOpenChat = useCallback(
    (peerId: string) => {
      // Re-show thread in All Chats when user explicitly opens this chat
      const currentUid = sessionRef.current?.user.id;
      if (currentUid && dismissedChatsRef.current[peerId]) {
        const nextDismissed = { ...dismissedChatsRef.current };
        delete nextDismissed[peerId];
        dismissedChatsRef.current = nextDismissed;
        writeDismissedChats(currentUid, nextDismissed);
        setDismissedChatsVersion((v) => v + 1);
        const tok = sessionRef.current?.token;
        if (tok) {
          void authService
            .updatePreferences(tok, { dismissedChatIds: nextDismissed })
            .catch(() => {});
        }
      }
      // Navigate and clear unread optimistically on frame 0 for instant response
      setActivePeerId(peerId);
      setActiveTab("chats");
      setIncomingBanner((cur) => (cur?.peerId === peerId ? null : cur));
      clearNativeMessageNotifications(peerId);
      setContacts((prev) =>
        prev.map((c) => (c.user.id === peerId && c.unreadCount > 0 ? { ...c, unreadCount: 0 } : c))
      );
      const currentToken = sessionRef.current?.token;
      if (currentToken) {
        queueMicrotask(() => {
          void loadMessagesForPeer(currentToken, peerId);
        });
      }
    },
    [loadMessagesForPeer]
  );

  const handleRestoreAndOpenUser = useCallback(
    (user: User) => {
      const currentSession = sessionRef.current;
      if (!currentSession || !user?.id) return;
      const peerId = user.id;

      // Clear peerId from in-memory deletedContactIds immediately so loadContacts never filters it out
      const prevPrefs = prefsRef.current || currentSession.user.preferences || DEFAULT_PREFERENCES;
      const hadDeleted = (prevPrefs.deletedContactIds || []).includes(peerId);
      if (hadDeleted) {
        prefsRef.current = {
          ...prevPrefs,
          deletedContactIds: (prevPrefs.deletedContactIds || []).filter((id) => id !== peerId),
        };
        setSession((prev) => {
          if (!prev) return null;
          const prefs = prev.user.preferences || DEFAULT_PREFERENCES;
          if (!(prefs.deletedContactIds || []).includes(peerId)) return prev;
          return {
            ...prev,
            user: {
              ...prev.user,
              preferences: {
                ...prefs,
                deletedContactIds: (prefs.deletedContactIds || []).filter((id) => id !== peerId),
              },
            },
          };
        });
      }

      // Optimistically ensure ContactItem exists so activeContact is never null
      const alreadyInContacts = contactsRef.current.some((c) => c.user.id === peerId);
      if (!alreadyInContacts) {
        const now = Date.now();
        const optimisticItem: ContactItem = {
          user: {
            ...user,
            name: user.name || user.phone || "SUR User",
            phone: user.phone || "",
            avatar: user.avatar || "",
            createdAt: user.createdAt || now,
            lastSeenAt: user.lastSeenAt || now,
          },
          isGroup: false,
          lastMessage: null,
          unreadCount: 0,
        };
        setContacts((prev) => {
          if (prev.some((c) => c.user.id === peerId)) return prev;
          const next = [optimisticItem, ...prev];
          writeCachedContacts(currentSession.user.id, next);
          return next;
        });
      }

      handleOpenChat(peerId);

      // Persist re-add & remove local/Firestore tombstone in the background
      if (!alreadyInContacts || hadDeleted || dbService.isContactDeleted(currentSession.user.id, peerId)) {
        void dbService
          .addContact(currentSession.token, peerId)
          .then(() => loadContacts(currentSession.token))
          .catch(() => {});
      }
    },
    [handleOpenChat, loadContacts]
  );

  // Check & request all 4 required permissions (Notification, Mic, Camera, Lockscreen/Overlay) right after login & remind if missing on app open
  useEffect(() => {
    if (!sessionUserId) {
      permissionsDismissedThisSessionRef.current = false;
      setPermissionsModalOpen(false);
      setPermissionStatus(null);
      return;
    }
    if (!firebaseReady) return;
    let active = true;

    const refreshPermissionStatus = async (allowAutoOpen: boolean) => {
      const next = await checkAllAppPermissions();
      if (!active) return;
      if (!next.isNative || next.allGranted) {
        setPermissionStatus(next);
        setPermissionsModalOpen(false);
        return;
      }
      setPermissionStatus(next);
      if (
        allowAutoOpen &&
        !permissionsDismissedThisSessionRef.current &&
        !callStateRef.current &&
        !activeCallIdRef.current &&
        !isAppLockedRef.current
      ) {
        setPermissionsModalOpen(true);
      }
    };

    const timer = setTimeout(() => {
      void refreshPermissionStatus(true);
    }, 450);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshPermissionStatus(false);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    let capHandle: { remove?: () => void } | null = null;
    try {
      const capApp = (
        window as unknown as {
          Capacitor?: {
            Plugins?: {
              App?: {
                addListener?: (
                  event: string,
                  cb: (state: { isActive: boolean }) => void
                ) => { remove?: () => void };
              };
            };
          };
        }
      )?.Capacitor?.Plugins?.App;
      if (capApp?.addListener) {
        capHandle = capApp.addListener("appStateChange", ({ isActive }) => {
          if (isActive) {
            void refreshPermissionStatus(false);
          }
        });
      }
    } catch {
      // Ignore on pure web
    }

    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
      try {
        capHandle?.remove?.();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [sessionUserId, firebaseReady]);

  // Open specific chat directly when user taps an Android notification
  useEffect(() => {
    if (!sessionUserId || !firebaseReady) return;
    const win = window as unknown as { __surPendingNotificationPeerId?: string };
    const openFromNotification = (peerId?: string) => {
      if (!peerId || typeof peerId !== "string") return;
      win.__surPendingNotificationPeerId = undefined;
      setProfileOpen(false);
      setPlusMenuOpen(false);
      setHiddenFolderOpen(false);
      handleOpenChat(peerId);
    };

    if (win.__surPendingNotificationPeerId) {
      openFromNotification(win.__surPendingNotificationPeerId);
    }

    const handleNotificationEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ peerId?: string }>).detail;
      openFromNotification(detail?.peerId);
    };
    window.addEventListener("surOpenPeerFromNotification", handleNotificationEvent);
    return () => {
      window.removeEventListener("surOpenPeerFromNotification", handleNotificationEvent);
    };
  }, [sessionUserId, firebaseReady, handleOpenChat]);

  const handleQueueMessage = (pending: Message) => {
    if (!pendingQueueRef.current.some((p) => p.id === pending.id)) {
      pendingQueueRef.current.push(pending);
    }
    setMessagesByPeer((prev) => {
      const existing = prev[pending.receiverId] || [];
      if (existing.some((m) => m.id === pending.id)) return prev;
      return { ...prev, [pending.receiverId]: [...existing, pending] };
    });
  };

  const handleMessageSent = (msg: Message, tempId?: string) => {
    if (!session) return;
    pendingQueueRef.current = pendingQueueRef.current.filter(
      (p) => p.id !== tempId && p.id !== msg.id && !isSameOptimisticMessage(p, msg)
    );
    const peerId = msg.receiverId;
    if (dismissedChatsRef.current[peerId]) {
      const nextDismissed = { ...dismissedChatsRef.current };
      delete nextDismissed[peerId];
      dismissedChatsRef.current = nextDismissed;
      writeDismissedChats(session.user.id, nextDismissed);
      setDismissedChatsVersion((v) => v + 1);
      void authService
        .updatePreferences(session.token, { dismissedChatIds: nextDismissed })
        .catch(() => {});
    }
    setMessagesByPeer((prev) => {
      const existing = prev[peerId] || [];
      let replaced = false;
      const next: Message[] = [];
      for (const m of existing) {
        if (m.id === tempId || m.id === msg.id || isSameOptimisticMessage(m, msg)) {
          if (!replaced) {
            next.push(msg);
            replaced = true;
          }
          continue;
        }
        next.push(m);
      }
      if (!replaced) {
        next.push(msg);
      }
      return { ...prev, [peerId]: next };
    });
    setContacts((prev) =>
      prev.map((c) =>
        c.user.id === peerId
          ? {
              ...c,
              lastMessage: {
                id: msg.id,
                senderId: msg.senderId,
                receiverId: msg.receiverId,
                senderName: msg.senderName,
                isGroup: msg.isGroup,
                type: msg.type,
                text: msg.text,
                durationSec: msg.durationSec,
                callType: msg.callType,
                fileName: msg.fileName,
                status: msg.status,
                createdAt: msg.createdAt,
                isPrivate: msg.isPrivate,
              },
            }
          : c
      )
    );
  };
  handleMessageSentRef.current = handleMessageSent;

  const handleUserUpdated = (updatedUser: User) => {
    const prefs = updatedUser.preferences;
    if (prefs?.appLockEnabled && prefs.appLockDigest) {
      saveLocalAppLock(updatedUser.id, {
        enabled: true,
        method: prefs.appLockMethod || "pin",
        digest: prefs.appLockDigest,
      });
    } else if (prefs && prefs.appLockEnabled === false) {
      clearLocalAppLock(updatedUser.id);
    }
    if (prefs?.hiddenLockEnabled && prefs.hiddenLockDigest) {
      saveLocalHiddenLock(updatedUser.id, {
        enabled: true,
        method: prefs.hiddenLockMethod || "pin",
        digest: prefs.hiddenLockDigest,
      });
    } else if (prefs && prefs.hiddenLockEnabled === false) {
      clearLocalHiddenLock(updatedUser.id);
    }
    setSession((prev) => (prev ? { ...prev, user: updatedUser } : null));
    const pinnedList = prefs?.pinnedConversationIds || [];
    setContacts((prev) =>
      [...prev].sort((a, b) => {
        const pa = pinnedList.includes(a.user.id) ? 0 : 1;
        const pb = pinnedList.includes(b.user.id) ? 0 : 1;
        if (pa !== pb) return pa - pb;
        const ta = a.lastMessage ? a.lastMessage.createdAt : a.user.createdAt;
        const tb = b.lastMessage ? b.lastMessage.createdAt : b.user.createdAt;
        return tb - ta;
      })
    );
  };

  const handleDeleteChatFromList = useCallback(
    async (peerId: string) => {
      if (!session) return;
      const deleteTask = dbService.deleteContact(session.token, peerId).catch(() => {});
      const prevPrefs = prefsRef.current || session.user.preferences || DEFAULT_PREFERENCES;
      const syncTimers = { ...(prevPrefs.autoDeleteTimers || {}) };
      delete syncTimers[peerId];
      const syncDeleted = Array.from(
        new Set([...(prevPrefs.deletedContactIds || []), peerId])
      );
      prefsRef.current = {
        ...prevPrefs,
        deletedContactIds: syncDeleted,
        pinnedConversationIds: (prevPrefs.pinnedConversationIds || []).filter(
          (id) => id !== peerId
        ),
        mutedConversationIds: (prevPrefs.mutedConversationIds || []).filter(
          (id) => id !== peerId
        ),
        privacyConversationIds: (prevPrefs.privacyConversationIds || []).filter(
          (id) => id !== peerId
        ),
        hiddenConversationIds: (prevPrefs.hiddenConversationIds || []).filter(
          (id) => id !== peerId
        ),
        autoDeleteTimers: syncTimers,
      };
      setSession((prev) => {
        if (!prev) return null;
        const prefs = prev.user.preferences || DEFAULT_PREFERENCES;
        const nextTimers = { ...(prefs.autoDeleteTimers || {}) };
        delete nextTimers[peerId];
        const nextDeleted = Array.from(
          new Set([...(prefs.deletedContactIds || []), peerId])
        );
        return {
          ...prev,
          user: {
            ...prev.user,
            preferences: {
              ...prefs,
              deletedContactIds: nextDeleted,
              pinnedConversationIds: (prefs.pinnedConversationIds || []).filter(
                (id) => id !== peerId
              ),
              mutedConversationIds: (prefs.mutedConversationIds || []).filter(
                (id) => id !== peerId
              ),
              privacyConversationIds: (prefs.privacyConversationIds || []).filter(
                (id) => id !== peerId
              ),
              hiddenConversationIds: (prefs.hiddenConversationIds || []).filter(
                (id) => id !== peerId
              ),
              autoDeleteTimers: nextTimers,
            },
          },
        };
      });
      recentCreatedGroupsRef.current.delete(peerId);
      setContacts((prev) => {
        const next = prev.filter((c) => c.user.id !== peerId);
        writeCachedContacts(session.user.id, next);
        return next;
      });
      setMessagesByPeer((prev) => {
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
      setActivePeerId((cur) => (cur === peerId ? null : cur));
      showDeleteSuccessToast();
      void deleteTask.finally(() => {
        void loadContacts(session.token);
      });
    },
    [session, loadContacts, showDeleteSuccessToast]
  );

  const handleDismissChatThread = useCallback(
    async (peerId: string, isGroup?: boolean) => {
      if (!session) return;
      const now = Date.now();
      const nextDismissed = {
        ...readDismissedChats(session.user.id),
        ...dismissedChatsRef.current,
        [peerId]: now,
      };
      dismissedChatsRef.current = nextDismissed;
      writeDismissedChats(session.user.id, nextDismissed);
      setDismissedChatsVersion((v) => v + 1);

      const prevPrefs = prefsRef.current || session.user.preferences || DEFAULT_PREFERENCES;
      prefsRef.current = {
        ...prevPrefs,
        dismissedChatIds: nextDismissed,
        hiddenConversationIds: (prevPrefs.hiddenConversationIds || []).filter(
          (id) => id !== peerId
        ),
        pinnedConversationIds: (prevPrefs.pinnedConversationIds || []).filter(
          (id) => id !== peerId
        ),
      };
      setSession((prev) => {
        if (!prev) return null;
        const prefs = prev.user.preferences || DEFAULT_PREFERENCES;
        return {
          ...prev,
          user: {
            ...prev.user,
            preferences: {
              ...prefs,
              dismissedChatIds: nextDismissed,
              hiddenConversationIds: (prefs.hiddenConversationIds || []).filter(
                (id) => id !== peerId
              ),
              pinnedConversationIds: (prefs.pinnedConversationIds || []).filter(
                (id) => id !== peerId
              ),
            },
          },
        };
      });
      recentCreatedGroupsRef.current.delete(peerId);
      setMessagesByPeer((prev) => {
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
      setActivePeerId((cur) => (cur === peerId ? null : cur));
      showDeleteSuccessToast();

      // Clear only conversation history for direct chats; never delete the contact or SUR ID
      void authService
        .updatePreferences(session.token, {
          dismissedChatIds: nextDismissed,
          hiddenConversationIds: prefsRef.current.hiddenConversationIds,
          pinnedConversationIds: prefsRef.current.pinnedConversationIds,
        })
        .catch(() => {});
      if (!isGroup) {
        void dbService.clearChatHistory(session.token, peerId).catch(() => {});
      }
    },
    [session, showDeleteSuccessToast]
  );

  const dismissedMap = useMemo(
    () => ({
      ...(session?.user.id ? readDismissedChats(session.user.id) : {}),
      ...(session?.user.preferences?.dismissedChatIds || {}),
      ...dismissedChatsRef.current,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session?.user.id, session?.user.preferences?.dismissedChatIds, dismissedChatsVersion]
  );

  const isChatDismissed = useCallback(
    (c: ContactItem) => {
      const dismissedAt = dismissedMap[c.user.id];
      if (!dismissedAt) return false;
      const lastTs = c.lastMessage?.createdAt ?? 0;
      return lastTs <= dismissedAt;
    },
    [dismissedMap]
  );

  const hiddenSet = useMemo(
    () => new Set(session?.user.preferences?.hiddenConversationIds || []),
    [session?.user.preferences?.hiddenConversationIds]
  );

  const visibleContacts = useMemo(
    () => contacts.filter((c) => !hiddenSet.has(c.user.id) && !isChatDismissed(c)),
    [contacts, hiddenSet, isChatDismissed]
  );

  const hiddenContacts = useMemo(
    () => contacts.filter((c) => hiddenSet.has(c.user.id) && !isChatDismissed(c)),
    [contacts, hiddenSet, isChatDismissed]
  );

  const handleHiddenFolderOpenChange = useCallback(
    (open: boolean) => {
      setHiddenFolderOpen(open);
      if (!open) {
        setActivePeerId((cur) => (cur && hiddenSet.has(cur) ? null : cur));
      }
    },
    [hiddenSet]
  );

  const unreadTotal = useMemo(
    () => visibleContacts.reduce((sum, c) => sum + c.unreadCount, 0),
    [visibleContacts]
  );

  const activeContact = useMemo(
    () => contacts.find((c) => c.user.id === activePeerId) || null,
    [contacts, activePeerId]
  );

  if (restoringSession) {
    return (
      <div className="h-full w-full bg-[#167BE0] flex flex-col items-center justify-center">
        <img
          src={surSplashLogoAsset}
          alt="SUR"
          className="w-32 h-32 sm:w-36 sm:h-36 object-contain border-0 select-none"
        />
      </div>
    );
  }

  const exitToastNode = showExitToast ? (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-full bg-slate-900/90 text-white text-xs font-medium shadow-lg whitespace-nowrap pointer-events-none"
    >
      {TRANSLATIONS[language].exitPrompt}
    </div>
  ) : null;

  const crashReportNode = crashReport ? (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[200] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Last Crash Report
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {crashReport.source} · Build {crashReport.build}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCrashReport(null);
              setCrashDetailsOpen(false);
              void dismissCrashReport();
            }}
            aria-label="Dismiss"
            className="w-7 h-7 rounded-full hover:bg-slate-100 text-slate-400 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="text-xs text-red-700 bg-red-50 border border-red-200/80 rounded-xl p-2.5 break-words font-medium">
          {crashReport.summary}
        </div>
        {crashReport.details && (
          <div>
            <button
              type="button"
              onClick={() => setCrashDetailsOpen((v) => !v)}
              className="text-xs font-semibold text-[#167BE0]"
            >
              {crashDetailsOpen ? "Hide details" : "Show details"}
            </button>
            {crashDetailsOpen && (
              <pre className="mt-1.5 max-h-40 overflow-auto text-[10px] leading-relaxed bg-slate-900 text-slate-100 rounded-xl p-2.5 whitespace-pre-wrap break-words">
                {crashReport.details}
              </pre>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            setCrashReport(null);
            setCrashDetailsOpen(false);
            void dismissCrashReport();
          }}
          className="w-full h-9 rounded-xl bg-[#167BE0] text-white text-xs font-semibold"
        >
          OK
        </button>
      </div>
    </div>
  ) : null;

  if (!session) {
    return (
      <>
        <AuthScreen
          language={language}
          sessionNotice={sessionNotice}
          initialTwoStepSession={pendingTwoStepSession}
          onDismissNotice={() => setSessionNotice("")}
          onCancelTwoStep={() => setPendingTwoStepSession(null)}
          onChangeLanguage={setLanguage}
          onAuthenticated={handleAuthenticated}
        />
        {crashReportNode}
        {exitToastNode}
      </>
    );
  }

  const t = TRANSLATIONS[language];

  return (
    <div className="sur-app-shell h-full w-full bg-slate-100 flex overflow-hidden">
      {/* Left Navigation Column */}
      <aside
        className={`sur-app-chrome ${
          activeContact ? "hidden md:flex" : "flex"
        } w-full md:w-[375px] lg:w-[405px] shrink-0 flex-col bg-white md:border-e border-slate-200/80 h-full relative`}
      >
        {/* Flat Soft International Blue SUR Header on Chats tab only */}
        {activeTab === "chats" && (
          <header className="relative z-10 bg-[#167BE0] shadow-[0_1px_4px_rgba(15,23,42,0.10)] pt-safe shrink-0">
            <div className="px-4 py-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab("chats")}
                aria-label={t.chats.homeAriaLabel}
                className="inline-flex items-center h-[46px] focus:outline-none shrink-0"
              >
                <SurHeaderLogo language={language} />
              </button>

              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-label={session.user.name}
                className="w-[46px] h-[46px] rounded-full overflow-hidden border-[3px] border-white shadow-[0_2px_10px_rgba(0,0,0,0.18)] active:scale-95 transition-transform focus:outline-none shrink-0 bg-white/20 flex items-center justify-center"
              >
                <Avatar
                  name={session.user.name}
                  src={session.user.avatar}
                  size="header"
                  imgClassName="object-[50%_30%] scale-[1.22]"
                />
              </button>
            </div>
          </header>
        )}

        {/* Body Content (Keep ChatsTab mounted for 0ms instant tab return) */}
        <div className="flex-1 flex flex-col min-h-0 bg-white overflow-hidden">
          <div className={activeTab === "chats" ? "flex-1 flex flex-col min-h-0" : "hidden"}>
            <ChatsTab
              token={session.token}
              currentUser={session.user}
              contacts={visibleContacts}
              hiddenContacts={hiddenContacts}
              activePeerId={activePeerId}
              pinnedIds={session.user.preferences?.pinnedConversationIds}
              mutedIds={session.user.preferences?.mutedConversationIds}
              hiddenBarRevealed={hiddenBarRevealed}
              onHiddenBarRevealedChange={setHiddenBarRevealed}
              hiddenFolderOpen={hiddenFolderOpen}
              onHiddenFolderOpenChange={handleHiddenFolderOpenChange}
              language={language}
              onSelectChat={handleOpenChat}
              onStartCall={(peer) => startOutgoingCall(peer, "audio")}
              onOpenPlusMenu={() => setPlusMenuOpen(true)}
              onUserUpdated={handleUserUpdated}
              onDeleteChat={handleDismissChatThread}
            />
          </div>

          {activeTab === "status" && (
            <Suspense fallback={<div className="flex-1 bg-[#EEF2F6]" />}>
              <StatusTab
                token={session.token}
                currentUser={session.user}
                contacts={contacts}
                language={language}
                lowDataMode={lowDataMode}
                onSelectUserChat={handleOpenChat}
                onMessageSent={(msg) => handleMessageSent(msg)}
              />
            </Suspense>
          )}

          {activeTab === "search" && (
            <Suspense fallback={<div className="flex-1 bg-white" />}>
              <SearchContactsTab
                token={session.token}
                currentUserId={session.user.id}
                contacts={visibleContacts}
                hiddenIds={session.user.preferences?.hiddenConversationIds}
                language={language}
                onSelectChat={handleOpenChat}
                onOpenUser={handleRestoreAndOpenUser}
                onStartCall={(peer) => startOutgoingCall(peer, "audio")}
                onRefreshContacts={() => loadContacts(session.token)}
                onBackToChats={() => setActiveTab("chats")}
              />
            </Suspense>
          )}

          {/* Desktop Inline Bottom 3-Tab Bar (Chats | Status | Search) */}
          <div className="hidden md:block">
            <BottomNav
              activeTab={activeTab}
              unreadTotal={unreadTotal}
              language={language}
              onChangeTab={setActiveTab}
              desktopInline
            />
          </div>
        </div>
      </aside>

      {/* Mobile Fixed Bottom 3-Tab Bar (Chats | Status | Search) */}
      {!activeContact && (
        <div className="sur-app-chrome md:hidden">
          <BottomNav
            activeTab={activeTab}
            unreadTotal={unreadTotal}
            language={language}
            onChangeTab={setActiveTab}
          />
        </div>
      )}

      {/* Right Main Pane: Active ChatRoom or Desktop Empty State */}
      <main
        className={`sur-app-chrome ${
          activeContact ? "flex" : "hidden md:flex"
        } flex-1 flex-col min-w-0 h-full bg-[#F5F7FB]`}
      >
        {activeContact ? (
          <Suspense fallback={<div className="flex-1 bg-[#F5F7FB]" />}>
            <ChatRoom
              token={session.token}
              currentUser={session.user}
              peer={activeContact.user}
              isGroup={activeContact.isGroup}
              messages={messagesByPeer[activeContact.user.id] || []}
              contacts={contacts}
              language={language}
              lowDataMode={lowDataMode}
              autoDownloadMedia={session.user.preferences?.autoDownloadMedia}
              chatBackground={session.user.preferences?.chatBackground}
              chatFontSize={session.user.preferences?.chatFontSize}
              translationLanguage={session.user.preferences?.translationLanguage}
              autoTranslateIncoming={session.user.preferences?.autoTranslateIncoming}
              onBack={() => setActivePeerId(null)}
              onStartCall={(peer, callType = "audio") =>
                startOutgoingCall(peer, callType)
              }
              onQueueMessage={handleQueueMessage}
              onMessageSent={handleMessageSent}
              onDeleteMessage={(peerId, messageId) => {
                pendingQueueRef.current = pendingQueueRef.current.filter(
                  (p) => p.id !== messageId
                );
                setMessagesByPeer((prev) => {
                  const existing = prev[peerId] || [];
                  return {
                    ...prev,
                    [peerId]: existing.filter((m) => m.id !== messageId),
                  };
                });
                loadContacts(session.token);
              }}
              onUserUpdated={handleUserUpdated}
              onClearMessages={(peerId) => {
                setMessagesByPeer((prev) => ({ ...prev, [peerId]: [] }));
                setContacts((prev) =>
                  prev.map((c) =>
                    c.user.id === peerId ? { ...c, lastMessage: null, unreadCount: 0 } : c
                  )
                );
              }}
              onClearPrivateMessages={(peerId, extraPrivateIds = []) => {
                const extraSet = new Set(extraPrivateIds);
                pendingQueueRef.current = pendingQueueRef.current.filter(
                  (p) => !(p.receiverId === peerId && (p.isPrivate || extraSet.has(p.id)))
                );
                const currentList = messagesByPeerRef.current[peerId] || [];
                const remaining = currentList.filter(
                  (m) => !m.isPrivate && !extraSet.has(m.id)
                );
                const latestNormal =
                  remaining.length > 0 ? remaining[remaining.length - 1] : null;
                setMessagesByPeer((prev) => {
                  const list = prev[peerId] || [];
                  return {
                    ...prev,
                    [peerId]: list.filter((m) => !m.isPrivate && !extraSet.has(m.id)),
                  };
                });
                setContacts((prev) => {
                  const next = prev.map((c) => {
                    if (c.user.id !== peerId) return c;
                    return {
                      ...c,
                      lastMessage: latestNormal
                        ? {
                            id: latestNormal.id,
                            senderId: latestNormal.senderId,
                            receiverId: latestNormal.receiverId,
                            senderName: latestNormal.senderName,
                            isGroup: latestNormal.isGroup,
                            type: latestNormal.type,
                            text: latestNormal.text,
                            durationSec: latestNormal.durationSec,
                            callType: latestNormal.callType,
                            fileName: latestNormal.fileName,
                            status: latestNormal.status,
                            createdAt: latestNormal.createdAt,
                            isPrivate: latestNormal.isPrivate,
                          }
                        : null,
                      unreadCount: 0,
                    };
                  });
                  writeCachedContacts(session.user.id, next);
                  return next;
                });
              }}
              onOpenPeerChat={(peerId) => {
                loadContacts(session.token);
                handleOpenChat(peerId);
              }}
              onContactDeleted={(peerId) => {
                const prevPrefs =
                  prefsRef.current || session.user.preferences || DEFAULT_PREFERENCES;
                const syncTimers = { ...(prevPrefs.autoDeleteTimers || {}) };
                delete syncTimers[peerId];
                const syncDeleted = Array.from(
                  new Set([...(prevPrefs.deletedContactIds || []), peerId])
                );
                prefsRef.current = {
                  ...prevPrefs,
                  deletedContactIds: syncDeleted,
                  pinnedConversationIds: (prevPrefs.pinnedConversationIds || []).filter(
                    (id) => id !== peerId
                  ),
                  mutedConversationIds: (prevPrefs.mutedConversationIds || []).filter(
                    (id) => id !== peerId
                  ),
                  privacyConversationIds: (prevPrefs.privacyConversationIds || []).filter(
                    (id) => id !== peerId
                  ),
                  hiddenConversationIds: (prevPrefs.hiddenConversationIds || []).filter(
                    (id) => id !== peerId
                  ),
                  autoDeleteTimers: syncTimers,
                };
                setSession((prev) => {
                  if (!prev) return null;
                  const prefs = prev.user.preferences || DEFAULT_PREFERENCES;
                  const nextTimers = { ...(prefs.autoDeleteTimers || {}) };
                  delete nextTimers[peerId];
                  const nextDeleted = Array.from(
                    new Set([...(prefs.deletedContactIds || []), peerId])
                  );
                  return {
                    ...prev,
                    user: {
                      ...prev.user,
                      preferences: {
                        ...prefs,
                        deletedContactIds: nextDeleted,
                        pinnedConversationIds: (prefs.pinnedConversationIds || []).filter(
                          (id) => id !== peerId
                        ),
                        mutedConversationIds: (prefs.mutedConversationIds || []).filter(
                          (id) => id !== peerId
                        ),
                        privacyConversationIds: (prefs.privacyConversationIds || []).filter(
                          (id) => id !== peerId
                        ),
                        hiddenConversationIds: (prefs.hiddenConversationIds || []).filter(
                          (id) => id !== peerId
                        ),
                        autoDeleteTimers: nextTimers,
                      },
                    },
                  };
                });
                recentCreatedGroupsRef.current.delete(peerId);
                setContacts((prev) => {
                  const next = prev.filter((c) => c.user.id !== peerId);
                  writeCachedContacts(session.user.id, next);
                  return next;
                });
                setMessagesByPeer((prev) => {
                  const next = { ...prev };
                  delete next[peerId];
                  return next;
                });
                setActivePeerId((cur) => (cur === peerId ? null : cur));
                showDeleteSuccessToast();
                void loadContacts(session.token);
              }}
            />
          </Suspense>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="w-20 h-20 rounded-[20px] overflow-hidden">
              <img
                src={SUR_ICON_SRC}
                alt="SUR"
                className="w-full h-full object-cover border-0"
              />
            </div>
            <div className="space-y-1.5 max-w-md">
              <h2 className="font-display font-bold text-xl text-slate-900">
                {t.chats.selectConversation}
              </h2>
              <p className="text-sm text-slate-500 leading-relaxed">
                {t.chats.selectConversationSub}
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Floating + Action Sheet (mounted immediately when open) */}
      {plusMenuOpen && (
        <PlusActionSheet
          open={plusMenuOpen}
          token={session.token}
          currentUser={session.user}
          contacts={contacts}
          language={language}
          onClose={() => setPlusMenuOpen(false)}
          onRefreshContacts={() => loadContacts(session.token)}
          onGroupCreated={(grp) => {
            const now = Date.now();
            const optimisticGroup: ContactItem = {
              user: {
                id: grp.id,
                name: grp.name,
                phone: `${grp.memberCount} members`,
                countryCode: "",
                avatar: grp.avatar || "",
                status: `${grp.memberCount} members`,
                preferredLanguage: "en",
                createdAt: now,
                lastSeenAt: now,
              },
              isGroup: true,
              memberCount: grp.memberCount,
              lastMessage: {
                id: `init_${grp.id}`,
                senderId: session.user.id,
                receiverId: grp.id,
                senderName: session.user.name,
                isGroup: true,
                type: "text",
                text: `${session.user.name} created "${grp.name}"`,
                status: "delivered",
                createdAt: now,
              },
              unreadCount: 0,
            };
            recentCreatedGroupsRef.current.set(grp.id, {
              item: optimisticGroup,
              expiresAt: now + 120_000,
            });
            setContacts((prev) => {
              const filtered = prev.filter((c) => c.user.id !== grp.id);
              const next = [optimisticGroup, ...filtered];
              writeCachedContacts(session.user.id, next);
              return next;
            });
          }}
          onSelectChat={handleOpenChat}
          onOpenUser={handleRestoreAndOpenUser}
          onUserUpdated={handleUserUpdated}
          onDeleteChat={handleDeleteChatFromList}
        />
      )}

      {/* Audio & Video Call Overlay (mounted only during active call) */}
      {callState && (
        <VoiceCallModal
          key={
              callState.callId ||
              `${callState.peer.id}_${callState.direction ?? "outgoing"}`
            }
            currentUser={session.user}
            peer={callState.peer}
            callId={callState.callId}
            callType={callState.callType}
            direction={callState.direction ?? "outgoing"}
            autoAccept={callState.autoAccept}
            appLocked={isAppLocked}
            language={language}
            lowDataMode={lowDataMode}
            callSoundEnabled={
              (session.user.preferences?.callSoundEnabled ?? true) &&
              !isQuietHoursActive(session.user.preferences) &&
              !(callState.peer.id && hiddenSet.has(callState.peer.id))
            }
            callRingtone={session.user.preferences?.callRingtone || "sur_chime"}
            vibrationEnabled={
              (session.user.preferences?.callVibrationEnabled ??
                session.user.preferences?.vibrationEnabled ??
                true) &&
              !isQuietHoursActive(session.user.preferences) &&
              !(callState.peer.id && hiddenSet.has(callState.peer.id))
            }
            suppressIncomingRingback={Boolean(
              callState.direction === "incoming" &&
                callState.callId &&
                nativeAlertCallId === callState.callId
            )}
            onCallIdReady={(id) => {
              activeCallIdRef.current = id;
            }}
            onDeclineWithMessage={async (text) => {
              const currentCall = callState;
              if (!currentCall || !text.trim() || currentCall.peer.id.startsWith("grp_")) {
                return;
              }
              try {
                const saved = await dbService.sendTextMessage(
                  session.token,
                  currentCall.peer.id,
                  text.trim()
                );
                handleMessageSent(saved);
              } catch {
                // Ignore if network offline
              }
            }}
            onOpenPeerChat={() => {
              if (callState?.peer?.id) {
                handleOpenChat(callState.peer.id);
              }
            }}
            onClose={async (endedAsMissed, endedAsDeclined, endedAsBusy, endReason) => {
              const currentCall = callState;
              dismissIncomingCallOverlayNotification(currentCall?.callId);
              setNativeAlertCallId(null);
              activeCallIdRef.current = null;
              callStateRef.current = null;
              setCallState(null);
              if (endReason && endReason.trim()) {
                const reasonText = sanitizeUserFacingCallEndReason(endReason);
                if (reasonText) {
                  recordLastCallEndReason(reasonText);
                  setCallEndReasonToast(reasonText);
                }
              }
              if (currentCall && !currentCall.peer.id.startsWith("grp_")) {
                if (endedAsBusy) {
                  try {
                    const saved = await dbService.sendBusyCallMessage(
                      session.token,
                      currentCall.peer.id,
                      currentCall.callType,
                      currentCall.callId
                    );
                    handleMessageSent(saved);
                  } catch {
                    // Ignore if network offline
                  }
                } else if (endedAsDeclined) {
                  try {
                    const saved = await dbService.sendDeclinedCallMessage(
                      session.token,
                      currentCall.peer.id,
                      currentCall.callType,
                      currentCall.callId
                    );
                    handleMessageSent(saved);
                  } catch {
                    // Ignore if network offline
                  }
                } else if (endedAsMissed) {
                  try {
                    const saved = await dbService.sendMissedCallMessage(
                      session.token,
                      currentCall.peer.id,
                      currentCall.callType,
                      currentCall.callId
                    );
                    handleMessageSent(saved);
                  } catch {
                    // Ignore if network offline
                  }
                }
              }
            }}
          />
      )}

      {/* Non-intrusive top Call Waiting banner while already in an active call */}
      {callWaiting && (
        <div
          className="fixed top-3 left-3 right-3 z-[140] mx-auto max-w-md rounded-2xl bg-slate-900/95 text-white border border-white/15 shadow-2xl backdrop-blur-md px-3.5 py-2.5 flex items-center gap-3"
          role="alert"
        >
          <Avatar
            name={callWaiting.caller.name}
            src={getVisibleAvatar(
              callWaiting.caller,
              session.user.id,
              contacts.some((c) => c.user.id === callWaiting.caller.id)
            )}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-bold truncate leading-tight">
              {callWaiting.caller.name}
            </div>
            <div className="text-[11px] text-sky-300 font-medium truncate">
              {t.callModal.callWaiting} ·{" "}
              {callWaiting.callType === "video"
                ? t.callModal.surVideoCall
                : t.callModal.surAudioCall}
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const w = callWaiting;
              callWaitingRef.current = null;
              setCallWaiting(null);
              void endCallSignal(w.callId, "busy");
              try {
                const saved = await dbService.sendBusyCallMessage(
                  session.token,
                  w.caller.id,
                  w.callType,
                  w.callId
                );
                handleMessageSent(saved);
              } catch {
                // Ignore if network offline
              }
            }}
            className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-rose-500 hover:bg-rose-600 active:scale-95 text-white text-[11.5px] font-semibold px-2.5 py-1.5 transition"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>{t.callModal.decline}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const w = callWaiting;
              callWaitingRef.current = null;
              setCallWaiting(null);
              await surCallEngine.endCall("ended", "call_waiting_switch");
              const nextState = {
                peer: w.caller,
                callType: w.callType,
                direction: "incoming" as const,
                callId: w.callId,
                autoAccept: true,
              };
              activeCallIdRef.current = w.callId;
              callStateRef.current = nextState;
              setTimeout(() => {
                setCallState(nextState);
              }, 100);
            }}
            className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white text-[11.5px] font-semibold px-2.5 py-1.5 transition"
          >
            <PhoneIncoming className="w-3.5 h-3.5" />
            <span>{t.callModal.endAndAnswer}</span>
          </button>
        </div>
      )}

      {/* Full Profile Page (mounted only when open) */}
      {profileOpen && (
        <Suspense fallback={null}>
          <ProfileModal
            open={profileOpen}
            user={session.user}
            token={session.token}
            language={language}
            contacts={contacts}
            onClose={() => setProfileOpen(false)}
            onOpenChats={() => {
              setActivePeerId(null);
              setActiveTab("chats");
            }}
            onChangeLanguage={setLanguage}
            onUserUpdated={handleUserUpdated}
            onSessionSwitched={async ({ user: nextUser, token: nextToken }) => {
              cleanupSessionResourcesOnLogout({
                broadcastCallEnd: Boolean(callStateRef.current),
                clearLocalNonce: false,
              });
              setCallState(null);
              pendingQueueRef.current = [];
              setMessagesByPeer({});
              setActivePeerId(null);
              setContacts(
                readCachedContacts(
                  nextUser.id,
                  nextUser.preferences?.deletedContactIds
                )
              );
              setIsAppLocked(false);
              setHiddenFolderOpen(false);
              setHiddenBarRevealed(false);

              if (
                nextUser.preferences?.twoStepEnabled &&
                (await authService.hasTwoStepPin(nextToken))
              ) {
                authService.setPendingTwoStepUserId(nextUser.id);
                setProfileOpen(false);
                setSession(null);
                setPendingTwoStepSession({
                  user: nextUser,
                  token: nextToken,
                  isNew: false,
                });
                setLanguage(nextUser.preferredLanguage || language);
                return;
              }

              const nextPrefs = nextUser.preferences;
              if (nextPrefs?.hiddenLockEnabled && nextPrefs.hiddenLockDigest) {
                saveLocalHiddenLock(nextUser.id, {
                  enabled: true,
                  method: nextPrefs.hiddenLockMethod || "pin",
                  digest: nextPrefs.hiddenLockDigest,
                });
              } else if (nextPrefs && nextPrefs.hiddenLockEnabled === false) {
                clearLocalHiddenLock(nextUser.id);
              }
              setPendingTwoStepSession(null);
              setSession({ user: nextUser, token: nextToken, isNew: false });
              setLanguage(nextUser.preferredLanguage || language);
              void dbService
                .enforcePrivacyChatRetention(nextToken, nextUser.preferences)
                .then(() => loadContacts(nextToken))
                .catch(() => {});
            }}
            onLogout={async () => {
              const activeId = activeCallIdRef.current || callStateRef.current?.callId;
              if (activeId) {
                await endCallSignal(activeId, "ended", true).catch(() => {});
                activeCallIdRef.current = null;
              }
              setIsAppLocked(false);
              setHiddenFolderOpen(false);
              setHiddenBarRevealed(false);
              setCallState(null);
              clearLocalAppLock(session.user.id);
              clearLocalHiddenLock(session.user.id);
              // Enforce Privacy Chat auto-delete before signing out of Firebase Auth
              await dbService
                .enforcePrivacyChatRetention(session.token, session.user.preferences)
                .catch(() => {});
              clearNativeCallWatchCredentials();
              dismissIncomingCallOverlayNotification();
              cleanupSessionResourcesOnLogout({ broadcastCallEnd: true, clearLocalNonce: true });
              await authService.signOut(session.token);
              pendingQueueRef.current = [];
              setMessagesByPeer({});
              setContacts([]);
              setActivePeerId(null);
              setSession(null);
            }}
            onDeleteAccount={async () => {
              const activeId = activeCallIdRef.current || callStateRef.current?.callId;
              if (activeId) {
                await endCallSignal(activeId, "ended", true).catch(() => {});
                activeCallIdRef.current = null;
              }
              await authService.deleteAccount(session.token, session.user);
              setIsAppLocked(false);
              setHiddenFolderOpen(false);
              setHiddenBarRevealed(false);
              setCallState(null);
              clearLocalAppLock(session.user.id);
              clearLocalHiddenLock(session.user.id);
              clearNativeCallWatchCredentials();
              dismissIncomingCallOverlayNotification();
              pendingQueueRef.current = [];
              setMessagesByPeer({});
              setContacts([]);
              setActivePeerId(null);
              setProfileOpen(false);
              setSession(null);
            }}
            onClearStorageCache={async () => {
              await clearSurCache();
              setMessagesByPeer({});
              if (activePeerId) {
                loadMessagesForPeer(session.token, activePeerId);
              }
            }}
          />
        </Suspense>
      )}

      {isAppLocked && (
        <Suspense fallback={null}>
          <AppLockScreen
            user={session.user}
            method={
              session.user.preferences?.appLockMethod ||
              readLocalAppLock(session.user.id)?.method ||
              "pin"
            }
            expectedDigest={
              session.user.preferences?.appLockDigest ||
              readLocalAppLock(session.user.id)?.digest
            }
            t={t}
            onUnlock={() => setIsAppLocked(false)}
            onForgotLogout={async () => {
              try {
                await authService.updatePreferences(session.token, {
                  appLockEnabled: false,
                });
              } catch {
                // Proceed with local sign-out even offline
              }
              setIsAppLocked(false);
              setHiddenFolderOpen(false);
              setHiddenBarRevealed(false);
              setCallState(null);
              clearLocalAppLock(session.user.id);
              clearLocalHiddenLock(session.user.id);
              await dbService
                .enforcePrivacyChatRetention(session.token, session.user.preferences)
                .catch(() => {});
              clearNativeCallWatchCredentials();
              dismissIncomingCallOverlayNotification();
              cleanupSessionResourcesOnLogout({ broadcastCallEnd: true, clearLocalNonce: true });
              await authService.signOut(session.token);
              pendingQueueRef.current = [];
              setMessagesByPeer({});
              setContacts([]);
              setActivePeerId(null);
              setSession(null);
            }}
          />
        </Suspense>
      )}

      {/* Floating Heads-Up Incoming Message Banner (Messenger/WhatsApp style) */}
      {incomingBanner && !isAppLocked && (
        <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+10px)] z-[115] px-3 pointer-events-none">
          <div className="max-w-md mx-auto pointer-events-auto bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_10px_30px_rgba(15,23,42,0.18)] rounded-2xl p-2.5 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const targetId = incomingBanner.peerId;
                if (bannerTimerRef.current) {
                  clearTimeout(bannerTimerRef.current);
                  bannerTimerRef.current = null;
                }
                setIncomingBanner(null);
                setProfileOpen(false);
                setPlusMenuOpen(false);
                setHiddenFolderOpen(false);
                handleOpenChat(targetId);
              }}
              className="flex-1 min-w-0 flex items-center gap-2.5 text-start"
            >
              <Avatar
                name={incomingBanner.senderName}
                src={incomingBanner.avatar}
                size="sm"
              />
              <div className="flex-1 min-w-0">
                <div className="font-display font-bold text-[13.5px] text-slate-900 truncate">
                  {incomingBanner.senderName}
                </div>
                <div className="text-xs text-slate-600 truncate">
                  {incomingBanner.preview}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                if (bannerTimerRef.current) {
                  clearTimeout(bannerTimerRef.current);
                  bannerTimerRef.current = null;
                }
                setIncomingBanner(null);
              }}
              aria-label={t.profilePage.sections.closeLabel}
              className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {showDeleteToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[130] px-4 py-2.5 rounded-full bg-slate-900/95 text-white text-xs font-semibold shadow-xl flex items-center gap-2 whitespace-nowrap pointer-events-none"
        >
          <span className="w-4.5 h-4.5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
            <Check className="w-3 h-3" strokeWidth={3} />
          </span>
          <span>{t.chats.contactDeletedSuccess}</span>
        </div>
      )}

      {callBlockedToast && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[135] max-w-[90vw] px-4 py-2.5 rounded-2xl bg-slate-900/95 text-white text-xs font-semibold shadow-xl flex items-center gap-2 text-center pointer-events-none"
        >
          <span>{callBlockedToast}</span>
        </div>
      )}

      {callEndReasonToast && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[140] max-w-[92vw] px-3.5 py-2.5 rounded-2xl bg-slate-900/95 text-white text-xs font-medium shadow-xl flex items-center gap-2.5"
        >
          <span className="break-words">{callEndReasonToast}</span>
          <button
            type="button"
            onClick={() => setCallEndReasonToast("")}
            aria-label="Close"
            className="w-5 h-5 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {permissionStatus && (
        <PermissionsSetupModal
          open={Boolean(
            permissionsModalOpen &&
              !permissionStatus.allGranted &&
              !restoringSession &&
              !isAppLocked &&
              !callState &&
              !crashReport
          )}
          language={language}
          status={permissionStatus}
          onStatusUpdated={(next) => {
            setPermissionStatus(next);
            if (next.allGranted) {
              setPermissionsModalOpen(false);
            }
          }}
          onClose={() => {
            permissionsDismissedThisSessionRef.current = true;
            setPermissionsModalOpen(false);
          }}
        />
      )}

      {crashReportNode}
      {exitToastNode}
    </div>
  );
}
