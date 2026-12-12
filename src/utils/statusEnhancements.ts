import type { StatusBgStyle, StatusFontStyle, StatusPost } from "../types/chat";

export const STATUS_SOLID_BG = "#EEF2F6";

export type StatusThemeId =
  | "sur_blue"
  | "white"
  | "black"
  | "coral"
  | "emerald"
  | "soft_peach"
  | "soft_lavender"
  | "soft_mint";

export interface StatusThemeConfig {
  id: StatusThemeId;
  shortCode: string;
  firestoreFallback: "ocean" | "sunset" | "emerald" | "midnight" | "violet";
  bgHex: string;
  textColor: string;
  dotColor: string;
  textShadow: string;
  borderHex?: string;
  floralAccent?: "blossom" | "lavender" | "leaf";
  floralColor?: string;
  swatchLabel: string;
}

export const STATUS_TEXT_THEMES: StatusThemeConfig[] = [
  {
    id: "sur_blue",
    shortCode: "sb",
    firestoreFallback: "ocean",
    bgHex: "#167BE0",
    textColor: "#FFFFFF",
    dotColor: "rgba(255, 255, 255, 0.17)",
    textShadow: "0 1px 3px rgba(0, 0, 0, 0.28)",
    swatchLabel: "SUR Blue",
  },
  {
    id: "white",
    shortCode: "wh",
    firestoreFallback: "ocean",
    bgHex: "#FFFFFF",
    textColor: "#0F172A",
    dotColor: "rgba(22, 123, 224, 0.11)",
    textShadow: "0 1px 2px rgba(15, 23, 42, 0.08)",
    borderHex: "#CBD5E1",
    swatchLabel: "White",
  },
  {
    id: "black",
    shortCode: "bk",
    firestoreFallback: "midnight",
    bgHex: "#111318",
    textColor: "#FFFFFF",
    dotColor: "rgba(255, 255, 255, 0.15)",
    textShadow: "0 1px 3px rgba(0, 0, 0, 0.45)",
    swatchLabel: "Black",
  },
  {
    id: "coral",
    shortCode: "co",
    firestoreFallback: "sunset",
    bgHex: "#E84A5F",
    textColor: "#FFFFFF",
    dotColor: "rgba(255, 255, 255, 0.18)",
    textShadow: "0 1px 3px rgba(0, 0, 0, 0.25)",
    swatchLabel: "Coral",
  },
  {
    id: "emerald",
    shortCode: "em",
    firestoreFallback: "emerald",
    bgHex: "#0D9488",
    textColor: "#FFFFFF",
    dotColor: "rgba(255, 255, 255, 0.17)",
    textShadow: "0 1px 3px rgba(0, 0, 0, 0.25)",
    swatchLabel: "Emerald",
  },
  {
    id: "soft_peach",
    shortCode: "sp",
    firestoreFallback: "sunset",
    bgHex: "#FCE7DC",
    textColor: "#3B241E",
    dotColor: "rgba(255, 255, 255, 0.55)",
    textShadow: "0 1px 2px rgba(59, 36, 30, 0.10)",
    floralAccent: "blossom",
    floralColor: "#E07A5F",
    swatchLabel: "Soft Peach Floral",
  },
  {
    id: "soft_lavender",
    shortCode: "sl",
    firestoreFallback: "violet",
    bgHex: "#EAE4FA",
    textColor: "#27214D",
    dotColor: "rgba(255, 255, 255, 0.55)",
    textShadow: "0 1px 2px rgba(39, 33, 77, 0.10)",
    floralAccent: "lavender",
    floralColor: "#7C5FD4",
    swatchLabel: "Soft Lavender Floral",
  },
  {
    id: "soft_mint",
    shortCode: "sm",
    firestoreFallback: "emerald",
    bgHex: "#DEF3EA",
    textColor: "#143A2B",
    dotColor: "rgba(255, 255, 255, 0.55)",
    textShadow: "0 1px 2px rgba(20, 58, 43, 0.10)",
    floralAccent: "leaf",
    floralColor: "#2F9E77",
    swatchLabel: "Soft Mint Floral",
  },
];

