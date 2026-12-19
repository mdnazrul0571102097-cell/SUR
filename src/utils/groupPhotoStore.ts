const GROUP_PHOTOS_STORAGE_KEY = "sur_group_photos_v1";
const GROUP_PHOTOS_CHANNEL = "sur_group_photos_v1";
export const GROUP_PHOTO_CHANGED_EVENT = "sur:group-photo-changed";

function readPhotoMap(): Record<string, string> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(GROUP_PHOTOS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

function writePhotoMap(map: Record<string, string>): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(GROUP_PHOTOS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function notifyGroupPhotoChanged(groupId: string): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(GROUP_PHOTO_CHANGED_EVENT, { detail: { groupId } })
    );
  }
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const ch = new BroadcastChannel(GROUP_PHOTOS_CHANNEL);
      ch.postMessage({ groupId });
      ch.close();
    } catch {
      // Ignore
    }
  }
}

export function getGroupPhoto(groupId: string): string {
  if (!groupId) return "";
  return readPhotoMap()[groupId] || "";
}

export function saveGroupPhoto(groupId: string, dataUrl: string, silent = false): void {
  if (!groupId) return;
  const map = readPhotoMap();
  if (dataUrl) {
    map[groupId] = dataUrl;
  } else {
    delete map[groupId];
  }
  writePhotoMap(map);
  if (!silent) {
    notifyGroupPhotoChanged(groupId);
  }
}

export function removeGroupPhoto(groupId: string): void {
  if (!groupId) return;
  const map = readPhotoMap();
  if (!(groupId in map)) return;
  delete map[groupId];
  writePhotoMap(map);
  notifyGroupPhotoChanged(groupId);
}

/**
 * Compresses any picked image file into a crisp square 320x320 JPEG data URL (~18–35 KB)
 * suitable for instant display across Chats list, Group Header, and Group Profile.
 */
export async function compressGroupPhotoFile(file: File): Promise<string> {
  if (
    !file.type.startsWith("image/") &&
    !/\.(png|jpe?g|webp|gif|bmp|avif|heic)$/i.test(file.name)
  ) {
    throw new Error("Invalid image file");
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Image too large");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Could not read image"));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image"));
      img.onload = () => {
        try {
          const targetSize = 320;
          const canvas = document.createElement("canvas");
          canvas.width = targetSize;
          canvas.height = targetSize;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(reader.result as string);
            return;
          }
          // Center-crop square so portraits and group photos frame cleanly
          const srcSide = Math.min(img.width || targetSize, img.height || targetSize);
          const sx = Math.max(0, Math.round(((img.width || srcSide) - srcSide) / 2));
          const sy = Math.max(0, Math.round(((img.height || srcSide) - srcSide) / 2));
          ctx.drawImage(img, sx, sy, srcSide, srcSide, 0, 0, targetSize, targetSize);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          resolve(dataUrl);
        } catch {
          resolve(reader.result as string);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
