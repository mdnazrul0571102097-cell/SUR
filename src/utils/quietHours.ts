import type { UserPreferences } from "../types/chat";

function parseTimeToMinutes(value: string | undefined, fallbackMinutes: number): number {
  if (!value || !/^\d{1,2}:\d{2}$/.test(value.trim())) return fallbackMinutes;
  const [hStr, mStr] = value.trim().split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMinutes;
  }
  return h * 60 + m;
}

export function isQuietHoursActive(
  prefs?: Partial<UserPreferences> | null,
  now: Date = new Date()
): boolean {
  if (!prefs?.quietHoursEnabled) return false;
  const startMin = parseTimeToMinutes(prefs.quietHoursStart, 22 * 60);
  const endMin = parseTimeToMinutes(prefs.quietHoursEnd, 7 * 60);
  const currentMin = now.getHours() * 60 + now.getMinutes();

  if (startMin === endMin) {
    return true;
  }
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  return currentMin >= startMin || currentMin < endMin;
}
