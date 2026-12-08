import type { AutoDownloadMode } from "../types/chat";

export const DOWNLOADED_MEDIA_IDS_KEY = "sur_downloaded_media_ids_v1";
export const OUTBOUND_TRANSLATE_STORAGE_KEY = "sur_outbound_translate_enabled";
export const APP_LANGUAGE_STORAGE_KEY = "sur_app_language_v1";

// Shared in-memory downloaded media dataUrl cache for active session
export const sessionMediaCache = new Map<string, string>();

export function readDownloadedMediaIdSet(): Set<string> {
  try {
    const raw = localStorage.getItem(DOWNLOADED_MEDIA_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

export function hasDownloadedMediaOnDevice(messageId: string): boolean {
  if (!messageId) return false;
  if (sessionMediaCache.has(messageId)) return true;
  return readDownloadedMediaIdSet().has(messageId);
}

export function markMediaDownloadedOnDevice(messageId: string): void {
  if (!messageId) return;
  try {
    const set = readDownloadedMediaIdSet();
    if (set.has(messageId)) return;
    set.add(messageId);
    const trimmed = Array.from(set).slice(-300);
    localStorage.setItem(DOWNLOADED_MEDIA_IDS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota restrictions
  }
}

function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str).length;
  }
  return str.length * 2;
}

const CACHE_KEY_PREFIXES = ["sur_cache_", "sur_translation_cache_"];
const EXACT_CACHE_KEYS = [DOWNLOADED_MEDIA_IDS_KEY, OUTBOUND_TRANSLATE_STORAGE_KEY];

export async function calculateRealCacheBytes(): Promise<number> {
  let total = 0;

  // 1. In-memory decoded media blobs cached during this session
  for (const [k, v] of sessionMediaCache.entries()) {
    total += utf8ByteLength(k) + utf8ByteLength(v);
  }

  // 2. Temporary SUR cache entries in localStorage (excluding auth/user/chat DB)
  try {
    if (typeof localStorage !== "undefined") {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        const isTempCache =
          EXACT_CACHE_KEYS.includes(key) ||
          CACHE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
        if (isTempCache) {
          const val = localStorage.getItem(key) || "";
          total += utf8ByteLength(key) + utf8ByteLength(val);
        }
      }
    }
  } catch {
    // Ignore storage access restriction
  }

  // 3. Browser CacheStorage API entries if present
  try {
    if (typeof caches !== "undefined") {
      const names = await caches.keys();
      for (const name of names) {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        for (const req of requests.slice(0, 60)) {
          const resp = await cache.match(req);
          if (resp) {
            const cl = resp.headers.get("content-length");
            if (cl && Number(cl) > 0) {
              total += Number(cl);
            } else {
              const buf = await resp.clone().arrayBuffer();
              total += buf.byteLength;
            }
          }
        }
      }
    }
  } catch {
    // Ignore CacheStorage unavailable
  }

  return total;
}

export async function clearSurCache(): Promise<number> {
  sessionMediaCache.clear();

  try {
    if (typeof localStorage !== "undefined") {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (
          EXACT_CACHE_KEYS.includes(key) ||
          CACHE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))
        ) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore
  }

  try {
    if (typeof caches !== "undefined") {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } catch {
    // Ignore
  }

  return calculateRealCacheBytes();
}

interface NetworkInfoLike {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}

export function shouldAutoDownloadMedia(
  weakNetworkMode: boolean,
  autoDownloadMedia: AutoDownloadMode = "wifi"
): boolean {
  if (weakNetworkMode) return false;
  if (autoDownloadMedia === "never") return false;

  const nav = typeof navigator !== "undefined"
    ? (navigator as Navigator & { connection?: NetworkInfoLike })
    : undefined;
  const conn = nav?.connection;

  if (conn?.saveData) return false;
  if (conn?.effectiveType === "slow-2g" || conn?.effectiveType === "2g") {
    return false;
  }

  if (autoDownloadMedia === "mobile") {
    return true;
  }

  // "wifi": allow auto-download unless browser explicitly reports cellular
  if (conn?.type && conn.type === "cellular") {
    return false;
  }
  return true;
}