const THEME_BY_ID = new Map<string, StatusThemeConfig>(
  STATUS_TEXT_THEMES.map((t) => [t.id, t])
);
const THEME_BY_CODE = new Map<string, StatusThemeConfig>(
  STATUS_TEXT_THEMES.map((t) => [t.shortCode, t])
);

const LEGACY_BG_MAP: Record<string, StatusThemeId> = {
  ocean: "sur_blue",
  sunset: "coral",
  emerald: "emerald",
  midnight: "black",
  violet: "soft_lavender",
};

export function getThemeConfig(
  themeOrBg?: StatusBgStyle | StatusThemeId
): StatusThemeConfig {
  if (!themeOrBg) return STATUS_TEXT_THEMES[0];
  const direct = THEME_BY_ID.get(themeOrBg);
  if (direct) return direct;
  const legacy = LEGACY_BG_MAP[themeOrBg];
  if (legacy) return THEME_BY_ID.get(legacy) || STATUS_TEXT_THEMES[0];
  return STATUS_TEXT_THEMES[0];
}

export function toFirestoreSafeBgStyle(
  themeOrBg?: StatusBgStyle | StatusThemeId
): "ocean" | "sunset" | "emerald" | "midnight" | "violet" {
  return getThemeConfig(themeOrBg).firestoreFallback;
}

export interface DecodedStatusMeta {
  theme: StatusThemeConfig;
  fontStyle: StatusFontStyle;
  hasSound: boolean;
  isRepost: boolean;
  repostAuthor?: string;
}

/**
 * Encodes extended Status metadata cleanly inside the 40-char `mood` field
 * so live Firestore rules (which enforce strict key allowlists) always accept it.
 */
export function encodeStatusMood(opts: {
  themeId?: StatusThemeId;
  fontStyle?: StatusFontStyle;
  hasSound?: boolean;
  repostAuthor?: string;
}): string {
  const parts: string[] = [];
  if (opts.themeId) {
    const cfg = getThemeConfig(opts.themeId);
    parts.push(`s:${cfg.shortCode}`);
  }
  if (opts.fontStyle) {
    const fCode =
      opts.fontStyle === "thin" ? "t" : opts.fontStyle === "handwriting" ? "h" : "b";
    parts.push(`f:${fCode}`);
  }
  if (opts.hasSound) {
    parts.push("m:1");
  }
  if (opts.repostAuthor) {
    const clean = opts.repostAuthor.replace(/[|]/g, "").trim().slice(0, 14);
    if (clean) parts.push(`r:${clean}`);
  }
  return parts.join("|").slice(0, 40);
}

export function decodeStatusMeta(post: StatusPost): DecodedStatusMeta {
  let theme = getThemeConfig(post.bgStyle);
  let fontStyle: StatusFontStyle = post.fontStyle || "bold";
  let hasSound = Boolean(post.audioUrl || post.audioBase64);
  let isRepost = Boolean(post.repostedFrom);
  let repostAuthor = post.repostedFrom;

  if (post.mood && post.mood.includes(":")) {
    const tokens = post.mood.split("|");
    for (const tok of tokens) {
      const [k, ...rest] = tok.split(":");
      const val = rest.join(":");
      if (k === "s") {
        const matched = THEME_BY_CODE.get(val);
        if (matched) theme = matched;
      } else if (k === "f") {
        if (val === "t") fontStyle = "thin";
        else if (val === "h") fontStyle = "handwriting";
        else fontStyle = "bold";
      } else if (k === "m" && val === "1") {
        hasSound = true;
      } else if (k === "r" && val) {
        isRepost = true;
        repostAuthor = val;
      }
    }
  }

  // Videos inherently carry audio unless explicitly silent without audio
  if (post.type === "video" && (post.mediaUrl || post.mediaBase64)) {
    hasSound = true;
  }

  return { theme, fontStyle, hasSound, isRepost, repostAuthor };
}

export function getFontClassForStatus(fontStyle: StatusFontStyle): string {
  if (fontStyle === "thin") {
    return "font-light tracking-wide";
  }
  if (fontStyle === "handwriting") {
    return "font-['Kalam',cursive] font-normal tracking-normal";
  }
  return "font-display font-extrabold tracking-tight";
}

