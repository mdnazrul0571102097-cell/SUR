export type CustomToneKind = "call" | "message";

interface StoredCustomToneRecord {
  kind: CustomToneKind;
  fileName: string;
  mimeType: string;
  blob: Blob;
  updatedAt: number;
}

interface CustomToneMeta {
  fileName: string;
  mimeType: string;
  updatedAt: number;
}

const DB_NAME = "sur_custom_tones_db";
const STORE_NAME = "tones";
const META_STORAGE_KEY = "sur_custom_tones_meta_v1";
const FALLBACK_DATA_PREFIX = "sur_custom_tone_data_v1_";

const cachedUrls: Partial<Record<CustomToneKind, { fileName: string; url: string }>> = {};
let preloadPromise: Promise<void> | null = null;

function readMetaMap(): Partial<Record<CustomToneKind, CustomToneMeta>> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<CustomToneKind, CustomToneMeta>>;
  } catch {
    return {};
  }
}

function writeMeta(kind: CustomToneKind, meta: CustomToneMeta): void {
  try {
    if (typeof localStorage === "undefined") return;
    const map = readMetaMap();
    map[kind] = meta;
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage restriction
  }
}

function openToneDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "kind" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB error"));
  });
}

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read file"));
    };
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

function setCachedObjectUrl(kind: CustomToneKind, fileName: string, blob: Blob): string {
  const prev = cachedUrls[kind];
  if (prev?.url && prev.url.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(prev.url);
    } catch {
      // Ignore revoke error
    }
  }
  const url = URL.createObjectURL(blob);
  cachedUrls[kind] = { fileName, url };
  return url;
}

export function getCustomToneMeta(kind: CustomToneKind): CustomToneMeta | null {
  const meta = readMetaMap()[kind];
  if (meta?.fileName) return meta;
  const cached = cachedUrls[kind];
  if (cached?.fileName) {
    return { fileName: cached.fileName, mimeType: "audio/*", updatedAt: Date.now() };
  }
  return null;
}

export function getCustomToneUrlSync(kind: CustomToneKind): string | null {
  const cached = cachedUrls[kind];
  if (cached?.url) return cached.url;
  try {
    if (typeof localStorage !== "undefined") {
      const dataUrl = localStorage.getItem(FALLBACK_DATA_PREFIX + kind);
      if (dataUrl) return dataUrl;
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function getCustomToneUrl(kind: CustomToneKind): Promise<string | null> {
  const syncUrl = getCustomToneUrlSync(kind);
  if (syncUrl) return syncUrl;

  try {
    const db = await openToneDb();
    const record = await new Promise<StoredCustomToneRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(kind);
      req.onsuccess = () => resolve(req.result as StoredCustomToneRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (record?.blob) {
      writeMeta(kind, {
        fileName: record.fileName,
        mimeType: record.mimeType,
        updatedAt: record.updatedAt,
      });
      return setCachedObjectUrl(kind, record.fileName, record.blob);
    }
  } catch {
    // Fall back to localStorage
  }

  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(FALLBACK_DATA_PREFIX + kind);
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function preloadCustomTones(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = Promise.all([getCustomToneUrl("call"), getCustomToneUrl("message")])
    .then(() => undefined)
    .catch(() => undefined);
  return preloadPromise;
}

export async function saveCustomTone(
  kind: CustomToneKind,
  file: File
): Promise<{ fileName: string; url: string }> {
  const mimeType = file.type || "audio/mpeg";
  const fileName = file.name.trim() || (kind === "call" ? "Custom Ringtone" : "Custom Tone");
  const updatedAt = Date.now();
  const record: StoredCustomToneRecord = {
    kind,
    fileName,
    mimeType,
    blob: file,
    updatedAt,
  };

  let savedToDb = false;
  try {
    const db = await openToneDb();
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

  writeMeta(kind, { fileName, mimeType, updatedAt });

  // Also store small files (< 1.5MB) or fallback when IDB unavailable in localStorage
  if (!savedToDb || file.size <= 1_500_000) {
    try {
      const dataUrl = await fileToDataUrl(file);
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(FALLBACK_DATA_PREFIX + kind, dataUrl);
      }
    } catch {
      // Ignore quota if IndexedDB succeeded
    }
  } else {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(FALLBACK_DATA_PREFIX + kind);
      }
    } catch {
      // Ignore
    }
  }

  const url = setCachedObjectUrl(kind, fileName, file);
  return { fileName, url };
}
