import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  type Auth,
} from "firebase/auth";
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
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
    localCache: persistentLocalCache(),
  });
} catch {
  resolvedDb = getFirestore(firebaseApp);
}
export const firebaseDb: Firestore = resolvedDb;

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
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(firebaseDb, "test", "connection"));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
