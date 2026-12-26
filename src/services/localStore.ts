import { getDemoStatuses, getDemoUsers } from "./demoContacts";
import type {
  AuthSession,
  AutoDeleteDuration,
  ContactItem,
  GroupDetails,
  LanguageCode,
  MediaQuality,
  Message,
  ReplyPreview,
  StatusBgStyle,
  StatusPost,
  StatusPrivacy,
  StatusType,
  TextTranslationResult,
  User,
  UserFileItem,
  UserPreferences,
  VoiceTranslationResult,
} from "../types/chat";
import {
  getGroupPhoto,
  removeGroupPhoto,
  saveGroupPhoto,
} from "../utils/groupPhotoStore";
import {
  formatCountryPhoneError,
  validatePhoneForCountry,
} from "../utils/phone";
import {
  claimSingleActiveSession,
  generateLoginSessionNonce,
  getDeviceSessionId,
  isCurrentSessionRevoked,
  setLocalSessionNonce,
  upsertActiveSession,
} from "../utils/deviceSession";
import type { SignInParams } from "./authService";

const LOCAL_STORE_KEY = "sur_local_store_v1";
const REPORTS_STORAGE_KEY = "sur_user_reports_v1";
const MEDIA_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;
const STATUS_EXPIRY_MS = 24 * 60 * 60 * 1000;
const AUTO_DELETE_MS: Partial<Record<AutoDeleteDuration, number>> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

interface LocalGroup {
  id: string;
  name: string;
  avatar?: string;
  memberIds: string[];
  createdBy: string;
  createdAt: number;
}

interface LocalSession {
  userId: string;
  deviceId?: string;
  createdAt: number;
  expiresAt: number;
}

interface LocalUser extends User {
  twoStepPin?: string;
}

interface LocalStoreData {
  users: Record<string, LocalUser>;
  phoneIndex: Record<string, string>;
  contacts: Record<string, string[]>;
  groups: Record<string, LocalGroup>;
  statuses: StatusPost[];
  messages: Message[];
  sessions: Record<string, LocalSession>;
  blockedUsers: Record<string, string[]>;
  deviceAccounts: string[];
}

const DEFAULT_PREFERENCES: UserPreferences = {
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
  appLockDigest: "",
  hiddenLockEnabled: false,
  hiddenLockMethod: "pin",
  hiddenLockDigest: "",
  activeSessions: [],
  revokedSessionIds: [],
  twoStepEnabled: false,
  translationVoiceGender: "female",
  autoTranslateIncoming: false,
  mutedConversationIds: [],
  privacyConversationIds: [],
  pinnedConversationIds: [],
  hiddenConversationIds: [],
  autoDeleteTimers: {},
  deletedContactIds: [],
};

const SEEDED_USERS: LocalUser[] = getDemoUsers();

const BUILTIN_TRANSLATIONS: Record<string, Partial<Record<LanguageCode, string>>> = {
  "السلام عليكم! أهلاً بك في تطبيق SUR. كيف حالك اليوم؟": {
    bn: "আসসালামু আলাইকুম! SUR অ্যাপে স্বাগতম। আজ আপনি কেমন আছেন?",
    en: "Peace be upon you! Welcome to SUR. How are you today?",
    hi: "अस्सलामु अलैकुम! SUR में आपका स्वागत है। आज आप कैसे हैं?",
    ur: "السلام علیکم! SUR میں خوش آمدید۔ آج آپ کیسے ہیں؟",
    es: "¡La paz sea contigo! Bienvenido a SUR. ¿Cómo estás hoy?",
  },
  "হ্যালো! SUR অ্যাপে স্বাগতম। কেমন আছো?": {
    en: "Hello! Welcome to SUR. How are you?",
    ar: "مرحباً! أهلاً بك في SUR. كيف حالك؟",
    hi: "नमस्ते! SUR ऐप में स्वागत है। कैसे हैं आप?",
    ur: "ہیلو! SUR ایپ میں خوش آمدید۔ کیسے ہیں آپ؟",
    es: "¡Hola! Bienvenido a SUR. ¿Cómo estás?",
  },
  "नमस्ते! SUR पर आपका स्वागत है। संदेश अनुवाद करके देखें।": {
    bn: "নমস্কার! SUR-এ স্বাগতম। মেসেজ অনুবাদ করে দেখুন।",
    en: "Hello! Welcome to SUR. Try translating this message.",
    ar: "مرحباً! أهلاً بك في SUR. جرّب ترجمة هذه الرسالة.",
    ur: "نمستے! SUR پر خوش آمدید۔ پیغام ترجمہ کر کے دیکھیں۔",
    es: "¡Hola! Bienvenido a SUR. Prueba traducir este mensaje.",
  },
  "Thanks! Sounds good, talk to you on SUR.": {
    bn: "ধন্যবাদ! দারুণ, SUR-এ কথা হবে।",
    ar: "شكراً! يبدو رائعاً، نتحدث على SUR.",
    hi: "धन्यवाद! बढ़िया, SUR पर बात करते हैं।",
    ur: "شکریہ! اچھا لگا، SUR پر بات ہوتی ہے۔",
    es: "¡Gracias! Suena bien, hablamos por SUR.",
  },
  "السلام علیکم! SUR پر بات کر کے اچھا لگا۔": {
    bn: "আসসালামু আলাইকুম! SUR-এ কথা বলে ভালো লাগলো।",
    en: "Peace be upon you! Nice chatting on SUR.",
    ar: "وعليكم السلام! سعيد بالتحدث معك على SUR.",
    hi: "अस्सलामु अलैकुम! SUR पर बात करके अच्छा लगा।",
    es: "¡Hola! Qué gusto hablar contigo en SUR.",
  },
};

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

function getConversationId(userA: string, userB: string): string {
  if (userB.startsWith("grp_")) return userB;
  if (userA.startsWith("grp_")) return userA;
  return [userA, userB].sort().join("__");
}

function createInitialStore(): LocalStoreData {
  const users: Record<string, LocalUser> = {};
  const phoneIndex: Record<string, string> = {};
  const contacts: Record<string, string[]> = {};

  for (const u of SEEDED_USERS) {
    users[u.id] = { ...u };
    phoneIndex[u.phone] = u.id;
    contacts[u.id] = SEEDED_USERS.filter((o) => o.id !== u.id).map((o) => o.id);
  }

  return {
    users,
    phoneIndex,
    contacts,
    groups: {},
    statuses: getDemoStatuses(),
    messages: [],
    sessions: {},
    blockedUsers: {},
    deviceAccounts: [],
  };
}

function toPublicUser(user: LocalUser): User {
  const { twoStepPin: _pin, ...rest } = user;
  const prefs = {
    ...DEFAULT_PREFERENCES,
    ...(rest.preferences || {}),
  };
  return {
    ...rest,
    lastSeenVisibility: prefs.lastSeenVisibility,
    profilePhotoVisibility: prefs.profilePhotoVisibility,
    whoCanCallMe: prefs.whoCanCallMe ?? "everyone",
    ...(Array.isArray(rest.privacyContactIds)
      ? { privacyContactIds: rest.privacyContactIds }
      : {}),
    preferences: prefs,
  };
}

