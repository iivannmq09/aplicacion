import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { doc, getDocFromServer, getFirestore } from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";

const firebaseApp = initializeApp(firebaseConfig);

export const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum FirestoreOperation {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface StructuredFirestoreError {
  error: string;
  operationType: FirestoreOperation;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function throwStructuredFirestoreError(
  err: unknown,
  operation: FirestoreOperation,
  targetPath: string | null
): never {
  const user = auth.currentUser;
  const payload: StructuredFirestoreError = {
    error: err instanceof Error ? err.message : String(err),
    operationType: operation,
    path: targetPath,
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((item) => ({
          providerId: item.providerId,
          email: item.email,
        })) ?? [],
    },
  };
  console.error("Firestore operation failed:", JSON.stringify(payload));
  throw new Error(JSON.stringify(payload));
}

async function verifyFirestoreConnectivity(): Promise<void> {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (err) {
    if (err instanceof Error && err.message.includes("the client is offline")) {
      console.error("No se pudo conectar con Firestore; revisa la configuración.");
    }
  }
}

void verifyFirestoreConnectivity();
