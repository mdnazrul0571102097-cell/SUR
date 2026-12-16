import { apiUrl, isStandaloneNative } from "../utils/apiUrl";
import { firebaseAuth } from "./firebaseClient";

const CLOUDINARY_CLOUD_NAME = "ikl4vufs";
const CLOUDINARY_UPLOAD_PRESET = "sur_unsigned";

const downloadCache = new Map<string, string>();
const deleteTokenByPath = new Map<string, string>();

async function fetchWithTimeout(
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...(init || {}), signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function base64ToUint8Array(base64OrDataUrl: string): {
  bytes: Uint8Array;
  mimeType: string;
} {
  let mimeType = "application/octet-stream";
  let rawBase64 = base64OrDataUrl.trim();
  const dataPrefixMatch = /^data:([^;,]+)(?:;[^,]+)*;base64,(.*)$/s.exec(
    rawBase64
  );
  if (dataPrefixMatch) {
    mimeType = dataPrefixMatch[1];
    rawBase64 = dataPrefixMatch[2];
  }
  const binary = atob(rawBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { bytes, mimeType };
}

function getCloudinaryResourceType(contentType: string): "image" | "video" | "auto" {
  const lower = contentType.toLowerCase();
  if (lower.startsWith("image/")) return "image";
  if (lower.startsWith("video/") || lower.startsWith("audio/")) return "video";
  return "auto";
}

function getUploadMetaForPath(storagePath: string): {
  folder: string;
  tags: string;
} {
  if (storagePath.startsWith("avatars/")) {
    return {
      folder: "sur/avatars",
      tags: "sur_profile,permanent",
    };
  }
  if (storagePath.startsWith("status_media/")) {
    return {
      folder: "sur/status_media",
      tags: "sur_status,ttl_24h",
    };
  }
  return {
    folder: "sur/chat_media",
    tags: "sur_chat,ttl_30d",
  };
}

function optimizeCloudinaryDeliveryUrl(
  secureUrl: string,
  resourceType: "image" | "video" | "auto",
  contentType: string
): string {
  if (resourceType === "image" && secureUrl.includes("/image/upload/")) {
    return secureUrl.replace("/image/upload/", "/image/upload/q_auto,f_auto/");
  }
  if (
    resourceType === "video" &&
    contentType.toLowerCase().startsWith("video/") &&
    secureUrl.includes("/video/upload/")
  ) {
    return secureUrl.replace("/video/upload/", "/video/upload/q_auto/");
  }
  return secureUrl;
}

async function uploadDirectToCloudinary(
  storagePath: string,
  bytes: Uint8Array,
  contentType: string,
  resourceType: "image" | "video" | "auto",
  folder: string,
  tags: string,
  fileName: string
): Promise<string> {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: contentType });
  const formData = new FormData();
  formData.append("file", blob, fileName);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  formData.append("folder", folder);
  formData.append("tags", tags);

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`;
  const res = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      body: formData,
    },
    22_000
  );

  const data = (await res.json().catch(() => ({}))) as {
    secure_url?: string;
    delete_token?: string;
    error?: { message?: string };
  };

  if (!res.ok || !data.secure_url) {
    throw new Error(
      data?.error?.message || "Failed to upload media to Cloudinary."
    );
  }

  if (data.delete_token) {
    deleteTokenByPath.set(storagePath, data.delete_token);
  }

  return optimizeCloudinaryDeliveryUrl(data.secure_url, resourceType, contentType);
}

async function uploadViaServerProxy(
  storagePath: string,
  rawBase64: string,
  contentType: string,
  folder: string,
  tags: string,
  fileName: string
): Promise<string> {
  const idToken = await firebaseAuth.currentUser?.getIdToken().catch(() => undefined);
  if (!idToken) {
    throw new Error("Authentication required for media proxy upload.");
  }
  const res = await fetchWithTimeout(
    apiUrl("/api/media/upload"),
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "SUR-App",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        base64: rawBase64,
        mimeType: contentType,
        fileName,
        folder,
        tags,
      }),
    },
    22_000
  );
  const data = (await res.json().catch(() => ({}))) as {
    secureUrl?: string;
    deleteToken?: string;
    error?: string;
  };
  if (!res.ok || !data.secureUrl) {
    throw new Error(data.error || "Media proxy upload failed.");
  }
  if (data.deleteToken) {
    deleteTokenByPath.set(storagePath, data.deleteToken);
  }
  return data.secureUrl;
}

export async function uploadBase64ToStorage(
  storagePath: string,
  base64OrDataUrl: string,
  explicitMimeType?: string
): Promise<string> {
  const { bytes, mimeType } = base64ToUint8Array(base64OrDataUrl);
  const contentType =
    explicitMimeType ||
    (mimeType !== "application/octet-stream" ? mimeType : "image/jpeg");

  const resourceType = getCloudinaryResourceType(contentType);
  const { folder, tags } = getUploadMetaForPath(storagePath);
  const fileName = storagePath.split("/").pop() || `sur_${Date.now()}`;
  const cleanBase64 = base64OrDataUrl.includes(",")
    ? base64OrDataUrl.split(",")[1]
    : base64OrDataUrl.trim();

  const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;

  // 1. Direct upload to Cloudinary (with 1 fast retry on transient network glitch; skip retries when offline)
  let lastErr: unknown;
  if (!isOffline) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await uploadDirectToCloudinary(
          storagePath,
          bytes,
          contentType,
          resourceType,
          folder,
          tags,
          fileName
        );
      } catch (err) {
        lastErr = err;
        if (attempt === 0 && (typeof navigator === "undefined" || navigator.onLine !== false)) {
          await new Promise((r) => setTimeout(r, 350));
        } else {
          break;
        }
      }
    }

    // 2. Fallback to same-origin server proxy (/api/media/upload) when reachable
    if (!isStandaloneNative()) {
      try {
        return await uploadViaServerProxy(
          storagePath,
          cleanBase64,
          contentType,
          folder,
          tags,
          fileName
        );
      } catch (proxyErr) {
        lastErr = proxyErr;
      }
    }
  } else {
    lastErr = new Error("No internet connection.");
  }

  // 3. Offline / restricted-network fallback: store compact media directly in Firestore if within 750KB limit
  const inlineDataUrl = `data:${contentType.split(";")[0].trim()};base64,${cleanBase64}`;
  if (inlineDataUrl.length <= 750_000) {
    return inlineDataUrl;
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error("Failed to upload media. Please check your internet connection.");
}

export async function fetchUrlAsBase64(url: string): Promise<string> {
  if (/^data:/i.test(url)) {
    const commaIdx = url.indexOf(",");
    return commaIdx >= 0 ? url.slice(commaIdx + 1) : url;
  }

  const cached = downloadCache.get(url);
  if (cached) return cached;

  let res: Response | null = null;
  let lastErr: unknown;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("No internet connection. Unable to download media.");
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      res = await fetchWithTimeout(url, undefined, 16_000);
      if (res.ok) break;
    } catch (err) {
      lastErr = err;
      if (attempt === 0 && (typeof navigator === "undefined" || navigator.onLine !== false)) {
        await new Promise((r) => setTimeout(r, 300));
      } else {
        break;
      }
    }
  }
  if (!res || !res.ok) {
    throw lastErr instanceof Error ? lastErr : new Error("Failed to download media.");
  }
  const buffer = await res.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  const base64 = btoa(binary);
  if (downloadCache.size > 40) {
    const firstKey = downloadCache.keys().next().value;
    if (firstKey) downloadCache.delete(firstKey);
  }
  downloadCache.set(url, base64);
  return base64;
}

export async function deleteStorageObjectSafe(storagePath?: string): Promise<void> {
  if (!storagePath) return;
  const deleteToken = deleteTokenByPath.get(storagePath);
  if (!deleteToken) return;
  deleteTokenByPath.delete(storagePath);
  try {
    const form = new FormData();
    form.append("token", deleteToken);
    await fetchWithTimeout(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/delete_by_token`,
      { method: "POST", body: form },
      6_000
    );
  } catch {
    // Ignore delete_by_token window expiration or network failure
  }
}
