import type { MediaQuality } from "../types/chat";

export interface CompressedMediaResult {
  base64: string;
  dataUrl: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  quality: MediaQuality;
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image."));
    };
    img.src = url;
  });
}

export async function compressImage(
  file: Blob,
  quality: MediaQuality
): Promise<CompressedMediaResult> {
  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width || 800;
  const srcH = img.naturalHeight || img.height || 600;

  // Normal: target <= 200 KB (aiming 100-200 KB); HD: target <= 1 MB (aiming 500 KB - 1 MB)
  const targetMaxBytes = quality === "normal" ? 195 * 1024 : 980 * 1024;
  let maxEdge = quality === "normal" ? 1080 : 1920;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas is not available.");
  }

  let bestDataUrl = "";
  let bestBase64 = "";
  let bestBytes = Infinity;
  let finalW = srcW;
  let finalH = srcH;

  // Try dimension tiers if needed so large photos always reach target budget cleanly
  const edgeTiers =
    quality === "normal" ? [maxEdge, 840, 640] : [maxEdge, 1440, 1080];

  for (const edge of edgeTiers) {
    const scale = Math.min(1, edge / Math.max(srcW, srcH));
    finalW = Math.max(1, Math.round(srcW * scale));
    finalH = Math.max(1, Math.round(srcH * scale));
    canvas.width = finalW;
    canvas.height = finalH;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, finalW, finalH);
    ctx.drawImage(img, 0, 0, finalW, finalH);

    // Search JPEG quality from high to low
    const qualities =
      quality === "normal"
        ? [0.78, 0.66, 0.56, 0.46, 0.38, 0.3]
        : [0.92, 0.85, 0.78, 0.68, 0.58];

    for (const q of qualities) {
      const dataUrl = canvas.toDataURL("image/jpeg", q);
      const base64 = dataUrl.split(",")[1] || "";
      const bytes = estimateBase64Bytes(base64);
      if (bytes < bestBytes) {
        bestBytes = bytes;
        bestDataUrl = dataUrl;
        bestBase64 = base64;
      }
      if (bytes <= targetMaxBytes) {
        return {
          base64,
          dataUrl,
          mimeType: "image/jpeg",
          sizeBytes: bytes,
          width: finalW,
          height: finalH,
          quality,
        };
      }
    }
  }

  return {
    base64: bestBase64,
    dataUrl: bestDataUrl,
    mimeType: "image/jpeg",
    sizeBytes: bestBytes,
    width: finalW,
    height: finalH,
    quality,
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      resolve(b64);
    };
    reader.onerror = () => reject(new Error("Failed to read compressed video."));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedVideoMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
    "video/mp4",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

