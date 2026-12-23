import { Component, type ErrorInfo, type ReactNode } from "react";
import { isRtlLanguage, TRANSLATIONS } from "../i18n/translations";
import { APP_LANGUAGE_STORAGE_KEY } from "../utils/storageCache";
import { saveJsCrashReport } from "../utils/diagnostics";
import type { LanguageCode } from "../types/chat";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

function getActiveLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(APP_LANGUAGE_STORAGE_KEY) as LanguageCode | null;
    if (saved && ["en", "bn", "ar", "ur", "hi", "es"].includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return "en";
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: "",
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("SUR ErrorBoundary:", error, info.componentStack);
    saveJsCrashReport(
      "react_error_boundary",
      error?.message || "UI render crash",
      [error?.stack, info?.componentStack].filter(Boolean).join("\n")
    );
  }

  render() {
    if (this.state.hasError) {
      const lang = getActiveLanguage();
      const t = TRANSLATIONS[lang];
      let friendly = t.errors.unexpectedTitle;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed?.error) friendly = parsed.error;
      } catch {
        if (this.state.message) friendly = this.state.message;
      }
      return (
        <div
          dir={isRtlLanguage(lang) ? "rtl" : "ltr"}
          className="h-full w-full flex flex-col items-center justify-center p-6 bg-slate-50 text-center space-y-4"
        >
          <p className="text-sm font-medium text-slate-800 max-w-md">{friendly}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] px-5 rounded-xl bg-[#167BE0] text-white text-sm font-semibold shadow-sm"
          >
            {t.errors.reloadButton}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
