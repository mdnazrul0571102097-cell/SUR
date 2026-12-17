import { useState } from "react";
import { ChevronDown, ArrowRight, Globe, ShieldCheck, AlertCircle, KeyRound } from "lucide-react";
import {
  COUNTRY_CODES,
  formatCountryPhoneError,
  validatePhoneForCountry,
} from "../utils/phone";
import {
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
} from "../i18n/translations";
import { authService, type OtpChallengeHandle } from "../services/authService";
import { CountryPickerModal } from "./CountryPickerModal";
import { useBackHandler } from "../utils/backNavigation";
import type { AuthSession, CountryOption, LanguageCode } from "../types/chat";

import surIconAsset from "../assets/images/sur_user_icon.png";

const SUR_ICON_SRC = surIconAsset;

interface AuthScreenProps {
  language: LanguageCode;
  sessionNotice?: string;
  onDismissNotice?: () => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onAuthenticated: (session: AuthSession) => void;
}

export function AuthScreen({
  language,
  sessionNotice,
  onDismissNotice,
  onChangeLanguage,
  onAuthenticated,
}: AuthScreenProps) {
  const t = TRANSLATIONS[language];
  const otpRequired = authService.isOtpVerificationEnabled();
  const [name, setName] = useState("");
  const [country, setCountry] = useState<CountryOption>(COUNTRY_CODES[0]); // +880 Bangladesh default
  const [rawPhone, setRawPhone] = useState("");
  const [otpChallenge, setOtpChallenge] = useState<OtpChallengeHandle | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useBackHandler(pickerOpen, () => setPickerOpen(false), 60);

  const phoneValidation = validatePhoneForCountry(
    country.dialCode,
    rawPhone,
    country.iso
  );
  const { e164, hadLeadingZero } = phoneValidation;
  const phoneReady = phoneValidation.valid;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    onDismissNotice?.();
    if (!name.trim()) {
      setError(t.errors.invalidName);
      return;
    }
    if (!phoneReady) {
      setError(formatCountryPhoneError(phoneValidation, language));
      return;
    }
    setLoading(true);
    try {
      if (otpRequired) {
        if (!otpChallenge) {
          const handle = await authService.requestPhoneOtp(
            e164,
            "sur-recaptcha-container"
          );
          setOtpChallenge(handle);
          setOtpCode("");
          return;
        }
        const session = await authService.verifyPhoneOtp(
          otpChallenge,
          otpCode,
          name.trim(),
          language
        );
        onAuthenticated(session);
        return;
      }

      const session = await authService.signInWithPhone({
        name: name.trim(),
        countryCode: country.dialCode,
        countryIso: country.iso,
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
      {/* Invisible reCAPTCHA anchor ready for future Firebase Phone SMS OTP */}
      <div id="sur-recaptcha-container" className="hidden" />

      {/* Top Language Switcher */}
      <div className="w-full max-w-5xl mx-auto flex items-center justify-end gap-4">
        <div className="flex items-center gap-2 bg-white border border-slate-200/80 rounded-xl px-2.5 h-10 shadow-xs">
          <Globe className="w-4 h-4 text-[#167BE0] shrink-0" />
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
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-[24px] overflow-hidden">
            <img
              src={SUR_ICON_SRC}
              alt={t.appName}
              className="w-full h-full object-cover border-0"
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
              <Globe className="w-4 h-4 text-[#167BE0]" />
              <span>English · বাংলা · العربية · اردو · हिन्दी · Español</span>
            </span>
          </div>
        </div>

        {/* Sign In Form Card */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto lg:mx-0 space-y-3">
          {sessionNotice && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-2.5 shadow-xs"
            >
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{sessionNotice}</span>
            </div>
          )}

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
                disabled={Boolean(otpChallenge)}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.fullNamePlaceholder}
                autoComplete="name"
                maxLength={60}
                className="w-full h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#167BE0]/25 focus:border-[#167BE0] transition-colors disabled:opacity-70"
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
                  disabled={Boolean(otpChallenge)}
                  onClick={() => setPickerOpen(true)}
                  className="min-h-[48px] px-3 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-70"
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
                  disabled={Boolean(otpChallenge)}
                  value={rawPhone}
                  onChange={(e) => setRawPhone(e.target.value)}
                  placeholder={country.example}
                  autoComplete="tel-national"
                  className="flex-1 min-w-0 h-12 px-4 rounded-xl bg-slate-50 border border-slate-200 text-base text-slate-900 placeholder:text-slate-400 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#167BE0]/25 focus:border-[#167BE0] transition-colors disabled:opacity-70"
                />
              </div>

              {/* Automatic leading '0' removal + E.164 preview */}
              {rawPhone.trim().length > 0 && (
                <div className="pt-1 space-y-0.5 text-xs text-slate-500">
                  {hadLeadingZero && (
                    <p className="text-[#1268C4] font-medium">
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

            {/* Future OTP Verification Step (only rendered when OTP mode is activated) */}
            {otpRequired && otpChallenge && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {t.otpSentToLabel}{" "}
                    <strong className="text-slate-800 tabular-nums" dir="ltr">
                      {otpChallenge.e164Phone}
                    </strong>
                  </span>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setOtpChallenge(null);
                      setOtpCode("");
                      setError("");
                    }}
                    className="text-[#167BE0] font-semibold hover:underline"
                  >
                    {t.resendOtpButton}
                  </button>
                </div>
                <label
                  htmlFor="sur-otp"
                  className="block text-sm font-medium text-slate-700"
                >
                  {t.otpCodeLabel}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="sur-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder={t.otpCodePlaceholder}
                    className="w-full h-12 ps-10 pe-4 rounded-xl bg-slate-50 border border-slate-200 text-base font-semibold tracking-widest text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal placeholder:font-normal tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#167BE0]/25 focus:border-[#167BE0] transition-colors"
                  />
                </div>
              </div>
            )}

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
              disabled={loading || (Boolean(otpChallenge) && otpCode.trim().length < 4)}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#167BE0] hover:bg-[#1268C4] active:scale-[0.99] disabled:opacity-60 text-white font-display font-semibold text-base flex items-center justify-center gap-2 shadow-md shadow-[#167BE0]/20 transition-all"
            >
              <span>
                {loading
                  ? t.signingIn
                  : otpChallenge
                    ? t.verifyOtpButton
                    : t.continueButton}
              </span>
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
        closeLabel={t.profilePage.sections.closeLabel}
        onSelect={(c) => setCountry(c)}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
