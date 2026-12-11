export interface CustomWallpaperMeta {
  fileName: string;
  updatedAt: number;
}

interface StoredWallpaperRecord {
  key: "chat_bg";
  fileName: string;
  mimeType: string;
  blob: Blob;
  updatedAt: number;
}

const DB_NAME = "sur_custom_wallpapers_db";
const STORE_NAME = "wallpapers";
const RECORD_KEY = "chat_bg" as const;
const META_STORAGE_KEY = "sur_custom_wallpaper_meta_v1";
const FALLBACK_DATA_KEY = "sur_custom_wallpaper_data_v1";
export const CUSTOM_WALLPAPER_EVENT = "sur:wallpaper-changed";

let cachedWallpaper: { fileName: string; url: string } | null = null;
let preloadPromise: Promise<void> | null = null;

function notifyWallpaperChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CUSTOM_WALLPAPER_EVENT));
  }
}

function readMeta(): CustomWallpaperMeta | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CustomWallpaperMeta;
  } catch {
    return null;
  }
}

function writeMeta(meta: CustomWallpaperMeta | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (meta) {
      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
    } else {
      localStorage.removeItem(META_STORAGE_KEY);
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

function setCachedObjectUrl(fileName: string, blob: Blob): string {
  if (cachedWallpaper?.url && cachedWallpaper.url.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(cachedWallpaper.url);
    } catch {
      // Ignore revoke error
    }
  }
  const url = URL.createObjectURL(blob);
  cachedWallpaper = { fileName, url };
  return url;
}

export function getCustomWallpaperMeta(): CustomWallpaperMeta | null {
  const meta = readMeta();
  if (meta?.fileName) return meta;
  if (cachedWallpaper?.fileName) {
    return { fileName: cachedWallpaper.fileName, updatedAt: Date.now() };
  }
  return null;
}

export function getCustomWallpaperUrlSync(): string | null {
  if (cachedWallpaper?.url) return cachedWallpaper.url;
  try {
    if (typeof localStorage !== "undefined") {
      const dataUrl = localStorage.getItem(FALLBACK_DATA_KEY);
      if (dataUrl) return dataUrl;
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function getCustomWallpaperUrl(): Promise<string | null> {
  const syncUrl = getCustomWallpaperUrlSync();
  if (syncUrl) return syncUrl;

  try {
    const db = await openWallpaperDb();
    const record = await new Promise<StoredWallpaperRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => resolve(req.result as StoredWallpaperRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (record?.blob) {
      writeMeta({ fileName: record.fileName, updatedAt: record.updatedAt });
      const url = setCachedObjectUrl(record.fileName, record.blob);
      notifyWallpaperChanged();
      return url;
    }
  } catch {
    // Fall back to localStorage
  }

  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(FALLBACK_DATA_KEY);
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function preloadCustomWallpaper(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = getCustomWallpaperUrl()
    .then(() => undefined)
    .catch(() => undefined);
  return preloadPromise;
}

export async function saveCustomWallpaper(
  file: File
): Promise<{ fileName: string; url: string }> {
  if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|bmp|avif|heic)$/i.test(file.name)) {
    throw new Error("Invalid image file");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Image too large");
  }

  const optimizedBlob = await optimizeWallpaperFile(file);
  const fileName = file.name.trim() || "Gallery Wallpaper";
  const updatedAt = Date.now();
  const record: StoredWallpaperRecord = {
    key: RECORD_KEY,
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

  writeMeta({ fileName, updatedAt });

  if (!savedToDb || optimizedBlob.size <= 1_400_000) {
    try {
      const dataUrl = await blobToDataUrl(optimizedBlob);
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(FALLBACK_DATA_KEY, dataUrl);
      }
    } catch {
      // Ignore quota if IndexedDB succeeded
    }
  } else {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(FALLBACK_DATA_KEY);
      }
    } catch {
      // Ignore
    }
  }

  const url = setCachedObjectUrl(fileName, optimizedBlob);
  notifyWallpaperChanged();
  return { fileName, url };
}
