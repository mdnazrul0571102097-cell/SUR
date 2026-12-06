const rawBase =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "";

export const API_BASE_URL = rawBase.replace(/\/+$/, "");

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
