import type { PrivacyAudience, User } from "../types/chat";

export function normalizePrivacyAudience(value: unknown): PrivacyAudience {
  if (value === "contacts" || value === "nobody" || value === "everyone") {
    return value;
  }
  return "everyone";
}

function getEffectiveAudience(
  target: User | null | undefined,
  field: "lastSeenVisibility" | "profilePhotoVisibility" | "whoCanCallMe"
): PrivacyAudience {
  if (!target) return "everyone";
  const topLevel = target[field];
  if (topLevel === "everyone" || topLevel === "contacts" || topLevel === "nobody") {
    return topLevel;
  }
  const prefVal = target.preferences?.[field];
  if (prefVal === "everyone" || prefVal === "contacts" || prefVal === "nobody") {
    return prefVal;
  }
  return "everyone";
}

function isViewerAllowed(
  target: User | null | undefined,
  viewerId: string | null | undefined,
  audience: PrivacyAudience
): boolean {
  if (!target || !viewerId || target.id === viewerId) return true;
  if (audience === "everyone") return true;
  if (audience === "nobody") return false;
  // "contacts" — viewer must be in target's saved contact allowlist
  return (
    Array.isArray(target.privacyContactIds) &&
    target.privacyContactIds.includes(viewerId)
  );
}

export function canViewLastSeen(
  target: User | null | undefined,
  viewerId: string | null | undefined
): boolean {
  if (!target || !viewerId || target.id === viewerId) return true;
  return isViewerAllowed(
    target,
    viewerId,
    getEffectiveAudience(target, "lastSeenVisibility")
  );
}

export function canViewProfilePhoto(
  target: User | null | undefined,
  viewerId: string | null | undefined
): boolean {
  if (!target || !viewerId || target.id === viewerId) return true;
  return isViewerAllowed(
    target,
    viewerId,
    getEffectiveAudience(target, "profilePhotoVisibility")
  );
}

export function canCallUser(
  target: User | null | undefined,
  viewerId: string | null | undefined
): boolean {
  if (!target || !viewerId || target.id === viewerId) return true;
  return isViewerAllowed(
    target,
    viewerId,
    getEffectiveAudience(target, "whoCanCallMe")
  );
}

export function getVisibleAvatar(
  target: User | null | undefined,
  viewerId: string | null | undefined,
  isGroup = false
): string {
  if (!target) return "";
  if (isGroup) return typeof target.avatar === "string" ? target.avatar : "";
  if (!canViewProfilePhoto(target, viewerId)) return "";
  return typeof target.avatar === "string" ? target.avatar : "";
}

export function isTargetOnlineVisible(
  target: User | null | undefined,
  viewerId: string | null | undefined,
  isGroup = false
): boolean {
  if (!target || isGroup) return false;
  if (!canViewLastSeen(target, viewerId)) return false;
  return target.online === true;
}
