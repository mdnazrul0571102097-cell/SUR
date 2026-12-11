import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import {
  Camera,
  Check,
  Image as ImageIcon,
  Languages,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Plus,
  Search,
  Send,
  Share2,
  Smile,
  Square,
  Trash2,
  Type,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { getLocaleForLanguage, TRANSLATIONS } from "../i18n/translations";
import { dbService } from "../services/dbService";
import { useBackHandler } from "../utils/backNavigation";
import {
  compressStatusPhoto,
  compressStatusVideo,
  dataUrlToFile,
  getVideoDurationSec,
} from "../utils/mediaCompress";
import type {
  ContactItem,
  LanguageCode,
  Message,
  MessageType,
  StatusBgStyle,
  StatusPost,
  StatusType,
  User,
} from "../types/chat";

interface StatusTabProps {
  token: string;
  currentUser: User;
  contacts: ContactItem[];
  language: LanguageCode;
  lowDataMode?: boolean;
  onSelectUserChat: (userId: string) => void;
  onMessageSent?: (msg: Message) => void;
}

interface AuthorStoryGroup {
  userId: string;
  userName: string;
  userAvatar: string;
  isMine: boolean;
  latestAt: number;
  items: StatusPost[];
}

const BG_GRADIENTS: Record<StatusBgStyle, string> = {
  ocean: "from-[#1268C4] via-[#167BE0] to-[#0A3A7A]",
  sunset: "from-[#C2410C] via-[#DB2777] to-[#4C1D95]",
  emerald: "from-[#065F46] via-[#059669] to-[#064E3B]",
  midnight: "from-[#0F172A] via-[#1E293B] to-[#020617]",
  violet: "from-[#4338CA] via-[#7C3AED] to-[#312E81]",
};

const QUICK_REACTIONS = ["❤️", "😂", "😮", "👏", "🔥", "🙏"];

const STICKER_PACK = [
  "🎉 Congrats!",
  "❤️ Love this",
  "👏 Amazing",
  "🙏 Mashallah",
  "🔥 Super!",
  "😊 Nice one!",
  "💯 100%",
  "🤝 Always",
  "🌟 Top!",
  "💐 Blessings",
  "😂 Haha!",
  "👍 Great!",
];

const TEXT_PHOTO_DURATION_MS = 6500;
const VOICE_DEFAULT_DURATION_MS = 12000;

function formatBytesCompact(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatRelativeTime(ts: number, locale: string): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return new Date(ts).toLocaleDateString(locale, { month: "short", day: "numeric" });
}

function formatExpiryRemaining(
  expiresAt: number,
  hoursLabel: string,
  minsLabel: string
): string {
  const remainingMs = Math.max(0, expiresAt - Date.now());
  const mins = Math.max(1, Math.floor(remainingMs / 60000));
  if (mins < 60) return `${mins}${minsLabel}`;
  const hrs = Math.max(1, Math.ceil(mins / 60));
  return `${hrs}${hoursLabel}`;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

function pickLiveVideoMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
    "video/mp4",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

function blobToBase64Data(blob: Blob, errorMsg = ""): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      resolve(res.includes(",") ? res.split(",")[1] : res);
    };
    reader.onerror = () => reject(new Error(errorMsg));
    reader.readAsDataURL(blob);
  });
}

async function resolveStatusMediaSrc(st: StatusPost): Promise<{
  mediaSrc: string;
  audioSrc: string;
}> {
  const mediaSrc = st.mediaBase64
    ? `data:${st.mediaMimeType || (st.type === "video" ? "video/webm" : "image/jpeg")};base64,${st.mediaBase64}`
    : st.mediaUrl || "";
  const audioSrc = st.audioBase64
    ? `data:${st.audioMimeType || "audio/webm"};base64,${st.audioBase64}`
    : st.audioUrl || "";
  return { mediaSrc, audioSrc };
}

