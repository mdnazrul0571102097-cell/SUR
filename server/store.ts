import fs from "fs";
import path from "path";
import crypto from "crypto";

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
export type MediaQuality = "normal" | "hd";
export type StatusType = "text" | "image" | "video" | "voice";
export type StatusPrivacy = "friends" | "public";
export type StatusBgStyle = "ocean" | "sunset" | "emerald" | "midnight" | "violet";

export const MEDIA_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;
export const STATUS_EXPIRY_MS = 24 * 60 * 60 * 1000;

export interface ReplyPreview {
  id: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  text: string;
}

export type AutoDeleteDuration = "off" | "24h" | "7d" | "30d";

export interface UserPreferences {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  chatBackground: ChatBackgroundId;
  chatFontSize: ChatFontSize;
  weakNetworkMode: boolean;
  lastSeenVisibility: PrivacyAudience;
  profilePhotoVisibility: PrivacyAudience;
  twoStepEnabled: boolean;
  translationVoiceGender?: "female" | "male";
  mutedConversationIds?: string[];
  privacyConversationIds?: string[];
  pinnedConversationIds?: string[];
  autoDeleteTimers?: Record<string, AutoDeleteDuration>;
  deletedContactIds?: string[];
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  soundEnabled: true,
  vibrationEnabled: true,
  chatBackground: "default",
  chatFontSize: "medium",
  weakNetworkMode: true,
  lastSeenVisibility: "everyone",
  profilePhotoVisibility: "everyone",
  twoStepEnabled: false,
  translationVoiceGender: "female",
  mutedConversationIds: [],
  privacyConversationIds: [],
  pinnedConversationIds: [],
  autoDeleteTimers: {},
  deletedContactIds: [],
};

export interface UserRecord {
  id: string;
  name: string;
  phone: string; // E.164 format e.g. +8801712345678
  countryCode: string; // e.g. +880
  avatar: string;
  status: string;
  preferredLanguage: LanguageCode;
  createdAt: number;
  lastSeenAt: number;
  preferences?: UserPreferences;
  twoStepPinHash?: string;
}

export interface GroupRecord {
  id: string;
  name: string;
  memberIds: string[];
  createdBy: string;
  createdAt: number;
}

export interface StatusPost {
  id: string;
  userId: string;
  userName: string;
  userAvatar: string;
  type: StatusType;
  text: string;
  mood?: string;
  bgStyle?: StatusBgStyle;
  mediaBase64?: string;
  mediaMimeType?: string;
  audioBase64?: string;
  audioMimeType?: string;
  durationSec?: number;
  sizeBytes?: number;
  privacy: StatusPrivacy;
  allowShare: boolean;
  createdAt: number;
  expiresAt: number;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  receiverId: string; // userId or groupId
  senderName?: string;
  isGroup?: boolean;
  type: MessageType;
  text: string;
  audioBase64?: string;
  audioMimeType?: string;
  durationSec?: number;
  mediaBase64?: string;
  mediaMimeType?: string;
  mediaQuality?: MediaQuality;
  viewOnce?: boolean;
  viewOnceViewed?: boolean;
  hasMedia?: boolean;
  mediaExpired?: boolean;
  expiresAt?: number;
  fileName?: string;
  fileSize?: number;
  location?: { lat: number; lng: number; label?: string };
  sharedContact?: { id: string; name: string; phone: string };
  callType?: "audio" | "video";
  replyTo?: ReplyPreview;
  forwarded?: boolean;
  status: MessageStatus;
  createdAt: number;
}

export interface SessionRecord {
  userId: string;
  createdAt: number;
  expiresAt: number;
}

