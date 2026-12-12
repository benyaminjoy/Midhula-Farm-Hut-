import type { FirebaseApp } from 'firebase/app';
import type { Auth, GoogleAuthProvider } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { FirebaseStorage } from 'firebase/storage';
import {
  ensureAppCheck,
  FIRESTORE_DATABASE_ID,
  getLazyLiteApp,
  isLiteFirebaseConfigured,
} from './firebaseLite';

const readEnv = (key: string): string => {
  const env = (import.meta as { env?: Record<string, unknown> }).env;
  const val = env?.[key];
  return typeof val === 'string' ? val.trim() : '';
};

export const BOOTSTRAPPED_ADMIN_EMAIL =
  readEnv('VITE_PRIMARY_ADMIN_EMAIL') || 'benyaminjoy12@gmail.com';

export const isFirebaseConfigured = isLiteFirebaseConfigured;

let cachedDb: Firestore | null = null;
let cachedAuthModule: { auth: Auth; googleProvider: GoogleAuthProvider } | null = null;
let cachedStorage: FirebaseStorage | null = null;

export async function getLazyApp(): Promise<FirebaseApp> {
  const app = await getLazyLiteApp();
  void ensureAppCheck();
  return app;
}

export async function getLazyDb(): Promise<Firestore> {
  if (cachedDb) return cachedDb;
  const [app, { getFirestore }] = await Promise.all([getLazyApp(), import('firebase/firestore')]);
  cachedDb = getFirestore(app, FIRESTORE_DATABASE_ID);
  return cachedDb;
}

export async function getLazyAuth(): Promise<{ auth: Auth; googleProvider: GoogleAuthProvider }> {
  if (cachedAuthModule) return cachedAuthModule;
  const [app, { getAuth, GoogleAuthProvider: Provider }] = await Promise.all([getLazyApp(), import('firebase/auth')]);
  const authInstance = getAuth(app);
  const provider = new Provider();
  provider.setCustomParameters({ prompt: 'select_account' });
  cachedAuthModule = { auth: authInstance, googleProvider: provider };
  return cachedAuthModule;
}

export async function getLazyStorage(): Promise<FirebaseStorage> {
  if (cachedStorage) return cachedStorage;
  const [app, { getStorage }] = await Promise.all([getLazyApp(), import('firebase/storage')]);
  cachedStorage = getStorage(app);
  return cachedStorage;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

const ERROR_MESSAGES: Array<[string[], string]> = [
  [['permission-denied', 'storage/unauthorized', 'unauthorized'], 'You do not have permission for this action. Make sure you are signed in with a verified Google admin account.'],
  [['unavailable', 'offline', 'network-request-failed', 'failed to fetch'], 'No internet connection or service temporarily unreachable. Please check your network and try again.'],
  [['already-exists'], 'An item with this URL slug already exists. Try a slightly different name or slug.'],
  [['too-large', '8mb', '8 mb', 'payload', 'resource-exhausted', 'quota'], 'File or request size exceeded limits. Please use a smaller image (under 8 MB) or try again shortly.'],
  [['storage/canceled'], 'Upload was cancelled'],
  [['storage/', 'bucket'], 'Photo upload could not be completed. Confirm Firebase Storage is enabled and try again.'],
  [['popup-closed-by-user'], 'Sign-in window was closed before finishing'],
  [['popup-blocked'], 'Sign-in popup was blocked by the browser. Allow popups for this site and try again.'],
  [['not-found'], 'This item could not be found — it may have already been removed.'],
];

export interface FirestoreErrorInfo {
  error: string;
  code: string | null;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | null;
    email: string | null;
    emailVerified: boolean | null;
    isAnonymous: boolean | null;
    tenantId: string | null;
    providerInfo: Array<{ providerId: string | null; email: string | null }>;
  };
}

export async function validateFirestoreConnection(db: Firestore): Promise<void> {
  try {
    const { doc, getDocFromServer } = await import('firebase/firestore');
    await getDocFromServer(doc(db, 'siteSettings', 'main'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (Firestore client appears offline).');
    }
  }
}

function extractErrorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) return null;
  const raw = (error as { code?: unknown }).code;
  return raw ? String(raw) : null;
}

function buildAuthInfo(): FirestoreErrorInfo['authInfo'] {
  const user = cachedAuthModule?.auth.currentUser;
  if (!user) {
    return { userId: null, email: null, emailVerified: null, isAnonymous: null, tenantId: null, providerInfo: [] };
  }
  const providers = Array.isArray(user.providerData) ? user.providerData : [];
  return {
    userId: user.uid || null,
    email: user.email || null,
    emailVerified: user.emailVerified,
    isAnonymous: user.isAnonymous,
    tenantId: user.tenantId || null,
    providerInfo: providers.map((p) => ({
      providerId: p.providerId || null,
      email: p.email || null,
    })),
  };
}

export function getFriendlyFirebaseError(error: unknown): string {
  const rawMsg = error instanceof Error ? error.message : String(error || '');
  const code = extractErrorCode(error) || '';
  const combined = `${code} ${rawMsg}`.toLowerCase();
  const match = ERROR_MESSAGES.find(([needles]) => needles.some((n) => combined.includes(n)));
  return match ? match[1] : 'Something went wrong while saving your changes — please try again';
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    code: extractErrorCode(error),
    operationType,
    path,
    authInfo: buildAuthInfo(),
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(getFriendlyFirebaseError(error), { cause: error });
}
