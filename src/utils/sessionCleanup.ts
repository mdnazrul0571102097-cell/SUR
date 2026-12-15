import { stopAllAppSounds } from "./sound";
import { setLocalSessionNonce } from "./deviceSession";

export interface SessionCleanupOptions {
  broadcastCallEnd?: boolean;
  clearLocalNonce?: boolean;
}

/**
 * Cleanly terminates audio/ringtones, ongoing call signals, push/local notifications,
 * and local session nonces whenever a phone is logged out (manual or displaced by another phone).
 */
export function cleanupSessionResourcesOnLogout(
  options: SessionCleanupOptions = {}
): void {
  const { broadcastCallEnd = true, clearLocalNonce = true } = options;

  // 1. Silence all active ringtones, ringbacks, notification sounds, vibration & speech synthesis
  stopAllAppSounds();

  // 2. Broadcast call termination so any open call UI or peer tab stops cleanly
  if (broadcastCallEnd && typeof BroadcastChannel !== "undefined") {
    try {
      const ch = new BroadcastChannel("sur_call_signal_v1");
      ch.postMessage({ type: "call:end", reason: "session_ended" });
      ch.close();
    } catch {
      // Ignore BroadcastChannel restriction
    }
  }

  // 3. Cleanly unregister native Capacitor push/local notification listeners & delivered alerts on Android
  if (typeof window !== "undefined") {
    try {
      const plugins = (
        window as unknown as {
          Capacitor?: {
            Plugins?: {
              PushNotifications?: {
                removeAllListeners?: () => Promise<void> | void;
                removeAllDeliveredNotifications?: () => Promise<void> | void;
              };
              LocalNotifications?: {
                removeAllListeners?: () => Promise<void> | void;
                removeAllDeliveredNotifications?: () => Promise<void> | void;
              };
            };
          };
        }
      )?.Capacitor?.Plugins;

      void plugins?.PushNotifications?.removeAllListeners?.();
      void plugins?.PushNotifications?.removeAllDeliveredNotifications?.();
      void plugins?.LocalNotifications?.removeAllListeners?.();
      void plugins?.LocalNotifications?.removeAllDeliveredNotifications?.();
    } catch {
      // Ignore when native push plugins are unavailable on web
    }
  }

  // 4. Clear active local session nonce when signing out
  if (clearLocalNonce) {
    setLocalSessionNonce(null);
  }
}
