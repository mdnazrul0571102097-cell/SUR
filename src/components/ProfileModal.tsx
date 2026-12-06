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
  FileText,
  Folder,
  Globe,
  HardDrive,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  Pause,
  Pencil,
  Phone,
  Play,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Video,
  Wifi,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { CountryPickerModal } from "./CountryPickerModal";
import {
  getLocaleForLanguage,
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
} from "../i18n/translations";
import { authService } from "../services/authService";
import { dbService } from "../services/dbService";
import { COUNTRY_CODES, formatPhoneE164, isValidE164 } from "../utils/phone";
import { useBackHandler } from "../utils/backNavigation";
import type {
  ChatBackgroundId,
  ChatFontSize,
  ContactItem,
  CountryOption,
  FileCategory,
  LanguageCode,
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
  onChangeLanguage: (lang: LanguageCode) => void;
  onUserUpdated: (user: User) => void;
  onSessionSwitched: (next: { user: User; token: string }) => void;
  onLogout: () => Promise<void> | void;
  onClearStorageCache: () => void;
}

type ProfileSubPage =
  | "main"
  | "profile_edit"
  | "change_photo"
  | "change_name"
  | "change_number"
  | "settings"
  | "security"
  | "files"
  | "share"
  | "switch_account"
  | "help_blank"
  | "logout_confirm";

