import { useEffect, useState } from "react";
import { Delete, EyeOff, Lock, ShieldCheck, X } from "lucide-react";
import { TRANSLATIONS } from "../i18n/translations";
import { authService } from "../services/authService";
import { useBackHandler } from "../utils/backNavigation";
import {
  hashAppLockSecret,
  isValidAppLockPin,
  isValidPattern,
  normalizePatternSequence,
  readLocalHiddenLock,
  saveLocalHiddenLock,
  verifyHiddenLockSecret,
} from "../utils/appLock";
import type { AppLockMethod, LanguageCode, User } from "../types/chat";
import { PatternLockGrid } from "./PatternLockGrid";

interface HideChatModalProps {
  open: boolean;
  targetUser: User | null;
  token: string;
  currentUser: User;
  language: LanguageCode;
  onClose: () => void;
  onUserUpdated: (user: User) => void;
  onHideSuccess?: () => void;
}

type ForgotStep = "none" | "verify_phone" | "set_new";

function extractFriendlyLockError(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback;
  const msg = err.message.trim();
  if (!msg) return fallback;
  if (msg.startsWith("{")) {
    try {
      const parsed = JSON.parse(msg) as { error?: unknown };
      if (typeof parsed?.error === "string" && parsed.error.trim()) {
        return parsed.error.trim();
      }
    } catch {
      return fallback;
    }
    return fallback;
  }
  return msg;
}

