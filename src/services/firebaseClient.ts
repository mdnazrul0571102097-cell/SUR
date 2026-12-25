import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  type Auth,
} from "firebase/auth";
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";

/**
 * Firebase configuration derived from the user's google-services.json
 * (Project ID: sur-292c2, Android package: com.sahojtechnology.sur)
 */
export const firebaseConfig = {
  apiKey: "AIzaSyCvi1W9zAUeLtV0_C1kaTbfAGc1_DjhagM",
  authDomain: "sur-292c2.firebaseapp.com",
  projectId: "sur-292c2",
  storageBucket: "sur-292c2.firebasestorage.app",
  messagingSenderId: "973279948379",
  appId: "1:973279948379:android:bb16bcd972b9272c7b597e",
} as const;

export const firebaseApp: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const firebaseAuth: Auth = getAuth(firebaseApp);

if (typeof window !== "undefined") {
  setPersistence(firebaseAuth, browserLocalPersistence).catch(() => {
    // Fallback to default persistence in restricted webviews
  });
}

let resolvedDb: Firestore;
try {
  resolvedDb = initializeFirestore(firebaseApp, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
    // Automatically falls back to long-polling on slow 2G/3G or restricted mobile/Android WebView networks
    // while keeping full streaming speed on fast Wi-Fi/4G/5G connections.
    experimentalAutoDetectLongPolling: true,
  });
} catch {
  resolvedDb = getFirestore(firebaseApp);
}
export const firebaseDb: Firestore = resolvedDb;

export const PRESENCE_STALE_MS = 120_000;

export function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

let coldAuthRecoveryFn: (() => Promise<typeof firebaseAuth.currentUser>) | null = null;
let coldAuthRecoveryInFlight: Promise<typeof firebaseAuth.currentUser> | null = null;

export function registerColdAuthRecovery(
  handler: () => Promise<typeof firebaseAuth.currentUser>
): void {
  coldAuthRecoveryFn = handler;
}

export async function recoverColdFirebaseAuth(): Promise<typeof firebaseAuth.currentUser> {
  if (firebaseAuth.currentUser) return firebaseAuth.currentUser;
  if (!coldAuthRecoveryFn) return null;
  if (!coldAuthRecoveryInFlight) {
    coldAuthRecoveryInFlight = coldAuthRecoveryFn()
      .catch(() => firebaseAuth.currentUser)
      .finally(() => {
        coldAuthRecoveryInFlight = null;
      });
  }
  return coldAuthRecoveryInFlight;
}

export async function waitForFirebaseAuthReady(timeoutMs = 15000): Promise<typeof firebaseAuth.currentUser> {
  if (firebaseAuth.currentUser) return firebaseAuth.currentUser;
  await new Promise<void>((resolve) => {
    let settled = false;
    let unsub: (() => void) | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (poll) clearInterval(poll);
      try {
        unsub?.();
      } catch {
        // Ignore unsubscribe error
      }
      resolve();
    };

    timer = setTimeout(finish, timeoutMs);

    try {
      unsub = onAuthStateChanged(firebaseAuth, (u) => {
        if (u) finish();
      });
    } catch {
      // Fallback to authStateReady / polling
    }

    if (typeof firebaseAuth.authStateReady === "function") {
      void firebaseAuth
        .authStateReady()
        .then(() => {
          if (firebaseAuth.currentUser) {
            finish();
          }
        })
        .catch(() => {});
    }

    poll = setInterval(() => {
      if (firebaseAuth.currentUser) {
        finish();
      }
    }, 150);
  });
  return firebaseAuth.currentUser;
}

export function isTransientNetworkError(error: unknown): boolean {
  if (isBrowserOffline()) return true;
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code || "").toLowerCase()
      : "";
  const msg = (
    error instanceof Error ? error.message : String(error || "")
  ).toLowerCase();

  if (
    code === "unavailable" ||
    code === "deadline-exceeded" ||
    code === "aborted" ||
    code === "cancelled" ||
    code === "auth/network-request-failed" ||
    code === "internal"
  ) {
    return true;
  }
  return (
    msg.includes("client is offline") ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("load failed") ||
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    msg.includes("unavailable") ||
    msg.includes("econnreset") ||
    msg.includes("internet")
  );
}

export async function withNetworkTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = "Network request"
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out. Please check your internet connection.`)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Evaluates whether a user is genuinely online.
 * Prevents stale "Online" status when a peer's phone loses internet or force-closes without logging out.
 */
export function isUserEffectivelyOnline(
  user?: { id?: string; online?: boolean; lastSeenAt?: number } | null,
  now = Date.now()
): boolean {
  if (!user || !user.online) return false;
  if (user.id && user.id.startsWith("usr_")) return true;
  if (typeof user.lastSeenAt === "number" && user.lastSeenAt > 0) {
    return now - user.lastSeenAt <= PRESENCE_STALE_MS;
  }
  return true;
}

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested || isBrowserOffline()) return;
  connectionTested = true;
  try {
    await withNetworkTimeout(
      getDocFromServer(doc(firebaseDb, "test", "connection")),
      6000,
      "Firestore connection test"
    ).catch(() => {});
  } catch {
    // Graceful offline fallback
  }
}