export async function compressVideo(
  file: File,
  quality: MediaQuality,
  onProgress?: (pct: number) => void
): Promise<CompressedMediaResult> {
  // Normal: ~3-4 MB for ~20 MB source; HD: ~8-10 MB for ~20 MB source
  const maxBytes = quality === "normal" ? 4 * 1024 * 1024 : 10 * 1024 * 1024;
  const targetBytes = quality === "normal" ? 3.5 * 1024 * 1024 : 9 * 1024 * 1024;
  const maxDim = quality === "normal" ? 640 : 1280;

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Video load timeout.")), 10000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Could not read video."));
      };
    });

    const srcW = video.videoWidth || 640;
    const srcH = video.videoHeight || 360;
    const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;

    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    // Ensure even dimensions for codecs
    const outW = Math.max(2, Math.round((srcW * scale) / 2) * 2);
    const outH = Math.max(2, Math.round((srcH * scale) / 2) * 2);

    const mimeType = pickSupportedVideoMime();
    const canCanvasStream =
      typeof HTMLCanvasElement !== "undefined" &&
      "captureStream" in HTMLCanvasElement.prototype &&
      Boolean(mimeType);

    if (canCanvasStream && durationSec <= 120) {
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");

      if (ctx) {
        const stream = canvas.captureStream(24);
        // Attach audio track if browser exposes captureStream on <video>
        const videoWithCapture = video as HTMLVideoElement & {
          captureStream?: () => MediaStream;
          mozCaptureStream?: () => MediaStream;
        };
        try {
          const mediaSrcStream =
            videoWithCapture.captureStream?.() || videoWithCapture.mozCaptureStream?.();
          mediaSrcStream?.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        } catch {
          // Proceed video-only if audio capture is restricted
        }

        const audioBps = 48000;
        const computedVideoBps = Math.floor((targetBytes * 8) / Math.max(1, durationSec)) - audioBps;
        const videoBitsPerSecond =
          quality === "normal"
            ? Math.max(220_000, Math.min(750_000, computedVideoBps))
            : Math.max(600_000, Math.min(1_800_000, computedVideoBps));

        const chunks: Blob[] = [];
        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond,
          audioBitsPerSecond: audioBps,
        });

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };

        const recordedBlob = await new Promise<Blob>((resolve, reject) => {
          let rafId = 0;
          let stopped = false;

          const finish = () => {
            if (stopped) return;
            stopped = true;
            cancelAnimationFrame(rafId);
            if (recorder.state !== "inactive") {
              recorder.stop();
            }
          };

          recorder.onstop = () => {
            const cleanMime = mimeType.split(";")[0] || "video/webm";
            resolve(new Blob(chunks, { type: cleanMime }));
          };
          recorder.onerror = () => {
            cancelAnimationFrame(rafId);
            reject(new Error("Video compression failed."));
          };

          const drawFrame = () => {
            if (video.paused || video.ended) {
              finish();
              return;
            }
            ctx.drawImage(video, 0, 0, outW, outH);
            if (onProgress && durationSec > 0) {
              onProgress(Math.min(99, Math.round((video.currentTime / durationSec) * 100)));
            }
            rafId = requestAnimationFrame(drawFrame);
          };

          video.onended = finish;
          video.currentTime = 0;
          recorder.start(250);
          video
            .play()
            .then(() => {
              rafId = requestAnimationFrame(drawFrame);
            })
            .catch((err) => {
              finish();
              reject(err);
            });
        });

        onProgress?.(100);
        if (recordedBlob.size > 0 && recordedBlob.size <= maxBytes) {
          const base64 = await blobToBase64(recordedBlob);
          const cleanMime = recordedBlob.type || "video/webm";
          return {
            base64,
            dataUrl: `data:${cleanMime};base64,${base64}`,
            mimeType: cleanMime,
            sizeBytes: recordedBlob.size,
            width: outW,
            height: outH,
            quality,
          };
        }
      }
    }

    // Fallback when browser lacks captureStream or clip is tiny and already within budget
    if (file.size <= maxBytes) {
      const base64 = await blobToBase64(file);
      const cleanMime = file.type || "video/mp4";
      return {
        base64,
        dataUrl: `data:${cleanMime};base64,${base64}`,
        mimeType: cleanMime,
        sizeBytes: file.size,
        width: outW,
        height: outH,
        quality,
      };
    }

    throw new Error(
      quality === "normal"
        ? "Video is too large after compression (limit 4 MB in Normal mode)."
        : "Video exceeds the 10 MB HD limit."
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function dataUrlToFile(dataUrl: string, fileName: string, mimeType: string): File {
  const parts = dataUrl.split(",");
  const b64 = parts[1] || "";
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new File([bytes], fileName, { type: mimeType });
}

export async function getVideoDurationSec(file: Blob): Promise<number> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "metadata";
  video.src = objectUrl;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Video metadata timeout.")), 8000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Could not inspect video duration."));
      };
    });
    return Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressStatusPhoto(
  file: Blob
): Promise<CompressedMediaResult> {
  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width || 1080;
  const srcH = img.naturalHeight || img.height || 1080;

  // Status policy: max 1080px edge, 75%-80% JPEG quality (~150-300 KB)
  const targetMaxBytes = 300 * 1024;
  const hardFallbackBytes = 420 * 1024;
  const edgeTiers = [1080, 960, 840];

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas is not available.");
  }

  let bestDataUrl = "";
  let bestBase64 = "";
  let bestBytes = Infinity;
  let finalW = srcW;
  let finalH = srcH;

  for (const edge of edgeTiers) {
    const scale = Math.min(1, edge / Math.max(srcW, srcH));
    finalW = Math.max(1, Math.round(srcW * scale));
    finalH = Math.max(1, Math.round(srcH * scale));
    canvas.width = finalW;
    canvas.height = finalH;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, finalW, finalH);
    ctx.drawImage(img, 0, 0, finalW, finalH);

    const qualities = edge === 1080 ? [0.78, 0.75, 0.7] : [0.75, 0.65, 0.55];
    for (const q of qualities) {
      const dataUrl = canvas.toDataURL("image/jpeg", q);
      const base64 = dataUrl.split(",")[1] || "";
      const bytes = estimateBase64Bytes(base64);
      if (bytes < bestBytes) {
        bestBytes = bytes;
        bestDataUrl = dataUrl;
        bestBase64 = base64;
      }
      if (bytes <= targetMaxBytes || (edge < 1080 && bytes <= hardFallbackBytes)) {
        return {
          base64,
          dataUrl,
          mimeType: "image/jpeg",
          sizeBytes: bytes,
          width: finalW,
          height: finalH,
          quality: "normal",
        };
      }
    }
  }

  return {
    base64: bestBase64,
    dataUrl: bestDataUrl,
    mimeType: "image/jpeg",
    sizeBytes: bestBytes,
    width: finalW,
    height: finalH,
    quality: "normal",
  };
}

