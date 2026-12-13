export interface CustomWallpaperMeta {
  fileName: string;
  updatedAt: number;
}

interface StoredWallpaperRecord {
  key: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
  updatedAt: number;
}

const DB_NAME = "sur_custom_wallpapers_db";
const STORE_NAME = "wallpapers";
const GLOBAL_RECORD_KEY = "chat_bg";
const META_STORAGE_PREFIX = "sur_custom_wallpaper_meta_v1";
const FALLBACK_DATA_PREFIX = "sur_custom_wallpaper_data_v1";
export const CUSTOM_WALLPAPER_EVENT = "sur:wallpaper-changed";

const cachedWallpapers = new Map<string, { fileName: string; url: string }>();
const preloadPromises = new Map<string, Promise<void>>();

function recordKeyFor(peerId?: string): string {
  return peerId ? `chat_bg_peer_${peerId}` : GLOBAL_RECORD_KEY;
}

function metaStorageKeyFor(peerId?: string): string {
  return peerId ? `${META_STORAGE_PREFIX}_peer_${peerId}` : META_STORAGE_PREFIX;
}

function fallbackDataKeyFor(peerId?: string): string {
  return peerId ? `${FALLBACK_DATA_PREFIX}_peer_${peerId}` : FALLBACK_DATA_PREFIX;
}

function notifyWallpaperChanged(peerId?: string): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(CUSTOM_WALLPAPER_EVENT, { detail: { peerId: peerId || null } })
    );
  }
}

function readMeta(peerId?: string): CustomWallpaperMeta | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(metaStorageKeyFor(peerId));
    if (!raw) return null;
    return JSON.parse(raw) as CustomWallpaperMeta;
  } catch {
    return null;
  }
}

function writeMeta(meta: CustomWallpaperMeta | null, peerId?: string): void {
  try {
    if (typeof localStorage === "undefined") return;
    const key = metaStorageKeyFor(peerId);
    if (meta) {
      localStorage.setItem(key, JSON.stringify(meta));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage restriction
  }
}

function openWallpaperDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB error"));
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read image"));
    };
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(blob);
  });
}

async function optimizeWallpaperFile(file: File): Promise<Blob> {
  if (typeof document === "undefined" || typeof createImageBitmap === "undefined") {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = 1440;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const outBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.86)
    );
    return outBlob && outBlob.size > 0 ? outBlob : file;
  } catch {
    return file;
  }
}

function setCachedObjectUrl(recordKey: string, fileName: string, blob: Blob): string {
  const prev = cachedWallpapers.get(recordKey);
  if (prev?.url && prev.url.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(prev.url);
    } catch {
      // Ignore revoke error
    }
  }
  const url = URL.createObjectURL(blob);
  cachedWallpapers.set(recordKey, { fileName, url });
  return url;
}

export function getCustomWallpaperMeta(peerId?: string): CustomWallpaperMeta | null {
  const meta = readMeta(peerId);
  if (meta?.fileName) return meta;
  const cached = cachedWallpapers.get(recordKeyFor(peerId));
  if (cached?.fileName) {
    return { fileName: cached.fileName, updatedAt: Date.now() };
  }
  return null;
}

export function getCustomWallpaperUrlSync(peerId?: string): string | null {
  const cached = cachedWallpapers.get(recordKeyFor(peerId));
  if (cached?.url) return cached.url;
  try {
    if (typeof localStorage !== "undefined") {
      const dataUrl = localStorage.getItem(fallbackDataKeyFor(peerId));
      if (dataUrl) return dataUrl;
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function getCustomWallpaperUrl(peerId?: string): Promise<string | null> {
  const syncUrl = getCustomWallpaperUrlSync(peerId);
  if (syncUrl) return syncUrl;

  const key = recordKeyFor(peerId);
  try {
    const db = await openWallpaperDb();
    const record = await new Promise<StoredWallpaperRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result as StoredWallpaperRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (record?.blob) {
      writeMeta({ fileName: record.fileName, updatedAt: record.updatedAt }, peerId);
      const url = setCachedObjectUrl(key, record.fileName, record.blob);
      notifyWallpaperChanged(peerId);
      return url;
    }
  } catch {
    // Fall back to localStorage
  }

  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(fallbackDataKeyFor(peerId));
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function preloadCustomWallpaper(peerId?: string): Promise<void> {
  const key = recordKeyFor(peerId);
  const existing = preloadPromises.get(key);
  if (existing) return existing;
  const p = getCustomWallpaperUrl(peerId)
    .then(() => undefined)
    .catch(() => undefined);
  preloadPromises.set(key, p);
  return p;
}

export async function saveCustomWallpaper(
  file: File,
  peerId?: string
): Promise<{ fileName: string; url: string }> {
  if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|bmp|avif|heic)$/i.test(file.name)) {
    throw new Error("Invalid image file");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Image too large");
  }

  const key = recordKeyFor(peerId);
  const optimizedBlob = await optimizeWallpaperFile(file);
  const fileName = file.name.trim() || "Gallery Wallpaper";
  const updatedAt = Date.now();
  const record: StoredWallpaperRecord = {
    key,
    fileName,
    mimeType: optimizedBlob.type || "image/jpeg",
    blob: optimizedBlob,
    updatedAt,
  };

  let savedToDb = false;
  try {
    const db = await openWallpaperDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    savedToDb = true;
  } catch {
    savedToDb = false;
  }

  writeMeta({ fileName, updatedAt }, peerId);

  const fallbackKey = fallbackDataKeyFor(peerId);
  if (!savedToDb || optimizedBlob.size <= 1_400_000) {
    try {
      const dataUrl = await blobToDataUrl(optimizedBlob);
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(fallbackKey, dataUrl);
      }
    } catch {
      // Ignore quota if IndexedDB succeeded
    }
  } else {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(fallbackKey);
      }
    } catch {
      // Ignore
    }
  }

  const url = setCachedObjectUrl(key, fileName, optimizedBlob);
  notifyWallpaperChanged(peerId);
  return { fileName, url };
}

export async function clearAllPeerCustomWallpapers(): Promise<void> {
  // Revoke & clear in-memory cached peer wallpapers
  for (const [key, entry] of Array.from(cachedWallpapers.entries())) {
    if (key.startsWith("chat_bg_peer_")) {
      if (entry.url.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(entry.url);
        } catch {
          // Ignore
        }
      }
      cachedWallpapers.delete(key);
      preloadPromises.delete(key);
    }
  }

  // Clear localStorage peer wallpaper entries
  try {
    if (typeof localStorage !== "undefined") {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (
          k &&
          (k.startsWith(`${META_STORAGE_PREFIX}_peer_`) ||
            k.startsWith(`${FALLBACK_DATA_PREFIX}_peer_`))
        ) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    }
  } catch {
    // Ignore
  }

  // Clear IndexedDB peer wallpaper records
  try {
    const db = await openWallpaperDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = req.result || [];
        for (const k of keys) {
          if (typeof k === "string" && k.startsWith("chat_bg_peer_")) {
            store.delete(k);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }

  notifyWallpaperChanged();
}
