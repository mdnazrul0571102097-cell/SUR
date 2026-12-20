import type { ActiveSessionInfo, UserPreferences } from "../types/chat";

export const SUR_APP_VERSION = "1.0.0";
const DEVICE_SESSION_ID_KEY = "sur_device_session_id_v2";
const LEGACY_DEVICE_SESSION_ID_KEY = "sur_device_session_id_v1";
const DEVICE_METADATA_CACHE_KEY = "sur_device_meta_v2";
const LOCAL_SESSION_NONCE_KEY = "sur_active_session_nonce_v1";
const ONLINE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

interface NativeDevicePayload {
  androidId?: string;
  deviceModel?: string;
  manufacturer?: string;
  osVersion?: string;
  appVersion?: string;
  platform?: string;
  clientType?: "app" | "browser";
}

interface CachedDeviceMeta {
  deviceModel: string;
  platform: string;
  osVersion: string;
  browser: string;
  clientType: "app" | "browser";
  appVersion: string;
}

interface NavigatorUADataLike {
  brands?: Array<{ brand: string; version: string }>;
  mobile?: boolean;
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{
    model?: string;
    platform?: string;
    platformVersion?: string;
    fullVersionList?: Array<{ brand: string; version: string }>;
  }>;
}

let inMemoryDeviceId: string | null = null;
let inMemoryMeta: CachedDeviceMeta | null = null;
let initPromise: Promise<void> | null = null;

function isCapacitorApp(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  if (!cap) return false;
  if (typeof cap.isNativePlatform === "function") {
    try {
      return cap.isNativePlatform();
    } catch {
      return true;
    }
  }
  return true;
}

function getClientType(): "app" | "browser" {
  return isCapacitorApp() ? "app" : "browser";
}

function sanitizeIdPart(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").slice(0, 20);
}

