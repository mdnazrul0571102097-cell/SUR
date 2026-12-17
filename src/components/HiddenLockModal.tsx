import { useEffect, useState } from "react";
import { Delete, Lock, ShieldCheck, X } from "lucide-react";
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

interface HiddenLockModalProps {
  open: boolean;
  token: string;
  currentUser: User;
  language: LanguageCode;
  onClose: () => void;
  onUnlocked: () => void;
  onUserUpdated: (user: User) => void;
}

type HiddenVerifyMode = "hidden_pin" | "hidden_pattern" | "setup";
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

export function HiddenLockModal({
  open,
  token,
  currentUser,
  language,
  onClose,
  onUnlocked,
  onUserUpdated,
}: HiddenLockModalProps) {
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

  const verifyMode: HiddenVerifyMode = hiddenLockActive
    ? (prefs?.hiddenLockMethod || localHidden?.method) === "pattern"
      ? "hidden_pattern"
      : "hidden_pin"
    : "setup";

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

  useBackHandler(open, onClose, 60);

  if (!open) return null;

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

  const attemptVerifySecret = async (secret: string) => {
    if (!secret || busy) return;
    setBusy(true);
    setError("");
    try {
      const ok = await verifyHiddenLockSecret(
        currentUser.id,
        secret,
        expectedDigest || undefined
      );
      if (ok) {
        setPin("");
        setPatternNodes([]);
        onUnlocked();
      } else {
        setError(s.wrongSecretError);
        if (verifyMode === "hidden_pattern") {
          setTimeout(() => setPatternNodes([]), 450);
        }
      }
    } catch {
      setError(t.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveHiddenLock = async (methodToSave: AppLockMethod, secret: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const digest = await hashAppLockSecret(currentUser.id, secret);
      const updated = await authService.updatePreferences(token, {
        hiddenLockEnabled: true,
        hiddenLockMethod: methodToSave,
        hiddenLockDigest: digest,
      });
      saveLocalHiddenLock(currentUser.id, {
        enabled: true,
        method: methodToSave,
        digest,
      });
      onUserUpdated(updated);
      setPin("");
      setPatternNodes([]);
      setForgotStep("none");
      onUnlocked();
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

  const renderPinPad = (
    onSubmit: () => void,
    submitLabel: string,
    autoCompleteHint: "new-password" | "current-password"
  ) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (isValidAppLockPin(pin)) {
          onSubmit();
        }
      }}
      className="space-y-3"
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
        className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-base font-semibold tracking-[0.3em] text-slate-900 outline-none focus:border-[#167BE0] focus:bg-white ltr-isolate tabular-nums"
      />

      <div dir="ltr" className="grid grid-cols-3 gap-2 max-w-[236px] mx-auto">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => handleDigitTap(d)}
            className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-sm font-semibold text-slate-800 transition"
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
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-600"
        >
          C
        </button>
        <button
          type="button"
          onClick={() => handleDigitTap("0")}
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-sm font-semibold text-slate-800 transition"
        >
          0
        </button>
        <button
          type="button"
          onClick={handleBackspace}
          aria-label={s.backspaceAria}
          className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 flex items-center justify-center text-slate-700 transition"
        >
          <Delete className="w-4 h-4" />
        </button>
      </div>

      <button
        type="submit"
        disabled={!isValidAppLockPin(pin) || busy}
        className={`w-full h-11 rounded-xl text-sm font-semibold transition ${
          isValidAppLockPin(pin) && !busy
            ? "bg-[#167BE0] text-white hover:bg-[#1268C4]"
            : "bg-slate-200 text-slate-400 cursor-not-allowed"
        }`}
      >
        {submitLabel}
      </button>
    </form>
  );

  const isSetupOrReset = verifyMode === "setup" || forgotStep === "set_new";

  const headerTitle =
    forgotStep === "verify_phone"
      ? c.forgotHiddenTitle
      : forgotStep === "set_new"
        ? c.setNewHiddenLockTitle
        : verifyMode === "setup"
          ? c.setupLockTitle
          : c.unlockHiddenTitle;

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] max-h-[90dvh] overflow-y-auto sur-scroll bg-white rounded-3xl shadow-2xl border border-slate-200/80"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-blue-50 text-[#167BE0] flex items-center justify-center shrink-0">
              {isSetupOrReset ? (
                <ShieldCheck className="w-4.5 h-4.5" />
              ) : (
                <Lock className="w-4.5 h-4.5" />
              )}
            </span>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base text-slate-900 truncate">
                {headerTitle}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={c.cancel}
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {forgotStep === "verify_phone" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleVerifyForgotPhone();
              }}
              className="space-y-3.5"
            >
              <p className="text-xs text-slate-600 text-center leading-relaxed">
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
                  className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-base font-semibold tracking-[0.25em] text-slate-900 outline-none focus:border-[#167BE0] focus:bg-white ltr-isolate tabular-nums"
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
                  className="flex-1 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
                >
                  {s.backLabel}
                </button>
                <button
                  type="submit"
                  disabled={busy || (hasPhoneLast4 && phoneLast4.length < 4)}
                  className={`flex-1 h-11 rounded-xl text-xs font-semibold transition ${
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
            <>
              <p className="text-xs text-slate-600 text-center leading-relaxed">
                {c.setupLockDesc}
              </p>

              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setSetupMethod("pin");
                    setError("");
                    setPatternNodes([]);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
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
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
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
                      void handleSaveHiddenLock("pin", pin);
                    }
                  },
                  c.saveAndUnlockBtn,
                  "new-password"
                )
              ) : (
                <div className="space-y-3">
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
                  <p className="text-[11px] text-slate-500 text-center">
                    {s.drawPatternPrompt}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || patternNodes.length === 0}
                      onClick={() => {
                        setPatternNodes([]);
                        setError("");
                      }}
                      className="flex-1 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-50"
                    >
                      {s.clearPattern}
                    </button>
                    <button
                      type="button"
                      disabled={busy || !isValidPattern(patternNodes)}
                      onClick={() => {
                        if (isValidPattern(patternNodes)) {
                          void handleSaveHiddenLock(
                            "pattern",
                            normalizePatternSequence(patternNodes)
                          );
                        }
                      }}
                      className={`flex-1 h-11 rounded-xl text-xs font-semibold transition ${
                        isValidPattern(patternNodes) && !busy
                          ? "bg-[#167BE0] text-white hover:bg-[#1268C4]"
                          : "bg-slate-200 text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      {c.saveAndUnlockBtn}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : verifyMode === "hidden_pattern" ? (
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-600 text-center">
                {s.unlockWithPattern}
              </p>
              <PatternLockGrid
                nodes={patternNodes}
                onNodesChange={(n) => {
                  setError("");
                  setPatternNodes(n);
                }}
                onComplete={(completed) => {
                  if (completed.length >= 4) {
                    void attemptVerifySecret(normalizePatternSequence(completed));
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
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-600 text-center">
                {s.unlockWithPin}
              </p>
              {renderPinPad(
                () => {
                  if (isValidAppLockPin(pin)) {
                    void attemptVerifySecret(pin);
                  }
                },
                s.unlockBtn,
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
  );
}
