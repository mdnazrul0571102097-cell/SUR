import { At as Mic, B as useBackHandler, C as estimateSpeechDurationSec, Ct as Trash2, D as startLiveSpeechCapture, Dt as Pin, E as speakTranslatedVoiceLocally, Et as Plus, Ft as Image$1, G as compressGroupPhotoFile, Gt as Bell, H as require_jsx_runtime, Ht as ChevronDown, Jt as createLucideIcon, K as getGroupPhoto, Kt as BellOff, Lt as FileText, Mt as MapPin, Nt as Lock, O as stopLocalSpeechPlayback, Ot as Phone, R as Avatar, S as dbService, T as rememberVoiceTranscript, Tt as Search, U as authService, Ut as Check, Vt as Copy, W as GROUP_PHOTO_CHANGED_EVENT, Wt as Camera, Y as isStandaloneNative, Yt as require_react, a as hasDownloadedMediaOnDevice, bt as Users, c as shouldAutoDownloadMedia, d as getCustomWallpaperMeta, f as getCustomWallpaperUrl, ft as SUPPORTED_LANGUAGES, g as acquireCleanVoiceRecordingStream, k as supportsNativeAudioSourceTranscription, kt as PhoneMissed, l as CUSTOM_WALLPAPER_EVENT, m as saveCustomWallpaper, mt as getLocaleForLanguage, n as OUTBOUND_TRANSLATE_STORAGE_KEY, o as markMediaDownloadedOnDevice, p as getCustomWallpaperUrlSync, pt as TRANSLATIONS, qt as ArrowLeft, s as sessionMediaCache, u as clearAllPeerCustomWallpapers, vt as X, w as getRememberedVoiceTranscript, wt as ShieldCheck, x as BLOCKED_USERS_CHANGED_EVENT, xt as UserPlus, y as getAdaptiveVoiceBitrate, yt as Video, z as setNativeSecureScreen } from "./index-DMSJK4eU.js";
import { a as Square, c as ChevronRight, i as getWallpaperDisplayStyle, n as SOFT_WALLPAPERS, o as LogOut, r as SOLID_WALLPAPERS, s as Languages, t as FLORAL_WALLPAPERS } from "./wallpaperPresets-Cm6pR6uc.js";
import { n as Play, r as Pause, t as Share2 } from "./share-2-CYWkZNNv.js";
import { a as dataUrlToFile, i as compressVideo, s as Send, t as compressImage } from "./mediaCompress-o4Bqa_EB.js";
import { t as ShieldAlert } from "./shield-alert-B2SiWDBj.js";
import { t as Sparkles } from "./sparkles-C-5-Zyg7.js";
import { t as Volume2 } from "./volume-2-C4Z3axtF.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Ban = createLucideIcon("ban", [["path", {
	d: "M4.929 4.929 19.07 19.071",
	key: "196cmz"
}], ["circle", {
	cx: "12",
	cy: "12",
	r: "10",
	key: "1mglay"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var CheckCheck = createLucideIcon("check-check", [["path", {
	d: "M18 6 7 17l-5-5",
	key: "116fxf"
}], ["path", {
	d: "m22 10-7.5 7.5L13 16",
	key: "ke71qq"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var ChevronLeft = createLucideIcon("chevron-left", [["path", {
	d: "m15 18-6-6 6-6",
	key: "1wnfg3"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var ChevronUp = createLucideIcon("chevron-up", [["path", {
	d: "m18 15-6-6-6 6",
	key: "153udz"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Clock = createLucideIcon("clock", [["path", {
	d: "M12 6v6l4 2",
	key: "mmk7yg"
}], ["circle", {
	cx: "12",
	cy: "12",
	r: "10",
	key: "1mglay"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var ContactRound = createLucideIcon("contact-round", [
	["path", {
		d: "M16 2v2",
		key: "scm5qe"
	}],
	["path", {
		d: "M17.915 22a6 6 0 0 0-12 0",
		key: "suqz9p"
	}],
	["path", {
		d: "M8 2v2",
		key: "pbkmx"
	}],
	["circle", {
		cx: "12",
		cy: "12",
		r: "4",
		key: "4exip2"
	}],
	["rect", {
		x: "3",
		y: "4",
		width: "18",
		height: "18",
		rx: "2",
		key: "12vinp"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var CornerUpLeft = createLucideIcon("corner-up-left", [["path", {
	d: "M20 20v-7a4 4 0 0 0-4-4H4",
	key: "1nkjon"
}], ["path", {
	d: "M9 14 4 9l5-5",
	key: "102s5s"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Download = createLucideIcon("download", [
	["path", {
		d: "M12 15V3",
		key: "m9g1x1"
	}],
	["path", {
		d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",
		key: "ih7n3h"
	}],
	["path", {
		d: "m7 10 5 5 5-5",
		key: "brsn70"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var EllipsisVertical = createLucideIcon("ellipsis-vertical", [
	["circle", {
		cx: "12",
		cy: "12",
		r: "1",
		key: "41hilf"
	}],
	["circle", {
		cx: "12",
		cy: "5",
		r: "1",
		key: "gxeob9"
	}],
	["circle", {
		cx: "12",
		cy: "19",
		r: "1",
		key: "lyex9k"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var ExternalLink = createLucideIcon("external-link", [
	["path", {
		d: "M15 3h6v6",
		key: "1q9fwt"
	}],
	["path", {
		d: "M10 14 21 3",
		key: "gplh6r"
	}],
	["path", {
		d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6",
		key: "a6xqqp"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Flag = createLucideIcon("flag", [["path", {
	d: "M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528",
	key: "1jaruq"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Forward = createLucideIcon("forward", [["path", {
	d: "m15 17 5-5-5-5",
	key: "nf172w"
}], ["path", {
	d: "M4 18v-2a4 4 0 0 1 4-4h12",
	key: "jmiej9"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Headphones = createLucideIcon("headphones", [["path", {
	d: "M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3",
	key: "1xhozi"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Images = createLucideIcon("images", [
	["path", {
		d: "m22 11-1.296-1.296a2.4 2.4 0 0 0-3.408 0L11 16",
		key: "9kzy35"
	}],
	["path", {
		d: "M4 8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2",
		key: "1t0f0t"
	}],
	["circle", {
		cx: "13",
		cy: "7",
		r: "1",
		fill: "currentColor",
		key: "1obus6"
	}],
	["rect", {
		x: "8",
		y: "2",
		width: "14",
		height: "14",
		rx: "2",
		key: "1gvhby"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Link2 = createLucideIcon("link-2", [
	["path", {
		d: "M9 17H7A5 5 0 0 1 7 7h2",
		key: "8i5ue5"
	}],
	["path", {
		d: "M15 7h2a5 5 0 1 1 0 10h-2",
		key: "1b9ql8"
	}],
	["line", {
		x1: "8",
		x2: "16",
		y1: "12",
		y2: "12",
		key: "1jonct"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var LoaderCircle = createLucideIcon("loader-circle", [["path", {
	d: "M21 12a9 9 0 1 1-6.219-8.56",
	key: "13zald"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Palette = createLucideIcon("palette", [
	["path", {
		d: "M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z",
		key: "e79jfc"
	}],
	["circle", {
		cx: "13.5",
		cy: "6.5",
		r: ".5",
		fill: "currentColor",
		key: "1okk4w"
	}],
	["circle", {
		cx: "17.5",
		cy: "10.5",
		r: ".5",
		fill: "currentColor",
		key: "f64h9f"
	}],
	["circle", {
		cx: "6.5",
		cy: "12.5",
		r: ".5",
		fill: "currentColor",
		key: "qy21gx"
	}],
	["circle", {
		cx: "8.5",
		cy: "7.5",
		r: ".5",
		fill: "currentColor",
		key: "fotxhn"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Smile = createLucideIcon("smile", [
	["circle", {
		cx: "12",
		cy: "12",
		r: "10",
		key: "1mglay"
	}],
	["path", {
		d: "M8 14s1.5 2 4 2 4-2 4-2",
		key: "1y1vjs"
	}],
	["line", {
		x1: "9",
		x2: "9.01",
		y1: "9",
		y2: "9",
		key: "yxxnd0"
	}],
	["line", {
		x1: "15",
		x2: "15.01",
		y1: "9",
		y2: "9",
		key: "1p4y9e"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var UserMinus = createLucideIcon("user-minus", [
	["path", {
		d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
		key: "1yyitq"
	}],
	["circle", {
		cx: "9",
		cy: "7",
		r: "4",
		key: "nufk8"
	}],
	["line", {
		x1: "22",
		x2: "16",
		y1: "11",
		y2: "11",
		key: "1shjgl"
	}]
]);
// src/components/ChatRoom.tsx
var import_react = require_react();
var import_jsx_runtime = require_jsx_runtime();
var CHAT_FONT_CLASSES = {
	small: "text-[13.5px]",
	medium: "text-[15px]",
	large: "text-[17px]"
};
var QUICK_EMOJIS = [
	"😊",
	"😂",
	"❤️",
	"👍",
	"🙏",
	"🔥",
	"🎉",
	"😍",
	"🤝",
	"✨",
	"🥳",
	"😢",
	"😮",
	"👏",
	"💯",
	"🌟",
	"😎",
	"🤔",
	"🙌",
	"💐",
	"☕",
	"🌙",
	"☀️",
	"✅"
];
var WAVE_BARS = [
	38,
	72,
	54,
	88,
	45,
	78,
	60,
	40,
	82,
	50,
	68,
	44,
	74,
	56,
	84,
	48
];
function ViewOnceIcon({ className = "w-4 h-4", viewed = false }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 24 24",
		fill: "none",
		className,
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M12 3a9 9 0 0 1 9 9",
				stroke: "currentColor",
				strokeWidth: "2",
				strokeLinecap: "round"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M12 21a9 9 0 0 1-9-9",
				stroke: "currentColor",
				strokeWidth: "2",
				strokeLinecap: "round",
				strokeDasharray: "2.5 3.2"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M21 12a9 9 0 0 1-9 9",
				stroke: "currentColor",
				strokeWidth: "2",
				strokeLinecap: "round",
				strokeDasharray: "2.5 3.2"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M3 12a9 9 0 0 1 9-9",
				stroke: "currentColor",
				strokeWidth: "2",
				strokeLinecap: "round"
			}),
			!viewed && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M10.7 9.4 12.4 8.3v7.4",
				stroke: "currentColor",
				strokeWidth: "2",
				strokeLinecap: "round",
				strokeLinejoin: "round"
			})
		]
	});
}
var MESSAGE_REACTIONS_STORAGE_KEY = "sur_msg_reactions_v1";
var MESSAGE_REACTIONS_CHANNEL = "sur_msg_reactions_v1";
var QUICK_REACTION_EMOJIS = [
	"👍",
	"❤️",
	"😂",
	"😮",
	"😢",
	"🙏"
];
var EXTRA_REACTION_EMOJIS = [
	"🔥",
	"👏",
	"🎉",
	"😍",
	"💯",
	"😡",
	"🤝"
];
function readStoredMessageReactions() {
	try {
		const raw = localStorage.getItem(MESSAGE_REACTIONS_STORAGE_KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object") return {};
		return parsed;
	} catch {
		return {};
	}
}
function saveStoredMessageReactions(map) {
	try {
		localStorage.setItem(MESSAGE_REACTIONS_STORAGE_KEY, JSON.stringify(map));
	} catch {}
}
function isSameDay(a, b) {
	return a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
}
function formatTime(ts, locale) {
	return new Date(ts).toLocaleTimeString(locale, {
		hour: "numeric",
		minute: "2-digit"
	});
}
function formatMissedCallTimestamp(ts, locale) {
	const date = new Date(ts);
	if (isSameDay(date, /* @__PURE__ */ new Date())) return date.toLocaleTimeString(locale, {
		hour: "numeric",
		minute: "2-digit"
	});
	return date.toLocaleDateString(locale, {
		month: "short",
		day: "numeric"
	});
}
function formatLastSeen(lastSeenAt, locale, prefix, offlineLabel) {
	if (!lastSeenAt || lastSeenAt <= 0) return offlineLabel;
	const date = new Date(lastSeenAt);
	if (isSameDay(date, /* @__PURE__ */ new Date())) return `${prefix} ${date.toLocaleTimeString(locale, {
		hour: "numeric",
		minute: "2-digit"
	})}`;
	return `${prefix} ${date.toLocaleDateString(locale, {
		month: "short",
		day: "numeric"
	})}`;
}
function formatDuration(sec) {
	const m = Math.floor(sec / 60);
	const s = sec % 60;
	return `${m}:${s < 10 ? "0" : ""}${s}`;
}
function formatBytes(bytes) {
	if (!bytes || bytes <= 0) return "";
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / 1048576).toFixed(2)} MB`;
}
function ChatRoom({ token, currentUser, peer, isGroup, messages, contacts, language, lowDataMode, autoDownloadMedia = "wifi", chatBackground = "default", chatFontSize = "medium", translationLanguage, autoTranslateIncoming = false, onBack, onStartCall, onQueueMessage, onMessageSent, onDeleteMessage, onUserUpdated, onClearMessages, onClearPrivateMessages, onOpenPeerChat, onContactDeleted }) {
	const t = TRANSLATIONS[language];
	const locale = getLocaleForLanguage(language);
	const [draft, setDraft] = (0, import_react.useState)("");
	const [sending, setSending] = (0, import_react.useState)(false);
	const [translateTarget, setTranslateTarget] = (0, import_react.useState)(translationLanguage || language);
	const [outboundTranslateEnabled, setOutboundTranslateEnabled] = (0, import_react.useState)(() => {
		try {
			const saved = localStorage.getItem(OUTBOUND_TRANSLATE_STORAGE_KEY);
			return saved === null ? true : saved === "1";
		} catch {
			return true;
		}
	});
	const [sendMenuOpen, setSendMenuOpen] = (0, import_react.useState)(false);
	const [translatingSend, setTranslatingSend] = (0, import_react.useState)(false);
	const [composerError, setComposerError] = (0, import_react.useState)("");
	const [pendingVoice, setPendingVoice] = (0, import_react.useState)(null);
	const [trayMode, setTrayMode] = (0, import_react.useState)("none");
	const [menuOpen, setMenuOpen] = (0, import_react.useState)(false);
	const [searchOpen, setSearchOpen] = (0, import_react.useState)(false);
	const [searchQuery, setSearchQuery] = (0, import_react.useState)("");
	const [searchMatchIdx, setSearchMatchIdx] = (0, import_react.useState)(0);
	const [mediaModalOpen, setMediaModalOpen] = (0, import_react.useState)(false);
	const [mediaTab, setMediaTab] = (0, import_react.useState)("album");
	const [addMembersOpen, setAddMembersOpen] = (0, import_react.useState)(false);
	const [selectedMemberIds, setSelectedMemberIds] = (0, import_react.useState)([]);
	const [newGroupNameDraft, setNewGroupNameDraft] = (0, import_react.useState)("");
	const [addingMembers, setAddingMembers] = (0, import_react.useState)(false);
	const [wallpaperOpen, setWallpaperOpen] = (0, import_react.useState)(false);
	const [pendingWallpaperChoice, setPendingWallpaperChoice] = (0, import_react.useState)(null);
	const [applyingWallpaper, setApplyingWallpaper] = (0, import_react.useState)(false);
	const [customWallpaperUrl, setCustomWallpaperUrl] = (0, import_react.useState)(() => getCustomWallpaperUrlSync());
	const [customWallpaperName, setCustomWallpaperName] = (0, import_react.useState)(() => getCustomWallpaperMeta()?.fileName || "");
	const [peerCustomWallpaperUrl, setPeerCustomWallpaperUrl] = (0, import_react.useState)(() => getCustomWallpaperUrlSync(peer.id));
	const [peerCustomWallpaperName, setPeerCustomWallpaperName] = (0, import_react.useState)(() => getCustomWallpaperMeta(peer.id)?.fileName || "");
	const [wallpaperError, setWallpaperError] = (0, import_react.useState)("");
	const [clearConfirmOpen, setClearConfirmOpen] = (0, import_react.useState)(false);
	const [clearingChat, setClearingChat] = (0, import_react.useState)(false);
	const [privacyChatModalOpen, setPrivacyChatModalOpen] = (0, import_react.useState)(false);
	const [reportConfirmOpen, setReportConfirmOpen] = (0, import_react.useState)(false);
	const [blockConfirmOpen, setBlockConfirmOpen] = (0, import_react.useState)(false);
	const [deleteContactConfirmOpen, setDeleteContactConfirmOpen] = (0, import_react.useState)(false);
	const [isBlockedPeer, setIsBlockedPeer] = (0, import_react.useState)(false);
	const [menuActionLoading, setMenuActionLoading] = (0, import_react.useState)(false);
	const [autoDeleteNow, setAutoDeleteNow] = (0, import_react.useState)(() => Date.now());
	const [groupProfileOpen, setGroupProfileOpen] = (0, import_react.useState)(false);
	const [groupDetails, setGroupDetails] = (0, import_react.useState)(null);
	const [groupDetailsLoading, setGroupDetailsLoading] = (0, import_react.useState)(false);
	const [groupAvatar, setGroupAvatar] = (0, import_react.useState)(() => isGroup ? peer.avatar || getGroupPhoto(peer.id) : "");
	const [groupActionLoading, setGroupActionLoading] = (0, import_react.useState)(false);
	const [removeMemberTarget, setRemoveMemberTarget] = (0, import_react.useState)(null);
	const [leaveGroupConfirmOpen, setLeaveGroupConfirmOpen] = (0, import_react.useState)(false);
	const [deleteGroupConfirmOpen, setDeleteGroupConfirmOpen] = (0, import_react.useState)(false);
	const groupPhotoInputRef = (0, import_react.useRef)(null);
	const [contactPickerOpen, setContactPickerOpen] = (0, import_react.useState)(false);
	const [cameraModalOpen, setCameraModalOpen] = (0, import_react.useState)(false);
	const [cameraError, setCameraError] = (0, import_react.useState)("");
	const [pendingBatch, setPendingBatch] = (0, import_react.useState)(null);
	const [downloadedMedia, setDownloadedMedia] = (0, import_react.useState)({});
	const [downloadingMediaIds, setDownloadingMediaIds] = (0, import_react.useState)({});
	const [expiredMediaIds, setExpiredMediaIds] = (0, import_react.useState)({});
	const [consumedViewOnceIds, setConsumedViewOnceIds] = (0, import_react.useState)({});
	const [viewOnceViewer, setViewOnceViewer] = (0, import_react.useState)(null);
	const [viewOnceShielded, setViewOnceShielded] = (0, import_react.useState)(false);
	const [privacyScreenShielded, setPrivacyScreenShielded] = (0, import_react.useState)(false);
	const privacyShieldTimerRef = (0, import_react.useRef)(null);
	const [lightboxMedia, setLightboxMedia] = (0, import_react.useState)(null);
	const [lightboxMenuOpen, setLightboxMenuOpen] = (0, import_react.useState)(false);
	const lightboxTouchStartRef = (0, import_react.useRef)(null);
	const [replyTo, setReplyTo] = (0, import_react.useState)(null);
	const [contextMenuMsg, setContextMenuMsg] = (0, import_react.useState)(null);
	const [reactionPickerExpanded, setReactionPickerExpanded] = (0, import_react.useState)(false);
	const [messageReactions, setMessageReactions] = (0, import_react.useState)(() => readStoredMessageReactions());
	const [forwardMsg, setForwardMsg] = (0, import_react.useState)(null);
	const [forwardingToId, setForwardingToId] = (0, import_react.useState)(null);
	const [actionToast, setActionToast] = (0, import_react.useState)("");
	const [swipeState, setSwipeState] = (0, import_react.useState)(null);
	const pointerGestureRef = (0, import_react.useRef)(null);
	const [surAiPrompt, setSurAiPrompt] = (0, import_react.useState)("");
	const [surAiReply, setSurAiReply] = (0, import_react.useState)("");
	const [surAiLoading, setSurAiLoading] = (0, import_react.useState)(false);
	const [textTranslations, setTextTranslations] = (0, import_react.useState)({});
	const [voiceTranslations, setVoiceTranslations] = (0, import_react.useState)({});
	const [recording, setRecording] = (0, import_react.useState)(false);
	const [recordSeconds, setRecordSeconds] = (0, import_react.useState)(0);
	const [micError, setMicError] = (0, import_react.useState)("");
	const mediaRecorderRef = (0, import_react.useRef)(null);
	const recordingCleanupRef = (0, import_react.useRef)(null);
	const speechCapturerRef = (0, import_react.useRef)(null);
	const recordChunksRef = (0, import_react.useRef)([]);
	const recordTimerRef = (0, import_react.useRef)(null);
	const recordSecondsRef = (0, import_react.useRef)(0);
	const cancelRecordingRef = (0, import_react.useRef)(false);
	const [playingAudioId, setPlayingAudioId] = (0, import_react.useState)(null);
	const [messageRenderCount, setMessageRenderCount] = (0, import_react.useState)(40);
	const audioPlayerRef = (0, import_react.useRef)(null);
	const messagesScrollRef = (0, import_react.useRef)(null);
	const messagesEndRef = (0, import_react.useRef)(null);
	const textareaRef = (0, import_react.useRef)(null);
	const messageNodeRefs = (0, import_react.useRef)({});
	const inFlightMediaRef = (0, import_react.useRef)({});
	const pendingBatchRef = (0, import_react.useRef)(null);
	pendingBatchRef.current = pendingBatch;
	const galleryInputRef = (0, import_react.useRef)(null);
	const addMoreGalleryInputRef = (0, import_react.useRef)(null);
	const docInputRef = (0, import_react.useRef)(null);
	const audioInputRef = (0, import_react.useRef)(null);
	const cameraFallbackInputRef = (0, import_react.useRef)(null);
	const chatWallpaperInputRef = (0, import_react.useRef)(null);
	const cameraVideoRef = (0, import_react.useRef)(null);
	const cameraStreamRef = (0, import_react.useRef)(null);
	const mutedIds = currentUser.preferences?.mutedConversationIds || [];
	const privacyIds = currentUser.preferences?.privacyConversationIds || [];
	const pinnedIds = currentUser.preferences?.pinnedConversationIds || [];
	const autoDeleteTimers = currentUser.preferences?.autoDeleteTimers || {};
	const isMuted = mutedIds.includes(peer.id);
	const isPrivacyChat = privacyIds.includes(peer.id);
	const isPinned = pinnedIds.includes(peer.id);
	const rawPrivacyTimer = autoDeleteTimers[peer.id];
	const autoDeleteMode = isPrivacyChat ? rawPrivacyTimer === "24h" || rawPrivacyTimer === "7d" ? rawPrivacyTimer : "on_exit" : "off";
	const voiceGender = currentUser.preferences?.translationVoiceGender === "male" ? "male" : "female";
	const autoDeleteMaxAgeMs = (0, import_react.useMemo)(() => {
		if (autoDeleteMode === "24h") return 864e5;
		if (autoDeleteMode === "7d") return 6048e5;
		return 0;
	}, [autoDeleteMode]);
	const visibleMessages = (0, import_react.useMemo)(() => {
		if (!autoDeleteMaxAgeMs) return messages;
		const cutoff = autoDeleteNow - autoDeleteMaxAgeMs;
		return messages.filter((m) => !m.isPrivate || m.createdAt >= cutoff);
	}, [
		messages,
		autoDeleteMaxAgeMs,
		autoDeleteNow
	]);
	const renderedMessages = (0, import_react.useMemo)(() => {
		if (searchOpen || visibleMessages.length <= messageRenderCount) return visibleMessages;
		return visibleMessages.slice(visibleMessages.length - messageRenderCount);
	}, [
		visibleMessages,
		messageRenderCount,
		searchOpen
	]);
	const displayEntries = (0, import_react.useMemo)(() => {
		const out = [];
		const isAlbumEligible = (m) => (m.type === "image" || m.type === "video") && !m.viewOnce && !m.mediaExpired && !expiredMediaIds[m.id];
		let i = 0;
		while (i < renderedMessages.length) {
			const first = renderedMessages[i];
			if (!isAlbumEligible(first)) {
				out.push({
					kind: "single",
					msg: first
				});
				i += 1;
				continue;
			}
			const group = [first];
			let j = i + 1;
			while (j < renderedMessages.length && group.length < 30) {
				const prev = group[group.length - 1];
				const next = renderedMessages[j];
				if (isAlbumEligible(next) && next.senderId === first.senderId && Boolean(next.isPrivate) === Boolean(first.isPrivate) && !next.replyTo && !(next.text && next.text.trim().length > 0) && Math.abs(next.createdAt - prev.createdAt) <= 3e4) {
					group.push(next);
					j += 1;
				} else break;
			}
			if (group.length >= 2) out.push({
				kind: "album",
				id: first.id,
				senderId: first.senderId,
				msgs: group
			});
			else out.push({
				kind: "single",
				msg: first
			});
			i = j;
		}
		return out;
	}, [renderedMessages, expiredMediaIds]);
	const composingTextRef = (0, import_react.useRef)("");
	const isComposingRef = (0, import_react.useRef)(false);
	const lastDraftRef = (0, import_react.useRef)("");
	const [composerFocused, setComposerFocused] = (0, import_react.useState)(false);
	const getLiveComposerText = () => {
		const domVal = textareaRef.current?.value ?? "";
		if (domVal.length > 0) return domVal;
		if (composingTextRef.current.length > 0) return composingTextRef.current;
		return draft;
	};
	const syncDraftFromEl = (el, options) => {
		const domVal = el.value;
		const fallback = options?.fallbackData ?? composingTextRef.current;
		const nextVal = domVal.length > 0 ? domVal : isComposingRef.current && !options?.allowEmptyDuringComposition && fallback ? fallback : domVal;
		if (nextVal !== lastDraftRef.current) {
			lastDraftRef.current = nextVal;
			setDraft(nextVal);
		}
		el.style.height = "auto";
		if (nextVal) el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
	};
	const setComposerDraft = (nextText) => {
		composingTextRef.current = "";
		isComposingRef.current = false;
		lastDraftRef.current = nextText;
		if (textareaRef.current) {
			textareaRef.current.value = nextText;
			textareaRef.current.style.height = "auto";
			if (nextText) textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
		}
		setDraft(nextText);
	};
	(0, import_react.useEffect)(() => {
		const el = textareaRef.current;
		if (!el) return;
		const handleBeforeInput = (ev) => {
			const ie = ev;
			const inputType = ie.inputType || "";
			if (inputType.startsWith("delete")) {
				if (inputType !== "deleteCompositionText") composingTextRef.current = "";
				requestAnimationFrame(() => {
					if (textareaRef.current) {
						if (!textareaRef.current.value) composingTextRef.current = "";
						syncDraftFromEl(textareaRef.current, { allowEmptyDuringComposition: true });
					}
				});
				return;
			}
			if (typeof ie.data === "string" && ie.data.length > 0) {
				if (inputType.includes("Composition")) isComposingRef.current = true;
				composingTextRef.current = el.value.length > 0 ? el.value : ie.data;
				syncDraftFromEl(el, { fallbackData: composingTextRef.current });
				requestAnimationFrame(() => {
					if (textareaRef.current) syncDraftFromEl(textareaRef.current, { fallbackData: composingTextRef.current });
				});
			}
		};
		const handleNativeInput = (ev) => {
			const ie = ev;
			const inputType = ie.inputType || "";
			if (ie.isComposing) isComposingRef.current = true;
			if (typeof ie.data === "string" && ie.data.length > 0 && !el.value) composingTextRef.current = ie.data;
			else if (el.value.length > 0) composingTextRef.current = ie.isComposing ? el.value : "";
			else if (inputType.startsWith("delete") || !ie.isComposing) composingTextRef.current = "";
			syncDraftFromEl(el, {
				fallbackData: composingTextRef.current,
				allowEmptyDuringComposition: inputType.startsWith("delete") && !el.value
			});
		};
		const handleTextInput = (ev) => {
			const data = ev.data;
			if (typeof data === "string" && data.length > 0) {
				composingTextRef.current = el.value.length > 0 ? el.value : data;
				syncDraftFromEl(el, { fallbackData: composingTextRef.current });
			}
		};
		const handleCompStart = () => {
			isComposingRef.current = true;
		};
		const handleCompUpdate = (ev) => {
			isComposingRef.current = true;
			if (typeof ev.data === "string") composingTextRef.current = ev.data;
			syncDraftFromEl(el, {
				fallbackData: composingTextRef.current,
				allowEmptyDuringComposition: ev.data === ""
			});
			requestAnimationFrame(() => {
				if (textareaRef.current) syncDraftFromEl(textareaRef.current, {
					fallbackData: composingTextRef.current,
					allowEmptyDuringComposition: ev.data === ""
				});
			});
		};
		const handleCompEnd = () => {
			isComposingRef.current = false;
			composingTextRef.current = "";
			syncDraftFromEl(el, { allowEmptyDuringComposition: true });
			requestAnimationFrame(() => {
				if (textareaRef.current) syncDraftFromEl(textareaRef.current, { allowEmptyDuringComposition: true });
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
		recording,
		Boolean(pendingVoice),
		peer.id
	]);
	(0, import_react.useEffect)(() => {
		if (!composerFocused) return;
		const timer = window.setInterval(() => {
			const el = textareaRef.current;
			if (!el) return;
			const domVal = el.value;
			if (domVal.length > 0 && domVal !== lastDraftRef.current) syncDraftFromEl(el);
			else if (domVal.length === 0 && !isComposingRef.current && !composingTextRef.current && lastDraftRef.current.length > 0) syncDraftFromEl(el, { allowEmptyDuringComposition: true });
		}, 80);
		return () => window.clearInterval(timer);
	}, [composerFocused]);
	const autoTranslatedIdsRef = (0, import_react.useRef)(/* @__PURE__ */ new Set());
	(0, import_react.useEffect)(() => {
		setTranslateTarget(translationLanguage || language);
	}, [translationLanguage, language]);
	(0, import_react.useEffect)(() => {
		const syncWallpaper = () => {
			setCustomWallpaperUrl(getCustomWallpaperUrlSync());
			setCustomWallpaperName(getCustomWallpaperMeta()?.fileName || "");
			setPeerCustomWallpaperUrl(getCustomWallpaperUrlSync(peer.id));
			setPeerCustomWallpaperName(getCustomWallpaperMeta(peer.id)?.fileName || "");
		};
		syncWallpaper();
		getCustomWallpaperUrl().then((url) => {
			setCustomWallpaperUrl(url);
			setCustomWallpaperName(getCustomWallpaperMeta()?.fileName || "");
		});
		getCustomWallpaperUrl(peer.id).then((url) => {
			setPeerCustomWallpaperUrl(url);
			setPeerCustomWallpaperName(getCustomWallpaperMeta(peer.id)?.fileName || "");
		});
		window.addEventListener(CUSTOM_WALLPAPER_EVENT, syncWallpaper);
		return () => window.removeEventListener(CUSTOM_WALLPAPER_EVENT, syncWallpaper);
	}, [peer.id]);
	(0, import_react.useEffect)(() => {
		if (!wallpaperOpen && pendingWallpaperChoice) {
			if (pendingWallpaperChoice.kind === "gallery_file") try {
				URL.revokeObjectURL(pendingWallpaperChoice.previewUrl);
			} catch {}
			setPendingWallpaperChoice(null);
		}
	}, [wallpaperOpen, pendingWallpaperChoice]);
	(0, import_react.useEffect)(() => {
		autoTranslatedIdsRef.current.clear();
	}, [peer.id, translateTarget]);
	(0, import_react.useEffect)(() => {
		setGroupProfileOpen(false);
		setGroupDetails(null);
		setRemoveMemberTarget(null);
		setLeaveGroupConfirmOpen(false);
		setDeleteGroupConfirmOpen(false);
		if (!isGroup) {
			setGroupAvatar("");
			return;
		}
		const syncGroupPhoto = () => {
			setGroupAvatar(getGroupPhoto(peer.id) || peer.avatar || "");
		};
		syncGroupPhoto();
		window.addEventListener(GROUP_PHOTO_CHANGED_EVENT, syncGroupPhoto);
		return () => window.removeEventListener(GROUP_PHOTO_CHANGED_EVENT, syncGroupPhoto);
	}, [
		isGroup,
		peer.id,
		peer.avatar
	]);
	(0, import_react.useEffect)(() => {
		const syncFromStorage = () => {
			setMessageReactions(readStoredMessageReactions());
		};
		const handleStorage = (ev) => {
			if (ev.key === MESSAGE_REACTIONS_STORAGE_KEY) syncFromStorage();
		};
		window.addEventListener("storage", handleStorage);
		let channel = null;
		if (typeof BroadcastChannel !== "undefined") try {
			channel = new BroadcastChannel(MESSAGE_REACTIONS_CHANNEL);
			channel.onmessage = () => {
				syncFromStorage();
			};
		} catch {
			channel = null;
		}
		return () => {
			window.removeEventListener("storage", handleStorage);
			try {
				channel?.close();
			} catch {}
		};
	}, []);
	(0, import_react.useEffect)(() => {
		if (!contextMenuMsg) setReactionPickerExpanded(false);
	}, [contextMenuMsg]);
	(0, import_react.useEffect)(() => {
		if (isGroup) {
			setIsBlockedPeer(false);
			return;
		}
		let active = true;
		const syncBlocked = () => {
			dbService.fetchBlockedUsers(token).then((list) => {
				if (active) setIsBlockedPeer(list.some((u) => u.id === peer.id));
			}).catch(() => {});
		};
		syncBlocked();
		window.addEventListener(BLOCKED_USERS_CHANGED_EVENT, syncBlocked);
		return () => {
			active = false;
			window.removeEventListener(BLOCKED_USERS_CHANGED_EVENT, syncBlocked);
		};
	}, [
		token,
		peer.id,
		isGroup
	]);
	(0, import_react.useEffect)(() => {
		setAutoDeleteNow(Date.now());
		if (autoDeleteMode === "off") return;
		const timer = setInterval(() => {
			setAutoDeleteNow(Date.now());
		}, 6e4);
		return () => clearInterval(timer);
	}, [autoDeleteMode, peer.id]);
	(0, import_react.useEffect)(() => {
		if (!outboundTranslateEnabled || !autoTranslateIncoming) return;
		for (const msg of visibleMessages) if (msg.senderId !== currentUser.id && msg.type === "text" && typeof msg.text === "string" && msg.text.trim() && !textTranslations[msg.id] && !autoTranslatedIdsRef.current.has(msg.id)) {
			autoTranslatedIdsRef.current.add(msg.id);
			handleTranslateText(msg);
		}
	}, [
		outboundTranslateEnabled,
		autoTranslateIncoming,
		visibleMessages,
		peer.id,
		translateTarget
	]);
	(0, import_react.useEffect)(() => {
		setMessageRenderCount(40);
	}, [peer.id]);
	const lastScrolledPeerRef = (0, import_react.useRef)(null);
	const scrollToLatestMessage = (behavior = "auto") => {
		const el = messagesScrollRef.current;
		if (el) {
			if (behavior === "smooth") el.scrollTo({
				top: el.scrollHeight,
				behavior: "smooth"
			});
			else el.scrollTop = el.scrollHeight;
			return;
		}
		messagesEndRef.current?.scrollIntoView({
			behavior,
			block: "end"
		});
	};
	(0, import_react.useEffect)(() => {
		if (!searchOpen) {
			const isPeerSwitch = lastScrolledPeerRef.current !== peer.id;
			lastScrolledPeerRef.current = peer.id;
			requestAnimationFrame(() => {
				scrollToLatestMessage(isPeerSwitch ? "auto" : "smooth");
			});
		}
	}, [
		visibleMessages.length,
		peer.id,
		searchOpen
	]);
	(0, import_react.useEffect)(() => {
		const vv = typeof window !== "undefined" ? window.visualViewport : null;
		if (!vv) return;
		const handleViewportResize = () => {
			if (document.activeElement === textareaRef.current && !searchOpen) requestAnimationFrame(() => scrollToLatestMessage("auto"));
		};
		vv.addEventListener("resize", handleViewportResize);
		return () => vv.removeEventListener("resize", handleViewportResize);
	}, [searchOpen]);
	const knownMessageIdsRef = (0, import_react.useRef)(/* @__PURE__ */ new Set());
	const privacySessionReceivedIdsRef = (0, import_react.useRef)(/* @__PURE__ */ new Set());
	const privacySessionStartedAtRef = (0, import_react.useRef)(isPrivacyChat ? Date.now() : 0);
	const prevPrivacySessionStateRef = (0, import_react.useRef)({
		peerId: peer.id,
		isPrivacy: isPrivacyChat
	});
	(0, import_react.useEffect)(() => {
		const prev = prevPrivacySessionStateRef.current;
		if (prev.peerId !== peer.id) {
			knownMessageIdsRef.current = new Set(messages.map((m) => m.id));
			privacySessionReceivedIdsRef.current = /* @__PURE__ */ new Set();
			privacySessionStartedAtRef.current = isPrivacyChat ? Date.now() : 0;
			prevPrivacySessionStateRef.current = {
				peerId: peer.id,
				isPrivacy: isPrivacyChat
			};
			return;
		}
		if (!prev.isPrivacy && isPrivacyChat) {
			knownMessageIdsRef.current = new Set(messages.map((m) => m.id));
			privacySessionReceivedIdsRef.current = /* @__PURE__ */ new Set();
			privacySessionStartedAtRef.current = Date.now();
		} else if (prev.isPrivacy && !isPrivacyChat) privacySessionStartedAtRef.current = 0;
		prevPrivacySessionStateRef.current = {
			peerId: peer.id,
			isPrivacy: isPrivacyChat
		};
		if (!isPrivacyChat) {
			messages.forEach((m) => knownMessageIdsRef.current.add(m.id));
			return;
		}
		const startedAt = privacySessionStartedAtRef.current;
		for (const m of messages) {
			if (knownMessageIdsRef.current.has(m.id)) continue;
			knownMessageIdsRef.current.add(m.id);
			if (m.isPrivate || m.senderId !== currentUser.id && startedAt > 0 && m.createdAt >= startedAt - 5e3) privacySessionReceivedIdsRef.current.add(m.id);
		}
	}, [
		messages,
		isPrivacyChat,
		peer.id,
		currentUser.id
	]);
	const scrubPrivateLocalCaches = (privateIds) => {
		if (privateIds.length === 0) return;
		const idSet = new Set(privateIds);
		privateIds.forEach((id) => {
			sessionMediaCache.delete(id);
		});
		try {
			const stored = readStoredMessageReactions();
			let changed = false;
			for (const id of idSet) if (id in stored) {
				delete stored[id];
				changed = true;
			}
			if (changed) saveStoredMessageReactions(stored);
		} catch {}
	};
	const collectPrivateMessageIds = (list) => {
		const ids = new Set(privacySessionReceivedIdsRef.current);
		for (const m of list) if (m.isPrivate) ids.add(m.id);
		return Array.from(ids);
	};
	const privacyExitStateRef = (0, import_react.useRef)({
		peerId: peer.id,
		token,
		shouldDeleteOnExit: isPrivacyChat && autoDeleteMode === "on_exit",
		messages,
		onClearPrivateMessages
	});
	privacyExitStateRef.current = {
		peerId: peer.id,
		token,
		shouldDeleteOnExit: isPrivacyChat && autoDeleteMode === "on_exit",
		messages,
		onClearPrivateMessages
	};
	(0, import_react.useEffect)(() => {
		const activePeerId = peer.id;
		const flushPrivateOnExit = () => {
			const st = privacyExitStateRef.current;
			if (st.peerId !== activePeerId || !st.shouldDeleteOnExit) return;
			const privateIds = collectPrivateMessageIds(st.messages);
			if (privateIds.length === 0) return;
			privacySessionReceivedIdsRef.current.clear();
			scrubPrivateLocalCaches(privateIds);
			st.onClearPrivateMessages(activePeerId, privateIds);
			dbService.clearPrivateMessages(st.token, activePeerId, privateIds).catch(() => {});
		};
		window.addEventListener("pagehide", flushPrivateOnExit);
		return () => {
			window.removeEventListener("pagehide", flushPrivateOnExit);
			flushPrivateOnExit();
		};
	}, [peer.id]);
	(0, import_react.useEffect)(() => {
		composingTextRef.current = "";
		isComposingRef.current = false;
		lastDraftRef.current = "";
		if (textareaRef.current) {
			textareaRef.current.value = "";
			textareaRef.current.style.height = "auto";
		}
		setDraft("");
		setSendMenuOpen(false);
		setTrayMode("none");
		setMenuOpen(false);
		setSearchOpen(false);
		setSearchQuery("");
		setComposerError("");
		setPendingVoice(null);
		setClearConfirmOpen(false);
		setPrivacyChatModalOpen(false);
		setReportConfirmOpen(false);
		setBlockConfirmOpen(false);
		setDeleteContactConfirmOpen(false);
		setReplyTo(null);
		setContextMenuMsg(null);
		setForwardMsg(null);
		if (pendingBatchRef.current) pendingBatchRef.current.items.forEach((item) => {
			try {
				URL.revokeObjectURL(item.previewObjectUrl);
			} catch {}
		});
		setPendingBatch(null);
		setViewOnceViewer(null);
		setViewOnceShielded(false);
		setPrivacyScreenShielded(false);
		setLightboxMedia(null);
		setLightboxMenuOpen(false);
	}, [peer.id]);
	(0, import_react.useEffect)(() => {
		setNativeSecureScreen(isPrivacyChat || Boolean(viewOnceViewer));
		return () => {
			setNativeSecureScreen(false);
		};
	}, [isPrivacyChat, viewOnceViewer]);
	(0, import_react.useEffect)(() => {
		if (!isPrivacyChat) {
			if (privacyShieldTimerRef.current) {
				clearTimeout(privacyShieldTimerRef.current);
				privacyShieldTimerRef.current = null;
			}
			setPrivacyScreenShielded(false);
			return;
		}
		const triggerTemporaryShield = () => {
			setPrivacyScreenShielded(true);
			if (privacyShieldTimerRef.current) clearTimeout(privacyShieldTimerRef.current);
			privacyShieldTimerRef.current = setTimeout(() => {
				if (!document.hidden) setPrivacyScreenShielded(false);
				privacyShieldTimerRef.current = null;
			}, 2200);
		};
		const isScreenshotCombo = (e) => {
			const k = e.key.toLowerCase();
			return e.key === "PrintScreen" || (e.ctrlKey || e.metaKey) && (k === "s" || k === "p") || (e.ctrlKey || e.metaKey) && e.shiftKey && (k === "s" || k === "3" || k === "4" || k === "5");
		};
		const handleBlockScreenshotKey = (e) => {
			if (!isScreenshotCombo(e)) return;
			e.preventDefault();
			e.stopPropagation();
			if (e.key === "PrintScreen" && navigator.clipboard?.writeText) navigator.clipboard.writeText("").catch(() => {});
			triggerTemporaryShield();
		};
		const onVisibilityChange = () => {
			if (document.hidden) setPrivacyScreenShielded(true);
			else if (!privacyShieldTimerRef.current) setPrivacyScreenShielded(false);
		};
		const onBeforePrint = () => {
			triggerTemporaryShield();
		};
		window.addEventListener("keydown", handleBlockScreenshotKey, true);
		window.addEventListener("keyup", handleBlockScreenshotKey, true);
		window.addEventListener("beforeprint", onBeforePrint);
		document.addEventListener("visibilitychange", onVisibilityChange);
		return () => {
			if (privacyShieldTimerRef.current) {
				clearTimeout(privacyShieldTimerRef.current);
				privacyShieldTimerRef.current = null;
			}
			window.removeEventListener("keydown", handleBlockScreenshotKey, true);
			window.removeEventListener("keyup", handleBlockScreenshotKey, true);
			window.removeEventListener("beforeprint", onBeforePrint);
			document.removeEventListener("visibilitychange", onVisibilityChange);
		};
	}, [isPrivacyChat]);
	(0, import_react.useEffect)(() => {
		if (!viewOnceViewer) {
			setViewOnceShielded(false);
			return;
		}
		setViewOnceShielded(false);
		const activateShield = () => setViewOnceShielded(true);
		const onVisibilityChange = () => {
			if (document.hidden) activateShield();
		};
		const onKeyDown = (e) => {
			const k = e.key.toLowerCase();
			if (e.key === "PrintScreen" || k === "f12" || (e.ctrlKey || e.metaKey) && (k === "s" || k === "p") || (e.ctrlKey || e.metaKey) && e.shiftKey && (k === "s" || k === "3" || k === "4" || k === "5")) {
				e.preventDefault();
				activateShield();
			}
		};
		window.addEventListener("blur", activateShield);
		window.addEventListener("keydown", onKeyDown, true);
		document.addEventListener("visibilitychange", onVisibilityChange);
		return () => {
			window.removeEventListener("blur", activateShield);
			window.removeEventListener("keydown", onKeyDown, true);
			document.removeEventListener("visibilitychange", onVisibilityChange);
		};
	}, [viewOnceViewer]);
	(0, import_react.useEffect)(() => {
		return () => {
			if (pendingBatchRef.current) pendingBatchRef.current.items.forEach((item) => {
				try {
					URL.revokeObjectURL(item.previewObjectUrl);
				} catch {}
			});
			if (audioPlayerRef.current) {
				audioPlayerRef.current.pause();
				audioPlayerRef.current = null;
			}
			if (recordTimerRef.current) clearInterval(recordTimerRef.current);
			if (cameraStreamRef.current) cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
		};
	}, []);
	(0, import_react.useEffect)(() => {
		if (!cameraModalOpen) {
			if (cameraStreamRef.current) {
				cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
				cameraStreamRef.current = null;
			}
			return;
		}
		let active = true;
		setCameraError("");
		navigator.mediaDevices?.getUserMedia({
			video: { facingMode: "environment" },
			audio: false
		}).then((stream) => {
			if (!active) {
				stream.getTracks().forEach((tr) => tr.stop());
				return;
			}
			cameraStreamRef.current = stream;
			if (cameraVideoRef.current) {
				cameraVideoRef.current.srcObject = stream;
				cameraVideoRef.current.play().catch(() => {});
			}
		}).catch(() => {
			if (active) setCameraError(t.plusMenu.cameraUnavailable);
		});
		return () => {
			active = false;
			if (cameraStreamRef.current) {
				cameraStreamRef.current.getTracks().forEach((tr) => tr.stop());
				cameraStreamRef.current = null;
			}
		};
	}, [cameraModalOpen, t.plusMenu.cameraUnavailable]);
	const searchMatches = (0, import_react.useMemo)(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return [];
		return visibleMessages.filter((m) => m.text && m.text.toLowerCase().includes(q)).map((m) => m.id);
	}, [visibleMessages, searchQuery]);
	(0, import_react.useEffect)(() => {
		setSearchMatchIdx(0);
		if (searchMatches.length > 0) messageNodeRefs.current[searchMatches[searchMatches.length - 1]]?.scrollIntoView({
			behavior: "smooth",
			block: "center"
		});
	}, [searchMatches]);
	const jumpToSearchMatch = (delta) => {
		if (searchMatches.length === 0) return;
		const nextIdx = (searchMatchIdx + delta + searchMatches.length) % searchMatches.length;
		setSearchMatchIdx(nextIdx);
		const id = searchMatches[nextIdx];
		messageNodeRefs.current[id]?.scrollIntoView({
			behavior: "smooth",
			block: "center"
		});
	};
	const toggleOutboundTranslate = () => {
		setOutboundTranslateEnabled((prev) => {
			const next = !prev;
			try {
				localStorage.setItem(OUTBOUND_TRANSLATE_STORAGE_KEY, next ? "1" : "0");
			} catch {}
			if (!next) {
				setSendMenuOpen(false);
				if (playingAudioId?.startsWith("voice_tr_")) stopAudioPlayback();
			}
			return next;
		});
	};
	const stopAudioPlayback = () => {
		if (audioPlayerRef.current) {
			audioPlayerRef.current.pause();
			audioPlayerRef.current = null;
		}
		stopLocalSpeechPlayback();
		setPlayingAudioId(null);
	};
	const playBase64Audio = (playKey, base64, mimeType = "audio/wav") => {
		if (playingAudioId === playKey) {
			stopAudioPlayback();
			return;
		}
		stopAudioPlayback();
		const src = base64.startsWith("data:") || /^https?:\/\//i.test(base64) ? base64 : `data:${mimeType};base64,${base64}`;
		const audio = new Audio(src);
		audioPlayerRef.current = audio;
		setPlayingAudioId(playKey);
		audio.onended = () => {
			setPlayingAudioId(null);
			audioPlayerRef.current = null;
		};
		audio.onerror = () => {
			setPlayingAudioId(null);
			audioPlayerRef.current = null;
		};
		audio.play().catch(() => {
			setPlayingAudioId(null);
		});
	};
	const playTranslatedVoiceOutput = (playKey, result, targetLang, gender) => {
		if (result.translatedAudioBase64) {
			playBase64Audio(playKey, result.translatedAudioBase64, result.translatedAudioMimeType || "audio/wav");
			return;
		}
		if (playingAudioId === playKey) {
			stopAudioPlayback();
			return;
		}
		stopAudioPlayback();
		if (result.translatedText) {
			if (speakTranslatedVoiceLocally(result.translatedText, targetLang, gender, {
				onStart: () => setPlayingAudioId(playKey),
				onEnd: () => setPlayingAudioId((cur) => cur === playKey ? null : cur),
				onError: () => setPlayingAudioId((cur) => cur === playKey ? null : cur)
			})) setPlayingAudioId(playKey);
		}
	};
	const showToast = (text) => {
		setActionToast(text);
		setTimeout(() => {
			setActionToast((curr) => curr === text ? "" : curr);
		}, 2200);
	};
	const createTinyReplyThumbnail = async (dataUrl, kind) => {
		if (!dataUrl || typeof document === "undefined") return "";
		try {
			const size = 96;
			const canvas = document.createElement("canvas");
			canvas.width = size;
			canvas.height = size;
			const ctx = canvas.getContext("2d");
			if (!ctx) return "";
			if (kind === "image") {
				const img = await new Promise((resolve, reject) => {
					const el = new Image();
					el.crossOrigin = "anonymous";
					el.onload = () => resolve(el);
					el.onerror = () => reject(/* @__PURE__ */ new Error("img"));
					el.src = dataUrl;
				});
				const sw = img.naturalWidth || img.width || size;
				const sh = img.naturalHeight || img.height || size;
				const side = Math.min(sw, sh);
				const sx = (sw - side) / 2;
				const sy = (sh - side) / 2;
				ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
			} else {
				const vid = await new Promise((resolve, reject) => {
					const el = document.createElement("video");
					el.muted = true;
					el.playsInline = true;
					el.preload = "metadata";
					const timer = window.setTimeout(() => reject(/* @__PURE__ */ new Error("timeout")), 1200);
					el.onloadeddata = () => {
						window.clearTimeout(timer);
						resolve(el);
					};
					el.onerror = () => {
						window.clearTimeout(timer);
						reject(/* @__PURE__ */ new Error("vid"));
					};
					el.src = dataUrl;
				});
				const sw = vid.videoWidth || size;
				const sh = vid.videoHeight || size;
				const side = Math.min(sw, sh);
				const sx = (sw - side) / 2;
				const sy = (sh - side) / 2;
				ctx.drawImage(vid, sx, sy, side, side, 0, 0, size, size);
			}
			const out = canvas.toDataURL("image/jpeg", .6);
			return out.length <= 18e3 ? out : "";
		} catch {
			return "";
		}
	};
	const buildReplySnippet = (m) => {
		if (m.type === "text") return m.text.slice(0, 90);
		if (m.type === "voice") return m.text || t.chatRoom.voiceMessage;
		if (m.type === "image") return m.text?.trim() ? m.text.trim().slice(0, 80) : t.chatRoom.photoLabel;
		if (m.type === "video") return m.text?.trim() ? m.text.trim().slice(0, 80) : t.chatRoom.videoLabel;
		if (m.type === "file") return m.fileName || t.chatRoom.documentLabel;
		if (m.type === "location") return m.location?.label || t.chatRoom.sharedLocationLabel;
		if (m.type === "contact") return m.sharedContact?.name || t.chatRoom.contactLabel;
		return m.text || "";
	};
	const resolveReplyThumb = (reply) => {
		if (!reply) return "";
		if (reply.thumbDataUrl) return reply.thumbDataUrl;
		if (reply.type !== "image" && reply.type !== "video") return "";
		const orig = messages.find((item) => item.id === reply.id);
		if (!orig || orig.viewOnce || orig.mediaExpired || expiredMediaIds[orig.id]) return "";
		if (orig.type === "image") return getMediaDataUrl(orig);
		return "";
	};
	const scrollToMessageById = (targetId) => {
		const node = messageNodeRefs.current[targetId];
		if (node) node.scrollIntoView({
			behavior: "smooth",
			block: "center"
		});
	};
	const triggerStartReply = (m) => {
		const senderName = m.senderId === currentUser.id ? currentUser.name : m.senderName || peer.name;
		const baseReply = {
			id: m.id,
			senderId: m.senderId,
			senderName,
			type: m.type,
			text: buildReplySnippet(m)
		};
		setReplyTo(baseReply);
		if ((m.type === "image" || m.type === "video") && !m.viewOnce && !m.mediaExpired) (async () => {
			try {
				const src = getMediaDataUrl(m) || await ensureMediaDataUrl(m);
				if (!src) return;
				const thumb = await createTinyReplyThumbnail(src, m.type === "video" ? "video" : "image");
				if (!thumb) return;
				setReplyTo((curr) => curr && curr.id === m.id ? {
					...curr,
					thumbDataUrl: thumb
				} : curr);
			} catch {}
		})();
		if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") try {
			navigator.vibrate(25);
		} catch {}
		setTimeout(() => textareaRef.current?.focus(), 40);
	};
	const openAlbumLightbox = async (items, startIdx) => {
		if (!items.length) return;
		const safeIdx = Math.max(0, Math.min(items.length - 1, startIdx));
		const target = items[safeIdx];
		const kind = target.type === "video" ? "video" : "image";
		const cachedSrc = getMediaDataUrl(target);
		setLightboxMenuOpen(false);
		setLightboxMedia({
			msg: target,
			src: cachedSrc,
			kind,
			albumItems: items,
			albumIndex: safeIdx,
			loading: !cachedSrc
		});
		if (!cachedSrc) {
			const loaded = await ensureMediaDataUrl(target);
			setLightboxMedia((curr) => {
				if (!curr || curr.msg.id !== target.id) return curr;
				return {
					...curr,
					src: loaded || "",
					loading: false
				};
			});
		}
	};
	const navigateAlbumLightbox = (nextIdx) => {
		if (!lightboxMedia?.albumItems || lightboxMedia.albumItems.length <= 1) return;
		const items = lightboxMedia.albumItems;
		if (nextIdx < 0 || nextIdx >= items.length) return;
		openAlbumLightbox(items, nextIdx);
	};
	const getMediaDataUrl = (m) => {
		if (downloadedMedia[m.id]) return downloadedMedia[m.id];
		const cached = sessionMediaCache.get(m.id);
		if (cached) return cached;
		if (m.mediaBase64) {
			const dataUrl = `data:${m.mediaMimeType || (m.type === "video" ? "video/mp4" : "image/jpeg")};base64,${m.mediaBase64}`;
			sessionMediaCache.set(m.id, dataUrl);
			return dataUrl;
		}
		return "";
	};
	const ensureMediaDataUrl = async (m, options) => {
		const skipCache = Boolean(options?.skipCache || m.viewOnce);
		if (!skipCache) {
			const existing = getMediaDataUrl(m);
			if (existing) {
				markMediaDownloadedOnDevice(m.id);
				return existing;
			}
		}
		if (m.mediaExpired || expiredMediaIds[m.id] || m.viewOnceViewed || consumedViewOnceIds[m.id]) throw new Error(t.chatRoom.mediaExpired);
		if (inFlightMediaRef.current[m.id]) return "";
		inFlightMediaRef.current[m.id] = true;
		setDownloadingMediaIds((prev) => ({
			...prev,
			[m.id]: true
		}));
		try {
			const res = await dbService.fetchMessageMedia(token, m.id);
			const dataUrl = `data:${res.mediaMimeType || m.mediaMimeType || (m.type === "video" ? "video/mp4" : "image/jpeg")};base64,${res.mediaBase64}`;
			if (!skipCache) {
				sessionMediaCache.set(m.id, dataUrl);
				markMediaDownloadedOnDevice(m.id);
				setDownloadedMedia((prev) => ({
					...prev,
					[m.id]: dataUrl
				}));
			}
			return dataUrl;
		} catch (err) {
			if ((err instanceof Error ? err.message : "").includes("30 days")) setExpiredMediaIds((prev) => ({
				...prev,
				[m.id]: true
			}));
			throw err;
		} finally {
			delete inFlightMediaRef.current[m.id];
			setDownloadingMediaIds((prev) => {
				const next = { ...prev };
				delete next[m.id];
				return next;
			});
		}
	};
	const handleOpenViewOnceMessage = async (msg) => {
		if (msg.senderId === currentUser.id || msg.viewOnceViewed || consumedViewOnceIds[msg.id] || msg.mediaExpired || expiredMediaIds[msg.id]) return;
		try {
			const src = await ensureMediaDataUrl(msg, { skipCache: true });
			if (!src) return;
			setConsumedViewOnceIds((prev) => ({
				...prev,
				[msg.id]: true
			}));
			sessionMediaCache.delete(msg.id);
			setDownloadedMedia((prev) => {
				if (!prev[msg.id]) return prev;
				const next = { ...prev };
				delete next[msg.id];
				return next;
			});
			setViewOnceViewer({
				msg,
				src,
				kind: msg.type === "video" ? "video" : "image"
			});
			dbService.consumeViewOnceMedia(token, msg.id);
		} catch (err) {
			setConsumedViewOnceIds((prev) => ({
				...prev,
				[msg.id]: true
			}));
			setComposerError(err instanceof Error ? err.message : t.chatRoom.viewOnceOpened);
		}
	};
	const handleCloseViewOnceViewer = () => {
		setViewOnceShielded(false);
		setViewOnceViewer(null);
	};
	(0, import_react.useEffect)(() => {
		const allowIncomingAuto = shouldAutoDownloadMedia(lowDataMode, autoDownloadMedia);
		for (const m of messages) {
			if (m.type !== "image" && m.type !== "video") continue;
			if (m.viewOnce) continue;
			if (m.mediaExpired || expiredMediaIds[m.id]) continue;
			if (downloadedMedia[m.id]) continue;
			const cached = sessionMediaCache.get(m.id);
			if (cached) {
				setDownloadedMedia((prev) => prev[m.id] ? prev : {
					...prev,
					[m.id]: cached
				});
				continue;
			}
			if (m.senderId === currentUser.id || hasDownloadedMediaOnDevice(m.id) || allowIncomingAuto) {
				if (!inFlightMediaRef.current[m.id]) ensureMediaDataUrl(m).catch(() => {});
			}
		}
	}, [
		messages,
		currentUser.id,
		expiredMediaIds,
		lowDataMode,
		autoDownloadMedia
	]);
	const handleDownloadMediaToDevice = async (m) => {
		try {
			const dataUrl = await ensureMediaDataUrl(m);
			const fallbackExt = m.type === "video" ? "mp4" : "jpg";
			const fileName = m.fileName || `sur_${m.type}_${Date.now()}.${fallbackExt}`;
			let downloadHref = dataUrl;
			let objectUrlToRevoke = null;
			try {
				const res = await fetch(dataUrl);
				if (res.ok) {
					const blob = await res.blob();
					objectUrlToRevoke = URL.createObjectURL(blob);
					downloadHref = objectUrlToRevoke;
				}
			} catch {}
			const a = document.createElement("a");
			a.href = downloadHref;
			a.download = fileName;
			a.rel = "noopener";
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			if (objectUrlToRevoke) setTimeout(() => URL.revokeObjectURL(objectUrlToRevoke), 3e3);
			showToast(t.chatRoom.savedToDeviceToast);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		}
	};
	const handleShareMedia = async (m) => {
		try {
			const dataUrl = await ensureMediaDataUrl(m);
			const mime = m.mediaMimeType || (m.type === "video" ? "video/mp4" : "image/jpeg");
			const name = m.fileName || `sur_${m.type}.${m.type === "video" ? "webm" : "jpg"}`;
			const file = dataUrlToFile(dataUrl, name, mime);
			if (typeof navigator !== "undefined" && typeof navigator.share === "function") try {
				if (navigator.canShare?.({ files: [file] })) {
					await navigator.share({
						files: [file],
						title: name,
						text: m.text || void 0
					});
					return;
				}
			} catch (shareErr) {
				if (shareErr instanceof Error && shareErr.name === "AbortError") return;
			}
			await handleDownloadMediaToDevice(m);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		}
	};
	const handleCopyMessage = async (m) => {
		let textToCopy = "";
		if (m.type === "text") textToCopy = m.text;
		else if (m.type === "voice") textToCopy = m.text || t.chatRoom.voiceMessage;
		else if (m.type === "location" && m.location) textToCopy = `https://maps.google.com/?q=${m.location.lat},${m.location.lng}`;
		else if (m.type === "contact" && m.sharedContact) textToCopy = `${m.sharedContact.name} (${m.sharedContact.phone})`;
		else textToCopy = m.fileName || m.text || "";
		if (!textToCopy) return;
		try {
			await navigator.clipboard.writeText(textToCopy);
			showToast(t.chatRoom.copiedNotice);
		} catch {
			showToast(t.chatRoom.copiedNotice);
		}
	};
	const handleToggleMessageReaction = (msgId, emoji) => {
		setMessageReactions((prev) => {
			const existingForMsg = { ...prev[msgId] || {} };
			if (existingForMsg[currentUser.id] === emoji) delete existingForMsg[currentUser.id];
			else existingForMsg[currentUser.id] = emoji;
			const next = { ...prev };
			if (Object.keys(existingForMsg).length === 0) delete next[msgId];
			else next[msgId] = existingForMsg;
			saveStoredMessageReactions(next);
			if (typeof BroadcastChannel !== "undefined") try {
				const ch = new BroadcastChannel(MESSAGE_REACTIONS_CHANNEL);
				ch.postMessage({ msgId });
				ch.close();
			} catch {}
			return next;
		});
	};
	const renderMessageReactions = (msg, isMine) => {
		const combined = {
			...msg.reactions || {},
			...messageReactions[msg.id] || {}
		};
		const entries = Object.entries(combined).filter(([, em]) => Boolean(em));
		if (entries.length === 0) return null;
		const counts = /* @__PURE__ */ new Map();
		for (const [uid, em] of entries) {
			const cur = counts.get(em) || {
				count: 0,
				reactedByMe: false
			};
			cur.count += 1;
			if (uid === currentUser.id) cur.reactedByMe = true;
			counts.set(em, cur);
		}
		return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: `relative z-10 -mt-2 mb-1 flex flex-wrap items-center gap-1 ${isMine ? "justify-end me-2" : "justify-start ms-2"}`,
			onPointerDown: (e) => e.stopPropagation(),
			children: Array.from(counts.entries()).map(([em, info]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: (e) => {
					e.stopPropagation();
					handleToggleMessageReaction(msg.id, em);
				},
				"aria-label": em,
				className: `inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] leading-none shadow-xs border transition-transform active:scale-95 ${isPrivacyChat ? info.reactedByMe ? "bg-[#243B5C] border-sky-400/70 text-white" : "bg-[#242B38] border-slate-700 text-slate-100" : info.reactedByMe ? "bg-[#EBF4FF] border-[#167BE0]/45 text-slate-900" : "bg-white border-slate-200/90 text-slate-800"}`,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: em }), info.count > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-[11px] font-semibold tabular-nums",
					children: info.count
				})]
			}, em))
		});
	};
	const handleDeleteSingleMessage = async (m) => {
		setContextMenuMsg(null);
		if (lightboxMedia?.msg.id === m.id) {
			setLightboxMenuOpen(false);
			const remaining = (lightboxMedia.albumItems || []).filter((it) => it.id !== m.id);
			if (remaining.length > 0) {
				const nextIdx = Math.min(lightboxMedia.albumIndex ?? 0, remaining.length - 1);
				openAlbumLightbox(remaining, nextIdx);
			} else setLightboxMedia(null);
		}
		setMessageReactions((prev) => {
			if (!prev[m.id]) return prev;
			const next = { ...prev };
			delete next[m.id];
			saveStoredMessageReactions(next);
			return next;
		});
		try {
			await dbService.deleteMessage(token, m.id);
			onDeleteMessage(peer.id, m.id);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		}
	};
	const handleForwardToPeer = async (targetPeerId) => {
		if (!forwardMsg || forwardingToId) return;
		setForwardingToId(targetPeerId);
		setComposerError("");
		try {
			const targetIsPrivate = privacyIds.includes(targetPeerId) || void 0;
			let saved;
			if (forwardMsg.type === "text") saved = await dbService.sendTextMessage(token, targetPeerId, forwardMsg.text, {
				forwarded: true,
				isPrivate: targetIsPrivate
			});
			else if (forwardMsg.type === "voice" && forwardMsg.audioBase64) saved = await dbService.sendVoiceMessage(token, targetPeerId, forwardMsg.audioBase64, forwardMsg.audioMimeType || "audio/webm", forwardMsg.durationSec || 1, forwardMsg.text, {
				forwarded: true,
				isPrivate: targetIsPrivate
			});
			else if (forwardMsg.type === "image" || forwardMsg.type === "video") {
				const dataUrl = await ensureMediaDataUrl(forwardMsg);
				const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
				saved = await dbService.sendMediaMessage(token, targetPeerId, {
					type: forwardMsg.type,
					mediaBase64: b64,
					mediaMimeType: forwardMsg.mediaMimeType || (forwardMsg.type === "video" ? "video/mp4" : "image/jpeg"),
					mediaQuality: forwardMsg.mediaQuality || "normal",
					fileName: forwardMsg.fileName || `sur_${forwardMsg.type}`,
					fileSize: forwardMsg.fileSize || Math.floor(b64.length * 3 / 4),
					text: forwardMsg.text,
					forwarded: true,
					isPrivate: targetIsPrivate
				});
				setDownloadedMedia((prev) => ({
					...prev,
					[saved.id]: dataUrl
				}));
			} else if (forwardMsg.type === "file" && forwardMsg.mediaBase64) saved = await dbService.sendMediaMessage(token, targetPeerId, {
				type: "file",
				mediaBase64: forwardMsg.mediaBase64,
				mediaMimeType: forwardMsg.mediaMimeType || "application/octet-stream",
				fileName: forwardMsg.fileName || t.chatRoom.documentLabel,
				fileSize: forwardMsg.fileSize || 0,
				text: forwardMsg.text,
				forwarded: true,
				isPrivate: targetIsPrivate
			});
			else if (forwardMsg.type === "location" && forwardMsg.location) saved = await dbService.sendLocationMessage(token, targetPeerId, forwardMsg.location, {
				forwarded: true,
				isPrivate: targetIsPrivate
			});
			else if (forwardMsg.type === "contact" && forwardMsg.sharedContact) saved = await dbService.sendContactMessage(token, targetPeerId, forwardMsg.sharedContact, {
				forwarded: true,
				isPrivate: targetIsPrivate
			});
			else saved = await dbService.sendTextMessage(token, targetPeerId, forwardMsg.text || t.chatRoom.messageLabel, {
				forwarded: true,
				isPrivate: targetIsPrivate
			});
			onMessageSent(saved);
			setForwardMsg(null);
			setLightboxMedia(null);
			setLightboxMenuOpen(false);
			showToast(t.chatRoom.forwardedLabel);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setForwardingToId(null);
		}
	};
	const handleRowPointerDown = (e, msg) => {
		if (msg.type === "missed_call") return;
		if (e.target?.closest("input, textarea, select")) return;
		if (pointerGestureRef.current?.timer) clearTimeout(pointerGestureRef.current.timer);
		const timer = setTimeout(() => {
			if (pointerGestureRef.current && !pointerGestureRef.current.swiping) {
				pointerGestureRef.current.longPressFired = true;
				setContextMenuMsg(msg);
				if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") try {
					navigator.vibrate(30);
				} catch {}
			}
		}, 440);
		pointerGestureRef.current = {
			msg,
			startX: e.clientX,
			startY: e.clientY,
			dx: 0,
			swiping: false,
			longPressFired: false,
			timer
		};
	};
	const handleRowPointerMove = (e) => {
		const g = pointerGestureRef.current;
		if (!g) return;
		const dx = e.clientX - g.startX;
		const dy = e.clientY - g.startY;
		if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
			if (g.timer) {
				clearTimeout(g.timer);
				g.timer = null;
			}
		}
		if (dx > 12 && dx > Math.abs(dy) * 1.2) {
			g.swiping = true;
			g.dx = Math.min(72, dx);
			setSwipeState({
				id: g.msg.id,
				dx: g.dx
			});
		} else if (g.swiping && dx <= 12) {
			g.dx = 0;
			setSwipeState({
				id: g.msg.id,
				dx: 0
			});
		}
	};
	const handleRowPointerUp = () => {
		const g = pointerGestureRef.current;
		if (!g) return;
		if (g.timer) {
			clearTimeout(g.timer);
			g.timer = null;
		}
		if (g.swiping && g.dx >= 44) triggerStartReply(g.msg);
		pointerGestureRef.current = null;
		setSwipeState(null);
	};
	const keepComposerFocused = () => {
		const el = textareaRef.current;
		if (!el) return;
		try {
			el.focus({ preventScroll: true });
		} catch {
			el.focus();
		}
		requestAnimationFrame(() => {
			if (textareaRef.current && document.activeElement !== textareaRef.current) try {
				textareaRef.current.focus({ preventScroll: true });
			} catch {
				textareaRef.current.focus();
			}
			scrollToLatestMessage("smooth");
		});
	};
	const dispatchTextMessage = async (textToSend, keepKeyboardOpen = false) => {
		const activeReply = replyTo || void 0;
		const tempId = `pending_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
		const optimistic = {
			id: tempId,
			conversationId: peer.id,
			senderId: currentUser.id,
			receiverId: peer.id,
			senderName: currentUser.name,
			isGroup,
			type: "text",
			text: textToSend,
			replyTo: activeReply,
			isPrivate: isPrivacyChat || void 0,
			status: "sent",
			createdAt: Date.now(),
			pendingSync: true
		};
		setComposerDraft("");
		setReplyTo(null);
		setSendMenuOpen(false);
		setComposerError("");
		onQueueMessage(optimistic);
		if (keepKeyboardOpen) keepComposerFocused();
		else requestAnimationFrame(() => scrollToLatestMessage("smooth"));
		setSending(true);
		try {
			onMessageSent(await dbService.sendTextMessage(token, peer.id, textToSend, {
				replyTo: activeReply,
				isPrivate: isPrivacyChat || void 0
			}), tempId);
		} catch {} finally {
			setSending(false);
		}
	};
	const handleSendText = async (e) => {
		e?.preventDefault();
		const trimmed = getLiveComposerText().trim();
		if (!trimmed || translatingSend) return;
		const wasFocused = document.activeElement === textareaRef.current || composerFocused;
		await dispatchTextMessage(trimmed, wasFocused);
	};
	const handleTranslateAndSendText = async (targetLang) => {
		const trimmed = getLiveComposerText().trim();
		if (!trimmed || translatingSend) return;
		const wasFocused = document.activeElement === textareaRef.current || composerFocused;
		setTranslatingSend(true);
		setComposerError("");
		try {
			const translated = (await dbService.translateText(token, trimmed, targetLang)).translatedText.trim() || trimmed;
			await dispatchTextMessage(translated, wasFocused);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.chatRoom.translationError);
		} finally {
			setTranslatingSend(false);
		}
	};
	const dispatchVoiceMessage = async (audioBase64, audioMimeType, durationSec, captionText = "") => {
		const activeReply = replyTo || void 0;
		const tempId = `pending_v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
		onQueueMessage({
			id: tempId,
			conversationId: peer.id,
			senderId: currentUser.id,
			receiverId: peer.id,
			senderName: currentUser.name,
			isGroup,
			type: "voice",
			text: captionText,
			audioBase64,
			audioMimeType,
			durationSec,
			replyTo: activeReply,
			isPrivate: isPrivacyChat || void 0,
			status: "sent",
			createdAt: Date.now(),
			pendingSync: true
		});
		setPendingVoice(null);
		setReplyTo(null);
		setComposerError("");
		setSending(true);
		try {
			const saved = await dbService.sendVoiceMessage(token, peer.id, audioBase64, audioMimeType, durationSec, captionText, {
				replyTo: activeReply,
				isPrivate: isPrivacyChat || void 0
			});
			if (captionText.trim()) rememberVoiceTranscript(saved.id, captionText);
			onMessageSent(saved, tempId);
		} catch {} finally {
			setSending(false);
		}
	};
	const handleTranslateAndSendVoice = async (targetLang) => {
		if (!pendingVoice || sending || translatingSend) return;
		setTranslatingSend(true);
		setComposerError("");
		try {
			const result = await dbService.translateVoice(token, pendingVoice.base64, pendingVoice.mimeType, targetLang, true, voiceGender, pendingVoice.transcript, currentUser.preferredLanguage || language);
			if (result.translatedAudioBase64) {
				const estDuration = estimateSpeechDurationSec(result.translatedText || "", pendingVoice.durationSec);
				await dispatchVoiceMessage(result.translatedAudioBase64, result.translatedAudioMimeType || "audio/wav", estDuration, result.translatedText || pendingVoice.transcript || "");
			} else throw new Error(t.chatRoom.translationError);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.chatRoom.translationError);
		} finally {
			setTranslatingSend(false);
		}
	};
	const runCompressionForBatchItem = async (itemId, file, kind, quality) => {
		setPendingBatch((prev) => {
			if (!prev) return prev;
			return {
				...prev,
				items: prev.items.map((it) => it.id === itemId ? {
					...it,
					compressing: true,
					progressPct: 5,
					error: void 0
				} : it)
			};
		});
		try {
			const compressed = kind === "image" ? await compressImage(file, quality) : await compressVideo(file, quality, (pct) => {
				setPendingBatch((prev) => {
					if (!prev) return prev;
					return {
						...prev,
						items: prev.items.map((it) => it.id === itemId ? {
							...it,
							progressPct: pct
						} : it)
					};
				});
			});
			setPendingBatch((prev) => {
				if (!prev) return prev;
				return {
					...prev,
					items: prev.items.map((it) => it.id === itemId ? {
						...it,
						compressing: false,
						progressPct: 100,
						variants: {
							...it.variants,
							[quality]: compressed
						}
					} : it)
				};
			});
		} catch (err) {
			const errMsg = err instanceof Error ? err.message : t.errors.generic;
			setPendingBatch((prev) => {
				if (!prev) return prev;
				return {
					...prev,
					items: prev.items.map((it) => it.id === itemId ? {
						...it,
						compressing: false,
						error: errMsg
					} : it)
				};
			});
		}
	};
	const buildPendingItems = (files, forcedKind) => {
		const items = [];
		for (const file of files) {
			const mime = file.type || "";
			const kind = forcedKind || (mime.startsWith("video/") ? "video" : mime.startsWith("image/") ? "image" : null);
			if (!kind) continue;
			items.push({
				id: `pm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
				kind,
				file,
				fileName: file.name || `${kind}_${Date.now()}.${kind === "image" ? "jpg" : "mp4"}`,
				originalSize: file.size,
				previewObjectUrl: URL.createObjectURL(file),
				compressing: true,
				progressPct: 0,
				variants: {}
			});
		}
		return items;
	};
	const openPendingMediaPicker = (filesInput, forcedKind, append = false) => {
		const newItems = buildPendingItems(Array.isArray(filesInput) ? filesInput : [filesInput], forcedKind).slice(0, 20);
		if (newItems.length === 0) return;
		setComposerError("");
		setTrayMode("none");
		if (append && pendingBatchRef.current) {
			const currQuality = pendingBatchRef.current.selectedQuality;
			const startLen = pendingBatchRef.current.items.length;
			const room = Math.max(0, 20 - startLen);
			const limited = newItems.slice(0, room);
			if (limited.length === 0) {
				newItems.forEach((it) => URL.revokeObjectURL(it.previewObjectUrl));
				return;
			}
			setPendingBatch((prev) => prev ? {
				...prev,
				items: [...prev.items, ...limited],
				activeIdx: prev.items.length
			} : prev);
			for (const item of limited) runCompressionForBatchItem(item.id, item.file, item.kind, currQuality);
			return;
		}
		if (pendingBatchRef.current) pendingBatchRef.current.items.forEach((it) => {
			try {
				URL.revokeObjectURL(it.previewObjectUrl);
			} catch {}
		});
		setPendingBatch({
			items: newItems,
			activeIdx: 0,
			selectedQuality: "normal",
			viewOnce: false,
			caption: ""
		});
		for (const item of newItems) runCompressionForBatchItem(item.id, item.file, item.kind, "normal");
	};
	const handleClosePendingBatch = () => {
		if (pendingBatchRef.current) pendingBatchRef.current.items.forEach((it) => {
			try {
				URL.revokeObjectURL(it.previewObjectUrl);
			} catch {}
		});
		setPendingBatch(null);
	};
	const handleToggleBatchHd = () => {
		const curr = pendingBatchRef.current;
		if (!curr) return;
		const nextQuality = curr.selectedQuality === "hd" ? "normal" : "hd";
		setPendingBatch((prev) => prev ? {
			...prev,
			selectedQuality: nextQuality
		} : prev);
		for (const item of curr.items) if (!item.variants[nextQuality]) runCompressionForBatchItem(item.id, item.file, item.kind, nextQuality);
	};
	const handleToggleBatchViewOnce = () => {
		setPendingBatch((prev) => {
			if (!prev) return prev;
			const next = !prev.viewOnce;
			if (next) showToast(t.chatRoom.viewOnceSentHint);
			return {
				...prev,
				viewOnce: next
			};
		});
	};
	const handleRemoveBatchItem = (idx) => {
		const curr = pendingBatchRef.current;
		if (!curr) return;
		const target = curr.items[idx];
		if (target) try {
			URL.revokeObjectURL(target.previewObjectUrl);
		} catch {}
		const remaining = curr.items.filter((_, i) => i !== idx);
		if (remaining.length === 0) {
			setPendingBatch(null);
			return;
		}
		const nextIdx = Math.min(curr.activeIdx, remaining.length - 1);
		setPendingBatch((prev) => prev ? {
			...prev,
			items: remaining,
			activeIdx: nextIdx
		} : prev);
	};
	const handleSendPendingBatch = async () => {
		const curr = pendingBatchRef.current;
		if (!curr || sending) return;
		const quality = curr.selectedQuality;
		if (curr.items.some((it) => it.compressing && !it.variants[quality])) return;
		const activeReply = replyTo || void 0;
		const caption = curr.caption.trim();
		const isViewOnce = curr.viewOnce;
		setSending(true);
		setComposerError("");
		try {
			const itemsToSend = [...curr.items];
			for (let i = 0; i < itemsToSend.length; i++) {
				const item = itemsToSend[i];
				const variant = item.variants[quality] || item.variants.normal || (item.kind === "image" ? await compressImage(item.file, quality) : await compressVideo(item.file, quality));
				const outFileName = item.kind === "image" ? item.fileName.replace(/\.[^.]+$/, "") + ".jpg" : item.fileName;
				const saved = await dbService.sendMediaMessage(token, peer.id, {
					type: item.kind,
					mediaBase64: variant.base64,
					mediaMimeType: variant.mimeType,
					mediaQuality: quality,
					viewOnce: isViewOnce,
					fileName: outFileName,
					fileSize: variant.sizeBytes,
					text: !isViewOnce && i === 0 ? caption : "",
					replyTo: i === 0 ? activeReply : void 0,
					isPrivate: isPrivacyChat || void 0
				});
				if (!isViewOnce) {
					sessionMediaCache.set(saved.id, variant.dataUrl);
					markMediaDownloadedOnDevice(saved.id);
					setDownloadedMedia((prev) => ({
						...prev,
						[saved.id]: variant.dataUrl
					}));
				}
				onMessageSent(saved);
			}
			handleClosePendingBatch();
			setReplyTo(null);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setSending(false);
		}
	};
	const sendPickedFiles = async (files, forcedType) => {
		if (!files || files.length === 0) return;
		setComposerError("");
		const mediaFiles = files.filter((f) => {
			const mime = f.type || "";
			return forcedType === "image" || forcedType === "video" || !forcedType && (mime.startsWith("image/") || mime.startsWith("video/"));
		});
		if (mediaFiles.length > 0) {
			openPendingMediaPicker(mediaFiles, forcedType === "image" || forcedType === "video" ? forcedType : void 0);
			return;
		}
		const file = files[0];
		const mime = file.type || "application/octet-stream";
		if (file.size > 48e5) {
			setComposerError(t.chatRoom.fileSizeLimitError);
			return;
		}
		const reader = new FileReader();
		reader.onload = async () => {
			const dataUrl = typeof reader.result === "string" ? reader.result : "";
			const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
			if (!base64) return;
			const activeReply = replyTo || void 0;
			setTrayMode("none");
			setSending(true);
			try {
				if (forcedType === "voice" || mime.startsWith("audio/")) {
					const saved = await dbService.sendVoiceMessage(token, peer.id, base64, mime, Math.max(1, Math.round(file.size / 4e3)), file.name, {
						replyTo: activeReply,
						isPrivate: isPrivacyChat || void 0
					});
					setReplyTo(null);
					onMessageSent(saved);
				} else {
					const saved = await dbService.sendMediaMessage(token, peer.id, {
						type: "file",
						mediaBase64: base64,
						mediaMimeType: mime,
						fileName: file.name,
						fileSize: file.size,
						text: file.name,
						replyTo: activeReply,
						isPrivate: isPrivacyChat || void 0
					});
					setReplyTo(null);
					onMessageSent(saved);
				}
			} catch (err) {
				setComposerError(err instanceof Error ? err.message : t.errors.generic);
			} finally {
				setSending(false);
			}
		};
		reader.readAsDataURL(file);
	};
	const handleCaptureCameraPhoto = async () => {
		const video = cameraVideoRef.current;
		if (!video || !video.videoWidth) return;
		const canvas = document.createElement("canvas");
		canvas.width = video.videoWidth;
		canvas.height = video.videoHeight;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		ctx.drawImage(video, 0, 0);
		canvas.toBlob((blob) => {
			if (!blob) return;
			const capturedFile = new File([blob], `camera_${Date.now()}.jpg`, { type: "image/jpeg" });
			setCameraModalOpen(false);
			openPendingMediaPicker([capturedFile], "image");
		}, "image/jpeg", .92);
	};
	const handleShareLocation = () => {
		setComposerError("");
		setTrayMode("none");
		const sendLoc = async (lat, lng, label) => {
			setSending(true);
			try {
				onMessageSent(await dbService.sendLocationMessage(token, peer.id, {
					lat,
					lng,
					label
				}, { isPrivate: isPrivacyChat || void 0 }));
			} catch (err) {
				setComposerError(err instanceof Error ? err.message : t.errors.generic);
			} finally {
				setSending(false);
			}
		};
		if (typeof navigator !== "undefined" && navigator.geolocation) navigator.geolocation.getCurrentPosition((pos) => {
			sendLoc(pos.coords.latitude, pos.coords.longitude, t.chatRoom.sharedLocationLabel);
		}, () => {
			sendLoc(23.8103, 90.4125, t.chatRoom.sharedLocationLabel);
		}, { timeout: 5e3 });
		else sendLoc(23.8103, 90.4125, t.chatRoom.sharedLocationLabel);
	};
	const handleShareContact = async (cUser) => {
		setContactPickerOpen(false);
		setTrayMode("none");
		setSending(true);
		try {
			onMessageSent(await dbService.sendContactMessage(token, peer.id, {
				id: cUser.id,
				name: cUser.name,
				phone: cUser.phone
			}, { isPrivate: isPrivacyChat || void 0 }));
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setSending(false);
		}
	};
	const handleAskSurAi = async (e) => {
		e?.preventDefault();
		const prompt = surAiPrompt.trim();
		if (!prompt || surAiLoading) return;
		setSurAiLoading(true);
		setComposerError("");
		try {
			const recent = messages.filter((m) => m.type === "text" && m.text).slice(-5).map((m) => `${m.senderId === currentUser.id ? t.chatRoom.meLabel : peer.name}: ${m.text}`);
			const res = await dbService.askSurAi(token, prompt, language, recent);
			setSurAiReply(res.reply);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.chatRoom.translationError);
		} finally {
			setSurAiLoading(false);
		}
	};
	const startRecording = async () => {
		setMicError("");
		setComposerError("");
		setSendMenuOpen(false);
		setTrayMode("none");
		try {
			recordingCleanupRef.current?.();
			recordingCleanupRef.current = null;
			const { stream, cleanup } = await acquireCleanVoiceRecordingStream(lowDataMode);
			recordingCleanupRef.current = cleanup;
			const mimeType = [
				"audio/webm;codecs=opus",
				"audio/webm",
				"audio/mp4",
				"audio/ogg;codecs=opus"
			].find((mt) => MediaRecorder.isTypeSupported(mt)) || "";
			const options = {};
			if (mimeType) options.mimeType = mimeType;
			options.audioBitsPerSecond = getAdaptiveVoiceBitrate(lowDataMode);
			const recorder = new MediaRecorder(stream, options);
			recordChunksRef.current = [];
			cancelRecordingRef.current = false;
			recordSecondsRef.current = 0;
			setRecordSeconds(0);
			recorder.ondataavailable = (ev) => {
				if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
			};
			recorder.onstop = async () => {
				recordingCleanupRef.current?.();
				recordingCleanupRef.current = null;
				if (recordTimerRef.current) {
					clearInterval(recordTimerRef.current);
					recordTimerRef.current = null;
				}
				let capturedTranscript = "";
				if (cancelRecordingRef.current) speechCapturerRef.current?.abort();
				else if (speechCapturerRef.current) capturedTranscript = await speechCapturerRef.current.stopAndGetTranscript();
				speechCapturerRef.current = null;
				setRecording(false);
				if (cancelRecordingRef.current || recordChunksRef.current.length === 0) return;
				const actualMime = recorder.mimeType || mimeType || "audio/webm";
				const blob = new Blob(recordChunksRef.current, { type: actualMime });
				const reader = new FileReader();
				reader.onloadend = async () => {
					const dataUrl = typeof reader.result === "string" ? reader.result : "";
					const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
					if (!base64) return;
					const cleanMime = actualMime.split(";")[0];
					const duration = Math.max(1, recordSecondsRef.current);
					if (outboundTranslateEnabled) setPendingVoice({
						base64,
						mimeType: cleanMime,
						durationSec: duration,
						transcript: capturedTranscript || void 0
					});
					else await dispatchVoiceMessage(base64, cleanMime, duration, capturedTranscript);
				};
				reader.readAsDataURL(blob);
			};
			mediaRecorderRef.current = recorder;
			const canUseNativeAudioSource = isStandaloneNative() ? await supportsNativeAudioSourceTranscription() : false;
			speechCapturerRef.current = isStandaloneNative() && !canUseNativeAudioSource ? startLiveSpeechCapture(currentUser.preferredLanguage || language) : null;
			recorder.start(250);
			setRecording(true);
			recordTimerRef.current = setInterval(() => {
				recordSecondsRef.current += 1;
				setRecordSeconds(recordSecondsRef.current);
			}, 1e3);
		} catch {
			recordingCleanupRef.current?.();
			recordingCleanupRef.current = null;
			speechCapturerRef.current?.abort();
			speechCapturerRef.current = null;
			setMicError(t.chatRoom.micDenied);
		}
	};
	(0, import_react.useEffect)(() => {
		return () => {
			if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
				cancelRecordingRef.current = true;
				try {
					mediaRecorderRef.current.stop();
				} catch {}
			}
			recordingCleanupRef.current?.();
			recordingCleanupRef.current = null;
		};
	}, []);
	const stopRecording = () => {
		if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
			cancelRecordingRef.current = false;
			mediaRecorderRef.current.stop();
		}
	};
	const cancelRecording = () => {
		if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
			cancelRecordingRef.current = true;
			mediaRecorderRef.current.stop();
		}
	};
	useBackHandler(true, onBack, 20);
	useBackHandler(Boolean(replyTo), () => setReplyTo(null), 35);
	useBackHandler(trayMode !== "none", () => setTrayMode("none"), 40);
	useBackHandler(sendMenuOpen, () => setSendMenuOpen(false), 40);
	useBackHandler(menuOpen, () => setMenuOpen(false), 40);
	useBackHandler(searchOpen, () => {
		setSearchOpen(false);
		setSearchQuery("");
	}, 40);
	useBackHandler(recording, cancelRecording, 45);
	useBackHandler(Boolean(pendingVoice), () => {
		stopAudioPlayback();
		setPendingVoice(null);
	}, 45);
	useBackHandler(mediaModalOpen, () => setMediaModalOpen(false), 50);
	useBackHandler(groupProfileOpen, () => setGroupProfileOpen(false), 48);
	useBackHandler(Boolean(removeMemberTarget), () => setRemoveMemberTarget(null), 58);
	useBackHandler(leaveGroupConfirmOpen, () => setLeaveGroupConfirmOpen(false), 58);
	useBackHandler(deleteGroupConfirmOpen, () => setDeleteGroupConfirmOpen(false), 58);
	useBackHandler(addMembersOpen, () => setAddMembersOpen(false), 55);
	useBackHandler(wallpaperOpen, () => {
		if (pendingWallpaperChoice) {
			if (pendingWallpaperChoice.kind === "gallery_file") try {
				URL.revokeObjectURL(pendingWallpaperChoice.previewUrl);
			} catch {}
			setPendingWallpaperChoice(null);
		} else setWallpaperOpen(false);
	}, 50);
	useBackHandler(clearConfirmOpen, () => setClearConfirmOpen(false), 50);
	useBackHandler(privacyChatModalOpen, () => setPrivacyChatModalOpen(false), 50);
	useBackHandler(reportConfirmOpen, () => setReportConfirmOpen(false), 50);
	useBackHandler(blockConfirmOpen, () => setBlockConfirmOpen(false), 50);
	useBackHandler(deleteContactConfirmOpen, () => setDeleteContactConfirmOpen(false), 50);
	useBackHandler(contactPickerOpen, () => setContactPickerOpen(false), 50);
	useBackHandler(Boolean(contextMenuMsg), () => setContextMenuMsg(null), 50);
	useBackHandler(Boolean(forwardMsg), () => setForwardMsg(null), 50);
	useBackHandler(cameraModalOpen, () => setCameraModalOpen(false), 60);
	useBackHandler(Boolean(pendingBatch), handleClosePendingBatch, 60);
	useBackHandler(Boolean(viewOnceViewer), handleCloseViewOnceViewer, 65);
	useBackHandler(Boolean(lightboxMedia), () => {
		setLightboxMenuOpen(false);
		setLightboxMedia(null);
	}, 65);
	const handleTranslateText = async (msg) => {
		if (!outboundTranslateEnabled) return;
		const existing = textTranslations[msg.id];
		if (existing && existing.translatedText && existing.targetLanguage === translateTarget) {
			setTextTranslations((prev) => ({
				...prev,
				[msg.id]: {
					...existing,
					visible: !existing.visible
				}
			}));
			return;
		}
		setTextTranslations((prev) => ({
			...prev,
			[msg.id]: {
				loading: true,
				visible: true,
				targetLanguage: translateTarget
			}
		}));
		try {
			const res = await dbService.translateText(token, msg.text, translateTarget);
			setTextTranslations((prev) => ({
				...prev,
				[msg.id]: {
					loading: false,
					visible: true,
					detectedLanguage: res.detectedLanguage,
					translatedText: res.translatedText,
					targetLanguage: translateTarget
				}
			}));
		} catch (err) {
			setTextTranslations((prev) => ({
				...prev,
				[msg.id]: {
					loading: false,
					visible: true,
					error: err instanceof Error ? err.message : t.chatRoom.translationError
				}
			}));
		}
	};
	const handleTranslateVoice = async (msg) => {
		if (!outboundTranslateEnabled) return;
		const existing = voiceTranslations[msg.id];
		if (existing && (existing.result?.translatedAudioBase64 || existing.result?.translatedText) && existing.targetLanguage === translateTarget && existing.voiceGender === voiceGender) {
			playTranslatedVoiceOutput(`voice_tr_${msg.id}`, existing.result, translateTarget, voiceGender);
			return;
		}
		if (!msg.audioBase64 && !msg.audioUrl && !msg.text) return;
		setVoiceTranslations((prev) => ({
			...prev,
			[msg.id]: {
				loading: true,
				visible: true,
				targetLanguage: translateTarget,
				voiceGender
			}
		}));
		try {
			const fallbackTranscript = existing?.result?.transcript?.trim() || msg.text?.trim() || getRememberedVoiceTranscript(msg.id) || "";
			let audioBase64 = msg.audioBase64 || "";
			if (!audioBase64 && msg.audioUrl) try {
				audioBase64 = await dbService.fetchVoiceAudioBase64(msg.audioUrl);
			} catch {
				try {
					await new Promise((r) => setTimeout(r, 350));
					audioBase64 = await dbService.fetchVoiceAudioBase64(msg.audioUrl);
				} catch {
					if (!fallbackTranscript) throw new Error(t.chatRoom.translationError);
				}
			}
			if (!audioBase64 && !fallbackTranscript) throw new Error(t.chatRoom.translationError);
			const spokenHint = msg.senderId === currentUser.id ? currentUser.preferredLanguage || language : peer.preferredLanguage || language;
			const result = await dbService.translateVoice(token, audioBase64, msg.audioMimeType || "audio/webm", translateTarget, true, voiceGender, fallbackTranscript, spokenHint);
			if (!result.translatedAudioBase64 && !result.translatedText?.trim()) throw new Error(t.chatRoom.translationError);
			if (result.transcript) rememberVoiceTranscript(msg.id, result.transcript);
			setVoiceTranslations((prev) => ({
				...prev,
				[msg.id]: {
					loading: false,
					visible: true,
					result,
					targetLanguage: translateTarget,
					voiceGender
				}
			}));
			playTranslatedVoiceOutput(`voice_tr_${msg.id}`, result, translateTarget, voiceGender);
		} catch (err) {
			setVoiceTranslations((prev) => ({
				...prev,
				[msg.id]: {
					loading: false,
					visible: true,
					targetLanguage: translateTarget,
					voiceGender,
					error: err instanceof Error ? err.message : t.chatRoom.translationError
				}
			}));
		}
	};
	const toggleMuteConversation = async () => {
		setMenuOpen(false);
		const nextMuted = isMuted ? mutedIds.filter((id) => id !== peer.id) : [...mutedIds, peer.id];
		try {
			onUserUpdated(await authService.updatePreferences(token, { mutedConversationIds: nextMuted }));
		} catch {}
	};
	const setPrivacyChatEnabled = async (enable) => {
		setMenuActionLoading(true);
		const nextPrivacy = enable ? Array.from(/* @__PURE__ */ new Set([...privacyIds, peer.id])) : privacyIds.filter((id) => id !== peer.id);
		const existingTimer = autoDeleteTimers[peer.id];
		const defaultPrivacyTimer = existingTimer === "24h" || existingTimer === "7d" ? existingTimer : "on_exit";
		const nextTimers = {
			...autoDeleteTimers,
			[peer.id]: enable ? defaultPrivacyTimer : "off"
		};
		try {
			if (!enable && isPrivacyChat && autoDeleteMode === "on_exit") {
				const privateIds = collectPrivateMessageIds(messages);
				if (privateIds.length > 0) {
					privacySessionReceivedIdsRef.current.clear();
					scrubPrivateLocalCaches(privateIds);
					onClearPrivateMessages(peer.id, privateIds);
					dbService.clearPrivateMessages(token, peer.id, privateIds).catch(() => {});
				}
			}
			onUserUpdated(await authService.updatePreferences(token, {
				privacyConversationIds: nextPrivacy,
				autoDeleteTimers: nextTimers
			}));
			if (!enable) setPrivacyChatModalOpen(false);
		} catch {} finally {
			setMenuActionLoading(false);
		}
	};
	const handleOpenPrivacyChatModal = () => {
		setMenuOpen(false);
		setPrivacyChatModalOpen(true);
		if (!isPrivacyChat) setPrivacyChatEnabled(true);
	};
	const togglePinConversation = async () => {
		setMenuOpen(false);
		const nextPinned = isPinned ? pinnedIds.filter((id) => id !== peer.id) : [peer.id, ...pinnedIds.filter((id) => id !== peer.id)];
		try {
			onUserUpdated(await authService.updatePreferences(token, { pinnedConversationIds: nextPinned }));
		} catch {}
	};
	const handleSetAutoDelete = async (duration) => {
		setMenuActionLoading(true);
		try {
			const nextPrivacy = Array.from(/* @__PURE__ */ new Set([...privacyIds, peer.id]));
			const nextTimers = {
				...autoDeleteTimers,
				[peer.id]: duration
			};
			onUserUpdated(await authService.updatePreferences(token, {
				privacyConversationIds: nextPrivacy,
				autoDeleteTimers: nextTimers
			}));
			setAutoDeleteNow(Date.now());
			if (duration === "24h" || duration === "7d") await dbService.purgeAutoDeletedMessages(token, peer.id, duration);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setMenuActionLoading(false);
		}
	};
	const handleConfirmReport = async () => {
		setMenuActionLoading(true);
		try {
			await dbService.reportUser(token, peer.id, "chat_3dot_report");
			setReportConfirmOpen(false);
			showToast(t.chatRoom.reportSuccessToast);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setMenuActionLoading(false);
		}
	};
	const handleConfirmToggleBlock = async () => {
		setMenuActionLoading(true);
		try {
			if (isBlockedPeer) {
				await dbService.unblockUser(token, peer.id);
				setIsBlockedPeer(false);
				showToast(t.chatRoom.unblockedNoticeToast);
			} else {
				await dbService.blockUser(token, peer.id);
				setIsBlockedPeer(true);
				showToast(t.chatRoom.blockedNoticeToast);
			}
			setBlockConfirmOpen(false);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setMenuActionLoading(false);
		}
	};
	const handleConfirmDeleteContact = async () => {
		setMenuActionLoading(true);
		try {
			await dbService.deleteContact(token, peer.id);
			setDeleteContactConfirmOpen(false);
			onContactDeleted?.(peer.id);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setMenuActionLoading(false);
		}
	};
	const clearPendingWallpaperChoice = () => {
		setPendingWallpaperChoice((prev) => {
			if (prev?.kind === "gallery_file") try {
				URL.revokeObjectURL(prev.previewUrl);
			} catch {}
			return null;
		});
	};
	const handleSelectWallpaperOption = (bg, extraName) => {
		setWallpaperError("");
		clearPendingWallpaperChoice();
		setPendingWallpaperChoice({
			kind: "preset",
			bg,
			extraName
		});
	};
	const handlePickChatGalleryWallpaper = (file) => {
		if (!file) return;
		setWallpaperError("");
		if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|bmp|avif|heic)$/i.test(file.name)) {
			setWallpaperError(t.profilePage.sections.customWallpaperError);
			return;
		}
		if (file.size > 20971520) {
			setWallpaperError(t.profilePage.sections.customWallpaperError);
			return;
		}
		clearPendingWallpaperChoice();
		const previewUrl = URL.createObjectURL(file);
		setPendingWallpaperChoice({
			kind: "gallery_file",
			file,
			previewUrl
		});
	};
	const handleApplyWallpaperWithScope = async (scope) => {
		if (!pendingWallpaperChoice || applyingWallpaper) return;
		setApplyingWallpaper(true);
		setWallpaperError("");
		try {
			const existingByPeer = currentUser.preferences?.chatBackgroundByPeer || {};
			const existingNamesByPeer = currentUser.preferences?.customWallpaperNameByPeer || {};
			if (pendingWallpaperChoice.kind === "gallery_file") {
				if (scope === "this_chat") {
					const saved = await saveCustomWallpaper(pendingWallpaperChoice.file, peer.id);
					setPeerCustomWallpaperUrl(saved.url);
					setPeerCustomWallpaperName(saved.fileName);
					onUserUpdated(await authService.updatePreferences(token, {
						chatBackgroundByPeer: {
							...existingByPeer,
							[peer.id]: "custom"
						},
						customWallpaperNameByPeer: {
							...existingNamesByPeer,
							[peer.id]: saved.fileName
						}
					}));
				} else {
					const saved = await saveCustomWallpaper(pendingWallpaperChoice.file);
					setCustomWallpaperUrl(saved.url);
					setCustomWallpaperName(saved.fileName);
					clearAllPeerCustomWallpapers();
					onUserUpdated(await authService.updatePreferences(token, {
						chatBackground: "custom",
						customWallpaperName: saved.fileName,
						chatBackgroundByPeer: {},
						customWallpaperNameByPeer: {}
					}));
				}
			} else {
				const { bg, extraName } = pendingWallpaperChoice;
				if (scope === "this_chat") {
					const nextNamesByPeer = { ...existingNamesByPeer };
					if (bg === "custom" && extraName) nextNamesByPeer[peer.id] = extraName;
					else delete nextNamesByPeer[peer.id];
					onUserUpdated(await authService.updatePreferences(token, {
						chatBackgroundByPeer: {
							...existingByPeer,
							[peer.id]: bg
						},
						customWallpaperNameByPeer: nextNamesByPeer
					}));
				} else {
					clearAllPeerCustomWallpapers();
					onUserUpdated(await authService.updatePreferences(token, {
						chatBackground: bg,
						...extraName ? { customWallpaperName: extraName } : {},
						chatBackgroundByPeer: {},
						customWallpaperNameByPeer: {}
					}));
				}
			}
			clearPendingWallpaperChoice();
			setWallpaperOpen(false);
		} catch {
			setWallpaperError(t.profilePage.sections.customWallpaperError);
		} finally {
			setApplyingWallpaper(false);
		}
	};
	const handleConfirmClearChat = async () => {
		setClearingChat(true);
		try {
			await dbService.clearChatHistory(token, peer.id);
			onClearMessages(peer.id);
			setClearConfirmOpen(false);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setClearingChat(false);
		}
	};
	const loadGroupDetails = async () => {
		if (!isGroup) return;
		setGroupDetailsLoading(true);
		try {
			const details = await dbService.getGroupDetails(token, peer.id);
			if (details) {
				setGroupDetails(details);
				if (details.avatar) setGroupAvatar(details.avatar);
			}
		} catch {} finally {
			setGroupDetailsLoading(false);
		}
	};
	const openGroupProfile = () => {
		if (!isGroup) return;
		setMenuOpen(false);
		setGroupProfileOpen(true);
		loadGroupDetails();
	};
	const handleUpdateGroupPhoto = async (e) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file || !isGroup) return;
		setGroupActionLoading(true);
		try {
			const compressed = await compressGroupPhotoFile(file);
			await dbService.updateGroupPhoto(token, peer.id, compressed);
			setGroupAvatar(compressed);
			setGroupDetails((prev) => prev ? {
				...prev,
				avatar: compressed
			} : prev);
			showToast(t.chatRoom.groupPhotoUpdated);
		} catch {
			setComposerError(t.profilePage.sections.customWallpaperError);
		} finally {
			setGroupActionLoading(false);
		}
	};
	const handleConfirmRemoveMember = async () => {
		if (!removeMemberTarget || !isGroup || groupActionLoading) return;
		setGroupActionLoading(true);
		try {
			const res = await dbService.removeGroupMember(token, peer.id, removeMemberTarget.id);
			if (res.message) onMessageSent(res.message);
			if (res.group) setGroupDetails(res.group);
			else await loadGroupDetails();
			setRemoveMemberTarget(null);
			showToast(t.chatRoom.groupMemberRemovedToast);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setGroupActionLoading(false);
		}
	};
	const handleConfirmLeaveGroup = async () => {
		if (!isGroup || groupActionLoading) return;
		setGroupActionLoading(true);
		try {
			await dbService.leaveGroup(token, peer.id);
			setLeaveGroupConfirmOpen(false);
			setGroupProfileOpen(false);
			onContactDeleted?.(peer.id);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setGroupActionLoading(false);
		}
	};
	const handleConfirmDeleteGroup = async () => {
		if (!isGroup || groupActionLoading) return;
		setGroupActionLoading(true);
		try {
			await dbService.deleteGroup(token, peer.id);
			setDeleteGroupConfirmOpen(false);
			setGroupProfileOpen(false);
			onContactDeleted?.(peer.id);
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setGroupActionLoading(false);
		}
	};
	const handleAddMembersSubmit = async (e) => {
		e.preventDefault();
		if (selectedMemberIds.length === 0 || addingMembers) return;
		setAddingMembers(true);
		try {
			if (isGroup) {
				const res = await dbService.addGroupMembers(token, peer.id, selectedMemberIds);
				if (res.message) onMessageSent(res.message);
				setAddMembersOpen(false);
				setSelectedMemberIds([]);
				if (groupProfileOpen) loadGroupDetails();
			} else {
				const gName = newGroupNameDraft.trim() || `${(currentUser.name || "SUR").split(" ")[0]} & ${(peer.name || "Friend").split(" ")[0]}`;
				const grp = await dbService.createGroup(token, gName, [peer.id, ...selectedMemberIds]);
				setAddMembersOpen(false);
				setSelectedMemberIds([]);
				setNewGroupNameDraft("");
				onOpenPeerChat(grp.id);
			}
		} catch (err) {
			setComposerError(err instanceof Error ? err.message : t.errors.generic);
		} finally {
			setAddingMembers(false);
		}
	};
	const albumMessages = (0, import_react.useMemo)(() => visibleMessages.filter((m) => (m.type === "image" || m.type === "video") && !m.viewOnce && !m.mediaExpired && !expiredMediaIds[m.id] && Boolean(downloadedMedia[m.id] || m.mediaBase64 || m.hasMedia)), [
		visibleMessages,
		downloadedMedia,
		expiredMediaIds
	]);
	const voiceMessages = (0, import_react.useMemo)(() => visibleMessages.filter((m) => m.type === "voice" && m.audioBase64), [visibleMessages]);
	const fileMessages = (0, import_react.useMemo)(() => visibleMessages.filter((m) => m.type === "file" && m.mediaBase64), [visibleMessages]);
	const linkItems = (0, import_react.useMemo)(() => {
		const items = [];
		const regex = /https?:\/\/[^\s]+/gi;
		for (const m of visibleMessages) {
			if (!m.text) continue;
			const matches = m.text.match(regex);
			if (matches) for (const url of matches) items.push({
				id: `${m.id}_${url}`,
				url,
				createdAt: m.createdAt
			});
		}
		return items;
	}, [visibleMessages]);
	const directContacts = (0, import_react.useMemo)(() => contacts.filter((c) => !c.isGroup && c.user.id !== peer.id).map((c) => c.user), [contacts, peer.id]);
	const sendLabelMap = {
		en: t.chatRoom.sendInEn,
		bn: t.chatRoom.sendInBn,
		ar: t.chatRoom.sendInAr,
		ur: t.chatRoom.sendInUr,
		hi: t.chatRoom.sendInHi,
		es: t.chatRoom.sendInEs
	};
	const sendLanguageOptions = SUPPORTED_LANGUAGES.map((code) => ({
		code,
		label: sendLabelMap[code]
	}));
	const peerBgOverride = currentUser.preferences?.chatBackgroundByPeer?.[peer.id];
	const effectiveChatBackground = peerBgOverride || chatBackground;
	const effectiveCustomWallpaperUrl = peerBgOverride === "custom" ? peerCustomWallpaperUrl || customWallpaperUrl : customWallpaperUrl;
	const effectiveCustomWallpaperName = peerBgOverride === "custom" ? currentUser.preferences?.customWallpaperNameByPeer?.[peer.id] || peerCustomWallpaperName || customWallpaperName : currentUser.preferences?.customWallpaperName || customWallpaperName;
	const wallpaper = getWallpaperDisplayStyle(effectiveChatBackground, effectiveCustomWallpaperUrl);
	const fontClass = CHAT_FONT_CLASSES[chatFontSize] || CHAT_FONT_CLASSES.medium;
	const autoDeleteLabelText = autoDeleteMode === "on_exit" ? t.chatRoom.autoDeleteOnExitShort : autoDeleteMode === "24h" ? t.chatRoom.autoDelete24h : autoDeleteMode === "7d" ? t.chatRoom.autoDelete7d : t.chatRoom.autoDeleteOff;
	const statusText = isGroup ? (() => {
		const safeStatus = typeof peer.status === "string" ? peer.status : "";
		const m = safeStatus.trim().match(/^(\d+)\s+members$/i);
		return m ? `${m[1]} ${t.chats.membersCountLabel}` : safeStatus;
	})() : peer.online ? t.chats.online : formatLastSeen(peer.lastSeenAt, locale, t.chatRoom.lastSeenPrefix, t.chats.offline);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `relative flex flex-col h-full transition-colors duration-200 ${isPrivacyChat ? "bg-[#181C24] text-slate-100 select-none" : wallpaper.extraClass}`,
		style: isPrivacyChat ? void 0 : wallpaper.style,
		children: [
			!isPrivacyChat && wallpaper.hasCustomPhoto && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "pointer-events-none absolute inset-0 bg-slate-950/15 z-0",
				"aria-hidden": "true"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: `relative z-30 h-[60px] px-2.5 sm:px-4 text-white flex items-center justify-between gap-2 shrink-0 pt-safe shadow-xs transition-colors ${isPrivacyChat ? "bg-[#11151C] border-b border-slate-800/80" : "bg-[#167BE0]"}`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2 min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: onBack,
							"aria-label": t.profilePage.sections.backLabel,
							className: "min-h-[42px] min-w-[38px] flex items-center justify-center rounded-full hover:bg-white/15 active:scale-95 transition-all shrink-0",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "w-5 h-5 rtl:rotate-180" })
						}), isGroup ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: openGroupProfile,
							"aria-label": t.chatRoom.groupInfoTitle,
							className: "flex items-center gap-2.5 min-w-0 text-start rounded-xl py-1 pe-2 hover:bg-white/10 active:bg-white/15 transition-colors",
							children: [groupAvatar ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "w-10 h-10 rounded-full overflow-hidden bg-white/20 shrink-0 border border-white/25",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
									src: groupAvatar,
									alt: peer.name,
									className: "w-full h-full object-cover"
								})
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "w-10 h-10 rounded-full bg-white/20 text-white flex items-center justify-center shrink-0",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "w-5 h-5" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-1.5 min-w-0",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
											className: "font-display font-bold text-[15.5px] text-white truncate",
											children: peer.name
										}),
										isPinned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pin, {
											className: "w-3.5 h-3.5 text-sky-200 shrink-0",
											"aria-label": t.chatRoom.menuPin
										}),
										isPrivacyChat && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, {
											className: "w-3.5 h-3.5 text-emerald-300 shrink-0",
											"aria-label": t.chatRoom.menuPrivacyChat
										}),
										isMuted && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BellOff, {
											className: `w-3.5 h-3.5 shrink-0 ${isPrivacyChat ? "text-slate-300" : "text-blue-200"}`,
											"aria-label": t.chatRoom.mutedNotice
										})
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: `text-[11.5px] truncate flex items-center gap-1.5 ${isPrivacyChat ? "text-slate-300" : "text-blue-100"}`,
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "truncate",
										children: groupDetails ? `${groupDetails.memberIds.length} ${t.chats.membersCountLabel}` : statusText
									})
								})]
							})]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
							name: peer.name,
							src: peer.avatar,
							size: "sm"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0 ps-0.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-1.5 min-w-0",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
										className: "font-display font-bold text-[15.5px] text-white truncate",
										children: peer.name
									}),
									isPinned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pin, {
										className: "w-3.5 h-3.5 text-sky-200 shrink-0",
										"aria-label": t.chatRoom.menuPin
									}),
									isPrivacyChat && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, {
										className: "w-3.5 h-3.5 text-emerald-300 shrink-0",
										"aria-label": t.chatRoom.menuPrivacyChat
									}),
									isMuted && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BellOff, {
										className: `w-3.5 h-3.5 shrink-0 ${isPrivacyChat ? "text-slate-300" : "text-blue-200"}`,
										"aria-label": t.chatRoom.mutedNotice
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: `text-[11.5px] truncate flex items-center gap-1.5 ${isPrivacyChat ? "text-slate-300" : "text-blue-100"}`,
								children: [peer.online && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "w-2 h-2 rounded-full bg-[#2EE660] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate",
									children: statusText
								})]
							})]
						})] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-0.5 shrink-0",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => onStartCall(peer, "video"),
								"aria-label": t.chatRoom.videoCallAction,
								className: "w-10 h-10 rounded-full hover:bg-white/15 active:scale-95 text-white flex items-center justify-center transition-all",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Video, {
									className: "w-[21px] h-[21px]",
									strokeWidth: 2
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => onStartCall(peer, "audio"),
								"aria-label": t.chatRoom.audioCallAction,
								className: "w-10 h-10 rounded-full hover:bg-white/15 active:scale-95 text-white flex items-center justify-center transition-all",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Phone, {
									className: "w-[19px] h-[19px]",
									strokeWidth: 2
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setMenuOpen((v) => !v),
								"aria-label": t.chatRoom.moreOptionsAria,
								"aria-expanded": menuOpen,
								className: "w-9 h-10 rounded-full hover:bg-white/15 active:scale-95 text-white flex items-center justify-center transition-all",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EllipsisVertical, { className: "w-5 h-5" })
							})
						]
					}),
					menuOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "fixed inset-0 z-30",
						onClick: () => setMenuOpen(false),
						"aria-hidden": "true"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `absolute end-3 top-[58px] z-40 w-64 max-h-[calc(100vh-80px)] overflow-y-auto sur-scroll rounded-2xl shadow-xl border py-1.5 ${isPrivacyChat ? "bg-[#202632] text-slate-100 border-slate-700/90" : "bg-white text-slate-900 border-slate-200/80"}`,
						children: [
							isGroup && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: openGroupProfile,
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: `w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.groupInfoTitle })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									setMenuOpen(false);
									setSearchOpen(true);
								},
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: `w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.menuSearch })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									setMenuOpen(false);
									setMediaTab("album");
									setMediaModalOpen(true);
								},
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Images, { className: `w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.menuMedia })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									setMenuOpen(false);
									setSelectedMemberIds([]);
									setNewGroupNameDraft("");
									setAddMembersOpen(true);
								},
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserPlus, { className: `w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.menuAddMembers })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: togglePinConversation,
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center justify-between gap-3 text-start ${isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "flex items-center gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pin, { className: `w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isPinned ? t.chatRoom.menuUnpin : t.chatRoom.menuPin })]
								}), isPinned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `text-[10px] font-bold px-1.5 py-0.5 rounded ${isPrivacyChat ? "bg-sky-500/20 text-sky-300" : "bg-blue-50 text-[#167BE0]"}`,
									children: t.profilePage.sections.onBadge
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: toggleMuteConversation,
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center justify-between gap-3 text-start ${isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "flex items-center gap-3",
									children: [isMuted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: `w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}` }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BellOff, { className: `w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isMuted ? t.chatRoom.menuUnmute : t.chatRoom.menuMute })]
								}), isMuted && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `text-[10px] font-bold px-1.5 py-0.5 rounded ${isPrivacyChat ? "bg-sky-500/20 text-sky-300" : "bg-blue-50 text-[#167BE0]"}`,
									children: t.profilePage.sections.onBadge
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									setMenuOpen(false);
									setWallpaperOpen(true);
								},
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Palette, { className: `w-4 h-4 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.menuWallpaper })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: handleOpenPrivacyChatModal,
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center justify-between gap-2 text-start ${isPrivacyChat ? "hover:bg-slate-700/50" : "hover:bg-slate-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "flex items-center gap-3 min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: `w-4 h-4 shrink-0 ${isPrivacyChat ? "text-emerald-400" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "truncate",
										children: t.chatRoom.menuPrivacyChat
									})]
								}), isPrivacyChat && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 shrink-0",
									children: autoDeleteMode !== "off" ? `${t.profilePage.sections.onBadge} · ${autoDeleteLabelText}` : t.profilePage.sections.onBadge
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									setMenuOpen(false);
									setClearConfirmOpen(true);
								},
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${isPrivacyChat ? "text-rose-400 hover:bg-rose-950/40" : "text-rose-600 hover:bg-rose-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.menuClearHistory })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: `my-1 border-t ${isPrivacyChat ? "border-slate-700/80" : "border-slate-100"}` }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									setMenuOpen(false);
									setReportConfirmOpen(true);
								},
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${isPrivacyChat ? "text-amber-300 hover:bg-slate-700/50" : "text-amber-700 hover:bg-amber-50/70"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Flag, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.menuReport })]
							}),
							!isGroup && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									setMenuOpen(false);
									setBlockConfirmOpen(true);
								},
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${isPrivacyChat ? "text-rose-400 hover:bg-rose-950/40" : "text-rose-600 hover:bg-rose-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isBlockedPeer ? t.chatRoom.menuUnblock : t.chatRoom.menuBlock })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									setMenuOpen(false);
									setDeleteContactConfirmOpen(true);
								},
								className: `w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 text-start ${isPrivacyChat ? "text-rose-400 hover:bg-rose-950/40" : "text-rose-600 hover:bg-rose-50"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserMinus, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.menuDeleteContact })]
							})] })
						]
					})] })
				]
			}),
			searchOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `z-20 border-b px-3 py-2 flex items-center gap-2 shrink-0 ${isPrivacyChat ? "bg-[#1D222D] border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-900"}`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-4 h-4 text-slate-400 shrink-0" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: searchQuery,
						onChange: (e) => setSearchQuery(e.target.value),
						placeholder: t.chatRoom.searchMessagesPlaceholder,
						autoFocus: true,
						className: `flex-1 min-w-0 bg-transparent text-sm placeholder:text-slate-400 focus:outline-none ${isPrivacyChat ? "text-slate-100" : "text-slate-900"}`
					}),
					searchQuery.trim() && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: `text-xs tabular-nums shrink-0 ${isPrivacyChat ? "text-slate-300" : "text-slate-500"}`,
						children: searchMatches.length > 0 ? `${searchMatchIdx + 1}/${searchMatches.length}` : t.chatRoom.noSearchMatches
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => jumpToSearchMatch(-1),
						disabled: searchMatches.length === 0,
						className: `p-1 rounded-lg disabled:opacity-40 ${isPrivacyChat ? "hover:bg-slate-700/60 text-slate-300" : "hover:bg-slate-100 text-slate-600"}`,
						"aria-label": t.chatRoom.previousMatchAria,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronUp, { className: "w-4 h-4" })
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => jumpToSearchMatch(1),
						disabled: searchMatches.length === 0,
						className: `p-1 rounded-lg disabled:opacity-40 ${isPrivacyChat ? "hover:bg-slate-700/60 text-slate-300" : "hover:bg-slate-100 text-slate-600"}`,
						"aria-label": t.chatRoom.nextMatchAria,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: "w-4 h-4" })
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => {
							setSearchOpen(false);
							setSearchQuery("");
						},
						className: `p-1 rounded-lg ${isPrivacyChat ? "hover:bg-slate-700/60 text-slate-300" : "hover:bg-slate-100 text-slate-500"}`,
						"aria-label": t.chatRoom.closeSearchAria,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
					})
				]
			}),
			isPrivacyChat && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: () => setPrivacyChatModalOpen(true),
				className: "relative z-20 w-full bg-[#202632]/95 hover:bg-[#252C3A] border-b border-slate-700/80 px-3 py-1.5 flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-emerald-300 shrink-0 transition-colors",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, { className: "w-3.5 h-3.5 text-emerald-400 shrink-0" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.privacyChatBanner }),
					autoDeleteMode !== "off" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1 text-sky-300",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "·" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-3 h-3 shrink-0" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: autoDeleteLabelText })
						]
					})
				]
			}),
			isBlockedPeer && !isGroup && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `relative z-20 border-b px-3 py-1.5 flex items-center justify-center gap-2 text-[11.5px] font-medium shrink-0 ${isPrivacyChat ? "bg-rose-950/60 border-rose-800/70 text-rose-200" : "bg-rose-50/95 border-rose-200 text-rose-700"}`,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "w-3.5 h-3.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.blockedBanner })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				ref: messagesScrollRef,
				onScroll: (e) => {
					if (e.currentTarget.scrollTop < 120 && renderedMessages.length < visibleMessages.length) setMessageRenderCount((prev) => Math.min(visibleMessages.length, prev + 40));
				},
				className: "relative z-10 flex-1 overflow-y-auto overflow-x-hidden sur-scroll px-3 sm:px-5 pt-4 pb-2 space-y-3",
				children: [displayEntries.map((entry) => {
					if (entry.kind === "album") {
						const albumMsgs = entry.msgs;
						const firstMsg = albumMsgs[0];
						const lastMsg = albumMsgs[albumMsgs.length - 1];
						const isMine = firstMsg.senderId === currentUser.id;
						const visibleTiles = albumMsgs.slice(0, 4);
						const extraCount = albumMsgs.length - 4;
						const albumCaption = firstMsg.text?.trim() || "";
						const albumReplyThumb = resolveReplyThumb(firstMsg.replyTo);
						const currentSwipeDx = swipeState?.id === firstMsg.id ? swipeState.dx : 0;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							ref: (el) => {
								for (const item of albumMsgs) messageNodeRefs.current[item.id] = el;
							},
							onPointerDown: (e) => handleRowPointerDown(e, firstMsg),
							onPointerMove: handleRowPointerMove,
							onPointerUp: handleRowPointerUp,
							onPointerCancel: handleRowPointerUp,
							onContextMenu: (e) => {
								e.preventDefault();
								setContextMenuMsg(firstMsg);
							},
							style: { touchAction: "pan-y" },
							className: "relative select-none",
							children: [currentSwipeDx > 8 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "absolute start-0 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#167BE0] text-white flex items-center justify-center shadow-sm pointer-events-none",
								style: { opacity: Math.min(1, currentSwipeDx / 44) },
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CornerUpLeft, { className: "w-4 h-4" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								style: {
									transform: currentSwipeDx > 0 ? `translateX(${currentSwipeDx}px)` : void 0,
									transition: currentSwipeDx > 0 ? "none" : "transform 160ms ease-out"
								},
								className: `flex flex-col ${isMine ? "items-end" : "items-start"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: `w-[266px] sm:w-[292px] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.08)] ${isPrivacyChat ? isMine ? "bg-[#1F2C3D] text-slate-100 rounded-br-md border border-sky-500/20" : "bg-[#242B38] text-slate-100 rounded-bl-md border border-slate-700/80" : isMine ? "bg-[#DCEBFF] text-slate-900 rounded-br-md" : "bg-white text-slate-900 rounded-bl-md border border-slate-200/70"}`,
									children: [
										(firstMsg.forwarded || isGroup && !isMine && firstMsg.senderName || firstMsg.replyTo) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "px-2.5 pt-2 pb-1.5 space-y-1",
											children: [
												firstMsg.forwarded && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: `flex items-center gap-1 text-[11px] font-medium ${isPrivacyChat ? "text-slate-300" : "text-slate-500"}`,
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Forward, { className: `w-3 h-3 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.forwardedLabel })]
												}),
												isGroup && !isMine && firstMsg.senderName && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: `text-[11px] font-bold truncate ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`,
													children: firstMsg.senderName
												}),
												firstMsg.replyTo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													onClick: () => scrollToMessageById(firstMsg.replyTo.id),
													className: `w-full text-start rounded-lg border-s-3 px-2 py-1 text-xs flex items-center justify-between gap-2 ${isPrivacyChat ? "bg-[#181D27]/85 border-sky-400" : isMine ? "bg-white/65 border-[#167BE0]" : "bg-slate-100/80 border-[#167BE0]"}`,
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "min-w-0 flex-1",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: `font-semibold text-[11px] truncate ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`,
															children: firstMsg.replyTo.senderName
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
															className: `text-[11.5px] truncate flex items-center gap-1 ${isPrivacyChat ? "text-slate-200" : "text-slate-700"}`,
															children: [
																firstMsg.replyTo.type === "image" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image$1, { className: "w-3 h-3 shrink-0 opacity-75" }),
																firstMsg.replyTo.type === "video" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Video, { className: "w-3 h-3 shrink-0 opacity-75" }),
																/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "truncate",
																	children: firstMsg.replyTo.text
																})
															]
														})]
													}), albumReplyThumb ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
														src: albumReplyThumb,
														alt: t.chatRoom.photoLabel,
														className: "w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-200"
													}) : firstMsg.replyTo.type === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "w-10 h-10 rounded-lg bg-slate-900/80 text-white flex items-center justify-center shrink-0",
														children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-4 h-4 fill-current" })
													}) : null]
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "relative p-1",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "grid grid-cols-2 gap-1 rounded-xl overflow-hidden",
													children: visibleTiles.map((tileMsg, tileIdx) => {
														const tileSrc = getMediaDataUrl(tileMsg);
														const isTileLoading = Boolean(downloadingMediaIds[tileMsg.id]);
														const isLastWithMore = tileIdx === 3 && extraCount > 0;
														const spanTwo = visibleTiles.length === 3 && tileIdx === 0;
														const tileHeightClass = visibleTiles.length === 2 ? "h-[168px]" : spanTwo ? "col-span-2 h-[148px]" : "h-[126px]";
														return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
															type: "button",
															onClick: () => void openAlbumLightbox(albumMsgs, tileIdx),
															className: `relative w-full ${tileHeightClass} overflow-hidden bg-slate-900/15 group focus:outline-none`,
															children: [tileSrc ? tileMsg.type === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
																src: tileSrc,
																muted: true,
																playsInline: true,
																preload: "metadata",
																className: "w-full h-full object-cover"
															}), !isLastWithMore && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																className: "absolute inset-0 flex items-center justify-center bg-black/20",
																children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center",
																	children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-4 h-4 fill-current ms-0.5" })
																})
															})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
																src: tileSrc,
																alt: tileMsg.fileName || t.chatRoom.photoLabel,
																className: "w-full h-full object-cover group-active:scale-[0.98] transition-transform"
															}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																className: "w-full h-full flex flex-col items-center justify-center gap-1 bg-slate-800/75 text-white text-[11px]",
																children: isTileLoading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-5 h-5 animate-spin" }) : tileMsg.type === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Video, { className: "w-5 h-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image$1, { className: "w-5 h-5" })
															}), isLastWithMore && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
																className: "absolute inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center text-white text-xl font-bold tracking-tight",
																children: ["+", extraCount]
															})]
														}, tileMsg.id);
													})
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "pointer-events-none absolute top-2.5 start-2.5 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-xs text-white text-[10.5px] font-semibold inline-flex items-center gap-1 tabular-nums",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Images, { className: "w-3 h-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: albumMsgs.length })]
												}),
												!albumCaption && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "pointer-events-none absolute bottom-2.5 end-2.5 px-2 py-0.5 rounded-full bg-black/55 text-white text-[10.5px] flex items-center gap-1 tabular-nums",
													dir: "ltr",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: formatTime(lastMsg.createdAt, locale) }), isMine && (lastMsg.pendingSync ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-3 h-3 text-white/80" }) : lastMsg.status === "seen" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: "w-3.5 h-3.5 text-sky-300" }) : lastMsg.status === "delivered" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: "w-3.5 h-3.5 text-white/85" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5 text-white/85" }))]
												})
											]
										}),
										albumCaption && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "px-3 pt-1 pb-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: `text-[14px] leading-relaxed whitespace-pre-wrap break-words ${isPrivacyChat ? "text-slate-100" : "text-slate-900"}`,
												children: albumCaption
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center justify-end gap-1 mt-1 text-[11px] tabular-nums opacity-75",
												dir: "ltr",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: formatTime(lastMsg.createdAt, locale) }), isMine && (lastMsg.pendingSync ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-3 h-3" }) : lastMsg.status === "seen" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: `w-3.5 h-3.5 ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}` }) : lastMsg.status === "delivered" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5" }))]
											})]
										})
									]
								}), renderMessageReactions(firstMsg, isMine)]
							})]
						}, `album_${entry.id}`);
					}
					const msg = entry.msg;
					const isMine = msg.senderId === currentUser.id;
					const isSearchHighlighted = searchOpen && searchQuery.trim() && searchMatches[searchMatchIdx] === msg.id;
					if (msg.type === "missed_call") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						ref: (el) => {
							messageNodeRefs.current[msg.id] = el;
						},
						className: "flex justify-center my-2",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: `inline-flex items-center gap-2.5 px-4 py-2 rounded-full border shadow-[0_2px_10px_rgba(15,23,42,0.06)] ${isPrivacyChat ? "bg-[#242B38] border-slate-700/80 text-slate-100" : "bg-white/95 border-slate-200/80 text-slate-800"}`,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${isPrivacyChat ? "bg-rose-950/60 border-rose-700/60 text-rose-400" : "bg-rose-50 border-rose-200 text-rose-500"}`,
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PhoneMissed, { className: "w-3.5 h-3.5" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `text-[13px] font-medium whitespace-nowrap ${isPrivacyChat ? "text-slate-100" : "text-slate-800"}`,
									children: msg.callType === "video" ? t.chatRoom.missedVideoCall : t.chatRoom.missedAudioCall
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `text-[12px] tabular-nums whitespace-nowrap ps-1 ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`,
									children: formatMissedCallTimestamp(msg.createdAt, locale)
								})
							]
						})
					}, msg.id);
					const currentSwipeDx = swipeState?.id === msg.id ? swipeState.dx : 0;
					if (msg.type === "voice") {
						const voiceTr = voiceTranslations[msg.id];
						const isVoicePlaying = playingAudioId === `voice_${msg.id}`;
						const isTranslatedPlaying = playingAudioId === `voice_tr_${msg.id}`;
						const hasReadyTranslatedAudio = Boolean((voiceTr?.result?.translatedAudioBase64 || voiceTr?.result?.translatedText) && voiceTr.targetLanguage === translateTarget && voiceTr.voiceGender === voiceGender);
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							ref: (el) => {
								messageNodeRefs.current[msg.id] = el;
							},
							onPointerDown: (e) => handleRowPointerDown(e, msg),
							onPointerMove: handleRowPointerMove,
							onPointerUp: handleRowPointerUp,
							onPointerCancel: handleRowPointerUp,
							onContextMenu: (e) => {
								e.preventDefault();
								setContextMenuMsg(msg);
							},
							style: { touchAction: "pan-y" },
							className: "relative select-none",
							children: [currentSwipeDx > 8 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "absolute start-0 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#167BE0] text-white flex items-center justify-center shadow-sm pointer-events-none",
								style: { opacity: Math.min(1, currentSwipeDx / 44) },
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CornerUpLeft, { className: "w-4 h-4" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								style: {
									transform: currentSwipeDx > 0 ? `translateX(${currentSwipeDx}px)` : void 0,
									transition: currentSwipeDx > 0 ? "none" : "transform 160ms ease-out"
								},
								className: `flex flex-col ${isMine ? "items-end" : "items-start"}`,
								children: [(msg.forwarded || msg.replyTo) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mb-1 flex flex-col gap-1 max-w-[82%] sm:max-w-[68%]",
									children: [msg.forwarded && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: `inline-flex items-center gap-1 text-[10.5px] font-medium border rounded-full px-2 py-0.5 shadow-2xs self-start ${isPrivacyChat ? "text-slate-200 bg-[#242B38] border-slate-700" : "text-slate-700 bg-white/90 border-slate-200/70"}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Forward, { className: `w-3 h-3 ${isPrivacyChat ? "text-sky-400" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.forwardedLabel })]
									}), msg.replyTo && (() => {
										const voiceReplyThumb = resolveReplyThumb(msg.replyTo);
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => scrollToMessageById(msg.replyTo.id),
											className: `text-start rounded-xl border-s-3 px-2.5 py-1 text-[11px] shadow-xs flex items-center justify-between gap-2 ${isPrivacyChat ? "bg-[#242B38] border-sky-400 text-slate-200" : "bg-white/90 border-[#167BE0] text-slate-700"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "min-w-0 flex-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: `font-semibold block truncate ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`,
													children: msg.replyTo.senderName
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "truncate flex items-center gap-1 max-w-[180px]",
													children: [
														msg.replyTo.type === "image" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image$1, { className: "w-3 h-3 shrink-0 opacity-75" }),
														msg.replyTo.type === "video" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Video, { className: "w-3 h-3 shrink-0 opacity-75" }),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "truncate",
															children: msg.replyTo.text
														})
													]
												})]
											}), voiceReplyThumb ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
												src: voiceReplyThumb,
												alt: t.chatRoom.photoLabel,
												className: "w-9 h-9 rounded-lg object-cover shrink-0 bg-slate-200"
											}) : msg.replyTo.type === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "w-9 h-9 rounded-lg bg-slate-900/80 text-white flex items-center justify-center shrink-0",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-3.5 h-3.5 fill-current" })
											}) : null]
										});
									})()]
								}), msg.mediaExpired || expiredMediaIds[msg.id] ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: `max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 flex items-center gap-2 border ${isPrivacyChat ? "bg-[#242B38] border-slate-700 text-slate-300" : isMine ? "bg-[#DCEBFF]/70 border-[#C4DEFF] text-slate-600" : "bg-slate-100/90 border-slate-200 text-slate-600"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-4 h-4 text-slate-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-xs font-medium",
										children: t.chatRoom.mediaExpired
									})]
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: `max-w-[85%] sm:max-w-[70%] rounded-full px-3 py-2 flex items-center gap-2.5 shadow-[0_1px_4px_rgba(15,23,42,0.06)] transition-all ${isPrivacyChat ? isMine ? "bg-[#1E3A5F] text-slate-100 border border-[#2B4E7C]" : "bg-[#242B38] text-slate-100 border border-slate-700/80" : isMine ? "bg-[#DCEBFF] text-slate-900 border border-[#C4DEFF]" : "bg-white text-slate-900 border border-slate-200/80"} ${isSearchHighlighted ? "ring-2 ring-amber-400" : ""}`,
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => {
													const playable = msg.audioBase64 || msg.audioUrl;
													if (playable) playBase64Audio(`voice_${msg.id}`, playable, msg.audioMimeType || "audio/webm");
												},
												"aria-label": t.chatRoom.voiceMessage,
												className: "w-9 h-9 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white flex items-center justify-center shrink-0 transition-colors",
												children: isVoicePlaying ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, { className: "w-4 h-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-4 h-4 ms-0.5" })
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "flex items-center gap-[3px] h-6 px-1",
												children: WAVE_BARS.map((h, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													style: { height: `${h}%` },
													className: `w-[3px] rounded-full transition-colors ${isVoicePlaying ? isPrivacyChat ? "bg-sky-300 animate-pulse" : "bg-[#167BE0] animate-pulse" : isPrivacyChat ? "bg-sky-300/65" : isMine ? "bg-[#167BE0]/55" : "bg-[#167BE0]/50"}`
												}, idx))
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: `flex items-center gap-1.5 text-[11px] tabular-nums shrink-0 pe-1 ${isPrivacyChat ? "text-slate-300" : "text-slate-600"}`,
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "font-semibold",
														children: formatDuration(msg.durationSec || 1)
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "text-slate-400",
														children: "·"
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: formatTime(msg.createdAt, locale) }),
													isMine && (msg.pendingSync ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: `w-3 h-3 ${isPrivacyChat ? "text-sky-300/80" : "text-[#167BE0]/70"}` }) : msg.status === "seen" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: `w-3.5 h-3.5 ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}` }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: `w-3.5 h-3.5 ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}` }))
												]
											})
										]
									}),
									renderMessageReactions(msg, isMine),
									outboundTranslateEnabled && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: `mt-1.5 flex flex-col ${isMine ? "items-end" : "items-start"} max-w-[82%] sm:max-w-[68%]`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											disabled: Boolean(voiceTr?.loading),
											onClick: () => handleTranslateVoice(msg),
											className: `rounded-full border shadow-xs px-3 py-1 text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-70 ${isTranslatedPlaying ? "bg-[#167BE0] border-[#167BE0] text-white" : isPrivacyChat ? "bg-[#242B38] border-slate-700 text-sky-300 hover:bg-[#2C3444]" : "bg-white/95 border-slate-200/80 text-[#167BE0] hover:bg-blue-50"}`,
											children: voiceTr?.loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3 h-3 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.translatingVoice })] }) : isTranslatedPlaying ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, { className: "w-3 h-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.playTranslatedVoice })] }) : hasReadyTranslatedAudio ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Volume2, { className: "w-3 h-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.playTranslatedVoice })] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Languages, { className: "w-3 h-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.translateVoice })] })
										}), voiceTr?.error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: `mt-1 px-2 py-0.5 rounded-lg text-[11px] shadow-2xs ${isPrivacyChat ? "bg-[#242B38] text-rose-300" : "bg-white/90 text-rose-600"}`,
											children: voiceTr.error
										})]
									})
								] })]
							})]
						}, msg.id);
					}
					const textTr = textTranslations[msg.id];
					const bubbleColors = isPrivacyChat ? isMine ? "bg-[#1E3A5F] text-slate-100 border border-[#2B4E7C] rounded-[12px] rounded-ee-[4px]" : "bg-[#242B38] text-slate-100 border border-slate-700/80 shadow-[0_1px_2px_rgba(0,0,0,0.2)] rounded-[12px] rounded-es-[4px]" : isMine ? "bg-[#DCEBFF] text-slate-900 border border-[#C4DEFF] rounded-[12px] rounded-ee-[4px]" : "bg-white text-slate-900 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] rounded-[12px] rounded-es-[4px]";
					const isViewOnceMsg = (msg.type === "image" || msg.type === "video") && Boolean(msg.viewOnce);
					const isViewOnceConsumed = Boolean(msg.viewOnceViewed || consumedViewOnceIds[msg.id] || msg.mediaExpired || expiredMediaIds[msg.id]);
					const resolvedMediaSrc = isViewOnceMsg ? "" : getMediaDataUrl(msg);
					const isMediaExpired = Boolean(msg.mediaExpired || expiredMediaIds[msg.id]);
					const isDownloadingMedia = Boolean(downloadingMediaIds[msg.id]);
					const hasHeaderMetaInBubble = Boolean(msg.forwarded || msg.replyTo || isGroup && !isMine && msg.senderName);
					const isBorderlessMediaOnly = (msg.type === "image" || msg.type === "video") && !isViewOnceMsg && !isMediaExpired && Boolean(resolvedMediaSrc) && !msg.text && !hasHeaderMetaInBubble;
					const hasFullBleedMediaWithCaption = (msg.type === "image" || msg.type === "video") && !isViewOnceMsg && !isMediaExpired && Boolean(resolvedMediaSrc) && Boolean(msg.text) && !hasHeaderMetaInBubble;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						ref: (el) => {
							messageNodeRefs.current[msg.id] = el;
						},
						onPointerDown: (e) => handleRowPointerDown(e, msg),
						onPointerMove: handleRowPointerMove,
						onPointerUp: handleRowPointerUp,
						onPointerCancel: handleRowPointerUp,
						onContextMenu: (e) => {
							e.preventDefault();
							setContextMenuMsg(msg);
						},
						style: { touchAction: "pan-y" },
						className: "relative select-none",
						children: [currentSwipeDx > 8 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "absolute start-0 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#167BE0] text-white flex items-center justify-center shadow-sm pointer-events-none",
							style: { opacity: Math.min(1, currentSwipeDx / 44) },
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CornerUpLeft, { className: "w-4 h-4" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							style: {
								transform: currentSwipeDx > 0 ? `translateX(${currentSwipeDx}px)` : void 0,
								transition: currentSwipeDx > 0 ? "none" : "transform 160ms ease-out"
							},
							className: `flex flex-col ${isMine ? "items-end" : "items-start"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `max-w-[85%] sm:max-w-[72%] ${isBorderlessMediaOnly ? "p-0 bg-transparent border-0 rounded-[14px] overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.12)]" : hasFullBleedMediaWithCaption ? `p-0 overflow-hidden ${bubbleColors}` : `px-3.5 py-2.5 ${bubbleColors}`} ${isSearchHighlighted ? "ring-2 ring-amber-400" : ""}`,
								children: [
									msg.forwarded && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: `flex items-center gap-1 text-[10.5px] font-medium mb-1 ${isPrivacyChat ? "text-slate-300" : "text-slate-500"}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Forward, { className: "w-3 h-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.forwardedLabel })]
									}),
									isGroup && !isMine && msg.senderName && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: `text-[11px] font-semibold mb-0.5 ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`,
										children: msg.senderName
									}),
									msg.replyTo && (() => {
										const bubbleReplyThumb = resolveReplyThumb(msg.replyTo);
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => scrollToMessageById(msg.replyTo.id),
											className: `w-full text-start mb-1.5 rounded-lg border-s-3 px-2.5 py-1.5 text-xs flex items-center justify-between gap-2 ${isPrivacyChat ? "bg-[#181D27]/85 border-sky-400" : isMine ? "bg-white/65 border-[#167BE0]" : "bg-slate-100/80 border-[#167BE0]"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "min-w-0 flex-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: `font-semibold text-[11px] truncate ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`,
													children: msg.replyTo.senderName
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: `text-[11.5px] truncate flex items-center gap-1 ${isPrivacyChat ? "text-slate-200" : "text-slate-700"}`,
													children: [
														msg.replyTo.type === "image" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image$1, { className: "w-3 h-3 shrink-0 opacity-75" }),
														msg.replyTo.type === "video" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Video, { className: "w-3 h-3 shrink-0 opacity-75" }),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "truncate",
															children: msg.replyTo.text
														})
													]
												})]
											}), bubbleReplyThumb ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
												src: bubbleReplyThumb,
												alt: t.chatRoom.photoLabel,
												className: "w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-200"
											}) : msg.replyTo.type === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "w-10 h-10 rounded-lg bg-slate-900/80 text-white flex items-center justify-center shrink-0",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-4 h-4 fill-current" })
											}) : null]
										});
									})(),
									(msg.type === "image" || msg.type === "video") && isViewOnceMsg ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: isMine || isViewOnceConsumed || isDownloadingMedia,
										onClick: () => handleOpenViewOnceMessage(msg),
										className: `flex items-center gap-2.5 min-w-[160px] text-start ${isMine || isViewOnceConsumed ? "cursor-default opacity-80" : "cursor-pointer"}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: `w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isViewOnceConsumed ? isPrivacyChat ? "bg-slate-700/70 text-slate-400" : "bg-slate-200/80 text-slate-500" : isPrivacyChat ? "bg-sky-500/20 text-sky-300" : "bg-[#167BE0]/15 text-[#167BE0]"}`,
											children: isDownloadingMedia ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewOnceIcon, {
												className: "w-5 h-5",
												viewed: isViewOnceConsumed
											})
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "flex-1 min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `block text-[13.5px] font-semibold truncate ${isPrivacyChat ? "text-slate-100" : "text-slate-900"}`,
												children: isViewOnceConsumed ? t.chatRoom.viewOnceOpened : msg.type === "video" ? t.chatRoom.viewOnceVideo : t.chatRoom.viewOncePhoto
											}), !isViewOnceConsumed && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `block text-[10.5px] truncate ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`,
												children: t.chatRoom.viewOnce
											})]
										})]
									}) : (msg.type === "image" || msg.type === "video") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: hasFullBleedMediaWithCaption ? "" : "space-y-1.5",
										children: [isMediaExpired ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: `min-w-[210px] rounded-[9px] border px-3 py-3 text-center space-y-1 ${isPrivacyChat ? "bg-[#1B212C] border-slate-700/80" : "bg-slate-100/90 border-slate-200"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-5 h-5 text-slate-400 mx-auto" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: `text-xs font-medium ${isPrivacyChat ? "text-slate-300" : "text-slate-600"}`,
												children: t.chatRoom.mediaExpired
											})]
										}) : !resolvedMediaSrc ? isDownloadingMedia || isMine || hasDownloadedMediaOnDevice(msg.id) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: `min-w-[215px] w-full rounded-[9px] border p-3 flex items-center gap-3 ${isPrivacyChat ? "bg-[#1B212C] border-slate-700/80" : "bg-white/85 border-slate-200/80"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "w-11 h-11 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0 shadow-xs",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-5 h-5 animate-spin" })
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex-1 min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: `text-xs font-bold truncate ${isPrivacyChat ? "text-slate-100" : "text-slate-900"}`,
													children: t.chatRoom.downloadingMedia
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: `text-[11px] truncate mt-0.5 ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`,
													children: [msg.type === "video" ? t.chatRoom.viewOnceVideo : t.chatRoom.viewOncePhoto, msg.fileSize ? ` · ${formatBytes(msg.fileSize)}` : ""]
												})]
											})]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: isDownloadingMedia,
											onClick: () => ensureMediaDataUrl(msg).catch((err) => setComposerError(err instanceof Error ? err.message : t.errors.generic)),
											className: `min-w-[215px] w-full rounded-[9px] border p-3 flex items-center gap-3 text-start transition-colors ${isPrivacyChat ? "bg-[#1B212C] hover:bg-[#232A38] border-slate-700/80" : "bg-white/85 hover:bg-white border-slate-200/80"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "w-11 h-11 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0 shadow-xs",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-5 h-5" })
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex-1 min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-center gap-1.5",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: `text-xs font-bold truncate ${isPrivacyChat ? "text-slate-100" : "text-slate-900"}`,
														children: t.chatRoom.tapToDownload
													}), msg.mediaQuality === "hd" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "px-1.5 py-0.5 rounded bg-blue-50 text-[#167BE0] text-[10px] font-bold uppercase shrink-0",
														children: t.chatRoom.qualityHd
													})]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: `text-[11px] truncate mt-0.5 ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`,
													children: [msg.type === "video" ? t.chatRoom.viewOnceVideo : t.chatRoom.viewOncePhoto, msg.fileSize ? ` · ${formatBytes(msg.fileSize)}` : ""]
												})]
											})]
										}) : msg.type === "image" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => {
												setLightboxMenuOpen(false);
												setLightboxMedia({
													msg,
													src: resolvedMediaSrc,
													kind: "image"
												});
											},
											className: `relative block overflow-hidden bg-slate-100 ${isBorderlessMediaOnly ? "rounded-[14px]" : hasFullBleedMediaWithCaption ? "w-full" : "rounded-[9px]"}`,
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
													src: resolvedMediaSrc,
													alt: msg.fileName || t.chatRoom.photoLabel,
													loading: lowDataMode ? "lazy" : "eager",
													className: "max-h-72 w-auto max-w-full object-cover block"
												}),
												msg.mediaQuality === "hd" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "absolute top-2 start-2 px-1.5 py-0.5 rounded bg-black/50 text-white text-[9.5px] font-bold uppercase",
													children: t.chatRoom.qualityHd
												}),
												isBorderlessMediaOnly && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													dir: "ltr",
													className: "ltr-isolate absolute bottom-1.5 right-2 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-[2px] text-white text-[10.5px] font-medium flex items-center gap-1 tabular-nums",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: formatTime(msg.createdAt, locale) }), isMine && (msg.pendingSync ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-3 h-3 text-white/80" }) : msg.status === "seen" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: "w-3.5 h-3.5 text-sky-300" }) : msg.status === "delivered" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: "w-3.5 h-3.5 text-white/90" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5 text-white/90" }))]
												})
											]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => {
												setLightboxMenuOpen(false);
												setLightboxMedia({
													msg,
													src: resolvedMediaSrc,
													kind: "video"
												});
											},
											className: `relative block w-full overflow-hidden bg-black group ${isBorderlessMediaOnly ? "rounded-[14px]" : hasFullBleedMediaWithCaption ? "w-full" : "rounded-[9px]"}`,
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
													playsInline: true,
													muted: true,
													preload: "metadata",
													className: "max-h-72 w-full object-cover opacity-90 block",
													src: resolvedMediaSrc
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "absolute inset-0 flex items-center justify-center",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "w-12 h-12 rounded-full bg-black/60 text-white flex items-center justify-center group-hover:scale-105 transition-transform",
														children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-5 h-5 ms-0.5 fill-current" })
													})
												}),
												msg.mediaQuality === "hd" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "absolute top-2 start-2 px-1.5 py-0.5 rounded bg-black/55 text-white text-[9.5px] font-bold uppercase",
													children: t.chatRoom.qualityHd
												}),
												isBorderlessMediaOnly && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													dir: "ltr",
													className: "ltr-isolate absolute bottom-1.5 right-2 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-[2px] text-white text-[10.5px] font-medium flex items-center gap-1 tabular-nums",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: formatTime(msg.createdAt, locale) }), isMine && (msg.pendingSync ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-3 h-3 text-white/80" }) : msg.status === "seen" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: "w-3.5 h-3.5 text-sky-300" }) : msg.status === "delivered" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: "w-3.5 h-3.5 text-white/90" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5 text-white/90" }))]
												})
											]
										}), msg.text && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: `${fontClass} leading-relaxed whitespace-pre-wrap break-words ${hasFullBleedMediaWithCaption ? "px-3.5 pt-2" : ""}`,
											children: msg.text
										})]
									}),
									msg.type === "file" && msg.mediaBase64 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-3 min-w-[200px]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: `w-10 h-10 rounded-[10px] border flex items-center justify-center shrink-0 ${isPrivacyChat ? "bg-[#1B212C] border-slate-700 text-sky-300" : "bg-white/80 border-slate-200/80 text-[#167BE0]"}`,
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FileText, { className: "w-5 h-5" })
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex-1 min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: `text-sm font-semibold truncate ${isPrivacyChat ? "text-slate-100" : "text-slate-900"}`,
													children: msg.fileName || t.chatRoom.documentLabel
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: `text-[11px] ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`,
													children: formatBytes(msg.fileSize)
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
												href: `data:${msg.mediaMimeType || "application/octet-stream"};base64,${msg.mediaBase64}`,
												download: msg.fileName || "sur_file",
												className: "w-8 h-8 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0 hover:bg-[#1268C4]",
												"aria-label": t.chatRoom.downloadFile,
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-4 h-4" })
											})
										]
									}),
									msg.type === "location" && msg.location && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-2 min-w-[200px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: `w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${isPrivacyChat ? "bg-rose-950/60 text-rose-400" : "bg-rose-50 text-rose-600"}`,
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MapPin, { className: "w-5 h-5" })
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: `text-sm font-semibold ${isPrivacyChat ? "text-slate-100" : "text-slate-900"}`,
													children: msg.location.label || t.chatRoom.sharedLocationLabel
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: `text-[11px] tabular-nums ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`,
													children: [
														msg.location.lat.toFixed(4),
														", ",
														msg.location.lng.toFixed(4)
													]
												})]
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
											href: `https://maps.google.com/?q=${msg.location.lat},${msg.location.lng}`,
											target: "_blank",
											rel: "noopener noreferrer",
											className: `inline-flex items-center gap-1.5 text-xs font-semibold hover:underline ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ExternalLink, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.openMap })]
										})]
									}),
									msg.type === "contact" && msg.sharedContact && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-3 min-w-[200px]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
												name: msg.sharedContact.name,
												size: "sm"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex-1 min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: `text-sm font-semibold truncate ${isPrivacyChat ? "text-slate-100" : "text-slate-900"}`,
													children: msg.sharedContact.name
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: `text-xs tabular-nums ${isPrivacyChat ? "text-slate-300" : "text-slate-600"}`,
													dir: "ltr",
													children: msg.sharedContact.phone
												})]
											}),
											msg.sharedContact.id && msg.sharedContact.id !== currentUser.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => onOpenPeerChat(msg.sharedContact.id),
												className: "px-2.5 py-1 rounded-lg bg-[#167BE0] text-white text-[11px] font-semibold shrink-0",
												children: t.searchTab.addAndChat
											})
										]
									}),
									msg.type === "text" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: `${fontClass} leading-relaxed whitespace-pre-wrap break-words`,
											children: msg.text
										}), outboundTranslateEnabled && textTr?.visible && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: `pt-2 border-t text-sm space-y-1.5 ${isPrivacyChat ? "border-slate-600/60 text-slate-200" : isMine ? "border-[#B3D1FA] text-slate-800" : "border-slate-100 text-slate-700"}`,
											children: textTr.loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: `inline-flex items-center gap-1.5 text-xs ${isPrivacyChat ? "text-slate-300" : "text-slate-500"}`,
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: `w-3.5 h-3.5 animate-spin ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.translating })]
											}) : textTr.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: `text-xs ${isPrivacyChat ? "text-rose-300" : "text-rose-600"}`,
												children: textTr.error
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: `text-[11px] ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}`,
												children: [
													t.chatRoom.translatedFrom,
													": ",
													textTr.detectedLanguage
												]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: `font-medium leading-relaxed ${isPrivacyChat ? "text-white" : "text-slate-900"}`,
												children: textTr.translatedText
											})] })
										})]
									}),
									!isBorderlessMediaOnly && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: `flex items-center justify-between gap-3 mt-1.5 text-[11px] ${isPrivacyChat ? "text-slate-300" : "text-slate-500"} ${hasFullBleedMediaWithCaption ? "px-3.5 pb-2.5" : ""}`,
										children: [outboundTranslateEnabled && msg.type === "text" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => handleTranslateText(msg),
											className: `inline-flex items-center gap-1 font-medium transition-colors ${isPrivacyChat ? "text-sky-300 hover:text-sky-200" : "text-[#167BE0] hover:text-[#1268C4]"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Languages, { className: "w-3 h-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: textTr?.visible ? t.chatRoom.hideTranslation : t.chatRoom.translate })]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-1 tabular-nums shrink-0 ms-auto",
											dir: "ltr",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: formatTime(msg.createdAt, locale) }), isMine && (msg.pendingSync ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, {
												className: `w-3 h-3 ${isPrivacyChat ? "text-sky-300/80" : "text-[#167BE0]/70"}`,
												"aria-label": t.chatRoom.queued2g
											}) : msg.status === "seen" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: `w-3.5 h-3.5 ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}` }) : msg.status === "delivered" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: `w-3.5 h-3.5 ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}` }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: `w-3.5 h-3.5 ${isPrivacyChat ? "text-slate-400" : "text-slate-500"}` }))]
										})]
									})
								]
							}), renderMessageReactions(msg, isMine)]
						})]
					}, msg.id);
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { ref: messagesEndRef })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative z-20 shrink-0 pb-safe",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						ref: galleryInputRef,
						type: "file",
						accept: "image/*,video/*",
						multiple: true,
						className: "hidden",
						onChange: (e) => {
							const files = e.target.files ? Array.from(e.target.files) : [];
							if (files.length > 0) sendPickedFiles(files);
							e.target.value = "";
						}
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						ref: addMoreGalleryInputRef,
						type: "file",
						accept: "image/*,video/*",
						multiple: true,
						className: "hidden",
						onChange: (e) => {
							const files = e.target.files ? Array.from(e.target.files) : [];
							if (files.length > 0) openPendingMediaPicker(files, void 0, true);
							e.target.value = "";
						}
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						ref: docInputRef,
						type: "file",
						accept: "*/*",
						className: "hidden",
						onChange: (e) => {
							const f = e.target.files?.[0];
							if (f) sendPickedFiles([f], "file");
							e.target.value = "";
						}
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						ref: audioInputRef,
						type: "file",
						accept: "audio/*",
						className: "hidden",
						onChange: (e) => {
							const f = e.target.files?.[0];
							if (f) sendPickedFiles([f], "voice");
							e.target.value = "";
						}
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						ref: cameraFallbackInputRef,
						type: "file",
						accept: "image/*",
						capture: "environment",
						className: "hidden",
						onChange: (e) => {
							const f = e.target.files?.[0];
							if (f) {
								setCameraModalOpen(false);
								sendPickedFiles([f], "image");
							}
							e.target.value = "";
						}
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "px-3 pt-1.5 pb-3",
						children: [
							actionToast && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "mb-2 flex justify-center",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "px-3 py-1 rounded-full bg-slate-900/85 text-white text-xs font-medium shadow-md",
									children: actionToast
								})
							}),
							(micError || composerError) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: `text-xs mb-1.5 px-2 rounded-lg py-1 inline-block ${isPrivacyChat ? "text-rose-300 bg-[#242B38]" : "text-rose-600 bg-white/90"}`,
								children: micError || composerError
							}),
							replyTo && (() => {
								const composerReplyThumb = resolveReplyThumb(replyTo);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: `mb-2 px-3 py-2 rounded-2xl shadow-sm border flex items-center justify-between gap-2.5 ${isPrivacyChat ? "bg-[#242B38] border-slate-700" : "bg-white border-blue-100"}`,
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: `border-s-3 ps-2.5 min-w-0 flex-1 ${isPrivacyChat ? "border-sky-400" : "border-[#167BE0]"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: `text-[11px] font-bold truncate ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`,
												children: [
													t.chatRoom.replyingTo,
													" · ",
													replyTo.senderName
												]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: `text-xs truncate flex items-center gap-1 ${isPrivacyChat ? "text-slate-300" : "text-slate-600"}`,
												children: [
													replyTo.type === "image" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image$1, { className: "w-3.5 h-3.5 shrink-0 opacity-75" }),
													replyTo.type === "video" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Video, { className: "w-3.5 h-3.5 shrink-0 opacity-75" }),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "truncate",
														children: replyTo.text
													})
												]
											})]
										}),
										composerReplyThumb ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
											src: composerReplyThumb,
											alt: t.chatRoom.photoLabel,
											className: "w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-200"
										}) : replyTo.type === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "w-10 h-10 rounded-lg bg-slate-900/80 text-white flex items-center justify-center shrink-0",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-4 h-4 fill-current" })
										}) : null,
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setReplyTo(null),
											"aria-label": t.chatRoom.cancelReplyAria,
											className: `w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isPrivacyChat ? "hover:bg-slate-700 text-slate-300" : "hover:bg-slate-100 text-slate-400"}`,
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
										})
									]
								});
							})(),
							sendMenuOpen && outboundTranslateEnabled && !recording && !pendingVoice && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `mb-2.5 p-2.5 rounded-2xl shadow-lg border space-y-1.5 ${isPrivacyChat ? "bg-[#242B38] border-slate-700" : "bg-white border-blue-100"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between px-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `text-xs font-semibold ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`,
										children: t.chatRoom.translate
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setSendMenuOpen(false),
										"aria-label": t.profilePage.sections.closeLabel,
										className: `p-0.5 ${isPrivacyChat ? "text-slate-400 hover:text-slate-200" : "text-slate-400 hover:text-slate-600"}`,
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "grid grid-cols-3 gap-1.5",
									children: sendLanguageOptions.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										disabled: translatingSend,
										onMouseDown: (e) => e.preventDefault(),
										onPointerDown: (e) => e.preventDefault(),
										onClick: () => handleTranslateAndSendText(opt.code),
										className: `min-h-[36px] px-2 py-1 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 ${isPrivacyChat ? "bg-[#1B212C] hover:bg-[#167BE0] hover:text-white border-slate-700 text-slate-100" : "bg-slate-50 hover:bg-[#167BE0] hover:text-white border-slate-200 text-slate-800"}`,
										children: opt.label
									}, opt.code))
								})]
							}),
							translatingSend && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `mb-2 px-3 py-1.5 rounded-full shadow-sm text-xs font-medium inline-flex items-center gap-2 ${isPrivacyChat ? "bg-[#242B38] text-sky-300" : "bg-white text-[#167BE0]"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.translatingBeforeSend })]
							}),
							pendingVoice ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: `flex-1 min-w-0 min-h-[48px] rounded-full shadow-[0_6px_24px_rgba(15,23,42,0.10)] border px-2 py-1.5 flex items-center gap-2.5 ${isPrivacyChat ? "bg-[#242B38] border-slate-700/80" : "bg-white border-slate-200/70"}`,
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => playBase64Audio("draft_voice_preview", pendingVoice.base64, pendingVoice.mimeType),
												className: "w-9 h-9 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white flex items-center justify-center shrink-0 transition-colors",
												"aria-label": t.chatRoom.voiceMessage,
												children: playingAudioId === "draft_voice_preview" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, { className: "w-4 h-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-4 h-4 ms-0.5" })
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex-1 min-w-0 flex flex-col justify-center",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "flex items-center gap-[2.5px] h-4",
													children: WAVE_BARS.slice(0, 14).map((h, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														style: { height: `${Math.max(25, Math.round(h * .85))}%` },
														className: `w-[2.5px] rounded-full transition-colors ${playingAudioId === "draft_voice_preview" ? isPrivacyChat ? "bg-sky-300 animate-pulse" : "bg-[#167BE0] animate-pulse" : isPrivacyChat ? "bg-sky-300/65" : "bg-[#167BE0]/55"}`
													}, idx))
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: `text-[11px] tabular-nums leading-tight truncate mt-0.5 ${isPrivacyChat ? "text-slate-300" : "text-slate-500"}`,
													children: [
														t.chatRoom.voiceMessage,
														" · ",
														formatDuration(pendingVoice.durationSec)
													]
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => {
													stopAudioPlayback();
													setPendingVoice(null);
												},
												"aria-label": t.chatRoom.cancelVoice,
												className: `w-9 h-9 flex items-center justify-center rounded-full shrink-0 transition-colors ${isPrivacyChat ? "text-slate-300 hover:bg-slate-700/60 hover:text-rose-400" : "text-slate-500 hover:bg-slate-100 hover:text-rose-600"}`,
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-4 h-4" })
											})
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										disabled: translatingSend || sending,
										onClick: () => dispatchVoiceMessage(pendingVoice.base64, pendingVoice.mimeType, pendingVoice.durationSec, pendingVoice.transcript || ""),
										"aria-label": t.chatRoom.send,
										className: "w-12 h-12 rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(11,132,232,0.28)] transition-all disabled:opacity-50",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "w-5 h-5 rtl:rotate-180" })
									})]
								}), outboundTranslateEnabled && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: `rounded-2xl shadow-lg border p-2.5 space-y-2 ${isPrivacyChat ? "bg-[#242B38] border-slate-700/80" : "bg-white border-slate-200/80"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: `px-0.5 text-xs font-semibold ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`,
										children: t.chatRoom.chooseVoiceLanguage
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "grid grid-cols-3 gap-1.5",
										children: SUPPORTED_LANGUAGES.map((code) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											disabled: translatingSend || sending,
											onClick: () => handleTranslateAndSendVoice(code),
											className: `min-h-[34px] px-2 py-1 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 truncate ${isPrivacyChat ? "bg-[#1B212C] hover:bg-[#167BE0] hover:text-white border-slate-700 text-slate-100" : "bg-slate-50 hover:bg-[#167BE0] hover:text-white border-slate-200 text-slate-800"}`,
											children: sendLabelMap[code]
										}, code))
									})]
								})]
							}) : recording ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `rounded-full shadow-[0_6px_24px_rgba(15,23,42,0.12)] border flex items-center justify-between gap-3 h-12 px-2 ${isPrivacyChat ? "bg-[#242B38] border-slate-700/80" : "bg-white border-slate-200/70"}`,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: cancelRecording,
										"aria-label": t.profilePage.sections.cancelLabel,
										className: `w-9 h-9 flex items-center justify-center rounded-full ${isPrivacyChat ? "text-slate-300 hover:bg-slate-700/60" : "text-slate-500 hover:bg-slate-100"}`,
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: `flex items-center gap-2 text-sm font-medium tabular-nums ${isPrivacyChat ? "text-rose-400" : "text-rose-600"}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											t.chatRoom.recording,
											" · ",
											formatDuration(recordSeconds)
										] })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: stopRecording,
										className: "h-9 px-4 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold flex items-center gap-1.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Square, { className: "w-3 h-3 fill-current" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: outboundTranslateEnabled ? t.chatRoom.nextButton : t.chatRoom.tapToStop })]
									})
								]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
								onSubmit: handleSendText,
								className: "flex items-end gap-2.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: `flex-1 min-w-0 min-h-[48px] rounded-[26px] shadow-[0_6px_24px_rgba(15,23,42,0.10)] border px-2.5 py-1.5 flex items-end gap-1.5 ${isPrivacyChat ? "bg-[#242B38] border-slate-700/80" : "bg-white border-slate-200/70"}`,
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setTrayMode((prev) => prev === "attachments" ? "none" : "attachments"),
											"aria-label": t.chatRoom.attachmentsAria,
											className: `w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${trayMode === "attachments" ? isPrivacyChat ? "bg-sky-500/20 text-sky-300" : "bg-blue-50 text-[#167BE0]" : isPrivacyChat ? "text-slate-300 hover:bg-slate-700/60" : "text-slate-500 hover:bg-slate-100"}`,
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image$1, { className: "w-5 h-5" })
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
											ref: textareaRef,
											rows: 1,
											defaultValue: draft,
											onFocus: () => {
												setComposerFocused(true);
												if (trayMode === "attachments") setTrayMode("none");
											},
											onBlur: () => {
												setComposerFocused(false);
												if (textareaRef.current) syncDraftFromEl(textareaRef.current, { allowEmptyDuringComposition: !isComposingRef.current });
											},
											onInput: (e) => syncDraftFromEl(e.currentTarget),
											onChange: (e) => syncDraftFromEl(e.currentTarget),
											onKeyUp: (e) => {
												if (e.key === "Backspace" || e.key === "Delete") {
													if (!e.currentTarget.value) composingTextRef.current = "";
													syncDraftFromEl(e.currentTarget, { allowEmptyDuringComposition: true });
												} else if (e.currentTarget.value.length > 0) syncDraftFromEl(e.currentTarget);
											},
											onKeyDown: (e) => {
												if (e.key === "Enter" && !e.shiftKey && !isComposingRef.current && typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches) {
													e.preventDefault();
													handleSendText();
												}
											},
											placeholder: t.chatRoom.messagePlaceholder,
											className: `flex-1 min-w-0 min-h-[36px] max-h-[120px] py-1.5 px-1 bg-transparent ${fontClass} leading-5 placeholder:text-slate-400 resize-none overflow-y-auto focus:outline-none ${isPrivacyChat ? "text-slate-100" : "text-slate-900"}`
										}),
										draft.trim().length > 0 && outboundTranslateEnabled && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											disabled: translatingSend,
											onMouseDown: (e) => e.preventDefault(),
											onClick: () => {
												if (textareaRef.current?.value) syncDraftFromEl(textareaRef.current);
												setSendMenuOpen((v) => !v);
											},
											"aria-label": t.chatRoom.translate,
											className: `w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${sendMenuOpen ? "bg-[#167BE0] text-white" : isPrivacyChat ? "bg-sky-500/20 text-sky-300 hover:bg-sky-500/30" : "bg-blue-50 text-[#167BE0] hover:bg-blue-100"}`,
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Languages, { className: "w-4 h-4" })
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setTrayMode((prev) => prev === "emoji" ? "none" : "emoji"),
											"aria-label": t.chatRoom.emojiAria,
											className: `w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${trayMode === "emoji" ? isPrivacyChat ? "bg-sky-500/20 text-sky-300" : "bg-blue-50 text-[#167BE0]" : isPrivacyChat ? "text-slate-300 hover:bg-slate-700/60" : "text-slate-500 hover:bg-slate-100"}`,
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smile, { className: "w-5 h-5" })
										})
									]
								}), draft.trim() ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: translatingSend,
									onMouseDown: (e) => e.preventDefault(),
									onPointerDown: (e) => e.preventDefault(),
									onClick: () => void handleSendText(),
									"aria-label": t.chatRoom.send,
									className: "w-12 h-12 rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(11,132,232,0.28)] transition-all",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "w-5 h-5 rtl:rotate-180" })
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: startRecording,
									"aria-label": t.chatRoom.recordVoice,
									className: "w-12 h-12 rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(11,132,232,0.28)] transition-all",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mic, { className: "w-5 h-5" })
								})]
							})
						]
					}),
					trayMode === "attachments" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `border-t px-4 py-4 shadow-inner ${isPrivacyChat ? "bg-[#1D222D] border-slate-800" : "bg-white border-slate-200/80"}`,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-4 gap-y-4 gap-x-2 max-w-md mx-auto",
							children: [
								{
									key: "gallery",
									label: t.chatRoom.attachGallery,
									icon: Image$1,
									tone: "bg-blue-50 text-[#167BE0]",
									badge: void 0,
									onClick: () => galleryInputRef.current?.click()
								},
								{
									key: "camera",
									label: t.chatRoom.attachCamera,
									icon: Camera,
									tone: "bg-sky-50 text-sky-600",
									badge: void 0,
									onClick: () => setCameraModalOpen(true)
								},
								{
									key: "location",
									label: t.chatRoom.attachLocation,
									icon: MapPin,
									tone: "bg-emerald-50 text-emerald-600",
									badge: void 0,
									onClick: handleShareLocation
								},
								{
									key: "contacts",
									label: t.chatRoom.attachContacts,
									icon: ContactRound,
									tone: "bg-indigo-50 text-indigo-600",
									badge: void 0,
									onClick: () => setContactPickerOpen(true)
								},
								{
									key: "file",
									label: t.chatRoom.attachFile,
									icon: FileText,
									tone: "bg-amber-50 text-amber-600",
									badge: void 0,
									onClick: () => docInputRef.current?.click()
								},
								{
									key: "audio",
									label: t.chatRoom.attachAudio,
									icon: Headphones,
									tone: "bg-rose-50 text-rose-600",
									badge: void 0,
									onClick: () => audioInputRef.current?.click()
								},
								{
									key: "sur_ai",
									label: t.chatRoom.attachSurAi,
									icon: Sparkles,
									tone: "bg-[#167BE0] text-white",
									badge: void 0,
									onClick: () => {
										setSurAiPrompt("");
										setSurAiReply("");
										setTrayMode("sur_ai");
									}
								},
								{
									key: "translate_toggle",
									label: outboundTranslateEnabled ? t.chatRoom.translateButtonOn : t.chatRoom.translateButtonOff,
									icon: Languages,
									tone: outboundTranslateEnabled ? "bg-[#167BE0] text-white" : isPrivacyChat ? "bg-slate-700 text-slate-300" : "bg-slate-100 text-slate-500",
									badge: outboundTranslateEnabled ? t.profilePage.sections.onBadge : t.profilePage.sections.offBadge,
									onClick: toggleOutboundTranslate
								}
							].map((item) => {
								const Icon = item.icon;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: item.onClick,
									className: "flex flex-col items-center gap-1.5 group relative",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: `relative w-13 h-13 rounded-2xl flex items-center justify-center shadow-xs group-hover:scale-105 active:scale-95 transition-transform ${item.tone}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: "w-6 h-6" }), item.badge && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: `absolute -top-1 -end-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold leading-none shadow-xs ${outboundTranslateEnabled ? "bg-[#2EE660] text-slate-900" : "bg-slate-600 text-white"}`,
											children: item.badge
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `text-[11px] font-medium text-center leading-tight ${isPrivacyChat ? "text-slate-200" : "text-slate-700"}`,
										children: item.label
									})]
								}, item.key);
							})
						})
					}),
					trayMode === "emoji" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `border-t px-4 py-3 ${isPrivacyChat ? "bg-[#1D222D] border-slate-800" : "bg-white border-slate-200/80"}`,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-8 gap-1.5 max-w-md mx-auto",
							children: QUICK_EMOJIS.map((emoji) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									const next = (textareaRef.current?.value ?? draft) + emoji;
									setComposerDraft(next);
									textareaRef.current?.focus();
								},
								className: `h-10 rounded-xl text-xl flex items-center justify-center transition-colors ${isPrivacyChat ? "hover:bg-slate-700/60" : "hover:bg-slate-100"}`,
								children: emoji
							}, emoji))
						})
					}),
					trayMode === "sur_ai" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `border-t px-4 py-3.5 space-y-2.5 ${isPrivacyChat ? "bg-[#1D222D] border-slate-800 text-slate-100" : "bg-white border-slate-200/80 text-slate-900"}`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: `flex items-center gap-1.5 text-sm font-bold ${isPrivacyChat ? "text-sky-300" : "text-[#167BE0]"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.surAiTitle })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setTrayMode("none"),
									className: `p-1 rounded-full ${isPrivacyChat ? "hover:bg-slate-700 text-slate-300" : "hover:bg-slate-100 text-slate-400"}`,
									"aria-label": t.chatRoom.closeSurAiAria,
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
								onSubmit: handleAskSurAi,
								className: "flex gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: surAiPrompt,
									onChange: (e) => setSurAiPrompt(e.target.value),
									placeholder: t.chatRoom.surAiPlaceholder,
									autoFocus: true,
									className: `flex-1 min-w-0 h-10 px-3 rounded-xl border text-sm focus:outline-none ${isPrivacyChat ? "bg-[#242B38] border-slate-700 text-slate-100 focus:bg-[#2B3342]" : "bg-slate-50 border-slate-200 text-slate-900 focus:bg-white"}`
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "submit",
									disabled: surAiLoading || !surAiPrompt.trim(),
									className: "h-10 px-3.5 rounded-xl bg-[#167BE0] text-white text-xs font-semibold shrink-0 disabled:opacity-50",
									children: surAiLoading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-4 h-4 animate-spin" }) : t.chatRoom.surAiAsk
								})]
							}),
							surAiReply && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `p-3 rounded-xl border space-y-2 ${isPrivacyChat ? "bg-[#242B38] border-slate-700" : "bg-blue-50/70 border-blue-100"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: `text-xs whitespace-pre-wrap leading-relaxed ${isPrivacyChat ? "text-slate-100" : "text-slate-800"}`,
									children: surAiReply
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 justify-end",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => {
											setComposerDraft(surAiReply);
											setTrayMode("none");
											textareaRef.current?.focus();
										},
										className: `px-3 py-1.5 rounded-lg border text-xs font-semibold ${isPrivacyChat ? "bg-[#1B212C] border-slate-700 text-slate-100 hover:bg-slate-700" : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"}`,
										children: t.chatRoom.surAiInsert
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: async () => {
											const text = surAiReply;
											setTrayMode("none");
											await dispatchTextMessage(text);
										},
										className: "px-3 py-1.5 rounded-lg bg-[#167BE0] text-white text-xs font-semibold hover:bg-[#1268C4]",
										children: t.chatRoom.surAiSendNow
									})]
								})]
							})
						]
					})
				]
			}),
			mediaModalOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "fixed inset-0 z-50 bg-white flex flex-col",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
						className: "h-[56px] px-3 bg-[#167BE0] text-white flex items-center gap-2 shrink-0 pt-safe",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setMediaModalOpen(false),
							className: "w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "w-5 h-5 rtl:rotate-180" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display font-bold text-lg",
							children: t.chatRoom.menuMedia
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-4 border-b border-slate-200 bg-white shrink-0",
						children: [
							{
								id: "album",
								label: t.chatRoom.mediaAlbum
							},
							{
								id: "voice",
								label: t.chatRoom.mediaVoice
							},
							{
								id: "files",
								label: t.chatRoom.mediaFiles
							},
							{
								id: "links",
								label: t.chatRoom.mediaLinks
							}
						].map((tab) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setMediaTab(tab.id),
							className: `h-11 text-xs font-semibold border-b-2 transition-colors ${mediaTab === tab.id ? "border-[#167BE0] text-[#167BE0]" : "border-transparent text-slate-500"}`,
							children: tab.label
						}, tab.id))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex-1 overflow-y-auto sur-scroll p-4 pb-safe",
						children: [
							mediaTab === "album" && (albumMessages.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-center text-sm text-slate-500 py-14",
								children: t.chatRoom.noMediaInTab
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "grid grid-cols-3 gap-2",
								children: albumMessages.map((m) => {
									const src = getMediaDataUrl(m);
									if (!src) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => ensureMediaDataUrl(m).catch(() => {}),
										className: "aspect-square rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center gap-1 p-2 text-[#167BE0]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-5 h-5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] font-semibold",
											children: m.mediaQuality === "hd" ? t.chatRoom.qualityHd : t.chatRoom.qualityNormal
										})]
									}, m.id);
									return m.type === "image" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => {
											setMediaModalOpen(false);
											setLightboxMenuOpen(false);
											setLightboxMedia({
												msg: m,
												src,
												kind: "image"
											});
										},
										className: "aspect-square rounded-xl overflow-hidden bg-slate-100",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
											src,
											alt: m.fileName || t.chatRoom.photoLabel,
											className: "w-full h-full object-cover"
										})
									}, m.id) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => {
											setMediaModalOpen(false);
											setLightboxMenuOpen(false);
											setLightboxMedia({
												msg: m,
												src,
												kind: "video"
											});
										},
										className: "relative aspect-square rounded-xl overflow-hidden bg-black",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
											muted: true,
											playsInline: true,
											preload: "metadata",
											className: "w-full h-full object-cover",
											src
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "absolute inset-0 flex items-center justify-center",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-6 h-6 text-white fill-current" })
										})]
									}, m.id);
								})
							})),
							mediaTab === "voice" && (voiceMessages.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-center text-sm text-slate-500 py-14",
								children: t.chatRoom.noMediaInTab
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "space-y-2.5",
								children: voiceMessages.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => m.audioBase64 && playBase64Audio(`modal_v_${m.id}`, m.audioBase64, m.audioMimeType || "audio/webm"),
										className: "w-9 h-9 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0",
										children: playingAudioId === `modal_v_${m.id}` ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, { className: "w-4 h-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-4 h-4 ms-0.5" })
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex-1 min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-xs font-semibold text-slate-800 truncate",
											children: m.text || t.chatRoom.voiceMessage
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[11px] text-slate-500",
											children: [
												formatDuration(m.durationSec || 1),
												" · ",
												formatTime(m.createdAt, locale)
											]
										})]
									})]
								}, m.id))
							})),
							mediaTab === "files" && (fileMessages.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-center text-sm text-slate-500 py-14",
								children: t.chatRoom.noMediaInTab
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "space-y-2.5",
								children: fileMessages.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-3 min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FileText, { className: "w-5 h-5 text-[#167BE0] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-sm font-semibold text-slate-900 truncate",
												children: m.fileName || t.chatRoom.documentLabel
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-xs text-slate-500",
												children: formatBytes(m.fileSize)
											})]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
										href: `data:${m.mediaMimeType || "application/octet-stream"};base64,${m.mediaBase64}`,
										download: m.fileName || "sur_file",
										className: "px-3 py-1.5 rounded-lg bg-[#167BE0] text-white text-xs font-semibold shrink-0",
										children: t.chatRoom.downloadFile
									})]
								}, m.id))
							})),
							mediaTab === "links" && (linkItems.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-center text-sm text-slate-500 py-14",
								children: t.chatRoom.noMediaInTab
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "space-y-2.5",
								children: linkItems.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
									href: item.url,
									target: "_blank",
									rel: "noopener noreferrer",
									className: "p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3 hover:bg-blue-50/50",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link2, { className: "w-4 h-4 text-[#167BE0] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-xs font-medium text-[#167BE0] truncate",
										children: item.url
									})]
								}, item.id))
							}))
						]
					})
				]
			}),
			addMembersOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-[60] bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: handleAddMembersSubmit,
					className: "w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[82vh] flex flex-col",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "font-display font-bold text-base text-slate-900",
								children: t.chatRoom.addMembersTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setAddMembersOpen(false),
								className: "p-1.5 rounded-full hover:bg-slate-100 text-slate-500",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
							})]
						}),
						!isGroup && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: newGroupNameDraft,
							onChange: (e) => setNewGroupNameDraft(e.target.value),
							placeholder: t.plusMenu.groupNamePlaceholder,
							maxLength: 60,
							className: "w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:outline-none"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100",
							children: directContacts.filter((u) => !(isGroup && groupDetails?.memberIds.includes(u.id))).map((u) => {
								const checked = selectedMemberIds.includes(u.id);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => setSelectedMemberIds((prev) => prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]),
									className: "w-full py-2.5 px-1 flex items-center justify-between gap-3 text-start",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-3 min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
											name: u.name,
											src: u.avatar,
											size: "sm"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-sm font-semibold text-slate-900 truncate",
												children: u.name
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-xs text-slate-500 tabular-nums",
												dir: "ltr",
												children: u.phone
											})]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${checked ? "bg-[#167BE0] border-[#167BE0] text-white" : "border-slate-300"}`,
										children: checked && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5" })
									})]
								}, u.id);
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: selectedMemberIds.length === 0 || addingMembers,
							className: "w-full min-h-[44px] rounded-xl bg-[#167BE0] hover:bg-[#1268C4] disabled:opacity-50 text-white text-sm font-semibold",
							children: addingMembers ? "..." : t.chatRoom.addSelected
						})
					]
				})
			}),
			wallpaperOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4",
				onClick: () => {
					clearPendingWallpaperChoice();
					setWallpaperOpen(false);
				},
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3.5 max-h-[85vh] overflow-y-auto sur-scroll pb-safe",
					onClick: (e) => e.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2 min-w-0",
								children: [pendingWallpaperChoice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: clearPendingWallpaperChoice,
									className: "p-1.5 -ms-1 rounded-full hover:bg-slate-100 text-slate-600",
									"aria-label": t.profilePage.sections.backLabel,
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "w-4 h-4 rtl:rotate-180" })
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
									className: "font-display font-bold text-base text-slate-900 truncate",
									children: pendingWallpaperChoice ? t.chatRoom.wallpaperScopeTitle : t.chatRoom.wallpaperTitle
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									clearPendingWallpaperChoice();
									setWallpaperOpen(false);
								},
								className: "p-1.5 rounded-full hover:bg-slate-100 text-slate-500",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							ref: chatWallpaperInputRef,
							type: "file",
							accept: "image/*",
							className: "hidden",
							onChange: (e) => {
								const file = e.target.files?.[0];
								e.target.value = "";
								handlePickChatGalleryWallpaper(file);
							}
						}),
						pendingWallpaperChoice ? (() => {
							const previewStyle = pendingWallpaperChoice.kind === "gallery_file" ? getWallpaperDisplayStyle("custom", pendingWallpaperChoice.previewUrl) : getWallpaperDisplayStyle(pendingWallpaperChoice.bg, effectiveCustomWallpaperUrl || customWallpaperUrl);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: `relative w-full h-24 rounded-2xl border border-slate-200/90 overflow-hidden flex items-end justify-between px-3 py-2 ${previewStyle.extraClass}`,
										style: previewStyle.style,
										children: [
											previewStyle.hasCustomPhoto && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 bg-slate-950/15 pointer-events-none" }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "relative z-10 px-2.5 py-1 rounded-xl rounded-es-xs bg-white/95 text-[11px] font-medium text-slate-800 shadow-xs max-w-[60%] truncate",
												children: peer.name
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "relative z-10 px-2.5 py-1 rounded-xl rounded-ee-xs bg-[#DCEBFF] text-[11px] font-medium text-slate-900 shadow-xs",
												children: "SUR"
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: applyingWallpaper,
											onClick: () => void handleApplyWallpaperWithScope("this_chat"),
											className: "w-full p-3.5 rounded-2xl border border-[#167BE0]/30 bg-blue-50/45 hover:bg-blue-50 active:scale-[0.99] text-start flex items-center justify-between gap-3 transition-all disabled:opacity-60",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-sm font-bold text-slate-900",
													children: t.chatRoom.wallpaperOnlyThisChat
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-xs text-slate-600 mt-0.5",
													children: t.chatRoom.wallpaperOnlyThisChatSub
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "w-8 h-8 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0",
												children: applyingWallpaper ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-4 h-4" })
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: applyingWallpaper,
											onClick: () => void handleApplyWallpaperWithScope("all_chats"),
											className: "w-full p-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.99] text-start flex items-center justify-between gap-3 transition-all disabled:opacity-60",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-sm font-bold text-slate-900",
													children: t.chatRoom.wallpaperAllChats
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-xs text-slate-600 mt-0.5",
													children: t.chatRoom.wallpaperAllChatsSub
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "w-8 h-8 rounded-full bg-slate-100 text-[#167BE0] flex items-center justify-center shrink-0",
												children: applyingWallpaper ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "w-4 h-4" })
											})]
										})]
									}),
									wallpaperError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-[11px] text-rose-600 px-1",
										children: wallpaperError
									})
								]
							});
						})() : (() => {
							const s = t.profilePage.sections;
							const bgLabelMap = {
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
								floral_rose: s.bgFloralRose
							};
							const previewCustomUrl = effectiveCustomWallpaperUrl || customWallpaperUrl;
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] font-semibold text-slate-500",
											children: s.wallpaperSoftGroup
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "grid grid-cols-4 gap-1.5",
											children: SOFT_WALLPAPERS.map((wp) => {
												const active = effectiveChatBackground === wp.id;
												return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													onClick: () => handleSelectWallpaperOption(wp.id),
													className: `p-1.5 rounded-xl border text-center space-y-1 transition-all ${active ? "border-[#167BE0] ring-2 ring-[#167BE0]/20 bg-blue-50/30" : "border-slate-200 hover:bg-slate-50"}`,
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "w-full h-7 rounded-lg border border-slate-200/80 flex items-center justify-center",
														style: { backgroundColor: wp.color },
														children: active && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5 text-[#167BE0]" })
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "text-[10.5px] font-medium text-slate-800 truncate",
														children: bgLabelMap[wp.id] || wp.id
													})]
												}, wp.id);
											})
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] font-semibold text-slate-500",
											children: s.wallpaperSolidGroup
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "grid grid-cols-4 gap-1.5",
											children: SOLID_WALLPAPERS.map((wp) => {
												const active = effectiveChatBackground === wp.id;
												return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													onClick: () => handleSelectWallpaperOption(wp.id),
													className: `p-1.5 rounded-xl border text-center space-y-1 transition-all ${active ? "border-[#167BE0] ring-2 ring-[#167BE0]/20 bg-blue-50/30" : "border-slate-200 hover:bg-slate-50"}`,
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "w-full h-7 rounded-lg border border-slate-200/50 flex items-center justify-center",
														style: { backgroundColor: wp.color },
														children: active && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5 text-white" })
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "text-[10.5px] font-medium text-slate-800 truncate",
														children: bgLabelMap[wp.id] || wp.id
													})]
												}, wp.id);
											})
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] font-semibold text-slate-500",
											children: s.wallpaperFloralGroup
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "grid grid-cols-4 gap-1.5",
											children: FLORAL_WALLPAPERS.map((wp) => {
												const active = effectiveChatBackground === wp.id;
												return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													onClick: () => handleSelectWallpaperOption(wp.id),
													className: `p-1.5 rounded-xl border text-center space-y-1 transition-all ${active ? "border-[#167BE0] ring-2 ring-[#167BE0]/20 bg-blue-50/30" : "border-slate-200 hover:bg-slate-50"}`,
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "w-full h-10 rounded-lg border border-slate-200/80 bg-cover bg-center flex items-center justify-center",
														style: {
															backgroundColor: wp.color,
															backgroundImage: wp.imageUrl ? `url("${wp.imageUrl}")` : void 0
														},
														children: active && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "w-4 h-4 rounded-full bg-[#167BE0] text-white flex items-center justify-center shadow-xs",
															children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-2.5 h-2.5" })
														})
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "text-[10.5px] font-medium text-slate-800 truncate",
														children: bgLabelMap[wp.id] || wp.id
													})]
												}, wp.id);
											})
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "pt-1 space-y-1.5",
										children: [previewCustomUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: `p-1.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${effectiveChatBackground === "custom" ? "border-[#167BE0] bg-blue-50/40" : "border-slate-200/80 bg-slate-50/70"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: () => handleSelectWallpaperOption("custom", effectiveCustomWallpaperName || s.customWallpaperLabel),
												className: "flex-1 min-w-0 flex items-center gap-2.5 text-start",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
													src: previewCustomUrl,
													alt: s.customWallpaperLabel,
													className: "w-9 h-9 rounded-lg object-cover border border-slate-200/80 shrink-0"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "min-w-0",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "text-xs font-semibold text-slate-800 flex items-center gap-1.5",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "truncate",
															children: s.customWallpaperLabel
														}), effectiveChatBackground === "custom" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-3.5 h-3.5 text-[#167BE0] shrink-0" })]
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "text-[10.5px] text-slate-500 truncate",
														children: effectiveCustomWallpaperName || s.customWallpaperLabel
													})]
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => chatWallpaperInputRef.current?.click(),
												className: "min-h-[32px] px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[#167BE0] text-[11px] font-semibold shrink-0 transition-colors",
												children: s.changeWallpaperFromGallery
											})]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => chatWallpaperInputRef.current?.click(),
											className: "w-full min-h-[40px] px-3 py-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-[#167BE0] text-xs font-semibold flex items-center justify-center gap-2 transition-colors",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image$1, { className: "w-4 h-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: s.chooseWallpaperFromGallery })]
										}), wallpaperError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "text-[11px] text-rose-600 px-1",
											children: wallpaperError
										})]
									})
								]
							});
						})()
					]
				})
			}),
			isGroup && groupProfileOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "fixed inset-0 z-50 bg-[#F5F7FB] flex flex-col",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
						className: "h-[58px] px-3 bg-[#167BE0] text-white flex items-center justify-between gap-2 shrink-0 pt-safe shadow-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setGroupProfileOpen(false),
								"aria-label": t.profilePage.sections.backLabel,
								className: "min-h-[42px] min-w-[42px] rounded-full hover:bg-white/15 flex items-center justify-center shrink-0",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "w-5 h-5 rtl:rotate-180" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "font-display font-bold text-[16.5px] truncate",
								children: t.chatRoom.groupInfoTitle
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setGroupProfileOpen(false),
							"aria-label": t.profilePage.sections.closeLabel,
							className: "min-h-[42px] min-w-[42px] rounded-full hover:bg-white/15 flex items-center justify-center shrink-0",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						ref: groupPhotoInputRef,
						type: "file",
						accept: "image/*",
						onChange: handleUpdateGroupPhoto,
						className: "hidden"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex-1 overflow-y-auto sur-scroll pb-safe",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "max-w-lg mx-auto p-4 space-y-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col items-center text-center space-y-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "relative",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											disabled: groupActionLoading,
											onClick: () => groupPhotoInputRef.current?.click(),
											"aria-label": t.chatRoom.groupChangePhoto,
											className: "w-24 h-24 rounded-full bg-[#167BE0] text-white overflow-hidden flex items-center justify-center shadow-md border-4 border-blue-50 active:scale-95 transition-transform",
											children: groupAvatar ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
												src: groupAvatar,
												alt: groupDetails?.name || peer.name,
												className: "w-full h-full object-cover"
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "w-10 h-10" })
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											disabled: groupActionLoading,
											onClick: () => groupPhotoInputRef.current?.click(),
											"aria-label": t.chatRoom.groupChangePhoto,
											className: "absolute bottom-0 end-0 w-8 h-8 rounded-full bg-[#167BE0] text-white border-2 border-white shadow-sm flex items-center justify-center hover:bg-[#1268C4]",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Camera, { className: "w-4 h-4" })
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
											className: "font-display font-bold text-xl text-slate-900",
											children: groupDetails?.name || peer.name
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
											className: "text-xs font-medium text-slate-500",
											children: [
												groupDetails?.memberIds.length ?? 1,
												" ",
												t.chats.membersCountLabel,
												groupDetails?.createdAt || peer.createdAt ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
													" · ",
													t.chatRoom.groupCreatedOn,
													" ",
													new Date(groupDetails?.createdAt || peer.createdAt).toLocaleDateString(locale, {
														day: "numeric",
														month: "short",
														year: "numeric"
													})
												] }) : null
											]
										})]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "bg-white rounded-3xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden shadow-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => void toggleMuteConversation(),
										className: "w-full px-4 py-3.5 flex items-center justify-between gap-3 text-start hover:bg-slate-50 transition-colors",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-3 min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${isMuted ? "bg-[#167BE0] text-white" : "bg-blue-50 text-[#167BE0]"}`,
												children: isMuted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BellOff, { className: "w-5 h-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: "w-5 h-5" })
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-sm font-semibold text-slate-900",
													children: t.chatRoom.groupSilenceToggle
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-xs text-slate-500",
													children: t.chatRoom.groupSilenceDesc
												})]
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: `w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${isMuted ? "bg-[#167BE0] justify-end" : "bg-slate-200 justify-start"}`,
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "w-5 h-5 rounded-full bg-white shadow-xs block" })
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => {
											setSelectedMemberIds([]);
											setAddMembersOpen(true);
										},
										className: "w-full px-4 py-3.5 flex items-center gap-3 text-start hover:bg-slate-50 transition-colors",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "w-10 h-10 rounded-full bg-blue-50 text-[#167BE0] flex items-center justify-center shrink-0",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserPlus, { className: "w-5 h-5" })
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-sm font-semibold text-slate-900",
											children: t.chatRoom.addMembersTitle
										})]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "px-4 py-3 border-b border-slate-100 flex items-center justify-between",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-xs font-bold text-slate-500 uppercase tracking-wide",
											children: t.chatRoom.groupMembersTitle
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-xs font-bold text-[#167BE0] tabular-nums",
											children: groupDetails?.members.length ?? groupDetails?.memberIds.length ?? 0
										})]
									}), groupDetailsLoading && !groupDetails ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "p-6 flex items-center justify-center text-slate-400",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-5 h-5 animate-spin" })
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "divide-y divide-slate-100",
										children: (groupDetails?.members || [currentUser]).map((member) => {
											const isSelf = member.id === currentUser.id;
											const isCreator = Boolean(groupDetails?.createdBy && member.id === groupDetails.createdBy);
											const canRemoveThisMember = !isSelf && (!groupDetails?.createdBy || groupDetails.createdBy === currentUser.id);
											return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "px-4 py-3 flex items-center justify-between gap-3",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-center gap-3 min-w-0",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
														name: member.name,
														src: member.avatar,
														size: "sm",
														online: member.online
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "min-w-0",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
															className: "flex items-center gap-1.5 flex-wrap",
															children: [
																/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "text-sm font-semibold text-slate-900 truncate",
																	children: member.name
																}),
																isSelf && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "text-[10.5px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600",
																	children: t.chatRoom.groupYouBadge
																}),
																isCreator && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "text-[10.5px] font-bold px-1.5 py-0.5 rounded-md bg-blue-50 text-[#167BE0]",
																	children: t.chatRoom.groupAdminBadge
																})
															]
														}), member.phone && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "text-xs text-slate-500 tabular-nums ltr-isolate truncate",
															dir: "ltr",
															children: member.phone
														})]
													})]
												}), canRemoveThisMember && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													disabled: groupActionLoading,
													onClick: () => setRemoveMemberTarget(member),
													className: "min-h-[34px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-50",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserMinus, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.groupRemoveMember })]
												})]
											}, member.id);
										})
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "bg-white rounded-3xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden shadow-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: groupActionLoading,
										onClick: () => setLeaveGroupConfirmOpen(true),
										className: "w-full px-4 py-3.5 flex items-center gap-3 text-start text-amber-700 hover:bg-amber-50/70 transition-colors disabled:opacity-50",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LogOut, { className: "w-5 h-5" })
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-sm font-semibold",
											children: t.chatRoom.groupLeaveAction
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: groupActionLoading,
										onClick: () => setDeleteGroupConfirmOpen(true),
										className: "w-full px-4 py-3.5 flex items-center gap-3 text-start text-rose-600 hover:bg-rose-50/70 transition-colors disabled:opacity-50",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-5 h-5" })
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-sm font-semibold",
											children: t.chatRoom.groupDeleteAction
										})]
									})]
								})
							]
						})
					})
				]
			}),
			removeMemberTarget && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-[60] bg-black/45 flex items-center justify-center p-5",
				onClick: () => setRemoveMemberTarget(null),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-4 shadow-xl",
					onClick: (e) => e.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserMinus, { className: "w-6 h-6" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-display font-bold text-base text-slate-900",
								children: removeMemberTarget.name
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-slate-500 leading-relaxed",
								children: t.chatRoom.groupRemoveConfirm
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setRemoveMemberTarget(null),
								className: "min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold",
								children: t.profilePage.sections.cancelLabel
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: groupActionLoading,
								onClick: () => void handleConfirmRemoveMember(),
								className: "min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60",
								children: t.chatRoom.groupRemoveMember
							})]
						})
					]
				})
			}),
			leaveGroupConfirmOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-[60] bg-black/45 flex items-center justify-center p-5",
				onClick: () => setLeaveGroupConfirmOpen(false),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-4 shadow-xl",
					onClick: (e) => e.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LogOut, { className: "w-6 h-6" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "font-display font-bold text-base text-slate-900",
							children: t.chatRoom.groupLeaveConfirm
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setLeaveGroupConfirmOpen(false),
								className: "min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold",
								children: t.profilePage.sections.cancelLabel
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: groupActionLoading,
								onClick: () => void handleConfirmLeaveGroup(),
								className: "min-h-[42px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold disabled:opacity-60",
								children: t.chatRoom.groupLeaveAction
							})]
						})
					]
				})
			}),
			deleteGroupConfirmOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-[60] bg-black/45 flex items-center justify-center p-5",
				onClick: () => setDeleteGroupConfirmOpen(false),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-4 shadow-xl",
					onClick: (e) => e.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-6 h-6" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "font-display font-bold text-base text-slate-900",
							children: t.chatRoom.groupDeleteConfirm
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setDeleteGroupConfirmOpen(false),
								className: "min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold",
								children: t.profilePage.sections.cancelLabel
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: groupActionLoading,
								onClick: () => void handleConfirmDeleteGroup(),
								className: "min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60",
								children: t.chatRoom.deleteContactConfirmBtn
							})]
						})
					]
				})
			}),
			clearConfirmOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-5",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-4 shadow-xl",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-6 h-6" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "font-display font-bold text-base text-slate-900",
							children: t.chatRoom.clearHistoryConfirm
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setClearConfirmOpen(false),
								className: "min-h-[42px] rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold",
								children: t.profilePage.sections.no
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: clearingChat,
								onClick: handleConfirmClearChat,
								className: "min-h-[42px] rounded-xl bg-rose-600 text-white text-sm font-semibold disabled:opacity-50",
								children: t.profilePage.sections.yes
							})]
						})
					]
				})
			}),
			privacyChatModalOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-xl",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2 min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "w-5 h-5" })
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "min-w-0",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
										className: "font-display font-bold text-base text-slate-900 truncate",
										children: t.chatRoom.menuPrivacyChat
									})
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setPrivacyChatModalOpen(false),
								className: "p-1.5 rounded-full hover:bg-slate-100 text-slate-500 shrink-0",
								"aria-label": t.profilePage.sections.closeLabel,
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-slate-500 leading-relaxed",
							children: t.chatRoom.privacyChatModalDesc
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: menuActionLoading,
							onClick: () => setPrivacyChatEnabled(!isPrivacyChat),
							className: `w-full min-h-[48px] px-4 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${isPrivacyChat ? "bg-emerald-50/70 border-emerald-200 text-emerald-900" : "bg-slate-50 border-slate-200 text-slate-800"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "flex items-center gap-2.5 text-sm font-semibold",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, { className: `w-4 h-4 ${isPrivacyChat ? "text-emerald-600" : "text-slate-400"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.privacyChatToggleLabel })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `w-11 h-6 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${isPrivacyChat ? "bg-emerald-600 justify-end" : "bg-slate-300 justify-start"}`,
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "w-5 h-5 rounded-full bg-white shadow-xs" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-2.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-1.5 text-xs font-semibold text-slate-700 px-0.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-3.5 h-3.5 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.privacyAutoDeleteLabel })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: menuActionLoading,
									onClick: () => handleSetAutoDelete("on_exit"),
									className: `w-full p-3 rounded-2xl border flex items-center justify-between gap-2.5 text-start transition-colors ${autoDeleteMode === "on_exit" ? "bg-blue-50 border-[#167BE0] text-[#167BE0]" : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0 space-y-0.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-xs font-bold leading-snug",
											children: t.chatRoom.autoDeleteOnExit
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] text-slate-500 leading-snug",
											children: t.chatRoom.autoDeleteOnExitDesc
										})]
									}), autoDeleteMode === "on_exit" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-4 h-4 text-[#167BE0] shrink-0" })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "grid grid-cols-2 gap-2",
									children: [{
										id: "24h",
										label: t.chatRoom.autoDelete24h
									}, {
										id: "7d",
										label: t.chatRoom.autoDelete7d
									}].map((opt) => {
										const selected = autoDeleteMode === opt.id;
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: menuActionLoading,
											onClick: () => handleSetAutoDelete(opt.id),
											className: `min-h-[44px] px-3.5 rounded-2xl border flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${selected ? "bg-blue-50 border-[#167BE0] text-[#167BE0]" : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "truncate",
												children: opt.label
											}), selected && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "w-4 h-4 text-[#167BE0] shrink-0" })]
										}, opt.id);
									})
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setPrivacyChatModalOpen(false),
							className: "w-full min-h-[42px] rounded-2xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-sm font-semibold transition-colors",
							children: t.chatRoom.privacyChatDoneBtn
						})
					]
				})
			}),
			reportConfirmOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-5",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-3.5 shadow-xl",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Flag, { className: "w-6 h-6" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-display font-bold text-base text-slate-900",
								children: t.chatRoom.reportConfirmTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-slate-500 leading-relaxed",
								children: t.chatRoom.reportConfirmDesc
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5 pt-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setReportConfirmOpen(false),
								className: "min-h-[42px] rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold",
								children: t.profilePage.sections.no
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: menuActionLoading,
								onClick: handleConfirmReport,
								className: "min-h-[42px] rounded-xl bg-amber-600 text-white text-sm font-semibold disabled:opacity-50",
								children: t.chatRoom.reportSubmit
							})]
						})
					]
				})
			}),
			blockConfirmOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-5",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-3.5 shadow-xl",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "w-6 h-6" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-display font-bold text-base text-slate-900",
								children: isBlockedPeer ? t.chatRoom.unblockConfirmTitle : t.chatRoom.blockConfirmTitle
							}), !isBlockedPeer && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-slate-500 leading-relaxed",
								children: t.chatRoom.blockConfirmDesc
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5 pt-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setBlockConfirmOpen(false),
								className: "min-h-[42px] rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold",
								children: t.profilePage.sections.no
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: menuActionLoading,
								onClick: handleConfirmToggleBlock,
								className: "min-h-[42px] rounded-xl bg-rose-600 text-white text-sm font-semibold disabled:opacity-50",
								children: isBlockedPeer ? t.chatRoom.menuUnblock : t.chatRoom.menuBlock
							})]
						})
					]
				})
			}),
			deleteContactConfirmOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-5",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-xs bg-white rounded-3xl p-5 text-center space-y-3.5 shadow-xl",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserMinus, { className: "w-6 h-6" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-display font-bold text-base text-slate-900",
								children: t.chatRoom.deleteContactConfirmTitle
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-slate-500 leading-relaxed",
								children: t.chatRoom.deleteContactConfirmDesc
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5 pt-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setDeleteContactConfirmOpen(false),
								className: "min-h-[42px] rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold",
								children: t.profilePage.sections.no
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: menuActionLoading,
								onClick: handleConfirmDeleteContact,
								className: "min-h-[42px] rounded-xl bg-rose-600 text-white text-sm font-semibold disabled:opacity-50",
								children: t.chatRoom.deleteContactConfirmBtn
							})]
						})
					]
				})
			}),
			contactPickerOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3 max-h-[75vh] flex flex-col",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display font-bold text-base text-slate-900",
							children: t.chatRoom.selectContactToShare
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setContactPickerOpen(false),
							className: "p-1.5 rounded-full hover:bg-slate-100 text-slate-500",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100",
						children: directContacts.map((u) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => handleShareContact(u),
							className: "w-full py-2.5 px-1 flex items-center gap-3 text-start hover:bg-slate-50 rounded-xl",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
								name: u.name,
								src: u.avatar,
								size: "sm"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-sm font-semibold text-slate-900 truncate",
									children: u.name
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs text-slate-500 tabular-nums",
									dir: "ltr",
									children: u.phone
								})]
							})]
						}, u.id))
					})]
				})
			}),
			cameraModalOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "fixed inset-0 z-50 bg-black flex flex-col",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
						className: "h-14 px-4 flex items-center justify-between text-white pt-safe",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setCameraModalOpen(false),
								className: "w-10 h-10 rounded-full bg-white/15 flex items-center justify-center",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-sm font-semibold",
								children: t.chatRoom.attachCamera
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "w-10" })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex-1 flex items-center justify-center p-4",
						children: cameraError ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-center space-y-4 max-w-xs text-white",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm text-slate-300",
								children: cameraError
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => cameraFallbackInputRef.current?.click(),
								className: "px-5 py-2.5 rounded-full bg-[#167BE0] text-white text-sm font-semibold",
								children: t.chatRoom.capturePhoto
							})]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
							ref: cameraVideoRef,
							autoPlay: true,
							playsInline: true,
							muted: true,
							className: "max-h-full max-w-full rounded-2xl object-cover"
						})
					}),
					!cameraError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "py-6 flex justify-center pb-safe",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: handleCaptureCameraPhoto,
							"aria-label": t.chatRoom.capturePhoto,
							className: "w-16 h-16 rounded-full bg-white ring-4 ring-white/30 active:scale-95 transition-transform"
						})
					})
				]
			}),
			pendingBatch && (() => {
				const activeItem = pendingBatch.items[pendingBatch.activeIdx] || pendingBatch.items[0];
				if (!activeItem) return null;
				const previewSrc = (activeItem.variants[pendingBatch.selectedQuality] || activeItem.variants.normal)?.dataUrl || activeItem.previewObjectUrl;
				const isAnyWait = pendingBatch.items.some((it) => it.compressing && !it.variants[pendingBatch.selectedQuality]);
				const totalSizeBytes = pendingBatch.items.reduce((acc, it) => acc + (it.variants[pendingBatch.selectedQuality]?.sizeBytes ?? it.variants.normal?.sizeBytes ?? 0), 0);
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "fixed inset-0 z-50 bg-slate-950/95 flex flex-col",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
							className: "h-14 px-3 flex items-center justify-between text-white shrink-0 pt-safe",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: handleClosePendingBatch,
									"aria-label": t.profilePage.sections.closeLabel,
									className: "w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 text-xs font-medium text-white/90",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "tabular-nums",
											children: [
												pendingBatch.activeIdx + 1,
												" / ",
												pendingBatch.items.length
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-white/40",
											children: "·"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-semibold tabular-nums",
											children: [pendingBatch.selectedQuality === "hd" ? t.chatRoom.qualityHd : t.chatRoom.qualityNormal, totalSizeBytes > 0 ? ` · ${formatBytes(totalSizeBytes)}` : ""]
										}),
										pendingBatch.viewOnce && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "px-2 py-0.5 rounded-full bg-[#167BE0] text-white text-[10.5px] font-semibold inline-flex items-center gap-1",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewOnceIcon, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.viewOnce })]
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => addMoreGalleryInputRef.current?.click(),
										"aria-label": t.chatRoom.addMoreMedia,
										className: "w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-5 h-5" })
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => handleRemoveBatchItem(pendingBatch.activeIdx),
										"aria-label": t.chatRoom.actionDelete,
										className: "w-10 h-10 rounded-full bg-white/10 hover:bg-rose-500/80 flex items-center justify-center transition-colors",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-4 h-4" })
									})]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex-1 min-h-0 flex items-center justify-center p-3 relative",
							children: [
								activeItem.kind === "image" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
									src: previewSrc,
									alt: activeItem.fileName,
									className: "max-h-full max-w-full rounded-2xl object-contain"
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
									controls: true,
									playsInline: true,
									src: previewSrc,
									className: "max-h-full max-w-full rounded-2xl object-contain"
								}),
								activeItem.compressing && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "absolute bottom-5 start-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 text-white text-xs font-medium inline-flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin text-sky-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [t.chatRoom.compressingMedia, activeItem.kind === "video" && activeItem.progressPct > 0 ? ` ${activeItem.progressPct}%` : ""] })]
								}),
								activeItem.error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "absolute top-4 inset-x-4 max-w-sm mx-auto px-3 py-2 rounded-xl bg-rose-600/90 text-white text-xs text-center",
									children: activeItem.error
								})
							]
						}),
						pendingBatch.items.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-3 pb-2 flex items-center gap-2 overflow-x-auto sur-scroll shrink-0 justify-center",
							children: [pendingBatch.items.map((item, idx) => {
								const isActive = idx === pendingBatch.activeIdx;
								const thumbUrl = item.variants.normal?.dataUrl || item.variants.hd?.dataUrl || item.previewObjectUrl;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "relative shrink-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setPendingBatch((prev) => prev ? {
											...prev,
											activeIdx: idx
										} : prev),
										className: `w-11 h-11 rounded-xl overflow-hidden border-2 transition-all block ${isActive ? "border-[#167BE0] scale-105" : "border-white/25 opacity-75 hover:opacity-100"}`,
										children: item.kind === "image" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
											src: thumbUrl,
											alt: item.fileName,
											className: "w-full h-full object-cover"
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
											muted: true,
											playsInline: true,
											src: thumbUrl,
											className: "w-full h-full object-cover"
										})
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => handleRemoveBatchItem(idx),
										"aria-label": t.chatRoom.actionDelete,
										className: "absolute -top-1 -end-1 w-4 h-4 rounded-full bg-slate-900/90 border border-white/40 text-white flex items-center justify-center",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-2.5 h-2.5" })
									})]
								}, item.id);
							}), pendingBatch.items.length < 20 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => addMoreGalleryInputRef.current?.click(),
								"aria-label": t.chatRoom.addMoreMedia,
								className: "w-11 h-11 rounded-xl border border-dashed border-white/40 bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-4 h-4" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-3 pt-1.5 pb-4 pb-safe bg-gradient-to-t from-black/95 via-black/75 to-transparent shrink-0",
							children: [
								pendingBatch.viewOnce && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mb-2 flex justify-center",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "px-3 py-0.5 rounded-full bg-white/10 border border-white/15 text-white/90 text-[11px] font-medium",
										children: t.chatRoom.viewOnceProtectedNotice
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 max-w-xl mx-auto",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => addMoreGalleryInputRef.current?.click(),
											"aria-label": t.chatRoom.addMoreMedia,
											className: "relative w-10 h-10 rounded-xl overflow-hidden border border-white/30 bg-white/10 shrink-0",
											children: [activeItem.kind === "image" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
												src: previewSrc,
												alt: activeItem.fileName,
												className: "w-full h-full object-cover"
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
												muted: true,
												playsInline: true,
												src: previewSrc,
												className: "w-full h-full object-cover"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "absolute bottom-0 end-0 w-4 h-4 rounded-tl-md bg-black/70 text-white flex items-center justify-center",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-2.5 h-2.5" })
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex-1 min-w-0 h-10 rounded-full bg-white ps-3.5 pe-1.5 flex items-center gap-1.5 shadow-sm",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "text",
												value: pendingBatch.caption,
												disabled: pendingBatch.viewOnce,
												onChange: (e) => setPendingBatch((prev) => prev ? {
													...prev,
													caption: e.target.value
												} : prev),
												placeholder: pendingBatch.viewOnce ? t.chatRoom.viewOnce : t.chatRoom.captionPlaceholder,
												className: "flex-1 min-w-0 bg-transparent text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: handleToggleBatchHd,
												"aria-pressed": pendingBatch.selectedQuality === "hd",
												className: `h-6 px-1.5 rounded-md text-[10px] font-extrabold tracking-tight border shrink-0 transition-all ${pendingBatch.selectedQuality === "hd" ? "bg-[#167BE0] text-white border-[#167BE0] shadow-xs" : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/80"}`,
												children: t.chatRoom.qualityHd
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: handleToggleBatchViewOnce,
											"aria-pressed": pendingBatch.viewOnce,
											"aria-label": t.chatRoom.viewOnce,
											className: `w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all ${pendingBatch.viewOnce ? "bg-[#167BE0] text-white ring-2 ring-white/80 shadow-md" : "bg-white/15 text-white/90 hover:bg-white/25"}`,
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewOnceIcon, { className: "w-4 h-4" })
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: sending || isAnyWait,
											onClick: handleSendPendingBatch,
											"aria-label": t.chatRoom.send,
											className: "relative w-10 h-10 rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 disabled:opacity-50 text-white flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(22,123,224,0.45)] transition-all",
											children: [sending ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-4 h-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "w-4 h-4 rtl:rotate-180" }), pendingBatch.items.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "absolute -top-1 -end-1 min-w-[17px] h-[17px] px-1 rounded-full bg-white text-[#167BE0] text-[10px] font-bold flex items-center justify-center shadow-xs tabular-nums",
												children: pendingBatch.items.length
											})]
										})
									]
								}),
								!pendingBatch.viewOnce && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-2 flex items-center justify-center gap-1.5 text-[11px] text-white/75",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-3 h-3 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.mediaRetention30dNotice })]
								})
							]
						})
					]
				});
			})(),
			contextMenuMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4",
				onClick: () => setContextMenuMsg(null),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-4 space-y-2 pb-safe shadow-2xl",
					onClick: (e) => e.stopPropagation(),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl bg-slate-50 px-2 py-2 space-y-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-1",
							children: [QUICK_REACTION_EMOJIS.map((emoji) => {
								const selected = (messageReactions[contextMenuMsg.id]?.[currentUser.id] ?? contextMenuMsg.reactions?.[currentUser.id]) === emoji;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									"aria-label": emoji,
									onClick: () => {
										handleToggleMessageReaction(contextMenuMsg.id, emoji);
										setContextMenuMsg(null);
									},
									className: `w-10 h-10 rounded-full flex items-center justify-center text-[22px] leading-none transition-all active:scale-125 ${selected ? "bg-[#167BE0]/12 ring-2 ring-[#167BE0] scale-105" : "hover:bg-slate-200/70"}`,
									children: emoji
								}, emoji);
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-label": "+",
								onClick: () => setReactionPickerExpanded((prev) => !prev),
								className: `w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${reactionPickerExpanded ? "bg-[#167BE0] text-white" : "bg-slate-200/80 text-slate-600 hover:bg-slate-300/80"}`,
								children: reactionPickerExpanded ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronUp, { className: "w-4 h-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "w-4 h-4" })
							})]
						}), reactionPickerExpanded && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex items-center justify-between gap-1 pt-1.5 border-t border-slate-200/70",
							children: EXTRA_REACTION_EMOJIS.map((emoji) => {
								const selected = (messageReactions[contextMenuMsg.id]?.[currentUser.id] ?? contextMenuMsg.reactions?.[currentUser.id]) === emoji;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									"aria-label": emoji,
									onClick: () => {
										handleToggleMessageReaction(contextMenuMsg.id, emoji);
										setContextMenuMsg(null);
									},
									className: `w-9 h-9 rounded-full flex items-center justify-center text-[20px] leading-none transition-all active:scale-125 ${selected ? "bg-[#167BE0]/12 ring-2 ring-[#167BE0] scale-105" : "hover:bg-slate-200/70"}`,
									children: emoji
								}, emoji);
							})
						})]
					}), contextMenuMsg.viewOnce ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "divide-y divide-slate-100",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => handleDeleteSingleMessage(contextMenuMsg),
							className: "w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-rose-600 hover:bg-rose-50 rounded-xl",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionDelete })]
						})
					}) : contextMenuMsg.type === "image" || contextMenuMsg.type === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "divide-y divide-slate-100",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									const m = contextMenuMsg;
									setContextMenuMsg(null);
									handleDownloadMediaToDevice(m);
								},
								className: "w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-4 h-4 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.downloadFile })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									const m = contextMenuMsg;
									setContextMenuMsg(null);
									handleShareMedia(m);
								},
								className: "w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Share2, { className: "w-4 h-4 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionShare })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									const m = contextMenuMsg;
									setContextMenuMsg(null);
									setForwardMsg(m);
								},
								className: "w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Forward, { className: "w-4 h-4 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionForward })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => handleDeleteSingleMessage(contextMenuMsg),
								className: "w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-rose-600 hover:bg-rose-50 rounded-xl",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionDelete })]
							})
						]
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "divide-y divide-slate-100",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									const m = contextMenuMsg;
									setContextMenuMsg(null);
									triggerStartReply(m);
								},
								className: "w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CornerUpLeft, { className: "w-4 h-4 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionReply })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									const m = contextMenuMsg;
									setContextMenuMsg(null);
									handleCopyMessage(m);
								},
								className: "w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "w-4 h-4 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionCopy })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									const m = contextMenuMsg;
									setContextMenuMsg(null);
									setForwardMsg(m);
								},
								className: "w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-slate-900 hover:bg-slate-50 rounded-xl",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Forward, { className: "w-4 h-4 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionForward })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => handleDeleteSingleMessage(contextMenuMsg),
								className: "w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-rose-600 hover:bg-rose-50 rounded-xl",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionDelete })]
							})
						]
					})]
				})
			}),
			forwardMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4",
				onClick: () => setForwardMsg(null),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3 max-h-[75vh] flex flex-col",
					onClick: (e) => e.stopPropagation(),
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display font-bold text-base text-slate-900",
							children: t.chatRoom.forwardToTitle
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setForwardMsg(null),
							className: "p-1.5 rounded-full hover:bg-slate-100 text-slate-500",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100",
						children: contacts.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: Boolean(forwardingToId),
							onClick: () => handleForwardToPeer(c.user.id),
							className: "w-full py-2.5 px-2 flex items-center justify-between gap-3 text-start hover:bg-slate-50 rounded-xl",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-3 min-w-0",
								children: [c.isGroup ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "w-10 h-10 rounded-full bg-blue-50 text-[#167BE0] flex items-center justify-center shrink-0",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "w-5 h-5" })
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
									name: c.user.name,
									src: c.user.avatar,
									size: "sm"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-sm font-semibold text-slate-900 truncate",
										children: c.user.name
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-xs text-slate-500 truncate",
										dir: "ltr",
										children: c.user.phone
									})]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "px-3 py-1.5 rounded-full bg-[#167BE0] text-white text-xs font-semibold shrink-0",
								children: forwardingToId === c.user.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : t.chatRoom.sendNow
							})]
						}, c.user.id))
					})]
				})
			}),
			lightboxMedia && (() => {
				const albumItems = lightboxMedia.albumItems || [];
				const isAlbum = albumItems.length > 1;
				const albumIdx = lightboxMedia.albumIndex ?? 0;
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "fixed inset-0 z-50 bg-black/95 flex flex-col",
					onClick: () => {
						setLightboxMenuOpen(false);
						setLightboxMedia(null);
					},
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
							className: "relative h-14 px-3 flex items-center justify-between text-white shrink-0 pt-safe",
							onClick: (e) => e.stopPropagation(),
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										setLightboxMenuOpen(false);
										setLightboxMedia(null);
									},
									"aria-label": t.profilePage.sections.closeLabel,
									className: "w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-center min-w-0 px-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-xs font-semibold text-white truncate max-w-[180px] tabular-nums",
										children: isAlbum ? `${albumIdx + 1} / ${albumItems.length}` : lightboxMedia.kind === "video" ? t.chatRoom.videoLabel : t.chatRoom.photoLabel
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[10px] text-slate-300 uppercase",
										children: [lightboxMedia.msg.mediaQuality === "hd" ? t.chatRoom.qualityHd : t.chatRoom.qualityNormal, lightboxMedia.msg.fileSize ? ` · ${formatBytes(lightboxMedia.msg.fileSize)}` : ""]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-1.5 shrink-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => handleDownloadMediaToDevice(lightboxMedia.msg),
										"aria-label": t.chatRoom.downloadFile,
										title: t.chatRoom.downloadFile,
										className: "w-10 h-10 rounded-full bg-[#167BE0] hover:bg-[#1268C4] text-white flex items-center justify-center shadow-sm",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-4 h-4" })
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setLightboxMenuOpen((v) => !v),
										"aria-label": t.chatRoom.mediaActionsAria,
										className: "w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EllipsisVertical, { className: "w-5 h-5" })
									})]
								}),
								lightboxMenuOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "absolute end-3 top-14 z-20 w-48 rounded-2xl bg-white text-slate-900 shadow-2xl py-1.5 overflow-hidden",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => {
												setLightboxMenuOpen(false);
												handleDownloadMediaToDevice(lightboxMedia.msg);
											},
											className: "w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-slate-50 text-start",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-4 h-4 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.downloadFile })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => {
												setLightboxMenuOpen(false);
												handleShareMedia(lightboxMedia.msg);
											},
											className: "w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-slate-50 text-start",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Share2, { className: "w-4 h-4 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionShare })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => {
												setLightboxMenuOpen(false);
												setForwardMsg(lightboxMedia.msg);
											},
											className: "w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-slate-50 text-start",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Forward, { className: "w-4 h-4 text-[#167BE0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionForward })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => handleDeleteSingleMessage(lightboxMedia.msg),
											className: "w-full px-4 py-2.5 text-sm font-medium flex items-center gap-3 hover:bg-rose-50 text-rose-600 text-start",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.actionDelete })]
										})
									]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "relative flex-1 flex items-center justify-center p-4 min-h-0",
							onClick: (e) => {
								e.stopPropagation();
								if (lightboxMenuOpen) setLightboxMenuOpen(false);
							},
							onTouchStart: (e) => {
								if (!isAlbum || e.touches.length !== 1) return;
								lightboxTouchStartRef.current = {
									x: e.touches[0].clientX,
									y: e.touches[0].clientY
								};
							},
							onTouchEnd: (e) => {
								if (!isAlbum || !lightboxTouchStartRef.current || e.changedTouches.length !== 1) return;
								const dx = e.changedTouches[0].clientX - lightboxTouchStartRef.current.x;
								const dy = e.changedTouches[0].clientY - lightboxTouchStartRef.current.y;
								lightboxTouchStartRef.current = null;
								if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
									if (dx < 0 && albumIdx < albumItems.length - 1) navigateAlbumLightbox(albumIdx + 1);
									else if (dx > 0 && albumIdx > 0) navigateAlbumLightbox(albumIdx - 1);
								}
							},
							children: [
								isAlbum && albumIdx > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: (e) => {
										e.stopPropagation();
										navigateAlbumLightbox(albumIdx - 1);
									},
									"aria-label": "Previous",
									className: "absolute start-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronLeft, { className: "w-5 h-5" })
								}),
								lightboxMedia.loading || !lightboxMedia.src ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex flex-col items-center gap-2 text-white/80",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "w-8 h-8 animate-spin" })
								}) : lightboxMedia.kind === "image" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
									src: lightboxMedia.src,
									alt: lightboxMedia.msg.fileName || t.chatRoom.photoLabel,
									className: "max-h-full max-w-full rounded-xl object-contain"
								}, lightboxMedia.msg.id) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
									src: lightboxMedia.src,
									controls: true,
									autoPlay: true,
									playsInline: true,
									className: "max-h-full max-w-full rounded-xl object-contain"
								}, lightboxMedia.msg.id),
								isAlbum && albumIdx < albumItems.length - 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: (e) => {
										e.stopPropagation();
										navigateAlbumLightbox(albumIdx + 1);
									},
									"aria-label": "Next",
									className: "absolute end-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-xs",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronRight, { className: "w-5 h-5" })
								})
							]
						}),
						isAlbum && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "px-3 py-2 bg-black/75 border-t border-white/10 flex items-center justify-center gap-2 overflow-x-auto no-scrollbar shrink-0",
							onClick: (e) => e.stopPropagation(),
							children: albumItems.map((it, idx) => {
								const thumbSrc = getMediaDataUrl(it);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => navigateAlbumLightbox(idx),
									className: `relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${idx === albumIdx ? "border-[#167BE0] scale-105 opacity-100" : "border-transparent opacity-60 hover:opacity-90"}`,
									children: [thumbSrc ? it.type === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
										src: thumbSrc,
										muted: true,
										playsInline: true,
										preload: "metadata",
										className: "w-full h-full object-cover"
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
										src: thumbSrc,
										alt: "",
										className: "w-full h-full object-cover"
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "w-full h-full bg-slate-800 text-white/70 flex items-center justify-center",
										children: it.type === "video" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Video, { className: "w-4 h-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image$1, { className: "w-4 h-4" })
									}), it.type === "video" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "absolute inset-0 flex items-center justify-center bg-black/25 text-white",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "w-3.5 h-3.5 fill-current" })
									})]
								}, it.id);
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-2.5 pb-safe bg-black/75 border-t border-white/10 flex items-center justify-between gap-3 text-white shrink-0",
							onClick: (e) => e.stopPropagation(),
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2 min-w-0 text-xs text-slate-200",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "w-3.5 h-3.5 text-sky-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate",
									children: (() => {
										const expAt = lightboxMedia.msg.expiresAt ?? lightboxMedia.msg.createdAt + 2592e6;
										const daysLeft = Math.max(1, Math.ceil((expAt - Date.now()) / 864e5));
										return `${t.chatRoom.mediaRetention30dNotice} (${daysLeft} ${t.chatRoom.mediaDaysLeftSuffix})`;
									})()
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => handleDownloadMediaToDevice(lightboxMedia.msg),
								className: "px-3 py-1.5 rounded-xl bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.downloadFile })]
							})]
						})
					]
				});
			})(),
			viewOnceViewer && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "fixed inset-0 z-[60] bg-black flex flex-col select-none sur-view-once-protected",
				onContextMenu: (e) => e.preventDefault(),
				onDragStart: (e) => e.preventDefault(),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
						className: "h-14 px-3 flex items-center justify-between text-white shrink-0 pt-safe",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: handleCloseViewOnceViewer,
								"aria-label": t.profilePage.sections.closeLabel,
								className: "w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-5 h-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white/90 text-xs font-semibold",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewOnceIcon, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.viewOnce })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "w-10 h-10" })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex-1 flex items-center justify-center p-4 min-h-0 relative",
						children: [viewOnceViewer.kind === "image" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
							src: viewOnceViewer.src,
							alt: t.chatRoom.viewOnce,
							draggable: false,
							onContextMenu: (e) => e.preventDefault(),
							className: `max-h-full max-w-full rounded-xl object-contain pointer-events-none select-none transition-all ${viewOnceShielded ? "blur-3xl opacity-10" : ""}`
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
							src: viewOnceViewer.src,
							autoPlay: true,
							playsInline: true,
							controls: true,
							controlsList: "nodownload noplaybackrate",
							disablePictureInPicture: true,
							onEnded: handleCloseViewOnceViewer,
							onContextMenu: (e) => e.preventDefault(),
							className: `max-h-full max-w-full rounded-xl object-contain transition-all ${viewOnceShielded ? "blur-3xl opacity-10" : ""}`
						}), viewOnceShielded && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setViewOnceShielded(false),
							className: "absolute inset-0 bg-black/85 flex flex-col items-center justify-center gap-2 text-white p-6 text-center",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "w-10 h-10 text-amber-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-sm font-semibold",
								children: t.chatRoom.viewOnceProtectedNotice
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "px-4 py-3 text-center text-[11.5px] text-white/75 flex items-center justify-center gap-1.5 pb-safe",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "w-3.5 h-3.5 text-sky-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.chatRoom.viewOnceProtectedNotice })]
					})
				]
			}),
			isPrivacyChat && privacyScreenShielded && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: () => setPrivacyScreenShielded(false),
				className: "fixed inset-0 z-[95] bg-[#0B0F17]/95 backdrop-blur-2xl flex flex-col items-center justify-center gap-3 text-white p-6 text-center",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "w-16 h-16 rounded-2xl bg-slate-800/90 border border-slate-700 flex items-center justify-center",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "w-8 h-8 text-amber-400" })
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-base font-semibold",
						children: t.chatRoom.privacyChatBanner
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-xs text-slate-300 max-w-xs",
						children: t.chatRoom.viewOnceProtectedNotice
					})
				]
			})
		]
	});
}
export { ChatRoom };
