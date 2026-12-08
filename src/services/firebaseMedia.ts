const CLOUDINARY_CLOUD_NAME = "ikl4vufs";
const CLOUDINARY_UPLOAD_PRESET = "sur_unsigned";

const downloadCache = new Map<string, string>();
const deleteTokenByPath = new Map<string, string>();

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

  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: contentType });
  const formData = new FormData();
  formData.append("file", blob, fileName);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  formData.append("folder", folder);
  formData.append("tags", tags);

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`;
  const res = await fetch(endpoint, {
    method: "POST",
    body: formData,
  });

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

export async function fetchUrlAsBase64(url: string): Promise<string> {
  if (/^data:/i.test(url)) {
    const commaIdx = url.indexOf(",");
    return commaIdx >= 0 ? url.slice(commaIdx + 1) : url;
  }

  const cached = downloadCache.get(url);
  if (cached) return cached;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error("Failed to download media.");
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
    await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/delete_by_token`,
      { method: "POST", body: form }
    );
  } catch {
    // Ignore delete_by_token window expiration or network failure
  }
}
