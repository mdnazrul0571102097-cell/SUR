import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Bell,
  BellOff,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Contact2,
  Copy,
  CornerUpLeft,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Forward,
  Headphones,
  Image as ImageIcon,
  Images,
  Languages,
  Link2,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Mic,
  MoreVertical,
  Palette,
  Pause,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Pin,
  Play,
  Plus,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smile,
  Sparkles,
  Square,
  Trash2,
  UserMinus,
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
import {
  BLOCKED_USERS_CHANGED_EVENT,
  dbService,
  isRecipientBlockedError,
  type BlockedUsersEventDetail,
} from "../services/dbService";
import { setNativeSecureScreen, useBackHandler } from "../utils/backNavigation";
import {
  canViewLastSeen,
  getVisibleAvatar,
  isTargetOnlineVisible,
} from "../utils/privacy";
import {
  compressImage,
  compressVideo,
  dataUrlToFile,
  type CompressedMediaResult,
} from "../utils/mediaCompress";
import { saveMediaFileToDevice } from "../utils/mediaDownload";
import {
  hasDownloadedMediaOnDevice,
  markMediaDownloadedOnDevice,
  OUTBOUND_TRANSLATE_STORAGE_KEY,
  sessionMediaCache,
  shouldAutoDownloadMedia,
} from "../utils/storageCache";
import {
  clearAllPeerCustomWallpapers,
  CUSTOM_WALLPAPER_EVENT,
  getCustomWallpaperMeta,
  getCustomWallpaperUrl,
  getCustomWallpaperUrlSync,
  saveCustomWallpaper,
} from "../utils/customWallpaperStore";
import {
  acquireCleanVoiceRecordingStream,
  getAdaptiveVoiceBitrate,
} from "../utils/audioClarity";
import {
  FLORAL_WALLPAPERS,
  getWallpaperDisplayStyle,
  SOFT_WALLPAPERS,
  SOLID_WALLPAPERS,
} from "../utils/wallpaperPresets";
import { isStandaloneNative } from "../utils/apiUrl";
import {
  estimateSpeechDurationSec,
  getRememberedVoiceTranscript,
  rememberVoiceTranscript,
  speakTranslatedVoiceLocally,
  startLiveSpeechCapture,
  stopLocalSpeechPlayback,
  supportsNativeAudioSourceTranscription,
  type LiveSpeechCapturer,
} from "../utils/clientTranslator";
import {
  compressGroupPhotoFile,
  getGroupPhoto,
  GROUP_PHOTO_CHANGED_EVENT,
} from "../utils/groupPhotoStore";
import type {
  AutoDeleteDuration,
  AutoDownloadMode,
  ChatBackgroundId,
  ChatFontSize,
  ContactItem,
  GroupDetails,
  LanguageCode,
  MediaQuality,
  Message,
  ReplyPreview,
  TranslationVoiceGender,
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
  onClearPrivateMessages: (peerId: string, extraPrivateIds?: string[]) => void;
  onOpenPeerChat: (peerId: string) => void;
  onContactDeleted?: (peerId: string) => void;
}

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

const WAVE_BARS = [
  28, 52, 74, 42, 88, 60, 34, 78, 50, 92, 64, 38, 70,
  46, 84, 56, 32, 76, 48, 86, 62, 40, 72, 44, 68, 36,
];

