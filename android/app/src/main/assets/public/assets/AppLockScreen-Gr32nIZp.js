import { $ as normalizePatternSequence, C as PatternLockGrid, O as require_jsx_runtime, Y as clearLocalAppLock, en as Delete, ln as require_react, qt as Lock, tt as verifyAppLockSecret } from "./index-BhyPLMv6.js";
import { t as ShieldAlert } from "./shield-alert-CrGgnBsA.js";
// src/components/AppLockScreen.tsx
var import_react = require_react();
var import_jsx_runtime = require_jsx_runtime();
function AppLockScreen({ user, method, expectedDigest, t, onUnlock, onForgotLogout }) {
	const s = t.profilePage.sections;
	const [pin, setPin] = (0, import_react.useState)("");
	const [patternNodes, setPatternNodes] = (0, import_react.useState)([]);
	const [error, setError] = (0, import_react.useState)("");
	const [checking, setChecking] = (0, import_react.useState)(false);
	const [forgotOpen, setForgotOpen] = (0, import_react.useState)(false);
	const [loggingOut, setLoggingOut] = (0, import_react.useState)(false);
	const attemptVerify = async (secret) => {
		if (!secret || checking) return;
		setChecking(true);
		setError("");
		try {
			if (await verifyAppLockSecret(user.id, secret, expectedDigest)) {
				setPin("");
				setPatternNodes([]);
				onUnlock();
			} else {
				setError(s.wrongSecretError);
				if (method === "pattern") setTimeout(() => setPatternNodes([]), 450);
			}
		} finally {
			setChecking(false);
		}
	};
	const handleDigitTap = (digit) => {
		if (checking || pin.length >= 6) return;
		setError("");
		setPin((prev) => `${prev}${digit}`);
	};
	const handleBackspace = () => {
		if (checking) return;
		setError("");
		setPin((prev) => prev.slice(0, -1));
	};
	const handleConfirmForgot = async () => {
		if (loggingOut) return;
		setLoggingOut(true);
		try {
			clearLocalAppLock(user.id);
			await onForgotLogout();
		} finally {
			setLoggingOut(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed inset-0 z-[110] bg-[#167BE0] flex flex-col items-center justify-center px-5 py-6 overflow-y-auto",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "w-full max-w-[340px] flex flex-col items-center",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "w-16 h-16 rounded-full border-2 border-white flex items-center justify-center mb-3 bg-[#167BE0]",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "font-display font-extrabold text-xl tracking-tight text-white",
						children: "SUR"
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "text-center mb-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "inline-flex items-center gap-1.5 text-white font-semibold text-base",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, { className: "w-4 h-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: s.enterToUnlock })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-xs text-white/85 mt-1 truncate max-w-[280px]",
						children: [
							user.name,
							" ·",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								dir: "ltr",
								className: "tabular-nums ltr-isolate",
								children: user.phone
							})
						]
					})]
				}),
				!forgotOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full bg-white rounded-2xl p-4 shadow-lg border border-white/20 space-y-3.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs font-medium text-slate-600 text-center",
							children: method === "pattern" ? s.unlockWithPattern : s.unlockWithPin
						}),
						method === "pin" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									dir: "ltr",
									inputMode: "numeric",
									maxLength: 6,
									value: pin,
									onChange: (e) => {
										setError("");
										setPin(e.target.value.replace(/\D/g, "").slice(0, 6));
									},
									onKeyDown: (e) => {
										if (e.key === "Enter" && pin.length >= 4) attemptVerify(pin);
									},
									placeholder: s.enterPin,
									className: "w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-base font-semibold tracking-[0.3em] text-slate-900 outline-none focus:border-[#167BE0] focus:bg-white ltr-isolate"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									dir: "ltr",
									className: "grid grid-cols-3 gap-2 max-w-[230px] mx-auto",
									children: [
										[
											"1",
											"2",
											"3",
											"4",
											"5",
											"6",
											"7",
											"8",
											"9"
										].map((d) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => handleDigitTap(d),
											className: "h-10 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-sm font-semibold text-slate-800 transition",
											children: d
										}, d)),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => {
												setPin("");
												setError("");
											},
											className: "h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-600",
											children: "C"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => handleDigitTap("0"),
											className: "h-10 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-sm font-semibold text-slate-800 transition",
											children: "0"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: handleBackspace,
											"aria-label": s.backspaceAria,
											className: "h-10 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 flex items-center justify-center text-slate-700 transition",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Delete, { className: "w-4 h-4" })
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: pin.length < 4 || checking,
									onClick: () => void attemptVerify(pin),
									className: `w-full h-10 rounded-xl text-sm font-semibold transition ${pin.length >= 4 ? "bg-[#167BE0] text-white hover:bg-[#146DC8]" : "bg-slate-200 text-slate-400 cursor-not-allowed"}`,
									children: s.unlockBtn
								})
							]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PatternLockGrid, {
								nodes: patternNodes,
								onNodesChange: (n) => {
									setError("");
									setPatternNodes(n);
								},
								onComplete: (completed) => {
									if (completed.length >= 4) attemptVerify(normalizePatternSequence(completed));
									else {
										setError(s.patternTooShort);
										setTimeout(() => setPatternNodes([]), 450);
									}
								},
								error: Boolean(error),
								disabled: checking
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px] text-slate-500 text-center",
								children: s.drawPatternPrompt
							})]
						}),
						error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs font-medium text-rose-600 text-center",
							children: error
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "pt-1 text-center",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									setError("");
									setForgotOpen(true);
								},
								className: "text-xs font-semibold text-[#167BE0] hover:underline",
								children: s.forgotLockBtn
							})
						})
					]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full bg-white rounded-2xl p-4 shadow-lg border border-white/20 space-y-3 text-center",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "w-5 h-5" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "text-sm font-bold text-slate-900",
							children: s.forgotLockConfirmTitle
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-slate-600 leading-relaxed",
							children: s.forgotLockConfirmDesc
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex gap-2.5 pt-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: loggingOut,
								onClick: () => setForgotOpen(false),
								className: "flex-1 h-9.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition",
								children: s.no
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: loggingOut,
								onClick: () => void handleConfirmForgot(),
								className: "flex-1 h-9.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition",
								children: s.forgotLockConfirmAction
							})]
						})
					]
				})
			]
		})
	});
}
export { AppLockScreen };
