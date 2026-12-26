import { memo, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Lock,
  MapPin,
  Mic,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Pin,
  Plus,
  Trash2,
  UserCheck,
  Users,
  Video,
  X,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { HideChatModal } from "./HideChatModal";
import { HiddenLockModal } from "./HiddenLockModal";
import { getLocaleForLanguage, TRANSLATIONS } from "../i18n/translations";
import { authService } from "../services/authService";
import { useBackHandler } from "../utils/backNavigation";
import { getVisibleAvatar, isTargetOnlineVisible } from "../utils/privacy";
import type { ContactItem, LanguageCode, User } from "../types/chat";

interface ChatsTabProps {
  token: string;
  currentUser: User;
  contacts: ContactItem[];
  hiddenContacts: ContactItem[];
  activePeerId: string | null;
  pinnedIds?: string[];
  mutedIds?: string[];
  hiddenBarRevealed: boolean;
  onHiddenBarRevealedChange: (revealed: boolean) => void;
  hiddenFolderOpen: boolean;
  onHiddenFolderOpenChange: (open: boolean) => void;
  language: LanguageCode;
  onSelectChat: (peerId: string) => void;
  onStartCall: (peer: User) => void;
  onOpenPlusMenu: () => void;
  onUserUpdated: (user: User) => void;
  onDeleteChat: (peerId: string, isGroup?: boolean) => Promise<void> | void;
}

const LONG_PRESS_DURATION_MS = 1000;

function formatChatDayOrTime(ts: number, locale: string): string {
  const date = new Date(ts);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  }
  const diffDays = Math.floor((now.getTime() - date.getTime()) / 86400000);
  if (diffDays < 7) {
    return date.toLocaleDateString(locale, { weekday: "short" });
  }
  return date.toLocaleDateString(locale, { month: "short", day: "numeric" });
}