// --- Large Illustrated Stickers (Replacing small emojis) ---

export interface StatusStickerItem {
  id: string;
  label: string;
  bgHex: string;
  accentHex: string;
  svgInner: string;
}

export const STATUS_STICKERS: StatusStickerItem[] = [
  {
    id: "stk_love",
    label: "Love",
    bgHex: "#FFE4E9",
    accentHex: "#E11D48",
    svgInner: `
      <circle cx="60" cy="60" r="54" fill="#FFE4E9" stroke="#FDA4AF" stroke-width="4"/>
      <path d="M60 91 C60 91 25 69 25 45 C25 32 35 24 46 24 C53 24 57 28 60 33 C63 28 67 24 74 24 C85 24 95 32 95 45 C95 69 60 91 60 91 Z" fill="#F43F5E"/>
      <ellipse cx="42" cy="40" rx="6" ry="9" transform="rotate(-25 42 40)" fill="#FFF1F2" opacity="0.65"/>
      <circle cx="88" cy="24" r="5" fill="#FB7185"/>
      <circle cx="24" cy="78" r="4" fill="#FDA4AF"/>
    `,
  },
  {
    id: "stk_joy",
    label: "Haha",
    bgHex: "#FEF3C7",
    accentHex: "#D97706",
    svgInner: `
      <circle cx="60" cy="60" r="54" fill="#FEF3C7" stroke="#FCD34D" stroke-width="4"/>
      <circle cx="60" cy="60" r="38" fill="#FBBF24"/>
      <path d="M40 50 Q46 43 52 50" stroke="#78350F" stroke-width="4.5" stroke-linecap="round" fill="none"/>
      <path d="M68 50 Q74 43 80 50" stroke="#78350F" stroke-width="4.5" stroke-linecap="round" fill="none"/>
      <path d="M40 64 Q60 88 80 64 Z" fill="#92400E"/>
      <path d="M48 74 Q60 84 72 74 Q60 71 48 74 Z" fill="#FB7185"/>
      <ellipse cx="30" cy="61" rx="6" ry="9" transform="rotate(28 30 61)" fill="#38BDF8"/>
      <ellipse cx="90" cy="61" rx="6" ry="9" transform="rotate(-28 90 61)" fill="#38BDF8"/>
    `,
  },
  {
    id: "stk_fire",
    label: "Super!",
    bgHex: "#FFEDD5",
    accentHex: "#EA580C",
    svgInner: `
      <circle cx="60" cy="60" r="54" fill="#FFEDD5" stroke="#FDBA74" stroke-width="4"/>
      <path d="M63 18 C75 34 88 46 88 65 C88 82 75 95 60 95 C43 95 32 82 32 65 C32 52 40 42 46 35 C45 45 50 49 53 49 C51 37 56 26 63 18 Z" fill="#F97316"/>
      <path d="M61 45 C68 54 74 61 74 71 C74 81 68 88 60 88 C51 88 46 81 46 72 C46 64 52 57 56 52 C56 57 59 59 61 59 C60 54 60 49 61 45 Z" fill="#FDE047"/>
    `,
  },
  {
    id: "stk_clap",
    label: "Bravo",
    bgHex: "#E0F2FE",
    accentHex: "#0284C7",
    svgInner: `
      <circle cx="60" cy="60" r="54" fill="#E0F2FE" stroke="#7DD3FC" stroke-width="4"/>
      <path d="M60 20 L60 30 M36 27 L42 35 M84 27 L78 35" stroke="#0284C7" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M35 76 L50 46 C52 42 57 42 59 46 L53 60 L66 40 C69 36 74 37 75 42 L67 60 L79 47 C82 44 87 47 85 52 L71 81 C66 90 54 94 44 89 C36 85 32 81 35 76 Z" fill="#F59E0B" stroke="#B45309" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M29 66 L41 44 C43 40 48 41 49 45 L39 71 C36 75 27 71 29 66 Z" fill="#FBBF24" stroke="#B45309" stroke-width="2.5" stroke-linejoin="round"/>
    `,
  },
  {
    id: "stk_wow",
    label: "Amazing",
    bgHex: "#EDE9FE",
    accentHex: "#7C3AED",
    svgInner: `
      <circle cx="60" cy="60" r="54" fill="#EDE9FE" stroke="#C4B5FD" stroke-width="4"/>
      <path d="M60 20 L70 44 L96 47 L76 64 L82 90 L60 76 L38 90 L44 64 L24 47 L50 44 Z" fill="#8B5CF6" stroke="#6D28D9" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="52" cy="56" r="3.5" fill="#FFFFFF"/>
      <circle cx="68" cy="56" r="3.5" fill="#FFFFFF"/>
      <ellipse cx="60" cy="67" rx="5.5" ry="6.5" fill="#FFFFFF"/>
    `,
  },
  {
    id: "stk_blessing",
    label: "Mashallah",
    bgHex: "#DCFCE7",
    accentHex: "#059669",
    svgInner: `
      <circle cx="60" cy="60" r="54" fill="#DCFCE7" stroke="#86EFAC" stroke-width="4"/>
      <path d="M72 30 A28 28 0 1 0 72 90 A22 22 0 1 1 72 30 Z" fill="#10B981"/>
      <path d="M78 38 L81 46 L89 49 L81 52 L78 60 L75 52 L67 49 L75 46 Z" fill="#F59E0B"/>
      <circle cx="84" cy="70" r="3.5" fill="#34D399"/>
      <circle cx="42" cy="34" r="3" fill="#34D399"/>
    `,
  },
  {
    id: "stk_100",
    label: "100%",
    bgHex: "#FEE2E2",
    accentHex: "#DC2626",
    svgInner: `
      <circle cx="60" cy="60" r="54" fill="#FEE2E2" stroke="#FCA5A5" stroke-width="4"/>
      <text x="60" y="67" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="900" font-size="38" fill="#DC2626">100</text>
      <path d="M26 78 L94 75" stroke="#DC2626" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M32 88 L88 85" stroke="#EF4444" stroke-width="4.5" stroke-linecap="round"/>
    `,
  },
  {
    id: "stk_flower",
    label: "Lovely",
    bgHex: "#FCE7F3",
    accentHex: "#DB2777",
    svgInner: `
      <circle cx="60" cy="60" r="54" fill="#FCE7F3" stroke="#F9A8D4" stroke-width="4"/>
      <circle cx="60" cy="36" r="14" fill="#EC4899"/>
      <circle cx="82" cy="52" r="14" fill="#F472B6"/>
      <circle cx="74" cy="78" r="14" fill="#EC4899"/>
      <circle cx="46" cy="78" r="14" fill="#F472B6"/>
      <circle cx="38" cy="52" r="14" fill="#EC4899"/>
      <circle cx="60" cy="58" r="15" fill="#FACC15" stroke="#FEF08A" stroke-width="3"/>
    `,
  },
  {
    id: "stk_thumbs",
    label: "Great!",
    bgHex: "#DBEAFE",
    accentHex: "#167BE0",
    svgInner: `
      <circle cx="60" cy="60" r="54" fill="#DBEAFE" stroke="#93C5FD" stroke-width="4"/>
      <rect x="26" y="54" width="16" height="34" rx="5" fill="#167BE0"/>
      <path d="M44 56 L55 31 C57 26 65 27 65 34 L63 49 L82 49 C88 49 92 54 90 60 L85 81 C83 86 78 89 72 89 L44 89 Z" fill="#3B82F6" stroke="#1D4ED8" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="34" cy="80" r="2.5" fill="#FFFFFF"/>
    `,
  },
  {
    id: "stk_congrats",
    label: "Congrats",
    bgHex: "#FEF9C3",
    accentHex: "#CA8A04",
    svgInner: `
      <circle cx="60" cy="60" r="54" fill="#FEF9C3" stroke="#FDE047" stroke-width="4"/>
      <path d="M32 88 L46 42 L78 74 Z" fill="#F97316" stroke="#C2410C" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M56 32 Q66 22 72 34" stroke="#E11D48" stroke-width="4" stroke-linecap="round" fill="none"/>
      <path d="M74 44 Q86 38 92 48" stroke="#167BE0" stroke-width="4" stroke-linecap="round" fill="none"/>
      <circle cx="64" cy="24" r="4" fill="#10B981"/>
      <circle cx="88" cy="32" r="4.5" fill="#8B5CF6"/>
      <circle cx="88" cy="64" r="4" fill="#EC4899"/>
    `,
  },
];

