import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  getFriendlyFirebaseError,
  getLazyAuth,
} from '../../../firebase';
import { clampString } from '../../../utils/catalogData';
import { getAdminFirestoreKit } from './adminKit';

const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const ADMIN_IDLE_WARNING_MS = 28 * 60 * 1000;

async function resolveUserPrivilege(
  nextUser: User
): Promise<{ isOwner: boolean; isStaff: boolean }> {
  if (
    BOOTSTRAPPED_ADMIN_EMAIL &&
    nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  ) {
    return { isOwner: true, isStaff: false };
  }

  try {
    const kit = await getAdminFirestoreKit();
    if (!BOOTSTRAPPED_ADMIN_EMAIL) {
      try {
        await kit.getDocs(kit.query(kit.collection(kit.db, 'adminInvites'), kit.limit(1)));
        return { isOwner: true, isStaff: false };
      } catch {
        // Not the owner
      }
    }

    const adminRef = kit.doc(kit.db, 'admins', nextUser.uid);
    if ((await kit.getDoc(adminRef)).exists()) {
      return { isOwner: false, isStaff: true };
    }

    if (!nextUser.email) return { isOwner: false, isStaff: false };
    const emailLower = nextUser.email.toLowerCase();
    const inviteRef = kit.doc(kit.db, 'adminInvites', emailLower);
    const inviteSnap = await kit.getDoc(inviteRef);
    if (!inviteSnap.exists()) return { isOwner: false, isStaff: false };

    const data = inviteSnap.data();
    await kit.setDoc(adminRef, {
      email: emailLower,
      name: clampString(data.name || nextUser.displayName || emailLower, 120),
      addedBy: clampString(data.invitedBy || 'owner', 128),
      createdAt: kit.serverTimestamp(),
    });
    await kit.deleteDoc(inviteRef).catch(() => undefined);
    return { isOwner: false, isStaff: true };
  } catch {
    return { isOwner: false, isStaff: false };
  }
}

function computeIdleWarning(elapsedMs: number): number | null {
  if (elapsedMs < ADMIN_IDLE_WARNING_MS) return null;
  return Math.max(1, Math.ceil((ADMIN_IDLE_TIMEOUT_MS - elapsedMs) / 1000));
}

function useAdminIdleTimeout(
  enabled: boolean,
  lastActivityRef: React.MutableRefObject<number>,
  onTimeout: () => Promise<void>
) {
  const [idleWarningSeconds, setIdleWarningSeconds] = useState<number | null>(null);

  const resetAdminIdleTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    setIdleWarningSeconds(null);
  }, [lastActivityRef]);

  useEffect(() => {
    if (!enabled) {
      setIdleWarningSeconds(null);
      return;
    }
    const markActive = () => {
      lastActivityRef.current = Date.now();
      setIdleWarningSeconds((p) => (p !== null ? null : p));
    };
    const evs = ['mousemove', 'keydown', 'pointerdown', 'scroll', 'touchstart'] as const;
    evs.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= ADMIN_IDLE_TIMEOUT_MS) void onTimeout();
      else setIdleWarningSeconds(computeIdleWarning(elapsed));
    }, 1000);
    return () => {
      evs.forEach((ev) => window.removeEventListener(ev, markActive));
      window.clearInterval(timer);
    };
  }, [enabled, lastActivityRef, onTimeout]);

  return { idleWarningSeconds, setIdleWarningSeconds, resetAdminIdleTimer };
}

async function performGoogleSignIn(failedAttemptsRef: React.MutableRefObject<number>): Promise<void> {
  if (failedAttemptsRef.current >= 3) {
    await new Promise((r) => window.setTimeout(r, 1000));
  }
  const isMobile =
    typeof window !== 'undefined' &&
    (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 768);
  const [{ auth, googleProvider }, { signInWithPopup, signInWithRedirect }] = await Promise.all([
    getLazyAuth(),
    import('firebase/auth'),
  ]);
  await (isMobile ? signInWithRedirect(auth, googleProvider) : signInWithPopup(auth, googleProvider));
  failedAttemptsRef.current = 0;
}

