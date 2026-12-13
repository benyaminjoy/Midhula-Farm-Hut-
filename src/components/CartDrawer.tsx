import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, MessageCircle, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildCartDraftPayload, formatCartItemLine, useWhatsApp, type CartDraftPayload } from '../hooks/useWhatsApp';
import type { CartItem, LanguageCode } from '../types';
import { truncateGraphemes } from '../utils/textSafe';

function useCartFocusTrap(
  open: boolean,
  drawerRef: React.RefObject<HTMLDivElement | null>,
  closeBtnRef: React.RefObject<HTMLButtonElement | null>,
  onClose: () => void,
) {
  const prevFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    prevFocus.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onCloseRef.current(); return; }
      if (e.key !== 'Tab' || !drawerRef.current) return;
      const els = drawerRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([tabindex="-1"]),textarea,select,[tabindex]:not([tabindex="-1"])');
      if (!els.length) return;
      const [first, last] = [els[0], els[els.length - 1]];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      prevFocus.current?.focus?.();
    };
  }, [open, drawerRef, closeBtnRef]);
}

const CartItemRow: React.FC<{
  item: CartItem;
  lang: LanguageCode;
  onUpdateQty: (id: string, q: number, cap: number) => void;
  onUpdateNote: (id: string, n: string) => void;
  onRemove: (id: string) => void;
}> = ({ item, lang, onUpdateQty, onUpdateNote, onRemove }) => {
  const cap = typeof item.maxQuantity === 'number' && item.maxQuantity > 0 ? item.maxQuantity : 999;
  return (
    <li className="rounded-xl border border-[#3A3A3F] bg-[#151516] p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-bold text-sm text-[#F4F4F6] leading-snug">{item.name}</h3>
          {typeof item.price === 'number' && (
            <p className="font-accent text-xs text-[#FF5EBB] mt-0.5 tabular-nums">
              ₹{item.price.toLocaleString('en-IN')} {lang === 'ml' ? 'വീതം' : 'each'}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onRemove(item.productId)}
          aria-label={lang === 'ml' ? `${item.name} നീക്കം ചെയ്യുക` : `Remove ${item.name}`}
          className="min-w-[44px] min-h-[44px] rounded-lg border border-[#3A3A3F] text-[#A6A6AE] hover:text-[#FF5EBB] hover:border-[#D61F93] inline-flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-lg border border-[#3A3A3F] bg-[#29292C]">
          <button
            type="button"
            onClick={() => onUpdateQty(item.productId, item.quantity - 1, cap)}
            aria-label={lang === 'ml' ? `${item.name} എണ്ണം കുറയ്ക്കുക` : `Decrease quantity for ${item.name}`}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#F4F4F6] cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <span className="w-9 text-center font-accent text-xs font-semibold text-[#F4F4F6] tabular-nums">{item.quantity}</span>
          <button
            type="button"
            onClick={() => onUpdateQty(item.productId, item.quantity + 1, cap)}
            disabled={item.quantity >= cap}
            aria-label={lang === 'ml' ? `${item.name} എണ്ണം കൂട്ടുക` : `Increase quantity for ${item.name}`}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#F4F4F6] disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        {cap < 999 && (
          <span className="font-accent text-[11px] text-[#A6A6AE] tabular-nums">
            {lang === 'ml' ? `പരമാവധി ${cap}` : `Max ${cap}`}
          </span>
        )}
      </div>
      <input
        type="text"
        value={item.note}
        onChange={(e) => onUpdateNote(item.productId, truncateGraphemes(e.target.value, 120))}
        placeholder={lang === 'ml' ? 'ഓപ്ഷണൽ കുറിപ്പ് (ഉദാ: 1 ജോഡി അല്ലെങ്കിൽ 3 മത്സ്യങ്ങൾ)' : 'Optional note (e.g. 1 pair or 3 fish)'}
        aria-label={lang === 'ml' ? `${item.name} കുറിപ്പ്` : `Note for ${item.name}`}
        className="w-full min-h-[44px] px-3 rounded-lg border border-[#3A3A3F] bg-[#29292C] text-xs text-[#F4F4F6] placeholder:text-[#A6A6AE] focus:border-[#D61F93]"
      />
    </li>
  );
};

