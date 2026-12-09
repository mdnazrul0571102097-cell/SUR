import avatarKhalid from "../assets/images/avatar_khalid_sa_1796391254766.jpg";
import avatarOmar from "../assets/images/avatar_omar_ae_1796391254838.jpg";
import avatarPriya from "../assets/images/avatar_priya_in_1796391254959.jpg";
import avatarTariq from "../assets/images/avatar_tariq_bd_1796391255501.jpg";
import type {
  AuthSession,
  ContactItem,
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
import { formatPhoneE164, isValidE164 } from "../utils/phone";
import type { SignInParams } from "./authService";

const LOCAL_STORE_KEY = "sur_local_store_v1";
const MEDIA_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;
const STATUS_EXPIRY_MS = 24 * 60 * 60 * 1000;

interface LocalGroup {
  id: string;
  name: string;
  memberIds: string[];
  createdBy: string;
  createdAt: number;
}

interface LocalSession {
  userId: string;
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
  chatBackground: "default",
  chatFontSize: "medium",
  weakNetworkMode: true,
  autoDownloadMedia: "wifi",
  lastSeenVisibility: "everyone",
  profilePhotoVisibility: "everyone",
  twoStepEnabled: false,
  mutedConversationIds: [],
  privacyConversationIds: [],
};

const SEEDED_USERS: LocalUser[] = [
  {
    id: "user_tariq_bd",
    name: "Tariq Rahman",
    phone: "+8801712345678",
    countryCode: "+880",
    avatar: avatarTariq,
    status: "ঢাকা থেকে · SUR-এ যুক্ত আছি",
    preferredLanguage: "bn",
    createdAt: Date.now() - 86400000 * 5,
    lastSeenAt: Date.now() - 120000,
    online: true,
  },
  {
    id: "user_khalid_sa",
    name: "Khalid Al-Mansoor",
    phone: "+966501234567",
    countryCode: "+966",
    avatar: avatarKhalid,
    status: "متاح على SUR · الرياض",
    preferredLanguage: "ar",
    createdAt: Date.now() - 86400000 * 4,
    lastSeenAt: Date.now() - 60000,
    online: true,
  },
  {
    id: "user_priya_in",
    name: "Priya Sharma",
    phone: "+919876543210",
    countryCode: "+91",
    avatar: avatarPriya,
    status: "Mumbai · Always happy to connect",
    preferredLanguage: "hi",
    createdAt: Date.now() - 86400000 * 3,
    lastSeenAt: Date.now() - 300000,
    online: false,
  },
  {
    id: "user_omar_ae",
    name: "Omar Al-Falasi",
    phone: "+971509876543",
    countryCode: "+971",
    avatar: avatarOmar,
    status: "Dubai · Ready to chat",
    preferredLanguage: "ar",
    createdAt: Date.now() - 86400000 * 2,
    lastSeenAt: Date.now() - 180000,
    online: false,
  },
  {
    id: "user_fatima_pk",
    name: "Fatima Noor",
    phone: "+923001234567",
    countryCode: "+92",
    avatar: "",
    status: "اسلام آباد · SUR پر دستیاب",
    preferredLanguage: "ur",
    createdAt: Date.now() - 86400000 * 1,
    lastSeenAt: Date.now() - 45000,
    online: true,
  },
  {
    id: "user_carlos_es",
    name: "Carlos Mendoza",
    phone: "+34600123456",
    countryCode: "+34",
    avatar: "",
    status: "Madrid · Conectado en SUR",
    preferredLanguage: "es",
    createdAt: Date.now() - 86400000 * 6,
    lastSeenAt: Date.now() - 900000,
    online: false,
  },
  {
    id: "user_aaliyah_uk",
    name: "Aaliyah Smith",
    phone: "+447700900077",
    countryCode: "+44",
    avatar: "",
    status: "London · Global SUR user",
    preferredLanguage: "en",
    createdAt: Date.now() - 86400000 * 7,
    lastSeenAt: Date.now() - 30000,
    online: true,
  },
  {
    id: "user_chen_cn",
    name: "Chen Wei",
    phone: "+8613800138000",
    countryCode: "+86",
    avatar: "",
    status: "Beijing · Online on SUR",
    preferredLanguage: "en",
    createdAt: Date.now() - 86400000 * 8,
    lastSeenAt: Date.now() - 500000,
    online: false,
  },
  {
    id: "user_lucas_br",
    name: "Lucas Silva",
    phone: "+5511987654321",
    countryCode: "+55",
    avatar: "",
    status: "São Paulo · SUR conectado",
    preferredLanguage: "es",
    createdAt: Date.now() - 86400000 * 9,
    lastSeenAt: Date.now() - 75000,
    online: true,
  },
];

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

function createSeededStatuses(): StatusPost[] {
  const now = Date.now();
  return [
    {
      id: "st_1",
      userId: "user_tariq_bd",
      userName: "Tariq Rahman",
      userAvatar: avatarTariq,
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
      userAvatar: avatarKhalid,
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
      userAvatar: avatarPriya,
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
    statuses: createSeededStatuses(),
    messages: [],
    sessions: {},
    blockedUsers: {},
    deviceAccounts: [],
  };
}

function toPublicUser(user: LocalUser): User {
  const { twoStepPin: _pin, ...rest } = user;
  return {
    ...rest,
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...(rest.preferences || {}),
    },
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
            const avatarBySeedId: Record<string, string> = {
              user_tariq_bd: avatarTariq,
              user_khalid_sa: avatarKhalid,
              user_priya_in: avatarPriya,
              user_omar_ae: avatarOmar,
            };
            for (const u of SEEDED_USERS) {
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
            for (const [uid] of Object.entries(parsed.users)) {
              if (!parsed.contacts[uid]) {
                parsed.contacts[uid] = Object.keys(parsed.users).filter((o) => o !== uid);
              }
            }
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
                : createSeededStatuses(),
              messages: Array.isArray(parsed.messages) ? parsed.messages : [],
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
    const { e164 } = formatPhoneE164(cleanCode, params.rawPhone);
    if (!isValidE164(e164)) {
      throw new Error("Please enter a valid phone number.");
    }

    const data = this.load();
    const now = Date.now();
    const existingId = data.phoneIndex[e164];
    let user: LocalUser;
    let isNew = false;

    if (existingId && data.users[existingId]) {
      user = data.users[existingId];
      user.name = cleanName || user.name;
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

    if (!data.deviceAccounts.includes(user.id)) {
      data.deviceAccounts.push(user.id);
    }

    const token = makeId("local_tok");
    data.sessions[token] = {
      userId: user.id,
      createdAt: now,
      expiresAt: now + 1000 * 60 * 60 * 24 * 30,
    };
    this.save(data);

    return {
      user: toPublicUser(user),
      token,
      isNew,
    };
  }

  signOut(token?: string): void {
    if (!token) return;
    const data = this.load();
    if (data.sessions[token]) {
      delete data.sessions[token];
      this.save(data);
    }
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

  updatePhone(token: string, countryCode: string, rawPhone: string): User {
    const data = this.load();
    const user = this.requireUser(data, token);
    const { e164 } = formatPhoneE164(countryCode.trim(), rawPhone);
    if (!isValidE164(e164)) {
      throw new Error("Please enter a valid phone number.");
    }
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
    this.save(data);
    return toPublicUser(user);
  }

  updateSecurityPin(token: string, twoStepEnabled: boolean, pin?: string): User {
    const data = this.load();
    const user = this.requireUser(data, token);
    if (twoStepEnabled) {
      if (pin && !/^\d{4,6}$/.test(pin.trim())) {
        throw new Error("PIN must be 4 to 6 digits.");
      }
      if (!pin && !user.twoStepPin) {
        throw new Error("Please enter a 4 to 6 digit PIN.");
      }
      if (pin) user.twoStepPin = pin.trim();
    }
    user.preferences = {
      ...DEFAULT_PREFERENCES,
      ...(user.preferences || {}),
      twoStepEnabled,
    };
    this.save(data);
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

  fetchContacts(token: string): ContactItem[] {
    const data = this.load();
    const me = this.requireUser(data, token);
    const contactIds = new Set(data.contacts[me.id] || []);
    for (const msg of data.messages) {
      if (msg.isGroup) continue;
      if (msg.senderId === me.id) contactIds.add(msg.receiverId);
      if (msg.receiverId === me.id) contactIds.add(msg.senderId);
    }

    const list: ContactItem[] = [];
    for (const cid of contactIds) {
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
          avatar: "",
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

  searchUsersByPhone(token: string, query: string): User[] {
    const data = this.load();
    const me = this.requireUser(data, token);
    const q = query.trim().toLowerCase();
    const digits = query.replace(/\D/g, "");
    return Object.values(data.users)
      .filter((u) => {
        if (u.id === me.id) return false;
        if (!q) return true;
        return (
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
    if (!data.contacts[me.id]) data.contacts[me.id] = [];
    if (!data.contacts[me.id].includes(contactUserId)) {
      data.contacts[me.id].push(contactUserId);
      this.save(data);
    }
    return toPublicUser(target);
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

  createGroup(token: string, name: string, memberIds: string[]): { id: string; name: string } {
    const data = this.load();
    const me = this.requireUser(data, token);
    const id = makeId("grp");
    const uniqueMembers = Array.from(new Set([me.id, ...memberIds])).filter((uid) =>
      Boolean(data.users[uid])
    );
    const cleanName = name.trim().slice(0, 60) || "SUR Group";
    data.groups[id] = {
      id,
      name: cleanName,
      memberIds: uniqueMembers,
      createdBy: me.id,
      createdAt: Date.now(),
    };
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
    return { id, name: cleanName };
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
      mediaBase64: body.mediaBase64,
      mediaMimeType: body.mediaMimeType,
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
    if (this.purgeExpired(data)) {
      this.save(data);
    }
    const convId = getConversationId(me.id, peerId);
    return data.messages
      .filter((m) => m.conversationId === convId)
      .map(toSafeMessage);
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

  deleteMessage(token: string, messageId: string): void {
    const data = this.load();
    this.requireUser(data, token);
    data.messages = data.messages.filter((m) => m.id !== messageId);
    this.save(data);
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
    fields: Omit<Message, "id" | "conversationId" | "senderId" | "receiverId" | "status" | "createdAt">
  ): Message {
    const data = this.load();
    const me = this.requireUser(data, token);
    const isGroup = receiverId.startsWith("grp_");
    const createdAt = Date.now();
    const isPhotoOrVideo = fields.type === "image" || fields.type === "video";
    const isExpirableMedia = isPhotoOrVideo || fields.type === "voice";
    const record: Message = {
      ...fields,
      id: makeId("msg"),
      conversationId: getConversationId(me.id, receiverId),
      senderId: me.id,
      senderName: me.name,
      receiverId,
      isGroup,
      mediaQuality: isPhotoOrVideo ? (fields.mediaQuality === "hd" ? "hd" : "normal") : undefined,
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
    options?: { replyTo?: ReplyPreview; forwarded?: boolean }
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "text",
      text: text.trim(),
      replyTo: options?.replyTo,
      forwarded: Boolean(options?.forwarded),
    });
  }

  sendVoiceMessage(
    token: string,
    receiverId: string,
    audioBase64: string,
    audioMimeType: string,
    durationSec: number,
    text?: string,
    options?: { replyTo?: ReplyPreview; forwarded?: boolean }
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "voice",
      text: text || "",
      audioBase64,
      audioMimeType,
      durationSec,
      replyTo: options?.replyTo,
      forwarded: Boolean(options?.forwarded),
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
      fileName: string;
      fileSize: number;
      text?: string;
      replyTo?: ReplyPreview;
      forwarded?: boolean;
    }
  ): Message {
    return this.addMessage(token, receiverId, {
      type: payload.type,
      text: payload.text || "",
      mediaBase64: payload.mediaBase64,
      mediaMimeType: payload.mediaMimeType,
      mediaQuality: payload.mediaQuality,
      fileName: payload.fileName,
      fileSize: payload.fileSize,
      replyTo: payload.replyTo,
      forwarded: Boolean(payload.forwarded),
    });
  }

  sendLocationMessage(
    token: string,
    receiverId: string,
    location: { lat: number; lng: number; label?: string },
    options?: { replyTo?: ReplyPreview; forwarded?: boolean }
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "location",
      text: location.label || "Shared Location",
      location,
      replyTo: options?.replyTo,
      forwarded: Boolean(options?.forwarded),
    });
  }

  sendContactMessage(
    token: string,
    receiverId: string,
    sharedContact: { id: string; name: string; phone: string },
    options?: { replyTo?: ReplyPreview; forwarded?: boolean }
  ): Message {
    return this.addMessage(token, receiverId, {
      type: "contact",
      text: sharedContact.name,
      sharedContact,
      replyTo: options?.replyTo,
      forwarded: Boolean(options?.forwarded),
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
    targetLanguage: LanguageCode
  ): VoiceTranslationResult {
    const noteByLang: Record<LanguageCode, string> = {
      bn: "লাইভ এআই ভয়েস অনুবাদ চালু করতে SUR সার্ভার সংযুক্ত করুন।",
      en: "Connect a SUR server URL to enable live AI voice translation.",
      ar: "قم بتوصيل خادم SUR لتفعيل الترجمة الصوتية الفورية.",
      ur: "لائیو وائس ترجمہ کے لیے SUR سرور منسلک کریں۔",
      hi: "लाइव वॉइस अनुवाद के लिए SUR सर्वर कनेक्ट करें।",
      es: "Conecta un servidor SUR para activar la traducción de voz en vivo.",
    };
    return {
      transcript: "",
      detectedLanguage: "auto",
      translatedText: noteByLang[targetLanguage] || noteByLang.en,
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
