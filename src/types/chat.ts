export type LanguageCode = "en" | "bn" | "ar" | "ur" | "hi" | "es";
export type MessageStatus = "sent" | "delivered" | "seen";
export type MessageType =
  | "text"
  | "voice"
  | "image"
  | "video"
  | "file"
  | "location"
  | "contact"
  | "missed_call";
export type TabKey = "chats" | "status" | "search";

export type PrivacyAudience = "everyone" | "contacts" | "nobody";
export type ChatBackgroundId =
  | "default"
  | "soft_blue"
  | "cool_gray"
  | "mint_tint"
  | "warm_sand"
  | "soft_lavender"
  | "ocean_wave"
  | "soft_dots"
  | "solid_blue"
  | "solid_teal"
  | "solid_plum"
  | "solid_slate"
  | "floral_blossom"
  | "floral_botanical"
  | "floral_lavender"
  | "floral_rose"
  | "custom";
export type ChatFontSize = "small" | "medium" | "large";
export type CallRingtoneId =
  | "sur_chime"
  | "classic_ring"
  | "soft_marimba"
  | "crystal_bell"
  | "gentle_pulse"
  | "custom";
export type MessageToneId =
  | "sur_note"
  | "crystal_drop"
  | "feather_chime"
  | "crisp_snap"
  | "soft_bubble"
  | "custom";
export type AutoDownloadMode = "wifi" | "mobile" | "never";
export type FileCategory = "photos" | "voice" | "videos" | "documents";
export type TranslationVoiceGender = "female" | "male";
export type AutoDeleteDuration = "off" | "on_exit" | "24h" | "7d" | "30d";

export type AppLockMethod = "pin" | "pattern";

export type AuthVerificationMode = "direct_phone" | "otp_sms";

export interface AuthVerificationMeta {
  mode: AuthVerificationMode;
  otpVerified: boolean;
  verifiedPhone: string;
  phoneVerifiedAt?: number;
  verifiedDeviceId?: string;
  provider: "phone_direct" | "firebase_phone_otp";
}

export interface ActiveSessionInfo {
  id: string;
  sessionNonce?: string;
  deviceLabel: string;
  deviceModel?: string;
  platform: string;
  osVersion?: string;
  browser: string;
  clientType?: "app" | "browser";
  appVersion?: string;
  status?: "active" | "logged_out";
  online?: boolean;
  isRevoked?: boolean;
  createdAt: number;
  lastActiveAt: number;
}

export interface UserPreferences {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  callSoundEnabled?: boolean;
  callVibrationEnabled?: boolean;
  callRingtone?: CallRingtoneId;
  customCallRingtoneName?: string;
  messageTone?: MessageToneId;
  customMessageToneName?: string;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  chatBackground: ChatBackgroundId;
  customWallpaperName?: string;
  chatBackgroundByPeer?: Record<string, ChatBackgroundId>;
  customWallpaperNameByPeer?: Record<string, string>;
  chatFontSize: ChatFontSize;
  weakNetworkMode: boolean;
  autoDownloadMedia?: AutoDownloadMode;
  autoClearCache?: boolean;
  lastSeenVisibility: PrivacyAudience;
  profilePhotoVisibility: PrivacyAudience;
  whoCanCallMe?: PrivacyAudience;
  readReceiptsEnabled?: boolean;
  appLockEnabled?: boolean;
  appLockMethod?: AppLockMethod;
  appLockDigest?: string;
  hiddenLockEnabled?: boolean;
  hiddenLockMethod?: AppLockMethod;
  hiddenLockDigest?: string;
  activeSessions?: ActiveSessionInfo[];
  revokedSessionIds?: string[];
  activeSessionNonce?: string;
  activeSessionDeviceId?: string;
  activeSessionStartedAt?: number;
  authVerification?: AuthVerificationMeta;
  twoStepEnabled: boolean;
  translationLanguage?: LanguageCode;
  translationVoiceGender?: TranslationVoiceGender;
  autoTranslateIncoming?: boolean;
  mutedConversationIds?: string[];
  privacyConversationIds?: string[];
  pinnedConversationIds?: string[];
  hiddenConversationIds?: string[];
  autoDeleteTimers?: Record<string, AutoDeleteDuration>;
  deletedContactIds?: string[];
  dismissedChatIds?: Record<string, number>;
  fcmToken?: string;
  fcmTokenUpdatedAt?: number;
}