export function HideChatModal({
  open,
  targetUser,
  token,
  currentUser,
  language,
  onClose,
  onUserUpdated,
  onHideSuccess,
}: HideChatModalProps) {
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;
  const s = t.profilePage.sections;
  const c = t.chats;

  const prefs = currentUser.preferences;
  const localHidden = readLocalHiddenLock(currentUser.id);
  const expectedDigest = prefs?.hiddenLockDigest || localHidden?.digest || "";
  const hiddenLockActive =
    Boolean(expectedDigest) &&
    (prefs?.hiddenLockEnabled === true ||
      (prefs?.hiddenLockEnabled !== false && Boolean(localHidden?.enabled)));

  const activeMethod: AppLockMethod =
    (prefs?.hiddenLockMethod || localHidden?.method) === "pattern"
      ? "pattern"
      : "pin";

  const expectedLast4 = (currentUser.phone || "").replace(/\D/g, "").slice(-4);
  const hasPhoneLast4 = expectedLast4.length === 4;

  const [pin, setPin] = useState("");
  const [patternNodes, setPatternNodes] = useState<number[]>([]);
  const [setupMethod, setSetupMethod] = useState<AppLockMethod>("pin");
  const [forgotStep, setForgotStep] = useState<ForgotStep>("none");
  const [phoneLast4, setPhoneLast4] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setPin("");
      setPatternNodes([]);
      setSetupMethod("pin");
      setForgotStep("none");
      setPhoneLast4("");
      setError("");
      setBusy(false);
    }
  }, [open]);

  useBackHandler(open, onClose, 85);

  if (!open || !targetUser) return null;

  const handleDigitTap = (digit: string) => {
    if (busy || pin.length >= 6) return;
    setError("");
    setPin((prev) => `${prev}${digit}`);
  };

  const handleBackspace = () => {
    if (busy) return;
    setError("");
    setPin((prev) => prev.slice(0, -1));
  };

  const buildNextHiddenList = () => {
    const currentHidden = currentUser.preferences?.hiddenConversationIds || [];
    return Array.from(new Set([...currentHidden, targetUser.id]));
  };

  const handleSetupAndHide = async (methodToSave: AppLockMethod, secret: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const digest = await hashAppLockSecret(currentUser.id, secret);
      const updated = await authService.updatePreferences(token, {
        hiddenLockEnabled: true,
        hiddenLockMethod: methodToSave,
        hiddenLockDigest: digest,
        hiddenConversationIds: buildNextHiddenList(),
      });
      saveLocalHiddenLock(currentUser.id, {
        enabled: true,
        method: methodToSave,
        digest,
      });
      onUserUpdated(updated);
      onHideSuccess?.();
      onClose();
    } catch (err: unknown) {
      setError(extractFriendlyLockError(err, t.errors.generic));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAndHide = async (secret: string) => {
    if (!secret || busy) return;
    setBusy(true);
    setError("");
    try {
      const ok = await verifyHiddenLockSecret(
        currentUser.id,
        secret,
        expectedDigest || undefined
      );
      if (!ok) {
        setError(s.wrongSecretError);
        if (activeMethod === "pattern") {
          setTimeout(() => setPatternNodes([]), 450);
        }
        return;
      }
      const updated = await authService.updatePreferences(token, {
        hiddenConversationIds: buildNextHiddenList(),
      });
      onUserUpdated(updated);
      onHideSuccess?.();
      onClose();
    } catch (err: unknown) {
      setError(extractFriendlyLockError(err, t.errors.generic));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyForgotPhone = () => {
    if (busy) return;
    setError("");
    if (hasPhoneLast4 && phoneLast4.trim() !== expectedLast4) {
      setError(c.wrongPhoneDigitsError);
      return;
    }
    setPin("");
    setPatternNodes([]);
    setForgotStep("set_new");
  };

  const isSetupOrReset = !hiddenLockActive || forgotStep === "set_new";

  const renderPinPad = (
    onSubmit: () => void,
    submitLabel: string,
    cancelLabel: string,
    onCancel: () => void,
    autoCompleteHint: "new-password" | "current-password"
  ) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (isValidAppLockPin(pin)) {
          onSubmit();
        }
      }}
      className="space-y-2.5"
    >
      <input
        type="password"
        dir="ltr"
        inputMode="numeric"
        autoComplete={autoCompleteHint}
        maxLength={6}
        value={pin}
        onChange={(e) => {
          setError("");
          setPin(e.target.value.replace(/\D/g, "").slice(0, 6));
        }}
        placeholder={s.enterPin}
        className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-base font-semibold tracking-[0.3em] text-slate-900 outline-none focus:border-[#167BE0] focus:bg-white ltr-isolate tabular-nums"
      />

      <div dir="ltr" className="grid grid-cols-3 gap-1.5 max-w-[224px] mx-auto">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => handleDigitTap(d)}
            className="h-9.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-sm font-semibold text-slate-800 transition"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setPin("");
            setError("");
          }}
          className="h-9.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-600"
        >
          C
        </button>
        <button
          type="button"
          onClick={() => handleDigitTap("0")}
          className="h-9.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-sm font-semibold text-slate-800 transition"
        >
          0
        </button>
        <button
          type="button"
          onClick={handleBackspace}
          aria-label={s.backspaceAria}
          className="h-9.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 flex items-center justify-center text-slate-700 transition"
        >
          <Delete className="w-4 h-4" />
        </button>
      </div>

      <div className="flex gap-2 pt-0.5">
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="flex-1 min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors"
        >
          {cancelLabel}
        </button>
        <button
          type="submit"
          disabled={!isValidAppLockPin(pin) || busy}
          className={`flex-1 min-h-[42px] rounded-xl text-xs font-semibold transition ${
            isValidAppLockPin(pin) && !busy
              ? "bg-[#167BE0] text-white hover:bg-[#1268C4]"
              : "bg-slate-200 text-slate-400 cursor-not-allowed"
          }`}
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[370px] max-h-[90dvh] overflow-y-auto sur-scroll bg-white rounded-3xl shadow-2xl border border-slate-200/80"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 space-y-3.5">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-blue-50 text-[#167BE0] flex items-center justify-center shrink-0">
                <EyeOff className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base text-slate-900 truncate">
                  {c.hideGuideTitle}
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {targetUser.name || targetUser.phone || ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={c.cancel}
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          {/* Rules Block */}
          <div className="space-y-2 text-[12.5px] text-slate-700 leading-relaxed">
            <p>{c.hideGuideBullet1}</p>
            <p>{c.hideGuideBullet2}</p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-[#167BE0] shrink-0" />
              <span>{c.hideGuideHowToTitle}</span>
            </div>
            <p className="text-[11.5px] text-slate-600 leading-relaxed">
              {c.hideGuideHowToDesc}
            </p>
          </div>

          {/* Lock Prompt Block Below Rules (Password/PIN/Pattern BEFORE hiding) */}
          <div className="border-t border-slate-100 pt-3.5 space-y-3">
            {forgotStep === "verify_phone" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleVerifyForgotPhone();
                }}
                className="space-y-3"
              >
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#167BE0] shrink-0" />
                  <h4 className="font-display font-bold text-sm text-slate-900">
                    {c.forgotHiddenTitle}
                  </h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {hasPhoneLast4 ? c.forgotHiddenDescPhone : c.forgotHiddenDescNoPhone}
                </p>
                {hasPhoneLast4 && (
                  <input
                    type="tel"
                    dir="ltr"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={4}
                    value={phoneLast4}
                    onChange={(e) => {
                      setError("");
                      setPhoneLast4(e.target.value.replace(/\D/g, "").slice(0, 4));
                    }}
                    placeholder={c.last4DigitsPlaceholder}
                    className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-base font-semibold tracking-[0.25em] text-slate-900 outline-none focus:border-[#167BE0] focus:bg-white ltr-isolate tabular-nums"
                  />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setForgotStep("none");
                      setPhoneLast4("");
                      setError("");
                    }}
                    className="flex-1 min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors"
                  >
                    {s.backLabel}
                  </button>
                  <button
                    type="submit"
                    disabled={busy || (hasPhoneLast4 && phoneLast4.length < 4)}
                    className={`flex-1 min-h-[42px] rounded-xl text-xs font-semibold transition ${
                      !busy && (!hasPhoneLast4 || phoneLast4.length === 4)
                        ? "bg-[#167BE0] text-white hover:bg-[#1268C4]"
                        : "bg-slate-200 text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    {c.verifyResetBtn}
                  </button>
                </div>
              </form>
            ) : isSetupOrReset ? (
              <div className="space-y-3">
                <div className="text-center space-y-1">
                  <h4 className="font-display font-bold text-sm text-slate-900">
                    {forgotStep === "set_new" ? c.setNewHiddenLockTitle : c.setupLockTitle}
                  </h4>
                  <p className="text-[11.5px] text-slate-500 leading-relaxed">
                    {c.setupLockDesc}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setSetupMethod("pin");
                      setError("");
                      setPatternNodes([]);
                    }}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                      setupMethod === "pin"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {s.lockMethodPin}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSetupMethod("pattern");
                      setError("");
                      setPin("");
                    }}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                      setupMethod === "pattern"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {s.lockMethodPattern}
                  </button>
                </div>

                {setupMethod === "pin" ? (
                  renderPinPad(
                    () => {
                      if (isValidAppLockPin(pin)) {
                        void handleSetupAndHide("pin", pin);
                      }
                    },
                    c.saveAndHideBtn,
                    c.cancel,
                    onClose,
                    "new-password"
                  )
                ) : (
                  <div className="space-y-2.5">
                    <PatternLockGrid
                      nodes={patternNodes}
                      onNodesChange={(n) => {
                        setError("");
                        setPatternNodes(n);
                      }}
                      onComplete={(completed) => {
                        if (!isValidPattern(completed)) {
                          setError(s.patternTooShort);
                        }
                      }}
                      error={Boolean(error)}
                      disabled={busy}
                      compact
                    />
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] text-slate-500">
                        {s.drawPatternPrompt}
                      </span>
                      {patternNodes.length > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setPatternNodes([]);
                            setError("");
                          }}
                          className="text-[11px] font-semibold text-[#167BE0] hover:underline"
                        >
                          {s.clearPattern}
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={onClose}
                        className="flex-1 min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors"
                      >
                        {c.cancel}
                      </button>
                      <button
                        type="button"
                        disabled={busy || !isValidPattern(patternNodes)}
                        onClick={() => {
                          if (isValidPattern(patternNodes)) {
                            void handleSetupAndHide(
                              "pattern",
                              normalizePatternSequence(patternNodes)
                            );
                          }
                        }}
                        className={`flex-1 min-h-[42px] rounded-xl text-xs font-semibold transition ${
                          isValidPattern(patternNodes) && !busy
                            ? "bg-[#167BE0] text-white hover:bg-[#1268C4]"
                            : "bg-slate-200 text-slate-400 cursor-not-allowed"
                        }`}
                      >
                        {c.saveAndHideBtn}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : activeMethod === "pattern" ? (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-slate-800 text-center">
                  {c.verifyHiddenLockToHide}
                </p>
                <PatternLockGrid
                  nodes={patternNodes}
                  onNodesChange={(n) => {
                    setError("");
                    setPatternNodes(n);
                  }}
                  onComplete={(completed) => {
                    if (completed.length >= 4) {
                      void handleVerifyAndHide(normalizePatternSequence(completed));
                    } else {
                      setError(s.patternTooShort);
                      setTimeout(() => setPatternNodes([]), 450);
                    }
                  }}
                  error={Boolean(error)}
                  disabled={busy}
                  compact
                />
                <p className="text-[11px] text-slate-500 text-center">
                  {s.drawPatternPrompt}
                </p>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onClose}
                    className="min-h-[38px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition-colors"
                  >
                    {c.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setPhoneLast4("");
                      setForgotStep("verify_phone");
                    }}
                    className="text-xs font-semibold text-[#167BE0] hover:underline px-2 py-1.5"
                  >
                    {c.forgotHiddenLockBtn}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-slate-800 text-center">
                  {c.verifyHiddenLockToHide}
                </p>
                {renderPinPad(
                  () => {
                    if (isValidAppLockPin(pin)) {
                      void handleVerifyAndHide(pin);
                    }
                  },
                  c.verifyAndHideBtn,
                  c.cancel,
                  onClose,
                  "current-password"
                )}
                <div className="text-center">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setPhoneLast4("");
                      setForgotStep("verify_phone");
                    }}
                    className="text-xs font-semibold text-[#167BE0] hover:underline px-2 py-1"
                  >
                    {c.forgotHiddenLockBtn}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs font-medium text-rose-600 text-center">
                {error}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
