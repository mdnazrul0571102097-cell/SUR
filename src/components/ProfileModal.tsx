import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  Bell,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Folder,
  Globe,
  HardDrive,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  Languages,
  Laptop,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Mic,
  Moon,
  Music,
  Pause,
  Pencil,
  Phone,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Share2,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { CountryPickerModal } from "./CountryPickerModal";
import { PatternLockGrid } from "./PatternLockGrid";
import {
  getLocaleForLanguage,
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
} from "../i18n/translations";
import { authService } from "../services/authService";
import { BLOCKED_USERS_CHANGED_EVENT, dbService } from "../services/dbService";
import {
  COUNTRY_CODES,
  formatCountryPhoneError,
  validatePhoneForCountry,
} from "../utils/phone";
import { useBackHandler } from "../utils/backNavigation";
import {
  MESSAGE_TONE_IDS,
  RINGTONE_IDS,
  playMessageSound,
  playRingtonePreview,
  triggerVibration,
} from "../utils/sound";
import {
  CustomToneKind,
  getCustomToneMeta,
  preloadCustomTones,
  saveCustomTone,
} from "../utils/customToneStore";
import {
  clearAllPeerCustomWallpapers,
  CUSTOM_WALLPAPER_EVENT,
  getCustomWallpaperMeta,
  getCustomWallpaperUrl,
  getCustomWallpaperUrlSync,
  saveCustomWallpaper,
} from "../utils/customWallpaperStore";
import {
  FLORAL_WALLPAPERS,
  SOFT_WALLPAPERS,
  SOLID_WALLPAPERS,
  getWallpaperDisplayStyle,
} from "../utils/wallpaperPresets";
import { calculateRealCacheBytes, clearSurCache } from "../utils/storageCache";
import { isQuietHoursActive } from "../utils/quietHours";
import {
  SUR_BUILD_DATE,
  SUR_BUILD_NUMBER,
  getLastAudioRouteDiagnostic,
  getLastCallTimingDiagnosticSummary,
  getLastCameraDiagnostic,
  getLastPushTimingDiagnosticSummary,
  getPendingCrashReport,
} from "../utils/diagnostics";
import {
  clearLocalAppLock,
  hashAppLockSecret,
  isValidAppLockPin,
  isValidPattern,
  normalizePatternSequence,
  saveLocalAppLock,
} from "../utils/appLock";
import {
  getCurrentDeviceInfo,
  getDeviceSessionId,
  initDeviceSessionIdentity,
  isSessionOnline,
} from "../utils/deviceSession";
import type {
  AppLockMethod,
  AutoDownloadMode,
  CallRingtoneId,
  ChatBackgroundId,
  ChatFontSize,
  ContactItem,
  CountryOption,
  FileCategory,
  LanguageCode,
  MessageToneId,
  PrivacyAudience,
  User,
  UserFileItem,
  UserPreferences,
} from "../types/chat";

interface ProfileModalProps {
  open: boolean;
  user: User;
  token: string;
  language: LanguageCode;
  contacts: ContactItem[];
  onClose: () => void;
  onOpenChats?: () => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onUserUpdated: (user: User) => void;
  onSessionSwitched: (next: { user: User; token: string }) => void;
  onLogout: () => Promise<void> | void;
  onDeleteAccount: () => Promise<void> | void;
  onClearStorageCache: () => Promise<void> | void;
}

type ProfileSubPage =
  | "main"
  | "profile_edit"
  | "change_photo"
  | "change_name"
  | "change_number"
  | "settings"
  | "security"
  | "blocked_users"
  | "active_devices"
  | "files"
  | "share"
  | "switch_account"
  | "help_blank"
  | "logout_confirm";

const DEFAULT_PREFS: UserPreferences = {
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
  twoStepEnabled: false,
  translationVoiceGender: "female",
  autoTranslateIncoming: false,
  activeSessions: [],
  revokedSessionIds: [],
};