export function getStickerById(id?: string): StatusStickerItem | undefined {
  if (!id) return undefined;
  return STATUS_STICKERS.find((s) => s.id === id);
}

export function buildStickerSvgMarkup(sticker: StatusStickerItem): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="320" height="320">${sticker.svgInner}</svg>`;
}

/**
 * Renders a crisp high-res PNG base64 of the illustrated sticker so it arrives
 * as a large, sharp visual sticker inside the friend's private SUR chat.
 */
export async function renderStickerToPngBase64(
  sticker: StatusStickerItem
): Promise<{ base64: string; sizeBytes: number }> {
  const svgStr = buildStickerSvgMarkup(sticker);
  const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Sticker render failed"));
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 320;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.clearRect(0, 0, 320, 320);
    ctx.drawImage(img, 0, 0, 320, 320);
    const dataUrl = canvas.toDataURL("image/png");
    const base64 = dataUrl.split(",")[1] || "";
    const sizeBytes = Math.floor((base64.length * 3) / 4);
    return { base64, sizeBytes };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// --- Persistent Status Views & Reactions Tracker (24h auto-pruned, NO phone numbers) ---

const STATUS_VIEWS_KEY = "sur_status_views_v1";
const STATUS_TTL_MS = 24 * 60 * 60 * 1000;

export interface StatusViewerRecord {
  viewerId: string;
  viewerName: string;
  viewerAvatar: string;
  viewedAt: number;
  stickerId?: string;
  reactionText?: string;
}

type StatusViewsMap = Record<string, StatusViewerRecord[]>;

function loadAllStatusViews(): StatusViewsMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STATUS_VIEWS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StatusViewsMap;
    if (!parsed || typeof parsed !== "object") return {};
    const cutoff = Date.now() - STATUS_TTL_MS;
    const cleaned: StatusViewsMap = {};
    let pruned = false;
    for (const [statusId, list] of Object.entries(parsed)) {
      if (!Array.isArray(list)) continue;
      const fresh = list.filter((r) => r && r.viewedAt > cutoff);
      if (fresh.length !== list.length) pruned = true;
      if (fresh.length > 0) cleaned[statusId] = fresh;
    }
    if (pruned) {
      window.localStorage.setItem(STATUS_VIEWS_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return {};
  }
}

function saveAllStatusViews(map: StatusViewsMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STATUS_VIEWS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStatusViewers(statusId: string): StatusViewerRecord[] {
  const map = loadAllStatusViews();
  const list = map[statusId] || [];
  return [...list].sort((a, b) => b.viewedAt - a.viewedAt);
}

export function recordStatusViewOrReaction(
  statusId: string,
  entry: {
    viewerId: string;
    viewerName: string;
    viewerAvatar: string;
    stickerId?: string;
    reactionText?: string;
  }
): StatusViewerRecord[] {
  const map = loadAllStatusViews();
  const existing = map[statusId] || [];
  const idx = existing.findIndex((r) => r.viewerId === entry.viewerId);
  const now = Date.now();
  if (idx >= 0) {
    existing[idx] = {
      ...existing[idx],
      viewerName: entry.viewerName || existing[idx].viewerName,
      viewerAvatar: entry.viewerAvatar || existing[idx].viewerAvatar,
      viewedAt: now,
      stickerId: entry.stickerId ?? existing[idx].stickerId,
      reactionText: entry.reactionText ?? existing[idx].reactionText,
    };
  } else {
    existing.push({
      viewerId: entry.viewerId,
      viewerName: entry.viewerName,
      viewerAvatar: entry.viewerAvatar,
      viewedAt: now,
      stickerId: entry.stickerId,
      reactionText: entry.reactionText,
    });
  }
  map[statusId] = existing;
  saveAllStatusViews(map);
  return [...existing].sort((a, b) => b.viewedAt - a.viewedAt);
}
