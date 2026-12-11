import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AuthScreen } from "./components/AuthScreen";
import { SurHeaderLogo } from "./components/SurHeaderLogo";
import { Avatar } from "./components/Avatar";
import { ChatsTab } from "./components/ChatsTab";
import { StatusTab } from "./components/StatusTab";
import { SearchContactsTab } from "./components/SearchContactsTab";
import { ChatRoom } from "./components/ChatRoom";
import { BottomNav } from "./components/BottomNav";
import { PlusActionSheet } from "./components/PlusActionSheet";
import { VoiceCallModal } from "./components/VoiceCallModal";
import { ProfileModal } from "./components/ProfileModal";
import { AppLockScreen } from "./components/AppLockScreen";
import { isRtlLanguage, TRANSLATIONS } from "./i18n/translations";
import { authService, DEFAULT_PREFERENCES } from "./services/authService";
import { dbService } from "./services/dbService";
import {
  ensureGlobalBackListener,
  subscribeRootBackToast,
  useBackHandler,
} from "./utils/backNavigation";
import { playMessageSound, triggerVibration } from "./utils/sound";
import { preloadCustomTones } from "./utils/customToneStore";
import { preloadCustomWallpaper } from "./utils/customWallpaperStore";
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

const SUR_ICON_SRC = surIconAsset;

