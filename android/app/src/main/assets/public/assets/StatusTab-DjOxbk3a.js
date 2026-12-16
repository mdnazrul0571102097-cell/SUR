import { B as useBackHandler, Ct as Trash2, Et as Plus, H as require_jsx_runtime, Jt as createLucideIcon, R as Avatar, Rt as Eye, S as dbService, Tt as Search, Ut as Check, Yt as require_react, mt as getLocaleForLanguage, pt as TRANSLATIONS, vt as X } from "./index-DMSJK4eU.js";
import { t as Music } from "./music-DxcjeQtQ.js";
import { n as Play, r as Pause, t as Share2 } from "./share-2-CYWkZNNv.js";
import { n as compressStatusPhoto, o as getVideoDurationSec, r as compressStatusVideo, s as Send } from "./mediaCompress-o4Bqa_EB.js";
import { t as Volume2 } from "./volume-2-C4Z3axtF.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Disc3 = createLucideIcon("disc-3", [
	["circle", {
		cx: "12",
		cy: "12",
		r: "10",
		key: "1mglay"
	}],
	["path", {
		d: "M6 12c0-1.7.7-3.2 1.8-4.2",
		key: "oqkarx"
	}],
	["circle", {
		cx: "12",
		cy: "12",
		r: "2",
		key: "1c9p78"
	}],
	["path", {
		d: "M18 12c0 1.7-.7 3.2-1.8 4.2",
		key: "1eah9h"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Film = createLucideIcon("film", [
	["rect", {
		width: "18",
		height: "18",
		x: "3",
		y: "3",
		rx: "2",
		key: "afitv7"
	}],
	["path", {
		d: "M7 3v18",
		key: "bbkbws"
	}],
	["path", {
		d: "M3 7.5h4",
		key: "zfgn84"
	}],
	["path", {
		d: "M3 12h18",
		key: "1i2n21"
	}],
	["path", {
		d: "M3 16.5h4",
		key: "1230mu"
	}],
	["path", {
		d: "M17 3v18",
		key: "in4fa5"
	}],
	["path", {
		d: "M17 7.5h4",
		key: "myr1c1"
	}],
	["path", {
		d: "M17 16.5h4",
		key: "go4c1d"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Repeat2 = createLucideIcon("repeat-2", [
	["path", {
		d: "m2 9 3-3 3 3",
		key: "1ltn5i"
	}],
	["path", {
		d: "M13 18H7a2 2 0 0 1-2-2V6",
		key: "1r6tfw"
	}],
	["path", {
		d: "m22 15-3 3-3-3",
		key: "4rnwn2"
	}],
	["path", {
		d: "M11 6h6a2 2 0 0 1 2 2v10",
		key: "2f72bc"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Type = createLucideIcon("type", [
	["path", {
		d: "M12 4v16",
		key: "1654pz"
	}],
	["path", {
		d: "M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2",
		key: "e0r10z"
	}],
	["path", {
		d: "M9 20h6",
		key: "s66wpe"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var VolumeX = createLucideIcon("volume-x", [
	["path", {
		d: "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z",
		key: "uqj9uw"
	}],
	["line", {
		x1: "22",
		x2: "16",
		y1: "9",
		y2: "15",
		key: "1ewh16"
	}],
	["line", {
		x1: "16",
		x2: "22",
		y1: "9",
		y2: "15",
		key: "5ykzw1"
	}]
]);
// src/utils/statusEnhancements.ts
var import_react = require_react();
var STATUS_SOLID_BG = "#EEF2F6";
var STATUS_TEXT_THEMES = [
	{
		id: "sur_blue",
		shortCode: "sb",
		firestoreFallback: "ocean",
		bgHex: "#167BE0",
		textColor: "#FFFFFF",
		dotColor: "rgba(255, 255, 255, 0.17)",
		textShadow: "0 1px 3px rgba(0, 0, 0, 0.28)",
		swatchLabel: "SUR Blue"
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
		swatchLabel: "White"
	},
	{
		id: "black",
		shortCode: "bk",
		firestoreFallback: "midnight",
		bgHex: "#111318",
		textColor: "#FFFFFF",
		dotColor: "rgba(255, 255, 255, 0.15)",
		textShadow: "0 1px 3px rgba(0, 0, 0, 0.45)",
		swatchLabel: "Black"
	},
	{
		id: "coral",
		shortCode: "co",
		firestoreFallback: "sunset",
		bgHex: "#E84A5F",
		textColor: "#FFFFFF",
		dotColor: "rgba(255, 255, 255, 0.18)",
		textShadow: "0 1px 3px rgba(0, 0, 0, 0.25)",
		swatchLabel: "Coral"
	},
	{
		id: "emerald",
		shortCode: "em",
		firestoreFallback: "emerald",
		bgHex: "#0D9488",
		textColor: "#FFFFFF",
		dotColor: "rgba(255, 255, 255, 0.17)",
		textShadow: "0 1px 3px rgba(0, 0, 0, 0.25)",
		swatchLabel: "Emerald"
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
		swatchLabel: "Soft Peach Floral"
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
		swatchLabel: "Soft Lavender Floral"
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
		swatchLabel: "Soft Mint Floral"
	}
];
var THEME_BY_ID = new Map(STATUS_TEXT_THEMES.map((t) => [t.id, t]));
var THEME_BY_CODE = new Map(STATUS_TEXT_THEMES.map((t) => [t.shortCode, t]));
var LEGACY_BG_MAP = {
	ocean: "sur_blue",
	sunset: "coral",
	emerald: "emerald",
	midnight: "black",
	violet: "soft_lavender"
};
function getThemeConfig(themeOrBg) {
	if (!themeOrBg) return STATUS_TEXT_THEMES[0];
	const direct = THEME_BY_ID.get(themeOrBg);
	if (direct) return direct;
	const legacy = LEGACY_BG_MAP[themeOrBg];
	if (legacy) return THEME_BY_ID.get(legacy) || STATUS_TEXT_THEMES[0];
	return STATUS_TEXT_THEMES[0];
}
function toFirestoreSafeBgStyle(themeOrBg) {
	return getThemeConfig(themeOrBg).firestoreFallback;
}
/**
* Encodes extended Status metadata cleanly inside the 40-char `mood` field
* so live Firestore rules (which enforce strict key allowlists) always accept it.
*/
function encodeStatusMood(opts) {
	const parts = [];
	if (opts.themeId) {
		const cfg = getThemeConfig(opts.themeId);
		parts.push(`s:${cfg.shortCode}`);
	}
	if (opts.fontStyle) {
		const fCode = opts.fontStyle === "thin" ? "t" : opts.fontStyle === "handwriting" ? "h" : "b";
		parts.push(`f:${fCode}`);
	}
	if (opts.hasSound) parts.push("m:1");
	if (opts.repostAuthor) {
		const clean = opts.repostAuthor.replace(/[|]/g, "").trim().slice(0, 14);
		if (clean) parts.push(`r:${clean}`);
	}
	return parts.join("|").slice(0, 40);
}
function decodeStatusMeta(post) {
	let theme = getThemeConfig(post.bgStyle);
	let fontStyle = post.fontStyle || "bold";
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
			} else if (k === "m" && val === "1") hasSound = true;
			else if (k === "r" && val) {
				isRepost = true;
				repostAuthor = val;
			}
		}
	}
	if (post.type === "video" && (post.mediaUrl || post.mediaBase64)) hasSound = true;
	return {
		theme,
		fontStyle,
		hasSound,
		isRepost,
		repostAuthor
	};
}
function getFontClassForStatus(fontStyle) {
	if (fontStyle === "thin") return "font-light tracking-wide";
	if (fontStyle === "handwriting") return "font-['Kalam',cursive] font-normal tracking-normal";
	return "font-display font-extrabold tracking-tight";
}
var STATUS_STICKERS = [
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
    `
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
    `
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
    `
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
    `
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
    `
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
    `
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
    `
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
    `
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
    `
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
    `
	}
];
function getStickerById(id) {
	if (!id) return void 0;
	return STATUS_STICKERS.find((s) => s.id === id);
}
function buildStickerSvgMarkup(sticker) {
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="320" height="320">${sticker.svgInner}</svg>`;
}
/**
* Renders a crisp high-res PNG base64 of the illustrated sticker so it arrives
* as a large, sharp visual sticker inside the friend's private SUR chat.
*/
async function renderStickerToPngBase64(sticker) {
	const svgStr = buildStickerSvgMarkup(sticker);
	const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
	const url = URL.createObjectURL(svgBlob);
	try {
		const img = await new Promise((resolve, reject) => {
			const el = new Image();
			el.onload = () => resolve(el);
			el.onerror = () => reject(/* @__PURE__ */ new Error("Sticker render failed"));
			el.src = url;
		});
		const canvas = document.createElement("canvas");
		canvas.width = 320;
		canvas.height = 320;
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("Canvas unavailable");
		ctx.clearRect(0, 0, 320, 320);
		ctx.drawImage(img, 0, 0, 320, 320);
		const base64 = canvas.toDataURL("image/png").split(",")[1] || "";
		return {
			base64,
			sizeBytes: Math.floor(base64.length * 3 / 4)
		};
	} finally {
		URL.revokeObjectURL(url);
	}
}
var STATUS_VIEWS_KEY = "sur_status_views_v1";
var STATUS_TTL_MS = 864e5;
function loadAllStatusViews() {
	if (typeof window === "undefined") return {};
	try {
		const raw = window.localStorage.getItem(STATUS_VIEWS_KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object") return {};
		const cutoff = Date.now() - STATUS_TTL_MS;
		const cleaned = {};
		let pruned = false;
		for (const [statusId, list] of Object.entries(parsed)) {
			if (!Array.isArray(list)) continue;
			const fresh = list.filter((r) => r && r.viewedAt > cutoff);
			if (fresh.length !== list.length) pruned = true;
			if (fresh.length > 0) cleaned[statusId] = fresh;
		}
		if (pruned) window.localStorage.setItem(STATUS_VIEWS_KEY, JSON.stringify(cleaned));
		return cleaned;
	} catch {
		return {};
	}
}
function saveAllStatusViews(map) {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(STATUS_VIEWS_KEY, JSON.stringify(map));
	} catch {}
}
function getStatusViewers(statusId) {
	return [...loadAllStatusViews()[statusId] || []].sort((a, b) => b.viewedAt - a.viewedAt);
}
function recordStatusViewOrReaction(statusId, entry) {
	const map = loadAllStatusViews();
	const existing = map[statusId] || [];
	const idx = existing.findIndex((r) => r.viewerId === entry.viewerId);
	const now = Date.now();
	if (idx >= 0) existing[idx] = {
		...existing[idx],
		viewerName: entry.viewerName || existing[idx].viewerName,
		viewerAvatar: entry.viewerAvatar || existing[idx].viewerAvatar,
		viewedAt: now,
		stickerId: entry.stickerId ?? existing[idx].stickerId,
		reactionText: entry.reactionText ?? existing[idx].reactionText
	};
	else existing.push({
		viewerId: entry.viewerId,
		viewerName: entry.viewerName,
		viewerAvatar: entry.viewerAvatar,
		viewedAt: now,
		stickerId: entry.stickerId,
		reactionText: entry.reactionText
	});
	map[statusId] = existing;
	saveAllStatusViews(map);
	return [...existing].sort((a, b) => b.viewedAt - a.viewedAt);
}
// src/components/StatusTab.tsx
var import_jsx_runtime = require_jsx_runtime();
function formatBytesCompact(bytes) {
	if (!bytes || bytes < 1024) return `${bytes || 0} B`;
	const kb = bytes / 1024;
	if (kb < 1024) return `${Math.round(kb)} KB`;
	return `${(kb / 1024).toFixed(1)} MB`;
}
function formatRelativeTime(ts, locale) {
	const diffMin = Math.max(1, Math.floor((Date.now() - ts) / 6e4));
	if (diffMin < 60) return `${diffMin}m`;
	const diffHr = Math.floor(diffMin / 60);
	if (diffHr < 24) return `${diffHr}h`;
	return new Date(ts).toLocaleDateString(locale, {
		month: "short",
		day: "numeric"
	});
}
function formatExpiryRemaining(expiresAt, hoursLabel, minsLabel) {
	const remainingMs = Math.max(0, expiresAt - Date.now());
	const mins = Math.max(1, Math.floor(remainingMs / 6e4));
	if (mins < 60) return `${mins}${minsLabel}`;
	return `${Math.max(1, Math.ceil(mins / 60))}${hoursLabel}`;
}
function resolveMediaSrc(st) {
	if (st.mediaBase64) return `data:${st.mediaMimeType || (st.type === "video" ? "video/webm" : "image/jpeg")};base64,${st.mediaBase64}`;
	return st.mediaUrl || "";
}
function resolveAttachedSoundSrc(st) {
	if (st.audioBase64) return `data:${st.audioMimeType || "audio/webm"};base64,${st.audioBase64}`;
	return st.audioUrl || "";
}
function resolveExtractableSound(st) {
	const explicitAudio = resolveAttachedSoundSrc(st);
	if (explicitAudio) return {
		sourcePostId: st.id,
		sourceUserName: st.userName,
		audioUrl: st.audioUrl,
		audioBase64: st.audioBase64,
		audioMimeType: st.audioMimeType || "audio/mpeg",
		playableSrc: explicitAudio
	};
	if (st.type === "video") {
		const vidSrc = resolveMediaSrc(st);
		if (vidSrc) return {
			sourcePostId: st.id,
			sourceUserName: st.userName,
			audioUrl: st.mediaUrl,
			audioBase64: st.mediaBase64,
			audioMimeType: st.mediaMimeType || "video/webm",
			playableSrc: vidSrc
		};
	}
	return null;
}
async function fetchMediaAsBase64(url, loadErrorMsg = "", readErrorMsg = "") {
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
function StickerSvg({ sticker, className = "w-10 h-10" }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
		viewBox: "0 0 120 120",
		className,
		"aria-hidden": "true",
		dangerouslySetInnerHTML: { __html: sticker.svgInner }
	});
}
/** Delicate flat corner floral/botanical vector accents for the soft text themes */
function FlatFloralAccents({ theme }) {
	if (!theme.floralAccent || !theme.floralColor) return null;
	const col = theme.floralColor;
	if (theme.floralAccent === "blossom") return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 120 120",
		className: "pointer-events-none absolute top-14 start-2 w-20 h-20 opacity-25",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "34",
				cy: "34",
				r: "10",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "50",
				cy: "42",
				r: "10",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "44",
				cy: "58",
				r: "10",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "28",
				cy: "54",
				r: "10",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "24",
				cy: "39",
				r: "10",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "37",
				cy: "46",
				r: "7",
				fill: "#FFFFFF"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "72",
				cy: "24",
				r: "5",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "22",
				cy: "82",
				r: "4",
				fill: col
			})
		]
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 120 120",
		className: "pointer-events-none absolute bottom-10 end-2 w-24 h-24 opacity-25 rotate-180",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "34",
				cy: "34",
				r: "10",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "50",
				cy: "42",
				r: "10",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "44",
				cy: "58",
				r: "10",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "28",
				cy: "54",
				r: "10",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "24",
				cy: "39",
				r: "10",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "37",
				cy: "46",
				r: "7",
				fill: "#FFFFFF"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "72",
				cy: "24",
				r: "5",
				fill: col
			})
		]
	})] });
	if (theme.floralAccent === "lavender") return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 100 160",
		className: "pointer-events-none absolute top-14 end-1 w-16 h-28 opacity-25",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M52 145 Q50 85 56 20",
				stroke: col,
				strokeWidth: "3",
				fill: "none",
				strokeLinecap: "round"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "44",
				cy: "40",
				rx: "8",
				ry: "5",
				transform: "rotate(-30 44 40)",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "64",
				cy: "52",
				rx: "8",
				ry: "5",
				transform: "rotate(28 64 52)",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "42",
				cy: "68",
				rx: "9",
				ry: "5.5",
				transform: "rotate(-28 42 68)",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "63",
				cy: "82",
				rx: "9",
				ry: "5.5",
				transform: "rotate(25 63 82)",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "44",
				cy: "98",
				rx: "8",
				ry: "5",
				transform: "rotate(-24 44 98)",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "56",
				cy: "20",
				rx: "6",
				ry: "9",
				fill: col
			})
		]
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 100 160",
		className: "pointer-events-none absolute bottom-10 start-1 w-16 h-28 opacity-25 rotate-180",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M52 145 Q50 85 56 20",
				stroke: col,
				strokeWidth: "3",
				fill: "none",
				strokeLinecap: "round"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "44",
				cy: "40",
				rx: "8",
				ry: "5",
				transform: "rotate(-30 44 40)",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "64",
				cy: "52",
				rx: "8",
				ry: "5",
				transform: "rotate(28 64 52)",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "42",
				cy: "68",
				rx: "9",
				ry: "5.5",
				transform: "rotate(-28 42 68)",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "63",
				cy: "82",
				rx: "9",
				ry: "5.5",
				transform: "rotate(25 63 82)",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "56",
				cy: "20",
				rx: "6",
				ry: "9",
				fill: col
			})
		]
	})] });
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 120 140",
		className: "pointer-events-none absolute top-14 start-1 w-20 h-24 opacity-25",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M16 120 Q42 74 86 22",
				stroke: col,
				strokeWidth: "3",
				fill: "none",
				strokeLinecap: "round"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M36 92 C20 82 22 62 42 66 C48 76 46 88 36 92 Z",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M56 64 C42 52 46 34 64 40 C68 50 66 60 56 64 Z",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M48 82 C64 88 76 74 66 62 C56 64 50 72 48 82 Z",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M68 52 C84 56 94 42 82 32 C74 34 68 42 68 52 Z",
				fill: col
			})
		]
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 120 140",
		className: "pointer-events-none absolute bottom-10 end-1 w-20 h-24 opacity-25 rotate-180",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M16 120 Q42 74 86 22",
				stroke: col,
				strokeWidth: "3",
				fill: "none",
				strokeLinecap: "round"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M36 92 C20 82 22 62 42 66 C48 76 46 88 36 92 Z",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M56 64 C42 52 46 34 64 40 C68 50 66 60 56 64 Z",
				fill: col
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M48 82 C64 88 76 74 66 62 C56 64 50 72 48 82 Z",
				fill: col
			})
		]
	})] });
}
function StatusTab({ token, currentUser, contacts, language, lowDataMode = false, onSelectUserChat, onMessageSent }) {
	const t = TRANSLATIONS[language];
	const locale = getLocaleForLanguage(language);
	const [headerTab, setHeaderTab] = (0, import_react.useState)("status");
	const [statuses, setStatuses] = (0, import_react.useState)([]);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [nowTick, setNowTick] = (0, import_react.useState)(() => Date.now());
	const [activeIndex, setActiveIndex] = (0, import_react.useState)(0);
	const [isMuted, setIsMuted] = (0, import_react.useState)(false);
	const [pausedMap, setPausedMap] = (0, import_react.useState)({});
	const [audioPlayingId, setAudioPlayingId] = (0, import_react.useState)(null);
	const [playingVoiceId, setPlayingVoiceId] = (0, import_react.useState)(null);
	const [popSticker, setPopSticker] = (0, import_react.useState)(null);
	const popTimerRef = (0, import_react.useRef)(null);
	const [replyText, setReplyText] = (0, import_react.useState)("");
	const [replyFocused, setReplyFocused] = (0, import_react.useState)(false);
	const [sendingReply, setSendingReply] = (0, import_react.useState)(false);
	const replyInputRef = (0, import_react.useRef)(null);
	const replyDraftRef = (0, import_react.useRef)("");
	const replyComposingRef = (0, import_react.useRef)(false);
	const replyComposingTextRef = (0, import_react.useRef)("");
	const [replyConfirmBanner, setReplyConfirmBanner] = (0, import_react.useState)(null);
	const [shareTarget, setShareTarget] = (0, import_react.useState)(null);
	const [shareSearch, setShareSearch] = (0, import_react.useState)("");
	const [sendingShareToId, setSendingShareToId] = (0, import_react.useState)(null);
	const [sentShareIds, setSentShareIds] = (0, import_react.useState)({});
	const [reposting, setReposting] = (0, import_react.useState)(false);
	const [repostedDone, setRepostedDone] = (0, import_react.useState)(false);
	const [confirmDeletePost, setConfirmDeletePost] = (0, import_react.useState)(null);
	const [deletingId, setDeletingId] = (0, import_react.useState)(null);
	const [viewersTargetPost, setViewersTargetPost] = (0, import_react.useState)(null);
	const [viewsVersion, setViewsVersion] = (0, import_react.useState)(0);
	const [composerOpen, setComposerOpen] = (0, import_react.useState)(false);
	const [composeMode, setComposeMode] = (0, import_react.useState)("text");
	const [composeText, setComposeText] = (0, import_react.useState)("");
	const [composeFocused, setComposeFocused] = (0, import_react.useState)(false);
	const composeTextareaRef = (0, import_react.useRef)(null);
	const composeCaptionInputRef = (0, import_react.useRef)(null);
	const composeDraftRef = (0, import_react.useRef)("");
	const composeComposingRef = (0, import_react.useRef)(false);
	const composeComposingTextRef = (0, import_react.useRef)("");
	const [composeThemeId, setComposeThemeId] = (0, import_react.useState)("sur_blue");
	const [composeFont, setComposeFont] = (0, import_react.useState)("bold");
	const [composeError, setComposeError] = (0, import_react.useState)("");
	const [compressing, setCompressing] = (0, import_react.useState)(false);
	const [compressPct, setCompressPct] = (0, import_react.useState)(0);
	const [posting, setPosting] = (0, import_react.useState)(false);
	const [stagedMedia, setStagedMedia] = (0, import_react.useState)(null);
	const [soundSheetPost, setSoundSheetPost] = (0, import_react.useState)(null);
	const [soundSheetPlaying, setSoundSheetPlaying] = (0, import_react.useState)(false);
	const [pendingSound, setPendingSound] = (0, import_react.useState)(null);
	const [soundPreviewOpen, setSoundPreviewOpen] = (0, import_react.useState)(false);
	const [soundPreviewPlaying, setSoundPreviewPlaying] = (0, import_react.useState)(true);
	const [soundPreviewCaption, setSoundPreviewCaption] = (0, import_react.useState)("");
	const feedRef = (0, import_react.useRef)(null);
	const slideRefs = (0, import_react.useRef)({});
	const videoElsRef = (0, import_react.useRef)({});
	const feedBgAudioRef = (0, import_react.useRef)(null);
	const soundSheetAudioRef = (0, import_react.useRef)(null);
	const previewSoundAudioRef = (0, import_react.useRef)(null);
	const previewVideoRef = (0, import_react.useRef)(null);
	const unifiedGalleryInputRef = (0, import_react.useRef)(null);
	const useSoundGalleryInputRef = (0, import_react.useRef)(null);
	useBackHandler(composerOpen, () => setComposerOpen(false), 40);
	useBackHandler(soundPreviewOpen, () => closeSoundPreview(), 45);
	useBackHandler(Boolean(soundSheetPost), () => setSoundSheetPost(null), 48);
	useBackHandler(Boolean(viewersTargetPost), () => setViewersTargetPost(null), 52);
	useBackHandler(Boolean(shareTarget), () => setShareTarget(null), 55);
	useBackHandler(Boolean(confirmDeletePost), () => setConfirmDeletePost(null), 56);
	const surFriends = (0, import_react.useMemo)(() => contacts.filter((c) => !c.isGroup && !c.user.id.startsWith("grp_") && c.user.id !== currentUser.id), [contacts, currentUser.id]);
	const friendIdSet = (0, import_react.useMemo)(() => new Set(surFriends.map((c) => c.user.id)), [surFriends]);
	const contactLookup = (0, import_react.useMemo)(() => new Map(surFriends.map((c) => [c.user.id, c.user])), [surFriends]);
	const loadStatuses = (0, import_react.useCallback)(async () => {
		try {
			const list = await dbService.fetchStatuses(token);
			setStatuses(list);
		} catch {} finally {
			setLoading(false);
		}
	}, [token]);
	(0, import_react.useEffect)(() => {
		loadStatuses();
		const handleOnline = () => {
			loadStatuses();
		};
		window.addEventListener("online", handleOnline);
		return () => window.removeEventListener("online", handleOnline);
	}, [loadStatuses]);
	(0, import_react.useEffect)(() => {
		const id = setInterval(() => {
			setNowTick(Date.now());
		}, 3e4);
		return () => clearInterval(id);
	}, []);
	const { myStatuses, friendStatuses } = (0, import_react.useMemo)(() => {
		const fresh = statuses.filter((st) => {
			if ((st.expiresAt ?? st.createdAt + 864e5) <= nowTick) return false;
			return st.userId === currentUser.id || friendIdSet.has(st.userId);
		}).map((st) => {
			if (st.userId === currentUser.id) return {
				...st,
				userName: currentUser.name,
				userAvatar: currentUser.avatar
			};
			const peer = contactLookup.get(st.userId);
			return peer ? {
				...st,
				userName: peer.name,
				userAvatar: peer.avatar
			} : st;
		}).sort((a, b) => b.createdAt - a.createdAt);
		return {
			myStatuses: fresh.filter((s) => s.userId === currentUser.id),
			friendStatuses: fresh.filter((s) => s.userId !== currentUser.id)
		};
	}, [
		statuses,
		nowTick,
		currentUser.id,
		currentUser.name,
		currentUser.avatar,
		friendIdSet,
		contactLookup
	]);
	const feedItems = (0, import_react.useMemo)(() => {
		if (headerTab === "my_status") return myStatuses;
		return friendStatuses.length > 0 ? friendStatuses : myStatuses;
	}, [
		headerTab,
		myStatuses,
		friendStatuses
	]);
	(0, import_react.useEffect)(() => {
		setActiveIndex(0);
		setReplyConfirmBanner(null);
		if (feedRef.current) feedRef.current.scrollTo({
			top: 0,
			behavior: "auto"
		});
	}, [headerTab]);
	(0, import_react.useEffect)(() => {
		if (feedItems.length === 0) setActiveIndex(0);
		else if (activeIndex >= feedItems.length) setActiveIndex(feedItems.length - 1);
	}, [feedItems.length, activeIndex]);
	const activePost = feedItems[activeIndex] || null;
	const activeMeta = (0, import_react.useMemo)(() => activePost ? decodeStatusMeta(activePost) : null, [activePost]);
	const anyModalOpen = composerOpen || soundPreviewOpen || Boolean(soundSheetPost) || Boolean(viewersTargetPost) || Boolean(shareTarget) || Boolean(confirmDeletePost);
	const stopFeedAudio = (0, import_react.useCallback)(() => {
		if (feedBgAudioRef.current) {
			feedBgAudioRef.current.pause();
			feedBgAudioRef.current = null;
		}
		setAudioPlayingId(null);
		setPlayingVoiceId(null);
	}, []);
	const stopSoundSheetAudio = (0, import_react.useCallback)(() => {
		if (soundSheetAudioRef.current) {
			soundSheetAudioRef.current.pause();
			soundSheetAudioRef.current = null;
		}
		setSoundSheetPlaying(false);
	}, []);
	const stopPreviewSoundAudio = (0, import_react.useCallback)(() => {
		if (previewSoundAudioRef.current) {
			previewSoundAudioRef.current.pause();
			previewSoundAudioRef.current = null;
		}
		setSoundPreviewPlaying(false);
	}, []);
	(0, import_react.useEffect)(() => {
		return () => {
			stopFeedAudio();
			stopSoundSheetAudio();
			stopPreviewSoundAudio();
			if (popTimerRef.current) clearTimeout(popTimerRef.current);
		};
	}, [
		stopFeedAudio,
		stopSoundSheetAudio,
		stopPreviewSoundAudio
	]);
	(0, import_react.useEffect)(() => {
		const root = feedRef.current;
		if (!root || feedItems.length === 0) return;
		const observer = new IntersectionObserver((entries) => {
			for (const entry of entries) if (entry.isIntersecting && entry.intersectionRatio >= .6) {
				const idx = Number(entry.target.dataset.feedIndex || 0);
				setActiveIndex(idx);
				setReplyConfirmBanner(null);
			}
		}, {
			root,
			threshold: [.6, .85]
		});
		Object.values(slideRefs.current).forEach((el) => {
			if (el) observer.observe(el);
		});
		return () => observer.disconnect();
	}, [feedItems.length, headerTab]);
	(0, import_react.useEffect)(() => {
		if (!activePost || activePost.userId === currentUser.id) return;
		recordStatusViewOrReaction(activePost.id, {
			viewerId: currentUser.id,
			viewerName: currentUser.name,
			viewerAvatar: currentUser.avatar
		});
		setViewsVersion((v) => v + 1);
	}, [
		activePost?.id,
		activePost?.userId,
		currentUser.id,
		currentUser.name,
		currentUser.avatar
	]);
	(0, import_react.useEffect)(() => {
		Object.entries(videoElsRef.current).forEach(([id, vid]) => {
			if (!vid) return;
			if (activePost?.id === id && activePost.type === "video" && !anyModalOpen && !pausedMap[id]) {
				const hasSeparateSound = Boolean(resolveAttachedSoundSrc(activePost));
				vid.muted = isMuted || hasSeparateSound;
				vid.play().catch(() => {
					vid.muted = true;
					vid.play().catch(() => {});
				});
			} else vid.pause();
		});
		stopFeedAudio();
		if (!activePost || anyModalOpen || pausedMap[activePost.id]) return;
		if (activePost.type === "voice") return;
		const soundSrc = resolveAttachedSoundSrc(activePost);
		if (!soundSrc) return;
		const audio = new Audio(soundSrc);
		audio.loop = true;
		audio.muted = isMuted;
		feedBgAudioRef.current = audio;
		audio.onplay = () => setAudioPlayingId(activePost.id);
		audio.onpause = () => setAudioPlayingId((cur) => cur === activePost.id ? null : cur);
		audio.play().catch(() => {
			setAudioPlayingId(null);
		});
		return () => {
			audio.pause();
			if (feedBgAudioRef.current === audio) feedBgAudioRef.current = null;
		};
	}, [
		activePost,
		anyModalOpen,
		isMuted,
		pausedMap,
		stopFeedAudio
	]);
	(0, import_react.useEffect)(() => {
		if (feedBgAudioRef.current) feedBgAudioRef.current.muted = isMuted;
	}, [isMuted]);
	(0, import_react.useEffect)(() => {
		stopSoundSheetAudio();
	}, [soundSheetPost?.id, stopSoundSheetAudio]);
	(0, import_react.useEffect)(() => {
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
			if (previewSoundAudioRef.current === audio) previewSoundAudioRef.current = null;
		};
	}, [
		soundPreviewOpen,
		pendingSound?.playableSrc,
		stopPreviewSoundAudio
	]);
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
	const handleToggleActiveMediaPlayback = (post) => {
		const hasSeparateSound = Boolean(resolveAttachedSoundSrc(post));
		if (post.type === "video" || hasSeparateSound) {
			if (hasSeparateSound && !audioPlayingId && !pausedMap[post.id] && feedBgAudioRef.current) {
				feedBgAudioRef.current.muted = false;
				setIsMuted(false);
				feedBgAudioRef.current.play().catch(() => {});
				return;
			}
			setPausedMap((prev) => ({
				...prev,
				[post.id]: !prev[post.id]
			}));
		}
	};
	const handleToggleLegacyVoice = (post) => {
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
	const buildReplyPreview = (post) => {
		const safeText = typeof post.text === "string" ? post.text : "";
		const labelMap = {
			text: safeText.slice(0, 70),
			image: safeText ? `📷 ${safeText.slice(0, 55)}` : `📷 ${t.statusTab.typePhoto}`,
			video: safeText ? `🎬 ${safeText.slice(0, 55)}` : `🎬 ${t.statusTab.videoShortLabel}`,
			voice: safeText ? `🎤 ${safeText.slice(0, 55)}` : `🎤 ${t.statusTab.voiceStatusLabel}`
		};
		const msgType = post.type === "image" ? "image" : post.type === "video" ? "video" : post.type === "voice" ? "voice" : "text";
		return {
			id: post.id,
			senderId: post.userId,
			senderName: `${post.userName} · ${t.statusTab.title}`,
			type: msgType,
			text: labelMap[post.type]
		};
	};
	const syncReplyDraftFromEl = (0, import_react.useCallback)((el, opts) => {
		const domVal = el?.value ?? "";
		const fallback = opts?.fallbackData ?? "";
		const effective = domVal.length > 0 ? domVal : fallback;
		if (!effective && replyComposingRef.current && !opts?.allowEmptyDuringComposition && replyDraftRef.current.length > 0) return;
		if (effective !== replyDraftRef.current) {
			replyDraftRef.current = effective;
			setReplyText(effective);
		}
	}, []);
	const clearReplyInput = (0, import_react.useCallback)(() => {
		replyDraftRef.current = "";
		replyComposingRef.current = false;
		replyComposingTextRef.current = "";
		if (replyInputRef.current) replyInputRef.current.value = "";
		setReplyText("");
	}, []);
	const syncComposeDraftFromEl = (0, import_react.useCallback)((el, maxLen, opts) => {
		const domVal = el?.value ?? "";
		const fallback = opts?.fallbackData ?? "";
		const raw = domVal.length > 0 ? domVal : fallback;
		const effective = raw.length > maxLen ? raw.slice(0, maxLen) : raw;
		if (!effective && composeComposingRef.current && !opts?.allowEmptyDuringComposition && composeDraftRef.current.length > 0) return;
		if (effective !== composeDraftRef.current) {
			composeDraftRef.current = effective;
			setComposeText(effective);
		}
	}, []);
	const activePostIdForReply = activePost?.id ?? "";
	const showReplyInput = headerTab !== "my_status" && Boolean(activePost) && activePost?.userId !== currentUser.id;
	(0, import_react.useEffect)(() => {
		const el = replyInputRef.current;
		if (!el || !showReplyInput) return;
		const handleBeforeInput = (ev) => {
			const ie = ev;
			if (typeof ie.data === "string" && ie.data.length > 0) {
				replyComposingTextRef.current = el.value.length > 0 ? el.value : ie.data;
				syncReplyDraftFromEl(el, { fallbackData: replyComposingTextRef.current });
			}
			requestAnimationFrame(() => {
				if (replyInputRef.current) syncReplyDraftFromEl(replyInputRef.current, { fallbackData: replyComposingTextRef.current });
			});
		};
		const handleNativeInput = () => {
			syncReplyDraftFromEl(el, {
				fallbackData: replyComposingTextRef.current,
				allowEmptyDuringComposition: el.value.length === 0 && !replyComposingRef.current
			});
		};
		const handleTextInput = (ev) => {
			const data = ev.data;
			if (typeof data === "string" && data.length > 0) {
				replyComposingTextRef.current = el.value.length > 0 ? el.value : data;
				syncReplyDraftFromEl(el, { fallbackData: replyComposingTextRef.current });
			}
		};
		const handleCompStart = () => {
			replyComposingRef.current = true;
		};
		const handleCompUpdate = (ev) => {
			replyComposingRef.current = true;
			if (typeof ev.data === "string") replyComposingTextRef.current = ev.data;
			syncReplyDraftFromEl(el, {
				fallbackData: replyComposingTextRef.current,
				allowEmptyDuringComposition: ev.data === ""
			});
			requestAnimationFrame(() => {
				if (replyInputRef.current) syncReplyDraftFromEl(replyInputRef.current, {
					fallbackData: replyComposingTextRef.current,
					allowEmptyDuringComposition: ev.data === ""
				});
			});
		};
		const handleCompEnd = () => {
			replyComposingRef.current = false;
			replyComposingTextRef.current = "";
			syncReplyDraftFromEl(el, { allowEmptyDuringComposition: true });
			requestAnimationFrame(() => {
				if (replyInputRef.current) syncReplyDraftFromEl(replyInputRef.current, { allowEmptyDuringComposition: true });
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
	}, [
		showReplyInput,
		activePostIdForReply,
		syncReplyDraftFromEl
	]);
	(0, import_react.useEffect)(() => {
		if (!replyFocused || !showReplyInput) return;
		const timer = window.setInterval(() => {
			const el = replyInputRef.current;
			if (!el) return;
			const domVal = el.value;
			if (domVal.length > 0 && domVal !== replyDraftRef.current) syncReplyDraftFromEl(el);
			else if (domVal.length === 0 && replyDraftRef.current.length > 0 && !replyComposingRef.current) syncReplyDraftFromEl(el, { allowEmptyDuringComposition: true });
		}, 120);
		return () => window.clearInterval(timer);
	}, [
		replyFocused,
		showReplyInput,
		syncReplyDraftFromEl
	]);
	(0, import_react.useEffect)(() => {
		clearReplyInput();
	}, [activePostIdForReply, clearReplyInput]);
	(0, import_react.useEffect)(() => {
		if (!composerOpen) return;
		const el = composeMode === "text" ? composeTextareaRef.current : composeCaptionInputRef.current;
		if (!el) return;
		const maxLen = composeMode === "text" ? 300 : 200;
		const handleBeforeInput = (ev) => {
			const ie = ev;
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
				allowEmptyDuringComposition: el.value.length === 0 && !composeComposingRef.current
			});
		};
		const handleTextInput = (ev) => {
			const data = ev.data;
			if (typeof data === "string" && data.length > 0) {
				composeComposingTextRef.current = el.value.length > 0 ? el.value : data;
				syncComposeDraftFromEl(el, maxLen, { fallbackData: composeComposingTextRef.current });
			}
		};
		const handleCompStart = () => {
			composeComposingRef.current = true;
		};
		const handleCompUpdate = (ev) => {
			const ce = ev;
			composeComposingRef.current = true;
			if (typeof ce.data === "string") composeComposingTextRef.current = ce.data;
			syncComposeDraftFromEl(el, maxLen, {
				fallbackData: composeComposingTextRef.current,
				allowEmptyDuringComposition: ce.data === ""
			});
			requestAnimationFrame(() => {
				syncComposeDraftFromEl(el, maxLen, {
					fallbackData: composeComposingTextRef.current,
					allowEmptyDuringComposition: ce.data === ""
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
	}, [
		composerOpen,
		composeMode,
		syncComposeDraftFromEl
	]);
	(0, import_react.useEffect)(() => {
		if (!composerOpen || !composeFocused) return;
		const maxLen = composeMode === "text" ? 300 : 200;
		const timer = window.setInterval(() => {
			const el = composeMode === "text" ? composeTextareaRef.current : composeCaptionInputRef.current;
			if (!el) return;
			const domVal = el.value;
			if (domVal.length > 0 && domVal !== composeDraftRef.current) syncComposeDraftFromEl(el, maxLen);
			else if (domVal.length === 0 && composeDraftRef.current.length > 0 && !composeComposingRef.current) syncComposeDraftFromEl(el, maxLen, { allowEmptyDuringComposition: true });
		}, 120);
		return () => window.clearInterval(timer);
	}, [
		composerOpen,
		composeFocused,
		composeMode,
		syncComposeDraftFromEl
	]);
	const handleSendTextReply = async () => {
		if (!activePost || activePost.userId === currentUser.id) return;
		const body = (replyInputRef.current?.value || replyDraftRef.current || replyComposingTextRef.current || replyText).trim();
		if (!body || sendingReply) return;
		setSendingReply(true);
		try {
			const sent = await dbService.sendTextMessage(token, activePost.userId, body, { replyTo: buildReplyPreview(activePost) });
			onMessageSent?.(sent);
			recordStatusViewOrReaction(activePost.id, {
				viewerId: currentUser.id,
				viewerName: currentUser.name,
				viewerAvatar: currentUser.avatar,
				reactionText: body
			});
			setViewsVersion((v) => v + 1);
			clearReplyInput();
			setReplyConfirmBanner({
				peerId: activePost.userId,
				peerName: activePost.userName
			});
			setTimeout(() => {
				setReplyConfirmBanner((cur) => cur?.peerId === activePost.userId ? null : cur);
			}, 3200);
		} catch {} finally {
			setSendingReply(false);
		}
	};
	const handleSendLargeSticker = async (sticker) => {
		if (!activePost || activePost.userId === currentUser.id || sendingReply) return;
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
				replyTo: buildReplyPreview(activePost)
			});
			onMessageSent?.(sent);
			recordStatusViewOrReaction(activePost.id, {
				viewerId: currentUser.id,
				viewerName: currentUser.name,
				viewerAvatar: currentUser.avatar,
				stickerId: sticker.id,
				reactionText: sticker.label
			});
			setViewsVersion((v) => v + 1);
			setReplyConfirmBanner({
				peerId: activePost.userId,
				peerName: activePost.userName
			});
			setTimeout(() => {
				setReplyConfirmBanner((cur) => cur?.peerId === activePost.userId ? null : cur);
			}, 3200);
		} catch {
			try {
				const sent = await dbService.sendTextMessage(token, activePost.userId, sticker.label, { replyTo: buildReplyPreview(activePost) });
				onMessageSent?.(sent);
			} catch {}
		} finally {
			setSendingReply(false);
		}
	};
	const handleRepostToMyStatus = async () => {
		if (!shareTarget || reposting) return;
		setReposting(true);
		try {
			const meta = decodeStatusMeta(shareTarget);
			const moodStr = encodeStatusMood({
				themeId: shareTarget.type === "text" ? meta.theme.id : void 0,
				fontStyle: shareTarget.type === "text" ? meta.fontStyle : void 0,
				hasSound: meta.hasSound,
				repostAuthor: shareTarget.userName
			});
			const created = await dbService.postStatus(token, {
				type: shareTarget.type,
				text: shareTarget.text,
				mood: moodStr,
				bgStyle: shareTarget.type === "text" ? toFirestoreSafeBgStyle(meta.theme.id) : void 0,
				mediaUrl: shareTarget.mediaUrl,
				mediaBase64: shareTarget.mediaBase64,
				mediaMimeType: shareTarget.mediaMimeType,
				audioUrl: shareTarget.audioUrl,
				audioBase64: shareTarget.audioBase64,
				audioMimeType: shareTarget.audioMimeType,
				durationSec: shareTarget.durationSec,
				sizeBytes: shareTarget.sizeBytes,
				privacy: "friends",
				allowShare: true
			});
			setStatuses((prev) => [created, ...prev]);
			setRepostedDone(true);
		} catch {} finally {
			setReposting(false);
		}
	};
	const handleShareToSurFriend = async (friendId) => {
		if (!shareTarget || sendingShareToId) return;
		setSendingShareToId(friendId);
		try {
			let sent;
			if (shareTarget.type === "image" || shareTarget.type === "video") {
				const b64 = shareTarget.mediaBase64 || (shareTarget.mediaUrl ? await fetchMediaAsBase64(shareTarget.mediaUrl, t.statusTab.loadMediaError, t.statusTab.readMediaError) : "");
				if (b64) sent = await dbService.sendMediaMessage(token, friendId, {
					type: shareTarget.type,
					mediaBase64: b64,
					mediaMimeType: shareTarget.mediaMimeType || (shareTarget.type === "video" ? "video/webm" : "image/jpeg"),
					mediaQuality: "normal",
					fileName: shareTarget.type === "video" ? `sur_status_${shareTarget.id}.webm` : `sur_status_${shareTarget.id}.jpg`,
					fileSize: shareTarget.sizeBytes || Math.floor(b64.length * 3 / 4),
					text: shareTarget.text || shareTarget.userName,
					forwarded: true
				});
				else sent = await dbService.sendTextMessage(token, friendId, shareTarget.text || shareTarget.userName, { forwarded: true });
			} else sent = await dbService.sendTextMessage(token, friendId, shareTarget.text || shareTarget.userName, { forwarded: true });
			onMessageSent?.(sent);
			setSentShareIds((prev) => ({
				...prev,
				[friendId]: true
			}));
		} catch {} finally {
			setSendingShareToId(null);
		}
	};
	const handleConfirmDelete = async () => {
		if (!confirmDeletePost) return;
		const targetId = confirmDeletePost.id;
		setDeletingId(targetId);
		try {
			await dbService.deleteStatus(token, targetId);
			setStatuses((prev) => prev.filter((s) => s.id !== targetId));
			setConfirmDeletePost(null);
		} catch {} finally {
			setDeletingId(null);
		}
	};
	const processUnifiedGalleryFile = async (file) => {
		if (!file) return null;
		setComposeError("");
		setCompressing(true);
		setCompressPct(15);
		try {
			if (file.type.startsWith("video/")) {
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
					durationSec: result.durationSec || Math.max(1, Math.round(dur))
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
					compressedBytes: result.sizeBytes
				};
			}
		} catch (err) {
			setComposeError(err instanceof Error ? err.message : file.type.startsWith("video/") ? t.statusTab.processVideoError : t.statusTab.processPhotoError);
			return null;
		} finally {
			setCompressing(false);
		}
	};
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
	const handleComposerGalleryChange = async (e) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		const processed = await processUnifiedGalleryFile(file);
		if (processed) {
			setStagedMedia(processed);
			setComposeMode("video");
		}
	};
	const canPostComposer = (0, import_react.useMemo)(() => {
		if (posting || compressing) return false;
		if (composeMode === "text") return composeText.trim().length > 0 || composeDraftRef.current.trim().length > 0 || composeComposingTextRef.current.trim().length > 0;
		return Boolean(stagedMedia);
	}, [
		posting,
		compressing,
		composeMode,
		composeText,
		stagedMedia
	]);
	const handlePublishFromComposer = async () => {
		if (!canPostComposer) return;
		const liveComposeText = ((composeMode === "text" ? composeTextareaRef.current?.value : composeCaptionInputRef.current?.value) || composeDraftRef.current || composeComposingTextRef.current || composeText).slice(0, composeMode === "text" ? 300 : 200).trim();
		if (composeMode === "text" && !liveComposeText) return;
		setPosting(true);
		setComposeError("");
		try {
			const isText = composeMode === "text";
			const postType = isText ? "text" : stagedMedia.mediaType;
			const moodStr = isText ? encodeStatusMood({
				themeId: composeThemeId,
				fontStyle: composeFont
			}) : postType === "video" ? encodeStatusMood({ hasSound: true }) : void 0;
			const created = await dbService.postStatus(token, {
				type: postType,
				text: liveComposeText,
				mood: moodStr,
				bgStyle: isText ? toFirestoreSafeBgStyle(composeThemeId) : void 0,
				mediaBase64: !isText ? stagedMedia?.base64 : void 0,
				mediaMimeType: !isText ? stagedMedia?.mimeType : void 0,
				durationSec: !isText ? stagedMedia?.durationSec : void 0,
				sizeBytes: !isText ? stagedMedia?.compressedBytes : void 0,
				privacy: "friends",
				allowShare: true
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
	const handleClickUseThisSound = () => {
		if (!soundSheetPost) return;
		const extracted = resolveExtractableSound(soundSheetPost);
		if (!extracted) return;
		stopSoundSheetAudio();
		setPendingSound(extracted);
		setSoundSheetPost(null);
		useSoundGalleryInputRef.current?.click();
	};
	const handleUseSoundGalleryChange = async (e) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file || !pendingSound) return;
		setSoundPreviewCaption("");
		setSoundPreviewOpen(true);
		setStagedMedia(null);
		const processed = await processUnifiedGalleryFile(file);
		if (processed) setStagedMedia(processed);
		else {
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
				allowShare: true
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
	const filteredShareFriends = (0, import_react.useMemo)(() => {
		const q = shareSearch.trim().toLowerCase();
		if (!q) return surFriends;
		return surFriends.filter((c) => (c.user.name || "").toLowerCase().includes(q));
	}, [surFriends, shareSearch]);
	const activeMyStatusViewers = (0, import_react.useMemo)(() => {
		if (!viewersTargetPost) return [];
		return getStatusViewers(viewersTargetPost.id);
	}, [viewersTargetPost, viewsVersion]);
	const activePostViewCount = (0, import_react.useMemo)(() => {
		if (!activePost || activePost.userId !== currentUser.id) return 0;
		return getStatusViewers(activePost.id).length;
	}, [
		activePost,
		currentUser.id,
		viewsVersion
	]);
	const activePostSound = (0, import_react.useMemo)(() => activePost && activeMeta?.hasSound ? resolveExtractableSound(activePost) : null, [activePost, activeMeta]);
	const isDiscSpinning = Boolean(activePost && activePostSound && !anyModalOpen && !pausedMap[activePost.id]);
	const isActiveOwnPost = Boolean(activePost && activePost.userId === currentUser.id);
	const activeComposerTheme = getThemeConfig(composeThemeId);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex-1 flex flex-col min-h-0 relative overflow-hidden pb-[calc(46px+env(safe-area-inset-bottom,0px))] md:pb-0",
		style: { backgroundColor: STATUS_SOLID_BG },
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				ref: unifiedGalleryInputRef,
				type: "file",
				accept: "image/*,video/*",
				className: "hidden",
				onChange: handleComposerGalleryChange
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				ref: useSoundGalleryInputRef,
				type: "file",
				accept: "image/*,video/*",
				className: "hidden",
				onChange: handleUseSoundGalleryChange
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("header", {
				className: "relative z-20 bg-[#167BE0] shadow-[0_1px_4px_rgba(15,23,42,0.10)] pt-safe shrink-0",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "px-3 py-2 grid grid-cols-[44px_1fr_44px] items-center h-[62px]",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-11 h-11",
							"aria-hidden": "true"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							role: "tablist",
							className: "flex items-center justify-center gap-2 min-w-0",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									role: "tab",
									"aria-selected": headerTab === "my_status",
									onClick: () => setHeaderTab("my_status"),
									className: `min-h-[34px] text-[13.5px] leading-none whitespace-nowrap shrink-0 transition-all ${headerTab === "my_status" ? "px-3.5 py-1.5 rounded-full border-[1.5px] border-white bg-white/12 text-white font-bold" : "px-2.5 py-1.5 rounded-full border-[1.5px] border-transparent text-white/80 hover:text-white font-medium"}`,
									children: t.statusTab.myStatus
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-white/45 text-sm select-none",
									"aria-hidden": "true",
									children: "|"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									role: "tab",
									"aria-selected": headerTab === "status",
									onClick: () => setHeaderTab("status"),
									className: `min-h-[34px] text-[13.5px] leading-none whitespace-nowrap shrink-0 transition-all ${headerTab === "status" ? "px-3.5 py-1.5 rounded-full border-[1.5px] border-white bg-white/12 text-white font-bold" : "px-2.5 py-1.5 rounded-full border-[1.5px] border-transparent text-white/80 hover:text-white font-medium"}`,
									children: t.statusTab.title
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex items-center justify-end w-11 h-11",
							children: activePost && activePostSound && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setSoundSheetPost(activePost),
								"aria-label": t.statusTab.musicDiscAria,
								className: "w-10 h-10 flex items-center justify-center rounded-full focus:outline-none active:scale-90 transition-transform",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: `w-7 h-7 rounded-full bg-slate-900 border-[1.5px] border-white/90 flex items-center justify-center relative overflow-hidden ${isDiscSpinning ? "animate-[spin_5s_linear_infinite]" : ""}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "absolute inset-[3px] rounded-full border border-white/20" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "w-2.5 h-2.5 rounded-full bg-[#167BE0] border border-white flex items-center justify-center",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "w-1 h-1 rounded-full bg-white" })
									})]
								})
							})
						})
					]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				ref: feedRef,
				className: "flex-1 min-h-0 overflow-y-auto snap-y snap-mandatory no-scrollbar relative",
				style: { backgroundColor: STATUS_SOLID_BG },
				children: loading && feedItems.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "h-full flex items-center justify-center px-6",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "w-8 h-8 rounded-full border-2 border-[#167BE0] border-t-transparent animate-spin" })
				}) : feedItems.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "h-full flex flex-col items-center justify-center p-6 text-center",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-14 h-14 rounded-2xl bg-[#167BE0]/10 flex items-center justify-center text-[#167BE0] mb-3.5",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, { className: "w-7 h-7" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[15px] font-bold text-slate-900 mb-1",
							children: headerTab === "my_status" ? t.statusTab.noMyStatusYet : t.statusTab.noFriendStatusYet
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-slate-500 mb-5 max-w-xs leading-relaxed",
							children: t.statusTab.autoDeleteNote
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: openNewStatusComposer,
							className: "px-5 min-h-[44px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-sm font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-all",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-4 h-4" }), t.statusTab.createStatus]
						})
					]
				}) : feedItems.map((post, idx) => {
					const isCurrent = idx === activeIndex;
					const meta = decodeStatusMeta(post);
					const mediaSrc = resolveMediaSrc(post);
					const hasAttachedSound = Boolean(resolveAttachedSoundSrc(post));
					const isMine = post.userId === currentUser.id;
					const isPaused = Boolean(pausedMap[post.id]);
					const isVoicePlaying = playingVoiceId === post.id;
					const postViewCount = isMine ? getStatusViewers(post.id).length : 0;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
						"data-feed-index": idx,
						ref: (el) => {
							slideRefs.current[idx] = el;
						},
						className: "h-full w-full snap-start snap-always flex items-center justify-center px-3 py-2 select-none",
						style: { backgroundColor: STATUS_SOLID_BG },
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "h-full max-h-full aspect-[9/16] max-w-full rounded-2xl overflow-hidden relative flex items-center justify-center",
							style: {
								backgroundColor: post.type === "text" ? meta.theme.bgHex : STATUS_SOLID_BG,
								border: post.type === "text" && meta.theme.borderHex ? `1px solid ${meta.theme.borderHex}` : post.type !== "text" ? "1px solid rgba(15,23,42,0.08)" : void 0
							},
							onClick: () => handleToggleActiveMediaPlayback(post),
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "absolute inset-x-0 top-0 z-20 px-3 pt-2.5 pb-4 flex items-center justify-between gap-2 pointer-events-none",
									style: post.type !== "text" ? { background: "linear-gradient(to bottom, rgba(15,23,42,0.48), transparent)" } : void 0,
									children: [isMine ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: (e) => {
											e.stopPropagation();
											setViewersTargetPost(post);
										},
										className: `pointer-events-auto min-h-[34px] px-2.5 py-1 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${post.type === "text" && (meta.theme.id === "white" || meta.theme.id === "soft_peach" || meta.theme.id === "soft_lavender" || meta.theme.id === "soft_mint") ? "bg-slate-900/10 text-slate-900 hover:bg-slate-900/15" : "bg-black/35 text-white hover:bg-black/50"}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "tabular-nums",
											children: [
												postViewCount,
												" ",
												t.statusTab.viewsCountLabel
											]
										})]
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2 min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
											name: post.userName,
											src: post.userAvatar,
											size: "sm"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[13px] font-bold truncate leading-tight",
												style: {
													color: post.type === "text" ? meta.theme.textColor : "#FFFFFF",
													textShadow: post.type === "text" ? meta.theme.textShadow : "0 1px 3px rgba(0,0,0,0.45)"
												},
												children: post.userName
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10.5px] tabular-nums leading-tight mt-0.5 truncate opacity-85",
												style: { color: post.type === "text" ? meta.theme.textColor : "#F1F5F9" },
												children: [
													formatRelativeTime(post.createdAt, locale),
													" ·",
													" ",
													formatExpiryRemaining(post.expiresAt, t.statusTab.hoursLeft, t.statusTab.minsLeft),
													meta.isRepost && meta.repostAuthor ? ` · ${t.statusTab.repostedBadge}` : ""
												]
											})]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-1.5 shrink-0 pointer-events-auto",
										onClick: (e) => e.stopPropagation(),
										children: [(post.type === "video" || hasAttachedSound) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setIsMuted((m) => !m),
											"aria-label": isMuted ? t.statusTab.unmuteLabel : t.statusTab.muteLabel,
											className: "w-8 h-8 rounded-full bg-black/35 hover:bg-black/50 text-white flex items-center justify-center transition-colors",
											children: isMuted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(VolumeX, { className: "w-4 h-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Volume2, { className: "w-4 h-4" })
										}), isMine && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setConfirmDeletePost(post),
											"aria-label": t.statusTab.deleteStatus,
											className: "w-8 h-8 rounded-full bg-rose-600/85 hover:bg-rose-700 text-white flex items-center justify-center transition-colors",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-3.5 h-3.5" })
										})]
									})]
								}),
								post.type === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
									mediaSrc ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
										ref: (el) => {
											videoElsRef.current[post.id] = el;
										},
										src: mediaSrc,
										playsInline: true,
										loop: true,
										preload: isCurrent ? lowDataMode ? "metadata" : "auto" : "none",
										muted: isMuted || hasAttachedSound,
										className: "w-full h-full object-contain"
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-slate-500 text-xs",
										children: t.statusTab.videoUnavailable
									}),
									isPaused && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "absolute inset-0 flex items-center justify-center bg-black/20 pointer-events-none",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "w-13 h-13 rounded-full bg-black/60 text-white flex items-center justify-center",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-6 h-6 ms-0.5" })
										})
									}),
									(post.text || "").trim() && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "absolute inset-x-3 bottom-3 z-10 pointer-events-none flex justify-center",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "px-3 py-1.5 rounded-xl bg-black/60 text-white text-xs sm:text-[13px] font-medium leading-snug text-center break-words max-w-full",
											children: post.text
										})
									})
								] }) : post.type === "image" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
									mediaSrc ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
										src: mediaSrc,
										alt: post.userName,
										referrerPolicy: "no-referrer",
										loading: isCurrent ? "eager" : "lazy",
										decoding: "async",
										className: "w-full h-full object-contain"
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-slate-500 text-xs",
										children: t.statusTab.photoUnavailable
									}),
									hasAttachedSound && isPaused && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "absolute inset-0 flex items-center justify-center bg-black/15 pointer-events-none",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "w-12 h-12 rounded-full bg-black/55 text-white flex items-center justify-center",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-5 h-5 ms-0.5" })
										})
									}),
									(post.text || "").trim() && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "absolute inset-x-3 bottom-3 z-10 pointer-events-none flex justify-center",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "px-3 py-1.5 rounded-xl bg-black/60 text-white text-xs sm:text-[13px] font-medium leading-snug text-center break-words max-w-full",
											children: post.text
										})
									})
								] }) : post.type === "voice" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "w-full h-full flex flex-col items-center justify-center text-center px-6 relative",
									style: {
										backgroundColor: "#167BE0",
										backgroundImage: "radial-gradient(rgba(255,255,255,0.16) 1.35px, transparent 1.35px)",
										backgroundSize: "20px 20px"
									},
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: (e) => {
											e.stopPropagation();
											handleToggleLegacyVoice(post);
										},
										className: "w-16 h-16 rounded-full bg-white text-[#167BE0] flex items-center justify-center active:scale-95 transition-transform mb-4",
										"aria-label": isVoicePlaying ? t.statusTab.pauseLabel : t.statusTab.playLabel,
										children: isVoicePlaying ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, { className: "w-7 h-7" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-7 h-7 ms-0.5" })
									}), (post.text || "").trim() && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-white text-base font-bold leading-snug max-w-xs break-words",
										style: { textShadow: "0 1px 3px rgba(0,0,0,0.28)" },
										children: post.text
									})]
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "w-full h-full relative flex items-center justify-center text-center px-7 py-16",
									style: {
										backgroundColor: meta.theme.bgHex,
										backgroundImage: `radial-gradient(${meta.theme.dotColor} 1.35px, transparent 1.35px)`,
										backgroundSize: "20px 20px"
									},
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FlatFloralAccents, { theme: meta.theme }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: `relative z-10 text-xl sm:text-2xl leading-relaxed break-words max-w-[92%] ${getFontClassForStatus(meta.fontStyle)}`,
										style: {
											color: meta.theme.textColor,
											textShadow: meta.theme.textShadow
										},
										children: post.text
									})]
								}),
								isCurrent && popSticker && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "absolute inset-0 z-30 flex items-center justify-center pointer-events-none",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "animate-bounce",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StickerSvg, {
											sticker: popSticker,
											className: "w-32 h-32"
										})
									})
								})
							]
						})
					}, post.id);
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "shrink-0 z-20 px-2.5 pt-1 pb-1.5 border-t border-slate-200/80 space-y-1",
				style: { backgroundColor: STATUS_SOLID_BG },
				children: [
					replyConfirmBanner && activePost && replyConfirmBanner.peerId === activePost.userId && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-2 px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-semibold",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5" }), t.statusTab.sentToChat]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onSelectUserChat(replyConfirmBanner.peerId),
							className: "underline font-bold",
							children: t.statusTab.viewInChat
						})]
					}),
					activePost && !isActiveOwnPost && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-pan-x py-0",
						"aria-label": t.statusTab.stickersTitle,
						children: STATUS_STICKERS.map((sticker) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: sendingReply,
							onClick: () => handleSendLargeSticker(sticker),
							title: sticker.label,
							"aria-label": sticker.label,
							className: "w-9 h-9 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center shrink-0 active:scale-90 hover:border-[#167BE0]/50 transition-transform",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StickerSvg, {
								sticker,
								className: "w-7 h-7"
							})
						}, sticker.id))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-1.5",
						children: [headerTab === "my_status" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: openNewStatusComposer,
							className: "flex-1 h-9 px-3.5 rounded-full bg-white border border-slate-200 hover:border-[#167BE0] text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-3.5 h-3.5 text-[#167BE0]" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.statusTab.createStatus }),
								activePost && activePost.userId === currentUser.id && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-slate-400 font-normal tabular-nums",
									children: [
										"· ",
										activePostViewCount,
										" ",
										t.statusTab.viewsCountLabel
									]
								})
							]
						}) : activePost && !isActiveOwnPost ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex-1 flex items-center gap-1 bg-white border border-slate-200 rounded-full ps-3 pe-1 h-9 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								ref: replyInputRef,
								type: "text",
								defaultValue: "",
								onFocus: () => setReplyFocused(true),
								onBlur: () => {
									setReplyFocused(false);
									syncReplyDraftFromEl(replyInputRef.current, { allowEmptyDuringComposition: true });
								},
								onChange: (e) => syncReplyDraftFromEl(e.currentTarget),
								onKeyUp: (e) => syncReplyDraftFromEl(e.currentTarget),
								onKeyDown: (e) => {
									if (e.key === "Enter" && !e.nativeEvent.isComposing) {
										e.preventDefault();
										handleSendTextReply();
									}
								},
								placeholder: t.statusTab.replyPlaceholder,
								className: "flex-1 min-w-0 bg-transparent text-slate-900 placeholder:text-slate-400 text-[13px] focus:outline-none"
							}), replyText.trim().length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onMouseDown: (e) => e.preventDefault(),
								onClick: handleSendTextReply,
								disabled: sendingReply,
								"aria-label": t.statusTab.sendAria,
								className: "w-7 h-7 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white flex items-center justify-center shrink-0 transition-colors",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "w-3.5 h-3.5" })
							})]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: openNewStatusComposer,
							className: "flex-1 h-9 px-3.5 rounded-full bg-white border border-slate-200 hover:border-[#167BE0] text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-3.5 h-3.5 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.statusTab.createStatus })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: !activePost,
							onClick: () => {
								if (!activePost) return;
								setShareTarget(activePost);
								setShareSearch("");
								setSentShareIds({});
								setRepostedDone(false);
							},
							className: "h-9 px-2.5 rounded-full bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-45 text-white text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95 transition-all shrink-0",
							"aria-label": t.statusTab.share,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Share2, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.statusTab.share })]
						})]
					})
				]
			}),
			soundSheetPost && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4",
				onClick: () => setSoundSheetPost(null),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col p-5 space-y-5",
					onClick: (e) => e.stopPropagation(),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-3 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: `w-12 h-12 rounded-full bg-slate-900 border-2 border-[#167BE0] flex items-center justify-center text-white shrink-0 ${soundSheetPlaying ? "animate-[spin_4s_linear_infinite]" : ""}`,
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Disc3, { className: "w-6 h-6" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
									className: "text-[15px] font-bold text-slate-900 truncate",
									children: t.statusTab.originalSound
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs text-slate-500 truncate",
									children: soundSheetPost.userName
								})]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: toggleSoundSheetPlayback,
							"aria-label": soundSheetPlaying ? t.statusTab.pauseLabel : t.statusTab.playLabel,
							className: "w-11 h-11 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center shrink-0 transition-colors",
							children: soundSheetPlaying ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, { className: "w-5 h-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-5 h-5 ms-0.5" })
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: handleClickUseThisSound,
						className: "w-full min-h-[48px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-all",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Music, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.statusTab.useThisSound })]
					})]
				})
			}),
			soundPreviewOpen && pendingSound && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4",
				onClick: closeSoundPreview,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[92vh]",
					onClick: (e) => e.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-3 border-b border-slate-100 flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
									className: "text-sm font-bold text-slate-900 truncate",
									children: t.statusTab.soundPreviewTitle
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-[11px] text-slate-500 truncate",
									children: t.statusTab.tapToListen
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: closeSoundPreview,
								className: "w-9 h-9 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-4 space-y-3 overflow-y-auto",
							children: [
								compressing ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "w-full max-w-[200px] mx-auto aspect-[9/16] rounded-2xl bg-[#EEF2F6] flex flex-col items-center justify-center gap-2 text-xs font-semibold text-[#167BE0] tabular-nums",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "w-7 h-7 rounded-full border-2 border-[#167BE0] border-t-transparent animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
										t.statusTab.compressing,
										" ",
										compressPct,
										"%"
									] })]
								}) : stagedMedia ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "w-full max-w-[210px] mx-auto aspect-[9/16] rounded-2xl overflow-hidden relative flex items-center justify-center border border-slate-200",
									style: { backgroundColor: "#EEF2F6" },
									onClick: toggleSoundPreviewPlayback,
									children: [
										stagedMedia.mediaType === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
											ref: previewVideoRef,
											src: stagedMedia.dataUrl,
											autoPlay: true,
											loop: true,
											muted: true,
											playsInline: true,
											className: "w-full h-full object-contain"
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
											src: stagedMedia.dataUrl,
											alt: t.statusTab.previewLabel,
											className: "w-full h-full object-contain"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: (e) => {
												e.stopPropagation();
												toggleSoundPreviewPlayback();
											},
											className: "absolute bottom-2.5 inset-x-2.5 px-2.5 py-1.5 rounded-xl bg-black/65 text-white text-[11px] font-semibold flex items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "flex items-center gap-1.5 truncate",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Music, { className: "w-3.5 h-3.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "truncate",
													children: [
														t.statusTab.soundAttached,
														" · ",
														pendingSound.sourceUserName
													]
												})]
											}), soundPreviewPlaying ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, { className: "w-3.5 h-3.5 shrink-0" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-3.5 h-3.5 shrink-0" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "absolute top-2 start-2 px-2 py-0.5 rounded bg-black/60 text-white text-[10px] tabular-nums",
											children: formatBytesCompact(stagedMedia.compressedBytes)
										})
									]
								}) : null,
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: soundPreviewCaption,
									onChange: (e) => setSoundPreviewCaption(e.target.value.slice(0, 200)),
									placeholder: t.statusTab.captionPlaceholder,
									className: "w-full h-11 px-3.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#167BE0]"
								}),
								composeError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600",
									children: composeError
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "px-4 py-3 border-t border-slate-100 bg-white",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: !stagedMedia || posting || compressing,
								onClick: handlePublishWithSound,
								className: "w-full min-h-[46px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 transition-all",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "w-4 h-4" }), posting ? t.statusTab.posting : t.statusTab.postButton]
							})
						})
					]
				})
			}),
			viewersTargetPost && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4",
				onClick: () => setViewersTargetPost(null),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[75vh]",
					onClick: (e) => e.stopPropagation(),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "px-5 py-3.5 border-b border-slate-100 flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "w-4 h-4 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
								className: "text-[15px] font-bold text-slate-900 tabular-nums",
								children: [
									t.statusTab.viewedByTitle,
									" (",
									activeMyStatusViewers.length,
									")"
								]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setViewersTargetPost(null),
							className: "w-9 h-9 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex-1 overflow-y-auto divide-y divide-slate-100 px-3 py-1",
						children: activeMyStatusViewers.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "py-12 text-center text-sm text-slate-500",
							children: t.statusTab.noViewsYet
						}) : activeMyStatusViewers.map((viewer) => {
							const matchedSticker = getStickerById(viewer.stickerId);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-3 px-2 py-2.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-3 min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
										name: viewer.viewerName,
										src: viewer.viewerAvatar,
										size: "sm"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-sm font-semibold text-slate-900 truncate",
											children: viewer.viewerName
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[11.5px] text-slate-500 truncate",
											children: [formatRelativeTime(viewer.viewedAt, locale), matchedSticker ? ` · ${t.statusTab.sentStickerLabel}` : viewer.reactionText ? ` · ${t.statusTab.repliedLabel}: ${viewer.reactionText}` : ` · ${t.statusTab.seenOnly}`]
										})]
									})]
								}), matchedSticker && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StickerSvg, {
									sticker: matchedSticker,
									className: "w-10 h-10 shrink-0"
								})]
							}, viewer.viewerId);
						})
					})]
				})
			}),
			shareTarget && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/65 flex items-end sm:items-center justify-center p-0 sm:p-4",
				onClick: () => setShareTarget(null),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[82vh]",
					onClick: (e) => e.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-5 py-3.5 border-b border-slate-100 flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "text-base font-bold text-slate-900",
								children: t.statusTab.shareSheetTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setShareTarget(null),
								className: "w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "px-4 pt-3 pb-2 border-b border-slate-100",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: reposting || repostedDone,
								onClick: handleRepostToMyStatus,
								className: `w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 transition-colors ${repostedDone ? "bg-emerald-50 text-emerald-700" : "bg-[#167BE0]/10 hover:bg-[#167BE0]/15 text-[#167BE0]"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-3 min-w-0 text-start",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: `w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${repostedDone ? "bg-emerald-600 text-white" : "bg-[#167BE0] text-white"}`,
										children: repostedDone ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-4 h-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Repeat2, { className: "w-4 h-4" })
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-sm font-bold truncate",
											children: repostedDone ? t.statusTab.repostedSuccess : t.statusTab.repostToMyStatus
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] opacity-80 truncate",
											children: t.statusTab.repostSub
										})]
									})]
								}), reposting && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "w-4 h-4 rounded-full border-2 border-[#167BE0] border-t-transparent animate-spin shrink-0" })]
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 pt-2.5 pb-2 border-b border-slate-100 space-y-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-xs font-semibold text-slate-500",
								children: t.statusTab.sendToFriendsTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2 bg-slate-100 rounded-xl px-3 h-10",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-4 h-4 text-slate-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: shareSearch,
									onChange: (e) => setShareSearch(e.target.value),
									placeholder: t.statusTab.searchFriends,
									className: "flex-1 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
								})]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex-1 overflow-y-auto divide-y divide-slate-100 px-2 py-1",
							children: filteredShareFriends.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "py-10 text-center text-sm text-slate-500",
								children: t.statusTab.noFriendsForShare
							}) : filteredShareFriends.map((c) => {
								const isSent = Boolean(sentShareIds[c.user.id]);
								const isSending = sendingShareToId === c.user.id;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-3 px-3 py-2.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-3 min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
											name: c.user.name,
											src: c.user.avatar,
											size: "sm"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-sm font-semibold text-slate-900 truncate",
											children: c.user.name
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										disabled: isSent || isSending,
										onClick: () => handleShareToSurFriend(c.user.id),
										className: `min-h-[38px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 ${isSent ? "bg-emerald-50 text-emerald-700" : "bg-[#167BE0] hover:bg-[#1268C4] text-white"}`,
										children: isSent ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5" }), t.statusTab.sentToChat] }) : isSending ? "..." : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "w-3.5 h-3.5" }), t.chatRoom.send] })
									})]
								}, c.user.id);
							})
						})
					]
				})
			}),
			confirmDeletePost && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-5",
				onClick: () => !deletingId && setConfirmDeletePost(null),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-xs rounded-2xl bg-white p-5 space-y-4",
					onClick: (e) => e.stopPropagation(),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "text-base font-bold text-slate-900",
							children: t.statusTab.confirmDeleteTitle
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-slate-500 leading-relaxed",
							children: t.statusTab.confirmDeleteDesc
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-end gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: Boolean(deletingId),
							onClick: () => setConfirmDeletePost(null),
							className: "min-h-[42px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors",
							children: t.statusTab.cancel
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: Boolean(deletingId),
							onClick: handleConfirmDelete,
							className: "min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors disabled:opacity-60",
							children: deletingId ? t.statusTab.deleting : t.statusTab.deleteStatus
						})]
					})]
				})
			}),
			composerOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4",
				onClick: () => setComposerOpen(false),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[92vh]",
					onClick: (e) => e.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-5 py-3.5 border-b border-slate-100 flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "text-base font-bold text-slate-900",
								children: t.statusTab.createStatus
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px] text-slate-500",
								children: t.statusTab.autoDeleteNote
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setComposerOpen(false),
								className: "w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex-1 overflow-y-auto p-4 space-y-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-2 gap-2.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => {
											setComposeMode("text");
											setComposeError("");
										},
										className: `min-h-[44px] py-2 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold border transition-colors ${composeMode === "text" ? "bg-[#167BE0] text-white border-[#167BE0]" : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Type, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.statusTab.typeText })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => {
											setComposeMode("video");
											setComposeError("");
											if (!stagedMedia) unifiedGalleryInputRef.current?.click();
										},
										className: `min-h-[44px] py-2 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold border transition-colors ${composeMode === "video" ? "bg-[#167BE0] text-white border-[#167BE0]" : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.statusTab.videoShortLabel })]
									})]
								}),
								composeMode === "text" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3.5",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "w-full max-w-[210px] mx-auto aspect-[9/16] rounded-2xl relative flex items-center justify-center px-5 py-8 overflow-hidden",
											style: {
												backgroundColor: activeComposerTheme.bgHex,
												backgroundImage: `radial-gradient(${activeComposerTheme.dotColor} 1.35px, transparent 1.35px)`,
												backgroundSize: "20px 20px",
												border: activeComposerTheme.borderHex ? `1px solid ${activeComposerTheme.borderHex}` : void 0
											},
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FlatFloralAccents, { theme: activeComposerTheme }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
												ref: composeTextareaRef,
												defaultValue: "",
												maxLength: 300,
												onFocus: () => setComposeFocused(true),
												onBlur: () => {
													setComposeFocused(false);
													syncComposeDraftFromEl(composeTextareaRef.current, 300, { allowEmptyDuringComposition: true });
												},
												onChange: (e) => syncComposeDraftFromEl(e.currentTarget, 300),
												onKeyUp: (e) => syncComposeDraftFromEl(e.currentTarget, 300),
												placeholder: t.statusTab.shareStatusPlaceholder,
												rows: 5,
												className: `relative z-10 w-full bg-transparent text-center text-lg leading-relaxed resize-none focus:outline-none ${getFontClassForStatus(composeFont)}`,
												style: {
													color: activeComposerTheme.textColor,
													textShadow: activeComposerTheme.textShadow
												}
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "grid grid-cols-3 gap-2",
											children: [
												{
													id: "bold",
													label: t.statusTab.fontBold,
													cls: "font-display font-extrabold"
												},
												{
													id: "thin",
													label: t.statusTab.fontThin,
													cls: "font-light tracking-wide"
												},
												{
													id: "handwriting",
													label: t.statusTab.fontHandwriting,
													cls: "font-['Kalam',cursive] font-normal"
												}
											].map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => setComposeFont(f.id),
												className: `min-h-[40px] px-2 rounded-xl border text-xs transition-colors ${f.cls} ${composeFont === f.id ? "bg-[#167BE0] text-white border-[#167BE0]" : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"}`,
												children: f.label
											}, f.id))
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "flex items-center justify-center flex-wrap gap-2.5 pt-0.5",
											children: STATUS_TEXT_THEMES.map((theme) => {
												const active = composeThemeId === theme.id;
												return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													"aria-label": theme.swatchLabel,
													title: theme.swatchLabel,
													onClick: () => setComposeThemeId(theme.id),
													className: `w-8 h-8 rounded-full relative flex items-center justify-center transition-transform ${active ? "ring-2 ring-offset-2 ring-[#167BE0] scale-110" : "opacity-90 hover:scale-105"}`,
													style: {
														backgroundColor: theme.bgHex,
														border: theme.borderHex ? `1.5px solid ${theme.borderHex}` : "1px solid rgba(15,23,42,0.12)"
													},
													children: theme.floralAccent && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "w-2.5 h-2.5 rounded-full",
														style: { backgroundColor: theme.floralColor }
													})
												}, theme.id);
											})
										})
									]
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3",
									children: [stagedMedia ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "w-full max-w-[210px] mx-auto aspect-[9/16] rounded-2xl overflow-hidden relative flex items-center justify-center border border-slate-200",
										style: { backgroundColor: "#EEF2F6" },
										children: [
											stagedMedia.mediaType === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
												src: stagedMedia.dataUrl,
												controls: true,
												playsInline: true,
												className: "w-full h-full object-contain"
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
												src: stagedMedia.dataUrl,
												alt: t.statusTab.previewLabel,
												className: "w-full h-full object-contain"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => setStagedMedia(null),
												className: "absolute top-2 end-2 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "absolute top-2 start-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] tabular-nums",
												children: formatBytesCompact(stagedMedia.compressedBytes)
											})
										]
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => unifiedGalleryInputRef.current?.click(),
										className: "w-full min-h-[120px] rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#167BE0] bg-slate-50 flex flex-col items-center justify-center gap-2 text-slate-700 text-xs font-semibold px-4 text-center transition-colors",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, { className: "w-6 h-6 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.statusTab.pickPhotoOrVideo })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										ref: composeCaptionInputRef,
										type: "text",
										defaultValue: "",
										maxLength: 200,
										onFocus: () => setComposeFocused(true),
										onBlur: () => {
											setComposeFocused(false);
											syncComposeDraftFromEl(composeCaptionInputRef.current, 200, { allowEmptyDuringComposition: true });
										},
										onChange: (e) => syncComposeDraftFromEl(e.currentTarget, 200),
										onKeyUp: (e) => syncComposeDraftFromEl(e.currentTarget, 200),
										placeholder: t.statusTab.captionPlaceholder,
										className: "w-full h-11 px-3.5 rounded-xl bg-slate-100 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#167BE0]"
									})]
								}),
								compressing && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl bg-blue-50 px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[#167BE0] tabular-nums",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.statusTab.compressing }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [compressPct, "%"] })]
								}),
								composeError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-600",
									children: composeError
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "px-4 py-3 border-t border-slate-100 bg-white",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: !canPostComposer,
								onClick: handlePublishFromComposer,
								className: "w-full min-h-[46px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-45 text-white text-sm font-bold flex items-center justify-center gap-2 transition-all",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "w-4 h-4" }), posting ? t.statusTab.posting : t.statusTab.postButton]
							})
						})
					]
				})
			})
		]
	});
}
export { StatusTab };
