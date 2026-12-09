import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  Contact2,
  Copy,
  CornerUpLeft,
  Download,
  ExternalLink,
  FileText,
  Forward,
  Headphones,
  Image as ImageIcon,
  Images,
  Languages,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Mic,
  MoreVertical,
  Palette,
  Pause,
  Phone,
  PhoneMissed,
  Play,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smile,
  Sparkles,
  Square,
  Trash2,
  UserPlus,
  Users,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { Avatar } from "./Avatar";
import {
  getLocaleForLanguage,
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
} from "../i18n/translations";
import { authService } from "../services/authService";
import { dbService } from "../services/dbService";
import { useBackHandler } from "../utils/backNavigation";
import {
  compressImage,
  compressVideo,
  dataUrlToFile,
  type CompressedMediaResult,
} from "../utils/mediaCompress";
import {
  hasDownloadedMediaOnDevice,
  markMediaDownloadedOnDevice,
  OUTBOUND_TRANSLATE_STORAGE_KEY,
  sessionMediaCache,
  shouldAutoDownloadMedia,
} from "../utils/storageCache";
import type {
  AutoDownloadMode,
  ChatBackgroundId,
  ChatFontSize,
  ContactItem,
  LanguageCode,
  MediaQuality,
  Message,
  ReplyPreview,
  User,
  VoiceTranslationResult,
} from "../types/chat";

interface ChatRoomProps {
  token: string;
  currentUser: User;
  peer: User;
  isGroup?: boolean;
  messages: Message[];
  contacts: ContactItem[];
  language: LanguageCode;
  lowDataMode: boolean;
  autoDownloadMedia?: AutoDownloadMode;
  chatBackground?: ChatBackgroundId;
  chatFontSize?: ChatFontSize;
  translationLanguage?: LanguageCode;
  autoTranslateIncoming?: boolean;
  onBack: () => void;
  onStartCall: (peer: User, callType?: "audio" | "video") => void;
  onQueueMessage: (pending: Message) => void;
  onMessageSent: (msg: Message, tempId?: string) => void;
  onDeleteMessage: (peerId: string, messageId: string) => void;
  onUserUpdated: (user: User) => void;
  onClearMessages: (peerId: string) => void;
  onOpenPeerChat: (peerId: string) => void;
}

const CHAT_BG_CLASSES: Record<ChatBackgroundId, string> = {
  default: "bg-[#F5F7FB]",
  soft_blue: "bg-[#EBF3FF]",
  cool_gray: "bg-[#ECEFF4]",
  mint_tint: "bg-[#ECFDF5]",
  warm_sand: "bg-[#FAF5EB]",
  soft_lavender: "bg-[#F3F0FF]",
  ocean_wave: "bg-gradient-to-b from-[#EDF4FF] via-[#F5F8FE] to-[#E2EEFF]",
  soft_dots:
    "bg-[#F4F7FB] bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:18px_18px]",
};

const CHAT_FONT_CLASSES: Record<ChatFontSize, string> = {
  small: "text-[13.5px]",
  medium: "text-[15px]",
  large: "text-[17px]",
};

const QUICK_EMOJIS = [
  "😊", "😂", "❤️", "👍", "🙏", "🔥", "🎉", "😍",
  "🤝", "✨", "🥳", "😢", "😮", "👏", "💯", "🌟",
  "😎", "🤔", "🙌", "💐", "☕", "🌙", "☀️", "✅",
];

const WAVE_BARS = [38, 72, 54, 88, 45, 78, 60, 40, 82, 50, 68, 44, 74, 56, 84, 48];

interface TextTranslationState {
  loading: boolean;
  visible: boolean;
  detectedLanguage?: string;
  translatedText?: string;
  targetLanguage?: LanguageCode;
  audioLoading?: boolean;
  audioBase64?: string;
  audioMimeType?: string;
  error?: string;
}

interface VoiceTranslationState {
  loading: boolean;
  visible: boolean;
  result?: VoiceTranslationResult;
  targetLanguage?: LanguageCode;
  error?: string;
}

interface PendingVoiceDraft {
  base64: string;
  mimeType: string;
  durationSec: number;
}

interface PendingMediaUpload {
  kind: "image" | "video";
  file: File;
  fileName: string;
  originalSize: number;
  selectedQuality: MediaQuality;
  caption: string;
  compressing: boolean;
  progressPct: number;
  error?: string;
  variants: Partial<Record<MediaQuality, CompressedMediaResult>>;
}

type BottomTrayMode = "none" | "attachments" | "emoji" | "sur_ai";
type MediaTabKey = "album" | "voice" | "files" | "links";

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear()
  );
}