function generateSessionId(clientType: "app" | "browser"): string {
  const prefix = clientType === "app" ? "dev_app_" : "dev_web_";
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}`;
  }
  return `${prefix}${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

function readCachedMeta(): CachedDeviceMeta | null {
  if (inMemoryMeta) return inMemoryMeta;
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(DEVICE_METADATA_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedDeviceMeta>;
    if (parsed && typeof parsed.deviceModel === "string" && parsed.deviceModel.trim()) {
      inMemoryMeta = {
        deviceModel: parsed.deviceModel.trim(),
        platform: parsed.platform || "Web",
        osVersion: parsed.osVersion || "",
        browser: parsed.browser || "Browser",
        clientType: parsed.clientType === "app" ? "app" : "browser",
        appVersion: parsed.appVersion || SUR_APP_VERSION,
      };
      return inMemoryMeta;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeCachedMeta(meta: CachedDeviceMeta): void {
  inMemoryMeta = meta;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(DEVICE_METADATA_CACHE_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage write errors
  }
}

function parseUserAgentSync(): CachedDeviceMeta {
  const clientType = getClientType();
  if (typeof navigator === "undefined") {
    return {
      deviceModel: "SUR Device",
      platform: "Web",
      osVersion: "",
      browser: clientType === "app" ? "SUR App" : "Browser",
      clientType,
      appVersion: SUR_APP_VERSION,
    };
  }

  const ua = navigator.userAgent || "";
  let platform = "Desktop";
  let osVersion = "";
  let deviceModel = "";

  const androidMatch = ua.match(/Android\s+([0-9.]+)/i);
  if (androidMatch || /Android/i.test(ua)) {
    platform = "Android";
    osVersion = androidMatch?.[1] ? `Android ${androidMatch[1]}` : "Android";
    // Extract Android device model token from "; <MODEL> Build/" or "; <MODEL>)"
    const modelMatch = ua.match(/Android[^;]*;\s*(?:[a-z]{2}(?:-[A-Z]{2})?;\s*)?([^;)]+?)(?:\s+Build\/|\))/i);
    const rawModel = (modelMatch?.[1] || "").trim();
    if (rawModel && rawModel.toUpperCase() !== "K" && !/^wv$/i.test(rawModel) && !/^Mobile$/i.test(rawModel)) {
      deviceModel = rawModel;
    }
  } else if (/iPhone/i.test(ua)) {
    platform = "iOS";
    const iosVer = ua.match(/OS\s+([0-9_]+)/i)?.[1]?.replace(/_/g, ".");
    osVersion = iosVer ? `iOS ${iosVer}` : "iOS";
    deviceModel = "iPhone";
  } else if (/iPad/i.test(ua)) {
    platform = "iPadOS";
    const iosVer = ua.match(/OS\s+([0-9_]+)/i)?.[1]?.replace(/_/g, ".");
    osVersion = iosVer ? `iPadOS ${iosVer}` : "iPadOS";
    deviceModel = "iPad";
  } else if (/Windows NT/i.test(ua)) {
    platform = "Windows";
    const nt = ua.match(/Windows NT\s+([0-9.]+)/i)?.[1];
    osVersion = nt === "10.0" ? "Windows 10/11" : nt ? `Windows NT ${nt}` : "Windows";
    deviceModel = "Windows PC";
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    platform = "macOS";
    const macVer = ua.match(/Mac OS X\s+([0-9_]+)/i)?.[1]?.replace(/_/g, ".");
    osVersion = macVer ? `macOS ${macVer}` : "macOS";
    deviceModel = "Mac";
  } else if (/Linux/i.test(ua)) {
    platform = "Linux";
    osVersion = "Linux";
    deviceModel = "Linux PC";
  }

  let browser = "Browser";
  let appVersion = SUR_APP_VERSION;

  if (clientType === "app") {
    browser = "SUR App";
    appVersion = `v${SUR_APP_VERSION}`;
  } else {
    const edgeMatch = ua.match(/Edg(?:A|iOS)?\/([0-9]+)/i);
    const operaMatch = ua.match(/(?:OPR|Opera)\/([0-9]+)/i);
    const samsungMatch = ua.match(/SamsungBrowser\/([0-9]+)/i);
    const chromeMatch = ua.match(/(?:Chrome|CriOS)\/([0-9]+)/i);
    const firefoxMatch = ua.match(/(?:Firefox|FxiOS)\/([0-9]+)/i);
    const safariMatch = ua.match(/Version\/([0-9.]+).*Safari/i);

    if (edgeMatch) {
      browser = "Edge";
      appVersion = `v${edgeMatch[1]}`;
    } else if (operaMatch) {
      browser = "Opera";
      appVersion = `v${operaMatch[1]}`;
    } else if (samsungMatch) {
      browser = "Samsung Internet";
      appVersion = `v${samsungMatch[1]}`;
    } else if (chromeMatch) {
      browser = "Chrome";
      appVersion = `v${chromeMatch[1]}`;
    } else if (firefoxMatch) {
      browser = "Firefox";
      appVersion = `v${firefoxMatch[1]}`;
    } else if (safariMatch || /Safari\//i.test(ua)) {
      browser = "Safari";
      appVersion = safariMatch?.[1] ? `v${safariMatch[1]}` : "";
    }
  }

  if (!deviceModel) {
    deviceModel = platform === "Android" ? "Android Phone" : `${platform} Device`;
  }

  return {
    deviceModel,
    platform,
    osVersion,
    browser,
    clientType,
    appVersion,
  };
}

/**
 * Resolves and persists a stable unique Device ID + real device model/version
 * (via Android native SurBack.getDeviceInfo on APK, or User-Agent Client Hints on Web).
 * Safe to call repeatedly; executes once per page load.
 */
export async function initDeviceSessionIdentity(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const base = parseUserAgentSync();

    // 1) Native Android Capacitor plugin: real ANDROID_ID + marketing model name + appVersion
    if (isCapacitorApp() && typeof window !== "undefined") {
      try {
        const cap = (
          window as unknown as {
            Capacitor?: {
              Plugins?: {
                SurBack?: { getDeviceInfo?: () => Promise<NativeDevicePayload> };
              };
            };
          }
        ).Capacitor;
        const nativeInfo = await cap?.Plugins?.SurBack?.getDeviceInfo?.();
        if (nativeInfo) {
          const cleanAndroidId = sanitizeIdPart(nativeInfo.androidId || "");
          if (cleanAndroidId.length >= 6) {
            const stableId = `dev_app_${cleanAndroidId}`;
            inMemoryDeviceId = stableId;
            try {
              localStorage.setItem(DEVICE_SESSION_ID_KEY, stableId);
            } catch {
              // Ignore storage quota errors
            }
          }
          writeCachedMeta({
            deviceModel: (nativeInfo.deviceModel || base.deviceModel).trim(),
            platform: nativeInfo.platform || "Android",
            osVersion: nativeInfo.osVersion
              ? `Android ${nativeInfo.osVersion}`
              : base.osVersion,
            browser: "SUR App",
            clientType: "app",
            appVersion: nativeInfo.appVersion
              ? `v${nativeInfo.appVersion}`
              : `v${SUR_APP_VERSION}`,
          });
          return;
        }
      } catch {
        // Fall through to browser detection
      }
    }

    // 2) Web Browser High-Entropy User-Agent Client Hints (reveals real phone model like "Honor 400" on Chrome/Android)
    try {
      const uaData = (navigator as unknown as { userAgentData?: NavigatorUADataLike })
        .userAgentData;
      if (uaData && typeof uaData.getHighEntropyValues === "function") {
        const high = await uaData.getHighEntropyValues([
          "model",
          "platform",
          "platformVersion",
          "fullVersionList",
        ]);
        const model = (high.model || "").trim();
        const plat = (high.platform || base.platform).trim();
        const majorPlatVer = (high.platformVersion || "").split(".")[0]?.trim();
        let osVersion = base.osVersion;
        if (plat === "Android" && majorPlatVer && majorPlatVer !== "0") {
          osVersion = `Android ${majorPlatVer}`;
        } else if (plat === "Windows" && majorPlatVer) {
          const vNum = Number(majorPlatVer);
          if (!Number.isNaN(vNum)) {
            osVersion = vNum >= 13 ? "Windows 11" : "Windows 10";
          }
        }
        let browser = base.browser;
        let appVersion = base.appVersion;
        if (Array.isArray(high.fullVersionList) && base.clientType === "browser") {
          const known = high.fullVersionList.find((b) =>
            /Google Chrome|Microsoft Edge|Opera|Samsung Internet|Firefox|Brave/i.test(
              b.brand
            )
          );
          if (known) {
            browser = known.brand
              .replace(/^Google\s+/i, "")
              .replace(/^Microsoft\s+/i, "");
            const major = known.version.split(".")[0];
            if (major) appVersion = `v${major}`;
          }
        }
        writeCachedMeta({
          deviceModel: model || base.deviceModel,
          platform: plat || base.platform,
          osVersion,
          browser,
          clientType: base.clientType,
          appVersion,
        });
        return;
      }
    } catch {
      // Ignore Client Hints errors
    }

    writeCachedMeta(base);
    if (isCapacitorApp()) {
      // Allow a retry later if the native Capacitor bridge wasn't ready yet during cold start/update
      initPromise = null;
    }
  })();
  return initPromise;
}

