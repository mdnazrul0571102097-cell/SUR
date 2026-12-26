import type { TRANSLATIONS } from "../i18n/translations";
import type { Message } from "../types/chat";

type Translation = (typeof TRANSLATIONS)["en"];

export interface PendingNativeCallAction {
  action: "accept" | "decline" | "incoming";
  callId: string;
  callerId?: string;
  callerName?: string;
  callerPhone?: string;
  callType?: "audio" | "video";
  answerTappedAt?: number;
}

export interface AppPermissionStatus {
  notification: boolean;
  microphone: boolean;
  camera: boolean;
  overlay: boolean;
  fullScreenIntent: boolean;
  lockscreenGranted: boolean;
  allGranted: boolean;
  isNative: boolean;
  sdkInt?: number;
}

interface SurBackNotificationsPlugin {
  requestNotificationPermission?: () => Promise<{ granted?: boolean }>;
  checkAllPermissions?: () => Promise<Partial<AppPermissionStatus>>;
  requestSinglePermission?: (opts: {
    permission: "notification" | "microphone" | "camera";
  }) => Promise<Partial<AppPermissionStatus>>;
  requestOnboardingRuntimePermissions?: () => Promise<Partial<AppPermissionStatus>>;
  openLockscreenOverlaySettings?: () => Promise<{ opened?: boolean }>;
  openAppPermissionsSettings?: () => Promise<{ opened?: boolean }>;
  showMessageNotification?: (opts: {
    title: string;
    body: string;
    peerId: string;
    sound: boolean;
    vibrate: boolean;
    messageTone?: string;
  }) => Promise<void>;
  clearMessageNotifications?: (opts?: { peerId?: string }) => Promise<void>;
  showIncomingCallNotification?: (opts: {
    callId: string;
    callerId: string;
    callerName: string;
    callerPhone?: string;
    callerAvatar?: string;
    callType: "audio" | "video";
    sound: boolean;
    vibrate: boolean;
  }) => Promise<void>;
  dismissIncomingCallNotification?: (opts?: { callId?: string }) => Promise<void>;
  syncCallWatchCredentials?: (opts: {
    uid: string;
    idToken: string;
    refreshToken: string;
    apiKey: string;
    projectId: string;
    callSoundEnabled: boolean;
    vibrationEnabled: boolean;
    whoCanCallMe: string;
    hiddenIdsCsv: string;
    contactIdsCsv: string;
    msgSoundEnabled?: boolean;
    msgVibrationEnabled?: boolean;
    messageTone?: string;
    mutedIdsCsv?: string;
    blockedIdsCsv?: string;
  }) => Promise<void>;
  saveBlockedUsers?: (opts: { blockedIdsCsv: string }) => Promise<void>;
  getFcmToken?: () => Promise<{ token?: string; error?: string }>;
  clearCallWatchCredentials?: () => Promise<void>;
  consumePendingCallAction?: () => Promise<{
    hasAction?: boolean;
    action?: string;
    callId?: string;
    callerId?: string;
    callerName?: string;
    callerPhone?: string;
    callType?: string;
    answerTappedAt?: number;
  }>;
  setAppForeground?: (opts: { foreground: boolean }) => Promise<void>;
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

function normalizeNativePermissionStatus(
  raw?: Partial<AppPermissionStatus> | null
): AppPermissionStatus {
  const notification = raw?.notification !== false;
  const microphone = raw?.microphone !== false;
  const camera = raw?.camera !== false;
  const overlay = raw?.overlay !== false;
  const fullScreenIntent = raw?.fullScreenIntent !== false;
  const lockscreenGranted =
    typeof raw?.lockscreenGranted === "boolean"
      ? raw.lockscreenGranted
      : overlay && fullScreenIntent;
  const allGranted =
    typeof raw?.allGranted === "boolean"
      ? raw.allGranted
      : notification && microphone && camera && lockscreenGranted;
  return {
    notification,
    microphone,
    camera,
    overlay,
    fullScreenIntent,
    lockscreenGranted,
    allGranted,
    isNative: true,
    ...(typeof raw?.sdkInt === "number" ? { sdkInt: raw.sdkInt } : {}),
  };
}

export async function checkAllAppPermissions(): Promise<AppPermissionStatus> {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.checkAllPermissions) {
    return {
      notification: true,
      microphone: true,
      camera: true,
      overlay: true,
      fullScreenIntent: true,
      lockscreenGranted: true,
      allGranted: true,
      isNative: false,
    };
  }
  try {
    const res = await nativePlugin.checkAllPermissions();
    return normalizeNativePermissionStatus(res);
  } catch {
    return {
      notification: true,
      microphone: true,
      camera: true,
      overlay: true,
      fullScreenIntent: true,
      lockscreenGranted: true,
      allGranted: true,
      isNative: false,
    };
  }
}