export interface User {
  id: string;
  name: string;
  phone: string; // E.164 format e.g. +8801712345678
  countryCode: string;
  avatar: string;
  status: string;
  preferredLanguage: LanguageCode;
  createdAt: number;
  lastSeenAt: number;
  online?: boolean;
  lastSeenVisibility?: PrivacyAudience;
  profilePhotoVisibility?: PrivacyAudience;
  whoCanCallMe?: PrivacyAudience;
  privacyContactIds?: string[];
  preferences?: UserPreferences;
}

export interface UserFileItem {
  id: string;
  category: FileCategory;
  peerId: string;
  peerName: string;
  title: string;
  mimeType?: string;
  sizeBytes: number;
  durationSec?: number;
  audioBase64?: string;
  mediaBase64?: string;
  createdAt: number;
}

export interface SharedLocation {
  lat: number;
  lng: number;
  label?: string;
}

export interface SharedContact {
  id: string;
  name: string;
  phone: string;
}

export type MediaQuality = "normal" | "hd";

export interface ReplyPreview {
  id: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  text: string;
  thumbDataUrl?: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  receiverId: string;
  senderName?: string;
  isGroup?: boolean;
  type: MessageType;
  text: string;
  audioBase64?: string;
  audioUrl?: string;
  audioMimeType?: string;
  durationSec?: number;
  mediaBase64?: string;
  mediaUrl?: string;
  mediaMimeType?: string;
  mediaQuality?: MediaQuality;
  viewOnce?: boolean;
  viewOnceViewed?: boolean;
  hasMedia?: boolean;
  mediaExpired?: boolean;
  expiresAt?: number;
  fileName?: string;
  fileSize?: number;
  location?: SharedLocation;
  sharedContact?: SharedContact;
  callType?: "audio" | "video";
  replyTo?: ReplyPreview;
  forwarded?: boolean;
  isPrivate?: boolean;
  reactions?: Record<string, string>;
  status: MessageStatus;
  createdAt: number;
  pendingSync?: boolean;
}

export interface ContactItem {
  user: User;
  isGroup?: boolean;
  memberCount?: number;
  lastMessage: Pick<
    Message,
    | "id"
    | "senderId"
    | "receiverId"
    | "senderName"
    | "isGroup"
    | "type"
    | "text"
    | "durationSec"
    | "callType"
    | "fileName"
    | "isPrivate"
    | "status"
    | "createdAt"
  > | null;
  unreadCount: number;
}

export interface GroupDetails {
  id: string;
  name: string;
  avatar: string;
  createdBy: string;
  createdAt: number;
  memberIds: string[];
  members: User[];
}

export type StatusType = "text" | "image" | "video" | "voice";
export type StatusPrivacy = "friends" | "public";
export type StatusFontStyle = "bold" | "thin" | "handwriting";
export type StatusBgStyle =
  | "ocean"
  | "sunset"
  | "emerald"
  | "midnight"
  | "violet"
  | "sur_blue"
  | "white"
  | "black"
  | "coral"
  | "soft_peach"
  | "soft_lavender"
  | "soft_mint";

export interface StatusPost {
  id: string;
  userId: string;
  userName: string;
  userAvatar: string;
  type: StatusType;
  text: string;
  mood?: string;
  bgStyle?: StatusBgStyle;
  fontStyle?: StatusFontStyle;
  mediaUrl?: string;
  mediaBase64?: string;
  mediaMimeType?: string;
  audioUrl?: string;
  audioBase64?: string;
  audioMimeType?: string;
  repostedFrom?: string;
  durationSec?: number;
  sizeBytes?: number;
  privacy: StatusPrivacy;
  allowShare: boolean;
  createdAt: number;
  expiresAt: number;
}

export interface AuthSession {
  user: User;
  token: string;
  isNew: boolean;
}

export interface TextTranslationResult {
  detectedLanguage: string;
  translatedText: string;
}

export interface VoiceTranslationResult {
  transcript: string;
  detectedLanguage: string;
  translatedText: string;
  translatedAudioBase64?: string;
  translatedAudioMimeType?: string;
}

export interface CountryOption {
  iso: string;
  name: string;
  nativeName: string;
  dialCode: string;
  flag: string;
  example: string;
}
