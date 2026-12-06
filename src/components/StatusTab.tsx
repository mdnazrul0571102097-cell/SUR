import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  Clock,
  Copy,
  Globe,
  Image as ImageIcon,
  Languages,
  Lock,
  Maximize2,
  MessageCircle,
  Mic,
  Minimize2,
  Pause,
  Play,
  Plus,
  Send,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Type,
  Users,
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
  StatusBgStyle,
  StatusPost,
  StatusPrivacy,
  StatusType,
  User,
} from "../types/chat";

interface StatusTabProps {
  token: string;
  currentUser: User;
  contacts: ContactItem[];
  language: LanguageCode;
  onSelectUserChat: (userId: string) => void;
  onMessageSent?: (msg: Message) => void;
}

type FeedFilter = "all" | "friends" | "public";

const BG_GRADIENTS: Record<StatusBgStyle, string> = {
  ocean: "from-[#0052B4] via-[#0066D6] to-[#0A2540]",
  sunset: "from-[#C2410C] via-[#DB2777] to-[#4C1D95]",
  emerald: "from-[#065F46] via-[#059669] to-[#064E3B]",
  midnight: "from-[#0F172A] via-[#1E293B] to-[#020617]",
  violet: "from-[#4338CA] via-[#7C3AED] to-[#312E81]",
};

const MOOD_PRESETS = [
  "Happy 😊",
  "Grateful 🙏",
  "Travel ✈️",
  "Work 💻",
  "Chill 🎧",
  "Blessed ✨",
];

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

function blobToBase64Data(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      resolve(res.includes(",") ? res.split(",")[1] : res);
    };
    reader.onerror = () => reject(new Error("Could not read recording."));
    reader.readAsDataURL(blob);
  });
}

