import type { FirebaseApp } from 'firebase/app';
import type { AppCheck } from 'firebase/app-check';
import type { Firestore } from 'firebase/firestore/lite';
import bundledConfig from './firebaseConfig.json';

/**
 * Lightweight Firebase entry point for the PUBLIC storefront ONLY.
 * Uses firebase/firestore/lite (~35 KB gzip) and never imports full Firestore,
 * Firebase Auth, or Firebase Storage so public visitors stay fast on slow 4G.
 */
const readEnv = (key: string): string => {
  const env = (import.meta as { env?: Record<string, unknown> }).env;
  const val = env?.[key];
  return typeof val === 'string' ? val.trim() : '';
};

const envOrBundled = (key: string, bundledVal?: string): string =>
  readEnv(key) || (bundledVal || '').trim();

const firebaseConfig = {
  apiKey: envOrBundled('VITE_FIREBASE_API_KEY', bundledConfig.apiKey),
  authDomain: envOrBundled('VITE_FIREBASE_AUTH_DOMAIN', bundledConfig.authDomain),
  projectId: envOrBundled('VITE_FIREBASE_PROJECT_ID', bundledConfig.projectId),
  storageBucket: envOrBundled('VITE_FIREBASE_STORAGE_BUCKET', bundledConfig.storageBucket),
  messagingSenderId: envOrBundled('VITE_FIREBASE_MESSAGING_SENDER_ID', bundledConfig.messagingSenderId),
  appId: envOrBundled('VITE_FIREBASE_APP_ID', bundledConfig.appId),
  firestoreDatabaseId: envOrBundled('VITE_FIREBASE_DATABASE_ID', bundledConfig.firestoreDatabaseId) || '(default)',
};

export const isLiteFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

let cachedApp: FirebaseApp | null = null;
let cachedLiteDb: Firestore | null = null;
let initializedAppCheck: AppCheck | null = null;
let appCheckPromise: Promise<AppCheck | null> | null = null;

const recaptchaSiteKey = envOrBundled('VITE_RECAPTCHA_SITE_KEY', bundledConfig.recaptchaSiteKey);

export const isAppCheckConfigured = Boolean(recaptchaSiteKey);

export async function getLazyLiteApp(): Promise<FirebaseApp> {
  if (cachedApp) return cachedApp;
  const { getApps, initializeApp } = await import('firebase/app');
  const existing = getApps();
  cachedApp = existing.length > 0 ? existing[0] : initializeApp(firebaseConfig);
  return cachedApp;
}

/**
 * Initializes Firebase App Check ONCE per browser session for the shared FirebaseApp
 * (used by both the public Lite SDK and the Admin SDK).
 * Keeps the site working normally when VITE_RECAPTCHA_SITE_KEY is empty.
 */
export function ensureAppCheck(): Promise<AppCheck | null> {
  if (!recaptchaSiteKey || typeof window === 'undefined' || !isLiteFirebaseConfigured) {
    return Promise.resolve(null);
  }
  if (initializedAppCheck) return Promise.resolve(initializedAppCheck);
  if (appCheckPromise) return appCheckPromise;

  appCheckPromise = (async () => {
    try {
      const [app, { initializeAppCheck, ReCaptchaV3Provider }] = await Promise.all([
        getLazyLiteApp(),
        import('firebase/app-check'),
      ]);
      const env = (import.meta as { env?: Record<string, unknown> }).env;
      if (env?.DEV) {
        const debugToken = readEnv('VITE_APPCHECK_DEBUG_TOKEN');
        if (debugToken) {
          (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
            debugToken === 'true' ? true : debugToken;
        }
      }
      initializedAppCheck = initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
      return initializedAppCheck;
    } catch {
      return null;
    }
  })();

  return appCheckPromise;
}

/**
 * Starts App Check initialization once at startup (no-op when site key is empty).
 */
export function initAppCheckOnStartup(): void {
  if (!isAppCheckConfigured || typeof window === 'undefined') return;
  void ensureAppCheck();
}

export async function getLazyLiteDb(): Promise<Firestore> {
  if (cachedLiteDb) return cachedLiteDb;
  const [app, { getFirestore, setLogLevel }] = await Promise.all([
    getLazyLiteApp(),
    import('firebase/firestore/lite'),
  ]);
  void ensureAppCheck();
  setLogLevel('silent');
  cachedLiteDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  return cachedLiteDb;
}
