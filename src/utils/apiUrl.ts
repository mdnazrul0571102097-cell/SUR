const rawBase =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "";

export const API_BASE_URL = rawBase.replace(/\/+$/, "");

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