export function StatusTab({
  token,
  currentUser,
  contacts,
  language,
  onSelectUserChat,
  onMessageSent,
}: StatusTabProps) {
  const t = TRANSLATIONS[language];
  const locale = getLocaleForLanguage(language);

  const [statuses, setStatuses] = useState<StatusPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [videoPausedMap, setVideoPausedMap] = useState<Record<string, boolean>>({});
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

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [composeType, setComposeType] = useState<StatusType>("text");
  const [composeText, setComposeText] = useState("");
  const [composeMood, setComposeMood] = useState("");
  const [composeBg, setComposeBg] = useState<StatusBgStyle>("ocean");
  const [composePrivacy, setComposePrivacy] = useState<StatusPrivacy>("friends");
  const [composeAllowShare, setComposeAllowShare] = useState(true);
  const [composeError, setComposeError] = useState("");
  const [compressing, setCompressing] = useState(false);
  const [compressPct, setCompressPct] = useState(0);
  const [posting, setPosting] = useState(false);
  const [translatingDraft, setTranslatingDraft] = useState(false);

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

  // Share Sheet state
  const [shareTarget, setShareTarget] = useState<StatusPost | null>(null);
  const [shareSearch, setShareSearch] = useState("");
  const [sendingShareToId, setSendingShareToId] = useState<string | null>(null);
  const [sentShareIds, setSentShareIds] = useState<Record<string, boolean>>({});
  const [copiedShareText, setCopiedShareText] = useState(false);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const videoElsRef = useRef<Record<string, HTMLVideoElement | null>>({});
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const photoGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const photoCameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoGalleryInputRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(isFullscreen, () => setIsFullscreen(false), 30);
  useBackHandler(composerOpen, () => setComposerOpen(false), 40);
  useBackHandler(camOpen, () => setCamOpen(false), 50);
  useBackHandler(Boolean(shareTarget), () => setShareTarget(null), 55);

  const loadStatuses = useCallback(async () => {
    try {
      const list = await dbService.fetchStatuses(token);
      setStatuses(list);
    } catch {
      // Keep existing statuses on weak network
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadStatuses();
  }, [loadStatuses]);

  const filteredStatuses = useMemo(() => {
    if (filter === "all") return statuses;
    return statuses.filter((st) => st.privacy === filter);
  }, [statuses, filter]);

  useEffect(() => {
    setActiveIndex(0);
    if (feedRef.current) {
      feedRef.current.scrollTop = 0;
    }
  }, [filter]);

  // Track active card via IntersectionObserver for TikTok-style snap autoplay
  useEffect(() => {
    const root = feedRef.current;
    if (!root || filteredStatuses.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idxStr = entry.target.getAttribute("data-status-idx");
            if (idxStr !== null) {
              const idx = Number(idxStr);
              if (!Number.isNaN(idx)) {
                setActiveIndex(idx);
              }
            }
          }
        }
      },
      { root, threshold: [0.6] }
    );

    Object.values(cardRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [filteredStatuses]);

  // Auto-play active video & pause offscreen videos
  useEffect(() => {
    const activeStatus = filteredStatuses[activeIndex];
    Object.entries(videoElsRef.current).forEach(([id, vid]) => {
      if (!vid) return;
      if (activeStatus && id === activeStatus.id && !videoPausedMap[id]) {
        vid.muted = isMuted;
        vid.play().catch(() => {
          // If unmuted autoplay blocked, retry muted cleanly
          vid.muted = true;
          vid.play().catch(() => {});
        });
      } else {
        vid.pause();
      }
    });

    // Stop active voice playback when swiping away
    if (playingId && activeStatus && playingId !== activeStatus.id) {
      audioElRef.current?.pause();
      setPlayingId(null);
    }
  }, [activeIndex, filteredStatuses, isMuted, videoPausedMap, playingId]);

  const stopCameraStream = useCallback(() => {
    if (camTimerRef.current) {
      clearInterval(camTimerRef.current);
      camTimerRef.current = null;
    }
    if (camRecorderRef.current && camRecorderRef.current.state !== "inactive") {
      try {
        camRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    camStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    camStreamRef.current = null;
    setCamRecording(false);
    setCamSec(0);
    setCamOpen(false);
  }, []);

  const stopVoiceRecorder = useCallback(() => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceRecorderRef.current && voiceRecorderRef.current.state !== "inactive") {
      try {
        voiceRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    setVoiceRecording(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
      stopVoiceRecorder();
      audioElRef.current?.pause();
    };
  }, [stopCameraStream, stopVoiceRecorder]);

  const resetComposer = () => {
    stopCameraStream();
    stopVoiceRecorder();
    setComposeType("text");
    setComposeText("");
    setComposeMood("");
    setComposeBg("ocean");
    setComposePrivacy("friends");
    setComposeAllowShare(true);
    setComposeError("");
    setCompressing(false);
    setCompressPct(0);
    setStagedMedia(null);
    setVoiceSec(0);
  };

  const handleSelectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setComposeType("image");
    setComposeError("");
    setCompressing(true);
    setCompressPct(50);
    try {
      const compressed = await compressStatusPhoto(file);
      setStagedMedia({
        base64: compressed.base64,
        dataUrl: compressed.dataUrl,
        mimeType: compressed.mimeType,
        originalBytes: file.size,
        compressedBytes: compressed.sizeBytes,
      });
      setCompressPct(100);
    } catch (err: unknown) {
      setComposeError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setCompressing(false);
    }
  };

  const handleSelectVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setComposeType("video");
    setComposeError("");
    setCompressing(true);
    setCompressPct(5);
    try {
      const dur = await getVideoDurationSec(file);
      if (dur > 30.6) {
        setComposeError(t.statusTab.videoTooLong);
        setCompressing(false);
        return;
      }
      const compressed = await compressStatusVideo(file, (pct) => setCompressPct(pct));
      setStagedMedia({
        base64: compressed.base64,
        dataUrl: compressed.dataUrl,
        mimeType: compressed.mimeType,
        originalBytes: file.size,
        compressedBytes: compressed.sizeBytes,
        durationSec: compressed.durationSec,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      setComposeError(
        msg === "STATUS_VIDEO_TOO_LONG" ? t.statusTab.videoTooLong : msg || t.errors.generic
      );
    } finally {
      setCompressing(false);
    }
  };

  const startLiveVideoCamera = async () => {
    setComposeType("video");
    setComposeError("");
    setStagedMedia(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      camStreamRef.current = stream;
      setCamOpen(true);
      requestAnimationFrame(() => {
        if (camVideoRef.current) {
          camVideoRef.current.srcObject = stream;
          camVideoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setComposeError("Camera permission denied or unavailable.");
    }
  };

  const beginLiveVideoRecording = () => {
    const stream = camStreamRef.current;
    if (!stream || camRecording) return;
    const mimeType = pickLiveVideoMime();
    camChunksRef.current = [];
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_200_000 })
      : new MediaRecorder(stream);
    camRecorderRef.current = recorder;

    let elapsed = 0;
    setCamSec(0);
    setCamRecording(true);

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) camChunksRef.current.push(ev.data);
    };

    recorder.onstop = async () => {
      const recordedSec = Math.max(1, Math.min(30, elapsed || 1));
      const cleanMime = (mimeType || "video/webm").split(";")[0];
      const rawBlob = new Blob(camChunksRef.current, { type: cleanMime });
      camStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      camStreamRef.current = null;
      setCamOpen(false);
      setCamRecording(false);

      if (rawBlob.size > 0) {
        setCompressing(true);
        setCompressPct(10);
        try {
          const compressed = await compressStatusVideo(rawBlob, (pct) => setCompressPct(pct));
          setStagedMedia({
            base64: compressed.base64,
            dataUrl: compressed.dataUrl,
            mimeType: compressed.mimeType,
            originalBytes: rawBlob.size,
            compressedBytes: compressed.sizeBytes,
            durationSec: Math.min(30, compressed.durationSec || recordedSec),
          });
        } catch (err: unknown) {
          setComposeError(err instanceof Error ? err.message : t.errors.generic);
        } finally {
          setCompressing(false);
        }
      }
    };

    recorder.start(250);
    camTimerRef.current = setInterval(() => {
      elapsed += 1;
      setCamSec(elapsed);
      if (elapsed >= 30) {
        if (camTimerRef.current) {
          clearInterval(camTimerRef.current);
          camTimerRef.current = null;
        }
        if (camRecorderRef.current && camRecorderRef.current.state !== "inactive") {
          camRecorderRef.current.stop();
        }
      }
    }, 1000);
  };

  const finishLiveVideoRecording = () => {
    if (camTimerRef.current) {
      clearInterval(camTimerRef.current);
      camTimerRef.current = null;
    }
    if (camRecorderRef.current && camRecorderRef.current.state !== "inactive") {
      camRecorderRef.current.stop();
    }
  };

  const startVoiceRecording = async () => {
    setComposeType("voice");
    setComposeError("");
    setStagedMedia(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);
      voiceRecorderRef.current = recorder;
      voiceChunksRef.current = [];
      let elapsed = 0;
      setVoiceSec(0);
      setVoiceRecording(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const cleanMime = (mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(voiceChunksRef.current, { type: cleanMime });
        if (blob.size > 0) {
          const base64 = await blobToBase64Data(blob);
          setStagedMedia({
            base64,
            dataUrl: `data:${cleanMime};base64,${base64}`,
            mimeType: cleanMime,
            originalBytes: blob.size,
            compressedBytes: blob.size,
            durationSec: Math.max(1, Math.min(30, elapsed || 1)),
          });
        }
        setVoiceRecording(false);
      };

      recorder.start(250);
      voiceTimerRef.current = setInterval(() => {
        elapsed += 1;
        setVoiceSec(elapsed);
        if (elapsed >= 30) {
          stopVoiceRecorder();
        }
      }, 1000);
    } catch {
      setComposeError("Microphone permission denied or unavailable.");
    }
  };

  const handleTranslateDraft = async () => {
    if (!composeText.trim() || translatingDraft) return;
    setTranslatingDraft(true);
    try {
      const res = await dbService.translateText(token, composeText.trim(), language);
      setComposeText(res.translatedText.slice(0, 300));
    } catch (err: unknown) {
      setComposeError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setTranslatingDraft(false);
    }
  };

  const handlePublishStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (posting || compressing) return;

    if (composeType === "text" && !composeText.trim()) {
      setComposeError(t.statusTab.shareStatusPlaceholder);
      return;
    }
    if (composeType !== "text" && !stagedMedia) {
      setComposeError("Please capture or choose media first.");
      return;
    }

    setPosting(true);
    setComposeError("");
    try {
      const created = await dbService.postStatus(token, {
        type: composeType,
        text: composeText.trim(),
        mood: composeMood.trim() || undefined,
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
        privacy: composePrivacy,
        allowShare: composeAllowShare,
      });
      setStatuses((prev) => [created, ...prev]);
      setFilter("all");
      setActiveIndex(0);
      if (feedRef.current) feedRef.current.scrollTop = 0;
      resetComposer();
      setComposerOpen(false);
    } catch (err: unknown) {
      setComposeError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setPosting(false);
    }
  };

  const handleDeleteStatus = async (statusId: string) => {
    if (deletingId) return;
    setDeletingId(statusId);
    try {
      await dbService.deleteStatus(token, statusId);
      setStatuses((prev) => prev.filter((s) => s.id !== statusId));
    } catch {
      // Reload if desynced
      loadStatuses();
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleVoicePlay = (st: StatusPost, useTranslated = false) => {
    const translatedAudio = translations[st.id]?.audioBase64;
    const b64 = useTranslated && translatedAudio ? translatedAudio : st.audioBase64;
    const mime =
      useTranslated && translatedAudio
        ? translations[st.id]?.audioMimeType || "audio/wav"
        : st.audioMimeType || "audio/webm";
    if (!b64) return;

    const targetPlayKey = useTranslated ? `${st.id}_tr` : st.id;
    if (playingId === targetPlayKey) {
      audioElRef.current?.pause();
      setPlayingId(null);
      return;
    }

    audioElRef.current?.pause();
    const audio = new Audio(`data:${mime};base64,${b64}`);
    audioElRef.current = audio;
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
    setPlayingId(targetPlayKey);
  };

  const handleTranslateStatus = async (st: StatusPost) => {
    const existing = translations[st.id];
    if (existing) {
      setTranslations((prev) => ({
        ...prev,
        [st.id]: { ...existing, showingOriginal: !existing.showingOriginal },
      }));
      return;
    }
    if (translatingId) return;
    setTranslatingId(st.id);
    try {
      if (st.type === "voice" && st.audioBase64) {
        const res = await dbService.translateVoice(
          token,
          st.audioBase64,
          st.audioMimeType || "audio/webm",
          language,
          true
        );
        let captionTranslated = res.translatedText;
        if (st.text.trim()) {
          const cap = await dbService.translateText(token, st.text.trim(), language);
          captionTranslated = cap.translatedText;
        }
        setTranslations((prev) => ({
          ...prev,
          [st.id]: {
            text: st.text.trim() ? captionTranslated : res.translatedText,
            transcript: res.transcript,
            audioBase64: res.translatedAudioBase64,
            audioMimeType: res.translatedAudioMimeType,
            showingOriginal: false,
          },
        }));
      } else if (st.text.trim()) {
        const res = await dbService.translateText(token, st.text.trim(), language);
        setTranslations((prev) => ({
          ...prev,
          [st.id]: { text: res.translatedText, showingOriginal: false },
        }));
      }
    } catch {
      // Ignore transient translation error
    } finally {
      setTranslatingId(null);
    }
  };

  const buildShareText = (st: StatusPost) => {
    const translated = translations[st.id];
    const body =
      translated && !translated.showingOriginal
        ? translated.text
        : st.text || (st.mood ? `${st.mood}` : "SUR Status");
    return `${st.userName} on SUR: ${body}`;
  };

  const handleForwardToSurContact = async (st: StatusPost, contact: ContactItem) => {
    if (sendingShareToId) return;
    setSendingShareToId(contact.user.id);
    try {
      const caption = st.text
        ? `${st.text} (via ${st.userName}'s SUR Status)`
        : `Shared from ${st.userName}'s SUR Status`;
      let sentMsg: Message;
      if ((st.type === "image" || st.type === "video") && st.mediaBase64 && st.mediaMimeType) {
        sentMsg = await dbService.sendMediaMessage(token, contact.user.id, {
          type: st.type,
          mediaBase64: st.mediaBase64,
          mediaMimeType: st.mediaMimeType,
          mediaQuality: "normal",
          fileName: st.type === "video" ? "sur_status.webm" : "sur_status.jpg",
          fileSize: st.sizeBytes || Math.floor((st.mediaBase64.length * 3) / 4),
          text: caption,
          forwarded: true,
        });
      } else if (st.type === "voice" && st.audioBase64) {
        sentMsg = await dbService.sendVoiceMessage(
          token,
          contact.user.id,
          st.audioBase64,
          st.audioMimeType || "audio/webm",
          st.durationSec || 5,
          caption,
          { forwarded: true }
        );
      } else {
        sentMsg = await dbService.sendTextMessage(token, contact.user.id, caption, {
          forwarded: true,
        });
      }
      onMessageSent?.(sentMsg);
      setSentShareIds((prev) => ({ ...prev, [contact.user.id]: true }));
    } catch {
      // Ignore send failure
    } finally {
      setSendingShareToId(null);
    }
  };

  const handleNativeSystemShare = async (st: StatusPost) => {
    const shareText = buildShareText(st);
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        let files: File[] | undefined;
        if ((st.type === "image" || st.type === "video") && st.mediaBase64 && st.mediaMimeType) {
          const ext = st.type === "video" ? "webm" : "jpg";
          const f = dataUrlToFile(
            `data:${st.mediaMimeType};base64,${st.mediaBase64}`,
            `sur-status.${ext}`,
            st.mediaMimeType
          );
          if (navigator.canShare && navigator.canShare({ files: [f] })) {
            files = [f];
          }
        }
        await navigator.share({
          title: `${st.userName} · SUR Status`,
          text: shareText,
          ...(files ? { files } : {}),
        });
        return;
      }
    } catch {
      // Fallback to clipboard copy below
    }
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareText).catch(() => {});
      setCopiedShareText(true);
      setTimeout(() => setCopiedShareText(false), 1800);
    }
  };

  const filteredContactsForShare = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.user.name.toLowerCase().includes(q) ||
        c.user.phone.toLowerCase().includes(q)
    );
  }, [contacts, shareSearch]);

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 bg-slate-950 flex flex-col"
          : "flex-1 flex flex-col min-h-0 bg-slate-950 relative overflow-hidden pb-[46px] md:pb-0"
      }
    >
      {/* Compact Top Overlay Bar (Filter + Create CTA) — <= 15% sticky height */}
      <div className="h-12 px-3 bg-slate-950/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-1 bg-white/10 p-0.5 rounded-full">
          {(["all", "friends", "public"] as FeedFilter[]).map((key) => {
            const active = filter === key;
            const label =
              key === "all"
                ? t.statusTab.filterAll
                : key === "friends"
                  ? t.statusTab.filterFriends
                  : t.statusTab.filterPublic;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#0066D6] text-white shadow-sm"
                    : "text-white/75 hover:text-white"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="hidden md:flex min-w-[38px] min-h-[38px] rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              resetComposer();
              setComposerOpen(true);
            }}
            className="min-h-[36px] px-3 rounded-full bg-[#0066D6] hover:bg-[#0055B8] text-white text-xs font-semibold flex items-center gap-1.5 shadow-md transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{t.statusTab.createStatus}</span>
          </button>
        </div>
      </div>

      {/* TikTok-Style Vertical Snap-Scroll Reel */}
      <div
        ref={feedRef}
        className="flex-1 min-h-0 overflow-y-scroll snap-y snap-mandatory bg-slate-950 sur-scroll"
      >
        {loading ? (
          <div className="h-full w-full flex flex-col items-center justify-center gap-3 text-white/70">
            <div className="w-9 h-9 rounded-full border-2 border-white/20 border-t-[#0066D6] animate-spin" />
          </div>
        ) : filteredStatuses.length === 0 ? (
          <div className="h-full w-full flex flex-col items-center justify-center px-6 text-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center text-white/80">
              <Sparkles className="w-8 h-8" />
            </div>
            <p className="text-sm text-white/75 max-w-xs leading-relaxed">
              {t.statusTab.empty}
            </p>
            <button
              type="button"
              onClick={() => {
                resetComposer();
                setComposerOpen(true);
              }}
              className="min-h-[44px] px-5 rounded-full bg-[#0066D6] hover:bg-[#0055B8] text-white text-sm font-semibold flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{t.statusTab.createStatus}</span>
            </button>
          </div>
        ) : (
          filteredStatuses.map((st, idx) => {
            const isMine = st.userId === currentUser.id;
            const tr = translations[st.id];
            const showTranslated = Boolean(tr && !tr.showingOriginal);
            const isTranslating = translatingId === st.id;
            const isVideoPaused = Boolean(videoPausedMap[st.id]);
            const canTranslate =
              Boolean(st.text.trim()) || (st.type === "voice" && Boolean(st.audioBase64));

            return (
              <div
                key={st.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                data-status-idx={idx}
                className="h-full w-full snap-start snap-always relative flex items-center justify-center overflow-hidden bg-slate-950 select-none"
              >
                {/* Media / Canvas Body */}
                {st.type === "image" && st.mediaBase64 && (
                  <img
                    src={`data:${st.mediaMimeType || "image/jpeg"};base64,${st.mediaBase64}`}
                    alt={st.text || st.userName}
                    className="w-full h-full object-contain bg-black"
                  />
                )}

                {st.type === "video" && st.mediaBase64 && (
                  <div
                    onClick={() =>
                      setVideoPausedMap((prev) => ({
                        ...prev,
                        [st.id]: !prev[st.id],
                      }))
                    }
                    className="w-full h-full relative flex items-center justify-center bg-black cursor-pointer"
                  >
                    <video
                      ref={(el) => {
                        videoElsRef.current[st.id] = el;
                      }}
                      src={`data:${st.mediaMimeType || "video/webm"};base64,${st.mediaBase64}`}
                      loop
                      playsInline
                      muted={isMuted}
                      className="w-full h-full object-contain"
                    />
                    {isVideoPaused && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
                        <div className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center text-white">
                          <Play className="w-7 h-7 ms-0.5" />
                        </div>
                      </div>
                    )}
                    {st.durationSec && (
                      <span className="absolute top-3 start-3 text-[11px] font-medium text-white/85 tabular-nums drop-shadow">
                        {st.durationSec}s
                      </span>
                    )}
                  </div>
                )}

                {st.type === "voice" && (
                  <div
                    className={`w-full h-full bg-gradient-to-br ${
                      BG_GRADIENTS[st.bgStyle || "midnight"]
                    } flex flex-col items-center justify-center px-6 pb-24 text-center`}
                  >
                    <div className="w-full max-w-xs space-y-5">
                      <button
                        type="button"
                        onClick={() => handleToggleVoicePlay(st, false)}
                        className="w-20 h-20 mx-auto rounded-full bg-white text-[#0066D6] shadow-2xl flex items-center justify-center active:scale-95 transition-transform"
                        aria-label="Play voice status"
                      >
                        {playingId === st.id ? (
                          <Pause className="w-8 h-8" />
                        ) : (
                          <Play className="w-8 h-8 ms-1" />
                        )}
                      </button>

                      {/* Lightweight animated audio wave bars */}
                      <div className="flex items-center justify-center gap-1.5 h-10">
                        {[0.45, 0.8, 1, 0.65, 0.9, 0.5, 0.85, 0.6, 0.95, 0.55].map(
                          (h, barIdx) => (
                            <span
                              key={barIdx}
                              style={{ height: `${Math.round(h * 34)}px` }}
                              className={`w-1.5 rounded-full transition-all ${
                                playingId === st.id
                                  ? "bg-white animate-pulse"
                                  : "bg-white/50"
                              }`}
                            />
                          )
                        )}
                      </div>

                      <p className="text-xs font-medium text-white/80 tabular-nums">
                        {st.durationSec || 5}s {t.statusTab.typeVoice}
                      </p>

                      {showTranslated && tr?.audioBase64 && (
                        <button
                          type="button"
                          onClick={() => handleToggleVoicePlay(st, true)}
                          className="mx-auto min-h-[40px] px-4 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-2 backdrop-blur-md"
                        >
                          {playingId === `${st.id}_tr` ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                          <span>{t.chatRoom.listen}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {st.type === "text" && (
                  <div
                    className={`w-full h-full bg-gradient-to-br ${
                      BG_GRADIENTS[st.bgStyle || "ocean"]
                    } flex flex-col items-center justify-center px-8 pe-16 pb-20 text-center`}
                  >
                    <p className="font-display font-bold text-2xl sm:text-[26px] text-white leading-snug break-words drop-shadow-sm max-w-md">
                      {showTranslated ? tr.text : st.text}
                    </p>
                  </div>
                )}

                {/* Top Subtle Index Indicator */}
                {filteredStatuses.length > 1 && (
                  <div className="absolute top-3 end-3 text-[11px] font-medium text-white/75 tabular-nums drop-shadow pointer-events-none">
                    {idx + 1} / {filteredStatuses.length}
                  </div>
                )}

                {/* Bottom Scrim Overlay: Author + Clean Unboxed Metadata + Caption + Translation */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent pt-16 pb-5 px-4 pe-16 pointer-events-auto">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => !isMine && onSelectUserChat(st.userId)}
                      className="rounded-full ring-2 ring-white/50 shrink-0"
                    >
                      <Avatar name={st.userName} src={st.userAvatar} size="sm" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => !isMine && onSelectUserChat(st.userId)}
                          className="font-display font-semibold text-[15px] text-white truncate text-start hover:underline"
                        >
                          {st.userName}
                        </button>
                      </div>
                      <p className="text-[11px] text-white/75 flex items-center gap-1.5 mt-0.5">
                        {st.privacy === "public" ? (
                          <Globe className="w-3 h-3 shrink-0" />
                        ) : (
                          <Users className="w-3 h-3 shrink-0" />
                        )}
                        <span>
                          {st.privacy === "public"
                            ? t.statusTab.filterPublic
                            : t.statusTab.filterFriends}
                        </span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {formatRelativeTime(st.createdAt, locale)}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums text-white/65">
                          <Clock className="w-3 h-3" />
                          {formatExpiryRemaining(
                            st.expiresAt,
                            t.statusTab.hoursLeft,
                            t.statusTab.minsLeft
                          )}
                        </span>
                      </p>
                    </div>
                  </div>

                  {st.mood && (
                    <p className="mt-2 text-xs font-medium text-sky-200 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{st.mood}</span>
                    </p>
                  )}

                  {/* Caption for non-text statuses, or translated caption */}
                  {(st.type !== "text" && st.text) && (
                    <p className="mt-1.5 text-sm text-white/95 leading-relaxed break-words">
                      {showTranslated ? tr.text : st.text}
                    </p>
                  )}

                  {st.type === "voice" && showTranslated && (tr.transcript || tr.text) && (
                    <div className="mt-2 bg-black/45 backdrop-blur-sm rounded-xl px-3 py-2 text-xs text-white/90 space-y-0.5">
                      {tr.transcript && (
                        <p className="text-white/65">“{tr.transcript}”</p>
                      )}
                      {!st.text && <p className="font-medium">{tr.text}</p>}
                    </div>
                  )}

                  {st.type === "text" && showTranslated && (
                    <p className="mt-1.5 text-[11px] text-sky-200">
                      {t.statusTab.translate} · {t.statusTab.original}: “{st.text}”
                    </p>
                  )}
                </div>

                {/* Right-Side TikTok Action Rail (>=44x44px hitboxes) */}
                <div className="absolute end-3 bottom-6 flex flex-col items-center gap-3 z-10">
                  {!isMine && (
                    <button
                      type="button"
                      onClick={() => onSelectUserChat(st.userId)}
                      aria-label={t.statusTab.chatAuthor}
                      className="flex flex-col items-center gap-0.5 group"
                    >
                      <span className="w-11 h-11 rounded-full bg-black/45 group-hover:bg-[#0066D6] backdrop-blur-md text-white flex items-center justify-center transition-colors">
                        <MessageCircle className="w-5 h-5" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 drop-shadow">
                        {t.statusTab.chatAuthor}
                      </span>
                    </button>
                  )}

                  {canTranslate && (
                    <button
                      type="button"
                      onClick={() => handleTranslateStatus(st)}
                      disabled={isTranslating}
                      aria-label={t.statusTab.translate}
                      className="flex flex-col items-center gap-0.5 group"
                    >
                      <span
                        className={`w-11 h-11 rounded-full backdrop-blur-md text-white flex items-center justify-center transition-colors ${
                          showTranslated
                            ? "bg-[#0066D6]"
                            : "bg-black/45 group-hover:bg-black/70"
                        }`}
                      >
                        <Languages
                          className={`w-5 h-5 ${isTranslating ? "animate-pulse" : ""}`}
                        />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 drop-shadow">
                        {isTranslating
                          ? "..."
                          : showTranslated
                            ? t.statusTab.original
                            : t.statusTab.translate}
                      </span>
                    </button>
                  )}

                  {st.type === "video" && (
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      aria-label={isMuted ? "Unmute" : "Mute"}
                      className="flex flex-col items-center gap-0.5 group"
                    >
                      <span className="w-11 h-11 rounded-full bg-black/45 group-hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center transition-colors">
                        {isMuted ? (
                          <VolumeX className="w-5 h-5" />
                        ) : (
                          <Volume2 className="w-5 h-5" />
                        )}
                      </span>
                    </button>
                  )}

                  {st.allowShare !== false ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShareTarget(st);
                        setShareSearch("");
                        setSentShareIds({});
                        setCopiedShareText(false);
                      }}
                      aria-label={t.statusTab.share}
                      className="flex flex-col items-center gap-0.5 group"
                    >
                      <span className="w-11 h-11 rounded-full bg-black/45 group-hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center transition-colors">
                        <Share2 className="w-5 h-5" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 drop-shadow">
                        {t.statusTab.share}
                      </span>
                    </button>
                  ) : (
                    <div className="flex flex-col items-center gap-0.5 opacity-60">
                      <span className="w-11 h-11 rounded-full bg-black/35 backdrop-blur-md text-white/75 flex items-center justify-center">
                        <Lock className="w-4 h-4" />
                      </span>
                      <span className="text-[10px] text-white/75 drop-shadow">
                        {t.statusTab.sharingDisabled}
                      </span>
                    </div>
                  )}

                  {isMine && (
                    <button
                      type="button"
                      onClick={() => handleDeleteStatus(st.id)}
                      disabled={deletingId === st.id}
                      aria-label={t.statusTab.deleteStatus}
                      className="flex flex-col items-center gap-0.5 group"
                    >
                      <span className="w-11 h-11 rounded-full bg-rose-600/80 group-hover:bg-rose-600 backdrop-blur-md text-white flex items-center justify-center transition-colors">
                        <Trash2 className="w-5 h-5" />
                      </span>
                      <span className="text-[10px] font-medium text-white/90 drop-shadow">
                        {deletingId === st.id
                          ? "..."
                          : t.statusTab.deleteStatus}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Hidden File Inputs for Gallery & Camera */}
      <input
        ref={photoGalleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleSelectPhoto}
        className="hidden"
      />
      <input
        ref={photoCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleSelectPhoto}
        className="hidden"
      />
      <input
        ref={videoGalleryInputRef}
        type="file"
        accept="video/*"
        onChange={handleSelectVideo}
        className="hidden"
      />

      {/* Lightweight Status Composer Bottom Sheet / Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center"
          onClick={() => {
            resetComposer();
            setComposerOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-md bg-white rounded-t-3xl md:rounded-3xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <Avatar name={currentUser.name} src={currentUser.avatar} size="sm" />
                <div>
                  <h3 className="font-display font-semibold text-sm text-slate-900">
                    {t.statusTab.createStatus}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {t.statusTab.autoDeleteNote}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetComposer();
                  setComposerOpen(false);
                }}
                aria-label="Close"
                className="min-w-[44px] min-h-[44px] rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handlePublishStatus}
              className="flex-1 overflow-y-auto p-5 space-y-4 sur-scroll"
            >
              {/* Status Type Switcher */}
              <div className="grid grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-2xl">
                {(
                  [
                    { key: "text", label: t.statusTab.typeText, Icon: Type },
                    { key: "image", label: t.statusTab.typePhoto, Icon: ImageIcon },
                    { key: "video", label: t.statusTab.typeVideo, Icon: Video },
                    { key: "voice", label: t.statusTab.typeVoice, Icon: Mic },
                  ] as const
                ).map(({ key, label, Icon }) => {
                  const active = composeType === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        stopCameraStream();
                        stopVoiceRecorder();
                        setComposeType(key);
                        setStagedMedia(null);
                        setComposeError("");
                      }}
                      className={`min-h-[44px] px-1.5 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-all ${
                        active
                          ? "bg-white text-[#0066D6] shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate max-w-full">{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Photo / Video / Voice Capture Area */}
              {composeType === "image" && (
                <div className="space-y-2">
                  {stagedMedia ? (
                    <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3] flex items-center justify-center">
                      <img
                        src={stagedMedia.dataUrl}
                        alt="Preview"
                        className="w-full h-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => setStagedMedia(null)}
                        className="absolute top-2 end-2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <span className="absolute bottom-2 start-2 bg-black/65 text-white text-[11px] px-2.5 py-1 rounded-lg">
                        {t.statusTab.compressedLabel}:{" "}
                        {formatBytesCompact(stagedMedia.originalBytes)} →{" "}
                        {formatBytesCompact(stagedMedia.compressedBytes)}
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => photoGalleryInputRef.current?.click()}
                        className="min-h-[52px] rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2"
                      >
                        <ImageIcon className="w-4 h-4 text-[#0066D6]" />
                        <span>{t.statusTab.pickFromGallery}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => photoCameraInputRef.current?.click()}
                        className="min-h-[52px] rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2"
                      >
                        <Camera className="w-4 h-4 text-[#0066D6]" />
                        <span>{t.statusTab.captureCamera}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {composeType === "video" && (
                <div className="space-y-2">
                  {camOpen ? (
                    <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3]">
                      <video
                        ref={camVideoRef}
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-3 start-3 bg-rose-600 text-white text-xs font-semibold px-2.5 py-1 rounded-full tabular-nums">
                        00:{String(camSec).padStart(2, "0")} / 00:30
                      </div>
                      <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-3">
                        {!camRecording ? (
                          <button
                            type="button"
                            onClick={beginLiveVideoRecording}
                            className="min-h-[44px] px-5 rounded-full bg-rose-600 text-white text-xs font-semibold"
                          >
                            {t.statusTab.recordVideoBtn}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={finishLiveVideoRecording}
                            className="min-h-[44px] px-5 rounded-full bg-white text-rose-600 text-xs font-semibold flex items-center gap-1.5"
                          >
                            <Square className="w-3.5 h-3.5 fill-current" />
                            <span>{t.statusTab.stopRecording}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={stopCameraStream}
                          className="min-h-[44px] px-3 rounded-full bg-black/60 text-white text-xs"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : stagedMedia ? (
                    <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3]">
                      <video
                        src={stagedMedia.dataUrl}
                        controls
                        playsInline
                        className="w-full h-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => setStagedMedia(null)}
                        className="absolute top-2 end-2 w-9 h-9 rounded-full bg-black/65 text-white flex items-center justify-center"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <span className="absolute top-2 start-2 bg-black/65 text-white text-[11px] px-2.5 py-1 rounded-lg">
                        720p · {stagedMedia.durationSec || 1}s ·{" "}
                        {formatBytesCompact(stagedMedia.compressedBytes)}
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => videoGalleryInputRef.current?.click()}
                        className="min-h-[52px] rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2"
                      >
                        <Video className="w-4 h-4 text-[#0066D6]" />
                        <span>{t.statusTab.pickFromGallery}</span>
                      </button>
                      <button
                        type="button"
                        onClick={startLiveVideoCamera}
                        className="min-h-[52px] rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2"
                      >
                        <Camera className="w-4 h-4 text-rose-600" />
                        <span>{t.statusTab.captureCamera}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {composeType === "voice" && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  {voiceRecording ? (
                    <>
                      <div className="flex items-center gap-2.5">
                        <span className="w-3 h-3 rounded-full bg-rose-600 animate-pulse" />
                        <span className="text-sm font-semibold text-slate-900 tabular-nums">
                          00:{String(voiceSec).padStart(2, "0")} / 00:30
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={stopVoiceRecorder}
                        className="min-h-[44px] px-4 rounded-full bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>{t.statusTab.stopRecording}</span>
                      </button>
                    </>
                  ) : stagedMedia ? (
                    <>
                      <audio controls src={stagedMedia.dataUrl} className="flex-1 h-9" />
                      <button
                        type="button"
                        onClick={() => setStagedMedia(null)}
                        className="min-w-[40px] min-h-[40px] rounded-full hover:bg-slate-200 text-slate-600 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={startVoiceRecording}
                      className="w-full min-h-[48px] rounded-xl bg-[#0066D6] hover:bg-[#0055B8] text-white text-xs font-semibold flex items-center justify-center gap-2"
                    >
                      <Mic className="w-4 h-4" />
                      <span>{t.statusTab.recordVoiceBtn}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Compression Progress Indicator */}
              {compressing && (
                <div className="p-3 rounded-2xl bg-blue-50 border border-blue-100 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#0066D6]">
                    <span>{t.statusTab.compressing}</span>
                    <span className="tabular-nums">{compressPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-blue-100 overflow-hidden">
                    <div
                      style={{ width: `${compressPct}%` }}
                      className="h-full bg-[#0066D6] transition-all"
                    />
                  </div>
                </div>
              )}

              {/* Text Gradient Theme Picker (for Text posts) */}
              {composeType === "text" && (
                <div className="flex items-center gap-2">
                  {(Object.keys(BG_GRADIENTS) as StatusBgStyle[]).map((bgKey) => (
                    <button
                      key={bgKey}
                      type="button"
                      onClick={() => setComposeBg(bgKey)}
                      aria-label={bgKey}
                      className={`w-9 h-9 rounded-full bg-gradient-to-br ${BG_GRADIENTS[bgKey]} flex items-center justify-center ring-offset-2 transition-all ${
                        composeBg === bgKey
                          ? "ring-2 ring-[#0066D6] scale-105"
                          : "opacity-80 hover:opacity-100"
                      }`}
                    >
                      {composeBg === bgKey && <Check className="w-4 h-4 text-white" />}
                    </button>
                  ))}
                </div>
              )}

              {/* Caption / Text + Quick Translate Helper */}
              <div className="space-y-1.5">
                <div className="relative">
                  <textarea
                    value={composeText}
                    onChange={(e) => setComposeText(e.target.value)}
                    placeholder={t.statusTab.captionPlaceholder}
                    maxLength={300}
                    rows={composeType === "text" ? 3 : 2}
                    className="w-full p-3.5 pe-12 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0066D6]/20 resize-none"
                  />
                  {composeText.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={handleTranslateDraft}
                      disabled={translatingDraft}
                      title={t.statusTab.translate}
                      className="absolute bottom-2.5 end-2.5 min-w-[36px] min-h-[36px] rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0066D6] flex items-center justify-center"
                    >
                      <Languages
                        className={`w-4 h-4 ${translatingDraft ? "animate-pulse" : ""}`}
                      />
                    </button>
                  )}
                </div>
              </div>

              {/* Mood Selector */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-600">
                  {t.statusTab.moodLabel}
                </p>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sur-scroll">
                  {MOOD_PRESETS.map((moodItem) => {
                    const selected = composeMood === moodItem;
                    return (
                      <button
                        key={moodItem}
                        type="button"
                        onClick={() => setComposeMood(selected ? "" : moodItem)}
                        className={`min-h-[36px] px-3 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                          selected
                            ? "bg-[#0066D6] text-white border-[#0066D6]"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {moodItem}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Privacy Selector: Friends vs Public */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-600">
                  {t.statusTab.privacyLabel}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setComposePrivacy("friends")}
                    className={`min-h-[52px] p-2.5 rounded-2xl border text-start transition-all flex items-center gap-2.5 ${
                      composePrivacy === "friends"
                        ? "border-[#0066D6] bg-blue-50/70"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <Users
                      className={`w-4 h-4 shrink-0 ${
                        composePrivacy === "friends" ? "text-[#0066D6]" : "text-slate-500"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">
                        {t.statusTab.filterFriends}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {t.statusTab.friendsDesc}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setComposePrivacy("public")}
                    className={`min-h-[52px] p-2.5 rounded-2xl border text-start transition-all flex items-center gap-2.5 ${
                      composePrivacy === "public"
                        ? "border-[#0066D6] bg-blue-50/70"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <Globe
                      className={`w-4 h-4 shrink-0 ${
                        composePrivacy === "public" ? "text-[#0066D6]" : "text-slate-500"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">
                        {t.statusTab.filterPublic}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {t.statusTab.publicDesc}
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Allow Share Permission Toggle */}
              <button
                type="button"
                onClick={() => setComposeAllowShare((v) => !v)}
                className="w-full min-h-[52px] p-3 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 text-start"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">
                    {t.statusTab.allowShareLabel}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {t.statusTab.allowShareSub}
                  </p>
                </div>
                <span
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                    composeAllowShare ? "bg-[#0066D6] justify-end" : "bg-slate-300 justify-start"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                </span>
              </button>

              {composeError && (
                <p className="text-xs font-medium text-rose-600">{composeError}</p>
              )}

              <button
                type="submit"
                disabled={
                  posting ||
                  compressing ||
                  (composeType === "text" ? !composeText.trim() : !stagedMedia)
                }
                className="w-full min-h-[48px] rounded-2xl bg-[#0066D6] hover:bg-[#0055B8] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20"
              >
                <Send className="w-4 h-4 rtl:rotate-180" />
                <span>{posting ? t.statusTab.posting : t.statusTab.postButton}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Share Sheet Modal: Forward inside SUR, WhatsApp link, IMO / System Share */}
      {shareTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center"
          onClick={() => setShareTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-md bg-white rounded-t-3xl md:rounded-3xl shadow-2xl max-h-[82vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="font-display font-semibold text-sm text-slate-900">
                {t.statusTab.shareSheetTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShareTarget(null)}
                aria-label="Close"
                className="min-w-[44px] min-h-[44px] rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto sur-scroll">
              {/* External Share Options: WhatsApp & IMO / Device Share & Copy */}
              <div className="grid grid-cols-3 gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    buildShareText(shareTarget)
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[56px] p-2 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex flex-col items-center justify-center gap-1 text-center"
                >
                  <Share2 className="w-4 h-4" />
                  <span className="truncate max-w-full">{t.statusTab.shareWhatsApp}</span>
                </a>

                <button
                  type="button"
                  onClick={() => handleNativeSystemShare(shareTarget)}
                  className="min-h-[56px] p-2 rounded-2xl bg-blue-50 hover:bg-blue-100 text-[#0066D6] text-xs font-semibold flex flex-col items-center justify-center gap-1 text-center"
                >
                  <Globe className="w-4 h-4" />
                  <span className="truncate max-w-full">{t.statusTab.shareImoOther}</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (navigator.clipboard) {
                      await navigator.clipboard
                        .writeText(buildShareText(shareTarget))
                        .catch(() => {});
                      setCopiedShareText(true);
                      setTimeout(() => setCopiedShareText(false), 1800);
                    }
                  }}
                  className="min-h-[56px] p-2 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex flex-col items-center justify-center gap-1 text-center"
                >
                  {copiedShareText ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span className="truncate max-w-full">
                    {copiedShareText ? t.statusTab.copied : t.statusTab.copyText}
                  </span>
                </button>
              </div>

              {/* Forward inside SUR contacts & groups */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600">
                  {t.statusTab.shareInSur}
                </p>
                <input
                  type="text"
                  value={shareSearch}
                  onChange={(e) => setShareSearch(e.target.value)}
                  placeholder={t.chats.searchPlaceholder}
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0066D6]/20"
                />
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto sur-scroll">
                  {filteredContactsForShare.map((c) => {
                    const alreadySent = Boolean(sentShareIds[c.user.id]);
                    const isSending = sendingShareToId === c.user.id;
                    return (
                      <div
                        key={c.user.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            name={c.user.name}
                            src={c.user.avatar}
                            size="sm"
                          />
                          <span className="text-sm font-medium text-slate-900 truncate">
                            {c.user.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={alreadySent || isSending}
                          onClick={() => handleForwardToSurContact(shareTarget, c)}
                          className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold shrink-0 transition-colors ${
                            alreadySent
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-[#0066D6] hover:bg-[#0055B8] text-white disabled:opacity-60"
                          }`}
                        >
                          {alreadySent
                            ? t.statusTab.sentToChat
                            : isSending
                              ? "..."
                              : t.chatRoom.send}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
