import React, { useState } from 'react';
import { Clock, Mail, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL, getFriendlyFirebaseError } from '../../firebase';
import type { AdminInviteRecord, AdminUserRecord } from '../../types';
import { useAdminFirebase } from './AdminFirebaseContext';
import { useTeam } from './hooks/useTeam';

const INPUT_CLS =
  'h-10 px-3 rounded-[8px] border border-[#1E3330] bg-[#0A1412] text-[13px] text-[#F4EFE6] focus:outline-none focus:border-[#FFA41B]';

const TeamDirectory: React.FC<{
  ownerEmail: string;
  admins: AdminUserRecord[];
  invites: AdminInviteRecord[];
  onRevokeInvite: (email: string) => void;
  onRemoveAdmin: (uid: string) => void;
}> = ({ ownerEmail, admins, invites, onRevokeInvite, onRemoveAdmin }) => (
  <>
    {invites.length > 0 && (
      <div className="space-y-2.5">
        <p className="label-text !text-[11px] text-[#22C7D6] m-0">Pending Email Invites ({invites.length})</p>
        {invites.map((inv) => (
          <div key={inv.email} className="rounded-[12px] border border-[#22C7D6]/40 bg-[#121F1C] p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Clock size={18} className="text-[#22C7D6] shrink-0" />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[#F4EFE6] m-0 truncate">{inv.name}</p>
                <p className="text-[12px] text-[#9DB0AA] m-0 truncate">{inv.email} · Awaits first Google sign-in</p>
              </div>
            </div>
            <button type="button" onClick={() => onRevokeInvite(inv.email)} aria-label={`Revoke invite for ${inv.email}`} className="flex items-center justify-center min-w-[44px] min-h-[44px] w-11 h-11 rounded-full border border-[#1E3330] text-[#9DB0AA] hover:border-[#E0247F] hover:text-[#E0247F] shrink-0"><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
    )}
    <div className="space-y-3">
      <div className="rounded-[12px] border border-[#FFA41B]/45 bg-[#121F1C] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck size={20} className="text-[#FFA41B]" />
          <div>
            <p className="text-[14px] font-semibold text-[#F4EFE6] m-0">Primary Owner (Bootstrapped)</p>
            <p className="text-[12px] text-[#9DB0AA] m-0">{ownerEmail}</p>
          </div>
        </div>
        <span className="text-[11px] uppercase tracking-[0.06em] text-[#3DBE6B] font-semibold">Owner</span>
      </div>
      {admins.map((adm) => (
        <div key={adm.uid} className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-[#F4EFE6] m-0 truncate">{adm.name}</p>
            <p className="text-[12px] text-[#9DB0AA] m-0 truncate">{adm.email} · UID: {adm.uid}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] uppercase tracking-[0.06em] text-[#22C7D6] font-semibold">Staff</span>
            <button type="button" onClick={() => onRemoveAdmin(adm.uid)} aria-label={`Remove admin ${adm.name}`} className="flex items-center justify-center min-w-[44px] min-h-[44px] w-11 h-11 rounded-full border border-[#1E3330] text-[#9DB0AA] hover:border-[#E0247F] hover:text-[#E0247F]"><Trash2 size={15} /></button>
          </div>
        </div>
      ))}
    </div>
  </>
);

const EmailInviteForm: React.FC<{
  ownerEmail: string;
  showUidForm: boolean;
  onToggleUidForm: () => void;
  onInvite: (email: string, name: string) => Promise<void>;
  onError: (msg: string | null) => void;
  onNotice: (msg: string | null) => void;
}> = ({ ownerEmail, showUidForm, onToggleUidForm, onInvite, onError, onNotice }) => {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onNotice(null);
    const emailLower = inviteEmail.trim().toLowerCase();
    const cleanName = inviteName.trim().slice(0, 120);
    if (!emailLower.includes('@') || emailLower.length < 3) return onError('Enter a valid Google email address');
    if (!cleanName) return onError('Enter the staff member’s name');
    if (emailLower === ownerEmail.toLowerCase()) return onError('The primary owner already has full access');
    setSaving(true);
    try {
      await onInvite(emailLower, cleanName);
      setInviteEmail('');
      setInviteName('');
      onNotice(`Invited ${emailLower}. They will receive Staff access automatically when they sign in with Google.`);
    } catch (err) {
      onError(getFriendlyFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] p-5 space-y-4">
      <p className="label-text !text-[11px] text-[#FFA41B] m-0 flex items-center gap-1.5"><Mail size={14} />Invite Staff by Google Email</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="Staff Google Email (e.g., staff@gmail.com)" className={INPUT_CLS} />
        <input type="text" required value={inviteName} onChange={(e) => setInviteName(e.target.value)} placeholder="Staff Name" className={INPUT_CLS} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="submit" disabled={saving} className="btn-pill btn-primary !min-h-[44px]"><UserPlus size={15} /><span>{saving ? 'Sending Invite...' : 'Invite Staff'}</span></button>
        <button type="button" onClick={onToggleUidForm} className="min-h-[44px] px-2 text-[12px] text-[#9DB0AA] hover:text-[#FFA41B] underline underline-offset-2">{showUidForm ? 'Hide direct UID form' : 'Have a Firebase UID instead?'}</button>
      </div>
    </form>
  );
};

const DirectUidForm: React.FC<{
  onAddUid: (uid: string, email: string, name: string) => Promise<void>;
  onError: (msg: string | null) => void;
  onNotice: (msg: string | null) => void;
}> = ({ onAddUid, onError, onNotice }) => {
  const [uidInput, setUidInput] = useState('');
  const [uidEmailInput, setUidEmailInput] = useState('');
  const [uidNameInput, setUidNameInput] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onNotice(null);
    const cleanUid = uidInput.trim();
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(cleanUid)) return onError('Enter a valid Firebase Auth UID');
    setSaving(true);
    try {
      await onAddUid(cleanUid, uidEmailInput, uidNameInput);
      setUidInput('');
      setUidEmailInput('');
      setUidNameInput('');
      onNotice('Staff UID granted immediate admin access');
    } catch (err) {
      onError(getFriendlyFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-[12px] border border-[#1E3330] bg-[#121F1C]/65 p-5 space-y-4">
      <p className="label-text !text-[11px] text-[#22C7D6] m-0 flex items-center gap-1.5"><UserPlus size={14} />Grant Access Directly by Firebase UID</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input type="text" required value={uidInput} onChange={(e) => setUidInput(e.target.value)} placeholder="Staff Firebase UID" className={INPUT_CLS} />
        <input type="email" required value={uidEmailInput} onChange={(e) => setUidEmailInput(e.target.value)} placeholder="Staff Google Email" className={INPUT_CLS} />
        <input type="text" required value={uidNameInput} onChange={(e) => setUidNameInput(e.target.value)} placeholder="Staff Name" className={INPUT_CLS} />
      </div>
      <button type="submit" disabled={saving} className="btn-pill btn-outline !min-h-[44px] !text-[12px]">{saving ? 'Adding...' : 'Grant UID Access'}</button>
    </form>
  );
};

export const AdminTeamTab: React.FC = () => {
  const { user, isBootstrappedAdmin } = useAdminFirebase();
  const team = useTeam(isBootstrappedAdmin, user?.uid);
  const ownerEmail = BOOTSTRAPPED_ADMIN_EMAIL || user?.email || 'Primary Owner';
  const [showUidForm, setShowUidForm] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!isBootstrappedAdmin) {
    return (
      <div className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] p-6 text-[14px] text-[#9DB0AA]">
        Team access management is restricted to the primary farm owner account
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-[20px] font-semibold text-[#F4EFE6] m-0">Farm Admin Access</h2>
        <p className="text-[13px] text-[#9DB0AA] mt-1 mb-0">Primary owner (<strong className="text-[#FFA41B]">{ownerEmail}</strong>) always has full access. Invite staff by Google email.</p>
      </div>
      {team.error && <div className="rounded-[10px] border border-[#E0247F]/60 bg-[#E0247F]/12 p-4 text-[13px] text-[#F4EFE6]">{team.error}</div>}
      {notice && <div className="rounded-[10px] border border-[#3DBE6B]/60 bg-[#3DBE6B]/12 p-4 text-[13px] text-[#3DBE6B]">{notice}</div>}
      <EmailInviteForm
        ownerEmail={ownerEmail}
        showUidForm={showUidForm}
        onToggleUidForm={() => setShowUidForm((p) => !p)}
        onInvite={(e, n) => team.inviteByEmail(e, n)}
        onError={team.setError}
        onNotice={setNotice}
      />
      {showUidForm && (
        <DirectUidForm
          onAddUid={(u, e, n) => team.addByUid(u, e, n)}
          onError={team.setError}
          onNotice={setNotice}
        />
      )}
      <TeamDirectory
        ownerEmail={ownerEmail}
        admins={team.admins}
        invites={team.invites}
        onRevokeInvite={(e) => void team.revokeInvite(e).catch((err) => team.setError(err instanceof Error ? err.message : 'Could not revoke invite'))}
        onRemoveAdmin={(u) => void team.removeAdmin(u).catch((err) => team.setError(err instanceof Error ? err.message : 'Could not remove admin'))}
      />
    </div>
  );
};
