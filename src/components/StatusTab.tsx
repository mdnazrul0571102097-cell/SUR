import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  Check,
  Disc3,
  Eye,
  Film,
  Music,
  Pause,
  Play,
  Plus,
  Repeat2,
  Search,
  Send,
  Share2,
  Trash2,
  Type,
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
  getVideoDurationSec,
} from "../utils/mediaCompress";
import {
  decodeStatusMeta,
  encodeStatusMood,
  getFontClassForStatus,
  getStatusViewers,
  getStickerById,
  getThemeConfig,
  recordStatusViewOrReaction,
  renderStickerToPngBase64,
  STATUS_SOLID_BG,
  STATUS_STICKERS,
  STATUS_TEXT_THEMES,
  toFirestoreSafeBgStyle,
  type StatusStickerItem,
  type StatusThemeConfig,
  type StatusThemeId,
  type StatusViewerRecord,
} from "../utils/statusEnhancements";
import type {
  ContactItem,
  LanguageCode,
  Message,
  MessageType,
  StatusFontStyle,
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

type StatusHeaderTab = "my_status" | "status";

interface StagedMediaState {
  mediaType: "image" | "video";
  base64: string;
  dataUrl: string;
  mimeType: string;
  originalBytes: number;
  compressedBytes: number;
  durationSec?: number;
}

interface AttachedSoundState {
  sourcePostId: string;
  sourceUserName: string;
  audioUrl?: string;
  audioBase64?: string;
  audioMimeType?: string;
  playableSrc: string;
}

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

function resolveMediaSrc(st: StatusPost): string {
  if (st.mediaBase64) {
    return `data:${
      st.mediaMimeType || (st.type === "video" ? "video/webm" : "image/jpeg")
    };base64,${st.mediaBase64}`;
  }
  return st.mediaUrl || "";
}

function resolveAttachedSoundSrc(st: StatusPost): string {
  if (st.audioBase64) {
    return `data:${st.audioMimeType || "audio/webm"};base64,${st.audioBase64}`;
  }
  return st.audioUrl || "";
}

function resolveExtractableSound(st: StatusPost): AttachedSoundState | null {
  const explicitAudio = resolveAttachedSoundSrc(st);
  if (explicitAudio) {
    return {
      sourcePostId: st.id,
      sourceUserName: st.userName,
      audioUrl: st.audioUrl,
      audioBase64: st.audioBase64,
      audioMimeType: st.audioMimeType || "audio/mpeg",
      playableSrc: explicitAudio,
    };
  }
  if (st.type === "video") {
    const vidSrc = resolveMediaSrc(st);
    if (vidSrc) {
      return {
        sourcePostId: st.id,
        sourceUserName: st.userName,
        audioUrl: st.mediaUrl,
        audioBase64: st.mediaBase64,
        audioMimeType: st.mediaMimeType || "video/webm",
        playableSrc: vidSrc,
      };
    }
  }
  return null;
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
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      resolve(result.includes(",") ? result.split(",")[1] : result);
    };
    reader.onerror = () => reject(new Error(readErrorMsg));
    reader.readAsDataURL(blob);
  });
}

function StickerSvg({
  sticker,
  className = "w-10 h-10",
}: {
  sticker: StatusStickerItem;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: sticker.svgInner }}
    />
  );
}

