import { useState } from "react";
import { Delete, Lock, ShieldAlert } from "lucide-react";
import { TranslationStrings } from "../i18n/translations";
import type { AppLockMethod, User } from "../types/chat";
import {
  clearLocalAppLock,
  normalizePatternSequence,
  verifyAppLockSecret,
} from "../utils/appLock";
import { PatternLockGrid } from "./PatternLockGrid";

interface AppLockScreenProps {
  user: User;
  method: AppLockMethod;
  expectedDigest?: string;
  t: TranslationStrings;
  onUnlock: () => void;
  onForgotLogout: () => Promise<void> | void;
}

export function AppLockScreen({
  user,
  method,
  expectedDigest,
  t,
  onUnlock,
  onForgotLogout,
}: AppLockScreenProps) {
  const s = t.profilePage.sections;
  const [pin, setPin] = useState("");
  const [patternNodes, setPatternNodes] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const attemptVerify = async (secret: string) => {
    if (!secret || checking) return;
    setChecking(true);
    setError("");
    try {
      const ok = await verifyAppLockSecret(user.id, secret, expectedDigest);
      if (ok) {
        setPin("");
        setPatternNodes([]);
        onUnlock();
      } else {
        setError(s.wrongSecretError);
        if (method === "pattern") {
          setTimeout(() => setPatternNodes([]), 450);
        }
      }
    } finally {
      setChecking(false);
    }
  };

  const handleDigitTap = (digit: string) => {
    if (checking || pin.length >= 6) return;
    setError("");
    setPin((prev) => `${prev}${digit}`);
  };

  const handleBackspace = () => {
    if (checking) return;
    setError("");
    setPin((prev) => prev.slice(0, -1));
  };

  const handleConfirmForgot = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      clearLocalAppLock(user.id);
      await onForgotLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-[#167BE0] flex flex-col items-center justify-center px-5 py-6 overflow-y-auto">
      <div className="w-full max-w-[340px] flex flex-col items-center">
        {/* Flat circular SUR badge matching brand */}
        <div className="w-16 h-16 rounded-full border-2 border-white flex items-center justify-center mb-3 bg-[#167BE0]">
          <span className="font-display font-extrabold text-xl tracking-tight text-white">
            SUR
          </span>
        </div>

        <div className="text-center mb-4">
          <div className="inline-flex items-center gap-1.5 text-white font-semibold text-base">
            <Lock className="w-4 h-4" />
            <span>{s.enterToUnlock}</span>
          </div>
          <p className="text-xs text-white/85 mt-1 truncate max-w-[280px]">
            {user.name} ·{" "}
            <span dir="ltr" className="tabular-nums ltr-isolate">
              {user.phone}
            </span>
          </p>
        </div>

        {!forgotOpen ? (
          <div className="w-full bg-white rounded-2xl p-4 shadow-lg border border-white/20 space-y-3.5">
            <p className="text-xs font-medium text-slate-600 text-center">
              {method === "pattern" ? s.unlockWithPattern : s.unlockWithPin}
            </p>

            {method === "pin" ? (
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
                    if (e.key === "Enter" && pin.length >= 4) {
                      void attemptVerify(pin);
                    }
                  }}
                  placeholder={s.enterPin}
                  className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-base font-semibold tracking-[0.3em] text-slate-900 outline-none focus:border-[#167BE0] focus:bg-white ltr-isolate"
                />

                <div
                  dir="ltr"
                  className="grid grid-cols-3 gap-2 max-w-[230px] mx-auto"
                >
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleDigitTap(d)}
                      className="h-10 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-sm font-semibold text-slate-800 transition"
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
                    className="h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-600"
                  >
                    C
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDigitTap("0")}
                    className="h-10 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-sm font-semibold text-slate-800 transition"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={handleBackspace}
                    aria-label={s.backspaceAria}
                    className="h-10 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 flex items-center justify-center text-slate-700 transition"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={pin.length < 4 || checking}
                  onClick={() => void attemptVerify(pin)}
                  className={`w-full h-10 rounded-xl text-sm font-semibold transition ${
                    pin.length >= 4
                      ? "bg-[#167BE0] text-white hover:bg-[#146DC8]"
                      : "bg-slate-200 text-slate-400 cursor-not-allowed"
                  }`}
                >
                  {s.unlockBtn}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <PatternLockGrid
                  nodes={patternNodes}
                  onNodesChange={(n) => {
                    setError("");
                    setPatternNodes(n);
                  }}
                  onComplete={(completed) => {
                    if (completed.length >= 4) {
                      void attemptVerify(normalizePatternSequence(completed));
                    } else {
                      setError(s.patternTooShort);
                      setTimeout(() => setPatternNodes([]), 450);
                    }
                  }}
                  error={Boolean(error)}
                  disabled={checking}
                />
                <p className="text-[11px] text-slate-500 text-center">
                  {s.drawPatternPrompt}
                </p>
              </div>
            )}

            {error && (
              <p className="text-xs font-medium text-rose-600 text-center">
                {error}
              </p>
            )}

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setForgotOpen(true);
                }}
                className="text-xs font-semibold text-[#167BE0] hover:underline"
              >
                {s.forgotLockBtn}
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full bg-white rounded-2xl p-4 shadow-lg border border-white/20 space-y-3 text-center">
            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">
              {s.forgotLockConfirmTitle}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {s.forgotLockConfirmDesc}
            </p>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => setForgotOpen(false)}
                className="flex-1 h-9.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
              >
                {s.no}
              </button>
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => void handleConfirmForgot()}
                className="flex-1 h-9.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition"
              >
                {s.forgotLockConfirmAction}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
