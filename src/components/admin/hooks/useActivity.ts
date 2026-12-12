import { useCallback, useEffect, useState } from 'react';
import { getFriendlyFirebaseError } from '../../../firebase';
import type { ActivityAction, ActivityRecord } from '../../../types';
import { clampString } from '../../../utils/catalogData';
import { getAdminFirestoreKit } from './adminKit';

export function useActivityLogger(userEmail: string | null | undefined) {
  return useCallback(
    async (entry: {
      productId: string;
      productName: string;
      action: ActivityAction;
      details: string;
    }) => {
      const actorEmail = clampString(userEmail || 'admin', 160);
      const id = `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        const kit = await getAdminFirestoreKit();
        await kit.setDoc(kit.doc(kit.db, 'activity', id), {
          productId: clampString(entry.productId, 128),
          productName: clampString(entry.productName, 160),
          action: entry.action,
          actorEmail,
          details: clampString(entry.details, 300),
          createdAt: kit.serverTimestamp(),
        });

        const snap = await kit.getDocs(
          kit.query(kit.collection(kit.db, 'activity'), kit.orderBy('createdAt', 'desc'), kit.limit(120))
        );
        if (snap.docs.length > 100) {
          const trimBatch = kit.writeBatch(kit.db);
          snap.docs.slice(100).forEach((oldDoc) => trimBatch.delete(oldDoc.ref));
          await trimBatch.commit();
        }
      } catch {
        // Activity logging should never break primary mutations
      }
    },
    [userEmail]
  );
}

export function useActivityFeed() {
  const [records, setRecords] = useState<ActivityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | null = null;

    void getAdminFirestoreKit()
      .then((kit) => {
        if (cancelled) return;
        const q = kit.query(
          kit.collection(kit.db, 'activity'),
          kit.orderBy('createdAt', 'desc'),
          kit.limit(100)
        );
        unsub = kit.onSnapshot(
          q,
          (snap) => {
            setRecords(
              snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  productId: data.productId || '',
                  productName: data.productName || '',
                  action: (data.action as ActivityAction) || 'updated',
                  actorEmail: data.actorEmail || '',
                  details: data.details || '',
                  createdAt: data.createdAt?.toMillis?.() ?? null,
                };
              })
            );
            setLoading(false);
            setErrorMsg(null);
          },
          (err) => {
            setLoading(false);
            setErrorMsg(getFriendlyFirebaseError(err));
          }
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          setErrorMsg(getFriendlyFirebaseError(err));
        }
      });

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  return { records, loading, errorMsg };
}
