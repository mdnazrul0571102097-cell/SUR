function normalizeApiBaseUrl(raw?: string): string {
  const trimmed = (raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.protocol === "http:" &&
        !/^(localhost|127\.0\.0\.1)$/i.test(parsed.hostname)
      ) {
        parsed.protocol = "https:";
      }
      return parsed.toString().replace(/\/+$/, "");
    } catch {
      return trimmed;
    }
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`.replace(/\/+$/, "");
  }
  return trimmed;
}

export const API_BASE_URL = normalizeApiBaseUrl(
  import.meta.env.VITE_API_BASE_URL as string | undefined
);

let localFallbackActivated = false;

export function enableLocalModeFallback(): void {
  localFallbackActivated = true;
}

export function isStandaloneNative(): boolean {
  if (localFallbackActivated) return true;
  if (API_BASE_URL) return false;
  if (typeof window === "undefined") return false;
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  const { protocol, host } = window.location;
  if (protocol === "capacitor:" || protocol === "file:") return true;
  if (protocol === "https:" && host === "localhost") return true;
  return false;
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalized}` : normalized;
}

export function wsUrl(pathWithQuery: string): string {
  const normalized = pathWithQuery.startsWith("/")
    ? pathWithQuery
    : `/${pathWithQuery}`;
  if (API_BASE_URL) {
    try {
      const parsed = new URL(API_BASE_URL);
      const protocol = parsed.protocol === "https:" ? "wss:" : "ws:";
      return `${protocol}//${parsed.host}${normalized}`;
    } catch {
      // Fallback to current host if VITE_API_BASE_URL is malformed
    }
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${normalized}`;
}
