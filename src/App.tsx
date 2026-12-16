import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AuthScreen } from "./components/AuthScreen";
import { SurHeaderLogo } from "./components/SurHeaderLogo";
import { Avatar } from "./components/Avatar";
import { ChatsTab } from "./components/ChatsTab";
import { BottomNav } from "./components/BottomNav";
import { PlusActionSheet } from "./components/PlusActionSheet";
import { isRtlLanguage, TRANSLATIONS } from "./i18n/translations";
import { onAuthStateChanged } from "firebase/auth";
import { authService, DEFAULT_PREFERENCES } from "./services/authService";
import { dbService } from "./services/dbService";
import { firebaseAuth, isUserEffectivelyOnline } from "./services/firebaseClient";
import {
  endCallSignal,
  subscribeToIncomingCalls,
} from "./services/webrtcCallService";
import {
  ensureGlobalBackListener,
  subscribeRootBackToast,
  useBackHandler,
} from "./utils/backNavigation";
import {
  installAudioAutoplayUnlock,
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
import {
  clearLocalAppLock,
  readLocalAppLock,
  saveLocalAppLock,
} from "./utils/appLock";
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
const loadVoiceCallModal = () =>
  import("./components/VoiceCallModal").then((m) => ({
    default: m.VoiceCallModal,
  }));
const loadProfileModal = () =>
  import("./components/ProfileModal").then((m) => ({ default: m.ProfileModal }));
const loadAppLockScreen = () =>
  import("./components/AppLockScreen").then((m) => ({
    default: m.AppLockScreen,
  }));

const StatusTab = lazy(loadStatusTab);
const SearchContactsTab = lazy(loadSearchContactsTab);
const ChatRoom = lazy(loadChatRoom);
const VoiceCallModal = lazy(loadVoiceCallModal);
const ProfileModal = lazy(loadProfileModal);
const AppLockScreen = lazy(loadAppLockScreen);

const SUR_ICON_SRC = surIconAsset;
const CONTACTS_CACHE_PREFIX = "sur_contacts_cache_v1_";
const MAX_SPLASH_WAIT_MS = 4500;

function readCachedContacts(userId: string): ContactItem[] {
  try {
    const raw = localStorage.getItem(`${CONTACTS_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ContactItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c && c.user && typeof c.user.id === "string" && c.user.id.trim().length > 0)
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
  const [firebaseAuthUid, setFirebaseAuthUid] = useState<string | null>(
    () => firebaseAuth.currentUser?.uid ?? null
  );
  const [restoringSession, setRestoringSession] = useState(!initialCachedSession);
  const [activeTab, setActiveTab] = useState<TabKey>("chats");
  const [contacts, setContacts] = useState<ContactItem[]>(() =>
    initialCachedSession ? readCachedContacts(initialCachedSession.user.id) : []
  );
  const [activePeerId, setActivePeerId] = useState<string | null>(null);
  const [messagesByPeer, setMessagesByPeer] = useState<Record<string, Message[]>>({});
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [callState, setCallState] = useState<{
    peer: User;
    callType: "audio" | "video";
    direction?: "outgoing" | "incoming";
    callId?: string;
  } | null>(null);
  const [showExitToast, setShowExitToast] = useState(false);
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
  const hiddenAtRef = useRef<number | null>(null);
  const viewingHiddenChatRef = useRef(false);
  const callStateRef = useRef(callState);
  callStateRef.current = callState;
  const activeCallIdRef = useRef<string | null>(null);
  const isAppLockedRef = useRef(isAppLocked);
  isAppLockedRef.current = isAppLocked;

  const startOutgoingCall = useCallback((peer: User, callType: "audio" | "video" = "audio") => {
    activeCallIdRef.current = null;
    setCallState({ peer, callType, direction: "outgoing" });
    if (typeof BroadcastChannel !== "undefined" && sessionRef.current?.user) {
      try {
        const ch = new BroadcastChannel("sur_call_signal_v1");
        ch.postMessage({
          type: "call:start",
          caller: sessionRef.current.user,
          calleeId: peer.id,
          callType,
        });
        ch.close();
      } catch {
        // Ignore BroadcastChannel errors in restricted webviews
      }
    }
  }, []);

  // Listen for incoming SUR Audio/Video calls (BroadcastChannel across tabs + CustomEvent hook)
  useEffect(() => {
    const triggerIncomingCall = (caller: User | undefined, callType: "audio" | "video") => {
      const currentSession = sessionRef.current;
      if (!currentSession || !caller?.id || caller.id === currentSession.user.id) return;
      if (isAppLockedRef.current || callStateRef.current) return;
      const hiddenIds = new Set(prefsRef.current?.hiddenConversationIds || []);
      if (hiddenIds.has(caller.id)) return;
      setCallState({ peer: caller, callType, direction: "incoming" });
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel("sur_call_signal_v1");
        channel.onmessage = (ev) => {
          const data = ev.data as {
            type?: string;
            caller?: User;
            calleeId?: string;
            callType?: "audio" | "video";
          } | null;
          if (!data || data.type !== "call:start" || !data.caller) return;
          const myId = sessionRef.current?.user.id;
          if (data.calleeId && myId && data.calleeId !== myId) return;
          triggerIncomingCall(data.caller, data.callType === "video" ? "video" : "audio");
        };
      } catch {
        channel = null;
      }
    }

    const handleIncomingEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ peer?: User; callType?: "audio" | "video" }>).detail;
      if (!detail?.peer) return;
      triggerIncomingCall(detail.peer, detail.callType === "video" ? "video" : "audio");
    };
    window.addEventListener("sur:incoming-call", handleIncomingEvent);

    return () => {
      window.removeEventListener("sur:incoming-call", handleIncomingEvent);
      try {
        channel?.close();
      } catch {
        // Ignore
      }
    };
  }, []);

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
      prefs?.messageTone ?? "sur_note"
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
      void loadVoiceCallModal();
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
          // If cached session existed but Firebase confirmed sign-out/displacement, clean up & return to AuthScreen
          if (hadCached) {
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
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
        setHiddenFolderOpen(false);
        setHiddenBarRevealed(false);
      } else if (document.visibilityState === "visible") {
        const hiddenAt = hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (hiddenAt !== null && Date.now() - hiddenAt >= 1000 && checkShouldLock()) {
          setIsAppLocked(true);
        }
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
      setContacts(list);
      const uid = sessionRef.current?.user.id;
      if (uid) writeCachedContacts(uid, list);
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
        const msgs = await dbService.fetchMessages(token, peerId);
        setMessagesByPeer((prev) => {
          const pendingForPeer = (prev[peerId] || []).filter((m) => m.pendingSync);
          return { ...prev, [peerId]: [...msgs, ...pendingForPeer] };
        });
        if (prefsRef.current?.readReceiptsEnabled !== false) {
          dbService.markSeen(token, peerId).catch(() => {});
        }
      } catch {
        // Retain cached messages when offline/2G
      }
    },
    []
  );

  const flushPendingMessages = useCallback(async (token: string) => {
    if (pendingQueueRef.current.length === 0) return;
    const queue = [...pendingQueueRef.current];
    for (const pending of queue) {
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
                { replyTo: pending.replyTo, isPrivate: pending.isPrivate }
              )
            : await dbService.sendTextMessage(token, pending.receiverId, pending.text, {
                replyTo: pending.replyTo,
                isPrivate: pending.isPrivate,
              });

        pendingQueueRef.current = pendingQueueRef.current.filter(
          (p) => p.id !== pending.id
        );
        setMessagesByPeer((prev) => {
          const existing = prev[pending.receiverId] || [];
          const replaced = existing.map((m) => (m.id === pending.id ? saved : m));
          return { ...prev, [pending.receiverId]: replaced };
        });
      } catch {
        // Retry on next reconnect or online event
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

        setMessagesByPeer((prev) => {
          const existing = prev[peerId] || [];
          if (existing.some((m) => m.id === msg.id)) return prev;
          return { ...prev, [peerId]: [...existing, msg] };
        });

        const currentOpenPeer = activePeerIdRef.current;

        setContacts((prev) => {
          const found = prev.some((c) => c.user.id === peerId);
          if (!found) {
            if (!msg.isGroup && peerId !== uid) {
              void dbService
                .addContact(token, peerId)
                .catch(() => {})
                .finally(() => {
                  void loadContacts(token);
                });
            } else {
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
          triggerMessageAlert(peerId);
          if (
            currentOpenPeer === peerId &&
            prefsRef.current?.readReceiptsEnabled !== false
          ) {
            dbService.markSeen(token, peerId).catch(() => {});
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
      onPresenceUpdate: ({ userId, online, lastSeenAt }) => {
        setContacts((prev) =>
          prev.map((c) =>
            c.user.id === userId
              ? { ...c, user: { ...c.user, online, lastSeenAt } }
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

    return dbService.watchUserPresence(activePeerId, ({ userId, online, lastSeenAt }) => {
      setContacts((prev) =>
        prev.map((c) =>
          c.user.id === userId
            ? { ...c, user: { ...c.user, online, lastSeenAt } }
            : c
        )
      );
    });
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

    return dbService.subscribeToPeerMessages(token, peerId, (liveMsgs) => {
      setMessagesByPeer((prev) => {
        const existing = prev[peerId] || [];
        const pendingForPeer = existing.filter((m) => m.pendingSync);
        return { ...prev, [peerId]: [...liveMsgs, ...pendingForPeer] };
      });
      const latest = liveMsgs[liveMsgs.length - 1];
      if (latest) {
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

        // If already in a call on this device, signal busy immediately
        if (callStateRef.current) {
          void endCallSignal(incoming.callId, "busy");
          return;
        }

        // Respect App Lock, hidden chats, and Who Can Call Me privacy settings
        if (isAppLockedRef.current) {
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
      },
      (callerId) => contactsRef.current.find((c) => c.user.id === callerId)?.user
    );

    return () => {
      unsubscribeCalls();
    };
  }, [sessionUserId, sessionToken, firebaseReady, loadContacts]);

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
    setSessionNotice("");
    pendingQueueRef.current = [];
    setMessagesByPeer({});
    setCallState(null);
    setSession(authSession);
    setContacts(readCachedContacts(authSession.user.id));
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
    setIsAppLocked(false);
  };

  const handleOpenChat = useCallback(
    (peerId: string) => {
      // Navigate and clear unread optimistically on frame 0 for instant response
      setActivePeerId(peerId);
      setActiveTab("chats");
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

  const handleQueueMessage = (pending: Message) => {
    pendingQueueRef.current.push(pending);
    setMessagesByPeer((prev) => {
      const existing = prev[pending.receiverId] || [];
      return { ...prev, [pending.receiverId]: [...existing, pending] };
    });
  };

  const handleMessageSent = (msg: Message, tempId?: string) => {
    if (!session) return;
    if (tempId) {
      pendingQueueRef.current = pendingQueueRef.current.filter((p) => p.id !== tempId);
    }
    const peerId = msg.receiverId;
    setMessagesByPeer((prev) => {
      const existing = prev[peerId] || [];
      const filtered = tempId ? existing.filter((m) => m.id !== tempId) : existing;
      if (filtered.some((m) => m.id === msg.id)) {
        return { ...prev, [peerId]: filtered };
      }
      return { ...prev, [peerId]: [...filtered, msg] };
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
      await dbService.clearChatHistory(session.token, peerId);
      await dbService.deleteContact(session.token, peerId);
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
      setContacts((prev) => prev.filter((c) => c.user.id !== peerId));
      setMessagesByPeer((prev) => {
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
      setActivePeerId((cur) => (cur === peerId ? null : cur));
      loadContacts(session.token);
    },
    [session, loadContacts]
  );

  const hiddenSet = useMemo(
    () => new Set(session?.user.preferences?.hiddenConversationIds || []),
    [session?.user.preferences?.hiddenConversationIds]
  );

  const visibleContacts = useMemo(
    () => contacts.filter((c) => !hiddenSet.has(c.user.id)),
    [contacts, hiddenSet]
  );

  const hiddenContacts = useMemo(
    () => contacts.filter((c) => hiddenSet.has(c.user.id)),
    [contacts, hiddenSet]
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

  if (!session) {
    return (
      <>
        <AuthScreen
          language={language}
          sessionNotice={sessionNotice}
          onDismissNotice={() => setSessionNotice("")}
          onChangeLanguage={setLanguage}
          onAuthenticated={handleAuthenticated}
        />
        {exitToastNode}
      </>
    );
  }

  const t = TRANSLATIONS[language];

  return (
    <div className="h-full w-full bg-slate-100 flex overflow-hidden">
      {/* Left Navigation Column */}
      <aside
        className={`${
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
              onDeleteChat={handleDeleteChatFromList}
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
                contacts={visibleContacts}
                hiddenIds={session.user.preferences?.hiddenConversationIds}
                language={language}
                onSelectChat={handleOpenChat}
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
        <BottomNav
          activeTab={activeTab}
          unreadTotal={unreadTotal}
          language={language}
          onChangeTab={setActiveTab}
        />
      )}

      {/* Right Main Pane: Active ChatRoom or Desktop Empty State */}
      <main
        className={`${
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
                setContacts((prev) => prev.filter((c) => c.user.id !== peerId));
                setMessagesByPeer((prev) => {
                  const next = { ...prev };
                  delete next[peerId];
                  return next;
                });
                setActivePeerId((cur) => (cur === peerId ? null : cur));
                loadContacts(session.token);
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
          onSelectChat={handleOpenChat}
        />
      )}

      {/* Audio & Video Call Overlay (mounted only during active call) */}
      {callState && (
        <Suspense fallback={null}>
          <VoiceCallModal
            currentUser={session.user}
            peer={callState.peer}
            callId={callState.callId}
            callType={callState.callType}
            direction={callState.direction ?? "outgoing"}
            language={language}
            lowDataMode={lowDataMode}
            callSoundEnabled={
              (session.user.preferences?.callSoundEnabled ?? true) &&
              !isQuietHoursActive(session.user.preferences) &&
              !(callState.peer.id && hiddenSet.has(callState.peer.id))
            }
            callRingtone={session.user.preferences?.callRingtone ?? "sur_chime"}
            vibrationEnabled={
              (session.user.preferences?.vibrationEnabled ?? true) &&
              !isQuietHoursActive(session.user.preferences) &&
              !(callState.peer.id && hiddenSet.has(callState.peer.id))
            }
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
            onClose={async (endedAsMissed) => {
              const currentCall = callState;
              activeCallIdRef.current = null;
              callStateRef.current = null;
              setCallState(null);
              if (endedAsMissed && currentCall && !currentCall.peer.id.startsWith("grp_")) {
                try {
                  const saved = await dbService.sendMissedCallMessage(
                    session.token,
                    currentCall.peer.id,
                    currentCall.callType
                  );
                  handleMessageSent(saved);
                } catch {
                  // Ignore if network offline
                }
              }
            }}
          />
        </Suspense>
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
            onSessionSwitched={({ user: nextUser, token: nextToken }) => {
              cleanupSessionResourcesOnLogout({
                broadcastCallEnd: Boolean(callStateRef.current),
                clearLocalNonce: false,
              });
              setCallState(null);
              pendingQueueRef.current = [];
              setMessagesByPeer({});
              setActivePeerId(null);
              setContacts(readCachedContacts(nextUser.id));
              setIsAppLocked(false);
              setHiddenFolderOpen(false);
              setHiddenBarRevealed(false);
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
              // Enforce Privacy Chat auto-delete before signing out of Firebase Auth
              await dbService
                .enforcePrivacyChatRetention(session.token, session.user.preferences)
                .catch(() => {});
              cleanupSessionResourcesOnLogout({ broadcastCallEnd: true, clearLocalNonce: true });
              await authService.signOut(session.token);
              pendingQueueRef.current = [];
              setMessagesByPeer({});
              setContacts([]);
              setActivePeerId(null);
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
              await dbService
                .enforcePrivacyChatRetention(session.token, session.user.preferences)
                .catch(() => {});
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

      {exitToastNode}
    </div>
  );
}
