import { stopAllAppSounds } from "./sound";
import { setLocalSessionNonce } from "./deviceSession";
import { surCallEngine } from "../services/callEngine";

export interface SessionCleanupOptions {
  broadcastCallEnd?: boolean;
  clearLocalNonce?: boolean;
}

/**
 * Cleanly terminates audio/ringtones, ongoing call engine sessions, push/local notifications,
 * and local session nonces whenever a phone is logged out (manual or displaced by another phone).
 */
export function cleanupSessionResourcesOnLogout(
  options: SessionCleanupOptions = {}
): void {
  const { broadcastCallEnd = true, clearLocalNonce = true } = options;

  // 1. Silence all active ringtones, ringbacks, notification sounds, vibration & speech synthesis
  stopAllAppSounds();

  // 2. End any active CallEngine session cleanly
  if (broadcastCallEnd) {
    void surCallEngine.endCall("ended", "session_ended");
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
