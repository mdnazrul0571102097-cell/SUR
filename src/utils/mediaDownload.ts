interface SurBackMediaPlugin {
  saveMediaToDevice?: (options: {
    base64?: string;
    url?: string;
    mimeType?: string;
    fileName?: string;
  }) => Promise<{
    saved: boolean;
    fileName?: string;
    location?: string;
    uri?: string;
  }>;
}

function getSurBackMediaPlugin(): SurBackMediaPlugin | null {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          Plugins?: { SurBack?: SurBackMediaPlugin };
        };
      }
    ).Capacitor;
    if (cap?.Plugins?.SurBack?.saveMediaToDevice) {
      return cap.Plugins.SurBack;
    }
    return null;
  } catch {
    return null;
  }
}

function inferExtension(mimeType: string): string {
  const m = mimeType.toLowerCase();
  if (m.includes("png")) return "png";
  if (m.includes("webp")) return "webp";
  if (m.includes("gif")) return "gif";
  if (m.includes("jpeg") || m.includes("jpg")) return "jpg";
  if (m.includes("webm")) return "webm";
  if (m.includes("mp4") || m.includes("video/")) return "mp4";
  if (m.includes("pdf")) return "pdf";
  if (m.includes("mpeg") || m.includes("mp3")) return "mp3";
  if (m.includes("wav")) return "wav";
  if (m.includes("ogg")) return "ogg";
  if (m.includes("zip")) return "zip";
  if (m.includes("text/plain")) return "txt";
  if (m.includes("image/")) return "jpg";
  return "bin";
}

function sanitizeFileName(rawName: string | undefined, mimeType: string): string {
  const ext = inferExtension(mimeType);
  let clean = (rawName || "").trim().replace(/[\\/:*?"<>|\r\n\t]+/g, "_");
  clean = clean.replace(/^\.+/, "");
  if (!clean) {
    return `SUR_${Date.now()}.${ext}`;
  }
  if (!clean.includes(".")) {
    return `${clean}.${ext}`;
  }
  return clean;
}

function parseMimeFromDataUrl(dataUrl: string, fallback: string): string {
  if (!dataUrl.startsWith("data:")) return fallback;
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx <= 5) return fallback;
  const header = dataUrl.slice(5, commaIdx);
  const semiIdx = header.indexOf(";");
  const mime = (semiIdx > 0 ? header.slice(0, semiIdx) : header).trim();
  return mime || fallback;
}

async function blobUrlToDataUrl(blobUrl: string): Promise<{ dataUrl: string; mimeType: string }> {
  const res = await fetch(blobUrl);
  if (!res.ok) {
    throw new Error("Could not read media data");
  }
  const blob = await res.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string" && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error("Could not encode media data"));
      }
    };
    reader.onerror = () => reject(new Error("Could not encode media data"));
    reader.readAsDataURL(blob);
  });
  return { dataUrl, mimeType: blob.type || parseMimeFromDataUrl(dataUrl, "application/octet-stream") };
}

/**
 * Saves an image, video, or document to the user's device.
 * - On Android Capacitor APK: uses native SurBack.saveMediaToDevice (MediaStore -> Gallery/Downloads).
 * - On Web / PWA: triggers a real Blob anchor download.
 */
export async function saveMediaFileToDevice(options: {
  sourceUrl: string;
  fileName?: string;
  mimeType?: string;
}): Promise<{ saved: boolean; fileName: string; location?: string }> {
  const source = (options.sourceUrl || "").trim();
  if (!source) {
    throw new Error("Media is not loaded yet");
  }

  let effectiveMime = (options.mimeType || "").trim() || "application/octet-stream";
  if (source.startsWith("data:")) {
    effectiveMime = parseMimeFromDataUrl(source, effectiveMime);
  }
  const finalName = sanitizeFileName(options.fileName, effectiveMime);
  const nativePlugin = getSurBackMediaPlugin();

  if (nativePlugin?.saveMediaToDevice) {
    if (source.startsWith("data:")) {
      const res = await nativePlugin.saveMediaToDevice({
        base64: source,
        mimeType: effectiveMime,
        fileName: finalName,
      });
      if (!res?.saved) {
        throw new Error("Could not save file to device");
      }
      return { saved: true, fileName: res.fileName || finalName, location: res.location };
    }

    if (source.startsWith("https://") || source.startsWith("http://")) {
      const res = await nativePlugin.saveMediaToDevice({
        url: source,
        mimeType: effectiveMime,
        fileName: finalName,
      });
      if (!res?.saved) {
        throw new Error("Could not save file to device");
      }
      return { saved: true, fileName: res.fileName || finalName, location: res.location };
    }

    if (source.startsWith("blob:")) {
      const converted = await blobUrlToDataUrl(source);
      const mime = converted.mimeType || effectiveMime;
      const safeName = sanitizeFileName(options.fileName, mime);
      const res = await nativePlugin.saveMediaToDevice({
        base64: converted.dataUrl,
        mimeType: mime,
        fileName: safeName,
      });
      if (!res?.saved) {
        throw new Error("Could not save file to device");
      }
      return { saved: true, fileName: res.fileName || safeName, location: res.location };
    }

    // Fallback: raw base64 string without data: prefix
    const res = await nativePlugin.saveMediaToDevice({
      base64: source,
      mimeType: effectiveMime,
      fileName: finalName,
    });
    if (!res?.saved) {
      throw new Error("Could not save file to device");
    }
    return { saved: true, fileName: res.fileName || finalName, location: res.location };
  }

  // Web / PWA browser download
  let downloadHref = source;
  let objectUrlToRevoke: string | null = null;
  try {
    const res = await fetch(source);
    if (res.ok) {
      const blob = await res.blob();
      objectUrlToRevoke = URL.createObjectURL(blob);
      downloadHref = objectUrlToRevoke;
    }
  } catch {
    if (source.startsWith("http://") || source.startsWith("https://")) {
      // Fall back to direct URL download if CORS blocks fetch
      downloadHref = source;
    }
  }

  const a = document.createElement("a");
  a.href = downloadHref;
  a.download = finalName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (objectUrlToRevoke) {
    setTimeout(() => URL.revokeObjectURL(objectUrlToRevoke!), 5000);
  }
  return { saved: true, fileName: finalName };
}