function formatCacheSize(bytes: number | null): string {
  if (bytes === null) return "0 KB";
  if (bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function maskPhoneNumber(phone?: string, countryCode?: string): string {
  const trimmed = typeof phone === "string" ? phone.trim() : "";
  if (!trimmed) return "";
  const safeCode = typeof countryCode === "string" ? countryCode.trim() : "";
  if (safeCode && trimmed.startsWith(safeCode)) {
    const local = trimmed.slice(safeCode.length).trim();
    const visible = local.slice(0, 2);
    return `${safeCode} ${visible}•••• •••`;
  }
  const visible = trimmed.slice(0, Math.min(6, trimmed.length));
  return `${visible}•••• •••`;
}

export function ProfileModal({
  open,
  user,
  token,
  language,
  contacts,
  onClose,
  onOpenChats,
  onChangeLanguage,
  onUserUpdated,
  onSessionSwitched,
  onLogout,
  onDeleteAccount,
  onClearStorageCache,
}: ProfileModalProps) {
  const t = TRANSLATIONS[language];
  const s = t.profilePage.sections;
  const locale = getLocaleForLanguage(language);
  const prefs: UserPreferences = {
    ...DEFAULT_PREFS,
    ...(user.preferences || {}),
  };

  const [subPage, setSubPage] = useState<ProfileSubPage>("main");

  // Photo, Name, Number edit state
  const [avatarDraft, setAvatarDraft] = useState(user.avatar || "");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [nameDraft, setNameDraft] = useState(user.name || "");
  const [country, setCountry] = useState<CountryOption>(
    () =>
      COUNTRY_CODES.find((c) => c.dialCode === user.countryCode) ||
      COUNTRY_CODES[0]
  );
  const [rawPhoneDraft, setRawPhoneDraft] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showPhone, setShowPhone] = useState(false);
  const [idCopied, setIdCopied] = useState(false);

  // Settings / Storage / Ringtone & Message Tone state
  const [realCacheBytes, setRealCacheBytes] = useState<number | null>(null);
  const [clearingCache, setClearingCache] = useState(false);
  const [clearCacheArmed, setClearCacheArmed] = useState(false);
  const [routeDiagOpen, setRouteDiagOpen] = useState(false);
  const [routeDiagText, setRouteDiagText] = useState("");
  const clearCacheArmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ringtonePickerOpen, setRingtonePickerOpen] = useState(false);
  const [messageTonePickerOpen, setMessageTonePickerOpen] = useState(false);
  const [previewingRingtone, setPreviewingRingtone] = useState<CallRingtoneId | null>(null);
  const [previewingMessageTone, setPreviewingMessageTone] = useState<MessageToneId | null>(null);
  const stopPreviewRef = useRef<(() => void) | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopMsgPreviewRef = useRef<(() => void) | null>(null);
  const msgPreviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [customCallName, setCustomCallName] = useState<string | null>(
    () => getCustomToneMeta("call")?.fileName || null
  );
  const [customMessageName, setCustomMessageName] = useState<string | null>(
    () => getCustomToneMeta("message")?.fileName || null
  );
  const [toneUploadError, setToneUploadError] = useState("");
  const callToneInputRef = useRef<HTMLInputElement | null>(null);
  const messageToneInputRef = useRef<HTMLInputElement | null>(null);
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState<string | null>(() =>
    getCustomWallpaperUrlSync()
  );
  const [customWallpaperName, setCustomWallpaperName] = useState<string | null>(
    () => getCustomWallpaperMeta()?.fileName || null
  );
  const [wallpaperError, setWallpaperError] = useState("");
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);

  // Security & Privacy state
  const [blockedUsers, setBlockedUsers] = useState<User[]>([]);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState("");
  const [twoStepActionMode, setTwoStepActionMode] = useState<"change" | "turnoff" | null>(
    null
  );
  const [currentTwoStepPinDraft, setCurrentTwoStepPinDraft] = useState("");
  const [newTwoStepPinDraft, setNewTwoStepPinDraft] = useState("");
  const pinInputRef = useRef<HTMLInputElement | null>(null);

  // App Lock setup state
  const [appLockSetupOpen, setAppLockSetupOpen] = useState(false);
  const [appLockMethodDraft, setAppLockMethodDraft] = useState<AppLockMethod>(
    prefs.appLockMethod || "pin"
  );
  const [appLockPinDraft, setAppLockPinDraft] = useState("");
  const [appLockPatternDraft, setAppLockPatternDraft] = useState<number[]>([]);
  const [appLockError, setAppLockError] = useState("");
  const [savingAppLock, setSavingAppLock] = useState(false);

  // Active Devices state
  const [sessionBusyId, setSessionBusyId] = useState<string | null>(null);
  const [loggingOutOthers, setLoggingOutOthers] = useState(false);

  useEffect(() => {
    if (!open || (subPage !== "security" && subPage !== "active_devices")) return;
    let active = true;
    void (async () => {
      await initDeviceSessionIdentity().catch(() => {});
      const refreshed = await authService.touchActiveSession(token, true);
      if (active && refreshed) {
        onUserUpdated(refreshed);
      }
    })();
    return () => {
      active = false;
    };
  }, [open, subPage, token]);

  // Help & Logout / Delete Account modal state
  const [helpEmailCopied, setHelpEmailCopied] = useState(false);
  const [logoutPopupOpen, setLogoutPopupOpen] = useState(false);
  const [loggingOutNow, setLoggingOutNow] = useState(false);
  const [deleteAccountPopupOpen, setDeleteAccountPopupOpen] = useState(false);
  const [deletingAccountNow, setDeletingAccountNow] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState("");

  // My Files state
  const [fileTab, setFileTab] = useState<FileCategory>("photos");
  const [files, setFiles] = useState<UserFileItem[]>([]);
  const [playingFileId, setPlayingFileId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Share SUR state
  const [shareCopied, setShareCopied] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);

  // Switch Account state
  const [linkedAccounts, setLinkedAccounts] = useState<User[]>([]);
  const [addingAccount, setAddingAccount] = useState(false);
  const [addAccName, setAddAccName] = useState("");
  const [addAccCountry, setAddAccCountry] = useState<CountryOption>(COUNTRY_CODES[0]);
  const [addAccPickerOpen, setAddAccPickerOpen] = useState(false);
  const [addAccPhone, setAddAccPhone] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingAccountId, setRemovingAccountId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [error, setError] = useState("");

  const stopRingtonePreview = () => {
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (stopPreviewRef.current) {
      stopPreviewRef.current();
      stopPreviewRef.current = null;
    }
    setPreviewingRingtone(null);
  };

  const stopMessageTonePreview = () => {
    if (msgPreviewTimerRef.current) {
      clearTimeout(msgPreviewTimerRef.current);
      msgPreviewTimerRef.current = null;
    }
    if (stopMsgPreviewRef.current) {
      stopMsgPreviewRef.current();
      stopMsgPreviewRef.current = null;
    }
    setPreviewingMessageTone(null);
  };

  const toggleRingtonePreview = (rid: CallRingtoneId) => {
    stopMessageTonePreview();
    if (previewingRingtone === rid) {
      stopRingtonePreview();
      return;
    }
    stopRingtonePreview();
    setPreviewingRingtone(rid);
    stopPreviewRef.current = playRingtonePreview(rid, () => {
      stopRingtonePreview();
    });
    previewTimerRef.current = setTimeout(
      () => {
        stopRingtonePreview();
      },
      rid === "custom" ? 8000 : 6500
    );
  };

  const toggleMessageTonePreview = (tid: MessageToneId) => {
    stopRingtonePreview();
    if (previewingMessageTone === tid) {
      stopMessageTonePreview();
      return;
    }
    stopMessageTonePreview();
    setPreviewingMessageTone(tid);
    stopMsgPreviewRef.current = playMessageSound(true, tid, () => {
      stopMessageTonePreview();
    });
    msgPreviewTimerRef.current = setTimeout(
      () => {
        stopMessageTonePreview();
      },
      tid === "custom" ? 5500 : 1500
    );
  };

  const handlePickCustomTone = async (kind: CustomToneKind, file?: File) => {
    if (!file) return;
    const isAudioMime = file.type.startsWith("audio/");
    const isAudioExt = /\.(mp3|m4a|wav|ogg|aac|flac|opus|weba|3gp|amr)$/i.test(file.name);
    if ((!isAudioMime && !isAudioExt) || file.size > 15 * 1024 * 1024) {
      setToneUploadError(s.customSoundInvalidError);
      return;
    }
    setToneUploadError("");
    try {
      const saved = await saveCustomTone(kind, file);
      if (kind === "call") {
        setCustomCallName(saved.fileName);
        await updatePref({
          callRingtone: "custom",
          customCallRingtoneName: saved.fileName,
        });
        toggleRingtonePreview("custom");
      } else {
        setCustomMessageName(saved.fileName);
        await updatePref({
          messageTone: "custom",
          customMessageToneName: saved.fileName,
        });
        toggleMessageTonePreview("custom");
      }
    } catch {
      setToneUploadError(s.customSoundInvalidError);
    }
  };

  useEffect(() => {
    const syncWallpaper = () => {
      setCustomWallpaperUrl(getCustomWallpaperUrlSync());
      setCustomWallpaperName(getCustomWallpaperMeta()?.fileName || null);
    };
    void getCustomWallpaperUrl().then((url) => {
      if (url) setCustomWallpaperUrl(url);
    });
    window.addEventListener(CUSTOM_WALLPAPER_EVENT, syncWallpaper);
    return () => window.removeEventListener(CUSTOM_WALLPAPER_EVENT, syncWallpaper);
  }, []);

  const handlePickCustomWallpaper = async (file?: File) => {
    if (!file) return;
    setWallpaperError("");
    try {
      const saved = await saveCustomWallpaper(file);
      setCustomWallpaperUrl(saved.url);
      setCustomWallpaperName(saved.fileName);
      void clearAllPeerCustomWallpapers();
      await updatePref({
        chatBackground: "custom",
        customWallpaperName: saved.fileName,
        chatBackgroundByPeer: {},
        customWallpaperNameByPeer: {},
      });
    } catch {
      setWallpaperError(s.customWallpaperError);
    }
  };

  const applyGlobalWallpaperFromSettings = (
    bg: ChatBackgroundId,
    extraName?: string
  ) => {
    void clearAllPeerCustomWallpapers();
    void updatePref({
      chatBackground: bg,
      ...(extraName ? { customWallpaperName: extraName } : {}),
      chatBackgroundByPeer: {},
      customWallpaperNameByPeer: {},
    });
  };

  useBackHandler(open, onClose, 30);
  useBackHandler(
    open && subPage !== "main",
    () =>
      setSubPage(
        subPage === "blocked_users" || subPage === "active_devices"
          ? "security"
          : "main"
      ),
    40
  );
  useBackHandler(open && logoutPopupOpen, () => setLogoutPopupOpen(false), 70);
  useBackHandler(
    open && deleteAccountPopupOpen,
    () => {
      if (!deletingAccountNow) setDeleteAccountPopupOpen(false);
    },
    75
  );
  useBackHandler(
    open && ringtonePickerOpen,
    () => {
      stopRingtonePreview();
      setRingtonePickerOpen(false);
    },
    48
  );
  useBackHandler(
    open && messageTonePickerOpen,
    () => {
      stopMessageTonePreview();
      setMessageTonePickerOpen(false);
    },
    48
  );
  useBackHandler(open && shareSheetOpen, () => setShareSheetOpen(false), 49);
  useBackHandler(open && addingAccount, () => setAddingAccount(false), 50);
  useBackHandler(open && pickerOpen, () => setPickerOpen(false), 60);
  useBackHandler(open && addAccPickerOpen, () => setAddAccPickerOpen(false), 65);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setSubPage("main");
      setAvatarDraft(user.avatar || "");
      setNameDraft(user.name || "");
      setCountry(
        COUNTRY_CODES.find((c) => c.dialCode === user.countryCode) ||
          COUNTRY_CODES[0]
      );
      setRawPhoneDraft("");
      setError("");
      setSavedMsg("");
      setPinDraft("");
      setTwoStepActionMode(null);
      setCurrentTwoStepPinDraft("");
      setNewTwoStepPinDraft("");
      setAppLockSetupOpen(false);
      setAppLockMethodDraft(user.preferences?.appLockMethod || "pin");
      setAppLockPinDraft("");
      setAppLockPatternDraft([]);
      setAppLockError("");
      setClearCacheArmed(false);
      setLogoutPopupOpen(false);
      setDeleteAccountPopupOpen(false);
      setDeleteAccountError("");
      setHelpEmailCopied(false);
      setAddingAccount(false);
      setRingtonePickerOpen(false);
      setMessageTonePickerOpen(false);
      setToneUploadError("");
      setShareSheetOpen(false);
      setConfirmRemoveId(null);
      setShowPhone(false);
      setIdCopied(false);
      setCustomCallName(getCustomToneMeta("call")?.fileName || null);
      setCustomMessageName(getCustomToneMeta("message")?.fileName || null);
      stopRingtonePreview();
      stopMessageTonePreview();
    } else if (!open && wasOpenRef.current) {
      stopRingtonePreview();
      stopMessageTonePreview();
      setShareSheetOpen(false);
      setConfirmRemoveId(null);
      setLogoutPopupOpen(false);
      setDeleteAccountPopupOpen(false);
      setDeleteAccountError("");
      setClearCacheArmed(false);
      if (clearCacheArmTimerRef.current) {
        clearTimeout(clearCacheArmTimerRef.current);
        clearCacheArmTimerRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
        setPlayingFileId(null);
      }
    }
    wasOpenRef.current = open;
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    if (subPage !== "settings") {
      stopRingtonePreview();
      stopMessageTonePreview();
      setRingtonePickerOpen(false);
      setMessageTonePickerOpen(false);
      setToneUploadError("");
      setClearCacheArmed(false);
      if (clearCacheArmTimerRef.current) {
        clearTimeout(clearCacheArmTimerRef.current);
        clearCacheArmTimerRef.current = null;
      }
    }
    if (subPage !== "share") {
      setShareSheetOpen(false);
    }
    if (subPage !== "security") {
      setTwoStepActionMode(null);
      setCurrentTwoStepPinDraft("");
      setNewTwoStepPinDraft("");
      setAppLockSetupOpen(false);
      setAppLockPinDraft("");
      setAppLockPatternDraft([]);
      setAppLockError("");
      setDeleteAccountPopupOpen(false);
      setDeleteAccountError("");
    }
    if (subPage !== "switch_account") {
      setConfirmRemoveId(null);
    }
    if (subPage === "settings") {
      calculateRealCacheBytes()
        .then(setRealCacheBytes)
        .catch(() => setRealCacheBytes(0));
      void preloadCustomTones().then(() => {
        setCustomCallName(getCustomToneMeta("call")?.fileName || null);
        setCustomMessageName(getCustomToneMeta("message")?.fileName || null);
      });
    }
    if (subPage === "files") {
      dbService
        .fetchUserFiles(token)
        .then((res) => {
          setFiles(res.files);
        })
        .catch(() => {});
    }
    if (subPage === "security" || subPage === "blocked_users") {
      dbService
        .fetchBlockedUsers(token)
        .then(setBlockedUsers)
        .catch(() => {});
    }
    if (subPage === "switch_account") {
      authService
        .getLinkedAccounts(token)
        .then(setLinkedAccounts)
        .catch(() => setLinkedAccounts([user]));
    }
  }, [open, subPage, token, user]);

  useEffect(() => {
    const syncBlocked = () => {
      dbService
        .fetchBlockedUsers(token)
        .then(setBlockedUsers)
        .catch(() => {});
    };
    window.addEventListener(BLOCKED_USERS_CHANGED_EVENT, syncBlocked);
    return () => window.removeEventListener(BLOCKED_USERS_CHANGED_EVENT, syncBlocked);
  }, [token]);

  if (!open) return null;

  const sevenMenuItems: Array<{
    key: ProfileSubPage;
    label: string;
    icon: typeof Settings;
  }> = [
    { key: "settings", label: t.profilePage.menu.settings, icon: Settings },
    { key: "security", label: t.profilePage.menu.securityPrivacy, icon: ShieldCheck },
    { key: "files", label: t.profilePage.menu.myFiles, icon: Folder },
    { key: "share", label: t.profilePage.menu.shareSur, icon: Share2 },
    { key: "switch_account", label: t.profilePage.menu.switchAccount, icon: ArrowLeftRight },
    { key: "help_blank", label: t.profilePage.menu.helpFeedback, icon: HelpCircle },
    { key: "logout_confirm", label: t.profilePage.menu.logout, icon: LogOut },
  ];

  const getHeaderTitle = (): string => {
    if (subPage === "profile_edit") return user.name;
    if (subPage === "change_photo") return t.profilePage.changePhoto;
    if (subPage === "change_name") return t.profilePage.changeName;
    if (subPage === "change_number") return t.profilePage.changeNumber;
    if (subPage === "blocked_users") return s.blockedUsers;
    if (subPage === "active_devices") return s.activeDevices;
    const foundMenu = sevenMenuItems.find((m) => m.key === subPage);
    if (foundMenu) return foundMenu.label;
    return t.profilePage.title;
  };

  const handleBack = () => {
    setError("");
    setSavedMsg("");
    stopRingtonePreview();
    if (ringtonePickerOpen) {
      setRingtonePickerOpen(false);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setPlayingFileId(null);
    }
    if (subPage === "change_photo") {
      setSubPage("main");
    } else if (subPage === "change_name" || subPage === "change_number") {
      setSubPage("profile_edit");
    } else if (subPage === "blocked_users" || subPage === "active_devices") {
      setSubPage("security");
    } else if (subPage !== "main") {
      setSubPage("main");
    } else {
      onClose();
    }
  };

  const updatePref = async (updates: Partial<UserPreferences>) => {
    setError("");
    const optimisticUser: User = {
      ...user,
      preferences: {
        ...prefs,
        ...updates,
      },
    };
    onUserUpdated(optimisticUser);
    try {
      const updated = await authService.updatePreferences(token, updates);
      onUserUpdated(updated);
      setSavedMsg(t.settings.savedSuccess);
      setTimeout(() => setSavedMsg(""), 1400);
    } catch {
      // Keep local preference active even offline or on restricted networks
      setSavedMsg(t.settings.savedSuccess);
      setTimeout(() => setSavedMsg(""), 1400);
    }
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const allowedByMime = ["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(
      file.type.toLowerCase()
    );
    const allowedByExt = /\.(png|jpe?g|webp)$/i.test(file.name);
    if (!allowedByMime && !allowedByExt) {
      setError(s.photoTypeError);
      return;
    }
    if (file.size > 15_000_000) {
      setError(s.photoSizeError);
      return;
    }
    setError("");
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 320;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");

        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minSide) / 2);
        // Slightly bias upward on tall portraits so head/face sits naturally centered
        const sy =
          img.height > img.width
            ? Math.max(0, (img.height - minSide) * 0.3)
            : Math.max(0, (img.height - minSide) / 2);

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const cropped = canvas.toDataURL("image/jpeg", 0.8);
        setAvatarDraft(cropped);
      } catch {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") setAvatarDraft(reader.result);
        };
        reader.readAsDataURL(file);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      setError(s.photoReadError);
    };
    img.src = objUrl;
  };

  const handleSavePhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const updated = await authService.updateProfile(token, { avatar: avatarDraft });
      onUserUpdated(updated);
      setSubPage("main");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!nameDraft.trim()) {
      setError(t.errors.invalidName);
      return;
    }
    setSaving(true);
    try {
      const updated = await authService.updateProfile(token, { name: nameDraft.trim() });
      onUserUpdated(updated);
      setSubPage("profile_edit");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setSaving(false);
    }
  };

  const numberValidation = validatePhoneForCountry(
    country.dialCode,
    rawPhoneDraft,
    country.iso
  );
  const { e164, hadLeadingZero } = numberValidation;
  const numberReady = numberValidation.valid;

  const handleSaveNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!numberReady) {
      setError(formatCountryPhoneError(numberValidation, language));
      return;
    }
    setSaving(true);
    try {
      const updated = await authService.updatePhone(
        token,
        country.dialCode,
        rawPhoneDraft,
        country.iso
      );
      onUserUpdated(updated);
      setSubPage("profile_edit");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setSaving(false);
    }
  };

  const handlePlayFile = (item: UserFileItem) => {
    if (!item.audioBase64) return;
    if (playingFileId === item.id && audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setPlayingFileId(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const src = item.audioBase64.startsWith("data:")
      ? item.audioBase64
      : `data:${item.mimeType || "audio/webm"};base64,${item.audioBase64}`;
    const audio = new Audio(src);
    audioRef.current = audio;
    setPlayingFileId(item.id);
    audio.onended = () => setPlayingFileId(null);
    audio.onerror = () => setPlayingFileId(null);
    audio.play().catch(() => setPlayingFileId(null));
  };

  const handleDeleteFile = async (messageId: string) => {
    try {
      const res = await dbService.deleteUserFile(token, messageId);
      setFiles(res.files);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.errors.generic);
    }
  };

  const appShareUrl =
    typeof window !== "undefined" ? window.location.origin : "https://sur.app";
  const shareText = s.shareMessageTemplate
    .replace("{phone}", user.phone || "")
    .replace("{url}", appShareUrl);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(appShareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: t.appName,
          text: shareText,
          url: appShareUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyShareLink();
  };

  const handleShareExternalApp = async (targetUrl: string) => {
    try {
      await navigator.clipboard.writeText(shareText);
    } catch {
      // Ignore clipboard restriction
    }
    if (typeof window !== "undefined") {
      window.open(targetUrl, "_blank", "noopener,noreferrer");
    }
  };

  const filteredFiles = files.filter((f) => f.category === fileTab);

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col">
      {/* SUR Blue Header */}
      <header className="h-[56px] px-3 bg-[#167BE0] text-white flex items-center gap-2 shrink-0 pt-safe">
        <button
          type="button"
          onClick={handleBack}
          aria-label={s.backLabel}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
        </button>
        <h2 className="font-display font-bold text-lg text-white truncate">
          {getHeaderTitle()}
        </h2>
      </header>

      {/* Main Profile View (Individual Floating Cards) */}
      {subPage === "main" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-[#F5F7FB] p-3.5 pb-safe">
          <div className="max-w-2xl mx-auto space-y-2.5">
            {/* Profile Summary Card */}
            <div
              onClick={() => {
                setError("");
                setSavedMsg("");
                setSubPage("profile_edit");
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSubPage("profile_edit");
                }
              }}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3.5 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 active:bg-slate-100/70 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="relative shrink-0">
                  <Avatar name={user.name} src={user.avatar} size="xl" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAvatarDraft(user.avatar);
                      setError("");
                      setSavedMsg("");
                      setSubPage("change_photo");
                    }}
                    aria-label={t.profilePage.changePhoto}
                    className="absolute -bottom-0.5 -end-0.5 w-7 h-7 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white flex items-center justify-center shadow-sm ring-2 ring-white transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="font-display font-bold text-[19px] text-slate-900 truncate">
                    {user.name}
                  </div>

                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-xs text-slate-500 tabular-nums truncate">
                      {t.profilePage.userIdLabel}:{" "}
                      <span dir="ltr" className="ltr-isolate">
                        {user.id}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          await navigator.clipboard.writeText(user.id);
                          setIdCopied(true);
                          setTimeout(() => setIdCopied(false), 1600);
                        } catch {
                          // Ignore clipboard restriction
                        }
                      }}
                      aria-label={s.copyUserIdAria}
                      className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#167BE0] hover:bg-blue-50 transition-colors shrink-0"
                    >
                      {idCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0" dir="ltr">
                    <Phone className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                    <span className="text-sm font-semibold text-[#1268C4] tabular-nums truncate">
                      {showPhone
                        ? user.phone
                        : maskPhoneNumber(user.phone, user.countryCode)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowPhone((prev) => !prev);
                      }}
                      aria-label={showPhone ? s.hidePhoneAria : s.showPhoneAria}
                      className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-[#167BE0] hover:bg-blue-50 transition-colors shrink-0"
                    >
                      {showPhone ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0 rtl:rotate-180" />
            </div>

            {/* Individual Floating Menu Cards */}
            {sevenMenuItems.slice(0, 6).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setError("");
                    setSavedMsg("");
                    setSubPage(item.key);
                  }}
                  className="w-full min-h-[50px] bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Icon className="w-5 h-5 shrink-0 text-[#167BE0]" />
                    <span className="text-[15px] font-medium text-slate-900 truncate">
                      {item.label}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
                </button>
              );
            })}

            {/* Logout Card */}
            {sevenMenuItems.slice(6, 7).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setError("");
                    setSavedMsg("");
                    setLogoutPopupOpen(true);
                  }}
                  className="w-full min-h-[50px] bg-[#FDF2F2] rounded-2xl border border-rose-200/80 shadow-sm px-3.5 py-2.5 flex items-center justify-between gap-3 text-start hover:bg-rose-50 active:bg-rose-100/70 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Icon className="w-5 h-5 shrink-0 text-rose-600" />
                    <span className="text-[15px] font-medium text-rose-600 truncate">
                      {item.label}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-rose-400 shrink-0 rtl:rotate-180" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Inner Profile Options Page (opened via right arrow on Profile card; no Change Photo row) */}
      {subPage === "profile_edit" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-[#F5F7FB] p-4 pb-safe">
          <div className="max-w-2xl mx-auto space-y-3.5">
            <div className="bg-white rounded-2xl border border-slate-200/75 shadow-2xs px-4 py-6 flex flex-col items-center text-center gap-2">
              <Avatar name={user.name} src={user.avatar} size="xl" />
              <div className="font-display font-bold text-lg text-slate-900 mt-1">
                {user.name}
              </div>
              <div className="flex items-center justify-center gap-1">
                <span className="text-xs text-slate-500 tabular-nums">
                  {t.profilePage.userIdLabel}:{" "}
                  <span dir="ltr" className="ltr-isolate">
                    {user.id}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(user.id);
                      setIdCopied(true);
                      setTimeout(() => setIdCopied(false), 1600);
                    } catch {
                      // Ignore
                    }
                  }}
                  aria-label={s.copyUserIdAria}
                  className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#167BE0] hover:bg-blue-50 transition-colors"
                >
                  {idCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <div className="flex items-center justify-center gap-1.5" dir="ltr">
                <Phone className="w-3.5 h-3.5 text-[#167BE0]" />
                <span className="text-sm font-semibold text-[#1268C4] tabular-nums">
                  {showPhone
                    ? user.phone
                    : maskPhoneNumber(user.phone, user.countryCode)}
                </span>
                <button
                  type="button"
                  onClick={() => setShowPhone((prev) => !prev)}
                  aria-label={showPhone ? s.hidePhoneAria : s.showPhoneAria}
                  className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-[#167BE0] hover:bg-blue-50 transition-colors"
                >
                  {showPhone ? (
                    <Eye className="w-4 h-4" />
                  ) : (
                    <EyeOff className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/75 shadow-2xs overflow-hidden divide-y divide-slate-100">
              <button
                type="button"
                onClick={() => {
                  setNameDraft(user.name);
                  setSubPage("change_name");
                }}
                className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3.5">
                  <Pencil className="w-5 h-5 text-[#167BE0]" />
                  <span className="text-[15px] font-medium text-slate-900">
                    {t.profilePage.changeName}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setRawPhoneDraft("");
                  setSubPage("change_number");
                }}
                className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3.5">
                  <Phone className="w-5 h-5 text-[#167BE0]" />
                  <span className="text-[15px] font-medium text-slate-900">
                    {t.profilePage.changeNumber}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Profile Photo / Name / Number Edit Subpages */}
      {subPage === "change_photo" && (
        <form
          onSubmit={handleSavePhoto}
          className="flex-1 p-5 flex flex-col items-center gap-5 max-w-md mx-auto w-full"
        >
          <div className="relative pt-4">
            <Avatar name={user.name} src={avatarDraft} size="xl" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={t.profilePage.changePhoto}
              className="absolute -bottom-1 -end-1 w-9 h-9 rounded-full bg-[#167BE0] text-white flex items-center justify-center shadow-md ring-2 ring-white"
            >
              <Camera className="w-4 h-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handlePhotoFileChange}
              className="hidden"
            />
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[42px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-medium"
          >
            {t.profilePage.changePhoto}
          </button>

          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-60 text-white text-sm font-semibold"
          >
            {saving ? t.settings.saving : t.settings.saveChanges}
          </button>
        </form>
      )}

      {subPage === "change_name" && (
        <form
          onSubmit={handleSaveName}
          className="flex-1 p-5 space-y-4 max-w-md mx-auto w-full"
        >
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              {t.settings.displayName}
            </label>
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={60}
              autoFocus
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#167BE0]/20"
            />
          </div>
          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-60 text-white text-sm font-semibold"
          >
            {saving ? t.settings.saving : t.settings.saveChanges}
          </button>
        </form>
      )}

      {subPage === "change_number" && (
        <form
          onSubmit={handleSaveNumber}
          className="flex-1 p-5 space-y-4 max-w-md mx-auto w-full"
        >
          <div className="text-xs text-slate-500">
            {t.settings.phoneNumber}:{" "}
            <span className="font-semibold text-slate-800 tabular-nums" dir="ltr">
              {user.phone}
            </span>
          </div>

          <div className="flex gap-2" dir="ltr">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="min-h-[46px] px-3 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 flex items-center gap-1.5 shrink-0"
            >
              <span>{country.flag}</span>
              <span className="text-sm font-semibold text-slate-800 tabular-nums">
                {country.dialCode}
              </span>
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </button>
            <input
              type="tel"
              inputMode="tel"
              value={rawPhoneDraft}
              onChange={(e) => setRawPhoneDraft(e.target.value)}
              placeholder={country.example}
              autoFocus
              className="flex-1 min-w-0 h-11.5 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#167BE0]/20"
            />
          </div>

          {rawPhoneDraft.trim().length > 0 && (
            <div className="text-xs text-slate-500 space-y-0.5">
              {hadLeadingZero && (
                <p className="text-[#167BE0] font-medium">{t.leadingZeroNotice}</p>
              )}
              <p>
                {t.savedFormatLabel}:{" "}
                <span className="font-semibold text-slate-800 tabular-nums" dir="ltr">
                  {e164}
                </span>
              </p>
            </div>
          )}

          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-60 text-white text-sm font-semibold"
          >
            {saving ? t.settings.saving : t.settings.saveChanges}
          </button>

          <CountryPickerModal
            open={pickerOpen}
            selectedDialCode={country.dialCode}
            selectedIso={country.iso}
            title={t.countryLabel}
            searchPlaceholder={t.searchCountryPlaceholder}
            closeLabel={s.closeLabel}
            onSelect={(c) => setCountry(c)}
            onClose={() => setPickerOpen(false)}
          />
        </form>
      )}

      {/* 1. SETTINGS: App Language, Translation, Notifications & Ringtone, Chats, Storage, Weak Network */}
      {subPage === "settings" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-[#F5F7FB] p-3 pb-safe">
          <div className="max-w-2xl mx-auto space-y-2.5">
            {savedMsg && (
              <div className="px-3 py-1.5 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-semibold flex items-center gap-2 shadow-sm">
                <Check className="w-4 h-4 shrink-0" />
                <span>{savedMsg}</span>
              </div>
            )}
            {error && <p className="text-xs text-rose-600 px-1">{error}</p>}

            {/* 1A. App Language (Independent Floating Card) */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-2.5 space-y-1.5">
              <div className="flex items-center gap-2 text-[13px] font-bold text-slate-900">
                <Globe className="w-4 h-4 text-[#167BE0] shrink-0" />
                <span>{t.settings.interfaceLanguage}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {SUPPORTED_LANGUAGES.map((code) => {
                  const active = language === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={async () => {
                        onChangeLanguage(code);
                        onUserUpdated({ ...user, preferredLanguage: code });
                        const nextSaved = TRANSLATIONS[code].settings.savedSuccess;
                        setSavedMsg(nextSaved);
                        setTimeout(() => setSavedMsg(""), 1400);
                        try {
                          const updated = await authService.updateProfile(token, {
                            preferredLanguage: code,
                          });
                          onUserUpdated(updated);
                        } catch {
                          // Switched locally immediately
                        }
                      }}
                      className={`h-[40px] px-2.5 rounded-xl border text-start flex items-center justify-between gap-1.5 shadow-2xs transition-colors ${
                        active
                          ? "bg-blue-50/90 border-[#167BE0] text-[#167BE0]"
                          : "bg-slate-50/80 border-slate-200/80 text-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      <div className="min-w-0 leading-tight">
                        <div className="text-xs font-bold truncate">
                          {LANGUAGE_LABELS[code].native}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate mt-0.5">
                          {LANGUAGE_LABELS[code].english}
                        </div>
                      </div>
                      {active && <Check className="w-3.5 h-3.5 shrink-0 text-[#167BE0]" />}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 1B. My Translation Language (Independent Floating Card) */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-2.5 space-y-1.5">
              <div className="flex items-center gap-2 text-[13px] font-bold text-slate-900">
                <Languages className="w-4 h-4 text-[#167BE0] shrink-0" />
                <span>{s.myTranslationLang}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SUPPORTED_LANGUAGES.map((code) => {
                  const selectedTrLang = prefs.translationLanguage || language;
                  const active = selectedTrLang === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => void updatePref({ translationLanguage: code })}
                      className={`h-[30px] px-2 rounded-xl border text-xs font-semibold truncate transition-colors ${
                        active
                          ? "bg-[#167BE0] border-[#167BE0] text-white"
                          : "bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {LANGUAGE_LABELS[code].native}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 1C. Translation Voice (Independent Floating Card) */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-2.5 space-y-1.5">
              <div className="flex items-center gap-2 text-[13px] font-bold text-slate-900">
                <Volume2 className="w-4 h-4 text-[#167BE0] shrink-0" />
                <span>{s.translationVoice}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(["male", "female"] as const).map((gender) => {
                  const active = (prefs.translationVoiceGender || "female") === gender;
                  const label = gender === "male" ? s.voiceMale : s.voiceFemale;
                  return (
                    <button
                      key={gender}
                      type="button"
                      onClick={() => void updatePref({ translationVoiceGender: gender })}
                      className={`h-[30px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        active
                          ? "bg-[#167BE0] border-[#167BE0] text-white"
                          : "bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 1D. Auto-Translate Incoming (Independent Floating Card) */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-slate-900">
                  {s.autoTranslateIncoming}
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">
                  {s.autoTranslateDesc}
                </p>
              </div>
              <button
                type="button"
                dir="ltr"
                role="switch"
                aria-checked={Boolean(prefs.autoTranslateIncoming)}
                onClick={() =>
                  void updatePref({
                    autoTranslateIncoming: !prefs.autoTranslateIncoming,
                  })
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  prefs.autoTranslateIncoming ? "bg-[#167BE0]" : "bg-slate-300"
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    prefs.autoTranslateIncoming ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </section>

            {/* 2A. Call Settings Card (Call Sound, Call Ringtone, Call Vibration) */}
            {(() => {
              const callSoundOn = prefs.callSoundEnabled !== false;
              const callVibrationOn =
                prefs.callVibrationEnabled ?? prefs.vibrationEnabled !== false;
              return (
                <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 pb-0.5">
                    <div className="flex items-center gap-2 text-[13px] font-bold text-slate-900 min-w-0">
                      <Phone className="w-4 h-4 text-[#167BE0] shrink-0" />
                      <span className="truncate">{s.callsSection}</span>
                    </div>
                    {!callSoundOn && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold leading-none shrink-0">
                        <VolumeX className="w-3 h-3 shrink-0" />
                        <span>{s.silentBadge}</span>
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100">
                    {/* Call Sound */}
                    <div className="py-1.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        {callSoundOn ? (
                          <Volume2 className="w-4 h-4 text-[#167BE0] shrink-0" />
                        ) : (
                          <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span className="text-[13px] text-slate-800 font-medium truncate">
                          {s.callSound}
                        </span>
                      </div>
                      <button
                        type="button"
                        dir="ltr"
                        role="switch"
                        aria-checked={callSoundOn}
                        onClick={() =>
                          void updatePref({
                            callSoundEnabled: !callSoundOn,
                          })
                        }
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                          callSoundOn ? "bg-[#167BE0]" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                            callSoundOn ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Call Ringtone */}
                    <div
                      className={`w-full py-1.5 flex items-center justify-between gap-2 transition-opacity ${
                        callSoundOn ? "opacity-100" : "opacity-60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setToneUploadError("");
                          setRingtonePickerOpen(true);
                        }}
                        className="flex-1 min-w-0 min-h-[30px] flex items-center justify-between gap-2 text-start hover:opacity-85 transition-opacity"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Music className="w-4 h-4 text-[#167BE0] shrink-0" />
                          <span className="text-[13px] text-slate-800 font-medium truncate">
                            {s.callRingtone}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-xs font-semibold text-[#167BE0] min-w-0 max-w-[155px]">
                          <span className="truncate">
                            {(prefs.callRingtone || "sur_chime") === "custom"
                              ? prefs.customCallRingtoneName || customCallName || s.customSoundLabel
                              : s.ringtones[
                                  (prefs.callRingtone || "sur_chime") as Exclude<CallRingtoneId, "custom">
                                ] || s.ringtones.sur_chime}
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-label={
                          previewingRingtone === (prefs.callRingtone || "sur_chime")
                            ? s.stopRingtoneAria
                            : s.playRingtoneAria
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleRingtonePreview(prefs.callRingtone || "sur_chime");
                        }}
                        className={`h-[28px] w-[28px] rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          previewingRingtone === (prefs.callRingtone || "sur_chime")
                            ? "bg-[#167BE0] text-white"
                            : "bg-blue-50 hover:bg-blue-100 text-[#167BE0]"
                        }`}
                      >
                        {previewingRingtone === (prefs.callRingtone || "sur_chime") ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                      </button>
                    </div>

                    {/* Call Vibration */}
                    <div className="py-1.5 flex items-center justify-between gap-3">
                      <span className="text-[13px] text-slate-800 font-medium">
                        {s.callVibration}
                      </span>
                      <button
                        type="button"
                        dir="ltr"
                        role="switch"
                        aria-checked={callVibrationOn}
                        onClick={() => {
                          const next = !callVibrationOn;
                          if (next) triggerVibration(true, 45);
                          void updatePref({ callVibrationEnabled: next });
                        }}
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                          callVibrationOn ? "bg-[#167BE0]" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                            callVibrationOn ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* 2B. Notification Settings Card (Message Sound, Message Tone, Message Vibration) */}
            {(() => {
              const msgSoundOn = Boolean(prefs.soundEnabled);
              const activeMessageTone: MessageToneId =
                prefs.messageTone === "custom" ||
                MESSAGE_TONE_IDS.includes(
                  prefs.messageTone as Exclude<MessageToneId, "custom">
                )
                  ? (prefs.messageTone as MessageToneId)
                  : "sur_note";
              return (
                <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 pb-0.5">
                    <div className="flex items-center gap-2 text-[13px] font-bold text-slate-900 min-w-0">
                      <Bell className="w-4 h-4 text-[#167BE0] shrink-0" />
                      <span className="truncate">{s.notifications}</span>
                    </div>
                    {!msgSoundOn && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold leading-none shrink-0">
                        <VolumeX className="w-3 h-3 shrink-0" />
                        <span>{s.silentBadge}</span>
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100">
                    {/* Message Sound */}
                    <div className="py-1.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        {msgSoundOn ? (
                          <Volume2 className="w-4 h-4 text-[#167BE0] shrink-0" />
                        ) : (
                          <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span className="text-[13px] text-slate-800 font-medium truncate">
                          {s.messageSound}
                        </span>
                      </div>
                      <button
                        type="button"
                        dir="ltr"
                        role="switch"
                        aria-checked={msgSoundOn}
                        onClick={() => {
                          const next = !msgSoundOn;
                          if (next) playMessageSound(true, activeMessageTone);
                          void updatePref({ soundEnabled: next });
                        }}
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                          msgSoundOn ? "bg-[#167BE0]" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                            msgSoundOn ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Message Tone */}
                    <div
                      className={`w-full py-1.5 flex items-center justify-between gap-2 transition-opacity ${
                        msgSoundOn ? "opacity-100" : "opacity-60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setToneUploadError("");
                          setMessageTonePickerOpen(true);
                        }}
                        className="flex-1 min-w-0 min-h-[30px] flex items-center justify-between gap-2 text-start hover:opacity-85 transition-opacity"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Music className="w-4 h-4 text-[#167BE0] shrink-0" />
                          <span className="text-[13px] text-slate-800 font-medium truncate">
                            {s.messageTone}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-xs font-semibold text-[#167BE0] min-w-0 max-w-[155px]">
                          <span className="truncate">
                            {activeMessageTone === "custom"
                              ? prefs.customMessageToneName || customMessageName || s.customSoundLabel
                              : s.messageTones[
                                  activeMessageTone as Exclude<MessageToneId, "custom">
                                ] || s.messageTones.sur_note}
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-label={
                          previewingMessageTone === activeMessageTone
                            ? s.stopMessageToneAria
                            : s.playMessageToneAria
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleMessageTonePreview(activeMessageTone);
                        }}
                        className={`h-[28px] w-[28px] rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          previewingMessageTone === activeMessageTone
                            ? "bg-[#167BE0] text-white"
                            : "bg-blue-50 hover:bg-blue-100 text-[#167BE0]"
                        }`}
                      >
                        {previewingMessageTone === activeMessageTone ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                      </button>
                    </div>

                    {/* Message Vibration */}
                    <div className="py-1.5 flex items-center justify-between gap-3">
                      <span className="text-[13px] text-slate-800 font-medium">
                        {s.messageVibration}
                      </span>
                      <button
                        type="button"
                        dir="ltr"
                        role="switch"
                        aria-checked={prefs.vibrationEnabled}
                        onClick={() => {
                          const next = !prefs.vibrationEnabled;
                          if (next) triggerVibration(true, 45);
                          void updatePref({ vibrationEnabled: next });
                        }}
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                          prefs.vibrationEnabled ? "bg-[#167BE0]" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                            prefs.vibrationEnabled ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* 2C. Quiet Hours Card */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <Moon className="w-4 h-4 text-[#167BE0] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[13px] text-slate-800 font-semibold">
                        {s.quietHours}
                      </span>
                      {isQuietHoursActive(prefs) && (
                        <span className="px-1.5 py-0.5 leading-none rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                          {s.quietHoursActiveNow}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      {s.quietHoursDesc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  dir="ltr"
                  role="switch"
                  aria-checked={Boolean(prefs.quietHoursEnabled)}
                  onClick={() =>
                    void updatePref({
                      quietHoursEnabled: !prefs.quietHoursEnabled,
                      quietHoursStart: prefs.quietHoursStart || "22:00",
                      quietHoursEnd: prefs.quietHoursEnd || "07:00",
                    })
                  }
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    prefs.quietHoursEnabled ? "bg-[#167BE0]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      prefs.quietHoursEnabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {prefs.quietHoursEnabled && (
                <div className="grid grid-cols-2 gap-2 ps-6">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {s.quietHoursFrom}
                    </span>
                    <input
                      type="time"
                      dir="ltr"
                      value={prefs.quietHoursStart || "22:00"}
                      onChange={(e) =>
                        void updatePref({ quietHoursStart: e.target.value || "22:00" })
                      }
                      className="w-full h-8 px-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 tabular-nums ltr-isolate focus:bg-white focus:outline-none focus:border-[#167BE0]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {s.quietHoursTo}
                    </span>
                    <input
                      type="time"
                      dir="ltr"
                      value={prefs.quietHoursEnd || "07:00"}
                      onChange={(e) =>
                        void updatePref({ quietHoursEnd: e.target.value || "07:00" })
                      }
                      className="w-full h-8 px-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 tabular-nums ltr-isolate focus:bg-white focus:outline-none focus:border-[#167BE0]"
                    />
                  </label>
                </div>
              )}
            </section>

            {/* 3. Chats (6 Eye-Comfortable Backgrounds & Live Font Size) */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-2.5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <MessageSquare className="w-4 h-4 text-[#167BE0] shrink-0" />
                <span>{s.chats}</span>
              </div>

              <input
                ref={wallpaperInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  void handlePickCustomWallpaper(file);
                }}
              />

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-500">{s.chatBackground}</div>

                {(() => {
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
                  const previewWallpaper = getWallpaperDisplayStyle(
                    prefs.chatBackground,
                    customWallpaperUrl
                  );

                  return (
                    <>
                      {/* 1. Soft / Pastel Colors (4) */}
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500">
                          {s.wallpaperSoftGroup}
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {SOFT_WALLPAPERS.map((bg) => {
                            const active = prefs.chatBackground === bg.id;
                            return (
                              <button
                                key={bg.id}
                                type="button"
                                onClick={() => applyGlobalWallpaperFromSettings(bg.id)}
                                className={`p-1 rounded-xl border text-center space-y-1 shadow-2xs transition-colors ${
                                  active
                                    ? "border-[#167BE0] ring-2 ring-[#167BE0]/20 bg-blue-50/30"
                                    : "border-slate-200/80 hover:bg-slate-50"
                                }`}
                              >
                                <div
                                  className="w-full h-8 rounded-lg border border-slate-200/80 flex items-center justify-center"
                                  style={{ backgroundColor: bg.color }}
                                >
                                  {active && <Check className="w-3.5 h-3.5 text-[#167BE0]" />}
                                </div>
                                <div className="text-[10px] font-medium text-slate-700 leading-tight truncate">
                                  {bgLabelMap[bg.id] || bg.id}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 2. Clear Solid Colors (4) */}
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500">
                          {s.wallpaperSolidGroup}
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {SOLID_WALLPAPERS.map((bg) => {
                            const active = prefs.chatBackground === bg.id;
                            return (
                              <button
                                key={bg.id}
                                type="button"
                                onClick={() => applyGlobalWallpaperFromSettings(bg.id)}
                                className={`p-1 rounded-xl border text-center space-y-1 shadow-2xs transition-colors ${
                                  active
                                    ? "border-[#167BE0] ring-2 ring-[#167BE0]/20 bg-blue-50/30"
                                    : "border-slate-200/80 hover:bg-slate-50"
                                }`}
                              >
                                <div
                                  className="w-full h-8 rounded-lg border border-slate-200/50 flex items-center justify-center"
                                  style={{ backgroundColor: bg.color }}
                                >
                                  {active && <Check className="w-3.5 h-3.5 text-white" />}
                                </div>
                                <div className="text-[10px] font-medium text-slate-700 leading-tight truncate">
                                  {bgLabelMap[bg.id] || bg.id}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 3. Floral Backgrounds (4) */}
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500">
                          {s.wallpaperFloralGroup}
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {FLORAL_WALLPAPERS.map((bg) => {
                            const active = prefs.chatBackground === bg.id;
                            return (
                              <button
                                key={bg.id}
                                type="button"
                                onClick={() => applyGlobalWallpaperFromSettings(bg.id)}
                                className={`p-1 rounded-xl border text-center space-y-1 shadow-2xs transition-colors ${
                                  active
                                    ? "border-[#167BE0] ring-2 ring-[#167BE0]/20 bg-blue-50/30"
                                    : "border-slate-200/80 hover:bg-slate-50"
                                }`}
                              >
                                <div
                                  className="w-full h-8 rounded-lg border border-slate-200/80 bg-cover bg-center flex items-center justify-center"
                                  style={{
                                    backgroundColor: bg.color,
                                    backgroundImage: bg.imageUrl ? `url("${bg.imageUrl}")` : undefined,
                                  }}
                                >
                                  {active && (
                                    <span className="w-4 h-4 rounded-full bg-[#167BE0] text-white flex items-center justify-center shadow-xs">
                                      <Check className="w-2.5 h-2.5" />
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] font-medium text-slate-700 leading-tight truncate">
                                  {bgLabelMap[bg.id] || bg.id}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 4. Choose Custom Photo from Phone Gallery */}
                      <div className="pt-0.5 space-y-1.5">
                        {customWallpaperUrl ? (
                          <div
                            className={`p-1.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                              prefs.chatBackground === "custom"
                                ? "border-[#167BE0] bg-blue-50/40"
                                : "border-slate-200/80 bg-slate-50/70"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                applyGlobalWallpaperFromSettings(
                                  "custom",
                                  customWallpaperName ||
                                    prefs.customWallpaperName ||
                                    s.customWallpaperLabel
                                )
                              }
                              className="flex-1 min-w-0 flex items-center gap-2.5 text-start"
                            >
                              <img
                                src={customWallpaperUrl}
                                alt={s.customWallpaperLabel}
                                className="w-9 h-9 rounded-lg object-cover border border-slate-200/80 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                                  <span className="truncate">{s.customWallpaperLabel}</span>
                                  {prefs.chatBackground === "custom" && (
                                    <Check className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                                  )}
                                </div>
                                <div className="text-[10.5px] text-slate-500 truncate">
                                  {prefs.customWallpaperName ||
                                    customWallpaperName ||
                                    s.customWallpaperLabel}
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => wallpaperInputRef.current?.click()}
                              className="h-[30px] px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[#167BE0] text-[11px] font-semibold shrink-0 transition-colors"
                            >
                              {s.changeWallpaperFromGallery}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => wallpaperInputRef.current?.click()}
                            className="w-full h-[34px] px-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-[#167BE0] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                          >
                            <ImageIcon className="w-4 h-4 shrink-0" />
                            <span>{s.chooseWallpaperFromGallery}</span>
                          </button>
                        )}
                        {wallpaperError && (
                          <p className="text-[11px] text-rose-600 px-1">{wallpaperError}</p>
                        )}
                      </div>

                      <div className="space-y-1.5 border-t border-slate-100 pt-2">
                        <div className="text-xs font-semibold text-slate-500">{s.fontSize}</div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: "small", label: s.fontSmall },
                              { id: "medium", label: s.fontMedium },
                              { id: "large", label: s.fontLarge },
                            ] as Array<{ id: ChatFontSize; label: string }>
                          ).map((fs) => {
                            const active = prefs.chatFontSize === fs.id;
                            return (
                              <button
                                key={fs.id}
                                type="button"
                                onClick={() => void updatePref({ chatFontSize: fs.id })}
                                className={`h-[32px] rounded-xl border text-xs font-semibold transition-colors ${
                                  active
                                    ? "bg-[#167BE0] border-[#167BE0] text-white"
                                    : "bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100"
                                }`}
                              >
                                {fs.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Live compact sample reflecting selected chat wallpaper & font size */}
                        <div
                          className={`relative rounded-xl border border-slate-200/75 px-3 py-2 text-slate-800 overflow-hidden ${previewWallpaper.extraClass}`}
                          style={previewWallpaper.style}
                        >
                          {previewWallpaper.hasCustomPhoto && (
                            <div
                              className="pointer-events-none absolute inset-0 bg-slate-950/15"
                              aria-hidden="true"
                            />
                          )}
                          <p
                            className={`relative z-10 bg-white/95 inline-block px-2.5 py-1 rounded-xl border border-slate-200/70 leading-snug shadow-2xs ${
                              prefs.chatFontSize === "small"
                                ? "text-[13.5px]"
                                : prefs.chatFontSize === "large"
                                ? "text-[17px]"
                                : "text-[15px]"
                            }`}
                          >
                            {s.fontPreviewSample}
                          </p>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            </section>

            {/* 4. Storage (2-Tap Clear Cache + Optional Auto-Clear Cache) */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <HardDrive className="w-4 h-4 text-[#167BE0] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">{s.storage}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {s.storageUsed}: {formatCacheSize(realCacheBytes)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={clearingCache}
                  onClick={async () => {
                    if (!clearCacheArmed) {
                      setClearCacheArmed(true);
                      if (clearCacheArmTimerRef.current) {
                        clearTimeout(clearCacheArmTimerRef.current);
                      }
                      clearCacheArmTimerRef.current = setTimeout(() => {
                        setClearCacheArmed(false);
                        clearCacheArmTimerRef.current = null;
                      }, 3200);
                      return;
                    }
                    if (clearCacheArmTimerRef.current) {
                      clearTimeout(clearCacheArmTimerRef.current);
                      clearCacheArmTimerRef.current = null;
                    }
                    setClearCacheArmed(false);
                    const hadCache = (realCacheBytes ?? 0) > 0;
                    setClearingCache(true);
                    try {
                      const remaining = await clearSurCache();
                      await onClearStorageCache();
                      setRealCacheBytes(remaining);
                      setSavedMsg(hadCache ? s.cacheCleared : s.storageAlreadyClean);
                      setTimeout(() => setSavedMsg(""), 1800);
                    } finally {
                      setClearingCache(false);
                    }
                  }}
                  className={`h-[32px] px-3 rounded-xl text-xs font-bold shrink-0 disabled:opacity-50 transition-colors ${
                    clearCacheArmed
                      ? "bg-amber-500 hover:bg-amber-600 text-white"
                      : "bg-blue-50 hover:bg-blue-100 active:bg-blue-200/70 text-[#167BE0]"
                  }`}
                >
                  {clearCacheArmed ? s.tapAgainClear : s.clearCache}
                </button>
              </div>

              <div className="border-t border-slate-100 pt-2 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-800">
                    {s.autoClearCache}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                    {s.autoClearCacheDesc}
                  </p>
                </div>
                <button
                  type="button"
                  dir="ltr"
                  role="switch"
                  aria-checked={Boolean(prefs.autoClearCache)}
                  onClick={() =>
                    void updatePref({ autoClearCache: !prefs.autoClearCache })
                  }
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    prefs.autoClearCache ? "bg-[#167BE0]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      prefs.autoClearCache ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </section>

            {/* 5. Weak Network Mode & Auto-Download Media */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-2.5 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Wifi className="w-4 h-4 text-[#167BE0] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">
                      {s.weakNetworkMode}
                    </div>
                    <p className="text-xs text-slate-500 leading-snug mt-0.5">
                      {s.weakNetworkDesc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  dir="ltr"
                  role="switch"
                  aria-checked={prefs.weakNetworkMode}
                  onClick={() =>
                    void updatePref({ weakNetworkMode: !prefs.weakNetworkMode })
                  }
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    prefs.weakNetworkMode ? "bg-[#167BE0]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      prefs.weakNetworkMode ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <div className="border-t border-slate-100 pt-2 space-y-1.5">
                <div className="text-xs font-semibold text-slate-500">
                  {s.autoDownloadMedia}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "wifi", label: s.autoDownloadWifi },
                      { id: "mobile", label: s.autoDownloadMobile },
                      { id: "never", label: s.autoDownloadNever },
                    ] as Array<{ id: AutoDownloadMode; label: string }>
                  ).map((opt) => {
                    const active = (prefs.autoDownloadMedia || "wifi") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void updatePref({ autoDownloadMedia: opt.id })}
                        className={`h-[32px] px-2 rounded-xl border text-xs font-semibold truncate transition-colors ${
                          active
                            ? "bg-[#167BE0] border-[#167BE0] text-white"
                            : "bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <div className="pt-1 pb-2 text-center select-none">
              <button
                type="button"
                onClick={async () => {
                  const next = !routeDiagOpen;
                  setRouteDiagOpen(next);
                  if (!next) return;
                  let audioInfo = getLastAudioRouteDiagnostic();
                  let pushInfo = getLastPushTimingDiagnosticSummary();
                  let camInfo = getLastCameraDiagnostic();
                  let callTimingInfo = getLastCallTimingDiagnosticSummary();
                  try {
                    const cap = (
                      window as unknown as {
                        Capacitor?: {
                          Plugins?: {
                            SurBack?: {
                              getCallEngineState?: () => Promise<{
                                route?: string;
                                requestedRoute?: string;
                                actualDevice?: string;
                                routeDiag?: string;
                                pushTimingDiag?: string;
                                cameraDiag?: string;
                                callTimingDiag?: string;
                              }>;
                            };
                          };
                        };
                      }
                    ).Capacitor;
                    const res = await cap?.Plugins?.SurBack?.getCallEngineState?.();
                    if (res?.routeDiag) {
                      audioInfo = res.routeDiag;
                    } else if (res?.requestedRoute || res?.actualDevice) {
                      audioInfo = `req=${res.requestedRoute || res.route || "earpiece"} -> actual=${res.actualDevice || res.route || "none"}`;
                    }
                    if (res?.pushTimingDiag) {
                      pushInfo = pushInfo
                        ? `${pushInfo}\nnative: ${res.pushTimingDiag}`
                        : res.pushTimingDiag;
                    }
                    if (res?.cameraDiag) {
                      camInfo = res.cameraDiag;
                    }
                    if (res?.callTimingDiag) {
                      callTimingInfo = callTimingInfo
                        ? `${callTimingInfo}\nnative: ${res.callTimingDiag}`
                        : res.callTimingDiag;
                    }
                  } catch {
                    // Fallback to stored local diagnostics
                  }
                  const lastCrash = await getPendingCrashReport().catch(() => null);
                  const crashInfo = lastCrash
                    ? `${lastCrash.source} (${lastCrash.build}): ${lastCrash.summary}${lastCrash.details ? ` | ${lastCrash.details.replace(/\s+/g, " ").slice(0, 180)}` : ""}`
                    : "";
                  const lines = [
                    audioInfo ? `Audio: ${audioInfo}` : "",
                    pushInfo ? `Push: ${pushInfo}` : "",
                    callTimingInfo ? `CallTiming: ${callTimingInfo}` : "",
                    camInfo ? `Camera: ${camInfo}` : "",
                    crashInfo ? `LastCrash: ${crashInfo}` : "",
                  ].filter(Boolean);
                  setRouteDiagText(
                    lines.length > 0 ? lines.join("\n") : "No call diagnostics recorded yet"
                  );
                }}
                className="text-[11px] text-slate-400 tabular-nums"
              >
                Build {SUR_BUILD_NUMBER} · {SUR_BUILD_DATE}
              </button>
              {routeDiagOpen && routeDiagText && (
                <p className="mt-1 text-[10px] text-slate-400 break-words whitespace-pre-line px-3">
                  {routeDiagText}
                </p>
              )}
            </div>
          </div>

          {/* Call Ringtone Picker Bottom Sheet / Modal (5 Built-in + Phone Audio) */}
          {ringtonePickerOpen && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => {
                stopRingtonePreview();
                setToneUploadError("");
                setRingtonePickerOpen(false);
              }}
            >
              <div
                className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-xl overflow-hidden pb-safe"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {s.ringtonePickerTitle}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {s.ringtoneTapHint}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={s.closeLabel}
                    onClick={() => {
                      stopRingtonePreview();
                      setToneUploadError("");
                      setRingtonePickerOpen(false);
                    }}
                    className="min-h-[38px] min-w-[38px] rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="max-h-[70vh] overflow-y-auto p-2 space-y-1">
                  {RINGTONE_IDS.map((rid) => {
                    const selected = (prefs.callRingtone || "sur_chime") === rid;
                    const playing = previewingRingtone === rid;
                    return (
                      <div
                        key={rid}
                        className={`w-full min-h-[46px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors ${
                          selected
                            ? "bg-blue-50/90 text-[#167BE0]"
                            : "text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void updatePref({ callRingtone: rid })}
                          className="flex-1 min-w-0 flex items-center gap-2.5 py-1 text-start"
                        >
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                              selected
                                ? "bg-[#167BE0] text-white"
                                : "border border-slate-300 bg-white"
                            }`}
                          >
                            {selected && <Check className="w-3 h-3 stroke-[2.75]" />}
                          </span>
                          <span className="text-sm font-semibold truncate">
                            {s.ringtones[rid]}
                          </span>
                          {rid === "sur_chime" && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                              {s.defaultBadge}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          aria-label={`${playing ? s.stopRingtoneAria : s.playRingtoneAria}: ${s.ringtones[rid]}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleRingtonePreview(rid);
                          }}
                          className={`min-h-[34px] min-w-[34px] px-2.5 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            playing
                              ? "bg-[#167BE0] text-white"
                              : "bg-slate-100 hover:bg-blue-100 text-[#167BE0]"
                          }`}
                        >
                          {playing ? (
                            <Square className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                        </button>
                      </div>
                    );
                  })}

                  {/* Saved Custom Phone Ringtone + Upload/Change Option */}
                  <div className="pt-1.5 mt-1 border-t border-slate-100 space-y-1.5">
                    {(customCallName || prefs.customCallRingtoneName || prefs.callRingtone === "custom") && (
                      <div
                        className={`w-full min-h-[46px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors ${
                          prefs.callRingtone === "custom"
                            ? "bg-blue-50/90 text-[#167BE0]"
                            : "text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void updatePref({
                              callRingtone: "custom",
                              customCallRingtoneName:
                                customCallName || prefs.customCallRingtoneName || s.customSoundLabel,
                            })
                          }
                          className="flex-1 min-w-0 flex items-center gap-2.5 py-1 text-start"
                        >
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                              prefs.callRingtone === "custom"
                                ? "bg-[#167BE0] text-white"
                                : "border border-slate-300 bg-white"
                            }`}
                          >
                            {prefs.callRingtone === "custom" && (
                              <Check className="w-3 h-3 stroke-[2.75]" />
                            )}
                          </span>
                          <Music className="w-4 h-4 text-[#167BE0] shrink-0" />
                          <span className="text-sm font-semibold truncate">
                            {customCallName || prefs.customCallRingtoneName || s.customSoundLabel}
                          </span>
                        </button>

                        <button
                          type="button"
                          aria-label={
                            previewingRingtone === "custom" ? s.stopCustomToneAria : s.playCustomToneAria
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleRingtonePreview("custom");
                          }}
                          className={`min-h-[34px] min-w-[34px] px-2.5 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            previewingRingtone === "custom"
                              ? "bg-[#167BE0] text-white"
                              : "bg-slate-100 hover:bg-blue-100 text-[#167BE0]"
                          }`}
                        >
                          {previewingRingtone === "custom" ? (
                            <Square className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                        </button>
                      </div>
                    )}

                    <input
                      ref={callToneInputRef}
                      type="file"
                      accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        void handlePickCustomTone("call", file);
                      }}
                    />

                    <button
                      type="button"
                      onClick={() => callToneInputRef.current?.click()}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 hover:bg-blue-50 text-[#167BE0] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>
                        {customCallName || prefs.customCallRingtoneName
                          ? s.changeFromPhone
                          : s.chooseFromPhone}
                      </span>
                    </button>

                    {toneUploadError && (
                      <p className="text-[11px] text-rose-600 font-medium px-2">
                        {toneUploadError}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Message Tone Picker Bottom Sheet / Modal (4 Built-in + Phone Audio) */}
          {messageTonePickerOpen && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => {
                stopMessageTonePreview();
                setToneUploadError("");
                setMessageTonePickerOpen(false);
              }}
            >
              <div
                className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-xl overflow-hidden pb-safe"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {s.messageTonePickerTitle}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {s.messageToneTapHint}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={s.closeLabel}
                    onClick={() => {
                      stopMessageTonePreview();
                      setToneUploadError("");
                      setMessageTonePickerOpen(false);
                    }}
                    className="min-h-[38px] min-w-[38px] rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="max-h-[70vh] overflow-y-auto p-2 space-y-1">
                  {MESSAGE_TONE_IDS.map((tid) => {
                    const activeMessageTone: MessageToneId =
                      prefs.messageTone === "custom" ||
                      MESSAGE_TONE_IDS.includes(
                        prefs.messageTone as Exclude<MessageToneId, "custom">
                      )
                        ? (prefs.messageTone as MessageToneId)
                        : "sur_note";
                    const selected = activeMessageTone === tid;
                    const playing = previewingMessageTone === tid;
                    return (
                      <div
                        key={tid}
                        className={`w-full min-h-[46px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors ${
                          selected
                            ? "bg-blue-50/90 text-[#167BE0]"
                            : "text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void updatePref({ messageTone: tid })}
                          className="flex-1 min-w-0 flex items-center gap-2.5 py-1 text-start"
                        >
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                              selected
                                ? "bg-[#167BE0] text-white"
                                : "border border-slate-300 bg-white"
                            }`}
                          >
                            {selected && <Check className="w-3 h-3 stroke-[2.75]" />}
                          </span>
                          <span className="text-sm font-semibold truncate">
                            {s.messageTones[tid]}
                          </span>
                          {tid === "sur_note" && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                              {s.defaultBadge}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          aria-label={`${playing ? s.stopMessageToneAria : s.playMessageToneAria}: ${s.messageTones[tid]}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleMessageTonePreview(tid);
                          }}
                          className={`min-h-[34px] min-w-[34px] px-2.5 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            playing
                              ? "bg-[#167BE0] text-white"
                              : "bg-slate-100 hover:bg-blue-100 text-[#167BE0]"
                          }`}
                        >
                          {playing ? (
                            <Square className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                        </button>
                      </div>
                    );
                  })}

                  {/* Saved Custom Phone Message Tone + Upload/Change Option */}
                  <div className="pt-1.5 mt-1 border-t border-slate-100 space-y-1.5">
                    {(customMessageName ||
                      prefs.customMessageToneName ||
                      prefs.messageTone === "custom") && (
                      <div
                        className={`w-full min-h-[46px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors ${
                          prefs.messageTone === "custom"
                            ? "bg-blue-50/90 text-[#167BE0]"
                            : "text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            void updatePref({
                              messageTone: "custom",
                              customMessageToneName:
                                customMessageName ||
                                prefs.customMessageToneName ||
                                s.customSoundLabel,
                            })
                          }
                          className="flex-1 min-w-0 flex items-center gap-2.5 py-1 text-start"
                        >
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                              prefs.messageTone === "custom"
                                ? "bg-[#167BE0] text-white"
                                : "border border-slate-300 bg-white"
                            }`}
                          >
                            {prefs.messageTone === "custom" && (
                              <Check className="w-3 h-3 stroke-[2.75]" />
                            )}
                          </span>
                          <Volume2 className="w-4 h-4 text-[#167BE0] shrink-0" />
                          <span className="text-sm font-semibold truncate">
                            {customMessageName ||
                              prefs.customMessageToneName ||
                              s.customSoundLabel}
                          </span>
                        </button>

                        <button
                          type="button"
                          aria-label={
                            previewingMessageTone === "custom"
                              ? s.stopCustomMessageToneAria
                              : s.playCustomMessageToneAria
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleMessageTonePreview("custom");
                          }}
                          className={`min-h-[34px] min-w-[34px] px-2.5 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            previewingMessageTone === "custom"
                              ? "bg-[#167BE0] text-white"
                              : "bg-slate-100 hover:bg-blue-100 text-[#167BE0]"
                          }`}
                        >
                          {previewingMessageTone === "custom" ? (
                            <Square className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                        </button>
                      </div>
                    )}

                    <input
                      ref={messageToneInputRef}
                      type="file"
                      accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        void handlePickCustomTone("message", file);
                      }}
                    />

                    <button
                      type="button"
                      onClick={() => messageToneInputRef.current?.click()}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/40 hover:bg-blue-50 text-[#167BE0] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>
                        {customMessageName || prefs.customMessageToneName
                          ? s.changeFromPhone
                          : s.chooseFromPhone}
                      </span>
                    </button>

                    {toneUploadError && (
                      <p className="text-[11px] text-rose-600 font-medium px-2">
                        {toneUploadError}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. SECURITY & PRIVACY */}
      {subPage === "security" && (() => {
        const now = Date.now();
        const currentId = getDeviceSessionId();
        const revoked = new Set(prefs.revokedSessionIds || []);
        const fallbackCurrent = {
          ...getCurrentDeviceInfo(),
          createdAt: user.createdAt,
          lastActiveAt: now,
        };
        const rawList =
          prefs.activeSessions && prefs.activeSessions.length > 0
            ? prefs.activeSessions
            : [fallbackCurrent];
        const dedupedIds = new Set<string>();
        for (const item of rawList) {
          if (!item || !item.id) continue;
          if (revoked.has(item.id) || item.isRevoked || item.status === "logged_out") {
            continue;
          }
          dedupedIds.add(item.id);
        }
        dedupedIds.add(currentId);
        const totalActiveCount = dedupedIds.size;

        return (
          <div className="flex-1 overflow-y-auto sur-scroll bg-[#F7F9FC] p-3 pb-safe">
            <div className="max-w-lg mx-auto space-y-2.5">
              {savedMsg && (
                <div className="px-3 py-1.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-1.5 shadow-sm">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{savedMsg}</span>
                </div>
              )}
              {error && <p className="text-xs text-rose-600 px-1">{error}</p>}

              {/* Blocked Users (Single-line clickable card) */}
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setSavedMsg("");
                  setSubPage("blocked_users");
                }}
                className="w-full min-h-[46px] bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-slate-50 transition-colors text-start"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserX className="w-4 h-4 text-[#167BE0] shrink-0" />
                  <span className="text-[13px] font-bold text-slate-900 truncate">
                    {s.blockedUsers} ({blockedUsers.length})
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
              </button>

              {/* Last Seen (Independent Floating Card) */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 space-y-1.5">
                <div className="text-[13px] font-bold text-slate-900">{s.lastSeen}</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "everyone", label: s.everyone },
                      { id: "contacts", label: s.contactsOnly },
                      { id: "nobody", label: s.nobody },
                    ] as Array<{ id: PrivacyAudience; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void updatePref({ lastSeenVisibility: opt.id })}
                      className={`h-[30px] px-1 sm:px-2 rounded-xl border text-[10.5px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
                        prefs.lastSeenVisibility === opt.id
                          ? "bg-[#167BE0] border-[#167BE0] text-white"
                          : "bg-slate-50 border-slate-200/80 text-slate-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* Profile Photo (Independent Floating Card) */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 space-y-1.5">
                <div className="text-[13px] font-bold text-slate-900">{s.profilePhoto}</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "everyone", label: s.everyone },
                      { id: "contacts", label: s.contactsOnly },
                      { id: "nobody", label: s.nobody },
                    ] as Array<{ id: PrivacyAudience; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void updatePref({ profilePhotoVisibility: opt.id })}
                      className={`h-[30px] px-1 sm:px-2 rounded-xl border text-[10.5px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
                        prefs.profilePhotoVisibility === opt.id
                          ? "bg-[#167BE0] border-[#167BE0] text-white"
                          : "bg-slate-50 border-slate-200/80 text-slate-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* Who Can Call Me (Independent Floating Card) */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 space-y-1.5">
                <div className="text-[13px] font-bold text-slate-900">{s.whoCanCallMe}</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "everyone", label: s.everyone },
                      { id: "contacts", label: s.contactsOnly },
                      { id: "nobody", label: s.nobody },
                    ] as Array<{ id: PrivacyAudience; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void updatePref({ whoCanCallMe: opt.id })}
                      className={`h-[30px] px-1 sm:px-2 rounded-xl border text-[10.5px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
                        (prefs.whoCanCallMe || "everyone") === opt.id
                          ? "bg-[#167BE0] border-[#167BE0] text-white"
                          : "bg-slate-50 border-slate-200/80 text-slate-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* Read Receipts (Independent Floating Card) */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-slate-900">
                    {s.readReceipts}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                    {s.readReceiptsDesc}
                  </p>
                </div>
                <button
                  type="button"
                  dir="ltr"
                  role="switch"
                  aria-checked={prefs.readReceiptsEnabled !== false}
                  onClick={() =>
                    void updatePref({
                      readReceiptsEnabled: prefs.readReceiptsEnabled === false,
                    })
                  }
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    prefs.readReceiptsEnabled !== false ? "bg-[#167BE0]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      prefs.readReceiptsEnabled !== false ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </section>

              {/* App Lock (PIN / 3x3 Pattern) */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Lock className="w-4 h-4 text-[#167BE0] shrink-0" />
                    <span className="text-[13px] font-bold text-slate-900 truncate">
                      {s.appLock}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
                        prefs.appLockEnabled
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {prefs.appLockEnabled ? s.onBadge : s.offBadge}
                    </span>
                    <button
                      type="button"
                      dir="ltr"
                      role="switch"
                      aria-checked={Boolean(prefs.appLockEnabled)}
                      onClick={() => {
                        setAppLockError("");
                        if (prefs.appLockEnabled) {
                          clearLocalAppLock(user.id);
                          setAppLockSetupOpen(false);
                          void updatePref({ appLockEnabled: false });
                        } else {
                          setAppLockMethodDraft(prefs.appLockMethod || "pin");
                          setAppLockPinDraft("");
                          setAppLockPatternDraft([]);
                          setAppLockSetupOpen(true);
                        }
                      }}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                        prefs.appLockEnabled ? "bg-[#167BE0]" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          prefs.appLockEnabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">{s.appLockDesc}</p>

                {(appLockSetupOpen || prefs.appLockEnabled) && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["pin", "pattern"] as AppLockMethod[]).map((methodOpt) => {
                        const active = appLockMethodDraft === methodOpt;
                        return (
                          <button
                            key={methodOpt}
                            type="button"
                            onClick={() => {
                              setAppLockError("");
                              setAppLockMethodDraft(methodOpt);
                              setAppLockSetupOpen(true);
                            }}
                            className={`h-[32px] px-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                              active
                                ? "bg-[#167BE0] border-[#167BE0] text-white"
                                : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            {methodOpt === "pin" ? s.lockMethodPin : s.lockMethodPattern}
                          </button>
                        );
                      })}
                    </div>

                    {appLockMethodDraft === "pin" ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          dir="ltr"
                          inputMode="numeric"
                          maxLength={6}
                          value={appLockPinDraft}
                          onChange={(e) => {
                            setAppLockError("");
                            setAppLockPinDraft(e.target.value.replace(/\D/g, "").slice(0, 6));
                          }}
                          placeholder={s.setPinPlaceholder}
                          className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums ltr-isolate focus:bg-white focus:outline-none focus:border-[#167BE0]"
                        />
                        <button
                          type="button"
                          disabled={!isValidAppLockPin(appLockPinDraft) || savingAppLock}
                          onClick={async () => {
                            if (!isValidAppLockPin(appLockPinDraft)) return;
                            setSavingAppLock(true);
                            setAppLockError("");
                            try {
                              const digest = await hashAppLockSecret(
                                user.id,
                                appLockPinDraft.trim()
                              );
                              saveLocalAppLock(user.id, {
                                enabled: true,
                                method: "pin",
                                digest,
                              });
                              await updatePref({
                                appLockEnabled: true,
                                appLockMethod: "pin",
                                appLockDigest: digest,
                              });
                              setAppLockPinDraft("");
                              setAppLockSetupOpen(false);
                            } finally {
                              setSavingAppLock(false);
                            }
                          }}
                          className={`h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center shrink-0 transition-colors ${
                            isValidAppLockPin(appLockPinDraft)
                              ? "bg-[#167BE0] hover:bg-[#1268C4] text-white"
                              : "bg-slate-200 text-slate-400 cursor-not-allowed"
                          }`}
                        >
                          {s.saveAppLockPin}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <PatternLockGrid
                          compact
                          nodes={appLockPatternDraft}
                          onNodesChange={(nodes) => {
                            setAppLockError("");
                            setAppLockPatternDraft(nodes);
                          }}
                        />
                        <p className="text-[11px] text-slate-500 text-center">
                          {s.drawPatternPrompt}
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAppLockError("");
                              setAppLockPatternDraft([]);
                            }}
                            className="h-[32px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                          >
                            {s.clearPattern}
                          </button>
                          <button
                            type="button"
                            disabled={!isValidPattern(appLockPatternDraft) || savingAppLock}
                            onClick={async () => {
                              if (!isValidPattern(appLockPatternDraft)) {
                                setAppLockError(s.patternTooShort);
                                return;
                              }
                              setSavingAppLock(true);
                              setAppLockError("");
                              try {
                                const seq = normalizePatternSequence(appLockPatternDraft);
                                const digest = await hashAppLockSecret(user.id, seq);
                                saveLocalAppLock(user.id, {
                                  enabled: true,
                                  method: "pattern",
                                  digest,
                                });
                                await updatePref({
                                  appLockEnabled: true,
                                  appLockMethod: "pattern",
                                  appLockDigest: digest,
                                });
                                setAppLockPatternDraft([]);
                                setAppLockSetupOpen(false);
                              } finally {
                                setSavingAppLock(false);
                              }
                            }}
                            className={`h-[32px] rounded-xl text-xs font-semibold transition-colors ${
                              isValidPattern(appLockPatternDraft)
                                ? "bg-[#167BE0] hover:bg-[#1268C4] text-white"
                                : "bg-slate-200 text-slate-400 cursor-not-allowed"
                            }`}
                          >
                            {s.savePattern}
                          </button>
                        </div>
                      </div>
                    )}

                    {appLockError && (
                      <p className="text-xs text-rose-600">{appLockError}</p>
                    )}
                  </div>
                )}
              </section>

              {/* Two-Step Verification (Highlighted Save + Verified Change/Off) */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[13px] font-bold text-slate-900 min-w-0">
                    <KeyRound className="w-4 h-4 text-[#167BE0] shrink-0" />
                    <span className="truncate">{s.twoStep}</span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none shrink-0 ${
                      prefs.twoStepEnabled
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {prefs.twoStepEnabled ? s.onBadge : s.offBadge}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">{s.twoStepDesc}</p>

                {!prefs.twoStepEnabled ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setError("");
                      try {
                        const updated = await authService.updateSecurityPin(
                          token,
                          true,
                          pinDraft.trim()
                        );
                        onUserUpdated(updated);
                        setPinDraft("");
                        setSavedMsg(t.settings.savedSuccess);
                        setTimeout(() => setSavedMsg(""), 1600);
                      } catch (err: unknown) {
                        setError(err instanceof Error ? err.message : t.errors.generic);
                      }
                    }}
                    className="space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        ref={pinInputRef}
                        type="password"
                        dir="ltr"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinDraft}
                        onChange={(e) =>
                          setPinDraft(e.target.value.replace(/\D/g, "").slice(0, 6))
                        }
                        placeholder={s.enterPin}
                        className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums ltr-isolate focus:bg-white focus:outline-none focus:border-[#167BE0]"
                      />
                      <button
                        type="submit"
                        disabled={pinDraft.length < 4}
                        className={`h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center shrink-0 transition-all ${
                          pinDraft.length >= 4
                            ? "bg-[#167BE0] hover:bg-[#1268C4] text-white shadow-sm ring-2 ring-[#167BE0]/20"
                            : "bg-slate-200 text-slate-400 cursor-not-allowed"
                        }`}
                      >
                        {s.savePin}
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[11px] px-0.5">
                      <span
                        className={
                          pinDraft.length >= 4
                            ? "text-emerald-600 font-semibold"
                            : "text-slate-400"
                        }
                      >
                        {pinDraft.length >= 4 ? s.pinDigitsReady : s.pinDigitsHint}
                      </span>
                      <span dir="ltr" className="tabular-nums text-slate-400 ltr-isolate">
                        {pinDraft.length}/6
                      </span>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-2 pt-0.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setError("");
                          setCurrentTwoStepPinDraft("");
                          setNewTwoStepPinDraft("");
                          setTwoStepActionMode((prev) =>
                            prev === "change" ? null : "change"
                          );
                        }}
                        className="h-[32px] px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#167BE0] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{s.changePin}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setError("");
                          setCurrentTwoStepPinDraft("");
                          setNewTwoStepPinDraft("");
                          setTwoStepActionMode((prev) =>
                            prev === "turnoff" ? null : "turnoff"
                          );
                        }}
                        className="h-[32px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold"
                      >
                        {s.turnOff}
                      </button>
                    </div>

                    {twoStepActionMode && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setError("");
                          try {
                            if (twoStepActionMode === "change") {
                              const updated = await authService.updateSecurityPin(
                                token,
                                true,
                                newTwoStepPinDraft.trim(),
                                currentTwoStepPinDraft.trim()
                              );
                              onUserUpdated(updated);
                            } else {
                              const updated = await authService.updateSecurityPin(
                                token,
                                false,
                                undefined,
                                currentTwoStepPinDraft.trim()
                              );
                              onUserUpdated(updated);
                            }
                            setTwoStepActionMode(null);
                            setCurrentTwoStepPinDraft("");
                            setNewTwoStepPinDraft("");
                            setSavedMsg(t.settings.savedSuccess);
                            setTimeout(() => setSavedMsg(""), 1600);
                          } catch (err: unknown) {
                            setError(
                              err instanceof Error ? err.message : t.errors.generic
                            );
                          }
                        }}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2"
                      >
                        <p className="text-[11px] text-slate-600 font-medium">
                          {s.verifyPinFirst}
                        </p>
                        <input
                          type="password"
                          dir="ltr"
                          inputMode="numeric"
                          maxLength={6}
                          value={currentTwoStepPinDraft}
                          onChange={(e) =>
                            setCurrentTwoStepPinDraft(
                              e.target.value.replace(/\D/g, "").slice(0, 6)
                            )
                          }
                          placeholder={s.currentPinPlaceholder}
                          className="w-full h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs tabular-nums ltr-isolate focus:outline-none focus:border-[#167BE0]"
                        />
                        {twoStepActionMode === "change" && (
                          <input
                            type="password"
                            dir="ltr"
                            inputMode="numeric"
                            maxLength={6}
                            value={newTwoStepPinDraft}
                            onChange={(e) =>
                              setNewTwoStepPinDraft(
                                e.target.value.replace(/\D/g, "").slice(0, 6)
                              )
                            }
                            placeholder={s.newPinPlaceholder}
                            className="w-full h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs tabular-nums ltr-isolate focus:outline-none focus:border-[#167BE0]"
                          />
                        )}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setTwoStepActionMode(null);
                              setCurrentTwoStepPinDraft("");
                              setNewTwoStepPinDraft("");
                            }}
                            className="h-[30px] px-3 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold"
                          >
                            {s.no}
                          </button>
                          <button
                            type="submit"
                            disabled={
                              currentTwoStepPinDraft.length < 4 ||
                              (twoStepActionMode === "change" &&
                                newTwoStepPinDraft.length < 4)
                            }
                            className={`h-[30px] px-3 rounded-lg text-xs font-semibold ${
                              twoStepActionMode === "turnoff"
                                ? "bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-45"
                                : "bg-[#167BE0] hover:bg-[#1268C4] text-white disabled:opacity-45"
                            }`}
                          >
                            {twoStepActionMode === "turnoff" ? s.turnOff : s.savePin}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </section>

              {/* Active Devices (Single-line clickable card opening dedicated subpage) */}
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setSavedMsg("");
                  setSubPage("active_devices");
                }}
                className="w-full min-h-[46px] bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-slate-50 transition-colors text-start"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Smartphone className="w-4 h-4 text-[#167BE0] shrink-0" />
                  <span className="text-[13px] font-bold text-slate-900 truncate">
                    {s.activeDevices} ({totalActiveCount})
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
              </button>

              {/* End-to-End Encryption */}
              <section className="bg-blue-50/70 rounded-2xl border border-blue-100 shadow-sm px-3 py-2 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-[#167BE0] shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[13px] font-bold text-slate-900">{s.encryptionTitle}</div>
                  <p className="text-[11px] text-slate-700 leading-snug">{s.encryptionDesc}</p>
                </div>
              </section>

              {/* Privacy Policy (Independent Floating Card) */}
              <a
                href="https://sites.google.com/view/sur-app-privacy/home"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[46px] bg-white rounded-2xl border border-slate-200/80 shadow-sm px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#167BE0] shrink-0" />
                  <span className="text-[13px] font-bold text-slate-900 truncate">
                    {s.privacyPolicy}
                  </span>
                </div>
                <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
              </a>

              {/* Delete Account (Independent Floating Card) */}
              <button
                type="button"
                onClick={() => {
                  setDeleteAccountError("");
                  setDeleteAccountPopupOpen(true);
                }}
                className="w-full min-h-[46px] bg-white rounded-2xl border border-rose-200/70 shadow-sm px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-rose-50/60 transition-colors text-start"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="text-[13px] font-bold text-rose-600 truncate">
                    {s.deleteAccount}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-rose-400 shrink-0 rtl:rotate-180" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* 2B. BLOCKED USERS DEDICATED SCREEN */}
      {subPage === "blocked_users" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-[#F7F9FC] p-2.5 space-y-2 pb-safe">
          <div className="max-w-lg mx-auto space-y-2">
            {error && <p className="text-xs text-rose-600 px-1">{error}</p>}

            {blockedUsers.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-4 py-10 text-center space-y-2">
                <div className="w-11 h-11 rounded-full bg-blue-50 text-[#167BE0] flex items-center justify-center mx-auto">
                  <UserX className="w-5 h-5" />
                </div>
                <p className="text-sm font-medium text-slate-600">{s.noBlockedUsers}</p>
              </div>
            ) : (
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm divide-y divide-slate-100 overflow-hidden">
                {blockedUsers.map((bu) => (
                  <div
                    key={bu.id}
                    className="p-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={bu.name} src={bu.avatar} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {bu.name}
                        </div>
                        <div
                          className="text-xs text-slate-500 tabular-nums ltr-isolate"
                          dir="ltr"
                        >
                          {bu.phone}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={unblockingId === bu.id}
                      onClick={async () => {
                        setError("");
                        setUnblockingId(bu.id);
                        try {
                          const list = await dbService.unblockUser(token, bu.id);
                          setBlockedUsers(list);
                        } catch (err: unknown) {
                          setError(
                            err instanceof Error ? err.message : t.errors.generic
                          );
                        } finally {
                          setUnblockingId(null);
                        }
                      }}
                      className="h-[32px] px-3 rounded-lg bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                    >
                      {s.unblock}
                    </button>
                  </div>
                ))}
              </section>
            )}
          </div>
        </div>
      )}

      {/* 2C. ACTIVE DEVICES DEDICATED SCREEN */}
      {subPage === "active_devices" && (() => {
        const now = Date.now();
        const currentId = getDeviceSessionId();
        const revoked = new Set(prefs.revokedSessionIds || []);
        const fallbackCurrent = {
          ...getCurrentDeviceInfo(),
          createdAt: user.createdAt,
          lastActiveAt: now,
        };
        const rawList =
          prefs.activeSessions && prefs.activeSessions.length > 0
            ? prefs.activeSessions
            : [fallbackCurrent];

        // Deduplicate by ID and exclude revoked / logged-out sessions
        const dedupedMap = new Map<string, (typeof rawList)[number]>();
        for (const item of rawList) {
          if (!item || !item.id) continue;
          if (revoked.has(item.id) || item.isRevoked || item.status === "logged_out") {
            continue;
          }
          const prev = dedupedMap.get(item.id);
          if (!prev || (item.lastActiveAt || 0) >= (prev.lastActiveAt || 0)) {
            dedupedMap.set(item.id, item);
          }
        }
        if (!dedupedMap.has(currentId)) {
          dedupedMap.set(currentId, fallbackCurrent);
        }

        const currentSession = dedupedMap.get(currentId) || fallbackCurrent;
        const otherSessions = Array.from(dedupedMap.values())
          .filter((sess) => sess.id !== currentId)
          .sort((a, b) => (b.lastActiveAt || 0) - (a.lastActiveAt || 0));

        const allActive = [currentSession, ...otherSessions];
        const totalActiveCount = allActive.length;
        const onlineCount = allActive.filter((sess) =>
          isSessionOnline(sess, sess.id === currentId, now)
        ).length;

        const renderDeviceCard = (
          sess: (typeof allActive)[number],
          isThisDevice: boolean
        ) => {
          const isOnline = isSessionOnline(sess, isThisDevice, now);
          const primaryModel =
            (sess.deviceModel && sess.deviceModel.trim()) ||
            (sess.deviceLabel ? sess.deviceLabel.split("·")[0].trim() : "") ||
            sess.platform ||
            "SUR Device";
          const isDesktop = /Windows|macOS|Mac|Linux/i.test(
            `${primaryModel} ${sess.platform} ${sess.osVersion || ""}`
          );
          const DevIcon = isDesktop ? Laptop : Smartphone;
          const clientTypeLabel =
            sess.clientType === "app" || /SUR App/i.test(sess.browser || "")
              ? s.deviceAppClient
              : sess.browser || s.deviceBrowserClient;
          const metaLine = [
            [clientTypeLabel, sess.appVersion].filter(Boolean).join(" "),
            sess.osVersion || sess.platform,
          ]
            .filter(Boolean)
            .join(" · ");

          return (
            <div
              key={sess.id}
              className={`p-2.5 rounded-xl border transition-colors ${
                isThisDevice
                  ? "bg-blue-50/55 border-blue-200/80"
                  : "bg-slate-50/60 border-slate-200/75"
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="relative shrink-0 mt-0.5">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        isThisDevice
                          ? "bg-[#167BE0] text-white shadow-xs"
                          : "bg-white text-[#167BE0] border border-blue-100"
                      }`}
                    >
                      <DevIcon className="w-4.5 h-4.5" />
                    </div>
                    <span
                      className={`absolute -bottom-0.5 -end-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                        isOnline ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[13px] font-bold text-slate-900 truncate">
                        {primaryModel}
                      </span>
                      {isThisDevice && (
                        <span className="px-1.5 py-0.5 rounded bg-[#167BE0] text-white text-[9.5px] font-bold tracking-wide leading-none">
                          {s.thisDevice}
                        </span>
                      )}
                    </div>

                    {metaLine && (
                      <div className="text-[11px] font-medium text-slate-600 truncate">
                        {metaLine}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span
                        className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                          isOnline ? "bg-emerald-500" : "bg-slate-400"
                        }`}
                      />
                      <span
                        className={
                          isOnline
                            ? "font-semibold text-emerald-700"
                            : "text-slate-500"
                        }
                      >
                        {isThisDevice
                          ? s.deviceOnlineStatus
                          : isOnline
                            ? s.deviceOnlineStatus
                            : new Date(sess.lastActiveAt).toLocaleString(locale, {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                      </span>
                    </div>
                  </div>
                </div>

                {!isThisDevice && (
                  <button
                    type="button"
                    disabled={sessionBusyId === sess.id || loggingOutOthers}
                    onClick={async () => {
                      setError("");
                      setSessionBusyId(sess.id);
                      try {
                        const updated = await authService.terminateSession(
                          token,
                          sess.id
                        );
                        onUserUpdated(updated);
                        setSavedMsg(s.deviceLoggedOutToast);
                        setTimeout(() => setSavedMsg(""), 1800);
                      } catch (err: unknown) {
                        setError(
                          err instanceof Error
                            ? err.message
                            : t.errors.generic
                        );
                      } finally {
                        setSessionBusyId(null);
                      }
                    }}
                    className="h-[32px] px-2.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>
                      {sessionBusyId === sess.id ? "..." : s.logoutDevice}
                    </span>
                  </button>
                )}
              </div>
            </div>
          );
        };

        return (
          <div className="flex-1 overflow-y-auto sur-scroll bg-[#F7F9FC] p-2.5 space-y-2 pb-safe">
            <div className="max-w-lg mx-auto space-y-2">
              {savedMsg && (
                <div className="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-1.5 shadow-2xs">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{savedMsg}</span>
                </div>
              )}
              {error && <p className="text-xs text-rose-600 px-1">{error}</p>}

              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-2.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs text-slate-500 leading-snug">{s.activeDevicesDesc}</p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-1.5 py-0.5 rounded-md bg-blue-50 border border-blue-100 text-[#167BE0] text-[10.5px] font-bold tabular-nums leading-tight">
                      {totalActiveCount} {s.activeCountLabel}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-100 text-emerald-700 text-[10.5px] font-bold tabular-nums leading-tight inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {onlineCount} {s.onlineCountLabel}
                    </span>
                  </div>
                </div>

                {/* Current Device Card */}
                {renderDeviceCard(currentSession, true)}

                {/* Other Active Devices */}
                {otherSessions.length > 0 ? (
                  <div className="space-y-2 pt-0.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        {s.otherDevicesHeading} ({otherSessions.length})
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {otherSessions.map((sess) => renderDeviceCard(sess, false))}
                    </div>
                    <button
                      type="button"
                      disabled={loggingOutOthers || Boolean(sessionBusyId)}
                      onClick={async () => {
                        setError("");
                        setLoggingOutOthers(true);
                        try {
                          const updated = await authService.terminateOtherSessions(
                            token
                          );
                          onUserUpdated(updated);
                          setSavedMsg(s.allOtherDevicesLoggedOut);
                          setTimeout(() => setSavedMsg(""), 1800);
                        } catch (err: unknown) {
                          setError(
                            err instanceof Error ? err.message : t.errors.generic
                          );
                        } finally {
                          setLoggingOutOthers(false);
                        }
                      }}
                      className="w-full h-[36px] rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200/80 text-rose-600 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>
                        {loggingOutOthers ? "..." : s.logoutAllOtherDevices}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-600 leading-relaxed">
                    {t.singleDevicePolicyNote}
                  </div>
                )}
              </section>
            </div>
          </div>
        );
      })()}

      {/* 3. MY FILES (Photos | Voice | Videos | Documents) */}
      {subPage === "files" && (
        <div className="flex-1 flex flex-col min-h-0 bg-white">
          <div className="grid grid-cols-4 border-b border-slate-200/80 bg-white shrink-0">
            {(
              [
                { id: "photos", label: s.photosTab, icon: ImageIcon },
                { id: "voice", label: s.voiceTab, icon: Mic },
                { id: "videos", label: s.videosTab, icon: Video },
                { id: "documents", label: s.documentsTab, icon: FileText },
              ] as Array<{ id: FileCategory; label: string; icon: typeof ImageIcon }>
            ).map((tab) => {
              const Icon = tab.icon;
              const active = fileTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFileTab(tab.id)}
                  className={`min-h-[48px] py-2 px-1 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold border-b-2 transition-colors ${
                    active
                      ? "border-[#167BE0] text-[#167BE0]"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100 pb-safe">
            {filteredFiles.length === 0 ? (
              <div className="px-6 py-16 text-center space-y-3">
                <p className="text-sm text-slate-500">{s.noFilesInTab}</p>
                <button
                  type="button"
                  onClick={() => {
                    onOpenChats?.();
                    onClose();
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold inline-flex items-center justify-center transition-colors"
                >
                  {s.openChats}
                </button>
              </div>
            ) : (
              filteredFiles.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.category === "voice" ? (
                      <button
                        type="button"
                        onClick={() => handlePlayFile(item)}
                        className="w-10 h-10 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0"
                        aria-label={s.playVoiceAria}
                      >
                        {playingFileId === item.id ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 ms-0.5" />
                        )}
                      </button>
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#167BE0] flex items-center justify-center shrink-0">
                        <Folder className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {item.peerName} · {formatCacheSize(item.sizeBytes)} ·{" "}
                        {new Date(item.createdAt).toLocaleDateString(locale, {
                          month: "short",
                          day: "numeric",
                        })}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteFile(item.id)}
                    aria-label={s.deleteFile}
                    className="min-h-[36px] px-3 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{s.deleteFile}</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 4. SHARE SUR */}
      {subPage === "share" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-[#F7F9FC] p-5 pb-safe">
          <div className="max-w-md mx-auto bg-white rounded-3xl border border-slate-200/80 p-6 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-[#167BE0] text-white flex items-center justify-center mx-auto">
              <Share2 className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <h3 className="font-display font-bold text-xl text-slate-900">
                {s.shareHeadline}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">{s.shareSubtitle}</p>
            </div>

            <button
              type="button"
              onClick={() => setShareSheetOpen(true)}
              className="w-full min-h-[46px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>{t.profilePage.menu.shareSur}</span>
            </button>
          </div>

          {shareSheetOpen && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setShareSheetOpen(false)}
            >
              <div
                className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-xl overflow-hidden pb-safe"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    {s.shareOptionsTitle}
                  </h3>
                  <button
                    type="button"
                    aria-label={s.closeLabel}
                    onClick={() => setShareSheetOpen(false)}
                    className="min-h-[38px] min-w-[38px] rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    className="min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    {shareCopied ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4 text-[#167BE0]" />
                    )}
                    <span>{shareCopied ? s.linkCopied : s.copyLink}</span>
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex items-center justify-center"
                  >
                    {s.whatsapp}
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleShareExternalApp("https://imo.im/")}
                    className="min-h-[44px] px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#167BE0] text-xs font-semibold flex items-center justify-center"
                  >
                    {s.imo}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareExternalApp("https://www.messenger.com/")}
                    className="min-h-[44px] px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold flex items-center justify-center"
                  >
                    {s.messenger}
                  </button>

                  <a
                    href={`sms:?body=${encodeURIComponent(shareText)}`}
                    className="min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center"
                  >
                    {s.sms}
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="min-h-[44px] px-3 rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{s.shareLinkButton}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. SWITCH ACCOUNT */}
      {subPage === "switch_account" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-[#F7F9FC] p-4 space-y-4 pb-safe">
          <div className="max-w-md mx-auto space-y-4">
            {/* Active Account Card */}
            <div className="bg-white rounded-2xl border border-blue-200 p-4 space-y-2">
              <div className="text-[11px] font-bold text-[#167BE0] uppercase tracking-wide">
                {s.currentAccount}
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={user.name} src={user.avatar} size="md" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm text-slate-900 truncate">
                      {user.name}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                      {user.phone}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#167BE0] text-xs font-bold shrink-0">
                  {s.activeBadge}
                </span>
              </div>
            </div>

            {error && <p className="text-xs text-rose-600 px-1">{error}</p>}

            {/* Accounts List */}
            <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
              <div className="px-4 py-2.5 text-xs font-bold text-slate-500 bg-slate-50/70">
                {s.accountsList}
              </div>
              {(linkedAccounts.length > 0 ? linkedAccounts : [user]).map((acc) => {
                const isCurrent = acc.id === user.id;
                const armed = confirmRemoveId === acc.id;
                return (
                  <div
                    key={acc.id}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                      isCurrent ? "bg-blue-50/40" : "hover:bg-slate-50"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isCurrent || saving || removingAccountId === acc.id}
                      onClick={async () => {
                        setError("");
                        setConfirmRemoveId(null);
                        setSaving(true);
                        try {
                          const next = await authService.switchLinkedAccount(token, acc.id);
                          onSessionSwitched(next);
                          onClose();
                        } catch (err: unknown) {
                          setError(err instanceof Error ? err.message : t.errors.generic);
                        } finally {
                          setSaving(false);
                        }
                      }}
                      className="flex-1 min-w-0 flex items-center gap-3 text-start"
                    >
                      <Avatar name={acc.name} src={acc.avatar} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {acc.name}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                          {acc.phone}
                        </div>
                      </div>
                    </button>

                    {isCurrent ? (
                      <UserCheck className="w-4 h-4 text-[#167BE0] shrink-0" />
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {armed ? (
                          <button
                            type="button"
                            disabled={removingAccountId === acc.id}
                            onClick={async () => {
                              setError("");
                              setRemovingAccountId(acc.id);
                              try {
                                const nextList = await authService.removeLinkedAccount(
                                  token,
                                  acc.id
                                );
                                setLinkedAccounts(nextList);
                                setConfirmRemoveId(null);
                              } catch (err: unknown) {
                                setError(
                                  err instanceof Error ? err.message : t.errors.generic
                                );
                              } finally {
                                setRemovingAccountId(null);
                              }
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold shrink-0"
                          >
                            {s.tapAgainRemove}
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label={s.removeAccountAria}
                            onClick={() => setConfirmRemoveId(acc.id)}
                            className="min-h-[34px] min-w-[34px] rounded-lg hover:bg-rose-50 text-rose-500 flex items-center justify-center transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add Account Button / Inline Form */}
            {!addingAccount ? (
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setAddAccName("");
                  setAddAccPhone("");
                  setAddingAccount(true);
                }}
                className="w-full min-h-[46px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>{s.addAccount}</span>
              </button>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError("");
                  if (!addAccName.trim()) {
                    setError(t.errors.invalidName);
                    return;
                  }
                  const phoneCheck = validatePhoneForCountry(
                    addAccCountry.dialCode,
                    addAccPhone,
                    addAccCountry.iso
                  );
                  if (!phoneCheck.valid) {
                    setError(formatCountryPhoneError(phoneCheck, language));
                    return;
                  }
                  setSaving(true);
                  try {
                    const res = await authService.addLinkedAccount(token, {
                      name: addAccName.trim(),
                      countryCode: addAccCountry.dialCode,
                      countryIso: addAccCountry.iso,
                      rawPhone: addAccPhone,
                      preferredLanguage: language,
                    });
                    setLinkedAccounts(res.accounts);
                    onSessionSwitched({ user: res.user, token: res.token });
                    setAddingAccount(false);
                    onClose();
                  } catch (err: unknown) {
                    setError(err instanceof Error ? err.message : t.errors.generic);
                  } finally {
                    setSaving(false);
                  }
                }}
                className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
              >
                <div className="text-sm font-bold text-slate-900">{s.addAccount}</div>
                <p className="text-xs text-slate-500">{s.addAccountHint}</p>

                <input
                  type="text"
                  value={addAccName}
                  onChange={(e) => setAddAccName(e.target.value)}
                  placeholder={t.fullNamePlaceholder}
                  maxLength={60}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none"
                />

                <div className="flex gap-2" dir="ltr">
                  <button
                    type="button"
                    onClick={() => setAddAccPickerOpen(true)}
                    className="min-h-[44px] px-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-1 shrink-0"
                  >
                    <span>{addAccCountry.flag}</span>
                    <span className="text-xs font-semibold tabular-nums">
                      {addAccCountry.dialCode}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={addAccPhone}
                    onChange={(e) => setAddAccPhone(e.target.value)}
                    placeholder={addAccCountry.example}
                    className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 tabular-nums focus:bg-white focus:outline-none"
                  />
                </div>

                {error && <p className="text-xs text-rose-600">{error}</p>}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAddingAccount(false)}
                    className="min-h-[42px] rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
                  >
                    {s.no}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[42px] rounded-xl bg-[#167BE0] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {saving ? t.signingIn : s.addAccount}
                  </button>
                </div>

                <CountryPickerModal
                  open={addAccPickerOpen}
                  selectedDialCode={addAccCountry.dialCode}
                  selectedIso={addAccCountry.iso}
                  title={t.countryLabel}
                  searchPlaceholder={t.searchCountryPlaceholder}
                  closeLabel={s.closeLabel}
                  onSelect={(c) => setAddAccCountry(c)}
                  onClose={() => setAddAccPickerOpen(false)}
                />
              </form>
            )}
          </div>
        </div>
      )}

      {/* 6. HELP & FEEDBACK (Direct Email Support: surappsupport@gmail.com) */}
      {subPage === "help_blank" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-[#F7F9FC] p-4 pb-safe">
          <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#167BE0] flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base text-slate-900">
                  {s.helpTitle}
                </h3>
                <p className="text-xs text-slate-500 leading-snug mt-0.5">
                  {s.helpSubtitle}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-500">
                  {s.helpEmailLabel}
                </div>
                <div
                  dir="ltr"
                  className="text-sm font-semibold text-slate-900 truncate ltr-isolate mt-0.5"
                >
                  surappsupport@gmail.com
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText("surappsupport@gmail.com");
                    setHelpEmailCopied(true);
                    setTimeout(() => setHelpEmailCopied(false), 1800);
                  } catch {
                    // Ignore clipboard restriction
                  }
                }}
                className="min-h-[34px] px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-[#167BE0] inline-flex items-center gap-1.5 shrink-0"
              >
                {helpEmailCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-600">{s.helpEmailCopied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{s.helpCopyEmail}</span>
                  </>
                )}
              </button>
            </div>

            <a
              href={`mailto:surappsupport@gmail.com?subject=${encodeURIComponent(
                s.helpSubjectDefault
              )}&body=${encodeURIComponent(
                `${t.profilePage.userIdLabel}: ${user.id}\n${t.settings.phoneNumber}: ${user.phone}\n\n`
              )}`}
              className="w-full min-h-[42px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Mail className="w-4 h-4" />
              <span>{s.helpWriteEmail}</span>
            </a>
          </div>
        </div>
      )}

      {/* 7. QUICK LOGOUT CONFIRMATION POP-UP */}
      {logoutPopupOpen && (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => {
            if (!loggingOutNow) setLogoutPopupOpen(false);
          }}
        >
          <div
            className="w-full max-w-[320px] bg-white rounded-2xl border border-slate-200/80 p-5 text-center space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <LogOut className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-base text-slate-900">
                {s.logoutConfirm}
              </h3>
              <p className="text-xs text-slate-500 leading-snug">
                {s.logoutConfirmDesc}
              </p>
              <p
                dir="ltr"
                className="text-xs font-semibold text-slate-600 tabular-nums ltr-isolate pt-0.5"
              >
                {user.phone}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loggingOutNow}
                onClick={() => setLogoutPopupOpen(false)}
                className="min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors"
              >
                {s.no}
              </button>
              <button
                type="button"
                disabled={loggingOutNow}
                onClick={async () => {
                  setLoggingOutNow(true);
                  try {
                    await onLogout();
                    setLogoutPopupOpen(false);
                    onClose();
                  } finally {
                    setLoggingOutNow(false);
                  }
                }}
                className="min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {s.yes}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. DELETE ACCOUNT CONFIRMATION POP-UP */}
      {deleteAccountPopupOpen && (
        <div
          className="fixed inset-0 z-[75] bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => {
            if (!deletingAccountNow) setDeleteAccountPopupOpen(false);
          }}
        >
          <div
            className="w-full max-w-[330px] bg-white rounded-2xl border border-slate-200/80 p-5 text-center space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-11 h-11 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display font-bold text-base text-rose-600">
                {s.deleteAccount}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {s.deleteAccountWarning}
              </p>
              <p
                dir="ltr"
                className="text-xs font-semibold text-slate-700 tabular-nums ltr-isolate pt-0.5"
              >
                {user.phone}
              </p>
              {deleteAccountError && (
                <p className="text-xs text-rose-600 font-medium pt-1">
                  {deleteAccountError}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={deletingAccountNow}
                onClick={() => setDeleteAccountPopupOpen(false)}
                className="min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {s.cancelLabel}
              </button>
              <button
                type="button"
                disabled={deletingAccountNow}
                onClick={async () => {
                  setDeleteAccountError("");
                  setDeletingAccountNow(true);
                  try {
                    await onDeleteAccount();
                    setDeleteAccountPopupOpen(false);
                    onClose();
                  } catch (err: unknown) {
                    setDeleteAccountError(
                      err instanceof Error ? err.message : t.errors.generic
                    );
                  } finally {
                    setDeletingAccountNow(false);
                  }
                }}
                className="min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {deletingAccountNow ? s.deletingAccount : s.deleteConfirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
