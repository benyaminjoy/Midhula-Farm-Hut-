import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MessageCircle,
  Plus,
  XCircle,
} from 'lucide-react';
import { siteConfig, StockStatus } from '../config/siteConfig';
import { useFirebase } from '../context/FirebaseContext';
import { getDisplayCategoryLabel, getDisplayProductName, ProductItem, useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import { ProductImage } from './ProductImage';
import { getCategoryColor } from './BrandOrnaments';

interface ProductCardProps {
  product: ProductItem;
  onQuickView: (product: ProductItem, triggerEl?: HTMLElement | null) => void;
}

export function getStockBadgeMeta(status: StockStatus, t: (k: string) => string) {
  switch (status) {
    case 'in_stock':
      return {
        label: t('stockInStock'),
        Icon: CheckCircle2,
        dotClass: 'bg-[#2FD14F]',
        classes: 'bg-[#0C0C0D]/90 text-[#2FD14F] border-[#3A3A3F]',
      };
    case 'low_stock':
      return {
        label: t('stockLowStock'),
        Icon: AlertCircle,
        dotClass: 'bg-[#FFB020]',
        classes: 'bg-[#0C0C0D]/90 text-[#FFB020] border-[#3A3A3F]',
      };
    case 'pre_order':
      return {
        label: t('stockPreOrder'),
        Icon: Clock,
        dotClass: 'bg-[#2447E6]',
        classes: 'bg-[#0C0C0D]/90 text-[#7F98FF] border-[#3A3A3F]',
      };
    case 'out_of_stock':
      return {
        label: t('stockOutOfStock'),
        Icon: XCircle,
        dotClass: 'bg-[#77777F]',
        classes: 'bg-[#0C0C0D]/90 text-[#A6A6AE] border-[#3A3A3F]',
      };
  }
}

const ProductCardFooter: React.FC<{
  product: ProductItem; displayName: string; hasPrice: boolean; isOutOfStock: boolean;
  notifyHref: string; linkProps: Record<string, string>;
  onAdd: (e: React.MouseEvent<HTMLButtonElement>) => void;
}> = ({ product, displayName, hasPrice, isOutOfStock, notifyHref, linkProps, onAdd }) => {
  const { lang, t } = useStore();
  return (
    <div className="pt-2.5 border-t border-[#2A2A2E] flex items-center justify-between gap-2">
      {hasPrice ? (
        <span className="font-accent text-sm sm:text-base font-semibold tabular-nums text-[#F4F4F6]">
          ₹{product.price?.toLocaleString('en-IN')}
        </span>
      ) : (
        <span className="font-accent text-[11px] sm:text-xs font-medium text-[#7F98FF] truncate">{t('askForPrice')}</span>
      )}
      {isOutOfStock ? (
        <a
          href={notifyHref}
          {...linkProps}
          onClick={(e) => e.stopPropagation()}
          aria-label={`${t('requestRestock')} — ${displayName}`}
          className="min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg border border-[#3A3A3F] bg-[#29292C] hover:border-[#2FD14F] text-[#F4F4F6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
        >
          <MessageCircle className="w-4 h-4 text-[#2FD14F] shrink-0" />
          <span className="hidden sm:inline">{lang === 'ml' ? 'സ്റ്റോക്ക്' : 'Restock'}</span>
        </a>
      ) : (
        <button
          type="button"
          onClick={onAdd}
          aria-label={`${t('addToCart')} — ${displayName}`}
          className="min-w-[44px] min-h-[44px] sm:px-3.5 rounded-lg border border-[#3A3A3F] bg-[#29292C] text-[#F4F4F6] hover:border-[#D61F93] md:border-[#D61F93] md:bg-[#D61F93] md:hover:bg-[#B8167C] md:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">{t('addToCart')}</span>
        </button>
      )}
    </div>
  );
};

function resolveCardDisplay(product: ProductItem, hasLiveCloudCatalog: boolean, lang: 'en' | 'ml') {
  const isOutOfStock = hasLiveCloudCatalog && product.stockStatus === 'out_of_stock';
  const hasPrice = typeof product.price === 'number' && product.price > 0;
  const showQty = hasLiveCloudCatalog && product.showQuantity && typeof product.quantity === 'number' && !isOutOfStock;
  const noteText = lang === 'ml' ? product.noteMl || product.note : product.note;
  return { isOutOfStock, hasPrice, showQty, noteText };
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onQuickView }) => {
  const { hasLiveCloudCatalog } = useFirebase();
  const { addToCart, lang, t } = useStore();
  const { getLink, linkProps } = useWhatsApp();

  const displayName = getDisplayProductName(product, lang);
  const { isOutOfStock, hasPrice, showQty, noteText } = resolveCardDisplay(product, hasLiveCloudCatalog, lang);
  const badge = hasLiveCloudCatalog ? getStockBadgeMeta(product.stockStatus, t) : null;
  const catColor = getCategoryColor(product.category);
  const notifyHref = getLink(siteConfig.whatsapp.notifyMessageTemplate(product.name));

  return (
    <article className="group h-full rounded-xl metal-card metal-card-interactive flex flex-col overflow-hidden">
      <div className="relative">
        <button type="button" onClick={(e) => onQuickView(product, e.currentTarget)} aria-label={`${t('viewDetails')} — ${displayName}`} className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5EBB]">
          <ProductImage src={product.images?.[0]} alt={product.name} category={product.category} label={displayName} aspectClass="aspect-[4/5]" imgClassName={`transition-transform duration-500 ${isOutOfStock ? 'opacity-55 grayscale-[30%]' : 'group-hover:scale-[1.03]'}`} />
        </button>
        {badge && (
          <div className={`pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-accent text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.06em] backdrop-blur-sm ${badge.classes}`}>
            <badge.Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{badge.label}</span>
          </div>
        )}
      </div>

      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2.5 sm:gap-3 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1.5 font-accent text-[10px] sm:text-[11px] uppercase tracking-[0.12em] min-w-0">
            <span className={`truncate font-semibold ${catColor.text}`}>{getDisplayCategoryLabel(product.category, lang)}</span>
            {showQty && <span className="tabular-nums text-[#A6A6AE] font-medium shrink-0">{product.quantity} {lang === 'ml' ? 'ബാക്കി' : 'left'}</span>}
          </div>
          <h3 className="mt-1 text-[15px] sm:text-[17px] font-bold text-[#F4F4F6] leading-snug line-clamp-2 break-words">
            <button type="button" onClick={(e) => onQuickView(product, e.currentTarget)} className="min-h-[44px] text-left hover:text-[#FF5EBB] transition-colors cursor-pointer break-words">
              {displayName}
            </button>
          </h3>
          {noteText && (
            <p className="mt-1 text-xs text-[#A6A6AE] line-clamp-2 break-words leading-snug hidden sm:block">
              {noteText}
            </p>
          )}
        </div>
        <ProductCardFooter product={product} displayName={displayName} hasPrice={hasPrice} isOutOfStock={isOutOfStock} notifyHref={notifyHref} linkProps={linkProps} onAdd={(e) => { e.stopPropagation(); addToCart(product, 1, e.currentTarget); }} />
      </div>
    </article>
  );
};