function isGoogleVerifiedUser(u: User | null): u is User {
  if (!u?.emailVerified) return false;
  const providers = Array.isArray(u.providerData) ? u.providerData : [];
  return providers.some((p) => p.providerId === 'google.com');
}

function useAuthStateListener(
  lastActivityRef: React.MutableRefObject<number>,
  setIdleWarningSeconds: React.Dispatch<React.SetStateAction<number | null>>,
  setAuthError: React.Dispatch<React.SetStateAction<string | null>>
) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOwnerDetected, setIsOwnerDetected] = useState(false);
  const [isDelegatedAdmin, setIsDelegatedAdmin] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | null = null;
    setAuthReady(false);
    void (async () => {
      try {
        const [{ auth }, { getRedirectResult, onAuthStateChanged }] = await Promise.all([
          getLazyAuth(),
          import('firebase/auth'),
        ]);
        if (cancelled) return;
        void getRedirectResult(auth).catch((e) => !cancelled && setAuthError(getFriendlyFirebaseError(e)));
        unsub = onAuthStateChanged(auth, async (nextUser) => {
          if (cancelled) return;
          setUser(nextUser);
          setAuthError(null);
          if (!isGoogleVerifiedUser(nextUser)) {
            setIsOwnerDetected(false);
            setIsDelegatedAdmin(false);
            setAuthReady(true);
            return;
          }
          const role = await resolveUserPrivilege(nextUser);
          if (cancelled) return;
          setIsOwnerDetected(role.isOwner);
          setIsDelegatedAdmin(role.isStaff);
          lastActivityRef.current = Date.now();
          setIdleWarningSeconds(null);
          setAuthReady(true);
        });
      } catch (err) {
        if (!cancelled) {
          setAuthError(getFriendlyFirebaseError(err));
          setAuthReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [lastActivityRef, setIdleWarningSeconds, setAuthError]);

  return { user, authReady, isOwnerDetected, isDelegatedAdmin };
}

export function useAdminAuth() {
  const [authError, setAuthError] = useState<string | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const failedAttemptsRef = useRef<number>(0);

  const signOutAdmin = useCallback(async () => {
    const [{ auth }, { signOut }] = await Promise.all([getLazyAuth(), import('firebase/auth')]);
    await signOut(auth);
  }, []);

  const [idleEnabled, setIdleEnabled] = useState(false);
  const { idleWarningSeconds, setIdleWarningSeconds, resetAdminIdleTimer } = useAdminIdleTimeout(
    idleEnabled,
    lastActivityRef,
    signOutAdmin
  );
  const { user, authReady, isOwnerDetected, isDelegatedAdmin } = useAuthStateListener(
    lastActivityRef,
    setIdleWarningSeconds,
    setAuthError
  );

  const envOwnerMatch = Boolean(
    BOOTSTRAPPED_ADMIN_EMAIL &&
      isGoogleVerifiedUser(user) &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
  const isBootstrappedAdmin = envOwnerMatch || isOwnerDetected;
  const isAdmin = isBootstrappedAdmin || isDelegatedAdmin;
  const userRole: 'Owner' | 'Staff' | 'Visitor' = isBootstrappedAdmin
    ? 'Owner'
    : isDelegatedAdmin
      ? 'Staff'
      : 'Visitor';

  useEffect(() => {
    setIdleEnabled(Boolean(user && isAdmin));
  }, [user, isAdmin]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await performGoogleSignIn(failedAttemptsRef);
    } catch (err) {
      failedAttemptsRef.current += 1;
      const msg = getFriendlyFirebaseError(err);
      setAuthError(msg);
      throw new Error(msg, { cause: err });
    }
  }, []);

  return {
    user,
    authReady,
    isAdmin,
    isBootstrappedAdmin,
    userRole,
    authError,
    idleWarningSeconds,
    resetAdminIdleTimer,
    signInWithGoogle,
    signOutAdmin,
  };
}