function formatTime(ts: number, locale: string): string {
  return new Date(ts).toLocaleTimeString(locale, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatMissedCallTimestamp(ts: number, locale: string): string {
  const date = new Date(ts);
  const now = new Date();
  if (isSameDay(date, now)) {
    return date.toLocaleTimeString(locale, {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
  });
}

function formatLastSeen(lastSeenAt: number, locale: string, prefix: string, offlineLabel: string): string {
  if (!lastSeenAt || lastSeenAt <= 0) return offlineLabel;
  const date = new Date(lastSeenAt);
  const now = new Date();
  if (isSameDay(date, now)) {
    const timeStr = date.toLocaleTimeString(locale, {
      hour: "numeric",
      minute: "2-digit",
    });
    return `${prefix} ${timeStr}`;
  }
  const dateStr = date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
  });
  return `${prefix} ${dateStr}`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ChatRoom({
  token,
  currentUser,
  peer,
  isGroup,
  messages,
  contacts,
  language,
  lowDataMode,
  autoDownloadMedia = "wifi",
  chatBackground = "default",
  chatFontSize = "medium",
  translationLanguage,
  autoTranslateIncoming = false,
  onBack,
  onStartCall,
  onQueueMessage,
  onMessageSent,
  onDeleteMessage,
  onUserUpdated,
  onClearMessages,
  onOpenPeerChat,
}: ChatRoomProps) {
  const t = TRANSLATIONS[language];
  const locale = getLocaleForLanguage(language);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [translateTarget, setTranslateTarget] = useState<LanguageCode>(
    translationLanguage || language
  );

  const [outboundTranslateEnabled, setOutboundTranslateEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(OUTBOUND_TRANSLATE_STORAGE_KEY);
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });
  const [sendMenuOpen, setSendMenuOpen] = useState(false);
  const [translatingSend, setTranslatingSend] = useState(false);
  const [composerError, setComposerError] = useState("");
  const [pendingVoice, setPendingVoice] = useState<PendingVoiceDraft | null>(null);

  const [trayMode, setTrayMode] = useState<BottomTrayMode>("none");
  const [menuOpen, setMenuOpen] = useState(false);

  // 3-dot Menu features state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatchIdx, setSearchMatchIdx] = useState(0);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [mediaTab, setMediaTab] = useState<MediaTabKey>("album");
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [newGroupNameDraft, setNewGroupNameDraft] = useState("");
  const [addingMembers, setAddingMembers] = useState(false);
  const [wallpaperOpen, setWallpaperOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);

  // Attachment sub-modals, Auto-Download OFF cache, Swipe-Reply & Menus
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [pendingMedia, setPendingMedia] = useState<PendingMediaUpload | null>(null);
  const [downloadedMedia, setDownloadedMedia] = useState<Record<string, string>>({});
  const [downloadingMediaIds, setDownloadingMediaIds] = useState<Record<string, boolean>>({});
  const [expiredMediaIds, setExpiredMediaIds] = useState<Record<string, boolean>>({});
  const [lightboxMedia, setLightboxMedia] = useState<{
    msg: Message;
    src: string;
    kind: "image" | "video";
  } | null>(null);
  const [lightboxMenuOpen, setLightboxMenuOpen] = useState(false);

  const [replyTo, setReplyTo] = useState<ReplyPreview | null>(null);
  const [contextMenuMsg, setContextMenuMsg] = useState<Message | null>(null);
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [forwardingToId, setForwardingToId] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState("");

  // Swipe-right-to-reply & long-press pointer tracking
  const [swipeState, setSwipeState] = useState<{ id: string; dx: number } | null>(null);
  const pointerGestureRef = useRef<{
    msg: Message;
    startX: number;
    startY: number;
    dx: number;
    swiping: boolean;
    longPressFired: boolean;
    timer: ReturnType<typeof setTimeout> | null;
  } | null>(null);

  // SUR AI assistant state
  const [surAiPrompt, setSurAiPrompt] = useState("");
  const [surAiReply, setSurAiReply] = useState("");
  const [surAiLoading, setSurAiLoading] = useState(false);

  const [textTranslations, setTextTranslations] = useState<
    Record<string, TextTranslationState>
  >({});
  const [voiceTranslations, setVoiceTranslations] = useState<
    Record<string, VoiceTranslationState>
  >({});

  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordSecondsRef = useRef(0);
  const cancelRecordingRef = useRef(false);

  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messageNodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const inFlightMediaRef = useRef<Record<string, boolean>>({});

  // Hidden file inputs for Gallery, File, Audio
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);

  // Live Camera preview refs
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const mutedIds = currentUser.preferences?.mutedConversationIds || [];
  const privacyIds = currentUser.preferences?.privacyConversationIds || [];
  const isMuted = mutedIds.includes(peer.id);
  const isPrivacyChat = privacyIds.includes(peer.id);

  const syncDraftFromEl = (el: HTMLTextAreaElement, fallbackData?: string) => {
    const val = el.value || fallbackData || "";
    setDraft(val);
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const setComposerDraft = (nextText: string) => {
    if (textareaRef.current) {
      textareaRef.current.value = nextText;
      textareaRef.current.style.height = "auto";
      if (nextText) {
        textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
      }
    }
    setDraft(nextText);
  };

  const autoTranslatedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setTranslateTarget(translationLanguage || language);
  }, [translationLanguage, language]);

  useEffect(() => {
    autoTranslatedIdsRef.current.clear();
  }, [peer.id, translateTarget]);

  useEffect(() => {
    if (!autoTranslateIncoming) return;
    for (const msg of messages) {
      if (
        msg.senderId !== currentUser.id &&
        msg.type === "text" &&
        msg.text.trim() &&
        !textTranslations[msg.id] &&
        !autoTranslatedIdsRef.current.has(msg.id)
      ) {
        autoTranslatedIdsRef.current.add(msg.id);
        void handleTranslateText(msg);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoTranslateIncoming, messages, peer.id, translateTarget]);

  useEffect(() => {
    if (!searchOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, peer.id, searchOpen]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.value = "";
      textareaRef.current.style.height = "auto";
    }
    setDraft("");
    setSendMenuOpen(false);
    setTrayMode("none");
    setMenuOpen(false);
    setSearchOpen(false);
    setSearchQuery("");
    setComposerError("");
    setPendingVoice(null);
    setClearConfirmOpen(false);
    setReplyTo(null);
    setContextMenuMsg(null);
    setForwardMsg(null);
    setPendingMedia(null);
    setLightboxMedia(null);
    setLightboxMenuOpen(false);
  }, [peer.id]);

  useEffect(() => {
    return () => {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
      }
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  // Camera stream lifecycle
  useEffect(() => {
    if (!cameraModalOpen) {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
        cameraStreamRef.current = null;
      }
      return;
    }
    let active = true;
    setCameraError("");
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          cameraVideoRef.current.play().catch(() => {});
        }
      })
      .catch(() => {
        if (active) {
          setCameraError(t.plusMenu.cameraUnavailable);
        }
      });

    return () => {
      active = false;
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
        cameraStreamRef.current = null;
      }
    };
  }, [cameraModalOpen, t.plusMenu.cameraUnavailable]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages
      .filter((m) => m.text && m.text.toLowerCase().includes(q))
      .map((m) => m.id);
  }, [messages, searchQuery]);

  useEffect(() => {
    setSearchMatchIdx(0);
    if (searchMatches.length > 0) {
      const node = messageNodeRefs.current[searchMatches[searchMatches.length - 1]];
      node?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [searchMatches]);

  const jumpToSearchMatch = (delta: number) => {
    if (searchMatches.length === 0) return;
    const nextIdx =
      (searchMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setSearchMatchIdx(nextIdx);
    const id = searchMatches[nextIdx];
    messageNodeRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const toggleOutboundTranslate = () => {
    setOutboundTranslateEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(OUTBOUND_TRANSLATE_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      if (!next) setSendMenuOpen(false);
      return next;
    });
  };

  const stopAudioPlayback = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    setPlayingAudioId(null);
  };

  const playBase64Audio = (playKey: string, base64: string, mimeType = "audio/wav") => {
    if (playingAudioId === playKey) {
      stopAudioPlayback();
      return;
    }
    stopAudioPlayback();
    const src =
      base64.startsWith("data:") || /^https?:\/\//i.test(base64)
        ? base64
        : `data:${mimeType};base64,${base64}`;
    const audio = new Audio(src);
    audioPlayerRef.current = audio;
    setPlayingAudioId(playKey);
    audio.onended = () => {
      setPlayingAudioId(null);
      audioPlayerRef.current = null;
    };
    audio.onerror = () => {
      setPlayingAudioId(null);
      audioPlayerRef.current = null;
    };
    audio.play().catch(() => {
      setPlayingAudioId(null);
    });
  };

  const showToast = (text: string) => {
    setActionToast(text);
    setTimeout(() => {
      setActionToast((curr) => (curr === text ? "" : curr));
    }, 2200);
  };

  const buildReplySnippet = (m: Message): string => {
    if (m.type === "text") return m.text.slice(0, 90);
    if (m.type === "voice") return m.text || t.chatRoom.voiceMessage;
    if (m.type === "image") return m.fileName || "Photo";
    if (m.type === "video") return m.fileName || "Video";
    if (m.type === "file") return m.fileName || "Document";
    if (m.type === "location") return m.location?.label || t.chatRoom.sharedLocationLabel;
    if (m.type === "contact") return m.sharedContact?.name || "Contact";
    return m.text || "";
  };

  const triggerStartReply = (m: Message) => {
    const senderName =
      m.senderId === currentUser.id
        ? currentUser.name
        : m.senderName || peer.name;
    setReplyTo({
      id: m.id,
      senderId: m.senderId,
      senderName,
      type: m.type,
      text: buildReplySnippet(m),
    });
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(25);
      } catch {
        // Ignore
      }
    }
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const getMediaDataUrl = (m: Message): string => {
    if (downloadedMedia[m.id]) return downloadedMedia[m.id];
    const cached = sessionMediaCache.get(m.id);
    if (cached) return cached;
    if (m.mediaBase64) {
      const mime =
        m.mediaMimeType || (m.type === "video" ? "video/mp4" : "image/jpeg");
      const dataUrl = `data:${mime};base64,${m.mediaBase64}`;
      sessionMediaCache.set(m.id, dataUrl);
      return dataUrl;
    }
    return "";
  };

  const ensureMediaDataUrl = async (m: Message): Promise<string> => {
    const existing = getMediaDataUrl(m);
    if (existing) {
      markMediaDownloadedOnDevice(m.id);
      return existing;
    }
    if (m.mediaExpired || expiredMediaIds[m.id]) {
      throw new Error(t.chatRoom.mediaExpired);
    }
    if (inFlightMediaRef.current[m.id]) {
      return "";
    }
    inFlightMediaRef.current[m.id] = true;
    setDownloadingMediaIds((prev) => ({ ...prev, [m.id]: true }));
    try {
      const res = await dbService.fetchMessageMedia(token, m.id);
      const mime =
        res.mediaMimeType || m.mediaMimeType || (m.type === "video" ? "video/mp4" : "image/jpeg");
      const dataUrl = `data:${mime};base64,${res.mediaBase64}`;
      sessionMediaCache.set(m.id, dataUrl);
      markMediaDownloadedOnDevice(m.id);
      setDownloadedMedia((prev) => ({ ...prev, [m.id]: dataUrl }));
      return dataUrl;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "";
      if (errMsg.includes("30 days")) {
        setExpiredMediaIds((prev) => ({ ...prev, [m.id]: true }));
      }
      throw err;
    } finally {
      delete inFlightMediaRef.current[m.id];
      setDownloadingMediaIds((prev) => {
        const next = { ...prev };
        delete next[m.id];
        return next;
      });
    }
  };

  // Load sent/cached media, or auto-download incoming media when Weak Network Mode is off and Auto-Download allows it
  useEffect(() => {
    const allowIncomingAuto = shouldAutoDownloadMedia(lowDataMode, autoDownloadMedia);
    for (const m of messages) {
      if (m.type !== "image" && m.type !== "video") continue;
      if (m.mediaExpired || expiredMediaIds[m.id]) continue;
      if (downloadedMedia[m.id]) continue;

      const cached = sessionMediaCache.get(m.id);
      if (cached) {
        setDownloadedMedia((prev) => (prev[m.id] ? prev : { ...prev, [m.id]: cached }));
        continue;
      }

      if (
        m.senderId === currentUser.id ||
        hasDownloadedMediaOnDevice(m.id) ||
        allowIncomingAuto
      ) {
        if (!inFlightMediaRef.current[m.id]) {
          ensureMediaDataUrl(m).catch(() => {});
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, currentUser.id, expiredMediaIds, lowDataMode, autoDownloadMedia]);

  const handleDownloadMediaToDevice = async (m: Message) => {
    try {
      const dataUrl = await ensureMediaDataUrl(m);
      const a = document.createElement("a");
      a.href = dataUrl;
      const fallbackExt = m.type === "video" ? "webm" : "jpg";
      a.download = m.fileName || `sur_${m.type}_${Date.now()}.${fallbackExt}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    }
  };

  const handleShareMedia = async (m: Message) => {
    try {
      const dataUrl = await ensureMediaDataUrl(m);
      const mime =
        m.mediaMimeType || (m.type === "video" ? "video/mp4" : "image/jpeg");
      const name =
        m.fileName || `sur_${m.type}.${m.type === "video" ? "webm" : "jpg"}`;
      const file = dataUrlToFile(dataUrl, name, mime);
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function"
      ) {
        try {
          if (navigator.canShare?.({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: name,
              text: m.text || undefined,
            });
            return;
          }
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === "AbortError") {
            return;
          }
        }
      }
      // Fallback: save file & notify user
      await handleDownloadMediaToDevice(m);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    }
  };

  const handleCopyMessage = async (m: Message) => {
    let textToCopy = "";
    if (m.type === "text") textToCopy = m.text;
    else if (m.type === "voice") textToCopy = m.text || t.chatRoom.voiceMessage;
    else if (m.type === "location" && m.location) {
      textToCopy = `https://maps.google.com/?q=${m.location.lat},${m.location.lng}`;
    } else if (m.type === "contact" && m.sharedContact) {
      textToCopy = `${m.sharedContact.name} (${m.sharedContact.phone})`;
    } else {
      textToCopy = m.fileName || m.text || "";
    }
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      showToast(t.chatRoom.copiedNotice);
    } catch {
      showToast(t.chatRoom.copiedNotice);
    }
  };

  const handleDeleteSingleMessage = async (m: Message) => {
    setContextMenuMsg(null);
    if (lightboxMedia?.msg.id === m.id) {
      setLightboxMedia(null);
      setLightboxMenuOpen(false);
    }
    try {
      await dbService.deleteMessage(token, m.id);
      onDeleteMessage(peer.id, m.id);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    }
  };

  const handleForwardToPeer = async (targetPeerId: string) => {
    if (!forwardMsg || forwardingToId) return;
    setForwardingToId(targetPeerId);
    setComposerError("");
    try {
      let saved: Message;
      if (forwardMsg.type === "text") {
        saved = await dbService.sendTextMessage(token, targetPeerId, forwardMsg.text, {
          forwarded: true,
        });
      } else if (forwardMsg.type === "voice" && forwardMsg.audioBase64) {
        saved = await dbService.sendVoiceMessage(
          token,
          targetPeerId,
          forwardMsg.audioBase64,
          forwardMsg.audioMimeType || "audio/webm",
          forwardMsg.durationSec || 1,
          forwardMsg.text,
          { forwarded: true }
        );
      } else if (forwardMsg.type === "image" || forwardMsg.type === "video") {
        const dataUrl = await ensureMediaDataUrl(forwardMsg);
        const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
        saved = await dbService.sendMediaMessage(token, targetPeerId, {
          type: forwardMsg.type,
          mediaBase64: b64,
          mediaMimeType:
            forwardMsg.mediaMimeType ||
            (forwardMsg.type === "video" ? "video/mp4" : "image/jpeg"),
          mediaQuality: forwardMsg.mediaQuality || "normal",
          fileName: forwardMsg.fileName || `sur_${forwardMsg.type}`,
          fileSize: forwardMsg.fileSize || Math.floor((b64.length * 3) / 4),
          text: forwardMsg.text,
          forwarded: true,
        });
        setDownloadedMedia((prev) => ({ ...prev, [saved.id]: dataUrl }));
      } else if (forwardMsg.type === "file" && forwardMsg.mediaBase64) {
        saved = await dbService.sendMediaMessage(token, targetPeerId, {
          type: "file",
          mediaBase64: forwardMsg.mediaBase64,
          mediaMimeType: forwardMsg.mediaMimeType || "application/octet-stream",
          fileName: forwardMsg.fileName || "Document",
          fileSize: forwardMsg.fileSize || 0,
          text: forwardMsg.text,
          forwarded: true,
        });
      } else if (forwardMsg.type === "location" && forwardMsg.location) {
        saved = await dbService.sendLocationMessage(token, targetPeerId, forwardMsg.location, {
          forwarded: true,
        });
      } else if (forwardMsg.type === "contact" && forwardMsg.sharedContact) {
        saved = await dbService.sendContactMessage(token, targetPeerId, forwardMsg.sharedContact, {
          forwarded: true,
        });
      } else {
        saved = await dbService.sendTextMessage(
          token,
          targetPeerId,
          forwardMsg.text || "Message",
          { forwarded: true }
        );
      }
      onMessageSent(saved);
      setForwardMsg(null);
      setLightboxMedia(null);
      setLightboxMenuOpen(false);
      showToast(t.chatRoom.forwardedLabel);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setForwardingToId(null);
    }
  };

  const handleRowPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    msg: Message
  ) => {
    if (msg.type === "missed_call") return;
    // Do not intercept interactive clicks if user taps a button/link immediately
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select")) return;

    if (pointerGestureRef.current?.timer) {
      clearTimeout(pointerGestureRef.current.timer);
    }

    const timer = setTimeout(() => {
      if (pointerGestureRef.current && !pointerGestureRef.current.swiping) {
        pointerGestureRef.current.longPressFired = true;
        setContextMenuMsg(msg);
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          try {
            navigator.vibrate(30);
          } catch {
            // Ignore
          }
        }
      }
    }, 440);

    pointerGestureRef.current = {
      msg,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      swiping: false,
      longPressFired: false,
      timer,
    };
  };

  const handleRowPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = pointerGestureRef.current;
    if (!g) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      if (g.timer) {
        clearTimeout(g.timer);
        g.timer = null;
      }
    }

    if (dx > 12 && dx > Math.abs(dy) * 1.2) {
      g.swiping = true;
      g.dx = Math.min(72, dx);
      setSwipeState({ id: g.msg.id, dx: g.dx });
    } else if (g.swiping && dx <= 12) {
      g.dx = 0;
      setSwipeState({ id: g.msg.id, dx: 0 });
    }
  };

  const handleRowPointerUp = () => {
    const g = pointerGestureRef.current;
    if (!g) return;
    if (g.timer) {
      clearTimeout(g.timer);
      g.timer = null;
    }
    if (g.swiping && g.dx >= 44) {
      triggerStartReply(g.msg);
    }
    pointerGestureRef.current = null;
    setSwipeState(null);
  };

  const dispatchTextMessage = async (textToSend: string) => {
    const activeReply = replyTo || undefined;
    const tempId = `pending_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const optimistic: Message = {
      id: tempId,
      conversationId: peer.id,
      senderId: currentUser.id,
      receiverId: peer.id,
      senderName: currentUser.name,
      isGroup,
      type: "text",
      text: textToSend,
      replyTo: activeReply,
      status: "sent",
      createdAt: Date.now(),
      pendingSync: true,
    };

    setComposerDraft("");
    setReplyTo(null);
    setSendMenuOpen(false);
    setComposerError("");
    onQueueMessage(optimistic);
    setSending(true);
    try {
      const saved = await dbService.sendTextMessage(token, peer.id, textToSend, {
        replyTo: activeReply,
      });
      onMessageSent(saved, tempId);
    } catch {
      // Kept in pendingSync queue for automatic retry
    } finally {
      setSending(false);
    }
  };

  const handleSendText = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = (textareaRef.current?.value ?? draft).trim();
    if (!trimmed || sending || translatingSend) return;
    await dispatchTextMessage(trimmed);
  };

  const handleTranslateAndSendText = async (targetLang: LanguageCode) => {
    const trimmed = (textareaRef.current?.value ?? draft).trim();
    if (!trimmed || sending || translatingSend) return;
    setTranslatingSend(true);
    setComposerError("");
    try {
      const result = await dbService.translateText(token, trimmed, targetLang);
      const translated = result.translatedText.trim() || trimmed;
      await dispatchTextMessage(translated);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.chatRoom.translationError);
    } finally {
      setTranslatingSend(false);
    }
  };

  const dispatchVoiceMessage = async (
    audioBase64: string,
    audioMimeType: string,
    durationSec: number,
    captionText = ""
  ) => {
    const activeReply = replyTo || undefined;
    const tempId = `pending_v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    onQueueMessage({
      id: tempId,
      conversationId: peer.id,
      senderId: currentUser.id,
      receiverId: peer.id,
      senderName: currentUser.name,
      isGroup,
      type: "voice",
      text: captionText,
      audioBase64,
      audioMimeType,
      durationSec,
      replyTo: activeReply,
      status: "sent",
      createdAt: Date.now(),
      pendingSync: true,
    });

    setPendingVoice(null);
    setReplyTo(null);
    setComposerError("");
    setSending(true);
    try {
      const saved = await dbService.sendVoiceMessage(
        token,
        peer.id,
        audioBase64,
        audioMimeType,
        durationSec,
        captionText,
        { replyTo: activeReply }
      );
      onMessageSent(saved, tempId);
    } catch {
      // Kept in pendingSync queue
    } finally {
      setSending(false);
    }
  };

  const handleTranslateAndSendVoice = async (targetLang: LanguageCode) => {
    if (!pendingVoice || sending || translatingSend) return;
    setTranslatingSend(true);
    setComposerError("");
    try {
      const result = await dbService.translateVoice(
        token,
        pendingVoice.base64,
        pendingVoice.mimeType,
        targetLang,
        true
      );
      const outBase64 = result.translatedAudioBase64 || pendingVoice.base64;
      const outMime = result.translatedAudioBase64
        ? result.translatedAudioMimeType || "audio/wav"
        : pendingVoice.mimeType;
      const caption = result.translatedText || result.transcript || "";
      await dispatchVoiceMessage(
        outBase64,
        outMime,
        pendingVoice.durationSec,
        caption
      );
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.chatRoom.translationError);
    } finally {
      setTranslatingSend(false);
    }
  };

  const runCompressionForPending = async (
    file: File,
    kind: "image" | "video",
    quality: MediaQuality
  ) => {
    setPendingMedia((prev) =>
      prev ? { ...prev, selectedQuality: quality, compressing: true, progressPct: 5, error: undefined } : prev
    );
    try {
      const compressed =
        kind === "image"
          ? await compressImage(file, quality)
          : await compressVideo(file, quality, (pct) => {
              setPendingMedia((prev) => (prev ? { ...prev, progressPct: pct } : prev));
            });

      setPendingMedia((prev) => {
        if (!prev || prev.file !== file) return prev;
        return {
          ...prev,
          compressing: false,
          progressPct: 100,
          variants: { ...prev.variants, [quality]: compressed },
        };
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : t.errors.generic;
      setPendingMedia((prev) =>
        prev ? { ...prev, compressing: false, error: errMsg } : prev
      );
    }
  };

  const openPendingMediaPicker = (file: File, kind: "image" | "video") => {
    setComposerError("");
    setTrayMode("none");
    setPendingMedia({
      kind,
      file,
      fileName: file.name || `${kind}_${Date.now()}.${kind === "image" ? "jpg" : "mp4"}`,
      originalSize: file.size,
      selectedQuality: "normal", // Normal is default
      caption: "",
      compressing: true,
      progressPct: 0,
      variants: {},
    });
    runCompressionForPending(file, kind, "normal");
  };

  const handleSelectMediaQuality = (quality: MediaQuality) => {
    if (!pendingMedia) return;
    if (pendingMedia.variants[quality]) {
      setPendingMedia((prev) =>
        prev ? { ...prev, selectedQuality: quality, error: undefined } : prev
      );
      return;
    }
    runCompressionForPending(pendingMedia.file, pendingMedia.kind, quality);
  };

  const handleSendPendingMedia = async () => {
    if (!pendingMedia || pendingMedia.compressing || sending) return;
    const variant = pendingMedia.variants[pendingMedia.selectedQuality];
    if (!variant) return;

    const activeReply = replyTo || undefined;
    const caption = pendingMedia.caption.trim();
    const outFileName =
      pendingMedia.kind === "image"
        ? pendingMedia.fileName.replace(/\.[^.]+$/, "") + ".jpg"
        : pendingMedia.fileName;

    setSending(true);
    setComposerError("");
    try {
      const saved = await dbService.sendMediaMessage(token, peer.id, {
        type: pendingMedia.kind,
        mediaBase64: variant.base64,
        mediaMimeType: variant.mimeType,
        mediaQuality: pendingMedia.selectedQuality,
        fileName: outFileName,
        fileSize: variant.sizeBytes,
        text: caption,
        replyTo: activeReply,
      });
      // Cache compressed preview persistently for sender; recipient still sees Auto-Download OFF
      sessionMediaCache.set(saved.id, variant.dataUrl);
      markMediaDownloadedOnDevice(saved.id);
      setDownloadedMedia((prev) => ({ ...prev, [saved.id]: variant.dataUrl }));
      setPendingMedia(null);
      setReplyTo(null);
      onMessageSent(saved);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setSending(false);
    }
  };

  const sendPickedFile = async (
    file: File,
    forcedType?: "image" | "video" | "file" | "voice"
  ) => {
    setComposerError("");
    const mime = file.type || "application/octet-stream";

    if (
      forcedType === "image" ||
      (!forcedType && mime.startsWith("image/"))
    ) {
      openPendingMediaPicker(file, "image");
      return;
    }

    if (
      forcedType === "video" ||
      (!forcedType && mime.startsWith("video/"))
    ) {
      openPendingMediaPicker(file, "video");
      return;
    }

    if (file.size > 4_800_000) {
      setComposerError("File must be under 4.8 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      if (!base64) return;
      const activeReply = replyTo || undefined;

      setTrayMode("none");
      setSending(true);
      try {
        if (forcedType === "voice" || mime.startsWith("audio/")) {
          const saved = await dbService.sendVoiceMessage(
            token,
            peer.id,
            base64,
            mime,
            Math.max(1, Math.round(file.size / 4000)),
            file.name,
            { replyTo: activeReply }
          );
          setReplyTo(null);
          onMessageSent(saved);
        } else {
          const saved = await dbService.sendMediaMessage(token, peer.id, {
            type: "file",
            mediaBase64: base64,
            mediaMimeType: mime,
            fileName: file.name,
            fileSize: file.size,
            text: file.name,
            replyTo: activeReply,
          });
          setReplyTo(null);
          onMessageSent(saved);
        }
      } catch (err: unknown) {
        setComposerError(err instanceof Error ? err.message : t.errors.generic);
      } finally {
        setSending(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCaptureCameraPhoto = async () => {
    const video = cameraVideoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `camera_${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        setCameraModalOpen(false);
        openPendingMediaPicker(capturedFile, "image");
      },
      "image/jpeg",
      0.92
    );
  };

  const handleShareLocation = () => {
    setComposerError("");
    setTrayMode("none");
    const sendLoc = async (lat: number, lng: number, label: string) => {
      setSending(true);
      try {
        const saved = await dbService.sendLocationMessage(token, peer.id, {
          lat,
          lng,
          label,
        });
        onMessageSent(saved);
      } catch (err: unknown) {
        setComposerError(err instanceof Error ? err.message : t.errors.generic);
      } finally {
        setSending(false);
      }
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          sendLoc(
            pos.coords.latitude,
            pos.coords.longitude,
            t.chatRoom.sharedLocationLabel
          );
        },
        () => {
          sendLoc(23.8103, 90.4125, t.chatRoom.sharedLocationLabel);
        },
        { timeout: 5000 }
      );
    } else {
      sendLoc(23.8103, 90.4125, t.chatRoom.sharedLocationLabel);
    }
  };

  const handleShareContact = async (cUser: User) => {
    setContactPickerOpen(false);
    setTrayMode("none");
    setSending(true);
    try {
      const saved = await dbService.sendContactMessage(token, peer.id, {
        id: cUser.id,
        name: cUser.name,
        phone: cUser.phone,
      });
      onMessageSent(saved);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setSending(false);
    }
  };

  const handleAskSurAi = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const prompt = surAiPrompt.trim();
    if (!prompt || surAiLoading) return;
    setSurAiLoading(true);
    setComposerError("");
    try {
      const recent = messages
        .filter((m) => m.type === "text" && m.text)
        .slice(-5)
        .map((m) => `${m.senderId === currentUser.id ? "Me" : peer.name}: ${m.text}`);
      const res = await dbService.askSurAi(token, prompt, language, recent);
      setSurAiReply(res.reply);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.chatRoom.translationError);
    } finally {
      setSurAiLoading(false);
    }
  };

  const startRecording = async () => {
    setMicError("");
    setComposerError("");
    setSendMenuOpen(false);
    setTrayMode("none");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
      ];
      const mimeType =
        preferredTypes.find((mt) => MediaRecorder.isTypeSupported(mt)) || "";

      const options: MediaRecorderOptions = {};
      if (mimeType) options.mimeType = mimeType;
      options.audioBitsPerSecond = lowDataMode ? 16000 : 32000;

      const recorder = new MediaRecorder(stream, options);

      recordChunksRef.current = [];
      cancelRecordingRef.current = false;
      recordSecondsRef.current = 0;
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (recordTimerRef.current) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setRecording(false);

        if (cancelRecordingRef.current || recordChunksRef.current.length === 0) {
          return;
        }

        const actualMime = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(recordChunksRef.current, { type: actualMime });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = typeof reader.result === "string" ? reader.result : "";
          const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
          if (!base64) return;

          const cleanMime = actualMime.split(";")[0];
          const duration = Math.max(1, recordSecondsRef.current);

          if (outboundTranslateEnabled) {
            setPendingVoice({
              base64,
              mimeType: cleanMime,
              durationSec: duration,
            });
          } else {
            await dispatchVoiceMessage(base64, cleanMime, duration, "");
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);

      recordTimerRef.current = setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      setMicError(t.chatRoom.micDenied);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      cancelRecordingRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      cancelRecordingRef.current = true;
      mediaRecorderRef.current.stop();
    }
  };

  useBackHandler(true, onBack, 20);
  useBackHandler(Boolean(replyTo), () => setReplyTo(null), 35);
  useBackHandler(trayMode !== "none", () => setTrayMode("none"), 40);
  useBackHandler(sendMenuOpen, () => setSendMenuOpen(false), 40);
  useBackHandler(menuOpen, () => setMenuOpen(false), 40);
  useBackHandler(
    searchOpen,
    () => {
      setSearchOpen(false);
      setSearchQuery("");
    },
    40
  );
  useBackHandler(recording, cancelRecording, 45);
  useBackHandler(
    Boolean(pendingVoice),
    () => {
      stopAudioPlayback();
      setPendingVoice(null);
    },
    45
  );
  useBackHandler(mediaModalOpen, () => setMediaModalOpen(false), 50);
  useBackHandler(addMembersOpen, () => setAddMembersOpen(false), 50);
  useBackHandler(wallpaperOpen, () => setWallpaperOpen(false), 50);
  useBackHandler(clearConfirmOpen, () => setClearConfirmOpen(false), 50);
  useBackHandler(contactPickerOpen, () => setContactPickerOpen(false), 50);
  useBackHandler(Boolean(contextMenuMsg), () => setContextMenuMsg(null), 50);
  useBackHandler(Boolean(forwardMsg), () => setForwardMsg(null), 50);
  useBackHandler(cameraModalOpen, () => setCameraModalOpen(false), 60);
  useBackHandler(Boolean(pendingMedia), () => setPendingMedia(null), 60);
  useBackHandler(
    Boolean(lightboxMedia),
    () => {
      setLightboxMenuOpen(false);
      setLightboxMedia(null);
    },
    65
  );

  const handleTranslateText = async (msg: Message) => {
    const existing = textTranslations[msg.id];
    if (
      existing &&
      existing.translatedText &&
      existing.targetLanguage === translateTarget
    ) {
      setTextTranslations((prev) => ({
        ...prev,
        [msg.id]: { ...existing, visible: !existing.visible },
      }));
      return;
    }

    setTextTranslations((prev) => ({
      ...prev,
      [msg.id]: { loading: true, visible: true, targetLanguage: translateTarget },
    }));

    try {
      const res = await dbService.translateText(token, msg.text, translateTarget);
      setTextTranslations((prev) => ({
        ...prev,
        [msg.id]: {
          loading: false,
          visible: true,
          detectedLanguage: res.detectedLanguage,
          translatedText: res.translatedText,
          targetLanguage: translateTarget,
        },
      }));
    } catch (err: unknown) {
      setTextTranslations((prev) => ({
        ...prev,
        [msg.id]: {
          loading: false,
          visible: true,
          error: err instanceof Error ? err.message : t.chatRoom.translationError,
        },
      }));
    }
  };

  const handleListenTranslatedText = async (msgId: string) => {
    const tr = textTranslations[msgId];
    if (!tr || !tr.translatedText) return;
    if (tr.audioBase64) {
      playBase64Audio(`tts_${msgId}`, tr.audioBase64, tr.audioMimeType || "audio/wav");
      return;
    }
    setTextTranslations((prev) => ({
      ...prev,
      [msgId]: { ...prev[msgId], audioLoading: true, error: undefined },
    }));
    try {
      const targetLang = tr.targetLanguage || translateTarget;
      const audio = await dbService.speakText(token, tr.translatedText, targetLang);
      setTextTranslations((prev) => ({
        ...prev,
        [msgId]: {
          ...prev[msgId],
          audioLoading: false,
          audioBase64: audio.audioBase64,
          audioMimeType: audio.mimeType,
        },
      }));
      playBase64Audio(`tts_${msgId}`, audio.audioBase64, audio.mimeType);
    } catch (err: unknown) {
      setTextTranslations((prev) => ({
        ...prev,
        [msgId]: {
          ...prev[msgId],
          audioLoading: false,
          error: err instanceof Error ? err.message : t.chatRoom.translationError,
        },
      }));
    }
  };

  const handleTranslateVoice = async (msg: Message) => {
    if (!msg.audioBase64) return;
    const existing = voiceTranslations[msg.id];
    if (
      existing &&
      existing.result &&
      existing.targetLanguage === translateTarget
    ) {
      setVoiceTranslations((prev) => ({
        ...prev,
        [msg.id]: { ...existing, visible: !existing.visible },
      }));
      return;
    }

    setVoiceTranslations((prev) => ({
      ...prev,
      [msg.id]: { loading: true, visible: true, targetLanguage: translateTarget },
    }));

    try {
      const result = await dbService.translateVoice(
        token,
        msg.audioBase64,
        msg.audioMimeType || "audio/webm",
        translateTarget,
        true
      );
      setVoiceTranslations((prev) => ({
        ...prev,
        [msg.id]: {
          loading: false,
          visible: true,
          result,
          targetLanguage: translateTarget,
        },
      }));
      if (result.translatedAudioBase64) {
        playBase64Audio(
          `voice_tr_${msg.id}`,
          result.translatedAudioBase64,
          result.translatedAudioMimeType || "audio/wav"
        );
      }
    } catch (err: unknown) {
      setVoiceTranslations((prev) => ({
        ...prev,
        [msg.id]: {
          loading: false,
          visible: true,
          error: err instanceof Error ? err.message : t.chatRoom.translationError,
        },
      }));
    }
  };

  const toggleMuteConversation = async () => {
    setMenuOpen(false);
    const nextMuted = isMuted
      ? mutedIds.filter((id) => id !== peer.id)
      : [...mutedIds, peer.id];
    try {
      const updated = await authService.updatePreferences(token, {
        mutedConversationIds: nextMuted,
      });
      onUserUpdated(updated);
    } catch {
      // Ignore
    }
  };

  const togglePrivacyChat = async () => {
    setMenuOpen(false);
    const nextPrivacy = isPrivacyChat
      ? privacyIds.filter((id) => id !== peer.id)
      : [...privacyIds, peer.id];
    try {
      const updated = await authService.updatePreferences(token, {
        privacyConversationIds: nextPrivacy,
      });
      onUserUpdated(updated);
    } catch {
      // Ignore
    }
  };

  const handleChangeWallpaper = async (bg: ChatBackgroundId) => {
    try {
      const updated = await authService.updatePreferences(token, {
        chatBackground: bg,
      });
      onUserUpdated(updated);
    } catch {
      // Ignore
    }
  };

  const handleConfirmClearChat = async () => {
    setClearingChat(true);
    try {
      await dbService.clearChatHistory(token, peer.id);
      onClearMessages(peer.id);
      setClearConfirmOpen(false);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setClearingChat(false);
    }
  };

  const handleAddMembersSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedMemberIds.length === 0 || addingMembers) return;
    setAddingMembers(true);
    try {
      if (isGroup) {
        const res = await dbService.addGroupMembers(token, peer.id, selectedMemberIds);
        if (res.message) onMessageSent(res.message);
        setAddMembersOpen(false);
        setSelectedMemberIds([]);
      } else {
        const gName =
          newGroupNameDraft.trim() || `${currentUser.name.split(" ")[0]} & ${peer.name.split(" ")[0]}`;
        const grp = await dbService.createGroup(token, gName, [
          peer.id,
          ...selectedMemberIds,
        ]);
        setAddMembersOpen(false);
        setSelectedMemberIds([]);
        setNewGroupNameDraft("");
        onOpenPeerChat(grp.id);
      }
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setAddingMembers(false);
    }
  };

  // Media viewer collections
  const albumMessages = useMemo(
    () =>
      messages.filter(
        (m) =>
          (m.type === "image" || m.type === "video") &&
          !m.mediaExpired &&
          !expiredMediaIds[m.id] &&
          Boolean(downloadedMedia[m.id] || m.mediaBase64 || m.hasMedia)
      ),
    [messages, downloadedMedia, expiredMediaIds]
  );
  const voiceMessages = useMemo(
    () => messages.filter((m) => m.type === "voice" && m.audioBase64),
    [messages]
  );
  const fileMessages = useMemo(
    () => messages.filter((m) => m.type === "file" && m.mediaBase64),
    [messages]
  );
  const linkItems = useMemo(() => {
    const items: Array<{ id: string; url: string; createdAt: number }> = [];
    const regex = /https?:\/\/[^\s]+/gi;
    for (const m of messages) {
      if (!m.text) continue;
      const matches = m.text.match(regex);
      if (matches) {
        for (const url of matches) {
          items.push({ id: `${m.id}_${url}`, url, createdAt: m.createdAt });
        }
      }
    }
    return items;
  }, [messages]);

  const directContacts = useMemo(
    () => contacts.filter((c) => !c.isGroup && c.user.id !== peer.id).map((c) => c.user),
    [contacts, peer.id]
  );

  const sendLabelMap: Record<LanguageCode, string> = {
    en: t.chatRoom.sendInEn,
    bn: t.chatRoom.sendInBn,
    ar: t.chatRoom.sendInAr,
    ur: t.chatRoom.sendInUr,
    hi: t.chatRoom.sendInHi,
    es: t.chatRoom.sendInEs,
  };

  const sendLanguageOptions: Array<{ code: LanguageCode; label: string }> =
    SUPPORTED_LANGUAGES.map((code) => ({
      code,
      label: sendLabelMap[code],
    }));

  const bgClass = CHAT_BG_CLASSES[chatBackground] || CHAT_BG_CLASSES.default;
  const fontClass = CHAT_FONT_CLASSES[chatFontSize] || CHAT_FONT_CLASSES.medium;

  const statusText = isGroup
    ? peer.status
    : peer.online
      ? t.chats.online
      : formatLastSeen(peer.lastSeenAt, locale, t.chatRoom.lastSeenPrefix, t.chats.offline);

  return (
    <div className={`relative flex flex-col h-full ${bgClass}`}>
      {/* Modern SUR Blue Header: Back | Photo + Name & Online/Last Seen | Audio Call -> Video Call -> 3-Dots */}
      <header className="relative z-30 h-[60px] px-2.5 sm:px-4 bg-[#167BE0] text-white flex items-center justify-between gap-2 shrink-0 pt-safe shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="min-h-[42px] min-w-[38px] flex items-center justify-center rounded-full hover:bg-white/15 active:scale-95 transition-all shrink-0"
          >
            <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
          </button>

          {isGroup ? (
            <div className="w-10 h-10 rounded-full bg-white/20 text-white flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
          ) : (
            <Avatar name={peer.name} src={peer.avatar} size="sm" />
          )}

          <div className="min-w-0 ps-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="font-display font-bold text-[15.5px] text-white truncate">
                {peer.name}
              </h2>
              {isPrivacyChat && (
                <Lock className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-label={t.chatRoom.menuPrivacyChat} />
              )}
              {isMuted && (
                <BellOff className="w-3.5 h-3.5 text-blue-200 shrink-0" aria-label={t.chatRoom.mutedNotice} />
              )}
            </div>
            <p className="text-[11.5px] text-blue-100 truncate flex items-center gap-1.5">
              {!isGroup && peer.online && (
                <span className="w-2 h-2 rounded-full bg-[#2EE660] shrink-0" />
              )}
              <span className="truncate">{statusText}</span>
            </p>
          </div>
        </div>

        {/* Right Header Icons: Video Call -> Audio Call -> 3 Dots */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onStartCall(peer, "video")}
            aria-label={t.chatRoom.videoCallAction}
            className="w-10 h-10 rounded-full hover:bg-white/15 active:scale-95 text-white flex items-center justify-center transition-all"
          >
            <Video className="w-[21px] h-[21px]" strokeWidth={2} />
          </button>

          <button
            type="button"
            onClick={() => onStartCall(peer, "audio")}
            aria-label={t.chatRoom.audioCallAction}
            className="w-10 h-10 rounded-full hover:bg-white/15 active:scale-95 text-white flex items-center justify-center transition-all"
          >
            <Phone className="w-[19px] h-[19px]" strokeWidth={2} />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="More options"
            aria-expanded={menuOpen}
            className="w-9 h-10 rounded-full hover:bg-white/15 active:scale-95 text-white flex items-center justify-center transition-all"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Dot Dropdown Menu */}
        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="absolute end-3 top-[58px] z-40 w-64 rounded-2xl bg-white text-slate-900 shadow-xl border border-slate-200/80 py-1.5 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSearchOpen(true);
                }}
                className="w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-slate-50 text-start"
              >
                <Search className="w-4 h-4 text-[#167BE0]" />
                <span>{t.chatRoom.menuSearch}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setMediaTab("album");
                  setMediaModalOpen(true);
                }}
                className="w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-slate-50 text-start"
              >
                <Images className="w-4 h-4 text-[#167BE0]" />
                <span>{t.chatRoom.menuMedia}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSelectedMemberIds([]);
                  setNewGroupNameDraft("");
                  setAddMembersOpen(true);
                }}
                className="w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-slate-50 text-start"
              >
                <UserPlus className="w-4 h-4 text-[#167BE0]" />
                <span>{t.chatRoom.menuAddMembers}</span>
              </button>

              <button
                type="button"
                onClick={toggleMuteConversation}
                className="w-full px-4 py-2.5 text-sm font-medium flex items-center justify-between gap-3 hover:bg-slate-50 text-start"
              >
                <span className="flex items-center gap-3">
                  {isMuted ? (
                    <Bell className="w-4 h-4 text-[#167BE0]" />
                  ) : (
                    <BellOff className="w-4 h-4 text-[#167BE0]" />
                  )}
                  <span>{isMuted ? t.chatRoom.menuUnmute : t.chatRoom.menuMute}</span>
                </span>
                {isMuted && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-[#167BE0]">
                    ON
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setWallpaperOpen(true);
                }}
                className="w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-slate-50 text-start"
              >
                <Palette className="w-4 h-4 text-[#167BE0]" />
                <span>{t.chatRoom.menuWallpaper}</span>
              </button>

              <button
                type="button"
                onClick={togglePrivacyChat}
                className="w-full px-4 py-2.5 text-sm font-medium flex items-center justify-between gap-3 hover:bg-slate-50 text-start"
              >
                <span className="flex items-center gap-3">
                  <ShieldCheck className="w-4 h-4 text-[#167BE0]" />
                  <span>{t.chatRoom.menuPrivacyChat}</span>
                </span>
                {isPrivacyChat && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                    ON
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setClearConfirmOpen(true);
                }}
                className="w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-rose-50 text-rose-600 text-start"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.chatRoom.menuClearHistory}</span>
              </button>

              <div className="my-1 border-t border-slate-100" />

              {/* Compact Translation Language & Outbound Switcher */}
              <div className="px-4 py-2 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                  <span className="flex items-center gap-1.5">
                    <Languages className="w-3.5 h-3.5 text-[#167BE0]" />
                    <span>{t.chatRoom.translateTo}</span>
                  </span>
                  <button
                    type="button"
                    onClick={toggleOutboundTranslate}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      outboundTranslateEnabled
                        ? "bg-blue-50 text-[#167BE0]"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {outboundTranslateEnabled ? "Auto ON" : "Auto OFF"}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {SUPPORTED_LANGUAGES.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setTranslateTarget(code)}
                      className={`py-1 px-1.5 rounded-lg text-[11px] font-semibold truncate transition-colors ${
                        translateTarget === code
                          ? "bg-[#167BE0] text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {LANGUAGE_LABELS[code].native}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </header>

      {/* Inline Search Bar (when Search selected from 3-dot menu) */}
      {searchOpen && (
        <div className="z-20 bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-2 shrink-0">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.chatRoom.searchMessagesPlaceholder}
            autoFocus
            className="flex-1 min-w-0 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {searchQuery.trim() && (
            <span className="text-xs text-slate-500 tabular-nums shrink-0">
              {searchMatches.length > 0
                ? `${searchMatchIdx + 1}/${searchMatches.length}`
                : t.chatRoom.noSearchMatches}
            </span>
          )}
          <button
            type="button"
            onClick={() => jumpToSearchMatch(-1)}
            disabled={searchMatches.length === 0}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 disabled:opacity-40"
            aria-label="Previous match"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => jumpToSearchMatch(1)}
            disabled={searchMatches.length === 0}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 disabled:opacity-40"
            aria-label="Next match"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery("");
            }}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Privacy Chat Active Banner */}
      {isPrivacyChat && (
        <div className="bg-emerald-50/95 border-b border-emerald-200/70 px-3 py-1.5 flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-emerald-800 shrink-0">
          <Lock className="w-3.5 h-3.5 text-emerald-600" />
          <span>{t.chatRoom.privacyChatBanner}</span>
        </div>
      )}

      {/* Scrollable Messages Area */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden sur-scroll px-3 sm:px-5 pt-4 pb-2 space-y-3">
        {messages.map((msg) => {
          const isMine = msg.senderId === currentUser.id;
          const isSearchHighlighted =
            searchOpen &&
            searchQuery.trim() &&
            searchMatches[searchMatchIdx] === msg.id;

          // 1. MISSED CALL ROUND TABLET PILL (centered, red icon + text + time/date, NO call back button)
          if (msg.type === "missed_call") {
            return (
              <div
                key={msg.id}
                ref={(el) => {
                  messageNodeRefs.current[msg.id] = el;
                }}
                className="flex justify-center my-2"
              >
                <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/95 border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.06)]">
                  <span className="w-6 h-6 rounded-full bg-rose-50 border border-rose-200 text-rose-500 flex items-center justify-center shrink-0">
                    <PhoneMissed className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[13px] font-medium text-slate-800 whitespace-nowrap">
                    {msg.callType === "video"
                      ? t.chatRoom.missedVideoCall
                      : t.chatRoom.missedAudioCall}
                  </span>
                  <span className="text-[12px] text-slate-500 tabular-nums whitespace-nowrap ps-1">
                    {formatMissedCallTimestamp(msg.createdAt, locale)}
                  </span>
                </div>
              </div>
            );
          }

          const currentSwipeDx = swipeState?.id === msg.id ? swipeState.dx : 0;

          // 2. VOICE MESSAGE ROUND TABLET PILL + SMALL TRANSCRIBED PILL BELOW
          if (msg.type === "voice") {
            const voiceTr = voiceTranslations[msg.id];
            const isVoicePlaying = playingAudioId === `voice_${msg.id}`;
            const hasTranscriptOrTr = Boolean(voiceTr?.visible || msg.text?.trim());

            return (
              <div
                key={msg.id}
                ref={(el) => {
                  messageNodeRefs.current[msg.id] = el;
                }}
                onPointerDown={(e) => handleRowPointerDown(e, msg)}
                onPointerMove={handleRowPointerMove}
                onPointerUp={handleRowPointerUp}
                onPointerCancel={handleRowPointerUp}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenuMsg(msg);
                }}
                style={{ touchAction: "pan-y" }}
                className="relative select-none"
              >
                {currentSwipeDx > 8 && (
                  <div
                    className="absolute start-0 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#167BE0] text-white flex items-center justify-center shadow-sm pointer-events-none"
                    style={{ opacity: Math.min(1, currentSwipeDx / 44) }}
                  >
                    <CornerUpLeft className="w-4 h-4" />
                  </div>
                )}

                <div
                  style={{
                    transform: currentSwipeDx > 0 ? `translateX(${currentSwipeDx}px)` : undefined,
                    transition: currentSwipeDx > 0 ? "none" : "transform 160ms ease-out",
                  }}
                  className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                >
                  {(msg.forwarded || msg.replyTo) && (
                    <div className="mb-1 flex flex-col gap-1 max-w-[82%] sm:max-w-[68%]">
                      {msg.forwarded && (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500 px-1">
                          <Forward className="w-3 h-3" />
                          <span>{t.chatRoom.forwardedLabel}</span>
                        </span>
                      )}
                      {msg.replyTo && (
                        <div className="rounded-xl bg-white/90 border-s-3 border-[#167BE0] px-2.5 py-1 text-[11px] text-slate-700 shadow-xs">
                          <span className="font-semibold text-[#167BE0] block">
                            {msg.replyTo.senderName}
                          </span>
                          <span className="truncate block max-w-[200px]">
                            {msg.replyTo.text}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tablet Round Voice Pill */}
                  {msg.mediaExpired || expiredMediaIds[msg.id] ? (
                    <div
                      className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 flex items-center gap-2 border ${
                        isMine
                          ? "bg-[#DCEBFF]/70 border-[#C4DEFF] text-slate-600"
                          : "bg-slate-100/90 border-slate-200 text-slate-600"
                      }`}
                    >
                      <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-xs font-medium">{t.chatRoom.mediaExpired}</span>
                    </div>
                  ) : (
                  <>
                  <div
                    className={`max-w-[85%] sm:max-w-[70%] rounded-full px-3 py-2 flex items-center gap-2.5 shadow-[0_1px_4px_rgba(15,23,42,0.06)] transition-all ${
                      isMine
                        ? "bg-[#DCEBFF] text-slate-900 border border-[#C4DEFF]"
                        : "bg-white text-slate-900 border border-slate-200/80"
                    } ${isSearchHighlighted ? "ring-2 ring-amber-400" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const playable = msg.audioBase64 || msg.audioUrl;
                        if (playable) {
                          playBase64Audio(
                            `voice_${msg.id}`,
                            playable,
                            msg.audioMimeType || "audio/webm"
                          );
                        }
                      }}
                      aria-label={t.chatRoom.voiceMessage}
                      className="w-9 h-9 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white flex items-center justify-center shrink-0 transition-colors"
                    >
                      {isVoicePlaying ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4 ms-0.5" />
                      )}
                    </button>

                    {/* Waveform Bars */}
                    <div className="flex items-center gap-[3px] h-6 px-1">
                      {WAVE_BARS.map((h, idx) => (
                        <span
                          key={idx}
                          style={{ height: `${h}%` }}
                          className={`w-[3px] rounded-full transition-colors ${
                            isVoicePlaying
                              ? "bg-[#167BE0] animate-pulse"
                              : isMine
                                ? "bg-[#167BE0]/55"
                                : "bg-[#167BE0]/50"
                          }`}
                        />
                      ))}
                    </div>

                    {/* Duration & Timestamp */}
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-600 tabular-nums shrink-0 pe-1">
                      <span className="font-semibold">
                        {formatDuration(msg.durationSec || 1)}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span>{formatTime(msg.createdAt, locale)}</span>
                      {isMine &&
                        (msg.pendingSync ? (
                          <Clock className="w-3 h-3 text-[#167BE0]/70" />
                        ) : msg.status === "seen" ? (
                          <CheckCheck className="w-3.5 h-3.5 text-[#167BE0]" />
                        ) : (
                          <Check className="w-3.5 h-3.5 text-slate-500" />
                        ))}
                    </div>
                  </div>

                  {/* Compact Transcribed Pill Below Voice Pill */}
                  <div className={`mt-1.5 flex flex-col ${isMine ? "items-end" : "items-start"} max-w-[82%] sm:max-w-[68%]`}>
                    {!voiceTr?.visible && !msg.text?.trim() ? (
                      <button
                        type="button"
                        onClick={() => handleTranslateVoice(msg)}
                        className="rounded-full bg-white/95 border border-slate-200/80 shadow-xs px-3 py-1 text-[11.5px] font-semibold text-[#167BE0] hover:bg-blue-50 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Languages className="w-3 h-3" />
                        <span>{t.chatRoom.transcribedPill}</span>
                      </button>
                    ) : (
                      hasTranscriptOrTr && (
                        <div className="rounded-2xl bg-white/95 border border-slate-200/80 shadow-xs px-3.5 py-2 text-xs text-slate-700 space-y-1">
                          <div className="flex items-center justify-between gap-3">
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wide text-[#167BE0]">
                              <Sparkles className="w-3 h-3" />
                              <span>{t.chatRoom.transcribedPill}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleTranslateVoice(msg)}
                              className="text-[11px] font-semibold text-[#167BE0] hover:underline"
                            >
                              {voiceTr?.visible
                                ? t.chatRoom.hideTranslation
                                : t.chatRoom.translateVoice}
                            </button>
                          </div>

                          {msg.text?.trim() && !voiceTr?.visible && (
                            <p className="text-[13px] text-slate-800 leading-snug">
                              {msg.text}
                            </p>
                          )}

                          {voiceTr?.visible && (
                            <div className="space-y-1">
                              {voiceTr.loading ? (
                                <span className="inline-flex items-center gap-1.5 text-slate-500">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#167BE0]" />
                                  <span>{t.chatRoom.translatingVoice}</span>
                                </span>
                              ) : voiceTr.error ? (
                                <p className="text-rose-600">{voiceTr.error}</p>
                              ) : voiceTr.result ? (
                                <>
                                  <p className="text-[11px] text-slate-500">
                                    {voiceTr.result.transcript}
                                  </p>
                                  <p className="text-[13px] font-medium text-slate-900">
                                    {voiceTr.result.translatedText}
                                  </p>
                                  {voiceTr.result.translatedAudioBase64 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        playBase64Audio(
                                          `voice_tr_${msg.id}`,
                                          voiceTr.result!.translatedAudioBase64!,
                                          voiceTr.result!.translatedAudioMimeType || "audio/wav"
                                        )
                                      }
                                      className="mt-0.5 px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-[#167BE0] text-[11px] font-semibold inline-flex items-center gap-1"
                                    >
                                      {playingAudioId === `voice_tr_${msg.id}` ? (
                                        <Pause className="w-3 h-3" />
                                      ) : (
                                        <Volume2 className="w-3 h-3" />
                                      )}
                                      <span>{t.chatRoom.playTranslatedVoice}</span>
                                    </button>
                                  )}
                                </>
                              ) : null}
                            </div>
                          )}
                        </div>
                      )
                    )}
                  </div>
                  </>
                  )}
                </div>
              </div>
            );
          }

          // 3. TEXT & RICH MESSAGES (Modern slightly-squared bubbles: Mine light-blue on right, Friend white on left)
          const textTr = textTranslations[msg.id];
          const bubbleColors = isMine
            ? "bg-[#DCEBFF] text-slate-900 border border-[#C4DEFF] rounded-[12px] rounded-ee-[4px]"
            : "bg-white text-slate-900 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-[12px] rounded-es-[4px]";

          const resolvedMediaSrc = getMediaDataUrl(msg);
          const isMediaExpired = Boolean(msg.mediaExpired || expiredMediaIds[msg.id]);
          const isDownloadingMedia = Boolean(downloadingMediaIds[msg.id]);

          return (
            <div
              key={msg.id}
              ref={(el) => {
                messageNodeRefs.current[msg.id] = el;
              }}
              onPointerDown={(e) => handleRowPointerDown(e, msg)}
              onPointerMove={handleRowPointerMove}
              onPointerUp={handleRowPointerUp}
              onPointerCancel={handleRowPointerUp}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenuMsg(msg);
              }}
              style={{ touchAction: "pan-y" }}
              className="relative select-none"
            >
              {currentSwipeDx > 8 && (
                <div
                  className="absolute start-0 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#167BE0] text-white flex items-center justify-center shadow-sm pointer-events-none"
                  style={{ opacity: Math.min(1, currentSwipeDx / 44) }}
                >
                  <CornerUpLeft className="w-4 h-4" />
                </div>
              )}

              <div
                style={{
                  transform: currentSwipeDx > 0 ? `translateX(${currentSwipeDx}px)` : undefined,
                  transition: currentSwipeDx > 0 ? "none" : "transform 160ms ease-out",
                }}
                className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[72%] px-3.5 py-2.5 ${bubbleColors} ${
                    isSearchHighlighted ? "ring-2 ring-amber-400" : ""
                  }`}
                >
                  {msg.forwarded && (
                    <div className="flex items-center gap-1 text-[10.5px] font-medium text-slate-500 mb-1">
                      <Forward className="w-3 h-3" />
                      <span>{t.chatRoom.forwardedLabel}</span>
                    </div>
                  )}

                  {isGroup && !isMine && msg.senderName && (
                    <div className="text-[11px] font-semibold text-[#167BE0] mb-0.5">
                      {msg.senderName}
                    </div>
                  )}

                  {msg.replyTo && (
                    <div
                      className={`mb-1.5 rounded-lg border-s-3 border-[#167BE0] px-2.5 py-1.5 text-xs ${
                        isMine ? "bg-white/65" : "bg-slate-100/80"
                      }`}
                    >
                      <div className="font-semibold text-[11px] text-[#167BE0] truncate">
                        {msg.replyTo.senderName}
                      </div>
                      <div className="text-slate-700 text-[11.5px] truncate">
                        {msg.replyTo.text}
                      </div>
                    </div>
                  )}

                  {(msg.type === "image" || msg.type === "video") && (
                    <div className="space-y-1.5">
                      {isMediaExpired ? (
                        <div className="min-w-[210px] rounded-[9px] bg-slate-100/90 border border-slate-200 px-3 py-3 text-center space-y-1">
                          <Clock className="w-5 h-5 text-slate-400 mx-auto" />
                          <p className="text-xs font-medium text-slate-600">
                            {t.chatRoom.mediaExpired}
                          </p>
                        </div>
                      ) : !resolvedMediaSrc ? (
                        isDownloadingMedia || isMine || hasDownloadedMediaOnDevice(msg.id) ? (
                          <div className="min-w-[215px] w-full rounded-[9px] bg-white/85 border border-slate-200/80 p-3 flex items-center gap-3">
                            <div className="w-11 h-11 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0 shadow-xs">
                              <Loader2 className="w-5 h-5 animate-spin" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">
                                {t.chatRoom.downloadingMedia}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {msg.type === "video" ? "Video" : "Photo"}
                                {msg.fileSize ? ` · ${formatBytes(msg.fileSize)}` : ""}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isDownloadingMedia}
                            onClick={() =>
                              ensureMediaDataUrl(msg).catch((err) =>
                                setComposerError(
                                  err instanceof Error ? err.message : t.errors.generic
                                )
                              )
                            }
                            className="min-w-[215px] w-full rounded-[9px] bg-white/85 hover:bg-white border border-slate-200/80 p-3 flex items-center gap-3 text-start transition-colors"
                          >
                            <div className="w-11 h-11 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0 shadow-xs">
                              <Download className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {t.chatRoom.tapToDownload}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#167BE0] text-[10px] font-bold uppercase shrink-0">
                                  {msg.mediaQuality === "hd" ? t.chatRoom.qualityHd : t.chatRoom.qualityNormal}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {msg.type === "video" ? "Video" : "Photo"}
                                {msg.fileSize ? ` · ${formatBytes(msg.fileSize)}` : ""}
                              </div>
                            </div>
                          </button>
                        )
                      ) : msg.type === "image" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setLightboxMenuOpen(false);
                            setLightboxMedia({
                              msg,
                              src: resolvedMediaSrc,
                              kind: "image",
                            });
                          }}
                          className="relative block overflow-hidden rounded-[9px] bg-slate-100"
                        >
                          <img
                            src={resolvedMediaSrc}
                            alt={msg.fileName || "Photo"}
                            loading={lowDataMode ? "lazy" : "eager"}
                            className="max-h-64 w-auto object-cover"
                          />
                          <span className="absolute top-2 end-2 px-1.5 py-0.5 rounded bg-black/55 text-white text-[10px] font-bold uppercase">
                            {msg.mediaQuality === "hd" ? "HD" : "Normal"}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setLightboxMenuOpen(false);
                            setLightboxMedia({
                              msg,
                              src: resolvedMediaSrc,
                              kind: "video",
                            });
                          }}
                          className="relative block w-full overflow-hidden rounded-[9px] bg-black group"
                        >
                          <video
                            playsInline
                            muted
                            preload="metadata"
                            className="max-h-64 w-full object-cover opacity-90"
                            src={resolvedMediaSrc}
                          />
                          <span className="absolute inset-0 flex items-center justify-center">
                            <span className="w-12 h-12 rounded-full bg-black/60 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                              <Play className="w-5 h-5 ms-0.5 fill-current" />
                            </span>
                          </span>
                          <span className="absolute top-2 end-2 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-bold uppercase">
                            {msg.mediaQuality === "hd" ? "HD" : "Normal"}
                          </span>
                        </button>
                      )}

                      {msg.text && (
                        <p className={`${fontClass} leading-relaxed whitespace-pre-wrap break-words`}>
                          {msg.text}
                        </p>
                      )}
                    </div>
                  )}

                  {msg.type === "file" && msg.mediaBase64 && (
                  <div className="flex items-center gap-3 min-w-[200px]">
                    <div className="w-10 h-10 rounded-[10px] bg-white/80 border border-slate-200/80 text-[#167BE0] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {msg.fileName || "Document"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatBytes(msg.fileSize)}
                      </div>
                    </div>
                    <a
                      href={`data:${msg.mediaMimeType || "application/octet-stream"};base64,${msg.mediaBase64}`}
                      download={msg.fileName || "sur_file"}
                      className="w-8 h-8 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0 hover:bg-[#1268C4]"
                      aria-label={t.chatRoom.downloadFile}
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  </div>
                )}

                {msg.type === "location" && msg.location && (
                  <div className="space-y-2 min-w-[200px]">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-[10px] bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">
                          {msg.location.label || t.chatRoom.sharedLocationLabel}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {msg.location.lat.toFixed(4)}, {msg.location.lng.toFixed(4)}
                        </div>
                      </div>
                    </div>
                    <a
                      href={`https://maps.google.com/?q=${msg.location.lat},${msg.location.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#167BE0] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{t.chatRoom.openMap}</span>
                    </a>
                  </div>
                )}

                {msg.type === "contact" && msg.sharedContact && (
                  <div className="flex items-center gap-3 min-w-[200px]">
                    <Avatar name={msg.sharedContact.name} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {msg.sharedContact.name}
                      </div>
                      <div className="text-xs text-slate-600 tabular-nums" dir="ltr">
                        {msg.sharedContact.phone}
                      </div>
                    </div>
                    {msg.sharedContact.id && msg.sharedContact.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => onOpenPeerChat(msg.sharedContact!.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#167BE0] text-white text-[11px] font-semibold shrink-0"
                      >
                        {t.searchTab.addAndChat}
                      </button>
                    )}
                  </div>
                )}

                {msg.type === "text" && (
                  <div className="space-y-2">
                    <p className={`${fontClass} leading-relaxed whitespace-pre-wrap break-words`}>
                      {msg.text}
                    </p>

                    {textTr?.visible && (
                      <div
                        className={`pt-2 border-t text-sm space-y-1.5 ${
                          isMine
                            ? "border-[#B3D1FA] text-slate-800"
                            : "border-slate-100 text-slate-700"
                        }`}
                      >
                        {textTr.loading ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#167BE0]" />
                            <span>{t.chatRoom.translating}</span>
                          </span>
                        ) : textTr.error ? (
                          <p className="text-xs text-rose-600">{textTr.error}</p>
                        ) : (
                          <>
                            <div className="text-[11px] text-slate-500">
                              {t.chatRoom.translatedFrom}: {textTr.detectedLanguage}
                            </div>
                            <p className="font-medium leading-relaxed text-slate-900">
                              {textTr.translatedText}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleListenTranslatedText(msg.id)}
                              disabled={textTr.audioLoading}
                              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white/90 hover:bg-white border border-slate-200/80 text-[#167BE0] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                            >
                              {textTr.audioLoading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : playingAudioId === `tts_${msg.id}` ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {textTr.audioLoading
                                  ? t.chatRoom.loadingAudio
                                  : t.chatRoom.listen}
                              </span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Footer Row */}
                <div className="flex items-center justify-between gap-3 mt-1.5 text-[11px] text-slate-500">
                  {msg.type === "text" ? (
                    <button
                      type="button"
                      onClick={() => handleTranslateText(msg)}
                      className="inline-flex items-center gap-1 font-medium text-[#167BE0] hover:text-[#1268C4] transition-colors"
                    >
                      <Languages className="w-3 h-3" />
                      <span>
                        {textTr?.visible
                          ? t.chatRoom.hideTranslation
                          : t.chatRoom.translate}
                      </span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-1 tabular-nums shrink-0 ms-auto">
                    <span>{formatTime(msg.createdAt, locale)}</span>
                    {isMine &&
                      (msg.pendingSync ? (
                        <Clock className="w-3 h-3 text-[#167BE0]/70" aria-label={t.chatRoom.queued2g} />
                      ) : msg.status === "seen" ? (
                        <CheckCheck className="w-3.5 h-3.5 text-[#167BE0]" />
                      ) : msg.status === "delivered" ? (
                        <CheckCheck className="w-3.5 h-3.5 text-slate-500" />
                      ) : (
                        <Check className="w-3.5 h-3.5 text-slate-500" />
                      ))}
                  </div>
                </div>
              </div>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Floating Bottom Composer + Rising Bottom Tray */}
      <div className="relative z-20 shrink-0 pb-safe">
        {/* Hidden File Pickers */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) sendPickedFile(f);
            e.target.value = "";
          }}
        />
        <input
          ref={docInputRef}
          type="file"
          accept="*/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) sendPickedFile(f, "file");
            e.target.value = "";
          }}
        />
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) sendPickedFile(f, "voice");
            e.target.value = "";
          }}
        />
        <input
          ref={cameraFallbackInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              setCameraModalOpen(false);
              sendPickedFile(f, "image");
            }
            e.target.value = "";
          }}
        />

        {/* Floating Composer Row (Elevated slightly above bottom with shadow, pushes up cleanly when tray opens) */}
        <div className="px-3 pt-1.5 pb-3">
          {actionToast && (
            <div className="mb-2 flex justify-center">
              <span className="px-3 py-1 rounded-full bg-slate-900/85 text-white text-xs font-medium shadow-md">
                {actionToast}
              </span>
            </div>
          )}

          {(micError || composerError) && (
            <p className="text-xs text-rose-600 mb-1.5 px-2 bg-white/90 rounded-lg py-1 inline-block">
              {micError || composerError}
            </p>
          )}

          {replyTo && (
            <div className="mb-2 px-3 py-2 rounded-2xl bg-white shadow-sm border border-blue-100 flex items-center justify-between gap-2">
              <div className="border-s-3 border-[#167BE0] ps-2.5 min-w-0">
                <div className="text-[11px] font-bold text-[#167BE0] truncate">
                  {t.chatRoom.replyingTo} · {replyTo.senderName}
                </div>
                <div className="text-xs text-slate-600 truncate">{replyTo.text}</div>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
                className="w-7 h-7 rounded-full hover:bg-slate-100 text-slate-400 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Outbound Text Language Selector Menu */}
          {sendMenuOpen && outboundTranslateEnabled && !recording && !pendingVoice && (
            <div className="mb-2.5 p-2.5 rounded-2xl bg-white shadow-lg border border-blue-100 space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-[#167BE0]">
                  {t.chatRoom.translate}
                </span>
                <button
                  type="button"
                  onClick={() => setSendMenuOpen(false)}
                  aria-label="Close"
                  className="text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {sendLanguageOptions.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    disabled={translatingSend}
                    onClick={() => handleTranslateAndSendText(opt.code)}
                    className="min-h-[36px] px-2 py-1 rounded-xl bg-slate-50 hover:bg-[#167BE0] hover:text-white border border-slate-200 text-slate-800 text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {translatingSend && (
            <div className="mb-2 px-3 py-1.5 rounded-full bg-white shadow-sm text-[#167BE0] text-xs font-medium inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{t.chatRoom.translatingBeforeSend}</span>
            </div>
          )}

          {pendingVoice ? (
            <div className="bg-white rounded-3xl shadow-lg border border-slate-200/80 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#F2F4F8]">
                <button
                  type="button"
                  onClick={() =>
                    playBase64Audio(
                      "draft_voice_preview",
                      pendingVoice.base64,
                      pendingVoice.mimeType
                    )
                  }
                  className="w-9 h-9 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0"
                  aria-label={t.chatRoom.voiceMessage}
                >
                  {playingAudioId === "draft_voice_preview" ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 ms-0.5" />
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-slate-800">
                    {t.chatRoom.chooseVoiceLanguage}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {t.chatRoom.voiceMessage} · {formatDuration(pendingVoice.durationSec)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    stopAudioPlayback();
                    setPendingVoice(null);
                  }}
                  aria-label={t.chatRoom.cancelVoice}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-200/70"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-1.5 items-center">
                  <button
                    type="button"
                    disabled={translatingSend || sending}
                    onClick={() =>
                      dispatchVoiceMessage(
                        pendingVoice.base64,
                        pendingVoice.mimeType,
                        pendingVoice.durationSec,
                        ""
                      )
                    }
                    className="min-h-[38px] px-2 py-1.5 rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {t.chatRoom.sendOriginalVoice}
                  </button>
                  {(["bn", "ar"] as LanguageCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      disabled={translatingSend || sending}
                      onClick={() => handleTranslateAndSendVoice(code)}
                      className="min-h-[24px] px-1.5 py-0.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-[10.5px] font-semibold transition-colors disabled:opacity-50"
                    >
                      {sendLabelMap[code]}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-4 gap-1.5 items-center">
                  {(["en", "ur", "hi", "es"] as LanguageCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      disabled={translatingSend || sending}
                      onClick={() => handleTranslateAndSendVoice(code)}
                      className="min-h-[24px] px-1.5 py-0.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-[10.5px] font-semibold transition-colors disabled:opacity-50"
                    >
                      {sendLabelMap[code]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : recording ? (
            <div className="bg-white rounded-full shadow-[0_6px_24px_rgba(15,23,42,0.12)] border border-slate-200/70 flex items-center justify-between gap-3 h-12 px-2">
              <button
                type="button"
                onClick={cancelRecording}
                aria-label="Cancel"
                className="w-9 h-9 flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 text-sm font-medium text-rose-600 tabular-nums">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
                <span>
                  {t.chatRoom.recording} · {formatDuration(recordSeconds)}
                </span>
              </div>

              <button
                type="button"
                onClick={stopRecording}
                className="h-9 px-4 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>{outboundTranslateEnabled ? "Next" : t.chatRoom.tapToStop}</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSendText} className="flex items-end gap-2.5">
              {/* Floating White Pill Input Box: Left Photo Icon | Middle "Message" | Right Emoji Icon */}
              <div className="flex-1 min-w-0 min-h-[48px] bg-white rounded-[26px] shadow-[0_6px_24px_rgba(15,23,42,0.10)] border border-slate-200/70 px-2.5 py-1.5 flex items-end gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setTrayMode((prev) =>
                      prev === "attachments" ? "none" : "attachments"
                    )
                  }
                  aria-label="Attachments"
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    trayMode === "attachments"
                      ? "bg-blue-50 text-[#167BE0]"
                      : "text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  <ImageIcon className="w-5 h-5" />
                </button>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  defaultValue={draft}
                  onFocus={() => {
                    if (trayMode === "attachments") setTrayMode("none");
                  }}
                  onInput={(e) => syncDraftFromEl(e.currentTarget)}
                  onChange={(e) => syncDraftFromEl(e.currentTarget)}
                  onCompositionStart={(e) => syncDraftFromEl(e.currentTarget)}
                  onCompositionUpdate={(e) => {
                    const target = e.currentTarget;
                    const data = e.data;
                    syncDraftFromEl(target, data);
                    requestAnimationFrame(() => {
                      if (textareaRef.current) {
                        syncDraftFromEl(textareaRef.current, data);
                      }
                    });
                  }}
                  onCompositionEnd={(e) => syncDraftFromEl(e.currentTarget)}
                  onKeyUp={(e) => syncDraftFromEl(e.currentTarget)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      typeof window !== "undefined" &&
                      window.matchMedia("(pointer: fine)").matches
                    ) {
                      e.preventDefault();
                      handleSendText();
                    }
                  }}
                  placeholder={t.chatRoom.messagePlaceholder}
                  className={`flex-1 min-w-0 min-h-[36px] max-h-[120px] py-1.5 px-1 bg-transparent ${fontClass} leading-5 text-slate-900 placeholder:text-slate-400 resize-none overflow-y-auto focus:outline-none`}
                />

                {draft.trim().length > 0 && outboundTranslateEnabled && (
                  <button
                    type="button"
                    disabled={translatingSend}
                    onClick={() => setSendMenuOpen((v) => !v)}
                    aria-label={t.chatRoom.translate}
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      sendMenuOpen
                        ? "bg-[#167BE0] text-white"
                        : "bg-blue-50 text-[#167BE0] hover:bg-blue-100"
                    }`}
                  >
                    <Languages className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setTrayMode((prev) => (prev === "emoji" ? "none" : "emoji"))
                  }
                  aria-label="Emoji"
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    trayMode === "emoji"
                      ? "bg-blue-50 text-[#167BE0]"
                      : "text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  <Smile className="w-5 h-5" />
                </button>
              </div>

              {/* Right Circular SUR Blue Mic / Send Button */}
              {draft.trim() ? (
                <button
                  type="submit"
                  disabled={sending || translatingSend}
                  aria-label={t.chatRoom.send}
                  className="w-12 h-12 rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(11,132,232,0.28)] transition-all"
                >
                  <Send className="w-5 h-5 rtl:rotate-180" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startRecording}
                  aria-label={t.chatRoom.recordVoice}
                  className="w-12 h-12 rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(11,132,232,0.28)] transition-all"
                >
                  <Mic className="w-5 h-5" />
                </button>
              )}
            </form>
          )}
        </div>

        {/* Rising Attachment Drawer (8 items: Gallery, Camera, Location, Contacts, File, Audio, SUR AI, Translate On/Off) */}
        {trayMode === "attachments" && (
          <div className="bg-white border-t border-slate-200/80 px-4 py-4 shadow-inner">
            <div className="grid grid-cols-4 gap-y-4 gap-x-2 max-w-md mx-auto">
              {[
                {
                  key: "gallery",
                  label: t.chatRoom.attachGallery,
                  icon: ImageIcon,
                  tone: "bg-blue-50 text-[#167BE0]",
                  badge: undefined,
                  onClick: () => galleryInputRef.current?.click(),
                },
                {
                  key: "camera",
                  label: t.chatRoom.attachCamera,
                  icon: Camera,
                  tone: "bg-sky-50 text-sky-600",
                  badge: undefined,
                  onClick: () => setCameraModalOpen(true),
                },
                {
                  key: "location",
                  label: t.chatRoom.attachLocation,
                  icon: MapPin,
                  tone: "bg-emerald-50 text-emerald-600",
                  badge: undefined,
                  onClick: handleShareLocation,
                },
                {
                  key: "contacts",
                  label: t.chatRoom.attachContacts,
                  icon: Contact2,
                  tone: "bg-indigo-50 text-indigo-600",
                  badge: undefined,
                  onClick: () => setContactPickerOpen(true),
                },
                {
                  key: "file",
                  label: t.chatRoom.attachFile,
                  icon: FileText,
                  tone: "bg-amber-50 text-amber-600",
                  badge: undefined,
                  onClick: () => docInputRef.current?.click(),
                },
                {
                  key: "audio",
                  label: t.chatRoom.attachAudio,
                  icon: Headphones,
                  tone: "bg-rose-50 text-rose-600",
                  badge: undefined,
                  onClick: () => audioInputRef.current?.click(),
                },
                {
                  key: "sur_ai",
                  label: t.chatRoom.attachSurAi,
                  icon: Sparkles,
                  tone: "bg-[#167BE0] text-white",
                  badge: undefined,
                  onClick: () => {
                    setSurAiPrompt("");
                    setSurAiReply("");
                    setTrayMode("sur_ai");
                  },
                },
                {
                  key: "translate_toggle",
                  label: outboundTranslateEnabled
                    ? t.chatRoom.translateButtonOn
                    : t.chatRoom.translateButtonOff,
                  icon: Languages,
                  tone: outboundTranslateEnabled
                    ? "bg-[#167BE0] text-white"
                    : "bg-slate-100 text-slate-500",
                  badge: outboundTranslateEnabled ? "ON" : "OFF",
                  onClick: toggleOutboundTranslate,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.onClick}
                    className="flex flex-col items-center gap-1.5 group relative"
                  >
                    <span
                      className={`relative w-13 h-13 rounded-2xl flex items-center justify-center shadow-xs group-hover:scale-105 active:scale-95 transition-transform ${item.tone}`}
                    >
                      <Icon className="w-6 h-6" />
                      {item.badge && (
                        <span
                          className={`absolute -top-1 -end-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold leading-none shadow-xs ${
                            outboundTranslateEnabled
                              ? "bg-[#2EE660] text-slate-900"
                              : "bg-slate-600 text-white"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] font-medium text-slate-700 text-center leading-tight">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Rising Emoji Drawer */}
        {trayMode === "emoji" && (
          <div className="bg-white border-t border-slate-200/80 px-4 py-3">
            <div className="grid grid-cols-8 gap-1.5 max-w-md mx-auto">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    const next = (textareaRef.current?.value ?? draft) + emoji;
                    setComposerDraft(next);
                    textareaRef.current?.focus();
                  }}
                  className="h-10 rounded-xl hover:bg-slate-100 text-xl flex items-center justify-center transition-colors"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Rising SUR AI Assistant Drawer */}
        {trayMode === "sur_ai" && (
          <div className="bg-white border-t border-slate-200/80 px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#167BE0]">
                <Sparkles className="w-4 h-4" />
                <span>{t.chatRoom.surAiTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => setTrayMode("none")}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-400"
                aria-label="Close SUR AI"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAskSurAi} className="flex gap-2">
              <input
                type="text"
                value={surAiPrompt}
                onChange={(e) => setSurAiPrompt(e.target.value)}
                placeholder={t.chatRoom.surAiPlaceholder}
                autoFocus
                className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={surAiLoading || !surAiPrompt.trim()}
                className="h-10 px-3.5 rounded-xl bg-[#167BE0] text-white text-xs font-semibold shrink-0 disabled:opacity-50"
              >
                {surAiLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  t.chatRoom.surAiAsk
                )}
              </button>
            </form>

            {surAiReply && (
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 space-y-2">
                <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {surAiReply}
                </p>
                <div className="flex items-center gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setComposerDraft(surAiReply);
                      setTrayMode("none");
                      textareaRef.current?.focus();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    {t.chatRoom.surAiInsert}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const text = surAiReply;
                      setTrayMode("none");
                      await dispatchTextMessage(text);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#167BE0] text-white text-xs font-semibold hover:bg-[#1268C4]"
                  >
                    {t.chatRoom.surAiSendNow}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* --- MODALS TRIGGERED FROM 3-DOT MENU & ATTACHMENTS --- */}

      {/* Media Viewer Modal (Album / Voice / Files / Links) */}
      {mediaModalOpen && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col">
          <header className="h-[56px] px-3 bg-[#167BE0] text-white flex items-center gap-2 shrink-0 pt-safe">
            <button
              type="button"
              onClick={() => setMediaModalOpen(false)}
              className="w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center"
            >
              <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
            <h3 className="font-display font-bold text-lg">{t.chatRoom.menuMedia}</h3>
          </header>

          <div className="grid grid-cols-4 border-b border-slate-200 bg-white shrink-0">
            {(
              [
                { id: "album", label: t.chatRoom.mediaAlbum },
                { id: "voice", label: t.chatRoom.mediaVoice },
                { id: "files", label: t.chatRoom.mediaFiles },
                { id: "links", label: t.chatRoom.mediaLinks },
              ] as Array<{ id: MediaTabKey; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMediaTab(tab.id)}
                className={`h-11 text-xs font-semibold border-b-2 transition-colors ${
                  mediaTab === tab.id
                    ? "border-[#167BE0] text-[#167BE0]"
                    : "border-transparent text-slate-500"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto sur-scroll p-4 pb-safe">
            {mediaTab === "album" &&
              (albumMessages.length === 0 ? (
                <p className="text-center text-sm text-slate-500 py-14">
                  {t.chatRoom.noMediaInTab}
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {albumMessages.map((m) => {
                    const src = getMediaDataUrl(m);
                    if (!src) {
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => ensureMediaDataUrl(m).catch(() => {})}
                          className="aspect-square rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center gap-1 p-2 text-[#167BE0]"
                        >
                          <Download className="w-5 h-5" />
                          <span className="text-[10px] font-semibold">
                            {m.mediaQuality === "hd" ? "HD" : "Normal"}
                          </span>
                        </button>
                      );
                    }
                    return m.type === "image" ? (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMediaModalOpen(false);
                          setLightboxMenuOpen(false);
                          setLightboxMedia({ msg: m, src, kind: "image" });
                        }}
                        className="aspect-square rounded-xl overflow-hidden bg-slate-100"
                      >
                        <img
                          src={src}
                          alt={m.fileName || "Photo"}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ) : (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMediaModalOpen(false);
                          setLightboxMenuOpen(false);
                          setLightboxMedia({ msg: m, src, kind: "video" });
                        }}
                        className="relative aspect-square rounded-xl overflow-hidden bg-black"
                      >
                        <video
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                          src={src}
                        />
                        <span className="absolute inset-0 flex items-center justify-center">
                          <Play className="w-6 h-6 text-white fill-current" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}

            {mediaTab === "voice" &&
              (voiceMessages.length === 0 ? (
                <p className="text-center text-sm text-slate-500 py-14">
                  {t.chatRoom.noMediaInTab}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {voiceMessages.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          m.audioBase64 &&
                          playBase64Audio(
                            `modal_v_${m.id}`,
                            m.audioBase64,
                            m.audioMimeType || "audio/webm"
                          )
                        }
                        className="w-9 h-9 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0"
                      >
                        {playingAudioId === `modal_v_${m.id}` ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 ms-0.5" />
                        )}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-slate-800 truncate">
                          {m.text || t.chatRoom.voiceMessage}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDuration(m.durationSec || 1)} · {formatTime(m.createdAt, locale)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}

            {mediaTab === "files" &&
              (fileMessages.length === 0 ? (
                <p className="text-center text-sm text-slate-500 py-14">
                  {t.chatRoom.noMediaInTab}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {fileMessages.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FileText className="w-5 h-5 text-[#167BE0] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {m.fileName || "Document"}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatBytes(m.fileSize)}
                          </div>
                        </div>
                      </div>
                      <a
                        href={`data:${m.mediaMimeType || "application/octet-stream"};base64,${m.mediaBase64}`}
                        download={m.fileName || "sur_file"}
                        className="px-3 py-1.5 rounded-lg bg-[#167BE0] text-white text-xs font-semibold shrink-0"
                      >
                        {t.chatRoom.downloadFile}
                      </a>
                    </div>
                  ))}
                </div>
              ))}

            {mediaTab === "links" &&
              (linkItems.length === 0 ? (
                <p className="text-center text-sm text-slate-500 py-14">
                  {t.chatRoom.noMediaInTab}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {linkItems.map((item) => (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3 hover:bg-blue-50/50"
                    >
                      <Link2 className="w-4 h-4 text-[#167BE0] shrink-0" />
                      <span className="text-xs font-medium text-[#167BE0] truncate">
                        {item.url}
                      </span>
                    </a>
                  ))}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Add Members Modal */}
      {addMembersOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleAddMembersSubmit}
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[82vh] flex flex-col"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                {t.chatRoom.addMembersTitle}
              </h3>
              <button
                type="button"
                onClick={() => setAddMembersOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!isGroup && (
              <input
                type="text"
                value={newGroupNameDraft}
                onChange={(e) => setNewGroupNameDraft(e.target.value)}
                placeholder={t.plusMenu.groupNamePlaceholder}
                maxLength={60}
                className="w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:outline-none"
              />
            )}

            <div className="flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100">
              {directContacts.map((u) => {
                const checked = selectedMemberIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() =>
                      setSelectedMemberIds((prev) =>
                        prev.includes(u.id)
                          ? prev.filter((id) => id !== u.id)
                          : [...prev, u.id]
                      )
                    }
                    className="w-full py-2.5 px-1 flex items-center justify-between gap-3 text-start"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={u.name} src={u.avatar} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {u.name}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                          {u.phone}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                        checked
                          ? "bg-[#167BE0] border-[#167BE0] text-white"
                          : "border-slate-300"
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={selectedMemberIds.length === 0 || addingMembers}
              className="w-full min-h-[44px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-50 text-white text-sm font-semibold"
            >
              {addingMembers ? "..." : t.chatRoom.addSelected}
            </button>
          </form>
        </div>
      )}

      {/* Wallpaper Picker Modal */}
      {wallpaperOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                {t.chatRoom.wallpaperTitle}
              </h3>
              <button
                type="button"
                onClick={() => setWallpaperOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: "default", label: t.profilePage.sections.bgDefault, cls: "bg-[#F5F7FB]" },
                  { id: "soft_blue", label: t.profilePage.sections.bgSoftBlue, cls: "bg-[#EBF3FF]" },
                  { id: "cool_gray", label: t.profilePage.sections.bgCoolGray, cls: "bg-[#ECEFF4]" },
                  { id: "mint_tint", label: t.profilePage.sections.bgMintTint, cls: "bg-[#ECFDF5]" },
                  { id: "warm_sand", label: t.profilePage.sections.bgWarmSand, cls: "bg-[#FAF5EB]" },
                  { id: "soft_lavender", label: t.profilePage.sections.bgSoftLavender, cls: "bg-[#F3F0FF]" },
                ] as Array<{ id: ChatBackgroundId; label: string; cls: string }>
              ).map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => {
                    handleChangeWallpaper(wp.id);
                    setWallpaperOpen(false);
                  }}
                  className={`p-2 rounded-2xl border text-center space-y-1.5 transition-all ${
                    chatBackground === wp.id
                      ? "border-[#167BE0] ring-2 ring-[#167BE0]/20"
                      : "border-slate-200"
                  }`}
                >
                  <div className={`w-full h-12 rounded-xl border border-slate-200/70 ${wp.cls}`} />
                  <div className="text-xs font-medium text-slate-800">{wp.label}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Clear Chat History Confirmation */}
      {clearConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-5">
          <div className="w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-4 shadow-xl">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <p className="font-display font-bold text-base text-slate-900">
              {t.chatRoom.clearHistoryConfirm}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                className="min-h-[42px] rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold"
              >
                {t.profilePage.sections.no}
              </button>
              <button
                type="button"
                disabled={clearingChat}
                onClick={handleConfirmClearChat}
                className="min-h-[42px] rounded-xl bg-rose-600 text-white text-sm font-semibold disabled:opacity-50"
              >
                {t.profilePage.sections.yes}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contact Picker Modal (from Attachment -> Contacts) */}
      {contactPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3 max-h-[75vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                {t.chatRoom.selectContactToShare}
              </h3>
              <button
                type="button"
                onClick={() => setContactPickerOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100">
              {directContacts.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleShareContact(u)}
                  className="w-full py-2.5 px-1 flex items-center gap-3 text-start hover:bg-slate-50 rounded-xl"
                >
                  <Avatar name={u.name} src={u.avatar} size="sm" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {u.name}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                      {u.phone}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Camera Modal (from Attachment -> Camera) */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col">
          <header className="h-14 px-4 flex items-center justify-between text-white pt-safe">
            <button
              type="button"
              onClick={() => setCameraModalOpen(false)}
              className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold">{t.chatRoom.attachCamera}</span>
            <span className="w-10" />
          </header>

          <div className="flex-1 flex items-center justify-center p-4">
            {cameraError ? (
              <div className="text-center space-y-4 max-w-xs text-white">
                <p className="text-sm text-slate-300">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => cameraFallbackInputRef.current?.click()}
                  className="px-5 py-2.5 rounded-full bg-[#167BE0] text-white text-sm font-semibold"
                >
                  {t.chatRoom.capturePhoto}
                </button>
              </div>
            ) : (
              <video
                ref={cameraVideoRef}
                autoPlay
                playsInline
                muted
                className="max-h-full max-w-full rounded-2xl object-cover"
              />
            )}
          </div>

          {!cameraError && (
            <div className="py-6 flex justify-center pb-safe">
              <button
                type="button"
                onClick={handleCaptureCameraPhoto}
                aria-label={t.chatRoom.capturePhoto}
                className="w-16 h-16 rounded-full bg-white ring-4 ring-white/30 active:scale-95 transition-transform"
              />
            </div>
          )}
        </div>
      )}

      {/* Pre-Send Photo / Video Normal vs HD Quality Sheet */}
      {pendingMedia && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[90vh]">
            <header className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                {t.chatRoom.qualityPickerTitle}
              </h3>
              <button
                type="button"
                onClick={() => setPendingMedia(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            <div className="p-4 space-y-3.5 overflow-y-auto sur-scroll">
              {/* Preview */}
              <div className="relative rounded-2xl bg-slate-950 overflow-hidden flex items-center justify-center h-52">
                {pendingMedia.variants[pendingMedia.selectedQuality]?.dataUrl ? (
                  pendingMedia.kind === "image" ? (
                    <img
                      src={pendingMedia.variants[pendingMedia.selectedQuality]!.dataUrl}
                      alt={pendingMedia.fileName}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <video
                      controls
                      playsInline
                      src={pendingMedia.variants[pendingMedia.selectedQuality]!.dataUrl}
                      className="max-h-full max-w-full object-contain"
                    />
                  )
                ) : (
                  <div className="text-center text-white space-y-2">
                    <Loader2 className="w-7 h-7 animate-spin mx-auto text-blue-400" />
                    <div className="text-xs font-medium text-slate-200">
                      {t.chatRoom.compressingMedia}
                      {pendingMedia.kind === "video" && pendingMedia.progressPct > 0
                        ? ` ${pendingMedia.progressPct}%`
                        : ""}
                    </div>
                  </div>
                )}

                {pendingMedia.variants[pendingMedia.selectedQuality] && (
                  <span className="absolute bottom-2.5 end-2.5 px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-semibold tabular-nums">
                    {formatBytes(pendingMedia.variants[pendingMedia.selectedQuality]!.sizeBytes)}
                  </span>
                )}
              </div>

              {/* 2 Quality Options: Normal (Default) vs HD */}
              <div className="grid grid-cols-2 gap-2.5">
                {(["normal", "hd"] as MediaQuality[]).map((q) => {
                  const selected = pendingMedia.selectedQuality === q;
                  const variant = pendingMedia.variants[q];
                  const desc =
                    q === "normal"
                      ? pendingMedia.kind === "image"
                        ? t.chatRoom.qualityNormalPhotoDesc
                        : t.chatRoom.qualityNormalVideoDesc
                      : pendingMedia.kind === "image"
                        ? t.chatRoom.qualityHdPhotoDesc
                        : t.chatRoom.qualityHdVideoDesc;
                  return (
                    <button
                      key={q}
                      type="button"
                      disabled={pendingMedia.compressing}
                      onClick={() => handleSelectMediaQuality(q)}
                      className={`p-3 rounded-2xl border text-start transition-all ${
                        selected
                          ? "border-[#167BE0] bg-blue-50/70 ring-2 ring-[#167BE0]/20"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display font-bold text-sm text-slate-900">
                          {q === "normal" ? t.chatRoom.qualityNormal : t.chatRoom.qualityHd}
                        </span>
                        {variant && (
                          <span className="text-[11px] font-semibold text-[#167BE0] tabular-nums">
                            {formatBytes(variant.sizeBytes)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                        {desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              {pendingMedia.error && (
                <p className="text-xs text-rose-600 bg-rose-50 rounded-xl px-3 py-2">
                  {pendingMedia.error}
                </p>
              )}

              <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{t.chatRoom.thirtyDayExpiryNote}</span>
              </p>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={pendingMedia.caption}
                  onChange={(e) =>
                    setPendingMedia((prev) =>
                      prev ? { ...prev, caption: e.target.value } : prev
                    )
                  }
                  placeholder={t.chatRoom.captionPlaceholder}
                  className="flex-1 min-w-0 h-11 px-3.5 rounded-full bg-slate-100 text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-[#167BE0]/20 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={
                    pendingMedia.compressing ||
                    sending ||
                    !pendingMedia.variants[pendingMedia.selectedQuality]
                  }
                  onClick={handleSendPendingMedia}
                  className="h-11 px-5 rounded-full bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Send className="w-4 h-4 rtl:rotate-180" />
                  <span>{t.chatRoom.sendNow}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Long-Press Context Action Sheet */}
      {contextMenuMsg && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setContextMenuMsg(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-4 space-y-2 pb-safe shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-2 py-1.5 rounded-xl bg-slate-50 text-xs text-slate-600 truncate">
              {buildReplySnippet(contextMenuMsg)}
            </div>

            {contextMenuMsg.type === "image" || contextMenuMsg.type === "video" ? (
              <div className="divide-y divide-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    const m = contextMenuMsg;
                    setContextMenuMsg(null);
                    handleDownloadMediaToDevice(m);
                  }}
                  className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl"
                >
                  <Download className="w-4 h-4 text-[#167BE0]" />
                  <span>{t.chatRoom.downloadFile}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const m = contextMenuMsg;
                    setContextMenuMsg(null);
                    handleShareMedia(m);
                  }}
                  className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl"
                >
                  <Share2 className="w-4 h-4 text-[#167BE0]" />
                  <span>{t.chatRoom.actionShare}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const m = contextMenuMsg;
                    setContextMenuMsg(null);
                    setForwardMsg(m);
                  }}
                  className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl"
                >
                  <Forward className="w-4 h-4 text-[#167BE0]" />
                  <span>{t.chatRoom.actionForward}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSingleMessage(contextMenuMsg)}
                  className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-rose-600 hover:bg-rose-50 rounded-xl"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.chatRoom.actionDelete}</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    const m = contextMenuMsg;
                    setContextMenuMsg(null);
                    triggerStartReply(m);
                  }}
                  className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl"
                >
                  <CornerUpLeft className="w-4 h-4 text-[#167BE0]" />
                  <span>{t.chatRoom.actionReply}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const m = contextMenuMsg;
                    setContextMenuMsg(null);
                    handleCopyMessage(m);
                  }}
                  className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl"
                >
                  <Copy className="w-4 h-4 text-[#167BE0]" />
                  <span>{t.chatRoom.actionCopy}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const m = contextMenuMsg;
                    setContextMenuMsg(null);
                    setForwardMsg(m);
                  }}
                  className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl"
                >
                  <Forward className="w-4 h-4 text-[#167BE0]" />
                  <span>{t.chatRoom.actionForward}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSingleMessage(contextMenuMsg)}
                  className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-rose-600 hover:bg-rose-50 rounded-xl"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.chatRoom.actionDelete}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Forward Message / Media Modal */}
      {forwardMsg && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setForwardMsg(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3 max-h-[75vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900">
                {t.chatRoom.forwardToTitle}
              </h3>
              <button
                type="button"
                onClick={() => setForwardMsg(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100">
              {contacts.map((c) => (
                <button
                  key={c.user.id}
                  type="button"
                  disabled={Boolean(forwardingToId)}
                  onClick={() => handleForwardToPeer(c.user.id)}
                  className="w-full py-2.5 px-2 flex items-center justify-between gap-3 text-start hover:bg-slate-50 rounded-xl"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {c.isGroup ? (
                      <div className="w-10 h-10 rounded-full bg-blue-50 text-[#167BE0] flex items-center justify-center shrink-0">
                        <Users className="w-5 h-5" />
                      </div>
                    ) : (
                      <Avatar name={c.user.name} src={c.user.avatar} size="sm" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {c.user.name}
                      </div>
                      <div className="text-xs text-slate-500 truncate" dir="ltr">
                        {c.user.phone}
                      </div>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-full bg-[#167BE0] text-white text-xs font-semibold shrink-0">
                    {forwardingToId === c.user.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      t.chatRoom.sendNow
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Photo & Video Viewer with Top-Right 3-Dot Menu (Download | Share | Forward | Delete) */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col"
          onClick={() => {
            setLightboxMenuOpen(false);
            setLightboxMedia(null);
          }}
        >
          <header
            className="relative h-14 px-3 flex items-center justify-between text-white shrink-0 pt-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setLightboxMenuOpen(false);
                setLightboxMedia(null);
              }}
              aria-label="Close"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center min-w-0 px-2">
              <div className="text-xs font-semibold text-white truncate max-w-[180px]">
                {lightboxMedia.msg.fileName || (lightboxMedia.kind === "video" ? "Video" : "Photo")}
              </div>
              <div className="text-[10px] text-slate-300 uppercase">
                {lightboxMedia.msg.mediaQuality === "hd" ? "HD" : "Normal"}
                {lightboxMedia.msg.fileSize
                  ? ` · ${formatBytes(lightboxMedia.msg.fileSize)}`
                  : ""}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLightboxMenuOpen((v) => !v)}
              aria-label="Media actions"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {lightboxMenuOpen && (
              <div className="absolute end-3 top-14 z-20 w-48 rounded-2xl bg-white text-slate-900 shadow-2xl py-1.5 overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    setLightboxMenuOpen(false);
                    handleDownloadMediaToDevice(lightboxMedia.msg);
                  }}
                  className="w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-slate-50 text-start"
                >
                  <Download className="w-4 h-4 text-[#167BE0]" />
                  <span>{t.chatRoom.downloadFile}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLightboxMenuOpen(false);
                    handleShareMedia(lightboxMedia.msg);
                  }}
                  className="w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-slate-50 text-start"
                >
                  <Share2 className="w-4 h-4 text-[#167BE0]" />
                  <span>{t.chatRoom.actionShare}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLightboxMenuOpen(false);
                    setForwardMsg(lightboxMedia.msg);
                  }}
                  className="w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-slate-50 text-start"
                >
                  <Forward className="w-4 h-4 text-[#167BE0]" />
                  <span>{t.chatRoom.actionForward}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSingleMessage(lightboxMedia.msg)}
                  className="w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-rose-50 text-rose-600 text-start"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.chatRoom.actionDelete}</span>
                </button>
              </div>
            )}
          </header>

          <div
            className="flex-1 flex items-center justify-center p-4 min-h-0"
            onClick={(e) => {
              e.stopPropagation();
              if (lightboxMenuOpen) setLightboxMenuOpen(false);
            }}
          >
            {lightboxMedia.kind === "image" ? (
              <img
                src={lightboxMedia.src}
                alt={lightboxMedia.msg.fileName || "Photo"}
                className="max-h-full max-w-full rounded-xl object-contain"
              />
            ) : (
              <video
                src={lightboxMedia.src}
                controls
                autoPlay
                playsInline
                className="max-h-full max-w-full rounded-xl object-contain"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