export function getDeviceSessionId(): string {
  if (inMemoryDeviceId) return inMemoryDeviceId;
  const clientType = getClientType();
  try {
    if (typeof localStorage !== "undefined") {
      const existing = localStorage.getItem(DEVICE_SESSION_ID_KEY);
      if (existing && existing.startsWith("dev_")) {
        inMemoryDeviceId = existing;
        return existing;
      }
      // Migrate legacy v1 device ID seamlessly so existing logged-in device doesn't duplicate itself
      const legacy = localStorage.getItem(LEGACY_DEVICE_SESSION_ID_KEY);
      if (legacy && legacy.startsWith("dev_")) {
        const prefix = clientType === "app" ? "dev_app_" : "dev_web_";
        const suffix = sanitizeIdPart(legacy.replace(/^dev_(?:app_|web_)?/, ""));
        const migrated = suffix ? `${prefix}${suffix}` : generateSessionId(clientType);
        localStorage.setItem(DEVICE_SESSION_ID_KEY, migrated);
        inMemoryDeviceId = migrated;
        return migrated;
      }
      const created = generateSessionId(clientType);
      localStorage.setItem(DEVICE_SESSION_ID_KEY, created);
      inMemoryDeviceId = created;
      return created;
    }
  } catch {
    // Ignore storage access restrictions
  }
  const fallback = generateSessionId(clientType);
  inMemoryDeviceId = fallback;
  return fallback;
}

