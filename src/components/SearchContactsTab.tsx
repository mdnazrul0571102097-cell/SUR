import { useEffect, useMemo, useRef, useState } from "react";
import { Phone, Search, UserPlus, Users, X } from "lucide-react";
import { Avatar } from "./Avatar";
import { TRANSLATIONS } from "../i18n/translations";
import { dbService } from "../services/dbService";
import { getVisibleAvatar, isTargetOnlineVisible } from "../utils/privacy";
import type { ContactItem, LanguageCode, User } from "../types/chat";

interface SearchContactsTabProps {
  token: string;
  currentUserId?: string;
  contacts: ContactItem[];
  hiddenIds?: string[];
  language: LanguageCode;
  onSelectChat: (peerId: string) => void;
  onOpenUser?: (user: User) => void;
  onStartCall: (peer: User) => void;
  onRefreshContacts: () => void;
  onBackToChats: () => void;
}

export function SearchContactsTab({
  token,
  currentUserId,
  contacts,
  hiddenIds = [],
  language,
  onSelectChat,
  onOpenUser,
  onStartCall,
  onRefreshContacts,
}: SearchContactsTabProps) {
  const t = TRANSLATIONS[language];
  const [query, setQuery] = useState("");
  const [globalMatches, setGlobalMatches] = useState<User[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, []);

  const directContacts = useMemo(
    () => contacts.filter((c) => !c.isGroup),
    [contacts]
  );
  const groupContacts = useMemo(
    () => contacts.filter((c) => c.isGroup),
    [contacts]
  );

  const filteredContacts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (item) =>
        (item.user.name || "").toLowerCase().includes(q) ||
        (item.user.phone || "").toLowerCase().includes(q) ||
        (item.user.status || "").toLowerCase().includes(q)
    );
  }, [contacts, query]);

  useEffect(() => {
    const digits = query.replace(/\D/g, "");
    if (digits.length < 4) {
      setGlobalMatches([]);
      return;
    }
    let active = true;
    const hiddenSet = new Set(hiddenIds);
    const existingIds = new Set(directContacts.map((c) => c.user.id));
    dbService
      .searchUsersByPhone(token, query.trim())
      .then((users) => {
        if (!active) return;
        setGlobalMatches(
          users.filter((u) => !existingIds.has(u.id) && !hiddenSet.has(u.id))
        );
      })
      .catch(() => {
        if (active) setGlobalMatches([]);
      });
    return () => {
      active = false;
    };
  }, [query, token, directContacts, hiddenIds]);

  const handleAddAndChat = async (user: User) => {
    try {
      if (onOpenUser) {
        onOpenUser(user);
        return;
      }
      await dbService.addContact(token, user.id);
      onRefreshContacts();
      onSelectChat(user.id);
    } catch {
      // Ignore transient error
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white">
      {/* Centered Search Bar (No Blue Header) */}
      <div className="bg-white pt-safe border-b border-slate-100 shrink-0">
        <div className="px-4 py-3 flex items-center justify-center">
          <div className="relative w-full max-w-md mx-auto flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute start-3.5 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchTab.searchPlaceholder}
            className="w-full h-11 ps-10 pe-10 rounded-full bg-slate-100 border border-slate-200/80 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#167BE0]/50 focus:outline-none transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label={t.searchTab.clearAria}
              className="absolute end-2.5 p-1 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
            )}
          </div>
        </div>
      </div>

      {/* Contact List Below */}
      <div className="flex-1 overflow-y-auto sur-scroll pb-16 md:pb-4">
        <div className="px-4 pt-3.5 pb-1.5 flex items-center justify-between">
          <h2 className="font-display font-bold text-xs text-slate-500 tracking-wide">
            {t.searchTab.allContacts} · {filteredContacts.length}
          </h2>
          {groupContacts.length > 0 && !query.trim() && (
            <span className="text-xs text-slate-400">
              {directContacts.length} {t.searchTab.contactsCountLabel}
            </span>
          )}
        </div>

        {filteredContacts.length === 0 && globalMatches.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">
            {t.searchTab.noResults}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredContacts.map((item) => (
              <div
                key={item.user.id}
                onClick={() => onSelectChat(item.user.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectChat(item.user.id);
                  }
                }}
                className="w-full min-h-[66px] px-4 py-2.5 flex items-center gap-3 cursor-pointer hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                {item.isGroup ? (
                  <div className="w-12 h-12 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                ) : (
                  <Avatar
                    name={item.user.name}
                    src={getVisibleAvatar(item.user, currentUserId, item.isGroup)}
                    size="md"
                    online={isTargetOnlineVisible(item.user, currentUserId, item.isGroup)}
                  />
                )}

                <div className="flex-1 min-w-0">
                  <div className="font-display font-semibold text-[15px] text-slate-900 truncate">
                    {item.user.name}
                  </div>
                  <div
                    className="text-xs text-slate-500 truncate mt-0.5 tabular-nums"
                    dir={item.isGroup ? undefined : "ltr"}
                  >
                    {item.isGroup
                      ? (() => {
                          const safePhone =
                            typeof item.user.phone === "string" ? item.user.phone : "";
                          const m = safePhone.trim().match(/^(\d+)\s+members$/i);
                          return m
                            ? `${m[1]} ${t.chats.membersCountLabel}`
                            : safePhone;
                        })()
                      : item.user.phone || ""}
                  </div>
                </div>

                {!item.isGroup && (
                  <button
                    type="button"
                    aria-label={`${t.chats.callAction} ${item.user.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartCall(item.user);
                    }}
                    className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-full text-[#167BE0] hover:bg-blue-50 active:scale-95 shrink-0 transition-all"
                  >
                    <Phone className="w-[20px] h-[20px] fill-current" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {globalMatches.length > 0 && (
          <div className="mt-2 border-t border-slate-100">
            <div className="px-4 pt-3 pb-1.5">
              <h3 className="font-display font-bold text-xs text-slate-500 tracking-wide">
                {t.searchTab.globalResults}
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {globalMatches.map((user) => (
                <div
                  key={user.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={user.name}
                      src={getVisibleAvatar(user, currentUserId, false)}
                      size="md"
                      online={isTargetOnlineVisible(user, currentUserId, false)}
                    />
                    <div className="min-w-0">
                      <div className="font-display font-semibold text-sm text-slate-900 truncate">
                        {user.name}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                        {user.phone}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAddAndChat(user)}
                    className="min-h-[36px] px-3 rounded-lg bg-[#167BE0] hover:bg-[#1268C4] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{t.searchTab.addAndChat}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