/** Delicate flat corner floral/botanical vector accents for the soft text themes */
function FlatFloralAccents({ theme }: { theme: StatusThemeConfig }) {
  if (!theme.floralAccent || !theme.floralColor) return null;
  const col = theme.floralColor;

  if (theme.floralAccent === "blossom") {
    return (
      <>
        <svg
          viewBox="0 0 120 120"
          className="pointer-events-none absolute top-14 start-2 w-20 h-20 opacity-25"
          aria-hidden="true"
        >
          <circle cx="34" cy="34" r="10" fill={col} />
          <circle cx="50" cy="42" r="10" fill={col} />
          <circle cx="44" cy="58" r="10" fill={col} />
          <circle cx="28" cy="54" r="10" fill={col} />
          <circle cx="24" cy="39" r="10" fill={col} />
          <circle cx="37" cy="46" r="7" fill="#FFFFFF" />
          <circle cx="72" cy="24" r="5" fill={col} />
          <circle cx="22" cy="82" r="4" fill={col} />
        </svg>
        <svg
          viewBox="0 0 120 120"
          className="pointer-events-none absolute bottom-10 end-2 w-24 h-24 opacity-25 rotate-180"
          aria-hidden="true"
        >
          <circle cx="34" cy="34" r="10" fill={col} />
          <circle cx="50" cy="42" r="10" fill={col} />
          <circle cx="44" cy="58" r="10" fill={col} />
          <circle cx="28" cy="54" r="10" fill={col} />
          <circle cx="24" cy="39" r="10" fill={col} />
          <circle cx="37" cy="46" r="7" fill="#FFFFFF" />
          <circle cx="72" cy="24" r="5" fill={col} />
        </svg>
      </>
    );
  }

  if (theme.floralAccent === "lavender") {
    return (
      <>
        <svg
          viewBox="0 0 100 160"
          className="pointer-events-none absolute top-14 end-1 w-16 h-28 opacity-25"
          aria-hidden="true"
        >
          <path
            d="M52 145 Q50 85 56 20"
            stroke={col}
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
          <ellipse cx="44" cy="40" rx="8" ry="5" transform="rotate(-30 44 40)" fill={col} />
          <ellipse cx="64" cy="52" rx="8" ry="5" transform="rotate(28 64 52)" fill={col} />
          <ellipse cx="42" cy="68" rx="9" ry="5.5" transform="rotate(-28 42 68)" fill={col} />
          <ellipse cx="63" cy="82" rx="9" ry="5.5" transform="rotate(25 63 82)" fill={col} />
          <ellipse cx="44" cy="98" rx="8" ry="5" transform="rotate(-24 44 98)" fill={col} />
          <ellipse cx="56" cy="20" rx="6" ry="9" fill={col} />
        </svg>
        <svg
          viewBox="0 0 100 160"
          className="pointer-events-none absolute bottom-10 start-1 w-16 h-28 opacity-25 rotate-180"
          aria-hidden="true"
        >
          <path
            d="M52 145 Q50 85 56 20"
            stroke={col}
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
          <ellipse cx="44" cy="40" rx="8" ry="5" transform="rotate(-30 44 40)" fill={col} />
          <ellipse cx="64" cy="52" rx="8" ry="5" transform="rotate(28 64 52)" fill={col} />
          <ellipse cx="42" cy="68" rx="9" ry="5.5" transform="rotate(-28 42 68)" fill={col} />
          <ellipse cx="63" cy="82" rx="9" ry="5.5" transform="rotate(25 63 82)" fill={col} />
          <ellipse cx="56" cy="20" rx="6" ry="9" fill={col} />
        </svg>
      </>
    );
  }

  // leaf / botanical
  return (
    <>
      <svg
        viewBox="0 0 120 140"
        className="pointer-events-none absolute top-14 start-1 w-20 h-24 opacity-25"
        aria-hidden="true"
      >
        <path
          d="M16 120 Q42 74 86 22"
          stroke={col}
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        <path d="M36 92 C20 82 22 62 42 66 C48 76 46 88 36 92 Z" fill={col} />
        <path d="M56 64 C42 52 46 34 64 40 C68 50 66 60 56 64 Z" fill={col} />
        <path d="M48 82 C64 88 76 74 66 62 C56 64 50 72 48 82 Z" fill={col} />
        <path d="M68 52 C84 56 94 42 82 32 C74 34 68 42 68 52 Z" fill={col} />
      </svg>
      <svg
        viewBox="0 0 120 140"
        className="pointer-events-none absolute bottom-10 end-1 w-20 h-24 opacity-25 rotate-180"
        aria-hidden="true"
      >
        <path
          d="M16 120 Q42 74 86 22"
          stroke={col}
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        <path d="M36 92 C20 82 22 62 42 66 C48 76 46 88 36 92 Z" fill={col} />
        <path d="M56 64 C42 52 46 34 64 40 C68 50 66 60 56 64 Z" fill={col} />
        <path d="M48 82 C64 88 76 74 66 62 C56 64 50 72 48 82 Z" fill={col} />
      </svg>
    </>
  );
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

  // Header Tab: Default straight into "status" TikTok-style feed
  const [headerTab, setHeaderTab] = useState<StatusHeaderTab>("status");

  const [statuses, setStatuses] = useState<StatusPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [activeIndex, setActiveIndex] = useState(0);

  // Playback state
  const [isMuted, setIsMuted] = useState(false);
  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});
  const [audioPlayingId, setAudioPlayingId] = useState<string | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);

  // Big sticker burst animation overlay
  const [popSticker, setPopSticker] = useState<StatusStickerItem | null>(null);
  const popTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reply state (fixed bottom bar) — uncontrolled DOM + IME-aware for Bangla/Arabic/Hindi/Urdu keyboards
  const [replyText, setReplyText] = useState("");
  const [replyFocused, setReplyFocused] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const replyInputRef = useRef<HTMLInputElement | null>(null);
  const replyDraftRef = useRef("");
  const replyComposingRef = useRef(false);
  const replyComposingTextRef = useRef("");
  const [replyConfirmBanner, setReplyConfirmBanner] = useState<{
    peerId: string;
    peerName: string;
  } | null>(null);

  // Share sheet (Repost to My Status + Send to Friends — NO phone numbers!)
  const [shareTarget, setShareTarget] = useState<StatusPost | null>(null);
  const [shareSearch, setShareSearch] = useState("");
  const [sendingShareToId, setSendingShareToId] = useState<string | null>(null);
  const [sentShareIds, setSentShareIds] = useState<Record<string, boolean>>({});
  const [reposting, setReposting] = useState(false);
  const [repostedDone, setRepostedDone] = useState(false);

  // Safe delete modal (My Status)
  const [confirmDeletePost, setConfirmDeletePost] = useState<StatusPost | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // My Status Viewers modal ("কে দেখেছে · কি দিছে")
  const [viewersTargetPost, setViewersTargetPost] = useState<StatusPost | null>(null);
  const [viewsVersion, setViewsVersion] = useState(0);

  // New Status Composer (ONLY 2 buttons: Text | Video)
  const [composerOpen, setComposerOpen] = useState(false);
  const [composeMode, setComposeMode] = useState<"text" | "video">("text");
  const [composeText, setComposeText] = useState("");
  const [composeFocused, setComposeFocused] = useState(false);
  const composeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const composeCaptionInputRef = useRef<HTMLInputElement | null>(null);
  const composeDraftRef = useRef("");
  const composeComposingRef = useRef(false);
  const composeComposingTextRef = useRef("");
  const [composeThemeId, setComposeThemeId] = useState<StatusThemeId>("sur_blue");
  const [composeFont, setComposeFont] = useState<StatusFontStyle>("bold");
  const [composeError, setComposeError] = useState("");
  const [compressing, setCompressing] = useState(false);
  const [compressPct, setCompressPct] = useState(0);
  const [posting, setPosting] = useState(false);
  const [stagedMedia, setStagedMedia] = useState<StagedMediaState | null>(null);

  // Music Disc -> "Use This Sound" -> Direct Gallery -> Sound Preview -> Post
  const [soundSheetPost, setSoundSheetPost] = useState<StatusPost | null>(null);
  const [soundSheetPlaying, setSoundSheetPlaying] = useState(false);
  const [pendingSound, setPendingSound] = useState<AttachedSoundState | null>(null);
  const [soundPreviewOpen, setSoundPreviewOpen] = useState(false);
  const [soundPreviewPlaying, setSoundPreviewPlaying] = useState(true);
  const [soundPreviewCaption, setSoundPreviewCaption] = useState("");

  // DOM refs
  const feedRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Record<number, HTMLElement | null>>({});
  const videoElsRef = useRef<Record<string, HTMLVideoElement | null>>({});
  const feedBgAudioRef = useRef<HTMLAudioElement | null>(null);
  const soundSheetAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewSoundAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const unifiedGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const useSoundGalleryInputRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(composerOpen, () => setComposerOpen(false), 40);
  useBackHandler(soundPreviewOpen, () => closeSoundPreview(), 45);
  useBackHandler(Boolean(soundSheetPost), () => setSoundSheetPost(null), 48);
  useBackHandler(Boolean(viewersTargetPost), () => setViewersTargetPost(null), 52);
  useBackHandler(Boolean(shareTarget), () => setShareTarget(null), 55);
  useBackHandler(Boolean(confirmDeletePost), () => setConfirmDeletePost(null), 56);

  // Direct SUR friends only (exclude groups & self)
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

  const contactLookup = useMemo(
    () => new Map(surFriends.map((c) => [c.user.id, c.user])),
    [surFriends]
  );

  const loadStatuses = useCallback(async () => {
    try {
      const list = await dbService.fetchStatuses(token);
      setStatuses(list);
    } catch {
      // Keep existing list on weak network
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadStatuses();
    const handleOnline = () => {
      void loadStatuses();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [loadStatuses]);

  // Prune 24h expired statuses automatically
  useEffect(() => {
    const id = setInterval(() => {
      setNowTick(Date.now());
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  // All non-expired statuses partitioned into My Status vs Status (friends feed)
  const { myStatuses, friendStatuses } = useMemo(() => {
    const fresh = statuses
      .filter((st) => {
        const exp = st.expiresAt ?? st.createdAt + 24 * 60 * 60 * 1000;
        if (exp <= nowTick) return false;
        return st.userId === currentUser.id || friendIdSet.has(st.userId);
      })
      .map((st) => {
        if (st.userId === currentUser.id) {
          return {
            ...st,
            userName: currentUser.name,
            userAvatar: currentUser.avatar,
          };
        }
        const peer = contactLookup.get(st.userId);
        return peer
          ? { ...st, userName: peer.name, userAvatar: peer.avatar }
          : st;
      })
      .sort((a, b) => b.createdAt - a.createdAt);

    return {
      myStatuses: fresh.filter((s) => s.userId === currentUser.id),
      friendStatuses: fresh.filter((s) => s.userId !== currentUser.id),
    };
  }, [statuses, nowTick, currentUser.id, currentUser.name, currentUser.avatar, friendIdSet, contactLookup]);

  // Active vertical feed list for current header tab
  const feedItems = useMemo(() => {
    if (headerTab === "my_status") return myStatuses;
    return friendStatuses.length > 0 ? friendStatuses : myStatuses;
  }, [headerTab, myStatuses, friendStatuses]);

  // Reset scroll index smoothly when switching header tabs or shrinking list
  useEffect(() => {
    setActiveIndex(0);
    setReplyConfirmBanner(null);
    if (feedRef.current) {
      feedRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [headerTab]);

  useEffect(() => {
    if (feedItems.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= feedItems.length) {
      setActiveIndex(feedItems.length - 1);
    }
  }, [feedItems.length, activeIndex]);

  const activePost = feedItems[activeIndex] || null;
  const activeMeta = useMemo(
    () => (activePost ? decodeStatusMeta(activePost) : null),
    [activePost]
  );

  const anyModalOpen =
    composerOpen ||
    soundPreviewOpen ||
    Boolean(soundSheetPost) ||
    Boolean(viewersTargetPost) ||
    Boolean(shareTarget) ||
    Boolean(confirmDeletePost);

  // Stop helper for all audio elements
  const stopFeedAudio = useCallback(() => {
    if (feedBgAudioRef.current) {
      feedBgAudioRef.current.pause();
      feedBgAudioRef.current = null;
    }
    setAudioPlayingId(null);
    setPlayingVoiceId(null);
  }, []);

  const stopSoundSheetAudio = useCallback(() => {
    if (soundSheetAudioRef.current) {
      soundSheetAudioRef.current.pause();
      soundSheetAudioRef.current = null;
    }
    setSoundSheetPlaying(false);
  }, []);

  const stopPreviewSoundAudio = useCallback(() => {
    if (previewSoundAudioRef.current) {
      previewSoundAudioRef.current.pause();
      previewSoundAudioRef.current = null;
    }
    setSoundPreviewPlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      stopFeedAudio();
      stopSoundSheetAudio();
      stopPreviewSoundAudio();
      if (popTimerRef.current) clearTimeout(popTimerRef.current);
    };
  }, [stopFeedAudio, stopSoundSheetAudio, stopPreviewSoundAudio]);

  // Track active slide via IntersectionObserver (TikTok vertical snap)
  useEffect(() => {
    const root = feedRef.current;
    if (!root || feedItems.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idx = Number((entry.target as HTMLElement).dataset.feedIndex || 0);
            setActiveIndex(idx);
            setReplyConfirmBanner(null);
          }
        }
      },
      { root, threshold: [0.6, 0.85] }
    );

    Object.values(slideRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [feedItems.length, headerTab]);

  // Record a view automatically when viewing a friend's status
  useEffect(() => {
    if (!activePost || activePost.userId === currentUser.id) return;
    recordStatusViewOrReaction(activePost.id, {
      viewerId: currentUser.id,
      viewerName: currentUser.name,
      viewerAvatar: currentUser.avatar,
    });
    setViewsVersion((v) => v + 1);
  }, [activePost?.id, activePost?.userId, currentUser.id, currentUser.name, currentUser.avatar]);

  // Auto-play active video & attached sound, pause everything else
  useEffect(() => {
    // 1. Control video elements
    Object.entries(videoElsRef.current).forEach(([id, vid]) => {
      if (!vid) return;
      const isActive = activePost?.id === id && activePost.type === "video";
      if (isActive && !anyModalOpen && !pausedMap[id]) {
        const hasSeparateSound = Boolean(resolveAttachedSoundSrc(activePost));
        vid.muted = isMuted || hasSeparateSound;
        vid.play().catch(() => {
          // If unmuted autoplay blocked by browser, fallback gracefully to muted play
          vid.muted = true;
          vid.play().catch(() => {});
        });
      } else {
        vid.pause();
      }
    });

    // 2. Control attached sound track (photo with music or video with overlaid sound)
    stopFeedAudio();
    if (!activePost || anyModalOpen || pausedMap[activePost.id]) return;
    if (activePost.type === "voice") return; // voice plays on explicit play button
    const soundSrc = resolveAttachedSoundSrc(activePost);
    if (!soundSrc) return;

    const audio = new Audio(soundSrc);
    audio.loop = true;
    audio.muted = isMuted;
    feedBgAudioRef.current = audio;
    audio.onplay = () => setAudioPlayingId(activePost.id);
    audio.onpause = () => setAudioPlayingId((cur) => (cur === activePost.id ? null : cur));
    audio.play().catch(() => {
      setAudioPlayingId(null);
    });

    return () => {
      audio.pause();
      if (feedBgAudioRef.current === audio) {
        feedBgAudioRef.current = null;
      }
    };
  }, [activePost, anyModalOpen, isMuted, pausedMap, stopFeedAudio]);

  // Update mute live on running feed audio
  useEffect(() => {
    if (feedBgAudioRef.current) {
      feedBgAudioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // Sync Sound Sheet preview audio
  useEffect(() => {
    stopSoundSheetAudio();
  }, [soundSheetPost?.id, stopSoundSheetAudio]);

  // Sync Sound Preview modal (photo/video + attached sound before posting)
  useEffect(() => {
    if (!soundPreviewOpen || !pendingSound?.playableSrc) {
      stopPreviewSoundAudio();
      return;
    }
    const audio = new Audio(pendingSound.playableSrc);
    audio.loop = true;
    previewSoundAudioRef.current = audio;
    setSoundPreviewPlaying(true);
    audio.play().catch(() => {
      setSoundPreviewPlaying(false);
    });
    if (previewVideoRef.current) {
      previewVideoRef.current.muted = true;
      previewVideoRef.current.play().catch(() => {});
    }
    return () => {
      audio.pause();
      if (previewSoundAudioRef.current === audio) {
        previewSoundAudioRef.current = null;
      }
    };
  }, [soundPreviewOpen, pendingSound?.playableSrc, stopPreviewSoundAudio]);

  const toggleSoundPreviewPlayback = () => {
    const audio = previewSoundAudioRef.current;
    const vid = previewVideoRef.current;
    if (!audio) return;
    if (soundPreviewPlaying) {
      audio.pause();
      vid?.pause();
      setSoundPreviewPlaying(false);
    } else {
      audio.play().catch(() => {});
      if (vid) {
        vid.muted = true;
        vid.play().catch(() => {});
      }
      setSoundPreviewPlaying(true);
    }
  };

  const toggleSoundSheetPlayback = () => {
    if (!soundSheetPost) return;
    const extracted = resolveExtractableSound(soundSheetPost);
    if (!extracted) return;

    if (soundSheetPlaying && soundSheetAudioRef.current) {
      soundSheetAudioRef.current.pause();
      setSoundSheetPlaying(false);
      return;
    }

    stopSoundSheetAudio();
    const audio = new Audio(extracted.playableSrc);
    audio.loop = true;
    soundSheetAudioRef.current = audio;
    audio.onplay = () => setSoundSheetPlaying(true);
    audio.onpause = () => setSoundSheetPlaying(false);
    audio.play().catch(() => setSoundSheetPlaying(false));
  };

  const handleToggleActiveMediaPlayback = (post: StatusPost) => {
    const hasSeparateSound = Boolean(resolveAttachedSoundSrc(post));
    if (post.type === "video" || hasSeparateSound) {
      // If audio was blocked by browser autoplay, first tap unlocks playback cleanly
      if (hasSeparateSound && !audioPlayingId && !pausedMap[post.id] && feedBgAudioRef.current) {
        feedBgAudioRef.current.muted = false;
        setIsMuted(false);
        feedBgAudioRef.current.play().catch(() => {});
        return;
      }
      setPausedMap((prev) => ({
        ...prev,
        [post.id]: !prev[post.id],
      }));
    }
  };

  const handleToggleLegacyVoice = (post: StatusPost) => {
    if (playingVoiceId === post.id) {
      stopFeedAudio();
      return;
    }
    const src = resolveAttachedSoundSrc(post);
    if (!src) return;
    stopFeedAudio();
    const audio = new Audio(src);
    feedBgAudioRef.current = audio;
    setPlayingVoiceId(post.id);
    audio.onended = () => setPlayingVoiceId(null);
    audio.onerror = () => setPlayingVoiceId(null);
    audio.play().catch(() => setPlayingVoiceId(null));
  };

  // Build quoted status preview for private chat reply
  const buildReplyPreview = (post: StatusPost) => {
    const safeText = typeof post.text === "string" ? post.text : "";
    const labelMap: Record<StatusType, string> = {
      text: safeText.slice(0, 70),
      image: safeText ? `📷 ${safeText.slice(0, 55)}` : `📷 ${t.statusTab.typePhoto}`,
      video: safeText ? `🎬 ${safeText.slice(0, 55)}` : `🎬 ${t.statusTab.videoShortLabel}`,
      voice: safeText ? `🎤 ${safeText.slice(0, 55)}` : `🎤 ${t.statusTab.voiceStatusLabel}`,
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

  const syncReplyDraftFromEl = useCallback(
    (
      el: HTMLInputElement | null,
      opts?: { fallbackData?: string; allowEmptyDuringComposition?: boolean }
    ) => {
      const domVal = el?.value ?? "";
      const fallback = opts?.fallbackData ?? "";
      const effective = domVal.length > 0 ? domVal : fallback;
      if (
        !effective &&
        replyComposingRef.current &&
        !opts?.allowEmptyDuringComposition &&
        replyDraftRef.current.length > 0
      ) {
        return;
      }
      if (effective !== replyDraftRef.current) {
        replyDraftRef.current = effective;
        setReplyText(effective);
      }
    },
    []
  );

  const clearReplyInput = useCallback(() => {
    replyDraftRef.current = "";
    replyComposingRef.current = false;
    replyComposingTextRef.current = "";
    if (replyInputRef.current) {
      replyInputRef.current.value = "";
    }
    setReplyText("");
  }, []);

  const syncComposeDraftFromEl = useCallback(
    (
      el: HTMLTextAreaElement | HTMLInputElement | null,
      maxLen: number,
      opts?: { fallbackData?: string; allowEmptyDuringComposition?: boolean }
    ) => {
      const domVal = el?.value ?? "";
      const fallback = opts?.fallbackData ?? "";
      const raw = domVal.length > 0 ? domVal : fallback;
      const effective = raw.length > maxLen ? raw.slice(0, maxLen) : raw;
      if (
        !effective &&
        composeComposingRef.current &&
        !opts?.allowEmptyDuringComposition &&
        composeDraftRef.current.length > 0
      ) {
        return;
      }
      if (effective !== composeDraftRef.current) {
        composeDraftRef.current = effective;
        setComposeText(effective);
      }
    },
    []
  );

  // Bind native IME listeners to the Status reply/comment input (fixes Bangla/Arabic/Hindi/Urdu Send button)
  const activePostIdForReply = activePost?.id ?? "";
  const showReplyInput =
    headerTab !== "my_status" &&
    Boolean(activePost) &&
    activePost?.userId !== currentUser.id;
  useEffect(() => {
    const el = replyInputRef.current;
    if (!el || !showReplyInput) return;

    const handleBeforeInput = (ev: Event) => {
      const ie = ev as InputEvent;
      if (typeof ie.data === "string" && ie.data.length > 0) {
        replyComposingTextRef.current = el.value.length > 0 ? el.value : ie.data;
        syncReplyDraftFromEl(el, { fallbackData: replyComposingTextRef.current });
      }
      requestAnimationFrame(() => {
        if (replyInputRef.current) {
          syncReplyDraftFromEl(replyInputRef.current, {
            fallbackData: replyComposingTextRef.current,
          });
        }
      });
    };

    const handleNativeInput = () => {
      syncReplyDraftFromEl(el, {
        fallbackData: replyComposingTextRef.current,
        allowEmptyDuringComposition: el.value.length === 0 && !replyComposingRef.current,
      });
    };

    const handleTextInput = (ev: Event) => {
      const data = (ev as unknown as { data?: string }).data;
      if (typeof data === "string" && data.length > 0) {
        replyComposingTextRef.current = el.value.length > 0 ? el.value : data;
        syncReplyDraftFromEl(el, { fallbackData: replyComposingTextRef.current });
      }
    };

    const handleCompStart = () => {
      replyComposingRef.current = true;
    };

    const handleCompUpdate = (ev: CompositionEvent) => {
      replyComposingRef.current = true;
      if (typeof ev.data === "string") {
        replyComposingTextRef.current = ev.data;
      }
      syncReplyDraftFromEl(el, {
        fallbackData: replyComposingTextRef.current,
        allowEmptyDuringComposition: ev.data === "",
      });
      requestAnimationFrame(() => {
        if (replyInputRef.current) {
          syncReplyDraftFromEl(replyInputRef.current, {
            fallbackData: replyComposingTextRef.current,
            allowEmptyDuringComposition: ev.data === "",
          });
        }
      });
    };

    const handleCompEnd = () => {
      replyComposingRef.current = false;
      replyComposingTextRef.current = "";
      syncReplyDraftFromEl(el, { allowEmptyDuringComposition: true });
      requestAnimationFrame(() => {
        if (replyInputRef.current) {
          syncReplyDraftFromEl(replyInputRef.current, { allowEmptyDuringComposition: true });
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
  }, [showReplyInput, activePostIdForReply, syncReplyDraftFromEl]);

  useEffect(() => {
    if (!replyFocused || !showReplyInput) return;
    const timer = window.setInterval(() => {
      const el = replyInputRef.current;
      if (!el) return;
      const domVal = el.value;
      if (domVal.length > 0 && domVal !== replyDraftRef.current) {
        syncReplyDraftFromEl(el);
      } else if (
        domVal.length === 0 &&
        replyDraftRef.current.length > 0 &&
        !replyComposingRef.current
      ) {
        syncReplyDraftFromEl(el, { allowEmptyDuringComposition: true });
      }
    }, 120);
    return () => window.clearInterval(timer);
  }, [replyFocused, showReplyInput, syncReplyDraftFromEl]);

  // Clear reply input when switching to a different status post
  useEffect(() => {
    clearReplyInput();
  }, [activePostIdForReply, clearReplyInput]);

  // Bind native IME listeners to the New Status Text Composer textarea & media caption input
  useEffect(() => {
    if (!composerOpen) return;
    const el: HTMLTextAreaElement | HTMLInputElement | null =
      composeMode === "text" ? composeTextareaRef.current : composeCaptionInputRef.current;
    if (!el) return;
    const maxLen = composeMode === "text" ? 300 : 200;

    const handleBeforeInput = (ev: Event) => {
      const ie = ev as InputEvent;
      if (typeof ie.data === "string" && ie.data.length > 0) {
        composeComposingTextRef.current = el.value.length > 0 ? el.value : ie.data;
        syncComposeDraftFromEl(el, maxLen, { fallbackData: composeComposingTextRef.current });
      }
      requestAnimationFrame(() => {
        syncComposeDraftFromEl(el, maxLen, { fallbackData: composeComposingTextRef.current });
      });
    };

    const handleNativeInput = () => {
      syncComposeDraftFromEl(el, maxLen, {
        fallbackData: composeComposingTextRef.current,
        allowEmptyDuringComposition: el.value.length === 0 && !composeComposingRef.current,
      });
    };

    const handleTextInput = (ev: Event) => {
      const data = (ev as unknown as { data?: string }).data;
      if (typeof data === "string" && data.length > 0) {
        composeComposingTextRef.current = el.value.length > 0 ? el.value : data;
        syncComposeDraftFromEl(el, maxLen, { fallbackData: composeComposingTextRef.current });
      }
    };

    const handleCompStart = () => {
      composeComposingRef.current = true;
    };

    const handleCompUpdate = (ev: Event) => {
      const ce = ev as CompositionEvent;
      composeComposingRef.current = true;
      if (typeof ce.data === "string") {
        composeComposingTextRef.current = ce.data;
      }
      syncComposeDraftFromEl(el, maxLen, {
        fallbackData: composeComposingTextRef.current,
        allowEmptyDuringComposition: ce.data === "",
      });
      requestAnimationFrame(() => {
        syncComposeDraftFromEl(el, maxLen, {
          fallbackData: composeComposingTextRef.current,
          allowEmptyDuringComposition: ce.data === "",
        });
      });
    };

    const handleCompEnd = () => {
      composeComposingRef.current = false;
      composeComposingTextRef.current = "";
      syncComposeDraftFromEl(el, maxLen, { allowEmptyDuringComposition: true });
      requestAnimationFrame(() => {
        syncComposeDraftFromEl(el, maxLen, { allowEmptyDuringComposition: true });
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
  }, [composerOpen, composeMode, syncComposeDraftFromEl]);

  useEffect(() => {
    if (!composerOpen || !composeFocused) return;
    const maxLen = composeMode === "text" ? 300 : 200;
    const timer = window.setInterval(() => {
      const el =
        composeMode === "text" ? composeTextareaRef.current : composeCaptionInputRef.current;
      if (!el) return;
      const domVal = el.value;
      if (domVal.length > 0 && domVal !== composeDraftRef.current) {
        syncComposeDraftFromEl(el, maxLen);
      } else if (
        domVal.length === 0 &&
        composeDraftRef.current.length > 0 &&
        !composeComposingRef.current
      ) {
        syncComposeDraftFromEl(el, maxLen, { allowEmptyDuringComposition: true });
      }
    }, 120);
    return () => window.clearInterval(timer);
  }, [composerOpen, composeFocused, composeMode, syncComposeDraftFromEl]);

  // Send text reply into author's private SUR chat + record in views/reactions
  const handleSendTextReply = async () => {
    if (!activePost || activePost.userId === currentUser.id) return;
    const liveRaw =
      replyInputRef.current?.value ||
      replyDraftRef.current ||
      replyComposingTextRef.current ||
      replyText;
    const body = liveRaw.trim();
    if (!body || sendingReply) return;

    setSendingReply(true);
    try {
      const sent = await dbService.sendTextMessage(token, activePost.userId, body, {
        replyTo: buildReplyPreview(activePost),
      });
      onMessageSent?.(sent);
      recordStatusViewOrReaction(activePost.id, {
        viewerId: currentUser.id,
        viewerName: currentUser.name,
        viewerAvatar: currentUser.avatar,
        reactionText: body,
      });
      setViewsVersion((v) => v + 1);
      clearReplyInput();
      setReplyConfirmBanner({
        peerId: activePost.userId,
        peerName: activePost.userName,
      });
      setTimeout(() => {
        setReplyConfirmBanner((cur) =>
          cur?.peerId === activePost.userId ? null : cur
        );
      }, 3200);
    } catch {
      // ignore transient network error
    } finally {
      setSendingReply(false);
    }
  };

  // Send LARGE illustrated sticker to author's private chat + pop big visual sticker
  const handleSendLargeSticker = async (sticker: StatusStickerItem) => {
    if (!activePost || activePost.userId === currentUser.id || sendingReply) return;

    // Immediate crisp visual burst on the status card
    setPopSticker(sticker);
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    popTimerRef.current = setTimeout(() => setPopSticker(null), 950);

    setSendingReply(true);
    try {
      const { base64, sizeBytes } = await renderStickerToPngBase64(sticker);
      const sent = await dbService.sendMediaMessage(token, activePost.userId, {
        type: "image",
        mediaBase64: base64,
        mediaMimeType: "image/png",
        mediaQuality: "normal",
        fileName: `${sticker.id}.png`,
        fileSize: sizeBytes,
        text: sticker.label,
        replyTo: buildReplyPreview(activePost),
      });
      onMessageSent?.(sent);
      recordStatusViewOrReaction(activePost.id, {
        viewerId: currentUser.id,
        viewerName: currentUser.name,
        viewerAvatar: currentUser.avatar,
        stickerId: sticker.id,
        reactionText: sticker.label,
      });
      setViewsVersion((v) => v + 1);
      setReplyConfirmBanner({
        peerId: activePost.userId,
        peerName: activePost.userName,
      });
      setTimeout(() => {
        setReplyConfirmBanner((cur) =>
          cur?.peerId === activePost.userId ? null : cur
        );
      }, 3200);
    } catch {
      // Fallback to clean text if canvas fails
      try {
        const sent = await dbService.sendTextMessage(
          token,
          activePost.userId,
          sticker.label,
          { replyTo: buildReplyPreview(activePost) }
        );
        onMessageSent?.(sent);
      } catch {
        // ignore
      }
    } finally {
      setSendingReply(false);
    }
  };

  // Repost another user's status directly to My Status (24h TTL)
  const handleRepostToMyStatus = async () => {
    if (!shareTarget || reposting) return;
    setReposting(true);
    try {
      const meta = decodeStatusMeta(shareTarget);
      const moodStr = encodeStatusMood({
        themeId: shareTarget.type === "text" ? meta.theme.id : undefined,
        fontStyle: shareTarget.type === "text" ? meta.fontStyle : undefined,
        hasSound: meta.hasSound,
        repostAuthor: shareTarget.userName,
      });

      const created = await dbService.postStatus(token, {
        type: shareTarget.type,
        text: shareTarget.text,
        mood: moodStr,
        bgStyle:
          shareTarget.type === "text"
            ? toFirestoreSafeBgStyle(meta.theme.id)
            : undefined,
        mediaUrl: shareTarget.mediaUrl,
        mediaBase64: shareTarget.mediaBase64,
        mediaMimeType: shareTarget.mediaMimeType,
        audioUrl: shareTarget.audioUrl,
        audioBase64: shareTarget.audioBase64,
        audioMimeType: shareTarget.audioMimeType,
        durationSec: shareTarget.durationSec,
        sizeBytes: shareTarget.sizeBytes,
        privacy: "friends",
        allowShare: true,
      });

      setStatuses((prev) => [created, ...prev]);
      setRepostedDone(true);
    } catch {
      // ignore transient error
    } finally {
      setReposting(false);
    }
  };

  // Share to SUR friend (inside Share sheet)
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
            text: shareTarget.text || shareTarget.userName,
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
      } else {
        sent = await dbService.sendTextMessage(
          token,
          friendId,
          shareTarget.text || shareTarget.userName,
          { forwarded: true }
        );
      }

      onMessageSent?.(sent);
      setSentShareIds((prev) => ({ ...prev, [friendId]: true }));
    } catch {
      // ignore
    } finally {
      setSendingShareToId(null);
    }
  };

  // Delete own status with confirmation
  const handleConfirmDelete = async () => {
    if (!confirmDeletePost) return;
    const targetId = confirmDeletePost.id;
    setDeletingId(targetId);
    try {
      await dbService.deleteStatus(token, targetId);
      setStatuses((prev) => prev.filter((s) => s.id !== targetId));
      setConfirmDeletePost(null);
    } catch {
      // ignore
    } finally {
      setDeletingId(null);
    }
  };

  // Unified gallery file handler (accepts BOTH Photo & Video, compresses to reduce MB!)
  const processUnifiedGalleryFile = async (
    file: File | undefined
  ): Promise<StagedMediaState | null> => {
    if (!file) return null;
    setComposeError("");
    setCompressing(true);
    setCompressPct(15);
    try {
      const isVideo = file.type.startsWith("video/");
      if (isVideo) {
        const dur = await getVideoDurationSec(file);
        if (dur > 31) {
          setComposeError(t.statusTab.videoTooLong);
          return null;
        }
        const result = await compressStatusVideo(file, (pct) => setCompressPct(pct));
        return {
          mediaType: "video",
          base64: result.base64,
          dataUrl: result.dataUrl,
          mimeType: result.mimeType,
          originalBytes: file.size,
          compressedBytes: result.sizeBytes,
          durationSec: result.durationSec || Math.max(1, Math.round(dur)),
        };
      } else {
        const result = await compressStatusPhoto(file);
        setCompressPct(100);
        return {
          mediaType: "image",
          base64: result.base64,
          dataUrl: result.dataUrl,
          mimeType: result.mimeType,
          originalBytes: file.size,
          compressedBytes: result.sizeBytes,
        };
      }
    } catch (err) {
      setComposeError(
        err instanceof Error
          ? err.message
          : file.type.startsWith("video/")
          ? t.statusTab.processVideoError
          : t.statusTab.processPhotoError
      );
      return null;
    } finally {
      setCompressing(false);
    }
  };

  // New Status Composer handlers (ONLY 2 buttons: Text | Video)
  const resetComposer = () => {
    setComposeMode("text");
    setComposeText("");
    composeDraftRef.current = "";
    composeComposingRef.current = false;
    composeComposingTextRef.current = "";
    if (composeTextareaRef.current) composeTextareaRef.current.value = "";
    if (composeCaptionInputRef.current) composeCaptionInputRef.current.value = "";
    setComposeThemeId("sur_blue");
    setComposeFont("bold");
    setComposeError("");
    setStagedMedia(null);
    setCompressing(false);
    setCompressPct(0);
  };

  const openNewStatusComposer = () => {
    resetComposer();
    setComposerOpen(true);
  };

  const handleComposerGalleryChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const processed = await processUnifiedGalleryFile(file);
    if (processed) {
      setStagedMedia(processed);
      setComposeMode("video");
    }
  };

  const canPostComposer = useMemo(() => {
    if (posting || compressing) return false;
    if (composeMode === "text") {
      return (
        composeText.trim().length > 0 ||
        composeDraftRef.current.trim().length > 0 ||
        composeComposingTextRef.current.trim().length > 0
      );
    }
    return Boolean(stagedMedia);
  }, [posting, compressing, composeMode, composeText, stagedMedia]);

  const handlePublishFromComposer = async () => {
    if (!canPostComposer) return;
    const liveComposeText = (
      (composeMode === "text"
        ? composeTextareaRef.current?.value
        : composeCaptionInputRef.current?.value) ||
      composeDraftRef.current ||
      composeComposingTextRef.current ||
      composeText
    )
      .slice(0, composeMode === "text" ? 300 : 200)
      .trim();
    if (composeMode === "text" && !liveComposeText) return;
    setPosting(true);
    setComposeError("");
    try {
      const isText = composeMode === "text";
      const postType: StatusType = isText ? "text" : stagedMedia!.mediaType;
      const moodStr = isText
        ? encodeStatusMood({
            themeId: composeThemeId,
            fontStyle: composeFont,
          })
        : postType === "video"
        ? encodeStatusMood({ hasSound: true })
        : undefined;

      const created = await dbService.postStatus(token, {
        type: postType,
        text: liveComposeText,
        mood: moodStr,
        bgStyle: isText ? toFirestoreSafeBgStyle(composeThemeId) : undefined,
        mediaBase64: !isText ? stagedMedia?.base64 : undefined,
        mediaMimeType: !isText ? stagedMedia?.mimeType : undefined,
        durationSec: !isText ? stagedMedia?.durationSec : undefined,
        sizeBytes: !isText ? stagedMedia?.compressedBytes : undefined,
        privacy: "friends",
        allowShare: true,
      });

      setStatuses((prev) => [created, ...prev]);
      setComposerOpen(false);
      resetComposer();
      setHeaderTab("my_status");
      setActiveIndex(0);
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : t.statusTab.postStatusError);
    } finally {
      setPosting(false);
    }
  };

  // "Use This Sound" flow: click button -> open phone gallery DIRECTLY (no intermediate page!)
  const handleClickUseThisSound = () => {
    if (!soundSheetPost) return;
    const extracted = resolveExtractableSound(soundSheetPost);
    if (!extracted) return;
    stopSoundSheetAudio();
    setPendingSound(extracted);
    setSoundSheetPost(null);
    // Open device gallery immediately accepting both photos and videos
    useSoundGalleryInputRef.current?.click();
  };

  const handleUseSoundGalleryChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !pendingSound) return;
    setSoundPreviewCaption("");
    setSoundPreviewOpen(true);
    setStagedMedia(null);
    const processed = await processUnifiedGalleryFile(file);
    if (processed) {
      setStagedMedia(processed);
    } else {
      setSoundPreviewOpen(false);
      setPendingSound(null);
    }
  };

  const closeSoundPreview = () => {
    stopPreviewSoundAudio();
    setSoundPreviewOpen(false);
    setStagedMedia(null);
    setPendingSound(null);
    setSoundPreviewCaption("");
    setComposeError("");
  };

  const handlePublishWithSound = async () => {
    if (!stagedMedia || !pendingSound || posting || compressing) return;
    setPosting(true);
    setComposeError("");
    try {
      const moodStr = encodeStatusMood({ hasSound: true });
      const created = await dbService.postStatus(token, {
        type: stagedMedia.mediaType,
        text: soundPreviewCaption.trim(),
        mood: moodStr,
        mediaBase64: stagedMedia.base64,
        mediaMimeType: stagedMedia.mimeType,
        audioUrl: pendingSound.audioUrl,
        audioBase64: pendingSound.audioBase64,
        audioMimeType: pendingSound.audioMimeType || "audio/mpeg",
        durationSec: stagedMedia.durationSec,
        sizeBytes: stagedMedia.compressedBytes,
        privacy: "friends",
        allowShare: true,
      });

      setStatuses((prev) => [created, ...prev]);
      closeSoundPreview();
      setHeaderTab("my_status");
      setActiveIndex(0);
    } catch (err) {
      setComposeError(err instanceof Error ? err.message : t.statusTab.postStatusError);
    } finally {
      setPosting(false);
    }
  };

  // Search SUR friends in Share sheet by NAME ONLY (never phone!)
  const filteredShareFriends = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    if (!q) return surFriends;
    return surFriends.filter((c) => (c.user.name || "").toLowerCase().includes(q));
  }, [surFriends, shareSearch]);

  // Viewers list for the currently selected My Status post
  const activeMyStatusViewers = useMemo<StatusViewerRecord[]>(() => {
    void viewsVersion;
    if (!viewersTargetPost) return [];
    return getStatusViewers(viewersTargetPost.id);
  }, [viewersTargetPost, viewsVersion]);

  const activePostViewCount = useMemo(() => {
    void viewsVersion;
    if (!activePost || activePost.userId !== currentUser.id) return 0;
    return getStatusViewers(activePost.id).length;
  }, [activePost, currentUser.id, viewsVersion]);

  // Does the currently active post have music/sound? -> Controls the tiny disc in the blue header
  const activePostSound = useMemo(
    () => (activePost && activeMeta?.hasSound ? resolveExtractableSound(activePost) : null),
    [activePost, activeMeta]
  );

  const isDiscSpinning = Boolean(
    activePost &&
      activePostSound &&
      !anyModalOpen &&
      !pausedMap[activePost.id]
  );

  const isActiveOwnPost = Boolean(activePost && activePost.userId === currentUser.id);
  const activeComposerTheme = getThemeConfig(composeThemeId);

  return (
    <div
      className="flex-1 flex flex-col min-h-0 relative overflow-hidden pb-[calc(46px+env(safe-area-inset-bottom,0px))] md:pb-0"
      style={{ backgroundColor: STATUS_SOLID_BG }}
    >
      {/* Hidden unified gallery inputs (Photo + Video) */}
      <input
        ref={unifiedGalleryInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={handleComposerGalleryChange}
      />
      <input
        ref={useSoundGalleryInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={handleUseSoundGalleryChange}
      />

      {/* 1. Blue SUR Header (Same blue as Home, NO SUR text, NO camera/X icons, centered My Status | Status, tiny spinning music disc on right ONLY if sound exists) */}
      <header className="relative z-20 bg-[#167BE0] shadow-[0_1px_4px_rgba(15,23,42,0.10)] pt-safe shrink-0">
        <div className="px-3 py-2 grid grid-cols-[44px_1fr_44px] items-center h-[62px]">
          {/* Left balanced spacer so center tabs never shift */}
          <div className="w-11 h-11" aria-hidden="true" />

          {/* Center Tabs: My Status | Status (Active gets clean white rounded outline) */}
          <div
            role="tablist"
            className="flex items-center justify-center gap-2 min-w-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={headerTab === "my_status"}
              onClick={() => setHeaderTab("my_status")}
              className={`min-h-[34px] text-[13.5px] leading-none whitespace-nowrap shrink-0 transition-all ${
                headerTab === "my_status"
                  ? "px-3.5 py-1.5 rounded-full border-[1.5px] border-white bg-white/12 text-white font-bold"
                  : "px-2.5 py-1.5 rounded-full border-[1.5px] border-transparent text-white/80 hover:text-white font-medium"
              }`}
            >
              {t.statusTab.myStatus}
            </button>

            <span className="text-white/45 text-sm select-none" aria-hidden="true">
              |
            </span>

            <button
              type="button"
              role="tab"
              aria-selected={headerTab === "status"}
              onClick={() => setHeaderTab("status")}
              className={`min-h-[34px] text-[13.5px] leading-none whitespace-nowrap shrink-0 transition-all ${
                headerTab === "status"
                  ? "px-3.5 py-1.5 rounded-full border-[1.5px] border-white bg-white/12 text-white font-bold"
                  : "px-2.5 py-1.5 rounded-full border-[1.5px] border-transparent text-white/80 hover:text-white font-medium"
              }`}
            >
              {t.statusTab.title}
            </button>
          </div>

          {/* Right Corner: Tiny Circular Music Disc (ONLY visible when active status has sound/music) */}
          <div className="flex items-center justify-end w-11 h-11">
            {activePost && activePostSound && (
              <button
                type="button"
                onClick={() => setSoundSheetPost(activePost)}
                aria-label={t.statusTab.musicDiscAria}
                className="w-10 h-10 flex items-center justify-center rounded-full focus:outline-none active:scale-90 transition-transform"
              >
                <span
                  className={`w-7 h-7 rounded-full bg-slate-900 border-[1.5px] border-white/90 flex items-center justify-center relative overflow-hidden ${
                    isDiscSpinning ? "animate-[spin_5s_linear_infinite]" : ""
                  }`}
                >
                  {/* Subtle vinyl groove ring */}
                  <span className="absolute inset-[3px] rounded-full border border-white/20" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#167BE0] border border-white flex items-center justify-center">
                    <span className="w-1 h-1 rounded-full bg-white" />
                  </span>
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 2. Main TikTok-Style Vertical Feed (Strictly 9:16 cards on uniform solid background #EEF2F6) */}
      <div
        ref={feedRef}
        className="flex-1 min-h-0 overflow-y-auto snap-y snap-mandatory no-scrollbar relative"
        style={{ backgroundColor: STATUS_SOLID_BG }}
      >
        {loading && feedItems.length === 0 ? (
          <div className="h-full flex items-center justify-center px-6">
            <div className="w-8 h-8 rounded-full border-2 border-[#167BE0] border-t-transparent animate-spin" />
          </div>
        ) : feedItems.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#167BE0]/10 flex items-center justify-center text-[#167BE0] mb-3.5">
              <Film className="w-7 h-7" />
            </div>
            <p className="text-[15px] font-bold text-slate-900 mb-1">
              {headerTab === "my_status"
                ? t.statusTab.noMyStatusYet
                : t.statusTab.noFriendStatusYet}
            </p>
            <p className="text-xs text-slate-500 mb-5 max-w-xs leading-relaxed">
              {t.statusTab.autoDeleteNote}
            </p>
            <button
              type="button"
              onClick={openNewStatusComposer}
              className="px-5 min-h-[44px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-sm font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-all"
            >
              <Plus className="w-4 h-4" />
              {t.statusTab.createStatus}
            </button>
          </div>
        ) : (
          feedItems.map((post, idx) => {
            const isCurrent = idx === activeIndex;
            const meta = decodeStatusMeta(post);
            const mediaSrc = resolveMediaSrc(post);
            const hasAttachedSound = Boolean(resolveAttachedSoundSrc(post));
            const isMine = post.userId === currentUser.id;
            const isPaused = Boolean(pausedMap[post.id]);
            const isVoicePlaying = playingVoiceId === post.id;
            const postViewCount = isMine
              ? getStatusViewers(post.id).length
              : 0;
            void viewsVersion;

            return (
              <section
                key={post.id}
                data-feed-index={idx}
                ref={(el) => {
                  slideRefs.current[idx] = el;
                }}
                className="h-full w-full snap-start snap-always flex items-center justify-center px-3 py-2 select-none"
                style={{ backgroundColor: STATUS_SOLID_BG }}
              >
                {/* STRICT 9:16 FRAME — Identical dimensions for Text, Photo, and Video */}
                <div
                  className="h-full max-h-full aspect-[9/16] max-w-full rounded-2xl overflow-hidden relative flex items-center justify-center"
                  style={{
                    backgroundColor:
                      post.type === "text" ? meta.theme.bgHex : STATUS_SOLID_BG,
                    border:
                      post.type === "text" && meta.theme.borderHex
                        ? `1px solid ${meta.theme.borderHex}`
                        : post.type !== "text"
                        ? "1px solid rgba(15,23,42,0.08)"
                        : undefined,
                  }}
                  onClick={() => handleToggleActiveMediaPlayback(post)}
                >
                  {/* Top Bar Inside 9:16 Card: Author info OR My Status View Count + Delete */}
                  <div
                    className="absolute inset-x-0 top-0 z-20 px-3 pt-2.5 pb-4 flex items-center justify-between gap-2 pointer-events-none"
                    style={
                      post.type !== "text"
                        ? {
                            background:
                              "linear-gradient(to bottom, rgba(15,23,42,0.48), transparent)",
                          }
                        : undefined
                    }
                  >
                    {isMine ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewersTargetPost(post);
                        }}
                        className={`pointer-events-auto min-h-[34px] px-2.5 py-1 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                          post.type === "text" &&
                          (meta.theme.id === "white" ||
                            meta.theme.id === "soft_peach" ||
                            meta.theme.id === "soft_lavender" ||
                            meta.theme.id === "soft_mint")
                            ? "bg-slate-900/10 text-slate-900 hover:bg-slate-900/15"
                            : "bg-black/35 text-white hover:bg-black/50"
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span className="tabular-nums">
                          {postViewCount} {t.statusTab.viewsCountLabel}
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar
                          name={post.userName}
                          src={post.userAvatar}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div
                            className="text-[13px] font-bold truncate leading-tight"
                            style={{
                              color:
                                post.type === "text"
                                  ? meta.theme.textColor
                                  : "#FFFFFF",
                              textShadow:
                                post.type === "text"
                                  ? meta.theme.textShadow
                                  : "0 1px 3px rgba(0,0,0,0.45)",
                            }}
                          >
                            {post.userName}
                          </div>
                          <div
                            className="text-[10.5px] tabular-nums leading-tight mt-0.5 truncate opacity-85"
                            style={{
                              color:
                                post.type === "text"
                                  ? meta.theme.textColor
                                  : "#F1F5F9",
                            }}
                          >
                            {formatRelativeTime(post.createdAt, locale)} ·{" "}
                            {formatExpiryRemaining(
                              post.expiresAt,
                              t.statusTab.hoursLeft,
                              t.statusTab.minsLeft
                            )}
                            {meta.isRepost && meta.repostAuthor
                              ? ` · ${t.statusTab.repostedBadge}`
                              : ""}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Right minimal controls inside card: Mute (if sound) + Delete (if own status) */}
                    <div
                      className="flex items-center gap-1.5 shrink-0 pointer-events-auto"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {(post.type === "video" || hasAttachedSound) && (
                        <button
                          type="button"
                          onClick={() => setIsMuted((m) => !m)}
                          aria-label={
                            isMuted ? t.statusTab.unmuteLabel : t.statusTab.muteLabel
                          }
                          className="w-8 h-8 rounded-full bg-black/35 hover:bg-black/50 text-white flex items-center justify-center transition-colors"
                        >
                          {isMuted ? (
                            <VolumeX className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                        </button>
                      )}

                      {isMine && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePost(post)}
                          aria-label={t.statusTab.deleteStatus}
                          className="w-8 h-8 rounded-full bg-rose-600/85 hover:bg-rose-700 text-white flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Card Content by Type — ALL Strictly 9:16 */}
                  {post.type === "video" ? (
                    <>
                      {mediaSrc ? (
                        <video
                          ref={(el) => {
                            videoElsRef.current[post.id] = el;
                          }}
                          src={mediaSrc}
                          playsInline
                          loop
                          preload={
                            isCurrent
                              ? lowDataMode
                                ? "metadata"
                                : "auto"
                              : "none"
                          }
                          muted={isMuted || hasAttachedSound}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="text-slate-500 text-xs">
                          {t.statusTab.videoUnavailable}
                        </div>
                      )}

                      {isPaused && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/20 pointer-events-none">
                          <div className="w-13 h-13 rounded-full bg-black/60 text-white flex items-center justify-center">
                            <Play className="w-6 h-6 ms-0.5" />
                          </div>
                        </div>
                      )}

                      {(post.text || "").trim() && (
                        <div className="absolute inset-x-3 bottom-3 z-10 pointer-events-none flex justify-center">
                          <p className="px-3 py-1.5 rounded-xl bg-black/60 text-white text-xs sm:text-[13px] font-medium leading-snug text-center break-words max-w-full">
                            {post.text}
                          </p>
                        </div>
                      )}
                    </>
                  ) : post.type === "image" ? (
                    <>
                      {mediaSrc ? (
                        <img
                          src={mediaSrc}
                          alt={post.userName}
                          referrerPolicy="no-referrer"
                          loading={isCurrent ? "eager" : "lazy"}
                          decoding="async"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="text-slate-500 text-xs">
                          {t.statusTab.photoUnavailable}
                        </div>
                      )}

                      {hasAttachedSound && isPaused && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/15 pointer-events-none">
                          <div className="w-12 h-12 rounded-full bg-black/55 text-white flex items-center justify-center">
                            <Play className="w-5 h-5 ms-0.5" />
                          </div>
                        </div>
                      )}

                      {(post.text || "").trim() && (
                        <div className="absolute inset-x-3 bottom-3 z-10 pointer-events-none flex justify-center">
                          <p className="px-3 py-1.5 rounded-xl bg-black/60 text-white text-xs sm:text-[13px] font-medium leading-snug text-center break-words max-w-full">
                            {post.text}
                          </p>
                        </div>
                      )}
                    </>
                  ) : post.type === "voice" ? (
                    /* Legacy voice status fallback inside identical 9:16 flat SUR blue frame */
                    <div
                      className="w-full h-full flex flex-col items-center justify-center text-center px-6 relative"
                      style={{
                        backgroundColor: "#167BE0",
                        backgroundImage:
                          "radial-gradient(rgba(255,255,255,0.16) 1.35px, transparent 1.35px)",
                        backgroundSize: "20px 20px",
                      }}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleLegacyVoice(post);
                        }}
                        className="w-16 h-16 rounded-full bg-white text-[#167BE0] flex items-center justify-center active:scale-95 transition-transform mb-4"
                        aria-label={
                          isVoicePlaying
                            ? t.statusTab.pauseLabel
                            : t.statusTab.playLabel
                        }
                      >
                        {isVoicePlaying ? (
                          <Pause className="w-7 h-7" />
                        ) : (
                          <Play className="w-7 h-7 ms-0.5" />
                        )}
                      </button>
                      {(post.text || "").trim() && (
                        <p
                          className="text-white text-base font-bold leading-snug max-w-xs break-words"
                          style={{ textShadow: "0 1px 3px rgba(0,0,0,0.28)" }}
                        >
                          {post.text}
                        </p>
                      )}
                    </div>
                  ) : (
                    /* TEXT CARD: Full 9:16 Flat Color, NO Gradient/Glass/Shadow, Subtle Dot Pattern, Centered Text with Soft Text Shadow */
                    <div
                      className="w-full h-full relative flex items-center justify-center text-center px-7 py-16"
                      style={{
                        backgroundColor: meta.theme.bgHex,
                        backgroundImage: `radial-gradient(${meta.theme.dotColor} 1.35px, transparent 1.35px)`,
                        backgroundSize: "20px 20px",
                      }}
                    >
                      <FlatFloralAccents theme={meta.theme} />
                      <p
                        className={`relative z-10 text-xl sm:text-2xl leading-relaxed break-words max-w-[92%] ${getFontClassForStatus(
                          meta.fontStyle
                        )}`}
                        style={{
                          color: meta.theme.textColor,
                          textShadow: meta.theme.textShadow,
                        }}
                      >
                        {post.text}
                      </p>
                    </div>
                  )}

                  {/* Big Illustrated Sticker Pop Overlay when user sends a sticker */}
                  {isCurrent && popSticker && (
                    <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
                      <div className="animate-bounce">
                        <StickerSvg sticker={popSticker} className="w-32 h-32" />
                      </div>
                    </div>
                  )}
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* 3. Fixed Bottom Action Dock (Compact ~18% shorter; Share narrower so reply/search bar is wider; 9:16 video aspect ratio preserved) */}
      <div
        className="shrink-0 z-20 px-2.5 pt-1 pb-1.5 border-t border-slate-200/80 space-y-1"
        style={{ backgroundColor: STATUS_SOLID_BG }}
      >
        {/* Reply / Sticker sent feedback toast */}
        {replyConfirmBanner && activePost && replyConfirmBanner.peerId === activePost.userId && (
          <div className="flex items-center justify-between gap-2 px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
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

        {/* Horizontally Swipeable Illustrated Stickers Strip */}
        {activePost && !isActiveOwnPost && (
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-pan-x py-0"
            aria-label={t.statusTab.stickersTitle}
          >
            {STATUS_STICKERS.map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                disabled={sendingReply}
                onClick={() => handleSendLargeSticker(sticker)}
                title={sticker.label}
                aria-label={sticker.label}
                className="w-9 h-9 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center shrink-0 active:scale-90 hover:border-[#167BE0]/50 transition-transform"
              >
                <StickerSvg sticker={sticker} className="w-7 h-7" />
              </button>
            ))}
          </div>
        )}

        {/* Steady Bottom Row: Wider Reply Box (or + New Status on My Status) + Compact Bottom-Right Share Button */}
        <div className="flex items-center gap-1.5">
          {headerTab === "my_status" ? (
            <button
              type="button"
              onClick={openNewStatusComposer}
              className="flex-1 h-9 px-3.5 rounded-full bg-white border border-slate-200 hover:border-[#167BE0] text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
            >
              <Plus className="w-3.5 h-3.5 text-[#167BE0]" />
              <span>{t.statusTab.createStatus}</span>
              {activePost && activePost.userId === currentUser.id && (
                <span className="text-slate-400 font-normal tabular-nums">
                  · {activePostViewCount} {t.statusTab.viewsCountLabel}
                </span>
              )}
            </button>
          ) : activePost && !isActiveOwnPost ? (
            <div className="flex-1 flex items-center gap-1 bg-white border border-slate-200 rounded-full ps-3 pe-1 h-9 min-w-0">
              <input
                ref={replyInputRef}
                type="text"
                defaultValue=""
                onFocus={() => setReplyFocused(true)}
                onBlur={() => {
                  setReplyFocused(false);
                  syncReplyDraftFromEl(replyInputRef.current, {
                    allowEmptyDuringComposition: true,
                  });
                }}
                onChange={(e) => syncReplyDraftFromEl(e.currentTarget)}
                onKeyUp={(e) => syncReplyDraftFromEl(e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleSendTextReply();
                  }
                }}
                placeholder={t.statusTab.replyPlaceholder}
                className="flex-1 min-w-0 bg-transparent text-slate-900 placeholder:text-slate-400 text-[13px] focus:outline-none"
              />
              {replyText.trim().length > 0 && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleSendTextReply}
                  disabled={sendingReply}
                  aria-label={t.statusTab.sendAria}
                  className="w-7 h-7 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white flex items-center justify-center shrink-0 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={openNewStatusComposer}
              className="flex-1 h-9 px-3.5 rounded-full bg-white border border-slate-200 hover:border-[#167BE0] text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
            >
              <Plus className="w-3.5 h-3.5 text-[#167BE0]" />
              <span>{t.statusTab.createStatus}</span>
            </button>
          )}

          {/* Compact Bottom-Right Share Button (~20% shorter and ~20% narrower) */}
          <button
            type="button"
            disabled={!activePost}
            onClick={() => {
              if (!activePost) return;
              setShareTarget(activePost);
              setShareSearch("");
              setSentShareIds({});
              setRepostedDone(false);
            }}
            className="h-9 px-2.5 rounded-full bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-45 text-white text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95 transition-all shrink-0"
            aria-label={t.statusTab.share}
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{t.statusTab.share}</span>
          </button>
        </div>
      </div>

      {/* 4. Sound Disc Sheet -> "Use This Sound" (Click opens gallery DIRECTLY) */}
      {soundSheetPost && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSoundSheetPost(null)}
        >
          <div
            className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col p-5 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-12 h-12 rounded-full bg-slate-900 border-2 border-[#167BE0] flex items-center justify-center text-white shrink-0 ${
                    soundSheetPlaying ? "animate-[spin_4s_linear_infinite]" : ""
                  }`}
                >
                  <Disc3 className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold text-slate-900 truncate">
                    {t.statusTab.originalSound}
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    {soundSheetPost.userName}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleSoundSheetPlayback}
                aria-label={
                  soundSheetPlaying ? t.statusTab.pauseLabel : t.statusTab.playLabel
                }
                className="w-11 h-11 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center shrink-0 transition-colors"
              >
                {soundSheetPlaying ? (
                  <Pause className="w-5 h-5" />
                ) : (
                  <Play className="w-5 h-5 ms-0.5" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleClickUseThisSound}
              className="w-full min-h-[48px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
            >
              <Music className="w-4 h-4" />
              <span>{t.statusTab.useThisSound}</span>
            </button>
          </div>
        </div>
      )}

      {/* 5. Compact Preview Modal after picking Photo/Video via "Use This Sound" */}
      {soundPreviewOpen && pendingSound && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={closeSoundPreview}
        >
          <div
            className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {t.statusTab.soundPreviewTitle}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {t.statusTab.tapToListen}
                </p>
              </div>
              <button
                type="button"
                onClick={closeSoundPreview}
                className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto">
              {compressing ? (
                <div className="w-full max-w-[200px] mx-auto aspect-[9/16] rounded-2xl bg-[#EEF2F6] flex flex-col items-center justify-center gap-2 text-xs font-semibold text-[#167BE0] tabular-nums">
                  <div className="w-7 h-7 rounded-full border-2 border-[#167BE0] border-t-transparent animate-spin" />
                  <span>
                    {t.statusTab.compressing} {compressPct}%
                  </span>
                </div>
              ) : stagedMedia ? (
                <div
                  className="w-full max-w-[210px] mx-auto aspect-[9/16] rounded-2xl overflow-hidden relative flex items-center justify-center border border-slate-200"
                  style={{ backgroundColor: STATUS_SOLID_BG }}
                  onClick={toggleSoundPreviewPlayback}
                >
                  {stagedMedia.mediaType === "video" ? (
                    <video
                      ref={previewVideoRef}
                      src={stagedMedia.dataUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <img
                      src={stagedMedia.dataUrl}
                      alt={t.statusTab.previewLabel}
                      className="w-full h-full object-contain"
                    />
                  )}

                  {/* Sound playback control pill */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSoundPreviewPlayback();
                    }}
                    className="absolute bottom-2.5 inset-x-2.5 px-2.5 py-1.5 rounded-xl bg-black/65 text-white text-[11px] font-semibold flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Music className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {t.statusTab.soundAttached} · {pendingSound.sourceUserName}
                      </span>
                    </span>
                    {soundPreviewPlaying ? (
                      <Pause className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Play className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>

                  <div className="absolute top-2 start-2 px-2 py-0.5 rounded bg-black/60 text-white text-[10px] tabular-nums">
                    {formatBytesCompact(stagedMedia.compressedBytes)}
                  </div>
                </div>
              ) : null}

              <input
                type="text"
                value={soundPreviewCaption}
                onChange={(e) => setSoundPreviewCaption(e.target.value.slice(0, 200))}
                placeholder={t.statusTab.captionPlaceholder}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#167BE0]"
              />

              {composeError && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
                  {composeError}
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-100 bg-white">
              <button
                type="button"
                disabled={!stagedMedia || posting || compressing}
                onClick={handlePublishWithSound}
                className="w-full min-h-[46px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 transition-all"
              >
                <Send className="w-4 h-4" />
                {posting ? t.statusTab.posting : t.statusTab.postButton}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. My Status Viewers Bottom Sheet ("কে দেখেছে · কি দিছে", NO phone numbers) */}
      {viewersTargetPost && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setViewersTargetPost(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[75vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#167BE0]" />
                <h3 className="text-[15px] font-bold text-slate-900 tabular-nums">
                  {t.statusTab.viewedByTitle} ({activeMyStatusViewers.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewersTargetPost(null)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-3 py-1">
              {activeMyStatusViewers.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  {t.statusTab.noViewsYet}
                </div>
              ) : (
                activeMyStatusViewers.map((viewer) => {
                  const matchedSticker = getStickerById(viewer.stickerId);
                  return (
                    <div
                      key={viewer.viewerId}
                      className="flex items-center justify-between gap-3 px-2 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={viewer.viewerName}
                          src={viewer.viewerAvatar}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {viewer.viewerName}
                          </div>
                          <div className="text-[11.5px] text-slate-500 truncate">
                            {formatRelativeTime(viewer.viewedAt, locale)}
                            {matchedSticker
                              ? ` · ${t.statusTab.sentStickerLabel}`
                              : viewer.reactionText
                              ? ` · ${t.statusTab.repliedLabel}: ${viewer.reactionText}`
                              : ` · ${t.statusTab.seenOnly}`}
                          </div>
                        </div>
                      </div>

                      {matchedSticker && (
                        <StickerSvg
                          sticker={matchedSticker}
                          className="w-10 h-10 shrink-0"
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. Share Status Sheet: (1) Repost to My Status + (2) Send to SUR Friends (ONLY Avatar + Name — Phone Number HIDDEN) */}
      {shareTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShareTarget(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[82vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {t.statusTab.shareSheetTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShareTarget(null)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Option 1: Share / Repost directly to My Status */}
            <div className="px-4 pt-3 pb-2 border-b border-slate-100">
              <button
                type="button"
                disabled={reposting || repostedDone}
                onClick={handleRepostToMyStatus}
                className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 transition-colors ${
                  repostedDone
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-[#167BE0]/10 hover:bg-[#167BE0]/15 text-[#167BE0]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 text-start">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      repostedDone
                        ? "bg-emerald-600 text-white"
                        : "bg-[#167BE0] text-white"
                    }`}
                  >
                    {repostedDone ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Repeat2 className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">
                      {repostedDone
                        ? t.statusTab.repostedSuccess
                        : t.statusTab.repostToMyStatus}
                    </div>
                    <div className="text-[11px] opacity-80 truncate">
                      {t.statusTab.repostSub}
                    </div>
                  </div>
                </div>
                {reposting && (
                  <div className="w-4 h-4 rounded-full border-2 border-[#167BE0] border-t-transparent animate-spin shrink-0" />
                )}
              </button>
            </div>

            {/* Option 2: Send to SUR Friends (ONLY Avatar + Name, ZERO Phone Numbers) */}
            <div className="px-4 pt-2.5 pb-2 border-b border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-500">
                {t.statusTab.sendToFriendsTitle}
              </div>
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
                        <Avatar
                          name={c.user.name}
                          src={c.user.avatar}
                          size="sm"
                        />
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {c.user.name}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isSent || isSending}
                        onClick={() => handleShareToSurFriend(c.user.id)}
                        className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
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

      {/* 8. Safe Delete Confirmation Modal */}
      {confirmDeletePost && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-5"
          onClick={() => !deletingId && setConfirmDeletePost(null)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white p-5 space-y-4"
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
                className="min-h-[42px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors"
              >
                {t.statusTab.cancel}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={handleConfirmDelete}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {deletingId ? t.statusTab.deleting : t.statusTab.deleteStatus}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. New Status Composer: ONLY 2 Buttons (Text | Video), 3 Fonts, 8 Flat Colors, Unified Gallery for Photo & Video */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setComposerOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {t.statusTab.createStatus}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {t.statusTab.autoDeleteNote}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* ONLY 2 Buttons: Text & Video (Video opens gallery for BOTH Photo & Video) */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setComposeMode("text");
                    setComposeError("");
                  }}
                  className={`min-h-[44px] py-2 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold border transition-colors ${
                    composeMode === "text"
                      ? "bg-[#167BE0] text-white border-[#167BE0]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Type className="w-4 h-4" />
                  <span>{t.statusTab.typeText}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setComposeMode("video");
                    setComposeError("");
                    if (!stagedMedia) {
                      unifiedGalleryInputRef.current?.click();
                    }
                  }}
                  className={`min-h-[44px] py-2 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold border transition-colors ${
                    composeMode === "video"
                      ? "bg-[#167BE0] text-white border-[#167BE0]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Film className="w-4 h-4" />
                  <span>{t.statusTab.videoShortLabel}</span>
                </button>
              </div>

              {/* TEXT COMPOSER: 9:16 Flat Card Preview + 3 Fonts + 8 Colors */}
              {composeMode === "text" ? (
                <div className="space-y-3.5">
                  <div
                    className="w-full max-w-[210px] mx-auto aspect-[9/16] rounded-2xl relative flex items-center justify-center px-5 py-8 overflow-hidden"
                    style={{
                      backgroundColor: activeComposerTheme.bgHex,
                      backgroundImage: `radial-gradient(${activeComposerTheme.dotColor} 1.35px, transparent 1.35px)`,
                      backgroundSize: "20px 20px",
                      border: activeComposerTheme.borderHex
                        ? `1px solid ${activeComposerTheme.borderHex}`
                        : undefined,
                    }}
                  >
                    <FlatFloralAccents theme={activeComposerTheme} />
                    <textarea
                      ref={composeTextareaRef}
                      defaultValue=""
                      maxLength={300}
                      onFocus={() => setComposeFocused(true)}
                      onBlur={() => {
                        setComposeFocused(false);
                        syncComposeDraftFromEl(composeTextareaRef.current, 300, {
                          allowEmptyDuringComposition: true,
                        });
                      }}
                      onChange={(e) => syncComposeDraftFromEl(e.currentTarget, 300)}
                      onKeyUp={(e) => syncComposeDraftFromEl(e.currentTarget, 300)}
                      placeholder={t.statusTab.shareStatusPlaceholder}
                      rows={5}
                      className={`relative z-10 w-full bg-transparent text-center text-lg leading-relaxed resize-none focus:outline-none ${getFontClassForStatus(
                        composeFont
                      )}`}
                      style={{
                        color: activeComposerTheme.textColor,
                        textShadow: activeComposerTheme.textShadow,
                      }}
                    />
                  </div>

                  {/* 3 Font Buttons: Bold, Thin, Handwriting */}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: "bold" as StatusFontStyle,
                          label: t.statusTab.fontBold,
                          cls: "font-display font-extrabold",
                        },
                        {
                          id: "thin" as StatusFontStyle,
                          label: t.statusTab.fontThin,
                          cls: "font-light tracking-wide",
                        },
                        {
                          id: "handwriting" as StatusFontStyle,
                          label: t.statusTab.fontHandwriting,
                          cls: "font-['Kalam',cursive] font-normal",
                        },
                      ]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setComposeFont(f.id)}
                        className={`min-h-[40px] px-2 rounded-xl border text-xs transition-colors ${
                          f.cls
                        } ${
                          composeFont === f.id
                            ? "bg-[#167BE0] text-white border-[#167BE0]"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {/* 8 Flat Color Swatches (SUR Blue, White, Black, Colorful, Soft + Floral) */}
                  <div className="flex items-center justify-center flex-wrap gap-2.5 pt-0.5">
                    {STATUS_TEXT_THEMES.map((theme) => {
                      const active = composeThemeId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          aria-label={theme.swatchLabel}
                          title={theme.swatchLabel}
                          onClick={() => setComposeThemeId(theme.id)}
                          className={`w-8 h-8 rounded-full relative flex items-center justify-center transition-transform ${
                            active
                              ? "ring-2 ring-offset-2 ring-[#167BE0] scale-110"
                              : "opacity-90 hover:scale-105"
                          }`}
                          style={{
                            backgroundColor: theme.bgHex,
                            border: theme.borderHex
                              ? `1.5px solid ${theme.borderHex}`
                              : "1px solid rgba(15,23,42,0.12)",
                          }}
                        >
                          {theme.floralAccent && (
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: theme.floralColor }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* VIDEO / PHOTO UNIFIED GALLERY COMPOSER (9:16 Solid Frame, object-contain) */
                <div className="space-y-3">
                  {stagedMedia ? (
                    <div
                      className="w-full max-w-[210px] mx-auto aspect-[9/16] rounded-2xl overflow-hidden relative flex items-center justify-center border border-slate-200"
                      style={{ backgroundColor: STATUS_SOLID_BG }}
                    >
                      {stagedMedia.mediaType === "video" ? (
                        <video
                          src={stagedMedia.dataUrl}
                          controls
                          playsInline
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <img
                          src={stagedMedia.dataUrl}
                          alt={t.statusTab.previewLabel}
                          className="w-full h-full object-contain"
                        />
                      )}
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
                    <button
                      type="button"
                      onClick={() => unifiedGalleryInputRef.current?.click()}
                      className="w-full min-h-[120px] rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#167BE0] bg-slate-50 flex flex-col items-center justify-center gap-2 text-slate-700 text-xs font-semibold px-4 text-center transition-colors"
                    >
                      <Film className="w-6 h-6 text-[#167BE0]" />
                      <span>{t.statusTab.pickPhotoOrVideo}</span>
                    </button>
                  )}

                  <input
                    ref={composeCaptionInputRef}
                    type="text"
                    defaultValue=""
                    maxLength={200}
                    onFocus={() => setComposeFocused(true)}
                    onBlur={() => {
                      setComposeFocused(false);
                      syncComposeDraftFromEl(composeCaptionInputRef.current, 200, {
                        allowEmptyDuringComposition: true,
                      });
                    }}
                    onChange={(e) => syncComposeDraftFromEl(e.currentTarget, 200)}
                    onKeyUp={(e) => syncComposeDraftFromEl(e.currentTarget, 200)}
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
                disabled={!canPostComposer}
                onClick={handlePublishFromComposer}
                className="w-full min-h-[46px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 transition-all"
              >
                <Send className="w-4 h-4" />
                {posting ? t.statusTab.posting : t.statusTab.postButton}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
