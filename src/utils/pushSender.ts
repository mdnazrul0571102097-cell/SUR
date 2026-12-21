import { firebaseAuth, isBrowserOffline } from "../services/firebaseClient";
import { apiUrl, isStandaloneNative } from "./apiUrl";

export function sendHighPriorityPushBestEffort(payload: {
  type: "message" | "call";
  targetUserId: string;
  data: Record<string, string>;
}): void {
  if (!payload.targetUserId || payload.targetUserId.startsWith("grp_")) return;
  if (isBrowserOffline()) return;
  // On standalone Capacitor APK builds without VITE_API_BASE_URL, skip relative /api call silently
  if (isStandaloneNative()) return;

  const user = firebaseAuth.currentUser;
  if (!user || user.uid === payload.targetUserId) return;

  void user
    .getIdToken()
    .then((idToken) =>
      fetch(apiUrl("/api/push/send"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      })
    )
    .catch(() => {
      // Best-effort push; real-time Firestore delivery and native watcher remain active
    });
}
