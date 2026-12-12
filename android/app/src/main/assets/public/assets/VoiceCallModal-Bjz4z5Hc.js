import { B as useBackHandler, H as require_jsx_runtime, Ot as createLucideIcon, R as Avatar, X as TRANSLATIONS, ft as Mic, kt as require_react, nt as Video, v as startCallRingback } from "./index-BKxSbadV.js";
import { t as Volume2 } from "./volume-2-BjqaEB6n.js";
import { t as Wifi } from "./wifi-wE-bER25.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var MicOff = createLucideIcon("mic-off", [
	["path", {
		d: "M12 19v3",
		key: "npa21l"
	}],
	["path", {
		d: "M15 9.34V5a3 3 0 0 0-5.68-1.33",
		key: "1gzdoj"
	}],
	["path", {
		d: "M16.95 16.95A7 7 0 0 1 5 12v-2",
		key: "cqa7eg"
	}],
	["path", {
		d: "M18.89 13.23A7 7 0 0 0 19 12v-2",
		key: "16hl24"
	}],
	["path", {
		d: "m2 2 20 20",
		key: "1ooewy"
	}],
	["path", {
		d: "M9 9v3a3 3 0 0 0 5.12 2.12",
		key: "r2i35w"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var PhoneOff = createLucideIcon("phone-off", [
	["path", {
		d: "M10.1 13.9a14 14 0 0 0 3.732 2.668 1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2 18 18 0 0 1-12.728-5.272",
		key: "1wngk7"
	}],
	["path", {
		d: "M22 2 2 22",
		key: "y4kqgn"
	}],
	["path", {
		d: "M4.76 13.582A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 .244.473",
		key: "10hv5p"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var VideoOff = createLucideIcon("video-off", [
	["path", {
		d: "M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196",
		key: "w8jjjt"
	}],
	["path", {
		d: "M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2",
		key: "1xawa7"
	}],
	["path", {
		d: "m2 2 20 20",
		key: "1ooewy"
	}]
]);
// src/components/VoiceCallModal.tsx
var import_react = require_react();
var import_jsx_runtime = require_jsx_runtime();
function VoiceCallModal({ peer, callType = "audio", language, lowDataMode, callSoundEnabled = true, callRingtone = "sur_chime", vibrationEnabled = true, onClose }) {
	const t = TRANSLATIONS[language];
	const [muted, setMuted] = (0, import_react.useState)(false);
	const [speaker, setSpeaker] = (0, import_react.useState)(false);
	const [cameraOff, setCameraOff] = (0, import_react.useState)(false);
	const [elapsed, setElapsed] = (0, import_react.useState)(0);
	const videoRef = (0, import_react.useRef)(null);
	const streamRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		if (!peer) {
			setElapsed(0);
			setCameraOff(false);
			if (streamRef.current) {
				streamRef.current.getTracks().forEach((tr) => tr.stop());
				streamRef.current = null;
			}
			return;
		}
		const timer = setInterval(() => {
			setElapsed((prev) => prev + 1);
		}, 1e3);
		let active = true;
		if (callType === "video" && navigator.mediaDevices?.getUserMedia) navigator.mediaDevices.getUserMedia({
			video: true,
			audio: false
		}).then((stream) => {
			if (!active) {
				stream.getTracks().forEach((tr) => tr.stop());
				return;
			}
			streamRef.current = stream;
			if (videoRef.current) {
				videoRef.current.srcObject = stream;
				videoRef.current.play().catch(() => {});
			}
		}).catch(() => {});
		return () => {
			active = false;
			clearInterval(timer);
			if (streamRef.current) {
				streamRef.current.getTracks().forEach((tr) => tr.stop());
				streamRef.current = null;
			}
		};
	}, [peer, callType]);
	(0, import_react.useEffect)(() => {
		if (!peer || elapsed >= 30) return;
		if (!callSoundEnabled && !vibrationEnabled) return;
		return startCallRingback(callRingtone, callSoundEnabled, vibrationEnabled);
	}, [
		peer,
		elapsed >= 30,
		callRingtone,
		callSoundEnabled,
		vibrationEnabled
	]);
	const onCloseRef = (0, import_react.useRef)(onClose);
	onCloseRef.current = onClose;
	(0, import_react.useEffect)(() => {
		if (!peer || elapsed < 30) return;
		onCloseRef.current(true);
	}, [peer, elapsed]);
	useBackHandler(Boolean(peer), () => onClose(true), 70);
	if (!peer) return null;
	const mins = Math.floor(elapsed / 60);
	const secs = elapsed % 60;
	const formatted = `${mins}:${secs < 10 ? "0" : ""}${secs}`;
	const handleEndCall = () => {
		onClose(true);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "fixed inset-0 z-50 bg-[linear-gradient(180deg,#1268C4_0%,#167BE0_52%,#167BE0_100%)] text-white flex flex-col items-center justify-between px-6 py-10 pt-safe pb-safe overflow-hidden",
		children: [
			callType === "video" && !cameraOff && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
				ref: videoRef,
				autoPlay: true,
				playsInline: true,
				muted: true,
				className: "absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative z-10 text-center space-y-2 pt-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-xs font-medium text-blue-100 inline-flex items-center gap-1.5 bg-black/15 px-3 py-1 rounded-full",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wifi, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: callType === "video" ? t.callModal.videoCalling : lowDataMode ? t.callModal.lowBandwidthAudio : t.callModal.calling })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm font-medium text-blue-100 tabular-nums",
					dir: "ltr",
					children: peer.phone
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative z-10 flex flex-col items-center gap-4 text-center",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "p-1.5 rounded-full bg-white/15",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
						name: peer.name,
						src: peer.avatar,
						size: "xl"
					})
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "font-display font-bold text-2xl text-white",
					children: peer.name
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-sm text-blue-100 mt-1 tabular-nums",
					children: [
						callType === "video" ? t.callModal.videoCalling : t.callModal.calling,
						" ",
						"· ",
						formatted
					]
				})] })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative z-10 w-full max-w-sm flex items-center justify-around pb-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setMuted((v) => !v),
						className: `flex flex-col items-center gap-1.5 min-w-[58px] ${muted ? "text-white" : "text-blue-100"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `w-13 h-13 rounded-full flex items-center justify-center transition-colors ${muted ? "bg-white text-[#167BE0]" : "bg-white/15 hover:bg-white/25"}`,
							children: muted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MicOff, { className: "w-5 h-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mic, { className: "w-5 h-5" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-xs font-medium",
							children: t.callModal.mute
						})]
					}),
					callType === "video" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setCameraOff((v) => !v),
						className: `flex flex-col items-center gap-1.5 min-w-[58px] ${cameraOff ? "text-white" : "text-blue-100"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `w-13 h-13 rounded-full flex items-center justify-center transition-colors ${cameraOff ? "bg-white text-[#167BE0]" : "bg-white/15 hover:bg-white/25"}`,
							children: cameraOff ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(VideoOff, { className: "w-5 h-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Video, { className: "w-5 h-5" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-xs font-medium",
							children: t.callModal.camera
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: handleEndCall,
						className: "flex flex-col items-center gap-1.5 min-w-[58px]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "w-15 h-15 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg transition-colors",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PhoneOff, { className: "w-6 h-6" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-xs font-medium text-white",
							children: t.callModal.endCall
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setSpeaker((v) => !v),
						className: `flex flex-col items-center gap-1.5 min-w-[58px] ${speaker ? "text-white" : "text-blue-100"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `w-13 h-13 rounded-full flex items-center justify-center transition-colors ${speaker ? "bg-white text-[#167BE0]" : "bg-white/15 hover:bg-white/25"}`,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Volume2, { className: "w-5 h-5" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-xs font-medium",
							children: t.callModal.speaker
						})]
					})
				]
			})
		]
	});
}
export { VoiceCallModal };
