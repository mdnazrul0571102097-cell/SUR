import type { AppLockMethod } from "../types/chat";

const LOCAL_APP_LOCK_PREFIX = "sur_app_lock_v1_";

export interface LocalAppLockRecord {
  enabled: boolean;
  method: AppLockMethod;
  digest: string;
}

function fallbackDigest(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fb_${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0)
    .toString(16)
    .padStart(8, "0")}`;
}

export async function hashAppLockSecret(
  userId: string,
  secret: string
): Promise<string> {
  const payload = `sur-lock-v1:${userId}:${secret.trim()}`;
  try {
    if (
      typeof crypto !== "undefined" &&
      crypto.subtle &&
      typeof TextEncoder !== "undefined"
    ) {
      const bytes = new TextEncoder().encode(payload);
      const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
      const hex = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      return `sha256_${hex}`;
    }
  } catch {
    // Fallback below if WebCrypto subtle is restricted
  }
  return fallbackDigest(payload);
}

export async function verifyAppLockSecret(
  userId: string,
  secret: string,
  expectedDigest?: string
): Promise<boolean> {
  const target = expectedDigest || readLocalAppLock(userId)?.digest;
  if (!target) return false;
  const computed = await hashAppLockSecret(userId, secret);
  if (computed === target) return true;
  // Support matching fallback digest if computed across http/https transitions
  if (target.startsWith("fb_")) {
    return fallbackDigest(`sur-lock-v1:${userId}:${secret.trim()}`) === target;
  }
  return false;
}

export function isValidAppLockPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

export function normalizePatternSequence(nodes: number[]): string {
  const seen = new Set<number>();
  const clean: number[] = [];
  for (const n of nodes) {
    if (Number.isInteger(n) && n >= 0 && n <= 8 && !seen.has(n)) {
      seen.add(n);
      clean.push(n);
    }
  }
  return clean.join("-");
}

export function isValidPattern(nodes: number[]): boolean {
  const seq = normalizePatternSequence(nodes);
  return seq ? seq.split("-").length >= 4 : false;
}

export function saveLocalAppLock(
  userId: string,
  record: LocalAppLockRecord
): void {
  try {
    if (typeof localStorage === "undefined" || !userId) return;
    localStorage.setItem(
      `${LOCAL_APP_LOCK_PREFIX}${userId}`,
      JSON.stringify(record)
    );
  } catch {
    // Ignore storage restriction
  }
}

export function readLocalAppLock(userId: string): LocalAppLockRecord | null {
  try {
    if (typeof localStorage === "undefined" || !userId) return null;
    const raw = localStorage.getItem(`${LOCAL_APP_LOCK_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalAppLockRecord>;
    if (!parsed || typeof parsed.enabled !== "boolean" || !parsed.digest) {
      return null;
    }
    return {
      enabled: parsed.enabled,
      method: parsed.method === "pattern" ? "pattern" : "pin",
      digest: parsed.digest,
    };
  } catch {
    return null;
  }
}

export function clearLocalAppLock(userId: string): void {
  try {
    if (typeof localStorage === "undefined" || !userId) return;
    localStorage.removeItem(`${LOCAL_APP_LOCK_PREFIX}${userId}`);
  } catch {
    // Ignore
  }
}

const LOCAL_HIDDEN_LOCK_PREFIX = "sur_hidden_lock_v1_";

export function saveLocalHiddenLock(
  userId: string,
  record: LocalAppLockRecord
): void {
  try {
    if (typeof localStorage === "undefined" || !userId) return;
    localStorage.setItem(
      `${LOCAL_HIDDEN_LOCK_PREFIX}${userId}`,
      JSON.stringify(record)
    );
  } catch {
    // Ignore storage restriction
  }
}

export function readLocalHiddenLock(userId: string): LocalAppLockRecord | null {
  try {
    if (typeof localStorage === "undefined" || !userId) return null;
    const raw = localStorage.getItem(`${LOCAL_HIDDEN_LOCK_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalAppLockRecord>;
    if (!parsed || typeof parsed.enabled !== "boolean" || !parsed.digest) {
      return null;
    }
    return {
      enabled: parsed.enabled,
      method: parsed.method === "pattern" ? "pattern" : "pin",
      digest: parsed.digest,
    };
  } catch {
    return null;
  }
}

export function clearLocalHiddenLock(userId: string): void {
  try {
    if (typeof localStorage === "undefined" || !userId) return;
    localStorage.removeItem(`${LOCAL_HIDDEN_LOCK_PREFIX}${userId}`);
  } catch {
    // Ignore
  }
}

export async function verifyHiddenLockSecret(
  userId: string,
  secret: string,
  expectedDigest?: string
): Promise<boolean> {
  const target = expectedDigest || readLocalHiddenLock(userId)?.digest;
  if (!target) return false;
  const computed = await hashAppLockSecret(userId, secret);
  if (computed === target) return true;
  if (target.startsWith("fb_")) {
    return fallbackDigest(`sur-lock-v1:${userId}:${secret.trim()}`) === target;
  }
  return false;
}
