import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, MessageCircle, Search, WifiOff, X } from 'lucide-react';
import { CategoryId, siteConfig } from '../config/siteConfig';
import { formatRelativeTime, useFirebase } from '../context/FirebaseContext';
import { ProductItem, useStore } from '../context/StoreContext';
import { useWhatsApp } from '../hooks/useWhatsApp';
import { ProductCard } from './ProductCard';
import { SectionHeading } from './BrandOrnaments';

type SortOption = 'featured' | 'newest' | 'alpha' | 'available';
const INITIAL_VISIBLE = 6;
const STOCK_PRIORITY: Record<string, number> = { in_stock: 0, low_stock: 1, pre_order: 2, out_of_stock: 3 };
const CATEGORY_SEARCH_MAP = new Map(siteConfig.categories.map((c) => [c.id, `${c.id} ${c.label} ${c.labelMl}`.toLowerCase()]));

interface FeaturedProductsProps {
  activeCategory: CategoryId | 'all';
  onCategoryChange: (cat: CategoryId | 'all') => void;
  onQuickView: (product: ProductItem, triggerEl?: HTMLElement | null) => void;
}

function matchesSearch(p: ProductItem, q: string): boolean {
  if (!q) return true;
  const catText = CATEGORY_SEARCH_MAP.get(p.category as CategoryId) || p.category;
  const hay = `${p.name} ${p.nameMl || ''} ${p.slug || ''} ${catText} ${p.note} ${p.description}`.toLowerCase();
  return q.split(/\s+/).every((term) => hay.includes(term));
}

function compareProducts(a: ProductItem, b: ProductItem, sortBy: SortOption): number {
  if (sortBy === 'available') {
    const diff = (STOCK_PRIORITY[a.stockStatus] ?? 4) - (STOCK_PRIORITY[b.stockStatus] ?? 4);
    if (diff !== 0) return diff;
  }
  if (sortBy === 'alpha') return a.name.localeCompare(b.name);
  if (sortBy === 'newest') return (b.addedOrder || 0) - (a.addedOrder || 0);
  if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
  return (a.featuredRank || 99) - (b.featuredRank || 99);
}

const CatalogSkeleton: React.FC = () => (
  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
    {Array.from({ length: INITIAL_VISIBLE }).map((_, idx) => (
      <div key={idx} className="rounded-xl metal-card overflow-hidden">
        <div className="aspect-[4/5] bg-[#29292C]" />
        <div className="p-3 sm:p-4 space-y-2.5">
          <div className="h-3 w-16 bg-[#29292C] rounded" />
          <div className="h-5 w-3/4 bg-[#29292C] rounded" />
          <div className="h-10 w-full bg-[#29292C] rounded mt-3" />
        </div>
      </div>
    ))}
  </div>
);

const EmptyCatalogState: React.FC<{
  lang: string; otherCount: number; askHref: string; linkProps: Record<string, string>;
  onShowAllCategories: () => void; onReset: () => void;
}> = ({ lang, otherCount, askHref, linkProps, onShowAllCategories, onReset }) => {
  const { t } = useStore();
  return (
    <div className="rounded-xl metal-card px-6 py-12 text-center max-w-xl mx-auto">
      <h3 className="display-md chrome-heading">{t('noResultsTitle')}</h3>
      <p className="mt-2.5 text-sm text-[#A6A6AE]">{t('noResultsBody')}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {otherCount > 0 && (
          <button type="button" onClick={onShowAllCategories} className="btn-pill btn-primary">
            {lang === 'ml' ? `എല്ലാ വിഭാഗങ്ങളിലും കാണുക (${otherCount})` : `Show ${otherCount} match${otherCount === 1 ? '' : 'es'} in all categories`}
          </button>
        )}
        <button type="button" onClick={onReset} className={otherCount > 0 ? 'btn-pill btn-outline' : 'btn-pill btn-primary'}>{t('resetFilters')}</button>
        <a href={askHref} {...linkProps} className="btn-pill btn-whatsapp"><MessageCircle className="w-4 h-4" /><span>{t('orderWhatsApp')}</span></a>
      </div>
    </div>
  );
};

