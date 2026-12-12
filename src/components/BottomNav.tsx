import { memo } from "react";
import { MessageSquare, Camera, Search } from "lucide-react";
import type { LanguageCode, TabKey } from "../types/chat";
import { TRANSLATIONS } from "../i18n/translations";

interface BottomNavProps {
  activeTab: TabKey;
  unreadTotal: number;
  language: LanguageCode;
  onChangeTab: (tab: TabKey) => void;
  desktopInline?: boolean;
}

export const BottomNav = memo(function BottomNav({
  activeTab,
  unreadTotal,
  language,
  onChangeTab,
  desktopInline = false,
}: BottomNavProps) {
  const t = TRANSLATIONS[language];

  const items: Array<{
    key: TabKey;
    label: string;
    icon: typeof MessageSquare;
    badge?: number;
  }> = [
    { key: "chats", label: t.tabs.chats, icon: MessageSquare, badge: unreadTotal },
    { key: "status", label: t.tabs.status, icon: Camera },
    { key: "search", label: t.tabs.search, icon: Search },
  ];

  return (
    <nav
      aria-label={t.tabs.navAriaLabel}
      className={
        desktopInline
          ? "w-full bg-white border-t border-slate-200/80 grid grid-cols-3 h-[46px] shrink-0"
          : "fixed bottom-0 left-0 right-0 z-40 md:hidden bg-white border-t border-slate-200/80 grid grid-cols-3 min-h-[46px] pb-safe"
      }
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChangeTab(item.key)}
            className={`relative h-[46px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              active ? "text-[#167BE0]" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <div className="relative">
              <Icon
                className="w-[18px] h-[18px]"
                strokeWidth={active ? 2.3 : 1.9}
                fill={active && item.key === "chats" ? "currentColor" : "none"}
              />
              {item.badge && item.badge > 0 ? (
                <span className="absolute -top-1 -end-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#167BE0] text-white text-[9px] font-semibold flex items-center justify-center tabular-nums ring-1 ring-white">
                  {item.badge > 99 ? "99+" : item.badge}
                </span>
              ) : null}
            </div>
            <span className="text-[10px] font-medium leading-tight tracking-tight whitespace-nowrap">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
});
