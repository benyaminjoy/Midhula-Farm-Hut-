import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import { getDisplayCategoryLabel, getDisplayProductName, ProductItem, useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import { resolveResponsiveImage } from '../utils/responsiveImage';
import { getCategoryColor } from './BrandOrnaments';
import { getStockBadgeMeta } from './ProductCard';
import { ProductImage } from './ProductImage';

interface QuickViewModalProps {
  product: ProductItem | null;
  onClose: () => void;
  restoreFocusTo?: HTMLElement | null;
}

function useQuickViewTrap(
  active: boolean,
  onClose: () => void,
  modalRef: React.RefObject<HTMLDivElement | null>,
  closeBtnRef: React.RefObject<HTMLButtonElement | null>,
  restoreFocusTo?: HTMLElement | null
) {
  useEffect(() => {
    if (!active) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusables = modalRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusables.length) return;
      const [first, last] = [focusables[0], focusables[focusables.length - 1]];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      restoreFocusTo?.focus?.();
    };
  }, [active, onClose, modalRef, closeBtnRef, restoreFocusTo]);
}

const QuickViewGallery: React.FC<{
  product: ProductItem;
  displayName: string;
  images: string[];
  activeIdx: number;
  onSelect: (idx: number) => void;
}> = ({ product, displayName, images, activeIdx, onSelect }) => {
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const activeSrc = images[activeIdx] || images[0];

  return (
    <div
      className="md:col-span-6 p-4 sm:p-5 bg-[#151516] border-b md:border-b-0 md:border-r border-[#2A2A2E] flex flex-col justify-between gap-3"
      onTouchStart={(e) => {
        const touch = e.touches[0];
        if (touch) swipeRef.current = { x: touch.clientX, y: touch.clientY };
      }}
      onTouchEnd={(e) => {
        const start = swipeRef.current;
        swipeRef.current = null;
        if (!start || images.length <= 1) return;
        const end = e.changedTouches[0];
        if (!end) return;
        const dx = end.clientX - start.x;
        const dy = end.clientY - start.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          onSelect(dx < 0 ? (activeIdx + 1) % images.length : (activeIdx - 1 + images.length) % images.length);
        }
      }}
    >
      <ProductImage src={activeSrc} alt={product.name} category={product.category} label={displayName} aspectClass="aspect-[4/3]" className="rounded-xl border border-[#3A3A3F]" priority />
      {images.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {images.map((imgUrl, idx) => {
            const thumb = resolveResponsiveImage(imgUrl, 'thumbnail');
            return (
              <button
                key={`${imgUrl}-${idx}`}
                type="button"
                onClick={() => onSelect(idx)}
                aria-label={`View image ${idx + 1} of ${images.length}`}
                className={`w-16 h-12 min-w-[44px] min-h-[44px] rounded-lg overflow-hidden border shrink-0 transition-colors cursor-pointer ${idx === activeIdx ? 'border-[#D61F93]' : 'border-[#3A3A3F] opacity-75 hover:opacity-100'}`}
              >
                <img src={thumb.src} srcSet={thumb.srcSet} sizes="80px" width={160} height={120} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const QuickViewActions: React.FC<{
  product: ProductItem;
  qty: number;
  maxCap: number;
  directHref: string;
  linkProps: Record<string, string>;
  onChangeQty: (next: number) => void;
  onAddToCart: (el: HTMLElement) => void;
}> = ({ product, qty, maxCap, directHref, linkProps, onChangeQty, onAddToCart }) => {
  const { lang, t } = useStore();
  const isOut = product.stockStatus === 'out_of_stock';
  return (
    <div className="space-y-3 pt-4 border-t border-[#2A2A2E]">
      {!isOut && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#A6A6AE]">{lang === 'ml' ? 'എണ്ണം' : 'Quantity'}</span>
          <div className="inline-flex items-center rounded-lg border border-[#3A3A3F] bg-[#29292C]">
            <button type="button" onClick={() => onChangeQty(Math.max(1, qty - 1))} disabled={qty <= 1} aria-label={lang === 'ml' ? 'എണ്ണം കുറയ്ക്കുക' : 'Decrease quantity'} className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#F4F4F6] disabled:opacity-40 cursor-pointer"><Minus className="w-4 h-4" /></button>
            <span className="w-10 text-center font-accent text-sm font-semibold text-[#F4F4F6] tabular-nums">{qty}</span>
            <button type="button" onClick={() => onChangeQty(Math.min(maxCap, qty + 1))} disabled={qty >= maxCap} aria-label={lang === 'ml' ? 'എണ്ണം കൂട്ടുക' : 'Increase quantity'} className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#F4F4F6] disabled:opacity-40 cursor-pointer"><Plus className="w-4 h-4" /></button>
          </div>
        </div>
      )}
      {isOut ? (
        <div className="space-y-2.5">
          <p className="text-xs text-[#FFB020]">{t('outOfStockNote')}</p>
          <a href={directHref} {...linkProps} className="w-full btn-pill btn-pill-hero btn-whatsapp"><MessageCircle className="w-4 h-4" /><span>{t('requestRestock')}</span></a>
        </div>
      ) : (
        <>
          <button type="button" onClick={(e) => onAddToCart(e.currentTarget)} className="w-full btn-pill btn-pill-hero btn-primary"><ShoppingBag className="w-4 h-4" /><span>{t('addToCart')}</span></button>
          <a href={directHref} {...linkProps} className="w-full btn-pill btn-whatsapp"><MessageCircle className="w-4 h-4" /><span>{lang === 'ml' ? 'നേരിട്ട് വാട്സ്ആപ്പിൽ ചോദിക്കുക' : 'Enquire directly on WhatsApp'}</span></a>
        </>
      )}
    </div>
  );
};

function computeQuickViewMeta(product: ProductItem, hasLiveCloudCatalog: boolean, qty: number) {
  const isOutOfStock = hasLiveCloudCatalog && product.stockStatus === 'out_of_stock';
  const showQty = hasLiveCloudCatalog && product.showQuantity && typeof product.quantity === 'number' && !isOutOfStock;
  const maxCap = showQty && product.quantity! > 0 ? Math.min(99, Math.floor(product.quantity!)) : 99;
  const hasPrice = typeof product.price === 'number' && product.price > 0;
  const images = product.images?.length ? product.images : [''];
  const baseMsg = product.whatsappMessage || `Hi ${siteConfig.business.name}, I'm interested in ${product.name}.`;
  const directMessage = isOutOfStock ? siteConfig.whatsapp.notifyMessageTemplate(product.name) : `${baseMsg} (Quantity: ${qty})`;
  return { isOutOfStock, showQty, maxCap, hasPrice, images, directMessage };
}

function getQuickViewBodyCopy(product: ProductItem, lang: 'en' | 'ml'): string | undefined {
  if (lang === 'ml') {
    return product.descriptionMl || product.noteMl || product.description || product.note;
  }
  return product.description || product.note;
}

const QuickViewDetailsPanel: React.FC<{
  product: ProductItem; displayName: string; hasPrice: boolean; showQty: boolean;
  badge: ReturnType<typeof getStockBadgeMeta> | null; lang: 'en' | 'ml'; askForPriceLabel: string;
}> = ({ product, displayName, hasPrice, showQty, badge, lang, askForPriceLabel }) => {
  const catColor = getCategoryColor(product.category);
  const priceText = hasPrice ? `₹${product.price?.toLocaleString('en-IN')}` : askForPriceLabel;
  const bodyCopy = getQuickViewBodyCopy(product, lang);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 pr-12">
        <span className={`font-accent text-[11px] font-semibold uppercase tracking-[0.14em] ${catColor.text}`}>
          {getDisplayCategoryLabel(product.category, lang)}
        </span>
        {badge && (
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-accent text-[11px] font-semibold ${badge.classes}`}>
            <badge.Icon className="w-3 h-3 shrink-0" aria-hidden="true" /><span>{badge.label}</span>
          </span>
        )}
      </div>
      <div>
        <h2 id="quick-view-title" className="text-2xl sm:text-3xl font-bold text-[#F4F4F6] leading-tight">{displayName}</h2>
        {lang === 'en' && product.nameMl && <p className="mt-1 text-sm text-[#A6A6AE]">{product.nameMl}</p>}
      </div>
      <div className="flex items-baseline gap-3">
        <p className={`font-accent text-xl font-semibold tabular-nums ${hasPrice ? 'text-[#F4F4F6]' : 'text-[#7F98FF]'}`}>{priceText}</p>
        {showQty && <span className="font-accent text-xs text-[#A6A6AE] tabular-nums">({product.quantity} {lang === 'ml' ? 'ലഭ്യമാണ്' : 'available'})</span>}
      </div>
      {bodyCopy && <p className="text-sm text-[#D7D7DC] leading-relaxed">{bodyCopy}</p>}
      <p className="text-xs text-[#A6A6AE] leading-relaxed pt-3 border-t border-[#2A2A2E]">
        {lang === 'ml' ? 'വെബ്സൈറ്റിൽ പെയ്മെന്റ് ഇല്ല — വാട്സ്ആപ്പിൽ ലൈവ് സ്റ്റോക്കും വിലയും അയയ്ക്കുന്ന ദിവസവും ഉറപ്പാക്കാം' : 'No online payment is taken here. Current availability, final pricing, and Kerala dispatch route are confirmed directly with the farm on WhatsApp.'}
      </p>
    </div>
  );
};

export const QuickViewModal: React.FC<QuickViewModalProps> = ({ product, onClose, restoreFocusTo }) => {
  const { hasLiveCloudCatalog } = useFirebase();
  const { addToCart, setCartOpen, lang, t } = useStore();
  const { getLink, linkProps } = useWhatsApp();
  const [qty, setQty] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => { setQty(1); setActiveImageIdx(0); }, [product?.id]);
  useQuickViewTrap(Boolean(product), onClose, modalRef, closeBtnRef, restoreFocusTo);

  if (!product) return null;

  const displayName = getDisplayProductName(product, lang);
  const badge = hasLiveCloudCatalog ? getStockBadgeMeta(product.stockStatus, t) : null;
  const meta = computeQuickViewMeta(product, hasLiveCloudCatalog, qty);
  const actionProduct = meta.isOutOfStock ? product : { ...product, stockStatus: hasLiveCloudCatalog ? product.stockStatus : 'in_stock' };

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="quick-view-title">
      <div className="absolute inset-0 bg-black/82 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div ref={modalRef} className="relative z-10 w-full sm:max-w-3xl max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl metal-card bg-[#1E1E20] grid grid-cols-1 md:grid-cols-12">
        <div aria-hidden="true" className="sm:hidden col-span-full flex justify-center pt-3 pb-1"><span className="w-11 h-1 rounded-full bg-[#A6A6AE]/50" /></div>
        <button ref={closeBtnRef} type="button" onClick={onClose} aria-label={lang === 'ml' ? 'വിവരങ്ങൾ അടയ്ക്കുക' : 'Close product details'} className="absolute top-3 right-3 z-20 min-w-[44px] min-h-[44px] rounded-lg border border-[#3A3A3F] bg-[#151516]/95 text-[#F4F4F6] hover:border-[#D61F93] inline-flex items-center justify-center cursor-pointer"><X className="w-5 h-5" /></button>
        <QuickViewGallery product={product} displayName={displayName} images={meta.images} activeIdx={activeImageIdx} onSelect={setActiveImageIdx} />
        <div className="md:col-span-6 p-5 sm:p-6 flex flex-col justify-between gap-5" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
          <QuickViewDetailsPanel product={product} displayName={displayName} hasPrice={meta.hasPrice} showQty={meta.showQty} badge={badge} lang={lang} askForPriceLabel={t('askForPrice')} />
          <QuickViewActions product={actionProduct} qty={qty} maxCap={meta.maxCap} directHref={getLink(meta.directMessage)} linkProps={linkProps} onChangeQty={setQty} onAddToCart={(el) => { addToCart(product, qty, el); onClose(); setCartOpen(true); }} />
        </div>
      </div>
    </div>
  );
};