export interface StoreData {
  users: Record<string, UserRecord>;
  phoneIndex: Record<string, string>;
  contacts: Record<string, string[]>;
  groups: Record<string, GroupRecord>;
  statuses: StatusPost[];
  messages: MessageRecord[];
  sessions: Record<string, SessionRecord>;
  blockedUsers?: Record<string, string[]>;
  deviceAccounts?: Record<string, string[]>;
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const STORE_PATH = path.resolve(DATA_DIR, "sur-store.json");

export function getConversationId(userA: string, userB: string): string {
  if (userB.startsWith("grp_")) return userB;
  if (userA.startsWith("grp_")) return userA;
  return [userA, userB].sort().join("__");
}

export function normalizePhoneE164(countryCode: string, rawPhone: string): string {
  const cleanCode = "+" + countryCode.replace(/\D/g, "");
  let localDigits = rawPhone.replace(/\D/g, "");
  localDigits = localDigits.replace(/^0+/, "");
  return `${cleanCode}${localDigits}`;
}

const SEEDED_USERS: UserRecord[] = [
  {
    id: "user_tariq_bd",
    name: "Tariq Rahman",
    phone: "+8801712345678",
    countryCode: "+880",
    avatar: "/src/assets/images/avatar_tariq_bd_1796391255501.jpg",
    status: "ঢাকা থেকে · SUR-এ যুক্ত আছি",
    preferredLanguage: "bn",
    createdAt: Date.now() - 86400000 * 5,
    lastSeenAt: Date.now() - 120000,
  },
  {
    id: "user_khalid_sa",
    name: "Khalid Al-Mansoor",
    phone: "+966501234567",
    countryCode: "+966",
    avatar: "/src/assets/images/avatar_khalid_sa_1796391254766.jpg",
    status: "متاح على SUR · الرياض",
    preferredLanguage: "ar",
    createdAt: Date.now() - 86400000 * 4,
    lastSeenAt: Date.now() - 60000,
  },
  {
    id: "user_priya_in",
    name: "Priya Sharma",
    phone: "+919876543210",
    countryCode: "+91",
    avatar: "/src/assets/images/avatar_priya_in_1796391254959.jpg",
    status: "Mumbai · Always happy to connect",
    preferredLanguage: "hi",
    createdAt: Date.now() - 86400000 * 3,
    lastSeenAt: Date.now() - 300000,
  },
  {
    id: "user_omar_ae",
    name: "Omar Al-Falasi",
    phone: "+971509876543",
    countryCode: "+971",
    avatar: "/src/assets/images/avatar_omar_ae_1796391254838.jpg",
    status: "Dubai · Ready to chat",
    preferredLanguage: "ar",
    createdAt: Date.now() - 86400000 * 2,
    lastSeenAt: Date.now() - 180000,
  },
];

function createSeededStatuses(): StatusPost[] {
  const now = Date.now();
  return [
    {
      id: "st_1",
      userId: "user_tariq_bd",
      userName: "Tariq Rahman",
      userAvatar: "/src/assets/images/avatar_tariq_bd_1796391255501.jpg",
      type: "text",
      text: "গ্রামের দুর্বল নেটেও SUR দারুণ ফাস্ট চলছে!",
      mood: "Happy",
      bgStyle: "ocean",
      privacy: "public",
      allowShare: true,
      createdAt: now - 1000 * 60 * 25,
      expiresAt: now - 1000 * 60 * 25 + STATUS_EXPIRY_MS,
    },
    {
      id: "st_2",
      userId: "user_khalid_sa",
      userName: "Khalid Al-Mansoor",
      userAvatar: "/src/assets/images/avatar_khalid_sa_1796391254766.jpg",
      type: "text",
      text: "مساء الخير للجميع من الرياض ☀️",
      mood: "Grateful",
      bgStyle: "sunset",
      privacy: "public",
      allowShare: true,
      createdAt: now - 1000 * 60 * 90,
      expiresAt: now - 1000 * 60 * 90 + STATUS_EXPIRY_MS,
    },
    {
      id: "st_3",
      userId: "user_priya_in",
      userName: "Priya Sharma",
      userAvatar: "/src/assets/images/avatar_priya_in_1796391254959.jpg",
      type: "text",
      text: "Good evening! Happy to connect across borders on SUR.",
      mood: "Travel",
      bgStyle: "emerald",
      privacy: "friends",
      allowShare: true,
      createdAt: now - 1000 * 60 * 180,
      expiresAt: now - 1000 * 60 * 180 + STATUS_EXPIRY_MS,
    },
  ];
}

function createInitialStore(): StoreData {
  const users: Record<string, UserRecord> = {};
  const phoneIndex: Record<string, string> = {};
  const contacts: Record<string, string[]> = {};

  for (const u of SEEDED_USERS) {
    users[u.id] = u;
    phoneIndex[u.phone] = u.id;
    contacts[u.id] = SEEDED_USERS.filter((other) => other.id !== u.id).map((o) => o.id);
  }

  return {
    users,
    phoneIndex,
    contacts,
    groups: {},
    statuses: createSeededStatuses(),
    messages: [],
    sessions: {},
    blockedUsers: {},
    deviceAccounts: {},
  };
}

class Store {
  private data: StoreData;

  constructor() {
    this.data = this.load();
    this.purgeExpiredMedia();
    this.purgeExpiredStatuses();
  }

  purgeExpiredStatuses(): boolean {
    const now = Date.now();
    const before = this.data.statuses.length;
    this.data.statuses = this.data.statuses.filter((st) => {
      const exp = st.expiresAt ?? st.createdAt + STATUS_EXPIRY_MS;
      return exp > now;
    });
    if (this.data.statuses.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  purgeExpiredMedia(): boolean {
    const now = Date.now();
    let changed = false;
    for (const msg of this.data.messages) {
      if (msg.type === "image" || msg.type === "video") {
        const exp = msg.expiresAt ?? msg.createdAt + MEDIA_EXPIRY_MS;
        if (msg.expiresAt !== exp) {
          msg.expiresAt = exp;
          changed = true;
        }
        if (exp <= now && !msg.mediaExpired) {
          delete msg.mediaBase64;
          msg.mediaExpired = true;
          msg.hasMedia = false;
          changed = true;
        }
      }
    }
    if (changed) {
      this.persist();
    }
    return changed;
  }

  toSafeMessageForClient(msg: MessageRecord): MessageRecord {
    if (msg.type === "image" || msg.type === "video") {
      const { mediaBase64, ...rest } = msg;
      return {
        ...rest,
        hasMedia: Boolean(mediaBase64) && !msg.mediaExpired,
        mediaExpired: Boolean(msg.mediaExpired),
        expiresAt: msg.expiresAt ?? msg.createdAt + MEDIA_EXPIRY_MS,
      };
    }
    return { ...msg };
  }

  private load(): StoreData {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, "utf-8");
        const parsed = JSON.parse(raw) as Partial<StoreData>;
        if (parsed && parsed.users && parsed.phoneIndex && parsed.contacts && Array.isArray(parsed.messages)) {
          return {
            users: parsed.users,
            phoneIndex: parsed.phoneIndex,
            contacts: parsed.contacts,
            groups: parsed.groups || {},
            statuses: Array.isArray(parsed.statuses)
              ? parsed.statuses.map((s) => ({
                  ...s,
                  type: s.type || "text",
                  privacy: s.privacy || "public",
                  allowShare: s.allowShare !== false,
                  expiresAt: s.expiresAt ?? s.createdAt + STATUS_EXPIRY_MS,
                }))
              : createSeededStatuses(),
            messages: parsed.messages,
            sessions: parsed.sessions || {},
            blockedUsers: parsed.blockedUsers || {},
            deviceAccounts: parsed.deviceAccounts || {},
          };
        }
      }
    } catch (err) {
      console.error("Failed to load store, creating fresh store:", err);
    }
    const fresh = createInitialStore();
    this.saveData(fresh);
    return fresh;
  }