export const ChatsTab = memo(function ChatsTab({
  token,
  currentUser,
  contacts,
  hiddenContacts,
  activePeerId,
  pinnedIds = [],
  mutedIds = [],
  hiddenBarRevealed,
  onHiddenBarRevealedChange,
  hiddenFolderOpen,
  onHiddenFolderOpenChange,
  language,
  onSelectChat,
  onStartCall,
  onOpenPlusMenu,
  onUserUpdated,
  onDeleteChat,
}: ChatsTabProps) {
  const t = TRANSLATIONS[language];
  const locale = getLocaleForLanguage(language);

  const [contextTarget, setContextTarget] = useState<{
    item: ContactItem;
    fromHiddenFolder: boolean;
  } | null>(null);
  const [hideGuideTarget, setHideGuideTarget] = useState<ContactItem | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<ContactItem | null>(null);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [pullOffset, setPullOffset] = useState(0);

  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStartPosRef = useRef<{ id: string; x: number; y: number; startedAt: number } | null>(null);
  const suppressClickPeerRef = useRef<string | null>(null);
  const pullTouchStartYRef = useRef<number | null>(null);
  const pullMouseStartYRef = useRef<number | null>(null);
  const wheelPullAccumRef = useRef(0);
  const wheelResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdStartPosRef.current = null;
  };

  useEffect(() => {
    const cancelOnGlobalEnd = () => {
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      holdStartPosRef.current = null;
    };
    window.addEventListener("pointerup", cancelOnGlobalEnd);
    window.addEventListener("touchend", cancelOnGlobalEnd, { passive: true });
    window.addEventListener("blur", cancelOnGlobalEnd);
    return () => {
      cancelOnGlobalEnd();
      window.removeEventListener("pointerup", cancelOnGlobalEnd);
      window.removeEventListener("touchend", cancelOnGlobalEnd);
      window.removeEventListener("blur", cancelOnGlobalEnd);
      if (wheelResetTimerRef.current) clearTimeout(wheelResetTimerRef.current);
    };
  }, []);

  useBackHandler(Boolean(contextTarget), () => setContextTarget(null), 45);
  useBackHandler(Boolean(deleteConfirmTarget), () => setDeleteConfirmTarget(null), 50);

  const startLongPress = (
    clientX: number,
    clientY: number,
    targetEl: EventTarget | null,
    item: ContactItem,
    fromHiddenFolder: boolean
  ) => {
    if ((targetEl as HTMLElement | null)?.closest("[data-call-btn='true']")) {
      return;
    }
    const existing = holdStartPosRef.current;
    if (
      holdTimerRef.current &&
      existing &&
      existing.id === item.user.id &&
      Date.now() - existing.startedAt < 180
    ) {
      return;
    }
    clearHoldTimer();
    suppressClickPeerRef.current = null;
    holdStartPosRef.current = {
      id: item.user.id,
      x: clientX,
      y: clientY,
      startedAt: Date.now(),
    };
    holdTimerRef.current = setTimeout(() => {
      holdTimerRef.current = null;
      holdStartPosRef.current = null;
      suppressClickPeerRef.current = item.user.id;
      try {
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate(35);
        }
      } catch {
        // Ignore unsupported vibration
      }
      setContextTarget({ item, fromHiddenFolder });
    }, LONG_PRESS_DURATION_MS);
  };

  const checkLongPressMove = (clientX: number, clientY: number) => {
    const start = holdStartPosRef.current;
    if (!start) return;
    if (Math.hypot(clientX - start.x, clientY - start.y) > 16) {
      clearHoldTimer();
    }
  };

  const handleToggleMute = async (peerId: string) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const currentMuted = currentUser.preferences?.mutedConversationIds || [];
      const nextMuted = currentMuted.includes(peerId)
        ? currentMuted.filter((id) => id !== peerId)
        : [...currentMuted, peerId];
      const updated = await authService.updatePreferences(token, {
        mutedConversationIds: nextMuted,
      });
      onUserUpdated(updated);
      setContextTarget(null);
    } catch {
      // Ignore transient preference error
    } finally {
      setActionBusy(false);
    }
  };


  const handleUnhideChat = async (peerId: string) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const currentHidden = currentUser.preferences?.hiddenConversationIds || [];
      const nextHidden = currentHidden.filter((id) => id !== peerId);
      const updated = await authService.updatePreferences(token, {
        hiddenConversationIds: nextHidden,
      });
      onUserUpdated(updated);
      setContextTarget(null);
      if (nextHidden.length === 0) {
        onHiddenFolderOpenChange(false);
        onHiddenBarRevealedChange(false);
      }
    } catch {
      // Ignore transient preference error
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDeleteChat = async () => {
    if (!deleteConfirmTarget || actionBusy) return;
    setActionBusy(true);
    try {
      await onDeleteChat(deleteConfirmTarget.user.id, deleteConfirmTarget.isGroup);
      setDeleteConfirmTarget(null);
      setContextTarget(null);
    } catch {
      // Ignore transient delete error
    } finally {
      setActionBusy(false);
    }
  };

  const renderChatRow = (item: ContactItem, fromHiddenFolder: boolean) => {
    const isSelected = activePeerId === item.user.id;
    const isPinned = pinnedIds.includes(item.user.id);
    const isMuted = mutedIds.includes(item.user.id);
    const msg = item.lastMessage;

    return (
      <div
        key={item.user.id}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          startLongPress(e.clientX, e.clientY, e.target, item, fromHiddenFolder);
        }}
        onTouchStart={(e) => {
          if (e.touches.length !== 1) {
            clearHoldTimer();
            return;
          }
          startLongPress(
            e.touches[0].clientX,
            e.touches[0].clientY,
            e.target,
            item,
            fromHiddenFolder
          );
        }}
        onPointerMove={(e) => checkLongPressMove(e.clientX, e.clientY)}
        onTouchMove={(e) => {
          if (e.touches.length === 1) {
            checkLongPressMove(e.touches[0].clientX, e.touches[0].clientY);
          }
        }}
        onPointerUp={clearHoldTimer}
        onTouchEnd={clearHoldTimer}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (suppressClickPeerRef.current === item.user.id) {
            suppressClickPeerRef.current = null;
            return;
          }
          onSelectChat(item.user.id);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectChat(item.user.id);
          }
        }}
        style={{
          touchAction: "pan-y",
          WebkitTouchCallout: "none",
          WebkitUserSelect: "none",
        }}
        className={`sur-long-press-item w-full min-h-[70px] px-4 py-2.5 flex items-center gap-3 cursor-pointer select-none transition-colors ${
          isSelected
            ? "bg-blue-50/70"
            : "hover:bg-slate-50 active:bg-slate-100"
        }`}
      >
        {/* Left Avatar */}
        {item.isGroup ? (
          item.user.avatar ? (
            <div className="w-12 h-12 rounded-full overflow-hidden bg-[#167BE0] shrink-0 border border-slate-200/70">
              <img
                src={item.user.avatar}
                alt={item.user.name}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="w-12 h-12 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          )
        ) : (
          <div className="shrink-0">
            <Avatar
              name={item.user.name}
              src={getVisibleAvatar(item.user, currentUser.id, item.isGroup)}
              size="md"
              online={isTargetOnlineVisible(item.user, currentUser.id, item.isGroup)}
            />
          </div>
        )}

        {/* Middle Name + Last Message */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-display font-semibold text-[15.5px] text-slate-900 truncate">
              {item.user.name}
            </span>
            {isPinned && (
              <Pin
                className="w-3.5 h-3.5 text-[#167BE0] shrink-0"
                aria-label={t.chatRoom.menuPin}
              />
            )}
            {isMuted && (
              <BellOff
                className="w-3.5 h-3.5 text-slate-400 shrink-0"
                aria-label={t.chats.actionMute}
              />
            )}
          </div>
          <div className="text-[13px] text-slate-500 truncate mt-0.5">
            {msg ? (
              msg.type === "voice" ? (
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <Mic className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                  <span>
                    {t.chats.voiceMessagePreview}
                    {msg.durationSec ? ` · ${msg.durationSec}s` : ""}
                  </span>
                </span>
              ) : msg.type === "missed_call" ? (
                msg.text === "Outgoing Audio Call (Busy)" ||
                msg.text === "Outgoing Video Call (Busy)" ? (
                  <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                    <PhoneOutgoing className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {msg.callType === "video"
                        ? t.chatRoom.outgoingVideoCallBusy
                        : t.chatRoom.outgoingAudioCallBusy}
                    </span>
                  </span>
                ) : msg.text === "Declined Audio Call" ||
                msg.text === "Declined Video Call" ? (
                  <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
                    <PhoneOff className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {msg.callType === "video"
                        ? t.chatRoom.declinedVideoCall
                        : t.chatRoom.declinedAudioCall}
                    </span>
                  </span>
                ) : msg.senderId === currentUser.id ? (
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <PhoneOutgoing className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      {msg.callType === "video"
                        ? t.chatRoom.outgoingVideoCall
                        : t.chatRoom.outgoingAudioCall}
                    </span>
                  </span>
                ) : msg.durationSec && msg.durationSec > 0 ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                    <PhoneIncoming className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {msg.callType === "video"
                        ? t.chatRoom.incomingVideoCall
                        : t.chatRoom.incomingAudioCall}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
                    <PhoneMissed className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {msg.callType === "video"
                        ? t.chatRoom.missedVideoCall
                        : t.chatRoom.missedAudioCall}
                    </span>
                  </span>
                )
              ) : msg.type === "image" ? (
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <ImageIcon className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                  <span>{t.chatRoom.attachGallery}</span>
                </span>
              ) : msg.type === "video" ? (
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <Video className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                  <span>{t.chatRoom.videoLabel}</span>
                </span>
              ) : msg.type === "file" ? (
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <FileText className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                  <span className="truncate">{msg.fileName || t.chatRoom.attachFile}</span>
                </span>
              ) : msg.type === "location" ? (
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{t.chatRoom.attachLocation}</span>
                </span>
              ) : msg.type === "contact" ? (
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <UserCheck className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                  <span className="truncate">{msg.text || t.chatRoom.attachContacts}</span>
                </span>
              ) : (
                <span>{msg.text}</span>
              )
            ) : item.user.status ? (
              <span className="text-slate-400">
                {item.isGroup
                  ? (() => {
                      const safeStatus =
                        typeof item.user.status === "string" ? item.user.status : "";
                      const m = safeStatus.trim().match(/^(\d+)\s+members$/i);
                      return m
                        ? `${m[1]} ${t.chats.membersCountLabel}`
                        : safeStatus;
                    })()
                  : item.user.status}
              </span>
            ) : (
              <span dir="ltr" className="text-slate-400 tabular-nums ltr-isolate">
                {item.user.phone}
              </span>
            )}
          </div>
        </div>

        {/* Right: Time/Day + Unread Blue Circle + Unboxed Blue Call Icon */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex flex-col items-end justify-center gap-1 min-w-[46px]">
            <span className="text-[11.5px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
              {msg ? formatChatDayOrTime(msg.createdAt, locale) : ""}
            </span>
            {item.unreadCount > 0 ? (
              <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#167BE0] text-white text-[10px] leading-none font-bold flex items-center justify-center tabular-nums">
                {item.unreadCount > 99 ? "99+" : item.unreadCount}
              </span>
            ) : (
              <span className="h-[16px]" aria-hidden="true" />
            )}
          </div>

          <button
            type="button"
            data-call-btn="true"
            aria-label={`${t.chats.callAction} ${item.user.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onStartCall(item.user);
            }}
            className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-full text-[#167BE0] hover:bg-blue-50 active:scale-95 shrink-0 transition-all"
          >
            <Phone className="w-[20px] h-[20px] fill-current" />
          </button>
        </div>
      </div>
    );
  };

  const contextIsMuted = contextTarget
    ? mutedIds.includes(contextTarget.item.user.id)
    : false;

  return (
    <div className="relative flex-1 flex flex-col min-h-0 bg-white">
      {hiddenFolderOpen ? (
        /* Unlocked Hidden Folder View */
        <div className="flex-1 flex flex-col min-h-0 bg-white">
          <div className="px-3 py-2.5 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  onHiddenFolderOpenChange(false);
                  onHiddenBarRevealedChange(false);
                }}
                aria-label={t.chats.cancel}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-200/70 transition-colors shrink-0"
              >
                <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
              </button>
              <Lock className="w-4 h-4 text-[#167BE0] shrink-0" />
              <h2 className="font-display font-bold text-[17px] text-slate-900 truncate">
                {t.chats.hiddenFolderName}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                onHiddenFolderOpenChange(false);
                onHiddenBarRevealedChange(false);
              }}
              aria-label={t.chats.lockHiddenAria}
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-200/70 transition-colors shrink-0"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/40 text-[11.5px] text-slate-500">
            <span>{t.chats.hiddenFolderHint}</span>
            <span aria-hidden="true"> · </span>
            <span>{t.chats.hiddenAutoLockNote}</span>
          </div>

          <div
            onScroll={clearHoldTimer}
            className="flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100 pb-20"
          >
            {hiddenContacts.length === 0 ? (
              <div className="px-6 py-16 text-center space-y-2">
                <Lock className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-display font-semibold text-base text-slate-700">
                  {t.chats.hiddenEmptyTitle}
                </p>
              </div>
            ) : (
              hiddenContacts.map((item) => renderChatRow(item, true))
            )}
          </div>
        </div>
      ) : (
        /* Main All Chats List */
        <>
          <div className="px-4 pt-3.5 pb-1.5">
            <h2 className="font-display font-bold text-[18px] text-slate-900 tracking-tight">
              {t.chats.allChats}
            </h2>
          </div>

          {/* Single Lock + Hidden bar revealed ONLY on top pull-down (no photos, no names) */}
          {hiddenBarRevealed && hiddenContacts.length > 0 && (
            <button
              type="button"
              onClick={() => setUnlockModalOpen(true)}
              className="w-full min-h-[52px] px-4 py-2.5 flex items-center gap-3 bg-slate-50 hover:bg-slate-100 active:bg-slate-100 border-y border-slate-200/80 transition-colors text-start shrink-0"
            >
              <span className="w-10 h-10 rounded-full bg-slate-200/80 text-slate-700 flex items-center justify-center shrink-0">
                <Lock className="w-4.5 h-4.5" />
              </span>
              <span className="font-display font-semibold text-[15.5px] text-slate-900">
                {t.chats.hiddenFolderName}
              </span>
            </button>
          )}

          {/* Scrollable Chat List with Pull-Down Detection */}
          <div
            ref={listScrollRef}
            onTouchStart={(e) => {
              const el = listScrollRef.current;
              if (!el || el.scrollTop > 0 || hiddenContacts.length === 0) return;
              if (e.touches.length === 1) {
                pullTouchStartYRef.current = e.touches[0].clientY;
              }
            }}
            onTouchMove={(e) => {
              const startY = pullTouchStartYRef.current;
              const el = listScrollRef.current;
              if (startY === null || !el) return;
              const deltaY = e.touches[0].clientY - startY;
              if (deltaY > 14 && el.scrollTop <= 0 && hiddenContacts.length > 0) {
                setPullOffset(Math.min(56, (deltaY - 14) * 0.45));
                if (deltaY >= 46 && !hiddenBarRevealed) {
                  onHiddenBarRevealedChange(true);
                }
              } else if (deltaY < -12) {
                pullTouchStartYRef.current = null;
                setPullOffset(0);
              }
            }}
            onTouchEnd={() => {
              pullTouchStartYRef.current = null;
              setPullOffset(0);
            }}
            onTouchCancel={() => {
              pullTouchStartYRef.current = null;
              setPullOffset(0);
            }}
            onMouseDown={(e) => {
              const el = listScrollRef.current;
              if (
                e.button !== 0 ||
                !el ||
                el.scrollTop > 0 ||
                hiddenContacts.length === 0
              ) {
                return;
              }
              pullMouseStartYRef.current = e.clientY;
            }}
            onMouseMove={(e) => {
              const startY = pullMouseStartYRef.current;
              const el = listScrollRef.current;
              if (startY === null || !el) return;
              const deltaY = e.clientY - startY;
              if (deltaY > 0 && el.scrollTop <= 0 && hiddenContacts.length > 0) {
                setPullOffset(Math.min(56, deltaY * 0.4));
                if (deltaY >= 42 && !hiddenBarRevealed) {
                  onHiddenBarRevealedChange(true);
                }
              }
            }}
            onMouseUp={() => {
              pullMouseStartYRef.current = null;
              setPullOffset(0);
            }}
            onMouseLeave={() => {
              pullMouseStartYRef.current = null;
              setPullOffset(0);
            }}
            onWheel={(e) => {
              const el = listScrollRef.current;
              if (!el || hiddenContacts.length === 0) return;
              if (el.scrollTop <= 0 && e.deltaY < 0) {
                wheelPullAccumRef.current += -e.deltaY;
                if (wheelPullAccumRef.current >= 48 && !hiddenBarRevealed) {
                  onHiddenBarRevealedChange(true);
                  wheelPullAccumRef.current = 0;
                }
                if (wheelResetTimerRef.current) clearTimeout(wheelResetTimerRef.current);
                wheelResetTimerRef.current = setTimeout(() => {
                  wheelPullAccumRef.current = 0;
                }, 400);
              } else {
                wheelPullAccumRef.current = 0;
              }
            }}
            onScroll={(e) => {
              clearHoldTimer();
              if (e.currentTarget.scrollTop > 48 && hiddenBarRevealed) {
                onHiddenBarRevealedChange(false);
              }
            }}
            style={
              pullOffset > 0
                ? { transform: `translateY(${pullOffset}px)`, transition: "none" }
                : undefined
            }
            className="flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100 pb-20 md:pb-20"
          >
            {contacts.length === 0 ? (
              <div className="px-6 py-16 text-center space-y-2">
                <p className="font-display font-semibold text-base text-slate-800">
                  {t.chats.emptyTitle}
                </p>
                <p className="text-sm text-slate-500 max-w-xs mx-auto">
                  {t.chats.emptySubtitle}
                </p>
              </div>
            ) : (
              contacts.map((item) => renderChatRow(item, false))
            )}
          </div>

          {/* WhatsApp-style Floating Blue + Action Button */}
          <button
            type="button"
            aria-label={t.chats.newChatAria}
            onClick={onOpenPlusMenu}
            className="fixed bottom-[calc(62px+env(safe-area-inset-bottom,0px))] end-4 md:absolute md:bottom-5 md:end-4 z-[45] w-[45px] h-[45px] rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 text-white shadow-lg shadow-[#167BE0]/28 flex items-center justify-center transition-all cursor-pointer"
          >
            <Plus className="w-[22px] h-[22px]" strokeWidth={2.4} />
          </button>
        </>
      )}

      {/* 2-Second Long-Press Action Menu Sheet */}
      {contextTarget && (
        <div
          className="fixed inset-0 z-[80] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setContextTarget(null)}
        >
          <div
            className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2.5 sm:hidden" />

            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {contextTarget.item.isGroup ? (
                  contextTarget.item.user.avatar ? (
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-[#167BE0] shrink-0">
                      <img
                        src={contextTarget.item.user.avatar}
                        alt={contextTarget.item.user.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0">
                      <Users className="w-4.5 h-4.5" />
                    </div>
                  )
                ) : (
                  <Avatar
                    name={contextTarget.item.user.name}
                    src={getVisibleAvatar(
                      contextTarget.item.user,
                      currentUser.id,
                      contextTarget.item.isGroup
                    )}
                    size="sm"
                    online={isTargetOnlineVisible(
                      contextTarget.item.user,
                      currentUser.id,
                      contextTarget.item.isGroup
                    )}
                  />
                )}
                <span className="font-display font-bold text-sm text-slate-900 truncate">
                  {contextTarget.item.user.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setContextTarget(null)}
                aria-label={t.chats.cancel}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {contextTarget.fromHiddenFolder ? (
              /* Inside Hidden Folder: Unhide, Delete, Mute */
              <div className="p-2 divide-y divide-slate-100">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleUnhideChat(contextTarget.item.user.id)}
                  className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start text-sm font-semibold text-slate-800 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  <Eye className="w-5 h-5 text-[#167BE0] shrink-0" />
                  <span>{t.chats.actionUnhide}</span>
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => {
                    const target = contextTarget.item;
                    setContextTarget(null);
                    setDeleteConfirmTarget(target);
                  }}
                  className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start text-sm font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                >
                  <Trash2 className="w-5 h-5 shrink-0" />
                  <span>{t.chats.actionDelete}</span>
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleToggleMute(contextTarget.item.user.id)}
                  className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start text-sm font-semibold text-slate-800 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  {contextIsMuted ? (
                    <Bell className="w-5 h-5 text-[#167BE0] shrink-0" />
                  ) : (
                    <BellOff className="w-5 h-5 text-slate-600 shrink-0" />
                  )}
                  <span>
                    {contextIsMuted ? t.chats.actionUnmute : t.chats.actionMute}
                  </span>
                </button>
              </div>
            ) : (
              /* Main Chat List: Mute, Hide, Delete Chat */
              <div className="p-2 divide-y divide-slate-100">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleToggleMute(contextTarget.item.user.id)}
                  className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start text-sm font-semibold text-slate-800 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  {contextIsMuted ? (
                    <Bell className="w-5 h-5 text-[#167BE0] shrink-0" />
                  ) : (
                    <BellOff className="w-5 h-5 text-slate-600 shrink-0" />
                  )}
                  <span>
                    {contextIsMuted ? t.chats.actionUnmute : t.chats.actionMute}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => {
                    const target = contextTarget.item;
                    setContextTarget(null);
                    setHideGuideTarget(target);
                  }}
                  className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start text-sm font-semibold text-slate-800 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  <EyeOff className="w-5 h-5 text-[#167BE0] shrink-0" />
                  <span>{t.chats.actionHide}</span>
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => {
                    const target = contextTarget.item;
                    setContextTarget(null);
                    setDeleteConfirmTarget(target);
                  }}
                  className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start text-sm font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                >
                  <Trash2 className="w-5 h-5 shrink-0" />
                  <span>{t.chats.actionDeleteChat}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Second-Step Hide Rules + Hidden Lock Setup/Verification Modal */}
      {hideGuideTarget && (
        <HideChatModal
          open={Boolean(hideGuideTarget)}
          targetUser={hideGuideTarget.user}
          token={token}
          currentUser={currentUser}
          language={language}
          onClose={() => setHideGuideTarget(null)}
          onUserUpdated={onUserUpdated}
          onHideSuccess={() => onHiddenBarRevealedChange(false)}
        />
      )}

      {/* Delete Chat Confirmation Modal */}
      {deleteConfirmTarget && (
        <div
          className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setDeleteConfirmTarget(null)}
        >
          <div
            className="w-full max-w-[340px] bg-white rounded-3xl shadow-2xl border border-slate-200/80 p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base text-slate-900">
                  {t.chats.deleteChatConfirmTitle}
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {deleteConfirmTarget.user.name}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {t.chats.deleteChatConfirmDesc}
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setDeleteConfirmTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-700 transition-colors"
              >
                {t.chats.cancel}
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleConfirmDeleteChat()}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-sm font-semibold text-white transition-colors"
              >
                {t.chats.deleteChatConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* App Lock / PIN / Pattern Unlock Modal for Hidden Folder */}
      {unlockModalOpen && (
        <HiddenLockModal
          open={unlockModalOpen}
          token={token}
          currentUser={currentUser}
          language={language}
          onClose={() => setUnlockModalOpen(false)}
          onUnlocked={() => {
            setUnlockModalOpen(false);
            onHiddenFolderOpenChange(true);
          }}
          onUserUpdated={onUserUpdated}
        />
      )}
    </div>
  );
});