const CartFooterActions: React.FC<{
  lang: LanguageCode;
  whatsappHref: string | null;
  oversized: boolean;
  copied: boolean;
  copyLabel: string;
  onCopy: () => void;
}> = ({ lang, whatsappHref, oversized, copied, copyLabel, onCopy }) => {
  const { t } = useStore();
  const waLabel = oversized
    ? (lang === 'ml' ? 'ചുരുക്കിയ ലിസ്റ്റ് വാട്സ്ആപ്പിൽ അയയ്ക്കുക' : 'Send summary on WhatsApp')
    : t('sendOnWhatsApp');
  return (
    <>
      {oversized && (
        <button type="button" onClick={onCopy} className="w-full btn-pill btn-pill-hero btn-primary">
          {copied ? <Check className="w-4 h-4 text-[#2FD14F]" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? t('copiedOrderFallback') : copyLabel}</span>
        </button>
      )}
      {whatsappHref ? (
        <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="w-full btn-pill btn-pill-hero btn-whatsapp">
          <MessageCircle className="w-4 h-4" />
          <span>{waLabel}</span>
        </a>
      ) : (
        <button type="button" disabled className="w-full btn-pill btn-pill-hero btn-whatsapp opacity-50 cursor-not-allowed">
          <MessageCircle className="w-4 h-4" />
          <span>{t('sendOnWhatsApp')}</span>
        </button>
      )}
      {!oversized && (
        <button
          type="button"
          onClick={onCopy}
          className="w-full min-h-[44px] px-3 rounded-lg border border-[#3A3A3F] bg-[#29292C] hover:border-[#D61F93] text-[#F4F4F6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#2FD14F]" /> : <Copy className="w-3.5 h-3.5 text-[#D7D7DC]" />}
          <span>{copied ? t('copiedOrderFallback') : copyLabel}</span>
        </button>
      )}
    </>
  );
};

const CartFooter: React.FC<{
  subtotal: number | null;
  lang: LanguageCode;
  whatsappHref: string | null;
  oversized: boolean;
  totalItems: number;
  draftError: string | null;
  notice: string | null;
  copied: boolean;
  onCopy: () => void;
}> = ({ subtotal, lang, whatsappHref, oversized, totalItems, draftError, notice, copied, onCopy }) => {
  const { t } = useStore();
  const isMl = lang === 'ml';
  const copyLabel = oversized
    ? (isMl ? `മുഴുവൻ എൻക്വയറി കോപ്പി ചെയ്യുക (${totalItems})` : `Copy full enquiry (${totalItems} items)`)
    : t('copyOrderFallback');
  const alertText = draftError || notice;

  return (
    <div
      className="shrink-0 sticky bottom-0 px-5 pt-4 [@media(max-height:460px)]:pt-2.5 border-t border-[#3A3A3F] bg-[#151516] space-y-2.5 [@media(max-height:460px)]:space-y-1.5"
      style={{ paddingBottom: 'max(1rem, calc(env(safe-area-inset-bottom) + 0.75rem))' }}
    >
      {subtotal !== null && (
        <div className="flex items-center justify-between text-sm pb-1">
          <span className="text-[#A6A6AE]">{isMl ? 'ഏകദേശ തുക' : 'Estimated subtotal'}</span>
          <span className="font-accent font-semibold text-[#F4F4F6] tabular-nums">₹{subtotal.toLocaleString('en-IN')}</span>
        </div>
      )}
      {oversized && (
        <p role="status" className="text-xs text-[#D7D7DC] bg-[#2447E6]/20 border border-[#7F98FF]/45 rounded-lg px-3 py-2 leading-relaxed">
          {isMl
            ? `നിങ്ങളുടെ ലിസ്റ്റിൽ ${totalItems} ഇനങ്ങൾ ഉണ്ട് — വാട്സ്ആപ്പ് ലിങ്കിനേക്കാൾ വലുതാണ്. എല്ലാ ഇനങ്ങളും നഷ്ടപ്പെടാതിരിക്കാൻ ആദ്യം "മുഴുവൻ എൻക്വയറി കോപ്പി ചെയ്യുക" അമർത്തുക.`
            : `Your list has ${totalItems} items, which is longer than one WhatsApp link. Tap "Copy full enquiry" to keep every item, or send the summary on WhatsApp.`}
        </p>
      )}
      {alertText && (
        <p role="status" className="text-xs text-[#FFB020] bg-[#29292C] border border-[#FFB020]/50 rounded-lg px-3 py-2">
          {alertText}
        </p>
      )}
      <CartFooterActions
        lang={lang}
        whatsappHref={whatsappHref}
        oversized={oversized}
        copied={copied}
        copyLabel={copyLabel}
        onCopy={onCopy}
      />
      <p className="text-[11px] text-[#A6A6AE] text-center leading-relaxed">
        {isMl ? 'നിങ്ങളുടെ സന്ദേശം വാട്സ്ആപ്പിൽ തുറക്കും' : 'Your message opens in WhatsApp'}
      </p>
    </div>
  );
};