async function fetchMediaAsBase64(
  url: string,
  loadErrorMsg = "",
  readErrorMsg = ""
): Promise<string> {
  if (/^data:/i.test(url)) {
    const commaIdx = url.indexOf(",");
    return commaIdx >= 0 ? url.slice(commaIdx + 1) : url;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(loadErrorMsg);
  const blob = await res.blob();
  return blobToBase64Data(blob, readErrorMsg);
}

export function StatusTab({
  token,
  currentUser,
  contacts,
  language,
  lowDataMode = false,
  onSelectUserChat,
  onMessageSent,
}: StatusTabProps) {
  const t = TRANSLATIONS[language];
  const locale = getLocaleForLanguage(language);

  const [statuses, setStatuses] = useState<StatusPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // 2D Feed navigation: activeAuthorIndex (vertical) + subIndexMap per author (horizontal)
  const [activeAuthorIndex, setActiveAuthorIndex] = useState(0);
  const [subIndexByAuthor, setSubIndexByAuthor] = useState<Record<string, number>>({});
  const [storyProgress, setStoryProgress] = useState(0);
  const [isHoldingPause, setIsHoldingPause] = useState(false);

  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [videoPausedMap, setVideoPausedMap] = useState<Record<string, boolean>>({});

  // Safe delete confirmation state
  const [confirmDeletePost, setConfirmDeletePost] = useState<StatusPost | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Translation state per status card
  const [translations, setTranslations] = useState<
    Record<
      string,
      {
        text: string;
        transcript?: string;
        audioBase64?: string;
        audioMimeType?: string;
        showingOriginal?: boolean;
      }
    >
  >({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);

  // Bottom reply & sticker bar state
  const [replyText, setReplyText] = useState("");
  const [stickerOpen, setStickerOpen] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [replyConfirmBanner, setReplyConfirmBanner] = useState<{
    peerId: string;
    peerName: string;
  } | null>(null);

  // SUR Friends-Only Share Sheet state (single Share button)
  const [shareTarget, setShareTarget] = useState<StatusPost | null>(null);
  const [shareSearch, setShareSearch] = useState("");
  const [sendingShareToId, setSendingShareToId] = useState<string | null>(null);
  const [sentShareIds, setSentShareIds] = useState<Record<string, boolean>>({});

  // New Status Composer state (no Public/Friends filter tabs, no Allow Share toggle)
  const [composerOpen, setComposerOpen] = useState(false);
  const [composeType, setComposeType] = useState<StatusType>("text");
  const [composeText, setComposeText] = useState("");
  const [composeBg, setComposeBg] = useState<StatusBgStyle>("ocean");
  const [composeError, setComposeError] = useState("");
  const [compressing, setCompressing] = useState(false);
  const [compressPct, setCompressPct] = useState(0);
  const [posting, setPosting] = useState(false);

  const [stagedMedia, setStagedMedia] = useState<{
    base64: string;
    dataUrl: string;
    mimeType: string;
    originalBytes: number;
    compressedBytes: number;
    durationSec?: number;
  } | null>(null);

  // Voice recording inside composer
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceSec, setVoiceSec] = useState(0);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Live 30s Camera video recording inside composer
  const [camOpen, setCamOpen] = useState(false);
  const [camRecording, setCamRecording] = useState(false);
  const [camSec, setCamSec] = useState(0);
  const camVideoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const camRecorderRef = useRef<MediaRecorder | null>(null);
  const camChunksRef = useRef<Blob[]>([]);
  const camTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const videoElsRef = useRef<Record<string, HTMLVideoElement | null>>({});
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const photoGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const photoCameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoGalleryInputRef = useRef<HTMLInputElement | null>(null);

  // Pointer/touch gesture tracking for horizontal stack navigation + hold-to-pause
  const gestureRef = useRef<{
    x: number;
    y: number;
    t: number;
    pointerDown: boolean;
  }>({ x: 0, y: 0, t: 0, pointerDown: false });
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useBackHandler(isFullscreen, () => setIsFullscreen(false), 30);
  useBackHandler(composerOpen, () => setComposerOpen(false), 40);
  useBackHandler(camOpen, () => setCamOpen(false), 50);
  useBackHandler(Boolean(shareTarget), () => setShareTarget(null), 55);
  useBackHandler(Boolean(confirmDeletePost), () => setConfirmDeletePost(null), 56);
  useBackHandler(stickerOpen, () => setStickerOpen(false), 57);

  // Direct SUR friends only (exclude groups)
  const surFriends = useMemo(
    () =>
      contacts.filter(
        (c) => !c.isGroup && !c.user.id.startsWith("grp_") && c.user.id !== currentUser.id
      ),
    [contacts, currentUser.id]
  );

  const friendIdSet = useMemo(
    () => new Set(surFriends.map((c) => c.user.id)),
    [surFriends]
  );

  const loadStatuses = useCallback(async () => {
    try {
      const list = await dbService.fetchStatuses(token);
      setStatuses(list);
    } catch {
      // Keep existing list on weak/offline network
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadStatuses();
  }, [loadStatuses]);

  // Periodically prune 24h expired statuses client-side & trigger backend cleanup
  useEffect(() => {
    const id = setInterval(() => {
      setNowTick(Date.now());
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  // Build strict contacts-only, non-expired author story stacks
  const authorGroups = useMemo<AuthorStoryGroup[]>(() => {
    const visible = statuses.filter((st) => {
      const exp = st.expiresAt ?? st.createdAt + 24 * 60 * 60 * 1000;
      if (exp <= nowTick) return false;
      return st.userId === currentUser.id || friendIdSet.has(st.userId);
    });

    const grouped = new Map<string, StatusPost[]>();
    for (const st of visible) {
      const arr = grouped.get(st.userId) || [];
      arr.push(st);
      grouped.set(st.userId, arr);
    }

    const contactLookup = new Map(surFriends.map((c) => [c.user.id, c.user]));
    const groups: AuthorStoryGroup[] = [];

    for (const [uid, items] of grouped.entries()) {
      // Sort oldest -> newest within one user's 24h stack (WhatsApp/imo progression)
      const sortedItems = [...items].sort((a, b) => a.createdAt - b.createdAt);
      const latest = sortedItems[sortedItems.length - 1];
      const isMine = uid === currentUser.id;
      const friendUser = contactLookup.get(uid);
      groups.push({
        userId: uid,
        userName: isMine ? currentUser.name : friendUser?.name || latest.userName,
        userAvatar: isMine ? currentUser.avatar : friendUser?.avatar || latest.userAvatar,
        isMine,
        latestAt: latest.createdAt,
        items: sortedItems,
      });
    }

    // Current user's updates first, then friends sorted by latest activity
    groups.sort((a, b) => {
      if (a.isMine !== b.isMine) return a.isMine ? -1 : 1;
      return b.latestAt - a.latestAt;
    });

    return groups;
  }, [statuses, nowTick, currentUser.id, currentUser.name, currentUser.avatar, friendIdSet, surFriends]);

  const myStatusCount = useMemo(() => {
    const mine = authorGroups.find((g) => g.isMine);
    return mine ? mine.items.length : 0;
  }, [authorGroups]);

  // Clamp activeAuthorIndex if groups shrink after delete/expiry
  useEffect(() => {
    if (authorGroups.length === 0) {
      setActiveAuthorIndex(0);
    } else if (activeAuthorIndex >= authorGroups.length) {
      setActiveAuthorIndex(authorGroups.length - 1);
    }
  }, [authorGroups.length, activeAuthorIndex]);

  const activeGroup = authorGroups[activeAuthorIndex] || null;
  const activeSubIndex = activeGroup
    ? Math.min(subIndexByAuthor[activeGroup.userId] || 0, activeGroup.items.length - 1)
    : 0;
  const activePost = activeGroup ? activeGroup.items[activeSubIndex] || null : null;

  // Scroll to a specific vertical author slide
  const scrollToAuthorSlide = useCallback((idx: number) => {
    const el = slideRefs.current[idx];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    setActiveAuthorIndex(idx);
    setStoryProgress(0);
    setStickerOpen(false);
    setReplyConfirmBanner(null);
  }, []);

  // Track active vertical slide via IntersectionObserver
  useEffect(() => {
    const root = feedRef.current;
    if (!root || authorGroups.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            const idx = Number((entry.target as HTMLElement).dataset.authorIndex || 0);
            setActiveAuthorIndex(idx);
            setStoryProgress(0);
            setStickerOpen(false);
            setReplyConfirmBanner(null);
          }
        }
      },
      { root, threshold: [0.55, 0.8] }
    );

    Object.values(slideRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [authorGroups.length]);

  // Auto-play active video only & pause all others
  useEffect(() => {
    Object.entries(videoElsRef.current).forEach(([id, vid]) => {
      if (!vid) return;
      if (activePost?.id === id && activePost.type === "video") {
        vid.muted = isMuted;
        const pausedByOverlay =
          composerOpen ||
          Boolean(shareTarget) ||
          Boolean(confirmDeletePost) ||
          stickerOpen ||
          isHoldingPause ||
          Boolean(videoPausedMap[id]);
        if (pausedByOverlay) {
          vid.pause();
        } else {
          vid.play().catch(() => {});
        }
      } else {
        vid.pause();
      }
    });
  }, [
    activePost,
    isMuted,
    composerOpen,
    shareTarget,
    confirmDeletePost,
    stickerOpen,
    isHoldingPause,
    videoPausedMap,
  ]);

  // Step forward/backward within current author's 24h stack, crossing into adjacent author when at edges
  const stepStory = useCallback(
    (delta: 1 | -1) => {
      if (!activeGroup) return;
      const currentSub = subIndexByAuthor[activeGroup.userId] || 0;
      const nextSub = currentSub + delta;

      if (nextSub >= 0 && nextSub < activeGroup.items.length) {
        setSubIndexByAuthor((prev) => ({
          ...prev,
          [activeGroup.userId]: nextSub,
        }));
        setStoryProgress(0);
        return;
      }

      const nextAuthor = activeAuthorIndex + delta;
      if (nextAuthor >= 0 && nextAuthor < authorGroups.length) {
        const targetGroup = authorGroups[nextAuthor];
        setSubIndexByAuthor((prev) => ({
          ...prev,
          [targetGroup.userId]: delta === 1 ? 0 : Math.max(0, targetGroup.items.length - 1),
        }));
        scrollToAuthorSlide(nextAuthor);
      }
    },
    [activeGroup, activeAuthorIndex, authorGroups, subIndexByAuthor, scrollToAuthorSlide]
  );

  // Segmented story progress timer (paused on overlays, hold-to-pause, typing reply, or video pause)
  const isTimerPaused =
    !activePost ||
    composerOpen ||
    Boolean(shareTarget) ||
    Boolean(confirmDeletePost) ||
    stickerOpen ||
    isHoldingPause ||
    replyText.trim().length > 0 ||
    (activePost.type === "video" && Boolean(videoPausedMap[activePost.id]));

  useEffect(() => {
    if (!activePost || isTimerPaused) return;

    // Video progress is synced directly from video element onTimeUpdate / onEnded
    if (activePost.type === "video") return;

    const totalMs =
      activePost.type === "voice"
        ? activePost.durationSec
          ? Math.max(5000, activePost.durationSec * 1000)
          : VOICE_DEFAULT_DURATION_MS
        : TEXT_PHOTO_DURATION_MS;

    const stepMs = 80;
    const increment = stepMs / totalMs;

    const timer = setInterval(() => {
      setStoryProgress((prev) => {
        const next = prev + increment;
        if (next >= 1) {
          stepStory(1);
          return 0;
        }
        return next;
      });
    }, stepMs);

    return () => clearInterval(timer);
  }, [activePost, isTimerPaused, stepStory]);

  // Stop audio helper
  const stopAudio = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    setPlayingVoiceId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      if (camTimerRef.current) clearInterval(camTimerRef.current);
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, [stopAudio]);

  // Stop voice playback when switching away from active status
  useEffect(() => {
    if (playingVoiceId && activePost?.id !== playingVoiceId) {
      stopAudio();
    }
  }, [activePost?.id, playingVoiceId, stopAudio]);

  const handleToggleVoicePlay = async (post: StatusPost) => {
    if (playingVoiceId === post.id) {
      stopAudio();
      return;
    }
    const { audioSrc } = await resolveStatusMediaSrc(post);
    if (!audioSrc) return;
    stopAudio();
    const audio = new Audio(audioSrc);
    audioElRef.current = audio;
    setPlayingVoiceId(post.id);
    audio.onended = () => setPlayingVoiceId(null);
    audio.onerror = () => setPlayingVoiceId(null);
    audio.play().catch(() => setPlayingVoiceId(null));
  };

  // Safe delete after confirmation dialog
  const handleConfirmDelete = async () => {
    if (!confirmDeletePost) return;
    const targetId = confirmDeletePost.id;
    setDeletingId(targetId);
    try {
      await dbService.deleteStatus(token, targetId);
      setStatuses((prev) => prev.filter((s) => s.id !== targetId));
      setConfirmDeletePost(null);
    } catch {
      // ignore transient error
    } finally {
      setDeletingId(null);
    }
  };

  // Optional 1-tap translation for cross-language friends
  const handleTranslateStatus = async (post: StatusPost) => {
    const existing = translations[post.id];
    if (existing) {
      setTranslations((prev) => ({
        ...prev,
        [post.id]: { ...existing, showingOriginal: !existing.showingOriginal },
      }));
      return;
    }

    setTranslatingId(post.id);
    try {
      if (post.type === "voice" && (post.audioBase64 || post.audioUrl)) {
        const b64 =
          post.audioBase64 ||
          (post.audioUrl ? await fetchMediaAsBase64(post.audioUrl) : "");
        const res = await dbService.translateVoice(
          token,
          b64,
          post.audioMimeType || "audio/webm",
          language,
          true,
          currentUser.preferences?.translationVoiceGender === "male" ? "male" : "female"
        );
        setTranslations((prev) => ({
          ...prev,
          [post.id]: {
            text: res.translatedText,
            transcript: res.transcript,
            audioBase64: res.translatedAudioBase64,
            audioMimeType: res.translatedAudioMimeType,
            showingOriginal: false,
          },
        }));
      } else if (post.text.trim()) {
        const res = await dbService.translateText(token, post.text, language);
        setTranslations((prev) => ({
          ...prev,
          [post.id]: { text: res.translatedText, showingOriginal: false },
        }));
      }
    } catch {
      // Keep original text cleanly on offline
    } finally {
      setTranslatingId(null);
    }
  };

  // Build compact quoted status preview for private chat reply
  const buildReplyPreview = (post: StatusPost) => {
    const labelMap: Record<StatusType, string> = {
      text: post.text.slice(0, 70),
      image: post.text ? `📷 ${post.text.slice(0, 55)}` : `📷 ${t.statusTab.typePhoto}`,
      video: post.text ? `🎬 ${post.text.slice(0, 55)}` : `🎬 ${t.statusTab.typeVideo}`,
      voice: post.text ? `🎤 ${post.text.slice(0, 55)}` : `🎤 ${t.statusTab.voiceStatusLabel}`,
    };
    const msgType: MessageType =
      post.type === "image"
        ? "image"
        : post.type === "video"
        ? "video"
        : post.type === "voice"
        ? "voice"
        : "text";

    return {
      id: post.id,
      senderId: post.userId,
      senderName: `${post.userName} · ${t.statusTab.title}`,
      type: msgType,
      text: labelMap[post.type],
    };
  };

  // Send text reply or quick sticker directly into the author's private SUR chat
  const handleSendStatusReply = async (contentOverride?: string) => {
    if (!activePost || activePost.userId === currentUser.id) return;
    const body = (contentOverride ?? replyText).trim();
    if (!body || sendingReply) return;

    setSendingReply(true);
    try {
      const sent = await dbService.sendTextMessage(token, activePost.userId, body, {
        replyTo: buildReplyPreview(activePost),
      });
      onMessageSent?.(sent);
      if (!contentOverride) {
        setReplyText("");
      }
      setStickerOpen(false);
      setReplyConfirmBanner({
        peerId: activePost.userId,
        peerName: activeGroup?.userName || activePost.userName,
      });
      setTimeout(() => {
        setReplyConfirmBanner((cur) =>
          cur?.peerId === activePost.userId ? null : cur
        );
      }, 3500);
    } catch {
      // ignore transient error
    } finally {
      setSendingReply(false);
    }
  };

  // SUR-Only Forward / Share inside SUR contacts list
  const handleShareToSurFriend = async (friendId: string) => {
    if (!shareTarget || sendingShareToId) return;
    setSendingShareToId(friendId);
    try {
      let sent: Message;
      if (shareTarget.type === "image" || shareTarget.type === "video") {
        const b64 =
          shareTarget.mediaBase64 ||
          (shareTarget.mediaUrl
            ? await fetchMediaAsBase64(
                shareTarget.mediaUrl,
                t.statusTab.loadMediaError,
                t.statusTab.readMediaError
              )
            : "");
        if (b64) {
          sent = await dbService.sendMediaMessage(token, friendId, {
            type: shareTarget.type,
            mediaBase64: b64,
            mediaMimeType:
              shareTarget.mediaMimeType ||
              (shareTarget.type === "video" ? "video/webm" : "image/jpeg"),
            mediaQuality: "normal",
            fileName:
              shareTarget.type === "video"
                ? `sur_status_${shareTarget.id}.webm`
                : `sur_status_${shareTarget.id}.jpg`,
            fileSize: shareTarget.sizeBytes || Math.floor((b64.length * 3) / 4),
            text: shareTarget.text || `${shareTarget.userName}`,
            forwarded: true,
          });
        } else {
          sent = await dbService.sendTextMessage(
            token,
            friendId,
            shareTarget.text || shareTarget.userName,
            { forwarded: true }
          );
        }
      } else if (shareTarget.type === "voice") {
        const b64 =
          shareTarget.audioBase64 ||
          (shareTarget.audioUrl
            ? await fetchMediaAsBase64(
                shareTarget.audioUrl,
                t.statusTab.loadMediaError,
                t.statusTab.readMediaError
              )
            : "");
        if (b64) {
          sent = await dbService.sendVoiceMessage(
            token,
            friendId,
            b64,
            shareTarget.audioMimeType || "audio/webm",
            shareTarget.durationSec || 5,
            shareTarget.text,
            { forwarded: true }
          );
        } else {
          sent = await dbService.sendTextMessage(
            token,
            friendId,
            shareTarget.text || t.statusTab.voiceStatusLabel,
            { forwarded: true }
          );
        }
      } else {
        sent = await dbService.sendTextMessage(token, friendId, shareTarget.text, {
          forwarded: true,
        });
      }

      onMessageSent?.(sent);
      setSentShareIds((prev) => ({ ...prev, [friendId]: true }));
    } catch {
      // ignore transient error
    } finally {
      setSendingShareToId(null);
    }
  };

  // --- New Status Composer Handlers ---
  const resetComposer = () => {
    setComposeType("text");
    setComposeText("");
    setComposeBg("ocean");
    setComposeError("");
    setStagedMedia(null);
    setCompressing(false);
    setCompressPct(0);
    setVoiceRecording(false);
    setVoiceSec(0);
    setCamOpen(false);
    setCamRecording(false);
    setCamSec(0);
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((tr) => tr.stop());
      camStreamRef.current = null;
    }
  };

  const openNewStatusComposer = () => {
    resetComposer();
    setComposerOpen(true);
  };

  const handlePhotoFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setComposeError("");
    setCompressing(true);
    setCompressPct(25);
    try {
      const result = await compressStatusPhoto(file);
      setCompressPct(100);
      setStagedMedia({
        base64: result.base64,
        dataUrl: result.dataUrl,
        mimeType: result.mimeType,
        originalBytes: file.size,
        compressedBytes: result.sizeBytes,
      });
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : t.statusTab.processPhotoError);
    } finally {
      setCompressing(false);
    }
  };

  const handleVideoFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setComposeError("");
    setCompressing(true);
    setCompressPct(10);
    try {
      const dur = await getVideoDurationSec(file);
      if (dur > 31) {
        setComposeError(t.statusTab.videoTooLong);
        setCompressing(false);
        return;
      }
      const result = await compressStatusVideo(file, (pct) => setCompressPct(pct));
      setStagedMedia({
        base64: result.base64,
        dataUrl: result.dataUrl,
        mimeType: result.mimeType,
        originalBytes: file.size,
        compressedBytes: result.sizeBytes,
        durationSec: result.durationSec || Math.max(1, Math.round(dur)),
      });
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : t.statusTab.processVideoError);
    } finally {
      setCompressing(false);
    }
  };

  const startLiveVideoCam = async () => {
    setComposeError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 1280 } },
        audio: true,
      });
      camStreamRef.current = stream;
      setCamOpen(true);
      setTimeout(() => {
        if (camVideoRef.current) {
          camVideoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setComposeError(t.statusTab.cameraPermissionError);
    }
  };

  const closeLiveVideoCam = () => {
    if (camTimerRef.current) clearInterval(camTimerRef.current);
    if (camRecorderRef.current && camRecorderRef.current.state !== "inactive") {
      camRecorderRef.current.stop();
    }
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((tr) => tr.stop());
      camStreamRef.current = null;
    }
    setCamRecording(false);
    setCamSec(0);
    setCamOpen(false);
  };

  const toggleLiveVideoRecording = () => {
    if (camRecording) {
      if (camTimerRef.current) clearInterval(camTimerRef.current);
      if (camRecorderRef.current && camRecorderRef.current.state !== "inactive") {
        camRecorderRef.current.stop();
      }
      setCamRecording(false);
      return;
    }

    const stream = camStreamRef.current;
    if (!stream) return;

    const mime = pickLiveVideoMime();
    camChunksRef.current = [];
    const recorder = new MediaRecorder(
      stream,
      mime
        ? { mimeType: mime, videoBitsPerSecond: 950_000, audioBitsPerSecond: 48_000 }
        : undefined
    );
    camRecorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) camChunksRef.current.push(ev.data);
    };
    recorder.onstop = async () => {
      const cleanMime = (mime || "video/webm").split(";")[0];
      const blob = new Blob(camChunksRef.current, { type: cleanMime });
      closeLiveVideoCam();
      if (blob.size > 0) {
        const file = dataUrlToFile(
          await new Promise<string>((resolve) => {
            const r = new FileReader();
            r.onloadend = () => resolve(String(r.result || ""));
            r.readAsDataURL(blob);
          }),
          "status_cam.webm",
          cleanMime
        );
        await handleVideoFileSelected(file);
      }
    };

    setCamSec(0);
    setCamRecording(true);
    recorder.start(250);
    camTimerRef.current = setInterval(() => {
      setCamSec((prev) => {
        if (prev + 1 >= 30) {
          if (camTimerRef.current) clearInterval(camTimerRef.current);
          if (camRecorderRef.current && camRecorderRef.current.state !== "inactive") {
            camRecorderRef.current.stop();
          }
          setCamRecording(false);
          return 30;
        }
        return prev + 1;
      });
    }, 1000);
  };

  const toggleVoiceRecording = async () => {
    if (voiceRecording) {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      if (voiceRecorderRef.current && voiceRecorderRef.current.state !== "inactive") {
        voiceRecorderRef.current.stop();
      }
      setVoiceRecording(false);
      return;
    }

    setComposeError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickSupportedAudioMime();
      voiceChunksRef.current = [];
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      voiceRecorderRef.current = rec;
      const startedAt = Date.now();

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const cleanMime = (mime || "audio/webm").split(";")[0];
        const blob = new Blob(voiceChunksRef.current, { type: cleanMime });
        if (blob.size > 0) {
          const base64 = await blobToBase64Data(blob, t.statusTab.readMediaError);
          const dur = Math.max(1, Math.min(30, Math.round((Date.now() - startedAt) / 1000)));
          setStagedMedia({
            base64,
            dataUrl: `data:${cleanMime};base64,${base64}`,
            mimeType: cleanMime,
            originalBytes: blob.size,
            compressedBytes: blob.size,
            durationSec: dur,
          });
        }
      };

      setVoiceSec(0);
      setVoiceRecording(true);
      rec.start(250);
      voiceTimerRef.current = setInterval(() => {
        setVoiceSec((prev) => {
          if (prev + 1 >= 30) {
            if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
            if (voiceRecorderRef.current && voiceRecorderRef.current.state !== "inactive") {
              voiceRecorderRef.current.stop();
            }
            setVoiceRecording(false);
            return 30;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setComposeError(t.statusTab.micPermissionError);
    }
  };

  const canPost = useMemo(() => {
    if (posting || compressing || voiceRecording) return false;
    if (composeType === "text") return composeText.trim().length > 0;
    return Boolean(stagedMedia);
  }, [posting, compressing, voiceRecording, composeType, composeText, stagedMedia]);

  const handlePublishStatus = async () => {
    if (!canPost) return;
    setPosting(true);
    setComposeError("");
    try {
      const created = await dbService.postStatus(token, {
        type: composeType,
        text: composeText.trim(),
        bgStyle: composeType === "text" ? composeBg : undefined,
        mediaBase64:
          composeType === "image" || composeType === "video"
            ? stagedMedia?.base64
            : undefined,
        mediaMimeType:
          composeType === "image" || composeType === "video"
            ? stagedMedia?.mimeType
            : undefined,
        audioBase64: composeType === "voice" ? stagedMedia?.base64 : undefined,
        audioMimeType: composeType === "voice" ? stagedMedia?.mimeType : undefined,
        durationSec: stagedMedia?.durationSec,
        sizeBytes: stagedMedia?.compressedBytes,
        privacy: "friends",
        allowShare: true,
      });

      setStatuses((prev) => [created, ...prev]);
      setComposerOpen(false);
      resetComposer();

      // Jump straight to own newly posted status at the end of own stack
      setSubIndexByAuthor((prev) => ({
        ...prev,
        [currentUser.id]: myStatusCount,
      }));
      setActiveAuthorIndex(0);
      setStoryProgress(0);
      setTimeout(() => {
        slideRefs.current[0]?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : t.statusTab.postStatusError);
    } finally {
      setPosting(false);
    }
  };

  // Pointer/Touch handlers for story tap & horizontal swipe without breaking vertical snap scroll
  const handleMediaPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    gestureRef.current = {
      x: e.clientX,
      y: e.clientY,
      t: Date.now(),
      pointerDown: true,
    };
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      if (gestureRef.current.pointerDown) {
        setIsHoldingPause(true);
      }
    }, 220);
  };

  const handleMediaPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    const wasHolding = isHoldingPause;
    if (wasHolding) {
      setIsHoldingPause(false);
    }
    if (!gestureRef.current.pointerDown) return;
    gestureRef.current.pointerDown = false;

    const dx = e.clientX - gestureRef.current.x;
    const dy = e.clientY - gestureRef.current.y;
    const elapsed = Date.now() - gestureRef.current.t;

    if (wasHolding) return;

    // Horizontal swipe inside current user's 24h status stack
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      stepStory(dx < 0 ? 1 : -1);
      return;
    }

    // Quick tap left/right zones inside current user's stack
    if (elapsed < 260 && Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX < 0.32) {
        stepStory(-1);
      } else if (relX > 0.65) {
        stepStory(1);
      } else if (activePost?.type === "video") {
        setVideoPausedMap((prev) => ({
          ...prev,
          [activePost.id]: !prev[activePost.id],
        }));
      }
    }
  };

  const handleMediaPointerCancel = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    gestureRef.current.pointerDown = false;
    setIsHoldingPause(false);
  };

  // Prevent touch scroll hijacking on composer horizontal scroll strips
  const stopBubble = (e: ReactTouchEvent | ReactPointerEvent) => {
    e.stopPropagation();
  };

  const filteredShareFriends = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    if (!q) return surFriends;
    return surFriends.filter(
      (c) => c.user.name.toLowerCase().includes(q) || c.user.phone.includes(q)
    );
  }, [surFriends, shareSearch]);

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-slate-950"
          : "flex-1 flex flex-col min-h-0 bg-slate-950 relative overflow-hidden pb-[calc(46px+env(safe-area-inset-bottom,0px))] md:pb-0"
      }
    >
      {/* Top Bar: Compact WhatsApp/imo-style top-left "My Status" button (no large blue header, no All/Friends/Public tabs) */}
      <div className="pt-safe shrink-0 bg-slate-950 border-b border-white/10 z-20">
        <div className="px-3.5 py-2 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={openNewStatusComposer}
            className="flex items-center gap-3 min-h-[44px] pe-3 py-1 rounded-2xl hover:bg-white/5 active:scale-[0.98] transition-all text-start"
          >
            <div className="relative shrink-0">
              <Avatar name={currentUser.name} src={currentUser.avatar} size="md" />
              <span className="absolute -bottom-0.5 -end-0.5 w-5 h-5 rounded-full bg-[#167BE0] text-white border-2 border-slate-950 flex items-center justify-center shadow-sm">
                <Plus className="w-3 h-3 stroke-[2.75]" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-bold text-white leading-tight truncate">
                {t.statusTab.myStatus}
              </div>
              <div className="text-[11.5px] text-slate-300 leading-tight mt-0.5 truncate">
                {myStatusCount > 0
                  ? `${myStatusCount} · ${t.statusTab.tapToAddStatus}`
                  : t.statusTab.tapToAddStatus}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="hidden md:inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors shrink-0"
            title={isFullscreen ? t.statusTab.exitFullscreenLabel : t.statusTab.fullscreenLabel}
            aria-label={isFullscreen ? t.statusTab.exitFullscreenLabel : t.statusTab.fullscreenLabel}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Lightweight Horizontal Friends Avatar Ring Strip (1-tap jump to any friend) */}
        {authorGroups.length > 0 && (
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar px-3.5 pb-2.5 pt-0.5">
            {authorGroups.map((grp, idx) => {
              const isSelected = idx === activeAuthorIndex;
              return (
                <button
                  key={grp.userId}
                  type="button"
                  onClick={() => scrollToAuthorSlide(idx)}
                  className="flex flex-col items-center gap-1 shrink-0 w-[58px] focus:outline-none group"
                >
                  <div
                    className={`p-[2px] rounded-full transition-transform ${
                      isSelected
                        ? "bg-[#167BE0] scale-105"
                        : "bg-slate-600/80 group-hover:bg-slate-400"
                    }`}
                  >
                    <div className="rounded-full p-[1.5px] bg-slate-950">
                      <Avatar name={grp.userName} src={grp.userAvatar} size="sm" />
                    </div>
                  </div>
                  <span
                    className={`text-[10.5px] truncate w-full text-center leading-tight ${
                      isSelected ? "text-white font-semibold" : "text-slate-300"
                    }`}
                  >
                    {grp.isMine ? t.statusTab.myStatus : grp.userName.split(" ")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Feed: Vertical Swipe Between Users, Horizontal Tap/Swipe Within a User's 24h Stack */}
      <div
        ref={feedRef}
        className="flex-1 min-h-0 overflow-y-auto snap-y snap-mandatory no-scrollbar relative"
      >
        {loading && authorGroups.length === 0 ? (
          <div className="h-full flex items-center justify-center px-6">
            <div className="w-8 h-8 rounded-full border-2 border-[#167BE0] border-t-transparent animate-spin" />
          </div>
        ) : authorGroups.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#167BE0]/15 border border-[#167BE0]/30 flex items-center justify-center text-[#167BE0] mb-4">
              <Camera className="w-7 h-7" />
            </div>
            <p className="text-[15px] font-semibold text-white mb-1.5">
              {t.statusTab.empty}
            </p>
            <p className="text-xs text-slate-400 mb-5 max-w-xs leading-relaxed">
              {t.statusTab.autoDeleteNote}
            </p>
            <button
              type="button"
              onClick={openNewStatusComposer}
              className="px-5 min-h-[44px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-sm font-semibold flex items-center gap-2 shadow-lg shadow-[#167BE0]/25 active:scale-[0.98] transition-all"
            >
              <Plus className="w-4 h-4" />
              {t.statusTab.createStatus}
            </button>
          </div>
        ) : (
          authorGroups.map((grp, authorIdx) => {
            const subIdx = Math.min(
              subIndexByAuthor[grp.userId] || 0,
              grp.items.length - 1
            );
            const post = grp.items[subIdx];
            if (!post) return null;

            const isCurrentSlide = authorIdx === activeAuthorIndex;
            const tr = translations[post.id];
            const showTranslated = Boolean(tr && !tr.showingOriginal);
            const displayText = showTranslated ? tr.text : post.text;
            const bgGrad = BG_GRADIENTS[post.bgStyle || "ocean"];
            const mediaSrc = post.mediaBase64
              ? `data:${post.mediaMimeType || (post.type === "video" ? "video/webm" : "image/jpeg")};base64,${post.mediaBase64}`
              : post.mediaUrl || "";
            const audioAvailable = Boolean(post.audioBase64 || post.audioUrl);
            const isVoicePlaying = playingVoiceId === post.id;
            const isVideoPaused = Boolean(videoPausedMap[post.id]);

            return (
              <section
                key={grp.userId}
                data-author-index={authorIdx}
                ref={(el) => {
                  slideRefs.current[authorIdx] = el as HTMLDivElement | null;
                }}
                className="h-full w-full snap-start snap-always flex flex-col justify-between px-3 py-2.5 bg-slate-950 relative select-none"
              >
                {/* Segmented Progress Indicator + Author Header (Clean, zero metadata pills) */}
                <div className="shrink-0 space-y-2 z-10">
                  {/* Segmented 24h Stack Progress Bars */}
                  <div className="flex items-center gap-1">
                    {grp.items.map((item, sIdx) => {
                      const fillPct =
                        sIdx < subIdx
                          ? 100
                          : sIdx === subIdx && isCurrentSlide
                          ? Math.min(100, Math.round(storyProgress * 100))
                          : 0;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-label={`${t.statusTab.statusLabel} ${sIdx + 1}`}
                          onClick={() => {
                            setSubIndexByAuthor((prev) => ({
                              ...prev,
                              [grp.userId]: sIdx,
                            }));
                            setStoryProgress(0);
                          }}
                          className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden"
                        >
                          <div
                            className="h-full bg-white transition-[width] duration-75 ease-linear"
                            style={{ width: `${fillPct}%` }}
                          />
                        </button>
                      );
                    })}
                  </div>

                  {/* Author Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={grp.userName} src={grp.userAvatar} size="sm" />
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-bold text-white truncate leading-tight">
                          {grp.isMine ? t.statusTab.myStatus : grp.userName}
                        </div>
                        <div className="text-[11px] text-slate-300 tabular-nums leading-tight mt-0.5 truncate">
                          {formatRelativeTime(post.createdAt, locale)} ·{" "}
                          {formatExpiryRemaining(
                            post.expiresAt,
                            t.statusTab.hoursLeft,
                            t.statusTab.minsLeft
                          )}
                          {isCurrentSlide && isHoldingPause
                            ? ` · ${t.statusTab.holdPaused}`
                            : ""}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onPointerDown={stopBubble}
                      onTouchStart={stopBubble}
                    >
                      {/* Discreet 1-tap Translate when status has text or voice */}
                      {(post.text.trim() || post.type === "voice") && (
                        <button
                          type="button"
                          onClick={() => handleTranslateStatus(post)}
                          disabled={translatingId === post.id}
                          className="min-w-[44px] h-10 px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors"
                        >
                          <Languages className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">
                            {translatingId === post.id
                              ? t.statusTab.translating
                              : tr
                              ? tr.showingOriginal
                                ? t.statusTab.translate
                                : t.statusTab.original
                              : t.statusTab.translate}
                          </span>
                        </button>
                      )}

                      {post.type === "video" && (
                        <button
                          type="button"
                          onClick={() => setIsMuted((m) => !m)}
                          aria-label={isMuted ? t.statusTab.unmuteLabel : t.statusTab.muteLabel}
                          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center transition-colors"
                        >
                          {isMuted ? (
                            <VolumeX className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                        </button>
                      )}

                      {/* Safe Delete button on own status with confirmation dialog */}
                      {grp.isMine && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePost(post)}
                          aria-label={t.statusTab.deleteStatus}
                          className="w-10 h-10 rounded-full bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 inline-flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Center Media Stage: Strict 1:1 for Photo/Text/Voice, Strict 9:16 for Video */}
                <div
                  className="flex-1 min-h-0 flex flex-col items-center justify-center py-2 relative touch-pan-y"
                  onPointerDown={handleMediaPointerDown}
                  onPointerUp={handleMediaPointerUp}
                  onPointerCancel={handleMediaPointerCancel}
                >
                  {post.type === "video" ? (
                    <div className="h-full max-h-full aspect-[9/16] max-w-full rounded-2xl overflow-hidden bg-black relative shadow-2xl border border-white/10 flex items-center justify-center">
                      {mediaSrc ? (
                        <video
                          ref={(el) => {
                            videoElsRef.current[post.id] = el;
                          }}
                          src={mediaSrc}
                          playsInline
                          preload={
                            isCurrentSlide
                              ? lowDataMode
                                ? "metadata"
                                : "auto"
                              : lowDataMode
                              ? "none"
                              : "metadata"
                          }
                          muted={isMuted}
                          onTimeUpdate={(e) => {
                            if (!isCurrentSlide) return;
                            const v = e.currentTarget;
                            if (v.duration && Number.isFinite(v.duration)) {
                              setStoryProgress(Math.min(1, v.currentTime / v.duration));
                            }
                          }}
                          onEnded={() => {
                            if (isCurrentSlide) {
                              stepStory(1);
                            }
                          }}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-slate-400 text-xs">{t.statusTab.videoUnavailable}</div>
                      )}

                      {isVideoPaused && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none">
                          <div className="w-14 h-14 rounded-full bg-black/65 text-white flex items-center justify-center">
                            <Play className="w-6 h-6 ms-0.5" />
                          </div>
                        </div>
                      )}

                      {displayText && (
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-8 pb-3.5 text-center pointer-events-none">
                          <p className="text-white text-sm font-medium leading-snug break-words">
                            {displayText}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : post.type === "image" ? (
                    <div className="w-full max-w-[min(100%,410px)] max-h-full aspect-square rounded-2xl overflow-hidden bg-slate-900 relative shadow-2xl border border-white/10 flex items-center justify-center">
                      {mediaSrc ? (
                        <img
                          src={mediaSrc}
                          alt={post.userName}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-slate-400 text-xs">{t.statusTab.photoUnavailable}</div>
                      )}

                      {displayText && (
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-8 pb-3.5 text-center pointer-events-none">
                          <p className="text-white text-sm font-medium leading-snug break-words">
                            {displayText}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : post.type === "voice" ? (
                    <div
                      className={`w-full max-w-[min(100%,410px)] max-h-full aspect-square rounded-2xl bg-gradient-to-br ${bgGrad} p-6 flex flex-col items-center justify-center text-center shadow-2xl border border-white/15`}
                    >
                      <button
                        type="button"
                        onPointerDown={stopBubble}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleVoicePlay(post);
                        }}
                        disabled={!audioAvailable}
                        className="w-20 h-20 rounded-full bg-white text-[#167BE0] flex items-center justify-center shadow-xl active:scale-95 transition-transform mb-4"
                        aria-label={isVoicePlaying ? t.statusTab.pauseLabel : t.statusTab.playLabel}
                      >
                        {isVoicePlaying ? (
                          <Pause className="w-8 h-8" />
                        ) : (
                          <Play className="w-8 h-8 ms-1" />
                        )}
                      </button>

                      <div className="flex items-center gap-1 h-7 mb-3">
                        {[16, 26, 18, 30, 22, 28, 16, 24, 20].map((h, bIdx) => (
                          <span
                            key={bIdx}
                            className={`w-1.5 rounded-full bg-white/85 transition-all ${
                              isVoicePlaying ? "animate-pulse" : "opacity-75"
                            }`}
                            style={{ height: `${h}px` }}
                          />
                        ))}
                      </div>

                      <div className="text-xs font-semibold text-white/90 tabular-nums">
                        {post.durationSec ? `0:${String(post.durationSec).padStart(2, "0")}` : t.statusTab.typeVoice}
                      </div>

                      {(displayText || tr?.transcript) && (
                        <p className="mt-3 text-white text-sm font-medium leading-snug max-w-xs break-words">
                          {displayText || tr?.transcript}
                        </p>
                      )}
                    </div>
                  ) : (
                    /* Text Status: Strict 1:1 square card */
                    <div
                      className={`w-full max-w-[min(100%,410px)] max-h-full aspect-square rounded-2xl bg-gradient-to-br ${bgGrad} p-7 flex flex-col items-center justify-center text-center shadow-2xl border border-white/15`}
                    >
                      <p className="text-white font-display font-bold text-xl sm:text-2xl leading-relaxed break-words max-w-sm">
                        {displayText}
                      </p>
                    </div>
                  )}
                </div>

                {/* Bottom Action Area: Reply + Stickers (on friend's status) + Single Bottom-Right Share Button */}
                <div
                  className="shrink-0 z-20 space-y-2 relative"
                  onPointerDown={stopBubble}
                  onTouchStart={stopBubble}
                >
                  {/* Sent-to-chat feedback toast */}
                  {isCurrentSlide &&
                    replyConfirmBanner &&
                    replyConfirmBanner.peerId === post.userId && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-600/95 text-white text-xs font-semibold shadow-lg">
                        <span className="flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5" />
                          {t.statusTab.sentToChat}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectUserChat(replyConfirmBanner.peerId)}
                          className="underline font-bold"
                        >
                          {t.statusTab.viewInChat}
                        </button>
                      </div>
                    )}

                  {/* Quick Sticker Tray (toggled by Smile button) */}
                  {isCurrentSlide && stickerOpen && !grp.isMine && (
                    <div className="rounded-2xl bg-slate-900 border border-white/15 p-2.5 shadow-2xl">
                      <div className="flex items-center justify-between mb-2 px-1">
                        <span className="text-[11px] font-semibold text-slate-300">
                          {t.statusTab.stickersTitle}
                        </span>
                        <button
                          type="button"
                          onClick={() => setStickerOpen(false)}
                          className="text-slate-400 hover:text-white p-1"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {STICKER_PACK.map((stk) => (
                          <button
                            key={stk}
                            type="button"
                            onClick={() => handleSendStatusReply(stk)}
                            disabled={sendingReply}
                            className="px-2 py-2 rounded-xl bg-white/10 hover:bg-[#167BE0] text-white text-xs font-semibold transition-colors active:scale-95 truncate"
                          >
                            {stk}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick Emoji/Sticker Shortcuts (Friend's status only) */}
                  {!grp.isMine && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      {QUICK_REACTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleSendStatusReply(emoji)}
                          disabled={sendingReply}
                          className="w-10 h-9 rounded-full bg-white/10 hover:bg-white/20 active:scale-90 text-base flex items-center justify-center shrink-0 transition-transform"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Bottom Control Row: Reply box (friend's status) + Single SUR Share button at bottom-right */}
                  <div className="flex items-center gap-2">
                    {!grp.isMine ? (
                      <div className="flex-1 flex items-center gap-1.5 bg-white/10 border border-white/15 rounded-full ps-2 pe-1.5 py-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => setStickerOpen((o) => !o)}
                          aria-label={t.statusTab.stickersTitle}
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                            stickerOpen
                              ? "bg-[#167BE0] text-white"
                              : "text-slate-200 hover:bg-white/10"
                          }`}
                        >
                          <Smile className="w-4 h-4" />
                        </button>
                        <input
                          type="text"
                          value={isCurrentSlide ? replyText : ""}
                          onChange={(e) => setReplyText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSendStatusReply();
                            }
                          }}
                          placeholder={t.statusTab.replyPlaceholder}
                          className="flex-1 min-w-0 bg-transparent text-white placeholder:text-slate-400 text-[13px] focus:outline-none"
                        />
                        {replyText.trim().length > 0 && isCurrentSlide && (
                          <button
                            type="button"
                            onClick={() => handleSendStatusReply()}
                            disabled={sendingReply}
                            aria-label={t.statusTab.sendAria}
                            className="w-9 h-9 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white flex items-center justify-center shrink-0 transition-colors"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex-1 text-xs text-slate-400 truncate ps-1">
                        {authorGroups.length > 1 ? t.statusTab.swipeHint : ""}
                      </div>
                    )}

                    {/* SINGLE Bottom-Right Share Button (SUR Contacts Only) */}
                    <button
                      type="button"
                      onClick={() => {
                        setShareTarget(post);
                        setShareSearch("");
                        setSentShareIds({});
                      }}
                      className="h-11 px-3.5 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg shadow-[#167BE0]/30 active:scale-95 transition-all shrink-0"
                      aria-label={t.statusTab.share}
                    >
                      <Share2 className="w-4 h-4" />
                      <span>{t.statusTab.share}</span>
                    </button>
                  </div>
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* Safe Delete Confirmation Modal (Prevents accidental deletion) */}
      {confirmDeletePost && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-5"
          onClick={() => !deletingId && setConfirmDeletePost(null)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">
                {t.statusTab.confirmDeleteTitle}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {t.statusTab.confirmDeleteDesc}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => setConfirmDeletePost(null)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors"
              >
                {t.statusTab.cancel}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={handleConfirmDelete}
                className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {deletingId ? t.statusTab.deleting : t.statusTab.deleteStatus}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUR-Only Friends Share Bottom Sheet (No WhatsApp / IMO / Copy Link / External Share) */}
      {shareTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShareTarget(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {t.statusTab.shareSheetTitle}
                </h3>
                <p className="text-[11.5px] text-slate-500">
                  {t.statusTab.shareFriendsOnlyHint}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareTarget(null)}
                className="w-10 h-10 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-3 h-10">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={shareSearch}
                  onChange={(e) => setShareSearch(e.target.value)}
                  placeholder={t.statusTab.searchFriends}
                  className="flex-1 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-2 py-1">
              {filteredShareFriends.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  {t.statusTab.noFriendsForShare}
                </div>
              ) : (
                filteredShareFriends.map((c) => {
                  const isSent = Boolean(sentShareIds[c.user.id]);
                  const isSending = sendingShareToId === c.user.id;
                  return (
                    <div
                      key={c.user.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={c.user.name} src={c.user.avatar} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {c.user.name}
                          </div>
                          <div
                            dir="ltr"
                            className="text-[11.5px] text-slate-500 truncate tabular-nums ltr-isolate"
                          >
                            {c.user.phone}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isSent || isSending}
                        onClick={() => handleShareToSurFriend(c.user.id)}
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                          isSent
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-[#167BE0] hover:bg-[#1268C4] text-white"
                        }`}
                      >
                        {isSent ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            {t.statusTab.sentToChat}
                          </>
                        ) : isSending ? (
                          "..."
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            {t.chatRoom.send}
                          </>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Status Upload Screen (Direct from "My Status": Text, Photo 1:1, Video 9:16, Voice 1:1 — Zero privacy/share clutter) */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setComposerOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {t.statusTab.createStatus}
                </h3>
                <p className="text-[11.5px] text-slate-500">
                  {t.statusTab.autoDeleteNote}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="w-10 h-10 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* 4 Clean Status Modes: Text, Photo, Video, Voice */}
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: "text", label: t.statusTab.typeText, Icon: Type },
                    { id: "image", label: t.statusTab.typePhoto, Icon: ImageIcon },
                    { id: "video", label: t.statusTab.typeVideo.split(" ")[0], Icon: Video },
                    { id: "voice", label: t.statusTab.typeVoice, Icon: Mic },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setComposeType(id);
                      setComposeError("");
                      setStagedMedia(null);
                    }}
                    className={`min-h-[44px] py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-xs font-semibold border transition-all ${
                      composeType === id
                        ? "bg-[#167BE0] text-white border-[#167BE0] shadow-sm"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {/* Hidden file inputs */}
              <input
                ref={photoGalleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handlePhotoFileSelected(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <input
                ref={photoCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  handlePhotoFileSelected(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <input
                ref={videoGalleryInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  handleVideoFileSelected(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />

              {/* Mode-Specific Composer Body */}
              {composeType === "text" && (
                <div className="space-y-3">
                  <div
                    className={`w-full max-w-[300px] mx-auto aspect-square rounded-2xl bg-gradient-to-br ${BG_GRADIENTS[composeBg]} p-5 flex items-center justify-center shadow-inner`}
                  >
                    <textarea
                      value={composeText}
                      onChange={(e) => setComposeText(e.target.value.slice(0, 300))}
                      placeholder={t.statusTab.shareStatusPlaceholder}
                      rows={4}
                      className="w-full bg-transparent text-white placeholder:text-white/65 text-center font-display font-bold text-lg resize-none focus:outline-none"
                    />
                  </div>

                  {/* Background gradient dots */}
                  <div className="flex items-center justify-center gap-2.5">
                    {(Object.keys(BG_GRADIENTS) as StatusBgStyle[]).map((style) => (
                      <button
                        key={style}
                        type="button"
                        aria-label={style}
                        onClick={() => setComposeBg(style)}
                        className={`w-8 h-8 rounded-full bg-gradient-to-br ${BG_GRADIENTS[style]} transition-transform ${
                          composeBg === style
                            ? "ring-2 ring-offset-2 ring-[#167BE0] scale-110"
                            : "opacity-80"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {composeType === "image" && (
                <div className="space-y-3">
                  {stagedMedia ? (
                    <div className="w-full max-w-[280px] mx-auto aspect-square rounded-2xl overflow-hidden bg-slate-900 relative shadow-md">
                      <img
                        src={stagedMedia.dataUrl}
                        alt={t.statusTab.previewLabel}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setStagedMedia(null)}
                        className="absolute top-2 end-2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <div className="absolute bottom-2 start-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] tabular-nums">
                        {formatBytesCompact(stagedMedia.compressedBytes)}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => photoGalleryInputRef.current?.click()}
                        className="min-h-[84px] rounded-2xl border-2 border-dashed border-slate-200 hover:border-[#167BE0] bg-slate-50 flex flex-col items-center justify-center gap-1.5 text-slate-700 text-xs font-semibold"
                      >
                        <ImageIcon className="w-5 h-5 text-[#167BE0]" />
                        {t.statusTab.pickFromGallery}
                      </button>
                      <button
                        type="button"
                        onClick={() => photoCameraInputRef.current?.click()}
                        className="min-h-[84px] rounded-2xl border-2 border-dashed border-slate-200 hover:border-[#167BE0] bg-slate-50 flex flex-col items-center justify-center gap-1.5 text-slate-700 text-xs font-semibold"
                      >
                        <Camera className="w-5 h-5 text-[#167BE0]" />
                        {t.statusTab.captureCamera}
                      </button>
                    </div>
                  )}

                  <input
                    type="text"
                    value={composeText}
                    onChange={(e) => setComposeText(e.target.value.slice(0, 200))}
                    placeholder={t.statusTab.captionPlaceholder}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#167BE0]"
                  />
                </div>
              )}

              {composeType === "video" && (
                <div className="space-y-3">
                  {stagedMedia ? (
                    <div className="w-full max-w-[210px] mx-auto aspect-[9/16] rounded-2xl overflow-hidden bg-black relative shadow-md">
                      <video
                        src={stagedMedia.dataUrl}
                        controls
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setStagedMedia(null)}
                        className="absolute top-2 end-2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <div className="absolute top-2 start-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] tabular-nums">
                        {formatBytesCompact(stagedMedia.compressedBytes)}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => videoGalleryInputRef.current?.click()}
                        className="min-h-[84px] rounded-2xl border-2 border-dashed border-slate-200 hover:border-[#167BE0] bg-slate-50 flex flex-col items-center justify-center gap-1.5 text-slate-700 text-xs font-semibold"
                      >
                        <Video className="w-5 h-5 text-[#167BE0]" />
                        {t.statusTab.pickFromGallery}
                      </button>
                      <button
                        type="button"
                        onClick={startLiveVideoCam}
                        className="min-h-[84px] rounded-2xl border-2 border-dashed border-slate-200 hover:border-[#167BE0] bg-slate-50 flex flex-col items-center justify-center gap-1.5 text-slate-700 text-xs font-semibold"
                      >
                        <Camera className="w-5 h-5 text-[#167BE0]" />
                        {t.statusTab.recordVideoBtn}
                      </button>
                    </div>
                  )}

                  <input
                    type="text"
                    value={composeText}
                    onChange={(e) => setComposeText(e.target.value.slice(0, 200))}
                    placeholder={t.statusTab.captionPlaceholder}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#167BE0]"
                  />
                </div>
              )}

              {composeType === "voice" && (
                <div className="space-y-3">
                  <div className="w-full max-w-[260px] mx-auto aspect-square rounded-2xl bg-gradient-to-br from-[#1268C4] via-[#167BE0] to-[#0A3A7A] p-5 flex flex-col items-center justify-center text-center text-white">
                    {stagedMedia ? (
                      <>
                        <audio
                          src={stagedMedia.dataUrl}
                          controls
                          className="w-full max-w-[210px] mb-3"
                        />
                        <button
                          type="button"
                          onClick={() => setStagedMedia(null)}
                          className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold"
                        >
                          {t.statusTab.deleteStatus}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={toggleVoiceRecording}
                          className={`w-16 h-16 rounded-full flex items-center justify-center shadow-xl transition-all mb-3 ${
                            voiceRecording
                              ? "bg-rose-500 text-white animate-pulse"
                              : "bg-white text-[#167BE0]"
                          }`}
                        >
                          {voiceRecording ? (
                            <Square className="w-6 h-6 fill-current" />
                          ) : (
                            <Mic className="w-7 h-7" />
                          )}
                        </button>
                        <div className="text-xs font-semibold">
                          {voiceRecording
                            ? `${t.statusTab.stopRecording} · 0:${String(voiceSec).padStart(2, "0")}`
                            : t.statusTab.recordVoiceBtn}
                        </div>
                      </>
                    )}
                  </div>

                  <input
                    type="text"
                    value={composeText}
                    onChange={(e) => setComposeText(e.target.value.slice(0, 200))}
                    placeholder={t.statusTab.captionPlaceholder}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#167BE0]"
                  />
                </div>
              )}

              {compressing && (
                <div className="rounded-xl bg-blue-50 px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[#167BE0] tabular-nums">
                  <span>{t.statusTab.compressing}</span>
                  <span>{compressPct}%</span>
                </div>
              )}

              {composeError && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-600">
                  {composeError}
                </div>
              )}
            </div>

            {/* Footer CTA */}
            <div className="px-4 py-3 border-t border-slate-100 bg-white">
              <button
                type="button"
                disabled={!canPost}
                onClick={handlePublishStatus}
                className="w-full min-h-[46px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-[#167BE0]/25 transition-all"
              >
                <Send className="w-4 h-4" />
                {posting ? t.statusTab.posting : t.statusTab.postButton}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live 9:16 Video Camera Modal */}
      {camOpen && (
        <div className="fixed inset-0 z-[60] bg-black flex flex-col items-center justify-between p-4">
          <div className="w-full flex items-center justify-between pt-safe">
            <span className="text-white text-sm font-semibold tabular-nums">
              {camRecording ? `0:${String(camSec).padStart(2, "0")} / 0:30` : "9:16"}
            </span>
            <button
              type="button"
              onClick={closeLiveVideoCam}
              className="w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 w-full flex items-center justify-center py-3">
            <video
              ref={camVideoRef}
              autoPlay
              muted
              playsInline
              className="h-full max-h-full aspect-[9/16] rounded-2xl object-cover bg-slate-900"
            />
          </div>

          <div className="pb-safe">
            <button
              type="button"
              onClick={toggleLiveVideoRecording}
              className={`w-16 h-16 rounded-full border-4 border-white flex items-center justify-center transition-all ${
                camRecording ? "bg-rose-600 scale-105" : "bg-rose-500"
              }`}
              aria-label={camRecording ? t.statusTab.stopRecording : t.statusTab.recordVideoBtn}
            >
              {camRecording && <Square className="w-6 h-6 text-white fill-current" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
