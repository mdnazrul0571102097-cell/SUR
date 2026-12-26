export const SUR_BUILD_NUMBER = "2026.12.26-r14";
export const SUR_BUILD_DATE = "2026.12.26";

const JS_CRASH_STORAGE_KEY = "sur_last_crash_v1";
const LAST_CALL_END_KEY = "sur_last_call_end_reason_v1";
const LAST_AUDIO_ROUTE_KEY = "sur_last_audio_route_v1";
const LAST_PUSH_TIMING_KEY = "sur_last_push_timing_v1";
const LAST_CAMERA_DIAG_KEY = "sur_last_camera_diag_v1";
const LAST_CALL_TIMING_KEY = "sur_last_call_timing_v1";

export interface CrashReport {
  source: string;
  summary: string;
  details: string;
  timestamp: number;
  build: string;
}

interface NativeCrashPlugin {
  getLastCrashReport?: () => Promise<{
    hasCrash?: boolean;
    source?: string;
    summary?: string;
    details?: string;
    timestamp?: number;
  }>;
  clearLastCrashReport?: () => Promise<void>;
  recordCrashBreadcrumb?: (opts: { step: string }) => Promise<void> | void;
}

function getNativeCrashPlugin(): NativeCrashPlugin | null {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            SurBack?: NativeCrashPlugin;
          };
        };
      }
    ).Capacitor;
    return cap?.Plugins?.SurBack ?? null;
  } catch {
    return null;
  }
}