const RailScrollButton: React.FC<{
  side: 'left' | 'right';
  label: string;
  onClick: () => void;
}> = ({ side, label, onClick }) => {
  const isLeft = side === 'left';
  return (
    <div
      className={`pointer-events-none absolute top-3 bottom-0 w-14 flex items-center ${
        isLeft
          ? 'left-0 justify-start bg-gradient-to-r from-[#151516] via-[#151516]/90 to-transparent'
          : 'right-0 justify-end bg-gradient-to-l from-[#151516] via-[#151516]/90 to-transparent'
      }`}
    >
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className={`pointer-events-auto min-w-[44px] min-h-[44px] rounded-lg inline-flex items-center justify-center text-[#F4F4F6] hover:text-[#FF5EBB] transition-colors cursor-pointer ${
          isLeft ? '-ml-1' : '-mr-1'
        }`}
      >
        {isLeft ? <ChevronLeft className="w-5 h-5" aria-hidden="true" /> : <ChevronRight className="w-5 h-5" aria-hidden="true" />}
      </button>
    </div>
  );
};

const CategoryChipsRail: React.FC<{
  activeCategory: CategoryId | 'all';
  onCategory: (c: CategoryId | 'all') => void;
}> = ({ activeCategory, onCategory }) => {
  const { lang, t } = useStore();
  const railRef = useRef<HTMLDivElement | null>(null);
  const [scrollState, setScrollState] = useState({ left: false, right: false, overflows: false });

  const syncScroll = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const overflows = el.scrollWidth > el.clientWidth + 6;
    const left = overflows && el.scrollLeft > 6;
    const right = overflows && el.scrollLeft + el.clientWidth < el.scrollWidth - 6;
    setScrollState((prev) =>
      prev.left === left && prev.right === right && prev.overflows === overflows ? prev : { left, right, overflows },
    );
  }, []);

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    syncScroll();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncScroll) : null;
    ro?.observe(el);
    window.addEventListener('resize', syncScroll, { passive: true });
    return () => { ro?.disconnect(); window.removeEventListener('resize', syncScroll); };
  }, [syncScroll, lang]);

  const scrollRail = (delta: number) => {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    railRef.current?.scrollBy({ left: delta, behavior: reduced ? 'auto' : 'smooth' });
  };

  const handleSelect = (cat: CategoryId | 'all', btn: HTMLButtonElement) => {
    onCategory(cat);
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    btn.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', inline: 'nearest', block: 'nearest' });
  };

  return (
    <div className="relative pt-3 border-t border-[#2A2A2E]">
      <div
        ref={railRef}
        onScroll={syncScroll}
        role="tablist"
        aria-label={lang === 'ml' ? 'വിഭാഗം അനുസരിച്ച് തിരഞ്ഞെടുക്കുക' : 'Filter catalog by category'}
        className={`flex items-center gap-2 overflow-x-auto no-scrollbar scroll-px-12 ${scrollState.overflows ? 'pr-10' : ''}`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeCategory === 'all'}
          onClick={(e) => handleSelect('all', e.currentTarget)}
          className={`chip-pill shrink-0 ${activeCategory === 'all' ? 'chip-pill-active' : ''}`}
        >
          {t('allCategories')}
        </button>
        {siteConfig.categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={activeCategory === cat.id}
            onClick={(e) => handleSelect(cat.id, e.currentTarget)}
            className={`chip-pill shrink-0 ${activeCategory === cat.id ? 'chip-pill-active' : ''}`}
          >
            <span>{lang === 'ml' ? cat.labelMl : cat.label}</span>
          </button>
        ))}
      </div>

      {scrollState.left && (
        <RailScrollButton
          side="left"
          label={lang === 'ml' ? 'മുമ്പത്തെ വിഭാഗങ്ങൾ കാണുക' : 'Scroll categories left'}
          onClick={() => scrollRail(-180)}
        />
      )}
      {scrollState.right && (
        <RailScrollButton
          side="right"
          label={lang === 'ml' ? 'കൂടുതൽ വിഭാഗങ്ങൾ കാണുക' : 'Scroll categories right'}
          onClick={() => scrollRail(180)}
        />
      )}
    </div>
  );
};

