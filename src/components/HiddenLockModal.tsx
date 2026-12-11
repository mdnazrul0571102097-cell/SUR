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
  readLocalAppLock,
  saveLocalAppLock,
  verifyAppLockSecret,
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

type LockVerifyMode = "app_pin" | "app_pattern" | "two_step_pin" | "setup";

export function HiddenLockModal({
  open,
  token,
  currentUser,
  language,
  onClose,
  onUnlocked,
  onUserUpdated,
}: HiddenLockModalProps) {
  const t = TRANSLATIONS[language];
  const s = t.profilePage.sections;
  const c = t.chats;

  const prefs = currentUser.preferences;
  const localLock = readLocalAppLock(currentUser.id);
  const expectedDigest = prefs?.appLockDigest || localLock?.digest || "";
  const appLockActive =
    Boolean(expectedDigest) &&
    (prefs?.appLockEnabled === true ||
      (prefs?.appLockEnabled !== false && Boolean(localLock?.enabled)));

  const verifyMode: LockVerifyMode = appLockActive
    ? (prefs?.appLockMethod || localLock?.method) === "pattern"
      ? "app_pattern"
      : "app_pin"
    : prefs?.twoStepEnabled
      ? "two_step_pin"
      : "setup";

  const [pin, setPin] = useState("");
  const [patternNodes, setPatternNodes] = useState<number[]>([]);
  const [setupMethod, setSetupMethod] = useState<AppLockMethod>("pin");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setPin("");
      setPatternNodes([]);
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
      let ok = false;
      if (verifyMode === "two_step_pin") {
        ok = await authService.verifyTwoStepPin(token, secret);
      } else {
        ok = await verifyAppLockSecret(
          currentUser.id,
          secret,
          expectedDigest || undefined
        );
      }
      if (ok) {
        setPin("");
        setPatternNodes([]);
        onUnlocked();
      } else {
        setError(s.wrongSecretError);
        if (verifyMode === "app_pattern") {
          setTimeout(() => setPatternNodes([]), 450);
        }
      }
    } catch {
      setError(t.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveInitialLock = async (methodToSave: AppLockMethod, secret: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const digest = await hashAppLockSecret(currentUser.id, secret);
      saveLocalAppLock(currentUser.id, {
        enabled: true,
        method: methodToSave,
        digest,
      });
      const updated = await authService.updatePreferences(token, {
        appLockEnabled: true,
        appLockMethod: methodToSave,
        appLockDigest: digest,
      });
      onUserUpdated(updated);
      setPin("");
      setPatternNodes([]);
      onUnlocked();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  const renderPinPad = (onSubmit: () => void, submitLabel: string) => (
    <div className="space-y-3">
      <input
        type="password"
        dir="ltr"
        inputMode="numeric"
        maxLength={6}
        value={pin}
        onChange={(e) => {
          setError("");
          setPin(e.target.value.replace(/\D/g, "").slice(0, 6));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && isValidAppLockPin(pin)) {
            onSubmit();
          }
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
        type="button"
        disabled={!isValidAppLockPin(pin) || busy}
        onClick={onSubmit}
        className={`w-full h-11 rounded-xl text-sm font-semibold transition ${
          isValidAppLockPin(pin) && !busy
            ? "bg-[#167BE0] text-white hover:bg-[#1268C4]"
            : "bg-slate-200 text-slate-400 cursor-not-allowed"
        }`}
      >
        {submitLabel}
      </button>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-blue-50 text-[#167BE0] flex items-center justify-center shrink-0">
              {verifyMode === "setup" ? (
                <ShieldCheck className="w-4.5 h-4.5" />
              ) : (
                <Lock className="w-4.5 h-4.5" />
              )}
            </span>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base text-slate-900 truncate">
                {verifyMode === "setup" ? c.setupLockTitle : c.unlockHiddenTitle}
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
          {verifyMode === "setup" ? (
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
                      void handleSaveInitialLock("pin", pin);
                    }
                  },
                  c.saveAndUnlockBtn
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
                          void handleSaveInitialLock(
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
          ) : verifyMode === "app_pattern" ? (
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
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-600 text-center">
                {verifyMode === "two_step_pin"
                  ? c.unlockWithTwoStepPin
                  : s.unlockWithPin}
              </p>
              {renderPinPad(
                () => {
                  if (isValidAppLockPin(pin)) {
                    void attemptVerifySecret(pin);
                  }
                },
                s.unlockBtn
              )}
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