function toSafeMessage(msg: Message): Message {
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

class LocalSurStore {
  private load(): LocalStoreData {
    try {
      if (typeof localStorage === "undefined") {
        return createInitialStore();
      }
      const raw = localStorage.getItem(LOCAL_STORE_KEY);
      const fresh = createInitialStore();
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
          if (parsed && parsed.users && parsed.phoneIndex) {
            const avatarBySeedId: Record<string, string> = {};
            for (const u of SEEDED_USERS) {
              avatarBySeedId[u.id] = u.avatar;
              if (!parsed.users[u.id]) {
                parsed.users[u.id] = { ...u };
                parsed.phoneIndex[u.phone] = u.id;
              }
              if (u.avatar && !parsed.users[u.id].avatar) {
                parsed.users[u.id].avatar = u.avatar;
              }
            }
            if (!parsed.contacts) {
              parsed.contacts = {};
            }
            const seedIds = new Set(SEEDED_USERS.map((u) => u.id));
            const existingMsgs = Array.isArray(parsed.messages) ? parsed.messages : [];
            const now = Date.now();
            for (const [uid] of Object.entries(parsed.users)) {
              const list = Array.isArray(parsed.contacts[uid]) ? parsed.contacts[uid] : [];
              for (const seed of SEEDED_USERS) {
                if (seed.id !== uid && !list.includes(seed.id)) {
                  list.push(seed.id);
                }
              }
              parsed.contacts[uid] = list;
              if (!seedIds.has(uid)) {
                const fatima = SEEDED_USERS.find((u) => u.id === "user_fatima_pk");
                if (fatima) {
                  const convId = getConversationId(fatima.id, uid);
                  if (!existingMsgs.some((m) => m.conversationId === convId)) {
                    existingMsgs.push({
                      id: makeId("msg"),
                      conversationId: convId,
                      senderId: fatima.id,
                      receiverId: uid,
                      type: "text",
                      text: "السلام علیکم! SUR پر بات کر کے اچھا لگا۔",
                      status: "delivered",
                      createdAt: now - 60000 * 240,
                    });
                  }
                }
              }
            }
            const fallbackStatuses = getDemoStatuses();
            return {
              users: parsed.users,
              phoneIndex: parsed.phoneIndex,
              contacts: parsed.contacts || fresh.contacts,
              groups: parsed.groups || {},
              statuses: Array.isArray(parsed.statuses) && parsed.statuses.length > 0
                ? parsed.statuses.map((s) => ({
                    ...s,
                    userAvatar: avatarBySeedId[s.userId] || s.userAvatar,
                  }))
                : fallbackStatuses,
              messages: existingMsgs,
              sessions: parsed.sessions || {},
              blockedUsers: parsed.blockedUsers || {},
              deviceAccounts: Array.isArray(parsed.deviceAccounts) ? parsed.deviceAccounts : [],
            };
          }
        } catch {
          // Fallback to fresh store
        }
      }
      this.save(fresh);
      return fresh;
    } catch {
      const fresh = createInitialStore();
      this.save(fresh);
      return fresh;
    }
  }

  private save(data: LocalStoreData): void {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(data));
    } catch {
      // Storage quota exceeded: trim heavy media payloads from oldest messages and retry
      try {
        for (const msg of data.messages) {
          if (msg.mediaBase64) {
            delete msg.mediaBase64;
            msg.hasMedia = false;
            break;
          }
        }
        localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(data));
      } catch {
        // Ignore if storage unavailable
      }
    }
  }

  private requireUser(data: LocalStoreData, token: string): LocalUser {
    const sess = data.sessions[token];
    if (!sess || sess.expiresAt <= Date.now()) {
      throw new Error("Authentication required.");
    }
    const user = data.users[sess.userId];
    if (!user) {
      throw new Error("Authentication required.");
    }
    return user;
  }

  private purgeExpired(data: LocalStoreData): boolean {
    const now = Date.now();
    let changed = false;
    const beforeStatuses = data.statuses.length;
    data.statuses = data.statuses.filter(
      (s) => (s.expiresAt ?? s.createdAt + STATUS_EXPIRY_MS) > now
    );
    if (data.statuses.length !== beforeStatuses) changed = true;

    for (const msg of data.messages) {
      if (msg.type === "image" || msg.type === "video" || msg.type === "voice") {
        const exp = msg.expiresAt ?? msg.createdAt + MEDIA_EXPIRY_MS;
        if (exp <= now && !msg.mediaExpired) {
          delete msg.mediaBase64;
          delete msg.audioBase64;
          msg.mediaExpired = true;
          msg.hasMedia = false;
          changed = true;
        }
      }
    }
    return changed;
  }

  restoreSession(token?: string | null): AuthSession | null {
    if (!token) return null;
    const data = this.load();
    const sess = data.sessions[token];
    if (!sess || sess.expiresAt <= Date.now()) {
      return null;
    }
    const user = data.users[sess.userId];
    if (!user) return null;
    if (isCurrentSessionRevoked(user.preferences)) {
      delete data.sessions[token];
      this.save(data);
      return null;
    }
    const now = Date.now();
    user.lastSeenAt = now;
    const revoked = user.preferences?.revokedSessionIds || [];
    user.preferences = {
      ...DEFAULT_PREFERENCES,
      ...(user.preferences || {}),
      activeSessions: upsertActiveSession(user.preferences?.activeSessions, revoked, now),
    };
    this.save(data);
    return {
      user: toPublicUser(user),
      token,
      isNew: false,
    };
  }

  signInWithPhone(params: SignInParams): AuthSession {
    const cleanName = params.name.trim();
    if (!cleanName || cleanName.length > 60) {
      throw new Error("Please enter a valid display name.");
    }
    const cleanCode = params.countryCode.trim();
    if (!/^\+\d{1,4}$/.test(cleanCode)) {
      throw new Error("Please select a valid country code.");
    }
    const phoneCheck = validatePhoneForCountry(
      cleanCode,
      params.rawPhone,
      params.countryIso
    );
    if (!phoneCheck.valid) {
      throw new Error(
        formatCountryPhoneError(phoneCheck, params.preferredLanguage || "en")
      );
    }
    const { e164 } = phoneCheck;

    const data = this.load();
    const now = Date.now();
    const indexedId = data.phoneIndex[e164];
    const matchedUser =
      (indexedId && data.users[indexedId]) ||
      Object.values(data.users).find((u) => u.phone === e164);
    let user: LocalUser;
    let isNew = false;

    if (matchedUser) {
      user = matchedUser;
      data.phoneIndex[e164] = matchedUser.id;
      const isGenericName = /^sur\s*user$/i.test(cleanName);
      user.name =
        !isGenericName && cleanName
          ? cleanName.slice(0, 60)
          : user.name || cleanName;
      user.countryCode = cleanCode || user.countryCode;
      user.preferredLanguage = params.preferredLanguage || user.preferredLanguage;
      user.lastSeenAt = now;
    } else {
      isNew = true;
      const userId = makeId("usr");
      user = {
        id: userId,
        name: cleanName,
        phone: e164,
        countryCode: cleanCode,
        avatar: "",
        status: "Available on SUR",
        preferredLanguage: params.preferredLanguage || "en",
        createdAt: now,
        lastSeenAt: now,
        preferences: { ...DEFAULT_PREFERENCES },
      };
      data.users[userId] = user;
      data.phoneIndex[e164] = userId;
      data.contacts[userId] = SEEDED_USERS.map((u) => u.id);

      const starterMessages: Array<{
        sender: LocalUser;
        type?: Message["type"];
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
        {
          sender: SEEDED_USERS[4],
          text: "السلام علیکم! SUR پر بات کر کے اچھا لگا۔",
          offsetMs: 60000 * 240,
        },
      ];

      for (const item of starterMessages) {
        data.messages.push({
          id: makeId("msg"),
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

      const teamId = `grp_team_${userId.slice(4, 10)}`;
      data.groups[teamId] = {
        id: teamId,
        name: "SUR Global Group",
        memberIds: [userId, "user_tariq_bd", "user_priya_in", "user_omar_ae"],
        createdBy: "user_tariq_bd",
        createdAt: now - 86400000 * 2,
      };
      data.messages.push({
        id: makeId("msg"),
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
    }

    // Single active SUR account per phone: keep only the active account to prevent multi-session conflicts
    data.deviceAccounts = [user.id];

    const deviceId = getDeviceSessionId();
    const sessionNonce = generateLoginSessionNonce();
    setLocalSessionNonce(sessionNonce);

    // Invalidate all previous sessions for this user (single active device per phone number)
    for (const [tokKey, existingSess] of Object.entries(data.sessions)) {
      if (existingSess.userId === user.id || existingSess.deviceId === deviceId) {
        delete data.sessions[tokKey];
      }
    }

    const singleClaim = claimSingleActiveSession(
      user.preferences?.activeSessions,
      user.preferences?.revokedSessionIds,
      sessionNonce,
      now
    );
    user.preferences = {
      ...DEFAULT_PREFERENCES,
      ...(user.preferences || {}),
      activeSessions: singleClaim.activeSessions,
      revokedSessionIds: singleClaim.revokedSessionIds,
      activeSessionDeviceId: singleClaim.activeSessionDeviceId,
      activeSessionNonce: singleClaim.activeSessionNonce,
      activeSessionStartedAt: singleClaim.activeSessionStartedAt,
      authVerification: {
        mode: "direct_phone",
        otpVerified: user.preferences?.authVerification?.otpVerified ?? false,
        verifiedPhone: e164,
        verifiedDeviceId: deviceId,
        provider: "phone_direct",
      },
    };

    const token = makeId("local_tok");
    data.sessions[token] = {
      userId: user.id,
      deviceId,
      createdAt: now,
      expiresAt: now + 1000 * 60 * 60 * 24 * 30,
    };
    this.save(data);
    try {
      if (typeof BroadcastChannel !== "undefined") {
        const bc = new BroadcastChannel("sur_session_sync_v1");
        bc.postMessage({ type: "session_claimed", userId: user.id, deviceId, sessionNonce });
        bc.close();
      }
    } catch {
      // Ignore BroadcastChannel restriction
    }

    return {
      user: toPublicUser(user),
      token,
      isNew,
    };
  }

  signOut(token?: string): void {
    if (!token) return;
    const data = this.load();
    const sess = data.sessions[token];
    if (sess) {
      const user = data.users[sess.userId];
      if (user?.preferences) {
        const deviceId = sess.deviceId || getDeviceSessionId();
        if (user.preferences.activeSessions) {
          user.preferences.activeSessions = user.preferences.activeSessions.filter(
            (s) => s.id !== deviceId
          );
        }
        if (user.preferences.activeSessionDeviceId === deviceId) {
          user.preferences.activeSessionDeviceId = "";
          user.preferences.activeSessionNonce = "";
        }
      }
      delete data.sessions[token];
      this.save(data);
    }
  }

  deleteAccount(tokenOrUserId?: string, matchPhone?: string): void {
    const data = this.load();
    let targetUserId = "";
    if (tokenOrUserId && data.sessions[tokenOrUserId]) {
      targetUserId = data.sessions[tokenOrUserId].userId;
    } else if (tokenOrUserId && data.users[tokenOrUserId]) {
      targetUserId = tokenOrUserId;
    } else if (matchPhone && data.phoneIndex[matchPhone]) {
      targetUserId = data.phoneIndex[matchPhone];
    }

    const userRecord = targetUserId ? data.users[targetUserId] : undefined;
    const cleanPhone = matchPhone || userRecord?.phone;

    if (cleanPhone && data.phoneIndex[cleanPhone]) {
      delete data.phoneIndex[cleanPhone];
    }

    if (targetUserId) {
      delete data.users[targetUserId];
      delete data.contacts[targetUserId];
      delete data.blockedUsers[targetUserId];

      for (const [ownerId, list] of Object.entries(data.contacts)) {
        if (Array.isArray(list)) {
          data.contacts[ownerId] = list.filter((id) => id !== targetUserId);
        }
      }
      for (const [ownerId, list] of Object.entries(data.blockedUsers)) {
        if (Array.isArray(list)) {
          data.blockedUsers[ownerId] = list.filter((id) => id !== targetUserId);
        }
      }

      data.messages = data.messages.filter(
        (m) => m.senderId !== targetUserId && m.receiverId !== targetUserId
      );
      data.statuses = data.statuses.filter((s) => s.userId !== targetUserId);

      for (const [gid, grp] of Object.entries(data.groups)) {
        const remaining = (grp.memberIds || []).filter((id) => id !== targetUserId);
        if (remaining.length === 0) {
          delete data.groups[gid];
          data.messages = data.messages.filter((m) => m.conversationId !== gid);
        } else {
          grp.memberIds = remaining;
        }
      }

      for (const [tokKey, sess] of Object.entries(data.sessions)) {
        if (sess.userId === targetUserId || tokKey === tokenOrUserId) {
          delete data.sessions[tokKey];
        }
      }

      data.deviceAccounts = (data.deviceAccounts || []).filter(
        (id) => id !== targetUserId
      );
    } else if (tokenOrUserId && data.sessions[tokenOrUserId]) {
      delete data.sessions[tokenOrUserId];
    }

    this.save(data);
  }

  updateProfile(
    token: string,
    updates: Partial<Pick<User, "name" | "status" | "avatar" | "preferredLanguage">>
  ): User {
    const data = this.load();
    const user = this.requireUser(data, token);
    if (typeof updates.name === "string" && updates.name.trim()) {
      user.name = updates.name.trim().slice(0, 60);
    }
    if (typeof updates.status === "string") {
      user.status = updates.status.trim().slice(0, 120) || "Available on SUR";
    }
    if (typeof updates.avatar === "string") {
      user.avatar = updates.avatar;
    }
    if (updates.preferredLanguage) {
      user.preferredLanguage = updates.preferredLanguage;
    }
    user.lastSeenAt = Date.now();
    this.save(data);
    return toPublicUser(user);
  }

  updatePhone(
    token: string,
    countryCode: string,
    rawPhone: string,
    countryIso?: string
  ): User {
    const data = this.load();
    const user = this.requireUser(data, token);
    const phoneCheck = validatePhoneForCountry(
      countryCode.trim(),
      rawPhone,
      countryIso
    );
    if (!phoneCheck.valid) {
      throw new Error(
        formatCountryPhoneError(phoneCheck, user.preferredLanguage || "en")
      );
    }
    const { e164 } = phoneCheck;
    const takenBy = data.phoneIndex[e164];
    if (takenBy && takenBy !== user.id) {
      throw new Error("This phone number is already registered with another SUR account.");
    }
    delete data.phoneIndex[user.phone];
    user.countryCode = countryCode.trim();
    user.phone = e164;
    data.phoneIndex[e164] = user.id;
    this.save(data);
    return toPublicUser(user);
  }

  updatePreferences(token: string, updates: Partial<UserPreferences>): User {
    const data = this.load();
    const user = this.requireUser(data, token);
    user.preferences = {
      ...DEFAULT_PREFERENCES,
      ...(user.preferences || {}),
      ...updates,
    };
    user.lastSeenVisibility = user.preferences.lastSeenVisibility;
    user.profilePhotoVisibility = user.preferences.profilePhotoVisibility;
    user.whoCanCallMe = user.preferences.whoCanCallMe ?? "everyone";
    user.privacyContactIds = [...(data.contacts[user.id] || [])];
    this.save(data);
    return toPublicUser(user);
  }

  hasTwoStepPin(token: string): boolean {
    const data = this.load();
    const user = this.requireUser(data, token);
    return Boolean(user.preferences?.twoStepEnabled && user.twoStepPin);
  }

  verifyTwoStepPin(token: string, pin: string): boolean {
    const data = this.load();
    const user = this.requireUser(data, token);
    if (!user.twoStepPin) return true;
    const trimmed = pin.trim();
    if (!trimmed) return false;
    return user.twoStepPin === trimmed;
  }

  updateSecurityPin(
    token: string,
    twoStepEnabled: boolean,
    pin?: string,
    currentPin?: string
  ): User {
    const data = this.load();
    const user = this.requireUser(data, token);
    if (user.preferences?.twoStepEnabled && user.twoStepPin && typeof currentPin === "string") {
      if (currentPin.trim() !== user.twoStepPin) {
        throw new Error("Current PIN does not match.");
      }
    }
    if (twoStepEnabled) {
      if (pin && !/^\d{4,6}$/.test(pin.trim())) {
        throw new Error("PIN must be 4 to 6 digits.");
      }
      if (!pin && !user.twoStepPin) {
        throw new Error("Please enter a 4 to 6 digit PIN.");
      }
      if (pin) user.twoStepPin = pin.trim();
    } else {
      delete user.twoStepPin;
    }
    user.preferences = {
      ...DEFAULT_PREFERENCES,
      ...(user.preferences || {}),
      twoStepEnabled,
    };
    this.save(data);
    return toPublicUser(user);
  }

  private broadcastSessionSync(): void {
    try {
      if (typeof BroadcastChannel !== "undefined") {
        const bc = new BroadcastChannel("sur_session_sync_v1");
        bc.postMessage({ type: "sessions_updated", at: Date.now() });
        bc.close();
      }
    } catch {
      // Ignore BroadcastChannel errors
    }
  }

  getSessionUser(token: string): User | null {
    const data = this.load();
    const sess = data.sessions[token];
    if (!sess) return null;
    const user = data.users[sess.userId];
    return user ? toPublicUser(user) : null;
  }

  touchActiveSession(token: string): User | null {
    const data = this.load();
    const sess = data.sessions[token];
    if (!sess) return null;
    const user = data.users[sess.userId];
    if (!user) return null;
    const now = Date.now();
    const prefs = { ...DEFAULT_PREFERENCES, ...(user.preferences || {}) };
    prefs.activeSessions = upsertActiveSession(
      prefs.activeSessions,
      prefs.revokedSessionIds,
      now
    );
    user.preferences = prefs;
    user.lastSeenAt = now;
    this.save(data);
    this.broadcastSessionSync();
    return toPublicUser(user);
  }

  terminateSession(token: string, targetSessionId: string): User {
    const data = this.load();
    const user = this.requireUser(data, token);
    const currentDeviceId = getDeviceSessionId();
    if (targetSessionId === currentDeviceId) {
      return toPublicUser(user);
    }
    const prefs = { ...DEFAULT_PREFERENCES, ...(user.preferences || {}) };
    prefs.activeSessions = (prefs.activeSessions || []).filter(
      (s) => s.id !== targetSessionId
    );
    prefs.revokedSessionIds = Array.from(
      new Set([...(prefs.revokedSessionIds || []), targetSessionId])
    ).slice(-30);
    for (const [tok, sess] of Object.entries(data.sessions)) {
      if (sess.userId === user.id && sess.deviceId === targetSessionId) {
        delete data.sessions[tok];
      }
    }
    user.preferences = prefs;
    this.save(data);
    this.broadcastSessionSync();
    return toPublicUser(user);
  }

  terminateOtherSessions(token: string): User {
    const data = this.load();
    const user = this.requireUser(data, token);
    const currentDeviceId = getDeviceSessionId();
    const prefs = { ...DEFAULT_PREFERENCES, ...(user.preferences || {}) };
    const removedIds = (prefs.activeSessions || [])
      .filter((s) => s.id !== currentDeviceId)
      .map((s) => s.id);
    const remaining = (prefs.activeSessions || []).filter(
      (s) => s.id === currentDeviceId
    );
    prefs.revokedSessionIds = Array.from(
      new Set([...(prefs.revokedSessionIds || []), ...removedIds])
    ).slice(-30);
    prefs.activeSessions = upsertActiveSession(
      remaining,
      prefs.revokedSessionIds,
      Date.now()
    );
    for (const [tok, sess] of Object.entries(data.sessions)) {
      if (sess.userId === user.id && tok !== token && sess.deviceId !== currentDeviceId) {
        delete data.sessions[tok];
      }
    }
    user.preferences = prefs;
    this.save(data);
    this.broadcastSessionSync();
    return toPublicUser(user);
  }

  getLinkedAccounts(token: string): User[] {
    const data = this.load();
    const active = this.requireUser(data, token);
    const ids = Array.from(new Set([active.id, ...data.deviceAccounts]));
    return ids
      .map((id) => data.users[id])
      .filter((u): u is LocalUser => Boolean(u))
      .map(toPublicUser);
  }

  addLinkedAccount(_token: string, params: SignInParams): AuthSession & { accounts: User[] } {
    const session = this.signInWithPhone(params);
    const accounts = this.getLinkedAccounts(session.token);
    return { ...session, accounts };
  }

  switchLinkedAccount(token: string, targetUserId: string): { user: User; token: string } {
    const data = this.load();
    this.requireUser(data, token);
    const target = data.users[targetUserId];
    if (!target) {
      throw new Error("Account not found.");
    }
    const newToken = makeId("local_tok");
    const now = Date.now();
    data.sessions[newToken] = {
      userId: target.id,
      createdAt: now,
      expiresAt: now + 1000 * 60 * 60 * 24 * 30,
    };
    this.save(data);
    return { user: toPublicUser(target), token: newToken };
  }

  removeLinkedAccount(token: string, targetUserId: string): User[] {
    const data = this.load();
    const active = this.requireUser(data, token);
    if (targetUserId === active.id) {
      throw new Error("Cannot remove the currently active account.");
    }
    data.deviceAccounts = data.deviceAccounts.filter((id) => id !== targetUserId);
    this.save(data);
    return this.getLinkedAccounts(token);
  }

  fetchContacts(token: string): ContactItem[] {
    const data = this.load();
    const me = this.requireUser(data, token);
    const deletedSet = new Set(me.preferences?.deletedContactIds || []);
    const pinnedSet = new Set(me.preferences?.pinnedConversationIds || []);
    const privacySet = new Set(me.preferences?.privacyConversationIds || []);
    const timers = me.preferences?.autoDeleteTimers || {};
    let purgedAny = this.purgeExpired(data);

    const now = Date.now();
    for (const [peerId, dur] of Object.entries(timers)) {
      const durMs = dur ? AUTO_DELETE_MS[dur] || 0 : 0;
      if (privacySet.has(peerId) && durMs > 0) {
        const convId = getConversationId(me.id, peerId);
        const cutoff = now - durMs;
        const before = data.messages.length;
        data.messages = data.messages.filter(
          (m) => !(m.conversationId === convId && Boolean(m.isPrivate) && m.createdAt <= cutoff)
        );
        if (data.messages.length !== before) purgedAny = true;
      }
    }
    if (purgedAny) {
      this.save(data);
    }

    const contactIds = new Set(data.contacts[me.id] || []);
    for (const msg of data.messages) {
      if (msg.isGroup) continue;
      if (msg.senderId === me.id) contactIds.add(msg.receiverId);
      if (msg.receiverId === me.id) contactIds.add(msg.senderId);
    }

    const list: ContactItem[] = [];
    for (const cid of contactIds) {
      if (deletedSet.has(cid)) continue;
      const peer = data.users[cid];
      if (!peer) continue;
      const convId = getConversationId(me.id, cid);
      const convMsgs = data.messages.filter((m) => m.conversationId === convId);
      const lastMessage = convMsgs.length > 0 ? convMsgs[convMsgs.length - 1] : null;
      const unreadCount = convMsgs.filter(
        (m) => m.receiverId === me.id && m.status !== "seen"
      ).length;
      list.push({
        user: toPublicUser(peer),
        isGroup: false,
        lastMessage,
        unreadCount,
      });
    }

    for (const grp of Object.values(data.groups)) {
      if (!grp.memberIds.includes(me.id)) continue;
      if (deletedSet.has(grp.id)) continue;
      const convMsgs = data.messages.filter((m) => m.conversationId === grp.id);
      const lastMessage = convMsgs.length > 0 ? convMsgs[convMsgs.length - 1] : null;
      const unreadCount = convMsgs.filter(
        (m) => m.senderId !== me.id && m.status !== "seen"
      ).length;
      list.push({
        user: {
          id: grp.id,
          name: grp.name,
          phone: `${grp.memberIds.length} members`,
          countryCode: "",
          avatar: grp.avatar || getGroupPhoto(grp.id) || "",
          status: `${grp.memberIds.length} members`,
          preferredLanguage: "en",
          createdAt: grp.createdAt,
          lastSeenAt: grp.createdAt,
        },
        isGroup: true,
        memberCount: grp.memberIds.length,
        lastMessage,
        unreadCount,
      });
    }

    list.sort((a, b) => {
      const aPinned = pinnedSet.has(a.user.id) ? 1 : 0;
      const bPinned = pinnedSet.has(b.user.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      const tA = a.lastMessage ? a.lastMessage.createdAt : a.user.createdAt;
      const tB = b.lastMessage ? b.lastMessage.createdAt : b.user.createdAt;
      return tB - tA;
    });
    return list;
  }

  fetchDirectoryUsers(token: string): User[] {
    const data = this.load();
    const me = this.requireUser(data, token);
    return Object.values(data.users)
      .filter((u) => u.id !== me.id)
      .map(toPublicUser);
  }

  getUserById(token: string, userId: string): User | null {
    const data = this.load();
    const me = this.requireUser(data, token);
    const cleanId = userId.trim().replace(/^sur:/i, "").trim();
    if (!cleanId || cleanId === me.id) return null;
    const exact = data.users[cleanId];
    if (exact) return toPublicUser(exact);
    const lower = cleanId.toLowerCase();
    const found = Object.values(data.users).find(
      (u) => u.id !== me.id && u.id.toLowerCase() === lower
    );
    return found ? toPublicUser(found) : null;
  }

  searchUsersByPhone(token: string, query: string): User[] {
    const data = this.load();
    const me = this.requireUser(data, token);
    const cleanRaw = query.trim().replace(/^sur:/i, "").trim();
    const q = cleanRaw.toLowerCase();
    const digits = cleanRaw.replace(/\D/g, "");
    return Object.values(data.users)
      .filter((u) => {
        if (u.id === me.id) return false;
        if (!q) return true;
        return (
          u.id.toLowerCase() === q ||
          u.id.toLowerCase().includes(q) ||
          u.name.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q) ||
          (digits.length >= 2 && u.phone.replace(/\D/g, "").includes(digits))
        );
      })
      .map(toPublicUser);
  }

  addContact(token: string, contactUserId: string): User | null {
    const data = this.load();
    const me = this.requireUser(data, token);
    const target = data.users[contactUserId];
    if (!target || target.id === me.id) return null;
    let changed = false;
    if (!data.contacts[me.id]) data.contacts[me.id] = [];
    if (!data.contacts[me.id].includes(contactUserId)) {
      data.contacts[me.id].push(contactUserId);
      changed = true;
    }
    const deletedIds = me.preferences?.deletedContactIds || [];
    if (deletedIds.includes(contactUserId)) {
      me.preferences = {
        ...DEFAULT_PREFERENCES,
        ...(me.preferences || {}),
        deletedContactIds: deletedIds.filter((id) => id !== contactUserId),
      };
      changed = true;
    }
    if (changed) {
      me.privacyContactIds = [...(data.contacts[me.id] || [])];
      this.save(data);
    }
    return {
      ...toPublicUser(target),
      privacyContactIds: [...(data.contacts[target.id] || [])],
    };
  }

  deleteContact(token: string, targetUserId: string): User {
    const data = this.load();
    const me = this.requireUser(data, token);
    data.contacts[me.id] = (data.contacts[me.id] || []).filter(
      (id) => id !== targetUserId
    );
    me.privacyContactIds = [...data.contacts[me.id]];
    const convId = getConversationId(me.id, targetUserId);
    data.messages = data.messages.filter((m) => m.conversationId !== convId);
    const prefs: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(me.preferences || {}),
    };
    prefs.deletedContactIds = Array.from(
      new Set([...(prefs.deletedContactIds || []), targetUserId])
    );
    prefs.pinnedConversationIds = (prefs.pinnedConversationIds || []).filter(
      (id) => id !== targetUserId
    );
    prefs.mutedConversationIds = (prefs.mutedConversationIds || []).filter(
      (id) => id !== targetUserId
    );
    prefs.privacyConversationIds = (prefs.privacyConversationIds || []).filter(
      (id) => id !== targetUserId
    );
    prefs.hiddenConversationIds = (prefs.hiddenConversationIds || []).filter(
      (id) => id !== targetUserId
    );
    if (prefs.autoDeleteTimers) {
      const nextTimers = { ...prefs.autoDeleteTimers };
      delete nextTimers[targetUserId];
      prefs.autoDeleteTimers = nextTimers;
    }
    me.preferences = prefs;
    this.save(data);
    return toPublicUser(me);
  }

  reportUser(token: string, targetUserId: string, reason = "inappropriate"): void {
    const data = this.load();
    const me = this.requireUser(data, token);
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(REPORTS_STORAGE_KEY);
        const list = raw ? (JSON.parse(raw) as unknown[]) : [];
        list.push({
          reporterId: me.id,
          targetUserId,
          reason,
          createdAt: Date.now(),
        });
        localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(list.slice(-100)));
      }
    } catch {
      // Ignore storage quota error
    }
  }

  fetchBlockedUsers(token: string): User[] {
    const data = this.load();
    const me = this.requireUser(data, token);
    return (data.blockedUsers[me.id] || [])
      .map((id) => data.users[id])
      .filter((u): u is LocalUser => Boolean(u))
      .map(toPublicUser);
  }

  blockUser(token: string, targetUserId: string): User[] {
    const data = this.load();
    const me = this.requireUser(data, token);
    if (!data.blockedUsers[me.id]) data.blockedUsers[me.id] = [];
    if (!data.blockedUsers[me.id].includes(targetUserId)) {
      data.blockedUsers[me.id].push(targetUserId);
      this.save(data);
    }
    return this.fetchBlockedUsers(token);
  }

  unblockUser(token: string, targetUserId: string): User[] {
    const data = this.load();
    const me = this.requireUser(data, token);
    data.blockedUsers[me.id] = (data.blockedUsers[me.id] || []).filter(
      (id) => id !== targetUserId
    );
    this.save(data);
    return this.fetchBlockedUsers(token);
  }

  fetchUserFiles(token: string): { files: UserFileItem[]; storageBytes: number } {
    const data = this.load();
    const me = this.requireUser(data, token);
    this.purgeExpired(data);

    const groupIds = new Set(
      Object.values(data.groups)
        .filter((g) => g.memberIds.includes(me.id))
        .map((g) => g.id)
    );
    let storageBytes = 0;
    const files: UserFileItem[] = [];

    for (const msg of data.messages) {
      const involves = msg.isGroup
        ? groupIds.has(msg.receiverId)
        : msg.senderId === me.id || msg.receiverId === me.id;
      if (!involves) continue;

      const textBytes = (msg.text || "").length;
      const audioBytes = msg.audioBase64 ? Math.floor((msg.audioBase64.length * 3) / 4) : 0;
      const mediaBytes = msg.mediaBase64 ? Math.floor((msg.mediaBase64.length * 3) / 4) : 0;
      storageBytes += textBytes + audioBytes + mediaBytes;

      const peerId = msg.isGroup
        ? msg.receiverId
        : msg.senderId === me.id
          ? msg.receiverId
          : msg.senderId;
      const peerName = msg.isGroup
        ? data.groups[msg.receiverId]?.name || "Group"
        : data.users[peerId]?.name || "SUR Friend";

      if (msg.type === "voice" && msg.audioBase64) {
        files.push({
          id: msg.id,
          category: "voice",
          peerId,
          peerName,
          title: msg.text?.trim() || `Voice (${msg.durationSec || 1}s)`,
          mimeType: msg.audioMimeType || "audio/webm",
          sizeBytes: audioBytes,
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
          sizeBytes: mediaBytes,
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
          sizeBytes: mediaBytes,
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
          sizeBytes: msg.fileSize || mediaBytes,
          createdAt: msg.createdAt,
        });
      }
    }

    files.sort((a, b) => b.createdAt - a.createdAt);
    return { files, storageBytes };
  }

  deleteUserFile(
    token: string,
    messageId: string
  ): { files: UserFileItem[]; storageBytes: number } {
    this.deleteMessage(token, messageId);
    return this.fetchUserFiles(token);
  }

  createGroup(
    token: string,
    name: string,
    memberIds: string[],
    avatar?: string
  ): { id: string; name: string; avatar?: string } {
    const data = this.load();
    const me = this.requireUser(data, token);
    const id = makeId("grp");
    const uniqueMembers = Array.from(new Set([me.id, ...memberIds])).filter((uid) =>
      Boolean(data.users[uid])
    );
    const cleanName = name.trim().slice(0, 60) || "SUR Group";
    const cleanAvatar = (avatar || "").trim();
    data.groups[id] = {
      id,
      name: cleanName,
      ...(cleanAvatar ? { avatar: cleanAvatar } : {}),
      memberIds: uniqueMembers,
      createdBy: me.id,
      createdAt: Date.now(),
    };
    if (cleanAvatar) {
      saveGroupPhoto(id, cleanAvatar);
    }
    data.messages.push({
      id: makeId("msg"),
      conversationId: id,
      senderId: me.id,
      senderName: me.name,
      receiverId: id,
      isGroup: true,
      type: "text",
      text: `${me.name} created "${cleanName}"`,
      status: "delivered",
      createdAt: Date.now(),
    });
    this.save(data);
    return { id, name: cleanName, avatar: cleanAvatar };
  }

  getGroupDetails(token: string, groupId: string): GroupDetails | null {
    const data = this.load();
    this.requireUser(data, token);
    const grp = data.groups[groupId];
    if (!grp) return null;
    const members: User[] = grp.memberIds
      .map((uid) => data.users[uid])
      .filter(Boolean)
      .map(toPublicUser);
    return {
      id: grp.id,
      name: grp.name,
      avatar: grp.avatar || getGroupPhoto(grp.id) || "",
      createdBy: grp.createdBy,
      createdAt: grp.createdAt,
      memberIds: [...grp.memberIds],
      members,
    };
  }

  updateGroupPhoto(token: string, groupId: string, avatar: string): string {
    const data = this.load();
    this.requireUser(data, token);
    const grp = data.groups[groupId];
    const cleanAvatar = avatar.trim();
    if (grp) {
      grp.avatar = cleanAvatar;
      this.save(data);
    }
    saveGroupPhoto(groupId, cleanAvatar);
    return cleanAvatar;
  }

  addGroupMembers(
    token: string,
    groupId: string,
    memberIds: string[]
  ): { group: { id: string; name: string; memberIds: string[] }; message: Message | null } {
    const data = this.load();
    const me = this.requireUser(data, token);
    const grp = data.groups[groupId];
    if (!grp) throw new Error("Group not found.");
    const addedNames: string[] = [];
    for (const uid of memberIds) {
      if (data.users[uid] && !grp.memberIds.includes(uid)) {
        grp.memberIds.push(uid);
        addedNames.push(data.users[uid].name);
      }
    }
    let notice: Message | null = null;
    if (addedNames.length > 0) {
      notice = {
        id: makeId("msg"),
        conversationId: groupId,
        senderId: me.id,
        senderName: me.name,
        receiverId: groupId,
        isGroup: true,
        type: "text",
        text: `${me.name} added ${addedNames.join(", ")}`,
        status: "delivered",
        createdAt: Date.now(),
      };
      data.messages.push(notice);
    }
    this.save(data);
    return { group: grp, message: notice };
  }

  removeGroupMember(
    token: string,
    groupId: string,
    targetUserId: string
  ): { group: GroupDetails; message: Message | null } {
    const data = this.load();
    const me = this.requireUser(data, token);
    const grp = data.groups[groupId];
    if (!grp) throw new Error("Group not found.");
    if (targetUserId === me.id) {
      throw new Error("Use Leave Group to remove yourself.");
    }
    const targetName = data.users[targetUserId]?.name || "Member";
    const existed = grp.memberIds.includes(targetUserId);
    grp.memberIds = grp.memberIds.filter((uid) => uid !== targetUserId);
    let notice: Message | null = null;
    if (existed) {
      notice = {
        id: makeId("msg"),
        conversationId: groupId,
        senderId: me.id,
        senderName: me.name,
        receiverId: groupId,
        isGroup: true,
        type: "text",
        text: `${me.name} removed ${targetName}`,
        status: "delivered",
        createdAt: Date.now(),
      };
      data.messages.push(notice);
    }
    this.save(data);
    const details = this.getGroupDetails(token, groupId)!;
    return { group: details, message: notice };
  }

  leaveGroup(token: string, groupId: string): void {
    const data = this.load();
    const me = this.requireUser(data, token);
    const grp = data.groups[groupId];
    if (grp) {
      grp.memberIds = grp.memberIds.filter((uid) => uid !== me.id);
      if (grp.memberIds.length === 0) {
        delete data.groups[groupId];
        data.messages = data.messages.filter((m) => m.conversationId !== groupId);
        removeGroupPhoto(groupId);
      } else {
        data.messages.push({
          id: makeId("msg"),
          conversationId: groupId,
          senderId: me.id,
          senderName: me.name,
          receiverId: groupId,
          isGroup: true,
          type: "text",
          text: `${me.name} left the group`,
          status: "delivered",
          createdAt: Date.now(),
        });
      }
    }
    const prefs: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(me.preferences || {}),
    };
    prefs.pinnedConversationIds = (prefs.pinnedConversationIds || []).filter(
      (id) => id !== groupId
    );
    prefs.mutedConversationIds = (prefs.mutedConversationIds || []).filter(
      (id) => id !== groupId
    );
    prefs.privacyConversationIds = (prefs.privacyConversationIds || []).filter(
      (id) => id !== groupId
    );
    prefs.hiddenConversationIds = (prefs.hiddenConversationIds || []).filter(
      (id) => id !== groupId
    );
    me.preferences = prefs;
    this.save(data);
  }

  deleteGroup(token: string, groupId: string): void {
    const data = this.load();
    const me = this.requireUser(data, token);
    delete data.groups[groupId];
    data.messages = data.messages.filter((m) => m.conversationId !== groupId);
    removeGroupPhoto(groupId);
    const prefs: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      ...(me.preferences || {}),
    };
    prefs.pinnedConversationIds = (prefs.pinnedConversationIds || []).filter(
      (id) => id !== groupId
    );
    prefs.mutedConversationIds = (prefs.mutedConversationIds || []).filter(
      (id) => id !== groupId
    );
    prefs.privacyConversationIds = (prefs.privacyConversationIds || []).filter(
      (id) => id !== groupId
    );
    prefs.hiddenConversationIds = (prefs.hiddenConversationIds || []).filter(
      (id) => id !== groupId
    );
    me.preferences = prefs;
    this.save(data);
  }

  fetchStatuses(token: string): StatusPost[] {
    const data = this.load();
    const me = this.requireUser(data, token);
    if (this.purgeExpired(data)) {
      this.save(data);
    }
    const now = Date.now();
    const blocked = new Set(data.blockedUsers[me.id] || []);
    const friendIds = new Set(data.contacts[me.id] || []);
    return data.statuses
      .filter((st) => {
        if ((st.expiresAt ?? st.createdAt + STATUS_EXPIRY_MS) <= now) return false;
        if (st.userId === me.id) return true;
        if (blocked.has(st.userId)) return false;
        return friendIds.has(st.userId);
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  postStatus(
    token: string,
    payload:
      | string
      | {
          type: StatusType;
          text: string;
          mood?: string;
          bgStyle?: StatusBgStyle;
          mediaUrl?: string;
          mediaBase64?: string;
          mediaMimeType?: string;
          audioUrl?: string;
          audioBase64?: string;
          audioMimeType?: string;
          durationSec?: number;
          sizeBytes?: number;
          privacy: StatusPrivacy;
          allowShare: boolean;
        }
  ): StatusPost {
    const data = this.load();
    const me = this.requireUser(data, token);
    const body =
      typeof payload === "string"
        ? { type: "text" as StatusType, text: payload, privacy: "friends" as StatusPrivacy, allowShare: true }
        : payload;
    const now = Date.now();
    const post: StatusPost = {
      id: makeId("st"),
      userId: me.id,
      userName: me.name,
      userAvatar: me.avatar,
      type: body.type,
      text: body.text.trim().slice(0, 300),
      mood: body.mood,
      bgStyle: body.bgStyle,
      mediaUrl: body.mediaUrl,
      mediaBase64: body.mediaBase64,
      mediaMimeType: body.mediaMimeType,
      audioUrl: body.audioUrl,
      audioBase64: body.audioBase64,
      audioMimeType: body.audioMimeType,
      durationSec: body.durationSec,
      sizeBytes: body.sizeBytes,
      privacy: body.privacy === "public" ? "public" : "friends",
      allowShare: body.allowShare !== false,
      createdAt: now,
      expiresAt: now + STATUS_EXPIRY_MS,
    };
    data.statuses.unshift(post);
    this.save(data);
    return post;
  }

  deleteStatus(token: string, statusId: string): void {
    const data = this.load();
    const me = this.requireUser(data, token);
    data.statuses = data.statuses.filter(
      (s) => !(s.id === statusId && s.userId === me.id)
    );
    this.save(data);
  }

  fetchMessages(token: string, peerId: string): Message[] {
    const data = this.load();
    const me = this.requireUser(data, token);
    let changed = this.purgeExpired(data);
    const convId = getConversationId(me.id, peerId);
    const isPrivacy = (me.preferences?.privacyConversationIds || []).includes(peerId);
    const dur: AutoDeleteDuration = isPrivacy
      ? me.preferences?.autoDeleteTimers?.[peerId] || "on_exit"
      : "off";
    const durMs = AUTO_DELETE_MS[dur] || 0;
    if (durMs > 0) {
      const cutoff = Date.now() - durMs;
      const before = data.messages.length;
      data.messages = data.messages.filter(
        (m) => !(m.conversationId === convId && Boolean(m.isPrivate) && m.createdAt <= cutoff)
      );
      if (data.messages.length !== before) changed = true;
    }
    if (changed) {
      this.save(data);
    }
    return data.messages
      .filter((m) => m.conversationId === convId)
      .map(toSafeMessage);
  }

  purgeAutoDeletedMessages(
    token: string,
    peerId: string,
    duration: AutoDeleteDuration
  ): number {
    const durMs = AUTO_DELETE_MS[duration] || 0;
    if (!durMs) return 0;
    const data = this.load();
    const me = this.requireUser(data, token);
    const convId = getConversationId(me.id, peerId);
    const cutoff = Date.now() - durMs;
    const before = data.messages.length;
    data.messages = data.messages.filter(
      (m) => !(m.conversationId === convId && Boolean(m.isPrivate) && m.createdAt <= cutoff)
    );
    const removed = before - data.messages.length;
    if (removed > 0) this.save(data);
    return removed;
  }

  fetchMessageMedia(
    token: string,
    messageId: string
  ): {
    mediaBase64: string;
    mediaMimeType?: string;
    fileName?: string;
    fileSize?: number;
    mediaQuality?: MediaQuality;
    expiresAt?: number;
  } {
    const data = this.load();
    this.requireUser(data, token);
    this.purgeExpired(data);
    const msg = data.messages.find((m) => m.id === messageId);
    if (!msg || msg.mediaExpired || !msg.mediaBase64) {
      throw new Error(
        "This photo or video expired after 30 days or is no longer stored."
      );
    }
    return {
      mediaBase64: msg.mediaBase64,
      mediaMimeType: msg.mediaMimeType,
      fileName: msg.fileName,
      fileSize: msg.fileSize,
      mediaQuality: msg.mediaQuality,
      expiresAt: msg.expiresAt,
    };
  }

  consumeViewOnceMedia(token: string, messageId: string): void {
    const data = this.load();
    this.requireUser(data, token);
    const msg = data.messages.find((m) => m.id === messageId);
    if (!msg) return;
    if (msg.viewOnce) {
      msg.viewOnceViewed = true;
      msg.mediaExpired = true;
      msg.hasMedia = false;
      delete msg.mediaBase64;
      this.save(data);
    }
  }

  markVoicePlayed(token: string, _peerId: string, messageId: string): void {
    const data = this.load();
    this.requireUser(data, token);
    const msg = data.messages.find((m) => m.id === messageId && m.type === "voice");
    if (!msg || msg.viewOnceViewed) return;
    msg.viewOnceViewed = true;
    this.save(data);
  }

  deleteMessage(token: string, messageId: string): void {
    const data = this.load();
    this.requireUser(data, token);
    data.messages = data.messages.filter((m) => m.id !== messageId);
    this.save(data);
  }

  clearPrivateMessages(
    token: string,
    peerId: string,
    extraPrivateIds: string[] = []
  ): void {
    const data = this.load();
    const me = this.requireUser(data, token);
    const convId = getConversationId(me.id, peerId);
    const extraSet = new Set(extraPrivateIds);
    const before = data.messages.length;
    data.messages = data.messages.filter(
      (m) => !(m.conversationId === convId && (Boolean(m.isPrivate) || extraSet.has(m.id)))
    );
    if (data.messages.length !== before) {
      this.save(data);
    }
  }

  clearChatHistory(token: string, peerId: string): void {
    const data = this.load();
    const me = this.requireUser(data, token);
    const convId = getConversationId(me.id, peerId);
    data.messages = data.messages.filter((m) => m.conversationId !== convId);
    this.save(data);
  }

  markSeen(token: string, peerId: string): void {
    const data = this.load();
    const me = this.requireUser(data, token);
    const convId = getConversationId(me.id, peerId);
    let changed = false;
    for (const msg of data.messages) {
      if (msg.conversationId === convId && msg.senderId !== me.id && msg.status !== "seen") {
        msg.status = "seen";
        changed = true;
      }
    }
    if (changed) this.save(data);
  }

  addMessage(
    token: string,
    receiverId: string,
    fields: Omit<Message, "id" | "conversationId" | "senderId" | "receiverId" | "status" | "createdAt"> & {
      clientMsgId?: string;
      createdAt?: number;
    }
  ): Message {
    const data = this.load();
    const me = this.requireUser(data, token);
    const { clientMsgId, createdAt: customCreatedAt, ...restFields } = fields;
    const safeClientId =
      clientMsgId && /^[a-zA-Z0-9_-]{1,200}$/.test(clientMsgId)
        ? clientMsgId
        : "";
    if (safeClientId) {
      const existing = data.messages.find(
        (m) => m.id === safeClientId && m.senderId === me.id
      );
      if (existing) {
        return toSafeMessage(existing);
      }
    }
    const isGroup = receiverId.startsWith("grp_");
    const createdAt =
      typeof customCreatedAt === "number" && Number.isFinite(customCreatedAt) && customCreatedAt > 0
        ? customCreatedAt
        : Date.now();
    const isPhotoOrVideo = restFields.type === "image" || restFields.type === "video";
    const isExpirableMedia = isPhotoOrVideo || restFields.type === "voice";
    const record: Message = {
      ...restFields,
      id: safeClientId || makeId("msg"),
      conversationId: getConversationId(me.id, receiverId),
      senderId: me.id,
      senderName: me.name,
      receiverId,
      isGroup,
      mediaQuality: isPhotoOrVideo ? (restFields.mediaQuality === "hd" ? "hd" : "normal") : undefined,
      viewOnce: isPhotoOrVideo ? Boolean(restFields.viewOnce) : undefined,
      viewOnceViewed: isPhotoOrVideo && restFields.viewOnce ? false : undefined,
      mediaExpired: isExpirableMedia ? false : undefined,
      expiresAt: isExpirableMedia ? createdAt + MEDIA_EXPIRY_MS : undefined,
      status: "delivered",
      createdAt,
    };
    data.messages.push(record);
    if (!isGroup) {
      if (!data.contacts[me.id]) data.contacts[me.id] = [];
      if (!data.contacts[me.id].includes(receiverId)) {
        data.contacts[me.id].push(receiverId);
      }
    }
    this.save(data);
    return toSafeMessage(record);
  }

  sendTextMessage(
    token: string,
    receiverId: string,
    text: string,
    options?: {
      replyTo?: ReplyPreview;
      forwarded?: boolean;
      isPrivate?: boolean;
      clientMsgId?: string;
      createdAt?: number;
      isRetry?: boolean;
    }
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "text",
      text: text.trim(),
      replyTo: options?.replyTo,
      forwarded: Boolean(options?.forwarded),
      isPrivate: options?.isPrivate ? true : undefined,
      clientMsgId: options?.clientMsgId,
      createdAt: options?.createdAt,
    });
  }

  sendVoiceMessage(
    token: string,
    receiverId: string,
    audioBase64: string,
    audioMimeType: string,
    durationSec: number,
    text?: string,
    options?: {
      replyTo?: ReplyPreview;
      forwarded?: boolean;
      isPrivate?: boolean;
      clientMsgId?: string;
      createdAt?: number;
      isRetry?: boolean;
    }
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "voice",
      text: text || "",
      audioBase64,
      audioMimeType,
      durationSec,
      replyTo: options?.replyTo,
      forwarded: Boolean(options?.forwarded),
      isPrivate: options?.isPrivate ? true : undefined,
      clientMsgId: options?.clientMsgId,
      createdAt: options?.createdAt,
    });
  }

  sendMediaMessage(
    token: string,
    receiverId: string,
    payload: {
      type: "image" | "video" | "file";
      mediaBase64: string;
      mediaMimeType: string;
      mediaQuality?: MediaQuality;
      viewOnce?: boolean;
      fileName: string;
      fileSize: number;
      text?: string;
      replyTo?: ReplyPreview;
      forwarded?: boolean;
      isPrivate?: boolean;
      clientMsgId?: string;
      createdAt?: number;
    }
  ): Message {
    return this.addMessage(token, receiverId, {
      type: payload.type,
      text: payload.text || "",
      mediaBase64: payload.mediaBase64,
      mediaMimeType: payload.mediaMimeType,
      mediaQuality: payload.mediaQuality,
      viewOnce: Boolean(payload.viewOnce),
      fileName: payload.fileName,
      fileSize: payload.fileSize,
      replyTo: payload.replyTo,
      forwarded: Boolean(payload.forwarded),
      isPrivate: payload.isPrivate ? true : undefined,
      clientMsgId: payload.clientMsgId,
      createdAt: payload.createdAt,
    });
  }

  sendLocationMessage(
    token: string,
    receiverId: string,
    location: { lat: number; lng: number; label?: string },
    options?: {
      replyTo?: ReplyPreview;
      forwarded?: boolean;
      isPrivate?: boolean;
      clientMsgId?: string;
      createdAt?: number;
    }
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "location",
      text: location.label || "Shared Location",
      location,
      replyTo: options?.replyTo,
      forwarded: Boolean(options?.forwarded),
      isPrivate: options?.isPrivate ? true : undefined,
      clientMsgId: options?.clientMsgId,
      createdAt: options?.createdAt,
    });
  }

  sendContactMessage(
    token: string,
    receiverId: string,
    sharedContact: { id: string; name: string; phone: string },
    options?: {
      replyTo?: ReplyPreview;
      forwarded?: boolean;
      isPrivate?: boolean;
      clientMsgId?: string;
      createdAt?: number;
    }
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "contact",
      text: sharedContact.name,
      sharedContact,
      replyTo: options?.replyTo,
      forwarded: Boolean(options?.forwarded),
      isPrivate: options?.isPrivate ? true : undefined,
      clientMsgId: options?.clientMsgId,
      createdAt: options?.createdAt,
    });
  }

  sendMissedCallMessage(
    token: string,
    receiverId: string,
    callType: "audio" | "video"
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "missed_call",
      callType,
      text: callType === "video" ? "Missed Video Call" : "Missed Audio Call",
    });
  }

  sendDeclinedCallMessage(
    token: string,
    receiverId: string,
    callType: "audio" | "video"
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "missed_call",
      callType,
      text: callType === "video" ? "Declined Video Call" : "Declined Audio Call",
    });
  }

  sendBusyCallMessage(
    token: string,
    receiverId: string,
    callType: "audio" | "video"
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "missed_call",
      callType,
      text:
        callType === "video"
          ? "Outgoing Video Call (Busy)"
          : "Outgoing Audio Call (Busy)",
    });
  }

  sendCompletedCallMessage(
    token: string,
    receiverId: string,
    callType: "audio" | "video",
    durationSec: number
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "missed_call",
      callType,
      durationSec: Math.max(1, Math.round(durationSec)),
      text: callType === "video" ? "Video Call" : "Audio Call",
    });
  }

  translateText(text: string, targetLanguage: LanguageCode): TextTranslationResult {
    const clean = text.trim();
    const builtin = BUILTIN_TRANSLATIONS[clean]?.[targetLanguage];
    if (builtin) {
      return { detectedLanguage: "auto", translatedText: builtin };
    }
    return {
      detectedLanguage: "auto",
      translatedText: clean,
    };
  }

  translateVoice(
    _audioBase64: string,
    _mimeType: string,
    _targetLanguage: LanguageCode
  ): VoiceTranslationResult {
    return {
      transcript: "",
      detectedLanguage: "auto",
      translatedText: "",
    };
  }

  askSurAi(_prompt: string, targetLanguage: LanguageCode): { reply: string } {
    const noteByLang: Record<LanguageCode, string> = {
      bn: "SUR AI ব্যবহার করতে অ্যাপটি SUR ব্যাকএন্ড সার্ভারের সাথে সংযুক্ত থাকতে হবে। আপনি লোকাল মোডে চ্যাট, স্ট্যাটাস ও মিডিয়া ব্যবহার চালিয়ে যেতে পারেন।",
      en: "SUR AI requires a connected SUR backend server. You can continue using chats, statuses, and media locally in offline mode.",
      ar: "يتطلب SUR AI الاتصال بخادم SUR. يمكنك متابعة استخدام الدردشة والحالات محلياً.",
      ur: "SUR AI کے لیے SUR سرور سے کنکشن ضروری ہے۔ آپ لوکل موڈ میں چیٹ اور اسٹیٹس استعمال کر سکتے ہیں۔",
      hi: "SUR AI के लिए SUR सर्वर कनेक्शन ज़रूरी है। आप लोकल मोड में चैट और स्टेटस का उपयोग जारी रख सकते हैं।",
      es: "SUR AI requiere conexión con un servidor SUR. Puedes seguir usando chats y estados en modo local.",
    };
    return { reply: noteByLang[targetLanguage] || noteByLang.en };
  }
}

export const localStore = new LocalSurStore();
