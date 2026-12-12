import avatarKhalid from "../assets/images/avatar_khalid_sa_1796391254766.jpg";
import avatarOmar from "../assets/images/avatar_omar_ae_1796391254838.jpg";
import avatarPriya from "../assets/images/avatar_priya_in_1796391254959.jpg";
import avatarTariq from "../assets/images/avatar_tariq_bd_1796391255501.jpg";
import demoFloralPhoto from "../assets/images/floral_blossom_bg_1796906072221.jpg";
import demoBotanicalPhoto from "../assets/images/floral_botanical_bg_1796906071837.jpg";
import demoMusicUrl from "../assets/audio/sur_default_ringtone.mp3";
import type { Message, StatusPost, User } from "../types/chat";

const STATUS_EXPIRY_MS = 24 * 60 * 60 * 1000;

interface DemoSeedEntry {
  user: User;
  starterText: string;
  offsetMs: number;
}

function buildDemoSeeds(now = Date.now()): DemoSeedEntry[] {
  return [
    {
      user: {
        id: "user_tariq_bd",
        name: "Tariq Rahman",
        phone: "+8801711000001",
        countryCode: "+880",
        avatar: avatarTariq,
        status: "Available on SUR",
        preferredLanguage: "bn",
        createdAt: now - 86400000 * 5,
        lastSeenAt: now - 60000 * 3,
        online: true,
      },
      starterText: "হ্যালো! SUR অ্যাপে স্বাগতম। কেমন আছো?",
      offsetMs: 60000 * 15,
    },
    {
      user: {
        id: "user_khalid_sa",
        name: "Khalid Al-Mansoor",
        phone: "+966501000002",
        countryCode: "+966",
        avatar: avatarKhalid,
        status: "Peace and blessings ✨",
        preferredLanguage: "ar",
        createdAt: now - 86400000 * 4,
        lastSeenAt: now - 60000 * 2,
        online: true,
      },
      starterText: "السلام عليكم! أهلاً بك في تطبيق SUR. كيف حالك اليوم؟",
      offsetMs: 60000 * 5,
    },
    {
      user: {
        id: "user_priya_in",
        name: "Priya Sharma",
        phone: "+919810000003",
        countryCode: "+91",
        avatar: avatarPriya,
        status: "Connected on SUR",
        preferredLanguage: "hi",
        createdAt: now - 86400000 * 3,
        lastSeenAt: now - 60000 * 18,
        online: true,
      },
      starterText: "नमस्ते! SUR पर आपका स्वागत है। संदेश अनुवाद करके देखें।",
      offsetMs: 60000 * 55,
    },
    {
      user: {
        id: "user_omar_ae",
        name: "Omar Al-Hassan",
        phone: "+971501000004",
        countryCode: "+971",
        avatar: avatarOmar,
        status: "Busy — SUR voice only",
        preferredLanguage: "en",
        createdAt: now - 86400000 * 3,
        lastSeenAt: now - 60000 * 45,
        online: false,
      },
      starterText: "Thanks! Sounds good, talk to you on SUR.",
      offsetMs: 60000 * 120,
    },
    {
      user: {
        id: "user_fatima_pk",
        name: "Fatima Noor",
        phone: "+923001000005",
        countryCode: "+92",
        avatar: "",
        status: "One World, One SUR",
        preferredLanguage: "ur",
        createdAt: now - 86400000 * 2,
        lastSeenAt: now - 60000 * 90,
        online: false,
      },
      starterText: "السلام علیکم! SUR پر بات کر کے اچھا لگا۔",
      offsetMs: 60000 * 240,
    },
  ];
}

export function getDemoUsers(): User[] {
  return buildDemoSeeds().map((entry) => ({ ...entry.user }));
}

export function getDemoUserById(userId: string): User | undefined {
  const found = buildDemoSeeds().find((entry) => entry.user.id === userId);
  return found ? { ...found.user } : undefined;
}

export function getDemoStarterMessage(
  viewerId: string,
  peerId: string,
  conversationId: string
): Message | null {
  const now = Date.now();
  const entry = buildDemoSeeds(now).find((item) => item.user.id === peerId);
  if (!entry || viewerId === peerId) return null;
  return {
    id: `demo_msg_${peerId}`,
    conversationId,
    senderId: peerId,
    receiverId: viewerId,
    senderName: entry.user.name,
    isGroup: false,
    type: "text",
    text: entry.starterText,
    status: "delivered",
    createdAt: now - entry.offsetMs,
  };
}

export function getDemoStatuses(): StatusPost[] {
  const now = Date.now();
  return [
    {
      id: "st_1",
      userId: "user_tariq_bd",
      userName: "Tariq Rahman",
      userAvatar: avatarTariq,
      type: "image",
      text: "সকালের শান্ত বাতাস আর সুরের ছোঁয়া",
      mood: "m:1",
      mediaUrl: demoFloralPhoto,
      mediaMimeType: "image/jpeg",
      audioUrl: demoMusicUrl,
      audioMimeType: "audio/mpeg",
      privacy: "public",
      allowShare: true,
      createdAt: now - 1000 * 60 * 18,
      expiresAt: now - 1000 * 60 * 18 + STATUS_EXPIRY_MS,
    },
    {
      id: "st_2",
      userId: "user_khalid_sa",
      userName: "Khalid Al-Mansoor",
      userAvatar: avatarKhalid,
      type: "text",
      text: "مساء الخير للجميع من الرياض ☀️",
      mood: "s:sp|f:h",
      bgStyle: "soft_peach",
      privacy: "public",
      allowShare: true,
      createdAt: now - 1000 * 60 * 65,
      expiresAt: now - 1000 * 60 * 65 + STATUS_EXPIRY_MS,
    },
    {
      id: "st_3",
      userId: "user_priya_in",
      userName: "Priya Sharma",
      userAvatar: avatarPriya,
      type: "image",
      text: "Quiet afternoon light in the garden.",
      mediaUrl: demoBotanicalPhoto,
      mediaMimeType: "image/jpeg",
      privacy: "friends",
      allowShare: true,
      createdAt: now - 1000 * 60 * 130,
      expiresAt: now - 1000 * 60 * 130 + STATUS_EXPIRY_MS,
    },
    {
      id: "st_4",
      userId: "user_omar_ae",
      userName: "Omar Al-Hassan",
      userAvatar: avatarOmar,
      type: "text",
      text: "One World, One SUR — fast and clear everywhere.",
      mood: "s:sb|f:b",
      bgStyle: "sur_blue",
      privacy: "friends",
      allowShare: true,
      createdAt: now - 1000 * 60 * 210,
      expiresAt: now - 1000 * 60 * 210 + STATUS_EXPIRY_MS,
    },
  ];
}