function ViewOnceIcon({ className = "w-4 h-4", viewed = false }: { className?: string; viewed?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 3a9 9 0 0 1 9 9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M12 21a9 9 0 0 1-9-9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="2.5 3.2"
      />
      <path
        d="M21 12a9 9 0 0 1-9 9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="2.5 3.2"
      />
      <path
        d="M3 12a9 9 0 0 1 9-9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {!viewed && (
        <path
          d="M10.7 9.4 12.4 8.3v7.4"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

interface TextTranslationState {
  loading: boolean;
  visible: boolean;
  detectedLanguage?: string;
  translatedText?: string;
  targetLanguage?: LanguageCode;
  error?: string;
}

interface VoiceTranslationState {
  loading: boolean;
  visible: boolean;
  result?: VoiceTranslationResult;
  targetLanguage?: LanguageCode;
  voiceGender?: TranslationVoiceGender;
  error?: string;
}

interface PendingVoiceDraft {
  base64: string;
  mimeType: string;
  durationSec: number;
  transcript?: string;
}

interface PendingMediaItem {
  id: string;
  kind: "image" | "video";
  file: File;
  fileName: string;
  originalSize: number;
  previewObjectUrl: string;
  compressing: boolean;
  progressPct: number;
  error?: string;
  variants: Partial<Record<MediaQuality, CompressedMediaResult>>;
}

interface PendingMediaBatch {
  items: PendingMediaItem[];
  activeIdx: number;
  selectedQuality: MediaQuality;
  viewOnce: boolean;
  caption: string;
}

type BottomTrayMode = "none" | "attachments" | "emoji" | "sur_ai";
type MediaTabKey = "album" | "voice" | "files" | "links";

const MESSAGE_REACTIONS_STORAGE_KEY = "sur_msg_reactions_v1";
const MESSAGE_REACTIONS_CHANNEL = "sur_msg_reactions_v1";
const VOICE_PLAYED_STORAGE_KEY = "sur_voice_played_v1";
const QUICK_REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;
const EXTRA_REACTION_EMOJIS = ["🔥", "👏", "🎉", "😍", "💯", "😡", "🤝"] as const;

type MessageReactionMap = Record<string, Record<string, string>>;

function readStoredVoicePlayed(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(VOICE_PLAYED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, boolean>;
  } catch {
    return {};
  }
}

function saveStoredVoicePlayed(map: Record<string, boolean>): void {
  try {
    localStorage.setItem(VOICE_PLAYED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function readStoredMessageReactions(): MessageReactionMap {
  try {
    const raw = localStorage.getItem(MESSAGE_REACTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as MessageReactionMap;
  } catch {
    return {};
  }
}

function saveStoredMessageReactions(map: MessageReactionMap): void {
  try {
    localStorage.setItem(MESSAGE_REACTIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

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
  const timeStr = date.toLocaleTimeString(locale, {
    hour: "numeric",
    minute: "2-digit",
  });
  if (isSameDay(date, now)) {
    return timeStr;
  }
  const dateStr = date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
  });
  return `${dateStr} · ${timeStr}`;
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

function formatCallTalkDuration(totalSec: number): string {
  const safe = Math.max(1, Math.round(totalSec));
  if (safe < 60) {
    return `${safe} sec`;
  }
  if (safe < 3600) {
    const mins = Math.floor(safe / 60);
    const remSec = safe % 60;
    return remSec > 0 ? `${mins} min ${remSec} sec` : `${mins} min`;
  }
  const hrs = Math.floor(safe / 3600);
  const remMins = Math.floor((safe % 3600) / 60);
  return remMins > 0 ? `${hrs} hr ${remMins} min` : `${hrs} hr`;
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
  onClearPrivateMessages,
  onOpenPeerChat,
  onContactDeleted,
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
      return saved === "1";
    } catch {
      return false;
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
  const [pendingDeleteMediaMsg, setPendingDeleteMediaMsg] = useState<Message | null>(null);
  const [deletingMediaBusy, setDeletingMediaBusy] = useState(false);
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [newGroupNameDraft, setNewGroupNameDraft] = useState("");
  const [addingMembers, setAddingMembers] = useState(false);
  const [wallpaperOpen, setWallpaperOpen] = useState(false);
  const [pendingWallpaperChoice, setPendingWallpaperChoice] = useState<
    | { kind: "preset"; bg: ChatBackgroundId; extraName?: string }
    | { kind: "gallery_file"; file: File; previewUrl: string }
    | null
  >(null);
  const [applyingWallpaper, setApplyingWallpaper] = useState(false);
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState<string | null>(() =>
    getCustomWallpaperUrlSync()
  );
  const [customWallpaperName, setCustomWallpaperName] = useState<string>(
    () => getCustomWallpaperMeta()?.fileName || ""
  );
  const [peerCustomWallpaperUrl, setPeerCustomWallpaperUrl] = useState<string | null>(() =>
    getCustomWallpaperUrlSync(peer.id)
  );
  const [peerCustomWallpaperName, setPeerCustomWallpaperName] = useState<string>(
    () => getCustomWallpaperMeta(peer.id)?.fileName || ""
  );
  const [wallpaperError, setWallpaperError] = useState("");
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);
  const [privacyChatModalOpen, setPrivacyChatModalOpen] = useState(false);
  const [reportConfirmOpen, setReportConfirmOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [deleteContactConfirmOpen, setDeleteContactConfirmOpen] = useState(false);
  const [isBlockedPeer, setIsBlockedPeer] = useState(false);
  const [menuActionLoading, setMenuActionLoading] = useState(false);
  const [autoDeleteNow, setAutoDeleteNow] = useState(() => Date.now());

  // Group Profile & Management state
  const [groupProfileOpen, setGroupProfileOpen] = useState(false);
  const [peerProfileOpen, setPeerProfileOpen] = useState(false);
  const [groupDetails, setGroupDetails] = useState<GroupDetails | null>(null);
  const [groupDetailsLoading, setGroupDetailsLoading] = useState(false);
  const [groupAvatar, setGroupAvatar] = useState<string>(
    () => (isGroup ? peer.avatar || getGroupPhoto(peer.id) : "")
  );
  const [groupActionLoading, setGroupActionLoading] = useState(false);
  const [removeMemberTarget, setRemoveMemberTarget] = useState<User | null>(null);
  const [leaveGroupConfirmOpen, setLeaveGroupConfirmOpen] = useState(false);
  const [deleteGroupConfirmOpen, setDeleteGroupConfirmOpen] = useState(false);
  const groupPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Attachment sub-modals, Auto-Download OFF cache, Swipe-Reply & Menus
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [pendingBatch, setPendingBatch] = useState<PendingMediaBatch | null>(null);
  const [downloadedMedia, setDownloadedMedia] = useState<Record<string, string>>({});
  const [downloadingMediaIds, setDownloadingMediaIds] = useState<Record<string, boolean>>({});
  const [expiredMediaIds, setExpiredMediaIds] = useState<Record<string, boolean>>({});
  const [consumedViewOnceIds, setConsumedViewOnceIds] = useState<Record<string, boolean>>({});
  const [viewOnceViewer, setViewOnceViewer] = useState<{
    msg: Message;
    src: string;
    kind: "image" | "video";
  } | null>(null);
  const [viewOnceShielded, setViewOnceShielded] = useState(false);
  const [privacyScreenShielded, setPrivacyScreenShielded] = useState(false);
  const privacyShieldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{
    msg: Message;
    src: string;
    kind: "image" | "video";
    albumItems?: Message[];
    albumIndex?: number;
    loading?: boolean;
  } | null>(null);
  const [lightboxMenuOpen, setLightboxMenuOpen] = useState(false);
  const [lightboxUiVisible, setLightboxUiVisible] = useState(true);
  const [lightboxDownloading, setLightboxDownloading] = useState(false);
  const [lightboxError, setLightboxError] = useState("");
  const [lightboxReactionExpanded, setLightboxReactionExpanded] = useState(false);
  const lightboxTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const sendTextLockRef = useRef(false);
  const actionSendLockRef = useRef(false);
  const forwardLockRef = useRef(false);

  const [replyTo, setReplyTo] = useState<ReplyPreview | null>(null);
  const [contextMenuMsg, setContextMenuMsg] = useState<Message | null>(null);
  const [contextMenuMode, setContextMenuMode] = useState<"tap" | "menu">("tap");
  const [reactionPickerExpanded, setReactionPickerExpanded] = useState(false);
  const [messageReactions, setMessageReactions] = useState<MessageReactionMap>(() =>
    readStoredMessageReactions()
  );
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [forwardingToId, setForwardingToId] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState("");
  const [copiedPeerField, setCopiedPeerField] = useState<"phone" | "id" | null>(null);
  const [showPeerPhone, setShowPeerPhone] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState<string[]>([]);
  const [deletingSelected, setDeletingSelected] = useState(false);
  const suppressNextClickRef = useRef(false);
  const suppressClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSwipeAtRef = useRef(0);
  const isSelectionMode = selectedMsgIds.length > 0;
  const selectedIdSet = useMemo(() => new Set(selectedMsgIds), [selectedMsgIds]);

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
  const recordingCleanupRef = useRef<(() => void) | null>(null);
  const speechCapturerRef = useRef<LiveSpeechCapturer | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordSecondsRef = useRef(0);
  const cancelRecordingRef = useRef(false);

  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioProgressByKey, setAudioProgressByKey] = useState<Record<string, number>>({});
  const [localVoicePlayedIds, setLocalVoicePlayedIds] = useState<Record<string, boolean>>(() =>
    readStoredVoicePlayed()
  );
  const [messageRenderCount, setMessageRenderCount] = useState(40);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioProgressRafRef = useRef<number | null>(null);
  const audioPlayedReportedRef = useRef<Record<string, boolean>>({});
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messageNodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const inFlightMediaRef = useRef<Record<string, boolean>>({});
  const pendingBatchRef = useRef<PendingMediaBatch | null>(null);
  pendingBatchRef.current = pendingBatch;

  // Hidden file inputs for Gallery, File, Audio
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const addMoreGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const chatWallpaperInputRef = useRef<HTMLInputElement | null>(null);

  // Live Camera preview refs
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const mutedIds = currentUser.preferences?.mutedConversationIds || [];
  const privacyIds = currentUser.preferences?.privacyConversationIds || [];
  const pinnedIds = currentUser.preferences?.pinnedConversationIds || [];
  const autoDeleteTimers = currentUser.preferences?.autoDeleteTimers || {};
  const isMuted = mutedIds.includes(peer.id);
  const isPrivacyChat = privacyIds.includes(peer.id);
  const isPinned = pinnedIds.includes(peer.id);
  const rawPrivacyTimer = autoDeleteTimers[peer.id];
  const autoDeleteMode: AutoDeleteDuration = isPrivacyChat
    ? rawPrivacyTimer === "24h" || rawPrivacyTimer === "7d"
      ? rawPrivacyTimer
      : "on_exit"
    : "off";
  const voiceGender: TranslationVoiceGender =
    currentUser.preferences?.translationVoiceGender === "male" ? "male" : "female";

  const autoDeleteMaxAgeMs = useMemo(() => {
    if (autoDeleteMode === "24h") return 24 * 60 * 60 * 1000;
    if (autoDeleteMode === "7d") return 7 * 24 * 60 * 60 * 1000;
    return 0;
  }, [autoDeleteMode]);

  const visibleMessages = useMemo(() => {
    const base = !autoDeleteMaxAgeMs
      ? messages
      : messages.filter(
          (m) => !m.isPrivate || m.createdAt >= autoDeleteNow - autoDeleteMaxAgeMs
        );
    const seenIds = new Set<string>();
    const nonPending = base.filter((m) => !m.pendingSync);
    const deduped: Message[] = [];
    for (const m of base) {
      if (!m || !m.id || seenIds.has(m.id)) continue;
      if (
        m.pendingSync &&
        nonPending.some(
          (s) =>
            s.id === m.id ||
            (s.senderId === m.senderId &&
              s.type === m.type &&
              (s.text || "").trim() === (m.text || "").trim() &&
              (s.fileName || "") === (m.fileName || "") &&
              (s.durationSec || 0) === (m.durationSec || 0) &&
              Math.abs((s.createdAt || 0) - (m.createdAt || 0)) <= 45_000)
        )
      ) {
        continue;
      }
      seenIds.add(m.id);
      deduped.push(m);
    }
    return deduped;
  }, [messages, autoDeleteMaxAgeMs, autoDeleteNow]);

  const renderedMessages = useMemo(() => {
    if (searchOpen || visibleMessages.length <= messageRenderCount) {
      return visibleMessages;
    }
    return visibleMessages.slice(visibleMessages.length - messageRenderCount);
  }, [visibleMessages, messageRenderCount, searchOpen]);

  type ChatDisplayEntry =
    | { kind: "single"; msg: Message }
    | { kind: "album"; id: string; senderId: string; msgs: Message[] };

  const displayEntries = useMemo<ChatDisplayEntry[]>(() => {
    const out: ChatDisplayEntry[] = [];
    const isAlbumEligible = (m: Message) =>
      (m.type === "image" || m.type === "video") &&
      !m.viewOnce &&
      !m.mediaExpired &&
      !expiredMediaIds[m.id];

    let i = 0;
    while (i < renderedMessages.length) {
      const first = renderedMessages[i];
      if (!isAlbumEligible(first)) {
        out.push({ kind: "single", msg: first });
        i += 1;
        continue;
      }

      const group: Message[] = [first];
      let j = i + 1;
      while (j < renderedMessages.length && group.length < 30) {
        const prev = group[group.length - 1];
        const next = renderedMessages[j];
        if (
          isAlbumEligible(next) &&
          next.senderId === first.senderId &&
          Boolean(next.isPrivate) === Boolean(first.isPrivate) &&
          !next.replyTo &&
          !(next.text && next.text.trim().length > 0) &&
          Math.abs(next.createdAt - prev.createdAt) <= 30_000
        ) {
          group.push(next);
          j += 1;
        } else {
          break;
        }
      }

      if (group.length >= 2) {
        out.push({
          kind: "album",
          id: first.id,
          senderId: first.senderId,
          msgs: group,
        });
      } else {
        out.push({ kind: "single", msg: first });
      }
      i = j;
    }
    return out;
  }, [renderedMessages, expiredMediaIds]);

  const composingTextRef = useRef("");
  const isComposingRef = useRef(false);
  const lastDraftRef = useRef("");
  const [composerFocused, setComposerFocused] = useState(false);

  const getLiveComposerText = () => {
    const domVal = textareaRef.current?.value ?? "";
    if (domVal.length > 0) return domVal;
    if (composingTextRef.current.length > 0) return composingTextRef.current;
    return draft;
  };

  const syncDraftFromEl = (
    el: HTMLTextAreaElement,
    options?: { fallbackData?: string; allowEmptyDuringComposition?: boolean }
  ) => {
    const domVal = el.value;
    const fallback = options?.fallbackData ?? composingTextRef.current;
    const nextVal =
      domVal.length > 0
        ? domVal
        : isComposingRef.current && !options?.allowEmptyDuringComposition && fallback
          ? fallback
          : domVal;

    if (nextVal !== lastDraftRef.current) {
      lastDraftRef.current = nextVal;
      setDraft(nextVal);
    }
    el.style.height = "auto";
    if (nextVal) {
      el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    }
  };

  const setComposerDraft = (nextText: string) => {
    composingTextRef.current = "";
    isComposingRef.current = false;
    lastDraftRef.current = nextText;
    if (textareaRef.current) {
      textareaRef.current.value = nextText;
      textareaRef.current.style.height = "auto";
      if (nextText) {
        textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
      }
    }
    setDraft(nextText);
  };

  // Native DOM IME listeners + lightweight focus sync so typing even 1 character
  // in Bengali, Arabic, Urdu, Hindi, Spanish, or English (without space or dot)
  // immediately reveals the Translate and Send buttons on Android Gboard/Ridmik/Samsung IMEs.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    const handleBeforeInput = (ev: Event) => {
      const ie = ev as InputEvent;
      const inputType = ie.inputType || "";
      if (inputType.startsWith("delete")) {
        if (inputType !== "deleteCompositionText") {
          composingTextRef.current = "";
        }
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            if (!textareaRef.current.value) {
              composingTextRef.current = "";
            }
            syncDraftFromEl(textareaRef.current, { allowEmptyDuringComposition: true });
          }
        });
        return;
      }

      if (typeof ie.data === "string" && ie.data.length > 0) {
        if (inputType.includes("Composition")) {
          isComposingRef.current = true;
        }
        composingTextRef.current = el.value.length > 0 ? el.value : ie.data;
        syncDraftFromEl(el, { fallbackData: composingTextRef.current });
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            syncDraftFromEl(textareaRef.current, { fallbackData: composingTextRef.current });
          }
        });
      }
    };

    const handleNativeInput = (ev: Event) => {
      const ie = ev as InputEvent;
      const inputType = ie.inputType || "";
      if (ie.isComposing) {
        isComposingRef.current = true;
      }
      if (typeof ie.data === "string" && ie.data.length > 0 && !el.value) {
        composingTextRef.current = ie.data;
      } else if (el.value.length > 0) {
        composingTextRef.current = ie.isComposing ? el.value : "";
      } else if (inputType.startsWith("delete") || !ie.isComposing) {
        composingTextRef.current = "";
      }
      syncDraftFromEl(el, {
        fallbackData: composingTextRef.current,
        allowEmptyDuringComposition: inputType.startsWith("delete") && !el.value,
      });
    };

    const handleTextInput = (ev: Event) => {
      const data = (ev as { data?: string }).data;
      if (typeof data === "string" && data.length > 0) {
        composingTextRef.current = el.value.length > 0 ? el.value : data;
        syncDraftFromEl(el, { fallbackData: composingTextRef.current });
      }
    };

    const handleCompStart = () => {
      isComposingRef.current = true;
    };

    const handleCompUpdate = (ev: CompositionEvent) => {
      isComposingRef.current = true;
      if (typeof ev.data === "string") {
        composingTextRef.current = ev.data;
      }
      syncDraftFromEl(el, {
        fallbackData: composingTextRef.current,
        allowEmptyDuringComposition: ev.data === "",
      });
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          syncDraftFromEl(textareaRef.current, {
            fallbackData: composingTextRef.current,
            allowEmptyDuringComposition: ev.data === "",
          });
        }
      });
    };

    const handleCompEnd = () => {
      isComposingRef.current = false;
      composingTextRef.current = "";
      syncDraftFromEl(el, { allowEmptyDuringComposition: true });
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          syncDraftFromEl(textareaRef.current, { allowEmptyDuringComposition: true });
        }
      });
    };

    el.addEventListener("beforeinput", handleBeforeInput);
    el.addEventListener("input", handleNativeInput);
    el.addEventListener("textInput", handleTextInput);
    el.addEventListener("compositionstart", handleCompStart);
    el.addEventListener("compositionupdate", handleCompUpdate);
    el.addEventListener("compositionend", handleCompEnd);
    return () => {
      el.removeEventListener("beforeinput", handleBeforeInput);
      el.removeEventListener("input", handleNativeInput);
      el.removeEventListener("textInput", handleTextInput);
      el.removeEventListener("compositionstart", handleCompStart);
      el.removeEventListener("compositionupdate", handleCompUpdate);
      el.removeEventListener("compositionend", handleCompEnd);
    };
    // Re-bind when switching back from recording/pendingVoice restores the textarea node
  }, [recording, Boolean(pendingVoice), peer.id]);

  useEffect(() => {
    if (!composerFocused) return;
    const timer = window.setInterval(() => {
      const el = textareaRef.current;
      if (!el) return;
      const domVal = el.value;
      if (domVal.length > 0 && domVal !== lastDraftRef.current) {
        syncDraftFromEl(el);
      } else if (
        domVal.length === 0 &&
        !isComposingRef.current &&
        !composingTextRef.current &&
        lastDraftRef.current.length > 0
      ) {
        syncDraftFromEl(el, { allowEmptyDuringComposition: true });
      }
    }, 80);
    return () => window.clearInterval(timer);
  }, [composerFocused]);

  const autoTranslatedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setTranslateTarget(translationLanguage || language);
  }, [translationLanguage, language]);

  useEffect(() => {
    const syncWallpaper = () => {
      setCustomWallpaperUrl(getCustomWallpaperUrlSync());
      setCustomWallpaperName(getCustomWallpaperMeta()?.fileName || "");
      setPeerCustomWallpaperUrl(getCustomWallpaperUrlSync(peer.id));
      setPeerCustomWallpaperName(getCustomWallpaperMeta(peer.id)?.fileName || "");
    };
    syncWallpaper();
    void getCustomWallpaperUrl().then((url) => {
      setCustomWallpaperUrl(url);
      setCustomWallpaperName(getCustomWallpaperMeta()?.fileName || "");
    });
    void getCustomWallpaperUrl(peer.id).then((url) => {
      setPeerCustomWallpaperUrl(url);
      setPeerCustomWallpaperName(getCustomWallpaperMeta(peer.id)?.fileName || "");
    });
    window.addEventListener(CUSTOM_WALLPAPER_EVENT, syncWallpaper);
    return () => window.removeEventListener(CUSTOM_WALLPAPER_EVENT, syncWallpaper);
  }, [peer.id]);

  useEffect(() => {
    if (!wallpaperOpen && pendingWallpaperChoice) {
      if (pendingWallpaperChoice.kind === "gallery_file") {
        try {
          URL.revokeObjectURL(pendingWallpaperChoice.previewUrl);
        } catch {
          // Ignore
        }
      }
      setPendingWallpaperChoice(null);
    }
  }, [wallpaperOpen, pendingWallpaperChoice]);

  useEffect(() => {
    autoTranslatedIdsRef.current.clear();
  }, [peer.id, translateTarget]);

  // Sync group photo & close group profile when switching chats
  useEffect(() => {
    setGroupProfileOpen(false);
    setGroupDetails(null);
    setRemoveMemberTarget(null);
    setLeaveGroupConfirmOpen(false);
    setDeleteGroupConfirmOpen(false);
    if (!isGroup) {
      setGroupAvatar("");
      return;
    }
    const syncGroupPhoto = () => {
      setGroupAvatar(getGroupPhoto(peer.id) || peer.avatar || "");
    };
    syncGroupPhoto();
    window.addEventListener(GROUP_PHOTO_CHANGED_EVENT, syncGroupPhoto);
    return () => window.removeEventListener(GROUP_PHOTO_CHANGED_EVENT, syncGroupPhoto);
  }, [isGroup, peer.id, peer.avatar]);

  // Keep message reactions synced across tabs and reloads
  useEffect(() => {
    const syncFromStorage = () => {
      setMessageReactions(readStoredMessageReactions());
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === MESSAGE_REACTIONS_STORAGE_KEY) {
        syncFromStorage();
      }
    };
    window.addEventListener("storage", handleStorage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(MESSAGE_REACTIONS_CHANNEL);
        channel.onmessage = () => {
          syncFromStorage();
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener("storage", handleStorage);
      try {
        channel?.close();
      } catch {
        // Ignore
      }
    };
  }, []);

  useEffect(() => {
    if (!contextMenuMsg) {
      setReactionPickerExpanded(false);
    }
  }, [contextMenuMsg]);

  useEffect(() => {
    if (selectedMsgIds.length > 1) {
      setContextMenuMsg(null);
    }
  }, [selectedMsgIds.length]);

  useEffect(() => {
    if (isGroup) {
      setIsBlockedPeer(false);
      return;
    }
    let active = true;
    const syncBlocked = () => {
      dbService
        .fetchBlockedUsers(token)
        .then((list) => {
          if (active) {
            setIsBlockedPeer(list.some((u) => u.id === peer.id));
          }
        })
        .catch(() => {});
    };
    syncBlocked();
    const onBlockedChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<BlockedUsersEventDetail>).detail;
      if (detail?.targetUserId === peer.id) {
        if (detail.action === "block") {
          setIsBlockedPeer(true);
          return;
        }
        if (detail.action === "unblock") {
          setIsBlockedPeer(false);
          return;
        }
      }
      syncBlocked();
    };
    window.addEventListener(BLOCKED_USERS_CHANGED_EVENT, onBlockedChanged);
    return () => {
      active = false;
      window.removeEventListener(BLOCKED_USERS_CHANGED_EVENT, onBlockedChanged);
    };
  }, [token, peer.id, isGroup]);

  useEffect(() => {
    setAutoDeleteNow(Date.now());
    if (autoDeleteMode === "off") return;
    const timer = setInterval(() => {
      setAutoDeleteNow(Date.now());
    }, 60_000);
    return () => clearInterval(timer);
  }, [autoDeleteMode, peer.id]);

  useEffect(() => {
    if (!outboundTranslateEnabled || !autoTranslateIncoming) return;
    for (const msg of visibleMessages) {
      if (
        msg.senderId !== currentUser.id &&
        msg.type === "text" &&
        typeof msg.text === "string" &&
        msg.text.trim() &&
        !textTranslations[msg.id] &&
        !autoTranslatedIdsRef.current.has(msg.id)
      ) {
        autoTranslatedIdsRef.current.add(msg.id);
        void handleTranslateText(msg);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outboundTranslateEnabled, autoTranslateIncoming, visibleMessages, peer.id, translateTarget]);

  useEffect(() => {
    setMessageRenderCount(40);
  }, [peer.id]);

  const initialBottomSettledPeerRef = useRef<string | null>(null);
  const pinnedToBottomRef = useRef(true);
  const prevScrollViewportHeightRef = useRef(0);
  const keyboardScrollTimersRef = useRef<number[]>([]);
  const prevVisibleCountForScrollRef = useRef<{
    peerId: string;
    count: number;
    lastId: string;
  }>({
    peerId: peer.id,
    count: visibleMessages.length,
    lastId: visibleMessages[visibleMessages.length - 1]?.id || "",
  });

  const scrollToLatestMessage = (behavior: ScrollBehavior = "auto") => {
    const el = messagesScrollRef.current;
    if (el) {
      if (behavior === "smooth") {
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      } else {
        el.scrollTop = el.scrollHeight;
      }
      return;
    }
    messagesEndRef.current?.scrollIntoView({ behavior, block: "end" });
  };

  const snapBottomIfNearEnd = () => {
    const el = messagesScrollRef.current;
    if (!el || searchOpen) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (pinnedToBottomRef.current || distanceFromBottom < 220) {
      el.scrollTop = el.scrollHeight;
    }
  };

  const isKeyboardLikelyOpen = () => {
    if (document.activeElement === textareaRef.current) return true;
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (vv && typeof window !== "undefined" && window.screen?.height) {
      if (vv.height < window.innerHeight - 100) return true;
    }
    return false;
  };

  useLayoutEffect(() => {
    if (searchOpen) return;
    const el = messagesScrollRef.current;
    const prevState = prevVisibleCountForScrollRef.current;
    const isSamePeer = prevState.peerId === peer.id;
    const latestMsg = visibleMessages[visibleMessages.length - 1];
    const latestId = latestMsg?.id || "";

    if (!isSamePeer) {
      initialBottomSettledPeerRef.current = null;
      pinnedToBottomRef.current = true;
      prevScrollViewportHeightRef.current = el ? el.clientHeight : 0;
      prevVisibleCountForScrollRef.current = {
        peerId: peer.id,
        count: visibleMessages.length,
        lastId: latestId,
      };
    }

    if (initialBottomSettledPeerRef.current !== peer.id) {
      if (el) {
        el.scrollTop = el.scrollHeight;
        prevScrollViewportHeightRef.current = el.clientHeight;
      } else {
        messagesEndRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
      }
      pinnedToBottomRef.current = true;
      if (renderedMessages.length > 0) {
        initialBottomSettledPeerRef.current = peer.id;
      }
      prevVisibleCountForScrollRef.current = {
        peerId: peer.id,
        count: visibleMessages.length,
        lastId: latestId,
      };
      return;
    }

    const prevCount = isSamePeer ? prevState.count : 0;
    const prevLastId = isSamePeer ? prevState.lastId : "";
    const grew = visibleMessages.length > prevCount || (Boolean(latestId) && latestId !== prevLastId);
    prevVisibleCountForScrollRef.current = {
      peerId: peer.id,
      count: visibleMessages.length,
      lastId: latestId,
    };

    if (grew) {
      const distanceFromBottom = el
        ? el.scrollHeight - el.scrollTop - el.clientHeight
        : 0;
      const isMine = latestMsg?.senderId === currentUser.id;
      if (isMine || pinnedToBottomRef.current || distanceFromBottom < 420) {
        pinnedToBottomRef.current = true;
        const useInstant = isKeyboardLikelyOpen();
        scrollToLatestMessage(useInstant ? "auto" : "smooth");
        if (useInstant) {
          requestAnimationFrame(() => {
            if (!searchOpen && pinnedToBottomRef.current) {
              scrollToLatestMessage("auto");
            }
          });
        }
      }
    }
  }, [renderedMessages.length, visibleMessages, peer.id, searchOpen, currentUser.id]);

  // Keep latest message visible whenever the mobile keyboard opens, resizes, or stays open
  useEffect(() => {
    const el = messagesScrollRef.current;
    if (el) {
      prevScrollViewportHeightRef.current = el.clientHeight;
    }

    const snapIfPinned = () => {
      if (searchOpen) return;
      if (pinnedToBottomRef.current || document.activeElement === textareaRef.current) {
        scrollToLatestMessage("auto");
        requestAnimationFrame(() => {
          if (!searchOpen && (pinnedToBottomRef.current || document.activeElement === textareaRef.current)) {
            scrollToLatestMessage("auto");
          }
        });
      }
    };

    let resizeObserver: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        const nextHeight = el.clientHeight;
        const prevHeight = prevScrollViewportHeightRef.current;
        prevScrollViewportHeightRef.current = nextHeight;
        if (nextHeight !== prevHeight && (pinnedToBottomRef.current || document.activeElement === textareaRef.current)) {
          snapIfPinned();
        }
      });
      resizeObserver.observe(el);
    }

    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    vv?.addEventListener("resize", snapIfPinned);
    window.addEventListener("resize", snapIfPinned);

    return () => {
      resizeObserver?.disconnect();
      vv?.removeEventListener("resize", snapIfPinned);
      window.removeEventListener("resize", snapIfPinned);
      keyboardScrollTimersRef.current.forEach((id) => window.clearTimeout(id));
      keyboardScrollTimersRef.current = [];
    };
  }, [searchOpen, peer.id]);

  // Track pre-existing vs. newly received messages during an active Privacy Chat session
  // so pre-existing normal messages are NEVER touched or deleted on exit.
  const knownMessageIdsRef = useRef<Set<string>>(new Set());
  const privacySessionReceivedIdsRef = useRef<Set<string>>(new Set());
  const privacySessionStartedAtRef = useRef<number>(isPrivacyChat ? Date.now() : 0);
  const prevPrivacySessionStateRef = useRef<{ peerId: string; isPrivacy: boolean }>({
    peerId: peer.id,
    isPrivacy: isPrivacyChat,
  });

  useEffect(() => {
    const prev = prevPrivacySessionStateRef.current;
    if (prev.peerId !== peer.id) {
      knownMessageIdsRef.current = new Set(messages.map((m) => m.id));
      privacySessionReceivedIdsRef.current = new Set();
      privacySessionStartedAtRef.current = isPrivacyChat ? Date.now() : 0;
      prevPrivacySessionStateRef.current = { peerId: peer.id, isPrivacy: isPrivacyChat };
      return;
    }

    if (!prev.isPrivacy && isPrivacyChat) {
      // Transitioned Normal -> Privacy Chat: lock all current messages as known normal history
      knownMessageIdsRef.current = new Set(messages.map((m) => m.id));
      privacySessionReceivedIdsRef.current = new Set();
      privacySessionStartedAtRef.current = Date.now();
    } else if (prev.isPrivacy && !isPrivacyChat) {
      privacySessionStartedAtRef.current = 0;
    }
    prevPrivacySessionStateRef.current = { peerId: peer.id, isPrivacy: isPrivacyChat };

    if (!isPrivacyChat) {
      messages.forEach((m) => knownMessageIdsRef.current.add(m.id));
      return;
    }

    const startedAt = privacySessionStartedAtRef.current;
    for (const m of messages) {
      if (knownMessageIdsRef.current.has(m.id)) continue;
      knownMessageIdsRef.current.add(m.id);
      if (
        m.isPrivate ||
        (m.senderId !== currentUser.id && startedAt > 0 && m.createdAt >= startedAt - 5000)
      ) {
        privacySessionReceivedIdsRef.current.add(m.id);
      }
    }
  }, [messages, isPrivacyChat, peer.id, currentUser.id]);

  const scrubPrivateLocalCaches = (privateIds: string[]) => {
    if (privateIds.length === 0) return;
    const idSet = new Set(privateIds);
    privateIds.forEach((id) => {
      sessionMediaCache.delete(id);
    });
    try {
      const stored = readStoredMessageReactions();
      let changed = false;
      for (const id of idSet) {
        if (id in stored) {
          delete stored[id];
          changed = true;
        }
      }
      if (changed) {
        saveStoredMessageReactions(stored);
      }
    } catch {
      // Ignore storage quota/access errors
    }
  };

  const collectPrivateMessageIds = (list: Message[]): string[] => {
    const ids = new Set<string>(privacySessionReceivedIdsRef.current);
    for (const m of list) {
      if (m.isPrivate) {
        ids.add(m.id);
      }
    }
    return Array.from(ids);
  };

  // Privacy Chat default ("on_exit"): erase ONLY private messages (sent/received during Privacy Chat)
  // upon leaving this chat — pre-existing normal messages remain completely untouched.
  const privacyExitStateRef = useRef({
    peerId: peer.id,
    token,
    shouldDeleteOnExit: isPrivacyChat && autoDeleteMode === "on_exit",
    messages,
    onClearPrivateMessages,
  });
  privacyExitStateRef.current = {
    peerId: peer.id,
    token,
    shouldDeleteOnExit: isPrivacyChat && autoDeleteMode === "on_exit",
    messages,
    onClearPrivateMessages,
  };

  useEffect(() => {
    const activePeerId = peer.id;
    const flushPrivateOnExit = () => {
      const st = privacyExitStateRef.current;
      if (st.peerId !== activePeerId || !st.shouldDeleteOnExit) return;
      const privateIds = collectPrivateMessageIds(st.messages);
      if (privateIds.length === 0) return;
      privacySessionReceivedIdsRef.current.clear();
      scrubPrivateLocalCaches(privateIds);
      st.onClearPrivateMessages(activePeerId, privateIds);
      dbService.clearPrivateMessages(st.token, activePeerId, privateIds).catch(() => {
        // Offline-safe: local UI & storage already cleared cleanly without touching normal messages
      });
    };

    window.addEventListener("pagehide", flushPrivateOnExit);
    return () => {
      window.removeEventListener("pagehide", flushPrivateOnExit);
      flushPrivateOnExit();
    };
  }, [peer.id]);

  useEffect(() => {
    composingTextRef.current = "";
    isComposingRef.current = false;
    lastDraftRef.current = "";
    if (textareaRef.current) {
      textareaRef.current.value = "";
      textareaRef.current.style.height = "auto";
    }
    setDraft("");
    setSendMenuOpen(false);
    setTrayMode("none");
    setMenuOpen(false);
    setGroupProfileOpen(false);
    setPeerProfileOpen(false);
    setSearchOpen(false);
    setSearchQuery("");
    setComposerError("");
    setPendingVoice(null);
    setClearConfirmOpen(false);
    setPrivacyChatModalOpen(false);
    setReportConfirmOpen(false);
    setBlockConfirmOpen(false);
    setDeleteContactConfirmOpen(false);
    setReplyTo(null);
    setContextMenuMsg(null);
    setSelectedMsgIds([]);
    setForwardMsg(null);
    if (pendingBatchRef.current) {
      pendingBatchRef.current.items.forEach((item) => {
        try {
          URL.revokeObjectURL(item.previewObjectUrl);
        } catch {
          // Ignore
        }
      });
    }
    setPendingBatch(null);
    setViewOnceViewer(null);
    setViewOnceShielded(false);
    setPrivacyScreenShielded(false);
    setLightboxMedia(null);
    setLightboxMenuOpen(false);
  }, [peer.id]);

  // Unified native Android FLAG_SECURE enforcement whenever Privacy Chat OR View Once is active
  useEffect(() => {
    const secureRequired = isPrivacyChat || Boolean(viewOnceViewer);
    setNativeSecureScreen(secureRequired);
    return () => {
      setNativeSecureScreen(false);
    };
  }, [isPrivacyChat, viewOnceViewer]);

  // Privacy Chat web anti-screenshot & screen-shield enforcement
  useEffect(() => {
    if (!isPrivacyChat) {
      if (privacyShieldTimerRef.current) {
        clearTimeout(privacyShieldTimerRef.current);
        privacyShieldTimerRef.current = null;
      }
      setPrivacyScreenShielded(false);
      return;
    }

    const triggerTemporaryShield = () => {
      setPrivacyScreenShielded(true);
      if (privacyShieldTimerRef.current) {
        clearTimeout(privacyShieldTimerRef.current);
      }
      privacyShieldTimerRef.current = setTimeout(() => {
        if (!document.hidden) {
          setPrivacyScreenShielded(false);
        }
        privacyShieldTimerRef.current = null;
      }, 2200);
    };

    const isScreenshotCombo = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      return (
        e.key === "PrintScreen" ||
        ((e.ctrlKey || e.metaKey) && (k === "s" || k === "p")) ||
        ((e.ctrlKey || e.metaKey) &&
          e.shiftKey &&
          (k === "s" || k === "3" || k === "4" || k === "5"))
      );
    };

    const handleBlockScreenshotKey = (e: KeyboardEvent) => {
      if (!isScreenshotCombo(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "PrintScreen" && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText("").catch(() => {});
      }
      triggerTemporaryShield();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        setPrivacyScreenShielded(true);
      } else if (!privacyShieldTimerRef.current) {
        setPrivacyScreenShielded(false);
      }
    };

    const onBeforePrint = () => {
      triggerTemporaryShield();
    };

    window.addEventListener("keydown", handleBlockScreenshotKey, true);
    window.addEventListener("keyup", handleBlockScreenshotKey, true);
    window.addEventListener("beforeprint", onBeforePrint);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (privacyShieldTimerRef.current) {
        clearTimeout(privacyShieldTimerRef.current);
        privacyShieldTimerRef.current = null;
      }
      window.removeEventListener("keydown", handleBlockScreenshotKey, true);
      window.removeEventListener("keyup", handleBlockScreenshotKey, true);
      window.removeEventListener("beforeprint", onBeforePrint);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isPrivacyChat]);

  // View Once web blur shield enforcement (native FLAG_SECURE is handled in the unified effect above)
  useEffect(() => {
    if (!viewOnceViewer) {
      setViewOnceShielded(false);
      return;
    }

    setViewOnceShielded(false);

    const activateShield = () => setViewOnceShielded(true);
    const onVisibilityChange = () => {
      if (document.hidden) activateShield();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (
        e.key === "PrintScreen" ||
        k === "f12" ||
        ((e.ctrlKey || e.metaKey) && (k === "s" || k === "p")) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (k === "s" || k === "3" || k === "4" || k === "5"))
      ) {
        e.preventDefault();
        activateShield();
      }
    };

    window.addEventListener("blur", activateShield);
    window.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.removeEventListener("blur", activateShield);
      window.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [viewOnceViewer]);

  useEffect(() => {
    return () => {
      if (pendingBatchRef.current) {
        pendingBatchRef.current.items.forEach((item) => {
          try {
            URL.revokeObjectURL(item.previewObjectUrl);
          } catch {
            // Ignore
          }
        });
      }
      if (audioProgressRafRef.current !== null) {
        cancelAnimationFrame(audioProgressRafRef.current);
        audioProgressRafRef.current = null;
      }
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
    return visibleMessages
      .filter((m) => m.text && m.text.toLowerCase().includes(q))
      .map((m) => m.id);
  }, [visibleMessages, searchQuery]);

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
      if (!next) {
        setSendMenuOpen(false);
        if (playingAudioId?.startsWith("voice_tr_")) {
          stopAudioPlayback();
        }
      }
      return next;
    });
  };

  const stopAudioPlayback = () => {
    if (audioProgressRafRef.current !== null) {
      cancelAnimationFrame(audioProgressRafRef.current);
      audioProgressRafRef.current = null;
    }
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    stopLocalSpeechPlayback();
    setPlayingAudioId(null);
    setAudioProgressByKey({});
  };

  const playBase64Audio = (
    playKey: string,
    base64: string,
    mimeType = "audio/wav",
    options?: { onComplete?: () => void; fallbackDurationSec?: number }
  ) => {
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
    audio.defaultPlaybackRate = 1;
    audio.playbackRate = 1;
    audio.volume = 1;
    audioPlayerRef.current = audio;
    setPlayingAudioId(playKey);
    setAudioProgressByKey({ [playKey]: 0 });

    let completedFired = false;
    const notifyCompleteOnce = () => {
      if (completedFired) return;
      completedFired = true;
      options?.onComplete?.();
    };

    const syncProgress = () => {
      const rawDur = audio.duration;
      const effectiveDur =
        Number.isFinite(rawDur) && rawDur > 0
          ? rawDur
          : Math.max(1, options?.fallbackDurationSec || 1);
      const ratio = Math.min(1, Math.max(0, audio.currentTime / effectiveDur));
      setAudioProgressByKey((prev) =>
        prev[playKey] === ratio ? prev : { ...prev, [playKey]: ratio }
      );
      if (ratio >= 0.98) {
        notifyCompleteOnce();
      }
    };

    const tick = () => {
      if (audioPlayerRef.current !== audio || audio.paused || audio.ended) {
        audioProgressRafRef.current = null;
        return;
      }
      syncProgress();
      audioProgressRafRef.current = requestAnimationFrame(tick);
    };

    audio.ontimeupdate = syncProgress;
    audio.onplay = () => {
      if (audioProgressRafRef.current !== null) {
        cancelAnimationFrame(audioProgressRafRef.current);
      }
      audioProgressRafRef.current = requestAnimationFrame(tick);
    };
    audio.onended = () => {
      if (audioProgressRafRef.current !== null) {
        cancelAnimationFrame(audioProgressRafRef.current);
        audioProgressRafRef.current = null;
      }
      notifyCompleteOnce();
      setPlayingAudioId(null);
      setAudioProgressByKey({});
      audioPlayerRef.current = null;
    };
    audio.onerror = () => {
      if (audioProgressRafRef.current !== null) {
        cancelAnimationFrame(audioProgressRafRef.current);
        audioProgressRafRef.current = null;
      }
      setPlayingAudioId(null);
      setAudioProgressByKey({});
      audioPlayerRef.current = null;
    };
    audio.play().catch(() => {
      if (audioProgressRafRef.current !== null) {
        cancelAnimationFrame(audioProgressRafRef.current);
        audioProgressRafRef.current = null;
      }
      setPlayingAudioId(null);
      setAudioProgressByKey({});
    });
  };

  const playTranslatedVoiceOutput = (
    playKey: string,
    result: VoiceTranslationResult,
    targetLang: LanguageCode,
    gender: TranslationVoiceGender
  ) => {
    if (result.translatedAudioBase64) {
      playBase64Audio(
        playKey,
        result.translatedAudioBase64,
        result.translatedAudioMimeType || "audio/wav"
      );
      return;
    }
    if (playingAudioId === playKey) {
      stopAudioPlayback();
      return;
    }
    stopAudioPlayback();
    if (result.translatedText) {
      const started = speakTranslatedVoiceLocally(
        result.translatedText,
        targetLang,
        gender,
        {
          onStart: () => setPlayingAudioId(playKey),
          onEnd: () => setPlayingAudioId((cur) => (cur === playKey ? null : cur)),
          onError: () => setPlayingAudioId((cur) => (cur === playKey ? null : cur)),
        }
      );
      if (started) {
        setPlayingAudioId(playKey);
      }
    }
  };

  const showToast = (text: string) => {
    setActionToast(text);
    setTimeout(() => {
      setActionToast((curr) => (curr === text ? "" : curr));
    }, 2200);
  };

  const createTinyReplyThumbnail = async (
    dataUrl: string,
    kind: "image" | "video"
  ): Promise<string> => {
    if (!dataUrl || typeof document === "undefined") return "";
    try {
      const size = 96;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return "";

      if (kind === "image") {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.crossOrigin = "anonymous";
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("img"));
          el.src = dataUrl;
        });
        const sw = img.naturalWidth || img.width || size;
        const sh = img.naturalHeight || img.height || size;
        const side = Math.min(sw, sh);
        const sx = (sw - side) / 2;
        const sy = (sh - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
      } else {
        const vid = await new Promise<HTMLVideoElement>((resolve, reject) => {
          const el = document.createElement("video");
          el.muted = true;
          el.playsInline = true;
          el.preload = "metadata";
          const timer = window.setTimeout(() => reject(new Error("timeout")), 1200);
          el.onloadeddata = () => {
            window.clearTimeout(timer);
            resolve(el);
          };
          el.onerror = () => {
            window.clearTimeout(timer);
            reject(new Error("vid"));
          };
          el.src = dataUrl;
        });
        const sw = vid.videoWidth || size;
        const sh = vid.videoHeight || size;
        const side = Math.min(sw, sh);
        const sx = (sw - side) / 2;
        const sy = (sh - side) / 2;
        ctx.drawImage(vid, sx, sy, side, side, 0, 0, size, size);
      }

      const out = canvas.toDataURL("image/jpeg", 0.6);
      return out.length <= 18_000 ? out : "";
    } catch {
      return "";
    }
  };

  const buildReplySnippet = (m: Message): string => {
    if (m.type === "text") return m.text.slice(0, 90);
    if (m.type === "voice") return m.text || t.chatRoom.voiceMessage;
    if (m.type === "image") {
      return m.text?.trim() ? m.text.trim().slice(0, 80) : t.chatRoom.photoLabel;
    }
    if (m.type === "video") {
      return m.text?.trim() ? m.text.trim().slice(0, 80) : t.chatRoom.videoLabel;
    }
    if (m.type === "file") return m.fileName || t.chatRoom.documentLabel;
    if (m.type === "location") return m.location?.label || t.chatRoom.sharedLocationLabel;
    if (m.type === "contact") return m.sharedContact?.name || t.chatRoom.contactLabel;
    return m.text || "";
  };

  const resolveReplyThumb = (reply?: ReplyPreview | null): string => {
    if (!reply) return "";
    if (reply.thumbDataUrl) return reply.thumbDataUrl;
    if (reply.type !== "image" && reply.type !== "video") return "";
    const orig = messages.find((item) => item.id === reply.id);
    if (!orig || orig.viewOnce || orig.mediaExpired || expiredMediaIds[orig.id]) return "";
    if (orig.type === "image") {
      return getMediaDataUrl(orig);
    }
    return "";
  };

  const scrollToMessageById = (targetId: string) => {
    const node = messageNodeRefs.current[targetId];
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const triggerStartReply = (m: Message) => {
    const senderName =
      m.senderId === currentUser.id
        ? currentUser.name
        : m.senderName || peer.name;
    const baseReply: ReplyPreview = {
      id: m.id,
      senderId: m.senderId,
      senderName,
      type: m.type,
      text: buildReplySnippet(m),
    };
    setReplyTo(baseReply);

    // Attach compact miniature thumbnail for non-viewOnce photo/video replies
    if ((m.type === "image" || m.type === "video") && !m.viewOnce && !m.mediaExpired) {
      void (async () => {
        try {
          const src = getMediaDataUrl(m) || (await ensureMediaDataUrl(m));
          if (!src) return;
          const thumb = await createTinyReplyThumbnail(src, m.type === "video" ? "video" : "image");
          if (!thumb) return;
          setReplyTo((curr) =>
            curr && curr.id === m.id ? { ...curr, thumbDataUrl: thumb } : curr
          );
        } catch {
          // Ignore thumbnail errors
        }
      })();
    }

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(25);
      } catch {
        // Ignore
      }
    }
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const openAlbumLightbox = async (items: Message[], startIdx: number) => {
    if (!items.length) return;
    const safeIdx = Math.max(0, Math.min(items.length - 1, startIdx));
    const target = items[safeIdx];
    const kind: "image" | "video" = target.type === "video" ? "video" : "image";
    const cachedSrc = getMediaDataUrl(target);
    setLightboxMenuOpen(false);
    setLightboxMedia({
      msg: target,
      src: cachedSrc,
      kind,
      albumItems: items,
      albumIndex: safeIdx,
      loading: !cachedSrc,
    });
    if (!cachedSrc) {
      const loaded = await ensureMediaDataUrl(target);
      setLightboxMedia((curr) => {
        if (!curr || curr.msg.id !== target.id) return curr;
        return {
          ...curr,
          src: loaded || "",
          loading: false,
        };
      });
    }
  };

  const navigateAlbumLightbox = (nextIdx: number) => {
    if (!lightboxMedia?.albumItems || lightboxMedia.albumItems.length <= 1) return;
    const items = lightboxMedia.albumItems;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    void openAlbumLightbox(items, nextIdx);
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
    if (
      m.mediaUrl &&
      !m.viewOnce &&
      !m.viewOnceViewed &&
      !m.mediaExpired &&
      !expiredMediaIds[m.id]
    ) {
      return m.mediaUrl;
    }
    return "";
  };

  const ensureMediaDataUrl = async (
    m: Message,
    options?: { skipCache?: boolean }
  ): Promise<string> => {
    const skipCache = Boolean(options?.skipCache || m.viewOnce);
    if (!skipCache) {
      const existing = getMediaDataUrl(m);
      if (existing) {
        markMediaDownloadedOnDevice(m.id);
        return existing;
      }
    }
    if (m.mediaExpired || expiredMediaIds[m.id] || m.viewOnceViewed || consumedViewOnceIds[m.id]) {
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
      if (!skipCache) {
        sessionMediaCache.set(m.id, dataUrl);
        markMediaDownloadedOnDevice(m.id);
        setDownloadedMedia((prev) => ({ ...prev, [m.id]: dataUrl }));
      }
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

  const handleOpenViewOnceMessage = async (msg: Message) => {
    if (
      msg.senderId === currentUser.id ||
      msg.viewOnceViewed ||
      consumedViewOnceIds[msg.id] ||
      msg.mediaExpired ||
      expiredMediaIds[msg.id]
    ) {
      return;
    }
    try {
      const src = await ensureMediaDataUrl(msg, { skipCache: true });
      if (!src) return;
      setConsumedViewOnceIds((prev) => ({ ...prev, [msg.id]: true }));
      sessionMediaCache.delete(msg.id);
      setDownloadedMedia((prev) => {
        if (!prev[msg.id]) return prev;
        const next = { ...prev };
        delete next[msg.id];
        return next;
      });
      setViewOnceViewer({
        msg,
        src,
        kind: msg.type === "video" ? "video" : "image",
      });
      void dbService.consumeViewOnceMedia(token, msg.id);
    } catch (err: unknown) {
      setConsumedViewOnceIds((prev) => ({ ...prev, [msg.id]: true }));
      setComposerError(err instanceof Error ? err.message : t.chatRoom.viewOnceOpened);
    }
  };

  const handleCloseViewOnceViewer = () => {
    setViewOnceShielded(false);
    setViewOnceViewer(null);
  };

  // Load sent/cached media, auto-display regular photos for receiver, and auto-download incoming video when allowed
  useEffect(() => {
    const allowIncomingAuto = shouldAutoDownloadMedia(lowDataMode, autoDownloadMedia);
    for (const m of messages) {
      if (m.type !== "image" && m.type !== "video") continue;
      if (m.viewOnce) continue; // Never auto-download or cache View Once media
      if (m.mediaExpired || expiredMediaIds[m.id]) continue;
      if (downloadedMedia[m.id]) continue;

      const cached = sessionMediaCache.get(m.id);
      if (cached) {
        setDownloadedMedia((prev) => (prev[m.id] ? prev : { ...prev, [m.id]: cached }));
        continue;
      }

      if (m.type === "image" && m.mediaUrl) {
        continue; // Rendered directly via m.mediaUrl without Tap-to-Download box
      }

      if (
        m.type === "image" ||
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

  const handleDownloadMediaToDevice = async (
    m: Message,
    sourceUrlOverride?: string
  ) => {
    if (lightboxDownloading) return;
    setLightboxError("");
    setComposerError("");
    setLightboxDownloading(true);
    try {
      const resolvedUrl =
        (sourceUrlOverride && sourceUrlOverride.trim()) ||
        getMediaDataUrl(m) ||
        (await ensureMediaDataUrl(m));
      if (!resolvedUrl) {
        throw new Error(t.errors.generic);
      }
      const fallbackExt =
        m.type === "video" ? "mp4" : m.type === "image" ? "jpg" : "bin";
      const fileName =
        m.fileName || `sur_${m.type}_${Date.now()}.${fallbackExt}`;
      const mimeType =
        m.mediaMimeType ||
        (m.type === "video"
          ? "video/mp4"
          : m.type === "image"
            ? "image/jpeg"
            : "application/octet-stream");
      await saveMediaFileToDevice({
        sourceUrl: resolvedUrl,
        fileName,
        mimeType,
      });
      showToast(t.chatRoom.savedToDeviceToast);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t.errors.generic;
      setLightboxError(msg);
      setComposerError(msg);
      setTimeout(() => {
        setLightboxError((curr) => (curr === msg ? "" : curr));
      }, 3200);
    } finally {
      setLightboxDownloading(false);
    }
  };

  const handleShareMedia = async (m: Message) => {
    try {
      const resolvedUrl = await ensureMediaDataUrl(m);
      const mime =
        m.mediaMimeType || (m.type === "video" ? "video/mp4" : "image/jpeg");
      const name =
        m.fileName || `sur_${m.type}.${m.type === "video" ? "webm" : "jpg"}`;
      let file: File;
      if (resolvedUrl.startsWith("data:")) {
        file = dataUrlToFile(resolvedUrl, name, mime);
      } else {
        const res = await fetch(resolvedUrl);
        if (!res.ok) throw new Error(t.errors.generic);
        const blob = await res.blob();
        file = new File([blob], name, { type: blob.type || mime });
      }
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

  const handleToggleMessageReaction = (msgId: string, emoji: string) => {
    setMessageReactions((prev) => {
      const existingForMsg = { ...(prev[msgId] || {}) };
      if (existingForMsg[currentUser.id] === emoji) {
        delete existingForMsg[currentUser.id];
      } else {
        existingForMsg[currentUser.id] = emoji;
      }
      const next: MessageReactionMap = { ...prev };
      if (Object.keys(existingForMsg).length === 0) {
        delete next[msgId];
      } else {
        next[msgId] = existingForMsg;
      }
      saveStoredMessageReactions(next);
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const ch = new BroadcastChannel(MESSAGE_REACTIONS_CHANNEL);
          ch.postMessage({ msgId });
          ch.close();
        } catch {
          // Ignore
        }
      }
      return next;
    });
  };

  const renderMessageReactions = (msg: Message, isMine: boolean) => {
    const combined: Record<string, string> = {
      ...(msg.reactions || {}),
      ...(messageReactions[msg.id] || {}),
    };
    const entries = Object.entries(combined).filter(([, em]) => Boolean(em));
    if (entries.length === 0) return null;

    const counts = new Map<string, { count: number; reactedByMe: boolean }>();
    for (const [uid, em] of entries) {
      const cur = counts.get(em) || { count: 0, reactedByMe: false };
      cur.count += 1;
      if (uid === currentUser.id) cur.reactedByMe = true;
      counts.set(em, cur);
    }

    return (
      <div
        className={`relative z-10 -mt-2 mb-1 flex flex-wrap items-center gap-1 ${
          isMine ? "justify-end me-2" : "justify-start ms-2"
        }`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {Array.from(counts.entries()).map(([em, info]) => (
          <button
            key={em}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleMessageReaction(msg.id, em);
            }}
            aria-label={em}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] leading-none shadow-xs border transition-transform active:scale-95 ${
              isPrivacyChat
                ? info.reactedByMe
                  ? "bg-[#243B5C] border-sky-400/70 text-white"
                  : "bg-[#242B38] border-slate-700 text-slate-100"
                : info.reactedByMe
                  ? "bg-[#EBF4FF] border-[#167BE0]/45 text-slate-900"
                  : "bg-white border-slate-200/90 text-slate-800"
            }`}
          >
            <span>{em}</span>
            {info.count > 1 && (
              <span className="text-[11px] font-semibold tabular-nums">{info.count}</span>
            )}
          </button>
        ))}
      </div>
    );
  };

  const handleDeleteSingleMessage = async (m: Message) => {
    setContextMenuMsg(null);
    if (lightboxMedia?.msg.id === m.id) {
      setLightboxMenuOpen(false);
      const remaining = (lightboxMedia.albumItems || []).filter((it) => it.id !== m.id);
      if (remaining.length > 0) {
        const nextIdx = Math.min(lightboxMedia.albumIndex ?? 0, remaining.length - 1);
        void openAlbumLightbox(remaining, nextIdx);
      } else {
        setLightboxMedia(null);
      }
    }
    setMessageReactions((prev) => {
      if (!prev[m.id]) return prev;
      const next = { ...prev };
      delete next[m.id];
      saveStoredMessageReactions(next);
      return next;
    });
    try {
      await dbService.deleteMessage(token, m.id);
      onDeleteMessage(peer.id, m.id);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    }
  };

  const toggleSelectMessageIds = (ids: string[]) => {
    const clean = ids.filter(Boolean);
    if (clean.length === 0) return;
    setSelectedMsgIds((prev) => {
      const nextSet = new Set(prev);
      const allSelected = clean.every((id) => nextSet.has(id));
      if (allSelected) {
        for (const id of clean) nextSet.delete(id);
      } else {
        for (const id of clean) nextSet.add(id);
      }
      return Array.from(nextSet);
    });
  };

  const enterSelectionWithIds = (ids: string[]) => {
    const clean = Array.from(new Set(ids.filter(Boolean)));
    if (clean.length === 0) return;
    setContextMenuMsg(null);
    setMenuOpen(false);
    setSelectedMsgIds((prev) => {
      const nextSet = new Set(prev);
      for (const id of clean) nextSet.add(id);
      return Array.from(nextSet);
    });
    suppressNextClickRef.current = true;
    if (suppressClickTimerRef.current) clearTimeout(suppressClickTimerRef.current);
    suppressClickTimerRef.current = setTimeout(() => {
      suppressNextClickRef.current = false;
      suppressClickTimerRef.current = null;
    }, 650);
  };

  const handleDeleteSelectedMessages = async () => {
    const idsToDelete = [...selectedMsgIds];
    if (idsToDelete.length === 0 || deletingSelected) return;
    setDeletingSelected(true);
    setContextMenuMsg(null);
    setSelectedMsgIds([]);

    const idSet = new Set(idsToDelete);
    if (lightboxMedia && idSet.has(lightboxMedia.msg.id)) {
      setLightboxMenuOpen(false);
      setLightboxUiVisible(true);
      setLightboxMedia(null);
    }
    setMessageReactions((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const id of idsToDelete) {
        if (next[id]) {
          delete next[id];
          changed = true;
        }
      }
      if (changed) {
        saveStoredMessageReactions(next);
        return next;
      }
      return prev;
    });

    // Update UI immediately for snappy feedback
    for (const id of idsToDelete) {
      onDeleteMessage(peer.id, id);
    }

    try {
      await dbService.deleteMessagesBatch(token, peer.id, idsToDelete);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setDeletingSelected(false);
    }
  };

  const handleForwardToPeer = async (targetPeerId: string) => {
    if (!forwardMsg || forwardingToId || forwardLockRef.current) return;
    forwardLockRef.current = true;
    setForwardingToId(targetPeerId);
    setComposerError("");
    const clientMsgId = dbService.makeClientMessageId();
    const createdAt = Date.now();
    try {
      const targetIsPrivate = privacyIds.includes(targetPeerId) || undefined;
      let saved: Message;
      if (forwardMsg.type === "text") {
        saved = await dbService.sendTextMessage(token, targetPeerId, forwardMsg.text, {
          forwarded: true,
          isPrivate: targetIsPrivate,
          clientMsgId,
          createdAt,
        });
      } else if (forwardMsg.type === "voice" && forwardMsg.audioBase64) {
        saved = await dbService.sendVoiceMessage(
          token,
          targetPeerId,
          forwardMsg.audioBase64,
          forwardMsg.audioMimeType || "audio/webm",
          forwardMsg.durationSec || 1,
          forwardMsg.text,
          { forwarded: true, isPrivate: targetIsPrivate, clientMsgId, createdAt }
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
          isPrivate: targetIsPrivate,
          clientMsgId,
          createdAt,
        });
        setDownloadedMedia((prev) => ({ ...prev, [saved.id]: dataUrl }));
      } else if (forwardMsg.type === "file" && forwardMsg.mediaBase64) {
        saved = await dbService.sendMediaMessage(token, targetPeerId, {
          type: "file",
          mediaBase64: forwardMsg.mediaBase64,
          mediaMimeType: forwardMsg.mediaMimeType || "application/octet-stream",
          fileName: forwardMsg.fileName || t.chatRoom.documentLabel,
          fileSize: forwardMsg.fileSize || 0,
          text: forwardMsg.text,
          forwarded: true,
          isPrivate: targetIsPrivate,
          clientMsgId,
          createdAt,
        });
      } else if (forwardMsg.type === "location" && forwardMsg.location) {
        saved = await dbService.sendLocationMessage(token, targetPeerId, forwardMsg.location, {
          forwarded: true,
          isPrivate: targetIsPrivate,
          clientMsgId,
          createdAt,
        });
      } else if (forwardMsg.type === "contact" && forwardMsg.sharedContact) {
        saved = await dbService.sendContactMessage(token, targetPeerId, forwardMsg.sharedContact, {
          forwarded: true,
          isPrivate: targetIsPrivate,
          clientMsgId,
          createdAt,
        });
      } else {
        saved = await dbService.sendTextMessage(
          token,
          targetPeerId,
          forwardMsg.text || t.chatRoom.messageLabel,
          { forwarded: true, isPrivate: targetIsPrivate, clientMsgId, createdAt }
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
      forwardLockRef.current = false;
      setForwardingToId(null);
    }
  };

  const handleRowPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    msg: Message,
    selectIds?: string[]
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
        enterSelectionWithIds(selectIds && selectIds.length > 0 ? selectIds : [msg.id]);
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

    if (isSelectionMode) return;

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
    if (g.longPressFired) {
      suppressNextClickRef.current = true;
      if (suppressClickTimerRef.current) clearTimeout(suppressClickTimerRef.current);
      suppressClickTimerRef.current = setTimeout(() => {
        suppressNextClickRef.current = false;
        suppressClickTimerRef.current = null;
      }, 420);
    } else if (!isSelectionMode && g.swiping && g.dx >= 44) {
      lastSwipeAtRef.current = Date.now();
      triggerStartReply(g.msg);
    }
    pointerGestureRef.current = null;
    setSwipeState(null);
  };

  const handleBubbleTap = (e: React.MouseEvent<HTMLElement>, msg: Message) => {
    if (isSelectionMode || suppressNextClickRef.current) return;
    if (Date.now() - lastSwipeAtRef.current < 450) return;
    if (msg.type === "missed_call") return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        "button, a, input, textarea, select, [role='button'], audio, video, [data-album-tile-id]"
      )
    ) {
      return;
    }
    const selectedText =
      typeof window !== "undefined" ? window.getSelection?.()?.toString?.() || "" : "";
    if (selectedText.length > 0) return;
    setContextMenuMode("tap");
    setContextMenuMsg(msg);
  };

  const keepComposerFocused = () => {
    const el = textareaRef.current;
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
    requestAnimationFrame(() => {
      if (textareaRef.current && document.activeElement !== textareaRef.current) {
        try {
          textareaRef.current.focus({ preventScroll: true });
        } catch {
          textareaRef.current.focus();
        }
      }
      scrollToLatestMessage("smooth");
    });
  };

  const dispatchTextMessage = async (textToSend: string, keepKeyboardOpen = false) => {
    const activeReply = replyTo || undefined;
    const clientMsgId = dbService.makeClientMessageId();
    const createdAt = Date.now();
    const optimistic: Message = {
      id: clientMsgId,
      conversationId: peer.id,
      senderId: currentUser.id,
      receiverId: peer.id,
      senderName: currentUser.name,
      isGroup,
      type: "text",
      text: textToSend,
      replyTo: activeReply,
      isPrivate: isPrivacyChat || undefined,
      status: "sent",
      createdAt,
      pendingSync: true,
    };

    setComposerDraft("");
    setReplyTo(null);
    setSendMenuOpen(false);
    setComposerError("");
    onQueueMessage(optimistic);

    if (keepKeyboardOpen) {
      keepComposerFocused();
    } else {
      requestAnimationFrame(() => scrollToLatestMessage("smooth"));
    }

    setSending(true);
    try {
      const saved = await dbService.sendTextMessage(token, peer.id, textToSend, {
        replyTo: activeReply,
        isPrivate: isPrivacyChat || undefined,
        clientMsgId,
        createdAt,
      });
      onMessageSent(saved, clientMsgId);
    } catch (err) {
      if (isRecipientBlockedError(err)) {
        onDeleteMessage(peer.id, clientMsgId);
        setComposerError(err instanceof Error ? err.message : t.errors.generic);
      }
      // Transient errors kept in pendingSync queue with the SAME clientMsgId for idempotent retry
    } finally {
      setSending(false);
    }
  };

  const handleSendText = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (sendTextLockRef.current || translatingSend) return;
    const trimmed = getLiveComposerText().trim();
    if (!trimmed) return;
    sendTextLockRef.current = true;
    const wasFocused = document.activeElement === textareaRef.current || composerFocused;
    try {
      await dispatchTextMessage(trimmed, wasFocused);
    } finally {
      setTimeout(() => {
        sendTextLockRef.current = false;
      }, 320);
    }
  };

  const handleTranslateAndSendText = async (targetLang: LanguageCode) => {
    const trimmed = getLiveComposerText().trim();
    if (!trimmed || translatingSend || sendTextLockRef.current) return;
    sendTextLockRef.current = true;
    const wasFocused = document.activeElement === textareaRef.current || composerFocused;
    setTranslatingSend(true);
    setComposerError("");
    try {
      const result = await dbService.translateText(token, trimmed, targetLang);
      const translated = result.translatedText.trim() || trimmed;
      await dispatchTextMessage(translated, wasFocused);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.chatRoom.translationError);
    } finally {
      setTranslatingSend(false);
      setTimeout(() => {
        sendTextLockRef.current = false;
      }, 320);
    }
  };

  const dispatchVoiceMessage = async (
    audioBase64: string,
    audioMimeType: string,
    durationSec: number,
    captionText = ""
  ) => {
    if (actionSendLockRef.current) return;
    actionSendLockRef.current = true;
    const activeReply = replyTo || undefined;
    const clientMsgId = dbService.makeClientMessageId();
    const createdAt = Date.now();
    onQueueMessage({
      id: clientMsgId,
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
      isPrivate: isPrivacyChat || undefined,
      status: "sent",
      createdAt,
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
        {
          replyTo: activeReply,
          isPrivate: isPrivacyChat || undefined,
          clientMsgId,
          createdAt,
        }
      );
      if (captionText.trim()) {
        rememberVoiceTranscript(saved.id, captionText);
      }
      onMessageSent(saved, clientMsgId);
    } catch (err) {
      if (isRecipientBlockedError(err)) {
        onDeleteMessage(peer.id, clientMsgId);
        setComposerError(err instanceof Error ? err.message : t.errors.generic);
      }
      // Transient errors kept in pendingSync queue with the SAME clientMsgId
    } finally {
      setSending(false);
      actionSendLockRef.current = false;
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
        true,
        voiceGender,
        pendingVoice.transcript,
        currentUser.preferredLanguage || language
      );
      if (result.translatedAudioBase64) {
        const estDuration = estimateSpeechDurationSec(
          result.translatedText || "",
          pendingVoice.durationSec
        );
        await dispatchVoiceMessage(
          result.translatedAudioBase64,
          result.translatedAudioMimeType || "audio/wav",
          estDuration,
          result.translatedText || pendingVoice.transcript || ""
        );
      } else {
        throw new Error(t.chatRoom.translationError);
      }
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.chatRoom.translationError);
    } finally {
      setTranslatingSend(false);
    }
  };

  const runCompressionForBatchItem = async (
    itemId: string,
    file: File,
    kind: "image" | "video",
    quality: MediaQuality
  ) => {
    setPendingBatch((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((it) =>
          it.id === itemId
            ? { ...it, compressing: true, progressPct: 5, error: undefined }
            : it
        ),
      };
    });
    try {
      const compressed =
        kind === "image"
          ? await compressImage(file, quality)
          : await compressVideo(file, quality, (pct) => {
              setPendingBatch((prev) => {
                if (!prev) return prev;
                return {
                  ...prev,
                  items: prev.items.map((it) =>
                    it.id === itemId ? { ...it, progressPct: pct } : it
                  ),
                };
              });
            });

      setPendingBatch((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  compressing: false,
                  progressPct: 100,
                  variants: { ...it.variants, [quality]: compressed },
                }
              : it
          ),
        };
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : t.errors.generic;
      setPendingBatch((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) =>
            it.id === itemId ? { ...it, compressing: false, error: errMsg } : it
          ),
        };
      });
    }
  };

  const buildPendingItems = (
    files: File[],
    forcedKind?: "image" | "video"
  ): PendingMediaItem[] => {
    const items: PendingMediaItem[] = [];
    for (const file of files) {
      const mime = file.type || "";
      const kind: "image" | "video" | null =
        forcedKind ||
        (mime.startsWith("video/")
          ? "video"
          : mime.startsWith("image/")
            ? "image"
            : null);
      if (!kind) continue;
      items.push({
        id: `pm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        kind,
        file,
        fileName:
          file.name || `${kind}_${Date.now()}.${kind === "image" ? "jpg" : "mp4"}`,
        originalSize: file.size,
        previewObjectUrl: URL.createObjectURL(file),
        compressing: true,
        progressPct: 0,
        variants: {},
      });
    }
    return items;
  };

  const openPendingMediaPicker = (
    filesInput: File | File[],
    forcedKind?: "image" | "video",
    append = false
  ) => {
    const rawFiles = Array.isArray(filesInput) ? filesInput : [filesInput];
    const newItems = buildPendingItems(rawFiles, forcedKind).slice(0, 20);
    if (newItems.length === 0) return;

    setComposerError("");
    setTrayMode("none");

    if (append && pendingBatchRef.current) {
      const currQuality = pendingBatchRef.current.selectedQuality;
      const startLen = pendingBatchRef.current.items.length;
      const room = Math.max(0, 20 - startLen);
      const limited = newItems.slice(0, room);
      if (limited.length === 0) {
        newItems.forEach((it) => URL.revokeObjectURL(it.previewObjectUrl));
        return;
      }
      setPendingBatch((prev) =>
        prev
          ? {
              ...prev,
              items: [...prev.items, ...limited],
              activeIdx: prev.items.length,
            }
          : prev
      );
      for (const item of limited) {
        void runCompressionForBatchItem(item.id, item.file, item.kind, currQuality);
      }
      return;
    }

    if (pendingBatchRef.current) {
      pendingBatchRef.current.items.forEach((it) => {
        try {
          URL.revokeObjectURL(it.previewObjectUrl);
        } catch {
          // Ignore
        }
      });
    }

    setPendingBatch({
      items: newItems,
      activeIdx: 0,
      selectedQuality: "normal", // Default: low MB normal quality
      viewOnce: false,
      caption: "",
    });
    for (const item of newItems) {
      void runCompressionForBatchItem(item.id, item.file, item.kind, "normal");
    }
  };

  const handleClosePendingBatch = () => {
    if (pendingBatchRef.current) {
      pendingBatchRef.current.items.forEach((it) => {
        try {
          URL.revokeObjectURL(it.previewObjectUrl);
        } catch {
          // Ignore
        }
      });
    }
    setPendingBatch(null);
  };

  const handleToggleBatchHd = () => {
    const curr = pendingBatchRef.current;
    if (!curr) return;
    const nextQuality: MediaQuality = curr.selectedQuality === "hd" ? "normal" : "hd";
    setPendingBatch((prev) =>
      prev ? { ...prev, selectedQuality: nextQuality } : prev
    );
    for (const item of curr.items) {
      if (!item.variants[nextQuality]) {
        void runCompressionForBatchItem(item.id, item.file, item.kind, nextQuality);
      }
    }
  };

  const handleToggleBatchViewOnce = () => {
    setPendingBatch((prev) => {
      if (!prev) return prev;
      const next = !prev.viewOnce;
      if (next) {
        showToast(t.chatRoom.viewOnceSentHint);
      }
      return { ...prev, viewOnce: next };
    });
  };

  const handleRemoveBatchItem = (idx: number) => {
    const curr = pendingBatchRef.current;
    if (!curr) return;
    const target = curr.items[idx];
    if (target) {
      try {
        URL.revokeObjectURL(target.previewObjectUrl);
      } catch {
        // Ignore
      }
    }
    const remaining = curr.items.filter((_, i) => i !== idx);
    if (remaining.length === 0) {
      setPendingBatch(null);
      return;
    }
    const nextIdx = Math.min(curr.activeIdx, remaining.length - 1);
    setPendingBatch((prev) =>
      prev ? { ...prev, items: remaining, activeIdx: nextIdx } : prev
    );
  };

  const handleSendPendingBatch = async () => {
    const curr = pendingBatchRef.current;
    if (!curr || sending || actionSendLockRef.current) return;
    const quality = curr.selectedQuality;
    const isAnyCompressing = curr.items.some((it) => it.compressing && !it.variants[quality]);
    if (isAnyCompressing) return;

    actionSendLockRef.current = true;
    const activeReply = replyTo || undefined;
    const caption = curr.caption.trim();
    const isViewOnce = curr.viewOnce;

    setSending(true);
    setComposerError("");
    try {
      const itemsToSend = [...curr.items];
      for (let i = 0; i < itemsToSend.length; i++) {
        const item = itemsToSend[i];
        const variant =
          item.variants[quality] ||
          item.variants.normal ||
          (item.kind === "image"
            ? await compressImage(item.file, quality)
            : await compressVideo(item.file, quality));

        const outFileName =
          item.kind === "image"
            ? item.fileName.replace(/\.[^.]+$/, "") + ".jpg"
            : item.fileName;

        const saved = await dbService.sendMediaMessage(token, peer.id, {
          type: item.kind,
          mediaBase64: variant.base64,
          mediaMimeType: variant.mimeType,
          mediaQuality: quality,
          viewOnce: isViewOnce,
          fileName: outFileName,
          fileSize: variant.sizeBytes,
          text: !isViewOnce && i === 0 ? caption : "",
          replyTo: i === 0 ? activeReply : undefined,
          isPrivate: isPrivacyChat || undefined,
          clientMsgId: dbService.makeClientMessageId(),
          createdAt: Date.now() + i,
        });

        if (!isViewOnce) {
          sessionMediaCache.set(saved.id, variant.dataUrl);
          markMediaDownloadedOnDevice(saved.id);
          setDownloadedMedia((prev) => ({ ...prev, [saved.id]: variant.dataUrl }));
        }
        onMessageSent(saved);
      }

      handleClosePendingBatch();
      setReplyTo(null);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setSending(false);
      actionSendLockRef.current = false;
    }
  };

  const sendPickedFiles = async (
    files: File[],
    forcedType?: "image" | "video" | "file" | "voice"
  ) => {
    if (!files || files.length === 0 || actionSendLockRef.current) return;
    setComposerError("");

    const mediaFiles = files.filter((f) => {
      const mime = f.type || "";
      return (
        forcedType === "image" ||
        forcedType === "video" ||
        (!forcedType && (mime.startsWith("image/") || mime.startsWith("video/")))
      );
    });

    if (mediaFiles.length > 0) {
      openPendingMediaPicker(
        mediaFiles,
        forcedType === "image" || forcedType === "video" ? forcedType : undefined
      );
      return;
    }

    const file = files[0];
    const mime = file.type || "application/octet-stream";

    if (file.size > 4_800_000) {
      setComposerError(t.chatRoom.fileSizeLimitError);
      return;
    }
    actionSendLockRef.current = true;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      if (!base64) {
        actionSendLockRef.current = false;
        return;
      }
      const activeReply = replyTo || undefined;
      const clientMsgId = dbService.makeClientMessageId();
      const createdAt = Date.now();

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
            {
              replyTo: activeReply,
              isPrivate: isPrivacyChat || undefined,
              clientMsgId,
              createdAt,
            }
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
            isPrivate: isPrivacyChat || undefined,
            clientMsgId,
            createdAt,
          });
          setReplyTo(null);
          onMessageSent(saved);
        }
      } catch (err: unknown) {
        setComposerError(err instanceof Error ? err.message : t.errors.generic);
      } finally {
        setSending(false);
        actionSendLockRef.current = false;
      }
    };
    reader.onerror = () => {
      actionSendLockRef.current = false;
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
        openPendingMediaPicker([capturedFile], "image");
      },
      "image/jpeg",
      0.92
    );
  };

  const handleShareLocation = () => {
    if (actionSendLockRef.current) return;
    actionSendLockRef.current = true;
    setComposerError("");
    setTrayMode("none");
    const clientMsgId = dbService.makeClientMessageId();
    const createdAt = Date.now();
    const sendLoc = async (lat: number, lng: number, label: string) => {
      setSending(true);
      try {
        const saved = await dbService.sendLocationMessage(
          token,
          peer.id,
          {
            lat,
            lng,
            label,
          },
          {
            isPrivate: isPrivacyChat || undefined,
            clientMsgId,
            createdAt,
          }
        );
        onMessageSent(saved);
      } catch (err: unknown) {
        setComposerError(err instanceof Error ? err.message : t.errors.generic);
      } finally {
        setSending(false);
        actionSendLockRef.current = false;
      }
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void sendLoc(
            pos.coords.latitude,
            pos.coords.longitude,
            t.chatRoom.sharedLocationLabel
          );
        },
        () => {
          void sendLoc(23.8103, 90.4125, t.chatRoom.sharedLocationLabel);
        },
        { timeout: 5000 }
      );
    } else {
      void sendLoc(23.8103, 90.4125, t.chatRoom.sharedLocationLabel);
    }
  };

  const handleShareContact = async (cUser: User) => {
    if (actionSendLockRef.current) return;
    actionSendLockRef.current = true;
    setContactPickerOpen(false);
    setTrayMode("none");
    setSending(true);
    try {
      const saved = await dbService.sendContactMessage(
        token,
        peer.id,
        {
          id: cUser.id,
          name: cUser.name,
          phone: cUser.phone,
        },
        {
          isPrivate: isPrivacyChat || undefined,
          clientMsgId: dbService.makeClientMessageId(),
          createdAt: Date.now(),
        }
      );
      onMessageSent(saved);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setSending(false);
      actionSendLockRef.current = false;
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
        .map((m) => `${m.senderId === currentUser.id ? t.chatRoom.meLabel : peer.name}: ${m.text}`);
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
      // Clean up any stale recording stream before starting a fresh noise-cancelled capture
      recordingCleanupRef.current?.();
      recordingCleanupRef.current = null;

      const { stream, cleanup } = await acquireCleanVoiceRecordingStream(lowDataMode);
      recordingCleanupRef.current = cleanup;

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4;codecs=mp4a.40.2",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const mimeType =
        preferredTypes.find((mt) => MediaRecorder.isTypeSupported(mt)) || "";

      const options: MediaRecorderOptions = {};
      if (mimeType) options.mimeType = mimeType;
      // Stable Opus voice bitrate for crisp, natural speech without pumping artifacts
      options.audioBitsPerSecond = getAdaptiveVoiceBitrate(lowDataMode);

      const recorder = new MediaRecorder(stream, options);

      recordChunksRef.current = [];
      cancelRecordingRef.current = false;
      recordSecondsRef.current = 0;
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        recordingCleanupRef.current?.();
        recordingCleanupRef.current = null;
        if (recordTimerRef.current) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        let capturedTranscript = "";
        if (cancelRecordingRef.current) {
          speechCapturerRef.current?.abort();
        } else if (speechCapturerRef.current) {
          capturedTranscript = await speechCapturerRef.current.stopAndGetTranscript();
        }
        speechCapturerRef.current = null;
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
              transcript: capturedTranscript || undefined,
            });
          } else {
            await dispatchVoiceMessage(base64, cleanMime, duration, capturedTranscript);
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      // Avoid simultaneous SpeechRecognition mic contention when server speech API
      // or native Android 13+ PCM audio-source transcription is available.
      const canUseNativeAudioSource = isStandaloneNative()
        ? await supportsNativeAudioSourceTranscription()
        : false;
      speechCapturerRef.current =
        isStandaloneNative() && !canUseNativeAudioSource
          ? startLiveSpeechCapture(currentUser.preferredLanguage || language)
          : null;
      // Brief pre-roll so the hardware microphone pipeline stabilizes before the first syllable
      await new Promise((resolve) => setTimeout(resolve, 140));
      if (cancelRecordingRef.current) {
        recordingCleanupRef.current?.();
        recordingCleanupRef.current = null;
        speechCapturerRef.current?.abort();
        speechCapturerRef.current = null;
        return;
      }
      recorder.start(200);
      setRecording(true);

      recordTimerRef.current = setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      recordingCleanupRef.current?.();
      recordingCleanupRef.current = null;
      speechCapturerRef.current?.abort();
      speechCapturerRef.current = null;
      setMicError(t.chatRoom.micDenied);
    }
  };

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        cancelRecordingRef.current = true;
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
      recordingCleanupRef.current?.();
      recordingCleanupRef.current = null;
    };
  }, []);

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
  useBackHandler(groupProfileOpen, () => setGroupProfileOpen(false), 48);
  useBackHandler(peerProfileOpen, () => setPeerProfileOpen(false), 48);
  useBackHandler(Boolean(removeMemberTarget), () => setRemoveMemberTarget(null), 58);
  useBackHandler(leaveGroupConfirmOpen, () => setLeaveGroupConfirmOpen(false), 58);
  useBackHandler(deleteGroupConfirmOpen, () => setDeleteGroupConfirmOpen(false), 58);
  useBackHandler(addMembersOpen, () => setAddMembersOpen(false), 55);
  useBackHandler(
    wallpaperOpen,
    () => {
      if (pendingWallpaperChoice) {
        if (pendingWallpaperChoice.kind === "gallery_file") {
          try {
            URL.revokeObjectURL(pendingWallpaperChoice.previewUrl);
          } catch {
            // Ignore
          }
        }
        setPendingWallpaperChoice(null);
      } else {
        setWallpaperOpen(false);
      }
    },
    50
  );
  useBackHandler(clearConfirmOpen, () => setClearConfirmOpen(false), 50);
  useBackHandler(
    privacyChatModalOpen,
    () => setPrivacyChatModalOpen(false),
    50
  );
  useBackHandler(reportConfirmOpen, () => setReportConfirmOpen(false), 50);
  useBackHandler(blockConfirmOpen, () => setBlockConfirmOpen(false), 50);
  useBackHandler(
    deleteContactConfirmOpen,
    () => setDeleteContactConfirmOpen(false),
    50
  );
  useBackHandler(contactPickerOpen, () => setContactPickerOpen(false), 50);
  useBackHandler(Boolean(contextMenuMsg), () => setContextMenuMsg(null), 50);
  useBackHandler(isSelectionMode, () => setSelectedMsgIds([]), 55);
  useBackHandler(Boolean(forwardMsg), () => setForwardMsg(null), 50);
  useBackHandler(cameraModalOpen, () => setCameraModalOpen(false), 60);
  useBackHandler(Boolean(pendingBatch), handleClosePendingBatch, 60);
  useBackHandler(Boolean(viewOnceViewer), handleCloseViewOnceViewer, 65);
  useBackHandler(
    Boolean(lightboxMedia),
    () => {
      setLightboxMenuOpen(false);
      setLightboxUiVisible(true);
      setLightboxMedia(null);
    },
    65
  );

  const handleTranslateText = async (msg: Message) => {
    if (!outboundTranslateEnabled) return;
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

  const handleTranslateVoice = async (msg: Message) => {
    if (!outboundTranslateEnabled) return;
    const existing = voiceTranslations[msg.id];
    if (
      existing &&
      (existing.result?.translatedAudioBase64 || existing.result?.translatedText) &&
      existing.targetLanguage === translateTarget &&
      existing.voiceGender === voiceGender
    ) {
      playTranslatedVoiceOutput(
        `voice_tr_${msg.id}`,
        existing.result,
        translateTarget,
        voiceGender
      );
      return;
    }

    if (!msg.audioBase64 && !msg.audioUrl && !msg.text) return;

    setVoiceTranslations((prev) => ({
      ...prev,
      [msg.id]: {
        loading: true,
        visible: true,
        targetLanguage: translateTarget,
        voiceGender,
      },
    }));

    try {
      const fallbackTranscript =
        existing?.result?.transcript?.trim() ||
        msg.text?.trim() ||
        getRememberedVoiceTranscript(msg.id) ||
        "";
      let audioBase64 = msg.audioBase64 || "";
      if (!audioBase64 && msg.audioUrl) {
        try {
          audioBase64 = await dbService.fetchVoiceAudioBase64(msg.audioUrl);
        } catch {
          try {
            await new Promise((r) => setTimeout(r, 350));
            audioBase64 = await dbService.fetchVoiceAudioBase64(msg.audioUrl);
          } catch {
            if (!fallbackTranscript) {
              throw new Error(t.chatRoom.translationError);
            }
          }
        }
      }
      if (!audioBase64 && !fallbackTranscript) {
        throw new Error(t.chatRoom.translationError);
      }
      const spokenHint =
        msg.senderId === currentUser.id
          ? currentUser.preferredLanguage || language
          : peer.preferredLanguage || language;
      const result = await dbService.translateVoice(
        token,
        audioBase64,
        msg.audioMimeType || "audio/webm",
        translateTarget,
        true,
        voiceGender,
        fallbackTranscript,
        spokenHint
      );
      if (!result.translatedAudioBase64 && !result.translatedText?.trim()) {
        throw new Error(t.chatRoom.translationError);
      }
      if (result.transcript) {
        rememberVoiceTranscript(msg.id, result.transcript);
      }
      setVoiceTranslations((prev) => ({
        ...prev,
        [msg.id]: {
          loading: false,
          visible: true,
          result,
          targetLanguage: translateTarget,
          voiceGender,
        },
      }));
      playTranslatedVoiceOutput(
        `voice_tr_${msg.id}`,
        result,
        translateTarget,
        voiceGender
      );
    } catch (err: unknown) {
      setVoiceTranslations((prev) => ({
        ...prev,
        [msg.id]: {
          loading: false,
          visible: true,
          targetLanguage: translateTarget,
          voiceGender,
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

  const setPrivacyChatEnabled = async (enable: boolean) => {
    setMenuActionLoading(true);
    const nextPrivacy = enable
      ? Array.from(new Set([...privacyIds, peer.id]))
      : privacyIds.filter((id) => id !== peer.id);
    const existingTimer = autoDeleteTimers[peer.id];
    const defaultPrivacyTimer: AutoDeleteDuration =
      existingTimer === "24h" || existingTimer === "7d" ? existingTimer : "on_exit";
    const nextTimers: Record<string, AutoDeleteDuration> = {
      ...autoDeleteTimers,
      [peer.id]: enable ? defaultPrivacyTimer : "off",
    };
    try {
      if (!enable && isPrivacyChat && autoDeleteMode === "on_exit") {
        const privateIds = collectPrivateMessageIds(messages);
        if (privateIds.length > 0) {
          privacySessionReceivedIdsRef.current.clear();
          scrubPrivateLocalCaches(privateIds);
          onClearPrivateMessages(peer.id, privateIds);
          dbService.clearPrivateMessages(token, peer.id, privateIds).catch(() => {});
        }
      }
      const updated = await authService.updatePreferences(token, {
        privacyConversationIds: nextPrivacy,
        autoDeleteTimers: nextTimers,
      });
      onUserUpdated(updated);
      if (!enable) {
        setPrivacyChatModalOpen(false);
      }
    } catch {
      // Ignore offline errors safely
    } finally {
      setMenuActionLoading(false);
    }
  };

  const handleOpenPrivacyChatModal = () => {
    setMenuOpen(false);
    setPrivacyChatModalOpen(true);
    if (!isPrivacyChat) {
      void setPrivacyChatEnabled(true);
    }
  };

  const togglePinConversation = async () => {
    setMenuOpen(false);
    const nextPinned = isPinned
      ? pinnedIds.filter((id) => id !== peer.id)
      : [peer.id, ...pinnedIds.filter((id) => id !== peer.id)];
    try {
      const updated = await authService.updatePreferences(token, {
        pinnedConversationIds: nextPinned,
      });
      onUserUpdated(updated);
    } catch {
      // Ignore
    }
  };

  const handleSetAutoDelete = async (duration: AutoDeleteDuration) => {
    setMenuActionLoading(true);
    try {
      const nextPrivacy = Array.from(new Set([...privacyIds, peer.id]));
      const nextTimers: Record<string, AutoDeleteDuration> = {
        ...autoDeleteTimers,
        [peer.id]: duration,
      };
      const updated = await authService.updatePreferences(token, {
        privacyConversationIds: nextPrivacy,
        autoDeleteTimers: nextTimers,
      });
      onUserUpdated(updated);
      setAutoDeleteNow(Date.now());
      if (duration === "24h" || duration === "7d") {
        await dbService.purgeAutoDeletedMessages(token, peer.id, duration);
      }
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setMenuActionLoading(false);
    }
  };

  const handleConfirmReport = async () => {
    setMenuActionLoading(true);
    try {
      await dbService.reportUser(token, peer.id, "chat_3dot_report");
      setReportConfirmOpen(false);
      showToast(t.chatRoom.reportSuccessToast);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setMenuActionLoading(false);
    }
  };

  const handleConfirmToggleBlock = async () => {
    setMenuActionLoading(true);
    try {
      if (isBlockedPeer) {
        await dbService.unblockUser(token, peer.id);
        setIsBlockedPeer(false);
        showToast(t.chatRoom.unblockedNoticeToast);
      } else {
        await dbService.blockUser(token, peer.id);
        setIsBlockedPeer(true);
        showToast(t.chatRoom.blockedNoticeToast);
      }
      setBlockConfirmOpen(false);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setMenuActionLoading(false);
    }
  };

  const handleConfirmDeleteContact = async () => {
    const targetId = peer.id;
    setMenuActionLoading(true);
    try {
      const deleteTask = dbService.deleteContact(token, targetId);
      setDeleteContactConfirmOpen(false);
      onContactDeleted?.(targetId);
      await deleteTask;
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setMenuActionLoading(false);
    }
  };

  const clearPendingWallpaperChoice = () => {
    setPendingWallpaperChoice((prev) => {
      if (prev?.kind === "gallery_file") {
        try {
          URL.revokeObjectURL(prev.previewUrl);
        } catch {
          // Ignore
        }
      }
      return null;
    });
  };

  const handleSelectWallpaperOption = (
    bg: ChatBackgroundId,
    extraName?: string
  ) => {
    setWallpaperError("");
    clearPendingWallpaperChoice();
    setPendingWallpaperChoice({ kind: "preset", bg, extraName });
  };

  const handlePickChatGalleryWallpaper = (file?: File) => {
    if (!file) return;
    setWallpaperError("");
    if (
      !file.type.startsWith("image/") &&
      !/\.(png|jpe?g|webp|gif|bmp|avif|heic)$/i.test(file.name)
    ) {
      setWallpaperError(t.profilePage.sections.customWallpaperError);
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setWallpaperError(t.profilePage.sections.customWallpaperError);
      return;
    }
    clearPendingWallpaperChoice();
    const previewUrl = URL.createObjectURL(file);
    setPendingWallpaperChoice({ kind: "gallery_file", file, previewUrl });
  };

  const handleApplyWallpaperWithScope = async (scope: "this_chat" | "all_chats") => {
    if (!pendingWallpaperChoice || applyingWallpaper) return;
    setApplyingWallpaper(true);
    setWallpaperError("");
    try {
      const existingByPeer = currentUser.preferences?.chatBackgroundByPeer || {};
      const existingNamesByPeer = currentUser.preferences?.customWallpaperNameByPeer || {};

      if (pendingWallpaperChoice.kind === "gallery_file") {
        if (scope === "this_chat") {
          const saved = await saveCustomWallpaper(pendingWallpaperChoice.file, peer.id);
          setPeerCustomWallpaperUrl(saved.url);
          setPeerCustomWallpaperName(saved.fileName);
          const updated = await authService.updatePreferences(token, {
            chatBackgroundByPeer: {
              ...existingByPeer,
              [peer.id]: "custom",
            },
            customWallpaperNameByPeer: {
              ...existingNamesByPeer,
              [peer.id]: saved.fileName,
            },
          });
          onUserUpdated(updated);
        } else {
          const saved = await saveCustomWallpaper(pendingWallpaperChoice.file);
          setCustomWallpaperUrl(saved.url);
          setCustomWallpaperName(saved.fileName);
          void clearAllPeerCustomWallpapers();
          const updated = await authService.updatePreferences(token, {
            chatBackground: "custom",
            customWallpaperName: saved.fileName,
            chatBackgroundByPeer: {},
            customWallpaperNameByPeer: {},
          });
          onUserUpdated(updated);
        }
      } else {
        const { bg, extraName } = pendingWallpaperChoice;
        if (scope === "this_chat") {
          const nextNamesByPeer = { ...existingNamesByPeer };
          if (bg === "custom" && extraName) {
            nextNamesByPeer[peer.id] = extraName;
          } else {
            delete nextNamesByPeer[peer.id];
          }
          const updated = await authService.updatePreferences(token, {
            chatBackgroundByPeer: {
              ...existingByPeer,
              [peer.id]: bg,
            },
            customWallpaperNameByPeer: nextNamesByPeer,
          });
          onUserUpdated(updated);
        } else {
          void clearAllPeerCustomWallpapers();
          const updated = await authService.updatePreferences(token, {
            chatBackground: bg,
            ...(extraName ? { customWallpaperName: extraName } : {}),
            chatBackgroundByPeer: {},
            customWallpaperNameByPeer: {},
          });
          onUserUpdated(updated);
        }
      }

      clearPendingWallpaperChoice();
      setWallpaperOpen(false);
    } catch {
      setWallpaperError(t.profilePage.sections.customWallpaperError);
    } finally {
      setApplyingWallpaper(false);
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

  const loadGroupDetails = async () => {
    if (!isGroup) return;
    setGroupDetailsLoading(true);
    try {
      const details = await dbService.getGroupDetails(token, peer.id);
      if (details) {
        setGroupDetails(details);
        if (details.avatar) {
          setGroupAvatar(details.avatar);
        }
      }
    } catch {
      // Ignore
    } finally {
      setGroupDetailsLoading(false);
    }
  };

  const openGroupProfile = () => {
    if (!isGroup) return;
    setMenuOpen(false);
    setGroupProfileOpen(true);
    void loadGroupDetails();
  };

  const handleUpdateGroupPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !isGroup) return;
    setGroupActionLoading(true);
    try {
      const compressed = await compressGroupPhotoFile(file);
      await dbService.updateGroupPhoto(token, peer.id, compressed);
      setGroupAvatar(compressed);
      setGroupDetails((prev) => (prev ? { ...prev, avatar: compressed } : prev));
      showToast(t.chatRoom.groupPhotoUpdated);
    } catch {
      setComposerError(t.profilePage.sections.customWallpaperError);
    } finally {
      setGroupActionLoading(false);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!removeMemberTarget || !isGroup || groupActionLoading) return;
    setGroupActionLoading(true);
    try {
      const res = await dbService.removeGroupMember(
        token,
        peer.id,
        removeMemberTarget.id
      );
      if (res.message) onMessageSent(res.message);
      if (res.group) {
        setGroupDetails(res.group);
      } else {
        await loadGroupDetails();
      }
      setRemoveMemberTarget(null);
      showToast(t.chatRoom.groupMemberRemovedToast);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setGroupActionLoading(false);
    }
  };

  const handleConfirmLeaveGroup = async () => {
    if (!isGroup || groupActionLoading) return;
    setGroupActionLoading(true);
    try {
      await dbService.leaveGroup(token, peer.id);
      setLeaveGroupConfirmOpen(false);
      setGroupProfileOpen(false);
      onContactDeleted?.(peer.id);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setGroupActionLoading(false);
    }
  };

  const handleConfirmDeleteGroup = async () => {
    if (!isGroup || groupActionLoading) return;
    setGroupActionLoading(true);
    try {
      await dbService.deleteGroup(token, peer.id);
      setDeleteGroupConfirmOpen(false);
      setGroupProfileOpen(false);
      onContactDeleted?.(peer.id);
    } catch (err: unknown) {
      setComposerError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setGroupActionLoading(false);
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
        if (groupProfileOpen) {
          void loadGroupDetails();
        }
      } else {
        const gName =
          newGroupNameDraft.trim() ||
          `${(currentUser.name || "SUR").split(" ")[0]} & ${(peer.name || "Friend").split(" ")[0]}`;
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

  // Media viewer collections (strictly excludes View Once media)
  const albumMessages = useMemo(
    () =>
      visibleMessages.filter(
        (m) =>
          (m.type === "image" || m.type === "video") &&
          !m.viewOnce &&
          !m.mediaExpired &&
          !expiredMediaIds[m.id] &&
          Boolean(downloadedMedia[m.id] || m.mediaBase64 || m.mediaUrl || m.hasMedia)
      ),
    [visibleMessages, downloadedMedia, expiredMediaIds]
  );
  const voiceMessages = useMemo(
    () => visibleMessages.filter((m) => m.type === "voice" && m.audioBase64),
    [visibleMessages]
  );
  const fileMessages = useMemo(
    () => visibleMessages.filter((m) => m.type === "file" && m.mediaBase64),
    [visibleMessages]
  );
  const linkItems = useMemo(() => {
    const items: Array<{ id: string; url: string; createdAt: number }> = [];
    const regex = /https?:\/\/[^\s]+/gi;
    for (const m of visibleMessages) {
      if (!m.text) continue;
      const matches = m.text.match(regex);
      if (matches) {
        for (const url of matches) {
          items.push({ id: `${m.id}_${url}`, url, createdAt: m.createdAt });
        }
      }
    }
    return items;
  }, [visibleMessages]);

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

  const peerBgOverride = currentUser.preferences?.chatBackgroundByPeer?.[peer.id];
  const effectiveChatBackground: ChatBackgroundId = peerBgOverride || chatBackground;
  const effectiveCustomWallpaperUrl =
    peerBgOverride === "custom"
      ? peerCustomWallpaperUrl || customWallpaperUrl
      : customWallpaperUrl;
  const effectiveCustomWallpaperName =
    peerBgOverride === "custom"
      ? currentUser.preferences?.customWallpaperNameByPeer?.[peer.id] ||
        peerCustomWallpaperName ||
        customWallpaperName
      : currentUser.preferences?.customWallpaperName || customWallpaperName;
  const wallpaper = getWallpaperDisplayStyle(
    effectiveChatBackground,
    effectiveCustomWallpaperUrl
  );
  const fontClass = CHAT_FONT_CLASSES[chatFontSize] || CHAT_FONT_CLASSES.medium;

  const autoDeleteLabelText =
    autoDeleteMode === "on_exit"
      ? t.chatRoom.autoDeleteOnExitShort
      : autoDeleteMode === "24h"
        ? t.chatRoom.autoDelete24h
        : autoDeleteMode === "7d"
          ? t.chatRoom.autoDelete7d
          : t.chatRoom.autoDeleteOff;

  const peerLastSeenVisible = isGroup || canViewLastSeen(peer, currentUser.id);
  const peerOnlineVisible = !isGroup && isTargetOnlineVisible(peer, currentUser.id, false);
  const peerVisibleAvatar = getVisibleAvatar(peer, currentUser.id, isGroup);

  const myLastSeenAudience =
    currentUser.lastSeenVisibility ||
    currentUser.preferences?.lastSeenVisibility ||
    "everyone";
  const myLastSeenVisibleToPeer =
    isGroup ||
    myLastSeenAudience === "everyone" ||
    (myLastSeenAudience === "contacts" &&
      (canViewLastSeen(currentUser, peer.id) ||
        contacts.some((c) => !c.isGroup && c.user.id === peer.id)));
  const myReadReceiptsEnabled = currentUser.preferences?.readReceiptsEnabled !== false;
  const canShareVoicePlayedReceipt =
    isGroup || (myLastSeenVisibleToPeer && myReadReceiptsEnabled);
  const canViewPeerVoicePlayedReceipt =
    isGroup || (peerLastSeenVisible && myLastSeenVisibleToPeer && myReadReceiptsEnabled);

  const markVoiceMessageListened = (msg: Message) => {
    if (msg.senderId === currentUser.id) return;
    setLocalVoicePlayedIds((prev) => {
      if (prev[msg.id]) return prev;
      const next = { ...prev, [msg.id]: true };
      saveStoredVoicePlayed(next);
      return next;
    });
    if (
      canShareVoicePlayedReceipt &&
      !msg.viewOnceViewed &&
      !audioPlayedReportedRef.current[msg.id]
    ) {
      audioPlayedReportedRef.current[msg.id] = true;
      void dbService.markVoicePlayed(token, peer.id, msg.id);
    }
  };

  const statusText = isGroup
    ? (() => {
        const safeStatus = typeof peer.status === "string" ? peer.status : "";
        const m = safeStatus.trim().match(/^(\d+)\s+members$/i);
        return m ? `${m[1]} ${t.chats.membersCountLabel}` : safeStatus;
      })()
    : !peerLastSeenVisible
      ? ""
      : peer.online
        ? t.chats.online
        : formatLastSeen(peer.lastSeenAt, locale, t.chatRoom.lastSeenPrefix, t.chats.offline);

  return (
    <div
      className={`relative flex flex-col h-full transition-colors duration-200 ${
        isPrivacyChat ? "bg-[#181C24] text-slate-100 select-none" : wallpaper.extraClass
      }`}
      style={isPrivacyChat ? undefined : wallpaper.style}
    >
      {!isPrivacyChat && wallpaper.hasCustomPhoto && (
        <div
          className="pointer-events-none absolute inset-0 bg-slate-950/15 z-0"
          aria-hidden="true"
        />
      )}
      {/* Header: SUR Blue or Soft Dark Charcoal in Privacy Chat */}
      <header
        className={`relative z-30 text-white shrink-0 pt-safe shadow-xs transition-colors ${
          isPrivacyChat
            ? "bg-[#11151C] border-b border-slate-800/80"
            : "bg-[#167BE0]"
        }`}
      >
        {isSelectionMode ? (
          <div className="h-[58px] px-2.5 sm:px-4 flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedMsgIds([])}
                aria-label={t.profilePage.sections.cancelLabel}
                className="h-10 px-2.5 rounded-full hover:bg-white/15 active:scale-95 inline-flex items-center gap-1.5 text-sm font-semibold transition-all shrink-0"
              >
                <X className="w-5 h-5" />
                <span>{t.profilePage.sections.cancelLabel}</span>
              </button>
              <span className="font-display font-bold text-[16px] tabular-nums shrink-0">
                {selectedMsgIds.length}
              </span>
              <button
                type="button"
                disabled={deletingSelected}
                onClick={() => void handleDeleteSelectedMessages()}
                aria-label={t.chatRoom.actionDelete}
                className="ms-1 h-9 px-3 rounded-full bg-rose-500/90 hover:bg-rose-600 disabled:opacity-60 active:scale-95 text-white text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs transition-all shrink-0"
              >
                {deletingSelected ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>{t.chatRoom.actionDelete}</span>
              </button>
            </div>

            <div className="flex items-center shrink-0">
              {selectedMsgIds.length === 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const onlyId = selectedMsgIds[0];
                    const found = messages.find((m) => m.id === onlyId);
                    if (found) {
                      setContextMenuMode("menu");
                      setContextMenuMsg(found);
                    }
                  }}
                  aria-label={t.chatRoom.moreOptionsAria}
                  className="w-10 h-10 rounded-full hover:bg-white/15 active:scale-95 text-white flex items-center justify-center transition-all"
                >
                  <MoreVertical className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        ) : (
        <div className="h-[58px] px-2.5 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            aria-label={t.profilePage.sections.backLabel}
            className="h-10 w-9 flex items-center justify-center rounded-full hover:bg-white/15 active:scale-95 transition-all shrink-0"
          >
            <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
          </button>

          {isGroup ? (
            <button
              type="button"
              onClick={openGroupProfile}
              aria-label={t.chatRoom.groupInfoTitle}
              className="flex items-center gap-2.5 min-w-0 text-start rounded-xl py-1 pe-2 hover:bg-white/10 active:bg-white/15 transition-colors"
            >
              {groupAvatar ? (
                <div className="w-10 h-10 rounded-full overflow-hidden bg-white/20 shrink-0 border-[1.5px] border-white">
                  <img
                    src={groupAvatar}
                    alt={peer.name}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-full bg-white/20 text-white flex items-center justify-center shrink-0 border-[1.5px] border-white">
                  <Users className="w-5 h-5" />
                </div>
              )}

              <div className="min-w-0 flex flex-col justify-center">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="font-display font-bold text-[15.5px] leading-[1.2] text-white truncate">
                    {peer.name}
                  </h2>
                  {isPinned && (
                    <Pin className="w-3.5 h-3.5 text-sky-200 shrink-0" aria-label={t.chatRoom.menuPin} />
                  )}
                  {isPrivacyChat && (
                    <Lock className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-label={t.chatRoom.menuPrivacyChat} />
                  )}
                  {isMuted && (
                    <BellOff
                      className={`w-3.5 h-3.5 shrink-0 ${isPrivacyChat ? "text-slate-300" : "text-blue-200"}`}
                      aria-label={t.chatRoom.mutedNotice}
                    />
                  )}
                </div>
                <p
                  className={`text-[11.5px] leading-[1.2] mt-0.5 truncate flex items-center gap-1.5 ${
                    isPrivacyChat ? "text-slate-300" : "text-blue-100"
                  }`}
                >
                  <span className="truncate">
                    {groupDetails
                      ? `${groupDetails.memberIds.length} ${t.chats.membersCountLabel}`
                      : statusText}
                  </span>
                </p>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setShowPeerPhone(false);
                setPeerProfileOpen(true);
              }}
              aria-label={t.chatRoom.contactInfoTitle}
              className="flex items-center gap-2.5 min-w-0 text-start rounded-xl py-1 pe-2 hover:bg-white/10 active:bg-white/15 transition-colors"
            >
              <Avatar
                name={peer.name}
                src={peerVisibleAvatar}
                size="sm"
                borderClassName="ring-[1.5px] ring-white"
              />

              <div className="min-w-0 flex flex-col justify-center">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="font-display font-bold text-[15.5px] leading-[1.2] text-white truncate">
                    {peer.name}
                  </h2>
                  {isPinned && (
                    <Pin className="w-3.5 h-3.5 text-sky-200 shrink-0" aria-label={t.chatRoom.menuPin} />
                  )}
                  {isPrivacyChat && (
                    <Lock className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-label={t.chatRoom.menuPrivacyChat} />
                  )}
                  {isMuted && (
                    <BellOff
                      className={`w-3.5 h-3.5 shrink-0 ${isPrivacyChat ? "text-slate-300" : "text-blue-200"}`}
                      aria-label={t.chatRoom.mutedNotice}
                    />
                  )}
                </div>
                {statusText && (
                  <p
                    className={`text-[11.5px] leading-[1.2] mt-0.5 truncate flex items-center gap-1.5 ${
                      isPrivacyChat ? "text-slate-300" : "text-blue-100"
                    }`}
                  >
                    {peerOnlineVisible && (
                      <span className="w-2 h-2 rounded-full bg-[#2EE660] shrink-0" />
                    )}
                    <span className="truncate">{statusText}</span>
                  </p>
                )}
              </div>
            </button>
          )}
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
            aria-label={t.chatRoom.moreOptionsAria}
            aria-expanded={menuOpen}
            className="w-9 h-10 rounded-full hover:bg-white/15 active:scale-95 text-white flex items-center justify-center transition-all"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
        </div>
        )}

        {/* 3-Dot Dropdown Menu */}
        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              className={`absolute end-3 top-[58px] z-40 w-64 max-h-[calc(100vh-80px)] overflow-y-auto sur-scroll rounded-2xl shadow-xl border py-1.5 ${
                isPrivacyChat
                  ? "bg-[#202632] text-slate-100 border-slate-700/90"
                  : "bg-white text-slate-900 border-slate-200/80"
              }`}
            >
              {isGroup && (
                <button
                  type="button"
                  onClick={openGroupProfile}
                  className={`w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${
                    isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"
                  }`}
                >
                  <Users className={`w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}`} />
                  <span>{t.chatRoom.groupInfoTitle}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSearchOpen(true);
                }}
                className={`w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${
                  isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"
                }`}
              >
                <Search className={`w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}`} />
                <span>{t.chatRoom.menuSearch}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setMediaTab("album");
                  setMediaModalOpen(true);
                }}
                className={`w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${
                  isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"
                }`}
              >
                <Images className={`w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}`} />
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
                className={`w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${
                  isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"
                }`}
              >
                <UserPlus className={`w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}`} />
                <span>{t.chatRoom.menuAddMembers}</span>
              </button>

              <button
                type="button"
                onClick={togglePinConversation}
                className={`w-full px-4 py-2.5 text-sm font-medium flex items-center justify-between gap-3 text-start ${
                  isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Pin className={`w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}`} />
                  <span>{isPinned ? t.chatRoom.menuUnpin : t.chatRoom.menuPin}</span>
                </span>
                {isPinned && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      isPrivacyChat ? "bg-sky-500/20 text-sky-300" : "bg-blue-50 text-[#167BE0]"
                    }`}
                  >
                    {t.profilePage.sections.onBadge}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={toggleMuteConversation}
                className={`w-full px-4 py-2.5 text-sm font-medium flex items-center justify-between gap-3 text-start ${
                  isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-3">
                  {isMuted ? (
                    <Bell className={`w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}`} />
                  ) : (
                    <BellOff className={`w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}`} />
                  )}
                  <span>{isMuted ? t.chatRoom.menuUnmute : t.chatRoom.menuMute}</span>
                </span>
                {isMuted && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      isPrivacyChat ? "bg-sky-500/20 text-sky-300" : "bg-blue-50 text-[#167BE0]"
                    }`}
                  >
                    {t.profilePage.sections.onBadge}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setWallpaperOpen(true);
                }}
                className={`w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${
                  isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"
                }`}
              >
                <Palette className={`w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}`} />
                <span>{t.chatRoom.menuWallpaper}</span>
              </button>

              <button
                type="button"
                onClick={handleOpenPrivacyChatModal}
                className={`w-full px-4 py-2.5 text-sm font-medium flex items-center justify-between gap-2 text-start ${
                  isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <ShieldCheck className={`w-4 h-4 shrink-0 ${isPrivacyChat ? "text-emerald-400" : "text-[#167BE0]"}`} />
                  <span className="truncate">{t.chatRoom.menuPrivacyChat}</span>
                </span>
                {isPrivacyChat && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 shrink-0">
                    {autoDeleteMode !== "off"
                      ? `${t.profilePage.sections.onBadge} · ${autoDeleteLabelText}`
                      : t.profilePage.sections.onBadge}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setClearConfirmOpen(true);
                }}
                className={`w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${
                  isPrivacyChat
                    ? "text-rose-400 hover:bg-rose-950/40"
                    : "text-rose-600 hover:bg-rose-50"
                }`}
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.chatRoom.menuClearHistory}</span>
              </button>

              {/* Bottom Moderation & Contact Section: Report -> Block -> Delete Contact */}
              <div
                className={`my-1 border-t ${
                  isPrivacyChat ? "border-slate-700/80" : "border-slate-100"
                }`}
              />

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setReportConfirmOpen(true);
                }}
                className={`w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${
                  isPrivacyChat
                    ? "text-amber-300 hover:bg-slate-700/50"
                    : "text-amber-700 hover:bg-amber-50/70"
                }`}
              >
                <Flag className="w-4 h-4" />
                <span>{t.chatRoom.menuReport}</span>
              </button>

              {!isGroup && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setBlockConfirmOpen(true);
                    }}
                    className={`w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${
                      isPrivacyChat
                        ? "text-rose-400 hover:bg-rose-950/40"
                        : "text-rose-600 hover:bg-rose-50"
                    }`}
                  >
                    <Ban className="w-4 h-4" />
                    <span>
                      {isBlockedPeer ? t.chatRoom.menuUnblock : t.chatRoom.menuBlock}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setDeleteContactConfirmOpen(true);
                    }}
                    className={`w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${
                      isPrivacyChat
                        ? "text-rose-400 hover:bg-rose-950/40"
                        : "text-rose-600 hover:bg-rose-50"
                    }`}
                  >
                    <UserMinus className="w-4 h-4" />
                    <span>{t.chatRoom.menuDeleteContact}</span>
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </header>

      {/* Inline Search Bar (when Search selected from 3-dot menu) */}
      {searchOpen && (
        <div
          className={`z-20 border-b px-3 py-2 flex items-center gap-2 shrink-0 ${
            isPrivacyChat
              ? "bg-[#1D222D] border-slate-800 text-slate-100"
              : "bg-white border-slate-200 text-slate-900"
          }`}
        >
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.chatRoom.searchMessagesPlaceholder}
            autoFocus
            className={`flex-1 min-w-0 bg-transparent text-sm placeholder:text-slate-400 focus:outline-none ${
              isPrivacyChat ? "text-slate-100" : "text-slate-900"
            }`}
          />
          {searchQuery.trim() && (
            <span
              className={`text-xs tabular-nums shrink-0 ${
                isPrivacyChat ? "text-slate-300" : "text-slate-500"
              }`}
            >
              {searchMatches.length > 0
                ? `${searchMatchIdx + 1}/${searchMatches.length}`
                : t.chatRoom.noSearchMatches}
            </span>
          )}
          <button
            type="button"
            onClick={() => jumpToSearchMatch(-1)}
            disabled={searchMatches.length === 0}
            className={`p-1 rounded-lg disabled:opacity-40 ${
              isPrivacyChat
                ? "hover:bg-slate-700/60 text-slate-300"
                : "hover:bg-slate-100 text-slate-600"
            }`}
            aria-label={t.chatRoom.previousMatchAria}
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => jumpToSearchMatch(1)}
            disabled={searchMatches.length === 0}
            className={`p-1 rounded-lg disabled:opacity-40 ${
              isPrivacyChat
                ? "hover:bg-slate-700/60 text-slate-300"
                : "hover:bg-slate-100 text-slate-600"
            }`}
            aria-label={t.chatRoom.nextMatchAria}
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery("");
            }}
            className={`p-1 rounded-lg ${
              isPrivacyChat
                ? "hover:bg-slate-700/60 text-slate-300"
                : "hover:bg-slate-100 text-slate-500"
            }`}
            aria-label={t.chatRoom.closeSearchAria}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Privacy Chat Active Banner (shows Auto-Delete timer if configured & opens Privacy Chat settings on tap) */}
      {isPrivacyChat && (
        <button
          type="button"
          onClick={() => setPrivacyChatModalOpen(true)}
          className="relative z-20 w-full bg-[#202632]/95 hover:bg-[#252C3A] border-b border-slate-700/80 px-3 py-1.5 flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-emerald-300 shrink-0 transition-colors"
        >
          <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{t.chatRoom.privacyChatBanner}</span>
          {autoDeleteMode !== "off" && (
            <span className="inline-flex items-center gap-1 text-sky-300">
              <span>·</span>
              <Clock className="w-3 h-3 shrink-0" />
              <span>{autoDeleteLabelText}</span>
            </span>
          )}
        </button>
      )}

      {/* Blocked Contact Banner */}
      {isBlockedPeer && !isGroup && (
        <div
          className={`relative z-20 border-b px-3 py-1.5 flex items-center justify-center gap-2 text-[11.5px] font-medium shrink-0 ${
            isPrivacyChat
              ? "bg-rose-950/60 border-rose-800/70 text-rose-200"
              : "bg-rose-50/95 border-rose-200 text-rose-700"
          }`}
        >
          <Ban className="w-3.5 h-3.5 shrink-0" />
          <span>{t.chatRoom.blockedBanner}</span>
        </div>
      )}

      {/* Scrollable Messages Area */}
      <div
        ref={messagesScrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const prevHeight = prevScrollViewportHeightRef.current;
          const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          if (prevHeight === 0 || el.clientHeight === prevHeight || distanceFromBottom <= 100) {
            pinnedToBottomRef.current = distanceFromBottom <= 120;
          }
          prevScrollViewportHeightRef.current = el.clientHeight;
          if (el.scrollTop < 120 && renderedMessages.length < visibleMessages.length) {
            setMessageRenderCount((prev) => Math.min(visibleMessages.length, prev + 40));
          }
        }}
        className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden sur-scroll px-3 sm:px-5 pt-4 pb-2"
      >
        {displayEntries.map((entry, entryIdx) => {
          const prevEntry = entryIdx > 0 ? displayEntries[entryIdx - 1] : undefined;
          const nextEntry =
            entryIdx < displayEntries.length - 1 ? displayEntries[entryIdx + 1] : undefined;

          const getEntryMsg = (item?: ChatDisplayEntry): Message | undefined =>
            !item ? undefined : item.kind === "album" ? item.msgs[0] : item.msg;

          const hasEntryReactions = (item?: ChatDisplayEntry): boolean => {
            const target = getEntryMsg(item);
            if (!target) return false;
            const combined = {
              ...(target.reactions || {}),
              ...(messageReactions[target.id] || {}),
            };
            return Object.values(combined).some(Boolean);
          };

          const canGroupTextPair = (
            first?: ChatDisplayEntry,
            second?: ChatDisplayEntry
          ): boolean => {
            if (!first || !second) return false;
            if (first.kind !== "single" || second.kind !== "single") return false;
            if (first.msg.type !== "text" || second.msg.type !== "text") return false;
            if (first.msg.senderId !== second.msg.senderId) return false;
            if (Boolean(first.msg.isPrivate) !== Boolean(second.msg.isPrivate)) return false;
            if (second.msg.replyTo || second.msg.forwarded) return false;
            if (
              !isSameDay(
                new Date(first.msg.createdAt),
                new Date(second.msg.createdAt)
              )
            ) {
              return false;
            }
            return Math.abs(second.msg.createdAt - first.msg.createdAt) <= 5 * 60_000;
          };

          const isSameSenderWindow = (
            first?: ChatDisplayEntry,
            second?: ChatDisplayEntry
          ): boolean => {
            const a = getEntryMsg(first);
            const b = getEntryMsg(second);
            if (!a || !b) return false;
            if (a.type === "missed_call" || b.type === "missed_call") return false;
            if (a.senderId !== b.senderId) return false;
            if (!isSameDay(new Date(a.createdAt), new Date(b.createdAt))) return false;
            return Math.abs(b.createdAt - a.createdAt) <= 5 * 60_000;
          };

          const groupedTextWithPrev = canGroupTextPair(prevEntry, entry);
          const groupedTextWithNext = canGroupTextPair(entry, nextEntry);
          const prevHasReactions = hasEntryReactions(prevEntry);
          const rowSpacingClass =
            entryIdx === 0
              ? "mt-0"
              : groupedTextWithPrev
                ? prevHasReactions
                  ? "mt-2"
                  : "mt-[3px]"
                : isSameSenderWindow(prevEntry, entry)
                  ? prevHasReactions
                    ? "mt-2.5"
                    : "mt-1.5"
                  : "mt-3";

          if (entry.kind === "album") {
            const albumMsgs = entry.msgs;
            const firstMsg = albumMsgs[0];
            const lastMsg = albumMsgs[albumMsgs.length - 1];
            const isMine = firstMsg.senderId === currentUser.id;
            const visibleTiles = albumMsgs.slice(0, 4);
            const extraCount = albumMsgs.length - 4;
            const albumCaption = firstMsg.text?.trim() || "";
            const albumReplyThumb = resolveReplyThumb(firstMsg.replyTo);
            const currentSwipeDx = swipeState?.id === firstMsg.id ? swipeState.dx : 0;

            const albumAllIds = albumMsgs.map((m) => m.id);
            const albumHasSelected = albumAllIds.some((id) => selectedIdSet.has(id));

            return (
              <div
                key={`album_${entry.id}`}
                ref={(el) => {
                  for (const item of albumMsgs) {
                    messageNodeRefs.current[item.id] = el;
                  }
                }}
                onPointerDown={(e) => handleRowPointerDown(e, firstMsg, albumAllIds)}
                onPointerMove={handleRowPointerMove}
                onPointerUp={handleRowPointerUp}
                onPointerCancel={handleRowPointerUp}
                onContextMenu={(e) => {
                  e.preventDefault();
                  enterSelectionWithIds(albumAllIds);
                }}
                onClickCapture={(e) => {
                  if (suppressNextClickRef.current) {
                    e.preventDefault();
                    e.stopPropagation();
                    suppressNextClickRef.current = false;
                    return;
                  }
                  if (isSelectionMode && !(e.target as HTMLElement | null)?.closest("[data-album-tile-id]")) {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleSelectMessageIds(albumAllIds);
                  }
                }}
                style={{ touchAction: "pan-y" }}
                className={`relative select-none rounded-xl transition-colors ${rowSpacingClass} ${
                  albumHasSelected ? "bg-[#167BE0]/14 px-1 -mx-1 py-0.5" : ""
                }`}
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
                    onClick={(e) => handleBubbleTap(e, firstMsg)}
                    className={`w-[266px] sm:w-[292px] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.08)] cursor-pointer ${
                      isPrivacyChat
                        ? isMine
                          ? "bg-[#1F2C3D] text-slate-100 rounded-br-md border border-sky-500/20"
                          : "bg-[#242B38] text-slate-100 rounded-bl-md border border-slate-700/80"
                        : isMine
                          ? "bg-[#DCEBFF] text-slate-900 rounded-br-md"
                          : "bg-white text-slate-900 rounded-bl-md border border-slate-200/70"
                    }`}
                  >
                    {(firstMsg.forwarded || (isGroup && !isMine && firstMsg.senderName) || firstMsg.replyTo) && (
                      <div className="px-2.5 pt-2 pb-1.5 space-y-1">
                        {firstMsg.forwarded && (
                          <div className={`flex items-center gap-1 text-[11px] font-medium ${isPrivacyChat ? "text-slate-300" : "text-slate-500"}`}>
                            <Forward className={`w-3 h-3 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}`} />
                            <span>{t.chatRoom.forwardedLabel}</span>
                          </div>
                        )}
                        {isGroup && !isMine && firstMsg.senderName && (
                          <div className={`text-[11px] font-bold truncate ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`}>
                            {firstMsg.senderName}
                          </div>
                        )}
                        {firstMsg.replyTo && (
                          <button
                            type="button"
                            onClick={() => scrollToMessageById(firstMsg.replyTo!.id)}
                            className={`w-full text-start rounded-lg border-s-3 px-2 py-1 text-xs flex items-center justify-between gap-2 ${
                              isPrivacyChat
                                ? "bg-[#181D27]/85 border-sky-400"
                                : isMine
                                  ? "bg-white/65 border-[#167BE0]"
                                  : "bg-slate-100/80 border-[#167BE0]"
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className={`font-semibold text-[11px] truncate ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`}>
                                {firstMsg.replyTo.senderName}
                              </div>
                              <div className={`text-[11.5px] truncate flex items-center gap-1 ${isPrivacyChat ? "text-slate-200" : "text-slate-700"}`}>
                                {firstMsg.replyTo.type === "image" && <ImageIcon className="w-3 h-3 shrink-0 opacity-75" />}
                                {firstMsg.replyTo.type === "video" && <Video className="w-3 h-3 shrink-0 opacity-75" />}
                                <span className="truncate">{firstMsg.replyTo.text}</span>
                              </div>
                            </div>
                            {albumReplyThumb ? (
                              <img
                                src={albumReplyThumb}
                                alt={t.chatRoom.photoLabel}
                                className="w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-200"
                              />
                            ) : firstMsg.replyTo.type === "video" ? (
                              <span className="w-10 h-10 rounded-lg bg-slate-900/80 text-white flex items-center justify-center shrink-0">
                                <Play className="w-4 h-4 fill-current" />
                              </span>
                            ) : null}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Collage Photo/Video Grid */}
                    <div className="relative p-1">
                      <div className="grid grid-cols-2 gap-1 rounded-xl overflow-hidden">
                        {visibleTiles.map((tileMsg, tileIdx) => {
                          const tileSrc = getMediaDataUrl(tileMsg);
                          const isTileLoading = Boolean(downloadingMediaIds[tileMsg.id]);
                          const isLastWithMore = tileIdx === 3 && extraCount > 0;
                          const spanTwo = visibleTiles.length === 3 && tileIdx === 0;
                          const tileHeightClass =
                            visibleTiles.length === 2
                              ? "h-[168px]"
                              : spanTwo
                                ? "col-span-2 h-[148px]"
                                : "h-[126px]";

                          const tileSelected = selectedIdSet.has(tileMsg.id);
                          return (
                            <button
                              key={tileMsg.id}
                              type="button"
                              data-album-tile-id={tileMsg.id}
                              onClick={() => {
                                if (isSelectionMode) {
                                  toggleSelectMessageIds([tileMsg.id]);
                                  return;
                                }
                                void openAlbumLightbox(albumMsgs, tileIdx);
                              }}
                              className={`relative w-full ${tileHeightClass} overflow-hidden bg-slate-900/15 group focus:outline-none ${
                                tileSelected ? "ring-2 ring-inset ring-[#167BE0]" : ""
                              }`}
                            >
                              {tileSrc ? (
                                tileMsg.type === "video" ? (
                                  <>
                                    <video
                                      src={tileSrc}
                                      muted
                                      playsInline
                                      preload="metadata"
                                      className="w-full h-full object-cover"
                                    />
                                    {!isLastWithMore && (
                                      <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                                        <span className="w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center">
                                          <Play className="w-4 h-4 fill-current ms-0.5" />
                                        </span>
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <img
                                    src={tileSrc}
                                    alt={tileMsg.fileName || t.chatRoom.photoLabel}
                                    referrerPolicy="no-referrer"
                                    onLoad={snapBottomIfNearEnd}
                                    className="w-full h-full object-cover group-active:scale-[0.98] transition-transform"
                                  />
                                )
                              ) : (
                                <span className="w-full h-full flex flex-col items-center justify-center gap-1 bg-slate-800/75 text-white text-[11px]">
                                  {isTileLoading ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                  ) : tileMsg.type === "video" ? (
                                    <Video className="w-5 h-5" />
                                  ) : (
                                    <ImageIcon className="w-5 h-5" />
                                  )}
                                </span>
                              )}

                              {isLastWithMore && (
                                <span className="absolute inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center text-white text-xl font-bold tracking-tight">
                                  +{extraCount}
                                </span>
                              )}

                              {isSelectionMode && (
                                <span
                                  className={`pointer-events-none absolute top-1.5 end-1.5 w-5.5 h-5.5 rounded-full border-2 flex items-center justify-center shadow-xs transition-colors ${
                                    tileSelected
                                      ? "bg-[#167BE0] border-white text-white"
                                      : "bg-black/35 border-white/90 text-transparent"
                                  }`}
                                >
                                  <Check className="w-3 h-3" strokeWidth={3} />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Album Count Badge */}
                      <div className="pointer-events-none absolute top-2.5 start-2.5 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-xs text-white text-[10.5px] font-semibold inline-flex items-center gap-1 tabular-nums">
                        <Images className="w-3 h-3" />
                        <span>{albumMsgs.length}</span>
                      </div>

                      {/* Overlaid Corner Timestamp when Captionless */}
                      {!albumCaption && (
                        <div
                          className="pointer-events-none absolute bottom-2.5 end-2.5 px-2 py-0.5 rounded-full bg-black/55 text-white text-[10.5px] flex items-center gap-1 tabular-nums"
                          dir="ltr"
                        >
                          <span>{formatTime(lastMsg.createdAt, locale)}</span>
                          {isMine &&
                            (lastMsg.pendingSync ? (
                              <Clock className="w-3 h-3 text-white/80" />
                            ) : lastMsg.status === "seen" ? (
                              <CheckCheck className="w-3.5 h-3.5 text-sky-300" />
                            ) : lastMsg.status === "delivered" ? (
                              <CheckCheck className="w-3.5 h-3.5 text-white/85" />
                            ) : (
                              <Check className="w-3.5 h-3.5 text-white/85" />
                            ))}
                        </div>
                      )}
                    </div>

                    {/* Caption + Footer when Album Has a Caption */}
                    {albumCaption && (
                      <div className="px-3 pt-1 pb-2">
                        <p className={`text-[14px] leading-relaxed whitespace-pre-wrap break-words ${isPrivacyChat ? "text-slate-100" : "text-slate-900"}`}>
                          {albumCaption}
                        </p>
                        <div className="flex items-center justify-end gap-1 mt-1 text-[11px] tabular-nums opacity-75" dir="ltr">
                          <span>{formatTime(lastMsg.createdAt, locale)}</span>
                          {isMine &&
                            (lastMsg.pendingSync ? (
                              <Clock className="w-3 h-3" />
                            ) : lastMsg.status === "seen" ? (
                              <CheckCheck className={`w-3.5 h-3.5 ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`} />
                            ) : lastMsg.status === "delivered" ? (
                              <CheckCheck className="w-3.5 h-3.5" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                  {renderMessageReactions(firstMsg, isMine)}
                </div>
              </div>
            );
          }

          const msg = entry.msg;
          const isMine = msg.senderId === currentUser.id;
          const isSearchHighlighted =
            searchOpen &&
            searchQuery.trim() &&
            searchMatches[searchMatchIdx] === msg.id;

          // 1. MODERN COMPACT CALL LOG CARD (own outgoing right, incoming/missed/declined left; dark-blue talk duration)
          if (msg.type === "missed_call") {
            const isVideoCall = msg.callType === "video";
            const isBusyCall =
              msg.text === "Outgoing Audio Call (Busy)" ||
              msg.text === "Outgoing Video Call (Busy)";
            const isDeclinedCall =
              msg.text === "Declined Audio Call" ||
              msg.text === "Declined Video Call";
            const isOutgoingCall = !isDeclinedCall && isMine;
            const isAnsweredIncoming =
              !isDeclinedCall &&
              !isBusyCall &&
              !isMine &&
              Boolean(msg.durationSec && msg.durationSec > 0);
            const isMissedCall =
              isDeclinedCall || (!isOutgoingCall && !isAnsweredIncoming);
            const hasTalkDuration =
              !isMissedCall &&
              !isDeclinedCall &&
              !isBusyCall &&
              Boolean(msg.durationSec && msg.durationSec > 0);
            const callLabel = isBusyCall
              ? isVideoCall
                ? t.chatRoom.outgoingVideoCallBusy
                : t.chatRoom.outgoingAudioCallBusy
              : isDeclinedCall
                ? isVideoCall
                  ? t.chatRoom.declinedVideoCall
                  : t.chatRoom.declinedAudioCall
                : isOutgoingCall
                  ? isVideoCall
                    ? t.chatRoom.outgoingVideoCall
                    : t.chatRoom.outgoingAudioCall
                  : isAnsweredIncoming
                    ? isVideoCall
                      ? t.chatRoom.incomingVideoCall
                      : t.chatRoom.incomingAudioCall
                    : isVideoCall
                      ? t.chatRoom.missedVideoCall
                      : t.chatRoom.missedAudioCall;

            return (
              <div
                key={msg.id}
                ref={(el) => {
                  messageNodeRefs.current[msg.id] = el;
                }}
                className={`flex ${isOutgoingCall ? "justify-end" : "justify-start"} ${
                  entryIdx === 0 ? "my-1" : "my-2.5"
                }`}
              >
                <div
                  className={`inline-flex items-center gap-2.5 px-3 py-2 rounded-[18px] ${
                    isOutgoingCall ? "rounded-ee-[5px]" : "rounded-es-[5px]"
                  } border backdrop-blur-xs shadow-[0_1px_6px_rgba(15,23,42,0.05)] max-w-[85%] sm:max-w-[72%] ${
                    isPrivacyChat
                      ? isMissedCall
                        ? "bg-[#251D26]/95 border-rose-500/25 text-slate-100"
                        : isOutgoingCall
                          ? "bg-[#1E3A5F] border-[#2B4E7C] text-slate-100"
                          : "bg-[#202837]/95 border-slate-700/80 text-slate-100"
                      : isMissedCall
                        ? "bg-white/95 border-rose-200/80 text-slate-900"
                        : isOutgoingCall
                          ? "bg-[#DCEBFF] border-[#C4DEFF] text-slate-900"
                          : "bg-white/95 border-slate-200/85 text-slate-900"
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${
                      isDeclinedCall
                        ? isPrivacyChat
                          ? "bg-rose-500/15 border-rose-400/30 text-rose-400"
                          : "bg-rose-50 border-rose-200/80 text-rose-600"
                        : isOutgoingCall
                          ? isPrivacyChat
                            ? "bg-sky-500/15 border-sky-400/30 text-sky-300"
                            : "bg-white/85 border-[#C4DEFF] text-[#167BE0]"
                          : isAnsweredIncoming
                            ? isPrivacyChat
                              ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-300"
                              : "bg-emerald-50 border-emerald-200/80 text-emerald-600"
                            : isPrivacyChat
                              ? "bg-rose-500/15 border-rose-400/30 text-rose-400"
                              : "bg-rose-50 border-rose-200/80 text-rose-600"
                    }`}
                  >
                    {isDeclinedCall ? (
                      <PhoneOff className="w-3.5 h-3.5" />
                    ) : isOutgoingCall ? (
                      <PhoneOutgoing className="w-3.5 h-3.5" />
                    ) : isAnsweredIncoming ? (
                      <PhoneIncoming className="w-3.5 h-3.5" />
                    ) : (
                      <PhoneMissed className="w-3.5 h-3.5" />
                    )}
                  </span>

                  <div className="min-w-0 flex flex-col">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`text-[12.5px] font-semibold leading-tight truncate ${
                          isMissedCall
                            ? isPrivacyChat
                              ? "text-rose-300"
                              : "text-rose-600"
                            : isPrivacyChat
                              ? "text-slate-100"
                              : "text-slate-800"
                        }`}
                      >
                        {callLabel}
                      </span>
                      {isVideoCall ? (
                        <Video
                          className={`w-3 h-3 shrink-0 ${
                            isMissedCall
                              ? isPrivacyChat
                                ? "text-rose-300/80"
                                : "text-rose-500/80"
                              : isPrivacyChat
                                ? "text-sky-300/80"
                                : "text-[#167BE0]/80"
                          }`}
                        />
                      ) : (
                        <Phone
                          className={`w-3 h-3 shrink-0 ${
                            isMissedCall
                              ? isPrivacyChat
                                ? "text-rose-300/80"
                                : "text-rose-500/80"
                              : isPrivacyChat
                                ? "text-sky-300/80"
                                : "text-[#167BE0]/80"
                          }`}
                        />
                      )}
                    </div>

                    <div
                      className={`mt-0.5 flex items-center gap-1 text-[11px] tabular-nums leading-none ${
                        isPrivacyChat ? "text-slate-400" : "text-slate-500"
                      }`}
                    >
                      {isOutgoingCall ? (
                        <ArrowUpRight
                          className={`w-3 h-3 shrink-0 ${
                            isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"
                          }`}
                        />
                      ) : isAnsweredIncoming ? (
                        <ArrowDownLeft
                          className={`w-3 h-3 shrink-0 ${
                            isPrivacyChat ? "text-emerald-300" : "text-emerald-600"
                          }`}
                        />
                      ) : (
                        <ArrowDownLeft
                          className={`w-3 h-3 shrink-0 ${
                            isPrivacyChat ? "text-rose-400" : "text-rose-500"
                          }`}
                        />
                      )}
                      <span dir="ltr" className="truncate">
                        {formatMissedCallTimestamp(msg.createdAt, locale)}
                        {hasTalkDuration ? (
                          <>
                            {" · "}
                            <span
                              className={`font-semibold ${
                                isPrivacyChat ? "text-sky-400" : "text-[#0D5BBF]"
                              }`}
                            >
                              {formatCallTalkDuration(msg.durationSec!)}
                            </span>
                          </>
                        ) : null}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          const currentSwipeDx = swipeState?.id === msg.id ? swipeState.dx : 0;

          // 2. VOICE MESSAGE BUBBLE WITH INSIDE TRANSLATE CHIP
          if (msg.type === "voice") {
            const voiceTr = voiceTranslations[msg.id];
            const isVoicePlaying = playingAudioId === `voice_${msg.id}`;
            const isTranslatedPlaying = playingAudioId === `voice_tr_${msg.id}`;
            const hasReadyTranslatedAudio = Boolean(
              (voiceTr?.result?.translatedAudioBase64 || voiceTr?.result?.translatedText) &&
                voiceTr.targetLanguage === translateTarget &&
                voiceTr.voiceGender === voiceGender
            );

            const isSelected = selectedIdSet.has(msg.id);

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
                  enterSelectionWithIds([msg.id]);
                }}
                onClickCapture={(e) => {
                  if (suppressNextClickRef.current) {
                    e.preventDefault();
                    e.stopPropagation();
                    suppressNextClickRef.current = false;
                    return;
                  }
                  if (isSelectionMode) {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleSelectMessageIds([msg.id]);
                  }
                }}
                style={{ touchAction: "pan-y" }}
                className={`relative select-none rounded-xl transition-colors ${rowSpacingClass} ${
                  isSelected ? "bg-[#167BE0]/14 px-1 -mx-1 py-0.5" : ""
                }`}
              >
                {isSelectionMode && (
                  <span
                    className={`pointer-events-none absolute top-1/2 -translate-y-1/2 start-1 z-10 w-5.5 h-5.5 rounded-full border-2 flex items-center justify-center shadow-xs transition-colors ${
                      isSelected
                        ? "bg-[#167BE0] border-[#167BE0] text-white"
                        : "bg-white/90 border-slate-300 text-transparent"
                    }`}
                  >
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                )}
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
                  className={`flex flex-col ${isMine ? "items-end" : "items-start"} ${
                    isSelectionMode && !isMine ? "ps-8" : ""
                  }`}
                >
                  {(msg.forwarded || msg.replyTo) && (
                    <div className="mb-1 flex flex-col gap-1 max-w-[82%] sm:max-w-[68%]">
                      {msg.forwarded && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10.5px] font-medium border rounded-full px-2 py-0.5 shadow-2xs self-start ${
                            isPrivacyChat
                              ? "text-slate-200 bg-[#242B38] border-slate-700"
                              : "text-slate-700 bg-white/90 border-slate-200/70"
                          }`}
                        >
                          <Forward className={`w-3 h-3 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}`} />
                          <span>{t.chatRoom.forwardedLabel}</span>
                        </span>
                      )}
                      {msg.replyTo && (() => {
                        const voiceReplyThumb = resolveReplyThumb(msg.replyTo);
                        return (
                          <button
                            type="button"
                            onClick={() => scrollToMessageById(msg.replyTo!.id)}
                            className={`text-start rounded-xl border-s-3 px-2.5 py-1 text-[11px] shadow-xs flex items-center justify-between gap-2 ${
                              isPrivacyChat
                                ? "bg-[#242B38] border-sky-400 text-slate-200"
                                : "bg-white/90 border-[#167BE0] text-slate-700"
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <span className={`font-semibold block truncate ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`}>
                                {msg.replyTo.senderName}
                              </span>
                              <span className="truncate flex items-center gap-1 max-w-[180px]">
                                {msg.replyTo.type === "image" && <ImageIcon className="w-3 h-3 shrink-0 opacity-75" />}
                                {msg.replyTo.type === "video" && <Video className="w-3 h-3 shrink-0 opacity-75" />}
                                <span className="truncate">{msg.replyTo.text}</span>
                              </span>
                            </div>
                            {voiceReplyThumb ? (
                              <img
                                src={voiceReplyThumb}
                                alt={t.chatRoom.photoLabel}
                                className="w-9 h-9 rounded-lg object-cover shrink-0 bg-slate-200"
                              />
                            ) : msg.replyTo.type === "video" ? (
                              <span className="w-9 h-9 rounded-lg bg-slate-900/80 text-white flex items-center justify-center shrink-0">
                                <Play className="w-3.5 h-3.5 fill-current" />
                              </span>
                            ) : null}
                          </button>
                        );
                      })()}
                    </div>
                  )}

                  {/* Voice Bubble with Symmetric Centerline Waveform, IMO Listened State & Compact Bottom Translate */}
                  {msg.mediaExpired || expiredMediaIds[msg.id] ? (
                    <div
                      className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 flex items-center gap-2 border ${
                        isPrivacyChat
                          ? "bg-[#242B38] border-slate-700 text-slate-300"
                          : isMine
                            ? "bg-[#DCEBFF]/70 border-[#C4DEFF] text-slate-600"
                            : "bg-slate-100/90 border-slate-200 text-slate-600"
                      }`}
                    >
                      <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-xs font-medium">{t.chatRoom.mediaExpired}</span>
                    </div>
                  ) : (() => {
                    const playKey = `voice_${msg.id}`;
                    const playProgress = isVoicePlaying
                      ? audioProgressByKey[playKey] || 0
                      : 0;
                    const isVoiceCompletedBlue = isMine
                      ? Boolean(msg.viewOnceViewed) && canViewPeerVoicePlayedReceipt
                      : Boolean(localVoicePlayedIds[msg.id] || msg.viewOnceViewed);

                    return (
                  <>
                  <div
                    onClick={(e) => handleBubbleTap(e, msg)}
                    className={`min-w-[238px] max-w-[86%] sm:max-w-[340px] rounded-[20px] cursor-pointer ${
                      isMine ? "rounded-ee-[6px]" : "rounded-es-[6px]"
                    } px-3 py-2.5 shadow-[0_1px_4px_rgba(15,23,42,0.06)] transition-all ${
                      isPrivacyChat
                        ? isMine
                          ? "bg-[#1E3A5F] text-slate-100 border border-[#2B4E7C]"
                          : "bg-[#242B38] text-slate-100 border border-slate-700/80"
                        : isMine
                          ? "bg-[#DCEBFF] text-slate-900 border border-[#C4DEFF]"
                          : "bg-white text-slate-900 border border-slate-200/85"
                    } ${isSearchHighlighted ? "ring-2 ring-amber-400" : ""}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const playable = msg.audioBase64 || msg.audioUrl;
                          if (playable) {
                            playBase64Audio(
                              playKey,
                              playable,
                              msg.audioMimeType || "audio/webm",
                              {
                                fallbackDurationSec: msg.durationSec || 1,
                                onComplete: () => {
                                  markVoiceMessageListened(msg);
                                },
                              }
                            );
                          }
                        }}
                        aria-label={t.chatRoom.voiceMessage}
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-xs active:scale-95 transition-all ${
                          isVoiceCompletedBlue
                            ? "bg-[#167BE0] hover:bg-[#1268C4] text-white"
                            : isVoicePlaying
                              ? isPrivacyChat
                                ? "bg-slate-600 text-slate-100 ring-2 ring-sky-400/50"
                                : "bg-slate-400/85 text-white ring-2 ring-[#167BE0]/40"
                              : isPrivacyChat
                                ? "bg-slate-600/75 hover:bg-slate-600 text-slate-200"
                                : "bg-slate-400/70 hover:bg-slate-500/80 text-white"
                        }`}
                      >
                        {isVoicePlaying ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 ms-0.5" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                        {/* Symmetric Centerline Waveform */}
                        <div className="relative flex items-center justify-between gap-[2px] h-6 overflow-hidden">
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1.5px] rounded-full transition-colors ${
                              isVoiceCompletedBlue && !isVoicePlaying
                                ? isPrivacyChat
                                  ? "bg-sky-400"
                                  : "bg-[#167BE0]"
                                : isPrivacyChat
                                  ? "bg-slate-500/60"
                                  : "bg-slate-400/45"
                            }`}
                          />
                          {isVoicePlaying && (
                            <span
                              aria-hidden="true"
                              style={{ width: `${Math.round(playProgress * 100)}%` }}
                              className={`pointer-events-none absolute start-0 top-1/2 -translate-y-1/2 h-[1.5px] rounded-full ${
                                isPrivacyChat ? "bg-sky-400" : "bg-[#167BE0]"
                              }`}
                            />
                          )}
                          {WAVE_BARS.map((h, idx) => {
                            const barPos = (idx + 0.5) / WAVE_BARS.length;
                            const barIsBlue = isVoicePlaying
                              ? barPos <= playProgress
                              : isVoiceCompletedBlue;
                            return (
                              <span
                                key={idx}
                                style={{
                                  height: `${h}%`,
                                  animationDelay: isVoicePlaying
                                    ? `${(idx % 6) * 90}ms`
                                    : undefined,
                                }}
                                className={`relative z-[1] w-[2px] rounded-full shrink-0 transition-colors duration-100 ${
                                  isVoicePlaying ? "sur-wave-dance" : ""
                                } ${
                                  barIsBlue
                                    ? isPrivacyChat
                                      ? "bg-sky-400"
                                      : "bg-[#167BE0]"
                                    : isPrivacyChat
                                      ? "bg-slate-500/65"
                                      : "bg-slate-400/55"
                                }`}
                              />
                            );
                          })}
                        </div>

                        {/* Duration + Compact Translate + Timestamp Row */}
                        <div
                          className={`flex items-center justify-between gap-2 text-[10.5px] tabular-nums leading-none ${
                            isPrivacyChat ? "text-slate-300" : "text-slate-500"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold">
                              {formatDuration(msg.durationSec || 1)}
                            </span>
                            {outboundTranslateEnabled && (
                              <button
                                type="button"
                                disabled={Boolean(voiceTr?.loading)}
                                onClick={() => handleTranslateVoice(msg)}
                                aria-label={t.chatRoom.translate}
                                className={`inline-flex items-center gap-0.5 h-[17px] px-1.5 rounded-full text-[9.5px] font-semibold whitespace-nowrap shrink-0 transition-all active:scale-95 disabled:opacity-60 ${
                                  isTranslatedPlaying || hasReadyTranslatedAudio
                                    ? "bg-[#167BE0] text-white"
                                    : isPrivacyChat
                                      ? "bg-sky-400/15 hover:bg-sky-400/25 text-sky-300 border border-sky-400/25"
                                      : isMine
                                        ? "bg-white/80 hover:bg-white text-[#167BE0] border border-[#167BE0]/20"
                                        : "bg-[#EFF6FF] hover:bg-[#DCEBFF] text-[#167BE0] border border-[#C4DEFF]"
                                }`}
                              >
                                {voiceTr?.loading ? (
                                  <Loader2 className="w-2.5 h-2.5 animate-spin shrink-0" />
                                ) : isTranslatedPlaying || hasReadyTranslatedAudio ? (
                                  <Volume2 className="w-2.5 h-2.5 shrink-0" />
                                ) : (
                                  <Languages className="w-2.5 h-2.5 shrink-0" />
                                )}
                                <span>
                                  {voiceTr?.loading
                                    ? t.chatRoom.translating
                                    : isTranslatedPlaying || hasReadyTranslatedAudio
                                      ? t.chatRoom.listen
                                      : t.chatRoom.translate}
                                </span>
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0 ms-auto" dir="ltr">
                            <span>{formatTime(msg.createdAt, locale)}</span>
                            {isMine &&
                              (msg.pendingSync ? (
                                <Clock className={`w-3 h-3 ${isPrivacyChat ? "text-sky-300/80" : "text-[#167BE0]/70"}`} />
                              ) : msg.status === "seen" ? (
                                <CheckCheck className={`w-3.5 h-3.5 ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`} />
                              ) : (
                                <Check className={`w-3.5 h-3.5 ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`} />
                              ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {voiceTr?.error && (
                      <p
                        className={`mt-1.5 text-[11px] leading-snug ${
                          isPrivacyChat ? "text-rose-300" : "text-rose-600"
                        }`}
                      >
                        {voiceTr.error}
                      </p>
                    )}
                  </div>
                  {renderMessageReactions(msg, isMine)}
                  </>
                    );
                  })()}
                </div>
              </div>
            );
          }

          // 3. TEXT & RICH MESSAGES (Smart grouping for consecutive text bubbles; crisp modern radii)
          const textTr = textTranslations[msg.id];
          const textRadiusClass =
            msg.type === "text"
              ? isMine
                ? !groupedTextWithPrev && !groupedTextWithNext
                  ? "rounded-[18px] rounded-ee-[5px]"
                  : !groupedTextWithPrev && groupedTextWithNext
                    ? "rounded-[18px] rounded-ee-[6px]"
                    : groupedTextWithPrev && groupedTextWithNext
                      ? "rounded-ss-[18px] rounded-es-[18px] rounded-se-[6px] rounded-ee-[6px]"
                      : "rounded-ss-[18px] rounded-es-[18px] rounded-se-[6px] rounded-ee-[14px]"
                : !groupedTextWithPrev && !groupedTextWithNext
                  ? "rounded-[18px] rounded-es-[5px]"
                  : !groupedTextWithPrev && groupedTextWithNext
                    ? "rounded-[18px] rounded-es-[6px]"
                    : groupedTextWithPrev && groupedTextWithNext
                      ? "rounded-se-[18px] rounded-ee-[18px] rounded-ss-[6px] rounded-es-[6px]"
                      : "rounded-se-[18px] rounded-ee-[18px] rounded-ss-[6px] rounded-es-[14px]"
              : isMine
                ? "rounded-[16px] rounded-ee-[5px]"
                : "rounded-[16px] rounded-es-[5px]";

          const bubbleColors = isPrivacyChat
            ? isMine
              ? `bg-[#1E3A5F] text-slate-100 border border-[#2B4E7C] ${textRadiusClass}`
              : `bg-[#242B38] text-slate-100 border border-slate-700/80 shadow-[0_1px_2px_rgba(0,0,0,0.2)] ${textRadiusClass}`
            : isMine
              ? `bg-[#DCEBFF] text-slate-900 border border-[#C4DEFF] shadow-[0_1px_2px_rgba(22,123,224,0.06)] ${textRadiusClass}`
              : `bg-white text-slate-900 border border-slate-200/85 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${textRadiusClass}`;

          const isViewOnceMsg = (msg.type === "image" || msg.type === "video") && Boolean(msg.viewOnce);
          const isViewOnceConsumed = Boolean(
            msg.viewOnceViewed || consumedViewOnceIds[msg.id] || msg.mediaExpired || expiredMediaIds[msg.id]
          );
          const resolvedMediaSrc = isViewOnceMsg ? "" : getMediaDataUrl(msg);
          const isMediaExpired = Boolean(msg.mediaExpired || expiredMediaIds[msg.id]);
          const isDownloadingMedia = Boolean(downloadingMediaIds[msg.id]);

          const hasHeaderMetaInBubble = Boolean(
            msg.forwarded || msg.replyTo || (isGroup && !isMine && msg.senderName && !groupedTextWithPrev)
          );
          const isBorderlessMediaOnly =
            (msg.type === "image" || msg.type === "video") &&
            !isViewOnceMsg &&
            !isMediaExpired &&
            Boolean(resolvedMediaSrc) &&
            !msg.text &&
            !hasHeaderMetaInBubble;

          const hasFullBleedMediaWithCaption =
            (msg.type === "image" || msg.type === "video") &&
            !isViewOnceMsg &&
            !isMediaExpired &&
            Boolean(resolvedMediaSrc) &&
            Boolean(msg.text) &&
            !hasHeaderMetaInBubble;

          const isSelected = selectedIdSet.has(msg.id);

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
                enterSelectionWithIds([msg.id]);
              }}
              onClickCapture={(e) => {
                if (suppressNextClickRef.current) {
                  e.preventDefault();
                  e.stopPropagation();
                  suppressNextClickRef.current = false;
                  return;
                }
                if (isSelectionMode) {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleSelectMessageIds([msg.id]);
                }
              }}
              style={{ touchAction: "pan-y" }}
              className={`relative select-none rounded-xl transition-colors ${rowSpacingClass} ${
                isSelected ? "bg-[#167BE0]/14 px-1 -mx-1 py-0.5" : ""
              }`}
            >
              {isSelectionMode && (
                <span
                  className={`pointer-events-none absolute top-1/2 -translate-y-1/2 start-1 z-10 w-5.5 h-5.5 rounded-full border-2 flex items-center justify-center shadow-xs transition-colors ${
                    isSelected
                      ? "bg-[#167BE0] border-[#167BE0] text-white"
                      : "bg-white/90 border-slate-300 text-transparent"
                  }`}
                >
                  <Check className="w-3 h-3" strokeWidth={3} />
                </span>
              )}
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
                className={`flex flex-col ${isMine ? "items-end" : "items-start"} ${
                  isSelectionMode && !isMine ? "ps-8" : ""
                }`}
              >
                <div
                  onClick={(e) => handleBubbleTap(e, msg)}
                  className={`max-w-[85%] sm:max-w-[72%] cursor-pointer ${
                    isBorderlessMediaOnly
                      ? "p-0 bg-transparent border-0 rounded-[14px] overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.12)]"
                      : hasFullBleedMediaWithCaption
                        ? `p-0 overflow-hidden ${bubbleColors}`
                        : msg.type === "text"
                          ? `px-3.5 py-2 ${bubbleColors}`
                          : `px-3.5 py-2 ${bubbleColors}`
                  } ${isSearchHighlighted ? "ring-2 ring-amber-400" : ""}`}
                >
                  {msg.forwarded && (
                    <div
                      className={`flex items-center gap-1 text-[10.5px] font-medium mb-1 ${
                        isPrivacyChat ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
                      <Forward className="w-3 h-3" />
                      <span>{t.chatRoom.forwardedLabel}</span>
                    </div>
                  )}

                  {isGroup && !isMine && msg.senderName && !groupedTextWithPrev && (
                    <div
                      className={`text-[11px] font-semibold mb-0.5 ${
                        isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"
                      }`}
                    >
                      {msg.senderName}
                    </div>
                  )}

                  {msg.replyTo && (() => {
                    const bubbleReplyThumb = resolveReplyThumb(msg.replyTo);
                    return (
                      <button
                        type="button"
                        onClick={() => scrollToMessageById(msg.replyTo!.id)}
                        className={`w-full text-start mb-1.5 rounded-lg border-s-3 px-2.5 py-1.5 text-xs flex items-center justify-between gap-2 ${
                          isPrivacyChat
                            ? "bg-[#181D27]/85 border-sky-400"
                            : isMine
                              ? "bg-white/65 border-[#167BE0]"
                              : "bg-slate-100/80 border-[#167BE0]"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div
                            className={`font-semibold text-[11px] truncate ${
                              isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"
                            }`}
                          >
                            {msg.replyTo.senderName}
                          </div>
                          <div
                            className={`text-[11.5px] truncate flex items-center gap-1 ${
                              isPrivacyChat ? "text-slate-200" : "text-slate-700"
                            }`}
                          >
                            {msg.replyTo.type === "image" && <ImageIcon className="w-3 h-3 shrink-0 opacity-75" />}
                            {msg.replyTo.type === "video" && <Video className="w-3 h-3 shrink-0 opacity-75" />}
                            <span className="truncate">{msg.replyTo.text}</span>
                          </div>
                        </div>
                        {bubbleReplyThumb ? (
                          <img
                            src={bubbleReplyThumb}
                            alt={t.chatRoom.photoLabel}
                            className="w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-200"
                          />
                        ) : msg.replyTo.type === "video" ? (
                          <span className="w-10 h-10 rounded-lg bg-slate-900/80 text-white flex items-center justify-center shrink-0">
                            <Play className="w-4 h-4 fill-current" />
                          </span>
                        ) : null}
                      </button>
                    );
                  })()}

                  {(msg.type === "image" || msg.type === "video") && isViewOnceMsg ? (
                    <button
                      type="button"
                      disabled={isMine || isViewOnceConsumed || isDownloadingMedia}
                      onClick={() => handleOpenViewOnceMessage(msg)}
                      className={`flex items-center gap-2.5 min-w-[160px] text-start ${
                        isMine || isViewOnceConsumed ? "cursor-default opacity-80" : "cursor-pointer"
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          isViewOnceConsumed
                            ? isPrivacyChat
                              ? "bg-slate-700/70 text-slate-400"
                              : "bg-slate-200/80 text-slate-500"
                            : isPrivacyChat
                              ? "bg-sky-500/20 text-sky-300"
                              : "bg-[#167BE0]/15 text-[#167BE0]"
                        }`}
                      >
                        {isDownloadingMedia ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ViewOnceIcon className="w-5 h-5" viewed={isViewOnceConsumed} />
                        )}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span
                          className={`block text-[13.5px] font-semibold truncate ${
                            isPrivacyChat ? "text-slate-100" : "text-slate-900"
                          }`}
                        >
                          {isViewOnceConsumed
                            ? t.chatRoom.viewOnceOpened
                            : msg.type === "video"
                              ? t.chatRoom.viewOnceVideo
                              : t.chatRoom.viewOncePhoto}
                        </span>
                        {!isViewOnceConsumed && (
                          <span
                            className={`block text-[10.5px] truncate ${
                              isPrivacyChat ? "text-slate-400" : "text-slate-500"
                            }`}
                          >
                            {t.chatRoom.viewOnce}
                          </span>
                        )}
                      </span>
                    </button>
                  ) : (msg.type === "image" || msg.type === "video") && (
                    <div className={hasFullBleedMediaWithCaption ? "" : "space-y-1.5"}>
                      {isMediaExpired ? (
                        <div
                          className={`min-w-[210px] rounded-[9px] border px-3 py-3 text-center space-y-1 ${
                            isPrivacyChat
                              ? "bg-[#1B212C] border-slate-700/80"
                              : "bg-slate-100/90 border-slate-200"
                          }`}
                        >
                          <Clock className="w-5 h-5 text-slate-400 mx-auto" />
                          <p
                            className={`text-xs font-medium ${
                              isPrivacyChat ? "text-slate-300" : "text-slate-600"
                            }`}
                          >
                            {t.chatRoom.mediaExpired}
                          </p>
                        </div>
                      ) : !resolvedMediaSrc ? (
                        isDownloadingMedia || isMine || msg.type === "image" || hasDownloadedMediaOnDevice(msg.id) ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (!isDownloadingMedia && msg.type === "image") {
                                ensureMediaDataUrl(msg).catch((err) =>
                                  setComposerError(
                                    err instanceof Error ? err.message : t.errors.generic
                                  )
                                );
                              }
                            }}
                            className={`min-w-[215px] w-full rounded-[9px] border p-3 flex items-center gap-3 text-start ${
                              isPrivacyChat
                                ? "bg-[#1B212C] border-slate-700/80"
                                : "bg-white/85 border-slate-200/80"
                            }`}
                          >
                            <div className="w-11 h-11 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0 shadow-xs">
                              <Loader2 className="w-5 h-5 animate-spin" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div
                                className={`text-xs font-bold truncate ${
                                  isPrivacyChat ? "text-slate-100" : "text-slate-900"
                                }`}
                              >
                                {t.chatRoom.downloadingMedia}
                              </div>
                              <div
                                className={`text-[11px] truncate mt-0.5 ${
                                  isPrivacyChat ? "text-slate-400" : "text-slate-500"
                                }`}
                              >
                                {msg.type === "video" ? t.chatRoom.viewOnceVideo : t.chatRoom.viewOncePhoto}
                                {msg.fileSize ? ` · ${formatBytes(msg.fileSize)}` : ""}
                              </div>
                            </div>
                          </button>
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
                            className={`min-w-[215px] w-full rounded-[9px] border p-3 flex items-center gap-3 text-start transition-colors ${
                              isPrivacyChat
                                ? "bg-[#1B212C] hover:bg-[#232A38] border-slate-700/80"
                                : "bg-white/85 hover:bg-white border-slate-200/80"
                            }`}
                          >
                            <div className="w-11 h-11 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0 shadow-xs">
                              <Download className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`text-xs font-bold truncate ${
                                    isPrivacyChat ? "text-slate-100" : "text-slate-900"
                                  }`}
                                >
                                  {t.chatRoom.tapToDownload}
                                </span>
                                {msg.mediaQuality === "hd" && (
                                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#167BE0] text-[10px] font-bold uppercase shrink-0">
                                    {t.chatRoom.qualityHd}
                                  </span>
                                )}
                              </div>
                              <div
                                className={`text-[11px] truncate mt-0.5 ${
                                  isPrivacyChat ? "text-slate-400" : "text-slate-500"
                                }`}
                              >
                                {msg.type === "video" ? t.chatRoom.viewOnceVideo : t.chatRoom.viewOncePhoto}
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
                          className={`relative block overflow-hidden bg-slate-100 ${
                            isBorderlessMediaOnly
                              ? "rounded-[14px]"
                              : hasFullBleedMediaWithCaption
                                ? "w-full"
                                : "rounded-[9px]"
                          }`}
                        >
                          <img
                            src={resolvedMediaSrc}
                            alt={msg.fileName || t.chatRoom.photoLabel}
                            referrerPolicy="no-referrer"
                            loading={lowDataMode ? "lazy" : "eager"}
                            onLoad={snapBottomIfNearEnd}
                            className="max-h-72 w-auto max-w-full object-cover block"
                          />
                          {msg.mediaQuality === "hd" && (
                            <span className="absolute top-2 start-2 px-1.5 py-0.5 rounded bg-black/50 text-white text-[9.5px] font-bold uppercase">
                              {t.chatRoom.qualityHd}
                            </span>
                          )}
                          {isBorderlessMediaOnly && (
                            <span
                              dir="ltr"
                              className="ltr-isolate absolute bottom-1.5 right-2 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-[2px] text-white text-[10.5px] font-medium flex items-center gap-1 tabular-nums"
                            >
                              <span>{formatTime(msg.createdAt, locale)}</span>
                              {isMine &&
                                (msg.pendingSync ? (
                                  <Clock className="w-3 h-3 text-white/80" />
                                ) : msg.status === "seen" ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-sky-300" />
                                ) : msg.status === "delivered" ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-white/90" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-white/90" />
                                ))}
                            </span>
                          )}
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
                          className={`relative block w-full overflow-hidden bg-black group ${
                            isBorderlessMediaOnly
                              ? "rounded-[14px]"
                              : hasFullBleedMediaWithCaption
                                ? "w-full"
                                : "rounded-[9px]"
                          }`}
                        >
                          <video
                            playsInline
                            muted
                            preload="metadata"
                            className="max-h-72 w-full object-cover opacity-90 block"
                            src={resolvedMediaSrc}
                          />
                          <span className="absolute inset-0 flex items-center justify-center">
                            <span className="w-12 h-12 rounded-full bg-black/60 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                              <Play className="w-5 h-5 ms-0.5 fill-current" />
                            </span>
                          </span>
                          {msg.mediaQuality === "hd" && (
                            <span className="absolute top-2 start-2 px-1.5 py-0.5 rounded bg-black/55 text-white text-[9.5px] font-bold uppercase">
                              {t.chatRoom.qualityHd}
                            </span>
                          )}
                          {isBorderlessMediaOnly && (
                            <span
                              dir="ltr"
                              className="ltr-isolate absolute bottom-1.5 right-2 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-[2px] text-white text-[10.5px] font-medium flex items-center gap-1 tabular-nums"
                            >
                              <span>{formatTime(msg.createdAt, locale)}</span>
                              {isMine &&
                                (msg.pendingSync ? (
                                  <Clock className="w-3 h-3 text-white/80" />
                                ) : msg.status === "seen" ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-sky-300" />
                                ) : msg.status === "delivered" ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-white/90" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-white/90" />
                                ))}
                            </span>
                          )}
                        </button>
                      )}

                      {msg.text && (
                        <p
                          className={`${fontClass} leading-relaxed whitespace-pre-wrap break-words ${
                            hasFullBleedMediaWithCaption ? "px-3.5 pt-2" : ""
                          }`}
                        >
                          {msg.text}
                        </p>
                      )}
                    </div>
                  )}

                  {msg.type === "file" && msg.mediaBase64 && (
                  <div className="flex items-center gap-3 min-w-[200px]">
                    <div
                      className={`w-10 h-10 rounded-[10px] border flex items-center justify-center shrink-0 ${
                        isPrivacyChat
                          ? "bg-[#1B212C] border-slate-700 text-sky-300"
                          : "bg-white/80 border-slate-200/80 text-[#167BE0]"
                      }`}
                    >
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-sm font-semibold truncate ${
                          isPrivacyChat ? "text-slate-100" : "text-slate-900"
                        }`}
                      >
                        {msg.fileName || t.chatRoom.documentLabel}
                      </div>
                      <div className={`text-[11px] ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`}>
                        {formatBytes(msg.fileSize)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDownloadMediaToDevice(msg);
                      }}
                      className="w-8 h-8 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0 hover:bg-[#1268C4]"
                      aria-label={t.chatRoom.downloadFile}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {msg.type === "location" && msg.location && (
                  <div className="space-y-2 min-w-[200px]">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${
                          isPrivacyChat
                            ? "bg-rose-950/60 text-rose-400"
                            : "bg-rose-50 text-rose-600"
                        }`}
                      >
                        <MapPin className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-semibold ${
                            isPrivacyChat ? "text-slate-100" : "text-slate-900"
                          }`}
                        >
                          {msg.location.label || t.chatRoom.sharedLocationLabel}
                        </div>
                        <div
                          className={`text-[11px] tabular-nums ${
                            isPrivacyChat ? "text-slate-400" : "text-slate-500"
                          }`}
                        >
                          {msg.location.lat.toFixed(4)}, {msg.location.lng.toFixed(4)}
                        </div>
                      </div>
                    </div>
                    <a
                      href={`https://maps.google.com/?q=${msg.location.lat},${msg.location.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold hover:underline ${
                        isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"
                      }`}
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
                      <div
                        className={`text-sm font-semibold truncate ${
                          isPrivacyChat ? "text-slate-100" : "text-slate-900"
                        }`}
                      >
                        {msg.sharedContact.name}
                      </div>
                      <div
                        className={`text-xs tabular-nums ${
                          isPrivacyChat ? "text-slate-300" : "text-slate-600"
                        }`}
                        dir="ltr"
                      >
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
                  <div className="space-y-1">
                    <p className={`${fontClass} leading-[1.35] whitespace-pre-wrap break-words`}>
                      {msg.text}
                    </p>

                    {outboundTranslateEnabled && textTr?.visible && (
                      <div
                        className={`pt-1.5 border-t text-sm space-y-1 ${
                          isPrivacyChat
                            ? "border-slate-600/60 text-slate-200"
                            : isMine
                              ? "border-[#B3D1FA] text-slate-800"
                              : "border-slate-100 text-slate-700"
                        }`}
                      >
                        {textTr.loading ? (
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs ${
                              isPrivacyChat ? "text-slate-300" : "text-slate-500"
                            }`}
                          >
                            <Loader2
                              className={`w-3.5 h-3.5 animate-spin ${
                                isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"
                              }`}
                            />
                            <span>{t.chatRoom.translating}</span>
                          </span>
                        ) : textTr.error ? (
                          <p className={`text-xs ${isPrivacyChat ? "text-rose-300" : "text-rose-600"}`}>
                            {textTr.error}
                          </p>
                        ) : (
                          <>
                            <div className={`text-[11px] ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`}>
                              {t.chatRoom.translatedFrom}: {textTr.detectedLanguage}
                            </div>
                            <p className={`font-medium leading-[1.35] ${isPrivacyChat ? "text-white" : "text-slate-900"}`}>
                              {textTr.translatedText}
                            </p>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Footer Row (suppressed when captionless photo/video already displays overlaid corner timestamp) */}
                {!isBorderlessMediaOnly && (
                  <div
                    className={`flex items-center justify-between gap-4 ${
                      msg.type === "text" ? "mt-0.5" : "mt-1.5"
                    } text-[11px] ${
                      isPrivacyChat ? "text-slate-300" : "text-slate-500"
                    } ${hasFullBleedMediaWithCaption ? "px-3.5 pb-2.5" : ""}`}
                  >
                    {outboundTranslateEnabled && msg.type === "text" ? (
                      <button
                        type="button"
                        onClick={() => handleTranslateText(msg)}
                        className={`inline-flex items-center min-h-[16px] px-0.5 -ms-0.5 py-0 text-[9.5px] leading-none font-medium tracking-[0.01em] transition-opacity active:opacity-60 ${
                          isPrivacyChat
                            ? "text-sky-300/90 hover:text-sky-200"
                            : "text-[#167BE0]/90 hover:text-[#1268C4]"
                        }`}
                      >
                        {textTr?.visible
                          ? t.chatRoom.hideTranslation
                          : t.chatRoom.translate}
                      </button>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-1 tabular-nums shrink-0 ms-auto" dir="ltr">
                      <span>{formatTime(msg.createdAt, locale)}</span>
                      {isMine &&
                        (msg.pendingSync ? (
                          <Clock
                            className={`w-3 h-3 ${isPrivacyChat ? "text-sky-300/80" : "text-[#167BE0]/70"}`}
                            aria-label={t.chatRoom.queued2g}
                          />
                        ) : msg.status === "seen" ? (
                          <CheckCheck
                            className={`w-3.5 h-3.5 ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`}
                          />
                        ) : msg.status === "delivered" ? (
                          <CheckCheck
                            className={`w-3.5 h-3.5 ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`}
                          />
                        ) : (
                          <Check
                            className={`w-3.5 h-3.5 ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`}
                          />
                        ))}
                    </div>
                  </div>
                )}
              </div>
              {renderMessageReactions(msg, isMine)}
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
          multiple
          className="hidden"
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            if (files.length > 0) sendPickedFiles(files);
            e.target.value = "";
          }}
        />
        <input
          ref={addMoreGalleryInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            if (files.length > 0) openPendingMediaPicker(files, undefined, true);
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
            if (f) sendPickedFiles([f], "file");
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
            if (f) sendPickedFiles([f], "voice");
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
              sendPickedFiles([f], "image");
            }
            e.target.value = "";
          }}
        />

        {/* Floating Composer Row (Elevated slightly above bottom with shadow, pushes up cleanly when tray opens) */}
        <div className="px-3 pt-1.5 pb-2.5">
          {actionToast && (
            <div className="mb-2 flex justify-center">
              <span className="px-3 py-1 rounded-full bg-slate-900/85 text-white text-xs font-medium shadow-md">
                {actionToast}
              </span>
            </div>
          )}

          {(micError || composerError) && (
            <p
              className={`text-xs mb-1.5 px-2 rounded-lg py-1 inline-block ${
                isPrivacyChat
                  ? "text-rose-300 bg-[#242B38]"
                  : "text-rose-600 bg-white/90"
              }`}
            >
              {micError || composerError}
            </p>
          )}

          {replyTo && (() => {
            const composerReplyThumb = resolveReplyThumb(replyTo);
            return (
              <div
                className={`mb-2 px-3 py-2 rounded-2xl shadow-sm border flex items-center justify-between gap-2.5 ${
                  isPrivacyChat
                    ? "bg-[#242B38] border-slate-700"
                    : "bg-white border-blue-100"
                }`}
              >
                <div
                  className={`border-s-3 ps-2.5 min-w-0 flex-1 ${
                    isPrivacyChat ? "border-sky-400" : "border-[#167BE0]"
                  }`}
                >
                  <div
                    className={`text-[11px] font-bold truncate ${
                      isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"
                    }`}
                  >
                    {t.chatRoom.replyingTo} · {replyTo.senderName}
                  </div>
                  <div
                    className={`text-xs truncate flex items-center gap-1 ${
                      isPrivacyChat ? "text-slate-300" : "text-slate-600"
                    }`}
                  >
                    {replyTo.type === "image" && <ImageIcon className="w-3.5 h-3.5 shrink-0 opacity-75" />}
                    {replyTo.type === "video" && <Video className="w-3.5 h-3.5 shrink-0 opacity-75" />}
                    <span className="truncate">{replyTo.text}</span>
                  </div>
                </div>
                {composerReplyThumb ? (
                  <img
                    src={composerReplyThumb}
                    alt={t.chatRoom.photoLabel}
                    className="w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-200"
                  />
                ) : replyTo.type === "video" ? (
                  <span className="w-10 h-10 rounded-lg bg-slate-900/80 text-white flex items-center justify-center shrink-0">
                    <Play className="w-4 h-4 fill-current" />
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  aria-label={t.chatRoom.cancelReplyAria}
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                    isPrivacyChat
                      ? "hover:bg-slate-700 text-slate-300"
                      : "hover:bg-slate-100 text-slate-400"
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })()}

          {/* Outbound Text Language Selector Menu */}
          {sendMenuOpen && outboundTranslateEnabled && !recording && !pendingVoice && (
            <div
              className={`mb-2.5 p-2.5 rounded-2xl shadow-lg border space-y-1.5 ${
                isPrivacyChat
                  ? "bg-[#242B38] border-slate-700"
                  : "bg-white border-blue-100"
              }`}
            >
              <div className="flex items-center justify-between px-1">
                <span className={`text-xs font-semibold ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`}>
                  {t.chatRoom.translate}
                </span>
                <button
                  type="button"
                  onClick={() => setSendMenuOpen(false)}
                  aria-label={t.profilePage.sections.closeLabel}
                  className={`p-0.5 ${isPrivacyChat ? "text-slate-400 hover:text-slate-200" : "text-slate-400 hover:text-slate-600"}`}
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
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => handleTranslateAndSendText(opt.code)}
                    className={`min-h-[36px] px-2 py-1 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 ${
                      isPrivacyChat
                        ? "bg-[#1B212C] hover:bg-[#167BE0] hover:text-white border-slate-700 text-slate-100"
                        : "bg-slate-50 hover:bg-[#167BE0] hover:text-white border-slate-200 text-slate-800"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {translatingSend && (
            <div
              className={`mb-2 px-3 py-1.5 rounded-full shadow-sm text-xs font-medium inline-flex items-center gap-2 ${
                isPrivacyChat
                  ? "bg-[#242B38] text-sky-300"
                  : "bg-white text-[#167BE0]"
              }`}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{t.chatRoom.translatingBeforeSend}</span>
            </div>
          )}

          {pendingVoice ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div
                  className={`flex-1 min-w-0 min-h-[48px] rounded-full shadow-[0_4px_18px_rgba(15,23,42,0.09)] border px-1.5 py-1.5 flex items-center gap-2.5 overflow-hidden ${
                    isPrivacyChat
                      ? "bg-[#242B38] border-slate-700/80"
                      : "bg-white border-slate-200/80"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      playBase64Audio(
                        "draft_voice_preview",
                        pendingVoice.base64,
                        pendingVoice.mimeType
                      )
                    }
                    className="w-9 h-9 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white flex items-center justify-center shrink-0 transition-colors"
                    aria-label={t.chatRoom.voiceMessage}
                  >
                    {playingAudioId === "draft_voice_preview" ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4 ms-0.5" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0 flex flex-col justify-center">
                    <div className="flex items-center gap-[2.5px] h-4 overflow-hidden">
                      {WAVE_BARS.slice(0, 14).map((h, idx) => (
                        <span
                          key={idx}
                          style={{ height: `${Math.max(25, Math.round(h * 0.85))}%` }}
                          className={`w-[2.5px] rounded-full shrink-0 transition-colors ${
                            playingAudioId === "draft_voice_preview"
                              ? isPrivacyChat
                                ? "bg-sky-300 animate-pulse"
                                : "bg-[#167BE0] animate-pulse"
                              : isPrivacyChat
                                ? "bg-sky-300/65"
                                : "bg-[#167BE0]/55"
                          }`}
                        />
                      ))}
                    </div>
                    <div
                      className={`text-[11px] tabular-nums leading-tight truncate mt-0.5 ${
                        isPrivacyChat ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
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
                    className={`w-9 h-9 flex items-center justify-center rounded-full shrink-0 transition-colors ${
                      isPrivacyChat
                        ? "text-slate-300 hover:bg-slate-700/60 hover:text-rose-400"
                        : "text-slate-500 hover:bg-slate-100 hover:text-rose-600"
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={translatingSend || sending}
                  onClick={() =>
                    dispatchVoiceMessage(
                      pendingVoice.base64,
                      pendingVoice.mimeType,
                      pendingVoice.durationSec,
                      pendingVoice.transcript || ""
                    )
                  }
                  aria-label={t.chatRoom.send}
                  className="w-12 h-12 rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(11,132,232,0.28)] transition-all disabled:opacity-50"
                >
                  <Send className="w-5 h-5 rtl:rotate-180" />
                </button>
              </div>

              {outboundTranslateEnabled && (
                <div
                  className={`rounded-2xl shadow-lg border p-2.5 space-y-2 ${
                    isPrivacyChat
                      ? "bg-[#242B38] border-slate-700/80"
                      : "bg-white border-slate-200/80"
                  }`}
                >
                  <div className={`px-0.5 text-xs font-semibold ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`}>
                    {t.chatRoom.chooseVoiceLanguage}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SUPPORTED_LANGUAGES.map((code) => (
                      <button
                        key={code}
                        type="button"
                        disabled={translatingSend || sending}
                        onClick={() => handleTranslateAndSendVoice(code)}
                        className={`min-h-[34px] px-2 py-1 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 truncate ${
                          isPrivacyChat
                            ? "bg-[#1B212C] hover:bg-[#167BE0] hover:text-white border-slate-700 text-slate-100"
                            : "bg-slate-50 hover:bg-[#167BE0] hover:text-white border-slate-200 text-slate-800"
                        }`}
                      >
                        {sendLabelMap[code]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : recording ? (
            <div
              className={`min-h-[48px] rounded-full shadow-[0_4px_18px_rgba(15,23,42,0.10)] border flex items-center justify-between gap-2 px-1.5 py-1.5 overflow-hidden ${
                isPrivacyChat
                  ? "bg-[#242B38] border-slate-700/80"
                  : "bg-white border-slate-200/80"
              }`}
            >
              <button
                type="button"
                onClick={cancelRecording}
                aria-label={t.profilePage.sections.cancelLabel}
                className={`w-9 h-9 flex items-center justify-center rounded-full shrink-0 transition-colors ${
                  isPrivacyChat
                    ? "text-slate-300 hover:bg-slate-700/60"
                    : "text-slate-500 hover:bg-slate-100"
                }`}
              >
                <X className="w-5 h-5" />
              </button>

              <div
                className={`flex-1 min-w-0 flex items-center justify-center gap-2 text-[13.5px] font-semibold tabular-nums ${
                  isPrivacyChat ? "text-rose-400" : "text-rose-600"
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                <span className="truncate">
                  {t.chatRoom.recording} · {formatDuration(recordSeconds)}
                </span>
              </div>

              <button
                type="button"
                onClick={stopRecording}
                className="h-9 px-3.5 rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-xs transition-all"
              >
                <Square className="w-3 h-3 fill-current shrink-0" />
                <span>{outboundTranslateEnabled ? t.chatRoom.nextButton : t.chatRoom.tapToStop}</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSendText} className="flex items-end gap-2">
              {/* Floating Pill Input Box */}
              <div
                className={`flex-1 min-w-0 min-h-[48px] rounded-[24px] shadow-[0_4px_18px_rgba(15,23,42,0.09)] border px-1.5 py-1.5 flex items-end gap-1 overflow-hidden ${
                  isPrivacyChat
                    ? "bg-[#242B38] border-slate-700/80"
                    : "bg-white border-slate-200/80"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setTrayMode((prev) =>
                      prev === "attachments" ? "none" : "attachments"
                    )
                  }
                  aria-label={t.chatRoom.attachmentsAria}
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    trayMode === "attachments"
                      ? isPrivacyChat
                        ? "bg-sky-500/20 text-sky-300"
                        : "bg-blue-50 text-[#167BE0]"
                      : isPrivacyChat
                        ? "text-slate-300 hover:bg-slate-700/60"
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
                    setComposerFocused(true);
                    if (trayMode === "attachments") setTrayMode("none");
                    if (pinnedToBottomRef.current && !searchOpen) {
                      keyboardScrollTimersRef.current.forEach((id) => window.clearTimeout(id));
                      keyboardScrollTimersRef.current = [0, 140, 340].map((delay) =>
                        window.setTimeout(() => {
                          if (!searchOpen && pinnedToBottomRef.current) {
                            scrollToLatestMessage("auto");
                          }
                        }, delay)
                      );
                    }
                  }}
                  onBlur={() => {
                    setComposerFocused(false);
                    if (textareaRef.current) {
                      syncDraftFromEl(textareaRef.current, {
                        allowEmptyDuringComposition: !isComposingRef.current,
                      });
                    }
                  }}
                  onInput={(e) => syncDraftFromEl(e.currentTarget)}
                  onChange={(e) => syncDraftFromEl(e.currentTarget)}
                  onKeyUp={(e) => {
                    if (e.key === "Backspace" || e.key === "Delete") {
                      if (!e.currentTarget.value) {
                        composingTextRef.current = "";
                      }
                      syncDraftFromEl(e.currentTarget, {
                        allowEmptyDuringComposition: true,
                      });
                    } else if (e.currentTarget.value.length > 0) {
                      syncDraftFromEl(e.currentTarget);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !isComposingRef.current &&
                      typeof window !== "undefined" &&
                      window.matchMedia("(pointer: fine)").matches
                    ) {
                      e.preventDefault();
                      handleSendText();
                    }
                  }}
                  placeholder={t.chatRoom.messagePlaceholder}
                  className={`flex-1 w-full min-w-0 min-h-[36px] max-h-[120px] py-[7px] px-1 bg-transparent ${fontClass} leading-[22px] placeholder:text-slate-400 resize-none overflow-y-auto break-words focus:outline-none ${
                    isPrivacyChat ? "text-slate-100" : "text-slate-900"
                  }`}
                />

                {draft.trim().length > 0 && outboundTranslateEnabled && (
                  <button
                    type="button"
                    disabled={translatingSend}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      if (textareaRef.current?.value) {
                        syncDraftFromEl(textareaRef.current);
                      }
                      setSendMenuOpen((v) => !v);
                    }}
                    aria-label={t.chatRoom.translate}
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      sendMenuOpen
                        ? "bg-[#167BE0] text-white"
                        : isPrivacyChat
                          ? "bg-sky-500/20 text-sky-300 hover:bg-sky-500/30"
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
                  aria-label={t.chatRoom.emojiAria}
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    trayMode === "emoji"
                      ? isPrivacyChat
                        ? "bg-sky-500/20 text-sky-300"
                        : "bg-blue-50 text-[#167BE0]"
                      : isPrivacyChat
                        ? "text-slate-300 hover:bg-slate-700/60"
                        : "text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  <Smile className="w-5 h-5" />
                </button>
              </div>

              {/* Right Circular SUR Blue Mic / Send Button (prevents blur so mobile keyboard stays open after sending) */}
              {draft.trim() ? (
                <button
                  type="button"
                  disabled={translatingSend}
                  onMouseDown={(e) => e.preventDefault()}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => void handleSendText()}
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
          <div
            className={`border-t px-4 py-4 shadow-inner ${
              isPrivacyChat
                ? "bg-[#1D222D] border-slate-800"
                : "bg-white border-slate-200/80"
            }`}
          >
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
                    : isPrivacyChat
                      ? "bg-slate-700 text-slate-300"
                      : "bg-slate-100 text-slate-500",
                  badge: outboundTranslateEnabled
                    ? t.profilePage.sections.onBadge
                    : t.profilePage.sections.offBadge,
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
                    <span
                      className={`text-[11px] font-medium text-center leading-tight ${
                        isPrivacyChat ? "text-slate-200" : "text-slate-700"
                      }`}
                    >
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
          <div
            className={`border-t px-4 py-3 ${
              isPrivacyChat
                ? "bg-[#1D222D] border-slate-800"
                : "bg-white border-slate-200/80"
            }`}
          >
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
                  className={`h-10 rounded-xl text-xl flex items-center justify-center transition-colors ${
                    isPrivacyChat ? "hover:bg-slate-700/60" : "hover:bg-slate-100"
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Rising SUR AI Assistant Drawer */}
        {trayMode === "sur_ai" && (
          <div
            className={`border-t px-4 py-3.5 space-y-2.5 ${
              isPrivacyChat
                ? "bg-[#1D222D] border-slate-800 text-slate-100"
                : "bg-white border-slate-200/80 text-slate-900"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className={`flex items-center gap-1.5 text-sm font-bold ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`}>
                <Sparkles className="w-4 h-4" />
                <span>{t.chatRoom.surAiTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => setTrayMode("none")}
                className={`p-1 rounded-full ${
                  isPrivacyChat
                    ? "hover:bg-slate-700 text-slate-300"
                    : "hover:bg-slate-100 text-slate-400"
                }`}
                aria-label={t.chatRoom.closeSurAiAria}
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
                className={`flex-1 min-w-0 h-10 px-3 rounded-xl border text-sm focus:outline-none ${
                  isPrivacyChat
                    ? "bg-[#242B38] border-slate-700 text-slate-100 focus:bg-[#2B3342]"
                    : "bg-slate-50 border-slate-200 text-slate-900 focus:bg-white"
                }`}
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
              <div
                className={`p-3 rounded-xl border space-y-2 ${
                  isPrivacyChat
                    ? "bg-[#242B38] border-slate-700"
                    : "bg-blue-50/70 border-blue-100"
                }`}
              >
                <p
                  className={`text-xs whitespace-pre-wrap leading-relaxed ${
                    isPrivacyChat ? "text-slate-100" : "text-slate-800"
                  }`}
                >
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
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                      isPrivacyChat
                        ? "bg-[#1B212C] border-slate-700 text-slate-100 hover:bg-slate-700"
                        : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
                    }`}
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
              onClick={() => {
                setPendingDeleteMediaMsg(null);
                setMediaModalOpen(false);
              }}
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
                onClick={() => {
                  setPendingDeleteMediaMsg(null);
                  setMediaTab(tab.id);
                }}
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

          {pendingDeleteMediaMsg && (
            <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-medium text-rose-700 truncate">
                {pendingDeleteMediaMsg.fileName ||
                  (pendingDeleteMediaMsg.type === "voice"
                    ? t.chatRoom.voiceMessage
                    : pendingDeleteMediaMsg.type === "video"
                      ? t.chatRoom.videoLabel
                      : t.chatRoom.photoLabel)}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={deletingMediaBusy}
                  onClick={() => setPendingDeleteMediaMsg(null)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold"
                >
                  {t.profilePage.sections.cancelLabel}
                </button>
                <button
                  type="button"
                  disabled={deletingMediaBusy}
                  onClick={async () => {
                    const target = pendingDeleteMediaMsg;
                    setDeletingMediaBusy(true);
                    try {
                      await handleDeleteSingleMessage(target);
                      setPendingDeleteMediaMsg(null);
                    } finally {
                      setDeletingMediaBusy(false);
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-70 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  {deletingMediaBusy ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Trash2 className="w-3 h-3" />
                  )}
                  <span>{t.chatRoom.actionDelete}</span>
                </button>
              </div>
            </div>
          )}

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
                        <div key={m.id} className="relative aspect-square">
                          <button
                            type="button"
                            onClick={() => ensureMediaDataUrl(m).catch(() => {})}
                            className="w-full h-full rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center gap-1 p-2 text-[#167BE0]"
                          >
                            <Download className="w-5 h-5" />
                            <span className="text-[10px] font-semibold">
                              {m.mediaQuality === "hd" ? t.chatRoom.qualityHd : t.chatRoom.qualityNormal}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={t.chatRoom.actionDelete}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPendingDeleteMediaMsg(m);
                            }}
                            className="absolute top-1.5 end-1.5 w-7 h-7 rounded-full bg-black/60 hover:bg-rose-600 text-white flex items-center justify-center shadow-sm transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    }
                    return m.type === "image" ? (
                      <div key={m.id} className="relative aspect-square">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingDeleteMediaMsg(null);
                            setMediaModalOpen(false);
                            setLightboxMenuOpen(false);
                            setLightboxMedia({ msg: m, src, kind: "image" });
                          }}
                          className="w-full h-full rounded-xl overflow-hidden bg-slate-100 block"
                        >
                          <img
                            src={src}
                            alt={m.fileName || t.chatRoom.photoLabel}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        <button
                          type="button"
                          aria-label={t.chatRoom.actionDelete}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteMediaMsg(m);
                          }}
                          className="absolute top-1.5 end-1.5 w-7 h-7 rounded-full bg-black/60 hover:bg-rose-600 text-white flex items-center justify-center shadow-sm transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div key={m.id} className="relative aspect-square">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingDeleteMediaMsg(null);
                            setMediaModalOpen(false);
                            setLightboxMenuOpen(false);
                            setLightboxMedia({ msg: m, src, kind: "video" });
                          }}
                          className="relative w-full h-full rounded-xl overflow-hidden bg-black block"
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
                        <button
                          type="button"
                          aria-label={t.chatRoom.actionDelete}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteMediaMsg(m);
                          }}
                          className="absolute top-1.5 end-1.5 w-7 h-7 rounded-full bg-black/60 hover:bg-rose-600 text-white flex items-center justify-center shadow-sm transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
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
                      <button
                        type="button"
                        aria-label={t.chatRoom.actionDelete}
                        onClick={() => setPendingDeleteMediaMsg(m)}
                        className="w-8 h-8 rounded-full text-rose-500 hover:bg-rose-50 flex items-center justify-center shrink-0 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <FileText className="w-5 h-5 text-[#167BE0] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {m.fileName || t.chatRoom.documentLabel}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatBytes(m.fileSize)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadMediaToDevice(m);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#167BE0] text-white text-xs font-semibold shrink-0 hover:bg-[#1268C4]"
                        >
                          {t.chatRoom.downloadFile}
                        </button>
                        <button
                          type="button"
                          aria-label={t.chatRoom.actionDelete}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteMediaMsg(m);
                          }}
                          className="w-8 h-8 rounded-full text-rose-500 hover:bg-rose-50 flex items-center justify-center shrink-0 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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
        <div className="fixed inset-0 z-[60] bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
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
              {directContacts
                .filter((u) => !(isGroup && groupDetails?.memberIds.includes(u.id)))
                .map((u) => {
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
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            clearPendingWallpaperChoice();
            setWallpaperOpen(false);
          }}
        >
          <div
            className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3.5 max-h-[85vh] overflow-y-auto sur-scroll pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                {pendingWallpaperChoice && (
                  <button
                    type="button"
                    onClick={clearPendingWallpaperChoice}
                    className="p-1.5 -ms-1 rounded-full hover:bg-slate-100 text-slate-600"
                    aria-label={t.profilePage.sections.backLabel}
                  >
                    <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                  </button>
                )}
                <h3 className="font-display font-bold text-base text-slate-900 truncate">
                  {pendingWallpaperChoice
                    ? t.chatRoom.wallpaperScopeTitle
                    : t.chatRoom.wallpaperTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  clearPendingWallpaperChoice();
                  setWallpaperOpen(false);
                }}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              ref={chatWallpaperInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                handlePickChatGalleryWallpaper(file);
              }}
            />

            {pendingWallpaperChoice ? (
              (() => {
                const previewStyle =
                  pendingWallpaperChoice.kind === "gallery_file"
                    ? getWallpaperDisplayStyle("custom", pendingWallpaperChoice.previewUrl)
                    : getWallpaperDisplayStyle(
                        pendingWallpaperChoice.bg,
                        effectiveCustomWallpaperUrl || customWallpaperUrl
                      );

                return (
                  <div className="space-y-3">
                    {/* Compact visual preview of chosen wallpaper */}
                    <div
                      className={`relative w-full h-24 rounded-2xl border border-slate-200/90 overflow-hidden flex items-end justify-between px-3 py-2 ${previewStyle.extraClass}`}
                      style={previewStyle.style}
                    >
                      {previewStyle.hasCustomPhoto && (
                        <div className="absolute inset-0 bg-slate-950/15 pointer-events-none" />
                      )}
                      <div className="relative z-10 px-2.5 py-1 rounded-xl rounded-es-xs bg-white/95 text-[11px] font-medium text-slate-800 shadow-xs max-w-[60%] truncate">
                        {peer.name}
                      </div>
                      <div className="relative z-10 px-2.5 py-1 rounded-xl rounded-ee-xs bg-[#DCEBFF] text-[11px] font-medium text-slate-900 shadow-xs">
                        SUR
                      </div>
                    </div>

                    {/* Two Scope Options: Only This Chat vs All Chats (Whole Phone) */}
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={applyingWallpaper}
                        onClick={() => void handleApplyWallpaperWithScope("this_chat")}
                        className="w-full p-3.5 rounded-2xl border border-[#167BE0]/30 bg-blue-50/45 hover:bg-blue-50 active:scale-[0.99] text-start flex items-center justify-between gap-3 transition-all disabled:opacity-60"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900">
                            {t.chatRoom.wallpaperOnlyThisChat}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            {t.chatRoom.wallpaperOnlyThisChatSub}
                          </div>
                        </div>
                        <span className="w-8 h-8 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0">
                          {applyingWallpaper ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={applyingWallpaper}
                        onClick={() => void handleApplyWallpaperWithScope("all_chats")}
                        className="w-full p-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.99] text-start flex items-center justify-between gap-3 transition-all disabled:opacity-60"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900">
                            {t.chatRoom.wallpaperAllChats}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            {t.chatRoom.wallpaperAllChatsSub}
                          </div>
                        </div>
                        <span className="w-8 h-8 rounded-full bg-slate-100 text-[#167BE0] flex items-center justify-center shrink-0">
                          {applyingWallpaper ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Users className="w-4 h-4" />
                          )}
                        </span>
                      </button>
                    </div>

                    {wallpaperError && (
                      <p className="text-[11px] text-rose-600 px-1">{wallpaperError}</p>
                    )}
                  </div>
                );
              })()
            ) : (
              (() => {
                const s = t.profilePage.sections;
                const bgLabelMap: Partial<Record<ChatBackgroundId, string>> = {
                  default: s.bgDefault,
                  soft_blue: s.bgSoftBlue,
                  cool_gray: s.bgCoolGray,
                  mint_tint: s.bgMintTint,
                  warm_sand: s.bgWarmSand,
                  soft_lavender: s.bgSoftLavender,
                  solid_blue: s.bgSolidBlue,
                  solid_teal: s.bgSolidTeal,
                  solid_plum: s.bgSolidPlum,
                  solid_slate: s.bgSolidSlate,
                  floral_blossom: s.bgFloralBlossom,
                  floral_botanical: s.bgFloralBotanical,
                  floral_lavender: s.bgFloralLavender,
                  floral_rose: s.bgFloralRose,
                };
                const previewCustomUrl = effectiveCustomWallpaperUrl || customWallpaperUrl;

                return (
                  <div className="space-y-3">
                    {/* Soft / Pastel Colors (4) */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500">
                        {s.wallpaperSoftGroup}
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {SOFT_WALLPAPERS.map((wp) => {
                          const active = effectiveChatBackground === wp.id;
                          return (
                            <button
                              key={wp.id}
                              type="button"
                              onClick={() => handleSelectWallpaperOption(wp.id)}
                              className={`p-1.5 rounded-xl border text-center space-y-1 transition-all ${
                                active
                                  ? "border-[#167BE0] ring-2 ring-[#167BE0]/20 bg-blue-50/30"
                                  : "border-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              <div
                                className="w-full h-7 rounded-lg border border-slate-200/80 flex items-center justify-center"
                                style={{ backgroundColor: wp.color }}
                              >
                                {active && <Check className="w-3.5 h-3.5 text-[#167BE0]" />}
                              </div>
                              <div className="text-[10.5px] font-medium text-slate-800 truncate">
                                {bgLabelMap[wp.id] || wp.id}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Solid Colors (4) */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500">
                        {s.wallpaperSolidGroup}
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {SOLID_WALLPAPERS.map((wp) => {
                          const active = effectiveChatBackground === wp.id;
                          return (
                            <button
                              key={wp.id}
                              type="button"
                              onClick={() => handleSelectWallpaperOption(wp.id)}
                              className={`p-1.5 rounded-xl border text-center space-y-1 transition-all ${
                                active
                                  ? "border-[#167BE0] ring-2 ring-[#167BE0]/20 bg-blue-50/30"
                                  : "border-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              <div
                                className="w-full h-7 rounded-lg border border-slate-200/50 flex items-center justify-center"
                                style={{ backgroundColor: wp.color }}
                              >
                                {active && <Check className="w-3.5 h-3.5 text-white" />}
                              </div>
                              <div className="text-[10.5px] font-medium text-slate-800 truncate">
                                {bgLabelMap[wp.id] || wp.id}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Floral Backgrounds (4) */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500">
                        {s.wallpaperFloralGroup}
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {FLORAL_WALLPAPERS.map((wp) => {
                          const active = effectiveChatBackground === wp.id;
                          return (
                            <button
                              key={wp.id}
                              type="button"
                              onClick={() => handleSelectWallpaperOption(wp.id)}
                              className={`p-1.5 rounded-xl border text-center space-y-1 transition-all ${
                                active
                                  ? "border-[#167BE0] ring-2 ring-[#167BE0]/20 bg-blue-50/30"
                                  : "border-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              <div
                                className="w-full h-10 rounded-lg border border-slate-200/80 bg-cover bg-center flex items-center justify-center"
                                style={{
                                  backgroundColor: wp.color,
                                  backgroundImage: wp.imageUrl
                                    ? `url("${wp.imageUrl}")`
                                    : undefined,
                                }}
                              >
                                {active && (
                                  <span className="w-4 h-4 rounded-full bg-[#167BE0] text-white flex items-center justify-center shadow-xs">
                                    <Check className="w-2.5 h-2.5" />
                                  </span>
                                )}
                              </div>
                              <div className="text-[10.5px] font-medium text-slate-800 truncate">
                                {bgLabelMap[wp.id] || wp.id}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Custom Photo from Phone Gallery */}
                    <div className="pt-1 space-y-1.5">
                      {previewCustomUrl ? (
                        <div
                          className={`p-1.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                            effectiveChatBackground === "custom"
                              ? "border-[#167BE0] bg-blue-50/40"
                              : "border-slate-200/80 bg-slate-50/70"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectWallpaperOption(
                                "custom",
                                effectiveCustomWallpaperName || s.customWallpaperLabel
                              )
                            }
                            className="flex-1 min-w-0 flex items-center gap-2.5 text-start"
                          >
                            <img
                              src={previewCustomUrl}
                              alt={s.customWallpaperLabel}
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200/80 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                                <span className="truncate">{s.customWallpaperLabel}</span>
                                {effectiveChatBackground === "custom" && (
                                  <Check className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                                )}
                              </div>
                              <div className="text-[10.5px] text-slate-500 truncate">
                                {effectiveCustomWallpaperName || s.customWallpaperLabel}
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => chatWallpaperInputRef.current?.click()}
                            className="min-h-[32px] px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[#167BE0] text-[11px] font-semibold shrink-0 transition-colors"
                          >
                            {s.changeWallpaperFromGallery}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => chatWallpaperInputRef.current?.click()}
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-[#167BE0] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                        >
                          <ImageIcon className="w-4 h-4 shrink-0" />
                          <span>{s.chooseWallpaperFromGallery}</span>
                        </button>
                      )}
                      {wallpaperError && (
                        <p className="text-[11px] text-rose-600 px-1">{wallpaperError}</p>
                      )}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* Group Profile & Info Screen (Members, Photo, Silence, Remove, Leave, Delete) */}
      {isGroup && groupProfileOpen && (
        <div className="fixed inset-0 z-50 bg-[#F5F7FB] flex flex-col">
          <header className="h-[58px] px-3 bg-[#167BE0] text-white flex items-center justify-between gap-2 shrink-0 pt-safe shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setGroupProfileOpen(false)}
                aria-label={t.profilePage.sections.backLabel}
                className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/15 flex items-center justify-center shrink-0"
              >
                <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
              </button>
              <h3 className="font-display font-bold text-[16.5px] truncate">
                {t.chatRoom.groupInfoTitle}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setGroupProfileOpen(false)}
              aria-label={t.profilePage.sections.closeLabel}
              className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/15 flex items-center justify-center shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          <input
            ref={groupPhotoInputRef}
            type="file"
            accept="image/*"
            onChange={handleUpdateGroupPhoto}
            className="hidden"
          />

          <div className="flex-1 overflow-y-auto sur-scroll pb-safe">
            <div className="max-w-lg mx-auto p-4 space-y-4">
              {/* Group Identity Card: Photo + Name + Meta */}
              <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col items-center text-center space-y-3">
                <div className="relative">
                  <button
                    type="button"
                    disabled={groupActionLoading}
                    onClick={() => groupPhotoInputRef.current?.click()}
                    aria-label={t.chatRoom.groupChangePhoto}
                    className="w-24 h-24 rounded-full bg-[#167BE0] text-white overflow-hidden flex items-center justify-center shadow-md border-4 border-blue-50 active:scale-95 transition-transform"
                  >
                    {groupAvatar ? (
                      <img
                        src={groupAvatar}
                        alt={groupDetails?.name || peer.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Users className="w-10 h-10" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={groupActionLoading}
                    onClick={() => groupPhotoInputRef.current?.click()}
                    aria-label={t.chatRoom.groupChangePhoto}
                    className="absolute bottom-0 end-0 w-8 h-8 rounded-full bg-[#167BE0] text-white border-2 border-white shadow-sm flex items-center justify-center hover:bg-[#1268C4]"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1">
                  <h2 className="font-display font-bold text-xl text-slate-900">
                    {groupDetails?.name || peer.name}
                  </h2>
                  <p className="text-xs font-medium text-slate-500">
                    {(groupDetails?.memberIds.length ?? 1)} {t.chats.membersCountLabel}
                    {(groupDetails?.createdAt || peer.createdAt) ? (
                      <>
                        {" · "}
                        {t.chatRoom.groupCreatedOn}{" "}
                        {new Date(groupDetails?.createdAt || peer.createdAt).toLocaleDateString(
                          locale,
                          { day: "numeric", month: "short", year: "numeric" }
                        )}
                      </>
                    ) : null}
                  </p>
                </div>
              </div>

              {/* Quick Settings: Silence / Mute + Add Members */}
              <div className="bg-white rounded-3xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden shadow-xs">
                <button
                  type="button"
                  onClick={() => void toggleMuteConversation()}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                        isMuted
                          ? "bg-[#167BE0] text-white"
                          : "bg-blue-50 text-[#167BE0]"
                      }`}
                    >
                      {isMuted ? <BellOff className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">
                        {t.chatRoom.groupSilenceToggle}
                      </div>
                      <div className="text-xs text-slate-500">
                        {t.chatRoom.groupSilenceDesc}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                      isMuted ? "bg-[#167BE0] justify-end" : "bg-slate-200 justify-start"
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedMemberIds([]);
                    setAddMembersOpen(true);
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-start hover:bg-slate-50 transition-colors"
                >
                  <span className="w-10 h-10 rounded-full bg-blue-50 text-[#167BE0] flex items-center justify-center shrink-0">
                    <UserPlus className="w-5 h-5" />
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {t.chatRoom.addMembersTitle}
                  </span>
                </button>
              </div>

              {/* Group Members List + Remove Member */}
              <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-xs">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                    {t.chatRoom.groupMembersTitle}
                  </span>
                  <span className="text-xs font-bold text-[#167BE0] tabular-nums">
                    {groupDetails?.members.length ?? groupDetails?.memberIds.length ?? 0}
                  </span>
                </div>

                {groupDetailsLoading && !groupDetails ? (
                  <div className="p-6 flex items-center justify-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin" />
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {(groupDetails?.members || [currentUser]).map((member) => {
                      const isSelf = member.id === currentUser.id;
                      const isCreator = Boolean(
                        groupDetails?.createdBy && member.id === groupDetails.createdBy
                      );
                      const canRemoveThisMember =
                        !isSelf &&
                        (!groupDetails?.createdBy ||
                          groupDetails.createdBy === currentUser.id);
                      return (
                        <div
                          key={member.id}
                          className="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              name={member.name}
                              src={getVisibleAvatar(member, currentUser.id, false)}
                              size="sm"
                              online={isTargetOnlineVisible(member, currentUser.id, false)}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-sm font-semibold text-slate-900 truncate">
                                  {member.name}
                                </span>
                                {isSelf && (
                                  <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                    {t.chatRoom.groupYouBadge}
                                  </span>
                                )}
                                {isCreator && (
                                  <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-md bg-blue-50 text-[#167BE0]">
                                    {t.chatRoom.groupAdminBadge}
                                  </span>
                                )}
                              </div>
                              {member.phone && (
                                <div
                                  className="text-xs text-slate-500 tabular-nums ltr-isolate truncate"
                                  dir="ltr"
                                >
                                  {member.phone}
                                </div>
                              )}
                            </div>
                          </div>

                          {canRemoveThisMember && (
                            <button
                              type="button"
                              disabled={groupActionLoading}
                              onClick={() => setRemoveMemberTarget(member)}
                              className="min-h-[34px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-50"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>{t.chatRoom.groupRemoveMember}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Danger Zone: Leave Group & Delete Entire Group */}
              <div className="bg-white rounded-3xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden shadow-xs">
                <button
                  type="button"
                  disabled={groupActionLoading}
                  onClick={() => setLeaveGroupConfirmOpen(true)}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-start text-amber-700 hover:bg-amber-50/70 transition-colors disabled:opacity-50"
                >
                  <span className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <LogOut className="w-5 h-5" />
                  </span>
                  <span className="text-sm font-semibold">{t.chatRoom.groupLeaveAction}</span>
                </button>

                <button
                  type="button"
                  disabled={groupActionLoading}
                  onClick={() => setDeleteGroupConfirmOpen(true)}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-start text-rose-600 hover:bg-rose-50/70 transition-colors disabled:opacity-50"
                >
                  <span className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <Trash2 className="w-5 h-5" />
                  </span>
                  <span className="text-sm font-semibold">{t.chatRoom.groupDeleteAction}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Peer Profile & Details Screen (1-to-1 Header Avatar/Name Tap) */}
      {!isGroup && peerProfileOpen && (
        <div className="fixed inset-0 z-50 bg-[#F5F7FB] flex flex-col">
          <header className="h-[58px] px-3 bg-[#167BE0] text-white flex items-center justify-between gap-2 shrink-0 pt-safe shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setPeerProfileOpen(false)}
                aria-label={t.profilePage.sections.backLabel}
                className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/15 flex items-center justify-center shrink-0"
              >
                <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
              </button>
              <h3 className="font-display font-bold text-[16.5px] truncate">
                {t.chatRoom.contactInfoTitle}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setPeerProfileOpen(false)}
              aria-label={t.profilePage.sections.closeLabel}
              className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/15 flex items-center justify-center shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto sur-scroll pb-safe">
            <div className="max-w-lg mx-auto p-4 space-y-4">
              {/* Peer Identity Card: Avatar left, Name + Phone (hide/show + copy) + User ID (copy) right, Last seen bottom */}
              {(() => {
                const rawPhone = typeof peer.phone === "string" ? peer.phone.trim() : "";
                const phoneHidden = !rawPhone || !peerLastSeenVisible;
                const maskedPhone = (() => {
                  if (!rawPhone) return "";
                  const safeCode =
                    typeof peer.countryCode === "string" ? peer.countryCode.trim() : "";
                  if (safeCode && rawPhone.startsWith(safeCode)) {
                    const local = rawPhone.slice(safeCode.length).trim();
                    return `${safeCode} ${local.slice(0, 2)}•••• •••`;
                  }
                  const visible = rawPhone.slice(0, Math.min(6, rawPhone.length));
                  return `${visible}•••• •••`;
                })();
                const handleCopyPeerField = async (
                  field: "phone" | "id",
                  value: string
                ) => {
                  if (!value) return;
                  try {
                    if (navigator.clipboard?.writeText) {
                      await navigator.clipboard.writeText(value);
                    } else {
                      const ta = document.createElement("textarea");
                      ta.value = value;
                      ta.style.position = "fixed";
                      ta.style.opacity = "0";
                      document.body.appendChild(ta);
                      ta.select();
                      document.execCommand("copy");
                      document.body.removeChild(ta);
                    }
                  } catch {
                    try {
                      const ta = document.createElement("textarea");
                      ta.value = value;
                      ta.style.position = "fixed";
                      ta.style.opacity = "0";
                      document.body.appendChild(ta);
                      ta.select();
                      document.execCommand("copy");
                      document.body.removeChild(ta);
                    } catch {
                      // Ignore clipboard failures in restricted webviews
                    }
                  }
                  setCopiedPeerField(field);
                  setTimeout(() => {
                    setCopiedPeerField((cur) => (cur === field ? null : cur));
                  }, 1800);
                };

                return (
                  <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-xs space-y-3">
                    <div className="flex items-center gap-3.5 text-start">
                      {/* Left: Profile Photo */}
                      {peerVisibleAvatar ? (
                        <button
                          type="button"
                          onClick={() => {
                            const dummyMsg: Message = {
                              id: `avatar_${peer.id}`,
                              conversationId: peer.id,
                              senderId: peer.id,
                              receiverId: currentUser.id,
                              type: "image",
                              text: peer.name,
                              mediaUrl: peerVisibleAvatar,
                              status: "seen",
                              createdAt: peer.createdAt || Date.now(),
                            };
                            setLightboxMenuOpen(false);
                            setLightboxMedia({
                              msg: dummyMsg,
                              src: peerVisibleAvatar,
                              kind: "image",
                            });
                          }}
                          aria-label={peer.name}
                          className="w-20 h-20 rounded-full overflow-hidden shadow-md border-3 border-blue-50 bg-slate-100 active:scale-95 transition-transform shrink-0"
                        >
                          <img
                            src={peerVisibleAvatar}
                            alt={peer.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : (
                        <div className="border-3 border-blue-50 rounded-full shadow-md shrink-0">
                          <Avatar name={peer.name} src="" size="lg" />
                        </div>
                      )}

                      {/* Right: Name, Phone (show/hide + copy), User ID (copy) */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <h2 className="font-display font-bold text-lg text-slate-900 truncate leading-tight">
                          {peer.name}
                        </h2>

                        {/* Phone Row */}
                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Phone className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                            <span
                              className={`text-[13px] font-medium truncate ${
                                phoneHidden
                                  ? "text-slate-400 italic"
                                  : "text-slate-800 tabular-nums ltr-isolate"
                              }`}
                              dir={phoneHidden ? undefined : "ltr"}
                            >
                              {phoneHidden
                                ? t.chats.hiddenFolderName
                                : showPeerPhone
                                  ? rawPhone
                                  : maskedPhone}
                            </span>
                          </div>
                          {!phoneHidden && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setShowPeerPhone((prev) => !prev)}
                                aria-label={showPeerPhone ? "Hide phone number" : "Show phone number"}
                                className={`min-h-[28px] min-w-[28px] rounded-lg flex items-center justify-center transition-colors ${
                                  showPeerPhone
                                    ? "bg-blue-50 text-[#167BE0]"
                                    : "bg-slate-100 hover:bg-slate-200/80 text-slate-600"
                                }`}
                              >
                                {showPeerPhone ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyPeerField("phone", rawPhone)}
                                aria-label={t.phoneLabel}
                                className={`min-h-[28px] min-w-[28px] rounded-lg flex items-center justify-center transition-colors ${
                                  copiedPeerField === "phone"
                                    ? "bg-emerald-50 text-emerald-600"
                                    : "bg-slate-100 hover:bg-slate-200/80 text-slate-600"
                                }`}
                              >
                                {copiedPeerField === "phone" ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>

                        {/* User ID Row */}
                        <div className="flex items-center justify-between gap-1.5 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 shrink-0">
                              ID
                            </span>
                            <span
                              className="text-[11.5px] font-mono font-medium text-slate-600 truncate ltr-isolate"
                              dir="ltr"
                            >
                              {peer.id}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopyPeerField("id", peer.id)}
                            aria-label={t.profilePage.userIdLabel}
                            className={`min-h-[28px] min-w-[28px] rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                              copiedPeerField === "id"
                                ? "bg-emerald-50 text-emerald-600"
                                : "bg-slate-100 hover:bg-slate-200/80 text-slate-600"
                            }`}
                          >
                            {copiedPeerField === "id" ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Bottom: Last Seen */}
                    {statusText && (
                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500">
                        {peerOnlineVisible && (
                          <span className="w-2 h-2 rounded-full bg-[#1FD142] shrink-0" />
                        )}
                        <span>{statusText}</span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Bio / Status Card */}
              <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-xs space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#167BE0]">
                  {t.chatRoom.bioLabel}
                </div>
                <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                  {peer.status && peer.status.trim() ? peer.status : "Available on SUR"}
                </p>
              </div>

              {/* Shared Media Card */}
              <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="px-4 py-3 flex items-center justify-between border-b border-slate-100">
                  <h4 className="font-display font-bold text-sm text-slate-900">
                    {t.chatRoom.sharedMediaTitle}
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setPeerProfileOpen(false);
                      setMediaTab("album");
                      setMediaModalOpen(true);
                    }}
                    className="text-xs font-semibold text-[#167BE0] hover:underline"
                  >
                    {t.chatRoom.viewAllMedia}
                  </button>
                </div>

                {albumMessages.length > 0 && (
                  <div className="p-3 grid grid-cols-3 gap-1.5 border-b border-slate-100">
                    {albumMessages.slice(-6).reverse().map((item) => {
                      const src = getMediaDataUrl(item);
                      const idxInAlbum = albumMessages.findIndex((m) => m.id === item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            void openAlbumLightbox(
                              albumMessages,
                              idxInAlbum >= 0 ? idxInAlbum : 0
                            )
                          }
                          className="relative aspect-square rounded-xl overflow-hidden bg-slate-100"
                        >
                          {src ? (
                            item.type === "video" ? (
                              <>
                                <video
                                  src={src}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                                  <Play className="w-5 h-5 text-white fill-current" />
                                </span>
                              </>
                            ) : (
                              <img
                                src={src}
                                alt={item.fileName || t.chatRoom.photoLabel}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            )
                          ) : (
                            <span className="w-full h-full flex items-center justify-center text-slate-400">
                              <ImageIcon className="w-5 h-5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-4 divide-x divide-slate-100 rtl:divide-x-reverse">
                  {(
                    [
                      ["album", t.chatRoom.mediaAlbum, albumMessages.length, ImageIcon],
                      ["voice", t.chatRoom.mediaVoice, voiceMessages.length, Mic],
                      ["files", t.chatRoom.mediaFiles, fileMessages.length, FileText],
                      ["links", t.chatRoom.mediaLinks, linkItems.length, Link2],
                    ] as const
                  ).map(([tabKey, label, count, IconComp]) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => {
                        setPeerProfileOpen(false);
                        setMediaTab(tabKey);
                        setMediaModalOpen(true);
                      }}
                      className="py-3 px-2 flex flex-col items-center gap-1 hover:bg-slate-50 transition-colors"
                    >
                      <IconComp className="w-4 h-4 text-[#167BE0]" />
                      <span className="text-[11px] font-semibold text-slate-700 truncate max-w-full">
                        {label}
                      </span>
                      <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                        {count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Remove Group Member Confirmation */}
      {removeMemberTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/45 flex items-center justify-center p-5"
          onClick={() => setRemoveMemberTarget(null)}
        >
          <div
            className="w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <UserMinus className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="font-display font-bold text-base text-slate-900">
                {removeMemberTarget.name}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {t.chatRoom.groupRemoveConfirm}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setRemoveMemberTarget(null)}
                className="min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold"
              >
                {t.profilePage.sections.cancelLabel}
              </button>
              <button
                type="button"
                disabled={groupActionLoading}
                onClick={() => void handleConfirmRemoveMember()}
                className="min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {t.chatRoom.groupRemoveMember}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leave Group Confirmation */}
      {leaveGroupConfirmOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/45 flex items-center justify-center p-5"
          onClick={() => setLeaveGroupConfirmOpen(false)}
        >
          <div
            className="w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <LogOut className="w-6 h-6" />
            </div>
            <p className="font-display font-bold text-base text-slate-900">
              {t.chatRoom.groupLeaveConfirm}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setLeaveGroupConfirmOpen(false)}
                className="min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold"
              >
                {t.profilePage.sections.cancelLabel}
              </button>
              <button
                type="button"
                disabled={groupActionLoading}
                onClick={() => void handleConfirmLeaveGroup()}
                className="min-h-[42px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {t.chatRoom.groupLeaveAction}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Entire Group Confirmation */}
      {deleteGroupConfirmOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/45 flex items-center justify-center p-5"
          onClick={() => setDeleteGroupConfirmOpen(false)}
        >
          <div
            className="w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <p className="font-display font-bold text-base text-slate-900">
              {t.chatRoom.groupDeleteConfirm}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteGroupConfirmOpen(false)}
                className="min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold"
              >
                {t.profilePage.sections.cancelLabel}
              </button>
              <button
                type="button"
                disabled={groupActionLoading}
                onClick={() => void handleConfirmDeleteGroup()}
                className="min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {t.chatRoom.deleteContactConfirmBtn}
              </button>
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

      {/* Privacy Chat Settings Modal (includes ON/OFF toggle & Auto-Delete Timer inside Privacy Chat) */}
      {privacyChatModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-base text-slate-900 truncate">
                    {t.chatRoom.menuPrivacyChat}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPrivacyChatModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 shrink-0"
                aria-label={t.profilePage.sections.closeLabel}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              {t.chatRoom.privacyChatModalDesc}
            </p>

            {/* Privacy Chat ON/OFF Toggle */}
            <button
              type="button"
              disabled={menuActionLoading}
              onClick={() => setPrivacyChatEnabled(!isPrivacyChat)}
              className={`w-full min-h-[48px] px-4 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                isPrivacyChat
                  ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                  : "bg-slate-50 border-slate-200 text-slate-800"
              }`}
            >
              <span className="flex items-center gap-2.5 text-sm font-semibold">
                <Lock className={`w-4 h-4 ${isPrivacyChat ? "text-emerald-600" : "text-slate-400"}`} />
                <span>{t.chatRoom.privacyChatToggleLabel}</span>
              </span>
              <span
                className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                  isPrivacyChat ? "bg-emerald-600 justify-end" : "bg-slate-300 justify-start"
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </span>
            </button>

            {/* Auto-Delete Timer inside Privacy Chat (Default: On Exit + Optional 24h / 7d) */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 px-0.5">
                <Clock className="w-3.5 h-3.5 text-[#167BE0]" />
                <span>{t.chatRoom.privacyAutoDeleteLabel}</span>
              </div>

              {/* Primary Default Option: Delete Immediately on Exit */}
              <button
                type="button"
                disabled={menuActionLoading}
                onClick={() => handleSetAutoDelete("on_exit")}
                className={`w-full p-3 rounded-2xl border flex items-center justify-between gap-2.5 text-start transition-colors ${
                  autoDeleteMode === "on_exit"
                    ? "bg-blue-50 border-[#167BE0] text-[#167BE0]"
                    : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800"
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-bold leading-snug">
                    {t.chatRoom.autoDeleteOnExit}
                  </div>
                  <div className="text-[11px] text-slate-500 leading-snug">
                    {t.chatRoom.autoDeleteOnExitDesc}
                  </div>
                </div>
                {autoDeleteMode === "on_exit" && (
                  <Check className="w-4 h-4 text-[#167BE0] shrink-0" />
                )}
              </button>

              {/* Optional Timed Choices: 24 Hours & 7 Days */}
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "24h", label: t.chatRoom.autoDelete24h },
                    { id: "7d", label: t.chatRoom.autoDelete7d },
                  ] as Array<{ id: AutoDeleteDuration; label: string }>
                ).map((opt) => {
                  const selected = autoDeleteMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={menuActionLoading}
                      onClick={() => handleSetAutoDelete(opt.id)}
                      className={`min-h-[44px] px-3.5 rounded-2xl border flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${
                        selected
                          ? "bg-blue-50 border-[#167BE0] text-[#167BE0]"
                          : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800"
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {selected && <Check className="w-4 h-4 text-[#167BE0] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPrivacyChatModalOpen(false)}
              className="w-full min-h-[42px] rounded-2xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-sm font-semibold transition-colors"
            >
              {t.chatRoom.privacyChatDoneBtn}
            </button>
          </div>
        </div>
      )}

      {/* Report Confirmation Modal */}
      {reportConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-5">
          <div className="w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-3.5 shadow-xl">
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <Flag className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="font-display font-bold text-base text-slate-900">
                {t.chatRoom.reportConfirmTitle}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {t.chatRoom.reportConfirmDesc}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setReportConfirmOpen(false)}
                className="min-h-[42px] rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold"
              >
                {t.profilePage.sections.no}
              </button>
              <button
                type="button"
                disabled={menuActionLoading}
                onClick={handleConfirmReport}
                className="min-h-[42px] rounded-xl bg-amber-600 text-white text-sm font-semibold disabled:opacity-50"
              >
                {t.chatRoom.reportSubmit}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Block / Unblock Confirmation Modal */}
      {blockConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-5">
          <div className="w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-3.5 shadow-xl">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Ban className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="font-display font-bold text-base text-slate-900">
                {isBlockedPeer
                  ? t.chatRoom.unblockConfirmTitle
                  : t.chatRoom.blockConfirmTitle}
              </p>
              {!isBlockedPeer && (
                <p className="text-xs text-slate-500 leading-relaxed">
                  {t.chatRoom.blockConfirmDesc}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setBlockConfirmOpen(false)}
                className="min-h-[42px] rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold"
              >
                {t.profilePage.sections.no}
              </button>
              <button
                type="button"
                disabled={menuActionLoading}
                onClick={handleConfirmToggleBlock}
                className="min-h-[42px] rounded-xl bg-rose-600 text-white text-sm font-semibold disabled:opacity-50"
              >
                {isBlockedPeer ? t.chatRoom.menuUnblock : t.chatRoom.menuBlock}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2-Tap Delete Contact Confirmation Modal */}
      {deleteContactConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-5">
          <div className="w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-3.5 shadow-xl">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <UserMinus className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="font-display font-bold text-base text-slate-900">
                {t.chatRoom.deleteContactConfirmTitle}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {t.chatRoom.deleteContactConfirmDesc}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setDeleteContactConfirmOpen(false)}
                className="min-h-[42px] rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold"
              >
                {t.profilePage.sections.no}
              </button>
              <button
                type="button"
                disabled={menuActionLoading}
                onClick={handleConfirmDeleteContact}
                className="min-h-[42px] rounded-xl bg-rose-600 text-white text-sm font-semibold disabled:opacity-50"
              >
                {t.chatRoom.deleteContactConfirmBtn}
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

      {/* Multi-Photo / Video Gallery Preview + Bottom Action Bar ([Thumb] [Caption + small HD] [small (1)] [Send]) */}
      {pendingBatch && (() => {
        const activeItem =
          pendingBatch.items[pendingBatch.activeIdx] || pendingBatch.items[0];
        if (!activeItem) return null;
        const activeVariant =
          activeItem.variants[pendingBatch.selectedQuality] || activeItem.variants.normal;
        const previewSrc = activeVariant?.dataUrl || activeItem.previewObjectUrl;
        const isAnyWait = pendingBatch.items.some(
          (it) => it.compressing && !it.variants[pendingBatch.selectedQuality]
        );
        const totalSizeBytes = pendingBatch.items.reduce(
          (acc, it) =>
            acc +
            (it.variants[pendingBatch.selectedQuality]?.sizeBytes ??
              it.variants.normal?.sizeBytes ??
              0),
          0
        );

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col">
            {/* Compact Top Header */}
            <header className="h-14 px-3 flex items-center justify-between text-white shrink-0 pt-safe">
              <button
                type="button"
                onClick={handleClosePendingBatch}
                aria-label={t.profilePage.sections.closeLabel}
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 text-xs font-medium text-white/90">
                <span className="tabular-nums">
                  {pendingBatch.activeIdx + 1} / {pendingBatch.items.length}
                </span>
                <span className="text-white/40">·</span>
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-semibold tabular-nums">
                  {pendingBatch.selectedQuality === "hd"
                    ? t.chatRoom.qualityHd
                    : t.chatRoom.qualityNormal}
                  {totalSizeBytes > 0 ? ` · ${formatBytes(totalSizeBytes)}` : ""}
                </span>
                {pendingBatch.viewOnce && (
                  <span className="px-2 py-0.5 rounded-full bg-[#167BE0] text-white text-[10.5px] font-semibold inline-flex items-center gap-1">
                    <ViewOnceIcon className="w-3.5 h-3.5" />
                    <span>{t.chatRoom.viewOnce}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => addMoreGalleryInputRef.current?.click()}
                  aria-label={t.chatRoom.addMoreMedia}
                  className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
                >
                  <Plus className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveBatchItem(pendingBatch.activeIdx)}
                  aria-label={t.chatRoom.actionDelete}
                  className="w-10 h-10 rounded-full bg-white/10 hover:bg-rose-500/80 flex items-center justify-center transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Main Photo / Video Preview */}
            <div className="flex-1 min-h-0 flex items-center justify-center p-3 relative">
              {activeItem.kind === "image" ? (
                <img
                  src={previewSrc}
                  alt={activeItem.fileName}
                  className="max-h-full max-w-full rounded-2xl object-contain"
                />
              ) : (
                <video
                  controls
                  playsInline
                  src={previewSrc}
                  className="max-h-full max-w-full rounded-2xl object-contain"
                />
              )}

              {activeItem.compressing && (
                <div className="absolute bottom-5 start-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 text-white text-xs font-medium inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                  <span>
                    {t.chatRoom.compressingMedia}
                    {activeItem.kind === "video" && activeItem.progressPct > 0
                      ? ` ${activeItem.progressPct}%`
                      : ""}
                  </span>
                </div>
              )}

              {activeItem.error && (
                <div className="absolute top-4 inset-x-4 max-w-sm mx-auto px-3 py-2 rounded-xl bg-rose-600/90 text-white text-xs text-center">
                  {activeItem.error}
                </div>
              )}
            </div>

            {/* Multi-Selection Thumbnail Strip (shown cleanly when 2+ items selected) */}
            {pendingBatch.items.length > 1 && (
              <div className="px-3 pb-2 flex items-center gap-2 overflow-x-auto sur-scroll shrink-0 justify-center">
                {pendingBatch.items.map((item, idx) => {
                  const isActive = idx === pendingBatch.activeIdx;
                  const thumbUrl =
                    item.variants.normal?.dataUrl ||
                    item.variants.hd?.dataUrl ||
                    item.previewObjectUrl;
                  return (
                    <div key={item.id} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPendingBatch((prev) =>
                            prev ? { ...prev, activeIdx: idx } : prev
                          )
                        }
                        className={`w-11 h-11 rounded-xl overflow-hidden border-2 transition-all block ${
                          isActive
                            ? "border-[#167BE0] scale-105"
                            : "border-white/25 opacity-75 hover:opacity-100"
                        }`}
                      >
                        {item.kind === "image" ? (
                          <img
                            src={thumbUrl}
                            alt={item.fileName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <video
                            muted
                            playsInline
                            src={thumbUrl}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveBatchItem(idx)}
                        aria-label={t.chatRoom.actionDelete}
                        className="absolute -top-1 -end-1 w-4 h-4 rounded-full bg-slate-900/90 border border-white/40 text-white flex items-center justify-center"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                })}
                {pendingBatch.items.length < 20 && (
                  <button
                    type="button"
                    onClick={() => addMoreGalleryInputRef.current?.click()}
                    aria-label={t.chatRoom.addMoreMedia}
                    className="w-11 h-11 rounded-xl border border-dashed border-white/40 bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* Screenshot-2 Styled Compact Bottom Action Bar */}
            <div className="px-3 pt-1.5 pb-4 pb-safe bg-gradient-to-t from-black/95 via-black/75 to-transparent shrink-0">
              {pendingBatch.viewOnce && (
                <div className="mb-2 flex justify-center">
                  <span className="px-3 py-0.5 rounded-full bg-white/10 border border-white/15 text-white/90 text-[11px] font-medium">
                    {t.chatRoom.viewOnceProtectedNotice}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2 max-w-xl mx-auto">
                {/* Active Thumbnail Preview + Tap to Add More */}
                <button
                  type="button"
                  onClick={() => addMoreGalleryInputRef.current?.click()}
                  aria-label={t.chatRoom.addMoreMedia}
                  className="relative w-10 h-10 rounded-xl overflow-hidden border border-white/30 bg-white/10 shrink-0"
                >
                  {activeItem.kind === "image" ? (
                    <img
                      src={previewSrc}
                      alt={activeItem.fileName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <video
                      muted
                      playsInline
                      src={previewSrc}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span className="absolute bottom-0 end-0 w-4 h-4 rounded-tl-md bg-black/70 text-white flex items-center justify-center">
                    <Plus className="w-2.5 h-2.5" />
                  </span>
                </button>

                {/* White Caption Pill with Small HD Toggle Inside */}
                <div className="flex-1 min-w-0 h-10 rounded-full bg-white ps-3.5 pe-1.5 flex items-center gap-1.5 shadow-sm">
                  <input
                    type="text"
                    value={pendingBatch.caption}
                    disabled={pendingBatch.viewOnce}
                    onChange={(e) =>
                      setPendingBatch((prev) =>
                        prev ? { ...prev, caption: e.target.value } : prev
                      )
                    }
                    placeholder={
                      pendingBatch.viewOnce
                        ? t.chatRoom.viewOnce
                        : t.chatRoom.captionPlaceholder
                    }
                    className="flex-1 min-w-0 bg-transparent text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={handleToggleBatchHd}
                    aria-pressed={pendingBatch.selectedQuality === "hd"}
                    className={`h-6 px-1.5 rounded-md text-[10px] font-extrabold tracking-tight border shrink-0 transition-all ${
                      pendingBatch.selectedQuality === "hd"
                        ? "bg-[#167BE0] text-white border-[#167BE0] shadow-xs"
                        : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/80"
                    }`}
                  >
                    {t.chatRoom.qualityHd}
                  </button>
                </div>

                {/* Small View Once (1) Button Between HD & Send */}
                <button
                  type="button"
                  onClick={handleToggleBatchViewOnce}
                  aria-pressed={pendingBatch.viewOnce}
                  aria-label={t.chatRoom.viewOnce}
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all ${
                    pendingBatch.viewOnce
                      ? "bg-[#167BE0] text-white ring-2 ring-white/80 shadow-md"
                      : "bg-white/15 text-white/90 hover:bg-white/25"
                  }`}
                >
                  <ViewOnceIcon className="w-4 h-4" />
                </button>

                {/* Circular SUR Blue Send Button with Multi-Item Count */}
                <button
                  type="button"
                  disabled={sending || isAnyWait}
                  onClick={handleSendPendingBatch}
                  aria-label={t.chatRoom.send}
                  className="relative w-10 h-10 rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 disabled:opacity-50 text-white flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(22,123,224,0.45)] transition-all"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 rtl:rotate-180" />
                  )}
                  {pendingBatch.items.length > 1 && (
                    <span className="absolute -top-1 -end-1 min-w-[17px] h-[17px] px-1 rounded-full bg-white text-[#167BE0] text-[10px] font-bold flex items-center justify-center shadow-xs tabular-nums">
                      {pendingBatch.items.length}
                    </span>
                  )}
                </button>
              </div>
              {!pendingBatch.viewOnce && (
                <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-white/75">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>{t.chatRoom.mediaRetention30dNotice}</span>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Reaction & Action Sheet (Single tap shows reactions + actions; 3-dot menu hides reactions; hidden when count > 1) */}
      {contextMenuMsg && selectedMsgIds.length <= 1 && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setContextMenuMsg(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-4 space-y-2 pb-safe shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Emoji Reaction Bar (shown on single tap only; omitted from 3-dot menu) */}
            {contextMenuMode === "tap" && (
            <div className="rounded-2xl bg-slate-50 px-2 py-2 space-y-2">
              <div className="flex items-center justify-between gap-1">
                {QUICK_REACTION_EMOJIS.map((emoji) => {
                  const currentEmoji =
                    messageReactions[contextMenuMsg.id]?.[currentUser.id] ??
                    contextMenuMsg.reactions?.[currentUser.id];
                  const selected = currentEmoji === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      aria-label={emoji}
                      onClick={() => {
                        handleToggleMessageReaction(contextMenuMsg.id, emoji);
                        setContextMenuMsg(null);
                      }}
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-[22px] leading-none transition-all active:scale-125 ${
                        selected
                          ? "bg-[#167BE0]/12 ring-2 ring-[#167BE0] scale-105"
                          : "hover:bg-slate-200/70"
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label="+"
                  onClick={() => setReactionPickerExpanded((prev) => !prev)}
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    reactionPickerExpanded
                      ? "bg-[#167BE0] text-white"
                      : "bg-slate-200/80 text-slate-600 hover:bg-slate-300/80"
                  }`}
                >
                  {reactionPickerExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                </button>
              </div>

              {reactionPickerExpanded && (
                <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-200/70">
                  {EXTRA_REACTION_EMOJIS.map((emoji) => {
                    const currentEmoji =
                      messageReactions[contextMenuMsg.id]?.[currentUser.id] ??
                      contextMenuMsg.reactions?.[currentUser.id];
                    const selected = currentEmoji === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        aria-label={emoji}
                        onClick={() => {
                          handleToggleMessageReaction(contextMenuMsg.id, emoji);
                          setContextMenuMsg(null);
                        }}
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-[20px] leading-none transition-all active:scale-125 ${
                          selected
                            ? "bg-[#167BE0]/12 ring-2 ring-[#167BE0] scale-105"
                            : "hover:bg-slate-200/70"
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            )}

            {contextMenuMsg.viewOnce ? (
              <div className="divide-y divide-slate-100">
                <button
                  type="button"
                  onClick={() => handleDeleteSingleMessage(contextMenuMsg)}
                  className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-rose-600 hover:bg-rose-50 rounded-xl"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.chatRoom.actionDelete}</span>
                </button>
              </div>
            ) : contextMenuMsg.type === "image" || contextMenuMsg.type === "video" ? (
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

      {/* Fullscreen Photo & Video Viewer (supports Multi-Photo/Video Album Swipe + Filmstrip + 3-Dot Menu) */}
      {lightboxMedia && (() => {
        const albumItems = lightboxMedia.albumItems || [];
        const isAlbum = albumItems.length > 1;
        const albumIdx = lightboxMedia.albumIndex ?? 0;
        const isVideoLightbox = lightboxMedia.kind === "video";
        const showChrome = lightboxUiVisible || lightboxMenuOpen || isVideoLightbox;

        return (
          <div
            className="fixed inset-0 z-[70] bg-black overflow-hidden select-none"
            onClick={() => {
              setLightboxMenuOpen(false);
              setLightboxUiVisible(true);
              setLightboxReactionExpanded(false);
              setLightboxError("");
              setLightboxMedia(null);
            }}
          >
            {/* Edge-to-edge Full-Screen Media Canvas (Zero cropping, full width/height fit) */}
            <div
              className={`absolute inset-0 w-full h-full flex items-center justify-center ${
                isVideoLightbox
                  ? isAlbum
                    ? "px-0 pt-[calc(env(safe-area-inset-top,0px)+3.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+7.75rem)]"
                    : "px-0 pt-[calc(env(safe-area-inset-top,0px)+3.5rem)] pb-[calc(env(safe-area-inset-bottom,0px)+4rem)]"
                  : "p-0"
              }`}
              onClick={(e) => {
                e.stopPropagation();
                if (lightboxMenuOpen) {
                  setLightboxMenuOpen(false);
                  return;
                }
                if (!isVideoLightbox) {
                  setLightboxUiVisible((v) => !v);
                }
              }}
              onTouchStart={(e) => {
                if (!isAlbum || e.touches.length !== 1) return;
                lightboxTouchStartRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                };
              }}
              onTouchEnd={(e) => {
                if (!isAlbum || !lightboxTouchStartRef.current || e.changedTouches.length !== 1) return;
                const dx = e.changedTouches[0].clientX - lightboxTouchStartRef.current.x;
                const dy = e.changedTouches[0].clientY - lightboxTouchStartRef.current.y;
                lightboxTouchStartRef.current = null;
                if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                  if (dx < 0 && albumIdx < albumItems.length - 1) {
                    navigateAlbumLightbox(albumIdx + 1);
                  } else if (dx > 0 && albumIdx > 0) {
                    navigateAlbumLightbox(albumIdx - 1);
                  }
                }
              }}
            >
              {isAlbum && albumIdx > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigateAlbumLightbox(albumIdx - 1);
                  }}
                  aria-label="Previous"
                  className={`absolute start-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs transition-opacity duration-200 ${
                    showChrome ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              {lightboxMedia.loading || !lightboxMedia.src ? (
                <div className="flex flex-col items-center gap-2 text-white/80">
                  <Loader2 className="w-8 h-8 animate-spin" />
                </div>
              ) : lightboxMedia.kind === "image" ? (
                <img
                  key={lightboxMedia.msg.id}
                  src={lightboxMedia.src}
                  alt={lightboxMedia.msg.fileName || t.chatRoom.photoLabel}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <video
                  key={lightboxMedia.msg.id}
                  src={lightboxMedia.src}
                  controls
                  autoPlay
                  playsInline
                  onClick={(e) => e.stopPropagation()}
                  className="w-full h-full object-contain"
                />
              )}

              {isAlbum && albumIdx < albumItems.length - 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigateAlbumLightbox(albumIdx + 1);
                  }}
                  aria-label="Next"
                  className={`absolute end-2 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs transition-opacity duration-200 ${
                    showChrome ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Translucent Floating Header */}
            <header
              className={`absolute top-0 inset-x-0 z-20 px-3 pt-safe pb-3 bg-gradient-to-b from-black/85 via-black/55 to-transparent transition-opacity duration-200 ${
                showChrome ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-h-12 pt-1 flex items-center gap-2 text-white">
                <button
                  type="button"
                  onClick={() => {
                    setLightboxMenuOpen(false);
                    setLightboxUiVisible(true);
                    setLightboxReactionExpanded(false);
                    setLightboxError("");
                    setLightboxMedia(null);
                  }}
                  aria-label={t.profilePage.sections.closeLabel}
                  className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>

                <div className="flex-1 min-w-0 flex items-center justify-end gap-2">
                  <div className="min-w-0 flex items-center justify-end gap-1.5 text-[11px] leading-tight text-white/95 font-medium drop-shadow-sm text-end">
                    <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="line-clamp-2">
                      {t.chatRoom.mediaRetention30dShort}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={lightboxDownloading}
                    onClick={() =>
                      handleDownloadMediaToDevice(
                        lightboxMedia.msg,
                        lightboxMedia.src
                      )
                    }
                    aria-label={t.chatRoom.downloadFile}
                    title={t.chatRoom.downloadFile}
                    className="w-9 h-9 rounded-full bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-75 text-white flex items-center justify-center shadow-sm shrink-0"
                  >
                    {lightboxDownloading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxMenuOpen((v) => !v)}
                    aria-label={t.chatRoom.mediaActionsAria}
                    className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs flex items-center justify-center shrink-0"
                  >
                    <MoreVertical className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {isAlbum && (
                <div className="mt-1 flex justify-center pointer-events-none">
                  <span className="px-2.5 py-0.5 rounded-full bg-black/50 text-[11px] font-semibold text-white/95 tabular-nums backdrop-blur-xs">
                    {albumIdx + 1} / {albumItems.length}
                  </span>
                </div>
              )}

              {lightboxMenuOpen && (
                <div className="absolute end-3 top-[calc(env(safe-area-inset-top,0px)+3.5rem)] z-30 w-48 rounded-2xl bg-white text-slate-900 shadow-2xl py-1.5 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setLightboxMenuOpen(false);
                      handleDownloadMediaToDevice(
                        lightboxMedia.msg,
                        lightboxMedia.src
                      );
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

            {/* Translucent Floating Bottom Bar (Album Filmstrip + Emoji Reactions) */}
            <div
              className={`absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-black/90 via-black/60 to-transparent pt-4 pb-safe transition-opacity duration-200 ${
                showChrome ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {(actionToast || lightboxError) && (
                <div className="px-4 pb-2 flex justify-center">
                  <span
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium shadow-lg backdrop-blur-md ${
                      lightboxError
                        ? "bg-rose-600/90 text-white"
                        : "bg-slate-900/90 text-white border border-white/15"
                    }`}
                  >
                    {lightboxError || actionToast}
                  </span>
                </div>
              )}

              {/* Album Filmstrip Thumbnail Switcher */}
              {isAlbum && (
                <div className="px-3 pb-2.5 flex items-center justify-center gap-1.5 overflow-x-auto no-scrollbar">
                  {albumItems.map((it, idx) => {
                    const thumbSrc = getMediaDataUrl(it);
                    const isActive = idx === albumIdx;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => navigateAlbumLightbox(idx)}
                        className={`relative w-11 h-11 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${
                          isActive
                            ? "border-[#167BE0] scale-105 opacity-100"
                            : "border-white/15 opacity-65 hover:opacity-95"
                        }`}
                      >
                        {thumbSrc ? (
                          it.type === "video" ? (
                            <video
                              src={thumbSrc}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <img
                              src={thumbSrc}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          )
                        ) : (
                          <span className="w-full h-full bg-slate-800 text-white/70 flex items-center justify-center">
                            {it.type === "video" ? (
                              <Video className="w-4 h-4" />
                            ) : (
                              <ImageIcon className="w-4 h-4" />
                            )}
                          </span>
                        )}
                        {it.type === "video" && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                            <Play className="w-3.5 h-3.5 fill-current" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Quick Reaction Emoji Bar (same emojis as text messages) */}
              {!lightboxMedia.msg.viewOnce && (
                <div className="px-3 pb-3 flex justify-center">
                  <div className="w-full max-w-sm rounded-2xl bg-black/55 border border-white/15 backdrop-blur-md px-2 py-1.5 space-y-2 shadow-xl">
                    <div className="flex items-center justify-between gap-1">
                      {QUICK_REACTION_EMOJIS.map((emoji) => {
                        const currentEmoji =
                          messageReactions[lightboxMedia.msg.id]?.[currentUser.id] ??
                          lightboxMedia.msg.reactions?.[currentUser.id];
                        const selected = currentEmoji === emoji;
                        return (
                          <button
                            key={emoji}
                            type="button"
                            aria-label={emoji}
                            onClick={() => {
                              handleToggleMessageReaction(
                                lightboxMedia.msg.id,
                                emoji
                              );
                            }}
                            className={`w-10 h-10 rounded-full flex items-center justify-center text-[22px] leading-none transition-all active:scale-125 ${
                              selected
                                ? "bg-[#167BE0]/30 ring-2 ring-[#167BE0] scale-105"
                                : "hover:bg-white/15"
                            }`}
                          >
                            {emoji}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        aria-label="+"
                        onClick={() =>
                          setLightboxReactionExpanded((prev) => !prev)
                        }
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          lightboxReactionExpanded
                            ? "bg-[#167BE0] text-white"
                            : "bg-white/15 text-white/90 hover:bg-white/25"
                        }`}
                      >
                        {lightboxReactionExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <Plus className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {lightboxReactionExpanded && (
                      <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-white/15">
                        {EXTRA_REACTION_EMOJIS.map((emoji) => {
                          const currentEmoji =
                            messageReactions[lightboxMedia.msg.id]?.[
                              currentUser.id
                            ] ?? lightboxMedia.msg.reactions?.[currentUser.id];
                          const selected = currentEmoji === emoji;
                          return (
                            <button
                              key={emoji}
                              type="button"
                              aria-label={emoji}
                              onClick={() => {
                                handleToggleMessageReaction(
                                  lightboxMedia.msg.id,
                                  emoji
                                );
                                setLightboxReactionExpanded(false);
                              }}
                              className={`w-9 h-9 rounded-full flex items-center justify-center text-[20px] leading-none transition-all active:scale-125 ${
                                selected
                                  ? "bg-[#167BE0]/30 ring-2 ring-[#167BE0] scale-105"
                                  : "hover:bg-white/15"
                              }`}
                            >
                              {emoji}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Protected View Once Viewer (Auto-Deletes After Viewing & Blocks Screenshots/Save/Forward) */}
      {viewOnceViewer && (
        <div
          className="fixed inset-0 z-[60] bg-black flex flex-col select-none sur-view-once-protected"
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
        >
          <header className="h-14 px-3 flex items-center justify-between text-white shrink-0 pt-safe">
            <button
              type="button"
              onClick={handleCloseViewOnceViewer}
              aria-label={t.profilePage.sections.closeLabel}
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white/90 text-xs font-semibold">
              <ViewOnceIcon className="w-4 h-4" />
              <span>{t.chatRoom.viewOnce}</span>
            </div>

            <span className="w-10 h-10" />
          </header>

          <div className="flex-1 flex items-center justify-center p-4 min-h-0 relative">
            {viewOnceViewer.kind === "image" ? (
              <img
                src={viewOnceViewer.src}
                alt={t.chatRoom.viewOnce}
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className={`max-h-full max-w-full rounded-xl object-contain pointer-events-none select-none transition-all ${
                  viewOnceShielded ? "blur-3xl opacity-10" : ""
                }`}
              />
            ) : (
              <video
                src={viewOnceViewer.src}
                autoPlay
                playsInline
                controls
                controlsList="nodownload noplaybackrate"
                disablePictureInPicture
                onEnded={handleCloseViewOnceViewer}
                onContextMenu={(e) => e.preventDefault()}
                className={`max-h-full max-w-full rounded-xl object-contain transition-all ${
                  viewOnceShielded ? "blur-3xl opacity-10" : ""
                }`}
              />
            )}

            {viewOnceShielded && (
              <button
                type="button"
                onClick={() => setViewOnceShielded(false)}
                className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center gap-2 text-white p-6 text-center"
              >
                <ShieldAlert className="w-10 h-10 text-amber-400" />
                <span className="text-sm font-semibold">
                  {t.chatRoom.viewOnceProtectedNotice}
                </span>
              </button>
            )}
          </div>

          <div className="px-4 py-3 text-center text-[11.5px] text-white/75 flex items-center justify-center gap-1.5 pb-safe">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>{t.chatRoom.viewOnceProtectedNotice}</span>
          </div>
        </div>
      )}
      {isPrivacyChat && privacyScreenShielded && (
        <button
          type="button"
          onClick={() => setPrivacyScreenShielded(false)}
          className="fixed inset-0 z-[95] bg-[#0B0F17]/95 backdrop-blur-2xl flex flex-col items-center justify-center gap-3 text-white p-6 text-center"
        >
          <div className="w-16 h-16 rounded-2xl bg-slate-800/90 border border-slate-700 flex items-center justify-center">
            <ShieldAlert className="w-8 h-8 text-amber-400" />
          </div>
          <span className="text-base font-semibold">
            {t.chatRoom.privacyChatBanner}
          </span>
          <span className="text-xs text-slate-300 max-w-xs">
            {t.chatRoom.viewOnceProtectedNotice}
          </span>
        </button>
      )}
    </div>
  );
}