const CartDeliveryFields: React.FC<{
  lang: LanguageCode;
  honeypot: string;
  customerName: string;
  cityPin: string;
  generalNote: string;
  onHoneypot: (v: string) => void;
  onName: (v: string) => void;
  onCity: (v: string) => void;
  onNote: (v: string) => void;
}> = ({ lang, honeypot, customerName, cityPin, generalNote, onHoneypot, onName, onCity, onNote }) => {
  const inputCls = 'w-full min-h-[44px] px-3 rounded-lg border border-[#3A3A3F] bg-[#29292C] text-sm text-[#F4F4F6] placeholder:text-[#A6A6AE] focus:border-[#D61F93]';
  return (
    <div className="space-y-3 pt-2 border-t border-[#2A2A2E]">
      <p className="label-text text-[#A6A6AE]">{lang === 'ml' ? 'ഡെലിവറി വിവരങ്ങൾ (ഓപ്ഷണൽ)' : 'Delivery details (optional)'}</p>
      <input type="text" name="website" value={honeypot} onChange={(e) => onHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <input
        type="text"
        value={customerName}
        onChange={(e) => onName(truncateGraphemes(e.target.value, 80))}
        placeholder={lang === 'ml' ? 'നിങ്ങളുടെ പേര്' : 'Your name'}
        aria-label={lang === 'ml' ? 'നിങ്ങളുടെ പേര്' : 'Your name'}
        className={inputCls}
      />
      <input
        type="text"
        value={cityPin}
        onChange={(e) => onCity(truncateGraphemes(e.target.value, 80))}
        placeholder={lang === 'ml' ? 'സ്ഥലം / പിൻകോഡ് (ഡെലിവറി ഉറപ്പാക്കാൻ)' : 'City / PIN code (to confirm delivery route)'}
        aria-label={lang === 'ml' ? 'സ്ഥലം അല്ലെങ്കിൽ പിൻകോഡ്' : 'City or PIN code'}
        className={inputCls}
      />
      <textarea
        rows={2}
        value={generalNote}
        onChange={(e) => onNote(truncateGraphemes(e.target.value, 300))}
        placeholder={lang === 'ml' ? 'മറ്റു നിർദ്ദേശങ്ങൾ...' : 'Any extra questions or preferred dispatch day...'}
        aria-label={lang === 'ml' ? 'കൂടുതൽ കുറിപ്പ്' : 'Additional note'}
        className={`${inputCls} py-2.5 resize-none`}
      />
    </div>
  );
};

interface ComputedCartDraft {
  payload: CartDraftPayload | null;
  href: string | null;
  error: string | null;
}

const CartDrawerHeader: React.FC<{
  cartCount: number;
  lang: LanguageCode;
  closeBtnRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}> = ({ cartCount, lang, closeBtnRef, onClose }) => {
  const { t } = useStore();
  return (
    <div className="shrink-0 px-5 py-4 [@media(max-height:460px)]:py-2.5 border-b border-[#2A2A2E] flex items-start justify-between gap-3">
      <div>
        <h2 id="cart-drawer-title" className="text-lg font-bold text-[#F4F4F6] flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-[#FF5EBB]" />
          <span>{t('cartTitle')}</span>
          <span className="font-accent text-sm text-[#A6A6AE] tabular-nums">({cartCount})</span>
        </h2>
        <p className="text-xs text-[#A6A6AE] mt-1">{t('cartSubtitle')}</p>
      </div>
      <button
        ref={closeBtnRef}
        type="button"
        onClick={onClose}
        aria-label={lang === 'ml' ? 'എൻക്വയറി ലിസ്റ്റ് അടയ്ക്കുക' : 'Close enquiry cart'}
        className="min-w-[44px] min-h-[44px] rounded-lg border border-[#3A3A3F] bg-[#151516] text-[#F4F4F6] hover:border-[#D61F93] inline-flex items-center justify-center shrink-0 cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>
    </div>
  );
};

const CartEmptyState: React.FC<{ onBrowse: () => void }> = ({ onBrowse }) => {
  const { t } = useStore();
  return (
    <div className="py-12 text-center space-y-3">
      <div className="logo-corner-badge mx-auto"><ShoppingBag className="w-5 h-5 text-[#FF5EBB]" /></div>
      <h3 className="text-lg font-bold text-[#F4F4F6]">{t('cartEmptyTitle')}</h3>
      <p className="text-sm text-[#A6A6AE] max-w-xs mx-auto">{t('cartEmptyBody')}</p>
      <a href="#products" onClick={onBrowse} className="mt-2 btn-pill btn-pill-hero btn-primary">{t('browseStore')}</a>
    </div>
  );
};

function useCartDraft(
  cartItems: CartItem[],
  cartNumericTotal: number | null,
  customerName: string,
  cityPin: string,
  generalNote: string,
  lang: LanguageCode,
): ComputedCartDraft {
  const { getLink } = useWhatsApp();
  return useMemo<ComputedCartDraft>(() => {
    try {
      const payload = buildCartDraftPayload({
        items: cartItems,
        subtotal: cartNumericTotal,
        customerName,
        cityPin,
        generalNote,
      });
      return { payload, href: getLink(payload.whatsappMessage), error: null };
    } catch (err) {
      console.error('[MidhulaFarmHut] Failed to prepare cart WhatsApp draft:', err);
      return {
        payload: null,
        href: null,
        error: lang === 'ml'
          ? 'സന്ദേശം തയ്യാറാക്കാൻ കഴിഞ്ഞില്ല, ദയവായി വീണ്ടും ശ്രമിക്കുക'
          : "Couldn't prepare the message, please try again",
      };
    }
  }, [cartItems, cartNumericTotal, customerName, cityPin, generalNote, getLink, lang]);
}

const CartDrawerItemsList: React.FC<{
  cartItems: CartItem[];
  lang: LanguageCode;
  honeypot: string;
  customerName: string;
  cityPin: string;
  generalNote: string;
  onClear: () => void;
  onUpdateQty: (id: string, q: number, cap: number) => void;
  onUpdateNote: (id: string, n: string) => void;
  onRemove: (id: string) => void;
  onHoneypot: (v: string) => void;
  onName: (v: string) => void;
  onCity: (v: string) => void;
  onNote: (v: string) => void;
}> = ({
  cartItems, lang, honeypot, customerName, cityPin, generalNote,
  onClear, onUpdateQty, onUpdateNote, onRemove, onHoneypot, onName, onCity, onNote,
}) => (
  <>
    <div className="flex items-center justify-between">
      <span className="label-text text-[#A6A6AE]">{lang === 'ml' ? 'തിരഞ്ഞെടുത്ത ഇനങ്ങൾ' : 'Selected varieties'}</span>
      <button type="button" onClick={onClear} className="min-h-[44px] min-w-[44px] px-2 text-xs text-[#A6A6AE] hover:text-[#FF5EBB] underline underline-offset-4 transition-colors cursor-pointer">
        {lang === 'ml' ? 'എല്ലാം മായ്ക്കുക' : 'Clear all'}
      </button>
    </div>
    <ul className="space-y-3">
      {cartItems.map((i) => (
        <CartItemRow key={i.productId} item={i} lang={lang} onUpdateQty={onUpdateQty} onUpdateNote={onUpdateNote} onRemove={onRemove} />
      ))}
    </ul>
    <CartDeliveryFields lang={lang} honeypot={honeypot} customerName={customerName} cityPin={cityPin} generalNote={generalNote} onHoneypot={onHoneypot} onName={onName} onCity={onCity} onNote={onNote} />
  </>
);

export const CartDrawer: React.FC = () => {
  const { cartItems, cartCount, cartNumericTotal, cartOpen, setCartOpen, updateQuantity, updateItemNote, removeFromCart, clearCart, lang } = useStore();
  const [customerName, setCustomerName] = useState('');
  const [cityPin, setCityPin] = useState('');
  const [generalNote, setGeneralNote] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useCartFocusTrap(cartOpen, drawerRef, closeBtnRef, () => setCartOpen(false));
  const itemsSummary = useMemo(() => cartItems.map((i, idx) => formatCartItemLine(i, idx)).join('\n'), [cartItems]);
  const draft = useCartDraft(cartItems, cartNumericTotal, customerName, cityPin, generalNote, lang);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draft.payload?.fullMessage ?? itemsSummary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setNotice(lang === 'ml' ? 'ഓട്ടോമാറ്റിക് കോപ്പി സാധ്യമായില്ല. താഴെയുള്ള ബട്ടൺ വഴി നേരിട്ട് വാട്സ്ആപ്പ് തുറക്കുക' : 'Could not copy automatically. Please open WhatsApp directly with the button');
    }
  };

  if (!cartOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-stretch justify-end" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setCartOpen(false)} aria-hidden="true" />
      <div ref={drawerRef} className="relative z-10 w-full sm:max-w-md max-h-[92dvh] sm:max-h-none sm:h-[100dvh] rounded-t-2xl sm:rounded-none bg-[#1E1E20] border-t sm:border-t-0 sm:border-l border-[#3A3A3F] flex flex-col">
        <div aria-hidden="true" className="sm:hidden flex justify-center pt-3 pb-1"><span className="w-11 h-1 rounded-full bg-[#A6A6AE]/50" /></div>
        <CartDrawerHeader cartCount={cartCount} lang={lang} closeBtnRef={closeBtnRef} onClose={() => setCartOpen(false)} />
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {!cartItems.length ? (
            <CartEmptyState onBrowse={() => setCartOpen(false)} />
          ) : (
            <CartDrawerItemsList
              cartItems={cartItems} lang={lang} honeypot={honeypot} customerName={customerName} cityPin={cityPin} generalNote={generalNote}
              onClear={clearCart} onUpdateQty={updateQuantity} onUpdateNote={updateItemNote} onRemove={removeFromCart}
              onHoneypot={setHoneypot} onName={setCustomerName} onCity={setCityPin} onNote={setGeneralNote}
            />
          )}
        </div>
        {cartItems.length > 0 && (
          <CartFooter
            subtotal={cartNumericTotal} lang={lang} whatsappHref={draft.href} oversized={Boolean(draft.payload?.oversized)}
            totalItems={cartItems.length} draftError={draft.error} notice={notice} copied={copied}
            onCopy={() => void handleCopy()}
          />
        )}
      </div>
    </div>
  );
};