const StoreControlsBar: React.FC<{
  searchQuery: string; sortBy: SortOption; activeCategory: CategoryId | 'all'; matchCount: number; hasLiveCloudCatalog: boolean;
  onSearch: (v: string) => void; onSort: (v: SortOption) => void; onCategory: (c: CategoryId | 'all') => void;
}> = ({ searchQuery, sortBy, activeCategory, matchCount, hasLiveCloudCatalog, onSearch, onSort, onCategory }) => {
  const { lang, t } = useStore();
  const hasSearch = searchQuery.trim().length > 0;
  return (
    <div className="rounded-2xl border border-[#2E2E33] bg-[#151516] p-3.5 sm:p-4 mb-6 sm:mb-7 space-y-3 shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3">
        <div className="md:col-span-8 relative">
          <label htmlFor="store-species-search" className="sr-only">{t('searchPlaceholder')}</label>
          <Search className="w-4 h-4 text-[#A6A6AE] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            id="store-species-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape' && searchQuery) onSearch(''); }}
            autoComplete="off"
            spellCheck={false}
            placeholder={t('searchPlaceholder')}
            className={`w-full min-h-[44px] pl-10 ${hasSearch ? 'pr-28' : 'pr-3.5'} rounded-lg border border-[#3A3A3F] bg-[#0C0C0D] text-sm text-[#F4F4F6] placeholder:text-[#A6A6AE] focus:border-[#D61F93]`}
          />
          {hasSearch && (
            <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center">
              <span role="status" aria-live="polite" className="font-accent text-[11px] tabular-nums text-[#A6A6AE] pr-1 select-none">{matchCount} {lang === 'ml' ? 'ഫലം' : matchCount === 1 ? 'match' : 'matches'}</span>
              <button type="button" onClick={() => onSearch('')} aria-label={t('clearSearch')} className="min-w-[44px] min-h-[44px] rounded-lg inline-flex items-center justify-center text-[#A6A6AE] hover:text-[#F4F4F6] cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
          )}
        </div>
        <div className="md:col-span-4 relative">
          <label htmlFor="store-sort" className="sr-only">{lang === 'ml' ? 'ഇനങ്ങൾ ക്രമീകരിക്കുക' : 'Sort products'}</label>
          <select
            id="store-sort"
            value={sortBy}
            onChange={(e) => onSort(e.target.value as SortOption)}
            className="w-full min-h-[44px] pl-3.5 pr-10 appearance-none rounded-lg border border-[#3A3A3F] bg-[#0C0C0D] text-sm text-[#F4F4F6] focus:border-[#D61F93] cursor-pointer"
          >
            <option value="featured">{t('sortFeatured')}</option>
            {hasLiveCloudCatalog && <option value="available">{t('sortAvailable')}</option>}
            <option value="newest">{t('sortNewest')}</option>
            <option value="alpha">{t('sortAlpha')}</option>
          </select>
          <ChevronDown className="w-4 h-4 text-[#A6A6AE] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
        </div>
      </div>
      <CategoryChipsRail activeCategory={activeCategory} onCategory={onCategory} />
    </div>
  );
};

function useStoreInViewEffect(ref: React.RefObject<HTMLElement | null>, setStoreInView: (v: boolean) => void) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setStoreInView(true);
      return () => setStoreInView(false);
    }
    const io = new IntersectionObserver(([e]) => setStoreInView(Boolean(e?.isIntersecting)), { rootMargin: '260px 0px', threshold: 0.01 });
    io.observe(el);
    return () => { io.disconnect(); setStoreInView(false); };
  }, [ref, setStoreInView]);
}

const CatalogHeaderMeta: React.FC<{
  filteredLen: number; totalLen: number; hasLiveCloudCatalog: boolean; lastStockUpdatedAt: number | null; lang: string;
}> = ({ filteredLen, totalLen, hasLiveCloudCatalog, lastStockUpdatedAt, lang }) => {
  const showUpdated = hasLiveCloudCatalog && Boolean(lastStockUpdatedAt);
  const updatedText = showUpdated
    ? `${lang === 'ml' ? 'പുതുക്കിയത്:' : 'Updated'} ${formatRelativeTime(lastStockUpdatedAt)}`
    : (lang === 'ml' ? 'ലഭ്യത വാട്സ്ആപ്പിൽ ഉറപ്പാക്കാം' : 'Confirm availability on WhatsApp');
  return (
    <div className="font-accent text-xs uppercase tracking-[0.08em] text-[#A6A6AE] flex flex-wrap items-center gap-x-3 gap-y-1 shrink-0">
      <span className="tabular-nums font-semibold text-[#F4F4F6]">{filteredLen} / {totalLen} {lang === 'ml' ? 'ഇനങ്ങൾ' : 'varieties'}</span>
      <span aria-hidden="true">·</span>
      <span>{updatedText}</span>
    </div>
  );
};