export async function compressStatusVideo(
  file: Blob,
  onProgress?: (pct: number) => void
): Promise<CompressedMediaResult & { durationSec: number }> {
  const maxDurationSec = 30;
  const maxBytes = 8 * 1024 * 1024; // compact 720p up to 30s

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Video load timeout.")), 10000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Could not read video."));
      };
    });

    const durationSec =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;

    if (durationSec > maxDurationSec + 0.6) {
      throw new Error("STATUS_VIDEO_TOO_LONG");
    }

    const srcW = video.videoWidth || 720;
    const srcH = video.videoHeight || 1280;

    // 720p cap: short edge <= 720 and long edge <= 1280
    const shortEdge = Math.min(srcW, srcH);
    const longEdge = Math.max(srcW, srcH);
    const scale = Math.min(1, 720 / shortEdge, 1280 / longEdge);
    const outW = Math.max(2, Math.round((srcW * scale) / 2) * 2);
    const outH = Math.max(2, Math.round((srcH * scale) / 2) * 2);

    const mimeType = pickSupportedVideoMime();
    const canCanvasStream =
      typeof HTMLCanvasElement !== "undefined" &&
      "captureStream" in HTMLCanvasElement.prototype &&
      Boolean(mimeType);

    if (canCanvasStream) {
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");

      if (ctx) {
        const stream = canvas.captureStream(24);
        const videoWithCapture = video as HTMLVideoElement & {
          captureStream?: () => MediaStream;
          mozCaptureStream?: () => MediaStream;
        };
        try {
          const mediaSrcStream =
            videoWithCapture.captureStream?.() || videoWithCapture.mozCaptureStream?.();
          mediaSrcStream?.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        } catch {
          // Continue video-only if audio stream capture is restricted
        }

        const audioBps = 48_000;
        const targetVideoBps = Math.max(
          750_000,
          Math.min(1_350_000, Math.floor((6.5 * 1024 * 1024 * 8) / Math.max(1, durationSec)) - audioBps)
        );

        const chunks: Blob[] = [];
        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: targetVideoBps,
          audioBitsPerSecond: audioBps,
        });

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };

        const recordedBlob = await new Promise<Blob>((resolve, reject) => {
          let rafId = 0;
          let stopped = false;

          const finish = () => {
            if (stopped) return;
            stopped = true;
            cancelAnimationFrame(rafId);
            if (recorder.state !== "inactive") {
              recorder.stop();
            }
          };

          recorder.onstop = () => {
            const cleanMime = mimeType.split(";")[0] || "video/webm";
            resolve(new Blob(chunks, { type: cleanMime }));
          };
          recorder.onerror = () => {
            cancelAnimationFrame(rafId);
            reject(new Error("Video compression failed."));
          };

          const drawFrame = () => {
            if (video.paused || video.ended || video.currentTime >= maxDurationSec) {
              finish();
              return;
            }
            ctx.drawImage(video, 0, 0, outW, outH);
            if (onProgress && durationSec > 0) {
              onProgress(Math.min(99, Math.round((video.currentTime / durationSec) * 100)));
            }
            rafId = requestAnimationFrame(drawFrame);
          };

          video.onended = finish;
          video.currentTime = 0;
          recorder.start(250);
          video
            .play()
            .then(() => {
              rafId = requestAnimationFrame(drawFrame);
            })
            .catch((err) => {
              finish();
              reject(err);
            });
        });

        onProgress?.(100);
        if (recordedBlob.size > 0 && recordedBlob.size <= maxBytes) {
          const base64 = await blobToBase64(recordedBlob);
          const cleanMime = recordedBlob.type || "video/webm";
          return {
            base64,
            dataUrl: `data:${cleanMime};base64,${base64}`,
            mimeType: cleanMime,
            sizeBytes: recordedBlob.size,
            width: outW,
            height: outH,
            quality: "hd",
            durationSec: Math.min(30, Math.max(1, Math.round(durationSec))),
          };
        }
      }
    }

    if (file.size <= maxBytes) {
      const base64 = await blobToBase64(file);
      const cleanMime = file.type || "video/mp4";
      return {
        base64,
        dataUrl: `data:${cleanMime};base64,${base64}`,
        mimeType: cleanMime,
        sizeBytes: file.size,
        width: outW,
        height: outH,
        quality: "hd",
        durationSec: Math.min(30, Math.max(1, Math.round(durationSec))),
      };
    }

    throw new Error("Video exceeds the 8 MB compressed limit for Status.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
