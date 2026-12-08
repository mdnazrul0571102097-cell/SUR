import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: "",
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "Unexpected application error",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("SUR ErrorBoundary:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      let friendly = "Something went wrong. Please reload SUR.";
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed?.error) friendly = parsed.error;
      } catch {
        if (this.state.message) friendly = this.state.message;
      }
      return (
        <div className="h-full w-full flex flex-col items-center justify-center p-6 bg-slate-50 text-center space-y-4">
          <p className="text-sm font-medium text-slate-800 max-w-md">{friendly}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] px-5 rounded-xl bg-[#0B84E8] text-white text-sm font-semibold shadow-sm"
          >
            Reload SUR
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