export async function requestSingleOnboardingPermission(
  permission: "notification" | "microphone" | "camera"
): Promise<AppPermissionStatus> {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.requestSinglePermission) {
    if (permission === "notification") {
      await requestAppNotificationPermissions();
    }
    return checkAllAppPermissions();
  }
  try {
    const res = await nativePlugin.requestSinglePermission({ permission });
    return normalizeNativePermissionStatus(res);
  } catch {
    return checkAllAppPermissions();
  }
}

export async function requestOnboardingRuntimePermissions(): Promise<AppPermissionStatus> {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.requestOnboardingRuntimePermissions) {
    await requestAppNotificationPermissions();
    return checkAllAppPermissions();
  }
  try {
    const res = await nativePlugin.requestOnboardingRuntimePermissions();
    return normalizeNativePermissionStatus(res);
  } catch {
    return checkAllAppPermissions();
  }
}

const LOCKSCREEN_ACK_KEY = "sur_lockscreen_settings_ack_v1";

export function hasAcknowledgedLockscreenSetup(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(LOCKSCREEN_ACK_KEY) === "1";
  } catch {
    return false;
  }
}

export function markLockscreenSetupAcknowledged(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCKSCREEN_ACK_KEY, "1");
  } catch {
    // Ignore storage quota errors
  }
}

export function areRequiredPermissionsSatisfied(status: AppPermissionStatus): boolean {
  if (!status.isNative || status.allGranted) return true;
  if (!status.notification || !status.microphone || !status.camera) {
    return false;
  }
  if (status.lockscreenGranted) return true;
  const sdk = typeof status.sdkInt === "number" ? status.sdkInt : 33;
  // On Android 11-13 (or 14+ when direct Full-Screen Intent is already granted),
  // opening SUR's App Info screen handles OEM toggles without trapping the user if OS doesn't flip SYSTEM_ALERT_WINDOW.
  if (hasAcknowledgedLockscreenSetup()) {
    if (sdk >= 30 && sdk < 34) return true;
    if (sdk >= 34 && status.fullScreenIntent) return true;
  }
  return false;
}