const CatalogResultsGrid: React.FC<{
  visible: ProductItem[]; totalFiltered: number; hasMore: boolean; showAll: boolean; lang: string;
  onToggleShowAll: () => void; onQuickView: (p: ProductItem, el?: HTMLElement | null) => void;
}> = ({ visible, totalFiltered, hasMore, showAll, lang, onToggleShowAll, onQuickView }) => {
  const toggleLabel = showAll
    ? (lang === 'ml' ? 'കുറച്ച് കാണിക്കുക' : 'Show fewer varieties')
    : (lang === 'ml' ? `എല്ലാ ${totalFiltered} ഇനങ്ങളും കാണുക` : `View all ${totalFiltered} varieties`);
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
        {visible.map((p) => <ProductCard key={p.id} product={p} onQuickView={onQuickView} />)}
      </div>
      {hasMore && (
        <div className="mt-9 flex justify-center">
          <button type="button" onClick={onToggleShowAll} className={showAll ? 'btn-pill btn-outline' : 'btn-pill btn-pill-hero btn-primary'}>
            <span>{toggleLabel}</span>
            {showAll ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      )}
    </>
  );
};

export const FeaturedProducts: React.FC<FeaturedProductsProps> = ({ activeCategory, onCategoryChange, onQuickView }) => {
  const { products, productsLoading, hasLiveCloudCatalog, lastStockUpdatedAt, isBrowserOffline, catalogRefreshFailed, setStoreInView } = useFirebase();
  const { lang, t } = useStore();
  const { href: askHref, linkProps } = useWhatsApp(siteConfig.whatsapp.ctaOrderMessage);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [showAll, setShowAll] = useState(false);

  useStoreInViewEffect(sectionRef, setStoreInView);
  useEffect(() => setShowAll(false), [activeCategory]);

  const q = searchQuery.trim().toLowerCase();
  const filtered = useMemo(
    () => products.filter((p) => (activeCategory === 'all' || p.category === activeCategory) && matchesSearch(p, q)).sort((a, b) => compareProducts(a, b, sortBy)),
    [products, activeCategory, q, sortBy]
  );
  const otherMatches = useMemo(() => (q && activeCategory !== 'all' ? products.filter((p) => matchesSearch(p, q)).length : 0), [products, activeCategory, q]);
  const visible = showAll || q.length > 0 ? filtered : filtered.slice(0, INITIAL_VISIBLE);
  const hasMore = q.length === 0 && filtered.length > INITIAL_VISIBLE;

  return (
    <section id="products" ref={sectionRef} className="section-pad bg-[#0C0C0D]">
      <div className="site-container">
        {(isBrowserOffline || catalogRefreshFailed) && (
          <div role="status" className="mb-5 rounded-xl border border-[#3A3A3F] bg-[#1E1E20] px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-[#D7D7DC]">
            {isBrowserOffline
              ? <WifiOff className="w-4 h-4 text-[#FFB020] shrink-0" aria-hidden="true" />
              : <AlertCircle className="w-4 h-4 text-[#FFB020] shrink-0" aria-hidden="true" />}
            <span>{t(isBrowserOffline ? 'catalogOffline' : 'catalogUnavailable')}</span>
          </div>
        )}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 heading-gap">
          <SectionHeading eyebrow={t('storeEyebrow')} title={t('storeTitle')} subtitle={t('storeSubtitle')} />
          <CatalogHeaderMeta filteredLen={filtered.length} totalLen={products.length} hasLiveCloudCatalog={hasLiveCloudCatalog} lastStockUpdatedAt={lastStockUpdatedAt} lang={lang} />
        </div>
        <StoreControlsBar searchQuery={searchQuery} sortBy={sortBy} activeCategory={activeCategory} matchCount={filtered.length} hasLiveCloudCatalog={hasLiveCloudCatalog} onSearch={setSearchQuery} onSort={setSortBy} onCategory={onCategoryChange} />
        {productsLoading ? <CatalogSkeleton /> : filtered.length === 0 ? (
          <EmptyCatalogState lang={lang} otherCount={otherMatches} askHref={askHref} linkProps={linkProps} onShowAllCategories={() => onCategoryChange('all')} onReset={() => { setSearchQuery(''); onCategoryChange('all'); setSortBy('featured'); setShowAll(false); }} />
        ) : (
          <CatalogResultsGrid visible={visible} totalFiltered={filtered.length} hasMore={hasMore} showAll={showAll} lang={lang} onToggleShowAll={() => setShowAll((p) => !p)} onQuickView={onQuickView} />
        )}
      </div>
    </section>
  );
};
