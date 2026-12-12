import React, { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, Save } from 'lucide-react';
import type { LiveSiteSettings } from '../../types';
import { useAdminFirebase } from './AdminFirebaseContext';

const FIELD_CLS =
  'w-full h-10 px-3.5 rounded-[10px] border border-[#1E3330] bg-[#0A1412] text-[14px] text-[#F4EFE6] focus:outline-none focus:border-[#FFA41B]';

const SettingField: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  maxLength?: number;
  type?: 'text' | 'url' | 'date';
  placeholder?: string;
  id?: string;
  spanClass?: string;
}> = ({ label, value, onChange, maxLength, type = 'text', placeholder, id, spanClass = '' }) => (
  <div className={spanClass}>
    <label htmlFor={id} className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">
      {label}
      {maxLength ? ` (${value.length}/${maxLength})` : ''}
    </label>
    <input
      id={id}
      type={type}
      maxLength={maxLength}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`${FIELD_CLS} ${type !== 'text' ? 'text-[13px]' : ''}`}
    />
  </div>
);

const HeroHeadlineCard: React.FC<{
  form: LiveSiteSettings;
  setField: <K extends keyof LiveSiteSettings>(k: K, v: LiveSiteSettings[K]) => void;
  onReset: () => void;
}> = ({ form, setField, onReset }) => (
  <div className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] p-5 space-y-4">
    <div className="flex items-center justify-between gap-4">
      <div>
        <h3 className="text-[16px] font-semibold text-[#F4EFE6] m-0">Hero Headline</h3>
        <p className="text-[12px] text-[#9DB0AA] m-0 mt-0.5">Three stacked display lines beside the animated Betta fish</p>
      </div>
      <button type="button" onClick={onReset} className="inline-flex items-center gap-1.5 text-[12px] text-[#9DB0AA] hover:text-[#FFA41B]">
        <RotateCcw size={13} /><span>Reset</span>
      </button>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <SettingField label="Line 1" maxLength={32} value={form.heroLine1} onChange={(v) => setField('heroLine1', v)} />
      <SettingField label="Line 2 Gradient" maxLength={32} value={form.heroLine2} onChange={(v) => setField('heroLine2', v)} />
      <SettingField label="Line 3" maxLength={32} value={form.heroLine3} onChange={(v) => setField('heroLine3', v)} />
    </div>
  </div>
);

export const AdminSettingsTab: React.FC = () => {
  const { liveSettings, saveSiteSettings, settingsFromCloud } = useAdminFirebase();
  const [form, setForm] = useState<LiveSiteSettings>(liveSettings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { setForm(liveSettings); }, [liveSettings]);

  const setField = <K extends keyof LiveSiteSettings>(k: K, v: LiveSiteSettings[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError(null); setSavedNotice(false);
    try {
      await saveSiteSettings(form);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold text-[#F4EFE6] m-0">Live Storefront Settings</h2>
          <p className="text-[13px] text-[#9DB0AA] m-0 mt-1">
            {settingsFromCloud ? 'Synced live from Firestore — changes update the homepage immediately' : 'Showing default config values — save once to publish live'}
          </p>
        </div>
        <button type="submit" disabled={saving} className="btn-pill btn-primary disabled:opacity-60">
          <Save size={15} /><span>{saving ? 'Publishing...' : 'Publish Settings'}</span>
        </button>
      </div>
      {error && <div className="rounded-[10px] border border-[#E0247F]/60 bg-[#E0247F]/12 p-4 text-[13px] text-[#F4EFE6]">{error}</div>}
      {savedNotice && <div className="rounded-[10px] border border-[#3DBE6B]/60 bg-[#3DBE6B]/12 px-4 py-3 text-[13px] text-[#3DBE6B] flex items-center gap-2"><CheckCircle2 size={16} /><span>Storefront settings saved and published live</span></div>}
      <HeroHeadlineCard form={form} setField={setField} onReset={() => setForm((p) => ({ ...p, heroLine1: 'LIVE', heroLine2: 'COLOUR', heroLine3: 'FARM' }))} />
      <div className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] p-5 space-y-4">
        <h3 className="text-[16px] font-semibold text-[#F4EFE6] m-0">WhatsApp &amp; Social Links</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SettingField label="WhatsApp Order Number" maxLength={24} value={form.whatsappNumber} onChange={(v) => setField('whatsappNumber', v)} placeholder="8129120437" />
          <SettingField id="admin-set-maps" type="url" label="Google Maps Link" maxLength={300} value={form.mapsUrl} onChange={(v) => setField('mapsUrl', v)} />
          <SettingField id="admin-set-yt" type="url" label="YouTube URL" maxLength={300} value={form.youtubeUrl} onChange={(v) => setField('youtubeUrl', v)} />
          <SettingField id="admin-set-fb" type="url" label="Facebook URL" maxLength={300} value={form.facebookUrl} onChange={(v) => setField('facebookUrl', v)} />
        </div>
      </div>
      <div className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] p-5 space-y-4">
        <h3 className="text-[16px] font-semibold text-[#F4EFE6] m-0">Farm Address, Hours &amp; Shipping Copy</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SettingField label="Full Address" maxLength={300} value={form.fullAddress} onChange={(v) => setField('fullAddress', v)} placeholder="Nooluvally, Thrissur, Kerala..." />
          <SettingField label="Opening Hours" maxLength={160} value={form.openingHours} onChange={(v) => setField('openingHours', v)} placeholder="e.g., Mon–Sat 9:00 AM – 6:00 PM" />
        </div>
        <div>
          <label className="block label-text !text-[11px] text-[#9DB0AA] mb-1.5">About Midhula Farm Hut Story ({form.aboutParagraph.length}/1200)</label>
          <textarea rows={3} maxLength={1200} value={form.aboutParagraph} onChange={(e) => setField('aboutParagraph', e.target.value)} className="w-full p-3.5 rounded-[10px] border border-[#1E3330] bg-[#0A1412] text-[14px] text-[#F4EFE6] focus:outline-none focus:border-[#FFA41B] resize-y" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SettingField label="Shipping & Packing Step Copy" maxLength={600} value={form.shippingDetails} onChange={(v) => setField('shippingDetails', v)} spanClass="sm:col-span-2" />
          <SettingField label="Typical Reply Time" maxLength={80} value={form.typicalReplyTime} onChange={(v) => setField('typicalReplyTime', v)} placeholder="e.g., 1 hour" />
        </div>
      </div>
    </form>
  );
};
