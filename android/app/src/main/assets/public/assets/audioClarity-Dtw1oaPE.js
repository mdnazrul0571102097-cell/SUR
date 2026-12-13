import { Nt as createLucideIcon } from "./index-gOVGpRgf.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Sparkles = createLucideIcon("sparkles", [
	["path", {
		d: "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z",
		key: "1s2grr"
	}],
	["path", {
		d: "M20 2v4",
		key: "1rf3ol"
	}],
	["path", {
		d: "M22 4h-4",
		key: "gwowj6"
	}],
	["circle", {
		cx: "4",
		cy: "20",
		r: "2",
		key: "6kqj1y"
	}]
]);
// src/utils/audioClarity.ts
function getNetworkConnection() {
	if (typeof navigator === "undefined") return null;
	const nav = navigator;
	return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}
/**
* Detects whether the device is currently on a weak/constrained network
* (lowDataMode enabled, browser Data Saver, 2G/slow-2G/3G, or < 1.5 Mbps downlink).
*/
function isWeakNetworkConnection(lowDataMode) {
	const conn = getNetworkConnection();
	if (conn) {
		if (conn.saveData) return true;
		if (conn.effectiveType === "slow-2g" || conn.effectiveType === "2g" || conn.effectiveType === "3g") return true;
		if (typeof conn.downlink === "number" && conn.downlink > 0 && conn.downlink < 1.5) return true;
	}
	return Boolean(lowDataMode);
}
/**
* Detects very slow 2G / slow-2G connections specifically.
*/
function isUltraWeakNetwork() {
	const conn = getNetworkConnection();
	if (!conn) return false;
	if (conn.effectiveType === "slow-2g" || conn.effectiveType === "2g") return true;
	if (typeof conn.downlink === "number" && conn.downlink > 0 && conn.downlink < .5) return true;
	return false;
}
function subscribeNetworkQuality(onChange) {
	const conn = getNetworkConnection();
	if (!conn?.addEventListener || !conn?.removeEventListener) return () => {};
	conn.addEventListener("change", onChange);
	return () => conn.removeEventListener?.("change", onChange);
}
/**
* Builds noise-cancelled, mono, voice-optimized getUserMedia audio constraints.
* Works across Android WebView, Chrome, Safari, and Firefox.
*/
function buildCleanAudioConstraints(weakNet) {
	return {
		echoCancellation: { ideal: true },
		noiseSuppression: { ideal: true },
		autoGainControl: { ideal: true },
		channelCount: { ideal: 1 },
		sampleRate: { ideal: weakNet ? 16e3 : 24e3 },
		sampleSize: { ideal: 16 },
		googEchoCancellation: true,
		googAutoGainControl: true,
		googNoiseSuppression: true,
		googNoiseSuppression2: true,
		googHighpassFilter: true,
		googTypingNoiseDetection: true
	};
}
/**
* Adaptive Opus voice-note bitrate so voice stays crisp yet tiny on slow mobile networks.
* - Ultra-weak (2G/slow-2G): 14 kbps (~1.75 KB/sec)
* - Weak / Low-Data Mode:    18 kbps (~2.25 KB/sec)
* - Fast Wi-Fi / 4G-5G:      28 kbps (~3.5 KB/sec)
*/
function getAdaptiveVoiceBitrate(lowDataMode) {
	if (isUltraWeakNetwork()) return 14e3;
	if (isWeakNetworkConnection(lowDataMode)) return 18e3;
	return 28e3;
}
/**
* Adaptive video call constraints that prioritize uninterrupted clear voice on weak networks.
*/
function buildAdaptiveVideoConstraints(facing, lowDataMode) {
	if (isUltraWeakNetwork()) return {
		facingMode: { ideal: facing },
		width: {
			ideal: 320,
			max: 480
		},
		height: {
			ideal: 240,
			max: 360
		},
		frameRate: {
			ideal: 12,
			max: 15
		}
	};
	if (isWeakNetworkConnection(lowDataMode)) return {
		facingMode: { ideal: facing },
		width: {
			ideal: 480,
			max: 640
		},
		height: {
			ideal: 360,
			max: 480
		},
		frameRate: {
			ideal: 18,
			max: 24
		}
	};
	return {
		facingMode: { ideal: facing },
		width: {
			ideal: 960,
			max: 1280
		},
		height: {
			ideal: 720,
			max: 720
		},
		frameRate: {
			ideal: 24,
			max: 30
		}
	};
}
/**
* Wraps a raw microphone MediaStream with a zero-latency Web Audio speech clarity &
* background noise reduction pipeline. Preserves any video tracks untouched.
* Falls back safely to the raw stream if Web Audio destination capture is unavailable.
*/
function enhanceVoiceStreamClarity(rawStream, weakNet) {
	const audioTracks = rawStream.getAudioTracks();
	if (audioTracks.length === 0 || typeof window === "undefined") return {
		stream: rawStream,
		cleanup: () => {
			rawStream.getTracks().forEach((tr) => {
				try {
					tr.stop();
				} catch {}
			});
		}
	};
	const AudioCtx = window.AudioContext || window.webkitAudioContext;
	if (!AudioCtx) return {
		stream: rawStream,
		cleanup: () => {
			rawStream.getTracks().forEach((tr) => {
				try {
					tr.stop();
				} catch {}
			});
		}
	};
	let ctx = null;
	let gateInterval = null;
	try {
		ctx = new AudioCtx({
			latencyHint: "interactive",
			sampleRate: weakNet ? 16e3 : 24e3
		});
		if (ctx.state === "suspended") ctx.resume().catch(() => {});
		if (typeof ctx.createMediaStreamDestination !== "function") {
			ctx.close().catch(() => {});
			return {
				stream: rawStream,
				cleanup: () => {
					rawStream.getTracks().forEach((tr) => tr.stop());
				}
			};
		}
		const audioOnlyInput = new MediaStream(audioTracks);
		const source = ctx.createMediaStreamSource(audioOnlyInput);
		const highpass = ctx.createBiquadFilter();
		highpass.type = "highpass";
		highpass.frequency.value = 115;
		highpass.Q.value = .85;
		const lowpass = ctx.createBiquadFilter();
		lowpass.type = "lowpass";
		lowpass.frequency.value = 6800;
		lowpass.Q.value = .7;
		const voiceBoost = ctx.createBiquadFilter();
		voiceBoost.type = "peaking";
		voiceBoost.frequency.value = 2800;
		voiceBoost.Q.value = 1.1;
		voiceBoost.gain.value = 2.4;
		const analyser = ctx.createAnalyser();
		analyser.fftSize = 512;
		analyser.smoothingTimeConstant = .6;
		const gateGain = ctx.createGain();
		gateGain.gain.value = 1;
		const compressor = ctx.createDynamicsCompressor();
		compressor.threshold.value = -24;
		compressor.knee.value = 18;
		compressor.ratio.value = 4;
		compressor.attack.value = .005;
		compressor.release.value = .14;
		const outputGain = ctx.createGain();
		outputGain.gain.value = 1.15;
		const destination = ctx.createMediaStreamDestination();
		source.connect(highpass);
		highpass.connect(lowpass);
		lowpass.connect(voiceBoost);
		voiceBoost.connect(analyser);
		analyser.connect(gateGain);
		gateGain.connect(compressor);
		compressor.connect(outputGain);
		outputGain.connect(destination);
		const timeData = new Float32Array(analyser.fftSize);
		let noiseFloor = .008;
		let holdCounter = 0;
		gateInterval = window.setInterval(() => {
			if (!ctx || ctx.state === "closed") return;
			analyser.getFloatTimeDomainData(timeData);
			let sumSq = 0;
			for (let i = 0; i < timeData.length; i++) {
				const v = timeData[i];
				sumSq += v * v;
			}
			const rms = Math.sqrt(sumSq / timeData.length);
			if (rms < noiseFloor * 1.35) noiseFloor = Math.min(.025, Math.max(.004, noiseFloor * .94 + rms * .06));
			const speechThreshold = Math.max(.012, noiseFloor * 1.75);
			const now = ctx.currentTime;
			if (rms >= speechThreshold) {
				holdCounter = 7;
				gateGain.gain.setTargetAtTime(1, now, .012);
			} else if (holdCounter > 0) {
				holdCounter -= 1;
				gateGain.gain.setTargetAtTime(1, now, .03);
			} else gateGain.gain.setTargetAtTime(.2, now, .065);
		}, 35);
		const processedAudioTracks = destination.stream.getAudioTracks();
		const combinedTracks = [...rawStream.getVideoTracks(), ...processedAudioTracks.length > 0 ? processedAudioTracks : audioTracks];
		const cleanStream = new MediaStream(combinedTracks);
		const cleanup = () => {
			if (gateInterval !== null) {
				window.clearInterval(gateInterval);
				gateInterval = null;
			}
			try {
				source.disconnect();
				highpass.disconnect();
				lowpass.disconnect();
				voiceBoost.disconnect();
				analyser.disconnect();
				gateGain.disconnect();
				compressor.disconnect();
				outputGain.disconnect();
			} catch {}
			if (ctx) {
				ctx.close().catch(() => {});
				ctx = null;
			}
			rawStream.getTracks().forEach((tr) => {
				try {
					tr.stop();
				} catch {}
			});
			cleanStream.getTracks().forEach((tr) => {
				try {
					tr.stop();
				} catch {}
			});
		};
		return {
			stream: cleanStream,
			cleanup
		};
	} catch {
		if (gateInterval !== null) window.clearInterval(gateInterval);
		if (ctx) ctx.close().catch(() => {});
		return {
			stream: rawStream,
			cleanup: () => {
				rawStream.getTracks().forEach((tr) => {
					try {
						tr.stop();
					} catch {}
				});
			}
		};
	}
}
/**
* Acquires a noise-reduced, voice-isolated microphone stream with graceful fallbacks.
*/
async function acquireCleanVoiceRecordingStream(lowDataMode) {
	const weakNet = isWeakNetworkConnection(lowDataMode);
	let rawStream;
	try {
		rawStream = await navigator.mediaDevices.getUserMedia({ audio: buildCleanAudioConstraints(weakNet) });
	} catch {
		try {
			rawStream = await navigator.mediaDevices.getUserMedia({ audio: {
				echoCancellation: true,
				noiseSuppression: true,
				autoGainControl: true,
				channelCount: 1
			} });
		} catch {
			rawStream = await navigator.mediaDevices.getUserMedia({ audio: true });
		}
	}
	return enhanceVoiceStreamClarity(rawStream, weakNet);
}
export { getAdaptiveVoiceBitrate as a, Sparkles as c, enhanceVoiceStreamClarity as i, buildAdaptiveVideoConstraints as n, isWeakNetworkConnection as o, buildCleanAudioConstraints as r, subscribeNetworkQuality as s, acquireCleanVoiceRecordingStream as t };
