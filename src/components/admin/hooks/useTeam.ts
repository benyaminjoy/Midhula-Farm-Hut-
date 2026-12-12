import { useEffect, useState } from 'react';
import { getFriendlyFirebaseError, handleFirestoreError, OperationType } from '../../../firebase';
import type { AdminInviteRecord, AdminUserRecord } from '../../../types';
import { getAdminFirestoreKit } from './adminKit';

async function runInviteByEmail(actorUid: string | undefined, emailLower: string, cleanName: string) {
  if (!actorUid) return;
  const kit = await getAdminFirestoreKit();
  await kit.setDoc(kit.doc(kit.db, 'adminInvites', emailLower), {
    email: emailLower,
    name: cleanName,
    invitedBy: actorUid,
    createdAt: kit.serverTimestamp(),
  });
}

async function runAddByUid(actorUid: string | undefined, uid: string, email: string, name: string) {
  if (!actorUid) return;
  const kit = await getAdminFirestoreKit();
  await kit.setDoc(kit.doc(kit.db, 'admins', uid), {
    email: email.trim().toLowerCase().slice(0, 160),
    name: name.trim().slice(0, 120),
    addedBy: actorUid,
    createdAt: kit.serverTimestamp(),
  });
}

async function runDeleteTeamDoc(collectionName: 'adminInvites' | 'admins', docId: string) {
  try {
    const kit = await getAdminFirestoreKit();
    await kit.deleteDoc(kit.doc(kit.db, collectionName, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

export function useTeam(isBootstrappedAdmin: boolean, actorUid: string | undefined) {
  const [admins, setAdmins] = useState<AdminUserRecord[]>([]);
  const [invites, setInvites] = useState<AdminInviteRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isBootstrappedAdmin) return;
    let cancelled = false;
    let unsubAdmins: (() => void) | null = null;
    let unsubInvites: (() => void) | null = null;

    void getAdminFirestoreKit()
      .then((kit) => {
        if (cancelled) return;
        unsubAdmins = kit.onSnapshot(
          kit.collection(kit.db, 'admins'),
          (snap) => setAdmins(snap.docs.map((d) => ({ uid: d.id, email: d.data().email || '', name: d.data().name || '', addedBy: d.data().addedBy || '', createdAt: d.data().createdAt || null }))),
          (err) => setError(getFriendlyFirebaseError(err))
        );
        unsubInvites = kit.onSnapshot(
          kit.collection(kit.db, 'adminInvites'),
          (snap) => setInvites(snap.docs.map((d) => ({ email: d.id, name: d.data().name || '', invitedBy: d.data().invitedBy || '', createdAt: d.data().createdAt || null }))),
          (err) => setError(getFriendlyFirebaseError(err))
        );
      })
      .catch((err) => {
        if (!cancelled) setError(getFriendlyFirebaseError(err));
      });

    return () => {
      cancelled = true;
      unsubAdmins?.();
      unsubInvites?.();
    };
  }, [isBootstrappedAdmin]);

  return {
    admins,
    invites,
    error,
    setError,
    inviteByEmail: (emailLower: string, cleanName: string) => runInviteByEmail(actorUid, emailLower, cleanName),
    addByUid: (uid: string, email: string, name: string) => runAddByUid(actorUid, uid, email, name),
    revokeInvite: (email: string) => runDeleteTeamDoc('adminInvites', email),
    removeAdmin: (uid: string) => runDeleteTeamDoc('admins', uid),
  };
}
