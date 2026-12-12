import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import { getDisplayProductName, useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import type { LanguageCode, ProductItem } from '../types';
import { truncateGraphemes } from '../utils/textSafe';
import { SectionHeading } from './BrandOrnaments';
import { SelectedVarietyEntry, WholesaleVarietyPicker } from './WholesaleVarietyPicker';

const SUBMIT_COOLDOWN_SEC = 20;
const INPUT_CLS = 'w-full min-h-[44px] px-3.5 rounded-lg border border-[#3A3A3F] bg-[#29292C] text-sm text-[#F4F4F6] placeholder:text-[#A6A6AE] focus:border-[#D61F93]';

interface MessageInput {
  name: string;
  city: string;
  entries: SelectedVarietyEntry[];
  otherEnabled: boolean;
  otherText: string;
  fallbackText: string;
  quantity: string;
  note: string;
  inStockById: Map<string, ProductItem>;
  inStockCount: number;
  lang: LanguageCode;
}

function formatVarietyLines(inp: MessageInput): string[] {
  const lines: string[] = [];
  for (const entry of inp.entries) {
    const prod = inp.inStockById.get(entry.productId);
    if (prod) lines.push(`${getDisplayProductName(prod, inp.lang)} × ${entry.quantity}`);
  }
  if (inp.otherEnabled && inp.otherText.trim()) lines.push(`Other: ${inp.otherText.trim()}`);
  if (inp.inStockCount === 0 && inp.fallbackText.trim()) lines.push(inp.fallbackText.trim());
  return lines;
}

function buildWholesaleMessage(inp: MessageInput): string {
  const lines = [`Hi ${siteConfig.business.name}, I'm reaching out regarding a wholesale / bulk order enquiry:`];
  if (inp.name.trim()) lines.push(`Name / Shop: ${inp.name.trim()}`);
  if (inp.city.trim()) lines.push(`City / State: ${inp.city.trim()}`);
  const varieties = formatVarietyLines(inp);
  if (varieties.length > 0) lines.push('Varieties needed:', ...varieties.map((v) => `- ${v}`));
  if (inp.quantity.trim()) lines.push(`Approximate quantity: ${inp.quantity.trim()}`);
  if (inp.note.trim()) lines.push(`Notes: ${inp.note.trim()}`);
  lines.push('Please share current wholesale availability and pricing.');
  return lines.join('\n');
}

function validateWholesaleInputs(inp: MessageInput, validSelected: SelectedVarietyEntry[], removedCount: number): string | null {
  if (inp.name.trim().length < 2) {
    return inp.lang === 'ml' ? 'ദയവായി നിങ്ങളുടെ പേരോ ഷോപ്പിന്റെ പേരോ നൽകുക' : 'Please enter your name or aquarium shop name';
  }
  if (inp.city.trim().length < 2) {
    return inp.lang === 'ml' ? 'ദയവായി നിങ്ങളുടെ നഗരമോ സ്ഥലമോ നൽകുക' : 'Please enter your city or PIN code so we can check transport options.';
  }
  const hasPick = validSelected.length > 0 || (inp.otherEnabled && inp.otherText.trim().length >= 2) || (inp.inStockCount === 0 && inp.fallbackText.trim().length >= 2);
  if (hasPick) return null;
  if (removedCount > 0) {
    return inp.lang === 'ml'
      ? 'നിങ്ങൾ തിരഞ്ഞെടുത്ത ഇനം ഇപ്പോൾ സ്റ്റോക്കില്ല — മറ്റൊരു ഇനം തിരഞ്ഞെടുക്കുക അല്ലെങ്കിൽ "മറ്റുള്ളവ" ഉപയോഗിക്കുക'
      : 'The variety you picked just went out of stock and was removed. Please select another item or use "Other / not listed".';
  }
  return inp.lang === 'ml' ? 'കുറഞ്ഞത് ഒരു ഇനമെങ്കിലും തിരഞ്ഞെടുക്കുക അല്ലെങ്കിൽ "മറ്റുള്ളവ"യിൽ രേഖപ്പെടുത്തുക' : 'Please select at least one in-stock variety or fill in "Other / not listed".';
}

function launchExternalLink(url: string) {
  const anchor = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener noreferrer' });
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

const WholesaleActionBar: React.FC<{
  lang: LanguageCode; submitting: boolean; cooldownSec: number; copied: boolean;
  copiedLabel: string; copyLabel: string; onCopy: () => void;
}> = ({ lang, submitting, cooldownSec, copied, copiedLabel, copyLabel, onCopy }) => {
  const submitLabel = submitting
    ? (lang === 'ml' ? 'തയ്യാറാക്കുന്നു...' : 'Preparing...')
    : cooldownSec > 0
      ? (lang === 'ml' ? `വീണ്ടും അയയ്ക്കാൻ ${cooldownSec}s` : `Please wait ${cooldownSec}s`)
      : (lang === 'ml' ? 'വാട്സ്ആപ്പിൽ ബൾക്ക് അന്വേഷണം അയയ്ക്കുക' : 'Send Wholesale Enquiry');
  return (
    <div className="flex flex-wrap items-center gap-3 pt-1">
      <button type="submit" disabled={submitting || cooldownSec > 0} className="btn-pill btn-pill-hero btn-primary disabled:opacity-55 disabled:cursor-not-allowed">
        <MessageCircle className="w-4 h-4" />
        <span>{submitLabel}</span>
      </button>
      <button type="button" onClick={onCopy} className="btn-pill btn-pill-hero btn-outline">
        {copied ? <Check className="w-4 h-4 text-[#2FD14F]" /> : <Copy className="w-4 h-4 text-[#D7D7DC]" />}
        <span>{copied ? copiedLabel : copyLabel}</span>
      </button>
    </div>
  );
};

function useCooldownTimer(cooldownSec: number, setCooldownSec: React.Dispatch<React.SetStateAction<number>>) {
  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => setCooldownSec((p) => (p <= 1 ? 0 : p - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec, setCooldownSec]);
}

function buildSuccessStatus(lang: LanguageCode, removed: number): string {
  const base = lang === 'ml'
    ? 'വാട്സ്ആപ്പ് സന്ദേശം തയ്യാറായി — തുറന്നില്ലെങ്കിൽ താഴെ കോപ്പി ചെയ്ത് വാട്സ്ആപ്പിൽ അയയ്ക്കാം'
    : 'WhatsApp enquiry opened. If WhatsApp did not launch, copy the details below and send on WhatsApp.';
  const extra = removed > 0 ? ` (${removed} sold-out item${removed > 1 ? 's were' : ' was'} removed automatically.)` : '';
  return base + extra;
}

const WholesaleIdentityFields: React.FC<{
  lang: LanguageCode;
  name: string;
  city: string;
  onName: (v: string) => void;
  onCity: (v: string) => void;
}> = ({ lang, name, city, onName, onCity }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
    <div>
      <label htmlFor="wholesale-name" className="block text-xs font-semibold text-[#D7D7DC] mb-1.5">
        {lang === 'ml' ? 'പേര് / ഷോപ്പിന്റെ പേര് *' : 'Name / Shop name *'}
      </label>
      <input id="wholesale-name" type="text" required value={name} onChange={(e) => onName(truncateGraphemes(e.target.value, 100))} placeholder={lang === 'ml' ? 'ഉദാ: കൊച്ചിൻ അക്വാറ്റിക്സ്' : 'e.g. Cochin Aquatics'} className={INPUT_CLS} />
    </div>
    <div>
      <label htmlFor="wholesale-city" className="block text-xs font-semibold text-[#D7D7DC] mb-1.5">
        {lang === 'ml' ? 'സ്ഥലം / പിൻകോഡ് *' : 'City / PIN code *'}
      </label>
      <input id="wholesale-city" type="text" required value={city} onChange={(e) => onCity(truncateGraphemes(e.target.value, 100))} placeholder={lang === 'ml' ? 'ഉദാ: കൊച്ചി, 682001' : 'e.g. Kochi, 682001'} className={INPUT_CLS} />
    </div>
  </div>
);

const WholesaleOptionalFields: React.FC<{
  lang: LanguageCode;
  quantity: string;
  note: string;
  onQuantity: (v: string) => void;
  onNote: (v: string) => void;
}> = ({ lang, quantity, note, onQuantity, onNote }) => (
  <>
    <div>
      <label htmlFor="wholesale-qty" className="block text-xs font-semibold text-[#D7D7DC] mb-1.5">
        {lang === 'ml' ? 'ഏകദേശ എണ്ണം (ഓപ്ഷണൽ)' : 'Approximate quantity (optional if set above)'}
      </label>
      <input id="wholesale-qty" type="text" value={quantity} onChange={(e) => onQuantity(truncateGraphemes(e.target.value, 60))} placeholder={lang === 'ml' ? 'ഉദാ: 100 ജോഡി അല്ലെങ്കിൽ 3 ബോക്സ്' : 'e.g. 100 pairs or 3 thermocol boxes'} className={INPUT_CLS} />
    </div>
    <div>
      <label htmlFor="wholesale-note" className="block text-xs font-semibold text-[#D7D7DC] mb-1.5">
        {lang === 'ml' ? 'കൂടുതൽ വിവരങ്ങൾ (ഓപ്ഷണൽ)' : 'Additional notes (optional)'}
      </label>
      <textarea id="wholesale-note" rows={2} value={note} onChange={(e) => onNote(truncateGraphemes(e.target.value, 400))} placeholder={lang === 'ml' ? 'ബസ് റൂട്ട്, അയയ്ക്കേണ്ട ദിവസം അല്ലെങ്കിൽ പ്രത്യേക ഇനങ്ങൾ...' : 'Preferred bus route, dispatch frequency, or specific colour lines...'} className="w-full px-3.5 py-2.5 rounded-lg border border-[#3A3A3F] bg-[#29292C] text-sm text-[#F4F4F6] placeholder:text-[#A6A6AE] focus:border-[#D61F93] resize-none" />
    </div>
  </>
);

const WholesaleWhatsAppHintLine: React.FC<{ lang: LanguageCode }> = ({ lang }) => (
  <p className="text-xs text-[#A6A6AE] leading-relaxed">
    {lang === 'ml' ? 'നിങ്ങളുടെ സന്ദേശം വാട്സ്ആപ്പിൽ തുറക്കും' : 'Your message opens in WhatsApp'}
  </p>
);

export const WholesaleForm: React.FC = () => {
  const { getLink } = useWhatsApp();
  const { products, productsLoading, hasLiveCloudCatalog } = useFirebase();
  const { lang, t } = useStore();
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [selected, setSelected] = useState<SelectedVarietyEntry[]>([]);
  const [otherEnabled, setOtherEnabled] = useState(false);
  const [otherText, setOtherText] = useState('');
  const [fallbackText, setFallbackText] = useState('');
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const inStockProducts = useMemo(() => products.filter((p) => p.visible !== false && (!hasLiveCloudCatalog || p.stockStatus === 'in_stock')), [products, hasLiveCloudCatalog]);
  const inStockById = useMemo(() => new Map(inStockProducts.map((p) => [p.id, p])), [inStockProducts]);
  useCooldownTimer(cooldownSec, setCooldownSec);

  const msgInput: MessageInput = useMemo(() => ({
    name, city, entries: selected, otherEnabled, otherText, fallbackText, quantity, note, inStockById, inStockCount: inStockProducts.length, lang,
  }), [name, city, selected, otherEnabled, otherText, fallbackText, quantity, note, inStockById, inStockProducts.length, lang]);
  const builtMessage = useMemo(() => buildWholesaleMessage(msgInput), [msgInput]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting || cooldownSec > 0 || honeypot.trim()) return;
    setErrorMsg(null); setStatusMsg(null);
    const valid = selected.filter((entry) => inStockById.has(entry.productId));
    const removed = selected.length - valid.length;
    if (removed > 0) setSelected(valid);
    const err = validateWholesaleInputs(msgInput, valid, removed);
    if (err) { setErrorMsg(err); return; }

    setSubmitting(true);
    try {
      const nextInput = { ...msgInput, entries: valid };
      launchExternalLink(getLink(buildWholesaleMessage(nextInput)));
      setStatusMsg(buildSuccessStatus(lang, removed));
      setCooldownSec(SUBMIT_COOLDOWN_SEC);
    } catch {
      setErrorMsg(lang === 'ml' ? 'സന്ദേശം തയ്യാറാക്കാൻ കഴിഞ്ഞില്ല, ദയവായി വീണ്ടും ശ്രമിക്കുക' : "Couldn't prepare the message, please try again");
    } finally { setSubmitting(false); }
  };

  const handleCopy = async () => {
    try { await navigator.clipboard.writeText(builtMessage); setCopied(true); window.setTimeout(() => setCopied(false), 2500); }
    catch {
      setErrorMsg(lang === 'ml' ? 'ഓട്ടോമാറ്റിക് കോപ്പി സാധ്യമായില്ല. താഴെയുള്ള ബട്ടൺ വഴി നേരിട്ട് വാട്സ്ആപ്പ് തുറക്കുക' : 'Unable to copy automatically. Please open WhatsApp directly using the button');
    }
  };

  return (
    <section id="wholesale" className="section-pad bg-[#0C0C0D]">
      <div className="site-container grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-5 space-y-5">
          <SectionHeading eyebrow={t('wholesaleEyebrow')} title={t('wholesaleTitle')} />
          <p className="body-copy text-[#A6A6AE]">
            {lang === 'ml' ? 'അക്വേറിയം ഷോപ്പുകൾക്കും ബൾക്ക് ആവശ്യക്കാർക്കും സ്റ്റോക്കും ഹോൾസെയിൽ വിവരങ്ങളും അറിയാൻ ഈ ഫോം വഴി വാട്സ്ആപ്പിൽ ബന്ധപ്പെടാം.' : 'Aquarium shops and bulk buyers across Kerala can pick species and approximate box counts to check current harvest rates and bus/parcel schedules.'}
          </p>
        </div>
        <form onSubmit={handleSubmit} noValidate className="lg:col-span-7 p-5 sm:p-7 rounded-2xl metal-card space-y-4">
          <input type="text" name="website" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
          <WholesaleIdentityFields lang={lang} name={name} city={city} onName={setName} onCity={setCity} />
          <WholesaleVarietyPicker inStockProducts={inStockProducts} hasLiveCloudCatalog={hasLiveCloudCatalog} loading={productsLoading} selected={selected} onChangeSelected={setSelected} otherEnabled={otherEnabled} onToggleOther={setOtherEnabled} otherText={otherText} onChangeOtherText={setOtherText} fallbackText={fallbackText} onChangeFallbackText={setFallbackText} />
          <WholesaleOptionalFields lang={lang} quantity={quantity} note={note} onQuantity={setQuantity} onNote={setNote} />
          {errorMsg && <p role="alert" className="text-xs sm:text-sm text-[#FFB020] bg-[#29292C] border border-[#FFB020]/50 rounded-lg px-3.5 py-2.5">{errorMsg}</p>}
          {statusMsg && <p role="status" className="text-xs sm:text-sm text-[#2FD14F] bg-[#151516] border border-[#2FD14F]/45 rounded-lg px-3.5 py-2.5">{statusMsg}</p>}
          <WholesaleActionBar lang={lang} submitting={submitting} cooldownSec={cooldownSec} copied={copied} copiedLabel={t('copiedOrderFallback')} copyLabel={t('copyOrderFallback')} onCopy={() => void handleCopy()} />
          <WholesaleWhatsAppHintLine lang={lang} />
        </form>
      </div>
    </section>
  );
};
