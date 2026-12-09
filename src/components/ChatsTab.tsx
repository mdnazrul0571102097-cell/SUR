import {
  FileText,
  Image as ImageIcon,
  MapPin,
  Mic,
  Phone,
  PhoneMissed,
  Plus,
  UserCheck,
  Users,
  Video,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { getLocaleForLanguage, TRANSLATIONS } from "../i18n/translations";
import type { ContactItem, LanguageCode, User } from "../types/chat";

interface ChatsTabProps {
  contacts: ContactItem[];
  activePeerId: string | null;
  language: LanguageCode;
  onSelectChat: (peerId: string) => void;
  onStartCall: (peer: User) => void;
  onOpenPlusMenu: () => void;
}

function formatChatDayOrTime(ts: number, locale: string): string {
  const date = new Date(ts);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  }
  const diffDays = Math.floor((now.getTime() - date.getTime()) / 86400000);
  if (diffDays < 7) {
    return date.toLocaleDateString(locale, { weekday: "short" });
  }
  return date.toLocaleDateString(locale, { month: "short", day: "numeric" });
}

export function ChatsTab({
  contacts,
  activePeerId,
  language,
  onSelectChat,
  onStartCall,
  onOpenPlusMenu,
}: ChatsTabProps) {
  const t = TRANSLATIONS[language];
  const locale = getLocaleForLanguage(language);

  return (
    <div className="relative flex-1 flex flex-col min-h-0 bg-white">
      {/* Only All Chats Title (top search bar removed) */}
      <div className="px-4 pt-3.5 pb-1.5">
        <h2 className="font-display font-bold text-[18px] text-slate-900 tracking-tight">
          {t.chats.allChats}
        </h2>
      </div>

      {/* Scrollable Chat List */}
      <div className="flex-1 overflow-y-auto sur-scroll divide-y divide-slate-100 pb-20 md:pb-20">
        {contacts.length === 0 ? (
          <div className="px-6 py-16 text-center space-y-2">
            <p className="font-display font-semibold text-base text-slate-800">
              {t.chats.emptyTitle}
            </p>
            <p className="text-sm text-slate-500 max-w-xs mx-auto">
              {t.chats.emptySubtitle}
            </p>
          </div>
        ) : (
          contacts.map((item) => {
            const isSelected = activePeerId === item.user.id;
            const msg = item.lastMessage;

            return (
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
                className={`w-full min-h-[70px] px-4 py-2.5 flex items-center gap-3 cursor-pointer transition-colors ${
                  isSelected
                    ? "bg-blue-50/70"
                    : "hover:bg-slate-50 active:bg-slate-100"
                }`}
              >
                {/* Left Avatar */}
                {item.isGroup ? (
                  <div className="w-12 h-12 rounded-full bg-[#167BE0] text-white flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                ) : (
                  <div className="shrink-0">
                    <Avatar
                      name={item.user.name}
                      src={item.user.avatar}
                      size="md"
                      online={item.user.online}
                    />
                  </div>
                )}

                {/* Middle Name + Last Message */}
                <div className="flex-1 min-w-0">
                  <div className="font-display font-semibold text-[15.5px] text-slate-900 truncate">
                    {item.user.name}
                  </div>
                  <div className="text-[13px] text-slate-500 truncate mt-0.5">
                    {msg ? (
                      msg.type === "voice" ? (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Mic className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                          <span>
                            {t.chats.voiceMessagePreview}
                            {msg.durationSec ? ` · ${msg.durationSec}s` : ""}
                          </span>
                        </span>
                      ) : msg.type === "missed_call" ? (
                        <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
                          <PhoneMissed className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {msg.callType === "video"
                              ? t.chatRoom.missedVideoCall
                              : t.chatRoom.missedAudioCall}
                          </span>
                        </span>
                      ) : msg.type === "image" ? (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <ImageIcon className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                          <span>{t.chatRoom.attachGallery}</span>
                        </span>
                      ) : msg.type === "video" ? (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Video className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                          <span>Video</span>
                        </span>
                      ) : msg.type === "file" ? (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <FileText className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                          <span className="truncate">{msg.fileName || t.chatRoom.attachFile}</span>
                        </span>
                      ) : msg.type === "location" ? (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{t.chatRoom.attachLocation}</span>
                        </span>
                      ) : msg.type === "contact" ? (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <UserCheck className="w-3.5 h-3.5 text-[#167BE0] shrink-0" />
                          <span className="truncate">{msg.text || t.chatRoom.attachContacts}</span>
                        </span>
                      ) : (
                        <span>{msg.text}</span>
                      )
                    ) : (
                      <span className="text-slate-400">
                        {item.user.status || item.user.phone}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right: Time/Day + Unread Blue Circle + Unboxed Blue Call Icon */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex flex-col items-end justify-center gap-1 min-w-[46px]">
                    <span className="text-[11.5px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
                      {msg ? formatChatDayOrTime(msg.createdAt, locale) : ""}
                    </span>
                    {item.unreadCount > 0 ? (
                      <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#167BE0] text-white text-[10px] leading-none font-bold flex items-center justify-center tabular-nums">
                        {item.unreadCount > 99 ? "99+" : item.unreadCount}
                      </span>
                    ) : (
                      <span className="h-[16px]" aria-hidden="true" />
                    )}
                  </div>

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
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* WhatsApp-style Floating Blue + Action Button */}
      <button
        type="button"
        aria-label="New chat or contact"
        onClick={onOpenPlusMenu}
        className="fixed bottom-[62px] end-4 md:absolute md:bottom-5 md:end-4 z-30 w-14 h-14 rounded-full bg-[#167BE0] hover:bg-[#1268C4] active:scale-95 text-white shadow-lg shadow-[#167BE0]/28 flex items-center justify-center transition-all"
      >
        <Plus className="w-7 h-7" strokeWidth={2.4} />
      </button>
    </div>
  );
}
