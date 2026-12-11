import type { ActiveSessionInfo } from "../types/chat";

const DEVICE_SESSION_ID_KEY = "sur_device_session_id_v1";

function generateSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `dev_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }
  return `dev_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

export function getDeviceSessionId(): string {
  try {
    if (typeof localStorage !== "undefined") {
      const existing = localStorage.getItem(DEVICE_SESSION_ID_KEY);
      if (existing && existing.startsWith("dev_")) {
        return existing;
      }
      const created = generateSessionId();
      localStorage.setItem(DEVICE_SESSION_ID_KEY, created);
      return created;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return generateSessionId();
}

export function getCurrentDeviceInfo(): Omit<ActiveSessionInfo, "createdAt" | "lastActiveAt"> {
  const id = getDeviceSessionId();
  if (typeof navigator === "undefined") {
    return {
      id,
      deviceLabel: "SUR Device",
      platform: "Web",
      browser: "SUR",
    };
  }

  const ua = navigator.userAgent || "";
  const isCapacitor =
    typeof window !== "undefined" &&
    Boolean((window as unknown as { Capacitor?: unknown }).Capacitor);

  let platform = "Desktop";
  if (/Android/i.test(ua)) platform = "Android";
  else if (/iPhone/i.test(ua)) platform = "iPhone";
  else if (/iPad/i.test(ua)) platform = "iPad";
  else if (/Windows/i.test(ua)) platform = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) platform = "Mac";
  else if (/Linux/i.test(ua)) platform = "Linux";

  let browser = "Browser";
  if (isCapacitor) browser = "SUR App";
  else if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/SamsungBrowser/i.test(ua)) browser = "Samsung Internet";
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";

  return {
    id,
    deviceLabel: `${platform} · ${browser}`,
    platform,
    browser,
  };
}

export function upsertActiveSession(
  existing: ActiveSessionInfo[] | undefined,
  revokedIds: string[] | undefined,
  now: number = Date.now()
): ActiveSessionInfo[] {
  const info = getCurrentDeviceInfo();
  const revokedSet = new Set(revokedIds || []);
  const list = Array.isArray(existing) ? existing : [];
  const prior = list.find((s) => s.id === info.id);

  const currentEntry: ActiveSessionInfo = {
    id: info.id,
    deviceLabel: info.deviceLabel,
    platform: info.platform,
    browser: info.browser,
    createdAt: prior?.createdAt || now,
    lastActiveAt: now,
  };

  const others = list
    .filter((s) => s.id !== info.id && !revokedSet.has(s.id))
    .sort((a, b) => b.lastActiveAt - a.lastActiveAt)
    .slice(0, 7);

  return [currentEntry, ...others];
}