const DEFAULT_PREFS: UserPreferences = {
  soundEnabled: true,
  vibrationEnabled: true,
  chatBackground: "default",
  chatFontSize: "medium",
  weakNetworkMode: true,
  lastSeenVisibility: "everyone",
  profilePhotoVisibility: "everyone",
  twoStepEnabled: false,
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ProfileModal({
  open,
  user,
  token,
  language,
  contacts,
  onClose,
  onChangeLanguage,
  onUserUpdated,
  onSessionSwitched,
  onLogout,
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
  const [avatarDraft, setAvatarDraft] = useState(user.avatar);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [nameDraft, setNameDraft] = useState(user.name);
  const [country, setCountry] = useState<CountryOption>(
    () =>
      COUNTRY_CODES.find((c) => c.dialCode === user.countryCode) ||
      COUNTRY_CODES[0]
  );
  const [rawPhoneDraft, setRawPhoneDraft] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  // Settings / Storage state
  const [storageBytes, setStorageBytes] = useState(0);
  const [localCacheCleared, setLocalCacheCleared] = useState(false);

  // Security & Privacy state
  const [blockedUsers, setBlockedUsers] = useState<User[]>([]);
  const [pinDraft, setPinDraft] = useState("");

  // My Files state
  const [fileTab, setFileTab] = useState<FileCategory>("photos");
  const [files, setFiles] = useState<UserFileItem[]>([]);
  const [playingFileId, setPlayingFileId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Share SUR state
  const [shareCopied, setShareCopied] = useState(false);

  // Switch Account state
  const [linkedAccounts, setLinkedAccounts] = useState<User[]>([]);
  const [addingAccount, setAddingAccount] = useState(false);
  const [addAccName, setAddAccName] = useState("");
  const [addAccCountry, setAddAccCountry] = useState<CountryOption>(COUNTRY_CODES[0]);
  const [addAccPickerOpen, setAddAccPickerOpen] = useState(false);
  const [addAccPhone, setAddAccPhone] = useState("");

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [error, setError] = useState("");

  useBackHandler(open, onClose, 30);
  useBackHandler(open && subPage !== "main", () => setSubPage("main"), 40);
  useBackHandler(open && addingAccount, () => setAddingAccount(false), 50);
  useBackHandler(open && pickerOpen, () => setPickerOpen(false), 60);
  useBackHandler(open && addAccPickerOpen, () => setAddAccPickerOpen(false), 65);

  useEffect(() => {
    if (open) {
      setSubPage("main");
      setAvatarDraft(user.avatar);
      setNameDraft(user.name);
      setCountry(
        COUNTRY_CODES.find((c) => c.dialCode === user.countryCode) ||
          COUNTRY_CODES[0]
      );
      setRawPhoneDraft("");
      setError("");
      setSavedMsg("");
      setPinDraft("");
      setAddingAccount(false);
      setLocalCacheCleared(false);
    } else if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setPlayingFileId(null);
    }
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    if (subPage === "settings" || subPage === "files") {
      dbService
        .fetchUserFiles(token)
        .then((res) => {
          setFiles(res.files);
          setStorageBytes(res.storageBytes);
        })
        .catch(() => {});
    }
    if (subPage === "security") {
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

  const directContacts = useMemo(
    () => contacts.filter((c) => !c.isGroup).map((c) => c.user),
    [contacts]
  );

  const blockableContacts = useMemo(() => {
    const blockedIds = new Set(blockedUsers.map((b) => b.id));
    return directContacts.filter((u) => !blockedIds.has(u.id));
  }, [directContacts, blockedUsers]);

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
    const foundMenu = sevenMenuItems.find((m) => m.key === subPage);
    if (foundMenu) return foundMenu.label;
    return t.profilePage.title;
  };

  const handleBack = () => {
    setError("");
    setSavedMsg("");
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setPlayingFileId(null);
    }
    if (
      subPage === "change_photo" ||
      subPage === "change_name" ||
      subPage === "change_number"
    ) {
      setSubPage("profile_edit");
    } else if (subPage !== "main") {
      setSubPage("main");
    } else {
      onClose();
    }
  };

  const updatePref = async (updates: Partial<UserPreferences>) => {
    setError("");
    try {
      const updated = await authService.updatePreferences(token, updates);
      onUserUpdated(updated);
      setSavedMsg(t.settings.savedSuccess);
      setTimeout(() => setSavedMsg(""), 1400);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.errors.generic);
    }
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Please choose a PNG, JPEG, or WebP photo.");
      return;
    }
    if (file.size > 15_000_000) {
      setError("Photo must be under 15MB.");
      return;
    }
    setError("");
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 512;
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
        const cropped = canvas.toDataURL("image/jpeg", 0.86);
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
      setError("Could not read this photo.");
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
      setSubPage("profile_edit");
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

  const { e164, hadLeadingZero } = formatPhoneE164(country.dialCode, rawPhoneDraft);
  const numberReady = isValidE164(e164);

  const handleSaveNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!numberReady) {
      setError(t.errors.invalidPhone);
      return;
    }
    setSaving(true);
    try {
      const updated = await authService.updatePhone(token, country.dialCode, rawPhoneDraft);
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
      setStorageBytes(res.storageBytes);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.errors.generic);
    }
  };

  const appShareUrl =
    typeof window !== "undefined" ? window.location.origin : "https://sur.app";
  const shareText = `Join me on SUR (${user.phone}) for global chat and instant voice translation: ${appShareUrl}`;

  const handleNativeShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "SUR",
          text: shareText,
          url: appShareUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(appShareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const filteredFiles = files.filter((f) => f.category === fileTab);

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col">
      {/* SUR Blue Header */}
      <header className="h-[56px] px-3 bg-[#0066D6] text-white flex items-center gap-2 shrink-0 pt-safe">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Back"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
        </button>
        <h2 className="font-display font-bold text-lg text-white truncate">
          {getHeaderTitle()}
        </h2>
      </header>

      {/* Main Profile View (Only Photo/ID/Number + Right Arrow, followed directly by 7 lines) */}
      {subPage === "main" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-white pb-safe">
          <div className="px-4 py-4 border-b border-slate-100">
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
              className="flex items-center justify-between gap-3 cursor-pointer rounded-2xl p-2 -mx-2 hover:bg-slate-50 active:bg-slate-100 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Avatar name={user.name} src={user.avatar} size="xl" />
                <div className="min-w-0 space-y-1">
                  <div className="font-display font-bold text-[19px] text-slate-900 truncate">
                    {user.name}
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums truncate">
                    {t.profilePage.userIdLabel}: {user.id}
                  </div>
                  <div
                    className="text-sm font-medium text-[#0066D6] tabular-nums truncate"
                    dir="ltr"
                  >
                    {user.phone}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 shrink-0 rtl:rotate-180" />
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {sevenMenuItems.map((item) => {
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
                  className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 active:bg-slate-100 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Icon
                      className={`w-5 h-5 shrink-0 ${
                        item.key === "logout_confirm" ? "text-rose-600" : "text-[#0066D6]"
                      }`}
                    />
                    <span
                      className={`text-[15px] font-medium truncate ${
                        item.key === "logout_confirm" ? "text-rose-600" : "text-slate-900"
                      }`}
                    >
                      {item.label}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Inner Profile Options Page (opened via right arrow on Profile card) */}
      {subPage === "profile_edit" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-white pb-safe">
          <div className="px-4 py-6 border-b border-slate-100 flex flex-col items-center text-center gap-2">
            <Avatar name={user.name} src={user.avatar} size="xl" />
            <div className="font-display font-bold text-lg text-slate-900 mt-1">
              {user.name}
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              {t.profilePage.userIdLabel}: {user.id}
            </div>
            <div className="text-sm font-medium text-[#0066D6] tabular-nums" dir="ltr">
              {user.phone}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            <button
              type="button"
              onClick={() => {
                setAvatarDraft(user.avatar);
                setSubPage("change_photo");
              }}
              className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50"
            >
              <div className="flex items-center gap-3.5">
                <Camera className="w-5 h-5 text-[#0066D6]" />
                <span className="text-[15px] font-medium text-slate-900">
                  {t.profilePage.changePhoto}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />
            </button>

            <button
              type="button"
              onClick={() => {
                setNameDraft(user.name);
                setSubPage("change_name");
              }}
              className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50"
            >
              <div className="flex items-center gap-3.5">
                <Pencil className="w-5 h-5 text-[#0066D6]" />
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
              className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50"
            >
              <div className="flex items-center gap-3.5">
                <Phone className="w-5 h-5 text-[#0066D6]" />
                <span className="text-[15px] font-medium text-slate-900">
                  {t.profilePage.changeNumber}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 rtl:rotate-180" />
            </button>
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
              className="absolute -bottom-1 -end-1 w-9 h-9 rounded-full bg-[#0066D6] text-white flex items-center justify-center shadow-md ring-2 ring-white"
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
            className="w-full min-h-[46px] rounded-xl bg-[#0066D6] hover:bg-[#0055B8] disabled:opacity-60 text-white text-sm font-semibold"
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
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0066D6]/20"
            />
          </div>
          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] rounded-xl bg-[#0066D6] hover:bg-[#0055B8] disabled:opacity-60 text-white text-sm font-semibold"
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
              className="flex-1 min-w-0 h-11.5 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0066D6]/20"
            />
          </div>

          {rawPhoneDraft.trim().length > 0 && (
            <div className="text-xs text-slate-500 space-y-0.5">
              {hadLeadingZero && (
                <p className="text-[#0066D6] font-medium">{t.leadingZeroNotice}</p>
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
            disabled={saving || !numberReady}
            className="w-full min-h-[46px] rounded-xl bg-[#0066D6] hover:bg-[#0055B8] disabled:opacity-60 text-white text-sm font-semibold"
          >
            {saving ? t.settings.saving : t.settings.saveChanges}
          </button>

          <CountryPickerModal
            open={pickerOpen}
            selectedDialCode={country.dialCode}
            selectedIso={country.iso}
            title={t.countryLabel}
            searchPlaceholder={t.searchCountryPlaceholder}
            onSelect={(c) => setCountry(c)}
            onClose={() => setPickerOpen(false)}
          />
        </form>
      )}

      {/* 1. SETTINGS: Language, Notifications, Chats, Storage, Weak Network Mode */}
      {subPage === "settings" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-[#F7F9FC] p-4 space-y-4 pb-safe">
          <div className="max-w-lg mx-auto space-y-4">
            {savedMsg && (
              <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                <span>{savedMsg}</span>
              </div>
            )}
            {error && <p className="text-xs text-rose-600 px-1">{error}</p>}

            {/* Language (6 languages) */}
            <section className="bg-white rounded-2xl border border-slate-200/70 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Globe className="w-4 h-4 text-[#0066D6]" />
                <span>{t.settings.interfaceLanguage}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {SUPPORTED_LANGUAGES.map((code) => {
                  const active = language === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={async () => {
                        onChangeLanguage(code);
                        setSavedMsg(t.settings.savedSuccess);
                        try {
                          const updated = await authService.updateProfile(token, {
                            preferredLanguage: code,
                          });
                          onUserUpdated(updated);
                        } catch {
                          // Switched locally immediately
                        }
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-start flex items-center justify-between transition-colors ${
                        active
                          ? "bg-blue-50 border-[#0066D6] text-[#0066D6]"
                          : "bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          {LANGUAGE_LABELS[code].native}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {LANGUAGE_LABELS[code].english}
                        </div>
                      </div>
                      {active && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Notifications (Sound & Vibration) */}
            <section className="bg-white rounded-2xl border border-slate-200/70 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Bell className="w-4 h-4 text-[#0066D6]" />
                <span>{s.notifications}</span>
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-sm text-slate-800 font-medium">{s.messageSound}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.soundEnabled}
                  onClick={() => updatePref({ soundEnabled: !prefs.soundEnabled })}
                  className={`w-12 h-7 rounded-full p-0.5 transition-colors ${
                    prefs.soundEnabled ? "bg-[#0066D6]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`block w-6 h-6 rounded-full bg-white shadow-xs transition-transform ${
                      prefs.soundEnabled ? "translate-x-5 rtl:-translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between py-1 border-t border-slate-100 pt-3">
                <span className="text-sm text-slate-800 font-medium">{s.vibration}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.vibrationEnabled}
                  onClick={() => updatePref({ vibrationEnabled: !prefs.vibrationEnabled })}
                  className={`w-12 h-7 rounded-full p-0.5 transition-colors ${
                    prefs.vibrationEnabled ? "bg-[#0066D6]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`block w-6 h-6 rounded-full bg-white shadow-xs transition-transform ${
                      prefs.vibrationEnabled ? "translate-x-5 rtl:-translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </section>

            {/* Chats (Background & Font Size) */}
            <section className="bg-white rounded-2xl border border-slate-200/70 p-4 space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <MessageSquare className="w-4 h-4 text-[#0066D6]" />
                <span>{s.chats}</span>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-500">{s.chatBackground}</div>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { id: "default", label: s.bgDefault, swatch: "#F5F7FB" },
                      { id: "soft_blue", label: s.bgSoftBlue, swatch: "#EBF3FF" },
                      { id: "cool_gray", label: s.bgCoolGray, swatch: "#ECEFF4" },
                      { id: "mint_tint", label: s.bgMintTint, swatch: "#ECFDF5" },
                    ] as Array<{ id: ChatBackgroundId; label: string; swatch: string }>
                  ).map((bg) => {
                    const active = prefs.chatBackground === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => updatePref({ chatBackground: bg.id })}
                        className={`p-2 rounded-xl border text-center space-y-1.5 transition-colors ${
                          active
                            ? "border-[#0066D6] ring-2 ring-[#0066D6]/20"
                            : "border-slate-200"
                        }`}
                      >
                        <div
                          className="w-full h-7 rounded-lg border border-slate-200/70"
                          style={{ backgroundColor: bg.swatch }}
                        />
                        <div className="text-[11px] font-medium text-slate-700 truncate">
                          {bg.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="text-xs font-semibold text-slate-500">{s.fontSize}</div>
                <div className="grid grid-cols-3 gap-2">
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
                        onClick={() => updatePref({ chatFontSize: fs.id })}
                        className={`min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? "bg-[#0066D6] border-[#0066D6] text-white"
                            : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {fs.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Storage */}
            <section className="bg-white rounded-2xl border border-slate-200/70 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <HardDrive className="w-5 h-5 text-[#0066D6] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900">{s.storage}</div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {s.storageUsed}: {localCacheCleared ? "0 B" : formatBytes(storageBytes)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClearStorageCache();
                  setLocalCacheCleared(true);
                  setSavedMsg(s.cacheCleared);
                  setTimeout(() => setSavedMsg(""), 1600);
                }}
                className="min-h-[38px] px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0066D6] text-xs font-bold shrink-0"
              >
                {s.clearCache}
              </button>
            </section>

            {/* Weak Network Mode */}
            <section className="bg-white rounded-2xl border border-slate-200/70 p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <Wifi className="w-5 h-5 text-[#0066D6] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900">
                    {s.weakNetworkMode}
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed mt-0.5">
                    {s.weakNetworkDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.weakNetworkMode}
                onClick={() => updatePref({ weakNetworkMode: !prefs.weakNetworkMode })}
                className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${
                  prefs.weakNetworkMode ? "bg-[#0066D6]" : "bg-slate-300"
                }`}
              >
                <span
                  className={`block w-6 h-6 rounded-full bg-white shadow-xs transition-transform ${
                    prefs.weakNetworkMode ? "translate-x-5 rtl:-translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </section>
          </div>
        </div>
      )}

      {/* 2. SECURITY & PRIVACY */}
      {subPage === "security" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-[#F7F9FC] p-4 space-y-4 pb-safe">
          <div className="max-w-lg mx-auto space-y-4">
            {savedMsg && (
              <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                <span>{savedMsg}</span>
              </div>
            )}
            {error && <p className="text-xs text-rose-600 px-1">{error}</p>}

            {/* Blocked Users */}
            <section className="bg-white rounded-2xl border border-slate-200/70 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <UserX className="w-4 h-4 text-[#0066D6]" />
                <span>{s.blockedUsers}</span>
              </div>

              {blockedUsers.length === 0 ? (
                <p className="text-xs text-slate-500">{s.noBlockedUsers}</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                  {blockedUsers.map((bu) => (
                    <div
                      key={bu.id}
                      className="p-2.5 flex items-center justify-between gap-2 bg-slate-50/50"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={bu.name} src={bu.avatar} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {bu.name}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums" dir="ltr">
                            {bu.phone}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const list = await dbService.unblockUser(token, bu.id);
                          setBlockedUsers(list);
                        }}
                        className="min-h-[34px] px-3 rounded-lg bg-[#0066D6] text-white text-xs font-semibold shrink-0"
                      >
                        {s.unblock}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {blockableContacts.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <select
                    defaultValue=""
                    onChange={async (e) => {
                      const targetId = e.target.value;
                      if (!targetId) return;
                      e.target.value = "";
                      const list = await dbService.blockUser(token, targetId);
                      setBlockedUsers(list);
                    }}
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none"
                  >
                    <option value="">+ {s.blockFriend}</option>
                    {blockableContacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </section>

            {/* Last Seen & Profile Photo Visibility */}
            <section className="bg-white rounded-2xl border border-slate-200/70 p-4 space-y-4">
              <div className="space-y-2">
                <div className="text-sm font-bold text-slate-900">{s.lastSeen}</div>
                <div className="grid grid-cols-3 gap-2">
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
                      onClick={() => updatePref({ lastSeenVisibility: opt.id })}
                      className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold transition-colors ${
                        prefs.lastSeenVisibility === opt.id
                          ? "bg-[#0066D6] border-[#0066D6] text-white"
                          : "bg-slate-50 border-slate-200 text-slate-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="text-sm font-bold text-slate-900">{s.profilePhoto}</div>
                <div className="grid grid-cols-3 gap-2">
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
                      onClick={() => updatePref({ profilePhotoVisibility: opt.id })}
                      className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold transition-colors ${
                        prefs.profilePhotoVisibility === opt.id
                          ? "bg-[#0066D6] border-[#0066D6] text-white"
                          : "bg-slate-50 border-slate-200 text-slate-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Two-Step Verification (PIN) */}
            <section className="bg-white rounded-2xl border border-slate-200/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <KeyRound className="w-4 h-4 text-[#0066D6]" />
                  <span>{s.twoStep}</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    prefs.twoStepEnabled
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {prefs.twoStepEnabled ? "ON" : "OFF"}
                </span>
              </div>
              <p className="text-xs text-slate-500">{s.twoStepDesc}</p>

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
                className="flex gap-2"
              >
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinDraft}
                  onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ""))}
                  placeholder={s.enterPin}
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tabular-nums focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={pinDraft.length < 4}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0066D6] text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                >
                  {s.savePin}
                </button>
              </form>

              {prefs.twoStepEnabled && (
                <button
                  type="button"
                  onClick={async () => {
                    const updated = await authService.updateSecurityPin(token, false);
                    onUserUpdated(updated);
                  }}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  {s.turnOff}
                </button>
              )}
            </section>

            {/* End-to-End Encryption */}
            <section className="bg-blue-50/70 rounded-2xl border border-blue-100 p-4 flex items-start gap-3">
              <Lock className="w-5 h-5 text-[#0066D6] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-sm font-bold text-slate-900">{s.encryptionTitle}</div>
                <p className="text-xs text-slate-700 leading-relaxed">{s.encryptionDesc}</p>
              </div>
            </section>
          </div>
        </div>
      )}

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
                      ? "border-[#0066D6] text-[#0066D6]"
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
              <div className="px-6 py-16 text-center text-sm text-slate-500">
                {s.noFilesInTab}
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
                        className="w-10 h-10 rounded-full bg-[#0066D6] text-white flex items-center justify-center shrink-0"
                        aria-label="Play voice"
                      >
                        {playingFileId === item.id ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 ms-0.5" />
                        )}
                      </button>
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0066D6] flex items-center justify-center shrink-0">
                        <Folder className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {item.peerName} · {formatBytes(item.sizeBytes)} ·{" "}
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
            <div className="w-14 h-14 rounded-2xl bg-[#0066D6] text-white flex items-center justify-center mx-auto">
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
              onClick={handleNativeShare}
              className="w-full min-h-[46px] rounded-xl bg-[#0066D6] hover:bg-[#0055B8] text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              <Share2 className="w-4 h-4" />
              <span>{shareCopied ? s.linkCopied : s.shareLinkButton}</span>
            </button>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex items-center justify-center"
              >
                {s.whatsapp}
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(appShareUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0066D6] text-xs font-semibold flex items-center justify-center"
              >
                {s.facebook}
              </a>
              <a
                href={`sms:?body=${encodeURIComponent(shareText)}`}
                className="min-h-[44px] px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center"
              >
                {s.sms}
              </a>
            </div>

            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(appShareUrl).catch(() => {});
                setShareCopied(true);
                setTimeout(() => setShareCopied(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0066D6]"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{shareCopied ? s.linkCopied : s.copyLink}</span>
            </button>
          </div>
        </div>
      )}

      {/* 5. SWITCH ACCOUNT */}
      {subPage === "switch_account" && (
        <div className="flex-1 overflow-y-auto sur-scroll bg-[#F7F9FC] p-4 space-y-4 pb-safe">
          <div className="max-w-md mx-auto space-y-4">
            {/* Active Account Card */}
            <div className="bg-white rounded-2xl border border-blue-200 p-4 space-y-2">
              <div className="text-[11px] font-bold text-[#0066D6] uppercase tracking-wide">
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
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#0066D6] text-xs font-bold shrink-0">
                  {s.activeBadge}
                </span>
              </div>
            </div>

            {/* Accounts List */}
            <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
              <div className="px-4 py-2.5 text-xs font-bold text-slate-500 bg-slate-50/70">
                {s.accountsList}
              </div>
              {(linkedAccounts.length > 0 ? linkedAccounts : [user]).map((acc) => {
                const isCurrent = acc.id === user.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={isCurrent || saving}
                    onClick={async () => {
                      setError("");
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
                    className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-start transition-colors ${
                      isCurrent ? "bg-blue-50/40" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={acc.name} src={acc.avatar} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {acc.name}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                          {acc.phone}
                        </div>
                      </div>
                    </div>
                    {isCurrent ? (
                      <UserCheck className="w-4 h-4 text-[#0066D6] shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 rtl:rotate-180" />
                    )}
                  </button>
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
                className="w-full min-h-[46px] rounded-xl bg-[#0066D6] hover:bg-[#0055B8] text-white text-sm font-semibold flex items-center justify-center gap-2"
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
                  const formatted = formatPhoneE164(addAccCountry.dialCode, addAccPhone);
                  if (!isValidE164(formatted.e164)) {
                    setError(t.errors.invalidPhone);
                    return;
                  }
                  setSaving(true);
                  try {
                    const res = await authService.addLinkedAccount(token, {
                      name: addAccName.trim(),
                      countryCode: addAccCountry.dialCode,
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
                    className="min-h-[42px] rounded-xl bg-[#0066D6] text-white text-xs font-semibold disabled:opacity-50"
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
                  onSelect={(c) => setAddAccCountry(c)}
                  onClose={() => setAddAccPickerOpen(false)}
                />
              </form>
            )}
          </div>
        </div>
      )}

      {/* 6. HELP & FEEDBACK (intentionally kept completely empty) */}
      {subPage === "help_blank" && <div className="flex-1 bg-white" />}

      {/* 7. LOGOUT CONFIRMATION (Are you sure? Yes / No) */}
      {subPage === "logout_confirm" && (
        <div className="flex-1 bg-[#F7F9FC] flex items-center justify-center p-5 pb-safe">
          <div className="w-full max-w-xs bg-white rounded-3xl border border-slate-200/80 p-6 text-center space-y-5 shadow-xs">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <LogOut className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-lg text-slate-900">
                {s.logoutConfirm}
              </h3>
              <p className="text-xs text-slate-500">{user.phone}</p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSubPage("main")}
                className="min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold"
              >
                {s.no}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onLogout();
                  onClose();
                }}
                className="min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
              >
                {s.yes}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
