import { Et as X, It as Phone, Nt as Search, Ot as Users, _t as getVisibleAvatar, b as Avatar, d as dbService, kt as UserPlus, on as require_react, vt as isTargetOnlineVisible, w as require_jsx_runtime, xt as TRANSLATIONS } from "./index-ZGbNHmJ3.js";
// src/components/SearchContactsTab.tsx
var import_react = require_react();
var import_jsx_runtime = require_jsx_runtime();
function SearchContactsTab({ token, currentUserId, contacts, hiddenIds = [], language, onSelectChat, onOpenUser, onStartCall, onRefreshContacts }) {
	const t = TRANSLATIONS[language];
	const [query, setQuery] = (0, import_react.useState)("");
	const [globalMatches, setGlobalMatches] = (0, import_react.useState)([]);
	const inputRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		const timer = setTimeout(() => {
			inputRef.current?.focus();
		}, 60);
		return () => clearTimeout(timer);
	}, []);
	const directContacts = (0, import_react.useMemo)(() => contacts.filter((c) => !c.isGroup), [contacts]);
	const groupContacts = (0, import_react.useMemo)(() => contacts.filter((c) => c.isGroup), [contacts]);
	const filteredContacts = (0, import_react.useMemo)(() => {
		const q = query.trim().toLowerCase();
		if (!q) return contacts;
		return contacts.filter((item) => (item.user.name || "").toLowerCase().includes(q) || (item.user.phone || "").toLowerCase().includes(q) || (item.user.status || "").toLowerCase().includes(q));
	}, [contacts, query]);
	(0, import_react.useEffect)(() => {
		if (query.replace(/\D/g, "").length < 4) {
			setGlobalMatches([]);
			return;
		}
		let active = true;
		const hiddenSet = new Set(hiddenIds);
		const existingIds = new Set(directContacts.map((c) => c.user.id));
		dbService.searchUsersByPhone(token, query.trim()).then((users) => {
			if (!active) return;
			setGlobalMatches(users.filter((u) => !existingIds.has(u.id) && !hiddenSet.has(u.id)));
		}).catch(() => {
			if (active) setGlobalMatches([]);
		});
		return () => {
			active = false;
		};
	}, [
		query,
		token,
		directContacts,
		hiddenIds
	]);
	const handleAddAndChat = async (user) => {
		try {
			if (onOpenUser) {
				onOpenUser(user);
				return;
			}
			await dbService.addContact(token, user.id);
			onRefreshContacts();
			onSelectChat(user.id);
		} catch {}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex-1 flex flex-col min-h-0 bg-white",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "bg-white pt-safe border-b border-slate-100 shrink-0",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "px-4 py-3 flex items-center justify-center",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative w-full max-w-md mx-auto flex items-center",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "w-4 h-4 text-slate-400 absolute start-3.5 pointer-events-none" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							ref: inputRef,
							type: "text",
							autoFocus: true,
							value: query,
							onChange: (e) => setQuery(e.target.value),
							placeholder: t.searchTab.searchPlaceholder,
							className: "w-full h-11 ps-10 pe-10 rounded-full bg-slate-100 border border-slate-200/80 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#167BE0]/50 focus:outline-none transition-colors"
						}),
						query && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => {
								setQuery("");
								inputRef.current?.focus();
							},
							"aria-label": t.searchTab.clearAria,
							className: "absolute end-2.5 p-1 text-slate-400 hover:text-slate-600",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "w-4 h-4" })
						})
					]
				})
			})
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex-1 overflow-y-auto sur-scroll pb-16 md:pb-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "px-4 pt-3.5 pb-1.5 flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
						className: "font-display font-bold text-xs text-slate-500 tracking-wide",
						children: [
							t.searchTab.allContacts,
							" · ",
							filteredContacts.length
						]
					}), groupContacts.length > 0 && !query.trim() && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "text-xs text-slate-400",
						children: [
							directContacts.length,
							" ",
							t.searchTab.contactsCountLabel
						]
					})]
				}),
				filteredContacts.length === 0 && globalMatches.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "px-6 py-12 text-center text-sm text-slate-500",
					children: t.searchTab.noResults
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "divide-y divide-slate-100",
					children: filteredContacts.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						onClick: () => onSelectChat(item.user.id),
						role: "button",
						tabIndex: 0,
						onKeyDown: (e) => {
							if (e.key === "Enter" || e.key === " ") {
								e.preventDefault();
								onSelectChat(item.user.id);
							}
						},
						className: "w-full min-h-[66px] px-4 py-2.5 flex items-center gap-3 cursor-pointer hover:bg-slate-50 active:bg-slate-100 transition-colors",
						children: [
							item.isGroup ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "w-12 h-12 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "w-5 h-5" })
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
								name: item.user.name,
								src: getVisibleAvatar(item.user, currentUserId, item.isGroup),
								size: "md",
								online: isTargetOnlineVisible(item.user, currentUserId, item.isGroup)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex-1 min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-display font-semibold text-[15px] text-slate-900 truncate",
									children: item.user.name
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs text-slate-500 truncate mt-0.5 tabular-nums",
									dir: item.isGroup ? void 0 : "ltr",
									children: item.isGroup ? (() => {
										const safePhone = typeof item.user.phone === "string" ? item.user.phone : "";
										const m = safePhone.trim().match(/^(\d+)\s+members$/i);
										return m ? `${m[1]} ${t.chats.membersCountLabel}` : safePhone;
									})() : item.user.phone || ""
								})]
							}),
							!item.isGroup && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-label": `${t.chats.callAction} ${item.user.name}`,
								onClick: (e) => {
									e.stopPropagation();
									onStartCall(item.user);
								},
								className: "min-w-[40px] min-h-[44px] flex items-center justify-center rounded-full text-[#167BE0] hover:bg-blue-50 active:scale-95 shrink-0 transition-all",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Phone, { className: "w-[20px] h-[20px] fill-current" })
							})
						]
					}, item.user.id))
				}),
				globalMatches.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-2 border-t border-slate-100",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "px-4 pt-3 pb-1.5",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display font-bold text-xs text-slate-500 tracking-wide",
							children: t.searchTab.globalResults
						})
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "divide-y divide-slate-100",
						children: globalMatches.map((user) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "px-4 py-2.5 flex items-center justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-3 min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
									name: user.name,
									src: getVisibleAvatar(user, currentUserId, false),
									size: "md",
									online: isTargetOnlineVisible(user, currentUserId, false)
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-display font-semibold text-sm text-slate-900 truncate",
										children: user.name
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-xs text-slate-500 tabular-nums",
										dir: "ltr",
										children: user.phone
									})]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => void handleAddAndChat(user),
								className: "min-h-[36px] px-3 rounded-lg bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserPlus, { className: "w-3.5 h-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.searchTab.addAndChat })]
							})]
						}, user.id))
					})]
				})
			]
		})]
	});
}
export { SearchContactsTab };
