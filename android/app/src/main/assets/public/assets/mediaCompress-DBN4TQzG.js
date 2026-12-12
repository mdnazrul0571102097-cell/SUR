import { Ot as createLucideIcon } from "./index-BKxSbadV.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Send = createLucideIcon("send", [["path", {
	d: "M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z",
	key: "1ffxy3"
}], ["path", {
	d: "m21.854 2.147-10.94 10.939",
	key: "12cjpa"
}]]);
// src/utils/mediaCompress.ts
function estimateBase64Bytes(base64) {
	const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
	return Math.max(0, Math.floor(base64.length * 3 / 4) - padding);
}
function loadImageElement(file) {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(url);
			resolve(img);
		};
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(/* @__PURE__ */ new Error("Could not decode image."));
		};
		img.src = url;
	});
}
async function compressImage(file, quality) {
	const img = await loadImageElement(file);
	const srcW = img.naturalWidth || img.width || 800;
	const srcH = img.naturalHeight || img.height || 600;
	const targetMaxBytes = quality === "normal" ? 199680 : 0xf5000;
	let maxEdge = quality === "normal" ? 1080 : 1920;
	const canvas = document.createElement("canvas");
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas is not available.");
	let bestDataUrl = "";
	let bestBase64 = "";
	let bestBytes = 1e400;
	let finalW = srcW;
	let finalH = srcH;
	const edgeTiers = quality === "normal" ? [
		maxEdge,
		840,
		640
	] : [
		maxEdge,
		1440,
		1080
	];
	for (const edge of edgeTiers) {
		const scale = Math.min(1, edge / Math.max(srcW, srcH));
		finalW = Math.max(1, Math.round(srcW * scale));
		finalH = Math.max(1, Math.round(srcH * scale));
		canvas.width = finalW;
		canvas.height = finalH;
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(0, 0, finalW, finalH);
		ctx.drawImage(img, 0, 0, finalW, finalH);
		const qualities = quality === "normal" ? [
			.78,
			.66,
			.56,
			.46,
			.38,
			.3
		] : [
			.92,
			.85,
			.78,
			.68,
			.58
		];
		for (const q of qualities) {
			const dataUrl = canvas.toDataURL("image/jpeg", q);
			const base64 = dataUrl.split(",")[1] || "";
			const bytes = estimateBase64Bytes(base64);
			if (bytes < bestBytes) {
				bestBytes = bytes;
				bestDataUrl = dataUrl;
				bestBase64 = base64;
			}
			if (bytes <= targetMaxBytes) return {
				base64,
				dataUrl,
				mimeType: "image/jpeg",
				sizeBytes: bytes,
				width: finalW,
				height: finalH,
				quality
			};
		}
	}
	return {
		base64: bestBase64,
		dataUrl: bestDataUrl,
		mimeType: "image/jpeg",
		sizeBytes: bestBytes,
		width: finalW,
		height: finalH,
		quality
	};
}
function blobToBase64(blob) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onloadend = () => {
			const dataUrl = typeof reader.result === "string" ? reader.result : "";
			resolve(dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl);
		};
		reader.onerror = () => reject(/* @__PURE__ */ new Error("Failed to read compressed video."));
		reader.readAsDataURL(blob);
	});
}
function pickSupportedVideoMime() {
	if (typeof MediaRecorder === "undefined") return "";
	return [
		"video/webm;codecs=vp8,opus",
		"video/webm;codecs=vp9,opus",
		"video/webm",
		"video/mp4"
	].find((m) => MediaRecorder.isTypeSupported(m)) || "";
}
async function compressVideo(file, quality, onProgress) {
	const maxBytes = quality === "normal" ? 4194304 : 0xa00000;
	const targetBytes = quality === "normal" ? 3670016 : 9437184;
	const maxDim = quality === "normal" ? 640 : 1280;
	const objectUrl = URL.createObjectURL(file);
	const video = document.createElement("video");
	video.muted = true;
	video.playsInline = true;
	video.preload = "auto";
	video.src = objectUrl;
	try {
		await new Promise((resolve, reject) => {
			const timer = setTimeout(() => reject(/* @__PURE__ */ new Error("Video load timeout.")), 1e4);
			video.onloadedmetadata = () => {
				clearTimeout(timer);
				resolve();
			};
			video.onerror = () => {
				clearTimeout(timer);
				reject(/* @__PURE__ */ new Error("Could not read video."));
			};
		});
		const srcW = video.videoWidth || 640;
		const srcH = video.videoHeight || 360;
		const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;
		const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
		const outW = Math.max(2, Math.round(srcW * scale / 2) * 2);
		const outH = Math.max(2, Math.round(srcH * scale / 2) * 2);
		const mimeType = pickSupportedVideoMime();
		if (typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype && Boolean(mimeType) && durationSec <= 120) {
			const canvas = document.createElement("canvas");
			canvas.width = outW;
			canvas.height = outH;
			const ctx = canvas.getContext("2d");
			if (ctx) {
				const stream = canvas.captureStream(24);
				const videoWithCapture = video;
				try {
					(videoWithCapture.captureStream?.() || videoWithCapture.mozCaptureStream?.())?.getAudioTracks().forEach((tr) => stream.addTrack(tr));
				} catch {}
				const audioBps = 48e3;
				const computedVideoBps = Math.floor(targetBytes * 8 / Math.max(1, durationSec)) - audioBps;
				const videoBitsPerSecond = quality === "normal" ? Math.max(22e4, Math.min(75e4, computedVideoBps)) : Math.max(6e5, Math.min(18e5, computedVideoBps));
				const chunks = [];
				const recorder = new MediaRecorder(stream, {
					mimeType,
					videoBitsPerSecond,
					audioBitsPerSecond: audioBps
				});
				recorder.ondataavailable = (ev) => {
					if (ev.data.size > 0) chunks.push(ev.data);
				};
				const recordedBlob = await new Promise((resolve, reject) => {
					let rafId = 0;
					let stopped = false;
					const finish = () => {
						if (stopped) return;
						stopped = true;
						cancelAnimationFrame(rafId);
						if (recorder.state !== "inactive") recorder.stop();
					};
					recorder.onstop = () => {
						const cleanMime = mimeType.split(";")[0] || "video/webm";
						resolve(new Blob(chunks, { type: cleanMime }));
					};
					recorder.onerror = () => {
						cancelAnimationFrame(rafId);
						reject(/* @__PURE__ */ new Error("Video compression failed."));
					};
					const drawFrame = () => {
						if (video.paused || video.ended) {
							finish();
							return;
						}
						ctx.drawImage(video, 0, 0, outW, outH);
						if (onProgress && durationSec > 0) onProgress(Math.min(99, Math.round(video.currentTime / durationSec * 100)));
						rafId = requestAnimationFrame(drawFrame);
					};
					video.onended = finish;
					video.currentTime = 0;
					recorder.start(250);
					video.play().then(() => {
						rafId = requestAnimationFrame(drawFrame);
					}).catch((err) => {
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
						quality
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
				quality
			};
		}
		throw new Error(quality === "normal" ? "Video is too large after compression (limit 4 MB in Normal mode)." : "Video exceeds the 10 MB HD limit.");
	} finally {
		URL.revokeObjectURL(objectUrl);
	}
}
function dataUrlToFile(dataUrl, fileName, mimeType) {
	const b64 = dataUrl.split(",")[1] || "";
	const bin = atob(b64);
	const len = bin.length;
	const bytes = new Uint8Array(len);
	for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
	return new File([bytes], fileName, { type: mimeType });
}
async function getVideoDurationSec(file) {
	const objectUrl = URL.createObjectURL(file);
	const video = document.createElement("video");
	video.muted = true;
	video.playsInline = true;
	video.preload = "metadata";
	video.src = objectUrl;
	try {
		await new Promise((resolve, reject) => {
			const timer = setTimeout(() => reject(/* @__PURE__ */ new Error("Video metadata timeout.")), 8e3);
			video.onloadedmetadata = () => {
				clearTimeout(timer);
				resolve();
			};
			video.onerror = () => {
				clearTimeout(timer);
				reject(/* @__PURE__ */ new Error("Could not inspect video duration."));
			};
		});
		return Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
	} finally {
		URL.revokeObjectURL(objectUrl);
	}
}
async function compressStatusPhoto(file) {
	const img = await loadImageElement(file);
	const srcW = img.naturalWidth || img.width || 1080;
	const srcH = img.naturalHeight || img.height || 1080;
	const targetMaxBytes = 307200;
	const hardFallbackBytes = 430080;
	const edgeTiers = [
		1080,
		960,
		840
	];
	const canvas = document.createElement("canvas");
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas is not available.");
	let bestDataUrl = "";
	let bestBase64 = "";
	let bestBytes = 1e400;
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
		const qualities = edge === 1080 ? [
			.78,
			.75,
			.7
		] : [
			.75,
			.65,
			.55
		];
		for (const q of qualities) {
			const dataUrl = canvas.toDataURL("image/jpeg", q);
			const base64 = dataUrl.split(",")[1] || "";
			const bytes = estimateBase64Bytes(base64);
			if (bytes < bestBytes) {
				bestBytes = bytes;
				bestDataUrl = dataUrl;
				bestBase64 = base64;
			}
			if (bytes <= targetMaxBytes || edge < 1080 && bytes <= hardFallbackBytes) return {
				base64,
				dataUrl,
				mimeType: "image/jpeg",
				sizeBytes: bytes,
				width: finalW,
				height: finalH,
				quality: "normal"
			};
		}
	}
	return {
		base64: bestBase64,
		dataUrl: bestDataUrl,
		mimeType: "image/jpeg",
		sizeBytes: bestBytes,
		width: finalW,
		height: finalH,
		quality: "normal"
	};
}
async function compressStatusVideo(file, onProgress) {
	const maxDurationSec = 30;
	const maxBytes = 8388608;
	const objectUrl = URL.createObjectURL(file);
	const video = document.createElement("video");
	video.muted = true;
	video.playsInline = true;
	video.preload = "auto";
	video.src = objectUrl;
	try {
		await new Promise((resolve, reject) => {
			const timer = setTimeout(() => reject(/* @__PURE__ */ new Error("Video load timeout.")), 1e4);
			video.onloadedmetadata = () => {
				clearTimeout(timer);
				resolve();
			};
			video.onerror = () => {
				clearTimeout(timer);
				reject(/* @__PURE__ */ new Error("Could not read video."));
			};
		});
		const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;
		if (durationSec > 30.6) throw new Error("STATUS_VIDEO_TOO_LONG");
		const srcW = video.videoWidth || 720;
		const srcH = video.videoHeight || 1280;
		const shortEdge = Math.min(srcW, srcH);
		const longEdge = Math.max(srcW, srcH);
		const scale = Math.min(1, 720 / shortEdge, 1280 / longEdge);
		const outW = Math.max(2, Math.round(srcW * scale / 2) * 2);
		const outH = Math.max(2, Math.round(srcH * scale / 2) * 2);
		const mimeType = pickSupportedVideoMime();
		if (typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype && Boolean(mimeType)) {
			const canvas = document.createElement("canvas");
			canvas.width = outW;
			canvas.height = outH;
			const ctx = canvas.getContext("2d");
			if (ctx) {
				const stream = canvas.captureStream(24);
				const videoWithCapture = video;
				try {
					(videoWithCapture.captureStream?.() || videoWithCapture.mozCaptureStream?.())?.getAudioTracks().forEach((tr) => stream.addTrack(tr));
				} catch {}
				const audioBps = 48e3;
				const targetVideoBps = Math.max(75e4, Math.min(135e4, Math.floor(54525952 / Math.max(1, durationSec)) - audioBps));
				const chunks = [];
				const recorder = new MediaRecorder(stream, {
					mimeType,
					videoBitsPerSecond: targetVideoBps,
					audioBitsPerSecond: audioBps
				});
				recorder.ondataavailable = (ev) => {
					if (ev.data.size > 0) chunks.push(ev.data);
				};
				const recordedBlob = await new Promise((resolve, reject) => {
					let rafId = 0;
					let stopped = false;
					const finish = () => {
						if (stopped) return;
						stopped = true;
						cancelAnimationFrame(rafId);
						if (recorder.state !== "inactive") recorder.stop();
					};
					recorder.onstop = () => {
						const cleanMime = mimeType.split(";")[0] || "video/webm";
						resolve(new Blob(chunks, { type: cleanMime }));
					};
					recorder.onerror = () => {
						cancelAnimationFrame(rafId);
						reject(/* @__PURE__ */ new Error("Video compression failed."));
					};
					const drawFrame = () => {
						if (video.paused || video.ended || video.currentTime >= maxDurationSec) {
							finish();
							return;
						}
						ctx.drawImage(video, 0, 0, outW, outH);
						if (onProgress && durationSec > 0) onProgress(Math.min(99, Math.round(video.currentTime / durationSec * 100)));
						rafId = requestAnimationFrame(drawFrame);
					};
					video.onended = finish;
					video.currentTime = 0;
					recorder.start(250);
					video.play().then(() => {
						rafId = requestAnimationFrame(drawFrame);
					}).catch((err) => {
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
						durationSec: Math.min(30, Math.max(1, Math.round(durationSec)))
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
				durationSec: Math.min(30, Math.max(1, Math.round(durationSec)))
			};
		}
		throw new Error("Video exceeds the 8 MB compressed limit for Status.");
	} finally {
		URL.revokeObjectURL(objectUrl);
	}
}
export { dataUrlToFile as a, compressVideo as i, compressStatusPhoto as n, getVideoDurationSec as o, compressStatusVideo as r, Send as s, compressImage as t };
