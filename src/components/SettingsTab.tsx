import { Check, Globe, LogOut, Wifi } from "lucide-react";
import {
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
} from "../i18n/translations";
import { authService } from "../services/authService";
import type { LanguageCode, User } from "../types/chat";

interface SettingsTabProps {
  token: string;
  language: LanguageCode;
  lowDataMode: boolean;
  onToggleLowDataMode: (enabled: boolean) => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onUserUpdated: (user: User) => void;
  onSignOut: () => void;
}

export function SettingsTab({
  token,
  language,
  lowDataMode,
  onToggleLowDataMode,
  onChangeLanguage,
  onUserUpdated,
  onSignOut,
}: SettingsTabProps) {
  const t = TRANSLATIONS[language];

  const handleLanguagePick = async (nextLang: LanguageCode) => {
    onChangeLanguage(nextLang);
    try {
      const updated = await authService.updateProfile(token, {
        preferredLanguage: nextLang,
      });
      onUserUpdated(updated);
    } catch {
      // Language switched immediately in UI
    }
  };

  return (
    <div className="flex-1 overflow-y-auto sur-scroll bg-white pb-16 md:pb-6">
      <div className="p-4 sm:p-5 space-y-5 max-w-lg mx-auto">
        <h2 className="font-display font-bold text-lg text-slate-900">
          {t.settings.title}
        </h2>

        {/* 2G / Low-Data Mode Toggle */}
        <div className="p-3.5 rounded-2xl bg-[#F2F5FA] border border-slate-200/70 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#0066D6] text-white flex items-center justify-center shrink-0 mt-0.5">
              <Wifi className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900">
                {t.settings.lowDataMode}
              </div>
              <p className="text-xs text-slate-500 leading-relaxed mt-0.5">
                {t.settings.lowDataModeDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={lowDataMode}
            onClick={() => onToggleLowDataMode(!lowDataMode)}
            className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${
              lowDataMode ? "bg-[#0066D6]" : "bg-slate-300"
            }`}
          >
            <span
              className={`block w-6 h-6 rounded-full bg-white shadow-xs transition-transform ${
                lowDataMode ? "translate-x-5 rtl:-translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* App Language Switcher */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <Globe className="w-4 h-4 text-[#0066D6]" />
            <span>{t.settings.interfaceLanguage}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {SUPPORTED_LANGUAGES.map((code) => {
              const active = language === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleLanguagePick(code)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-medium flex items-center justify-between transition-colors ${
                    active
                      ? "bg-blue-50 border-[#0066D6] text-[#0066D6]"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span>{LANGUAGE_LABELS[code].native}</span>
                  {active && <Check className="w-4 h-4 text-[#0066D6]" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onSignOut}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-600 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.settings.signOut}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
