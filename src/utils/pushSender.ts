import { firebaseAuth, isBrowserOffline } from "../services/firebaseClient";
import { apiUrl, isStandaloneNative } from "./apiUrl";
import { savePushTimingDiagnostic } from "./diagnostics";

let warnedMissingPushServer = false;

interface PushSendResult {
  ok?: boolean;
  configured?: boolean;
  blocked?: boolean;
  reason?: string;
  fcmErrorCode?: string;
  serverPushAt?: string;
  error?: string;
}

export async function checkRecipientAllowsDelivery(
  targetUserId: string
): Promise<{ allowed: boolean; reason?: string }> {
  const cleanTarget = (targetUserId || "").trim();
  if (!cleanTarget || cleanTarget.startsWith("grp_")) {
    return { allowed: true };
  }
  if (isBrowserOffline() || isStandaloneNative()) {
    return { allowed: true };
  }
  const user = firebaseAuth.currentUser;
  if (!user || user.uid === cleanTarget) {
    return { allowed: true };
  }

  try {
    const idToken = await user.getIdToken();
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2000) : null;
    try {
      const resp = await fetch(apiUrl("/api/push/send"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          mode: "check_block",
          targetUserId: cleanTarget,
        }),
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!resp.ok) {
        return { allowed: true };
      }
      const data = (await resp.json()) as PushSendResult;
      if (data?.ok === true && data?.blocked === true) {
        return { allowed: false, reason: "blocked" };
      }
      return { allowed: true };
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return { allowed: true };
  }
}

export async function registerPushTokenOnServer(
  fcmToken: string
): Promise<boolean> {
  const clean = (fcmToken || "").trim();
  if (clean.length < 20 || isBrowserOffline() || isStandaloneNative()) {
    return false;
  }
  const user = firebaseAuth.currentUser;
  if (!user) return false;
  try {
    const idToken = await user.getIdToken();
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      const resp = await fetch(apiUrl("/api/push/send"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          mode: "register_token",
          fcmToken: clean,
        }),
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!resp.ok) {
        console.warn(`[SUR Push] token registration failed: HTTP ${resp.status}`);
        return false;
      }
      const data = (await resp.json().catch(() => null)) as PushSendResult | null;
      return Boolean(data?.ok === true);
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch (err) {
    console.warn(
      "[SUR Push] token registration error:",
      err instanceof Error ? err.message : "unknown"
    );
    return false;
  }
}

export function reportClientTokenErrorBestEffort(errorCode: string): void {
  if (isBrowserOffline() || isStandaloneNative()) return;
  const user = firebaseAuth.currentUser;
  if (!user) return;
  const safeCode = (errorCode || "empty").replace(/[^a-zA-Z0-9_.:-]/g, "_").slice(0, 80);
  void user
    .getIdToken()
    .then((idToken) =>
      fetch(apiUrl("/api/push/send"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          mode: "client_token_status",
          errorCode: safeCode,
        }),
      })
    )
    .catch(() => {});
}

export function sendHighPriorityPushBestEffort(payload: {
  type: "message" | "call" | "call_cancel";
  targetUserId: string;
  data: Record<string, string>;
}): void {
  if (!payload.targetUserId || payload.targetUserId.startsWith("grp_")) return;
  if (isBrowserOffline()) return;
  if (isStandaloneNative()) {
    if (!warnedMissingPushServer) {
      warnedMissingPushServer = true;
      console.warn(
        "[SUR Push] Push skipped: VITE_API_BASE_URL (SUR_SERVER_URL) is not configured in this build."
      );
    }
    return;
  }

  const user = firebaseAuth.currentUser;
  if (!user || user.uid === payload.targetUserId) return;

  const postPushOnce = async (): Promise<{ retryable: boolean }> => {
    const idToken = await user.getIdToken();
    const resp = await fetch(apiUrl("/api/push/send"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });

    if (!resp.ok) {
      const errData = (await resp.json().catch(() => null)) as PushSendResult | null;
      if (resp.status === 503 && errData?.configured === false) {
        console.warn(
          `[SUR Push] Vercel FIREBASE_SERVICE_ACCOUNT_JSON is not configured or invalid (${errData.reason || "not_configured"}).`
        );
        return { retryable: false };
      }
      console.warn(`[SUR Push] Server returned HTTP ${resp.status} for ${payload.type} push.`);
      return { retryable: resp.status >= 500 && resp.status !== 503 };
    }

    const resData = (await resp.json().catch(() => null)) as PushSendResult | null;
    if (resData && resData.ok === false) {
      if (resData.configured === false) {
        console.warn("[SUR Push] Vercel FIREBASE_SERVICE_ACCOUNT_JSON is not configured or invalid.");
      } else if (resData.reason && resData.reason !== "blocked" && resData.reason !== "self") {
        console.warn(
          `[SUR Push] Delivery skipped (${resData.reason}${resData.fcmErrorCode ? `: ${resData.fcmErrorCode}` : ""}).`
        );
      }
      return { retryable: false };
    }

    if (payload.type === "call" && resData?.serverPushAt) {
      const srvMs = Number(resData.serverPushAt);
      const sentMs = Number(payload.data?.callSentAt || 0);
      savePushTimingDiagnostic({
        role: "caller",
        callId: payload.data?.callId || "",
        ...(Number.isFinite(sentMs) && sentMs > 0 ? { callSentAt: sentMs } : {}),
        ...(Number.isFinite(srvMs) && srvMs > 0 ? { serverPushAt: srvMs } : {}),
      });
    }

    return { retryable: false };
  };

  void postPushOnce()
    .then((outcome) => {
      if (outcome.retryable) {
        setTimeout(() => {
          void postPushOnce().catch(() => {});
        }, 1200);
      }
    })
    .catch((err) => {
      console.warn(
        "[SUR Push] Initial push request failed, retrying:",
        err instanceof Error ? err.message : String(err)
      );
      setTimeout(() => {
        void postPushOnce().catch(() => {});
      }, 1500);
    });
}
