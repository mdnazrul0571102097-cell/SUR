import { useState } from "react";
import { ChevronDown, ArrowRight, Globe, ShieldCheck } from "lucide-react";
import { COUNTRY_CODES, formatPhoneE164, isValidE164 } from "../utils/phone";
import {
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
} from "../i18n/translations";
import { authService } from "../services/authService";
import { CountryPickerModal } from "./CountryPickerModal";
import type { AuthSession, CountryOption, LanguageCode } from "../types/chat";

const SUR_ICON_SRC = "/src/assets/images/sur_icon_v2_1796392950648.jpg";

interface AuthScreenProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onAuthenticated: (session: AuthSession) => void;
}

export function AuthScreen({
  language,
  onChangeLanguage,
  onAuthenticated,
}: AuthScreenProps) {
  const t = TRANSLATIONS[language];
  const [name, setName] = useState("");
  const [country, setCountry] = useState<CountryOption>(COUNTRY_CODES[0]); // +880 Bangladesh default
  const [rawPhone, setRawPhone] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { e164, hadLeadingZero } = formatPhoneE164(country.dialCode, rawPhone);
  const phoneReady = isValidE164(e164);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError(t.errors.invalidName);
      return;
    }
    if (!phoneReady) {
      setError(t.errors.invalidPhone);
      return;
    }
    setLoading(true);
    try {
      const session = await authService.signInWithPhone({
        name: name.trim(),
        countryCode: country.dialCode,
        rawPhone,
        preferredLanguage: language,
      });
      onAuthenticated(session);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-full bg-slate-50 flex flex-col justify-between px-4 py-6 sm:px-6 lg:px-8 pt-safe pb-safe">
      {/* Top Language Switcher */}
      <div className="w-full max-w-5xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl overflow-hidden shadow-sm shrink-0">
            <img
              src={SUR_ICON_SRC}
              alt="SUR"
              className="w-full h-full object-cover border-0 scale-[1.18]"
            />
          </div>
          <span className="font-display font-bold text-lg tracking-tight text-slate-900">
            {t.appName}
          </span>
        </div>

        <div className="flex items-center gap-2 bg-white border border-slate-200/80 rounded-xl px-2.5 h-10 shadow-xs">
          <Globe className="w-4 h-4 text-blue-600 shrink-0" />
          <select
            aria-label={t.languageLabel}
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
            className="bg-transparent text-xs sm:text-sm font-medium text-slate-800 focus:outline-none pe-1 cursor-pointer"
          >
            {SUPPORTED_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {LANGUAGE_LABELS[code].native} ({LANGUAGE_LABELS[code].english})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split / Centered Card */}
      <div className="w-full max-w-5xl mx-auto my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Brand Visual Hero (Desktop & Mobile Top) */}
        <div className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-start space-y-5">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-[26px] overflow-hidden shadow-xl shadow-blue-600/20">
            <img
              src={SUR_ICON_SRC}
              alt="SUR App Icon"
              className="w-full h-full object-cover border-0 scale-[1.18]"
            />
          </div>
          <div className="space-y-2.5 max-w-md">
            <h1 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 tracking-tight text-balance">
              {t.signInTitle}
            </h1>
            <p className="text-base text-slate-600 leading-relaxed">
              {t.signInSubtitle}
            </p>
          </div>
          <div className="hidden lg:flex items-center gap-4 text-sm text-slate-500 pt-2">
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-blue-600" />
              <span>English · বাংলা · العربية · اردو · हिन्दी · Español</span>
            </span>
          </div>
        </div>

        {/* Sign In Form Card */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto lg:mx-0">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-7 space-y-5"
          >
            {/* Full Name */}
            <div className="space-y-1.5">
              <label
                htmlFor="sur-name"
                className="block text-sm font-medium text-slate-700"
              >
                {t.fullNameLabel}
              </label>
              <input
                id="sur-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.fullNamePlaceholder}
                autoComplete="name"
                maxLength={60}
                className="w-full h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600 transition-colors"
              />
            </div>

            {/* Country Code + Phone Number */}
            <div className="space-y-1.5">
              <label
                htmlFor="sur-phone"
                className="block text-sm font-medium text-slate-700"
              >
                {t.phoneLabel}
              </label>
              <div className="flex gap-2" dir="ltr">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="min-h-[48px] px-3 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <span className="text-lg leading-none" aria-hidden="true">
                    {country.flag}
                  </span>
                  <span className="text-sm font-semibold text-slate-800 tabular-nums">
                    {country.dialCode}
                  </span>
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                </button>
                <input
                  id="sur-phone"
                  type="tel"
                  inputMode="tel"
                  value={rawPhone}
                  onChange={(e) => setRawPhone(e.target.value)}
                  placeholder={country.example}
                  autoComplete="tel-national"
                  className="flex-1 min-w-0 h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 text-base text-slate-900 placeholder:text-slate-400 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600 transition-colors"
                />
              </div>

              {/* Automatic leading '0' removal + E.164 preview */}
              {rawPhone.trim().length > 0 && (
                <div className="pt-1 space-y-0.5 text-xs text-slate-500">
                  {hadLeadingZero && (
                    <p className="text-blue-700 font-medium">
                      {t.leadingZeroNotice}
                    </p>
                  )}
                  <p>
                    {t.savedFormatLabel}:{" "}
                    <span className="font-semibold text-slate-800 tabular-nums" dir="ltr">
                      {e164}
                    </span>
                  </p>
                </div>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 text-white font-display font-semibold text-base flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 transition-all"
            >
              <span>{loading ? t.signingIn : t.continueButton}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>

            <div className="flex items-start gap-2 pt-1 text-xs text-slate-500 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span>{t.otpReadyNote}</span>
            </div>
          </form>
        </div>
      </div>

      <div className="w-full max-w-5xl mx-auto text-center text-xs text-slate-400">
        {t.appName} · {t.tagline}
      </div>

      <CountryPickerModal
        open={pickerOpen}
        selectedDialCode={country.dialCode}
        selectedIso={country.iso}
        title={t.countryLabel}
        searchPlaceholder={t.searchCountryPlaceholder}
        onSelect={(c) => setCountry(c)}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