export async function openLockscreenOverlaySettings(): Promise<boolean> {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.openLockscreenOverlaySettings) return false;
  try {
    const res = await nativePlugin.openLockscreenOverlaySettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function openAppPermissionsSettings(): Promise<boolean> {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.openAppPermissionsSettings) return false;
  try {
    const res = await nativePlugin.openAppPermissionsSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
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
    const isBusy =
      msg.text === "Outgoing Audio Call (Busy)" ||
      msg.text === "Outgoing Video Call (Busy)";
    if (isBusy) {
      return msg.callType === "video"
        ? t.chatRoom.outgoingVideoCallBusy
        : t.chatRoom.outgoingAudioCallBusy;
    }
    const isDeclined =
      msg.text === "Declined Audio Call" || msg.text === "Declined Video Call";
    if (isDeclined) {
      return msg.callType === "video"
        ? t.chatRoom.declinedVideoCall
        : t.chatRoom.declinedAudioCall;
    }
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
  messageTone?: string;
  onSelectPeer?: (peerId: string) => void;
}): void {
  const {
    senderName,
    body,
    peerId,
    iconUrl,
    soundEnabled,
    vibrationEnabled,
    messageTone = "sur_note",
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
        messageTone,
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
        silent: !soundEnabled,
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

export function hasNativeIncomingCallNotification(): boolean {
  return Boolean(getSurBackPlugin()?.showIncomingCallNotification);
}

const activeBrowserCallNotifications = new Map<string, Notification>();

export function showIncomingCallOverlayNotification(params: {
  callId: string;
  callerId: string;
  callerName: string;
  callerPhone?: string;
  callType: "audio" | "video";
  title: string;
  body: string;
  iconUrl?: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  onFocusCall?: () => void;
}): void {
  const nativePlugin = getSurBackPlugin();
  if (nativePlugin?.showIncomingCallNotification) {
    nativePlugin
      .showIncomingCallNotification({
        callId: params.callId,
        callerId: params.callerId,
        callerName: params.callerName || "SUR User",
        callerPhone: params.callerPhone || "",
        callerAvatar: params.iconUrl || "",
        callType: params.callType,
        sound: params.soundEnabled,
        vibrate: params.vibrationEnabled,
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
      const existing = activeBrowserCallNotifications.get(params.callId);
      existing?.close();
      const notif = new Notification(params.title || params.callerName || "SUR", {
        body: params.body,
        icon: params.iconUrl,
        badge: params.iconUrl,
        tag: `sur_call_${params.callId}`,
        requireInteraction: true,
        silent: true,
      });
      activeBrowserCallNotifications.set(params.callId, notif);
      notif.onclose = () => {
        activeBrowserCallNotifications.delete(params.callId);
      };
      notif.onclick = () => {
        try {
          window.focus();
          params.onFocusCall?.();
          notif.close();
        } catch {
          // Ignore focus errors
        }
      };
    } catch {
      // Ignore browser notification failure
    }
  }
}

export function dismissIncomingCallOverlayNotification(callId?: string): void {
  if (callId) {
    const notif = activeBrowserCallNotifications.get(callId);
    if (notif) {
      try {
        notif.close();
      } catch {
        // Ignore
      }
      activeBrowserCallNotifications.delete(callId);
    }
  } else {
    for (const notif of activeBrowserCallNotifications.values()) {
      try {
        notif.close();
      } catch {
        // Ignore
      }
    }
    activeBrowserCallNotifications.clear();
  }

  const nativePlugin = getSurBackPlugin();
  if (nativePlugin?.dismissIncomingCallNotification) {
    nativePlugin
      .dismissIncomingCallNotification(callId ? { callId } : undefined)
      .catch(() => {});
  }
}

export async function syncNativeCallWatchCredentials(opts: {
  uid: string;
  idToken: string;
  refreshToken: string;
  apiKey: string;
  projectId: string;
  callSoundEnabled: boolean;
  vibrationEnabled: boolean;
  whoCanCallMe: string;
  hiddenIdsCsv: string;
  contactIdsCsv: string;
  msgSoundEnabled?: boolean;
  msgVibrationEnabled?: boolean;
  messageTone?: string;
  mutedIdsCsv?: string;
  blockedIdsCsv?: string;
}): Promise<void> {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.syncCallWatchCredentials) return;
  try {
    await nativePlugin.syncCallWatchCredentials(opts);
  } catch {
    // Ignore native credential sync errors
  }
}

export function syncNativeBlockedIds(blockedIds: string[]): void {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.saveBlockedUsers) return;
  const csv = blockedIds
    .map((id) => String(id || "").trim())
    .filter(Boolean)
    .join(",");
  nativePlugin.saveBlockedUsers({ blockedIdsCsv: csv }).catch(() => {});
}

export function clearNativeCallWatchCredentials(): void {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.clearCallWatchCredentials) return;
  nativePlugin.clearCallWatchCredentials().catch(() => {});
}

export async function consumePendingNativeCallAction(): Promise<PendingNativeCallAction | null> {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.consumePendingCallAction) return null;
  try {
    const res = await nativePlugin.consumePendingCallAction();
    if (!res?.hasAction || !res.callId || !res.action) return null;
    const action =
      res.action === "accept" || res.action === "decline" ? res.action : "incoming";
    return {
      action,
      callId: res.callId,
      callerId: res.callerId,
      callerName: res.callerName,
      callerPhone: res.callerPhone,
      callType: res.callType === "video" ? "video" : "audio",
      ...(typeof res.answerTappedAt === "number" && res.answerTappedAt > 0
        ? { answerTappedAt: res.answerTappedAt }
        : {}),
    };
  } catch {
    return null;
  }
}

export function notifyNativeAppForeground(foreground: boolean): void {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.setAppForeground) return;
  nativePlugin.setAppForeground({ foreground }).catch(() => {});
}

export async function getNativeFcmTokenDetailed(): Promise<{
  token: string;
  error?: string;
}> {
  const nativePlugin = getSurBackPlugin();
  if (!nativePlugin?.getFcmToken) {
    return { token: "", error: "no_native_plugin" };
  }
  try {
    const res = await nativePlugin.getFcmToken();
    const token = typeof res?.token === "string" ? res.token.trim() : "";
    const error = typeof res?.error === "string" && res.error.trim()
      ? res.error.trim()
      : undefined;
    return { token, ...(error ? { error } : {}) };
  } catch (err) {
    return {
      token: "",
      error: err instanceof Error ? err.message.slice(0, 80) : "get_fcm_threw",
    };
  }
}

export async function getNativeFcmToken(): Promise<string> {
  const res = await getNativeFcmTokenDetailed();
  return res.token;
}
