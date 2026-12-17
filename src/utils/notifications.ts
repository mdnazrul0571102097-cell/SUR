import type { TRANSLATIONS } from "../i18n/translations";
import type { Message } from "../types/chat";

type Translation = (typeof TRANSLATIONS)["en"];

interface SurBackNotificationsPlugin {
  requestNotificationPermission?: () => Promise<{ granted?: boolean }>;
  showMessageNotification?: (opts: {
    title: string;
    body: string;
    peerId: string;
    sound: boolean;
    vibrate: boolean;
  }) => Promise<void>;
  clearMessageNotifications?: (opts?: { peerId?: string }) => Promise<void>;
}

function getSurBackPlugin(): SurBackNotificationsPlugin | null {
  if (typeof window === "undefined") return null;
  const cap = (
    window as unknown as {
      Capacitor?: {
        Plugins?: {
          SurBack?: SurBackNotificationsPlugin;
        };
      };
    }
  ).Capacitor;
  return cap?.Plugins?.SurBack || null;
}

export function hasNativeMessageNotification(): boolean {
  return Boolean(getSurBackPlugin()?.showMessageNotification);
}

export function isAppBackgrounded(): boolean {
  if (typeof document === "undefined") return false;
  if (document.visibilityState === "hidden") return true;
  if (typeof document.hasFocus === "function" && !document.hasFocus()) {
    return true;
  }
  return false;
}

export async function requestAppNotificationPermissions(): Promise<void> {
  const nativePlugin = getSurBackPlugin();
  if (nativePlugin?.requestNotificationPermission) {
    try {
      await nativePlugin.requestNotificationPermission();
    } catch {
      // Ignore Android permission denial
    }
    return;
  }

  if (typeof window !== "undefined" && "Notification" in window) {
    try {
      if (Notification.permission === "default") {
        await Notification.requestPermission();
      }
    } catch {
      // Ignore browser permission restrictions
    }
  }
}

export function formatIncomingMessagePreview(
  msg: Message,
  t: Translation
): string {
  if (msg.isPrivate) {
    return t.chatRoom.newMessageNotification;
  }
  if (msg.type === "voice") {
    return msg.durationSec
      ? `${t.chats.voiceMessagePreview} · ${msg.durationSec}s`
      : t.chats.voiceMessagePreview;
  }
  if (msg.type === "image") {
    return msg.text?.trim()
      ? `${t.chatRoom.photoLabel}: ${msg.text.trim()}`
      : t.chatRoom.photoLabel;
  }
  if (msg.type === "video") {
    return msg.text?.trim()
      ? `${t.chatRoom.videoLabel}: ${msg.text.trim()}`
      : t.chatRoom.videoLabel;
  }
  if (msg.type === "file") {
    return msg.fileName || t.chatRoom.documentLabel;
  }
  if (msg.type === "location") {
    return t.chatRoom.sharedLocationLabel;
  }
  if (msg.type === "contact") {
    return msg.text?.trim() || t.chatRoom.attachContacts;
  }
  if (msg.type === "missed_call") {
    return msg.callType === "video"
      ? t.chatRoom.missedVideoCall
      : t.chatRoom.missedAudioCall;
  }
  return msg.text?.trim() || t.chatRoom.newMessageNotification;
}

export function dispatchBackgroundMessageNotification(params: {
  senderName: string;
  body: string;
  peerId: string;
  iconUrl?: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  onSelectPeer?: (peerId: string) => void;
}): void {
  const {
    senderName,
    body,
    peerId,
    iconUrl,
    soundEnabled,
    vibrationEnabled,
    onSelectPeer,
  } = params;

  const nativePlugin = getSurBackPlugin();
  if (nativePlugin?.showMessageNotification) {
    nativePlugin
      .showMessageNotification({
        title: senderName || "SUR",
        body: body || "New message",
        peerId,
        sound: soundEnabled,
        vibrate: vibrationEnabled,
      })
      .catch(() => {});
    return;
  }

  if (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    try {
      const notif = new Notification(senderName || "SUR", {
        body: body || "New message",
        icon: iconUrl,
        badge: iconUrl,
        tag: `sur_msg_${peerId}`,
        silent: true,
      });
      notif.onclick = () => {
        try {
          window.focus();
          onSelectPeer?.(peerId);
          notif.close();
        } catch {
          // Ignore click focus error
        }
      };
    } catch {
      // Ignore browser notification failure
    }
  }
}

export function clearNativeMessageNotifications(peerId?: string): void {
  const nativePlugin = getSurBackPlugin();
  if (nativePlugin?.clearMessageNotifications) {
    nativePlugin
      .clearMessageNotifications(peerId ? { peerId } : undefined)
      .catch(() => {});
  }
}