export function getLegacyDeviceSessionId(): string | null {
  try {
    if (typeof localStorage !== "undefined") {
      const legacy = localStorage.getItem(LEGACY_DEVICE_SESSION_ID_KEY);
      if (legacy && legacy.startsWith("dev_")) return legacy;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function getCurrentDeviceInfo(): Omit<
  ActiveSessionInfo,
  "createdAt" | "lastActiveAt"
> {
  const id = getDeviceSessionId();
  const meta = readCachedMeta() || parseUserAgentSync();
  const deviceLabel =
    meta.deviceModel && meta.deviceModel !== `${meta.platform} Device`
      ? `${meta.deviceModel} · ${meta.browser}`
      : `${meta.platform} · ${meta.browser}`;

  return {
    id,
    deviceLabel,
    deviceModel: meta.deviceModel,
    platform: meta.platform,
    osVersion: meta.osVersion,
    browser: meta.browser,
    clientType: meta.clientType,
    appVersion: meta.appVersion,
    status: "active",
    online: true,
    isRevoked: false,
  };
}

let inMemorySessionNonce: string | null = null;

export function generateLoginSessionNonce(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `sess_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `sess_${hex}`;
  }
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getLocalSessionNonce(): string | null {
  if (inMemorySessionNonce) return inMemorySessionNonce;
  try {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(LOCAL_SESSION_NONCE_KEY);
      if (saved && saved.startsWith("sess_")) {
        inMemorySessionNonce = saved;
        return saved;
      }
    }
  } catch {
    // Ignore storage restriction
  }
  return null;
}

export function setLocalSessionNonce(nonce: string | null): void {
  inMemorySessionNonce = nonce;
  try {
    if (typeof localStorage === "undefined") return;
    if (nonce) {
      localStorage.setItem(LOCAL_SESSION_NONCE_KEY, nonce);
    } else {
      localStorage.removeItem(LOCAL_SESSION_NONCE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function isSessionOnline(
  session: ActiveSessionInfo,
  isCurrentDevice: boolean,
  now: number = Date.now()
): boolean {
  if (session.isRevoked || session.status === "logged_out") return false;
  if (isCurrentDevice) return true;
  if (now - session.lastActiveAt <= ONLINE_WINDOW_MS) return true;
  return false;
}

export type SessionInvalidationReason = "signed_in_elsewhere" | "revoked" | null;

/**
 * Checks whether the current phone's session has been invalidated either by:
 * 1. Another phone/login claiming the single active session (`activeSessionNonce` or `activeSessionDeviceId` changed)
 * 2. Explicit remote logout (`revokedSessionIds` or session status === "logged_out")
 */
export function getSessionInvalidationReason(
  prefs?: UserPreferences
): SessionInvalidationReason {
  if (!prefs) return null;
  const currentId = getDeviceSessionId();
  const legacyId = getLegacyDeviceSessionId();
  const localNonce = getLocalSessionNonce();

  // Single-device / single-session lock check:
  // If Firestore has a newer activeSessionDeviceId that doesn't match this device -> displaced by another phone
  if (
    prefs.activeSessionDeviceId &&
    prefs.activeSessionDeviceId !== currentId &&
    (!legacyId || prefs.activeSessionDeviceId !== legacyId)
  ) {
    return "signed_in_elsewhere";
  }

  // If Firestore has a newer activeSessionNonce that doesn't match this login's nonce -> displaced by a newer login
  if (prefs.activeSessionNonce && localNonce && prefs.activeSessionNonce !== localNonce) {
    return "signed_in_elsewhere";
  }

  const revoked = Array.isArray(prefs.revokedSessionIds) ? prefs.revokedSessionIds : [];
  if (revoked.includes(currentId)) return "revoked";
  if (legacyId && legacyId !== currentId && revoked.includes(legacyId)) return "revoked";

  const sessionsList = Array.isArray(prefs.activeSessions) ? prefs.activeSessions : [];
  const entry = sessionsList.find(
    (s) => s && (s.id === currentId || (legacyId && s.id === legacyId))
  );
  if (entry && (entry.isRevoked || entry.status === "logged_out")) {
    return "revoked";
  }
  return null;
}

export function isCurrentSessionRevoked(prefs?: UserPreferences): boolean {
  return getSessionInvalidationReason(prefs) !== null;
}

/**
 * Enforces the Single-Device / Single-Session rule ("One phone, one active SUR session"):
 * Claims exclusive ownership for the current device with a fresh or current sessionNonce,
 * keeps ONLY this device in `activeSessions`, and adds all previously active device IDs to `revokedSessionIds`
 * so any old phone immediately detects displacement and logs out cleanly.
 */
export function claimSingleActiveSession(
  existing: ActiveSessionInfo[] | undefined,
  existingRevokedIds: string[] | undefined,
  sessionNonce: string,
  now: number = Date.now()
): {
  activeSessions: ActiveSessionInfo[];
  revokedSessionIds: string[];
  activeSessionDeviceId: string;
  activeSessionNonce: string;
  activeSessionStartedAt: number;
} {
  const info = getCurrentDeviceInfo();
  const legacyId = getLegacyDeviceSessionId();
  const list = Array.isArray(existing) ? existing : [];

  const priorCurrent =
    list.find((s) => s.id === info.id) ||
    (legacyId ? list.find((s) => s.id === legacyId) : undefined);

  const displacedDeviceIds = list
    .map((s) => s?.id)
    .filter(
      (id): id is string =>
        Boolean(id) && id !== info.id && (!legacyId || id !== legacyId)
    );

  // Exclude the claiming device from revokedSessionIds while revoking every other prior device
  const nextRevoked = Array.from(
    new Set([...(existingRevokedIds || []), ...displacedDeviceIds])
  )
    .filter((id) => id !== info.id && (!legacyId || id !== legacyId))
    .slice(-30);

  const currentEntry: ActiveSessionInfo = {
    id: info.id,
    sessionNonce,
    deviceLabel: info.deviceLabel,
    deviceModel: info.deviceModel,
    platform: info.platform,
    osVersion: info.osVersion,
    browser: info.browser,
    clientType: info.clientType,
    appVersion: info.appVersion,
    status: "active",
    online: true,
    isRevoked: false,
    createdAt: priorCurrent?.createdAt || now,
    lastActiveAt: now,
  };

  return {
    activeSessions: [currentEntry],
    revokedSessionIds: nextRevoked,
    activeSessionDeviceId: info.id,
    activeSessionNonce: sessionNonce,
    activeSessionStartedAt: now,
  };
}

/**
 * Upserts the single active session for this device (enforcing 1 active session per phone number).
 */
export function upsertActiveSession(
  existing: ActiveSessionInfo[] | undefined,
  revokedIds: string[] | undefined,
  now: number = Date.now(),
  sessionNonce?: string
): ActiveSessionInfo[] {
  const resolvedNonce = sessionNonce || getLocalSessionNonce() || undefined;
  const info = getCurrentDeviceInfo();
  const legacyId = getLegacyDeviceSessionId();
  const list = Array.isArray(existing) ? existing : [];

  const prior =
    list.find((s) => s.id === info.id) ||
    (legacyId ? list.find((s) => s.id === legacyId) : undefined);

  const currentEntry: ActiveSessionInfo = {
    id: info.id,
    ...(resolvedNonce ? { sessionNonce: resolvedNonce } : {}),
    deviceLabel: info.deviceLabel,
    deviceModel: info.deviceModel,
    platform: info.platform,
    osVersion: info.osVersion,
    browser: info.browser,
    clientType: info.clientType,
    appVersion: info.appVersion,
    status: "active",
    online: true,
    isRevoked: false,
    createdAt: prior?.createdAt || now,
    lastActiveAt: now,
  };

  // Single-device policy: strictly 1 active device per account
  void revokedIds;
  return [currentEntry];
}