export default function App() {
  const [language, setLanguage] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem(APP_LANGUAGE_STORAGE_KEY) as LanguageCode | null;
      return saved && ["en", "bn", "ar", "ur", "hi", "es"].includes(saved) ? saved : "en";
    } catch {
      return "en";
    }
  });
  const [session, setSession] = useState<AuthSession | null>(null);
  const [restoringSession, setRestoringSession] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>("chats");
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [activePeerId, setActivePeerId] = useState<string | null>(null);
  const [messagesByPeer, setMessagesByPeer] = useState<Record<string, Message[]>>({});
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [callState, setCallState] = useState<{
    peer: User;
    callType: "audio" | "video";
  } | null>(null);
  const [showExitToast, setShowExitToast] = useState(false);
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [hiddenBarRevealed, setHiddenBarRevealed] = useState(false);
  const [hiddenFolderOpen, setHiddenFolderOpen] = useState(false);
  const lowDataMode = session?.user.preferences?.weakNetworkMode ?? true;

  const pendingQueueRef = useRef<Message[]>([]);
  const prefsRef = useRef(session?.user.preferences);
  prefsRef.current = session?.user.preferences;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const hiddenAtRef = useRef<number | null>(null);
  const viewingHiddenChatRef = useRef(false);

  useEffect(() => {
    ensureGlobalBackListener();
    return subscribeRootBackToast(setShowExitToast);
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
    void preloadCustomTones();
    void preloadCustomWallpaper();
    let active = true;
    authService
      .restoreSession()
      .then((restored) => {
        if (!active || !restored) return;
        setSession(restored);
        if (restored.user.preferredLanguage) {
          setLanguage(restored.user.preferredLanguage);
        }
        const prefs = restored.user.preferences;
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
        if (active) setRestoringSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
    } catch {
      // Retain cached list on weak network
    }
  }, []);

  const loadMessagesForPeer = useCallback(
    async (token: string, peerId: string) => {
      try {
        const msgs = await dbService.fetchMessages(token, peerId);
        setMessagesByPeer((prev) => {
          const pendingForPeer = (prev[peerId] || []).filter((m) => m.pendingSync);
          return { ...prev, [peerId]: [...msgs, ...pendingForPeer] };
        });
        if (prefsRef.current?.readReceiptsEnabled !== false) {
          await dbService.markSeen(token, peerId);
        }
        setContacts((prev) =>
          prev.map((c) => (c.user.id === peerId ? { ...c, unreadCount: 0 } : c))
        );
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
                { replyTo: pending.replyTo }
              )
            : await dbService.sendTextMessage(token, pending.receiverId, pending.text, {
                replyTo: pending.replyTo,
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

  useEffect(() => {
    if (!session) return;
    const { token, user } = session;

    loadContacts(token);

    const handleOnline = () => {
      flushPendingMessages(token);
      loadContacts(token);
    };
    window.addEventListener("online", handleOnline);

    const disconnect = dbService.connectRealtime(token, {
      onReconnect: () => {
        flushPendingMessages(token);
        loadContacts(token);
      },
      onNewMessage: (msg) => {
        const peerId = msg.isGroup
          ? msg.receiverId
          : msg.senderId === user.id
            ? msg.receiverId
            : msg.senderId;

        setMessagesByPeer((prev) => {
          const existing = prev[peerId] || [];
          if (existing.some((m) => m.id === msg.id)) return prev;
          return { ...prev, [peerId]: [...existing, msg] };
        });

        setContacts((prev) => {
          const found = prev.some((c) => c.user.id === peerId);
          if (!found) {
            loadContacts(token);
            return prev;
          }
          const updated = prev.map((c) => {
            if (c.user.id !== peerId) return c;
            const shouldIncrementUnread =
              msg.senderId !== user.id && activePeerId !== peerId;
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
              },
              unreadCount: shouldIncrementUnread ? c.unreadCount + 1 : 0,
            };
          });
          const pinnedList = prefsRef.current?.pinnedConversationIds || [];
          return [...updated].sort((a, b) => {
            const pa = pinnedList.includes(a.user.id) ? 0 : 1;
            const pb = pinnedList.includes(b.user.id) ? 0 : 1;
            if (pa !== pb) return pa - pb;
            const ta = a.lastMessage ? a.lastMessage.createdAt : a.user.createdAt;
            const tb = b.lastMessage ? b.lastMessage.createdAt : b.user.createdAt;
            return tb - ta;
          });
        });

        if (msg.senderId !== user.id) {
          triggerMessageAlert(peerId);
          if (
            activePeerId === peerId &&
            prefsRef.current?.readReceiptsEnabled !== false
          ) {
            dbService.markSeen(token, peerId).catch(() => {});
          }
        }
      },
      onMessageDeleted: ({ messageId, senderId, receiverId, isGroup }) => {
        const peerId = isGroup
          ? receiverId
          : senderId === user.id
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
      window.removeEventListener("online", handleOnline);
      disconnect();
    };
  }, [session, activePeerId, loadContacts, flushPendingMessages, triggerMessageAlert]);

  const handleAuthenticated = (authSession: AuthSession) => {
    setSession(authSession);
    setLanguage(authSession.user.preferredLanguage || language);
    setActiveTab("chats");
    setActivePeerId(null);
    const prefs = authSession.user.preferences;
    if (prefs?.appLockEnabled && prefs.appLockDigest) {
      saveLocalAppLock(authSession.user.id, {
        enabled: true,
        method: prefs.appLockMethod || "pin",
        digest: prefs.appLockDigest,
      });
    }
    setIsAppLocked(false);
  };

  const handleOpenChat = (peerId: string) => {
    setActivePeerId(peerId);
    setActiveTab("chats");
    if (session) {
      loadMessagesForPeer(session.token, peerId);
    }
  };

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

        {/* Body Content */}
        <div className="flex-1 flex flex-col min-h-0 bg-white overflow-hidden">
          {activeTab === "chats" && (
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
              onStartCall={(peer) => setCallState({ peer, callType: "audio" })}
              onOpenPlusMenu={() => setPlusMenuOpen(true)}
              onUserUpdated={handleUserUpdated}
              onDeleteChat={handleDeleteChatFromList}
            />
          )}

          {activeTab === "status" && (
            <StatusTab
              token={session.token}
              currentUser={session.user}
              contacts={contacts}
              language={language}
              lowDataMode={lowDataMode}
              onSelectUserChat={handleOpenChat}
              onMessageSent={(msg) => handleMessageSent(msg)}
            />
          )}

          {activeTab === "search" && (
            <SearchContactsTab
              token={session.token}
              contacts={visibleContacts}
              hiddenIds={session.user.preferences?.hiddenConversationIds}
              language={language}
              onSelectChat={handleOpenChat}
              onStartCall={(peer) => setCallState({ peer, callType: "audio" })}
              onRefreshContacts={() => loadContacts(session.token)}
              onBackToChats={() => setActiveTab("chats")}
            />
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
              setCallState({ peer, callType })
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

      {/* Floating + Action Sheet: New Contact, New Group, Scan Barcode, Full Contact List */}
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

      {/* Audio & Video Call Overlay */}
      <VoiceCallModal
        peer={callState?.peer || null}
        callType={callState?.callType || "audio"}
        language={language}
        lowDataMode={lowDataMode}
        callSoundEnabled={
          (session.user.preferences?.callSoundEnabled ?? true) &&
          !isQuietHoursActive(session.user.preferences) &&
          !(callState?.peer.id && hiddenSet.has(callState.peer.id))
        }
        callRingtone={session.user.preferences?.callRingtone ?? "sur_chime"}
        vibrationEnabled={
          (session.user.preferences?.vibrationEnabled ?? true) &&
          !isQuietHoursActive(session.user.preferences) &&
          !(callState?.peer.id && hiddenSet.has(callState.peer.id))
        }
        onClose={async (endedAsMissed) => {
          const currentCall = callState;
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

      {/* Full Profile Page opened from top-right header avatar */}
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
          pendingQueueRef.current = [];
          setMessagesByPeer({});
          setActivePeerId(null);
          setContacts([]);
          setIsAppLocked(false);
          setHiddenFolderOpen(false);
          setHiddenBarRevealed(false);
          setSession({ user: nextUser, token: nextToken, isNew: false });
          setLanguage(nextUser.preferredLanguage || language);
        }}
        onLogout={async () => {
          setIsAppLocked(false);
          setHiddenFolderOpen(false);
          setHiddenBarRevealed(false);
          clearLocalAppLock(session.user.id);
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

      {isAppLocked && (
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
            clearLocalAppLock(session.user.id);
            await authService.signOut(session.token);
            pendingQueueRef.current = [];
            setMessagesByPeer({});
            setContacts([]);
            setActivePeerId(null);
            setSession(null);
          }}
        />
      )}

      {exitToastNode}
    </div>
  );
}