function clip(text: unknown, maxLen: number): string {
  const str = String(text ?? "").trim();
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen)}…`;
}

export function saveJsCrashReport(
  source: string,
  summary: string,
  details?: string
): void {
  try {
    const report: CrashReport = {
      source: clip(source || "js_error", 64),
      summary: clip(summary || "Unexpected error", 240),
      details: clip(details || "", 2000),
      timestamp: Date.now(),
      build: SUR_BUILD_NUMBER,
    };
    localStorage.setItem(JS_CRASH_STORAGE_KEY, JSON.stringify(report));
  } catch {
    // Ignore storage quota or restricted WebView errors
  }
}

let handlersInstalled = false;

export function installGlobalCrashHandlers(): void {
  if (handlersInstalled || typeof window === "undefined") return;
  handlersInstalled = true;

  window.addEventListener("error", (event) => {
    try {
      const msg = event.message || (event.error instanceof Error ? event.error.message : "Script error");
      const loc = event.filename
        ? `${event.filename}:${event.lineno || 0}:${event.colno || 0}`
        : "";
      const stack = event.error instanceof Error && event.error.stack ? event.error.stack : "";
      saveJsCrashReport("window_error", msg, [loc, stack].filter(Boolean).join("\n"));
    } catch {
      // Never throw inside error handler
    }
  });

  window.addEventListener("unhandledrejection", (event) => {
    try {
      const reason = event.reason;
      const msg =
        reason instanceof Error
          ? reason.message || reason.name
          : typeof reason === "string"
            ? reason
            : "Unhandled promise rejection";
      const stack = reason instanceof Error && reason.stack ? reason.stack : "";
      // Ignore noisy aborted media/fetch play cancellations that are not app crashes
      if (/AbortError|The play\(\) request was interrupted/i.test(msg)) {
        return;
      }
      saveJsCrashReport("unhandled_rejection", msg, stack);
    } catch {
      // Never throw inside rejection handler
    }
  });
}

function readJsCrashReport(): CrashReport | null {
  try {
    const raw = localStorage.getItem(JS_CRASH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CrashReport>;
    if (!parsed?.summary) return null;
    return {
      source: clip(parsed.source || "js_error", 64),
      summary: clip(parsed.summary, 240),
      details: clip(parsed.details || "", 2000),
      timestamp: typeof parsed.timestamp === "number" ? parsed.timestamp : 0,
      build: clip(parsed.build || SUR_BUILD_NUMBER, 48),
    };
  } catch {
    return null;
  }
}

export async function getPendingCrashReport(): Promise<CrashReport | null> {
  let nativeReport: CrashReport | null = null;
  try {
    const plugin = getNativeCrashPlugin();
    if (plugin?.getLastCrashReport) {
      const res = await plugin.getLastCrashReport();
      if (res?.hasCrash && res.summary) {
        nativeReport = {
          source: clip(res.source || "native", 64),
          summary: clip(res.summary, 240),
          details: clip(res.details || "", 2000),
          timestamp: typeof res.timestamp === "number" ? res.timestamp : Date.now(),
          build: SUR_BUILD_NUMBER,
        };
      }
    }
  } catch {
    // Ignore native bridge error
  }
  const jsReport = readJsCrashReport();
  if (nativeReport && jsReport) {
    return nativeReport.timestamp >= jsReport.timestamp ? nativeReport : jsReport;
  }
  return nativeReport || jsReport || null;
}

export async function dismissCrashReport(): Promise<void> {
  try {
    localStorage.removeItem(JS_CRASH_STORAGE_KEY);
  } catch {
    // Ignore
  }
  try {
    const plugin = getNativeCrashPlugin();
    if (plugin?.clearLastCrashReport) {
      await plugin.clearLastCrashReport();
    }
  } catch {
    // Ignore
  }
}

const INTERNAL_CALL_END_REASONS = new Set([
  "unmount",
  "no_peer",
  "start_failed",
  "user_hangup",
  "declined",
  "quick_reply",
  "open_chat",
  "ring_timeout",
  "ringing_timeout",
  "call_missing",
  "call_waiting_switch",
  "incoming_destroyed",
  "recipient_blocked",
  "ice_connect_timeout",
  "external_ended",
  "ended",
]);

export function sanitizeUserFacingCallEndReason(raw?: string): string {
  const original = String(raw || "").trim();
  if (!original) return "";
  const lowerOrig = original.toLowerCase();
  if (
    lowerOrig.includes("[wait_auth]") ||
    lowerOrig.includes("sign-in session not ready") ||
    lowerOrig.includes("session not ready on cold start")
  ) {
    return "";
  }
  const withoutTags = original.replace(/^\s*(?:\[[a-z0-9_:-]+\]\s*)+/i, "").trim();
  if (!withoutTags) return "";
  const lower = withoutTags.toLowerCase();
  if (
    INTERNAL_CALL_END_REASONS.has(lower) ||
    lower.startsWith("remote_") ||
    lower.startsWith("already_") ||
    lower.startsWith("reset_before_") ||
    lower.startsWith("replaced_by_") ||
    /^[a-z0-9_-]+$/.test(lower)
  ) {
    return "";
  }
  return withoutTags;
}

export function recordLastCallEndReason(reason: string): void {
  try {
    const sanitized = sanitizeUserFacingCallEndReason(reason);
    const clean = clip(sanitized, 220);
    if (!clean) return;
    localStorage.setItem(LAST_CALL_END_KEY, clean);
  } catch {
    // Ignore
  }
}

export function consumeLastCallEndReason(): string {
  try {
    const val = localStorage.getItem(LAST_CALL_END_KEY) || "";
    localStorage.removeItem(LAST_CALL_END_KEY);
    return sanitizeUserFacingCallEndReason(val);
  } catch {
    return "";
  }
}

export function recordNativeBreadcrumb(step: string): void {
  try {
    const clean = clip(step, 80);
    if (!clean) return;
    const plugin = getNativeCrashPlugin();
    void plugin?.recordCrashBreadcrumb?.({ step: clean });
  } catch {
    // No-op on web or restricted WebView
  }
}

export function saveAudioRouteDiagnostic(summary: string): void {
  try {
    const clean = clip(summary, 360);
    if (!clean) return;
    localStorage.setItem(LAST_AUDIO_ROUTE_KEY, clean);
  } catch {
    // Ignore storage errors
  }
}

export function getLastAudioRouteDiagnostic(): string {
  try {
    return localStorage.getItem(LAST_AUDIO_ROUTE_KEY) || "";
  } catch {
    return "";
  }
}

export interface PushTimingDiagnostic {
  role?: string;
  callId?: string;
  callSentAt?: number;
  serverPushAt?: number;
  pushReceivedAt?: number;
  ringStartedAt?: number;
}

export function savePushTimingDiagnostic(partial: PushTimingDiagnostic): void {
  try {
    const raw = localStorage.getItem(LAST_PUSH_TIMING_KEY);
    const existing = raw ? (JSON.parse(raw) as PushTimingDiagnostic) : {};
    const sameCall = !partial.callId || !existing.callId || partial.callId === existing.callId;
    const merged: PushTimingDiagnostic = sameCall ? { ...existing, ...partial } : { ...partial };
    localStorage.setItem(LAST_PUSH_TIMING_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage errors
  }
}

export function getLastPushTimingDiagnosticSummary(): string {
  try {
    const raw = localStorage.getItem(LAST_PUSH_TIMING_KEY);
    if (!raw) return "";
    const d = JSON.parse(raw) as PushTimingDiagnostic;
    const parts: string[] = [];
    if (d.callId) parts.push(`id=${d.callId.slice(-8)}`);
    if (d.callSentAt) parts.push(`callSentAt=${d.callSentAt}`);
    if (d.serverPushAt) {
      const delta = d.callSentAt ? `(+${Math.max(0, d.serverPushAt - d.callSentAt)}ms)` : "";
      parts.push(`serverPushAt=${d.serverPushAt}${delta}`);
    }
    if (d.pushReceivedAt) {
      const delta = d.serverPushAt ? `(+${Math.max(0, d.pushReceivedAt - d.serverPushAt)}ms)` : "";
      parts.push(`pushReceivedAt=${d.pushReceivedAt}${delta}`);
    }
    if (d.ringStartedAt) {
      const delta = d.pushReceivedAt ? `(+${Math.max(0, d.ringStartedAt - d.pushReceivedAt)}ms)` : "";
      parts.push(`ringStartedAt=${d.ringStartedAt}${delta}`);
    }
    return parts.join(" | ");
  } catch {
    return "";
  }
}

export function saveCameraDiagnostic(summary: string): void {
  try {
    const clean = clip(summary, 360);
    if (!clean) return;
    localStorage.setItem(LAST_CAMERA_DIAG_KEY, clean);
  } catch {
    // Ignore storage errors
  }
}

export function getLastCameraDiagnostic(): string {
  try {
    return localStorage.getItem(LAST_CAMERA_DIAG_KEY) || "";
  } catch {
    return "";
  }
}

export interface CallTimingDiagnostic {
  role?: string;
  callId?: string;
  answerTappedAt?: number;
  engineStartedAt?: number;
  remoteDescriptionAt?: number;
  iceConnectedAt?: number;
  endedReceivedAt?: number;
}

export function saveCallTimingDiagnostic(partial: CallTimingDiagnostic): void {
  try {
    const raw = localStorage.getItem(LAST_CALL_TIMING_KEY);
    const existing = raw ? (JSON.parse(raw) as CallTimingDiagnostic) : {};
    const sameCall = !partial.callId || !existing.callId || partial.callId === existing.callId;
    const merged: CallTimingDiagnostic = sameCall ? { ...existing, ...partial } : { ...partial };
    localStorage.setItem(LAST_CALL_TIMING_KEY, JSON.stringify(merged));
    if (partial.iceConnectedAt && merged.iceConnectedAt && merged.callId) {
      const startAt = merged.answerTappedAt || merged.engineStartedAt || 0;
      const connectMs = startAt > 0 && merged.iceConnectedAt >= startAt ? merged.iceConnectedAt - startAt : null;
      if (connectMs !== null) {
        console.info(
          `[SUR_CALL_TIMING] id=${merged.callId.slice(-8)} role=${merged.role || "?"} connectMs=${connectMs}`
        );
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function getLastCallTimingDiagnosticSummary(): string {
  try {
    const raw = localStorage.getItem(LAST_CALL_TIMING_KEY);
    if (!raw) return "";
    const d = JSON.parse(raw) as CallTimingDiagnostic;
    const parts: string[] = [];
    if (d.callId) parts.push(`id=${d.callId.slice(-8)}`);
    if (d.role) parts.push(`role=${d.role}`);
    if (d.answerTappedAt) parts.push(`answerTappedAt=${d.answerTappedAt}`);
    if (d.engineStartedAt) parts.push(`engineStartedAt=${d.engineStartedAt}`);
    if (d.remoteDescriptionAt) parts.push(`remoteDescriptionAt=${d.remoteDescriptionAt}`);
    if (d.iceConnectedAt) parts.push(`iceConnectedAt=${d.iceConnectedAt}`);
    if (d.endedReceivedAt) parts.push(`endedReceivedAt=${d.endedReceivedAt}`);
    const startAt = d.answerTappedAt || d.engineStartedAt || 0;
    if (startAt > 0 && d.iceConnectedAt && d.iceConnectedAt >= startAt) {
      parts.push(`connectMs=${d.iceConnectedAt - startAt}`);
    }
    return parts.join(" | ");
  } catch {
    return "";
  }
}

