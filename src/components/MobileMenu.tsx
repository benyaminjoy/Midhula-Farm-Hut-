import React, { useEffect, useRef } from 'react';
import { MapPin, MessageCircle, ShoppingBag, X } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import { useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import { resolveResponsiveImage } from '../utils/responsiveImage';

function useMenuFocusTrap(
  open: boolean, onClose: () => void, drawerRef: React.RefObject<HTMLDivElement | null>,
  closeBtnRef: React.RefObject<HTMLButtonElement | null>, restoreFocusTo?: HTMLElement | null
) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab' || !drawerRef.current) return;
      const list = drawerRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (list.length === 0) return;
      const [first, last] = [list[0], list[list.length - 1]];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => { window.clearTimeout(focusTimer); document.body.style.overflow = prev; window.removeEventListener('keydown', onKeyDown); restoreFocusTo?.focus?.(); };
  }, [open, onClose, drawerRef, closeBtnRef, restoreFocusTo]);
}

const MobileMenuFooter: React.FC<{ onClose: () => void; mapsUrl: string }> = ({ onClose, mapsUrl }) => {
  const { href, linkProps } = useWhatsApp(siteConfig.whatsapp.heroOrderMessage);
  const { t } = useStore();
  return (
    <div className="px-5 pt-4 border-t border-[#3A3A3F] bg-[#1E1E20] space-y-2.5" style={{ paddingBottom: 'max(1.25rem, calc(env(safe-area-inset-bottom) + 0.85rem))' }}>
      <a href={href} {...linkProps} onClick={onClose} className="w-full min-h-[48px] px-4 rounded-lg bg-[#2FD14F] hover:bg-[#47DF65] text-[#0C0C0D] text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors">
        <MessageCircle className="w-4 h-4" /><span>{t('orderWhatsApp')}</span>
      </a>
      <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="w-full min-h-[44px] text-xs text-[#7F98FF] hover:text-[#F4F4F6] inline-flex items-center justify-center gap-1.5">
        <MapPin className="w-3.5 h-3.5" /><span>{t('openInMaps')}</span>
      </a>
    </div>
  );
};

export const MobileMenu: React.FC<{ open: boolean; onClose: () => void; restoreFocusTo?: HTMLElement | null }> = ({
  open, onClose, restoreFocusTo,
}) => {
  const { liveSettings } = useFirebase();
  const { cartCount, setCartOpen, lang, setLang } = useStore();
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useMenuFocusTrap(open, onClose, drawerRef, closeBtnRef, restoreFocusTo);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] lg:hidden" role="dialog" aria-modal="true" aria-label={lang === 'ml' ? 'മൊബൈൽ നാവിഗേഷൻ മെനു' : 'Mobile navigation menu'}>
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div ref={drawerRef} className="relative ml-auto w-full sm:max-w-sm h-[100dvh] bg-[#151516] sm:border-l border-[#3A3A3F] flex flex-col justify-between overflow-y-auto">
        <div className="px-5 py-3.5 border-b border-[#3A3A3F] bg-[#1E1E20] flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <img {...resolveResponsiveImage(siteConfig.business.logoPath, 'thumbnail')} sizes="36px" alt="" width={36} height={36} decoding="async" className="w-9 h-9 rounded-full border border-[#3A3A3F] shrink-0" />
            <div className="min-w-0">
              <p className="font-display text-xs uppercase tracking-[0.08em] text-[#F4F4F6] leading-tight truncate">{siteConfig.business.name}</p>
              <p className="font-accent text-[11px] text-[#A6A6AE] mt-0.5 truncate">{lang === 'ml' ? siteConfig.business.locationMl : siteConfig.business.location}</p>
            </div>
          </div>
          <button ref={closeBtnRef} type="button" onClick={onClose} aria-label={lang === 'ml' ? 'മെനു അടയ്ക്കുക' : 'Close navigation menu'} className="min-w-[44px] min-h-[44px] rounded-lg border border-[#3A3A3F] bg-[#151516] text-[#F4F4F6] hover:border-[#D61F93] inline-flex items-center justify-center shrink-0 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 py-5 flex-1 space-y-5">
          <nav aria-label={lang === 'ml' ? 'മൊബൈൽ ലിങ്കുകൾ' : 'Mobile links'} className="divide-y divide-[#2A2A2E]">
            {siteConfig.navLinks.map((link) => (
              <a key={link.id} href={link.href} onClick={onClose} className="flex items-center justify-between min-h-[48px] text-base font-medium text-[#D7D7DC] hover:text-[#FF5EBB] transition-colors">
                <span>{lang === 'ml' ? link.mlLabel : link.label}</span>
              </a>
            ))}
          </nav>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'ml' : 'en')}
              aria-label={lang === 'en' ? 'Switch language to Malayalam' : 'ഇംഗ്ലീഷിലേക്ക് മാറ്റുക'}
              className="min-h-[44px] px-3 rounded-lg border border-[#3A3A3F] bg-[#1E1E20] text-[#F4F4F6] hover:border-[#D61F93] text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
            >
              <span>{lang === 'en' ? 'മലയാളം' : 'English'}</span>
            </button>
            <button type="button" onClick={() => { onClose(); setCartOpen(true); }} className="min-h-[44px] px-3 rounded-lg border border-[#3A3A3F] bg-[#1E1E20] text-[#F4F4F6] hover:border-[#D61F93] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <ShoppingBag className="w-4 h-4 text-[#FF5EBB] shrink-0" />
              <span className="truncate">{lang === 'ml' ? 'ലിസ്റ്റ്' : 'Cart'} ({cartCount})</span>
            </button>
          </div>
        </div>
        <MobileMenuFooter
          onClose={onClose}
          mapsUrl={liveSettings.mapsUrl || siteConfig.socials.googleMaps.url}
        />
      </div>
    </div>
  );
};