  private saveData(data: StoreData): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tempPath = STORE_PATH + ".tmp";
      fs.writeFileSync(tempPath, JSON.stringify(data), "utf-8");
      fs.renameSync(tempPath, STORE_PATH);
    } catch (err) {
      console.error("Failed to persist store:", err);
    }
  }

  private persist(): void {
    this.saveData(this.data);
  }

  signInOrRegister(params: {
    name: string;
    countryCode: string;
    phone: string;
    preferredLanguage: LanguageCode;
  }): { user: UserRecord; isNew: boolean } {
    const existingId = this.data.phoneIndex[params.phone];
    if (existingId && this.data.users[existingId]) {
      const existing = this.data.users[existingId];
      existing.name = params.name.trim() || existing.name;
      existing.preferredLanguage = params.preferredLanguage || existing.preferredLanguage;
      existing.lastSeenAt = Date.now();
      this.persist();
      return { user: existing, isNew: false };
    }

    const userId = "usr_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    const now = Date.now();
    const newUser: UserRecord = {
      id: userId,
      name: params.name.trim(),
      phone: params.phone,
      countryCode: params.countryCode,
      avatar: "",
      status: "Available on SUR",
      preferredLanguage: params.preferredLanguage,
      createdAt: now,
      lastSeenAt: now,
    };

    this.data.users[userId] = newUser;
    this.data.phoneIndex[params.phone] = userId;
    this.data.contacts[userId] = SEEDED_USERS.map((u) => u.id);
    for (const seeded of SEEDED_USERS) {
      if (!this.data.contacts[seeded.id]) {
        this.data.contacts[seeded.id] = [];
      }
      if (!this.data.contacts[seeded.id].includes(userId)) {
        this.data.contacts[seeded.id].push(userId);
      }
    }

    // Starter welcome messages + missed call pill examples
    const starterMessages: Array<{
      sender: UserRecord;
      type?: MessageType;
      callType?: "audio" | "video";
      text: string;
      offsetMs: number;
    }> = [
      {
        sender: SEEDED_USERS[1],
        type: "missed_call",
        callType: "audio",
        text: "Missed Audio Call",
        offsetMs: 60000 * 14,
      },
      {
        sender: SEEDED_USERS[1],
        text: "السلام عليكم! أهلاً بك في تطبيق SUR. كيف حالك اليوم؟",
        offsetMs: 60000 * 5,
      },
      {
        sender: SEEDED_USERS[0],
        type: "missed_call",
        callType: "audio",
        text: "Missed Audio Call",
        offsetMs: 86400000 + 60000 * 30,
      },
      {
        sender: SEEDED_USERS[0],
        text: "হ্যালো! SUR অ্যাপে স্বাগতম। কেমন আছো?",
        offsetMs: 60000 * 65,
      },
      {
        sender: SEEDED_USERS[2],
        text: "नमस्ते! SUR पर आपका स्वागत है। संदेश अनुवाद करके देखें।",
        offsetMs: 86400000,
      },
      {
        sender: SEEDED_USERS[3],
        text: "Thanks! Sounds good, talk to you on SUR.",
        offsetMs: 86400000 * 2,
      },
    ];

    for (const item of starterMessages) {
      this.data.messages.push({
        id: "msg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12),
        conversationId: getConversationId(item.sender.id, userId),
        senderId: item.sender.id,
        receiverId: userId,
        type: item.type || "text",
        callType: item.callType,
        text: item.text,
        status: "delivered",
        createdAt: now - item.offsetMs,
      });
    }

    // Also add user to a clean starter Design Team group
    const teamId = "grp_team_" + userId.slice(4, 10);
    this.data.groups[teamId] = {
      id: teamId,
      name: "SUR Global Group",
      memberIds: [userId, "user_tariq_bd", "user_priya_in", "user_omar_ae"],
      createdBy: "user_tariq_bd",
      createdAt: now - 86400000 * 2,
    };
    this.data.messages.push({
      id: "msg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12),
      conversationId: teamId,
      senderId: "user_tariq_bd",
      senderName: "Tariq Rahman",
      receiverId: teamId,
      isGroup: true,
      type: "text",
      text: "Updated the design, let us know what you think!",
      status: "delivered",
      createdAt: now - 86400000 * 1.5,
    });

    this.persist();
    return { user: newUser, isNew: true };
  }

  getUserById(userId: string): UserRecord | undefined {
    return this.data.users[userId];
  }

  getGroupById(groupId: string): GroupRecord | undefined {
    return this.data.groups[groupId];
  }

  createGroup(creatorId: string, name: string, memberIds: string[]): GroupRecord {
    const id = "grp_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    const uniqueMembers = Array.from(new Set([creatorId, ...memberIds])).filter(
      (uid) => Boolean(this.data.users[uid])
    );
    const group: GroupRecord = {
      id,
      name: name.trim().slice(0, 60),
      memberIds: uniqueMembers,
      createdBy: creatorId,
      createdAt: Date.now(),
    };
    this.data.groups[id] = group;
    const creator = this.data.users[creatorId];
    this.data.messages.push({
      id: "msg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12),
      conversationId: id,
      senderId: creatorId,
      senderName: creator?.name || "Member",
      receiverId: id,
      isGroup: true,
      type: "text",
      text: `${creator?.name || "Someone"} created "${group.name}"`,
      status: "delivered",
      createdAt: Date.now(),
    });
    this.persist();
    return group;
  }

  addGroupMembers(
    requesterId: string,
    groupId: string,
    memberIds: string[]
  ): { group?: GroupRecord; noticeMessage?: MessageRecord; error?: string } {
    const group = this.data.groups[groupId];
    if (!group || !group.memberIds.includes(requesterId)) {
      return { error: "Group not found." };
    }
    const addedNames: string[] = [];
    for (const uid of memberIds) {
      if (
        typeof uid === "string" &&
        this.data.users[uid] &&
        !group.memberIds.includes(uid)
      ) {
        group.memberIds.push(uid);
        addedNames.push(this.data.users[uid].name);
      }
    }
    if (addedNames.length === 0) {
      return { group };
    }
    const requester = this.data.users[requesterId];
    const noticeMessage: MessageRecord = {
      id: "msg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12),
      conversationId: groupId,
      senderId: requesterId,
      senderName: requester?.name || "Member",
      receiverId: groupId,
      isGroup: true,
      type: "text",
      text: `${requester?.name || "Member"} added ${addedNames.join(", ")}`,
      status: "delivered",
      createdAt: Date.now(),
    };
    this.data.messages.push(noticeMessage);
    this.persist();
    return { group, noticeMessage };
  }

  updateUser(
    userId: string,
    updates: Partial<Pick<UserRecord, "name" | "status" | "avatar" | "preferredLanguage">>
  ): UserRecord | undefined {
    const user = this.data.users[userId];
    if (!user) return undefined;
    if (typeof updates.name === "string" && updates.name.trim()) {
      user.name = updates.name.trim().slice(0, 60);
    }
    if (typeof updates.status === "string") {
      user.status = updates.status.trim().slice(0, 120);
    }
    if (typeof updates.avatar === "string") {
      user.avatar = updates.avatar;
    }
    if (
      updates.preferredLanguage &&
      ["en", "bn", "ar", "ur", "hi", "es"].includes(updates.preferredLanguage)
    ) {
      user.preferredLanguage = updates.preferredLanguage;
    }
    user.lastSeenAt = Date.now();
    this.persist();
    return user;
  }

  getAllOtherUsers(excludeUserId: string): UserRecord[] {
    return Object.values(this.data.users)
      .filter((u) => u.id !== excludeUserId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  updateUserPhone(
    userId: string,
    countryCode: string,
    e164Phone: string
  ): { user?: UserRecord; error?: string } {
    const user = this.data.users[userId];
    if (!user) return { error: "User not found." };
    const existingOwner = this.data.phoneIndex[e164Phone];
    if (existingOwner && existingOwner !== userId) {
      return { error: "This phone number is already linked to another SUR account." };
    }
    if (this.data.phoneIndex[user.phone] === userId) {
      delete this.data.phoneIndex[user.phone];
    }
    user.countryCode = countryCode;
    user.phone = e164Phone;
    user.lastSeenAt = Date.now();
    this.data.phoneIndex[e164Phone] = userId;
    this.persist();
    return { user };
  }

  searchUsersByPhone(query: string, excludeUserId: string): UserRecord[] {
    const cleaned = query.trim();
    if (!cleaned) return [];
    const cleanedLower = cleaned.toLowerCase();
    const digitsOnly = cleaned.replace(/\D/g, "");
    const results: UserRecord[] = [];
    for (const user of Object.values(this.data.users)) {
      if (user.id === excludeUserId) continue;
      if (
        user.id.toLowerCase() === cleanedLower ||
        user.phone === cleaned ||
        user.phone.includes(cleaned) ||
        (digitsOnly.length >= 4 && user.phone.replace(/\D/g, "").includes(digitsOnly))
      ) {
        results.push(user);
      }
    }
    return results.slice(0, 20);
  }

  toPublicUser(user: UserRecord): Omit<UserRecord, "twoStepPinHash"> {
    const { twoStepPinHash: _omitted, ...safe } = user;
    return {
      ...safe,
      preferences: {
        ...DEFAULT_USER_PREFERENCES,
        ...(safe.preferences || {}),
      },
    };
  }

  applyPrivacyView(
    viewerId: string,
    target: UserRecord,
    online: boolean
  ): Omit<UserRecord, "twoStepPinHash"> & { online: boolean } {
    const safe = this.toPublicUser(target);
    if (viewerId === target.id) {
      return { ...safe, online };
    }
    const prefs = safe.preferences || DEFAULT_USER_PREFERENCES;
    const isContact = (this.data.contacts[target.id] || []).includes(viewerId);
    const canSeeLastSeen =
      prefs.lastSeenVisibility === "everyone" ||
      (prefs.lastSeenVisibility === "contacts" && isContact);
    const canSeePhoto =
      prefs.profilePhotoVisibility === "everyone" ||
      (prefs.profilePhotoVisibility === "contacts" && isContact);

    return {
      ...safe,
      avatar: canSeePhoto ? safe.avatar : "",
      lastSeenAt: canSeeLastSeen ? safe.lastSeenAt : 0,
      online: canSeeLastSeen ? online : false,
    };
  }

  updatePreferences(
    userId: string,
    updates: Partial<UserPreferences>
  ): Omit<UserRecord, "twoStepPinHash"> | undefined {
    const user = this.data.users[userId];
    if (!user) return undefined;
    const current: UserPreferences = {
      ...DEFAULT_USER_PREFERENCES,
      ...(user.preferences || {}),
    };

    if (typeof updates.soundEnabled === "boolean") current.soundEnabled = updates.soundEnabled;
    if (typeof updates.vibrationEnabled === "boolean") current.vibrationEnabled = updates.vibrationEnabled;
    if (typeof updates.weakNetworkMode === "boolean") current.weakNetworkMode = updates.weakNetworkMode;
    if (
      updates.chatBackground &&
      [
        "default",
        "soft_blue",
        "cool_gray",
        "mint_tint",
        "warm_sand",
        "soft_lavender",
        "ocean_wave",
        "soft_dots",
        "solid_blue",
        "solid_teal",
        "solid_plum",
        "solid_slate",
        "floral_blossom",
        "floral_botanical",
        "floral_lavender",
        "floral_rose",
        "custom",
      ].includes(updates.chatBackground)
    ) {
      current.chatBackground = updates.chatBackground;
    }
    if (
      updates.chatFontSize &&
      ["small", "medium", "large"].includes(updates.chatFontSize)
    ) {
      current.chatFontSize = updates.chatFontSize;
    }
    if (
      updates.lastSeenVisibility &&
      ["everyone", "contacts", "nobody"].includes(updates.lastSeenVisibility)
    ) {
      current.lastSeenVisibility = updates.lastSeenVisibility;
    }
    if (
      updates.profilePhotoVisibility &&
      ["everyone", "contacts", "nobody"].includes(updates.profilePhotoVisibility)
    ) {
      current.profilePhotoVisibility = updates.profilePhotoVisibility;
    }
    if (Array.isArray(updates.mutedConversationIds)) {
      current.mutedConversationIds = Array.from(
        new Set(
          updates.mutedConversationIds
            .filter((id): id is string => typeof id === "string" && id.trim().length > 0 && id.length <= 64)
            .slice(0, 100)
        )
      );
    }
    if (Array.isArray(updates.privacyConversationIds)) {
      current.privacyConversationIds = Array.from(
        new Set(
          updates.privacyConversationIds
            .filter((id): id is string => typeof id === "string" && id.trim().length > 0 && id.length <= 64)
            .slice(0, 100)
        )
      );
    }
    if (Array.isArray(updates.pinnedConversationIds)) {
      current.pinnedConversationIds = Array.from(
        new Set(
          updates.pinnedConversationIds
            .filter((id): id is string => typeof id === "string" && id.trim().length > 0 && id.length <= 64)
            .slice(0, 50)
        )
      );
    }
    if (Array.isArray(updates.deletedContactIds)) {
      current.deletedContactIds = Array.from(
        new Set(
          updates.deletedContactIds
            .filter((id): id is string => typeof id === "string" && id.trim().length > 0 && id.length <= 64)
            .slice(0, 200)
        )
      );
    }
    if (updates.autoDeleteTimers && typeof updates.autoDeleteTimers === "object") {
      const cleanTimers: Record<string, AutoDeleteDuration> = {};
      for (const [k, v] of Object.entries(updates.autoDeleteTimers)) {
        if (
          typeof k === "string" &&
          k.trim().length > 0 &&
          k.length <= 64 &&
          (v === "off" || v === "24h" || v === "7d" || v === "30d")
        ) {
          cleanTimers[k] = v;
        }
      }
      current.autoDeleteTimers = cleanTimers;
    }

    if (
      updates.translationVoiceGender === "male" ||
      updates.translationVoiceGender === "female"
    ) {
      current.translationVoiceGender = updates.translationVoiceGender;
    }

    user.preferences = current;
    this.persist();
    return this.toPublicUser(user);
  }

  setTwoStepVerification(
    userId: string,
    enabled: boolean,
    pin?: string
  ): { user?: Omit<UserRecord, "twoStepPinHash">; error?: string } {
    const user = this.data.users[userId];
    if (!user) return { error: "User not found." };
    const current: UserPreferences = {
      ...DEFAULT_USER_PREFERENCES,
      ...(user.preferences || {}),
    };

    if (enabled) {
      if (typeof pin === "string" && pin.trim().length > 0) {
        if (!/^\d{4,6}$/.test(pin.trim())) {
          return { error: "PIN must be 4 to 6 digits." };
        }
        const salt = crypto.randomBytes(16).toString("hex");
        const hash = crypto.scryptSync(pin.trim(), salt, 32).toString("hex");
        user.twoStepPinHash = `${salt}:${hash}`;
      } else if (!user.twoStepPinHash) {
        return { error: "Please enter a 4 to 6 digit PIN." };
      }
      current.twoStepEnabled = true;
    } else {
      current.twoStepEnabled = false;
    }

    user.preferences = current;
    this.persist();
    return { user: this.toPublicUser(user) };
  }

  blockUser(userId: string, targetId: string): boolean {
    if (!this.data.users[userId] || !this.data.users[targetId] || userId === targetId) {
      return false;
    }
    if (!this.data.blockedUsers) this.data.blockedUsers = {};
    if (!this.data.blockedUsers[userId]) this.data.blockedUsers[userId] = [];
    if (!this.data.blockedUsers[userId].includes(targetId)) {
      this.data.blockedUsers[userId].push(targetId);
      this.persist();
    }
    return true;
  }

  unblockUser(userId: string, targetId: string): boolean {
    if (!this.data.blockedUsers?.[userId]) return false;
    const before = this.data.blockedUsers[userId].length;
    this.data.blockedUsers[userId] = this.data.blockedUsers[userId].filter(
      (id) => id !== targetId
    );
    if (this.data.blockedUsers[userId].length !== before) {
      this.persist();
    }
    return true;
  }

  getBlockedUsers(userId: string): Array<Omit<UserRecord, "twoStepPinHash">> {
    const ids = this.data.blockedUsers?.[userId] || [];
    return ids
      .map((id) => this.data.users[id])
      .filter((u): u is UserRecord => Boolean(u))
      .map((u) => this.toPublicUser(u));
  }

  isBlockedBetween(userA: string, userB: string): boolean {
    const aBlocks = this.data.blockedUsers?.[userA] || [];
    const bBlocks = this.data.blockedUsers?.[userB] || [];
    return aBlocks.includes(userB) || bBlocks.includes(userA);
  }

  getUserFiles(userId: string): {
    files: Array<{
      id: string;
      category: "photos" | "voice" | "videos" | "documents";
      peerId: string;
      peerName: string;
      title: string;
      mimeType?: string;
      sizeBytes: number;
      durationSec?: number;
      audioBase64?: string;
      createdAt: number;
    }>;
    storageBytes: number;
  } {
    this.purgeExpiredMedia();
    const userGroupIds = new Set(
      Object.values(this.data.groups)
        .filter((g) => g.memberIds.includes(userId))
        .map((g) => g.id)
    );

    let storageBytes = 0;
    const files: Array<{
      id: string;
      category: "photos" | "voice" | "videos" | "documents";
      peerId: string;
      peerName: string;
      title: string;
      mimeType?: string;
      sizeBytes: number;
      durationSec?: number;
      audioBase64?: string;
      createdAt: number;
    }> = [];

    for (const msg of this.data.messages) {
      const involvesUser = msg.isGroup
        ? userGroupIds.has(msg.receiverId)
        : msg.senderId === userId || msg.receiverId === userId;
      if (!involvesUser) continue;

      const textBytes = Buffer.byteLength(msg.text || "", "utf8");
      const rawAudioBytes = msg.audioBase64
        ? Math.floor((msg.audioBase64.length * 3) / 4)
        : 0;
      const rawMediaBytes = msg.mediaBase64
        ? Math.floor((msg.mediaBase64.length * 3) / 4)
        : 0;
      storageBytes += textBytes + rawAudioBytes + rawMediaBytes;

      const peerId = msg.isGroup
        ? msg.receiverId
        : msg.senderId === userId
          ? msg.receiverId
          : msg.senderId;
      const peerName = msg.isGroup
        ? this.data.groups[msg.receiverId]?.name || "Group"
        : this.data.users[peerId]?.name || "SUR Friend";

      if (msg.type === "voice" && msg.audioBase64) {
        files.push({
          id: msg.id,
          category: "voice",
          peerId,
          peerName,
          title: msg.text?.trim() || `Voice (${msg.durationSec || 1}s)`,
          mimeType: msg.audioMimeType || "audio/webm",
          sizeBytes: rawAudioBytes,
          durationSec: msg.durationSec || 1,
          audioBase64: msg.audioBase64,
          createdAt: msg.createdAt,
        });
      } else if (msg.type === "image" && msg.mediaBase64) {
        files.push({
          id: msg.id,
          category: "photos",
          peerId,
          peerName,
          title: msg.fileName || "Photo",
          mimeType: msg.mediaMimeType || "image/jpeg",
          sizeBytes: rawMediaBytes,
          createdAt: msg.createdAt,
        });
      } else if (msg.type === "video" && msg.mediaBase64) {
        files.push({
          id: msg.id,
          category: "videos",
          peerId,
          peerName,
          title: msg.fileName || "Video",
          mimeType: msg.mediaMimeType || "video/mp4",
          sizeBytes: rawMediaBytes,
          createdAt: msg.createdAt,
        });
      } else if (msg.type === "file" && msg.mediaBase64) {
        files.push({
          id: msg.id,
          category: "documents",
          peerId,
          peerName,
          title: msg.fileName || "Document",
          mimeType: msg.mediaMimeType || "application/octet-stream",
          sizeBytes: msg.fileSize || rawMediaBytes,
          createdAt: msg.createdAt,
        });
      }
    }

    files.sort((a, b) => b.createdAt - a.createdAt);
    return { files, storageBytes };
  }

  clearChatHistory(userId: string, peerId: string): boolean {
    const convId = getConversationId(userId, peerId);
    const before = this.data.messages.length;
    this.data.messages = this.data.messages.filter((m) => m.conversationId !== convId);
    if (this.data.messages.length !== before) {
      this.persist();
    }
    return true;
  }

  deleteUserFileMessage(userId: string, messageId: string): boolean {
    const idx = this.data.messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return false;
    const msg = this.data.messages[idx];
    const isGroupMember =
      msg.isGroup && this.data.groups[msg.receiverId]?.memberIds.includes(userId);
    const canDelete =
      msg.senderId === userId || msg.receiverId === userId || Boolean(isGroupMember);
    if (!canDelete) return false;

    this.data.messages.splice(idx, 1);
    this.persist();
    return true;
  }

  deleteSingleMessage(
    userId: string,
    messageId: string
  ): { deleted: boolean; message?: MessageRecord } {
    const idx = this.data.messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return { deleted: false };
    const msg = this.data.messages[idx];
    const isGroupMember =
      msg.isGroup && this.data.groups[msg.receiverId]?.memberIds.includes(userId);
    const canDelete =
      msg.senderId === userId || msg.receiverId === userId || Boolean(isGroupMember);
    if (!canDelete) return { deleted: false };

    this.data.messages.splice(idx, 1);
    this.persist();
    return { deleted: true, message: msg };
  }

  getMessageMedia(
    userId: string,
    messageId: string
  ):
    | { status: 404; error: string }
    | { status: 410; error: string; mediaExpired: true }
    | {
        status: 200;
        mediaBase64: string;
        mediaMimeType?: string;
        fileName?: string;
        fileSize?: number;
        mediaQuality?: MediaQuality;
        expiresAt?: number;
      } {
    this.purgeExpiredMedia();
    const msg = this.data.messages.find((m) => m.id === messageId);
    if (!msg) return { status: 404, error: "Message not found." };
    const isGroupMember =
      msg.isGroup && this.data.groups[msg.receiverId]?.memberIds.includes(userId);
    const canView =
      msg.senderId === userId || msg.receiverId === userId || Boolean(isGroupMember);
    if (!canView) return { status: 404, error: "Message not found." };

    if (msg.mediaExpired || !msg.mediaBase64) {
      return {
        status: 410,
        error: "This photo or video expired after 30 days and was deleted from the server.",
        mediaExpired: true,
      };
    }

    return {
      status: 200,
      mediaBase64: msg.mediaBase64,
      mediaMimeType: msg.mediaMimeType,
      fileName: msg.fileName,
      fileSize: msg.fileSize,
      mediaQuality: msg.mediaQuality,
      expiresAt: msg.expiresAt,
    };
  }

  linkAccountToDevice(deviceId: string, userId: string): void {
    if (!deviceId || !this.data.users[userId]) return;
    if (!this.data.deviceAccounts) this.data.deviceAccounts = {};
    if (!this.data.deviceAccounts[deviceId]) this.data.deviceAccounts[deviceId] = [];
    if (!this.data.deviceAccounts[deviceId].includes(userId)) {
      this.data.deviceAccounts[deviceId].push(userId);
      this.persist();
    }
  }

  isUserLinkedToDevice(deviceId: string | undefined, userId: string): boolean {
    if (!deviceId || !this.data.deviceAccounts?.[deviceId]) return false;
    return this.data.deviceAccounts[deviceId].includes(userId);
  }

  getLinkedUsersForDevice(
    deviceId: string | undefined,
    activeUserId: string
  ): Array<Omit<UserRecord, "twoStepPinHash">> {
    const ids = new Set<string>([activeUserId]);
    if (deviceId && this.data.deviceAccounts?.[deviceId]) {
      for (const uid of this.data.deviceAccounts[deviceId]) {
        if (this.data.users[uid]) ids.add(uid);
      }
    }
    return Array.from(ids)
      .map((id) => this.data.users[id])
      .filter((u): u is UserRecord => Boolean(u))
      .map((u) => this.toPublicUser(u));
  }

  addContact(userId: string, contactId: string): boolean {
    if (!this.data.users[userId] || !this.data.users[contactId] || userId === contactId) {
      return false;
    }
    if (!this.data.contacts[userId]) this.data.contacts[userId] = [];
    if (!this.data.contacts[contactId]) this.data.contacts[contactId] = [];

    if (!this.data.contacts[userId].includes(contactId)) {
      this.data.contacts[userId].push(contactId);
    }
    if (!this.data.contacts[contactId].includes(userId)) {
      this.data.contacts[contactId].push(userId);
    }
    this.persist();
    return true;
  }

  getContactsForUser(userId: string): Array<{
    user: UserRecord;
    isGroup?: boolean;
    memberCount?: number;
    lastMessage: MessageRecord | null;
    unreadCount: number;
  }> {
    const contactIds = new Set(this.data.contacts[userId] || []);
    for (const msg of this.data.messages) {
      if (msg.isGroup) continue;
      if (msg.senderId === userId) contactIds.add(msg.receiverId);
      if (msg.receiverId === userId) contactIds.add(msg.senderId);
    }

    const list: Array<{
      user: UserRecord;
      isGroup?: boolean;
      memberCount?: number;
      lastMessage: MessageRecord | null;
      unreadCount: number;
    }> = [];

    for (const cid of contactIds) {
      const peer = this.data.users[cid];
      if (!peer) continue;
      const convId = getConversationId(userId, cid);
      const convMsgs = this.data.messages.filter((m) => m.conversationId === convId);
      const lastMessage = convMsgs.length > 0 ? convMsgs[convMsgs.length - 1] : null;
      const unreadCount = convMsgs.filter((m) => m.receiverId === userId && m.status !== "seen").length;
      list.push({ user: peer, isGroup: false, lastMessage, unreadCount });
    }

    // Add groups where user is a member
    for (const grp of Object.values(this.data.groups)) {
      if (!grp.memberIds.includes(userId)) continue;
      const convMsgs = this.data.messages.filter((m) => m.conversationId === grp.id);
      const lastMessage = convMsgs.length > 0 ? convMsgs[convMsgs.length - 1] : null;
      const unreadCount = convMsgs.filter((m) => m.senderId !== userId && m.status !== "seen").length;
      const syntheticGroupUser: UserRecord = {
        id: grp.id,
        name: grp.name,
        phone: `${grp.memberIds.length} members`,
        countryCode: "",
        avatar: "",
        status: `${grp.memberIds.length} members`,
        preferredLanguage: "en",
        createdAt: grp.createdAt,
        lastSeenAt: grp.createdAt,
      };
      list.push({
        user: syntheticGroupUser,
        isGroup: true,
        memberCount: grp.memberIds.length,
        lastMessage,
        unreadCount,
      });
    }

    list.sort((a, b) => {
      const timeA = a.lastMessage ? a.lastMessage.createdAt : a.user.createdAt;
      const timeB = b.lastMessage ? b.lastMessage.createdAt : b.user.createdAt;
      return timeB - timeA;
    });

    return list;
  }

  getMessagesBetween(userId: string, peerId: string): MessageRecord[] {
    this.purgeExpiredMedia();
    const convId = getConversationId(userId, peerId);
    return this.data.messages
      .filter((m) => m.conversationId === convId)
      .map((m) => this.toSafeMessageForClient(m));
  }

  addMessage(msg: Omit<MessageRecord, "id" | "conversationId" | "createdAt">): MessageRecord {
    const isGroup = msg.receiverId.startsWith("grp_");
    const sender = this.data.users[msg.senderId];
    const createdAt = Date.now();
    const isPhotoOrVideo = msg.type === "image" || msg.type === "video";
    const record: MessageRecord = {
      ...msg,
      senderName: sender?.name,
      isGroup,
      id: "msg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12),
      conversationId: getConversationId(msg.senderId, msg.receiverId),
      createdAt,
      mediaQuality: isPhotoOrVideo ? (msg.mediaQuality === "hd" ? "hd" : "normal") : undefined,
      mediaExpired: isPhotoOrVideo ? false : undefined,
      expiresAt: isPhotoOrVideo ? createdAt + MEDIA_EXPIRY_MS : undefined,
    };
    this.data.messages.push(record);
    if (!isGroup) {
      this.addContact(msg.senderId, msg.receiverId);
    }
    this.persist();
    return record;
  }

  markMessagesSeen(viewerId: string, peerId: string): string[] {
    const convId = getConversationId(viewerId, peerId);
    const updatedIds: string[] = [];
    for (const msg of this.data.messages) {
      if (
        msg.conversationId === convId &&
        msg.senderId !== viewerId &&
        msg.status !== "seen"
      ) {
        msg.status = "seen";
        updatedIds.push(msg.id);
      }
    }
    if (updatedIds.length > 0) {
      this.persist();
    }
    return updatedIds;
  }

  markMessagesDeliveredForUser(userId: string): Array<{ senderId: string; messageIds: string[] }> {
    const bySender: Record<string, string[]> = {};
    for (const msg of this.data.messages) {
      if (msg.receiverId === userId && msg.status === "sent") {
        msg.status = "delivered";
        if (!bySender[msg.senderId]) bySender[msg.senderId] = [];
        bySender[msg.senderId].push(msg.id);
      }
    }
    const entries = Object.entries(bySender).map(([senderId, messageIds]) => ({ senderId, messageIds }));
    if (entries.length > 0) {
      this.persist();
    }
    return entries;
  }

  getStatusesForUser(userId: string): StatusPost[] {
    this.purgeExpiredStatuses();
    const myContacts = new Set(this.data.contacts[userId] || []);
    return this.data.statuses
      .filter((st) => {
        if (st.userId === userId) return true;
        if (this.isBlockedBetween(userId, st.userId)) return false;
        const authorContacts = this.data.contacts[st.userId] || [];
        return myContacts.has(st.userId) || authorContacts.includes(userId);
      })
      .map((st) => {
        const author = this.data.users[st.userId];
        return {
          ...st,
          userName: author?.name || st.userName,
          userAvatar: author?.avatar ?? st.userAvatar,
          expiresAt: st.expiresAt ?? st.createdAt + STATUS_EXPIRY_MS,
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 60);
  }

  addStatus(
    userId: string,
    payload: {
      type: StatusType;
      text: string;
      mood?: string;
      bgStyle?: StatusBgStyle;
      mediaBase64?: string;
      mediaMimeType?: string;
      audioBase64?: string;
      audioMimeType?: string;
      durationSec?: number;
      sizeBytes?: number;
      privacy: StatusPrivacy;
      allowShare: boolean;
    }
  ): StatusPost {
    const user = this.data.users[userId];
    const createdAt = Date.now();
    const post: StatusPost = {
      id: "st_" + crypto.randomUUID().replace(/-/g, "").slice(0, 10),
      userId,
      userName: user?.name || "SUR User",
      userAvatar: user?.avatar || "",
      type: payload.type,
      text: payload.text.trim().slice(0, 300),
      mood: payload.mood?.trim().slice(0, 40) || undefined,
      bgStyle: payload.bgStyle,
      mediaBase64: payload.mediaBase64,
      mediaMimeType: payload.mediaMimeType,
      audioBase64: payload.audioBase64,
      audioMimeType: payload.audioMimeType,
      durationSec: payload.durationSec,
      sizeBytes: payload.sizeBytes,
      privacy: payload.privacy === "public" ? "public" : "friends",
      allowShare: payload.allowShare !== false,
      createdAt,
      expiresAt: createdAt + STATUS_EXPIRY_MS,
    };
    this.data.statuses.unshift(post);
    this.persist();
    return post;
  }

  deleteStatus(userId: string, statusId: string): boolean {
    const idx = this.data.statuses.findIndex(
      (s) => s.id === statusId && s.userId === userId
    );
    if (idx === -1) return false;
    this.data.statuses.splice(idx, 1);
    this.persist();
    return true;
  }

  createSession(userId: string): string {
    const token = crypto.randomBytes(32).toString("hex");
    const now = Date.now();
    // Clean expired sessions opportunistically
    for (const [key, sess] of Object.entries(this.data.sessions)) {
      if (sess.expiresAt <= now) {
        delete this.data.sessions[key];
      }
    }
    this.data.sessions[token] = {
      userId,
      createdAt: now,
      expiresAt: now + 1000 * 60 * 60 * 24 * 30, // 30 days
    };
    this.persist();
    return token;
  }

  getUserIdBySessionToken(token: string | undefined): string | null {
    if (!token || typeof token !== "string") return null;
    const sess = this.data.sessions[token];
    if (!sess) return null;
    if (sess.expiresAt <= Date.now()) {
      delete this.data.sessions[token];
      this.persist();
      return null;
    }
    return this.data.users[sess.userId] ? sess.userId : null;
  }

  deleteSession(token: string | undefined): void {
    if (!token || typeof token !== "string") return;
    if (this.data.sessions[token]) {
      delete this.data.sessions[token];
      this.persist();
    }
  }
}

export const store = new Store();
